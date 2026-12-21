import {
  DEFAULT_AUDIO_SETTINGS,
  sanitizeAudioSettings,
  type AudioSettings,
  type BgmContextId,
  type CardDefinition,
  type CardRarity,
  type ElementType,
  type LeaderDefinition,
  type SfxSlotId,
  type VfxBuiltinSfx,
} from '@aetherboard/shared';

export interface AudioMixerState {
  bgm: number;
  sfx: number;
  voice: number;
}

const AUDIO_MIXER_STORAGE_KEY = 'aether_audio_mixer_v1';

function clampUnit(v: unknown, fallback = 1): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
}

class SfxEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private bgmEnabled: boolean = false;
  private bgmSuspended: boolean = false;
  private bgmTimer: number | null = null;
  private bgmStep: number = 0;

  private mixer: AudioMixerState = { bgm: 1, sfx: 1, voice: 1 };
  private mixerListeners = new Set<(state: AudioMixerState, muted: boolean) => void>();

  private settings: AudioSettings = sanitizeAudioSettings(
    DEFAULT_AUDIO_SETTINGS
  );
  private bgmContext: BgmContextId = 'lobby';
  private bgmOverrideUrl: string | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private currentBgmUrl: string | null = null;
  private previewAudio: HTMLAudioElement | null = null;
  private cardVoiceAudio: HTMLAudioElement | null = null;
  private activeSfxAudio: HTMLAudioElement | null = null;
  private uiSfxAudio: HTMLAudioElement | null = null;
  private lastPlayedUrlAt = new Map<string, number>();
  private lastSynthSlotAt = new Map<SfxSlotId, number>();
  private globalButtonBound: boolean = false;
  private unlockBound: boolean = false;
  private lastHoverAt: number = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      this.muted = localStorage.getItem('aether_muted') === 'true';
      this.bgmEnabled = localStorage.getItem('aether_bgm_enabled') === 'true';
      try {
        const rawMixer = localStorage.getItem(AUDIO_MIXER_STORAGE_KEY);
        if (rawMixer) {
          const parsed = JSON.parse(rawMixer) as Partial<AudioMixerState>;
          this.mixer = {
            bgm: clampUnit(parsed.bgm, 1),
            sfx: clampUnit(parsed.sfx, 1),
            voice: clampUnit(parsed.voice, 1),
          };
        }
      } catch {
        // ignore invalid mixer storage
      }
      document.addEventListener('visibilitychange', () => {
        if (!this.bgmAudio) return;
        if (
          document.hidden ||
          this.muted ||
          !this.bgmEnabled ||
          this.bgmSuspended
        ) {
          this.bgmAudio.pause();
        } else {
          void this.bgmAudio.play().catch(() => undefined);
        }
      });
    }
  }

  public getSettings(): AudioSettings {
    return this.settings;
  }

  public async loadSettings(): Promise<AudioSettings> {
    if (typeof window === 'undefined') return this.settings;
    try {
      const res = await fetch('/api/audio-settings');
      if (res.ok) {
        const data = (await res.json()) as { settings?: AudioSettings };
        if (data.settings) {
          this.applySettings(data.settings);
        }
      }
    } catch {
      // Fallback safely to defaults/synth
    }
    return this.settings;
  }

  public getMixer(): AudioMixerState {
    return { ...this.mixer };
  }

  public getEffectiveBgmVolume(): number {
    return Math.max(0, Math.min(1, this.settings.bgmVolume * this.mixer.bgm));
  }

  public getEffectiveSfxVolume(): number {
    return Math.max(0, Math.min(1, this.settings.sfxVolume * this.mixer.sfx));
  }

  public getEffectiveVoiceVolume(): number {
    return Math.max(0, Math.min(1, this.mixer.voice));
  }

  public onMixerChange(
    listener: (state: AudioMixerState, muted: boolean) => void
  ): () => void {
    this.mixerListeners.add(listener);
    return () => {
      this.mixerListeners.delete(listener);
    };
  }

  private emitMixerChange(): void {
    const snap = this.getMixer();
    for (const listener of this.mixerListeners) {
      listener(snap, this.muted);
    }
  }

  public setMixer(patch: Partial<AudioMixerState>): AudioMixerState {
    this.mixer = {
      bgm: patch.bgm !== undefined ? clampUnit(patch.bgm, this.mixer.bgm) : this.mixer.bgm,
      sfx: patch.sfx !== undefined ? clampUnit(patch.sfx, this.mixer.sfx) : this.mixer.sfx,
      voice:
        patch.voice !== undefined ? clampUnit(patch.voice, this.mixer.voice) : this.mixer.voice,
    };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(AUDIO_MIXER_STORAGE_KEY, JSON.stringify(this.mixer));
      } catch {
        // ignore storage quota errors
      }
    }
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.getEffectiveBgmVolume();
    }
    if (this.cardVoiceAudio) {
      this.cardVoiceAudio.volume = Math.max(
        0,
        Math.min(1, this.settings.sfxVolume * this.mixer.voice)
      );
    }
    this.emitMixerChange();
    return this.getMixer();
  }

  public applySettings(next: AudioSettings): void {
    this.settings = sanitizeAudioSettings(next);
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.getEffectiveBgmVolume();
    }
    if (this.bgmEnabled && !this.muted) {
      this.syncBgmPlayback();
    }
  }

  public installGlobalButtonSfx(): void {
    if (typeof document === 'undefined' || this.globalButtonBound) return;
    this.globalButtonBound = true;
    document.addEventListener(
      'click',
      (e) => {
        if (!this.settings.enableGlobalButtonSfx || this.muted) return;
        const target = e.target as HTMLElement | null;
        const btn = target?.closest('button, [role="button"]') as
          | HTMLElement
          | null;
        if (!btn) return;
        if (
          (btn as HTMLButtonElement).disabled ||
          btn.getAttribute('aria-disabled') === 'true' ||
          btn.dataset.sfx === 'none'
        ) {
          return;
        }
        this.playButtonClick();
      },
      { capture: true }
    );
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    if (typeof window !== 'undefined') {
      localStorage.setItem('aether_muted', String(val));
    }
    if (val) {
      this.stopBgmPlayback();
      this.stopPreview();
      this.stopCardVoiceover();
      this.stopActiveSfx();
    } else if (this.bgmEnabled) {
      this.syncBgmPlayback();
    }
    this.emitMixerChange();
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem('aether_bgm_enabled', String(this.bgmEnabled));
    }
    if (this.bgmEnabled && !this.muted) {
      this.syncBgmPlayback(true);
    } else {
      this.stopBgmPlayback();
    }
    return this.bgmEnabled;
  }

  public setBgmContext(ctx: BgmContextId): void {
    if (this.bgmContext === ctx) return;
    this.bgmContext = ctx;
    if (this.bgmEnabled && !this.muted) {
      this.syncBgmPlayback();
    }
  }

  public setBgmOverride(url: string | null | undefined): void {
    const nextUrl = url ?? null;
    if (this.bgmOverrideUrl === nextUrl) return;
    this.bgmOverrideUrl = nextUrl;
    if (this.bgmEnabled && !this.muted) {
      this.syncBgmPlayback();
    }
  }

  public setBgmSuspended(suspended: boolean): void {
    if (this.bgmSuspended === suspended) return;
    this.bgmSuspended = suspended;
    if (suspended) {
      this.stopBgmPlayback();
    } else if (this.bgmEnabled && !this.muted) {
      this.syncBgmPlayback();
    }
  }

  public ensureBgmIfEnabled(): void {
    if (this.bgmEnabled && !this.muted) {
      this.syncBgmPlayback();
    }
  }

  private resolveBgmUrl(ctx: BgmContextId): string | null {
    if (this.bgmOverrideUrl) return this.bgmOverrideUrl;
    const b = this.settings.bgm;
    if (b[ctx]) return b[ctx] ?? null;
    if (ctx === 'goblin' || ctx === 'council') {
      return b.battle ?? b.lobby ?? null;
    }
    if (ctx === 'victory') {
      return b.lobby ?? b.battle ?? null;
    }
    return null;
  }

  private bindUnlockOnce(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const retry = () => {
      this.unlockBound = false;
      window.removeEventListener('pointerdown', retry, true);
      window.removeEventListener('keydown', retry, true);
      if (this.bgmEnabled && !this.muted) {
        this.syncBgmPlayback();
      }
    };
    window.addEventListener('pointerdown', retry, { capture: true, once: true });
    window.addEventListener('keydown', retry, { capture: true, once: true });
  }

  private syncBgmPlayback(triggerImmediateSynth = false): void {
    if (
      typeof window === 'undefined' ||
      !this.bgmEnabled ||
      this.muted ||
      this.bgmSuspended
    ) {
      this.stopBgmPlayback();
      return;
    }
    const url = this.resolveBgmUrl(this.bgmContext);
    if (url) {
      this.stopBgmTimer();
      if (!this.bgmAudio || this.currentBgmUrl !== url) {
        if (this.bgmAudio) {
          this.bgmAudio.pause();
          this.bgmAudio.src = '';
        }
        const audio = new Audio(url);
        audio.loop = true;
        audio.preload = 'auto';
        audio.volume = this.getEffectiveBgmVolume();
        this.bgmAudio = audio;
        this.currentBgmUrl = url;
      } else {
        this.bgmAudio.volume = this.getEffectiveBgmVolume();
      }
      if (!document.hidden && this.bgmAudio.paused) {
        void this.bgmAudio.play().catch(() => {
          this.bindUnlockOnce();
        });
      }
      return;
    }

    // Fallback: synthesized ambient cadence
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.src = '';
      this.bgmAudio = null;
      this.currentBgmUrl = null;
    }
    const wasStopped = this.bgmTimer === null;
    this.startBgmTimer();
    if (triggerImmediateSynth || wasStopped) {
      this.playBgmPhrase();
    }
  }

  private stopBgmPlayback(): void {
    this.stopBgmTimer();
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
  }

  private startBgmTimer(): void {
    if (typeof window === 'undefined' || this.bgmTimer !== null) return;
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || this.muted || document.hidden) return;
      this.playBgmPhrase();
    }, 3600);
  }

  private stopBgmTimer(): void {
    if (typeof window === 'undefined' || this.bgmTimer === null) return;
    clearInterval(this.bgmTimer);
    this.bgmTimer = null;
  }

  private playBgmPhrase(): void {
    const chords =
      this.bgmContext === 'goblin'
        ? [
            [92.5, 138.59, 185, 220],
            [82.41, 123.47, 164.81, 196],
          ]
        : [
            [110, 164.81, 220, 261.63],
            [87.31, 130.81, 174.61, 220],
            [98, 146.83, 196, 233.08],
            [82.41, 123.47, 164.81, 196],
          ];
    const chord = chords[this.bgmStep % chords.length];
    this.bgmStep += 1;
    const scale = Math.max(0, (this.settings.bgmVolume * this.mixer.bgm) / 0.45);
    if (scale <= 0.001) return;
    this.tone(chord[0], 3.1, 'sine', 0.022 * scale, 0);
    this.tone(chord[1], 2.4, 'triangle', 0.014 * scale, 0.2);
    this.tone(chord[2], 1.7, 'sine', 0.012 * scale, 0.85);
    this.tone(chord[3], 1.5, 'sine', 0.01 * scale, 1.7);
  }

  private getContext(ignoreMuted = false): AudioContext | null {
    if ((this.muted && !ignoreMuted) || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.08,
    delay = 0,
    endFreq?: number,
    ignoreMuted = false
  ): void {
    const ctx = this.getContext(ignoreMuted);
    if (!ctx) return;

    const effSfx = ignoreMuted
      ? Math.max(0.45, this.getEffectiveSfxVolume())
      : this.getEffectiveSfxVolume();
    if (effSfx <= 0.001) return;
    const scaledGain = Math.max(0.0005, gainVal * effSfx);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        now + duration
      );
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(scaledGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public stopPreview(): void {
    if (this.previewAudio) {
      this.previewAudio.pause();
      this.previewAudio.src = '';
      this.previewAudio = null;
    }
  }

  public previewUrl(url: string, isBgm = false): void {
    if (typeof window === 'undefined' || !url) return;
    this.stopPreview();
    const audio = new Audio(url);
    audio.volume = Math.max(
      0,
      Math.min(1, isBgm ? this.settings.bgmVolume : this.settings.sfxVolume)
    );
    this.previewAudio = audio;
    void audio.play().catch(() => undefined);
  }

  private stopAudioElement(audio: HTMLAudioElement | null): void {
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.src = '';
  }

  private stopActiveSfx(): void {
    this.stopAudioElement(this.activeSfxAudio);
    this.activeSfxAudio = null;
    this.stopAudioElement(this.uiSfxAudio);
    this.uiSfxAudio = null;
  }

  public playUrl(
    url: string,
    volumeScale = 1,
    channel: 'sfx' | 'ui' = 'sfx'
  ): boolean {
    if (this.muted || typeof window === 'undefined' || !url) return false;
    const now = Date.now();
    const minGapMs = channel === 'ui' ? 80 : 220;
    const prevAt = this.lastPlayedUrlAt.get(url) ?? 0;
    if (now - prevAt < minGapMs) return true;
    this.lastPlayedUrlAt.set(url, now);

    try {
      const audio = new Audio(url);
      audio.volume = Math.max(
        0,
        Math.min(1, this.getEffectiveSfxVolume() * volumeScale)
      );
      if (channel === 'ui') {
        this.stopAudioElement(this.uiSfxAudio);
        this.uiSfxAudio = audio;
        audio.onended = () => {
          if (this.uiSfxAudio === audio) this.uiSfxAudio = null;
        };
        audio.onerror = () => {
          if (this.uiSfxAudio === audio) this.uiSfxAudio = null;
        };
      } else {
        this.stopAudioElement(this.activeSfxAudio);
        this.activeSfxAudio = audio;
        audio.onended = () => {
          if (this.activeSfxAudio === audio) this.activeSfxAudio = null;
        };
        audio.onerror = () => {
          if (this.activeSfxAudio === audio) this.activeSfxAudio = null;
        };
      }
      void audio.play().catch(() => {
        if (this.activeSfxAudio === audio) this.activeSfxAudio = null;
        if (this.uiSfxAudio === audio) this.uiSfxAudio = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  public playSlot(
    slot: SfxSlotId,
    opts?: {
      overrideUrl?: string;
      element?: ElementType;
      rarity?: CardRarity;
      volumeScale?: number;
    }
  ): void {
    if (this.muted) return;
    const isUiSlot =
      slot === 'buttonClick' ||
      slot === 'cardHover' ||
      slot === 'cardSelect' ||
      slot === 'modalOpen';
    const channel: 'sfx' | 'ui' = isUiSlot ? 'ui' : 'sfx';
    const scale =
      slot === 'buttonClick'
        ? this.settings.buttonVolume / Math.max(0.1, this.settings.sfxVolume)
        : opts?.volumeScale ?? 1;

    if (
      opts?.overrideUrl &&
      this.playUrl(opts.overrideUrl, opts.volumeScale ?? 1, channel)
    ) {
      return;
    }

    if (
      slot === 'cardPlace' &&
      (opts?.rarity === 'legendary' || opts?.rarity === 'mythic') &&
      this.settings.sfx.cardLegendary
    ) {
      if (this.playUrl(this.settings.sfx.cardLegendary, 1, 'sfx')) return;
    }

    if (
      opts?.element &&
      slot !== 'orderSkill' &&
      slot !== 'deathwish' &&
      this.settings.elementSfx[opts.element]
    ) {
      const elUrl = this.settings.elementSfx[opts.element];
      if (elUrl && this.playUrl(elUrl, 0.9, 'sfx')) return;
    }

    const slotUrl = this.settings.sfx[slot];
    if (slotUrl && this.playUrl(slotUrl, scale, channel)) {
      return;
    }

    const now = Date.now();
    const prevSynth = this.lastSynthSlotAt.get(slot) ?? 0;
    const minSynthGap = isUiSlot ? 65 : 140;
    if (now - prevSynth < minSynthGap) return;
    this.lastSynthSlotAt.set(slot, now);

    this.synthSlot(slot, opts?.rarity);
  }

  public synthSlot(slot: SfxSlotId, rarity?: CardRarity): void {
    switch (slot) {
      case 'buttonClick': {
        const vol = 0.04 * (this.settings.buttonVolume / 0.65);
        this.tone(480, 0.045, 'triangle', vol, 0, 320);
        break;
      }
      case 'cardSelect':
        this.tone(520, 0.07, 'sine', 0.05, 0, 680);
        break;
      case 'cardHover':
        this.tone(640, 0.035, 'sine', 0.02, 0, 720);
        break;
      case 'modalOpen':
        this.tone(360, 0.09, 'sine', 0.04, 0, 520);
        break;
      case 'cardPlace':
        if (rarity === 'legendary' || rarity === 'mythic') {
          this.synthSlot('cardLegendary');
        } else {
          this.tone(220, 0.12, 'triangle', 0.11, 0, 140);
          this.tone(330, 0.08, 'sine', 0.06, 0.03);
        }
        break;
      case 'cardLegendary':
        this.tone(293.66, 0.16, 'triangle', 0.1, 0);
        this.tone(440, 0.18, 'triangle', 0.1, 0.07);
        this.tone(587.33, 0.24, 'sine', 0.11, 0.14);
        this.tone(880, 0.34, 'sine', 0.09, 0.22);
        break;
      case 'buff':
        this.tone(440, 0.12, 'triangle', 0.07, 0);
        this.tone(554, 0.14, 'triangle', 0.07, 0.06);
        this.tone(659, 0.18, 'sine', 0.08, 0.12);
        break;
      case 'damage':
        this.tone(180, 0.18, 'sawtooth', 0.07, 0, 75);
        break;
      case 'shieldBlock':
        this.tone(520, 0.1, 'square', 0.045, 0, 780);
        this.tone(920, 0.14, 'sine', 0.05, 0.04);
        break;
      case 'weather':
        this.tone(310, 0.25, 'sine', 0.06, 0, 460);
        this.tone(240, 0.3, 'triangle', 0.05, 0.05, 190);
        break;
      case 'phantom':
        this.tone(392, 0.16, 'sine', 0.06, 0, 294);
        this.tone(294, 0.22, 'triangle', 0.05, 0.09, 247);
        break;
      case 'challengeWin':
        this.tone(440, 0.1, 'triangle', 0.09, 0);
        this.tone(660, 0.18, 'triangle', 0.1, 0.08);
        break;
      case 'challengeFail':
        this.tone(260, 0.14, 'sawtooth', 0.07, 0);
        this.tone(190, 0.24, 'sawtooth', 0.07, 0.1);
        break;
      case 'leaderSkill':
        this.tone(261.63, 0.14, 'triangle', 0.09, 0);
        this.tone(392, 0.18, 'triangle', 0.09, 0.08);
        this.tone(523.25, 0.26, 'sine', 0.1, 0.16);
        break;
      case 'overclock':
        this.tone(420, 0.09, 'sawtooth', 0.06, 0, 840);
        this.tone(680, 0.14, 'triangle', 0.07, 0.07, 1020);
        break;
      case 'orderSkill':
        this.tone(349.23, 0.11, 'triangle', 0.08, 0, 523.25);
        this.tone(523.25, 0.16, 'sine', 0.07, 0.06);
        break;
      case 'deathwish':
        this.tone(293.66, 0.18, 'sawtooth', 0.06, 0, 130);
        this.tone(220, 0.22, 'sine', 0.07, 0.09, 146.83);
        break;
      case 'bountyClaim':
        this.tone(587.33, 0.1, 'sine', 0.07, 0);
        this.tone(880, 0.18, 'triangle', 0.08, 0.07);
        break;
      case 'pass':
        this.tone(360, 0.14, 'sine', 0.06, 0, 240);
        break;
      case 'emote':
        this.tone(587.33, 0.09, 'sine', 0.045, 0);
        this.tone(783.99, 0.14, 'triangle', 0.045, 0.07);
        break;
      case 'councilVote':
        this.tone(330, 0.12, 'triangle', 0.07, 0);
        this.tone(494, 0.16, 'sine', 0.06, 0.08);
        break;
      case 'territoryCapture':
        this.tone(392, 0.12, 'triangle', 0.08, 0);
        this.tone(493.88, 0.14, 'triangle', 0.08, 0.09);
        this.tone(587.33, 0.24, 'sine', 0.09, 0.18);
        break;
      case 'goblinRaid':
        this.tone(146.83, 0.22, 'sawtooth', 0.08, 0, 92.5);
        this.tone(220, 0.18, 'square', 0.05, 0.1, 164.81);
        break;
      case 'techUnlock':
        this.tone(523.25, 0.1, 'sine', 0.07, 0);
        this.tone(659.25, 0.12, 'sine', 0.07, 0.07);
        this.tone(987.77, 0.2, 'triangle', 0.08, 0.14);
        break;
      case 'roundEnd':
        this.tone(330, 0.16, 'triangle', 0.08, 0);
        this.tone(440, 0.2, 'triangle', 0.08, 0.11);
        this.tone(523, 0.28, 'sine', 0.09, 0.22);
        break;
      case 'victory':
        this.tone(523, 0.14, 'triangle', 0.09, 0);
        this.tone(659, 0.14, 'triangle', 0.09, 0.11);
        this.tone(784, 0.18, 'triangle', 0.1, 0.22);
        this.tone(1046, 0.36, 'sine', 0.1, 0.34);
        break;
      case 'defeat':
        this.tone(330, 0.18, 'triangle', 0.07, 0);
        this.tone(294, 0.18, 'triangle', 0.07, 0.15);
        this.tone(247, 0.32, 'sine', 0.08, 0.3);
        break;
    }
  }

  public playButtonClick(): void {
    this.playSlot('buttonClick');
  }

  public playCardHover(): void {
    const now = Date.now();
    if (now - this.lastHoverAt < 95) return;
    this.lastHoverAt = now;
    this.playSlot('cardHover');
  }

  public playModalOpen(): void {
    this.playSlot('modalOpen');
  }

  public playSelect(): void {
    this.playSlot('cardSelect');
  }

  public playEmote(): void {
    this.playSlot('emote');
  }

  public playPlace(card?: Pick<CardDefinition, 'playSfxUrl' | 'element' | 'rarity'>): void {
    this.playSlot('cardPlace', {
      overrideUrl: card?.playSfxUrl,
      element: card?.element,
      rarity: card?.rarity,
    });
  }

  public playCardPlayed(
    card?: Pick<CardDefinition, 'playSfxUrl' | 'element' | 'rarity'>,
    actionSlot: SfxSlotId = 'cardPlace'
  ): void {
    if (card?.playSfxUrl) {
      this.playCardVoiceover(card.playSfxUrl);
      return;
    }
    this.playSlot(actionSlot, {
      element: card?.element,
      rarity: card?.rarity,
    });
  }

  private playCardVoiceover(url: string): void {
    if (this.muted || typeof window === 'undefined' || !url) return;
    const now = Date.now();
    const prevAt = this.lastPlayedUrlAt.get(url) ?? 0;
    if (now - prevAt < 450) return;
    this.lastPlayedUrlAt.set(url, now);

    // Preempt any currently playing voiceover or gameplay SFX so voices never overlap or repeat late
    this.stopCardVoiceover();
    this.stopAudioElement(this.activeSfxAudio);
    this.activeSfxAudio = null;
    this.startCardVoiceover(url);
  }

  private startCardVoiceover(url: string): void {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = Math.max(
      0,
      Math.min(1, this.settings.sfxVolume * this.mixer.voice)
    );
    audio.onended = () => this.finishCardVoiceover(audio);
    audio.onerror = () => this.finishCardVoiceover(audio);
    this.cardVoiceAudio = audio;
    void audio.play().catch(() => {
      this.bindUnlockOnce();
      this.finishCardVoiceover(audio);
    });
  }

  private finishCardVoiceover(audio: HTMLAudioElement): void {
    if (this.cardVoiceAudio !== audio) return;
    this.cardVoiceAudio = null;
  }

  private stopCardVoiceover(): void {
    if (!this.cardVoiceAudio) return;
    const audio = this.cardVoiceAudio;
    this.cardVoiceAudio = null;
    this.stopAudioElement(audio);
  }

  public playLeaderSkill(leader?: Pick<LeaderDefinition, 'skillSfxUrl'>): void {
    if (leader?.skillSfxUrl) {
      this.playCardVoiceover(leader.skillSfxUrl);
      return;
    }
    this.playSlot('leaderSkill');
  }

  public playOrderSkill(card?: Pick<CardDefinition, 'orderSfxUrl' | 'element'>): void {
    if (card?.orderSfxUrl) {
      this.playCardVoiceover(card.orderSfxUrl);
      return;
    }
    // Stop any lingering Deploy voiceover and play distinct Order SFX (never replay Deploy playSfxUrl)
    this.stopCardVoiceover();
    this.playSlot('orderSkill');
  }

  public playDeathwish(card?: Pick<CardDefinition, 'deathwishSfxUrl' | 'element'>): void {
    if (card?.deathwishSfxUrl) {
      this.playCardVoiceover(card.deathwishSfxUrl);
      return;
    }
    // Never fall back to card.playSfxUrl (Deploy voice/SFX) on Deathwish trigger
    this.playSlot('deathwish');
  }

  public playOverclock(): void {
    this.playSlot('overclock');
  }

  public playBountyClaim(): void {
    this.playSlot('bountyClaim');
  }

  public playShieldBlock(): void {
    this.playSlot('shieldBlock');
  }

  public playBuff(card?: Pick<CardDefinition, 'playSfxUrl' | 'element'>): void {
    this.playSlot('buff', {
      overrideUrl: card?.playSfxUrl,
      element: card?.element,
    });
  }

  public playDamage(card?: Pick<CardDefinition, 'playSfxUrl' | 'element'>): void {
    this.playSlot('damage', {
      overrideUrl: card?.playSfxUrl,
      element: card?.element,
    });
  }

  public playWeather(card?: Pick<CardDefinition, 'playSfxUrl' | 'element'>): void {
    if (card?.playSfxUrl) {
      this.playCardVoiceover(card.playSfxUrl);
      return;
    }
    this.playSlot('weather', {
      element: card?.element,
    });
  }

  public playPhantom(): void {
    this.playSlot('phantom');
  }

  public playChallenge(success: boolean): void {
    this.playSlot(success ? 'challengeWin' : 'challengeFail');
  }

  public playPass(): void {
    this.playSlot('pass');
  }

  public playCouncilVote(): void {
    this.playSlot('councilVote');
  }

  public playTerritoryCapture(): void {
    this.playSlot('territoryCapture');
  }

  public playGoblinRaid(): void {
    this.playSlot('goblinRaid');
  }

  public playTechUnlock(): void {
    this.playSlot('techUnlock');
  }

  public playRoundEnd(): void {
    this.playSlot('roundEnd');
  }

  public playVictory(won: boolean): void {
    this.playSlot(won ? 'victory' : 'defeat');
  }

  /**
   * Plays a VFX preset or per-frame SFX without interrupting overlapping frame sounds.
   */
  public playVfxSfx(opts: {
    url?: string;
    builtin?: VfxBuiltinSfx;
    volume?: number;
    pitch?: number;
    forcePreview?: boolean;
  }): void {
    if (typeof window === 'undefined') return;
    const forcePreview = Boolean(opts.forcePreview);
    if (this.muted && !forcePreview) return;

    const baseVol = forcePreview
      ? Math.max(0.4, this.settings.sfxVolume)
      : this.getEffectiveSfxVolume();
    const vol = Math.max(0, Math.min(1, baseVol * (opts.volume ?? 0.85)));
    if (vol <= 0.001) return;

    const pitch = Math.max(0.5, Math.min(1.8, opts.pitch ?? 1.0));

    if (opts.url) {
      try {
        const audio = new Audio(opts.url);
        audio.volume = vol;
        audio.playbackRate = pitch;
        void audio.play().catch(() => {
          this.bindUnlockOnce();
        });
        return;
      } catch {
        // fallback to built-in synth if custom audio fails
      }
    }

    const kind = opts.builtin;
    if (!kind || kind === 'none') return;

    const g = (base: number) => Math.max(0.005, base * (opts.volume ?? 0.85));
    const f = (hz: number) => Math.max(40, hz * pitch);

    switch (kind) {
      case 'slash':
        this.tone(f(780), 0.11, 'sawtooth', g(0.11), 0, f(190), forcePreview);
        this.tone(f(1220), 0.08, 'triangle', g(0.07), 0.02, f(420), forcePreview);
        break;
      case 'heavy_slash':
        this.tone(f(520), 0.16, 'sawtooth', g(0.14), 0, f(95), forcePreview);
        this.tone(f(980), 0.12, 'triangle', g(0.09), 0.03, f(260), forcePreview);
        this.tone(f(140), 0.22, 'square', g(0.09), 0.06, f(55), forcePreview);
        break;
      case 'impact':
        this.tone(f(190), 0.16, 'triangle', g(0.15), 0, f(55), forcePreview);
        this.tone(f(120), 0.12, 'sawtooth', g(0.09), 0.01, f(45), forcePreview);
        break;
      case 'explosion':
        this.tone(f(140), 0.34, 'sawtooth', g(0.16), 0, f(40), forcePreview);
        this.tone(f(260), 0.24, 'square', g(0.08), 0.04, f(55), forcePreview);
        break;
      case 'magic':
        this.tone(f(520), 0.16, 'sine', g(0.1), 0, f(880), forcePreview);
        this.tone(f(780), 0.2, 'triangle', g(0.09), 0.05, f(1240), forcePreview);
        break;
      case 'shield':
        this.tone(f(392), 0.15, 'triangle', g(0.11), 0, f(587), forcePreview);
        this.tone(f(784), 0.22, 'sine', g(0.09), 0.04, f(784), forcePreview);
        break;
      case 'heal':
        this.tone(f(523.25), 0.16, 'sine', g(0.09), 0, f(587), forcePreview);
        this.tone(f(659.25), 0.18, 'sine', g(0.09), 0.06, f(784), forcePreview);
        this.tone(f(1046.5), 0.24, 'triangle', g(0.07), 0.12, f(1046.5), forcePreview);
        break;
      case 'buff':
        this.tone(f(440), 0.12, 'triangle', g(0.09), 0, f(554), forcePreview);
        this.tone(f(659.25), 0.2, 'sine', g(0.09), 0.06, f(880), forcePreview);
        break;
      case 'void':
        this.tone(f(280), 0.28, 'sine', g(0.11), 0, f(92), forcePreview);
        this.tone(f(185), 0.32, 'sawtooth', g(0.07), 0.04, f(62), forcePreview);
        break;
      case 'thunder':
        this.tone(f(860), 0.1, 'sawtooth', g(0.11), 0, f(160), forcePreview);
        this.tone(f(120), 0.36, 'sawtooth', g(0.15), 0.05, f(42), forcePreview);
        break;
    }
  }

  public playDungeonAlert(chasing = false): void {
    if (chasing) {
      this.tone(580, 0.12, 'sawtooth', 0.12, 0, 880);
      this.tone(880, 0.18, 'square', 0.1, 0.09, 1040);
    } else {
      this.tone(440, 0.09, 'triangle', 0.07, 0, 560);
    }
  }

  public playDungeonTrap(disarmed = false): void {
    if (disarmed) {
      this.tone(660, 0.08, 'sine', 0.08, 0, 880);
      this.tone(990, 0.12, 'triangle', 0.07, 0.06, 1180);
    } else {
      this.tone(240, 0.16, 'sawtooth', 0.14, 0, 95);
      this.tone(160, 0.22, 'square', 0.09, 0.05, 65);
    }
  }

  public playDungeonChest(): void {
    this.tone(523.25, 0.1, 'triangle', 0.09, 0, 659.25);
    this.tone(659.25, 0.1, 'triangle', 0.09, 0.07, 783.99);
    this.tone(1046.5, 0.22, 'sine', 0.1, 0.14, 1046.5);
  }

  public playDungeonPortal(): void {
    this.tone(293.66, 0.2, 'sine', 0.09, 0, 440);
    this.tone(440, 0.26, 'triangle', 0.08, 0.08, 659.25);
  }
}

export const sfx = new SfxEngine();
