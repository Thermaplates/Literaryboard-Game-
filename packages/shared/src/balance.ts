import type {
  BalanceHistoryEntry,
  BalanceStatus,
  CardDefinition,
  FactionDefinition,
} from './types.js';

type Direction = 'buff' | 'nerf' | 'adjust';

interface Assessment {
  status: BalanceStatus;
  details: string[];
}

let entrySequence = 0;

function display(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : '—';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  return String(value);
}

function assessDirections(directions: Direction[], details: string[]): Assessment | null {
  if (directions.length === 0) return null;
  const hasBuff = directions.includes('buff');
  const hasNerf = directions.includes('nerf');
  const hasAdjust = directions.includes('adjust');
  const status =
    hasAdjust || (hasBuff && hasNerf)
      ? 'adjust'
      : hasBuff
        ? 'buff'
        : 'nerf';
  return { status, details };
}

function compareNumber(
  before: number | undefined,
  after: number | undefined,
  label: string,
  directions: Direction[],
  details: string[],
  higherIsBuff = true
): void {
  if (before === after) return;
  if (before === undefined || after === undefined) {
    directions.push('adjust');
  } else {
    const increased = after > before;
    directions.push(increased === higherIsBuff ? 'buff' : 'nerf');
  }
  details.push(`${label}: ${display(before)} → ${display(after)}`);
}

function compareBoolean(
  before: boolean | undefined,
  after: boolean | undefined,
  label: string,
  trueIsBuff: boolean,
  directions: Direction[],
  details: string[]
): void {
  if (before === after) return;
  if (before === undefined || after === undefined) {
    directions.push('adjust');
  } else {
    directions.push((after === true) === trueIsBuff ? 'buff' : 'nerf');
  }
  details.push(`${label}: ${display(before)} → ${display(after)}`);
}

function compareUnranked<T>(
  before: T,
  after: T,
  label: string,
  directions: Direction[],
  details: string[]
): void {
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  directions.push('adjust');
  details.push(`${label}: ${display(before)} → ${display(after)}`);
}

function assessCardChange(
  before: CardDefinition,
  after: CardDefinition
): Assessment | null {
  const directions: Direction[] = [];
  const details: string[] = [];

  compareUnranked(before.type, after.type, 'Tipe kartu', directions, details);
  compareUnranked(before.row, after.row, 'Baris', directions, details);
  compareUnranked(before.element, after.element, 'Elemen', directions, details);
  compareUnranked(before.rarity, after.rarity, 'Rarity', directions, details);
  compareUnranked(before.effect, after.effect, 'Efek utama', directions, details);
  compareUnranked(before.orderEffect, after.orderEffect, 'Efek Order', directions, details);
  compareUnranked(before.deathwishEffect, after.deathwishEffect, 'Efek Deathwish', directions, details);
  compareUnranked(
    [...(before.tags ?? [])].sort(),
    [...(after.tags ?? [])].sort(),
    'Tag',
    directions,
    details
  );

  const sameType = before.type === after.type;
  if (sameType && before.type === 'unit') {
    const isSpyPair = before.effect === 'spy_draw' && after.effect === 'spy_draw';
    compareNumber(before.power, after.power, 'Power', directions, details, !isSpyPair);
    compareNumber(before.armor ?? 0, after.armor ?? 0, 'Armor', directions, details);
    compareNumber(before.tempPower ?? 0, after.tempPower ?? 0, 'Temporary Power', directions, details);
    compareBoolean(before.shield ?? false, after.shield ?? false, 'Shield', true, directions, details);
    compareBoolean(before.resilient ?? false, after.resilient ?? false, 'Resilient', true, directions, details);
    compareBoolean(before.immune ?? false, after.immune ?? false, 'Immune', true, directions, details);
    compareBoolean(before.overloadImmune ?? false, after.overloadImmune ?? false, 'Kebal Overload', true, directions, details);
    compareBoolean(before.infinitePower ?? false, after.infinitePower ?? false, 'Infinite Power', true, directions, details);
    compareUnranked(before.taunt ?? false, after.taunt ?? false, 'Taunt', directions, details);
  }

  if (before.effect === after.effect && before.effect !== 'none') {
    compareNumber(
      before.effectValue,
      after.effectValue,
      'Nilai efek utama',
      directions,
      details,
      before.effect !== 'scorch_highest'
    );
  }
  if (
    before.orderEffect === after.orderEffect &&
    before.orderEffect !== undefined &&
    before.orderEffect !== 'none'
  ) {
    compareNumber(before.orderValue, after.orderValue, 'Nilai Order', directions, details);
  }
  if (
    before.deathwishEffect === after.deathwishEffect &&
    before.deathwishEffect !== undefined &&
    before.deathwishEffect !== 'none'
  ) {
    compareNumber(before.deathwishValue, after.deathwishValue, 'Nilai Deathwish', directions, details);
  }

  compareNumber(before.rareDropChance, after.rareDropChance, 'Peluang kemunculan', directions, details);
  compareBoolean(before.oncePerMatch ?? false, after.oncePerMatch ?? false, 'Batas sekali per match', false, directions, details);
  compareUnranked(before.ritualOnly ?? false, after.ritualOnly ?? false, 'Akses ritual', directions, details);
  compareUnranked(before.conquestOnly ?? false, after.conquestOnly ?? false, 'Mode kartu', directions, details);

  return assessDirections(directions, details);
}

function assessLeaderChange(
  before: FactionDefinition['leader'],
  after: FactionDefinition['leader']
): Assessment | null {
  const directions: Direction[] = [];
  const details: string[] = [];
  compareUnranked(before.effect, after.effect, 'Skill pemimpin', directions, details);
  compareNumber(before.effectValue, after.effectValue, 'Nilai skill pemimpin', directions, details);
  if (before.scope !== after.scope) {
    directions.push(after.scope === 'round' ? 'buff' : 'nerf');
    details.push(`Frekuensi skill: ${before.scope} → ${after.scope}`);
  }
  return assessDirections(directions, details);
}

function makeEntry(
  faction: FactionDefinition,
  entityType: BalanceHistoryEntry['entityType'],
  entityId: string,
  entityName: string,
  status: BalanceStatus,
  summary: string,
  details: string[],
  timestamp: number
): BalanceHistoryEntry {
  entrySequence += 1;
  return {
    id: `${timestamp}-${entrySequence}-${entityType}-${entityId}`,
    timestamp,
    factionId: faction.id,
    factionName: faction.authorName,
    entityType,
    entityId,
    entityName,
    status,
    summary,
    details,
  };
}

function aggregateStatus(assessments: Assessment[]): BalanceStatus {
  const statuses = new Set(assessments.map((assessment) => assessment.status));
  return statuses.size === 1 ? assessments[0].status : 'adjust';
}

export function compareFactionBalance(
  before: FactionDefinition | null,
  after: FactionDefinition | null,
  timestamp = Date.now()
): BalanceHistoryEntry[] {
  if (!before && !after) return [];
  const faction = after ?? before!;
  const cardAssessments: Assessment[] = [];
  const entries: BalanceHistoryEntry[] = [];
  const beforeCards = new Map((before?.cards ?? []).map((card) => [card.id, card]));
  const afterCards = new Map((after?.cards ?? []).map((card) => [card.id, card]));

  for (const [cardId, nextCard] of afterCards) {
    const previousCard = beforeCards.get(cardId);
    if (!previousCard) {
      const assessment: Assessment = {
        status: 'adjust',
        details: ['Kartu ditambahkan ke faksi.'],
      };
      cardAssessments.push(assessment);
      entries.push(makeEntry(after!, 'card', cardId, nextCard.name, assessment.status, 'Kartu baru', assessment.details, timestamp));
      continue;
    }

    const assessment = assessCardChange(previousCard, nextCard);
    if (!assessment) continue;
    cardAssessments.push(assessment);
    entries.push(makeEntry(after!, 'card', cardId, nextCard.name, assessment.status, assessment.details.join(' · '), assessment.details, timestamp));
  }

  for (const [cardId, previousCard] of beforeCards) {
    if (afterCards.has(cardId)) continue;
    const assessment: Assessment = {
      status: 'adjust',
      details: ['Kartu dihapus dari faksi.'],
    };
    cardAssessments.push(assessment);
    entries.push(makeEntry(faction, 'card', cardId, previousCard.name, assessment.status, 'Kartu dihapus', assessment.details, timestamp));
  }

  const leaderAssessment =
    before && after ? assessLeaderChange(before.leader, after.leader) : null;
  const assessments = [...cardAssessments];
  if (leaderAssessment) assessments.push(leaderAssessment);
  if (!before || !after) {
    assessments.push({
      status: 'adjust',
      details: [after ? 'Faksi baru ditambahkan.' : 'Faksi dihapus.'],
    });
  }
  if (assessments.length === 0) return [];

  const status = aggregateStatus(assessments);
  const details = entries
    .filter((entry) => entry.entityType === 'card')
    .map((entry) => `${entry.entityName}: ${entry.summary}`);
  if (leaderAssessment) {
    details.push(...leaderAssessment.details.map((detail) => `Pemimpin: ${detail}`));
  }
  if (!before || !after) {
    details.push(after ? 'Faksi baru ditambahkan.' : 'Faksi dihapus.');
  }
  const counts = {
    buff: assessments.filter((assessment) => assessment.status === 'buff').length,
    nerf: assessments.filter((assessment) => assessment.status === 'nerf').length,
    adjust: assessments.filter((assessment) => assessment.status === 'adjust').length,
  };
  const summary = [
    counts.buff > 0 ? `${counts.buff} buff` : '',
    counts.nerf > 0 ? `${counts.nerf} nerf` : '',
    counts.adjust > 0 ? `${counts.adjust} adjust` : '',
  ]
    .filter(Boolean)
    .join(', ');
  entries.push(
    makeEntry(faction, 'faction', faction.id, faction.authorName, status, summary, details, timestamp)
  );
  return entries;
}

/**
 * Formats a patch version string using the game's custom convention:
 * `<patchNumber>.<isoWeekday2>.<DDMM>.<yearShort>`
 * Example: patch #1 on Tuesday 2026-12-08 -> `1.02.0812.226`
 *  - `1`: patch number
 *  - `02`: ISO day of week (01=Mon, 02=Tue, ..., 07=Sun)
 *  - `0812`: day + month (DDMM)
 *  - `226`: millennium digit + last 2 digits of year (2026 -> 226)
 */
export function formatPatchVersion(
  patchNumber: number,
  date: Date = new Date()
): string {
  const safePatch = Math.max(1, Math.floor(Number.isFinite(patchNumber) ? patchNumber : 1));
  const jsDay = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const isoDay = jsDay === 0 ? 7 : jsDay;
  const weekday = String(isoDay).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const yearShort = `${Math.floor(year / 1000)}${String(year % 100).padStart(2, '0')}`;
  return `${safePatch}.${weekday}.${dd}${mm}.${yearShort}`;
}
