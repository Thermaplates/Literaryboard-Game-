import type {
  ChampionComboColor,
  ChampionCostType,
  ChampionExpeditionConfig,
  ChampionRuneId,
  ChampionSkillCard,
  ExpeditionNodeType,
} from './types.js';

export const DEFAULT_EXPEDITION_CONFIG: ChampionExpeditionConfig = {
  totalStages: 22,
  midBossStage: 11,
  lateBossStage: 17,
  startingGold: 120,
  drawPerTurn: 2,
  initialHandSize: 5,
  maxHandSize: 10,
  safeZoneChancePct: 24,
  eliteChancePct: 22,
  eventChancePct: 20,
  campfireHealPct: 40,
};

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeExpeditionConfig(
  raw?: Partial<ChampionExpeditionConfig>
): ChampionExpeditionConfig {
  const totalStages = clampInt(
    raw?.totalStages,
    5,
    30,
    DEFAULT_EXPEDITION_CONFIG.totalStages
  );
  const rawMid = raw?.midBossStage;
  const midBossStage =
    rawMid === 0
      ? undefined
      : clampInt(rawMid, 3, Math.max(3, totalStages - 2), Math.max(3, Math.round(totalStages / 2)));

  const rawLate = raw?.lateBossStage;
  let lateBossStage: number | undefined;
  if (rawLate === 0 || totalStages <= 7) {
    lateBossStage = undefined;
  } else {
    const minLate = Math.min(totalStages - 2, (midBossStage ?? 3) + 2);
    const maxLate = Math.max(minLate, totalStages - 2);
    const defaultLate = Math.max(
      minLate,
      Math.min(maxLate, Math.round(totalStages * 0.77))
    );
    const candidate = clampInt(rawLate, minLate, maxLate, defaultLate);
    lateBossStage =
      midBossStage !== undefined && candidate <= midBossStage
        ? undefined
        : candidate >= totalStages
          ? undefined
          : candidate;
  }

  return {
    totalStages,
    midBossStage,
    lateBossStage,
    startingGold: clampInt(raw?.startingGold, 0, 1000, DEFAULT_EXPEDITION_CONFIG.startingGold),
    drawPerTurn: clampInt(raw?.drawPerTurn, 1, 5, DEFAULT_EXPEDITION_CONFIG.drawPerTurn),
    initialHandSize: clampInt(raw?.initialHandSize, 3, 8, DEFAULT_EXPEDITION_CONFIG.initialHandSize),
    maxHandSize: clampInt(raw?.maxHandSize, 5, 12, DEFAULT_EXPEDITION_CONFIG.maxHandSize),
    safeZoneChancePct: clampInt(raw?.safeZoneChancePct, 5, 50, DEFAULT_EXPEDITION_CONFIG.safeZoneChancePct),
    eliteChancePct: clampInt(raw?.eliteChancePct, 0, 50, DEFAULT_EXPEDITION_CONFIG.eliteChancePct),
    eventChancePct: clampInt(raw?.eventChancePct, 0, 45, DEFAULT_EXPEDITION_CONFIG.eventChancePct),
    campfireHealPct: clampInt(raw?.campfireHealPct, 15, 100, DEFAULT_EXPEDITION_CONFIG.campfireHealPct),
  };
}

export const CHAMPION_COST_META: Record<
  ChampionCostType,
  {
    id: ChampionCostType;
    label: string;
    shortUnit: string;
    color: string;
    bgCls: string;
    desc: string;
  }
> = {
  mana: {
    id: 'mana',
    label: 'Mana (EN)',
    shortUnit: 'EN',
    color: '#F4D98B',
    bgCls: 'bg-[#2B2010] border-[#F4D98B] text-[#F4D98B]',
    desc: 'Menggunakan Energy / Mana standar setiap giliran.',
  },
  health: {
    id: 'health',
    label: 'Health Cost (5% HP)',
    shortUnit: 'HP',
    color: '#FB7185',
    bgCls: 'bg-[#451119] border-[#FB7185] text-[#FECDD3]',
    desc: 'Mengorbankan 5% Max HP per satuan biaya (Berserker).',
  },
  essence: {
    id: 'essence',
    label: 'Earth Essence',
    shortUnit: 'ES',
    color: '#34D399',
    bgCls: 'bg-[#0F2E22] border-[#34D399] text-[#A7F3D0]',
    desc: 'Menggunakan Earth Essence (bertambah +1 tiap awal ronde).',
  },
  poison: {
    id: 'poison',
    label: 'Poison Cost (5x)',
    shortUnit: 'PSN',
    color: '#A3E635',
    bgCls: 'bg-[#1D2D0E] border-[#A3E635] text-[#D9F99D]',
    desc: 'Mengonsumsi 5 tumpukan Poison pada diri sendiri per satuan biaya.',
  },
};

export const CHAMPION_COMBO_META: Record<
  ChampionComboColor,
  {
    id: ChampionComboColor;
    label: string;
    attrTag: string;
    color: string;
    badgeCls: string;
    thresholdEffect: string;
  }
> = {
  green: {
    id: 'green',
    label: 'Api Hijau · AGI',
    attrTag: 'AGI',
    color: '#4ADE80',
    badgeCls: 'bg-[#0F2D1C] border-[#4ADE80] text-[#86EFAC]',
    thresholdEffect: 'Kelipatan 3: Tarik +1 Kartu ekstra ke tangan!',
  },
  blue: {
    id: 'blue',
    label: 'Api Biru · INT',
    attrTag: 'INT',
    color: '#38BDF8',
    badgeCls: 'bg-[#0F2438] border-[#38BDF8] text-[#BAE6FD]',
    thresholdEffect: 'Kelipatan 3: Pulihkan +1 Mana & +1 Earth Essence!',
  },
  red: {
    id: 'red',
    label: 'Api Merah · STR',
    attrTag: 'STR',
    color: '#F87171',
    badgeCls: 'bg-[#3B1114] border-[#F87171] text-[#FECACA]',
    thresholdEffect: 'Kelipatan 3: Ledakan ATK +25%/+50% & +450 Block!',
  },
  purple: {
    id: 'purple',
    label: 'Api Ungu · PURE',
    attrTag: 'PURE',
    color: '#C084FC',
    badgeCls: 'bg-[#28133B] border-[#C084FC] text-[#E9D5FF]',
    thresholdEffect: 'Wildcard: Menyambung rantai warna apapun tanpa memutus kombo!',
  },
};

export function inferCardComboColor(card: ChampionSkillCard): ChampionComboColor {
  if (card.comboColor) return card.comboColor;
  if (card.isPowerCard) return 'purple';
  if (card.category === 'spell') return 'blue';
  if (card.category === 'skill') {
    return (card.drawCards ?? 0) > 0 || (card.gainEnergy ?? 0) > 0 ? 'green' : 'blue';
  }
  if (card.category === 'defend') return 'red';
  return 'red';
}

export function getEffectiveCardCost(card: ChampionSkillCard): number {
  const base = Math.max(0, Math.round(card.energyCost ?? 0));
  if (card.isXCost) return base;
  const upg = Math.max(0, Math.round(card.upgradeLevel ?? 0));
  if (upg >= 2 && base >= 2) {
    return base - 1;
  }
  return base;
}

export function getCardUpgradeMultiplier(card: ChampionSkillCard): number {
  const upg = Math.max(0, Math.min(3, Math.round(card.upgradeLevel ?? 0)));
  return 1 + upg * 0.25;
}

export interface ChampionRuneMeta {
  id: ChampionRuneId;
  name: string;
  shortTag: string;
  color: string;
  price: number;
  description: string;
}

export const CHAMPION_RUNES: ChampionRuneMeta[] = [
  {
    id: 'eternal_rune',
    name: 'Eternal Rune',
    shortTag: 'ETERNAL',
    color: '#FACC15',
    price: 85,
    description: 'Kartu tidak terbakar (Burn) setelah dimainkan — selalu kembali ke deck.',
  },
  {
    id: 'surge_rune',
    name: 'Surge Rune',
    shortTag: 'SURGE',
    color: '#38BDF8',
    price: 90,
    description: '+1 Mana saat dimainkan & +1 poin Kombo Api ekstra.',
  },
  {
    id: 'crimson_rune',
    name: 'Crimson Rune',
    shortTag: 'DMG+35%',
    color: '#F43F5E',
    price: 75,
    description: 'Menambah +35% damage kartu dan menerapkan 1 stack Bleeding ke target.',
  },
  {
    id: 'aegis_rune',
    name: 'Aegis Rune',
    shortTag: 'BLK+35%',
    color: '#60A5FA',
    price: 70,
    description: 'Menambah +35% Block dari kartu atau memberi +350 Block dasar.',
  },
  {
    id: 'echo_rune',
    name: 'Echo Rune',
    shortTag: 'GEMA',
    color: '#C084FC',
    price: 110,
    description: 'Memicu gema kedua bernilai 50% damage/block/heal secara otomatis.',
  },
  {
    id: 'vampiric_rune',
    name: 'Bloodfang Rune',
    shortTag: 'LIFESTEAL',
    color: '#FB7185',
    price: 80,
    description: 'Menyerap 20% damage serangan kartu ini menjadi HP pemakai.',
  },
  {
    id: 'pure_rune',
    name: 'Pure Flame Rune',
    shortTag: 'PURE',
    color: '#E879F9',
    price: 95,
    description: 'Mengubah warna api kartu menjadi Ungu (Pure) agar tidak memutus kombo.',
  },
  {
    id: 'swift_rune',
    name: 'Gale Swift Rune',
    shortTag: 'DRAW+1',
    color: '#4ADE80',
    price: 85,
    description: 'Otomatis menarik +1 kartu baru ke tangan saat kartu ini dimainkan.',
  },
];

export interface ChampionRunPassiveMeta {
  id: string;
  name: string;
  color: string;
  description: string;
}

export const CHAMPION_RUN_PASSIVES: ChampionRunPassiveMeta[] = [
  {
    id: 'red_flame_blessing',
    name: 'Berkah Api Merah',
    color: '#F87171',
    description: 'Semua serangan mendapat +20% Attack dan bonus kombo STR makin mematikan.',
  },
  {
    id: 'blue_mana_fountain',
    name: 'Sumber Mana Arkana',
    color: '#38BDF8',
    description: '+1 Max Mana permanen selama ekspedisi berlangsung.',
  },
  {
    id: 'infinite_hand',
    name: 'Genggaman Tak Terbatas',
    color: '#4ADE80',
    description: '+1 Card Draw ekstra setiap giliran baru & batas tangan +2.',
  },
  {
    id: 'berserker_rage',
    name: 'Murka Berserker',
    color: '#FB7185',
    description: '+15% Crit Chance, +30% Critical Damage & +15% Lifesteal saat HP < 60%.',
  },
  {
    id: 'terramancer_core',
    name: 'Inti Terramancer',
    color: '#34D399',
    description: 'Mulai pertempuran dengan 3 Earth Essence & +2 Essence tiap giliran.',
  },
  {
    id: 'venom_blood',
    name: 'Darah Venomancer',
    color: '#A3E635',
    description: 'Dapatkan +5 Poison stack diri tiap giliran & serangan menerapkan Poison.',
  },
  {
    id: 'combo_master',
    name: 'Master Rantai Api',
    color: '#C084FC',
    description: 'Setiap kartu memberi +1 poin Kombo Api ekstra di rantai mana pun.',
  },
  {
    id: 'merchant_greed',
    name: 'Kesepakatan Saudagar',
    color: '#FACC15',
    description: 'Perolehan Gold +35% setelah battle & diskon 20% di semua Merchant.',
  },
];

export const ARCHETYPE_REWARD_CARDS: ChampionSkillCard[] = [
  {
    id: 'ag_berserk_cleave',
    name: 'Bloodshed Cleave',
    category: 'attack',
    energyCost: 1,
    costType: 'health',
    comboColor: 'red',
    comboValue: 2,
    target: 'single_enemy',
    damageType: 'physical',
    damageFormula: 'ATK * 4 + 2d10 * 75',
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797410775024_slash.webp',
    sourceChampionName: 'Berserker Pantheon',
    description: 'Health Cost (5% HP): Mengorbankan sedikit darah untuk tebasan fisik buas menembus Garda.',
  },
  {
    id: 'ag_blood_offering',
    name: 'Crimson Offering',
    category: 'skill',
    energyCost: 1,
    costType: 'health',
    comboColor: 'purple',
    comboValue: 1,
    target: 'self',
    gainEnergy: 2,
    drawCards: 2,
    gainEssence: 1,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Berserker Ritual',
    description: 'Health Cost (5% HP): Tarik +2 kartu, pulihkan +2 Mana & +1 Essence tanpa memutus kombo.',
  },
  {
    id: 'ag_terra_bastion',
    name: 'Earthen Monolith',
    category: 'defend',
    energyCost: 1,
    costType: 'essence',
    comboColor: 'red',
    comboValue: 2,
    target: 'all_allies',
    blockFormula: 'ARM * 3 + PWR * 2 + 1200',
    applyStatus: 'shielded',
    statusDuration: 3,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Terramancer Order',
    description: 'Earth Essence: Membangun benteng batu raksasa untuk seluruh party.',
  },
  {
    id: 'ag_terra_quake',
    name: 'Tectonic Cataclysm',
    category: 'spell',
    energyCost: 2,
    costType: 'essence',
    comboColor: 'red',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'physical',
    damageFormula: 'PWR * 4 + ARM * 2 + 2d10 * 80',
    applyStatus: 'vulnerable',
    statusDuration: 2,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Terramancer Order',
    description: '2 Earth Essence: Mengguncang seluruh musuh dan menerapkan Vulnerable.',
  },
  {
    id: 'ag_venom_infusion',
    name: 'Venom Brew',
    category: 'skill',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'green',
    comboValue: 1,
    target: 'self',
    gainSelfPoison: 10,
    drawCards: 1,
    blockFormula: 'PWR * 2 + 400',
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Venomancer Alchemy',
    description: 'Mengisi +10 tumpukan Poison diri sendiri untuk bahan bakar skill Venom & tarik +1 kartu.',
  },
  {
    id: 'ag_venom_burst',
    name: 'Toxic Detonation',
    category: 'spell',
    energyCost: 1,
    costType: 'poison',
    comboColor: 'green',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'magic',
    damageFormula: 'MAG * 3 + PWR * 2 + 2d8 * 70',
    applyStatus: 'poisoned',
    statusDuration: 3,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Venomancer Alchemy',
    description: 'Poison Cost (5x stack): Meledakkan racun ke semua musuh + Poisoned 3 giliran.',
  },
  {
    id: 'ag_chrono_x_surge',
    name: 'X-Astral Nova',
    category: 'spell',
    energyCost: 1,
    costType: 'mana',
    isXCost: true,
    comboColor: 'blue',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'magic',
    damageFormula: '(MAG * 2 + PWR * 2) * X + 600',
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Archmage Pantheon',
    description: 'X-Cost (Mana): Menghabiskan seluruh Mana tersisa; ledakan kosmik dikalikan X!',
  },
  {
    id: 'ag_terra_x_fortress',
    name: 'X-Titan Aegis',
    category: 'defend',
    energyCost: 1,
    costType: 'essence',
    isXCost: true,
    comboColor: 'purple',
    comboValue: 2,
    target: 'self',
    blockFormula: '(ARM * 2 + PWR * 2) * X + 500',
    healFormula: 'PWR * X + 300',
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Titan Guardian',
    description: 'X-Cost (Essence): Menghabiskan seluruh Earth Essence menjadi Block & Heal raksasa!',
  },
  {
    id: 'ag_gale_chain',
    name: 'Tempest Flow',
    category: 'skill',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'green',
    comboValue: 2,
    target: 'self',
    drawCards: 2,
    gainEnergy: 1,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Windrunner Guild',
    description: 'Rantai AGI Hijau (+2 Flame): Menarik +2 kartu baru & memulihkan +1 Mana.',
  },
  {
    id: 'ag_mana_catalyst',
    name: 'Astral Catalyst',
    category: 'spell',
    energyCost: 0,
    costType: 'mana',
    comboColor: 'blue',
    comboValue: 2,
    target: 'self',
    gainEnergy: 2,
    gainEssence: 1,
    burnAfterPlay: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Arcane Vault',
    description: '0 Mana · Burn: Langsung menambah +2 Mana, +1 Earth Essence & +2 Flame Biru.',
  },
  {
    id: 'ag_pure_harmony',
    name: 'Celestial Wildcard',
    category: 'attack',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'purple',
    comboValue: 2,
    target: 'single_enemy',
    damageType: 'true',
    damageFormula: 'PWR * 3 + 2d8 * 55',
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797410775024_slash.webp',
    sourceChampionName: 'Celestial Crossroads',
    description: 'Pure Purple (+2 Flame): True Damage menembus Armor tanpa pernah memutus rantai kombo!',
  },
  {
    id: 'ag_immortal_remedy',
    name: 'Divine Elixir',
    category: 'spell',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'purple',
    comboValue: 1,
    target: 'all_allies',
    healFormula: 'MAX_HP / 5 + PWR * 2',
    applyStatus: 'blessed',
    statusDuration: 2,
    burnAfterPlay: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Sanctuary Cleric',
    description: 'Burn: Memulihkan >20% Max HP seluruh party dan memberi Blessed.',
  },
];

export interface ExpeditionEventDefinition {
  id: string;
  title: string;
  description: string;
  choices: Array<{
    id: string;
    label: string;
    hint: string;
    kind: 'heal_gold' | 'free_card' | 'free_rune' | 'free_passive' | 'gamble_gold' | 'ambush_elite';
  }>;
}

export const EXPEDITION_EVENTS: ExpeditionEventDefinition[] = [
  {
    id: 'evt_celestial_crossroads',
    title: 'Celestial Crossroads (Persimpangan Dewa)',
    description:
      'Tiga altar bercahaya berdiri di tengah kabut kuno. Bisikan para dewa menawarkan kekuatan melampaui batas faksi.',
    choices: [
      {
        id: 'take_passive',
        label: 'Terima Berkah Passive Kuno',
        hint: 'Mendapat 1 Run Passive acak permanen',
        kind: 'free_passive',
      },
      {
        id: 'take_rune',
        label: 'Ambil Batu Rune Suci',
        hint: 'Dapat 1 Rune acak ke kartu terkuatmu',
        kind: 'free_rune',
      },
      {
        id: 'pray_heal',
        label: 'Beristirahat & Kumpulkan Persembahan',
        hint: '+30% HP & +75 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_wandering_smith',
    title: 'Pandai Besi Dunia Bawah',
    description:
      'Seorang pandai besi bertopeng menawarkan jasa penempaan rune atau gulungan jurus langka dari benua lain.',
    choices: [
      {
        id: 'forge_card',
        label: 'Tempa Jurus Lintas Faksi',
        hint: 'Tambah 1 kartu Skill langka acak ke deck',
        kind: 'free_card',
      },
      {
        id: 'forge_rune',
        label: 'Pasang Rune Tempaan',
        hint: 'Sematkan 1 Rune ke kartu pertamamu',
        kind: 'free_rune',
      },
      {
        id: 'take_gold',
        label: 'Tukarkan Informasi (+Gold)',
        hint: 'Pulihkan +20% HP & +90 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_cursed_gambler',
    title: 'Meja Dadu Sang Penjudi',
    description:
      'Sosok misterius menantangmu mempertaruhkan keberuntungan di antara pertempuran panjang.',
    choices: [
      {
        id: 'roll_fortune',
        label: 'Lempar Dadu Keberuntungan',
        hint: 'Berpeluang besar mendapat +140 Gold atau Rune!',
        kind: 'gamble_gold',
      },
      {
        id: 'challenge_guard',
        label: 'Tantang Pengawalnya (Elite)',
        hint: 'Bertarung melawan Elite berhadiah ganda',
        kind: 'ambush_elite',
      },
      {
        id: 'walk_away',
        label: 'Lewati dengan Tenang',
        hint: '+25% HP & +45 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_tree_of_souls',
    title: 'Tree of Souls (Pohon Jiwa)',
    description:
      'Akar cahaya menyimpan ingatan ratusan Champion yang pernah gugur. Kau dapat menyerap salah satu warisan mereka.',
    choices: [
      {
        id: 'absorb_passive',
        label: 'Serap Warisan Jiwa',
        hint: 'Memperoleh 1 Run Passive acak',
        kind: 'free_passive',
      },
      {
        id: 'draw_scroll',
        label: 'Ambil Kartu Legendaris',
        hint: 'Tambah 1 kartu lintas panteon ke deck',
        kind: 'free_card',
      },
    ],
  },
];

export const NODE_DISPLAY_META: Record<
  ExpeditionNodeType,
  {
    title: string;
    subtitle: string;
    dangerLevel: 'safe' | 'normal' | 'high' | 'boss';
    rewardHint: string;
  }
> = {
  battle: {
    title: 'Pertempuran',
    subtitle: 'Hadapi pasukan penjaga wilayah di jalur ini.',
    dangerLevel: 'normal',
    rewardHint: '+Gold & Pilih 1 dari 3 Kartu Baru',
  },
  elite: {
    title: 'Pertempuran Elite',
    subtitle: 'Lawan komandan tangguh dengan kekuatan jauh lebih besar.',
    dangerLevel: 'high',
    rewardHint: '++Gold, Kartu, Rune & Passive',
  },
  campfire: {
    title: 'Safe Zone · Api Unggun',
    subtitle: 'Zona aman untuk memulihkan HP, meng-upgrade kartu, atau menempakan Rune.',
    dangerLevel: 'safe',
    rewardHint: 'Heal +40% HP / Upgrade / Tempa Rune',
  },
  merchant: {
    title: 'Pasar Pengembara',
    subtitle: 'Belanjakan Gold untuk kartu lintas Champion, Rune, Passive, atau hapus kartu.',
    dangerLevel: 'safe',
    rewardHint: 'Beli Kartu, Rune, Passive & Hapus Kartu',
  },
  rune_forge: {
    title: 'Altar Rune Kuno',
    subtitle: 'Pasang 1 Rune/Gem gratis (Eternal, Surge, Echo, dll) ke kartu pilihan.',
    dangerLevel: 'safe',
    rewardHint: 'Pasang 1 Rune Gratis ke Kartu',
  },
  event: {
    title: 'Event Misteri',
    subtitle: 'Pertemuan acak dengan pilihan berisiko dan hadiah tak terduga.',
    dangerLevel: 'normal',
    rewardHint: 'Passive / Rune / Gold / Tantangan',
  },
  mid_boss: {
    title: 'Mid-Boss Wilayah (Epic)',
    subtitle: 'Ujian besar dari juara Epic faksi di pertengahan perjalanan!',
    dangerLevel: 'boss',
    rewardHint: 'Hadiah Besar + Rune & Passive',
  },
  late_boss: {
    title: 'Late-Boss Wilayah (Legendary)',
    subtitle: 'Penguasa Legendary faksi menghadang menjelang puncak ekspedisi!',
    dangerLevel: 'boss',
    rewardHint: '++Gold, Kartu, Rune & Passive',
  },
  boss: {
    title: 'Boss Final Ekspedisi (Mythic)',
    subtitle: 'Penguasa tertinggi wilayah menantimu di stage terakhir.',
    dangerLevel: 'boss',
    rewardHint: 'Kemenangan Penuh Ekspedisi',
  },
};
