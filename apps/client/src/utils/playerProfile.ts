import {
  PLAYER_RANK_TIERS,
  type ClientGameState,
} from '@aetherboard/shared';

const PROFILE_STORAGE_KEY = 'lb_player_profile_v1';

export interface RecentMatchRecord {
  id: string;
  timestamp: number;
  mode: 'duel' | 'conquest' | 'allOfOne' | 'practice';
  result: 'win' | 'loss' | 'draw';
  score: number;
  factionId: string;
  factionName: string;
  rounds: number;
  opponentSummary?: string;
}

export interface PlayerProfile {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  highestRoundScore: number;
  factionPlays: Record<string, number>;
  factionWins: Record<string, number>;
  factionNames: Record<string, string>;
  unlockedEndingFactionIds: string[];
  nullSummons: number;
  conquestWins: number;
  tutorialCompleted: boolean;
  recentMatches: RecentMatchRecord[];
}

export interface UnlockedTitle {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
  color: string;
}

export function getPlayerRankProgress(wins: number) {
  const safeWins = Number.isFinite(wins) ? Math.max(0, Math.floor(wins)) : 0;
  let rank: (typeof PLAYER_RANK_TIERS)[number] = PLAYER_RANK_TIERS[0];
  let nextRank: (typeof PLAYER_RANK_TIERS)[number] | undefined;

  for (let index = 0; index < PLAYER_RANK_TIERS.length; index += 1) {
    const tier = PLAYER_RANK_TIERS[index];
    if (safeWins < tier.minWins) {
      nextRank = tier;
      break;
    }
    rank = tier;
  }

  const previousRankIndex = PLAYER_RANK_TIERS.indexOf(rank);
  nextRank ??= PLAYER_RANK_TIERS[previousRankIndex + 1];
  const winsToNext = nextRank ? nextRank.minWins - safeWins : 0;
  const progressPercent = nextRank
    ? Math.min(
        100,
        Math.max(
          0,
          ((safeWins - rank.minWins) / (nextRank.minWins - rank.minWins)) * 100
        )
      )
    : 100;

  return { rank, nextRank, winsToNext, progressPercent };
}

function createDefaultProfile(): PlayerProfile {
  return {
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    highestRoundScore: 0,
    factionPlays: {},
    factionWins: {},
    factionNames: {},
    unlockedEndingFactionIds: [],
    nullSummons: 0,
    conquestWins: 0,
    tutorialCompleted: false,
    recentMatches: [],
  };
}

export function loadPlayerProfile(): PlayerProfile {
  if (typeof window === 'undefined') return createDefaultProfile();
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...createDefaultProfile(),
      ...parsed,
      factionPlays: parsed.factionPlays ? { ...parsed.factionPlays } : {},
      factionWins: parsed.factionWins ? { ...parsed.factionWins } : {},
      factionNames: parsed.factionNames ? { ...parsed.factionNames } : {},
      unlockedEndingFactionIds: Array.isArray(parsed.unlockedEndingFactionIds)
        ? parsed.unlockedEndingFactionIds.filter((x): x is string => typeof x === 'string')
        : [],
      recentMatches: Array.isArray(parsed.recentMatches)
        ? parsed.recentMatches.slice(0, 20)
        : [],
    };
  } catch {
    return createDefaultProfile();
  }
}

export function savePlayerProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function markTutorialCompleted(): PlayerProfile {
  const profile = loadPlayerProfile();
  if (!profile.tutorialCompleted) {
    profile.tutorialCompleted = true;
    savePlayerProfile(profile);
  }
  return profile;
}

export function recordMatchResult(state: ClientGameState): PlayerProfile {
  const profile = loadPlayerProfile();
  if (state.phase !== 'match_over') return profile;

  const me = state.players[state.viewerSeatId];
  if (!me) return profile;

  const result: 'win' | 'loss' | 'draw' =
    state.winnerSeatId === 'draw' || !state.winnerSeatId
      ? 'draw'
      : state.winnerSeatId === state.viewerSeatId
        ? 'win'
        : 'loss';

  let myBestScore = 0;
  for (const r of state.roundHistory) {
    const sc = r.scores[state.viewerSeatId] ?? 0;
    if (sc < 999999 && sc > myBestScore) {
      myBestScore = sc;
    }
  }

  profile.matches += 1;
  if (result === 'win') profile.wins += 1;
  else if (result === 'loss') profile.losses += 1;
  else profile.draws += 1;

  if (myBestScore > profile.highestRoundScore) {
    profile.highestRoundScore = myBestScore;
  }

  const facId = me.factionId || 'unknown';
  const facName = state.factionsSnapshot[facId]?.authorName ?? facId;
  profile.factionPlays[facId] = (profile.factionPlays[facId] ?? 0) + 1;
  profile.factionNames[facId] = facName;
  if (result === 'win') {
    profile.factionWins[facId] = (profile.factionWins[facId] ?? 0) + 1;
  }

  if (state.eternalLoop?.resolvedByNullSeatId === state.viewerSeatId) {
    profile.nullSummons += 1;
  }
  if (state.config.mode === 'conquest' && result === 'win' && !state.config.isPractice) {
    profile.conquestWins += 1;
    if (facId !== 'unknown' && !profile.unlockedEndingFactionIds.includes(facId)) {
      profile.unlockedEndingFactionIds = [...profile.unlockedEndingFactionIds, facId];
    }
  }

  const modeLabel: RecentMatchRecord['mode'] = state.config.isPractice
    ? 'practice'
    : state.config.allOfOne
      ? 'allOfOne'
      : state.config.mode ?? (state.config.maxSeats > 2 ? 'conquest' : 'duel');

  const opponentNames = state.turnOrder
    .filter((sId) => sId !== state.viewerSeatId)
    .map((sId) => state.players[sId]?.name)
    .filter((n): n is string => Boolean(n));
  const opponentSummary =
    opponentNames.length === 1
      ? `vs ${opponentNames[0]}`
      : opponentNames.length > 1
        ? `${state.turnOrder.length} Lord`
        : undefined;

  profile.recentMatches = [
    {
      id: `m_${Date.now()}_${state.roomCode}`,
      timestamp: Date.now(),
      mode: modeLabel,
      result,
      score: myBestScore,
      factionId: facId,
      factionName: facName,
      rounds: state.roundHistory.length || state.round,
      ...(opponentSummary ? { opponentSummary } : {}),
    },
    ...profile.recentMatches,
  ].slice(0, 20);

  savePlayerProfile(profile);
  return profile;
}

export function resetPlayerProfile(): PlayerProfile {
  const next = createDefaultProfile();
  next.tutorialCompleted = true;
  savePlayerProfile(next);
  return next;
}

export function computeUnlockedTitles(profile: PlayerProfile): UnlockedTitle[] {
  return [
    {
      id: 'newcomer',
      label: 'Pendatang Baru',
      description: 'Menyelesaikan 1 pertandingan pertama.',
      unlocked: profile.matches >= 1,
      color: '#D9D9D9',
    },
    {
      id: 'first_blood',
      label: 'Kemenangan Pertama',
      description: 'Memenangkan 1 pertandingan di arena mana saja.',
      unlocked: profile.wins >= 1,
      color: '#86EFAC',
    },
    {
      id: 'veteran',
      label: 'Veteran Arena',
      description: 'Menyelesaikan minimal 10 pertandingan.',
      unlocked: profile.matches >= 10,
      color: '#38BDF8',
    },
    {
      id: 'cosmic_overlord',
      label: 'Penguasa Kosmik',
      description: 'Mencapai skor ronde ≥ 1.000 poin.',
      unlocked: profile.highestRoundScore >= 1000,
      color: '#FACC15',
    },
    {
      id: 'conquest_lord',
      label: 'Penakluk Wilayah',
      description: 'Memenangkan mode Perang Wilayah (Conquest).',
      unlocked: profile.conquestWins >= 1,
      color: '#FB923C',
    },
    {
      id: 'null_breaker',
      label: 'Pemutus Loop Abadi',
      description: 'Memanggil The Null untuk mengakhiri Loop Abadi.',
      unlocked: profile.nullSummons >= 1,
      color: '#E879F9',
    },
    {
      id: 'ending_collector',
      label: 'Kolektor Takdir',
      description: 'Membuka minimal 3 Ending Faksi di Mode Wilayah.',
      unlocked: profile.unlockedEndingFactionIds.length >= 3,
      color: '#FDE68A',
    },
  ];
}
