import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Crown,
  Lock,
  Menu,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BotDifficulty } from '@aetherboard/shared';
import {
  enterFullscreenLandscape,
  exitFullscreen,
  isFullscreen,
} from '../utils/fullscreen';
import {
  DEFAULT_CAMPAIGN_CONFIG,
  loadCampaignProgress,
  resetCampaignProgress,
  sanitizeCampaignConfig,
  saveCampaignProgress,
  type CampaignChapter,
  type CampaignConfig,
  type CampaignDialogueLine,
  type CampaignProgress,
} from '../data/campaign';
import {
  computeStageActors,
  getSpeakerNameColor,
  getStageActorStyle,
  resolveSceneBg,
} from '../utils/vnStage';
import { sfx } from '../audio/sfx';
import { AudioMixerButton } from './AudioMixerButton';

export interface CampaignBattleLaunchOptions {
  chapter: CampaignChapter;
  orchestratorName: string;
  orchestratorFactionId: string;
  botFactionId: string;
  botName: string;
  botDifficulty: BotDifficulty;
}

interface CampaignModalProps {
  open: boolean;
  playerName: string;
  onClose: () => void;
  onStartChapterBattle: (opts: CampaignBattleLaunchOptions) => void;
}

type CampaignView = 'prologue' | 'map' | 'pre_dialogue' | 'post_dialogue' | 'reward';

function VnOrnamentRule() {
  return (
    <div className="relative flex items-center justify-center w-full select-none pointer-events-none">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/55 to-white/75" />
      <svg
        viewBox="0 0 120 18"
        className="w-20 sm:w-28 h-3.5 text-white/80 shrink-0 -mx-1"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M4 9H42C47 9 50 4 54 4C57 4 58.5 7 60 9C61.5 7 63 4 66 4C70 4 73 9 78 9H116"
          stroke="currentColor"
          strokeWidth="1.15"
        />
        <path
          d="M42 9C47 9 50 14 54 14C57 14 58.5 11 60 9C61.5 11 63 14 66 14C70 14 73 9 78 9"
          stroke="currentColor"
          strokeWidth="1.15"
        />
        <polygon points="60,5 64,9 60,13 56,9" fill="currentColor" />
        <circle cx="32" cy="9" r="1.4" fill="currentColor" />
        <circle cx="88" cy="9" r="1.4" fill="currentColor" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/55 to-white/75" />
    </div>
  );
}

export function CampaignModal({
  open,
  onClose,
  onStartChapterBattle,
}: CampaignModalProps) {
  const [config, setConfig] = useState<CampaignConfig>(DEFAULT_CAMPAIGN_CONFIG);
  const [progress, setProgress] = useState<CampaignProgress>(() => loadCampaignProgress());
  const [view, setView] = useState<CampaignView>(() =>
    loadCampaignProgress().prologueSeen ? 'map' : 'prologue'
  );
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    DEFAULT_CAMPAIGN_CONFIG.chapters[0]?.id ?? ''
  );
  const [lineIdx, setLineIdx] = useState(0);
  const [pendingChoice, setPendingChoice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [revealedChars, setRevealedChars] = useState(0);
  const [autoMode, setAutoMode] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [showVnMenu, setShowVnMenu] = useState(false);
  const [fsActive, setFsActive] = useState(() => isFullscreen());
  const [fadeCurtainOpacity, setFadeCurtainOpacity] = useState(0);
  const [flashKey, setFlashKey] = useState(0);

  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeBgmUrlRef = useRef<string | null>(null);
  const transitionLockRef = useRef(false);
  const fadeTimerRef = useRef<number[]>([]);

  useEffect(() => {
    if (!open) {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current = null;
        activeBgmUrlRef.current = null;
      }
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
      return;
    }

    const loaded = loadCampaignProgress();
    setProgress(loaded);
    setLineIdx(0);
    setAutoMode(false);
    setShowBacklog(false);
    setShowVnMenu(false);
    setFadeCurtainOpacity(1);
    const openT = window.setTimeout(() => setFadeCurtainOpacity(0), 60);
    fadeTimerRef.current.push(openT);
    if (loaded.pendingVictoryChapterId) {
      setSelectedChapterId(loaded.pendingVictoryChapterId);
      setView('post_dialogue');
    } else {
      setView(loaded.prologueSeen ? 'map' : 'prologue');
    }

    let cancelled = false;
    fetch('/api/campaign')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { campaign?: CampaignConfig } | null) => {
        if (!cancelled && d?.campaign) {
          const clean = sanitizeCampaignConfig(d.campaign);
          setConfig(clean);
          setSelectedChapterId((prev) =>
            clean.chapters.some((c) => c.id === prev)
              ? prev
              : clean.chapters[0]?.id ?? ''
          );
          if (
            loaded.pendingVictoryChapterId &&
            !clean.chapters.some((c) => c.id === loaded.pendingVictoryChapterId)
          ) {
            setView(loaded.prologueSeen ? 'map' : 'prologue');
          }
        }
      })
      .catch(() => {
        // fallback to default
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const chapters = config.chapters;
  const selectedChapter: CampaignChapter | null =
    chapters.find((c) => c.id === selectedChapterId) ?? chapters[0] ?? null;

  const activeDialogueLines =
    view === 'prologue'
      ? config.prologue
      : view === 'pre_dialogue'
        ? selectedChapter?.preBattleDialogue ?? null
        : view === 'post_dialogue'
          ? selectedChapter?.postBattleDialogue ?? null
          : null;

  const currentLine = activeDialogueLines
    ? activeDialogueLines[Math.min(lineIdx, Math.max(0, activeDialogueLines.length - 1))]
    : null;

  const desiredBgmUrl = !open
    ? null
    : view === 'prologue'
      ? config.prologueBgmUrl ?? null
      : view === 'pre_dialogue' || view === 'post_dialogue' || view === 'reward'
        ? selectedChapter?.bgmUrl ?? config.prologueBgmUrl ?? null
        : config.prologueBgmUrl ?? null;

  // Manage BGM playback
  useEffect(() => {
    if (!open || muted || !desiredBgmUrl) {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        if (!desiredBgmUrl || !open) {
          bgmAudioRef.current = null;
          activeBgmUrlRef.current = null;
        }
      }
      return;
    }

    if (activeBgmUrlRef.current === desiredBgmUrl && bgmAudioRef.current) {
      bgmAudioRef.current.muted = muted;
      void bgmAudioRef.current.play().catch(() => {});
      return;
    }

    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
    }
    const bgm = new Audio(desiredBgmUrl);
    bgm.loop = true;
    bgm.volume = Math.max(0, Math.min(1, 0.35 * sfx.getMixer().bgm));
    bgmAudioRef.current = bgm;
    activeBgmUrlRef.current = desiredBgmUrl;
    void bgm.play().catch(() => {});
  }, [open, muted, desiredBgmUrl]);

  // Live sync with global Audio Mixer
  useEffect(() => {
    const unsub = sfx.onMixerChange((mixer, globalMuted) => {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.volume = globalMuted
          ? 0
          : Math.max(0, Math.min(1, 0.35 * mixer.bgm));
      }
      if (voiceAudioRef.current) {
        voiceAudioRef.current.volume = globalMuted
          ? 0
          : Math.max(0, Math.min(1, 0.85 * mixer.voice));
      }
    });
    return unsub;
  }, []);

  // Manage per-line Voice Line playback
  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }
    if (!open || muted || sfx.isMuted() || !currentLine?.voiceUrl) return;
    const voice = new Audio(currentLine.voiceUrl);
    voice.volume = Math.max(0, Math.min(1, 0.85 * sfx.getMixer().voice));
    voiceAudioRef.current = voice;
    void voice.play().catch(() => {});
  }, [open, muted, view, lineIdx, currentLine?.voiceUrl]);

  useEffect(() => {
    const syncFs = () => setFsActive(isFullscreen());
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  useEffect(() => {
    return () => {
      bgmAudioRef.current?.pause();
      voiceAudioRef.current?.pause();
      for (const id of fadeTimerRef.current) window.clearTimeout(id);
      fadeTimerRef.current = [];
      transitionLockRef.current = false;
    };
  }, []);

  const transitionToIndex = useCallback(
    (nextIdx: number, lines: CampaignDialogueLine[]) => {
      if (transitionLockRef.current) return;
      const cur = lines[Math.min(lineIdx, Math.max(0, lines.length - 1))];
      const nxt = lines[nextIdx];
      if (!nxt) return;

      const curMode = cur?.mode ?? 'standard';
      const nxtMode = nxt.mode ?? 'standard';
      const needsFadeBlack =
        nxt.transition === 'fade_black' ||
        curMode !== nxtMode ||
        (Boolean(nxt.bgUrl) && nxt.bgUrl !== cur?.bgUrl);

      if (nxt.transition === 'flash') {
        setFlashKey((k) => k + 1);
      }

      if (needsFadeBlack) {
        transitionLockRef.current = true;
        setFadeCurtainOpacity(1);
        const t1 = window.setTimeout(() => {
          setLineIdx(nextIdx);
          const t2 = window.setTimeout(() => {
            setFadeCurtainOpacity(0);
            transitionLockRef.current = false;
          }, 90);
          fadeTimerRef.current.push(t2);
        }, 320);
        fadeTimerRef.current.push(t1);
      } else {
        setLineIdx(nextIdx);
      }
    },
    [lineIdx]
  );

  const isVnScene =
    open &&
    (view === 'prologue' || view === 'pre_dialogue' || view === 'post_dialogue') &&
    Boolean(activeDialogueLines && currentLine);
  const fullLineText = currentLine?.text ?? '';
  const isTypingFinished = revealedChars >= fullLineText.length;

  // Typewriter reveal per line (smooth 16ms/char)
  useEffect(() => {
    if (!isVnScene) return;
    setRevealedChars(0);
    if (!fullLineText) return;
    const timer = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= fullLineText.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 16);
    return () => window.clearInterval(timer);
  }, [isVnScene, view, lineIdx, fullLineText]);

  const finishPrologue = useCallback(() => {
    transitionLockRef.current = true;
    setFadeCurtainOpacity(1);
    const t = window.setTimeout(() => {
      const next: CampaignProgress = { ...progress, prologueSeen: true };
      setProgress(next);
      saveCampaignProgress(next);
      setAutoMode(false);
      setView('map');
      setFadeCurtainOpacity(0);
      transitionLockRef.current = false;
    }, 300);
    fadeTimerRef.current.push(t);
  }, [progress]);

  const launchBattle = useCallback(() => {
    if (!selectedChapter) return;
    const next: CampaignProgress = {
      ...progress,
      activeChapterId: selectedChapter.id,
      lastBattleOutcome: null,
    };
    setProgress(next);
    saveCampaignProgress(next);
    setAutoMode(false);
    onClose();
    onStartChapterBattle({
      chapter: selectedChapter,
      orchestratorName: config.orchestratorName || 'Orchestrator',
      orchestratorFactionId:
        selectedChapter.orchestratorFactionId ||
        config.orchestratorFactionId ||
        'faction_orchestrator',
      botFactionId: selectedChapter.botFactionId || 'faction_kosemen',
      botName: selectedChapter.botName || selectedChapter.enemyName || 'Bot Vilia',
      botDifficulty: selectedChapter.botDifficulty ?? 'tactical',
    });
  }, [progress, selectedChapter, config, onClose, onStartChapterBattle]);

  const completeChapterAndClaim = useCallback(() => {
    if (!selectedChapter) return;
    const completed = new Set(progress.completedChapterIds);
    completed.add(selectedChapter.id);
    const unlocked = new Set(progress.unlockedCardIds);
    unlocked.add(selectedChapter.rewardCard.id);
    const nextChoices = { ...progress.choices };
    if (selectedChapter.storyChoice && pendingChoice) {
      nextChoices[selectedChapter.storyChoice.choiceKey] = pendingChoice;
    }
    const next: CampaignProgress = {
      ...progress,
      prologueSeen: true,
      completedChapterIds: Array.from(completed),
      unlockedCardIds: Array.from(unlocked),
      choices: nextChoices,
      activeChapterId: null,
      pendingVictoryChapterId: null,
      lastBattleOutcome: null,
    };
    setProgress(next);
    saveCampaignProgress(next);
    setAutoMode(false);
    setView('reward');
  }, [progress, selectedChapter, pendingChoice]);

  const handleVnAdvance = useCallback(() => {
    if (!activeDialogueLines || !currentLine || transitionLockRef.current) return;
    if (revealedChars < fullLineText.length) {
      setRevealedChars(fullLineText.length);
      return;
    }
    const isLastLine = lineIdx >= activeDialogueLines.length - 1;
    if (!isLastLine) {
      transitionToIndex(lineIdx + 1, activeDialogueLines);
      return;
    }
    if (view === 'prologue') {
      finishPrologue();
    } else if (view === 'pre_dialogue') {
      launchBattle();
    } else if (view === 'post_dialogue') {
      if (selectedChapter?.storyChoice && !pendingChoice) return;
      completeChapterAndClaim();
    }
  }, [
    activeDialogueLines,
    currentLine,
    revealedChars,
    fullLineText.length,
    lineIdx,
    view,
    transitionToIndex,
    finishPrologue,
    launchBattle,
    selectedChapter,
    pendingChoice,
    completeChapterAndClaim,
  ]);

  // Auto-advance timer when Auto mode is enabled
  useEffect(() => {
    if (!isVnScene || !autoMode || !isTypingFinished || showBacklog || showVnMenu) {
      return;
    }
    if (!activeDialogueLines) return;
    const isLastLine = lineIdx >= activeDialogueLines.length - 1;
    if (
      isLastLine &&
      (view === 'pre_dialogue' ||
        (view === 'post_dialogue' && Boolean(selectedChapter?.storyChoice)))
    ) {
      return;
    }
    const t = window.setTimeout(() => {
      handleVnAdvance();
    }, 2400);
    return () => window.clearTimeout(t);
  }, [
    isVnScene,
    autoMode,
    isTypingFinished,
    showBacklog,
    showVnMenu,
    activeDialogueLines,
    lineIdx,
    view,
    selectedChapter,
    handleVnAdvance,
  ]);

  // Keyboard support for classic VN play (Space/Enter to advance, Esc to close overlays)
  useEffect(() => {
    if (!isVnScene) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showBacklog) setShowBacklog(false);
        else if (showVnMenu) setShowVnMenu(false);
        return;
      }
      if (showBacklog || showVnMenu) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleVnAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVnScene, showBacklog, showVnMenu, handleVnAdvance]);

  if (!open) return null;

  const isChapterUnlocked = (chapterIndex: number): boolean => {
    if (chapterIndex <= 0) return true;
    const prev = chapters[chapterIndex - 1];
    return prev ? progress.completedChapterIds.includes(prev.id) : true;
  };

  const updateProgress = (next: CampaignProgress) => {
    setProgress(next);
    saveCampaignProgress(next);
  };

  const openChapter = (chapter: CampaignChapter, idx: number) => {
    if (!isChapterUnlocked(idx)) return;
    setSelectedChapterId(chapter.id);
    setLineIdx(0);
    setAutoMode(false);
    setPendingChoice(
      chapter.storyChoice ? progress.choices[chapter.storyChoice.choiceKey] ?? null : null
    );
    setView('pre_dialogue');
  };

  const startPostDialogue = (chapter: CampaignChapter) => {
    setSelectedChapterId(chapter.id);
    setLineIdx(0);
    setAutoMode(false);
    setPendingChoice(
      chapter.storyChoice ? progress.choices[chapter.storyChoice.choiceKey] ?? null : null
    );
    setView('post_dialogue');
  };

  const pendingVictoryChapter = progress.pendingVictoryChapterId
    ? chapters.find((c) => c.id === progress.pendingVictoryChapterId) ?? null
    : null;

  const unlockedCards = chapters
    .filter((c) => progress.unlockedCardIds.includes(c.rewardCard.id))
    .map((c) => c.rewardCard);

  // Full-Screen Visual Novel Scene Renderer (Classic Ren'Py / Dynamic VN Engine)
  if (
    (view === 'prologue' || view === 'pre_dialogue' || view === 'post_dialogue') &&
    activeDialogueLines &&
    currentLine
  ) {
    const isLast = lineIdx >= activeDialogueLines.length - 1;
    const curMode = currentLine.mode ?? 'standard';
    const isBlackNarration = curMode === 'narration_black';
    const sceneBg = isBlackNarration
      ? undefined
      : resolveSceneBg(
          activeDialogueLines,
          lineIdx,
          view === 'prologue'
            ? config.prologueBgUrl
            : selectedChapter?.bgUrl || config.prologueBgUrl
        );

    const stageActors = computeStageActors(
      activeDialogueLines,
      lineIdx,
      config,
      selectedChapter
    );
    const matchedSpeakerChar =
      (currentLine.characterId
        ? config.characters?.find((c) => c.id === currentLine.characterId)
        : undefined) ??
      config.characters?.find(
        (c) => c.name.toLowerCase() === currentLine.speaker.toLowerCase()
      );
    const visibleText = currentLine.text.slice(0, revealedChars);

    const sceneLabel =
      view === 'prologue'
        ? currentLine.role || 'Adegan I — Ruang Sidang Batu Hitam'
        : view === 'pre_dialogue'
          ? `Babak ${selectedChapter?.number ?? 1} • ${selectedChapter?.title ?? ''}`
          : `Epilog ${selectedChapter?.number ?? 1} • ${selectedChapter?.title ?? ''}`;

    const onSkip = () => {
      setAutoMode(false);
      if (view === 'prologue') {
        finishPrologue();
      } else if (view === 'pre_dialogue') {
        launchBattle();
      } else {
        setLineIdx(activeDialogueLines.length - 1);
        setRevealedChars(activeDialogueLines[activeDialogueLines.length - 1].text.length);
      }
    };

    const replayVoice = () => {
      if (!currentLine.voiceUrl) return;
      if (voiceAudioRef.current) voiceAudioRef.current.pause();
      const v = new Audio(currentLine.voiceUrl);
      v.volume = 0.85;
      voiceAudioRef.current = v;
      void v.play().catch(() => {});
    };

    const renderBottomNavAndMenu = () => (
      <>
        <div
          className="relative max-w-4xl mx-auto px-6 pt-1.5 flex items-center justify-center flex-wrap gap-x-4 sm:gap-x-6 gap-y-1 text-xs sm:text-[13px] font-gothic tracking-wide text-white/75"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setAutoMode((a) => !a)}
            className={`hover:text-white transition cursor-pointer ${
              autoMode ? 'text-[#E5C07B] underline underline-offset-4' : ''
            }`}
          >
            Auto
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="hover:text-white transition cursor-pointer"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => setShowBacklog(true)}
            className="hover:text-white transition cursor-pointer"
          >
            Backlog
          </button>
          {currentLine.voiceUrl && (
            <button
              type="button"
              onClick={replayVoice}
              className="hover:text-[#93C5FD] transition cursor-pointer"
            >
              Voice
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (fsActive) void exitFullscreen();
              else void enterFullscreenLandscape();
            }}
            className="hover:text-white transition cursor-pointer"
          >
            Fullscreen
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="hover:text-white transition cursor-pointer"
          >
            {muted ? 'Suara: Off' : 'Suara: On'}
          </button>
          <AudioMixerButton placement="up" compact />
          {view !== 'prologue' && (
            <button
              type="button"
              onClick={() => {
                setAutoMode(false);
                setView('map');
              }}
              className="hover:text-white transition cursor-pointer"
            >
              Peta
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowVnMenu((m) => !m);
          }}
          className="fixed right-3 sm:right-5 bottom-2.5 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/85 hover:bg-[#1F1B1B] border border-white/30 flex items-center justify-center text-white/85 hover:text-white transition cursor-pointer shadow-lg"
          aria-label="Menu Visual Novel"
        >
          <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </>
    );

    return (
      <div
        className="fixed inset-0 z-50 bg-black text-[#F5F3EE] overflow-hidden select-none"
        onClick={() => {
          if (!showBacklog && !showVnMenu) handleVnAdvance();
        }}
      >
        {/* Background Layer (Hidden during Black-Screen Center Narration) */}
        {!isBlackNarration && (
          <>
            {sceneBg ? (
              <img
                src={sceneBg}
                alt=""
                className="pointer-events-none absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, #161215 0%, #1C1618 45%, #0B090A 100%)',
                }}
              />
            )}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.04) 45%, rgba(0,0,0,0.68) 100%)',
              }}
            />
          </>
        )}

        {/* Quiet Top-Left Scene Watermark */}
        <div className="pointer-events-none absolute top-3 left-4 sm:top-4 sm:left-6 z-10 text-[11px] font-serif tracking-wide text-white/45 drop-shadow">
          {sceneLabel}
        </div>

        {/* Dynamic Auto-Sliding Character Portrait Stage */}
        {!isBlackNarration && stageActors.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            {stageActors.map((actor) => {
              const { slotStyle, imgStyle } = getStageActorStyle(actor);
              return (
                <div
                  key={actor.key}
                  style={slotStyle}
                  className={`vn-sprite-enter absolute h-[84%] w-[38%] sm:w-[34%] -translate-x-1/2 flex items-end justify-center transition-all duration-500 ease-out ${
                    actor.isActive
                      ? 'opacity-100 brightness-105 scale-[1.02] z-20'
                      : 'opacity-40 brightness-[0.65] scale-95 z-10'
                  }`}
                >
                  {actor.spriteUrl ? (
                    <img
                      src={actor.spriteUrl}
                      alt={actor.name}
                      style={imgStyle}
                      className="max-h-full w-auto object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.9)]"
                    />
                  ) : (
                    <div
                      style={imgStyle}
                      className="pb-24 sm:pb-28 flex flex-col items-center text-center opacity-80"
                    >
                      {actor.accent === 'orchestrator' || actor.isMc ? (
                        <Crown className="w-16 h-16 sm:w-24 sm:h-24 text-[#D4A351]/75 stroke-[1.2] drop-shadow-[0_6px_18px_rgba(0,0,0,0.95)]" />
                      ) : actor.accent === 'enemy' ? (
                        <Swords className="w-16 h-16 sm:w-24 sm:h-24 text-[#FCA5A5]/75 stroke-[1.2] drop-shadow-[0_6px_18px_rgba(0,0,0,0.95)]" />
                      ) : (
                        <Sparkles className="w-16 h-16 sm:w-24 sm:h-24 text-[#93C5FD]/75 stroke-[1.2] drop-shadow-[0_6px_18px_rgba(0,0,0,0.95)]" />
                      )}
                      <span
                        className={`mt-2 font-gothic text-lg sm:text-2xl tracking-wider drop-shadow ${getSpeakerNameColor(
                          actor.accent
                        )}`}
                      >
                        {actor.name}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Black-Screen Center Narration Mode (Full black canvas + centered narrative text) */}
        {isBlackNarration ? (
          <>
            <div
              key={`black_${lineIdx}`}
              className="vn-text-fade relative z-20 h-full flex flex-col items-center justify-center px-6 sm:px-14 pb-16"
            >
              <div className="w-full max-w-3xl space-y-6">
                <VnOrnamentRule />
                <div className="py-4 sm:py-6 text-center space-y-2">
                  {currentLine.role && (
                    <div className="text-[11px] uppercase tracking-[0.26em] text-white/45 font-serif">
                      {currentLine.role}
                    </div>
                  )}
                  <p className="text-base sm:text-xl md:text-2xl leading-relaxed sm:leading-loose font-serif text-[#F5F3EE]">
                    {visibleText}
                    {isTypingFinished && (
                      <span className="inline-block w-1.5 h-1.5 ml-2 align-middle bg-[#F5F3EE] animate-pulse" />
                    )}
                  </p>
                </div>
                <VnOrnamentRule />
              </div>
            </div>

            <div className="absolute inset-x-0 bottom-0 z-20 pb-3">
              {renderBottomNavAndMenu()}
            </div>
          </>
        ) : (
          /* Standard & CG-Focus Bottom Translucent Visual Novel Dialogue Band */
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/94 via-black/82 to-black/68 pt-1 pb-2.5 sm:pb-3">
            <div className="px-4 sm:px-10">
              <VnOrnamentRule />
            </div>

            <div className="max-w-4xl mx-auto px-5 sm:px-10 py-2.5 sm:py-3.5 min-h-[78px] sm:min-h-[92px] flex flex-col justify-center">
              {currentLine.accent !== 'narrator' && (
                <div className="flex items-baseline gap-2 mb-1">
                  <span
                    className={`font-serif font-bold text-sm sm:text-base tracking-wide ${
                      matchedSpeakerChar?.nameColor
                        ? ''
                        : getSpeakerNameColor(currentLine.accent)
                    }`}
                    style={
                      matchedSpeakerChar?.nameColor
                        ? { color: matchedSpeakerChar.nameColor }
                        : undefined
                    }
                  >
                    {currentLine.speaker}
                  </span>
                  {currentLine.role && (
                    <span className="text-[11px] font-serif italic text-white/45">
                      — {currentLine.role}
                    </span>
                  )}
                </div>
              )}

              <p className="text-sm sm:text-base md:text-[18px] leading-relaxed font-serif text-[#F5F3EE] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {visibleText}
                {isTypingFinished && (
                  <span className="inline-block w-1.5 h-1.5 ml-1.5 align-middle bg-[#F5F3EE] animate-pulse" />
                )}
              </p>
            </div>

            <div className="px-4 sm:px-10">
              <VnOrnamentRule />
            </div>

            {renderBottomNavAndMenu()}
          </div>
        )}

        {/* Centered Classic VN Action / Choice Strips (only on final pre/post line once revealed) */}
        {isLast && isTypingFinished && view === 'pre_dialogue' && selectedChapter && (
          <div
            className="absolute inset-x-0 bottom-[168px] sm:bottom-[186px] z-30 flex flex-col items-center gap-2 px-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={launchBattle}
              className="w-full max-w-md bg-black/82 hover:bg-[#1E1415]/92 border-y border-white/45 hover:border-[#D4A351] py-2.5 px-6 text-center font-serif text-sm sm:text-base tracking-wide text-[#FFFDF7] transition cursor-pointer shadow-lg"
            >
              Mulai Pertempuran — {config.orchestratorName} vs{' '}
              {selectedChapter.botName || selectedChapter.enemyName}
            </button>
            {progress.completedChapterIds.includes(selectedChapter.id) && (
              <button
                type="button"
                onClick={() => startPostDialogue(selectedChapter)}
                className="w-full max-w-sm bg-black/75 hover:bg-black/90 border-y border-white/25 hover:border-white/60 py-1.5 px-5 text-center font-serif text-xs sm:text-sm text-[#E5C07B] transition cursor-pointer"
              >
                Putar Ulang Epilog Babak Ini
              </button>
            )}
          </div>
        )}

        {isLast && isTypingFinished && view === 'post_dialogue' && selectedChapter && (
          <div
            className="absolute inset-x-0 bottom-[168px] sm:bottom-[186px] z-30 flex flex-col items-center gap-2 px-4"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedChapter.storyChoice && (
              <>
                <div className="text-xs font-serif tracking-wide text-[#E5C07B] bg-black/75 px-4 py-1 border-y border-white/20">
                  {selectedChapter.storyChoice.prompt}
                </div>
                {selectedChapter.storyChoice.options.map((opt) => {
                  const active = pendingChoice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPendingChoice(opt.id)}
                      className={`w-full max-w-lg py-2 px-5 text-center border-y transition cursor-pointer ${
                        active
                          ? 'bg-[#2A1B14]/92 border-[#D4A351] text-[#FFFDF7]'
                          : 'bg-black/80 hover:bg-black/92 border-white/35 text-[#E5E7EB]'
                      }`}
                    >
                      <div className="font-serif text-xs sm:text-sm font-semibold">
                        {opt.label}
                      </div>
                      {opt.desc && (
                        <div className="text-[10px] text-white/65 mt-0.5">{opt.desc}</div>
                      )}
                    </button>
                  );
                })}
              </>
            )}

            {(!selectedChapter.storyChoice || pendingChoice) && (
              <button
                type="button"
                onClick={completeChapterAndClaim}
                className="w-full max-w-md bg-black/85 hover:bg-[#1E1415]/95 border-y border-[#D4A351]/80 py-2.5 px-6 text-center font-serif text-sm sm:text-base tracking-wide text-[#FDE68A] transition cursor-pointer shadow-lg"
              >
                Selesaikan Babak &amp; Klaim Kartu Karakter
              </button>
            )}
          </div>
        )}

        {/* Floating Minimalist Menu */}
        {showVnMenu && (
          <div
            className="absolute right-4 bottom-16 z-40 w-52 bg-black/92 border border-white/25 py-1.5 font-serif text-xs text-white/90 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setShowVnMenu(false);
                setView('map');
              }}
              className="w-full text-left px-4 py-2 hover:bg-white/10 cursor-pointer"
            >
              Peta Babak Benua Vilia
            </button>
            <button
              type="button"
              onClick={() => {
                setShowVnMenu(false);
                setLineIdx(0);
                setView('prologue');
              }}
              className="w-full text-left px-4 py-2 hover:bg-white/10 cursor-pointer"
            >
              Putar Ulang Prolog
            </button>
            <button
              type="button"
              onClick={() => {
                setShowVnMenu(false);
                onClose();
              }}
              className="w-full text-left px-4 py-2 text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
            >
              Keluar ke Beranda
            </button>
          </div>
        )}

        {/* Dialogue Backlog Overlay */}
        {showBacklog && (
          <div
            className="absolute inset-0 z-40 bg-black/90 backdrop-blur-sm flex flex-col p-5 sm:p-10 overflow-hidden"
            onClick={(e) => {
              e.stopPropagation();
              setShowBacklog(false);
            }}
          >
            <div
              className="max-w-3xl w-full mx-auto flex-1 min-h-0 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/25 pb-2.5 mb-3">
                <h3 className="font-gothic text-xl text-[#E5C07B]">
                  Catatan Dialog (Backlog)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBacklog(false)}
                  className="text-xs font-serif text-white/75 hover:text-white cursor-pointer"
                >
                  Tutup [Esc]
                </button>
              </div>
              <div className="flex-1 overflow-y-auto slim-scroll space-y-3 pr-2 font-serif">
                {activeDialogueLines.slice(0, lineIdx + 1).map((item, idx) => (
                  <div key={`${item.id}_${idx}`} className="border-b border-white/10 pb-2">
                    {item.accent !== 'narrator' && (
                      <div className={`text-xs font-bold ${getSpeakerNameColor(item.accent)}`}>
                        {item.speaker}
                      </div>
                    )}
                    <div className="text-sm text-[#F5F3EE]/90 leading-relaxed mt-0.5">
                      {item.text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Impact Flash Overlay */}
        {flashKey > 0 && (
          <div
            key={flashKey}
            className="vn-flash-burst pointer-events-none fixed inset-0 z-[55] bg-white"
          />
        )}

        {/* Smooth Fade-to-Black Transition Curtain */}
        <div
          className="pointer-events-none fixed inset-0 z-[60] bg-black transition-opacity duration-500 ease-in-out"
          style={{ opacity: fadeCurtainOpacity }}
        />
      </div>
    );
  }

  // Chapter Map & Reward Modal View
  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] rounded-2xl border-2 border-[#A6834B]/80 bg-[#141213] text-[#FFFDF7] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-[#551414] bg-gradient-to-r from-[#1D1416] via-[#161314] to-[#121011] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.22em] text-[#D4A351] font-semibold">
              Mode Campaign • {config.orchestratorName} &amp; {config.exyName}
            </div>
            <h2 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-tight truncate">
              {config.title} ({progress.completedChapterIds.length}/{chapters.length} Babak)
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-[#3C3C3C] hover:border-[#A6834B] bg-[#1A1616] p-1.5 text-[#D9D9D9] cursor-pointer"
              title={muted ? 'Aktifkan Suara' : 'Bisukan Suara'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#3C3C3C] hover:border-[#7E2422] bg-[#1A1616] p-1.5 text-[#D9D9D9] hover:text-white cursor-pointer"
              aria-label="Tutup Campaign"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {view === 'reward' && selectedChapter ? (
          <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 sm:p-6 flex flex-col items-center justify-center text-center gap-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#143320] border border-[#4ADE80]/60 text-[#86EFAC] text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" />
              Chapter {selectedChapter.number} Selesai — Kontrak Baru Terikat!
            </div>

            <div className="w-full max-w-md rounded-2xl border-2 border-[#D4A351] bg-gradient-to-b from-[#231915] to-[#141213] p-4 shadow-2xl text-left space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest text-[#D4A351] font-bold">
                  {selectedChapter.rewardCard.element} • Kartu Karakter Campaign
                </span>
                <span className="px-2 py-0.5 rounded bg-[#7E2422] text-[#FFFDF7] font-mono text-xs font-bold">
                  PWR {selectedChapter.rewardCard.power}
                </span>
              </div>
              <h3 className="font-gothic text-xl text-[#FFFDF7]">
                {selectedChapter.rewardCard.name}
              </h3>
              <div className="text-xs text-[#FDE68A] font-medium">
                {selectedChapter.rewardCard.title}
              </div>
              <p className="text-xs text-[#D9D9D9]/90 bg-[#181415] border border-[#3C3C3C] rounded-lg p-2">
                {selectedChapter.rewardCard.skillSummary}
              </p>
              {selectedChapter.rewardCard.lore && (
                <p className="text-[11px] italic text-[#D9D9D9]/70">
                  “{selectedChapter.rewardCard.lore}”
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setView('map')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7E2422] to-[#92400E] border border-[#D4A351] px-5 py-2 text-sm font-bold text-[#FFFDF7] cursor-pointer shadow-lg"
            >
              Kembali ke Peta Benua Vilia
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-8 space-y-2.5">
              {pendingVictoryChapter && (
                <div className="rounded-xl border border-[#4ADE80]/70 bg-[#13261B] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#BBF7D0]">
                    Kemenangan tercatat! Klaim hadiah dan lanjutkan Epilog <strong>Chapter {pendingVictoryChapter.number}: {pendingVictoryChapter.title}</strong>.
                  </div>
                  <button
                    type="button"
                    onClick={() => startPostDialogue(pendingVictoryChapter)}
                    className="rounded-lg bg-[#166534] hover:bg-[#15803D] border border-[#4ADE80]/60 px-3 py-1 text-xs font-bold text-[#FFFDF7] cursor-pointer"
                  >
                    Buka Epilog &amp; Klaim Kartu
                  </button>
                </div>
              )}

              {!pendingVictoryChapter && progress.lastBattleOutcome === 'lost' && (
                <div className="rounded-xl border border-[#F87171]/60 bg-[#261315] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#FECACA]">
                    Pertempuran sebelumnya belum berhasil dimenangkan — atur ulang strategi Kontrakmu bersama {config.exyName} dan coba lagi!
                  </div>
                  <button
                    type="button"
                    onClick={() => updateProgress({ ...progress, lastBattleOutcome: null })}
                    className="text-[11px] text-[#FECACA]/80 hover:text-white underline cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-widest text-[#D4A351] font-bold">
                  Peta Perjalanan Benua Vilia
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLineIdx(0);
                    setView('prologue');
                  }}
                  className="text-[11px] text-[#D9D9D9]/80 hover:text-[#FDE68A] underline cursor-pointer"
                >
                  Putar Ulang Prolog Black Gate
                </button>
              </div>

              <div className="space-y-2">
                {/* Adegan I / Prolog Utama Card */}
                <button
                  type="button"
                  onClick={() => {
                    setLineIdx(0);
                    setView('prologue');
                  }}
                  className="w-full text-left rounded-xl border border-[#D4A351]/80 bg-gradient-to-r from-[#221719] to-[#161314] hover:border-[#FDE68A] p-3.5 transition flex items-start justify-between gap-3 cursor-pointer shadow-lg"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#7E2422] text-[#FFFDF7]">
                        Bab 1 • Adegan I
                      </span>
                      <span className="text-[10px] text-[#E5C07B]">
                        Ruang Sidang Batu Hitam, Kingdom of Camelot
                      </span>
                    </div>
                    <div className="font-gothic text-base sm:text-lg text-[#FFFDF7]">
                      Sesuatu yang Merangkak dari Kabut
                    </div>
                    <p className="text-[11px] text-[#D9D9D9]/80">
                      Pertemuan Orchestrator &amp; Exy dengan Raja Arthur mengenai ancaman kabut Natu&apos;s Black Sea, Deep One, dan Crawling Symbiote.
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#D4A351] shrink-0 mt-1" />
                </button>

                {chapters.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#551414] bg-[#161213] p-4 text-center space-y-1">
                    <div className="text-xs font-semibold text-[#D4A351]">
                      Adegan &amp; Pertempuran Berikutnya Sedang Disusun
                    </div>
                    <p className="text-[11px] text-[#D9D9D9]/65">
                      Adegan lanjut &amp; battle chapter dapat ditambahkan bertahap melalui tab <strong>Storytelling</strong> di Admin Studio.
                    </p>
                  </div>
                ) : (
                  chapters.map((ch, idx) => {
                  const unlocked = isChapterUnlocked(idx);
                  const completed = progress.completedChapterIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => openChapter(ch, idx)}
                      className={`w-full text-left rounded-xl border p-3 transition flex items-start justify-between gap-3 ${
                        unlocked
                          ? completed
                            ? 'border-[#4ADE80]/50 bg-[#142019] hover:border-[#D4A351] cursor-pointer'
                            : 'border-[#A6834B]/70 bg-[#1B1617] hover:border-[#FDE68A] cursor-pointer shadow'
                          : 'border-[#2E2A2A] bg-[#121011] opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#2B1214] text-[#FCA5A5]">
                            Chapter {ch.number}
                          </span>
                          <span className="text-[10px] text-[#D4A351]">{ch.region}</span>
                          {completed && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-[#86EFAC] font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Selesai
                            </span>
                          )}
                        </div>
                        <div className="font-gothic text-base sm:text-lg text-[#FFFDF7]">
                          {ch.title}
                        </div>
                        <p className="text-[11px] text-[#D9D9D9]/75">{ch.subtitle}</p>
                        <div className="text-[10px] text-[#FDE68A]/90">
                          Hadiah Kontrak: <strong>{ch.rewardCard.name}</strong> (PWR {ch.rewardCard.power})
                        </div>
                      </div>

                      <div className="shrink-0 mt-1">
                        {unlocked ? (
                          <ChevronRight className="w-5 h-5 text-[#D4A351]" />
                        ) : (
                          <Lock className="w-4 h-4 text-[#71717A]" />
                        )}
                      </div>
                    </button>
                  );
                }))}
              </div>
            </div>

            <div className="lg:col-span-4 rounded-xl border border-[#3C3C3C] bg-[#181415] p-3 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]">
                  <Shield className="w-4 h-4 text-[#D4A351]" />
                  Kartu Kontrak {config.orchestratorName} ({unlockedCards.length}/{chapters.length})
                </div>

                {unlockedCards.length === 0 ? (
                  <p className="text-[11px] text-[#D9D9D9]/65 italic">
                    Selesaikan Chapter 1 bersama {config.exyName} untuk membuka kartu karakter pertamamu.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {unlockedCards.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-lg border border-[#A6834B]/50 bg-[#1D1716] p-2 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#FFFDF7] truncate">
                            {card.name}
                          </span>
                          <span className="text-[10px] font-mono text-[#FDE68A]">
                            {card.power}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#D9D9D9]/75">{card.skillSummary}</div>
                      </div>
                    ))}
                  </div>
                )}

                {Object.keys(progress.choices).length > 0 && (
                  <div className="pt-2 border-t border-[#3C3C3C]/70 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-[#D4A351] font-bold">
                      Jejak Takdir Vilia
                    </div>
                    {Object.entries(progress.choices).map(([k, val]) => (
                      <div key={k} className="text-[11px] text-[#E5E7EB]">
                        • Sikap Lembah Abu:{' '}
                        <span className="font-bold text-[#FDE68A] uppercase">{val}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const fresh = resetCampaignProgress();
                  setProgress(fresh);
                  setLineIdx(0);
                  setView('prologue');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3C3C3C] hover:border-[#7E2422] py-1.5 text-[11px] text-[#D9D9D9]/75 hover:text-[#FCA5A5] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Progres Campaign
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
