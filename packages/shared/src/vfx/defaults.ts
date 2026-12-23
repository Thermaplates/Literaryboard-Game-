import type {
  CustomVfxPreset,
  VfxAnimationStyle,
  VfxBuiltinSfx,
  VfxCategory,
  VfxDirection,
  VfxFlashTarget,
  VfxFrameAnchor,
  VfxLibraryConfig,
  VfxShape,
  VfxSlashSweepDir,
  VfxTimelineFrame,
  VfxTrajectory,
} from './types.js';

export const DEFAULT_VFX_PRESETS: CustomVfxPreset[] = [
  {
    id: 'vfx_golden_slash',
    name: 'Tebasan Emas Dinamis',
    description: 'Tebasan sabit bercahaya emas mengembang dari kecil ke besar dengan sprite tajam.',
    category: 'attack',
    shape: 'crescent_slash',
    animationStyle: 'small_to_large',
    primaryColor: '#FDE047',
    secondaryColor: '#F59E0B',
    coreColor: '#FFFDF7',
    durationMs: 560,
    radius: 82,
    thickness: 24,
    beats: 1,
    sparkCount: 16,
    shockwave: true,
    direction: 'right',
    spriteUrl: '/vfx/slash-golden.png',
    spriteScale: 1.0,
    sfxBuiltin: 'slash',
    sfxVolume: 0.85,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_excalibur_combo',
    name: 'Excalibur Kombo Tiga',
    description: 'Tiga tebasan emas beruntun berskala besar disertai gelombang kejut Ultimate.',
    category: 'ultimate',
    shape: 'triple_combo',
    animationStyle: 'small_to_large',
    primaryColor: '#FACC15',
    secondaryColor: '#F97316',
    coreColor: '#FFFBEB',
    durationMs: 920,
    radius: 108,
    thickness: 30,
    beats: 3,
    sparkCount: 28,
    shockwave: true,
    direction: 'both',
    spriteUrl: '/vfx/slash-golden.png',
    spriteScale: 1.25,
    sfxBuiltin: 'heavy_slash',
    sfxVolume: 0.95,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_crimson_cross',
    name: 'Tebasan Silang Merah',
    description: 'Dua bilah tebasan menyilang beruntun untuk serangan kritis dan eksekusi.',
    category: 'attack',
    shape: 'cross_slash',
    animationStyle: 'sweep_arc',
    primaryColor: '#FB7185',
    secondaryColor: '#E11D48',
    coreColor: '#FFE4E6',
    durationMs: 620,
    radius: 88,
    thickness: 22,
    beats: 2,
    sparkCount: 20,
    shockwave: true,
    direction: 'both',
    spriteUrl: '/vfx/slash-golden.png',
    spriteScale: 0.95,
    sfxBuiltin: 'slash',
    sfxVolume: 0.85,
    sfxPitch: 0.92,
    builtIn: true,
  },
  {
    id: 'vfx_arcane_comet',
    name: 'Komet Kosmik Arkana',
    description: 'Proyektil komet ungu bercahaya dengan jejak partikel dan ledakan area.',
    category: 'spell',
    shape: 'comet_burst',
    animationStyle: 'burst_out',
    primaryColor: '#C084FC',
    secondaryColor: '#8B5CF6',
    coreColor: '#FAF5FF',
    durationMs: 700,
    radius: 90,
    thickness: 22,
    beats: 1,
    sparkCount: 24,
    shockwave: true,
    direction: 'right',
    sfxBuiltin: 'magic',
    sfxVolume: 0.85,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_aegis_hex',
    name: 'Perisai Heksagon Aegis',
    description: 'Cincin segienam biru berlapis yang berdenyut melindungi unit atau barisan.',
    category: 'defense',
    shape: 'hex_shield',
    animationStyle: 'small_to_large',
    primaryColor: '#38BDF8',
    secondaryColor: '#0EA5E9',
    coreColor: '#E0F2FE',
    durationMs: 720,
    radius: 78,
    thickness: 16,
    beats: 1,
    sparkCount: 14,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'shield',
    sfxVolume: 0.85,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_sanctuary_pillars',
    name: 'Pilar Cahaya Pemulih',
    description: 'Berkas pilar zamrud naik ke langit dengan percikan kehidupan.',
    category: 'heal',
    shape: 'light_pillars',
    animationStyle: 'rise_up',
    primaryColor: '#34D399',
    secondaryColor: '#10B981',
    coreColor: '#ECFDF5',
    durationMs: 780,
    radius: 76,
    thickness: 20,
    beats: 1,
    sparkCount: 18,
    shockwave: false,
    direction: 'both',
    sfxBuiltin: 'heal',
    sfxVolume: 0.85,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_solar_buff',
    name: 'Gelombang Aura Surya',
    description: 'Cincin kejut keemasan mengembang dari tubuh unit untuk buff & penguatan tim.',
    category: 'buff',
    shape: 'shockwave_ring',
    animationStyle: 'burst_out',
    primaryColor: '#FACC15',
    secondaryColor: '#D97706',
    coreColor: '#FEFCE8',
    durationMs: 680,
    radius: 86,
    thickness: 18,
    beats: 2,
    sparkCount: 16,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'buff',
    sfxVolume: 0.8,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_scorch_flame',
    name: 'Letusan Api Scorch',
    description: 'Kobaran api membubung tinggi disertai bara panas dan gelombang ledak.',
    category: 'special',
    shape: 'flame_eruption',
    animationStyle: 'rise_up',
    primaryColor: '#F97316',
    secondaryColor: '#DC2626',
    coreColor: '#FEF08A',
    durationMs: 800,
    radius: 96,
    thickness: 28,
    beats: 2,
    sparkCount: 28,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'explosion',
    sfxVolume: 0.9,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_void_banish',
    name: 'Pusaran Lenyap Kehampaan',
    description: 'Pusaran spiral energi hampa menarik target menuju ketiadaan (Banish/Void).',
    category: 'special',
    shape: 'void_vortex',
    animationStyle: 'spiral_in',
    primaryColor: '#A855F7',
    secondaryColor: '#4C1D95',
    coreColor: '#F3E8FF',
    durationMs: 840,
    radius: 92,
    thickness: 20,
    beats: 1,
    sparkCount: 24,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'void',
    sfxVolume: 0.85,
    sfxPitch: 1.0,
    builtIn: true,
  },
  {
    id: 'vfx_execute_cleave',
    name: 'Eksekusi Belah Jiwa',
    description: 'Tebasan silang darah-emas bertekanan tinggi untuk Execute dan Judgement.',
    category: 'special',
    shape: 'cross_slash',
    animationStyle: 'small_to_large',
    primaryColor: '#EF4444',
    secondaryColor: '#FACC15',
    coreColor: '#FFFDF7',
    durationMs: 740,
    radius: 102,
    thickness: 28,
    beats: 2,
    sparkCount: 26,
    shockwave: true,
    direction: 'both',
    spriteUrl: '/vfx/slash-golden.png',
    spriteScale: 1.15,
    sfxBuiltin: 'heavy_slash',
    sfxVolume: 0.95,
    sfxPitch: 0.88,
    builtIn: true,
  },
  {
    id: 'vfx_enemy_rend',
    name: 'Cakaran Musuh',
    description: 'Tebasan sabit merah gelap cepat untuk serangan standar musuh.',
    category: 'attack',
    shape: 'crescent_slash',
    animationStyle: 'sweep_arc',
    primaryColor: '#F43F5E',
    secondaryColor: '#9F1239',
    coreColor: '#FFE4E6',
    durationMs: 520,
    radius: 78,
    thickness: 22,
    beats: 1,
    sparkCount: 14,
    shockwave: true,
    direction: 'left',
    sfxBuiltin: 'impact',
    sfxVolume: 0.8,
    sfxPitch: 0.95,
    builtIn: true,
  },
  {
    id: 'vfx_enemy_cataclysm',
    name: 'Gelombang Bencana Bos',
    description: 'Gelombang kejut merah gelap raksasa untuk serangan area musuh & bos raid.',
    category: 'attack',
    shape: 'shockwave_ring',
    animationStyle: 'burst_out',
    primaryColor: '#E11D48',
    secondaryColor: '#7F1D1D',
    coreColor: '#FECDD3',
    durationMs: 820,
    radius: 112,
    thickness: 26,
    beats: 2,
    sparkCount: 30,
    shockwave: true,
    direction: 'left',
    sfxBuiltin: 'thunder',
    sfxVolume: 0.9,
    sfxPitch: 0.9,
    builtIn: true,
  },
  {
    id: 'vfx_beast_claw',
    name: 'Cakaran Buas (Claw Rend)',
    description: '4 sobekan cakar melengkung sejajar beruntun menyayat target.',
    category: 'attack',
    shape: 'claw_rend',
    animationStyle: 'sweep_arc',
    primaryColor: '#FB7185',
    secondaryColor: '#BE123C',
    coreColor: '#FFE4E6',
    durationMs: 560,
    radius: 86,
    thickness: 22,
    beats: 1,
    sparkCount: 20,
    shockwave: true,
    direction: 'right',
    sfxBuiltin: 'slash',
    sfxVolume: 0.9,
    sfxPitch: 1.05,
    builtIn: true,
  },
  {
    id: 'vfx_sky_lightning',
    name: 'Sambaran Petir Langit',
    description: 'Kilat petir bercabang menghujam vertikal dari langit dengan kejut listrik.',
    category: 'spell',
    shape: 'lightning_strike',
    animationStyle: 'burst_out',
    primaryColor: '#38BDF8',
    secondaryColor: '#2563EB',
    coreColor: '#F0F9FF',
    durationMs: 580,
    radius: 94,
    thickness: 24,
    beats: 1,
    sparkCount: 24,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'thunder',
    sfxVolume: 0.92,
    sfxPitch: 1.1,
    builtIn: true,
  },
  {
    id: 'vfx_sonic_thrust',
    name: 'Tusukan Kilat Tombak',
    description: 'Tusukan tombak runcing berkecepatan tinggi dengan gelombang kejut sonik.',
    category: 'attack',
    shape: 'pierce_thrust',
    animationStyle: 'burst_out',
    primaryColor: '#FDE047',
    secondaryColor: '#EA580C',
    coreColor: '#FFFDF7',
    durationMs: 520,
    radius: 96,
    thickness: 22,
    beats: 1,
    sparkCount: 18,
    shockwave: true,
    direction: 'right',
    sfxBuiltin: 'heavy_slash',
    sfxVolume: 0.88,
    sfxPitch: 1.18,
    builtIn: true,
  },
  {
    id: 'vfx_frost_shatter',
    name: 'Ledakan Kristal Es',
    description: 'Bintang es membeku sejenak lalu meledak menjadi serpihan kristal tajam.',
    category: 'spell',
    shape: 'frost_shatter',
    animationStyle: 'small_to_large',
    primaryColor: '#67E8F9',
    secondaryColor: '#0284C7',
    coreColor: '#ECFEFF',
    durationMs: 700,
    radius: 90,
    thickness: 20,
    beats: 1,
    sparkCount: 22,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'magic',
    sfxVolume: 0.85,
    sfxPitch: 1.15,
    builtIn: true,
  },
  {
    id: 'vfx_devour_bite',
    name: 'Gigitan Taring Buas',
    description: 'Rahang taring atas dan bawah mengatup cepat meremukkan pertahanan lawan.',
    category: 'attack',
    shape: 'fang_bite',
    animationStyle: 'small_to_large',
    primaryColor: '#F43F5E',
    secondaryColor: '#881337',
    coreColor: '#FFF1F2',
    durationMs: 540,
    radius: 84,
    thickness: 24,
    beats: 1,
    sparkCount: 18,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'impact',
    sfxVolume: 0.92,
    sfxPitch: 0.86,
    builtIn: true,
  },
  {
    id: 'vfx_arcane_sigil',
    name: 'Lingkaran Rune Arkana',
    description: 'Segel sihir heksagram & simpul rune berputar untuk spell & penyegelan.',
    category: 'special',
    shape: 'arcane_sigil',
    animationStyle: 'small_to_large',
    primaryColor: '#C084FC',
    secondaryColor: '#6D28D9',
    coreColor: '#FAF5FF',
    durationMs: 780,
    radius: 92,
    thickness: 18,
    beats: 1,
    sparkCount: 20,
    shockwave: false,
    direction: 'both',
    sfxBuiltin: 'magic',
    sfxVolume: 0.85,
    sfxPitch: 0.96,
    builtIn: true,
  },
  {
    id: 'vfx_earth_shatter',
    name: 'Retakan Hantaman Tanah',
    description: 'Retakan seismik menyebar radial dengan lontaran serpihan batu & magma.',
    category: 'ultimate',
    shape: 'earth_shatter',
    animationStyle: 'burst_out',
    primaryColor: '#F59E0B',
    secondaryColor: '#9A3412',
    coreColor: '#FEF3C7',
    durationMs: 760,
    radius: 100,
    thickness: 26,
    beats: 2,
    sparkCount: 28,
    shockwave: true,
    direction: 'both',
    sfxBuiltin: 'explosion',
    sfxVolume: 0.92,
    sfxPitch: 0.82,
    builtIn: true,
  },
];

export const DEFAULT_VFX_EFFECT_BINDINGS: Record<string, string> = {
  // Champions Raid
  slash: 'vfx_golden_slash',
  ultimate: 'vfx_excalibur_combo',
  spell: 'vfx_arcane_comet',
  shield: 'vfx_aegis_hex',
  heal: 'vfx_sanctuary_pillars',
  buff: 'vfx_solar_buff',
  enemy_attack: 'vfx_enemy_rend',
  enemy_aoe: 'vfx_enemy_cataclysm',
  enemy_buff: 'vfx_solar_buff',

  // Mode Wilayah & Duel — Attack & Execution
  damage_choose: 'vfx_arcane_comet',
  damage_enemy_top: 'vfx_crimson_cross',
  damage_row_all: 'vfx_enemy_cataclysm',
  scorch_highest: 'vfx_scorch_flame',
  piercing_row_scorch: 'vfx_scorch_flame',
  execute_choose: 'vfx_execute_cleave',
  shuten_mass_execute: 'vfx_execute_cleave',
  cleaner_row_execute: 'vfx_execute_cleave',
  destroy_enemy_row: 'vfx_scorch_flame',
  banish_choose: 'vfx_void_banish',
  judgement_banish: 'vfx_void_banish',
  sunclair: 'vfx_scorch_flame',
  cosmic_nova: 'vfx_arcane_comet',
  drain_choose: 'vfx_crimson_cross',
  siphon_ally_to_one: 'vfx_void_banish',
  lock_unit: 'vfx_aegis_hex',
  lock_row_all: 'vfx_aegis_hex',
  mark_bounty: 'vfx_crimson_cross',
  chronobreak: 'vfx_void_banish',
  nullify_eternal_loop: 'vfx_void_banish',

  // Mode Wilayah & Duel — Buff, Shield & Utility
  buff_row_all: 'vfx_solar_buff',
  buff_row_top: 'vfx_solar_buff',
  shield_row_all: 'vfx_aegis_hex',
  cosmic_ascend: 'vfx_excalibur_combo',
  grant_tp_row: 'vfx_sanctuary_pillars',
  purify_row: 'vfx_sanctuary_pillars',
  stabilize_row: 'vfx_aegis_hex',
  clockwork_overdrive: 'vfx_solar_buff',
  summon_graveyard: 'vfx_void_banish',
  clone_self: 'vfx_arcane_comet',
  order_damage: 'vfx_golden_slash',
  order_buff: 'vfx_solar_buff',
  order_shield: 'vfx_aegis_hex',
  order_execute: 'vfx_execute_cleave',
};

export const DEFAULT_VFX_LIBRARY_CONFIG: VfxLibraryConfig = {
  version: 1,
  updatedAt: 0,
  presets: DEFAULT_VFX_PRESETS.map((p) => ({ ...p })),
  effectBindings: { ...DEFAULT_VFX_EFFECT_BINDINGS },
};

const VALID_SHAPES = new Set<VfxShape>([
  'crescent_slash',
  'cross_slash',
  'triple_combo',
  'slash_wave',
  'claw_rend',
  'lightning_strike',
  'pierce_thrust',
  'frost_shatter',
  'fang_bite',
  'arcane_sigil',
  'earth_shatter',
  'comet_burst',
  'hex_shield',
  'light_pillars',
  'shockwave_ring',
  'void_vortex',
  'flame_eruption',
  'sprite_only',
]);

const VALID_STYLES = new Set<VfxAnimationStyle>([
  'small_to_large',
  'sweep_arc',
  'burst_out',
  'spiral_in',
  'rise_up',
]);

const VALID_CATEGORIES = new Set<VfxCategory>([
  'attack',
  'ultimate',
  'spell',
  'defense',
  'heal',
  'buff',
  'special',
]);

const VALID_DIRECTIONS = new Set<VfxDirection>(['right', 'left', 'both']);

const VALID_BUILTIN_SFX = new Set<VfxBuiltinSfx>([
  'none',
  'slash',
  'heavy_slash',
  'impact',
  'explosion',
  'magic',
  'shield',
  'heal',
  'buff',
  'void',
  'thunder',
]);

const VALID_FLASH_TARGETS = new Set<VfxFlashTarget>(['none', 'target', 'screen']);

const VALID_TRAJECTORIES = new Set<VfxTrajectory>([
  'impact_only',
  'straight',
  'arc',
  'meteor_drop',
  'beam',
  'slash_wave',
  'zigzag_bolt',
  'boomerang',
  'spiral_homing',
  'ground_eruption',
  'sky_barrage',
]);

const VALID_FRAME_ANCHORS = new Set<VfxFrameAnchor>(['target', 'caster', 'path']);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (HEX_COLOR_RE.test(trimmed)) {
      return trimmed.toUpperCase();
    }
  }
  return fallback;
}

function sanitizeSpriteUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 512) return undefined;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return undefined;
}

function sanitizeAudioUrl(value: unknown): string | undefined {
  return sanitizeSpriteUrl(value);
}

export function sanitizeVfxTimelineFrame(
  raw: unknown,
  idx = 0
): VfxTimelineFrame {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawId =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 64)
      : `frame_${idx + 1}`;
  const rawTint =
    typeof obj.tintColor === 'string' && HEX_COLOR_RE.test(obj.tintColor.trim())
      ? obj.tintColor.trim().toUpperCase()
      : undefined;
  const rawFlashColor =
    typeof obj.flashColor === 'string' && HEX_COLOR_RE.test(obj.flashColor.trim())
      ? obj.flashColor.trim().toUpperCase()
      : '#FFFFFF';

  const frame: VfxTimelineFrame = {
    id: rawId,
    offsetX: Math.round(clampNum(obj.offsetX, -240, 240, 0)),
    offsetY: Math.round(clampNum(obj.offsetY, -240, 240, 0)),
    scale: Number(clampNum(obj.scale, 0.05, 3.0, 1.0).toFixed(2)),
    rotationDeg: Math.round(clampNum(obj.rotationDeg, -360, 360, 0)),
    opacity: Number(clampNum(obj.opacity, 0, 1, 1.0).toFixed(2)),
    flipX: Boolean(obj.flipX),
    blendMode: obj.blendMode === 'normal' ? 'normal' : 'add',
    showShape: obj.showShape !== undefined ? Boolean(obj.showShape) : true,
  };

  if (obj.durationMs !== undefined && Number.isFinite(Number(obj.durationMs))) {
    frame.durationMs = Math.round(clampNum(obj.durationMs, 10, 1000, 66));
  }
  if (rawTint) frame.tintColor = rawTint;
  const spUrl = sanitizeSpriteUrl(obj.spriteUrl);
  if (spUrl) frame.spriteUrl = spUrl;
  if (obj.cellIndex !== undefined && Number.isFinite(Number(obj.cellIndex))) {
    frame.cellIndex = Math.round(clampNum(obj.cellIndex, 0, 143, 0));
  }
  const flashTarget = VALID_FLASH_TARGETS.has(obj.flashTarget as VfxFlashTarget)
    ? (obj.flashTarget as VfxFlashTarget)
    : 'none';
  if (flashTarget !== 'none') {
    frame.flashTarget = flashTarget;
    frame.flashColor = rawFlashColor;
    frame.flashIntensity = Number(
      clampNum(obj.flashIntensity, 0, 1, 0.65).toFixed(2)
    );
  }
  const shake = Math.round(clampNum(obj.shakeIntensity, 0, 24, 0));
  if (shake > 0) frame.shakeIntensity = shake;
  const sparks = Math.round(clampNum(obj.emitSparks, 0, 40, 0));
  if (sparks > 0) frame.emitSparks = sparks;

  const sfxUrl = sanitizeAudioUrl(obj.sfxUrl);
  if (sfxUrl) frame.sfxUrl = sfxUrl;
  if (VALID_BUILTIN_SFX.has(obj.sfxBuiltin as VfxBuiltinSfx) && obj.sfxBuiltin !== 'none') {
    frame.sfxBuiltin = obj.sfxBuiltin as VfxBuiltinSfx;
  }
  if (obj.sfxVolume !== undefined && Number.isFinite(Number(obj.sfxVolume))) {
    frame.sfxVolume = Number(clampNum(obj.sfxVolume, 0, 1, 0.85).toFixed(2));
  }
  if (obj.sfxPitch !== undefined && Number.isFinite(Number(obj.sfxPitch))) {
    frame.sfxPitch = Number(clampNum(obj.sfxPitch, 0.5, 1.8, 1.0).toFixed(2));
  }
  if (
    VALID_FRAME_ANCHORS.has(obj.anchor as VfxFrameAnchor) &&
    obj.anchor !== 'target'
  ) {
    frame.anchor = obj.anchor as VfxFrameAnchor;
  }
  if (
    VALID_TRAJECTORIES.has(obj.trajectory as VfxTrajectory) &&
    obj.trajectory !== 'impact_only'
  ) {
    frame.trajectory = obj.trajectory as VfxTrajectory;
  }

  return frame;
}

export function buildDefaultTimelineForPreset(
  preset: Pick<
    CustomVfxPreset,
    'primaryColor' | 'sfxBuiltin' | 'sfxUrl' | 'spriteSheetCols' | 'spriteSheetRows' | 'direction'
  > & { shape?: VfxShape },
  frameCount = 8
): VfxTimelineFrame[] {
  const count = Math.max(2, Math.min(60, Math.round(frameCount)));
  const totalCells = Math.max(
    1,
    (preset.spriteSheetCols ?? 1) * (preset.spriteSheetRows ?? 1)
  );
  const pureSprite = preset.shape === 'sprite_only';
  const dirSign = preset.direction === 'left' ? -1 : 1;
  const impactIdx = Math.min(count - 1, Math.max(1, Math.round(count * 0.35)));
  const frames: VfxTimelineFrame[] = [];

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 1 : i / (count - 1);
    const scale =
      i <= impactIdx
        ? Number((0.25 + 0.95 * (i / impactIdx)).toFixed(2))
        : Number((1.2 - 0.35 * ((i - impactIdx) / Math.max(1, count - 1 - impactIdx))).toFixed(2));
    const opacity =
      i === 0
        ? 0.55
        : i >= count - 2
          ? Number((1 - (i - (count - 3)) * 0.38).toFixed(2))
          : 1.0;

    const frame: VfxTimelineFrame = {
      id: `frame_${i + 1}`,
      offsetX: 0,
      offsetY: 0,
      scale,
      rotationDeg: Math.round(dirSign * (-28 + 56 * t)),
      opacity: Math.max(0.15, opacity),
      flipX: preset.direction === 'left',
      blendMode: 'add',
      cellIndex: totalCells > 1 ? i % totalCells : 0,
      showShape: !pureSprite,
    };

    if (i === impactIdx) {
      frame.flashTarget = 'target';
      frame.flashColor = preset.primaryColor || '#FFFFFF';
      frame.flashIntensity = 0.72;
      frame.shakeIntensity = 7;
      frame.emitSparks = 16;
      if (preset.sfxUrl) frame.sfxUrl = preset.sfxUrl;
      if (preset.sfxBuiltin && preset.sfxBuiltin !== 'none') {
        frame.sfxBuiltin = preset.sfxBuiltin;
      }
    }

    frames.push(frame);
  }

  return frames;
}

export function applySnappySlashCurve(
  frames: VfxTimelineFrame[],
  options?: {
    direction?: VfxSlashSweepDir;
    primaryColor?: string;
    sfxBuiltin?: VfxBuiltinSfx;
    comboSplits?: 1 | 3;
  }
): VfxTimelineFrame[] {
  if (!Array.isArray(frames) || frames.length === 0) return [];

  const n = frames.length;
  const useTriple = options?.comboSplits === 3 && n >= 6;
  const segments: Array<{ start: number; end: number; dir: VfxSlashSweepDir; isFinisher: boolean }> =
    useTriple
      ? (() => {
          const cut1 = Math.floor(n / 3);
          const cut2 = Math.floor((2 * n) / 3);
          return [
            { start: 0, end: cut1, dir: 'down_right', isFinisher: false },
            { start: cut1, end: cut2, dir: 'up_right', isFinisher: false },
            { start: cut2, end: n, dir: 'horizontal', isFinisher: true },
          ];
        })()
      : [{ start: 0, end: n, dir: options?.direction ?? 'down_right', isFinisher: false }];

  const result: VfxTimelineFrame[] = new Array(n);

  for (const seg of segments) {
    const len = seg.end - seg.start;
    if (len <= 0) continue;

    let startX = -50;
    let startY = -34;
    let endX = 48;
    let endY = 32;
    let rotStart = -24;
    let rotEnd = 16;

    if (seg.dir === 'up_right') {
      startX = -50;
      startY = 34;
      endX = 48;
      endY = -32;
      rotStart = 24;
      rotEnd = -16;
    } else if (seg.dir === 'horizontal') {
      startX = -56;
      startY = 0;
      endX = 52;
      endY = 0;
      rotStart = -12;
      rotEnd = 10;
    } else if (seg.dir === 'left') {
      startX = 50;
      startY = -30;
      endX = -48;
      endY = 30;
      rotStart = 24;
      rotEnd = -16;
    }

    const impactIdx = len <= 2 ? len - 1 : Math.round((len - 1) * 0.5);
    const scaleBoost = seg.isFinisher ? 0.14 : 0;
    const targetSegMs = useTriple ? (seg.isFinisher ? 340 : 270) : 420;

    // Normalize relative weights so total slash time stays crisp (~420ms) whether 8 or 30 frames.
    const weights: number[] = [];
    let totalWeight = 0;
    for (let i = 0; i < len; i++) {
      let w: number;
      if (i < impactIdx) {
        const ramp = i / Math.max(1, impactIdx);
        w = 0.55 + 0.15 * ramp;
      } else if (i === impactIdx) {
        w = seg.isFinisher ? 3.2 : 2.6;
      } else {
        const tailU = (i - impactIdx) / Math.max(1, len - 1 - impactIdx);
        w = 1.05 + 0.45 * tailU;
      }
      weights.push(w);
      totalWeight += w;
    }

    for (let i = 0; i < len; i++) {
      const globalIdx = seg.start + i;
      const src = frames[globalIdx];
      const u = len === 1 ? 1 : i / (len - 1);
      const sweep = 1 - Math.pow(1 - u, 1.65);

      const offsetX = Math.round(startX + (endX - startX) * sweep);
      const offsetY = Math.round(startY + (endY - startY) * sweep);
      const rotationDeg = Math.round(rotStart + (rotEnd - rotStart) * sweep);

      let scale: number;
      if (i < impactIdx) {
        const ramp = i / Math.max(1, impactIdx);
        scale = 0.35 + (1.28 - 0.35) * Math.pow(ramp, 1.45) + scaleBoost;
      } else if (i === impactIdx) {
        scale = 1.42 + scaleBoost;
      } else {
        const tailU = (i - impactIdx) / Math.max(1, len - 1 - impactIdx);
        scale = 1.44 + (1.54 - 1.44) * tailU + scaleBoost;
      }

      const rawMs = (weights[i] / Math.max(0.01, totalWeight)) * targetSegMs;
      const durationMs =
        i === impactIdx
          ? Math.round(clampNum(rawMs, 55, 95, 72))
          : Math.round(clampNum(rawMs, 10, 120, 20));

      let opacity: number;
      if (i === 0) {
        opacity = 0.85;
      } else if (i <= impactIdx) {
        opacity = 1.0;
      } else {
        const tailU = (i - impactIdx) / Math.max(1, len - 1 - impactIdx);
        opacity = Math.max(0.25, 0.92 - tailU * (0.92 - 0.25));
      }

      const nextFrame: VfxTimelineFrame = {
        id: src.id,
        durationMs,
        offsetX,
        offsetY,
        scale: Number(scale.toFixed(2)),
        rotationDeg,
        opacity: Number(opacity.toFixed(2)),
        flipX: src.flipX,
        blendMode: src.blendMode ?? 'add',
        ...(src.tintColor ? { tintColor: src.tintColor } : {}),
        ...(src.spriteUrl ? { spriteUrl: src.spriteUrl } : {}),
        ...(src.cellIndex !== undefined ? { cellIndex: src.cellIndex } : {}),
        ...(src.showShape !== undefined ? { showShape: src.showShape } : {}),
        ...(src.anchor ? { anchor: src.anchor } : {}),
        ...(src.trajectory ? { trajectory: src.trajectory } : {}),
        ...(src.sfxUrl ? { sfxUrl: src.sfxUrl } : {}),
        ...(src.sfxBuiltin ? { sfxBuiltin: src.sfxBuiltin } : {}),
        ...(src.sfxVolume !== undefined ? { sfxVolume: src.sfxVolume } : {}),
        ...(src.sfxPitch !== undefined ? { sfxPitch: src.sfxPitch } : {}),
      };

      if (i === impactIdx) {
        nextFrame.flashTarget = seg.isFinisher ? 'screen' : 'target';
        nextFrame.flashColor = options?.primaryColor || '#FFFFFF';
        nextFrame.flashIntensity = seg.isFinisher ? 0.46 : 0.78;
        nextFrame.shakeIntensity = seg.isFinisher ? 14 : 10;
        nextFrame.emitSparks = seg.isFinisher ? 28 : 20;
        if (!nextFrame.sfxUrl && (!nextFrame.sfxBuiltin || nextFrame.sfxBuiltin === 'none')) {
          nextFrame.sfxBuiltin = seg.isFinisher
            ? 'heavy_slash'
            : options?.sfxBuiltin && options.sfxBuiltin !== 'none'
              ? options.sfxBuiltin
              : 'slash';
        }
      }

      result[globalIdx] = nextFrame;
    }
  }

  return result;
}

export function interpolateTimelineFrames(
  a: VfxTimelineFrame,
  b: VfxTimelineFrame,
  steps = 2
): VfxTimelineFrame[] {
  const count = Math.max(1, Math.min(8, Math.round(steps)));
  const out: VfxTimelineFrame[] = [];
  for (let s = 1; s <= count; s++) {
    const u = s / (count + 1);
    const cellA = a.cellIndex ?? 0;
    const cellB = b.cellIndex ?? cellA;
    out.push({
      id: `tween_${Date.now().toString(36)}_${s}`,
      offsetX: Math.round(a.offsetX + (b.offsetX - a.offsetX) * u),
      offsetY: Math.round(a.offsetY + (b.offsetY - a.offsetY) * u),
      scale: Number((a.scale + (b.scale - a.scale) * u).toFixed(2)),
      rotationDeg: Math.round(a.rotationDeg + (b.rotationDeg - a.rotationDeg) * u),
      opacity: Number((a.opacity + (b.opacity - a.opacity) * u).toFixed(2)),
      flipX: u < 0.5 ? a.flipX : b.flipX,
      blendMode: u < 0.5 ? a.blendMode : b.blendMode,
      cellIndex: Math.round(cellA + (cellB - cellA) * u),
      showShape: u < 0.5 ? a.showShape : b.showShape,
      spriteUrl: u < 0.5 ? a.spriteUrl : b.spriteUrl,
      tintColor: u < 0.5 ? a.tintColor : b.tintColor,
      anchor: u < 0.5 ? a.anchor : b.anchor,
      trajectory: u < 0.5 ? a.trajectory : b.trajectory,
    });
  }
  return out;
}

const DEFAULT_TRAVEL_MS_BY_TRAJ: Partial<Record<VfxTrajectory, number>> = {
  slash_wave: 340,
  zigzag_bolt: 240,
  boomerang: 520,
  spiral_homing: 440,
  ground_eruption: 380,
  sky_barrage: 300,
};

export function getPresetTravelMs(preset: CustomVfxPreset): number {
  const traj = preset.trajectory;
  if (!traj || traj === 'impact_only' || traj === 'beam') {
    return 0;
  }
  if (
    preset.useTimeline &&
    preset.frames &&
    preset.frames.some((f) => f.anchor === 'path')
  ) {
    return 0;
  }
  const fallbackMs = DEFAULT_TRAVEL_MS_BY_TRAJ[traj] ?? 320;
  return Math.round(clampNum(preset.travelDurationMs, 120, 1200, fallbackMs));
}

export function computePresetTotalDurationMs(preset: CustomVfxPreset): number {
  const travelMs = getPresetTravelMs(preset);
  if (preset.useTimeline && preset.frames && preset.frames.length > 0) {
    const defaultFrameMs = Math.round(1000 / Math.max(4, Math.min(60, preset.fps || 15)));
    const impactMs = preset.frames.reduce(
      (sum, f) => sum + (f.durationMs ?? defaultFrameMs),
      0
    );
    return travelMs + impactMs;
  }
  return travelMs + preset.durationMs;
}

export function sanitizeVfxPreset(raw: unknown, index = 0): CustomVfxPreset {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const fallback = DEFAULT_VFX_PRESETS[index % DEFAULT_VFX_PRESETS.length];
  const rawId =
    typeof obj.id === 'string'
      ? obj.id
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, '_')
          .slice(0, 64)
      : '';
  const id = rawId || `vfx_custom_${index + 1}`;
  const rawName = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
  const rawFrames = Array.isArray(obj.frames)
    ? obj.frames.slice(0, 60).map((f, fIdx) => sanitizeVfxTimelineFrame(f, fIdx))
    : undefined;

  return {
    id,
    name: rawName || fallback.name,
    description:
      typeof obj.description === 'string'
        ? obj.description.trim().slice(0, 240)
        : undefined,
    category: VALID_CATEGORIES.has(obj.category as VfxCategory)
      ? (obj.category as VfxCategory)
      : fallback.category,
    shape: VALID_SHAPES.has(obj.shape as VfxShape)
      ? (obj.shape as VfxShape)
      : fallback.shape,
    animationStyle: VALID_STYLES.has(obj.animationStyle as VfxAnimationStyle)
      ? (obj.animationStyle as VfxAnimationStyle)
      : fallback.animationStyle,
    primaryColor: sanitizeHexColor(obj.primaryColor, fallback.primaryColor),
    secondaryColor: sanitizeHexColor(obj.secondaryColor, fallback.secondaryColor),
    coreColor: sanitizeHexColor(obj.coreColor, fallback.coreColor),
    durationMs: Math.round(clampNum(obj.durationMs, 250, 1600, fallback.durationMs)),
    radius: Math.round(clampNum(obj.radius, 40, 220, fallback.radius)),
    thickness: Math.round(clampNum(obj.thickness, 8, 64, fallback.thickness)),
    beats: Math.round(clampNum(obj.beats, 1, 3, fallback.beats)),
    sparkCount: Math.round(clampNum(obj.sparkCount, 0, 60, fallback.sparkCount)),
    shockwave:
      typeof obj.shockwave === 'boolean' ? obj.shockwave : fallback.shockwave,
    direction: VALID_DIRECTIONS.has(obj.direction as VfxDirection)
      ? (obj.direction as VfxDirection)
      : fallback.direction,
    ...(obj.verticalAnchor === 'feet' ||
    obj.verticalAnchor === 'head' ||
    obj.verticalAnchor === 'center'
      ? { verticalAnchor: obj.verticalAnchor }
      : {}),
    ...(typeof obj.groundPerspective === 'boolean'
      ? { groundPerspective: obj.groundPerspective }
      : {}),
    spriteUrl: sanitizeSpriteUrl(obj.spriteUrl),
    spriteScale:
      obj.spriteScale !== undefined
        ? Number(clampNum(obj.spriteScale, 0.3, 2.0, 1.0).toFixed(2))
        : 1.0,
    sfxUrl: sanitizeAudioUrl(obj.sfxUrl),
    sfxBuiltin: VALID_BUILTIN_SFX.has(obj.sfxBuiltin as VfxBuiltinSfx)
      ? (obj.sfxBuiltin as VfxBuiltinSfx)
      : fallback.sfxBuiltin ?? 'none',
    sfxVolume:
      obj.sfxVolume !== undefined
        ? Number(clampNum(obj.sfxVolume, 0, 1, fallback.sfxVolume ?? 0.85).toFixed(2))
        : fallback.sfxVolume ?? 0.85,
    sfxPitch:
      obj.sfxPitch !== undefined
        ? Number(clampNum(obj.sfxPitch, 0.5, 1.8, fallback.sfxPitch ?? 1.0).toFixed(2))
        : fallback.sfxPitch ?? 1.0,
    sfxDelayMs:
      obj.sfxDelayMs !== undefined
        ? Math.round(clampNum(obj.sfxDelayMs, 0, 1200, 0))
        : 0,
    useTimeline: Boolean(obj.useTimeline),
    ...(typeof obj.frameSmear === 'boolean' ? { frameSmear: obj.frameSmear } : {}),
    fps:
      obj.fps !== undefined
        ? Math.round(clampNum(obj.fps, 4, 60, 15))
        : 15,
    spriteSheetCols:
      obj.spriteSheetCols !== undefined
        ? Math.round(clampNum(obj.spriteSheetCols, 1, 12, 1))
        : 1,
    spriteSheetRows:
      obj.spriteSheetRows !== undefined
        ? Math.round(clampNum(obj.spriteSheetRows, 1, 12, 1))
        : 1,
    ...(obj.spriteSheetPadTop !== undefined && Number(obj.spriteSheetPadTop) > 0
      ? { spriteSheetPadTop: Number(clampNum(obj.spriteSheetPadTop, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(obj.spriteSheetPadBottom !== undefined && Number(obj.spriteSheetPadBottom) > 0
      ? { spriteSheetPadBottom: Number(clampNum(obj.spriteSheetPadBottom, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(obj.spriteSheetPadLeft !== undefined && Number(obj.spriteSheetPadLeft) > 0
      ? { spriteSheetPadLeft: Number(clampNum(obj.spriteSheetPadLeft, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(obj.spriteSheetPadRight !== undefined && Number(obj.spriteSheetPadRight) > 0
      ? { spriteSheetPadRight: Number(clampNum(obj.spriteSheetPadRight, 0, 30, 0).toFixed(1)) }
      : {}),
    frames: rawFrames && rawFrames.length > 0 ? rawFrames : undefined,
    ...(VALID_TRAJECTORIES.has(obj.trajectory as VfxTrajectory) &&
    obj.trajectory !== 'impact_only'
      ? { trajectory: obj.trajectory as VfxTrajectory }
      : {}),
    ...(obj.travelDurationMs !== undefined
      ? { travelDurationMs: Math.round(clampNum(obj.travelDurationMs, 120, 1200, 320)) }
      : {}),
    ...(obj.arcHeight !== undefined
      ? { arcHeight: Math.round(clampNum(obj.arcHeight, -320, 320, 120)) }
      : {}),
    ...(sanitizeSpriteUrl(obj.projectileSpriteUrl)
      ? { projectileSpriteUrl: sanitizeSpriteUrl(obj.projectileSpriteUrl) }
      : {}),
    ...(obj.projectileScale !== undefined
      ? { projectileScale: Number(clampNum(obj.projectileScale, 0.2, 2.5, 1.0).toFixed(2)) }
      : {}),
    ...(obj.projectileSheetCols !== undefined && Number(obj.projectileSheetCols) > 1
      ? { projectileSheetCols: Math.round(clampNum(obj.projectileSheetCols, 1, 12, 1)) }
      : {}),
    ...(obj.projectileSheetRows !== undefined && Number(obj.projectileSheetRows) > 1
      ? { projectileSheetRows: Math.round(clampNum(obj.projectileSheetRows, 1, 12, 1)) }
      : {}),
    ...(obj.projectileSheetPadTop !== undefined && Number(obj.projectileSheetPadTop) > 0
      ? { projectileSheetPadTop: Number(clampNum(obj.projectileSheetPadTop, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(obj.projectileSheetPadBottom !== undefined && Number(obj.projectileSheetPadBottom) > 0
      ? { projectileSheetPadBottom: Number(clampNum(obj.projectileSheetPadBottom, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(obj.projectileSheetPadLeft !== undefined && Number(obj.projectileSheetPadLeft) > 0
      ? { projectileSheetPadLeft: Number(clampNum(obj.projectileSheetPadLeft, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(obj.projectileSheetPadRight !== undefined && Number(obj.projectileSheetPadRight) > 0
      ? { projectileSheetPadRight: Number(clampNum(obj.projectileSheetPadRight, 0, 30, 0).toFixed(1)) }
      : {}),
    ...(Array.isArray(obj.projectileCells) && obj.projectileCells.length > 0
      ? {
          projectileCells: obj.projectileCells
            .slice(0, 60)
            .filter((c) => Number.isFinite(Number(c)))
            .map((c) => Math.round(clampNum(c, 0, 143, 0))),
        }
      : {}),
    ...(typeof obj.projectilePureSprite === 'boolean'
      ? { projectilePureSprite: obj.projectilePureSprite }
      : {}),
    ...(typeof obj.autoRotateToPath === 'boolean'
      ? { autoRotateToPath: obj.autoRotateToPath }
      : {}),
    ...(obj.spriteAngleOffsetDeg !== undefined
      ? {
          spriteAngleOffsetDeg: Math.round(
            clampNum(obj.spriteAngleOffsetDeg, -180, 180, 0)
          ),
        }
      : {}),
    ...(obj.spinSpeedDeg !== undefined
      ? { spinSpeedDeg: Math.round(clampNum(obj.spinSpeedDeg, -1080, 1080, 0)) }
      : {}),
    ...(obj.trailCount !== undefined
      ? { trailCount: Math.round(clampNum(obj.trailCount, 0, 6, 3)) }
      : {}),
    ...(typeof obj.stretchOnMove === 'boolean'
      ? { stretchOnMove: obj.stretchOnMove }
      : {}),
    ...(typeof obj.castFlash === 'boolean' ? { castFlash: obj.castFlash } : {}),
    builtIn: Boolean(obj.builtIn),
  };
}

export function sanitizeVfxLibraryConfig(input: unknown): VfxLibraryConfig {
  const obj = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const rawPresets = Array.isArray(obj.presets) ? obj.presets : [];

  const seenIds = new Set<string>();
  const presets: CustomVfxPreset[] = [];
  rawPresets.forEach((item, idx) => {
    const cleaned = sanitizeVfxPreset(item, idx);
    let uniqueId = cleaned.id;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${cleaned.id}_${suffix}`;
      suffix += 1;
    }
    seenIds.add(uniqueId);
    presets.push({ ...cleaned, id: uniqueId });
  });

  if (presets.length === 0) {
    DEFAULT_VFX_PRESETS.forEach((p) => {
      seenIds.add(p.id);
      presets.push({ ...p });
    });
  }

  const fallbackPresetId = presets[0].id;
  const rawBindings =
    obj.effectBindings && typeof obj.effectBindings === 'object'
      ? (obj.effectBindings as Record<string, unknown>)
      : {};

  const effectBindings: Record<string, string> = {};
  for (const [k, defaultPresetId] of Object.entries(DEFAULT_VFX_EFFECT_BINDINGS)) {
    effectBindings[k] = seenIds.has(defaultPresetId)
      ? defaultPresetId
      : fallbackPresetId;
  }

  for (const [rawKey, rawVal] of Object.entries(rawBindings)) {
    const key = rawKey.trim();
    if (!key) continue;
    if (typeof rawVal === 'string' && seenIds.has(rawVal.trim())) {
      effectBindings[key] = rawVal.trim();
    }
  }

  return {
    version:
      typeof obj.version === 'number' && Number.isFinite(obj.version)
        ? Math.max(1, Math.round(obj.version))
        : 1,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
    presets,
    effectBindings,
  };
}

export function validateVfxLibraryConfig(input: unknown): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Payload library VFX harus berupa objek JSON.'] };
  }
  const obj = input as Record<string, unknown>;
  if (!Array.isArray(obj.presets) || obj.presets.length === 0) {
    errors.push('Minimal harus ada 1 preset VFX di dalam library.');
    return { valid: false, errors };
  }

  const seenIds = new Set<string>();
  obj.presets.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`Preset #${idx + 1} tidak valid.`);
      return;
    }
    const p = item as Record<string, unknown>;
    const id = typeof p.id === 'string' ? p.id.trim() : '';
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!id) {
      errors.push(`Preset #${idx + 1}: ID preset wajib diisi.`);
    } else if (seenIds.has(id)) {
      errors.push(`Preset "${id}": ID duplikat ditemukan.`);
    } else {
      seenIds.add(id);
    }
    if (!name) {
      errors.push(`Preset "${id || idx + 1}": Nama VFX wajib diisi.`);
    }
    if (!VALID_SHAPES.has(p.shape as VfxShape)) {
      errors.push(`Preset "${name || id}": Bentuk VFX tidak dikenal.`);
    }
    if (!VALID_STYLES.has(p.animationStyle as VfxAnimationStyle)) {
      errors.push(`Preset "${name || id}": Gaya animasi tidak dikenal.`);
    }
    if (
      p.trajectory !== undefined &&
      !VALID_TRAJECTORIES.has(p.trajectory as VfxTrajectory)
    ) {
      errors.push(`Preset "${name || id}": Jenis lintasan proyektil tidak dikenal.`);
    }
    for (const colorKey of ['primaryColor', 'secondaryColor', 'coreColor'] as const) {
      const val = typeof p[colorKey] === 'string' ? (p[colorKey] as string).trim() : '';
      if (!HEX_COLOR_RE.test(val)) {
        errors.push(`Preset "${name || id}": ${colorKey} harus format hex #RRGGBB.`);
      }
    }
    if (Array.isArray(p.frames)) {
      if (p.frames.length > 60) {
        errors.push(`Preset "${name || id}": Maksimal 60 frame per animasi.`);
      }
      p.frames.forEach((f, fIdx) => {
        if (!f || typeof f !== 'object') return;
        const fObj = f as Record<string, unknown>;
        for (const fk of ['flashColor', 'tintColor'] as const) {
          if (typeof fObj[fk] === 'string' && fObj[fk].trim() && !HEX_COLOR_RE.test(fObj[fk].trim())) {
            errors.push(`Preset "${name || id}" Frame #${fIdx + 1}: ${fk} harus format hex #RRGGBB.`);
          }
        }
      });
    }
  });

  if (obj.effectBindings && typeof obj.effectBindings === 'object') {
    for (const [effKey, targetId] of Object.entries(
      obj.effectBindings as Record<string, unknown>
    )) {
      if (typeof targetId === 'string' && targetId.trim() && !seenIds.has(targetId.trim())) {
        errors.push(
          `Mapping "${effKey}" menunjuk ke preset "${targetId}" yang tidak ditemukan.`
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function resolveVfxPresetFromLibrary(
  library: VfxLibraryConfig,
  options: {
    presetId?: string;
    effectKey?: string;
    fallbackPresetId?: string;
  }
): CustomVfxPreset {
  const presets =
    library.presets && library.presets.length > 0
      ? library.presets
      : DEFAULT_VFX_PRESETS;
  const byId = new Map(presets.map((p) => [p.id, p]));

  if (options.presetId) {
    const direct = byId.get(options.presetId.trim());
    if (direct) return direct;
  }

  if (options.effectKey) {
    const mappedId = library.effectBindings?.[options.effectKey.trim()];
    if (mappedId) {
      const bound = byId.get(mappedId);
      if (bound) return bound;
    }
  }

  if (options.fallbackPresetId) {
    const fb = byId.get(options.fallbackPresetId);
    if (fb) return fb;
  }

  return presets[0];
}
