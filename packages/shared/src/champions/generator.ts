import { evaluateFormula, validateFormula } from '../astra/formula.js';
import type {
  CardDefinition,
  CardEffectType,
  ElementType,
  FactionDefinition,
  OrderEffectType,
} from '../types.js';
import type {
  BattleArenaConfig,
  ChampionCardCategory,
  ChampionDamageType,
  ChampionEncounter,
  ChampionEncounterWave,
  ChampionEnemyTemplate,
  ChampionExpeditionConfig,
  ChampionOverride,
  ChampionRageUltimate,
  ChampionRarity,
  ChampionRole,
  ChampionRoleMeta,
  ChampionRow,
  ChampionSkillCard,
  ChampionsConfig,
  ChampionStatusKind,
  ChampionSubRoleMeta,
  ResolvedChampion,
} from './types.js';
import { DEFAULT_EXPEDITION_CONFIG } from './roguelike.js';

export const CHAMPION_ROLES: readonly ChampionRole[] = [
  'tank',
  'fighter',
  'marksman',
  'assassin',
  'mage',
  'support',
];

export const CHAMPION_ROLE_META: Record<ChampionRole, ChampionRoleMeta> = {
  tank: {
    id: 'tank',
    label: 'Tank',
    title: 'Vanguard Guardian',
    color: '#60A5FA',
    hpMult: 1.35,
    armorMult: 1.45,
    attackBonusPct: 0,
    defenseBonusPct: 30,
    critChancePct: 5,
    critMultiplier: 1.4,
    lifestealPct: 0,
    pierceAllAttacks: false,
    startRoundBlockMult: 1.5,
    bonusSummary: '+35% HP, +45% Armor, +30% Block/Heal, +Block otomatis tiap awal ronde',
  },
  fighter: {
    id: 'fighter',
    label: 'Fighter',
    title: 'Frontline Brawler',
    color: '#FB923C',
    hpMult: 1.18,
    armorMult: 1.2,
    attackBonusPct: 15,
    defenseBonusPct: 10,
    critChancePct: 14,
    critMultiplier: 1.55,
    lifestealPct: 10,
    pierceAllAttacks: false,
    startRoundBlockMult: 0,
    bonusSummary: '+18% HP, +20% Armor, +15% Damage, 14% Crit (1.55x), 10% Lifesteal',
  },
  marksman: {
    id: 'marksman',
    label: 'Marksman',
    title: 'Sharpshooter',
    color: '#FACC15',
    hpMult: 0.9,
    armorMult: 0.85,
    attackBonusPct: 26,
    defenseBonusPct: 0,
    critChancePct: 26,
    critMultiplier: 1.75,
    lifestealPct: 0,
    pierceAllAttacks: true,
    startRoundBlockMult: 0,
    bonusSummary: '+26% Damage, 26% Crit (1.75x), seluruh serangan menembus Garda Depan',
  },
  assassin: {
    id: 'assassin',
    label: 'Assassin',
    title: 'Shadow Executioner',
    color: '#F43F5E',
    hpMult: 0.88,
    armorMult: 0.8,
    attackBonusPct: 32,
    defenseBonusPct: 0,
    critChancePct: 34,
    critMultiplier: 1.85,
    lifestealPct: 8,
    pierceAllAttacks: true,
    startRoundBlockMult: 0,
    bonusSummary: '+32% Damage, 34% Crit (1.85x), 8% Lifesteal, Tembus Garda Depan',
  },
  mage: {
    id: 'mage',
    label: 'Mage',
    title: 'Arcane Sorcerer',
    color: '#C084FC',
    hpMult: 0.92,
    armorMult: 0.9,
    attackBonusPct: 28,
    defenseBonusPct: 12,
    critChancePct: 18,
    critMultiplier: 1.65,
    lifestealPct: 0,
    pierceAllAttacks: true,
    startRoundBlockMult: 0,
    bonusSummary: '+28% Damage Sihir, +12% Barrier, 18% Crit (1.65x), Tembus Garda Depan',
  },
  support: {
    id: 'support',
    label: 'Support',
    title: 'Team Tactician',
    color: '#34D399',
    hpMult: 1.12,
    armorMult: 1.15,
    attackBonusPct: 5,
    defenseBonusPct: 38,
    critChancePct: 8,
    critMultiplier: 1.4,
    lifestealPct: 0,
    pierceAllAttacks: false,
    startRoundBlockMult: 0.5,
    bonusSummary: '+12% HP, +15% Armor, +38% Heal & Block, +Block ringan awal ronde',
  },
};

export const CHAMPION_SUBROLE_META: Record<ChampionRole, ChampionSubRoleMeta> = {
  tank: {
    id: 'tank',
    label: 'Tank',
    color: '#60A5FA',
    hpBonusMult: 1.08,
    armorBonusMult: 1.12,
    attackBonusPct: 0,
    defenseBonusPct: 8,
    critChancePct: 0,
    critMultBonus: 0,
    lifestealPct: 0,
    startRoundBlockMult: 0.5,
    abilityHint: '+8% HP, +12% Armor, +Block ringan tiap ronde',
  },
  fighter: {
    id: 'fighter',
    label: 'Fighter',
    color: '#FB923C',
    hpBonusMult: 1.06,
    armorBonusMult: 1.06,
    attackBonusPct: 5,
    defenseBonusPct: 3,
    critChancePct: 4,
    critMultBonus: 0.05,
    lifestealPct: 4,
    startRoundBlockMult: 0,
    abilityHint: '+6% HP/Armor, +5% DMG, +4% Crit & Lifesteal',
  },
  marksman: {
    id: 'marksman',
    label: 'Marksman',
    color: '#FACC15',
    hpBonusMult: 1.0,
    armorBonusMult: 1.0,
    attackBonusPct: 8,
    defenseBonusPct: 0,
    critChancePct: 8,
    critMultBonus: 0.08,
    lifestealPct: 0,
    startRoundBlockMult: 0,
    abilityHint: '+8% DMG, +8% Crit (+0.08x Crit DMG)',
  },
  assassin: {
    id: 'assassin',
    label: 'Assassin',
    color: '#F43F5E',
    hpBonusMult: 1.0,
    armorBonusMult: 1.0,
    attackBonusPct: 10,
    defenseBonusPct: 0,
    critChancePct: 10,
    critMultBonus: 0.1,
    lifestealPct: 3,
    startRoundBlockMult: 0,
    abilityHint: '+10% DMG, +10% Crit, +3% Lifesteal',
  },
  mage: {
    id: 'mage',
    label: 'Mage',
    color: '#C084FC',
    hpBonusMult: 1.0,
    armorBonusMult: 1.0,
    attackBonusPct: 9,
    defenseBonusPct: 5,
    critChancePct: 5,
    critMultBonus: 0.05,
    lifestealPct: 0,
    startRoundBlockMult: 0,
    abilityHint: '+9% Magic DMG, +1 ES saat cast Spell',
  },
  support: {
    id: 'support',
    label: 'Support',
    color: '#34D399',
    hpBonusMult: 1.05,
    armorBonusMult: 1.03,
    attackBonusPct: 0,
    defenseBonusPct: 12,
    critChancePct: 2,
    critMultBonus: 0,
    lifestealPct: 0,
    startRoundBlockMult: 0,
    abilityHint: '+5% HP, +12% Block/Heal, +Heal kecil saat buff',
  },
};

const SUBROLE_FALLBACK_MAP: Record<ChampionRole, ChampionRole> = {
  tank: 'fighter',
  fighter: 'tank',
  marksman: 'assassin',
  assassin: 'fighter',
  mage: 'support',
  support: 'mage',
};

export function inferChampionSubRole(
  card: CardDefinition,
  primaryRole: ChampionRole
): ChampionRole {
  if (card.id === 'lok_aldric') return 'fighter';
  const eff = card.effect ?? 'none';
  const extras = (card.extraSkills ?? []).map((e) => e.effect);
  const allEffects = [eff, ...extras];

  if (
    primaryRole !== 'tank' &&
    (card.shield ||
      (card.armor ?? 0) >= 120 ||
      allEffects.some((e) => e === 'shield_row_all' || e === 'grant_tp_row'))
  ) {
    return 'tank';
  }
  if (
    primaryRole !== 'support' &&
    allEffects.some(
      (e) =>
        e === 'purify_row' ||
        e === 'stabilize_row' ||
        e === 'buff_row_all' ||
        e === 'buff_row_top' ||
        e === 'summon_faction_card'
    )
  ) {
    return 'support';
  }
  if (
    primaryRole !== 'assassin' &&
    (card.element === 'shadow' ||
      allEffects.some(
        (e) =>
          e === 'shuten_mass_execute' ||
          e === 'cleaner_row_execute' ||
          e === 'destroy_enemy_row' ||
          e === 'drain_choose' ||
          e === 'spy_draw' ||
          e === 'steal_hand_card' ||
          e === 'mark_bounty'
      ))
  ) {
    return 'assassin';
  }
  if (
    primaryRole !== 'mage' &&
    (card.element === 'arcane' ||
      card.element === 'aether' ||
      card.element === 'void' ||
      card.element === 'chaos' ||
      card.element === 'storm' ||
      card.element === 'frost' ||
      card.element === 'fire' ||
      allEffects.some(
        (e) =>
          e === 'cosmic_nova' ||
          e === 'cosmic_ascend' ||
          e === 'sunclair' ||
          e === 'chronobreak'
      ))
  ) {
    return 'mage';
  }
  if (
    primaryRole !== 'marksman' &&
    (card.row === 'back' ||
      allEffects.some((e) => e === 'damage_row_all' || e === 'piercing_row_scorch'))
  ) {
    return 'marksman';
  }
  return SUBROLE_FALLBACK_MAP[primaryRole];
}

export function inferChampionRole(card: CardDefinition): ChampionRole {
  const eff = card.effect;
  if (
    eff === 'purify_row' ||
    eff === 'buff_row_all' ||
    eff === 'buff_row_top' ||
    eff === 'grant_tp_row' ||
    eff === 'alchemical_transmute' ||
    ((card.element === 'aether' || card.element === 'nature') &&
      card.row === 'back' &&
      eff !== 'sunclair')
  ) {
    return 'support';
  }

  if (
    card.taunt ||
    eff === 'summon_kraken' ||
    eff === 'shield_row_all' ||
    eff === 'stabilize_row' ||
    eff === 'clockwork_overdrive' ||
    (card.row === 'front' && ((card.armor ?? 0) >= 130 || card.element === 'earth'))
  ) {
    return 'tank';
  }

  if (
    eff === 'execute_choose' ||
    eff === 'banish_choose' ||
    eff === 'hunter_mark_shot' ||
    eff === 'plunder_weak_to_deck' ||
    eff === 'shuten_mass_execute' ||
    eff === 'piercing_row_scorch' ||
    eff === 'steal_hand_card' ||
    eff === 'spy_draw' ||
    ((card.element === 'shadow' || card.element === 'blood' || card.element === 'venom') &&
      card.row !== 'front')
  ) {
    return 'assassin';
  }

  if (
    card.row === 'back' &&
    (card.element === 'steel' ||
      card.element === 'wind' ||
      card.element === 'clockwork' ||
      eff === 'damage_choose' ||
      eff === 'mark_bounty' ||
      eff === 'damage_enemy_top' ||
      eff === 'lock_unit')
  ) {
    return 'marksman';
  }

  if (
    card.row === 'back' ||
    eff === 'sunclair' ||
    eff === 'cosmic_nova' ||
    eff === 'cosmic_ascend' ||
    eff === 'chronobreak' ||
    eff === 'judgement_banish'
  ) {
    return 'mage';
  }

  return 'fighter';
}

export function estimateFormulaRange(
  formula: string | undefined,
  vars: Record<string, number>,
  bonusPct = 0
): { min: number; max: number } | null {
  if (!formula || !formula.trim()) return null;
  try {
    const rawMin = evaluateFormula(formula, vars, (min) => min).total;
    const rawMax = evaluateFormula(formula, vars, (_min, max) => max).total;
    const scale = 1 + bonusPct / 100;
    const lo = Math.max(0, Math.round(Math.min(rawMin, rawMax) * scale));
    const hi = Math.max(lo, Math.round(Math.max(rawMin, rawMax) * scale));
    return { min: lo, max: hi };
  } catch {
    return null;
  }
}

export const CHAMPION_ELIGIBLE_RARITIES: readonly ChampionRarity[] = [
  'legendary',
  'mythic',
];

export function isBossOnlyVaultCard(card: CardDefinition): boolean {
  const normName = (card.name || '').trim().toLowerCase();
  if (
    card.id === 'card_the_null' ||
    card.id === 'card_1795711636775' ||
    normName === 'the null' ||
    normName === 'there is no god'
  ) {
    return true;
  }
  if (card.infinitePower === true || card.ritualOnly === true) {
    return true;
  }
  if (card.effect === 'nullify_eternal_loop') {
    return true;
  }
  if (!Number.isFinite(card.power) || card.power >= 50_000) {
    return true;
  }
  return false;
}

export function isEligibleChampionCard(card: CardDefinition): boolean {
  if (card.type !== 'unit') return false;
  if (isBossOnlyVaultCard(card)) return false;
  return card.rarity === 'legendary' || card.rarity === 'mythic';
}

export function clampVaultPower(rawPower: number | undefined): number {
  if (!Number.isFinite(rawPower)) return 300;
  return Math.max(100, Math.min(2000, Math.round(rawPower as number)));
}

const RARITY_ORDER: Record<ChampionRarity, number> = {
  mythic: 0,
  legendary: 1,
  epic: 2,
};

function getElementProfile(element: ElementType): {
  title: string;
  skillVerb: string;
  status: ChampionStatusKind;
  style: 'aoe' | 'heal' | 'shield' | 'strike' | 'debuff';
  statusDuration: number;
} {
  switch (element) {
    case 'fire':
    case 'chaos':
      return {
        title: 'Flame Burst',
        skillVerb: 'Membakar',
        status: 'burning',
        style: 'aoe',
        statusDuration: 2,
      };
    case 'frost':
    case 'water':
      return {
        title: 'Frost Veil',
        skillVerb: 'Membekukan',
        status: 'frozen',
        style: 'debuff',
        statusDuration: 2,
      };
    case 'venom':
    case 'flesh':
      return {
        title: 'Venom Strike',
        skillVerb: 'Meracuni',
        status: 'poisoned',
        style: 'debuff',
        statusDuration: 3,
      };
    case 'blood':
      return {
        title: 'Blood Oath',
        skillVerb: 'Melukai',
        status: 'bleeding',
        style: 'strike',
        statusDuration: 3,
      };
    case 'shadow':
    case 'void':
      return {
        title: 'Void Slash',
        skillVerb: 'Mengutuk',
        status: 'cursed',
        style: 'strike',
        statusDuration: 2,
      };
    case 'aether':
    case 'nature':
      return {
        title: 'Aether Grace',
        skillVerb: 'Memberkati',
        status: 'blessed',
        style: 'heal',
        statusDuration: 2,
      };
    case 'steel':
    case 'earth':
    case 'clockwork':
      return {
        title: 'Iron Bastion',
        skillVerb: 'Memperkuat',
        status: 'shielded',
        style: 'shield',
        statusDuration: 2,
      };
    case 'storm':
    case 'wind':
    case 'sound':
    case 'gravity':
    case 'arcane':
    case 'psychic':
    default:
      return {
        title: 'Arcane Surge',
        skillVerb: 'Mengguncang',
        status: 'vulnerable',
        style: 'aoe',
        statusDuration: 2,
      };
  }
}

export const BUILTIN_SKILL_CARD_ART = {
  slash: '/uploads/art/1797410775024_slash.webp',
  shield: '/uploads/art/1797411102466_shield.webp',
  ascend: '/uploads/art/1797411408615_Ascend.webp',
  command: '/uploads/art/1797411629478_Command.webp',
  fortifyOrder: '/uploads/art/1797412542671_Arthur-Order.webp',
  excalibur: '/uploads/art/1797414702117_Excalibur.webp',
  shot: '/uploads/art/1797418518058_Shot.webp',
  sunclair: '/uploads/art/1797419023509_sunclair.webp',
  stabilize: '/uploads/art/1797419359926_Stabilize.webp',
  sunburst: '/uploads/art/1797419697659_Sunstrike.webp',
  eternal: '/uploads/art/1797420007502_Eternal.webp',
  kraken: '/uploads/art/1797487311118_Abysall_kraken.webp',
  plunder: '/uploads/art/1797487965011_plunber.webp',
  cannonball: '/uploads/art/1797489980543_Cannonball.webp',
  maelstrom: '/uploads/art/1797490637043_Kraken_maelstorm.webp',
  jab: '/uploads/art/1797694943391_JAB1.webp',
  chaos: '/uploads/art/1797694171403_Chaos.webp',
} as const;

export const BUILTIN_SKILL_VFX_PRESETS = {
  excaliburSlash: 'vfx_custom_mxspi5tk',
  kraken: 'vfx_custom_mxu8zf15',
  krakenBuff: 'vfx_custom_mxuai8qf',
  cannonball: 'vfx_custom_mxu87miq',
  plunder: 'vfx_custom_mxu9n7yk',
  chaos: 'vfx_custom_mxuelksh',
  jab: 'vfx_custom_mxue6kjb',
  eternal: 'vfx_custom_mxsno29d',
  sunburst: 'vfx_custom_mxsmzygn',
  sunclair: 'vfx_custom_mxsmqjb1',
  shot: 'vfx_custom_mxsmqoxx',
  ascend: 'vfx_custom_mxucbjbr',
  fortify: 'vfx_custom_mxucxmfq',
  command: 'vfx_custom_mxucnx8z',
  aegis: 'vfx_custom_mxubh2dx',
  slash: 'vfx_custom_mxud2vyw',
} as const;

export function getDefaultSkillVfxPresetId(
  sc: Pick<ChampionSkillCard, 'id' | 'name' | 'category'>
): string {
  const n = (sc.name || '').toLowerCase();
  if (/excalibur/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.excaliburSlash;
  if (/maelstrom/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.kraken;
  if (/kraken/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.krakenBuff;
  if (/cannonball/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.cannonball;
  if (/plunder|plumber/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.plunder;
  if (/chaos/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.chaos;
  if (/\bjab\b/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.jab;
  if (/eternal/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.eternal;
  if (/sunburst|\bnova\b/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.sunburst;
  if (/sunstrike|sunclair/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.sunclair;
  if (/\b(shot|barrage|snipe|arrow|bolt|pierc)/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.shot;
  if (/ascend|ascension/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.ascend;
  if (/\b(fortify|stabilize|bastion|bulwark|ironwall|guard)/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.fortify;
  if (/\b(command|rally|order|inspire|banner)/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.command;
  if (/\b(aegis|shield|barrier|defend|protect|ward|block|perisai)/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.aegis;
  if (/\b(slash|cleave|strike|cut|rend|blade|tebas)/.test(n)) return BUILTIN_SKILL_VFX_PRESETS.slash;
  if (sc.category === 'defend') return BUILTIN_SKILL_VFX_PRESETS.aegis;
  if (sc.category === 'spell') return BUILTIN_SKILL_VFX_PRESETS.shot;
  if (sc.category === 'skill') return BUILTIN_SKILL_VFX_PRESETS.command;
  return BUILTIN_SKILL_VFX_PRESETS.slash;
}

export function getBuiltInSkillCardArtUrl(
  sc: Pick<ChampionSkillCard, 'id' | 'name' | 'category'>
): string | undefined {
  const name = sc.name || '';
  if (/ascend\s+(cosmic|kosmik)/i.test(name) || /\b(ascend|ascension)\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.ascend;
  }
  if (/excalibur/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.excalibur;
  }
  if (/eternal\s+sunburst/i.test(name) || /\beternal\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.eternal;
  }
  if (/sunburst|\bnova\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.sunburst;
  }
  if (/sunstrike|sunclair/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.sunclair;
  }
  if (/maelstrom/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.maelstrom;
  }
  if (/kraken/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.kraken;
  }
  if (/cannonball/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.cannonball;
  }
  if (/plunder/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.plunder;
  }
  if (/chaos/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.chaos;
  }
  if (/\bjab\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.jab;
  }
  if (/stabilize|\bseal\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.stabilize;
  }
  if (/fortify\s+order|\bfortify\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.fortifyOrder;
  }
  if (/command\s+rally|\bcommand\b|\brally\b|\border\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.command;
  }
  if (/\bshot\b|\bbarrage\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.shot;
  }
  if (sc.id.endsWith('_def') || /\b(shield|perisai|aegis)\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.shield;
  }
  if (/^slash$/i.test(name.trim()) || /\b(void\s+slash|tebasan|strike|slash)\b/i.test(name)) {
    return BUILTIN_SKILL_CARD_ART.slash;
  }
  if (sc.category === 'defend') return BUILTIN_SKILL_CARD_ART.shield;
  if (sc.category === 'spell') return BUILTIN_SKILL_CARD_ART.ascend;
  if (sc.category === 'skill') return BUILTIN_SKILL_CARD_ART.command;
  return BUILTIN_SKILL_CARD_ART.slash;
}

function translateVaultEffectToSkillCard(
  effect: CardEffectType,
  effectValue: number,
  card: CardDefinition,
  preferredRow: ChampionRow,
  slotKey: string,
  copies = 2
): ChampionSkillCard {
  const safeIdBase = card.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const id = `${safeIdBase}_${slotKey}`;
  const isBack = preferredRow === 'back';
  const el = getElementProfile(card.element);
  const valBonus = Math.max(0, Math.min(2000, Math.round(Number.isFinite(effectValue) ? effectValue : 0)));
  const bonusTerm = valBonus > 0 ? ` + ${valBonus * 4}` : '';

  switch (effect) {
    case 'sunclair':
      return {
        id,
        name: 'Sunclair',
        category: 'spell',
        energyCost: 2,
        target: 'all_enemies',
        damageFormula: 'PWR * 4 + 2d10 * 65',
        applyStatus: 'burning',
        statusDuration: 3,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Sunclair (Wilayah): Menghanguskan seluruh formasi musuh menembus barisan & memicu Burning.',
      };

    case 'judgement_banish':
      return {
        id,
        name: 'Judgement',
        category: 'spell',
        energyCost: 2,
        target: 'all_enemies',
        damageFormula: `PWR * 4${bonusTerm} + 2d8 * 55`,
        applyStatus: 'vulnerable',
        statusDuration: 2,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Judgement (Wilayah): Menghantam semua musuh menembus pertahanan dan membuka Vulnerable.',
      };

    case 'zugo_boneeater':
      return {
        id,
        name: 'Bone Devour',
        category: 'attack',
        energyCost: 2,
        target: 'single_enemy',
        damageFormula: `PWR * 4${bonusTerm} + 2d10 * 50`,
        healFormula: 'PWR * 2 + 1d8 * 45',
        applyStatus: 'bleeding',
        statusDuration: 3,
        pierceFrontRow: false,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Zugo Boneeater (Wilayah): Melahap target dengan damage masif & memulihkan HP diri.',
      };

    case 'summon_kraken':
      return {
        id,
        name: 'Abyssal Kraken',
        category: 'skill',
        energyCost: 2,
        target: 'all_allies',
        blockFormula: 'PWR * 3 + 2d8 * 55',
        damageFormula: 'PWR * 2 + 1d8 * 40',
        applyStatus: 'shielded',
        statusDuration: 2,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Kraken (Wilayah): Memanggil tentakel Kraken memberi Block besar ke seluruh party & Status Shielded.',
      };

    case 'plunder_weak_to_deck':
      return {
        id,
        name: 'Plunder',
        category: 'skill',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: 'PWR * 2 + 1d8 * 45',
        drawCards: 2,
        applyStatus: 'weakened',
        statusDuration: 2,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Plunder (Wilayah): Menjarah pertahanan musuh, melemahkan serangan mereka & menarik +2 kartu.',
      };

    case 'hunter_mark_shot':
      return {
        id,
        name: 'Hunter Mark',
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: `PWR * 3${bonusTerm} + 1d10 * 55`,
        applyStatus: 'vulnerable',
        statusDuration: 3,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Hunter Mark (Wilayah): Menembus barisan depan & menandai target dengan Vulnerable (+25% damage masuk).',
      };

    case 'chronobreak':
      return {
        id,
        name: 'Chronobreak',
        category: 'spell',
        energyCost: 2,
        target: 'all_enemies',
        damageFormula: `PWR * 3${bonusTerm} + 1d10 * 50`,
        applyStatus: 'frozen',
        statusDuration: 2,
        gainEnergy: 1,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Chronobreak (Wilayah): Mengikis seluruh barisan musuh (Frozen) & memulihkan +1 Energy.',
      };

    case 'clockwork_overdrive':
      return {
        id,
        name: 'Steam Overdrive',
        category: 'skill',
        energyCost: 1,
        target: 'all_allies',
        blockFormula: 'ARM * 3 + PWR * 2 + 1d8 * 40',
        applyStatus: 'blessed',
        statusDuration: 2,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Overdrive (Wilayah): Mengonversi kekuatan Armor menjadi perisai tim & status Blessed.',
      };

    case 'alchemical_transmute':
      return {
        id,
        name: 'Transmute',
        category: 'spell',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: `PWR * 3${bonusTerm} + 1d8 * 45`,
        blockFormula: 'PWR * 2 + ARM * 2',
        healFormula: 'PWR + 1d6 * 40',
        pierceFrontRow: isBack,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Transmutasi (Wilayah): Menguras vitalitas musuh menjadi Block & pemulihan HP Champion.',
      };

    case 'piercing_row_scorch':
    case 'scorch_highest':
      return {
        id,
        name: 'Scorch',
        category: 'spell',
        energyCost: 2,
        target: 'single_enemy',
        damageFormula: `PWR * 4${bonusTerm} + 2d10 * 55`,
        applyStatus: 'burning',
        statusDuration: 3,
        pierceFrontRow: effect === 'piercing_row_scorch' || isBack,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Scorch (Wilayah): Serangan api penghancur tinggi & membakar musuh selama 3 giliran.',
      };

    case 'execute_choose':
    case 'banish_choose':
    case 'shuten_mass_execute':
    case 'cleaner_row_execute':
    case 'destroy_enemy_row':
      return {
        id,
        name:
          effect === 'banish_choose'
            ? 'Banish'
            : effect === 'destroy_enemy_row' ||
                effect === 'shuten_mass_execute' ||
                effect === 'cleaner_row_execute'
              ? 'Row Execute'
              : 'Execute',
        category: 'attack',
        energyCost: 2,
        target:
          effect === 'shuten_mass_execute' ||
          effect === 'cleaner_row_execute' ||
          effect === 'destroy_enemy_row'
            ? 'all_enemies'
            : 'single_enemy',
        damageFormula:
          effect === 'shuten_mass_execute' ||
          effect === 'cleaner_row_execute' ||
          effect === 'destroy_enemy_row'
            ? 'PWR * 3 + 2d8 * 55'
            : 'PWR * 4 + 2d12 * 65',
        applyStatus: 'bleeding',
        statusDuration: 2,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Execute/Banish (Wilayah): Damage mematikan berdaya tembus barisan untuk menumbangkan target kuat.',
      };

    case 'cosmic_nova':
      return {
        id,
        name: 'Cosmic Nova',
        category: 'spell',
        energyCost: 2,
        target: 'all_enemies',
        damageFormula: `PWR * 3${bonusTerm} + 2d10 * 50`,
        blockFormula: 'PWR * 2',
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Cosmic Nova (Wilayah): Ledakan energi kosmik ke seluruh musuh sekaligus memperkuat Block diri.',
      };

    case 'cosmic_ascend':
      return {
        id,
        name: 'Ascend Cosmic',
        category: 'spell',
        energyCost: 1,
        target: 'self',
        blockFormula: `PWR * 3${bonusTerm} + 1d8 * 45`,
        applyStatus: 'blessed',
        statusDuration: 3,
        drawCards: 1,
        copiesInDeck: copies,
        artUrl: BUILTIN_SKILL_CARD_ART.ascend,
        description:
          'Adaptasi Cosmic Ascend (Wilayah): Memperoleh Block besar, Blessed 3 giliran & menarik +1 kartu.',
      };

    case 'drain_choose':
    case 'siphon_ally_to_one':
      return {
        id,
        name: 'Soul Siphon',
        category: 'spell',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: `PWR * 3${bonusTerm} + 1d8 * 40`,
        healFormula: `PWR * 2 + 1d6 * 40`,
        pierceFrontRow: isBack,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Drain/Siphon (Wilayah): Menyerap kekuatan musuh untuk memulihkan HP Champion sendiri.',
      };

    case 'lock_unit':
    case 'lock_row_all':
      return {
        id,
        name: effect === 'lock_row_all' ? 'Row Seal' : 'Target Lock',
        category: 'skill',
        energyCost: 2,
        target: effect === 'lock_row_all' ? 'all_enemies' : 'single_enemy',
        damageFormula: `PWR * 2${bonusTerm} + 1d8 * 40`,
        applyStatus: 'stunned',
        statusDuration: 1,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Lock (Wilayah): Memberi Stun ke musuh agar melewati giliran berikutnya.',
      };

    case 'shield_row_all':
    case 'grant_tp_row':
    case 'stabilize_row':
    case 'purify_row':
      return {
        id,
        name:
          effect === 'purify_row'
            ? 'Purify'
            : effect === 'stabilize_row'
              ? 'Stabilize'
              : 'Aegis Shield',
        category: 'defend',
        energyCost: 1,
        target: 'all_allies',
        blockFormula: `PWR * 2 + ARM * 2${bonusTerm} + 1d8 * 35`,
        healFormula: effect === 'purify_row' ? 'PWR * 2 + 1d6 * 35' : undefined,
        applyStatus: 'shielded',
        statusDuration: 2,
        copiesInDeck: copies,
        artUrl:
          effect === 'shield_row_all' || effect === 'grant_tp_row'
            ? BUILTIN_SKILL_CARD_ART.shield
            : card.artImageUrl,
        description:
          'Adaptasi Shield/Purify/TP (Wilayah): Memberi perisai & pemulihan pertahanan untuk seluruh anggota party.',
      };

    case 'buff_row_all':
    case 'buff_row_top':
      return {
        id,
        name: 'Command Rally',
        category: 'skill',
        energyCost: 1,
        target: effect === 'buff_row_all' ? 'all_allies' : 'single_ally',
        blockFormula: `PWR * 2${bonusTerm} + 1d6 * 40`,
        applyStatus: 'blessed',
        statusDuration: 2,
        drawCards: 1,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Buff Baris (Wilayah): Memberi status Blessed (+25% damage/block), Block & +1 kartu.',
      };

    case 'damage_row_all':
      return {
        id,
        name: 'Barrage',
        category: 'spell',
        energyCost: 2,
        target: 'all_enemies',
        damageFormula: `PWR * 3${bonusTerm} + 1d10 * 50`,
        applyStatus: el.status,
        statusDuration: 2,
        pierceFrontRow: true,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description: `Adaptasi Damage Area (Wilayah): Menghantam seluruh musuh dan menerapkan ${el.status}.`,
      };

    case 'spy_draw':
    case 'steal_hand_card':
      return {
        id,
        name: 'Shadow Intel',
        category: 'skill',
        energyCost: 1,
        target: 'self',
        blockFormula: 'PWR + 1d6 * 35',
        drawCards: 2,
        gainEnergy: 1,
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Spy/Steal (Wilayah): Menarik +2 kartu baru dan memulihkan +1 Energy.',
      };

    case 'damage_enemy_top':
    case 'damage_choose':
    case 'move_enemy_row':
    case 'push_enemy_row':
    case 'mark_bounty':
    case 'engine_damage':
    case 'berserk_self':
    default:
      if (el.style === 'heal') {
        return {
          id,
          name: `${el.title}`,
          category: 'spell',
          energyCost: 1,
          target: 'all_allies',
          healFormula: 'PWR * 2 + 1d8 * 45',
          applyStatus: 'blessed',
          statusDuration: el.statusDuration,
          copiesInDeck: copies,
          artUrl: card.artImageUrl,
          description: 'Memulihkan ribuan HP seluruh party dan memberi status Blessed.',
        };
      }
      if (el.style === 'shield') {
        return {
          id,
          name: `${el.title}`,
          category: 'skill',
          energyCost: 1,
          target: 'single_ally',
          blockFormula: 'PWR * 3 + ARM * 2 + 1d8 * 45',
          applyStatus: 'shielded',
          statusDuration: el.statusDuration,
          copiesInDeck: copies,
          artUrl: card.artImageUrl,
          description: 'Melindungi satu sekutu dengan Block tebal & status Shielded.',
        };
      }
      if (el.style === 'aoe') {
        return {
          id,
          name: `${el.title}`,
          category: 'spell',
          energyCost: 2,
          target: 'all_enemies',
          damageFormula: `PWR * 3${bonusTerm} + 1d10 * 50`,
          applyStatus: el.status,
          statusDuration: el.statusDuration,
          pierceFrontRow: true,
          copiesInDeck: copies,
          artUrl: card.artImageUrl,
          description: `Menghantam semua musuh di arena dan ${el.skillVerb.toLowerCase()} mereka.`,
        };
      }
      return {
        id,
        name: `${el.title}`,
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: `PWR * 3${bonusTerm} + 1d10 * 50`,
        applyStatus: el.status,
        statusDuration: el.statusDuration,
        pierceFrontRow:
          isBack ||
          card.element === 'shadow' ||
          card.element === 'void' ||
          effect === 'mark_bounty',
        copiesInDeck: copies,
        artUrl: card.artImageUrl,
        description: `Serangan terfokus dengan kekuatan penuh Vault Power + ${el.status}.`,
      };
  }
}

function translateOrderEffectToSkillCard(
  orderEffect: OrderEffectType,
  orderValue: number,
  card: CardDefinition,
  preferredRow: ChampionRow
): ChampionSkillCard {
  const safeIdBase = card.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const valBonus = Math.max(0, Math.min(2000, Math.round(Number.isFinite(orderValue) ? orderValue : 0)));
  const bonusTerm = valBonus > 0 ? ` + ${valBonus * 5}` : '';
  const isBack = preferredRow === 'back';

  switch (orderEffect) {
    case 'execute_aether_all':
    case 'last_stand_scorch':
      return {
        id: `${safeIdBase}_order`,
        name: 'Final Order',
        category: 'spell',
        energyCost: 2,
        target: 'all_enemies',
        damageFormula: 'PWR * 4 + 2d10 * 60',
        applyStatus: 'cursed',
        statusDuration: 2,
        pierceFrontRow: true,
        copiesInDeck: 1,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Order (Wilayah): Melepaskan gelombang eksekusi ke seluruh musuh + Cursed.',
      };
    case 'execute_enemy':
    case 'damage_enemy':
      return {
        id: `${safeIdBase}_order`,
        name: 'Strike Order',
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: `PWR * 3${bonusTerm} + 1d10 * 55`,
        pierceFrontRow: true,
        copiesInDeck: 1,
        artUrl: card.artImageUrl,
        description:
          'Adaptasi Order (Wilayah): Serangan cepat menembus Garda Depan dengan kerusakan tinggi.',
      };
    case 'temporal_stasis':
      return {
        id: `${safeIdBase}_order`,
        name: 'Time Stasis',
        category: 'spell',
        energyCost: 2,
        target: 'single_enemy',
        damageFormula: `PWR * 3${bonusTerm} + 1d8 * 45`,
        applyStatus: 'stunned',
        statusDuration: 1,
        pierceFrontRow: true,
        copiesInDeck: 1,
        artUrl: card.artImageUrl,
        description: 'Adaptasi Order Stasis (Wilayah): Mengunci 1 musuh dengan Stun & damage.',
      };
    case 'armor_self':
    case 'grant_tp_ally':
    case 'buff_ally':
      return {
        id: `${safeIdBase}_order`,
        name: 'Fortify Order',
        category: 'defend',
        energyCost: 1,
        target: orderEffect === 'armor_self' ? 'self' : 'all_allies',
        blockFormula: `ARM * 2 + PWR * 2${bonusTerm} + 1d8 * 40`,
        applyStatus: 'blessed',
        statusDuration: 2,
        copiesInDeck: 1,
        artUrl: card.artImageUrl,
        description: 'Adaptasi Order (Wilayah): Menambah Block tim & berkah Blessed.',
      };
    case 'clone_self':
    default:
      return {
        id: `${safeIdBase}_order`,
        name: 'Mirror Surge',
        category: isBack ? 'spell' : 'attack',
        energyCost: 2,
        target: 'single_enemy',
        damageFormula: 'PWR * 4 + 2d10 * 55',
        pierceFrontRow: isBack || card.rarity === 'mythic',
        copiesInDeck: 1,
        artUrl: card.artImageUrl,
        description: 'Jurus pamungkas Champion berdaya serang ribuan poin.',
      };
  }
}

const ELEMENT_ULTIMATE_MOTIF: Record<ElementType, string> = {
  fire: 'Solar',
  frost: 'Glacial',
  water: 'Tidal',
  venom: 'Venom',
  flesh: 'Abyssal',
  blood: 'Crimson',
  shadow: 'Eclipse',
  void: 'Void',
  aether: 'Aether',
  nature: 'Verdant',
  steel: 'Iron',
  earth: 'Earthen',
  clockwork: 'Clockwork',
  storm: 'Tempest',
  wind: 'Gale',
  sound: 'Sonic',
  gravity: 'Singularity',
  arcane: 'Arcane',
  psychic: 'Astral',
  chaos: 'Chaos',
};

export function buildUltimateSkillCardForChampion(
  card: CardDefinition,
  rarity: ChampionRarity,
  _preferredRow: ChampionRow,
  role: ChampionRole
): ChampionSkillCard {
  const safeIdBase = card.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const normName = (card.name || '').trim().toLowerCase();
  const baseUltimate = {
    category: 'attack' as const,
    energyCost: 2,
    isPowerCard: true,
    copiesInDeck: 1,
    artUrl: card.artImageUrl,
  };

  // Bespoke Signature Ultimates for Mythic Champions
  if (card.id === 'card_1795805958708' || normName === 'king arthur') {
    return {
      ...baseUltimate,
      id: `${safeIdBase}_excalibur_slash`,
      name: 'Excalibur Slash',
      target: 'enemy_chosen_row',
      damageType: 'physical',
      damageFormula: 'ATK * 3 + 2d10 * 55',
      magicDamageFormula: 'MAG * 2 + 1d10 * 40',
      convertMagicToPhysical: true,
      pierceFrontRow: true,
      description:
        'Ultimate Excalibur: Menebas seluruh musuh di 1 baris pilihan (Depan ATAU Belakang; baris lain tidak terkena) dan mengonversi seluruh damage Magic menjadi Physical Damage!',
    };
  }

  switch (card.id) {
    case 'cgd_azathoth_pipers':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Nuclear Chaos',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d12 * 65',
        applyStatus: 'cursed',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Azathoth: Membombardir seluruh formasi musuh dengan Nuclear Chaos dan mengutuk mereka.',
      };
    case 'cgd_shub':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Thousand Young',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 3 + 2d10 * 50',
        blockFormula: 'ARM * 3 + PWR * 2',
        applyStatus: 'poisoned',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Shub-Niggurath: Menyerang seluruh musuh dengan racun purba sembari membangun perisai raksasa.',
      };
    case 'kos_astero':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Galactic Ascension',
        category: 'spell',
        target: 'all_allies',
        healFormula: 'MAG * 3 + 2d10 * 55',
        blockFormula: 'MAG * 2 + PWR * 2',
        applyStatus: 'blessed',
        statusDuration: 3,
        drawCards: 2,
        description:
          'Ultimate Asteromorph: Memulihkan & melindungi seluruh party dengan Blessed dan menarik +2 kartu.',
      };
    case 'kos_qu':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Genetic Rewrite',
        category: 'spell',
        target: 'enemy_chosen_row',
        damageType: 'true',
        damageFormula: 'MAG * 3 + 2d10 * 60',
        applyStatus: 'weakened',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate The Qu: Menulis ulang struktur genetik 1 baris pilihan dengan True Damage & Weakened.',
      };
    case 'lov_cthulhu':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: "R'lyeh Awakening",
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d10 * 60',
        applyStatus: 'stunned',
        statusDuration: 1,
        pierceFrontRow: true,
        description:
          "Ultimate Great Cthulhu: Mengguncang seluruh musuh dengan panggilan R'lyeh dan memicu Stun.",
      };
    case 'lov_nyarla':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Crawling Chaos',
        category: 'spell',
        target: 'enemy_back_row',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d12 * 60',
        applyStatus: 'bleeding',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Nyarlathotep: Menghantam langsung baris belakang musuh dengan damage Magic & Bleeding.',
      };
    case 'lov_yog':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Gate of All-In-One',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d10 * 55',
        applyStatus: 'vulnerable',
        statusDuration: 2,
        gainEnergy: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Yog-Sothoth: Membuka gerbang dimensi menghantam semua musuh (+2 Energy & Vulnerable).',
      };
    case 'lok_aldric':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Ironcrown Wrath',
        target: 'enemy_front_row',
        damageType: 'physical',
        damageFormula: 'ATK * 3 + ARM * 2 + (MAX_HP - HP) * 0.55 + 2d10 * 55',
        healFormula: '(MAX_HP - HP) * 0.28 + 1d8 * 40',
        blockFormula: 'ARM * 3 + ATK * 1.5',
        applyStatus: 'shielded',
        statusDuration: 2,
        description:
          'Ultimate Sir Aldric (Fredrinn Style): Semakin sekarat HP Aldric, semakin mematikan hantaman Physical Damage ke seluruh baris depan, sekaligus memulihkan HP & menambah Block.',
      };
    case 'may_ah_puch':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Xibalba Execution',
        target: 'single_enemy',
        damageType: 'true',
        damageFormula: 'ATK * 3 + MAG * 2 + 2d12 * 65',
        applyStatus: 'cursed',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Ah Puch: Eksekusi True Damage menembus Armor & Magic Resist serta mengutuk target.',
      };
    case 'may_kukulkan_avatar':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Feathered Tempest',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 3 + 2d10 * 50',
        healFormula: 'MAG * 2 + 1d8 * 45',
        applyStatus: 'vulnerable',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Kukulkan: Badai surgawi menghantam semua musuh sekaligus memulihkan HP diri.',
      };
    case 'jpn_amaterasu_avatar':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Eternal Sunburst',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d10 * 60',
        healFormula: 'MAG * 2 + 1d8 * 40',
        applyStatus: 'burning',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Amaterasu: Cahaya matahari suci membakar seluruh musuh & memulihkan vitalitas diri.',
      };
    case 'jpn_susanoo':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Kusanagi Tempest',
        target: 'enemy_chosen_row',
        damageType: 'physical',
        damageFormula: 'ATK * 4 + 2d10 * 60',
        applyStatus: 'vulnerable',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Susanoo: Tebasan badai Kusanagi ke seluruh musuh di 1 baris pilihan (Depan ATAU Belakang).',
      };
    case 'egy_anubis_avatar':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Scales of Duat',
        target: 'single_enemy',
        damageType: 'true',
        damageFormula: 'ATK * 3 + MAG * 2 + 2d12 * 60',
        applyStatus: 'cursed',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Anubis: Timbangan maut Duat menjatuhkan True Damage menembus barisan & pertahanan.',
      };
    case 'egy_ra':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Solar Zenith',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d12 * 60',
        applyStatus: 'burning',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Ra: Puncak sinar matahari menghanguskan seluruh musuh di arena dengan Burning 3 giliran.',
      };
    case 'nrs_odin_aspect':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Gungnir Decree',
        category: 'spell',
        target: 'enemy_chosen_row',
        damageType: 'true',
        damageFormula: 'MAG * 3 + ATK * 2 + 2d10 * 55',
        applyStatus: 'vulnerable',
        statusDuration: 2,
        drawCards: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Odin: Lemparan tombak Gungnir tak terelakkan menembus 1 baris pilihan (True Damage) & +2 kartu.',
      };
    case 'nrs_thor':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Mjolnir Cataclysm',
        target: 'enemy_front_row',
        damageType: 'physical',
        damageFormula: 'ATK * 4 + 2d12 * 60',
        magicDamageFormula: 'MAG * 2 + 1d8 * 40',
        applyStatus: 'stunned',
        statusDuration: 1,
        description:
          'Ultimate Thor: Hantaman petir Mjolnir meluluhlantakkan seluruh baris depan & memicu Stun.',
      };
    case 'nus_barong':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Sanctuary of Light',
        category: 'spell',
        target: 'all_allies',
        blockFormula: 'ARM * 3 + MAG * 3 + 2d8 * 50',
        healFormula: 'MAG * 3 + 1d10 * 50',
        applyStatus: 'blessed',
        statusDuration: 3,
        description:
          'Ultimate Barong Ket: Memberi perisai tebal, pemulihan HP & Blessed 3 giliran ke seluruh party.',
      };
    case 'nus_nyai_roro':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Southern Ocean Wrath',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d10 * 60',
        applyStatus: 'frozen',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Kadita: Gelombang Samudra Selatan menyapu seluruh musuh & membekukan (Frozen) mereka.',
      };
    case 'chn_jade_emperor':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Mandate of Heaven',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'true',
        damageFormula: 'ATK * 2 + MAG * 3 + 2d10 * 55',
        applyStatus: 'vulnerable',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Jade Emperor: Titah surgawi menghantam semua musuh dengan True Damage & Vulnerable.',
      };
    case 'chn_wukong':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Ruyi Jingu Crash',
        target: 'enemy_chosen_row',
        damageType: 'physical',
        damageFormula: 'ATK * 4 + 2d12 * 60',
        applyStatus: 'stunned',
        statusDuration: 1,
        pierceFrontRow: true,
        description:
          'Ultimate Sun Wukong: Hantaman Ruyi Jingu Bang ke 1 baris pilihan (Depan ATAU Belakang) & Stun.',
      };
    case 'chn_pangu':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'World Splitter',
        target: 'enemy_chosen_row',
        damageType: 'physical',
        damageFormula: 'ATK * 4 + ARM * 2 + 2d10 * 60',
        blockFormula: 'ARM * 3 + PWR * 2',
        pierceFrontRow: true,
        description:
          'Ultimate Pangu: Kapak pembelah semesta menghancurkan 1 baris pilihan sekaligus memperkuat Block diri.',
      };
    case 'grk_poseidon':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Tidal Abyss',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 3 + ARM * 2 + 2d10 * 55',
        applyStatus: 'frozen',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Poseidon: Pusaran laut dalam menenggelamkan semua musuh dengan Magic Damage & Frozen.',
      };
    case 'grk_zeus_avatar':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Olympus Thunderbolt',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 4 + 2d12 * 65',
        applyStatus: 'stunned',
        statusDuration: 1,
        pierceFrontRow: true,
        description:
          'Ultimate Zeus: Petir tertinggi Olympus menyambar seluruh formasi musuh & memicu Stun.',
      };
    case 'ron_dimitri':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Iron Steam Barrage',
        target: 'enemy_front_row',
        damageType: 'physical',
        damageFormula: 'ATK * 3 + ARM * 3 + 2d10 * 55',
        blockFormula: 'ARM * 3 + PWR * 2',
        applyStatus: 'burning',
        statusDuration: 2,
        description:
          'Ultimate Dimitri: Salvo uap baja menghancurkan baris depan musuh sembari memperkuat zirah.',
      };
    case 'ron_helena':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Chaos Cataclysm',
        category: 'spell',
        target: 'all_enemies',
        damageType: 'true',
        damageFormula: 'ATK * 3 + MAG * 3 + 2d12 * 60',
        applyStatus: 'cursed',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Helena Finch: Ledakan kekuatan Chaos sejati (True Damage) menembus seluruh pertahanan musuh.',
      };
    case 'dst_flesh_leviathan':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Abyssal Assimilation',
        target: 'enemy_front_row',
        damageType: 'physical',
        damageFormula: 'ATK * 3 + ARM * 2 + 2d10 * 55',
        healFormula: 'PWR * 3 + 2d8 * 50',
        applyStatus: 'poisoned',
        statusDuration: 3,
        description:
          'Ultimate Flesh Sovereign: Melumat baris depan musuh (Poisoned) dan memulihkan ribuan HP diri.',
      };
    case 'dst_skinwalker':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Endless Mimicry',
        target: 'enemy_chosen_row',
        damageType: 'physical',
        damageFormula: 'ATK * 4 + 2d10 * 55',
        applyStatus: 'bleeding',
        statusDuration: 3,
        drawCards: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Mimic Swarm: Menyerbu 1 baris pilihan (Bleeding) sekaligus menarik +2 kartu baru.',
      };
    case 'pir_ruebeu':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: "Kraken's Maelstrom",
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: 'MAG * 3 + ATK * 2 + 2d10 * 55',
        blockFormula: 'ARM * 3 + PWR * 2',
        applyStatus: 'weakened',
        statusDuration: 2,
        pierceFrontRow: true,
        description:
          'Ultimate Captain Ruebeu: Badai Kraken menghantam semua musuh (Weakened) & memperkuat Block.',
      };
    case 'hun_vrey':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Bloodveil Judgement',
        target: 'all_enemies',
        damageType: 'true',
        damageFormula: 'ATK * 3 + MAG * 2 + 2d10 * 60',
        applyStatus: 'burning',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Vrey Bloodveil: Penghakiman mutlak menembus semua armor (True Damage) & membakar musuh.',
      };
    case 'und_zugo':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Eternal Bone Feast',
        target: 'single_enemy',
        damageType: 'physical',
        damageFormula: 'ATK * 4 + 2d12 * 65',
        healFormula: 'ATK * 3 + 2d10 * 55',
        applyStatus: 'bleeding',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Zugo: Mengoyak 1 target hingga remuk (Bleeding) & menyerap kekuatannya menjadi HP.',
      };
    case 'unity_deus_mortuus':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: 'Absolute Nullification',
        category: 'spell',
        target: 'enemy_chosen_row',
        damageType: 'true',
        damageFormula: 'ATK * 3 + MAG * 3 + 2d10 * 60',
        applyStatus: 'cursed',
        statusDuration: 3,
        pierceFrontRow: true,
        description:
          'Ultimate Deus Mortuus: Menghapus 1 baris pilihan dengan True Damage & mengutuk target.',
      };
    default:
      break;
  }

  // Role x Element Ultimate generator for Legendary, Epic, and any remaining Mythic Champions
  const motif = ELEMENT_ULTIMATE_MOTIF[card.element] ?? 'Arcane';
  const el = getElementProfile(card.element);
  const dice =
    rarity === 'mythic'
      ? '2d12 * 60'
      : rarity === 'legendary'
        ? '2d10 * 50'
        : '2d8 * 45';

  switch (role) {
    case 'tank':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: `${motif} Rampart`,
        target: 'enemy_front_row',
        damageType: 'physical',
        damageFormula: `PWR * 3 + ARM * 2 + ${dice}`,
        blockFormula: `ARM * 3 + PWR * 2 + ${dice}`,
        applyStatus: 'shielded',
        statusDuration: 3,
        description: `Ultimate Tank ${motif}: Menghantam baris depan musuh sembari mendirikan benteng Block & Shielded.`,
      };
    case 'fighter':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: `${motif} Cleave`,
        target: 'enemy_chosen_row',
        damageType: 'physical',
        damageFormula: `ATK * 3 + PWR * 2 + ${dice}`,
        applyStatus: el.status,
        statusDuration: 2,
        pierceFrontRow: true,
        description: `Ultimate Fighter ${motif}: Tebasan ke seluruh musuh di 1 baris pilihan (Depan ATAU Belakang) + ${el.status}.`,
      };
    case 'marksman':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: `${motif} Snipe`,
        target: 'enemy_back_row',
        damageType: 'physical',
        damageFormula: `ATK * 3 + PWR * 2 + ${dice}`,
        applyStatus: 'vulnerable',
        statusDuration: 3,
        pierceFrontRow: true,
        description: `Ultimate Marksman ${motif}: Tembakan presisi menyapu seluruh baris belakang musuh & memicu Vulnerable.`,
      };
    case 'assassin':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: `${motif} Execution`,
        target: 'single_enemy',
        damageType: 'physical',
        damageFormula: `ATK * 4 + PWR * 2 + ${dice}`,
        applyStatus: 'bleeding',
        statusDuration: 3,
        pierceFrontRow: true,
        description: `Ultimate Assassin ${motif}: Serangan eksekusi mematikan menembus garda depan + Bleeding.`,
      };
    case 'support':
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: `${motif} Benediction`,
        category: 'spell',
        target: 'all_allies',
        healFormula: `MAG * 3 + PWR * 2 + ${dice}`,
        blockFormula: 'MAG * 2 + PWR * 2',
        applyStatus: 'blessed',
        statusDuration: 3,
        drawCards: 1,
        description: `Ultimate Support ${motif}: Memulihkan HP, menambah Block, memberi Blessed ke seluruh party & +1 kartu.`,
      };
    case 'mage':
    default:
      return {
        ...baseUltimate,
        id: `${safeIdBase}_ult`,
        name: `${motif} Cataclysm`,
        category: 'spell',
        target: 'all_enemies',
        damageType: 'magic',
        damageFormula: `MAG * 3 + PWR * 2 + ${dice}`,
        applyStatus: el.status,
        statusDuration: 2,
        pierceFrontRow: true,
        description: `Ultimate Mage ${motif}: Melepaskan badai sihir ke seluruh musuh di arena + ${el.status}.`,
      };
  }
}

const MAGIC_SKILL_NAME_RE =
  /\b(cosmic|nova|arcane|sunstrike|sunclair|sunburst|maelstrom|tempest|lightning|thunder|inferno|flame|fire|frost|ice|shadow|soul|siphon|chaos|void|holy|radiant|star|eclipse|meteor|beam|blast|pulse|curse|drain|barrage|seal|chrono|astral|magic|spell|eldritch|nuclear|abyss|plague|miasma|hex|rune|storm|tidal|tsunami|solar|lunar)\b/i;

const PHYSICAL_SKILL_NAME_RE =
  /\b(slash|jab|shot|cannonball|anchor|strike|cleave|blade|spear|bash|crush|arrow|bolt|plunder|ram|pierc|stab|cut|rend|execute|slam|punch|kick|claw|bite|fang)\b/i;

const TRUE_DAMAGE_SKILL_NAME_RE =
  /\b(execute|banish|chronobreak|cataclysm|oblivion|void|annihilat|judgment|judgement|reaper|nuclear chaos|world end|soul rend|reality|true)\b/i;

export function resolveCardDamageType(
  sc: ChampionSkillCard,
  role: ChampionRole
): ChampionDamageType {
  if (sc.damageType === 'true') return 'true';
  if (sc.convertMagicToPhysical) return 'physical';

  const hasDamage = Boolean(sc.damageFormula?.trim() || sc.magicDamageFormula?.trim());
  if (!hasDamage) {
    return sc.category === 'spell' ? 'magic' : 'physical';
  }

  const name = sc.name || '';
  if (
    TRUE_DAMAGE_SKILL_NAME_RE.test(name) ||
    (sc.isPowerCard && sc.pierceFrontRow && sc.category === 'spell' && /\b(chaos|void|cosmic|abyss|eternal|doom|wrath|judgment|judgement)\b/i.test(name))
  ) {
    return 'true';
  }

  if (sc.damageType === 'magic' || sc.damageType === 'physical') {
    return sc.damageType;
  }

  if (sc.category === 'spell') return 'magic';
  if (MAGIC_SKILL_NAME_RE.test(name) && !PHYSICAL_SKILL_NAME_RE.test(name)) {
    return 'magic';
  }
  if (PHYSICAL_SKILL_NAME_RE.test(name) && !MAGIC_SKILL_NAME_RE.test(name)) {
    return 'physical';
  }

  return role === 'mage' || role === 'support' ? 'magic' : 'physical';
}

function replacePwrWithStat(formula: string, stat: 'ATK' | 'MAG'): string {
  return formula.replace(/\bPWR\b/g, stat);
}

function applyRoleAndCardDamageScaling(
  sc: ChampionSkillCard,
  role: ChampionRole
): ChampionSkillCard {
  const hasDamage = Boolean(sc.damageFormula?.trim() || sc.magicDamageFormula?.trim());
  if (!hasDamage) return sc;

  // Preserve explicit conversion ultimates (e.g. King Arthur's Excalibur Slash)
  if (sc.convertMagicToPhysical) {
    return {
      ...sc,
      damageType: 'physical',
    };
  }

  const damageType = resolveCardDamageType(sc, role);
  const roleIsMagic = role === 'mage' || role === 'support';
  let nextDamageFormula = sc.damageFormula;
  let nextMagicFormula = sc.magicDamageFormula;

  if (damageType === 'true') {
    const primaryStat: 'ATK' | 'MAG' =
      sc.category === 'spell' || roleIsMagic ? 'MAG' : 'ATK';
    if (nextDamageFormula && /\bPWR\b/.test(nextDamageFormula)) {
      nextDamageFormula = replacePwrWithStat(nextDamageFormula, primaryStat);
    }
    return {
      ...sc,
      damageType: 'true',
      damageFormula: nextDamageFormula,
      magicDamageFormula: nextMagicFormula,
    };
  }

  if (damageType === 'magic') {
    if (nextDamageFormula && /\bPWR\b/.test(nextDamageFormula)) {
      nextDamageFormula = replacePwrWithStat(nextDamageFormula, 'MAG');
    }
    if (nextMagicFormula && /\bPWR\b/.test(nextMagicFormula)) {
      nextMagicFormula = replacePwrWithStat(nextMagicFormula, 'MAG');
    }
    return {
      ...sc,
      damageType: 'magic',
      damageFormula: nextDamageFormula,
      magicDamageFormula: nextMagicFormula,
    };
  }

  // Physical damage
  if (nextDamageFormula && /\bPWR\b/.test(nextDamageFormula)) {
    nextDamageFormula = replacePwrWithStat(nextDamageFormula, 'ATK');
  }
  return {
    ...sc,
    damageType: 'physical',
    damageFormula: nextDamageFormula,
    magicDamageFormula: nextMagicFormula,
  };
}

export function buildAutoSkillCardsForChampion(
  card: CardDefinition,
  preferredRow: ChampionRow,
  role: ChampionRole = inferChampionRole(card)
): ChampionSkillCard[] {
  const rarity: ChampionRarity =
    card.rarity === 'mythic' || card.rarity === 'legendary' || card.rarity === 'epic'
      ? card.rarity
      : 'epic';

  const isBack = preferredRow === 'back';
  const safeIdBase = card.id.replace(/[^a-zA-Z0-9_-]/g, '_');

  const basicAttack: ChampionSkillCard = {
    id: `${safeIdBase}_atk`,
    name: isBack ? 'Shot' : 'Slash',
    category: 'attack',
    energyCost: 1,
    target: 'single_enemy',
    damageFormula:
      rarity === 'mythic'
        ? 'PWR * 2 + 1d10 * 55'
        : rarity === 'legendary'
          ? 'PWR * 2 + 1d8 * 50'
          : 'PWR * 2 + 1d6 * 45',
    pierceFrontRow: isBack,
    copiesInDeck: 3,
    artUrl: isBack ? card.artImageUrl : BUILTIN_SKILL_CARD_ART.slash,
    description: isBack
      ? 'Serangan jarak jauh berskala Power asli, menembus baris depan musuh.'
      : 'Serangan langsung ke garis depan musuh berskala Power asli kartu Vault.',
  };

  const guardCard: ChampionSkillCard = isBack
    ? {
        id: `${safeIdBase}_def`,
        name: 'Focus Shield',
        category: 'defend',
        energyCost: 1,
        target: 'self',
        blockFormula: 'PWR * 2 + 1d6 * 40',
        drawCards: 1,
        applyStatus: card.shield ? 'shielded' : undefined,
        statusDuration: card.shield ? 2 : undefined,
        copiesInDeck: 2,
        artUrl: BUILTIN_SKILL_CARD_ART.shield,
        description: 'Menaikkan ribuan Block pertahanan diri dan menarik +1 kartu.',
      }
    : {
        id: `${safeIdBase}_def`,
        name: 'Shield',
        category: 'defend',
        energyCost: 1,
        target: 'self',
        blockFormula: 'PWR * 2 + ARM * 2 + 1d8 * 45',
        applyStatus: card.shield ? 'shielded' : undefined,
        statusDuration: card.shield ? 2 : undefined,
        copiesInDeck: 2,
        artUrl: BUILTIN_SKILL_CARD_ART.shield,
        description: 'Memperkuat Block baris depan memakai nilai Power & Armor Champion.',
      };

  const primarySkill = translateVaultEffectToSkillCard(
    card.effect,
    card.effectValue,
    card,
    preferredRow,
    'sig',
    2
  );

  const cards: ChampionSkillCard[] = [basicAttack, guardCard, primarySkill];

  if (card.extraSkills && card.extraSkills.length > 0) {
    const extra = card.extraSkills[0];
    cards.push(
      translateVaultEffectToSkillCard(
        extra.effect,
        extra.effectValue,
        card,
        preferredRow,
        'extra',
        1
      )
    );
  }

  if (card.orderEffect && card.orderEffect !== 'none') {
    cards.push(
      translateOrderEffectToSkillCard(
        card.orderEffect,
        card.orderValue ?? 0,
        card,
        preferredRow
      )
    );
  }

  // Dedicated Ultimate / Kartu Power for every Champion
  cards.push(buildUltimateSkillCardForChampion(card, rarity, preferredRow, role));

  // Normalize ATK / MAG / True Damage scaling across all generated cards based on role & card type
  return cards.map((sc) => applyRoleAndCardDamageScaling(sc, role));
}

const MAGIC_ELEMENTS = new Set<ElementType>([
  'arcane',
  'aether',
  'void',
  'fire',
  'frost',
  'storm',
  'shadow',
  'psychic',
  'gravity',
  'chaos',
  'nature',
  'water',
  'sound',
]);

export function computeChampionBaseStats(
  card: CardDefinition,
  rarity: ChampionRarity,
  row: ChampionRow,
  role: ChampionRole = inferChampionRole(card),
  subRole?: ChampionRole
): {
  maxHp: number;
  armor: number;
  magicResist: number;
  physicalAttack: number;
  magicPower: number;
  maxEnergy: number;
  safePower: number;
} {
  const safePower = clampVaultPower(card.power);
  const roleMeta = CHAMPION_ROLE_META[role];
  const subMeta = subRole && subRole !== role ? CHAMPION_SUBROLE_META[subRole] : undefined;
  const rowHpMult = row === 'front' ? 24 : 18;
  const rarityHpBonus =
    rarity === 'mythic' ? 4800 : rarity === 'legendary' ? 2600 : 1200;
  const armorAttr = Math.max(0, Math.round(card.armor ?? 0));
  const tpAttr = Math.max(0, Math.round(card.tempPower ?? 0));
  const shieldBonus = card.shield ? 1500 : 0;

  const rawHp =
    safePower * rowHpMult + armorAttr * 14 + tpAttr * 12 + shieldBonus + rarityHpBonus;
  const maxHp = Math.round(rawHp * roleMeta.hpMult * (subMeta?.hpBonusMult ?? 1));

  const rawArmor = armorAttr * 3 + safePower * (row === 'front' ? 0.5 : 0.22);
  const armor = Math.round(rawArmor * roleMeta.armorMult * (subMeta?.armorBonusMult ?? 1));

  const physMultByRole: Record<ChampionRole, number> = {
    tank: 1.0,
    fighter: 1.25,
    marksman: 1.3,
    assassin: 1.3,
    mage: 0.65,
    support: 0.75,
  };
  const magMultByRole: Record<ChampionRole, number> = {
    tank: 0.55,
    fighter: 0.7,
    marksman: 0.55,
    assassin: 0.75,
    mage: 1.45,
    support: 1.25,
  };
  const mresMultByRole: Record<ChampionRole, number> = {
    tank: 1.35,
    fighter: 1.0,
    marksman: 0.85,
    assassin: 0.85,
    mage: 1.25,
    support: 1.3,
  };

  const hasMagicalAffinity =
    MAGIC_ELEMENTS.has(card.element) ||
    card.effect === 'sunclair' ||
    card.effect === 'cosmic_nova' ||
    card.effect === 'cosmic_ascend' ||
    card.effect === 'chronobreak' ||
    Boolean(card.tempPower);
  const physAttack = Math.round(safePower * physMultByRole[role]);
  const magicPower = Math.round(
    safePower * (magMultByRole[role] + (hasMagicalAffinity ? 0.25 : 0))
  );
  const magicResist = Math.round(armor * 0.75 * mresMultByRole[role]);

  const maxEnergy = rarity === 'mythic' ? 4 : 3;

  return {
    maxHp,
    armor,
    magicResist,
    physicalAttack: physAttack,
    magicPower,
    maxEnergy,
    safePower,
  };
}

function selectPowerCardId(skillCards: ChampionSkillCard[]): string {
  if (skillCards.length === 0) return '';
  const explicit = skillCards.find((sc) => sc.isPowerCard === true);
  if (explicit) return explicit.id;

  let best = skillCards[0];
  let bestScore = -1;
  for (let i = 0; i < skillCards.length; i++) {
    const sc = skillCards[i];
    const score =
      (i >= 2 ? 100 : 0) +
      sc.energyCost * 25 +
      (sc.damageFormula || sc.magicDamageFormula ? 15 : 0) +
      (sc.target === 'all_enemies' ||
      sc.target === 'all_allies' ||
      sc.target === 'enemy_chosen_row'
        ? 12
        : 0) +
      (sc.id.endsWith('_sig') || sc.id.endsWith('_ult') ? 20 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = sc;
    }
  }
  return best.id;
}

export function estimateSkillCardOutputs(
  sc: ChampionSkillCard,
  champ: Pick<
    ResolvedChampion,
    'power' | 'armor' | 'magicResist' | 'physicalAttack' | 'magicPower' | 'maxHp' | 'attackBonusPct' | 'defenseBonusPct'
  >
): {
  damageMin: number;
  damageMax: number;
  damageLabel: string;
  blockMin: number;
  blockMax: number;
  healMin: number;
  healMax: number;
} {
  const vars = {
    PWR: champ.power,
    ARM: champ.armor,
    MRES: champ.magicResist,
    ATK: champ.physicalAttack,
    MAG: champ.magicPower,
    HP: champ.maxHp,
    MAX_HP: champ.maxHp,
    BLK: 0,
    WAVE: 1,
  };
  const physRange = estimateFormulaRange(sc.damageFormula, vars, 0);
  const magRange = estimateFormulaRange(sc.magicDamageFormula, vars, 0);
  const scaleAtk = 1 + (champ.attackBonusPct || 0) / 100;

  let dmgMin = 0;
  let dmgMax = 0;
  let damageLabel = '';

  if (sc.convertMagicToPhysical) {
    const convMin = magRange
      ? magRange.min
      : champ.magicPower > 0
        ? Math.round(champ.magicPower * 1.5)
        : 0;
    const convMax = magRange
      ? magRange.max
      : champ.magicPower > 0
        ? Math.round(champ.magicPower * 1.5)
        : 0;
    dmgMin = Math.round(((physRange?.min ?? 0) + convMin) * scaleAtk);
    dmgMax = Math.round(((physRange?.max ?? 0) + convMax) * scaleAtk);
    if (dmgMax > 0) damageLabel = 'PHYS (Magic→Phys)';
  } else {
    dmgMin = Math.round(((physRange?.min ?? 0) + (magRange?.min ?? 0)) * scaleAtk);
    dmgMax = Math.round(((physRange?.max ?? 0) + (magRange?.max ?? 0)) * scaleAtk);
    if (physRange && magRange) damageLabel = 'MIXED';
    else if (magRange || sc.damageType === 'magic') damageLabel = 'MAGIC';
    else if (sc.damageType === 'true') damageLabel = 'TRUE DMG';
    else if (dmgMax > 0) damageLabel = 'PHYS';
  }

  const blk = estimateFormulaRange(sc.blockFormula, vars, champ.defenseBonusPct);
  const heal = estimateFormulaRange(sc.healFormula, vars, champ.defenseBonusPct);

  return {
    damageMin: dmgMin,
    damageMax: dmgMax,
    damageLabel,
    blockMin: blk?.min ?? 0,
    blockMax: blk?.max ?? 0,
    healMin: heal?.min ?? 0,
    healMax: heal?.max ?? 0,
  };
}

function clampArtPos(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

function clampArtScale(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(0.8, Math.min(2.5, n)) * 100) / 100;
}

export function buildChampionFromVaultCard(
  card: CardDefinition,
  faction: FactionDefinition,
  override?: ChampionOverride,
  defaultCategoryArtUrls?: Partial<Record<ChampionCardCategory, string>>
): ResolvedChampion {
  const rarity: ChampionRarity =
    card.rarity === 'mythic' || card.rarity === 'legendary' || card.rarity === 'epic'
      ? card.rarity
      : 'epic';

  const role: ChampionRole = override?.role ?? inferChampionRole(card);
  const rawSubRole = override?.subRole ?? inferChampionSubRole(card, role);
  const subRole: ChampionRole | undefined = rawSubRole !== role ? rawSubRole : undefined;
  const roleMeta = CHAMPION_ROLE_META[role];
  const subMeta = subRole ? CHAMPION_SUBROLE_META[subRole] : undefined;
  const preferredRow: ChampionRow =
    override?.preferredRow ?? (card.row === 'back' ? 'back' : 'front');
  const allowRowSwap =
    override?.allowRowSwap !== undefined ? override.allowRowSwap : card.row === 'any';
  const base = computeChampionBaseStats(card, rarity, preferredRow, role, subRole);
  const autoCards = buildAutoSkillCardsForChampion(card, preferredRow, role);
  const customCards =
    override?.skillCards && override.skillCards.length > 0
      ? override.skillCards
      : undefined;
  const fallbackArtUrl = override?.customArtUrl || card.artImageUrl;
  const skillCards = (customCards ?? autoCards).map((sc) => {
    const perCardArt = override?.skillCardArtOverrides?.[sc.id]?.trim();
    const explicitCustomArt = customCards ? sc.artUrl?.trim() : undefined;
    const categoryDefault = defaultCategoryArtUrls?.[sc.category]?.trim();
    const builtInSkillArt = !customCards ? getBuiltInSkillCardArtUrl(sc) : undefined;
    const resolvedArt =
      perCardArt || explicitCustomArt || categoryDefault || builtInSkillArt || fallbackArtUrl;

    const frame = override?.skillCardArtFrames?.[sc.id];
    const rawX = frame?.x !== undefined ? frame.x : sc.artPositionX;
    const rawY = frame?.y !== undefined ? frame.y : sc.artPositionY;
    const rawScale = frame?.scale !== undefined ? frame.scale : sc.artScale;
    const resolvedVfxPresetId =
      override?.skillCardVfxOverrides?.[sc.id]?.trim() ||
      sc.vfxPresetId?.trim() ||
      getDefaultSkillVfxPresetId(sc);

    const hasFrame =
      rawX !== undefined || rawY !== undefined || rawScale !== undefined;

    if (
      resolvedArt === sc.artUrl &&
      !hasFrame &&
      resolvedVfxPresetId === sc.vfxPresetId
    ) {
      return sc;
    }

    return {
      ...sc,
      artUrl: resolvedArt,
      ...(resolvedVfxPresetId ? { vfxPresetId: resolvedVfxPresetId } : {}),
      ...(rawX !== undefined ? { artPositionX: clampArtPos(rawX, 50) } : {}),
      ...(rawY !== undefined ? { artPositionY: clampArtPos(rawY, 20) } : {}),
      ...(rawScale !== undefined ? { artScale: clampArtScale(rawScale, 1) } : {}),
    };
  });

  const maxHp = Math.max(500, Math.round(override?.maxHp ?? base.maxHp));
  const armor = Math.max(0, Math.round(override?.armor ?? base.armor));
  const magicResist = Math.max(0, Math.round(override?.magicResist ?? base.magicResist));
  const physicalAttack = Math.max(50, Math.round(override?.physicalAttack ?? base.physicalAttack));
  const magicPower = Math.max(0, Math.round(override?.magicPower ?? base.magicPower));
  const maxEnergy = Math.max(1, Math.min(8, Math.round(override?.maxEnergy ?? base.maxEnergy)));
  const attackBonusPct = Math.round(
    override?.attackBonusPct ?? roleMeta.attackBonusPct + (subMeta?.attackBonusPct ?? 0)
  );
  const defenseBonusPct = Math.round(
    override?.defenseBonusPct ?? roleMeta.defenseBonusPct + (subMeta?.defenseBonusPct ?? 0)
  );
  const critChancePct = Math.max(
    0,
    Math.min(
      100,
      Math.round(override?.critChancePct ?? roleMeta.critChancePct + (subMeta?.critChancePct ?? 0))
    )
  );
  const critMultiplier = Number(
    (roleMeta.critMultiplier + (subMeta?.critMultBonus ?? 0)).toFixed(2)
  );
  const lifestealPct = Math.max(
    0,
    Math.min(
      100,
      Math.round(override?.lifestealPct ?? roleMeta.lifestealPct + (subMeta?.lifestealPct ?? 0))
    )
  );

  const combatPowerScore = Math.round(
    maxHp * 0.45 +
      armor * 10 +
      magicResist * 6 +
      base.safePower *
        18 *
        (1 + attackBonusPct / 100) *
        (1 + (critChancePct / 100) * (critMultiplier - 1)) +
      defenseBonusPct * 40 +
      lifestealPct * 50 +
      maxEnergy * 1500
  );

  const rowTraitName =
    preferredRow === 'front' ? 'Garda Depan' : 'Penembak / Sihir Belakang';
  const defaultPassiveDesc = subMeta
    ? `${roleMeta.bonusSummary}. Sub-Role ${subMeta.label}: ${subMeta.abilityHint}.`
    : `${roleMeta.bonusSummary}.`;

  return {
    cardId: card.id,
    factionId: faction.id,
    factionName: faction.authorName,
    factionEmblemUrl: faction.emblemImageUrl,
    name: card.name,
    rarity,
    role,
    subRole,
    element: card.element,
    originalRow: card.row,
    preferredRow,
    allowRowSwap,
    maxHp,
    armor,
    magicResist,
    physicalAttack,
    magicPower,
    maxEnergy,
    power: base.safePower,
    attackBonusPct,
    defenseBonusPct,
    critChancePct,
    critMultiplier,
    lifestealPct,
    combatPowerScore,
    powerCardId: selectPowerCardId(skillCards),
    artUrl: override?.customArtUrl || card.artImageUrl,
    pixelSpriteId: override?.pixelSpriteId,
    attackRange:
      override?.attackRange ??
      (role === 'tank' || role === 'fighter' || role === 'assassin'
        ? 'melee'
        : 'ranged'),
    description: card.description,
    lore: card.lore,
    passiveName:
      override?.passiveName?.trim() || `${roleMeta.label} · ${rowTraitName}`,
    passiveDesc: override?.passiveDesc?.trim() || defaultPassiveDesc,
    skillCards,
    rageUltimate:
      override?.rageUltimate ??
      buildDefaultRageUltimate(card.name, role, card.element),
    isCustomized: Boolean(override),
    enabled: override?.enabled !== false,
  };
}

function buildDefaultRageUltimate(
  champName: string,
  role: ChampionRole,
  _element?: ElementType
): ChampionRageUltimate {
  const shortName = champName.split(',')[0].trim();
  switch (role) {
    case 'tank':
      return {
        name: `${shortName}: Sovereign Bastion`,
        tagline: 'PERISAI ABADI TAK TERGOYAHKAN!',
        description:
          'Menghantam semua musuh dengan gelombang kejut (4.2× ATK), memberi +25% Max HP Shield ke seluruh tim & Taunt (2 giliran).',
        rageCost: 100,
        cooldownRounds: 3,
        damageType: 'physical',
        powerMultiplier: 4.2,
        target: 'all_enemies',
        applyStatus: 'weakened',
        statusDuration: 2,
        shieldPct: 25,
      };
    case 'support':
      return {
        name: `${shortName}: Sanctuary of Dawn`,
        tagline: 'CAHAYA PEMULIHAN & PENGHAKIMAN!',
        description:
          'Memulihkan +32% Max HP & memberi +20% Shield ke seluruh party, sekaligus menyapu semua musuh dengan 3.8× MAG.',
        rageCost: 100,
        cooldownRounds: 3,
        damageType: 'magic',
        powerMultiplier: 3.8,
        target: 'all_enemies',
        applyStatus: 'blessed',
        statusDuration: 2,
        healPct: 32,
        shieldPct: 20,
      };
    case 'mage':
      return {
        name: `${shortName}: Astral Cataclysm`,
        tagline: 'LEDURKAN LANGIT DENGAN SIHIR TERLARANG!',
        description:
          'Melepaskan ledakan sihir raksasa (6.0× MAG) ke seluruh musuh dan membakar mereka dengan 4 stack Burning.',
        rageCost: 100,
        cooldownRounds: 3,
        damageType: 'magic',
        powerMultiplier: 6.0,
        target: 'all_enemies',
        applyStatus: 'burning',
        statusDuration: 4,
      };
    case 'assassin':
      return {
        name: `${shortName}: Phantom Guillotine`,
        tagline: 'EKSEKUSI BAYANGAN TANPA AMPUN!',
        description:
          'Tebasan True Damage menembus seluruh pertahanan (6.2× ATK) ke semua musuh dan menerapkan 3 stack Bleeding.',
        rageCost: 100,
        cooldownRounds: 3,
        damageType: 'true',
        powerMultiplier: 6.2,
        target: 'all_enemies',
        applyStatus: 'bleeding',
        statusDuration: 3,
      };
    case 'marksman':
      return {
        name: `${shortName}: Heavenfall Barrage`,
        tagline: 'HUJAN PANAH PEMUSNAH GARDA!',
        description:
          'Hujan tembakan menembus barisan depan (5.6× ATK) ke seluruh musuh dan menerapkan Marked (3 giliran).',
        rageCost: 100,
        cooldownRounds: 3,
        damageType: 'physical',
        powerMultiplier: 5.6,
        target: 'all_enemies',
        applyStatus: 'marked',
        statusDuration: 3,
      };
    default:
      return {
        name: `${shortName}: Crimson Breaker`,
        tagline: 'HANCURKAN SEMUANYA DALAM SATU TEBASAN!',
        description:
          'Amukan petarung (5.8× ATK) menyapu seluruh musuh, menerapkan Vulnerable (2 giliran) & memulihkan 15% HP diri.',
        rageCost: 100,
        cooldownRounds: 3,
        damageType: 'physical',
        powerMultiplier: 5.8,
        target: 'all_enemies',
        applyStatus: 'vulnerable',
        statusDuration: 2,
        healPct: 15,
      };
  }
}

export function buildChampionsRoster(
  factions: FactionDefinition[],
  config?: ChampionsConfig
): ResolvedChampion[] {
  const list: ResolvedChampion[] = [];
  for (const faction of factions) {
    for (const card of faction.cards) {
      if (!isEligibleChampionCard(card)) continue;
      const override = config?.championOverrides?.[card.id];
      list.push(
        buildChampionFromVaultCard(card, faction, override, config?.defaultCategoryArtUrls)
      );
    }
  }
  return list.sort((a, b) => {
    const rDiff = RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
    if (rDiff !== 0) return rDiff;
    const fDiff = a.factionName.localeCompare(b.factionName);
    if (fDiff !== 0) return fDiff;
    return a.name.localeCompare(b.name);
  });
}

// ======================================================
// DYNAMIC FACTION EXPEDITIONS & SPECIAL BOSS RAIDS
// ======================================================

export function toEnemyTemplateFromCard(
  card: CardDefinition,
  tier: 'wave1' | 'wave2' | 'escort' | 'mid_boss' | 'late_boss' | 'boss',
  forceRow?: ChampionRow
): ChampionEnemyTemplate {
  const pwr = clampVaultPower(card.power);
  const row: ChampionRow = forceRow ?? (card.row === 'back' ? 'back' : 'front');
  const el = getElementProfile(card.element);
  const armBase = Math.max(0, Math.round(card.armor ?? 0));
  const isAnyBoss = tier === 'boss' || tier === 'late_boss' || tier === 'mid_boss';

  const hpMult =
    tier === 'boss'
      ? 185
      : tier === 'late_boss'
        ? 135
        : tier === 'mid_boss'
          ? 95
          : tier === 'escort'
            ? 62
            : tier === 'wave2'
              ? 52
              : 36;
  const maxHp = Math.max(3200, Math.round(pwr * hpMult + armBase * 24));
  const armMult =
    tier === 'boss' ? 5 : tier === 'late_boss' ? 4.2 : tier === 'mid_boss' ? 3.5 : 3.2;
  const armor = Math.round(armBase * armMult + pwr * (row === 'front' ? 0.65 : 0.35));

  const atkVal = Math.round(
    pwr *
      (tier === 'boss'
        ? 11.0
        : tier === 'late_boss'
          ? 9.2
          : tier === 'mid_boss'
            ? 7.8
            : tier === 'wave2'
              ? 6.8
              : 5.8)
  );
  const aoeVal = Math.round(
    pwr *
      (tier === 'boss'
        ? 6.8
        : tier === 'late_boss'
          ? 5.6
          : tier === 'mid_boss'
            ? 4.8
            : 4.2)
  );
  const defVal = Math.round(
    pwr *
      (tier === 'boss'
        ? 15.0
        : tier === 'late_boss'
          ? 12.0
          : tier === 'mid_boss'
            ? 10.0
            : 7.0)
  );
  const debVal = Math.round(pwr * (isAnyBoss ? 5.8 : 4.8));

  const seed =
    card.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) + Math.round(pwr);
  const archetype = seed % 4;
  const bossBuffPct = tier === 'boss' ? 45 : tier === 'late_boss' ? 38 : 30;
  const bossPiercePct = tier === 'boss' ? 0.65 : tier === 'late_boss' ? 0.55 : 0.45;

  const intentPattern = isAnyBoss
    ? [
        {
          kind: 'attack' as const,
          label: `Crusher ${card.name.split(' ')[0]}`,
          value: atkVal,
          formula: `${Math.round(atkVal * 0.75)} + 2d8 * ${Math.max(40, Math.round(atkVal * 0.04))}`,
          pierceFrontRow: row === 'back',
          pierceShieldPct: bossPiercePct,
        },
        {
          kind: 'buff' as const,
          label: `Enrage (+${bossBuffPct}% ATK)`,
          value: Math.round(defVal * 0.7),
          buffDamagePct: bossBuffPct,
        },
        {
          kind: 'aoe_attack' as const,
          label: `${el.title} AoE`,
          value: aoeVal,
          formula: `${Math.round(aoeVal * 0.75)} + 1d10 * ${Math.max(30, Math.round(aoeVal * 0.05))}`,
          pierceShieldPct: 0.35,
        },
        {
          kind: 'debuff' as const,
          label: `Curse of ${card.name.split(' ')[0]}`,
          value: debVal,
          formula: `${Math.round(debVal * 0.75)} + 1d6 * ${Math.max(25, Math.round(debVal * 0.05))}`,
          pierceFrontRow: true,
          pierceShieldPct: 0.4,
          statusKind: archetype % 2 === 0 ? ('vulnerable' as const) : el.status,
          statusDuration: 2,
        },
      ]
    : row === 'back'
      ? archetype % 2 === 0
        ? [
            {
              kind: 'attack' as const,
              label: 'Piercing Shot',
              value: atkVal,
              formula: `${Math.round(atkVal * 0.75)} + 1d8 * ${Math.max(25, Math.round(atkVal * 0.05))}`,
              pierceFrontRow: true,
              pierceShieldPct: 0.5,
            },
            {
              kind: 'debuff' as const,
              label: `${el.title}`,
              value: debVal,
              formula: `${Math.round(debVal * 0.7)} + 1d6 * ${Math.max(25, Math.round(debVal * 0.06))}`,
              pierceFrontRow: true,
              pierceShieldPct: 0.35,
              statusKind: archetype === 0 ? ('vulnerable' as const) : el.status,
              statusDuration: 2,
            },
          ]
        : [
            {
              kind: 'buff' as const,
              label: 'War Drums (+35%)',
              value: Math.round(defVal * 0.6),
              buffDamagePct: 35,
            },
            {
              kind: 'aoe_attack' as const,
              label: `${el.title} Rain`,
              value: aoeVal,
              formula: `${Math.round(aoeVal * 0.72)} + 1d8 * ${Math.max(25, Math.round(aoeVal * 0.05))}`,
              pierceShieldPct: 0.3,
            },
          ]
      : archetype === 0
        ? [
            {
              kind: 'attack' as const,
              label: 'Shield Breaker',
              value: atkVal,
              formula: `${Math.round(atkVal * 0.78)} + 1d8 * ${Math.max(25, Math.round(atkVal * 0.05))}`,
              pierceShieldPct: 0.55,
            },
            {
              kind: 'buff' as const,
              label: 'Frenzy (+35% ATK)',
              value: Math.round(defVal * 0.5),
              buffDamagePct: 35,
            },
          ]
        : archetype === 1
          ? [
              {
                kind: 'buff' as const,
                label: 'Battle Cry (+35%)',
                value: Math.round(defVal * 0.65),
                buffDamagePct: 35,
              },
              {
                kind: 'aoe_attack' as const,
                label: 'Line Cleave',
                value: aoeVal,
                formula: `${Math.round(aoeVal * 0.72)} + 1d8 * ${Math.max(25, Math.round(aoeVal * 0.05))}`,
                pierceShieldPct: 0.3,
              },
            ]
          : archetype === 2
            ? [
                {
                  kind: 'attack' as const,
                  label: 'Frontline Strike',
                  value: atkVal,
                  formula: `${Math.round(atkVal * 0.75)} + 1d8 * ${Math.max(25, Math.round(atkVal * 0.05))}`,
                  pierceShieldPct: 0.4,
                },
                {
                  kind: 'defend' as const,
                  label: 'Defensive Stance',
                  value: defVal,
                },
              ]
            : [
                {
                  kind: 'debuff' as const,
                  label: 'Armor Shatter',
                  value: debVal,
                  formula: `${Math.round(debVal * 0.75)} + 1d6 * ${Math.max(25, Math.round(debVal * 0.05))}`,
                  pierceFrontRow: true,
                  pierceShieldPct: 0.45,
                  statusKind: 'vulnerable' as const,
                  statusDuration: 2,
                },
                {
                  kind: 'attack' as const,
                  label: 'Brutal Thrust',
                  value: Math.round(atkVal * 1.12),
                  formula: `${Math.round(atkVal * 0.85)} + 1d8 * ${Math.max(25, Math.round(atkVal * 0.05))}`,
                  pierceShieldPct: 0.45,
                },
              ];

  return {
    id: `en_${card.id}_${tier}`,
    cardId: card.id,
    name: card.name,
    title:
      tier === 'boss'
        ? 'FINAL BOSS · MYTHIC'
        : tier === 'late_boss'
          ? 'LATE-BOSS · LEGENDARY'
          : tier === 'mid_boss'
            ? 'MID-BOSS · EPIC'
            : card.rarity
              ? card.rarity.toUpperCase()
              : 'UNIT',
    rarity: card.rarity,
    element: card.element,
    row,
    maxHp,
    armor,
    artUrl: card.artImageUrl,
    isBoss: isAnyBoss,
    intentPattern,
    description: card.description,
  };
}

function buildFactionExpedition(faction: FactionDefinition): ChampionEncounter | null {
  const units = faction.cards.filter(
    (c) => c.type === 'unit' && !isBossOnlyVaultCard(c)
  );
  if (units.length < 2) return null;

  const byPowerAsc = [...units].sort(
    (a, b) => clampVaultPower(a.power) - clampVaultPower(b.power)
  );
  const byPowerDesc = [...byPowerAsc].reverse();

  const usedIds = new Set<string>();

  // 3-Tier Faction Boss Hierarchy: Final (Mythic) -> Late (Legendary) -> Mid (Epic)
  const finalBossCard =
    byPowerDesc.find((c) => c.rarity === 'mythic') ?? byPowerDesc[0];
  usedIds.add(finalBossCard.id);

  const lateBossCard =
    byPowerDesc.find((c) => c.id !== finalBossCard.id && c.rarity === 'legendary') ??
    byPowerDesc.find((c) => c.id !== finalBossCard.id) ??
    finalBossCard;

  const midBossCard =
    byPowerDesc.find(
      (c) =>
        c.id !== finalBossCard.id &&
        c.id !== lateBossCard.id &&
        c.rarity === 'epic'
    ) ??
    byPowerDesc.find(
      (c) => c.id !== finalBossCard.id && c.id !== lateBossCard.id
    ) ??
    lateBossCard;

  const bossCard = finalBossCard;
  const midBossTemplate = toEnemyTemplateFromCard(midBossCard, 'mid_boss', 'front');
  const lateBossTemplate = toEnemyTemplateFromCard(lateBossCard, 'late_boss', 'front');
  const finalBossTemplate = toEnemyTemplateFromCard(finalBossCard, 'boss', 'front');

  // Wave 1: 2-3 Common / Rare (fallback to lowest power units)
  const w1Pool = byPowerAsc.filter(
    (c) => !usedIds.has(c.id) && (c.rarity === 'common' || c.rarity === 'rare')
  );
  const wave1Cards = (
    w1Pool.length >= 2
      ? w1Pool.slice(0, 3)
      : byPowerAsc.filter((c) => !usedIds.has(c.id)).slice(0, 2)
  );
  wave1Cards.forEach((c) => usedIds.add(c.id));

  // Wave 2: 2-3 Epic / Legendary
  const w2Pool = byPowerAsc.filter(
    (c) => !usedIds.has(c.id) && (c.rarity === 'epic' || c.rarity === 'legendary')
  );
  const wave2Cards = (
    w2Pool.length >= 2
      ? w2Pool.slice(-3)
      : byPowerAsc.filter((c) => !usedIds.has(c.id)).slice(0, 2)
  );
  wave2Cards.forEach((c) => usedIds.add(c.id));

  // Wave 3 Escorts: 1-2 remaining strong units (Legendary/Epic/Mythic)
  const escortCards = byPowerDesc
    .filter((c) => !usedIds.has(c.id))
    .slice(0, 2);

  const waves: ChampionEncounterWave[] = [];
  if (wave1Cards.length > 0) {
    waves.push({
      waveNumber: waves.length + 1,
      name: 'Wave I · Vanguard (Common & Rare)',
      enemies: wave1Cards.map((c, idx) =>
        toEnemyTemplateFromCard(
          c,
          'wave1',
          idx === 0 ? 'front' : c.row === 'back' ? 'back' : 'front'
        )
      ),
    });
  }
  if (wave2Cards.length > 0) {
    waves.push({
      waveNumber: waves.length + 1,
      name: 'Wave II · Elite Line (Epic & Legendary)',
      enemies: wave2Cards.map((c, idx) =>
        toEnemyTemplateFromCard(
          c,
          'wave2',
          idx === 0 ? 'front' : c.row === 'back' ? 'back' : 'front'
        )
      ),
    });
  }

  const wave3Enemies: ChampionEnemyTemplate[] = [
    finalBossTemplate,
    ...escortCards.map((c) =>
      toEnemyTemplateFromCard(c, 'escort', c.row === 'front' ? 'front' : 'back')
    ),
  ];
  waves.push({
    waveNumber: waves.length + 1,
    name: `Final Wave · ${bossCard.name}`,
    enemies: wave3Enemies,
  });

  const topPower = clampVaultPower(bossCard.power);
  const difficulty: ChampionEncounter['difficulty'] =
    topPower >= 540 || faction.edition === 'issue_1' ? 'hard' : 'normal';

  return {
    id: `enc_faction_${faction.id}`,
    name: `${faction.authorName} Expedition`,
    difficulty,
    description: `Hadapi pasukan ${faction.authorName}: Mid-Boss ${midBossCard.name} (Epic) → Late-Boss ${lateBossCard.name} (Legendary) → Final Boss ${bossCard.name} (Mythic).`,
    factionId: faction.id,
    category: 'faction',
    emblemUrl: faction.emblemImageUrl,
    battleBgUrl: faction.bannerImageUrl || '',
    isAutoGenerated: true,
    waves,
    midBossTemplate,
    lateBossTemplate,
    finalBossTemplate,
    expeditionConfig: {
      ...DEFAULT_EXPEDITION_CONFIG,
      totalStages: 22,
      midBossStage: 11,
      lateBossStage: 17,
    },
  };
}

function buildSpecialBossRaids(factions: FactionDefinition[]): ChampionEncounter[] {
  const raids: ChampionEncounter[] = [];

  for (const faction of factions) {
    for (const card of faction.cards) {
      if (!isBossOnlyVaultCard(card)) continue;
      const normName = card.name.trim().toLowerCase();
      const isNull =
        card.id === 'card_the_null' ||
        normName === 'the null' ||
        card.effect === 'nullify_eternal_loop';
      const isNoGod =
        card.id === 'card_1795711636775' || normName === 'there is no god';
      if (!isNull && !isNoGod) continue;

      const guardians = faction.cards
        .filter(
          (c) =>
            c.type === 'unit' &&
            !isBossOnlyVaultCard(c) &&
            (c.rarity === 'mythic' || c.rarity === 'legendary')
        )
        .slice(0, 3);

      const wave1: ChampionEncounterWave = {
        waveNumber: 1,
        name: isNull
          ? 'Wave I · Cosmic Void Guardians'
          : 'Wave I · Eternal Unity Wardens',
        enemies:
          guardians.length > 0
            ? guardians.map((g, i) =>
                toEnemyTemplateFromCard(g, 'escort', i === 0 ? 'front' : g.row === 'back' ? 'back' : 'front')
              )
            : [
                {
                  id: `guard_${card.id}`,
                  name: 'Herald of the Void',
                  row: 'front',
                  maxHp: 24_000,
                  armor: 450,
                  intentPattern: [
                    { kind: 'attack', label: 'Void Smash', value: 2400, formula: '1800 + 2d10 * 60' },
                  ],
                },
              ],
      };

      const bossEnemy: ChampionEnemyTemplate = isNull
        ? {
            id: `boss_${card.id}`,
            cardId: card.id,
            name: card.name,
            title: 'RAID BOSS · ANOMALY ∞',
            rarity: 'mythic',
            element: card.element,
            row: 'front',
            maxHp: 125_000,
            armor: 850,
            artUrl: card.artImageUrl,
            isBoss: true,
            description: card.description,
            intentPattern: [
              {
                kind: 'aoe_attack',
                label: 'Absolute Void',
                value: 3200,
                formula: '2000 + 2d10 * 120',
              },
              {
                kind: 'debuff',
                label: 'Nullify Eternal Loop',
                value: 4200,
                formula: '3000 + 2d8 * 100',
                pierceFrontRow: true,
                statusKind: 'cursed',
                statusDuration: 3,
              },
              {
                kind: 'defend',
                label: 'Veil of Nothingness',
                value: 8500,
              },
              {
                kind: 'attack',
                label: 'Existence Erasure',
                value: 5600,
                formula: '4200 + 2d10 * 140',
                pierceFrontRow: true,
              },
            ],
          }
        : {
            id: `boss_${card.id}`,
            cardId: card.id,
            name: card.name,
            title: 'RAID BOSS · ABSOLUTE JUDGEMENT',
            rarity: 'mythic',
            element: card.element,
            row: 'front',
            maxHp: 140_000,
            armor: 950,
            artUrl: card.artImageUrl,
            isBoss: true,
            description: card.description,
            intentPattern: [
              {
                kind: 'aoe_attack',
                label: 'Line Erasure',
                value: 3600,
                formula: '2400 + 2d10 * 120',
              },
              {
                kind: 'attack',
                label: 'Decree of Oblivion',
                value: 6000,
                formula: '4600 + 2d10 * 140',
                pierceFrontRow: true,
              },
              {
                kind: 'defend',
                label: 'Unity Shield',
                value: 9500,
              },
              {
                kind: 'debuff',
                label: 'Faith Shatter',
                value: 3800,
                formula: '2600 + 2d8 * 120',
                pierceFrontRow: true,
                statusKind: 'vulnerable',
                statusDuration: 2,
              },
            ],
          };

      const raidUnitsDesc = faction.cards
        .filter((c) => c.type === 'unit' && !isBossOnlyVaultCard(c))
        .sort((a, b) => clampVaultPower(b.power) - clampVaultPower(a.power));
      const raidLateCard =
        raidUnitsDesc.find((c) => c.rarity === 'legendary') ?? raidUnitsDesc[0];
      const raidMidCard =
        raidUnitsDesc.find((c) => c.id !== raidLateCard?.id && c.rarity === 'epic') ??
        raidUnitsDesc.find((c) => c.id !== raidLateCard?.id) ??
        raidLateCard;

      raids.push({
        id: isNull ? 'enc_boss_the_null' : 'enc_boss_there_is_no_god',
        name: `Raid Boss: ${card.name}`,
        difficulty: 'nightmare',
        category: 'raid_boss',
        factionId: faction.id,
        emblemUrl: faction.emblemImageUrl,
        battleBgUrl: faction.bannerImageUrl || '',
        isAutoGenerated: true,
        description: isNull
          ? 'Boss Eksklusif (Tidak dapat dimainkan): Anomali kosmik dari luar logika. Hanya party terkuat yang sanggup menembus HP raksasanya.'
          : 'Boss Eksklusif (Tidak dapat dimainkan): Entitas penghancur barisan dari Unity dengan serangan penghapusan massal.',
        waves: [
          wave1,
          {
            waveNumber: 2,
            name: `Final Wave · ${card.name}`,
            enemies: [bossEnemy],
          },
        ],
        ...(raidMidCard
          ? { midBossTemplate: toEnemyTemplateFromCard(raidMidCard, 'mid_boss', 'front') }
          : {}),
        ...(raidLateCard
          ? { lateBossTemplate: toEnemyTemplateFromCard(raidLateCard, 'late_boss', 'front') }
          : {}),
        finalBossTemplate: bossEnemy,
        expeditionConfig: {
          ...DEFAULT_EXPEDITION_CONFIG,
          totalStages: 20,
          midBossStage: 10,
          lateBossStage: 15,
          eliteChancePct: 28,
        },
      });
    }
  }

  return raids;
}

export function buildEncountersFromFactions(
  factions: FactionDefinition[],
  config?: ChampionsConfig
): ChampionEncounter[] {
  const autoFactions: ChampionEncounter[] = [];
  for (const faction of factions) {
    const enc = buildFactionExpedition(faction);
    if (enc) autoFactions.push(enc);
  }
  const specialBosses = buildSpecialBossRaids(factions);
  const baseList = [...autoFactions, ...specialBosses];

  const adminList = config?.encounters ?? [];
  const adminMap = new Map<string, ChampionEncounter>();
  for (const enc of adminList) {
    adminMap.set(enc.id, enc);
  }

  const merged = baseList.map((enc) => adminMap.get(enc.id) ?? enc);
  const existingIds = new Set(merged.map((e) => e.id));
  for (const customEnc of adminList) {
    if (!existingIds.has(customEnc.id)) {
      merged.push(customEnc);
    }
  }
  return merged;
}

function validateSkillCardFormulas(
  card: ChampionSkillCard,
  contextLabel: string,
  errors: string[]
): void {
  if (!card.name.trim()) {
    errors.push(`${contextLabel}: nama kartu wajib diisi.`);
  }
  if (!Number.isFinite(card.energyCost) || card.energyCost < 0 || card.energyCost > 10) {
    errors.push(`${contextLabel} (${card.name}): biaya energy harus antara 0–10.`);
  }
  for (const [label, formula] of [
    ['damageFormula', card.damageFormula],
    ['magicDamageFormula', card.magicDamageFormula],
    ['blockFormula', card.blockFormula],
    ['healFormula', card.healFormula],
  ] as const) {
    if (formula && formula.trim()) {
      const check = validateFormula(formula);
      if (!check.valid) {
        errors.push(`${contextLabel} (${card.name}) ${label}: ${check.error}`);
      }
    }
  }
}

export function validateChampionsConfig(config: ChampionsConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  for (const [cardId, ov] of Object.entries(config.championOverrides ?? {})) {
    if (ov.maxHp !== undefined && ov.maxHp < 10) {
      errors.push(`Champion ${cardId}: Max HP minimal 10.`);
    }
    if (ov.maxEnergy !== undefined && (ov.maxEnergy < 1 || ov.maxEnergy > 8)) {
      errors.push(`Champion ${cardId}: Max Energy harus 1–8.`);
    }
    if (Array.isArray(ov.skillCards)) {
      for (const sc of ov.skillCards) {
        validateSkillCardFormulas(sc, `Champion ${cardId}`, errors);
      }
    }
  }

  for (const cc of config.customCards ?? []) {
    validateSkillCardFormulas(cc, 'Kartu Kustom', errors);
  }

  for (const enc of config.encounters ?? []) {
    if (!enc.name.trim()) {
      errors.push(`Encounter ${enc.id}: nama wajib diisi.`);
    }
    if (!Array.isArray(enc.waves) || enc.waves.length === 0) {
      errors.push(`Encounter "${enc.name || enc.id}" wajib memiliki minimal 1 wave.`);
      continue;
    }
    for (const wave of enc.waves) {
      if (!Array.isArray(wave.enemies) || wave.enemies.length === 0) {
        errors.push(
          `Encounter "${enc.name}" Wave ${wave.waveNumber}: wajib memiliki minimal 1 musuh.`
        );
        continue;
      }
      for (const enemy of wave.enemies) {
        if (!enemy.name.trim()) {
          errors.push(
            `Encounter "${enc.name}" Wave ${wave.waveNumber}: nama musuh wajib diisi.`
          );
        }
        if (enemy.maxHp < 5) {
          errors.push(`Musuh "${enemy.name}": Max HP minimal 5.`);
        }
        for (const intent of enemy.intentPattern ?? []) {
          if (intent.formula && intent.formula.trim()) {
            const check = validateFormula(intent.formula);
            if (!check.valid) {
              errors.push(`Musuh "${enemy.name}" intent "${intent.label}": ${check.error}`);
            }
          }
        }
      }
    }
    if (enc.expeditionConfig) {
      const ec: ChampionExpeditionConfig = enc.expeditionConfig;
      if (!Number.isFinite(ec.totalStages) || ec.totalStages < 5 || ec.totalStages > 30) {
        errors.push(`Encounter "${enc.name}": jumlah stage ekspedisi harus 5–30.`);
      }
      if (!Number.isFinite(ec.drawPerTurn) || ec.drawPerTurn < 1 || ec.drawPerTurn > 5) {
        errors.push(`Encounter "${enc.name}": jumlah draw per giliran harus 1–5.`);
      }
      if (!Number.isFinite(ec.initialHandSize) || ec.initialHandSize < 3 || ec.initialHandSize > 8) {
        errors.push(`Encounter "${enc.name}": jumlah kartu awal harus 3–8.`);
      }
      if (!Number.isFinite(ec.maxHandSize) || ec.maxHandSize < 5 || ec.maxHandSize > 12) {
        errors.push(`Encounter "${enc.name}": batas kartu tangan harus 5–12.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export const buildEnemyTemplateFromVaultCard = toEnemyTemplateFromCard;

export const DEFAULT_BATTLE_ARENAS: BattleArenaConfig[] = [
  {
    id: 'arena_gothic_cathedral',
    name: 'Gothic Cathedral (Default)',
    horizonPct: 46,
    floorTiltDeg: 58,
    skyTopColor: '#0A0708',
    skyBottomColor: '#241415',
    floorPrimaryColor: '#191313',
    floorGridColor: '#C9A66B',
    horizonGlowColor: '#B45309',
    atmosphere: 'embers',
    floorPattern: 'runic_circle',
    vignetteOpacity: 0.65,
  },
  {
    id: 'arena_lovecraft_abyss',
    name: "R'lyeh Sunken Sanctum",
    horizonPct: 44,
    floorTiltDeg: 60,
    skyTopColor: '#040A0B',
    skyBottomColor: '#0D2426',
    floorPrimaryColor: '#0C1718',
    floorGridColor: '#2DD4BF',
    horizonGlowColor: '#0F766E',
    atmosphere: 'mist',
    floorPattern: 'stone_grid',
    vignetteOpacity: 0.72,
  },
  {
    id: 'arena_frost_citadel',
    name: 'Glacial Bastion',
    horizonPct: 45,
    floorTiltDeg: 57,
    skyTopColor: '#060E18',
    skyBottomColor: '#162D47',
    floorPrimaryColor: '#101C29',
    floorGridColor: '#7DD3FC',
    horizonGlowColor: '#38BDF8',
    atmosphere: 'snow',
    floorPattern: 'stone_grid',
    vignetteOpacity: 0.58,
  },
  {
    id: 'arena_cosmic_void',
    name: 'Astral Observatory',
    horizonPct: 47,
    floorTiltDeg: 59,
    skyTopColor: '#070512',
    skyBottomColor: '#1F143B',
    floorPrimaryColor: '#120D24',
    floorGridColor: '#C084FC',
    horizonGlowColor: '#7C3AED',
    atmosphere: 'void_motes',
    floorPattern: 'hex_tiles',
    vignetteOpacity: 0.68,
  },
  {
    id: 'arena_crimson_eclipse',
    name: 'Bloodmoon Coliseum',
    horizonPct: 46,
    floorTiltDeg: 58,
    skyTopColor: '#0F0507',
    skyBottomColor: '#380E14',
    floorPrimaryColor: '#1C0D0E',
    floorGridColor: '#F43F5E',
    horizonGlowColor: '#E11D48',
    atmosphere: 'embers',
    floorPattern: 'runic_circle',
    vignetteOpacity: 0.7,
  },
];

export function resolveBattleArenaForEncounter(
  config: ChampionsConfig,
  encounter?: { battleArenaId?: string; battleBgUrl?: string; name?: string; factionId?: string },
  biome?: string
): BattleArenaConfig {
  const customList = Array.isArray(config.battleArenas) ? config.battleArenas : [];
  const allArenas = [...customList, ...DEFAULT_BATTLE_ARENAS];
  const findById = (id?: string) => (id ? allArenas.find((a) => a.id === id) : undefined);

  let chosen =
    findById(encounter?.battleArenaId) ??
    findById(config.defaultBattleArenaId);

  if (!chosen) {
    const hint = `${biome ?? ''} ${encounter?.name ?? ''} ${encounter?.factionId ?? ''}`.toLowerCase();
    if (hint.includes('lovecraft') || hint.includes('abyss') || hint.includes('cthulhu') || hint.includes('rlyeh')) {
      chosen = findById('arena_lovecraft_abyss');
    } else if (hint.includes('frost') || hint.includes('ice') || hint.includes('winter') || hint.includes('nord')) {
      chosen = findById('arena_frost_citadel');
    } else if (hint.includes('cosmic') || hint.includes('astral') || hint.includes('star') || hint.includes('qu')) {
      chosen = findById('arena_cosmic_void');
    } else if (hint.includes('crimson') || hint.includes('blood') || hint.includes('eclipse') || hint.includes('vampire')) {
      chosen = findById('arena_crimson_eclipse');
    } else {
      chosen = DEFAULT_BATTLE_ARENAS[0];
    }
  }

  const base = structuredClone(chosen ?? DEFAULT_BATTLE_ARENAS[0]);
  if (!base.backdropUrl && (encounter?.battleBgUrl || config.defaultBattleBgUrl)) {
    base.backdropUrl = encounter?.battleBgUrl || config.defaultBattleBgUrl;
  }
  return base;
}

export const DEFAULT_CHAMPIONS_CONFIG: ChampionsConfig = {
  version: '2.0.0',
  updatedAt: Date.now(),
  defaultBattleBgUrl: '',
  defaultBattleArenaId: '',
  battleArenas: [],
  defaultCategoryArtUrls: {},
  championOverrides: {},
  customCards: [],
  encounters: [],
};
