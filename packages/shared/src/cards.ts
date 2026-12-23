import { GOBLIN_RAIDER_CARD } from './conquest.js';
import type {
  ArenaDefinition,
  ArenaId,
  CardDefinition,
  CardInstance,
  CardRarity,
  CosmicAnomalyDefinition,
  CosmicAnomalyId,
  ElementType,
  FactionDefinition,
  GameMode,
  LeaderEffectType,
  MechanicsConfig,
  PresetId,
  RelicDefinition,
  RelicId,
} from './types.js';

export const MIN_DECK_SIZE = 12;
export const MAX_ROW_CARDS = 7;
export const COSMIC_POWER_THRESHOLD = 50;
export const ALL_OF_ONE_DECK_SIZE = 32;
export const ALL_OF_ONE_STARTING_HAND = 12;
export const ALL_OF_ONE_MULLIGAN_SWAPS = 3;
export const ALL_OF_ONE_ROUND_DRAW = 4;
export const THERE_IS_NO_GOD_CARD_ID = 'card_1795711636775';
export const THE_NULL_CARD_ID = 'card_the_null';
export const OUTER_PANTHEON_FACTION_ID = 'faction_cosmic_gods';
export const THERE_IS_NO_GOD_DROP_CHANCE = 0.0005; // 0.05% ultra-rare drop when toggle is OFF
export const NULL_APEX_REQUIRED_ALL_OF_ONE = 5;

export const THE_NULL_FALLBACK_CARD: CardDefinition = {
  id: THE_NULL_CARD_ID,
  name: 'The Null',
  type: 'unit',
  row: 'any',
  power: 999999,
  infinitePower: true,
  ritualOnly: true,
  oncePerMatch: true,
  element: 'void',
  effect: 'nullify_eternal_loop',
  effectValue: 0,
  rarity: 'mythic',
  shield: true,
  immune: true,
  overloadImmune: true,
  artImageUrl: '/uploads/art/the_null_outer_pantheon.jpg',
  borderImageUrl: '',
  tags: ['Outer Pantheon', 'Null', 'Forbidden'],
  description:
    'Entitas Tanpa Keberadaan dari Outer Void Pantheon (Poin ∞). Tidak pernah ada di deck mana pun — hanya bisa dipanggil saat There is No God memicu Loop Abadi dengan mengumpulkan Segel Kartu Tertinggi antar faksi. Memutus Loop Abadi, membanish There is No God selamanya, namun pemanggil tidak dihitung menang (Seri Kehampaan).',
};

export function isRitualOnlyCard(
  card: Pick<CardDefinition, 'id' | 'ritualOnly'>
): boolean {
  return Boolean(card.ritualOnly) || card.id === THE_NULL_CARD_ID;
}

export function isThereIsNoGodCard(
  cardOrId: Pick<CardDefinition, 'id'> | string
): boolean {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId.id;
  return id === THERE_IS_NO_GOD_CARD_ID;
}

export interface FactionApexCardEntry {
  factionId: string;
  factionName: string;
  cardId: string;
  cardName: string;
  power: number;
}

export function getFactionApexCards(
  factionsSnapshot: Record<string, FactionDefinition>
): FactionApexCardEntry[] {
  const out: FactionApexCardEntry[] = [];
  for (const faction of Object.values(factionsSnapshot)) {
    if (faction.id === 'npc_goblin_horde' || faction.cards.length === 0) {
      continue;
    }
    const eligibleUnits = faction.cards.filter(
      (c) => c.type === 'unit' && !isRitualOnlyCard(c) && !isThereIsNoGodCard(c)
    );
    if (eligibleUnits.length === 0) continue;
    const apex = eligibleUnits.reduce((best, cur) =>
      cur.power > best.power ? cur : best
    );
    out.push({
      factionId: faction.id,
      factionName: faction.authorName,
      cardId: apex.id,
      cardName: apex.name,
      power: apex.power,
    });
  }
  return out;
}

export function isCosmicFactionSet(
  factions: Record<string, FactionDefinition> | ReadonlyArray<FactionDefinition>
): boolean {
  const list: ReadonlyArray<FactionDefinition> = Array.isArray(factions)
    ? factions
    : Object.values(factions);
  return list.some((f) =>
    f.cards.some((c: CardDefinition) => c.power >= COSMIC_POWER_THRESHOLD)
  );
}

export const LEADER_EFFECT_META: Record<
  LeaderEffectType,
  { label: string; summary: string }
> = {
  buff_front_all: {
    label: '+Value ke semua unit Baris Depan sendiri',
    summary: 'Memperkuat seluruh unit terbuka di Baris Depan sendiri secara permanen.',
  },
  buff_back_all: {
    label: '+Value ke semua unit Baris Belakang sendiri',
    summary: 'Memperkuat seluruh unit terbuka di Baris Belakang sendiri secara permanen.',
  },
  damage_top_clear: {
    label: '-Value ke terkuat lawan & hapus cuaca negatif',
    summary: 'Menghantam unit terkuat lawan lalu membersihkan cuaca negatif di papan sendiri.',
  },
  lightning_aoe_storm: {
    label: 'Petir Baris Lawan (-Value AoE & Badai 2t)',
    summary: 'Menyambar seluruh unit terbuka pada 1 baris terpadat lawan dan memanggil Badai (2 giliran).',
  },
  bloodmoon_berserk: {
    label: 'Bulan Darah & Kebal Overload (+Value Terkuat)',
    summary: 'Memicu Bulan Darah di Depan sendiri, memberi Kebal Overload sebaris & +Value ke terkuat.',
  },
  revive_graveyard_buff: {
    label: 'Bangkitkan Kuburan Terkuat (+Value & Shield)',
    summary: 'Membangkitkan unit terkuat dari kuburan dengan Shield & +Value bonus permanen.',
  },
  eclipse_drain_all: {
    label: 'Gerhana & Serap Energi (-Value Lawan, Buff Sekutu)',
    summary: 'Memanggil Gerhana, menghantam terkuat lawan (-Value) & memperkuat sekutu terkuat + barisnya.',
  },
  shield_tp_bastion: {
    label: 'Benteng Suci (Shield + Value TP/Armor & Clear)',
    summary: 'Membersihkan cuaca negatif & memberi Shield 1x, +Value TP, dan +Value Armor ke semua unit.',
  },
  imperial_decree_draw: {
    label: 'Titah Kekaisaran (+2 Kartu, +Value & Reset Order)',
    summary: 'Menarik 2 kartu, memberi +Value ke unit terkuat & menyegarkan Order seluruh unit.',
  },
  void_scorch_oblivion: {
    label: 'Oblivion Kehampaan (Gerhana & Hanguskan ≥Value)',
    summary: 'Memicu Gerhana lalu langsung menghanguskan unit terkuat lawan (jika skor ≥Value, atau -Value dmg).',
  },
  abomination_clone_plague: {
    label: 'Klon Aberasi & Wabah Korosi (Klon +Value TP)',
    summary: 'Menyebar Korosi di Depan lawan dan menggandakan unit terkuat sendiri dengan +Value TP.',
  },
  astra_lock_bounty: {
    label: 'Astra Purifikasi (Kunci+Buruan+Dmg & Purify Diri)',
    summary: 'Mengunci, menandai Buruan & menyerang (-Value) unit terkuat lawan sekaligus mempurify seluruh unit sendiri.',
  },
  nusantara_garuda_rally: {
    label: 'Surya Garuda (Rally 2 Baris, +Value & TP Semua)',
    summary: 'Mengaktifkan Rally di Depan & Belakang sendiri serta memberi +Value permanen & TP ke semua unit.',
  },
};

export const ELEMENT_CHAOS_META: Record<
  ElementType,
  { title: string; summary: string }
> = {
  fire: {
    title: 'Supernova',
    summary: 'Membakar seluruh unit terbuka di baris lawan seberang sebesar -25 poin.',
  },
  steel: {
    title: 'Benteng Titan',
    summary: 'Memberi +40 Armor ke diri sendiri & +20 Armor ke sekutu terdekat sebaris.',
  },
  shadow: {
    title: 'Gerhana Batin',
    summary: 'Menyerang unit terkuat lawan -30 poin & memberi +20 TP ke diri sendiri.',
  },
  void: {
    title: 'Rift Kehampaan',
    summary: 'Menyerap -30 dari unit terkuat lawan & mengikis -25 Armor/Shield di baris seberang.',
  },
  flesh: {
    title: 'Mutasi Protoplasma',
    summary: '+20 poin permanen per unit terbuka lain di baris yang sama (maks. +80).',
  },
  arcane: {
    title: 'Lonjakan Mana',
    summary: 'Memberi +25 poin permanen ke sekutu terbuka terkuat lain di baris ini.',
  },
  frost: {
    title: 'Nol Mutlak',
    summary: 'Membekukan unit terkuat lawan (-35 poin & meretakkan -20 Armor).',
  },
  storm: {
    title: 'Sambaran Plasma',
    summary: 'Menyambar hingga 2 unit terbuka lawan secara acak di papan (-30 poin masing-masing).',
  },
  blood: {
    title: 'Pengorbanan Darah',
    summary: 'Menyerang unit terkuat lawan -35 poin dan memperkuat diri sendiri +25 poin.',
  },
  aether: {
    title: 'Radiasi Bintang',
    summary: 'Memberi +35 TP (pelindung damage & debuff) ke diri sendiri dan tetangga sebaris.',
  },
  nature: {
    title: 'Regenerasi Purba',
    summary: 'Memulihkan poin negatif sekutu sebaris (hingga +45) & memberi +20 TP ke diri sendiri.',
  },
  venom: {
    title: 'Wabah Korosif',
    summary: 'Mengikis -25 Armor & memberi -30 damage ke unit terkuat lawan.',
  },
  clockwork: {
    title: 'Distorsi Krono',
    summary: 'Memberi +30 poin permanen & +25 TP ke diri sendiri saat turun.',
  },
  psychic: {
    title: 'Guncangan Mental',
    summary: 'Menghantam -25 poin seluruh unit terbuka lawan yang ber-elemen sama dengan unit terkuatnya.',
  },
  earth: {
    title: 'Gempa Tektonik',
    summary: 'Menghantam unit terkuat Baris Depan lawan -25 poin & menambah +35 Armor sendiri.',
  },
  water: {
    title: 'Tsunami Pasang',
    summary: 'Membersihkan cuaca negatif (Frost/Korosi/Badai) di baris sendiri & memberi +30 TP.',
  },
  wind: {
    title: 'Badai Topan',
    summary: 'Meniupkan angin kosmik (+25 poin permanen ke tetangga kiri & kanan sebaris).',
  },
  sound: {
    title: 'Resonansi Sonik',
    summary: '-20 poin ke seluruh musuh seberang & +15 poin ke semua sekutu lain sebaris.',
  },
  gravity: {
    title: 'Tarik Singularitas',
    summary: 'Menarik 1 unit lawan ke baris seberang (jika muat) dan memberi -35 poin.',
  },
  chaos: {
    title: 'Anarki Kosmik',
    summary: 'Mengacak urutan baris lawan seberang, menyambar acak -45 poin, & +35 ke diri sendiri.',
  },
};

export const ELEMENT_META: Record<
  ElementType,
  { label: string; color: string }
> = {
  fire: { label: 'Api', color: '#E06D6B' },
  steel: { label: 'Baja', color: '#94A3B8' },
  shadow: { label: 'Bayangan', color: '#A78BFA' },
  void: { label: 'Hampa', color: '#38BDF8' },
  flesh: { label: 'Biologis', color: '#7AA384' },
  arcane: { label: 'Arkana', color: '#D4A351' },
  frost: { label: 'Es', color: '#67E8F9' },
  storm: { label: 'Petir', color: '#FACC15' },
  blood: { label: 'Darah', color: '#EF4444' },
  aether: { label: 'Cahaya', color: '#FDE68A' },
  nature: { label: 'Alam', color: '#22C55E' },
  venom: { label: 'Racun', color: '#A3E635' },
  clockwork: { label: 'Waktu', color: '#FB923C' },
  psychic: { label: 'Psikis', color: '#E879F9' },
  earth: { label: 'Tanah', color: '#D97706' },
  water: { label: 'Air', color: '#0EA5E9' },
  wind: { label: 'Angin', color: '#2DD4BF' },
  sound: { label: 'Suara', color: '#F472B6' },
  gravity: { label: 'Gravitasi', color: '#818CF8' },
  chaos: { label: 'Kekacauan', color: '#EC4899' },
};

export interface ElementalResonancePair {
  a: ElementType;
  b: ElementType;
  name: string;
  bonus: number;
  desc: string;
}

export const ELEMENT_RESONANCE_PAIRS: ElementalResonancePair[] = [
  { a: 'fire', b: 'frost', name: 'Uap Termal', bonus: 1, desc: 'Kontras panas & dingin memicu tekanan +1.' },
  { a: 'storm', b: 'steel', name: 'Konduksi', bonus: 1, desc: 'Logam menghantarkan arus petir +1.' },
  { a: 'shadow', b: 'blood', name: 'Ritual Kelam', bonus: 1, desc: 'Darah dan bayangan menguatkan kutukan +1.' },
  { a: 'flesh', b: 'nature', name: 'Evolusi Liar', bonus: 1, desc: 'Jaringan hidup bersimbiosis dengan alam +1.' },
  { a: 'void', b: 'arcane', name: 'Kosmos Arkana', bonus: 1, desc: 'Ruang hampa menyalurkan sihir kuno +1.' },
  { a: 'clockwork', b: 'aether', name: 'Kronologi Cahaya', bonus: 1, desc: 'Mekanisme waktu diselaraskan cahaya +1.' },
  { a: 'venom', b: 'flesh', name: 'Bisa Korosif', bonus: 1, desc: 'Racun menginfeksi daging menjadi senjata +1.' },
  { a: 'psychic', b: 'void', name: 'Gema Psikis', bonus: 1, desc: 'Pikiran beresonansi menembus dimensi +1.' },
  { a: 'earth', b: 'water', name: 'Lumpur Purba', bonus: 1, desc: 'Tanah dan air mengikat fondasi baris +1.' },
  { a: 'wind', b: 'sound', name: 'Gema Topan', bonus: 1, desc: 'Angin menyebarkan gelombang suara +1.' },
  { a: 'gravity', b: 'chaos', name: 'Singularitas', bonus: 1, desc: 'Gravitasi dan kekacauan melengkungkan ruang +1.' },
  { a: 'water', b: 'storm', name: 'Badai Samudra', bonus: 1, desc: 'Air menghantarkan sambaran badai +1.' },
  { a: 'earth', b: 'nature', name: 'Hutan Batu', bonus: 1, desc: 'Akar alam menguatkan pertahanan tanah +1.' },
  { a: 'chaos', b: 'fire', name: 'Kobar Anarki', bonus: 1, desc: 'Kekacauan menyulut bara api +1.' },
];

export interface ElementChainResult {
  kind: 'link' | 'resonance';
  bonus: number;
  label: string;
}

export function getElementChain(
  elA: ElementType,
  elB: ElementType
): ElementChainResult | null {
  if (elA === elB) {
    return {
      kind: 'link',
      bonus: 2,
      label: `Rantai ${ELEMENT_META[elA]?.label ?? elA}`,
    };
  }
  const pair = ELEMENT_RESONANCE_PAIRS.find(
    (p) => (p.a === elA && p.b === elB) || (p.a === elB && p.b === elA)
  );
  if (pair) {
    return {
      kind: 'resonance',
      bonus: pair.bonus,
      label: pair.name,
    };
  }
  return null;
}

export const RARITY_META: Record<
  CardRarity,
  { label: string; color: string; badge: string; borderColor: string }
> = {
  common: { label: 'Biasa', color: '#94A3B8', badge: 'BIASA', borderColor: '#64748B' },
  rare: { label: 'Langka', color: '#38BDF8', badge: '◆ LANGKA', borderColor: '#38BDF8' },
  epic: { label: 'Epik', color: '#C084FC', badge: '❖ EPIK', borderColor: '#A855F7' },
  legendary: { label: 'Legendaris', color: '#F59E0B', badge: '♛ LEGENDARIS', borderColor: '#F59E0B' },
  mythic: { label: 'Mitos', color: '#F43F5E', badge: '✦ MITOS ✦', borderColor: '#F43F5E' },
};

export const PRESETS: Record<Exclude<PresetId, 'custom'>, MechanicsConfig> = {
  classic: {
    overload: false,
    scars: false,
    phantom: false,
    overclock: false,
    link: false,
  },
  tactical: {
    overload: true,
    scars: false,
    phantom: false,
    overclock: false,
    link: true,
  },
};

export const ARENAS: Record<ArenaId, ArenaDefinition> = {
  neutral: {
    id: 'neutral',
    name: 'Perpustakaan Hening',
    description: 'Tidak ada modifikasi poin tambahan.',
  },
  front_boost: {
    id: 'front_boost',
    name: 'Arena Membara',
    description: 'Semua unit terbuka di Baris Depan mendapat +1 poin.',
  },
  back_boost: {
    id: 'back_boost',
    name: 'Menara Angin',
    description: 'Semua unit terbuka di Baris Belakang mendapat +1 poin.',
  },
  underdog: {
    id: 'underdog',
    name: 'Kabut Penyeimbang',
    description: 'Semua unit terbuka dengan nilai dasar ≤ 4 (≤ 180 Kosmik) mendapat bonus besar.',
  },
  abyssal_library: {
    id: 'abyssal_library',
    name: 'Perpustakaan Jurang',
    description: 'Unit elemen Void, Shadow, Arcane, Psychic & Chaos mendapat +55 poin (+2 klasik).',
  },
  blood_eclipse: {
    id: 'blood_eclipse',
    name: 'Kuil Gerhana Darah',
    description: 'Unit elemen Fire, Blood, Biologis & Venom mendapat +55 poin (+2 klasik).',
  },
  clockwork_citadel: {
    id: 'clockwork_citadel',
    name: 'Benteng Roda Gigi',
    description: 'Unit elemen Steel, Clockwork, Earth & Gravity mendapat +55 poin (+2 klasik).',
  },
  celestial_shrine: {
    id: 'celestial_shrine',
    name: 'Gerbang Langit Aether',
    description: 'Unit elemen Aether, Storm, Frost, Wind, Water, Nature & Sound mendapat +55 poin (+2 klasik).',
  },
};

export const ARENA_IDS: ArenaId[] = [
  'neutral',
  'front_boost',
  'back_boost',
  'underdog',
  'abyssal_library',
  'blood_eclipse',
  'clockwork_citadel',
  'celestial_shrine',
];

export const RELIC_CATALOG: Record<RelicId, RelicDefinition> = {
  eternal_ink: {
    id: 'eternal_ink',
    name: 'Tinta Abadi',
    badge: '+70 Armor',
    color: '#94A3B8',
    description: 'Unit pertama yang Anda turunkan tiap ronde mendapat +70 Armor.',
  },
  chrono_bell: {
    id: 'chrono_bell',
    name: 'Lonceng Krono',
    badge: 'Order Instan',
    color: '#38BDF8',
    description: 'Unit ber-Order pertama Anda tiap ronde langsung Siap (Order Ready) di giliran yang sama.',
  },
  blood_seal: {
    id: 'blood_seal',
    name: 'Segel Darah',
    badge: 'Warisan +65',
    color: '#F43F5E',
    description: 'Setiap unit Anda gugur di papan, 1 sekutu terkuat Anda mendapat +65 Power permanen.',
  },
  aether_mirror: {
    id: 'aether_mirror',
    name: 'Cermin Aether',
    badge: 'Shield Awal',
    color: '#FDE68A',
    description: 'Unit pertama yang Anda turunkan tiap ronde langsung mendapat Shield 1x.',
  },
  quill_of_fate: {
    id: 'quill_of_fate',
    name: 'Pena Takdir',
    badge: 'Depan +45',
    color: '#FB923C',
    description: 'Setiap unit yang Anda turunkan ke Baris Depan langsung mendapat +45 Power permanen.',
  },
  abyss_grimoire: {
    id: 'abyss_grimoire',
    name: 'Grimoire Jurang',
    badge: 'Belakang +45',
    color: '#C084FC',
    description: 'Setiap unit yang Anda turunkan ke Baris Belakang langsung mendapat +45 Power permanen.',
  },
};

export const RELIC_IDS: RelicId[] = [
  'eternal_ink',
  'chrono_bell',
  'blood_seal',
  'aether_mirror',
  'quill_of_fate',
  'abyss_grimoire',
];

export const STARTER_FACTIONS: FactionDefinition[] = [
  {
    id: 'faction_lovecraft',
    authorName: 'H.P. Lovecraft',
    universeTitle: 'Cthulhu Mythos',
    description:
      'Entitas kosmik kuno, kultus terlarang, dan kengerian dari kedalaman R’lyeh.',
    themeColor: '#0F292E',
    accentColor: '#D4A351',
    defaultBorderImageUrl: '',
    cardBackImageUrl: '',
    leader: {
      id: 'lov_leader',
      name: 'H.P. Lovecraft',
      skillName: "Panggilan R'lyeh",
      scope: 'match',
      effect: 'buff_front_all',
      effectValue: 3,
      artImageUrl: '',
      description:
        '1x per Duel: Memberi +3 permanen ke semua unit terbuka di Baris Depan sendiri.',
    },
    cards: [
      {
        id: 'lov_cthulhu',
        name: 'Great Cthulhu',
        type: 'unit',
        row: 'front',
        power: 9,
        element: 'shadow',
        effect: 'none',
        effectValue: 0,
        rarity: 'legendary',
        tags: ['Elder', 'Deep'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Pemimpin raksasa tertidur di R’lyeh. Poin tinggi, rawan Overload.',
      },
      {
        id: 'lov_starspawn',
        name: 'Star-Spawn',
        type: 'unit',
        row: 'front',
        power: 8,
        element: 'fire',
        effect: 'none',
        effectValue: 0,
        rarity: 'rare',
        tags: ['Cosmic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Penyerang kosmik tangguh untuk Baris Depan.',
      },
      {
        id: 'lov_shoggoth',
        name: 'Shoggoth',
        type: 'unit',
        row: 'front',
        power: 7,
        element: 'shadow',
        effect: 'none',
        effectValue: 0,
        rarity: 'rare',
        armor: 2,
        tags: ['Bio'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Massa protoplasma berzirah (2 Armor) yang kokoh di Baris Depan.',
      },
      {
        id: 'lov_deepone',
        name: 'Deep One Raider',
        type: 'unit',
        row: 'front',
        power: 5,
        element: 'steel',
        effect: 'buff_row_all',
        effectValue: 1,
        rarity: 'common',
        armor: 1,
        tags: ['Deep'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: +1 permanen ke semua sekutu lain sebaris (1 Armor).',
      },
      {
        id: 'lov_mover',
        name: "Tentakel R'lyeh",
        type: 'unit',
        row: 'front',
        power: 4,
        element: 'shadow',
        effect: 'move_enemy_row',
        effectValue: 1,
        rarity: 'rare',
        tags: ['Deep'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy (Pilih Target): Pindahkan 1 unit lawan ke baris berlawanan & beri -1.',
      },
      {
        id: 'lov_nyarla',
        name: 'Nyarlathotep',
        type: 'unit',
        row: 'back',
        power: 6,
        element: 'shadow',
        effect: 'none',
        effectValue: 0,
        rarity: 'legendary',
        tags: ['Elder', 'Avatar'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Kekacauan merangkak dengan poin stabil di Baris Belakang.',
      },
      {
        id: 'lov_migo',
        name: 'Mi-Go Scientist',
        type: 'unit',
        row: 'back',
        power: 4,
        element: 'flesh',
        effect: 'drain_choose',
        effectValue: 2,
        rarity: 'rare',
        tags: ['Bio'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy (Pilih Target): Serap -2 dari unit lawan dan tambahkan ke diri sendiri.',
      },
      {
        id: 'lov_cultist',
        name: "Cultist of R'lyeh",
        type: 'unit',
        row: 'back',
        power: 4,
        element: 'steel',
        effect: 'damage_enemy_top',
        effectValue: 2,
        rarity: 'common',
        tags: ['Cultist'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: -2 permanen ke unit terbuka terkuat lawan.',
      },
      {
        id: 'lov_elderthing',
        name: 'Elder Thing',
        type: 'unit',
        row: 'back',
        power: 4,
        element: 'void',
        effect: 'boost_per_tag',
        effectValue: 2,
        rarity: 'rare',
        tags: ['Elder', 'Cosmic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: +2 permanen per sekutu bertag Elder/Cosmic yang terbuka di papan.',
      },
      {
        id: 'lov_scholar',
        name: 'Miskatonic Scholar',
        type: 'unit',
        row: 'back',
        power: 3,
        element: 'arcane',
        effect: 'purify_row',
        effectValue: 1,
        rarity: 'common',
        tags: ['Cultist', 'Arcane'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Purify: Lepas kunci & pulihkan poin negatif sebaris + beri 1 Armor.',
      },
      {
        id: 'lov_engine',
        name: 'Altar Dagon',
        type: 'unit',
        row: 'back',
        power: 3,
        element: 'steel',
        effect: 'engine_neighbor',
        effectValue: 1,
        rarity: 'rare',
        tags: ['Relic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Engine: Tiap akhir giliran Anda, +1 permanen ke tetangga kiri & kanan.',
      },
      {
        id: 'lov_nightgaunt',
        name: 'Night-Gaunt',
        type: 'unit',
        row: 'any',
        power: 5,
        element: 'void',
        effect: 'none',
        effectValue: 0,
        rarity: 'rare',
        resilient: true,
        immune: true,
        tags: ['Cosmic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Resilient & Kebal Target: Bertahan ke ronde berikut & tak bisa dipilih target manual.',
      },
      {
        id: 'lov_tindalos',
        name: 'Hound of Tindalos',
        type: 'unit',
        row: 'any',
        power: 5,
        element: 'shadow',
        effect: 'damage_choose',
        effectValue: 3,
        rarity: 'rare',
        tags: ['Cosmic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy (Pilih Target): -3 permanen ke 1 unit terbuka lawan pilihanmu.',
      },
      {
        id: 'lov_byakhee',
        name: 'Byakhee',
        type: 'unit',
        row: 'any',
        power: 4,
        element: 'fire',
        effect: 'none',
        effectValue: 0,
        rarity: 'common',
        shield: true,
        tags: ['Cosmic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Shield 1x: Menahan 1 serangan damage pertama untuk menjaga Spatial Link.',
      },
      {
        id: 'lov_ghoul',
        name: "Pickman's Ghoul",
        type: 'unit',
        row: 'front',
        power: 3,
        element: 'shadow',
        effect: 'spy_draw',
        effectValue: 1,
        rarity: 'common',
        tags: ['Cultist'],
        artImageUrl: '',
        borderImageUrl: '',
        description:
          'Spy: Masuk ke tengah Baris Depan lawan (memutus Link) dan tarik +1 kartu.',
      },
      {
        id: 'lov_innsmouth',
        name: 'Kabut Innsmouth',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'void',
        effect: 'weather_frost',
        effectValue: 2,
        rarity: 'common',
        tags: ['Hazard'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca: Menerapkan frost (-2 semua unit) di baris target lawan.',
      },
      {
        id: 'lov_corrosion',
        name: 'Asam Yuggoth',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'flesh',
        effect: 'weather_corrosion',
        effectValue: 1,
        rarity: 'common',
        tags: ['Hazard'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca Korosi: Unit terkuat baris lawan terkena -1 permanen tiap awal gilirannya.',
      },
      {
        id: 'lov_eclipse',
        name: 'Gerhana Carcosa',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'shadow',
        effect: 'weather_eclipse',
        effectValue: 2,
        rarity: 'rare',
        tags: ['Hazard'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca Gerhana: Unit Bayangan/Hampa +2, unit Api/Biologis -2 di baris target mana saja.',
      },
      {
        id: 'lov_necro',
        name: 'Ritual Necronomicon',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'arcane',
        effect: 'weather_rally',
        effectValue: 2,
        rarity: 'rare',
        tags: ['Ritual'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca: Menerapkan rally (+2 semua unit) di baris target sendiri.',
      },
      {
        id: 'lov_eldersign',
        name: 'Tanda Elder Sign',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'steel',
        effect: 'weather_clear',
        effectValue: 0,
        rarity: 'common',
        tags: ['Relic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca: Menghapus seluruh efek cuaca aktif di papan.',
      },
    ],
  },
  {
    id: 'faction_kosemen',
    authorName: 'C. M. Kösemen',
    universeTitle: 'All Tomorrows',
    description:
      'Evolusi spekulatif miliaran tahun, rekayasa genetik Qu, dan peradaban pasca-manusia.',
    themeColor: '#2B1419',
    accentColor: '#E5C9A8',
    defaultBorderImageUrl: '',
    cardBackImageUrl: '',
    leader: {
      id: 'kos_leader',
      name: 'C. M. Kösemen',
      skillName: 'Rekayasa Genetik Qu',
      scope: 'round',
      effect: 'damage_top_clear',
      effectValue: 2,
      artImageUrl: '',
      description:
        '1x per Ronde: Memberi -2 ke unit terbuka terkuat lawan dan membersihkan cuaca negatif di baris sendiri.',
    },
    cards: [
      {
        id: 'kos_qu',
        name: 'The Qu',
        type: 'unit',
        row: 'front',
        power: 9,
        element: 'fire',
        effect: 'none',
        effectValue: 0,
        rarity: 'legendary',
        tags: ['Qu', 'Creator'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Penguasa evolusi galaksi dengan kekuatan besar.',
      },
      {
        id: 'kos_sauro',
        name: 'Saurosapient Rider',
        type: 'unit',
        row: 'front',
        power: 7,
        element: 'flesh',
        effect: 'none',
        effectValue: 0,
        rarity: 'rare',
        armor: 2,
        shield: true,
        tags: ['Posthuman'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Penunggang reptil dengan Shield 1x & 2 Armor di Baris Depan.',
      },
      {
        id: 'kos_gravital',
        name: 'Gravital Sphere',
        type: 'unit',
        row: 'front',
        power: 7,
        element: 'steel',
        effect: 'none',
        effectValue: 0,
        rarity: 'legendary',
        tags: ['Machine'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Bola mesin pengendali gravitasi di Baris Depan.',
      },
      {
        id: 'kos_killerfolk',
        name: 'Killer Folk',
        type: 'unit',
        row: 'front',
        power: 4,
        element: 'flesh',
        effect: 'damage_row_all',
        effectValue: 2,
        rarity: 'rare',
        tags: ['Posthuman'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: Menyerang -2 ke seluruh unit terbuka di baris lawan seberang.',
      },
      {
        id: 'kos_mover',
        name: 'Graviton Shift',
        type: 'unit',
        row: 'front',
        power: 4,
        element: 'steel',
        effect: 'move_enemy_row',
        effectValue: 1,
        rarity: 'rare',
        tags: ['Machine'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy (Pilih Target): Pindahkan 1 unit lawan ke baris berlawanan & beri -1.',
      },
      {
        id: 'kos_astero',
        name: 'Asteromorph',
        type: 'unit',
        row: 'back',
        power: 5,
        element: 'void',
        effect: 'none',
        effectValue: 0,
        rarity: 'legendary',
        immune: true,
        resilient: true,
        tags: ['Posthuman', 'Void'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Resilient & Kebal Target: Bertahan ke ronde berikut & kebal serangan pilih target.',
      },
      {
        id: 'kos_ruinhaunter',
        name: 'Ruin Haunter',
        type: 'unit',
        row: 'back',
        power: 4,
        element: 'arcane',
        effect: 'scorch_highest',
        effectValue: 8,
        rarity: 'rare',
        tags: ['Posthuman', 'Relic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Eksekusi: Hancurkan unit terkuat lawan jika skornya ≥ 8 (atau beri -3).',
      },
      {
        id: 'kos_toolbreeder',
        name: 'Tool Breeder',
        type: 'unit',
        row: 'back',
        power: 4,
        element: 'flesh',
        effect: 'shield_row_all',
        effectValue: 1,
        rarity: 'rare',
        tags: ['Posthuman', 'Bio'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: Beri Shield 1x & +1 Armor ke semua sekutu lain sebaris.',
      },
      {
        id: 'kos_satyriac',
        name: 'Satyriac Bard',
        type: 'unit',
        row: 'back',
        power: 4,
        element: 'fire',
        effect: 'buff_row_all',
        effectValue: 1,
        rarity: 'common',
        tags: ['Posthuman'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: +1 permanen ke semua sekutu lain sebaris.',
      },
      {
        id: 'kos_modular',
        name: 'Modular Colony',
        type: 'unit',
        row: 'back',
        power: 3,
        element: 'steel',
        effect: 'boost_per_element',
        effectValue: 2,
        rarity: 'common',
        tags: ['Posthuman', 'Colony'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy: +2 permanen per sekutu elemen Baja lain di baris yang sama.',
      },
      {
        id: 'kos_engine',
        name: 'Simbiosis Aktif',
        type: 'unit',
        row: 'back',
        power: 3,
        element: 'fire',
        effect: 'engine_damage',
        effectValue: 1,
        rarity: 'rare',
        tags: ['Bio'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Engine Serang: Tiap akhir giliran Anda, -1 permanen ke unit terkuat lawan.',
      },
      {
        id: 'kos_symbiote',
        name: 'Symbiote Host',
        type: 'unit',
        row: 'any',
        power: 4,
        element: 'void',
        effect: 'lock_unit',
        effectValue: 1,
        rarity: 'rare',
        tags: ['Bio', 'Qu'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Kunci (Pilih Target): Nonaktifkan Engine/Resilient/Shield 1 unit lawan & beri -1.',
      },
      {
        id: 'kos_asymmetric',
        name: 'Asymmetric Stalker',
        type: 'unit',
        row: 'any',
        power: 5,
        element: 'shadow',
        effect: 'damage_choose',
        effectValue: 3,
        rarity: 'rare',
        tags: ['Posthuman'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Deploy (Pilih Target): -3 permanen ke 1 unit terbuka lawan pilihanmu.',
      },
      {
        id: 'kos_ptero',
        name: 'Pterosapien',
        type: 'unit',
        row: 'any',
        power: 4,
        element: 'fire',
        effect: 'none',
        effectValue: 0,
        rarity: 'common',
        tags: ['Posthuman'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Fleksibel untuk memicu Spatial Link.',
      },
      {
        id: 'kos_colonial',
        name: 'Colonial Watcher',
        type: 'unit',
        row: 'front',
        power: 3,
        element: 'shadow',
        effect: 'spy_draw',
        effectValue: 1,
        rarity: 'common',
        tags: ['Posthuman'],
        artImageUrl: '',
        borderImageUrl: '',
        description:
          'Spy: Masuk ke tengah Baris Depan lawan (memutus Link) dan tarik +1 kartu.',
      },
      {
        id: 'kos_mutation',
        name: 'Mutasi Paksa Qu',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'flesh',
        effect: 'weather_frost',
        effectValue: 2,
        rarity: 'common',
        tags: ['Hazard'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca: Menerapkan frost (-2 semua unit) di baris target lawan.',
      },
      {
        id: 'kos_storm',
        name: 'Badai Radiasi',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'void',
        effect: 'weather_storm',
        effectValue: 2,
        rarity: 'rare',
        tags: ['Hazard'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca Badai (2 giliran): -2 permanen ke unit paling kiri & kanan baris lawan.',
      },
      {
        id: 'kos_bloodmoon',
        name: 'Bulan Evolusi',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'fire',
        effect: 'weather_bloodmoon',
        effectValue: 3,
        rarity: 'rare',
        tags: ['Evolution'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca Bulan Darah: Semua unit baris sendiri +3, tetapi batas Overload turun ke 14!',
      },
      {
        id: 'kos_evolution',
        name: 'Evolusi Terpadu',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'arcane',
        effect: 'weather_rally',
        effectValue: 2,
        rarity: 'common',
        tags: ['Evolution'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca: Menerapkan rally (+2 semua unit) di baris target sendiri.',
      },
      {
        id: 'kos_stasis',
        name: 'Stasis Kosmik',
        type: 'weather',
        row: 'any',
        power: 0,
        element: 'steel',
        effect: 'weather_clear',
        effectValue: 0,
        rarity: 'common',
        tags: ['Relic'],
        artImageUrl: '',
        borderImageUrl: '',
        description: 'Cuaca: Menghapus seluruh efek cuaca aktif di papan.',
      },
    ],
  },
];

export const ORCHESTRATOR_FACTION: FactionDefinition = {
  id: 'faction_orchestrator',
  authorName: 'Orchestrator',
  universeTitle: 'Kerajaan Rondon • Kontrak & Kuasa',
  description:
    'Faksi khusus sang Orchestrator dan Exy: hanya memiliki 2 unit bintang kecil elit (Luna & Astra), bertarung dengan 19 Kartu Power berdaya ledak tinggi & pasif Resonansi Kontrak (+140 permanen + 35 Armor tiap Power).',
  themeColor: '#23162D',
  accentColor: '#D4A351',
  defaultBorderImageUrl: '',
  cardBackImageUrl: '',
  leader: {
    id: 'orch_leader',
    name: 'Orchestrator of Rondon',
    skillName: 'Titah Kontrak Agung',
    scope: 'match',
    effect: 'buff_front_all',
    effectValue: 320,
    artImageUrl: '',
    description:
      '1x per Duel: Memberi +320 permanen ke seluruh unit terbuka di Baris Depan sendiri.',
  },
  cards: [
    // 2 Unit Bintang Kecil Elit (Luna & Astra)
    {
      id: 'orch_luna',
      name: 'Luna',
      type: 'unit',
      row: 'front',
      power: 420,
      element: 'aether',
      effect: 'shield_row_all',
      effectValue: 100,
      orderEffect: 'buff_ally',
      orderValue: 180,
      armor: 120,
      shield: true,
      resilient: true,
      overloadImmune: true,
      rarity: 'legendary',
      tags: ['Rondon', 'Kontrak'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Shield • Kebal Overload • 120 Armor. Deploy: Shield & +100 Armor sebaris. Order: +180 permanen diri sendiri. Resonansi: +140 tiap Kartu Power.',
    },
    {
      id: 'orch_astra',
      name: 'Astra',
      type: 'unit',
      row: 'back',
      power: 440,
      element: 'arcane',
      effect: 'buff_row_all',
      effectValue: 150,
      orderEffect: 'damage_enemy',
      orderValue: 220,
      armor: 120,
      shield: true,
      resilient: true,
      overloadImmune: true,
      rarity: 'legendary',
      tags: ['Rondon', 'Kontrak'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Shield • Kebal Overload • 120 Armor. Deploy: +150 permanen sekutu sebaris. Order: -220 ke unit terkuat lawan. Resonansi: +140 tiap Kartu Power.',
    },
    // 19 Kartu Power Non-Unit (seperti Cuaca / Sihir Taktis)
    {
      id: 'orch_pwr_execute_1',
      name: 'Power: Execute Kontrak',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'shadow',
      effect: 'execute_choose',
      effectValue: 1,
      rarity: 'legendary',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Pilih 1 unit lawan dan lenyapkan langsung dari papan!',
    },
    {
      id: 'orch_pwr_execute_2',
      name: 'Power: Vonis Gerbang',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'void',
      effect: 'execute_choose',
      effectValue: 1,
      rarity: 'legendary',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Eksekusi langsung 1 unit lawan pilihanmu!',
    },
    {
      id: 'orch_pwr_scorch_1',
      name: 'Power: Scorch Rondon',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'fire',
      effect: 'scorch_highest',
      effectValue: 100,
      rarity: 'epic',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Hanguskan seluruh unit terkuat di baris lawan target (skor ≥ 100)!',
    },
    {
      id: 'orch_pwr_scorch_2',
      name: 'Power: Api Kontrak',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'fire',
      effect: 'scorch_highest',
      effectValue: 100,
      rarity: 'epic',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Membakar seluruh unit terkuat di baris lawan target (skor ≥ 100).',
    },
    {
      id: 'orch_pwr_aoe_1',
      name: 'Power: Gelombang Tekanan',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'storm',
      effect: 'damage_row_all',
      effectValue: 190,
      rarity: 'rare',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Memberi -190 ke semua unit terbuka di baris target lawan.',
    },
    {
      id: 'orch_pwr_aoe_2',
      name: 'Power: Hujan Bintang',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'gravity',
      effect: 'damage_row_all',
      effectValue: 190,
      rarity: 'rare',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Menyerang seluruh unit di baris target lawan sebesar -190.',
    },
    {
      id: 'orch_pwr_snipe_1',
      name: 'Power: Tombak Astral',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'arcane',
      effect: 'damage_enemy_top',
      effectValue: 340,
      rarity: 'rare',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Memberi -340 ke unit terkuat lawan.',
    },
    {
      id: 'orch_pwr_snipe_2',
      name: 'Power: Panah Kontrak',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'damage_enemy_top',
      effectValue: 340,
      rarity: 'rare',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Menjatuhkan -340 ke unit terkuat lawan.',
    },
    {
      id: 'orch_pwr_buff_1',
      name: 'Power: Berkah Orchestrator',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'buff_row_all',
      effectValue: 260,
      rarity: 'epic',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Beri +260 permanen ke seluruh unit di baris sendiri.',
    },
    {
      id: 'orch_pwr_buff_2',
      name: 'Power: Resonansi Exy',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'buff_row_all',
      effectValue: 260,
      rarity: 'epic',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Tingkatkan +260 permanen seluruh unit di baris sendiri.',
    },
    {
      id: 'orch_pwr_shield_1',
      name: 'Power: Aegis Rondon',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'steel',
      effect: 'shield_row_all',
      effectValue: 150,
      rarity: 'common',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Beri Shield 1x & +150 Armor ke seluruh unit di baris sendiri.',
    },
    {
      id: 'orch_pwr_stabilize_1',
      name: 'Power: Segel Keseimbangan',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'arcane',
      effect: 'stabilize_row',
      effectValue: 150,
      rarity: 'common',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Buat seluruh unit baris sendiri kebal Overload (+150 Armor).',
    },
    {
      id: 'orch_pwr_frost',
      name: 'Power: Kabut Beku Gate',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'frost',
      effect: 'weather_frost',
      effectValue: 110,
      rarity: 'common',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power Cuaca: Membekukan baris lawan (-110 poin tiap unit).',
    },
    {
      id: 'orch_pwr_storm',
      name: 'Power: Badai Petir Kontrak',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'storm',
      effect: 'weather_storm',
      effectValue: 120,
      rarity: 'rare',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power Cuaca: Badai listrik di baris lawan (-120 tiap giliran, 2 giliran).',
    },
    {
      id: 'orch_pwr_drain',
      name: 'Power: Serap Astral',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'shadow',
      effect: 'drain_choose',
      effectValue: 260,
      rarity: 'epic',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Kartu Power: Serap -260 poin dari unit lawan pilihan dan alihkan menjadi +260 permanen ke unit Orchestrator terkuatmu!',
    },
    {
      id: 'orch_pwr_rally',
      name: 'Power: Panji Rondon',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'weather_rally',
      effectValue: 180,
      rarity: 'common',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power: Memberi +180 rally ke semua unit di baris sendiri.',
    },
    {
      id: 'orch_pwr_seize',
      name: 'Power: Kontrak Paksa',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'void',
      effect: 'seize_unit_choose',
      effectValue: 480,
      rarity: 'legendary',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Kartu Power: Ikat kontrak & rebut 1 unit lawan pilihan (skor ≤ 480) pindah ke barisanmu!',
    },
    {
      id: 'orch_pwr_clear',
      name: 'Power: Langit Cerah Rondon',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'weather_clear',
      effectValue: 0,
      rarity: 'common',
      tags: ['Power'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Kartu Power Cuaca: Menghapus seluruh efek cuaca aktif di papan.',
    },
    {
      id: 'orch_pwr_cleaner',
      name: 'Power: Cleaner',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'void',
      effect: 'cleaner_row_execute',
      effectValue: 700,
      rarity: 'legendary',
      maxUsesPerMatch: 2,
      rareDropChance: 0.22,
      tags: ['Power', 'Cleaner'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Kartu Power Langka (Maks 2x/Duel): Execute seluruh unit terbuka di 1 baris musuh yang berkekuatan di bawah 700.',
    },
  ],
};

export const RONDINA_FACTION: FactionDefinition = {
  id: 'faction_rondina',
  authorName: 'Rondina',
  universeTitle: 'Iron & Soot Chronicles',
  description:
    'Faksi Dark Steampunk dari kota baja Rondina yang dipimpin Lord Archibald Vance. Menggabungkan Automaton berlapis Armor, Alchemist Transmutasi, Syndicate bayangan, serta keajaiban waktu Chronobreak milik Dimitri.',
  themeColor: '#1B1815',
  accentColor: '#C88A3B',
  defaultBorderImageUrl: '',
  cardBackImageUrl: '',
  leader: {
    id: 'ron_leader_vance',
    name: 'Lord Archibald Vance',
    skillName: 'Aegis of the Iron Foundry',
    scope: 'match',
    effect: 'shield_tp_bastion',
    effectValue: 220,
    artImageUrl: '',
    description:
      '1x per Duel: Benteng Besi Rondina — Beri Shield 1x, +220 TP & +220 Armor ke seluruh unit terbuka di Baris Depan sendiri.',
  },
  cards: [
    {
      id: 'ron_dimitri',
      name: 'Dimitri Shostakovich, The Steam Colossus',
      type: 'unit',
      row: 'front',
      power: 530,
      element: 'clockwork',
      effect: 'chronobreak',
      effectValue: 140,
      extraSkills: [{ effect: 'clockwork_overdrive', effectValue: 90 }],
      orderEffect: 'temporal_stasis',
      orderValue: 120,
      armor: 160,
      shield: true,
      overloadImmune: true,
      chronoImmune: true,
      rarity: 'mythic',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'CHRONOBREAK • Overdrive Uap (+90) • Kebal Chrono • Shield • Kebal Overload • 160 Armor. Deploy: Putar balik papan maks 5 giliran & RESET semua kartu non-Rondina (HANYA faksi Rondina yang kebal!), serap +50 Power & Armor per unit ter-chrono, aktifkan Overdrive Uap sebaris, lalu +1 Aksi Tambahan GRATIS! Order (Temporal Stasis): Bekukan & kunci 1 baris musuh, hapus TP & -120 kerusakan.',
      lore:
        'Arsitek jam raksasa dan raksasa uap dari menara besi Rondina. Di balik suara roda gigi yang dingin, Dimitri adalah satu-satunya sosok di seluruh kota baja yang tidak pernah gentar menatap kekuatan chaos tak terbendung milik Helena Finch—menerimanya bukan sebagai monster atau senjata, melainkan sebagai anak yang ia lindungi.',
    },
    {
      id: 'ron_viktor',
      name: 'Magistrate Viktor Crowne',
      type: 'unit',
      row: 'back',
      power: 390,
      element: 'steel',
      effect: 'banish_choose',
      effectValue: 380,
      orderEffect: 'damage_enemy',
      orderValue: 175,
      rarity: 'legendary',
      tags: ['Syndicate', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Deploy: Banish 1 unit lawan pilihan (≤ 380 poin) tanpa kuburan/Deathwish. Order: Tembak -175 ke 1 unit lawan.',
    },
    {
      id: 'ron_evelyn',
      name: 'Doctor Evelyn Ashworth',
      type: 'unit',
      row: 'back',
      power: 365,
      element: 'venom',
      effect: 'alchemical_transmute',
      effectValue: 195,
      shield: true,
      rarity: 'legendary',
      tags: ['Alchemist', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Transmutasi Alkimia • Shield. Deploy: Kuras -195 dari unit terkuat lawan lalu ubah menjadi +195 TP & +98 Armor ke seluruh sekutu sebaris!',
    },
    {
      id: 'ron_gideon',
      name: 'Captain Gideon Blackwood',
      type: 'unit',
      row: 'front',
      power: 385,
      element: 'fire',
      effect: 'clockwork_overdrive',
      effectValue: 125,
      armor: 140,
      resilient: true,
      chronoImmune: true,
      rarity: 'legendary',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Overdrive Uap • Resilient • Kebal Chrono • 140 Armor. Deploy: +125 permanen ke seluruh unit sebaris + ubah 50% Armor mereka menjadi Power permanen & beri +50 Armor baru!',
    },
    {
      id: 'ron_alistair',
      name: 'Warden Alistair Grimsby',
      type: 'unit',
      row: 'front',
      power: 330,
      element: 'steel',
      effect: 'stabilize_row',
      effectValue: 100,
      taunt: true,
      armor: 140,
      rarity: 'epic',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Taunt • 140 Armor. Deploy: Stabilkan seluruh unit sebaris (kebal Overload + 100 Armor).',
    },
    {
      id: 'ron_julian',
      name: 'Maestro Julian Mercer',
      type: 'unit',
      row: 'back',
      power: 310,
      element: 'sound',
      effect: 'engine_neighbor',
      effectValue: 85,
      tempPower: 120,
      rarity: 'epic',
      tags: ['Alchemist', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '120 TP Awal. Engine: Tiap giliran memberi +85 permanen ke tetangga kiri/kanan di baris ini.',
    },
    {
      id: 'ron_silas',
      name: 'Silas Vex, The Velvet Hunter',
      type: 'unit',
      row: 'any',
      power: 320,
      element: 'shadow',
      effect: 'mark_bounty',
      effectValue: 180,
      orderEffect: 'damage_enemy',
      orderValue: 150,
      rarity: 'epic',
      tags: ['Syndicate', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Deploy: Pasang Bounty pada 1 unit lawan (+180 bonus saat tumbang). Order: Tembak -150 ke unit lawan.',
    },
    {
      id: 'ron_clara',
      name: 'Mortician Clara Holloway',
      type: 'unit',
      row: 'back',
      power: 300,
      element: 'clockwork',
      effect: 'summon_graveyard',
      effectValue: 385,
      rarity: 'legendary',
      tags: ['Alchemist', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Deploy: Bangkitkan kembali 1 unit dari kuburan sendiri (skor dasar ≤ 385) ke papan.',
    },
    {
      id: 'ron_gearhart',
      name: 'Arthur & Elias Gearhart',
      type: 'unit',
      row: 'any',
      power: 300,
      element: 'clockwork',
      effect: 'clone_self',
      effectValue: 1,
      armor: 80,
      rarity: 'epic',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '80 Armor. Deploy: Menciptakan klon mekanis si kembar Gearhart di baris yang sama.',
    },
    {
      id: 'ron_edwin',
      name: 'Constable Edwin Thorne',
      type: 'unit',
      row: 'any',
      power: 280,
      element: 'steel',
      effect: 'lock_unit',
      effectValue: 120,
      armor: 90,
      rarity: 'rare',
      tags: ['Syndicate', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '90 Armor. Deploy: Kunci (Lock) 1 unit lawan & beri -120 kerusakan.',
    },
    {
      id: 'ron_beatrix',
      name: 'Apothecary Beatrix Mourne',
      type: 'unit',
      row: 'back',
      power: 270,
      element: 'venom',
      effect: 'alchemical_transmute',
      effectValue: 140,
      deathwishEffect: 'damage_enemy_top',
      deathwishValue: 180,
      rarity: 'rare',
      tags: ['Alchemist', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Transmutasi Alkimia: Kuras -140 dari unit terkuat lawan → +140 TP & +70 Armor sebaris. Deathwish: -180 ke unit terkuat lawan.',
    },
    {
      id: 'ron_percival',
      name: 'Engineer Percival Wren',
      type: 'unit',
      row: 'front',
      power: 280,
      element: 'steel',
      effect: 'shield_row_all',
      effectValue: 105,
      orderEffect: 'armor_self',
      orderValue: 140,
      armor: 80,
      rarity: 'rare',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '80 Armor. Deploy: Beri Shield 1x & +105 Armor ke seluruh unit sebaris. Order: Tambah +140 Armor diri sendiri.',
    },
    {
      id: 'ron_roland',
      name: 'Commander Roland Sterling',
      type: 'unit',
      row: 'front',
      power: 295,
      element: 'clockwork',
      effect: 'clockwork_overdrive',
      effectValue: 95,
      armor: 110,
      rarity: 'rare',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Overdrive Uap • 110 Armor. Deploy: +95 permanen sebaris + konversi 50% Armor menjadi Power permanen & +50 Armor baru.',
    },
    {
      id: 'ron_lydia',
      name: 'Lydia Rook, Chimney Whisperer',
      type: 'unit',
      row: 'any',
      power: 140,
      element: 'shadow',
      effect: 'spy_draw',
      effectValue: 2,
      rarity: 'rare',
      tags: ['Syndicate', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Spy: Masuk ke tengah Baris Depan lawan untuk memutus Spatial Link & tarik +2 kartu.',
    },
    {
      id: 'ron_barnaby',
      name: 'Sergeant Barnaby Cole',
      type: 'unit',
      row: 'front',
      power: 245,
      element: 'steel',
      effect: 'grant_tp_row',
      effectValue: 100,
      taunt: true,
      armor: 80,
      rarity: 'common',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Taunt • 80 Armor. Deploy: Beri +100 TP ke seluruh unit terbuka di baris ini.',
    },
    {
      id: 'ron_helena',
      name: 'Helena Finch, The Demi-God of Chaos',
      type: 'unit',
      row: 'back',
      power: 510,
      element: 'chaos',
      effect: 'cleaner_row_execute',
      effectValue: 700,
      extraSkills: [{ effect: 'shield_row_all', effectValue: 110 }],
      orderEffect: 'grant_tp_ally',
      orderValue: 160,
      armor: 220,
      tempPower: 200,
      resilient: true,
      shield: true,
      taunt: true,
      overloadImmune: true,
      chronoImmune: true,
      immortal: true,
      repeatOrder: true,
      adaptive: true,
      rarity: 'mythic',
      tags: ['Alchemist', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'IMMORTAL • ADAPTASI • REPEAT ORDER • Kebal Chrono • Resilient • Shield • Taunt • Kebal Overload • 220 Armor • 200 TP. Tak dapat disingkirkan oleh Scorch, Execute, Banish, atau pergantian ronde! Deploy (2 Skill): Rantai Chaos Cleaner (< 700) menyapu 1 baris musuh + beri Shield & +110 Armor sebaris. Adaptasi: terus menambah Power permanen tiap giliran & saat diserang. Repeat Order: +160 TP ke sekutu terkuat berulang kali setiap giliran.',
      lore:
        'Setengah dewa kekacauan yang tubuhnya terukir segel rune kuno, berbalut jubah ungu gelap, grimoire terlarang, dan rantai emas yang mampu menyeret bahkan entitas bayangan sekalipun hingga berdarah. Ditakuti oleh para dewa, bangsawan, dan monster dari segala alam, Helena justru menganggap Dimitri Shostakovich sebagai ayahnya sendiri—karena hanya Dimitri satu-satunya sosok yang tak pernah gentar menatap kekuatannya yang tak terbendung.',
    },
    {
      id: 'ron_tobias',
      name: 'Marksman Tobias Flint',
      type: 'unit',
      row: 'back',
      power: 240,
      element: 'fire',
      effect: 'damage_choose',
      effectValue: 170,
      rarity: 'common',
      tags: ['Syndicate', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Deploy: Tembak -170 ke 1 unit lawan pilihan.',
    },
    {
      id: 'ron_samuel',
      name: 'Stoker Samuel Briggs',
      type: 'unit',
      row: 'front',
      power: 235,
      element: 'fire',
      effect: 'buff_row_all',
      effectValue: 80,
      deathwishEffect: 'buff_neighbors',
      deathwishValue: 110,
      rarity: 'common',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Deploy: +80 permanen ke sekutu sebaris. Deathwish: +110 permanen ke tetangga.',
    },
    {
      id: 'ron_smog',
      name: "Ashworth's Acidic Smog",
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'venom',
      effect: 'weather_corrosion',
      effectValue: 100,
      rarity: 'common',
      tags: ['Alchemist', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Cuaca Korosi: Asap asam Rondina menggerogoti unit terkuat di baris lawan (-100 tiap giliran).',
    },
    {
      id: 'ron_dynamo',
      name: "Mercer's Dynamo Tempest",
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'storm',
      effect: 'weather_storm',
      effectValue: 100,
      rarity: 'common',
      tags: ['Automaton', 'Rondina'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Cuaca Badai: Badai dinamo menyambar unit tepi di baris lawan (-100 tiap giliran, 2 giliran).',
    },
  ],
};

export const LEGION_OF_KNIGHTS_FACTION: FactionDefinition = {
  id: 'faction_legion_knights',
  authorName: 'Legion of Knights',
  universeTitle: 'Oath of the Allied Realms',
  description:
    'Faksi ksatria tertebal dari berbagai kerajaan bersekutu. Mengandalkan Resilient, Armor, Shield, Taunt, Lock Area, Swap Link, Dorong Baris Musuh, serta Order Pengorbanan Terakhir milik Sir Aldric Ironcrown.',
  themeColor: '#1C222B',
  accentColor: '#D4AF37',
  defaultBorderImageUrl: '',
  cardBackImageUrl: '',
  leader: {
    id: 'lok_leader_baldwin',
    name: 'High Marshal Baldwin Greystone',
    skillName: 'Bastion of the Allied Crowns',
    scope: 'match',
    effect: 'shield_tp_bastion',
    effectValue: 260,
    artImageUrl: '',
    description:
      '1x per Duel: Bastion Mahkota Bersekutu — Beri Shield 1x, +260 TP & +260 Armor ke seluruh unit terbuka di Baris Depan sendiri.',
  },
  cards: [
    {
      id: 'lok_aldric',
      name: 'Sir Aldric Ironcrown, The Unbroken Colossus',
      type: 'unit',
      row: 'front',
      power: 520,
      element: 'steel',
      effect: 'cosmic_ascend',
      effectValue: 150,
      extraSkills: [{ effect: 'shield_row_all', effectValue: 120 }],
      orderEffect: 'last_stand_scorch',
      orderValue: 160,
      armor: 180,
      tempPower: 100,
      shield: true,
      resilient: true,
      overloadImmune: true,
      rarity: 'mythic',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Shield • Kebal Overload • 180 Armor • 100 TP Awal. Deploy (2 Skill): Ascend Kosmik (+150 TP) + beri Shield & +120 Armor ke seluruh sekutu sebaris. ORDER (Pengorbanan Terakhir): Semakin sekarat poinnya (di poin 1 = Power Maks ×4 + seluruh serangan/kurasan yang diterima) menjadi Scorch Area (jika > 2000, BARIS DEPAN & BELAKANG musuh ikut hangus!), lalu Aldric gugur!',
      lore:
        'Panglima garda depan Kerajaan Bersekutu yang tak pernah mundur sejengkal pun dari tembok perisai. Dialah yang menembus kepungan badai besi untuk menyelamatkan Lady Isolde di lembah runtuh Dawnspire, memikul sumpah untuk menjadi perisai terakhir bagi setiap ksatria di belakangnya.',
    },
    {
      id: 'lok_isolde',
      name: 'Lady Isolde of the Dawnspire',
      type: 'unit',
      row: 'front',
      power: 390,
      element: 'aether',
      effect: 'shield_row_all',
      effectValue: 120,
      extraSkills: [{ effect: 'siphon_ally_to_one', effectValue: 1 }],
      orderEffect: 'grant_tp_ally',
      orderValue: 130,
      taunt: true,
      shield: true,
      resilient: true,
      armor: 140,
      tempPower: 100,
      rarity: 'mythic',
      tags: ['Crusader', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Taunt • Shield • 140 Armor • 100 TP. Deploy (2 Skill): Beri Shield 1x & +120 Armor sebaris + Kuras Poin Sekutu (menguras seluruh poin 1 sekutu hingga tersisa 1 tanpa membunuhnya untuk diserap Isolde—combo mematikan pemicu Order kritis Sir Aldric!). Order: +130 TP ke sekutu.',
      lore:
        'Ksatria wanita suci dari Menara Fajar yang dahulu nyaris gugur di tengah reruntuhan perang sebelum diselamatkan langsung oleh Sir Aldric Ironcrown. Sejak hari itu, Isolde mengikrarkan sumpah setia mutlak—menyerahkan seluruh jiwa, pedang, dan tubuhnya hanya untuk berdiri di sisi Aldric hingga akhir zaman.',
    },
    {
      id: 'lok_magnus',
      name: 'Sir Magnus the Mountainbreaker',
      type: 'unit',
      row: 'front',
      power: 410,
      element: 'earth',
      effect: 'push_enemy_row',
      effectValue: 150,
      overloadImmune: true,
      resilient: true,
      armor: 150,
      rarity: 'legendary',
      tags: ['Vanguard', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Kebal Overload • 150 Armor. Deploy (Dorong Baris): Memundurkan seluruh unit terbuka di 1 baris musuh ke baris seberangnya & memberi -150 kerusakan!',
    },
    {
      id: 'lok_roderick',
      name: 'Lord Roderick of the Frostwall',
      type: 'unit',
      row: 'front',
      power: 380,
      element: 'frost',
      effect: 'stabilize_row',
      effectValue: 120,
      resilient: true,
      taunt: true,
      immune: true,
      armor: 145,
      tempPower: 110,
      rarity: 'legendary',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Taunt • Kebal Target (Immune) • 145 Armor • 110 TP. Deploy: Stabilkan seluruh baris sendiri agar kebal Overload (+120 Armor).',
    },
    {
      id: 'lok_juggernaut',
      name: 'Grand Citadel Juggernaut',
      type: 'unit',
      row: 'front',
      power: 335,
      element: 'steel',
      effect: 'berserk_self',
      effectValue: 110,
      taunt: true,
      resilient: true,
      overloadImmune: true,
      armor: 140,
      tempPower: 80,
      rarity: 'epic',
      tags: ['Vanguard', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Taunt • Kebal Overload • 140 Armor • 80 TP. Berserk: +110 permanen per musuh di baris seberang & +TP.',
    },
    {
      id: 'lok_solar_paladin',
      name: 'Solar Order Paladin',
      type: 'unit',
      row: 'front',
      power: 310,
      element: 'aether',
      effect: 'purify_row',
      effectValue: 105,
      orderEffect: 'armor_self',
      orderValue: 120,
      shield: true,
      resilient: true,
      armor: 110,
      rarity: 'epic',
      tags: ['Crusader', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Shield • 110 Armor. Deploy: Purify seluruh debuff/Lock di baris sendiri (+105 Armor). Order: +120 Armor & Shield.',
    },
    {
      id: 'lok_siegebreaker',
      name: 'Siegebreaker Halberdier',
      type: 'unit',
      row: 'front',
      power: 325,
      element: 'fire',
      effect: 'execute_choose',
      effectValue: 260,
      armor: 115,
      rarity: 'epic',
      tags: ['Vanguard', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '115 Armor. Deploy: Eksekusi langsung 1 unit lawan pilihan di papan!',
    },
    {
      id: 'lok_banneret',
      name: 'Banneret of the Seven Crowns',
      type: 'unit',
      row: 'back',
      power: 280,
      element: 'aether',
      effect: 'engine_neighbor',
      effectValue: 95,
      armor: 75,
      tempPower: 130,
      rarity: 'epic',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '75 Armor • 130 TP Awal. Engine: Tiap giliran memberi +95 permanen ke tetangga kiri/kanan.',
    },
    {
      id: 'lok_chariot',
      name: 'Royal War-Chariot Lancer',
      type: 'unit',
      row: 'front',
      power: 305,
      element: 'storm',
      effect: 'swap_ally_row',
      effectValue: 120,
      resilient: true,
      armor: 110,
      rarity: 'epic',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • 110 Armor. Deploy (Swap Formasi): Pindahkan/tukar 1 sekutu ke sebelah unit ini agar membentuk Spatial Link (+120 Armor)!',
    },
    {
      id: 'lok_ironwall',
      name: 'Ironwall Tower-Shield Knight',
      type: 'unit',
      row: 'front',
      power: 290,
      element: 'steel',
      effect: 'grant_tp_row',
      effectValue: 120,
      taunt: true,
      shield: true,
      resilient: true,
      armor: 125,
      tempPower: 90,
      rarity: 'rare',
      tags: ['Vanguard', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Taunt • Shield • 125 Armor • 90 TP. Deploy: Beri +120 TP ke seluruh unit terbuka di baris ini.',
    },
    {
      id: 'lok_vanguard_cap',
      name: 'Oathbound Vanguard Captain',
      type: 'unit',
      row: 'front',
      power: 280,
      element: 'steel',
      effect: 'boost_per_tag',
      effectValue: 90,
      resilient: true,
      armor: 100,
      rarity: 'rare',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • 100 Armor. Deploy: +90 permanen untuk setiap unit bertag Knight di papan sendiri.',
    },
    {
      id: 'lok_highland',
      name: 'Highland Plate Champion',
      type: 'unit',
      row: 'front',
      power: 290,
      element: 'earth',
      effect: 'buff_row_top',
      effectValue: 140,
      orderEffect: 'armor_self',
      orderValue: 130,
      resilient: true,
      armor: 110,
      rarity: 'rare',
      tags: ['Vanguard', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • 110 Armor. Deploy: +140 permanen ke unit terkuat di baris sendiri. Order: +130 Armor & Shield diri sendiri.',
    },
    {
      id: 'lok_templar',
      name: 'Cathedral Templar',
      type: 'unit',
      row: 'front',
      power: 275,
      element: 'aether',
      effect: 'lock_row_all',
      effectValue: 110,
      shield: true,
      resilient: true,
      armor: 90,
      rarity: 'rare',
      tags: ['Crusader', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Shield • 90 Armor. Deploy (Lock Area): Mengunci (Lock) seluruh unit terbuka di 1 baris musuh & memberi -110 kerusakan!',
    },
    {
      id: 'lok_garrison',
      name: 'Garrison Field Marshal',
      type: 'unit',
      row: 'back',
      power: 265,
      element: 'steel',
      effect: 'summon_graveyard',
      effectValue: 380,
      orderEffect: 'grant_tp_ally',
      orderValue: 130,
      armor: 75,
      rarity: 'rare',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '75 Armor. Deploy: Bangkitkan 1 ksatria dari kuburan (≤ 380). Order: Beri +130 TP ke sekutu.',
    },
    {
      id: 'lok_footman',
      name: 'Realm Heavy Footman',
      type: 'unit',
      row: 'front',
      power: 255,
      element: 'steel',
      effect: 'buff_row_all',
      effectValue: 95,
      resilient: true,
      armor: 90,
      rarity: 'common',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Resilient • 90 Armor. Deploy: +95 permanen ke seluruh unit terbuka di baris ini.',
    },
    {
      id: 'lok_gatekeeper',
      name: 'Bastion Gatekeeper',
      type: 'unit',
      row: 'front',
      power: 270,
      element: 'earth',
      effect: 'none',
      effectValue: 0,
      taunt: true,
      resilient: true,
      armor: 135,
      tempPower: 90,
      deathwishEffect: 'grant_tp_neighbors',
      deathwishValue: 130,
      rarity: 'common',
      tags: ['Vanguard', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        'Resilient • Taunt • 135 Armor • 90 TP. Deathwish: Memberi +130 TP ke tetangga kiri/kanan saat tumbang.',
    },
    {
      id: 'lok_crossbow',
      name: 'Crossbow Siege Guard',
      type: 'unit',
      row: 'back',
      power: 240,
      element: 'steel',
      effect: 'damage_choose',
      effectValue: 185,
      armor: 70,
      rarity: 'common',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description: '70 Armor. Deploy: Tembak -185 ke 1 unit lawan pilihan.',
    },
    {
      id: 'lok_squire',
      name: 'Squire of the Iron Banner',
      type: 'unit',
      row: 'back',
      power: 225,
      element: 'aether',
      effect: 'buff_row_all',
      effectValue: 90,
      armor: 60,
      deathwishEffect: 'buff_neighbors',
      deathwishValue: 115,
      rarity: 'common',
      tags: ['Crusader', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description:
        '60 Armor. Deploy: +90 permanen sebaris. Deathwish: +115 permanen ke tetangga.',
    },
    {
      id: 'lok_horn',
      name: 'Horn of the Allied Realms',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'weather_rally',
      effectValue: 110,
      rarity: 'common',
      tags: ['Knight', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Cuaca Rally: Terompet sekutu memberi +110 rally ke seluruh unit di baris sendiri.',
    },
    {
      id: 'lok_dawnlight',
      name: 'Purging Dawnlight',
      type: 'weather',
      row: 'any',
      power: 0,
      element: 'aether',
      effect: 'weather_clear',
      effectValue: 0,
      rarity: 'common',
      tags: ['Crusader', 'Legion'],
      artImageUrl: '',
      borderImageUrl: '',
      description: 'Cuaca Clear: Cahaya fajar menghapus seluruh efek cuaca aktif di papan.',
    },
  ],
};

export const COSMIC_ANOMALIES: Record<CosmicAnomalyId, CosmicAnomalyDefinition> = {
  supernova_flux: {
    id: 'supernova_flux',
    name: 'Fluks Supernova',
    badge: '✦ SUPERNOVA',
    color: '#FB923C',
    description: 'Unit Api, Badai & Aether yang turun ke papan mendapat +60 poin permanen!',
  },
  abyssal_singularity: {
    id: 'abyssal_singularity',
    name: 'Singularitas Jurang',
    badge: '✦ SINGULARITAS',
    color: '#A855F7',
    description: 'Unit Void, Gravitasi & Bayangan mendapat +60 poin permanen & Kebal Overload!',
  },
  blood_eclipse_tide: {
    id: 'blood_eclipse_tide',
    name: 'Pasang Gerhana Darah',
    badge: '✦ PASANG DARAH',
    color: '#EF4444',
    description: 'Setiap kali unit dimakan (Consume/Devour), dibanish, atau diesekusi, sekutu terkuat Anda mendapat +50 poin!',
  },
  chrono_dilation: {
    id: 'chrono_dilation',
    name: 'Dilasi Krono',
    badge: '✦ KRONO',
    color: '#38BDF8',
    description: 'Semua unit ber-Order langsung SIAP (Order Ready) pada giliran ia diturunkan!',
  },
  chaos_rift: {
    id: 'chaos_rift',
    name: 'Retakan Anarki',
    badge: '✦ ANARKI',
    color: '#F43F5E',
    description: 'Unit Chaos, Psikis & Sihir langsung mendapat +80 Temporary Points (TP) saat turun.',
  },
  titanic_gravity: {
    id: 'titanic_gravity',
    name: 'Gravitasi Titan',
    badge: '✦ TITAN',
    color: '#94A3B8',
    description: 'Setiap unit yang ditempatkan di Baris Depan langsung memperoleh +70 Armor.',
  },
};

export function pickRandomCosmicAnomaly(
  rng: () => number = Math.random
): CosmicAnomalyId {
  const keys = Object.keys(COSMIC_ANOMALIES) as CosmicAnomalyId[];
  return keys[Math.floor(rng() * keys.length) % keys.length];
}

export interface DeckBuildOptions {
  mode?: GameMode;
  rng?: () => number;
  allowThereIsNoGod?: boolean;
}

export function createDeckFromFaction(
  seatId: string,
  faction: FactionDefinition,
  bannedCardIds?: ReadonlyArray<string>,
  options?: DeckBuildOptions
): CardInstance[] {
  const banSet =
    bannedCardIds && bannedCardIds.length > 0 ? new Set(bannedCardIds) : null;
  const rng = options?.rng ?? Math.random;
  const allowTng =
    options?.allowThereIsNoGod !== undefined
      ? Boolean(options.allowThereIsNoGod)
      : options?.mode === 'conquest';

  const isEligibleRegular = (c: CardDefinition) => {
    if (isRitualOnlyCard(c)) return false;
    if (c.conquestOnly || isThereIsNoGodCard(c)) return false;
    if (typeof c.rareDropChance === 'number' && c.rareDropChance > 0 && c.rareDropChance < 1) {
      return false;
    }
    if (banSet && banSet.has(c.id)) return false;
    return true;
  };

  let cards = faction.cards.filter(isEligibleRegular);
  if (cards.length === 0) {
    cards = faction.cards.filter(
      (c) => !isRitualOnlyCard(c) && !c.conquestOnly && !isThereIsNoGodCard(c)
    );
  }
  if (cards.length > 0 && cards.length < MIN_DECK_SIZE) {
    const base = [...cards];
    let cursor = 0;
    while (cards.length < MIN_DECK_SIZE) {
      cards.push(base[cursor % base.length]);
      cursor += 1;
    }
  }

  // Rare-drop non-conquest cards (e.g. Orchestrator's Power: Cleaner) roll low appearance chance
  const rareRegularCards = faction.cards.filter(
    (c) =>
      !isRitualOnlyCard(c) &&
      !c.conquestOnly &&
      !isThereIsNoGodCard(c) &&
      typeof c.rareDropChance === 'number' &&
      c.rareDropChance > 0 &&
      c.rareDropChance < 1 &&
      !(banSet && banSet.has(c.id))
  );
  for (const rareCard of rareRegularCards) {
    if (cards.length > 0 && rng() < (rareCard.rareDropChance ?? 0.2)) {
      const replaceableIndices = cards
        .map((c, idx) => ({ c, idx }))
        .filter(({ c }) => c.type === rareCard.type)
        .map(({ idx }) => idx);
      const pool =
        replaceableIndices.length > 0
          ? replaceableIndices
          : cards.map((_, idx) => idx);
      const replaceIdx = pool[Math.floor(rng() * pool.length)];
      cards[replaceIdx] = rareCard;
    }
  }

  // Ultra-rare drop check for conquestOnly / There is No God cards
  if (allowTng && cards.length > 0) {
    const tngCard = faction.cards.find(
      (c) =>
        (c.conquestOnly || isThereIsNoGodCard(c)) &&
        !isRitualOnlyCard(c) &&
        !(banSet && banSet.has(c.id))
    );
    if (tngCard) {
      const chance = tngCard.rareDropChance ?? THERE_IS_NO_GOD_DROP_CHANCE;
      if (rng() < chance) {
        const replaceIdx = Math.floor(rng() * cards.length);
        cards[replaceIdx] = tngCard;
      }
    }
  }

  return cards.map((card, index) => ({
    uid: `${seatId}_c${index}_${card.id}`,
    cardId: card.id,
  }));
}

export function createAllOfOneDeck(
  seatId: string,
  factionsSnapshot: Record<string, FactionDefinition>,
  rng: () => number = Math.random,
  deckSize: number = ALL_OF_ONE_DECK_SIZE,
  bannedCardIds?: ReadonlyArray<string>,
  options?: Omit<DeckBuildOptions, 'rng'>
): CardInstance[] {
  const shuffleLocal = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const banSet =
    bannedCardIds && bannedCardIds.length > 0 ? new Set(bannedCardIds) : null;
  const allowTng =
    options?.allowThereIsNoGod !== undefined
      ? Boolean(options.allowThereIsNoGod)
      : options?.mode === 'conquest';

  let pool: CardDefinition[] = [];
  let tngCandidate: CardDefinition | null = null;
  for (const faction of Object.values(factionsSnapshot)) {
    if (faction.id === 'npc_goblin_horde' || faction.cards.length === 0) {
      continue;
    }
    for (const c of faction.cards) {
      if (isRitualOnlyCard(c)) continue;
      if (banSet && banSet.has(c.id)) continue;
      if (c.conquestOnly || isThereIsNoGodCard(c)) {
        if (!tngCandidate) tngCandidate = c;
        continue;
      }
      pool.push(c);
    }
  }
  if (pool.length === 0) {
    pool = STARTER_FACTIONS.flatMap((f) =>
      f.cards.filter(
        (c) => !isRitualOnlyCard(c) && !c.conquestOnly && !isThereIsNoGodCard(c)
      )
    );
  }

  const picked: CardDefinition[] = [];
  while (picked.length < deckSize) {
    const batch = shuffleLocal(pool);
    for (const card of batch) {
      picked.push(card);
      if (picked.length >= deckSize) break;
    }
  }

  // Ultra-rare drop check (at most 1 copy rolled per seat)
  if (allowTng && tngCandidate && picked.length > 0) {
    const chance = tngCandidate.rareDropChance ?? THERE_IS_NO_GOD_DROP_CHANCE;
    if (rng() < chance) {
      const replaceIdx = Math.floor(rng() * picked.length);
      picked[replaceIdx] = tngCandidate;
    }
  }

  return picked.map((card, index) => ({
    uid: `${seatId}_aao_${index}_${card.id}`,
    cardId: card.id,
  }));
}

const GOBLIN_SYNTHETIC_FACTION: FactionDefinition = {
  id: 'npc_goblin_horde',
  authorName: 'Gerombolan Goblin',
  universeTitle: 'Ancaman Peta Wilayah',
  description: 'Pengganggu liar dari event Serbuan Goblin.',
  themeColor: '#1B2A1E',
  accentColor: '#A3E635',
  leader: {
    id: 'npc_goblin_boss',
    name: 'Raja Goblin',
    skillName: 'Jarah Papan',
    scope: 'round',
    effect: 'damage_top_clear',
    effectValue: 2,
    description: 'Menyerang Lord acak setiap putaran.',
  },
  cards: [GOBLIN_RAIDER_CARD],
};

export function findCardInFactions(
  factionsSnapshot: Record<string, FactionDefinition>,
  cardId: string,
  preferredFactionId?: string
): { card: CardDefinition; faction: FactionDefinition } | null {
  if (cardId === GOBLIN_RAIDER_CARD.id) {
    return { card: GOBLIN_RAIDER_CARD, faction: GOBLIN_SYNTHETIC_FACTION };
  }
  if (preferredFactionId && factionsSnapshot[preferredFactionId]) {
    const f = factionsSnapshot[preferredFactionId];
    const found = f.cards.find((c) => c.id === cardId);
    if (found) return { card: found, faction: f };
  }
  for (const faction of Object.values(factionsSnapshot)) {
    const found = faction.cards.find((c) => c.id === cardId);
    if (found) return { card: found, faction };
  }
  if (cardId === THE_NULL_CARD_ID) {
    const fallbackFaction =
      factionsSnapshot[OUTER_PANTHEON_FACTION_ID] ??
      Object.values(factionsSnapshot)[0] ??
      STARTER_FACTIONS[0];
    return { card: THE_NULL_FALLBACK_CARD, faction: fallbackFaction };
  }
  return null;
}

export function cloneFaction(faction: FactionDefinition): FactionDefinition {
  return {
    ...faction,
    leader: { ...faction.leader },
    cards: faction.cards.map((c) => ({
      ...c,
      tags: c.tags ? [...c.tags] : undefined,
      extraSkills: c.extraSkills
        ? c.extraSkills.map((s) => ({ ...s }))
        : undefined,
    })),
  };
}
