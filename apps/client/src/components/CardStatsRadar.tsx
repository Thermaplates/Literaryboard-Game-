import { useMemo } from 'react';
import type { CardDefinition, FactionDefinition } from '@aetherboard/shared';

interface CardStatsRadarProps {
  factions: FactionDefinition[];
  cardId?: string;
  factionId?: string;
  compact?: boolean;
  showRawStats?: boolean;
  showHeader?: boolean;
}

export interface CardStatValues {
  attack: number;
  defense: number;
  control: number;
  utility: number;
  synergy: number;
  tempo: number;
  flexibility: number;
  consistency: number;
}

export const CARD_STAT_AXES: Array<{
  key: keyof CardStatValues;
  label: string;
  color: string;
}> = [
  { key: 'attack', label: 'Serangan', color: '#D4A351' },
  { key: 'defense', label: 'Pertahanan', color: '#C084FC' },
  { key: 'control', label: 'Kontrol', color: '#F87171' },
  { key: 'utility', label: 'Utilitas', color: '#38BDF8' },
  { key: 'synergy', label: 'Sinergi', color: '#34D399' },
  { key: 'tempo', label: 'Tempo', color: '#FB923C' },
  { key: 'flexibility', label: 'Fleksibilitas', color: '#A78BFA' },
  { key: 'consistency', label: 'Konsistensi', color: '#F472B6' },
];

const STAT_DESCRIPTIONS: Record<keyof CardStatValues, string> = {
  attack: 'Power dasar dan efek yang memberi damage atau mengeksekusi lawan.',
  defense: 'Armor, Shield, ketahanan khusus, dan efek perlindungan.',
  control: 'Efek untuk mengunci, melemahkan, memindahkan, atau menyingkirkan lawan.',
  utility: 'Efek draw, summon, cleanse, cloning, atau sumber daya.',
  synergy: 'Buff dan efek yang meningkat karena sekutu, baris, elemen, atau tag.',
  tempo: 'Dampak langsung dari efek kartu, Order, dan Deathwish.',
  flexibility: 'Kebebasan penempatan, pilihan target, dan jumlah skill.',
  consistency: 'Keandalan aktivasi setelah memperhitungkan syarat dan batas penggunaan.',
};

const CONTROL_EFFECTS: ReadonlySet<CardDefinition['effect']> = new Set([
  'damage_enemy_top',
  'damage_choose',
  'move_enemy_row',
  'lock_unit',
  'scorch_highest',
  'execute_choose',
  'damage_row_all',
  'drain_choose',
  'engine_damage',
  'mark_bounty',
  'swap_power_choose',
  'steal_buff_choose',
  'banish_choose',
  'steal_hand_card',
  'seize_unit_choose',
  'curse_transform',
  'consume_ally_choose',
  'devour_hand_choose',
  'cosmic_nova',
  'cosmic_ascend',
  'destroy_enemy_row',
  'cleaner_row_execute',
  'nullify_eternal_loop',
  'weather_frost',
  'weather_corrosion',
  'weather_eclipse',
  'weather_bloodmoon',
  'weather_storm',
]);

const UTILITY_EFFECTS: ReadonlySet<CardDefinition['effect']> = new Set([
  'spy_draw',
  'purify_row',
  'stabilize_row',
  'summon_graveyard',
  'summon_any_graveyard',
  'summon_deck',
  'summon_faction_card',
  'clone_self',
  'grant_tp_row',
  'swap_power_choose',
  'steal_buff_choose',
  'consume_ally_choose',
  'cosmic_ascend',
  'nullify_eternal_loop',
  'weather_clear',
  'weather_rally',
]);

const SYNERGY_EFFECTS: ReadonlySet<CardDefinition['effect']> = new Set([
  'buff_row_all',
  'buff_row_top',
  'engine_neighbor',
  'shield_row_all',
  'boost_per_element',
  'boost_per_tag',
  'mark_bounty',
  'summon_graveyard',
  'summon_any_graveyard',
  'summon_faction_card',
  'clone_self',
  'grant_tp_row',
  'berserk_self',
  'weather_rally',
]);

const ATTACK_EFFECTS: ReadonlySet<CardDefinition['effect']> = new Set([
  'damage_enemy_top',
  'damage_choose',
  'scorch_highest',
  'execute_choose',
  'damage_row_all',
  'drain_choose',
  'engine_damage',
  'berserk_self',
  'cosmic_nova',
  'cosmic_ascend',
  'destroy_enemy_row',
  'cleaner_row_execute',
  'weather_frost',
  'weather_corrosion',
  'weather_eclipse',
  'weather_bloodmoon',
  'weather_storm',
]);

const IMMEDIATE_EFFECTS: ReadonlySet<CardDefinition['effect']> = new Set([
  'buff_row_all',
  'buff_row_top',
  'damage_enemy_top',
  'damage_choose',
  'move_enemy_row',
  'spy_draw',
  'lock_unit',
  'purify_row',
  'scorch_highest',
  'execute_choose',
  'shield_row_all',
  'damage_row_all',
  'drain_choose',
  'stabilize_row',
  'summon_graveyard',
  'summon_any_graveyard',
  'summon_deck',
  'summon_faction_card',
  'clone_self',
  'grant_tp_row',
  'swap_power_choose',
  'steal_buff_choose',
  'berserk_self',
  'banish_choose',
  'steal_hand_card',
  'seize_unit_choose',
  'curse_transform',
  'consume_ally_choose',
  'devour_hand_choose',
  'cosmic_nova',
  'cosmic_ascend',
  'destroy_enemy_row',
  'cleaner_row_execute',
  'nullify_eternal_loop',
  'weather_frost',
  'weather_rally',
  'weather_corrosion',
  'weather_eclipse',
  'weather_bloodmoon',
  'weather_storm',
  'weather_clear',
]);

const CONDITIONAL_EFFECTS: ReadonlySet<CardDefinition['effect']> = new Set([
  'engine_neighbor',
  'boost_per_element',
  'boost_per_tag',
  'mark_bounty',
]);

function getReferenceValue(values: number[]): number {
  const sorted = values
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((left, right) => left - right);
  if (!sorted.length) return 1;
  return sorted[Math.floor((sorted.length - 1) * 0.9)] || 1;
}

function getScaledScore(value: number, reference: number): number {
  return Math.max(0, Math.min(5, (Math.max(0, value) / Math.max(1, reference)) * 5));
}

function getEffectScore(active: boolean, value: number, maxEffect: number): number {
  if (!active) return 0;
  const magnitude = Math.sqrt(
    Math.min(1, Math.max(0, value) / Math.max(1, maxEffect))
  );
  return 2 + magnitude * 3;
}

function hasOrderEffect(card: CardDefinition, effect: NonNullable<CardDefinition['orderEffect']>): boolean {
  return card.orderEffect === effect;
}

function hasDeathwishEffect(
  card: CardDefinition,
  effect: NonNullable<CardDefinition['deathwishEffect']>
): boolean {
  return card.deathwishEffect === effect;
}

function getDefenseScore(card: CardDefinition, maxArmor: number): number {
  const armor = getScaledScore(card.armor ?? 0, maxArmor) * 0.55;
  const traits =
    Number(Boolean(card.shield)) * 1.2 +
    Number(Boolean(card.resilient)) * 0.7 +
    Number(Boolean(card.immune)) * 0.8 +
    Number(Boolean(card.overloadImmune)) * 0.4 +
    Number(Boolean(card.taunt)) * 0.4;
  const defensiveEffect =
    Number(card.effect === 'shield_row_all' || card.effect === 'stabilize_row') * 1.4 +
    Number(hasOrderEffect(card, 'armor_self')) * 1.2;
  return Math.min(5, armor + traits + defensiveEffect);
}

export function getCardStatValues(
  card: CardDefinition,
  cards: CardDefinition[]
): CardStatValues {
  const maxPower = getReferenceValue(
    cards.filter((item) => !item.infinitePower).map((item) => item.power)
  );
  const maxEffect = getReferenceValue(cards.map((item) => item.effectValue ?? 0));
  const maxArmor = getReferenceValue(cards.map((item) => item.armor ?? 0));
  const powerScore = card.infinitePower ? 5 : getScaledScore(card.power, maxPower);
  const attackSkillScore =
    Number(hasOrderEffect(card, 'damage_enemy')) * 1.2 +
    Number(hasDeathwishEffect(card, 'damage_enemy_top')) * 1.2;
  const controlSkillScore =
    Number(hasOrderEffect(card, 'damage_enemy')) * 0.9 +
    Number(hasDeathwishEffect(card, 'damage_enemy_top')) * 1.1;
  const utilitySkillScore =
    Number(hasOrderEffect(card, 'grant_tp_ally') || hasOrderEffect(card, 'clone_self')) * 1.2 +
    Number(hasDeathwishEffect(card, 'draw_card') || hasDeathwishEffect(card, 'summon_graveyard')) * 1.2;
  const synergySkillScore =
    Number(hasOrderEffect(card, 'buff_ally') || hasOrderEffect(card, 'grant_tp_ally')) * 1.1 +
    Number(hasDeathwishEffect(card, 'buff_neighbors') || hasDeathwishEffect(card, 'grant_tp_neighbors')) * 1.1;

  const attackEffectScore = getEffectScore(
    ATTACK_EFFECTS.has(card.effect),
    card.effectValue ?? 0,
    maxEffect
  );
  const controlEffectScore = getEffectScore(
    CONTROL_EFFECTS.has(card.effect),
    card.effectValue ?? 0,
    maxEffect
  );
  const utilityEffectScore = getEffectScore(
    UTILITY_EFFECTS.has(card.effect),
    card.effectValue ?? 0,
    maxEffect
  );
  const synergyEffectScore = getEffectScore(
    SYNERGY_EFFECTS.has(card.effect),
    card.effectValue ?? 0,
    maxEffect
  );
  const tempoEffectScore = getEffectScore(
    IMMEDIATE_EFFECTS.has(card.effect),
    card.effectValue ?? 0,
    maxEffect
  );

  const hasFlexibleTarget =
    card.effect.endsWith('_choose') ||
    card.effect === 'swap_power_choose' ||
    card.effect === 'steal_buff_choose';
  const consistencyPenalty =
    Number(CONDITIONAL_EFFECTS.has(card.effect)) * 1.5 +
    Number(Boolean(card.oncePerMatch)) * 1 +
    Number(typeof card.maxUsesPerMatch === 'number' && card.maxUsesPerMatch <= 2) * 0.5 +
    Number(Boolean(card.orderEffect && card.orderEffect !== 'none')) * 0.25 +
    Number(Boolean(card.deathwishEffect && card.deathwishEffect !== 'none')) * 0.25;

  return {
    attack: Math.min(
      5,
      powerScore * 0.72 + attackEffectScore * 0.45 + attackSkillScore
    ),
    defense: getDefenseScore(card, maxArmor),
    control: Math.min(5, controlEffectScore + controlSkillScore),
    utility: Math.min(5, utilityEffectScore + utilitySkillScore),
    synergy: Math.min(
      5,
      synergyEffectScore +
        synergySkillScore +
        Math.min(1, (card.tags?.length ?? 0) * 0.25)
    ),
    tempo: Math.min(
      5,
      tempoEffectScore +
        Number(Boolean(card.orderEffect && card.orderEffect !== 'none')) * 0.8 +
        Number(Boolean(card.deathwishEffect && card.deathwishEffect !== 'none')) * 0.5 +
        (card.effect === 'none' ? powerScore * 0.35 : 0)
    ),
    flexibility: Math.min(
      5,
      (card.row === 'any' ? 2 : 1) +
        Number(hasFlexibleTarget) * 1.2 +
        Number(Boolean(card.orderEffect && card.orderEffect !== 'none')) * 0.6 +
        Number(Boolean(card.deathwishEffect && card.deathwishEffect !== 'none')) * 0.6 +
        Number(card.type === 'weather') * 0.8 +
        Math.min(0.6, (card.tags?.length ?? 0) * 0.1)
    ),
    consistency: Math.max(0, 5 - consistencyPenalty),
  };
}

export function getFactionStatValues(
  faction: FactionDefinition,
  allCards: CardDefinition[]
): CardStatValues {
  const cards = faction.cards.filter((card) => !card.ritualOnly);
  if (!cards.length) {
    return {
      attack: 0,
      defense: 0,
      control: 0,
      utility: 0,
      synergy: 0,
      tempo: 0,
      flexibility: 0,
      consistency: 0,
    };
  }

  const totals = cards.reduce(
    (result, card) => {
      const values = getCardStatValues(card, allCards);
      for (const axis of CARD_STAT_AXES) result[axis.key] += values[axis.key];
      return result;
    },
    {
      attack: 0,
      defense: 0,
      control: 0,
      utility: 0,
      synergy: 0,
      tempo: 0,
      flexibility: 0,
      consistency: 0,
    }
  );

  return {
    attack: totals.attack / cards.length,
    defense: totals.defense / cards.length,
    control: totals.control / cards.length,
    utility: totals.utility / cards.length,
    synergy: totals.synergy / cards.length,
    tempo: totals.tempo / cards.length,
    flexibility: totals.flexibility / cards.length,
    consistency: totals.consistency / cards.length,
  };
}

function getPoints(
  values: CardStatValues,
  centerX: number,
  centerY: number,
  radius: number
): string {
  return CARD_STAT_AXES.map((axis, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / CARD_STAT_AXES.length;
    const value = Math.max(0, Math.min(5, values[axis.key]));
    return `${centerX + Math.cos(angle) * radius * (value / 5)},${centerY + Math.sin(angle) * radius * (value / 5)}`;
  }).join(' ');
}

export function CardStatsRadar({
  factions,
  cardId,
  factionId,
  compact = false,
  showRawStats = true,
  showHeader = true,
}: CardStatsRadarProps) {
  const allCards = useMemo(
    () =>
      factions.flatMap((faction) =>
        faction.cards.filter((card) => !card.ritualOnly)
      ),
    [factions]
  );
  const entry = useMemo(() => {
    for (const faction of factions) {
      const card = faction.cards.find((item) => item.id === cardId);
      if (card) return { card, faction };
    }
    return undefined;
  }, [factions, cardId]);
  const faction = factions.find((item) => item.id === factionId);
  const values = entry
    ? getCardStatValues(entry.card, allCards)
    : faction
      ? getFactionStatValues(faction, allCards)
      : undefined;

  if (!values || (!entry && !faction)) return null;

  const isFaction = !entry;
  const subject = entry?.card;
  const theme = entry?.faction ?? faction;
  if (!theme) return null;
  const centerX = 240;
  const centerY = 190;
  const radius = compact ? 118 : 140;
  const displayName = isFaction
    ? faction?.universeTitle || faction?.authorName
    : subject?.name;
  const factionCards = faction?.cards.filter((card) => !card.ritualOnly) ?? [];
  const defenseCards = factionCards.filter(
    (card) =>
      (card.armor ?? 0) > 0 ||
      card.shield ||
      card.resilient ||
      card.immune ||
      card.overloadImmune ||
      card.effect === 'shield_row_all' ||
      card.effect === 'stabilize_row'
  ).length;
  const effectCards = factionCards.filter((card) => card.effect !== 'none').length;
  const averagePower = factionCards.length
    ? factionCards.reduce((sum, card) => sum + card.power, 0) / factionCards.length
    : 0;
  const maxPower = Math.max(0, ...factionCards.map((card) => card.power));
  const skillCount = subject
    ? [
        subject.effect !== 'none',
        Boolean(subject.orderEffect && subject.orderEffect !== 'none'),
        Boolean(subject.deathwishEffect && subject.deathwishEffect !== 'none'),
      ].filter(Boolean).length
    : 0;
  const rawStats = isFaction
    ? [
        { label: 'Kartu non-ritual', value: factionCards.length },
        { label: 'Rata-rata power', value: averagePower.toFixed(1) },
        { label: 'Power tertinggi', value: maxPower },
        { label: 'Kartu berefek', value: effectCards },
        { label: 'Kartu bertahan', value: defenseCards },
      ]
    : [
        { label: 'Power dasar', value: subject?.infinitePower ? '∞' : subject?.power ?? 0 },
        { label: 'Efek utama', value: subject?.effect ?? 'none' },
        { label: 'Armor / Shield', value: `${subject?.armor ?? 0}${subject?.shield ? ' / Shield' : ''}` },
        { label: 'Skill aktif', value: `${skillCount}/3` },
        { label: 'Elemen / rarity', value: `${subject?.element ?? '—'} / ${subject?.rarity ?? 'common'}` },
      ];

  return (
    <section
      className={`overflow-hidden rounded-xl border border-[#A6834B]/45 bg-gradient-to-br from-[#171514] to-[#0E1111] ${
        compact ? 'p-2.5' : 'p-3 sm:p-4'
      }`}
      aria-label={isFaction ? `Statistik faksi ${displayName}` : `Statistik kartu ${displayName}`}
    >
      {showHeader && (
        <header className="flex items-center gap-2.5 border-b border-[#A6834B]/20 pb-2">
          {(subject?.artImageUrl || theme.emblemImageUrl || theme.bannerImageUrl) ? (
            <img
              src={subject?.artImageUrl ?? theme.emblemImageUrl ?? theme.bannerImageUrl}
              alt=""
              className={`shrink-0 rounded-lg border border-[#A6834B]/50 object-cover ${
                isFaction ? 'h-10 w-10' : 'h-11 w-9'
              }`}
            />
          ) : (
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#A6834B]/50 font-gothic text-lg text-[#FDE68A]"
              style={{ backgroundColor: `${theme.themeColor}99` }}
              aria-hidden="true"
            >
              {(displayName ?? 'A').slice(0, 1)}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#D4A351]">
              {isFaction ? 'Profil statistik faksi' : 'Profil statistik kartu'}
            </p>
            <h3 className="truncate font-gothic text-base text-[#FFFDF7]">
              {displayName}
            </h3>
            <p className="truncate text-[9px] text-[#D9D9D9]/60">
              {isFaction ? `${factionCards.length} kartu · rata-rata 8 atribut` : theme.universeTitle}
            </p>
          </div>
        </header>
      )}

      <div className={`grid items-center gap-2 ${
        !showRawStats
          ? 'grid-cols-1'
          : compact
            ? 'grid-cols-1 sm:grid-cols-[1fr_1.2fr]'
            : 'grid-cols-1 md:grid-cols-[1.05fr_1fr]'
      }`}>
        <svg
          viewBox="0 0 480 380"
          role="img"
          aria-label={`Radar statistik ${displayName}: ${CARD_STAT_AXES.map((axis) => `${axis.label} ${values[axis.key].toFixed(1)} dari 5`).join(', ')}`}
          className={`mx-auto block w-full ${compact ? 'max-w-[360px]' : 'max-w-[470px]'}`}
        >
          {[1, 2, 3, 4, 5].map((level) => (
            <polygon
              key={level}
              points={getPoints(
                {
                  attack: level,
                  defense: level,
                  control: level,
                  utility: level,
                  synergy: level,
                  tempo: level,
                  flexibility: level,
                  consistency: level,
                },
                centerX,
                centerY,
                radius
              )}
              fill="none"
              stroke="#6B6257"
              strokeOpacity=".36"
              strokeWidth="1"
            />
          ))}
          {CARD_STAT_AXES.map((axis, index) => {
            const angle = -Math.PI / 2 + (Math.PI * 2 * index) / CARD_STAT_AXES.length;
            const endX = centerX + Math.cos(angle) * radius;
            const endY = centerY + Math.sin(angle) * radius;
            const labelRadius = radius + (compact ? 23 : 27);
            const labelX = centerX + Math.cos(angle) * labelRadius;
            const labelY = centerY + Math.sin(angle) * labelRadius;
            return (
              <g key={axis.key}>
                <line
                  x1={centerX}
                  y1={centerY}
                  x2={endX}
                  y2={endY}
                  stroke={axis.color}
                  strokeOpacity=".38"
                />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={axis.color}
                  fontSize={compact ? 9 : 11}
                >
                  {axis.label}
                </text>
              </g>
            );
          })}
          <polygon
            points={getPoints(values, centerX, centerY, radius)}
            fill={theme.accentColor || '#D4A351'}
            fillOpacity=".22"
            stroke={theme.accentColor || '#D4A351'}
            strokeWidth="2.5"
          />
          {CARD_STAT_AXES.map((axis, index) => {
            const angle = -Math.PI / 2 + (Math.PI * 2 * index) / CARD_STAT_AXES.length;
            const value = Math.max(0, Math.min(5, values[axis.key]));
            return (
              <circle
                key={axis.key}
                cx={centerX + Math.cos(angle) * radius * (value / 5)}
                cy={centerY + Math.sin(angle) * radius * (value / 5)}
                r="3"
                fill={axis.color}
                stroke="#100F10"
                strokeWidth="1.5"
              >
                <title>{`${axis.label}: ${value.toFixed(1)}/5. ${STAT_DESCRIPTIONS[axis.key]}`}</title>
              </circle>
            );
          })}
        </svg>

        {showRawStats && (
          <div className="space-y-2">
            <dl className="grid grid-cols-2 gap-1.5">
              {CARD_STAT_AXES.map((axis) => (
                <div
                  key={axis.key}
                  title={STAT_DESCRIPTIONS[axis.key]}
                  className="rounded-lg border border-white/5 bg-white/[0.035] p-2"
                >
                  <dt className="flex items-center justify-between gap-1 text-[9px] text-[#D9D9D9]/65">
                    <span className="truncate">{axis.label}</span>
                    <span className="font-mono font-bold text-[#FDE68A]">
                      {values[axis.key].toFixed(1)}/5
                    </span>
                  </dt>
                  <dd className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${Math.max(0, Math.min(100, (values[axis.key] / 5) * 100))}%`,
                        backgroundColor: axis.color,
                      }}
                    />
                  </dd>
                </div>
              ))}
            </dl>
            <dl className="grid grid-cols-2 gap-1.5">
              {rawStats.map((stat, index) => (
                <div
                  key={stat.label}
                  className={`rounded-lg border border-white/5 bg-white/[0.035] p-2 ${
                    index === rawStats.length - 1 ? 'col-span-2' : ''
                  }`}
                >
                  <dt className="text-[9px] text-[#D9D9D9]/55">{stat.label}</dt>
                  <dd className="mt-0.5 break-words font-mono text-[11px] font-bold text-[#FDE68A]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      {showHeader && (
        <p className="border-t border-[#A6834B]/20 pt-1.5 text-[8px] leading-relaxed text-[#D9D9D9]/50">
          {isFaction
            ? 'Skor faksi adalah rata-rata nilai kartu non-ritual dan bukan win rate. Rarity tetap ditampilkan sebagai data, bukan atribut kekuatan.'
            : 'Skor 0–5 dihitung dari power, armor, efek, skill, dan batas aktivasi; statistik dasar kartu tetap ditampilkan di samping.'}
        </p>
      )}
    </section>
  );
}
