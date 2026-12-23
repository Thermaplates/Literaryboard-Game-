export type VfxShape =
  | 'crescent_slash'
  | 'cross_slash'
  | 'triple_combo'
  | 'slash_wave'
  | 'claw_rend'
  | 'lightning_strike'
  | 'pierce_thrust'
  | 'frost_shatter'
  | 'fang_bite'
  | 'arcane_sigil'
  | 'earth_shatter'
  | 'comet_burst'
  | 'hex_shield'
  | 'light_pillars'
  | 'shockwave_ring'
  | 'void_vortex'
  | 'flame_eruption'
  | 'sprite_only';

export type VfxAnimationStyle =
  | 'small_to_large'
  | 'sweep_arc'
  | 'burst_out'
  | 'spiral_in'
  | 'rise_up';

export type VfxCategory =
  | 'attack'
  | 'ultimate'
  | 'spell'
  | 'defense'
  | 'heal'
  | 'buff'
  | 'special';

export type VfxDirection = 'right' | 'left' | 'both';

export type VfxSlashSweepDir = 'down_right' | 'up_right' | 'horizontal' | 'left';

export type VfxTrajectory =
  | 'impact_only'
  | 'straight'
  | 'arc'
  | 'meteor_drop'
  | 'beam'
  | 'slash_wave'
  | 'zigzag_bolt'
  | 'boomerang'
  | 'spiral_homing'
  | 'ground_eruption'
  | 'sky_barrage';

export type VfxFrameAnchor = 'target' | 'caster' | 'path';

export const VFX_TRAJECTORIES: Array<{
  id: VfxTrajectory;
  label: string;
  summary: string;
}> = [
  {
    id: 'impact_only',
    label: 'Langsung di Target (Impact)',
    summary: 'Muncul langsung di atas kartu target (cocok untuk tebasan, perisai, heal, pilar).',
  },
  {
    id: 'slash_wave',
    label: 'Gelombang Tebasan Membelah (Slash Wave)',
    summary: 'Gelombang sabit energi melaju menebas menembus target dan meninggalkan bekas belahan.',
  },
  {
    id: 'straight',
    label: 'Tembak Lurus (Shot / Panah)',
    summary: 'Proyektil melesat lurus cepat dari kartu penyerang ke target lalu meledak.',
  },
  {
    id: 'arc',
    label: 'Melengkung (Arc / Meriam / Sihir)',
    summary: 'Melambung mengikuti busur kurva gravitasi lalu menukik menghantam target.',
  },
  {
    id: 'meteor_drop',
    label: 'Jatuh Miring dari Langit (Meteor)',
    summary: 'Meluncur miring dari atas layar menghujam keras ke target dengan ledakan.',
  },
  {
    id: 'zigzag_bolt',
    label: 'Kilat Zig-Zag (Petir / Sihir Cepat)',
    summary: 'Menyambar patah-patah dengan garis petir listrik bertegangan tinggi ke target.',
  },
  {
    id: 'boomerang',
    label: 'Bumerang (Sabit Berputar Berbalik)',
    summary: 'Melengkung melebar menghantam target lalu berbalik arah kembali ke penyerang.',
  },
  {
    id: 'spiral_homing',
    label: 'Spiral Mengejar (Homing Corkscrew)',
    summary: 'Berpilin melingkar menyempit mengunci target dengan ekor bayangan halus.',
  },
  {
    id: 'ground_eruption',
    label: 'Gelombang Tanah (Seismic / Bawah)',
    summary: 'Merambat rendah dari dasar kartu penyerang lalu meledak ke atas di kartu musuh.',
  },
  {
    id: 'sky_barrage',
    label: 'Hujan Langit (Tombak / Panah Atas)',
    summary: 'Menghujam tegak/miring langsung dari puncak langit tepat ke atas kartu target.',
  },
  {
    id: 'beam',
    label: 'Sinar Penghubung (Beam)',
    summary: 'Merentangkan berkas sinar berdenyut langsung dari penyerang ke target.',
  },
];

export type VfxBuiltinSfx =
  | 'none'
  | 'slash'
  | 'heavy_slash'
  | 'impact'
  | 'explosion'
  | 'magic'
  | 'shield'
  | 'heal'
  | 'buff'
  | 'void'
  | 'thunder';

export type VfxFlashTarget = 'none' | 'target' | 'screen';

export interface VfxTimelineFrame {
  id: string;
  durationMs?: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  rotationDeg: number;
  opacity: number;
  flipX?: boolean;
  blendMode?: 'add' | 'normal';
  tintColor?: string;
  spriteUrl?: string;
  cellIndex?: number;
  showShape?: boolean;
  flashTarget?: VfxFlashTarget;
  flashColor?: string;
  flashIntensity?: number;
  shakeIntensity?: number;
  emitSparks?: number;
  sfxUrl?: string;
  sfxBuiltin?: VfxBuiltinSfx;
  sfxVolume?: number;
  sfxPitch?: number;
  anchor?: VfxFrameAnchor;
  trajectory?: VfxTrajectory;
}

export const VFX_BUILTIN_SFX_OPTIONS: Array<{
  id: VfxBuiltinSfx;
  label: string;
}> = [
  { id: 'none', label: 'Tanpa Suara Bawaan' },
  { id: 'slash', label: 'Tebasan Cepat (Slash)' },
  { id: 'heavy_slash', label: 'Tebasan Berat / Excalibur' },
  { id: 'impact', label: 'Hantaman Fisik (Impact)' },
  { id: 'explosion', label: 'Ledakan / Api Scorch' },
  { id: 'magic', label: 'Ledakan Arkana / Sihir' },
  { id: 'shield', label: 'Perisai Kristal (Shield)' },
  { id: 'heal', label: 'Cahaya Pemulihan (Heal)' },
  { id: 'buff', label: 'Aura Penguatan (Buff)' },
  { id: 'void', label: 'Pusaran Hampa (Void/Banish)' },
  { id: 'thunder', label: 'Gelombang Petir / Bencana' },
];

export interface CustomVfxPreset {
  id: string;
  name: string;
  description?: string;
  category: VfxCategory;
  shape: VfxShape;
  animationStyle: VfxAnimationStyle;
  primaryColor: string;
  secondaryColor: string;
  coreColor: string;
  durationMs: number;
  radius: number;
  thickness: number;
  beats: number;
  sparkCount: number;
  shockwave: boolean;
  direction: VfxDirection;
  /** Vertical placement anchor on the unit: center (body), feet (on 2.5D floor), or head */
  verticalAnchor?: 'center' | 'feet' | 'head';
  /** Flatten vertically (~0.44x Y) so rune circles / ground auras lie flat on the 2.5D floor */
  groundPerspective?: boolean;
  spriteUrl?: string;
  spriteScale?: number;
  sfxUrl?: string;
  sfxBuiltin?: VfxBuiltinSfx;
  sfxVolume?: number;
  sfxPitch?: number;
  sfxDelayMs?: number;
  useTimeline?: boolean;
  frameSmear?: boolean;
  fps?: number;
  spriteSheetCols?: number;
  spriteSheetRows?: number;
  spriteSheetPadTop?: number;
  spriteSheetPadBottom?: number;
  spriteSheetPadLeft?: number;
  spriteSheetPadRight?: number;
  frames?: VfxTimelineFrame[];
  trajectory?: VfxTrajectory;
  travelDurationMs?: number;
  arcHeight?: number;
  projectileSpriteUrl?: string;
  projectileScale?: number;
  projectileSheetCols?: number;
  projectileSheetRows?: number;
  projectileSheetPadTop?: number;
  projectileSheetPadBottom?: number;
  projectileSheetPadLeft?: number;
  projectileSheetPadRight?: number;
  projectileCells?: number[];
  projectilePureSprite?: boolean;
  autoRotateToPath?: boolean;
  spriteAngleOffsetDeg?: number;
  spinSpeedDeg?: number;
  trailCount?: number;
  stretchOnMove?: boolean;
  castFlash?: boolean;
  builtIn?: boolean;
}

export interface VfxLibraryConfig {
  version: number;
  updatedAt: number;
  presets: CustomVfxPreset[];
  effectBindings: Record<string, string>;
}

export const VFX_SHAPES: Array<{
  id: VfxShape;
  label: string;
  summary: string;
}> = [
  {
    id: 'crescent_slash',
    label: 'Tebasan Sabit (Crescent Slash)',
    summary: 'Lengkungan bilah tajam dengan jejak proyektil & sprite tebasan opsional.',
  },
  {
    id: 'cross_slash',
    label: 'Tebasan Silang X (Cross Slash)',
    summary: 'Dua tebasan menyilang beruntun untuk eksekusi & hantaman kritis.',
  },
  {
    id: 'triple_combo',
    label: 'Kombo Beruntun (Triple Combo)',
    summary: 'Hingga 3 tebasan cepat berskala besar untuk jurus Ultimate.',
  },
  {
    id: 'slash_wave',
    label: 'Gelombang Tebasan Membelah (Slash Wave)',
    summary: 'Gelombang bilah sabit tajam meluncur membelah target dengan kilatan garis belahan.',
  },
  {
    id: 'comet_burst',
    label: 'Komet Energi (Comet Burst)',
    summary: 'Proyektil bercahaya meluncur lengkung ke target lalu meledak di titik hantam.',
  },
  {
    id: 'hex_shield',
    label: 'Perisai Heksagon (Hex Shield)',
    summary: 'Perisai segienam berlapis dengan cincin rune berputar.',
  },
  {
    id: 'light_pillars',
    label: 'Pilar Cahaya (Light Pillars)',
    summary: 'Pilar berkas cahaya naik ke atas disertai kilau penyembuhan.',
  },
  {
    id: 'shockwave_ring',
    label: 'Gelombang Kejut (Shockwave Ring)',
    summary: 'Cincin aura & sinar radial mengembang untuk buff maupun serangan area.',
  },
  {
    id: 'void_vortex',
    label: 'Pusaran Hampa (Void Vortex)',
    summary: 'Lengan spiral energi gelap berputar untuk Banish, Curse & sihir Void.',
  },
  {
    id: 'flame_eruption',
    label: 'Letusan Api (Flame Eruption)',
    summary: 'Lidah api berlapis & bara panas membubung untuk Scorch & Sunclair.',
  },
  {
    id: 'claw_rend',
    label: 'Cakaran Buas (Claw Rend)',
    summary: '4 sobekan cakar melengkung sejajar beruntun menyayat target dengan kilatan tajam.',
  },
  {
    id: 'lightning_strike',
    label: 'Sambaran Petir Langit (Lightning Strike)',
    summary: 'Kilat petir bercabang menghujam vertikal dari langit dengan ledakan kejut.',
  },
  {
    id: 'pierce_thrust',
    label: 'Tusukan Tombak Kilat (Pierce Thrust)',
    summary: 'Tusukan tombak runcing berkecepatan tinggi dengan gelombang kejut cincin ganda.',
  },
  {
    id: 'frost_shatter',
    label: 'Ledakan Kristal Es (Frost Shatter)',
    summary: 'Bintang kristal beku berputar lalu pecah menjadi serpihan es tajam ke segala arah.',
  },
  {
    id: 'fang_bite',
    label: 'Gigitan Taring Buas (Fang Bite)',
    summary: 'Dua rahang taring atas dan bawah mengatup cepat menghancurkan target.',
  },
  {
    id: 'arcane_sigil',
    label: 'Lingkaran Rune Arkana (Arcane Sigil)',
    summary: 'Segel sihir heksagram & cincin rune berputar berlawanan dengan simpul energi.',
  },
  {
    id: 'earth_shatter',
    label: 'Retakan Tanah Seismik (Earth Shatter)',
    summary: 'Retakan bumi menjalar radial disusul lontaran serpihan batu & magma.',
  },
  {
    id: 'sprite_only',
    label: 'Murni Sprite (Full Sprite · Tanpa Bentuk Pixi/2D)',
    summary: 'Hanya menampilkan gambar sprite atau potongan sprite sheet tanpa bentuk prosedural.',
  },
];

export const VFX_ANIMATION_STYLES: Array<{
  id: VfxAnimationStyle;
  label: string;
  summary: string;
}> = [
  {
    id: 'small_to_large',
    label: 'Kecil → Besar (Dinamis)',
    summary: 'Muncul dari titik kecil lalu mengembang cepat hingga skala penuh.',
  },
  {
    id: 'sweep_arc',
    label: 'Sapuan Busur (Sweep Arc)',
    summary: 'Menyapu menyudut mengikuti arah ayunan senjata/energi.',
  },
  {
    id: 'burst_out',
    label: 'Ledakan Keluar (Burst Out)',
    summary: 'Menghentak keluar seketika di awal lalu memudar halus.',
  },
  {
    id: 'spiral_in',
    label: 'Pusaran Menyusut (Spiral In)',
    summary: 'Berputar dari radius luar mengisap ke pusat target.',
  },
  {
    id: 'rise_up',
    label: 'Membubung ke Atas (Rise Up)',
    summary: 'Meluncur naik vertikal dari dasar kartu dengan partikel mengapung.',
  },
];

export const VFX_CATEGORIES: Array<{
  id: VfxCategory;
  label: string;
}> = [
  { id: 'attack', label: 'Serangan (Attack)' },
  { id: 'ultimate', label: 'Ultimate / Power' },
  { id: 'spell', label: 'Sihir / Spell' },
  { id: 'defense', label: 'Pertahanan / Shield' },
  { id: 'heal', label: 'Penyembuhan / Heal' },
  { id: 'buff', label: 'Penguatan / Buff' },
  { id: 'special', label: 'Khusus (Banish/Execute)' },
];

export interface VfxBindingOption {
  key: string;
  label: string;
}

export interface VfxBindingGroup {
  id: string;
  title: string;
  subtitle: string;
  items: VfxBindingOption[];
}

export const VFX_BINDING_GROUPS: VfxBindingGroup[] = [
  {
    id: 'champions',
    title: 'Champions Raid',
    subtitle: 'Efek default untuk kartu aksi Champions & serangan bos di arena Raid.',
    items: [
      { key: 'slash', label: 'Serangan Fisik / Slash' },
      { key: 'ultimate', label: 'Kartu Power / Ultimate' },
      { key: 'spell', label: 'Sihir & Serangan Area (Spell)' },
      { key: 'shield', label: 'Perisai / Defend (Block & Armor)' },
      { key: 'heal', label: 'Pemulihan HP (Heal)' },
      { key: 'buff', label: 'Buff & Berkah Sekutu' },
      { key: 'enemy_attack', label: 'Serangan Musuh Tunggal' },
      { key: 'enemy_aoe', label: 'Serangan Area Musuh (AoE)' },
      { key: 'enemy_buff', label: 'Buff / Defend Musuh' },
    ],
  },
  {
    id: 'conquest_duel_attack',
    title: 'Mode Wilayah & Duel — Serangan & Eksekusi',
    subtitle: 'Mapping default efek serangan, eksekusi, banish, dan kontrol papan.',
    items: [
      { key: 'damage_choose', label: 'Damage Target Tunggal (damage_choose)' },
      { key: 'damage_enemy_top', label: 'Serang Unit Terkuat (damage_enemy_top)' },
      { key: 'damage_row_all', label: 'Serang 1 Baris Lawan (damage_row_all)' },
      { key: 'scorch_highest', label: 'Scorch Terkuat (scorch_highest)' },
      { key: 'piercing_row_scorch', label: 'Scorch Penembus Mordred (piercing_row_scorch)' },
      { key: 'execute_choose', label: 'Execute Target (execute_choose)' },
      { key: 'shuten_mass_execute', label: 'Pembantaian Shuten (shuten_mass_execute)' },
      { key: 'cleaner_row_execute', label: 'Cleaner Execute Baris (cleaner_row_execute)' },
      { key: 'destroy_enemy_row', label: 'Hancurkan 1 Baris (destroy_enemy_row)' },
      { key: 'banish_choose', label: 'Banish Unit (banish_choose)' },
      { key: 'judgement_banish', label: 'Judgement Vrey (judgement_banish)' },
      { key: 'sunclair', label: 'Sunclair Amaterasu (sunclair)' },
      { key: 'cosmic_nova', label: 'Nova Kosmik (cosmic_nova)' },
      { key: 'drain_choose', label: 'Serap / Siphon Poin (drain_choose)' },
      { key: 'siphon_ally_to_one', label: 'Kuras Sekutu Isolde (siphon_ally_to_one)' },
      { key: 'lock_unit', label: 'Lock Target (lock_unit)' },
      { key: 'lock_row_all', label: 'Lock 1 Baris (lock_row_all)' },
      { key: 'mark_bounty', label: 'Tandai Bounty (mark_bounty)' },
      { key: 'chronobreak', label: 'Chronobreak Rondina (chronobreak)' },
      { key: 'nullify_eternal_loop', label: 'The Null Loop / Kehampaan (nullify_eternal_loop)' },
    ],
  },
  {
    id: 'conquest_duel_support',
    title: 'Mode Wilayah & Duel — Buff, Shield & Utilitas',
    subtitle: 'Mapping default efek pertahanan, summon, dan Order papan.',
    items: [
      { key: 'buff_row_all', label: 'Buff Semua Sekutu Sebaris (buff_row_all)' },
      { key: 'buff_row_top', label: 'Buff Terkuat Sebaris (buff_row_top)' },
      { key: 'shield_row_all', label: 'Shield & Armor Sebaris (shield_row_all)' },
      { key: 'cosmic_ascend', label: 'Ascend Kosmik (cosmic_ascend)' },
      { key: 'grant_tp_row', label: 'Beri TP Sebaris (grant_tp_row)' },
      { key: 'purify_row', label: 'Purify Sebaris (purify_row)' },
      { key: 'stabilize_row', label: 'Stabilisator Baris (stabilize_row)' },
      { key: 'clockwork_overdrive', label: 'Overdrive Uap Rondina (clockwork_overdrive)' },
      { key: 'summon_graveyard', label: 'Panggil Kuburan / Deck (summon_graveyard)' },
      { key: 'clone_self', label: 'Klon Diri (clone_self)' },
      { key: 'order_damage', label: 'Order: Serangan Papan (order_damage)' },
      { key: 'order_buff', label: 'Order: Buff / TP Papan (order_buff)' },
      { key: 'order_shield', label: 'Order: Armor & Shield Papan (order_shield)' },
      { key: 'order_execute', label: 'Order: Eksekusi Papan (order_execute)' },
    ],
  },
];
