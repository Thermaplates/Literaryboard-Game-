import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  CloudLightning,
  CloudSnow,
  Crown,
  Droplets,
  EyeOff,
  Gem,
  GraduationCap,
  HelpCircle,
  Info,
  Link2,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  Music,
  RotateCcw,
  ScrollText,
  Settings,
  Skull,
  Sparkles,
  Sun,
  Timer,
  Trophy,
  UserX,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  ARENAS,
  computeRowBreakdown,
  computeSeatTotal,
  COSMIC_ANOMALIES,
  ELEMENT_META,
  findCardInFactions,
  getElementChain,
  isCosmicFactionSet,
  isRitualOnlyCard,
  isThereIsNoGodCard,
  MAX_ROW_CARDS,
  THE_NULL_CARD_ID,
  type BoardCard,
  type BoardRowKey,
  type CardDefinition,
  type CardInstance,
  type ClientBoardCard,
  type ClientGameState,
  type ElementType,
  type EmoteBroadcast,
  type EmotePayload,
  type FactionDefinition,
  type GameEvent,
  type PhantomClaim,
  type PlayCardPayload,
  type RelicId,
  type RowWeatherState,
  type UnitScoreBreakdown,
  type WeatherType,
} from '@aetherboard/shared';
import { AudioMixerButton } from './AudioMixerButton';
import { BoardCardItem, type CombatFloatEntry } from './BoardCardItem';
import { CardPickerModal, type CardPickerCandidate } from './CardPickerModal';
import { CardTooltip } from './CardTooltip';
import { CombatLogPanel } from './CombatLogPanel';
import { CompactGameMenu } from './CompactGameMenu';
import { CardView } from './CardView';
import { PlayerRankBadge } from './PlayerRankBadge';
import { CosmicAmbientOverlay } from './CosmicAmbientOverlay';
import { HowToPlayModal } from './HowToPlayModal';
import { InMatchCoach } from './InMatchCoach';
import { MulliganModal } from './MulliganModal';
import { RowWeatherFX } from './RowWeatherFX';
import { ScreenOrientationControl } from './ScreenOrientationControl';
import { CrimsonStar, ThornyMedallion } from './GothicOrnaments';
import { sfx } from '../audio/sfx';
import {
  CardRemovalGhost,
  inferRemovalFxKind,
  type VanishedCardGhost,
} from './CardRemovalGhost';
import { MythicCutInOverlay } from './MythicCutInOverlay';
import { CombatSkillVfxLayer } from './CombatSkillVfxLayer';
import { RelicBar } from './RelicBar';
import {
  enterFullscreenLandscape,
  exitFullscreen,
  isFullscreen,
} from '../utils/fullscreen';
import { useRoundDissolve } from '../utils/useRoundDissolve';
import { vibrateTap, vibrateTurn } from '../utils/haptics';
import { useGameSettings } from '../utils/gameSettings';
import { GameSettingsModal } from './GameSettingsModal';

interface GameBoardProps {
  state: ClientGameState;
  lastServerEvent: GameEvent | null;
  latestEmote: EmoteBroadcast | null;
  actionError: string | null;
  initialCoachOpen?: boolean;
  isCampaignMatch?: boolean;
  onMulliganSwap: (cardUid: string) => void;
  onMulliganConfirm: () => void;
  onPlayCard: (payload: PlayCardPayload) => void;
  onPass: () => void;
  onPickRelic?: (relicId: RelicId) => void;
  onUseLeaderSkill: () => void;
  onActivateOverclock: () => void;
  onActivateOrder: (cardUid: string, targetUnitSeatId?: string) => void;
  onChallengePhantom: (targetSeatId: string, cardUid: string) => void;
  onSendEmote: (payload: EmotePayload) => void;
  onKickPlayer?: (targetSeatId: string) => void;
  onRoundContinue: () => void;
  onSummonNull?: (targetRow?: BoardRowKey) => void;
  onRematch: () => void;
  onReturnToLobby: () => void;
  onTempLeave?: () => void;
  onLeave: () => void;
}

const QUICK_EMOTES: EmotePayload[] = [
  { emoteId: 'nice', text: 'Langkah bagus!' },
  { emoteId: 'hmm', text: 'Menarik...' },
  { emoteId: 'watch', text: 'Hati-hati!' },
  { emoteId: 'close', text: 'Hampir saja!' },
  { emoteId: 'gg', text: 'GG!' },
];

function renderWeatherPill(w: RowWeatherState | null, cosmic: boolean) {
  if (!w) return null;
  switch (w.type) {
    case 'frost':
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#6E7B85]/30 text-[#D9D9D9] border border-[#6E7B85]">
          <CloudSnow className="w-2.5 h-2.5" />
          Frost ({cosmic ? -55 : -2})
        </span>
      );
    case 'rally':
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#7E2422]/35 text-[#FFFDF7] border border-[#7E2422]">
          <Sun className="w-2.5 h-2.5" />
          Rally ({cosmic ? '+55' : '+2'})
        </span>
      );
    case 'corrosion':
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#4B6352]/35 text-[#D9D9D9] border border-[#4B6352]">
          <Droplets className="w-2.5 h-2.5" />
          Korosi ({cosmic ? '-45/t' : '-1/t'})
        </span>
      );
    case 'eclipse':
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#3C3C3C] text-[#FFFDF7] border border-[#A6834B]">
          <Moon className="w-2.5 h-2.5 text-[#A6834B]" />
          Gerhana ({cosmic ? '±70' : '±2'})
        </span>
      );
    case 'bloodmoon':
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#7E2422] text-[#FFFDF7]">
          <Sun className="w-2.5 h-2.5" />
          Bulan Darah ({cosmic ? '+85, OL>350' : '+3, OL>14'})
        </span>
      );
    case 'storm':
      return (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#551414] text-[#FFFDF7] border border-[#7E2422]">
          <CloudLightning className="w-2.5 h-2.5" />
          Badai ({cosmic ? '-65, ' : ''}{w.turnsLeft ?? 1}t)
        </span>
      );
  }
}

function getRowWeatherTone(w: RowWeatherState | null): string {
  if (!w) return 'border-[#3C3C3C] bg-[#141313]/90';
  switch (w.type) {
    case 'frost':
      return 'border-[#38BDF8]/80 bg-[#121D26] shadow-[inset_0_0_24px_rgba(56,189,248,0.18)]';
    case 'rally':
      return 'border-[#F59E0B]/80 bg-[#241612] shadow-[inset_0_0_24px_rgba(245,158,11,0.18)]';
    case 'bloodmoon':
      return 'border-[#EF4444] bg-[#241113] shadow-[inset_0_0_28px_rgba(239,68,68,0.22)]';
    case 'corrosion':
      return 'border-[#84CC16]/80 bg-[#131F15] shadow-[inset_0_0_24px_rgba(132,204,22,0.18)]';
    case 'eclipse':
      return 'border-[#A855F7]/80 bg-[#181322] shadow-[inset_0_0_26px_rgba(168,85,247,0.2)]';
    case 'storm':
      return 'border-[#38BDF8] bg-[#141A26] shadow-[inset_0_0_28px_rgba(56,189,248,0.24)]';
  }
}

export function GameBoard({
  state,
  lastServerEvent,
  latestEmote,
  actionError,
  initialCoachOpen = false,
  isCampaignMatch = false,
  onMulliganSwap,
  onMulliganConfirm,
  onPlayCard,
  onPass,
  onPickRelic,
  onUseLeaderSkill,
  onActivateOverclock,
  onActivateOrder,
  onChallengePhantom,
  onSendEmote,
  onKickPlayer,
  onRoundContinue,
  onSummonNull,
  onRematch,
  onReturnToLobby,
  onTempLeave,
  onLeave,
}: GameBoardProps) {
  const { dissolveStage, skipDissolve } = useRoundDissolve(state.phase);
  const victorySoundPlayedRef = useRef(false);
  useEffect(() => {
    if (state.phase === 'match_over' && dissolveStage === 'idle') {
      if (!victorySoundPlayedRef.current) {
        victorySoundPlayedRef.current = true;
        sfx.playVictory(state.winnerSeatId === state.viewerSeatId);
      }
    } else if (state.phase !== 'match_over') {
      victorySoundPlayedRef.current = false;
    }
  }, [state.phase, dissolveStage, state.winnerSeatId, state.viewerSeatId]);
  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [phantomMode, setPhantomMode] = useState(false);
  const [phantomPickingClaim, setPhantomPickingClaim] = useState(false);
  const [phantomClaim, setPhantomClaim] = useState<PhantomClaim | null>(null);
  const [pendingTargetRow, setPendingTargetRow] = useState<{
    seatId: string;
    row: BoardRowKey;
  } | null>(null);
  const [pendingCardPick, setPendingCardPick] = useState<{
    cardInst: CardInstance;
    cardDef: CardDefinition;
    seatId: string;
    row: BoardRowKey;
  } | null>(null);
  const [challengeTarget, setChallengeTarget] = useState<{
    seatId: string;
    card: ClientBoardCard;
  } | null>(null);
  const [inspectedData, setInspectedData] = useState<{
    card:
      | ClientBoardCard
      | { previewDef: CardDefinition; faction?: FactionDefinition };
    breakdown?: UnitScoreBreakdown;
    uid: string;
  } | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'inspect' | 'log'>(
    'none'
  );
  const [coachOpen, setCoachOpen] = useState(() => Boolean(initialCoachOpen));
  useEffect(() => {
    if (initialCoachOpen) setCoachOpen(true);
  }, [initialCoachOpen]);
  const [targetRejectToast, setTargetRejectToast] = useState<string | null>(null);
  const targetRejectTimerRef = useRef<number | null>(null);
  const showTargetReject = (msg: string) => {
    setTargetRejectToast(msg);
    if (targetRejectTimerRef.current) {
      window.clearTimeout(targetRejectTimerRef.current);
    }
    targetRejectTimerRef.current = window.setTimeout(() => {
      setTargetRejectToast(null);
    }, 2800);
  };
  const [bannerEvent, setBannerEvent] = useState<GameEvent | null>(null);
  const lastHandledEventIdRef = useRef<string | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);
  const [highlightedUid, setHighlightedUid] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [bgmOn, setBgmOn] = useState(() => sfx.isBgmEnabled());
  const { settings: gameSettings, updateSettings, fxEnabled } = useGameSettings();
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [fsActive, setFsActive] = useState(() => isFullscreen());
  const [summaryCountdown, setSummaryCountdown] = useState(8);
  const [turnCountdown, setTurnCountdown] = useState(0);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [focusedOppSeatId, setFocusedOppSeatId] = useState<string>('');
  const [confirmKickSeatId, setConfirmKickSeatId] = useState<string | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [activeEmote, setActiveEmote] = useState<EmoteBroadcast | null>(null);
  const [graveyardOpen, setGraveyardOpen] = useState(false);
  const [surgeTick, setSurgeTick] = useState(0);
  const [combatFloats, setCombatFloats] = useState<
    Record<string, CombatFloatEntry[]>
  >({});
  const [vanishedGhosts, setVanishedGhosts] = useState<VanishedCardGhost[]>([]);
  const prevBoardRoundRef = useRef<number>(state.round);
  const prevBoardSnapRef = useRef<
    Record<
      string,
      {
        score: number;
        shield: boolean;
        armor: number;
        tempPower: number;
        bounty: boolean;
        seatId: string;
        row: BoardRowKey;
        name: string;
        artImageUrl?: string;
      }
    >
  >({});
  const [leaderTipPos, setLeaderTipPos] = useState<{
    x: number;
    y: number;
    pinned: boolean;
  } | null>(null);
  const [dragState, setDragState] = useState<{
    inst: CardInstance;
    card: CardDefinition;
    faction?: FactionDefinition;
    x: number;
    y: number;
    tiltDeg: number;
    hoverTarget: { seatId: string; row: BoardRowKey } | null;
  } | null>(null);

  const dragIntentRef = useRef<{
    inst: CardInstance;
    card: CardDefinition;
    faction?: FactionDefinition;
    startX: number;
    startY: number;
    lastX: number;
    active: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const dragCallbacksRef = useRef<{
    isLegal: (def: CardDefinition, seatId: string, row: BoardRowKey) => boolean;
    placeCard: (
      inst: CardInstance,
      def: CardDefinition,
      seatId: string,
      row: BoardRowKey
    ) => void;
  }>({
    isLegal: () => false,
    placeCard: () => {},
  });

  const toggleFx = () => {
    const order = ['low', 'medium', 'full'] as const;
    const nextIdx = (order.indexOf(gameSettings.graphicsQuality) + 1) % order.length;
    updateSettings({ graphicsQuality: order[nextIdx] });
  };

  const isSpectator = state.viewerSeatId === 'spectator';
  const displaySelfSeatId = isSpectator
    ? state.turnOrder[0] ?? state.viewerSeatId
    : state.viewerSeatId;
  const me = state.players[state.viewerSeatId];
  const cosmicMode = useMemo(
    () => isCosmicFactionSet(state.factionsSnapshot),
    [state.factionsSnapshot]
  );
  const { activeWeathers, dominantElement, cosmicIntensity } = useMemo(() => {
    const weathers: WeatherType[] = [];
    const elCount = new Map<ElementType, number>();
    let totalCards = 0;
    for (const seatId of state.turnOrder) {
      const b = state.board[seatId];
      if (!b) continue;
      if (b.weather.front?.type) weathers.push(b.weather.front.type);
      if (b.weather.back?.type) weathers.push(b.weather.back.type);
      for (const c of [...b.front, ...b.back]) {
        if (c.faceDown) continue;
        totalCards += 1;
        elCount.set(c.element, (elCount.get(c.element) ?? 0) + 1);
      }
    }
    let topEl: ElementType | null = null;
    let topCnt = 0;
    for (const [el, cnt] of elCount.entries()) {
      if (cnt > topCnt) {
        topCnt = cnt;
        topEl = el;
      }
    }
    return {
      activeWeathers: weathers,
      dominantElement: topEl,
      cosmicIntensity: Math.min(1, weathers.length * 0.28 + totalCards * 0.05),
    };
  }, [state.board, state.turnOrder]);
  const oppSeatIds = useMemo(
    () => state.turnOrder.filter((id) => id !== displaySelfSeatId),
    [state.turnOrder, displaySelfSeatId]
  );

  useEffect(() => {
    if (oppSeatIds.length === 0) return;
    if (!focusedOppSeatId || !oppSeatIds.includes(focusedOppSeatId)) {
      setFocusedOppSeatId(oppSeatIds[0]);
    }
  }, [oppSeatIds, focusedOppSeatId]);

  useEffect(() => {
    if (
      state.activeSeatId &&
      oppSeatIds.includes(state.activeSeatId) &&
      !pendingTargetRow
    ) {
      setFocusedOppSeatId(state.activeSeatId);
    }
  }, [state.activeSeatId, oppSeatIds, pendingTargetRow]);

  const oppSeatId = oppSeatIds.includes(focusedOppSeatId)
    ? focusedOppSeatId
    : oppSeatIds[0] ?? '';
  const opp = state.players[oppSeatId];

  const myBoard = state.board[displaySelfSeatId];
  const oppBoard = state.board[oppSeatId];

  const myFaction = me ? state.factionsSnapshot[me.factionId] : undefined;
  const oppFaction = opp ? state.factionsSnapshot[opp.factionId] : undefined;

  const seatTotals = useMemo(() => {
    const out: Record<string, ReturnType<typeof computeSeatTotal>> = {};
    for (const sId of state.turnOrder) {
      const b = state.board[sId];
      if (b) {
        out[sId] = computeSeatTotal(b, state.arena, state.config.mechanics);
      }
    }
    return out;
  }, [state.turnOrder, state.board, state.arena, state.config.mechanics]);

  const myTotals = seatTotals[displaySelfSeatId] ?? null;
  const oppTotals = seatTotals[oppSeatId] ?? null;

  let leadOppScore = 0;
  for (const sId of oppSeatIds) {
    const sc = seatTotals[sId]?.total ?? 0;
    if (sc > leadOppScore) leadOppScore = sc;
  }

  const isMyTurn =
    state.phase === 'playing' &&
    state.activeSeatId === state.viewerSeatId &&
    !me?.passed;

  useEffect(() => {
    const defaultTitle = 'Literary Board Online — Faksi Penulis Tactical Duel';
    if (state.phase === 'playing' && isMyTurn) {
      document.title = '⚡ Giliran Anda! — Literary Board Online';
      vibrateTurn();
    } else {
      document.title = defaultTitle;
    }
    return () => {
      document.title = defaultTitle;
    };
  }, [isMyTurn, state.phase]);
  const loopActive = Boolean(state.eternalLoop?.active);
  const effectiveRowLimit = loopActive ? Number.POSITIVE_INFINITY : MAX_ROW_CARDS;
  const hasPlayableCardInHand = useMemo(() => {
    if (!me?.hand?.length || !myBoard) return false;
    const frontOpen = myBoard.front.length < effectiveRowLimit;
    const backOpen = myBoard.back.length < effectiveRowLimit;
    const oppFrontOpen = state.turnOrder.some(
      (otherId) =>
        otherId !== displaySelfSeatId &&
        (state.board[otherId]?.front.length ?? MAX_ROW_CARDS) < effectiveRowLimit
    );
    return me.hand.some((cardInst) => {
      const def = findCardInFactions(state.factionsSnapshot, cardInst.cardId, me.factionId)?.card;
      if (!def) return false;
      if (def.type !== 'unit') return true;
      if (def.effect === 'spy_draw') return oppFrontOpen;
      if (def.row === 'front') return frontOpen;
      if (def.row === 'back') return backOpen;
      return frontOpen || backOpen;
    });
  }, [me?.hand, me?.factionId, myBoard, effectiveRowLimit, state.turnOrder, state.board, state.factionsSnapshot, displaySelfSeatId]);
  const round1PassLocked = state.round === 1 && hasPlayableCardInHand;

  const selectedCardInst: CardInstance | undefined = me?.hand?.find(
    (c) => c.uid === selectedCardUid
  );
  const selectedResolved = selectedCardInst
    ? findCardInFactions(
        state.factionsSnapshot,
        selectedCardInst.cardId,
        me?.factionId
      )
    : null;
  const selectedCardDef = selectedResolved?.card;

  const isSingleTargetEffect = (effect?: string) =>
    effect === 'damage_choose' ||
    effect === 'move_enemy_row' ||
    effect === 'lock_unit' ||
    effect === 'drain_choose' ||
    effect === 'mark_bounty' ||
    effect === 'execute_choose' ||
    effect === 'swap_power_choose' ||
    effect === 'steal_buff_choose' ||
    effect === 'banish_choose' ||
    effect === 'seize_unit_choose' ||
    effect === 'curse_transform';

  const isCosmicProtectedCard = (card: ClientBoardCard) => {
    if (card.hidden) return false;
    return isThereIsNoGodCard(card.cardId) || card.cardId === THE_NULL_CARD_ID;
  };

  const isUniqueProtectedTarget = (card: ClientBoardCard) => {
    if (card.hidden) return false;
    if (isCosmicProtectedCard(card)) return true;
    const def = findCardInFactions(state.factionsSnapshot, card.cardId, card.factionId)?.card;
    return Boolean(def?.oncePerMatch || def?.infinitePower || (def && isRitualOnlyCard(def)));
  };

  const ownHasFaceUpUnits = Boolean(
    myBoard &&
      (myBoard.front.some((c) => !c.faceDown && !isCosmicProtectedCard(c)) ||
        myBoard.back.some((c) => !c.faceDown && !isCosmicProtectedCard(c)))
  );

  const isRowTargetEffect =
    selectedCardDef?.effect === 'destroy_enemy_row' ||
    selectedCardDef?.effect === 'piercing_row_scorch' ||
    selectedCardDef?.effect === 'cleaner_row_execute' ||
    selectedCardDef?.effect === 'shuten_mass_execute' ||
    selectedCardDef?.effect === 'lock_row_all' ||
    selectedCardDef?.effect === 'push_enemy_row' ||
    selectedCardDef?.effect === 'scorch_highest';
  const isTngSelected = Boolean(selectedCardDef && isThereIsNoGodCard(selectedCardDef));

  const targetableEnemyRows = oppSeatIds.flatMap((sId) => {
    const b = state.board[sId];
    if (!b) return [];
    const pName = state.players[sId]?.name ?? sId;
    return (['front', 'back'] as BoardRowKey[]).flatMap((rk) => {
      const units = b[rk];
      const count = isTngSelected
        ? units.filter((c) => !isCosmicProtectedCard(c)).length
        : units.filter((c) => !c.faceDown && !isCosmicProtectedCard(c)).length;
      return count > 0 ? [{ seatId: sId, playerName: pName, row: rk, count }] : [];
    });
  });

  const oppHasScorchableUnits = targetableEnemyRows.length > 0;

  const oppHasFaceUpUnits = oppSeatIds.some((sId) => {
    const b = state.board[sId];
    const isSeize = selectedCardDef?.effect === 'seize_unit_choose';
    return Boolean(
      b &&
        (b.front.some(
          (c) =>
            !c.faceDown &&
            !isCosmicProtectedCard(c) &&
            (!isSeize || !isUniqueProtectedTarget(c)) &&
            (!c.immune || (!c.locked && c.taunt))
        ) ||
          b.back.some(
            (c) =>
              !c.faceDown &&
              !isCosmicProtectedCard(c) &&
              (!isSeize || !isUniqueProtectedTarget(c)) &&
              (!c.immune || (!c.locked && c.taunt))
          ))
    );
  });

  const oppHasCurseTarget = oppSeatIds.some((sId) => {
    const board = state.board[sId];
    if (!board) return false;
    return (['front', 'back'] as BoardRowKey[]).some((row) => {
      const rowCards = board[row].filter(
        (card): card is BoardCard => !card.faceDown && !card.hidden
      );
      const eligibleCards = rowCards.filter(
        (card) => !card.immune && !isUniqueProtectedTarget(card)
      );
      if (eligibleCards.length === 0) return false;
      const scoreOf = (card: BoardCard) =>
        seatTotals[sId]?.[row].units[card.uid]?.total ??
        card.power + card.permanentBonus + card.revealBonus + (card.tempPower ?? 0);
      const strongestScore = Math.max(...eligibleCards.map(scoreOf));
      const hasActiveTaunt = Boolean(
        board.front.some((card) => !card.faceDown && !card.locked && card.taunt) ||
          board.back.some((card) => !card.faceDown && !card.locked && card.taunt)
      );
      return eligibleCards.some((card) =>
        hasActiveTaunt
          ? !card.locked && card.taunt
          : scoreOf(card) >= strongestScore
      );
    });
  });

  const needsManualEnemyTarget =
    Boolean(selectedCardDef) &&
    !phantomMode &&
    ((isSingleTargetEffect(selectedCardDef?.effect) &&
      (selectedCardDef?.effect === 'curse_transform'
        ? oppHasCurseTarget
        : oppHasFaceUpUnits)) ||
      ((selectedCardDef?.effect === 'scorch_highest' ||
        selectedCardDef?.effect === 'destroy_enemy_row') &&
        oppHasScorchableUnits) ||
      (selectedCardDef?.effect === 'consume_ally_choose' && ownHasFaceUpUnits));

  useEffect(() => {
    const syncFs = () => setFsActive(isFullscreen());
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  useEffect(() => {
    if (!isMyTurn || !selectedCardInst) {
      setSelectedCardUid(null);
      setPhantomMode(false);
      setPhantomPickingClaim(false);
      setPhantomClaim(null);
      setPendingTargetRow(null);
      setPendingCardPick(null);
      setChallengeTarget(null);
    }
  }, [isMyTurn, selectedCardInst]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCardUid(null);
        setPhantomMode(false);
        setPhantomPickingClaim(false);
        setPhantomClaim(null);
        setPendingTargetRow(null);
        setPendingCardPick(null);
        setChallengeTarget(null);
        setMobileDrawer('none');
        setLeaderTipPos(null);
        setShowHowToPlay(false);
        setEmoteOpen(false);
        setGraveyardOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Floating combat text detector across board cards
  useEffect(() => {
    const nextSnap: Record<
      string,
      {
        score: number;
        shield: boolean;
        armor: number;
        tempPower: number;
        bounty: boolean;
        seatId: string;
        row: BoardRowKey;
        name: string;
        artImageUrl?: string;
      }
    > = {};
    const spawned: Record<string, CombatFloatEntry[]> = {};
    const now = Date.now();

    for (const sId of state.turnOrder) {
      const sb = state.board[sId];
      const st = seatTotals[sId];
      if (!sb || !st) continue;
      for (const r of ['front', 'back'] as BoardRowKey[]) {
        for (const c of sb[r]) {
          if (c.faceDown || ('hidden' in c && c.hidden)) continue;
          const visible = c as BoardCard;
          const curScore = st[r].units[visible.uid]?.total ?? visible.power;
          const curArmor = Math.max(0, visible.armor ?? 0);
          const curTp = Math.max(0, visible.tempPower ?? 0);
          const curShield = Boolean(visible.shield);
          const curBounty = Boolean(visible.bounty);
          const resolvedCard = findCardInFactions(
            state.factionsSnapshot,
            visible.cardId,
            visible.factionId
          );
          nextSnap[visible.uid] = {
            score: curScore,
            shield: curShield,
            armor: curArmor,
            tempPower: curTp,
            bounty: curBounty,
            seatId: sId,
            row: r,
            name: resolvedCard?.card.name ?? visible.cardId,
            artImageUrl: resolvedCard?.card.artImageUrl,
          };

          const prev = prevBoardSnapRef.current[visible.uid];
          if (!prev) continue;
          const entries: CombatFloatEntry[] = [];
          if (prev.shield && !curShield) {
            sfx.playShieldBlock();
            entries.push({
              id: `cf_${now}_${visible.uid}_shd`,
              text: 'SHIELD!',
              tone: 'shield',
            });
          }
          if (curTp < prev.tempPower) {
            entries.push({
              id: `cf_${now}_${visible.uid}_tplost`,
              text: `-${prev.tempPower - curTp} TP`,
              tone: 'shield',
            });
          } else if (curTp > prev.tempPower) {
            entries.push({
              id: `cf_${now}_${visible.uid}_tpgain`,
              text: `+${curTp - prev.tempPower} TP`,
              tone: 'buff',
            });
          }
          if (curArmor < prev.armor) {
            entries.push({
              id: `cf_${now}_${visible.uid}_arm`,
              text: `-${prev.armor - curArmor} ARM`,
              tone: 'shield',
            });
          }
          const delta = curScore - prev.score;
          if (delta !== 0) {
            entries.push({
              id: `cf_${now}_${visible.uid}_hp`,
              text: delta > 0 ? `+${delta}` : `${delta}`,
              tone: delta > 0 ? 'buff' : 'dmg',
            });
          }
          if (!prev.bounty && curBounty) {
            entries.push({
              id: `cf_${now}_${visible.uid}_bnt`,
              text: 'BURUAN!',
              tone: 'bounty',
            });
          }
          if (entries.length > 0) {
            spawned[visible.uid] = entries;
          }
        }
      }
    }

    const sameRound = prevBoardRoundRef.current === state.round;
    prevBoardRoundRef.current = state.round;

    const newGhosts: VanishedCardGhost[] = [];
    if (sameRound && state.phase === 'playing') {
      const removalKind = inferRemovalFxKind(lastServerEvent);
      for (const [uid, prev] of Object.entries(prevBoardSnapRef.current)) {
        if (!nextSnap[uid]) {
          newGhosts.push({
            id: `ghost_${now}_${uid}`,
            uid,
            seatId: prev.seatId,
            row: prev.row,
            name: prev.name,
            artImageUrl: prev.artImageUrl,
            kind: removalKind,
          });
        }
      }
    }

    prevBoardSnapRef.current = nextSnap;
    if (newGhosts.length > 0) {
      const ghostIds = new Set(newGhosts.map((g) => g.id));
      setVanishedGhosts((prev) => [...prev, ...newGhosts]);
      window.setTimeout(() => {
        setVanishedGhosts((prev) => prev.filter((g) => !ghostIds.has(g.id)));
      }, 980);
    }
    const spawnedIds = new Set<string>();
    for (const arr of Object.values(spawned)) {
      for (const e of arr) spawnedIds.add(e.id);
    }
    if (spawnedIds.size === 0) return;

    setCombatFloats((prev) => {
      const merged = { ...prev };
      for (const [uid, arr] of Object.entries(spawned)) {
        merged[uid] = [...(merged[uid] ?? []), ...arr];
      }
      return merged;
    });

    const t = setTimeout(() => {
      setCombatFloats((prev) => {
        const next: Record<string, CombatFloatEntry[]> = {};
        for (const [uid, arr] of Object.entries(prev)) {
          const kept = arr.filter((e) => !spawnedIds.has(e.id));
          if (kept.length > 0) next[uid] = kept;
        }
        return next;
      });
    }, 1100);
    return () => clearTimeout(t);
  }, [state.board, state.turnOrder, seatTotals]);

  useEffect(() => {
    if (!latestEmote) return;
    setActiveEmote(latestEmote);
    sfx.playEmote();
    const t = setTimeout(() => {
      setActiveEmote((prev) => (prev?.id === latestEmote.id ? null : prev));
    }, 2700);
    return () => clearTimeout(t);
  }, [latestEmote]);

  useEffect(() => {
    if (!lastServerEvent) return;
    if (lastServerEvent.kind === 'system') return;
    if (lastHandledEventIdRef.current === lastServerEvent.id) return;
    lastHandledEventIdRef.current = lastServerEvent.id;

    setBannerEvent(lastServerEvent);
    setHighlightedUid(lastServerEvent.highlightCardUid ?? null);

    if (
      lastServerEvent.kind === 'play_card' ||
      lastServerEvent.kind === 'order_skill' ||
      lastServerEvent.kind === 'deathwish' ||
      lastServerEvent.kind === 'weather_tick' ||
      lastServerEvent.kind === 'bounty_claim' ||
      lastServerEvent.kind === 'leader_skill'
    ) {
      setSurgeTick((n) => n + 1);
    }

    if (lastServerEvent.kind === 'play_phantom') {
      sfx.playPhantom();
    } else if (lastServerEvent.kind === 'challenge_win') {
      sfx.playChallenge(true);
    } else if (lastServerEvent.kind === 'challenge_fail') {
      sfx.playChallenge(false);
    } else if (
      lastServerEvent.kind === 'pass' ||
      lastServerEvent.kind === 'auto_pass'
    ) {
      sfx.playPass();
    } else if (lastServerEvent.kind === 'leader_skill') {
      const actorPlayer = state.players[lastServerEvent.actorSeatId];
      const actorFac = actorPlayer
        ? state.factionsSnapshot[actorPlayer.factionId]
        : undefined;
      sfx.playLeaderSkill(actorFac?.leader);
    } else if (lastServerEvent.kind === 'overclock') {
      sfx.playOverclock();
    } else if (lastServerEvent.kind === 'order_skill') {
      const res = lastServerEvent.cardId
        ? findCardInFactions(state.factionsSnapshot, lastServerEvent.cardId)
        : null;
      sfx.playOrderSkill(res?.card);
    } else if (lastServerEvent.kind === 'deathwish') {
      const res = lastServerEvent.cardId
        ? findCardInFactions(state.factionsSnapshot, lastServerEvent.cardId)
        : null;
      sfx.playDeathwish(res?.card);
    } else if (lastServerEvent.kind === 'bounty_claim') {
      sfx.playBountyClaim();
    } else if (lastServerEvent.kind === 'engine_tick') {
      sfx.playBuff();
    } else if (lastServerEvent.kind === 'weather_tick') {
      sfx.playDamage();
    } else if (lastServerEvent.kind === 'round_end') {
      sfx.playRoundEnd();
    } else if (lastServerEvent.kind === 'play_card') {
      const res = lastServerEvent.cardId
        ? findCardInFactions(state.factionsSnapshot, lastServerEvent.cardId)
        : null;
      const def = res?.card;
      if (def?.type === 'weather') sfx.playWeather(def);
      else if (
        def?.effect === 'damage_enemy_top' ||
        def?.effect === 'damage_choose' ||
        def?.effect === 'move_enemy_row' ||
        def?.effect === 'lock_unit' ||
        def?.effect === 'scorch_highest' ||
        def?.effect === 'execute_choose' ||
        def?.effect === 'swap_power_choose' ||
        def?.effect === 'steal_buff_choose' ||
        def?.effect === 'damage_row_all' ||
        def?.effect === 'destroy_enemy_row' ||
        def?.effect === 'drain_choose' ||
        def?.effect === 'curse_transform' ||
        def?.effect === 'engine_damage'
      ) {
        sfx.playCardPlayed(def, 'damage');
      } else if (
        def?.effect.startsWith('buff') ||
        def?.effect === 'purify_row' ||
        def?.effect === 'shield_row_all' ||
        def?.effect === 'boost_per_element' ||
        def?.effect === 'boost_per_tag' ||
        def?.effect === 'stabilize_row' ||
        def?.effect === 'grant_tp_row' ||
        def?.effect === 'clone_self' ||
        def?.effect === 'summon_graveyard' ||
        def?.effect === 'summon_any_graveyard' ||
        def?.effect === 'summon_deck' ||
        def?.effect === 'summon_faction_card' ||
        def?.effect === 'berserk_self'
      ) {
        sfx.playCardPlayed(def, 'buff');
      } else {
        sfx.playCardPlayed(def, 'cardPlace');
      }
    }

    let revealMs = 1500;
    const dramaticSub = `${lastServerEvent.title} ${lastServerEvent.subtitle}`.toLowerCase();
    const isDramaticSkill =
      dramaticSub.includes('kutukan') ||
      dramaticSub.includes('banish') ||
      dramaticSub.includes('direbut') ||
      dramaticSub.includes('scorch') ||
      dramaticSub.includes('hangus') ||
      dramaticSub.includes('the null') ||
      dramaticSub.includes('there is no god');
    if (isDramaticSkill) {
      revealMs = 3400;
    } else if (lastServerEvent.cardId) {
      const resolvedEvt = findCardInFactions(
        state.factionsSnapshot,
        lastServerEvent.cardId
      );
      const r = resolvedEvt?.card.rarity;
      if (r === 'legendary' || r === 'mythic') revealMs = 2000;
      else if (r === 'rare') revealMs = 1700;
    }

    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    const eventId = lastServerEvent.id;
    bannerTimerRef.current = window.setTimeout(() => {
      setBannerEvent((prev) => (prev?.id === eventId ? null : prev));
      setHighlightedUid(null);
      bannerTimerRef.current = null;
    }, revealMs);
  }, [
    lastServerEvent,
    state.phase,
    state.winnerSeatId,
    state.viewerSeatId,
    state.factionsSnapshot,
  ]);

  useEffect(() => {
    if (state.phase !== 'round_summary') return;
    const tick = () => {
      if (!state.phaseDeadline) {
        setSummaryCountdown(0);
        return;
      }
      setSummaryCountdown(
        Math.max(0, Math.ceil((state.phaseDeadline - Date.now()) / 1000))
      );
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [state.phase, state.phaseDeadline]);

  useEffect(() => {
    if (state.phase !== 'playing' || !state.phaseDeadline) {
      setTurnCountdown(0);
      return;
    }
    const tick = () =>
      setTurnCountdown(
        Math.max(0, Math.ceil((state.phaseDeadline! - Date.now()) / 1000))
      );
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [state.phase, state.phaseDeadline]);

  const isRowLegalForCard = (
    def: CardDefinition | undefined,
    seatId: string,
    row: BoardRowKey
  ): boolean => {
    if (!isMyTurn || !def) return false;
    if (phantomPickingClaim || pendingTargetRow || pendingCardPick) return false;

    if (def.type === 'weather') {
      if (
        def.effect === 'weather_frost' ||
        def.effect === 'weather_corrosion' ||
        def.effect === 'weather_storm' ||
        def.effect === 'cleaner_row_execute' ||
        def.effect === 'execute_choose' ||
        def.effect === 'scorch_highest' ||
        def.effect === 'damage_row_all' ||
        def.effect === 'damage_enemy_top' ||
        def.effect === 'seize_unit_choose' ||
        def.effect === 'drain_choose'
      ) {
        return seatId === oppSeatId;
      }
      if (
        def.effect === 'weather_rally' ||
        def.effect === 'weather_bloodmoon' ||
        def.effect === 'buff_row_all' ||
        def.effect === 'shield_row_all' ||
        def.effect === 'stabilize_row'
      ) {
        return seatId === state.viewerSeatId;
      }
      if (
        def.effect === 'weather_eclipse' ||
        def.effect === 'weather_clear'
      ) {
        return true;
      }
    }
    if (def.effect === 'spy_draw') {
      return (
        seatId === oppSeatId &&
        row === 'front' &&
        (oppBoard?.front.length ?? 0) < effectiveRowLimit
      );
    }
    if (seatId !== state.viewerSeatId) return false;
    if ((myBoard?.[row].length ?? 0) >= effectiveRowLimit) return false;
    return def.row === 'any' || def.row === row;
  };

  const isRowLegal = (seatId: string, row: BoardRowKey): boolean =>
    isRowLegalForCard(selectedCardDef, seatId, row);

  const canPlaceAsPhantom =
    Boolean(selectedCardDef) &&
    state.config.mechanics.phantom &&
    !me?.phantomUsedThisRound &&
    selectedCardDef?.type === 'unit' &&
    selectedCardDef?.effect !== 'spy_draw' &&
    !(selectedCardDef && isThereIsNoGodCard(selectedCardDef));

  const handleCardClick = (inst: CardInstance) => {
    if (suppressNextClickRef.current) return;
    const res = findCardInFactions(
      state.factionsSnapshot,
      inst.cardId,
      me?.factionId
    );
    if (res) {
      setInspectedData({
        uid: inst.uid,
        card: { previewDef: res.card, faction: res.faction },
      });
    }

    if (!isMyTurn) {
      sfx.playSelect();
      setMobileDrawer('inspect');
      return;
    }

    if (selectedCardUid === inst.uid) {
      setSelectedCardUid(null);
      setPhantomMode(false);
      setPhantomPickingClaim(false);
      setPhantomClaim(null);
      setPendingTargetRow(null);
      return;
    }
    sfx.playSelect();
    setSelectedCardUid(inst.uid);
    setPhantomMode(false);
    setPhantomPickingClaim(false);
    setPhantomClaim(null);
    setPendingTargetRow(null);
    setChallengeTarget(null);
  };

  const getPickerCandidates = (
    cardDef: CardDefinition,
    row: BoardRowKey,
    sourceInstUid?: string
  ): CardPickerCandidate[] => {
    if (!me) return [];
    const eff = cardDef.effect;
    const val = cardDef.effectValue;
    if (eff === 'devour_hand_choose') {
      return (me.hand ?? []).flatMap((inst) => {
        if (sourceInstUid && inst.uid === sourceInstUid) return [];
        const r = findCardInFactions(state.factionsSnapshot, inst.cardId, me.factionId);
        if (!r) return [];
        return [
          {
            key: `eat_${inst.uid}`,
            cardUid: inst.uid,
            cardId: inst.cardId,
            sourceLabel: 'Tangan Anda',
            def: r.card,
            faction: r.faction,
          },
        ];
      });
    }
    const currentCount = myBoard?.[row].length ?? 0;
    if (currentCount + 1 >= effectiveRowLimit) return [];

    if (eff === 'summon_graveyard') {
      const maxPower = val > 0 ? val : cosmicMode ? 9999 : 5;
      return (me.discardPile ?? []).flatMap((inst) => {
        const r = findCardInFactions(state.factionsSnapshot, inst.cardId, me.factionId);
        if (!r || r.card.type !== 'unit' || r.card.power > maxPower) return [];
        return [
          {
            key: `gy_${inst.uid}`,
            cardUid: inst.uid,
            cardId: inst.cardId,
            sourceSeatId: state.viewerSeatId,
            sourceLabel: 'Kuburan Anda',
            def: r.card,
            faction: r.faction,
          },
        ];
      });
    }

    if (eff === 'summon_any_graveyard') {
      const maxPower = val > 0 ? val : cosmicMode ? 9999 : 8;
      const list: CardPickerCandidate[] = [];
      for (const sId of state.turnOrder) {
        const p = state.players[sId];
        if (!p?.discardPile) continue;
        for (const inst of p.discardPile) {
          const r = findCardInFactions(state.factionsSnapshot, inst.cardId, p.factionId);
          if (!r || r.card.type !== 'unit' || r.card.power > maxPower) continue;
          list.push({
            key: `agy_${sId}_${inst.uid}`,
            cardUid: inst.uid,
            cardId: inst.cardId,
            sourceSeatId: sId,
            sourceLabel: sId === state.viewerSeatId ? 'Kuburan Anda' : `Kuburan ${p.name}`,
            def: r.card,
            faction: r.faction,
          });
        }
      }
      return list;
    }

    if (eff === 'summon_deck') {
      const maxPower = val > 0 ? val : cosmicMode ? 9999 : 99;
      return (me.deckPreview ?? []).flatMap((inst) => {
        const r = findCardInFactions(state.factionsSnapshot, inst.cardId, me.factionId);
        if (!r || r.card.type !== 'unit' || r.card.power > maxPower) return [];
        return [
          {
            key: `dk_${inst.uid}`,
            cardUid: inst.uid,
            cardId: inst.cardId,
            sourceLabel: 'Deck Anda',
            def: r.card,
            faction: r.faction,
          },
        ];
      });
    }

    if (eff === 'summon_faction_card') {
      const maxPower = val > 0 ? val : cosmicMode ? 9999 : 8;
      const fac = myFaction;
      const bannedSet = new Set(state.config.bannedCardIds ?? []);
      if (!fac) return [];
      return fac.cards
        .filter(
          (c) =>
            c.type === 'unit' &&
            c.id !== cardDef.id &&
            !bannedSet.has(c.id) &&
            c.power <= maxPower
        )
        .map((c) => ({
          key: `fc_${c.id}`,
          cardId: c.id,
          sourceLabel: `Faksi ${fac.authorName}`,
          def: c,
          faction: fac,
        }));
    }

    return [];
  };

  const placeCardOnRow = (
    cardInst: CardInstance,
    cardDef: CardDefinition,
    seatId: string,
    row: BoardRowKey
  ) => {
    if (!isRowLegalForCard(cardDef, seatId, row)) return;
    const isPhantomActive = phantomMode && selectedCardUid === cardInst.uid;
    if (isPhantomActive && !phantomClaim) {
      setPhantomPickingClaim(true);
      return;
    }

    if (
      !isPhantomActive &&
      (cardDef.effect === 'summon_graveyard' ||
        cardDef.effect === 'summon_any_graveyard' ||
        cardDef.effect === 'summon_deck' ||
        cardDef.effect === 'summon_faction_card' ||
        cardDef.effect === 'devour_hand_choose')
    ) {
      const candidates = getPickerCandidates(cardDef, row, cardInst.uid);
      if (candidates.length > 0) {
        setSelectedCardUid(cardInst.uid);
        setPendingCardPick({ cardInst, cardDef, seatId, row });
        return;
      }
    }

    const isDirectEnemyRowPower =
      cardDef.type === 'weather' &&
      seatId !== state.viewerSeatId &&
      (cardDef.effect === 'scorch_highest' ||
        cardDef.effect === 'cleaner_row_execute' ||
        cardDef.effect === 'damage_row_all');

    const requiresManualTarget =
      !isPhantomActive &&
      !isDirectEnemyRowPower &&
      ((isSingleTargetEffect(cardDef.effect) &&
        (cardDef.effect === 'curse_transform'
          ? oppHasCurseTarget
          : oppHasFaceUpUnits)) ||
        ((cardDef.effect === 'scorch_highest' ||
          cardDef.effect === 'destroy_enemy_row' ||
          cardDef.effect === 'piercing_row_scorch' ||
          cardDef.effect === 'cleaner_row_execute' ||
          cardDef.effect === 'shuten_mass_execute' ||
          cardDef.effect === 'lock_row_all' ||
          cardDef.effect === 'push_enemy_row') &&
          oppHasScorchableUnits) ||
        (cardDef.effect === 'consume_ally_choose' && ownHasFaceUpUnits));

    if (requiresManualTarget) {
      setSelectedCardUid(cardInst.uid);
      setPendingTargetRow({ seatId, row });
      return;
    }

    onPlayCard({
      cardUid: cardInst.uid,
      targetSeatId: seatId,
      targetRow: row,
      targetUnitSeatId: isDirectEnemyRowPower ? seatId : oppSeatId || undefined,
      targetUnitRow: isDirectEnemyRowPower ? row : undefined,
      faceDown: isPhantomActive && Boolean(phantomClaim),
      claim: isPhantomActive ? phantomClaim ?? undefined : undefined,
    });
    setSelectedCardUid(null);
    setPhantomMode(false);
    setPhantomPickingClaim(false);
    setPhantomClaim(null);
    setPendingTargetRow(null);
  };

  dragCallbacksRef.current = {
    isLegal: (def, sId, r) => isRowLegalForCard(def, sId, r),
    placeCard: placeCardOnRow,
  };

  useEffect(() => {
    const findDropTarget = (
      x: number,
      y: number,
      def: CardDefinition
    ): { seatId: string; row: BoardRowKey } | null => {
      const els = document.elementsFromPoint(x, y);
      for (const el of els) {
        if (!(el instanceof HTMLElement)) continue;
        const dropEl = el.closest('[data-drop-seat][data-drop-row]') as HTMLElement | null;
        if (!dropEl) continue;
        const seatId = dropEl.dataset.dropSeat;
        const row = dropEl.dataset.dropRow as BoardRowKey | undefined;
        if (seatId && row && dragCallbacksRef.current.isLegal(def, seatId, row)) {
          return { seatId, row };
        }
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const intent = dragIntentRef.current;
      if (!intent) return;
      const dx = e.clientX - intent.startX;
      const dy = e.clientY - intent.startY;

      if (!intent.active) {
        if (Math.hypot(dx, dy) < 10) return;
        // Let horizontal hand swipes scroll smoothly on touch/trackpad
        if (Math.abs(dx) > Math.abs(dy) * 1.15 || dy > -8) {
          dragIntentRef.current = null;
          return;
        }
        intent.active = true;
        suppressNextClickRef.current = true;
        sfx.playSelect();
        setSelectedCardUid(intent.inst.uid);
        setPhantomMode(false);
        setPhantomPickingClaim(false);
        setPhantomClaim(null);
        setPendingTargetRow(null);
        setChallengeTarget(null);
      }

      const vx = e.clientX - intent.lastX;
      intent.lastX = e.clientX;
      const tiltDeg = Math.max(-12, Math.min(12, vx * 0.7));
      const hoverTarget = findDropTarget(e.clientX, e.clientY, intent.card);

      setDragState({
        inst: intent.inst,
        card: intent.card,
        faction: intent.faction,
        x: e.clientX,
        y: e.clientY,
        tiltDeg,
        hoverTarget,
      });
    };

    const onPointerUp = (e: PointerEvent) => {
      const intent = dragIntentRef.current;
      dragIntentRef.current = null;
      if (!intent) return;
      if (!intent.active) return;

      const dropTarget = findDropTarget(e.clientX, e.clientY, intent.card);
      setDragState(null);
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);

      if (dropTarget) {
        dragCallbacksRef.current.placeCard(
          intent.inst,
          intent.card,
          dropTarget.seatId,
          dropTarget.row
        );
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  const handleHandPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    inst: CardInstance,
    card: CardDefinition,
    faction?: FactionDefinition
  ) => {
    if (!isMyTurn) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragIntentRef.current = {
      inst,
      card,
      faction,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      active: false,
    };
  };

  const handleTargetEnemyRow = (targetSeatId: string, targetRowKey: BoardRowKey) => {
    if (!selectedCardInst || !pendingTargetRow) return;
    onPlayCard({
      cardUid: selectedCardInst.uid,
      targetSeatId: pendingTargetRow.seatId,
      targetRow: pendingTargetRow.row,
      targetUnitSeatId: targetSeatId,
      targetUnitRow: targetRowKey,
    });
    setSelectedCardUid(null);
    setPendingTargetRow(null);
  };

  const handleRowClick = (seatId: string, row: BoardRowKey) => {
    if (!selectedCardInst || !selectedCardDef) return;
    if (pendingTargetRow && isRowTargetEffect && seatId !== state.viewerSeatId) {
      const rowUnits = state.board[seatId]?.[row] ?? [];
      const validCount = isTngSelected
        ? rowUnits.length
        : rowUnits.filter((c) => !c.faceDown).length;
      if (validCount > 0) {
        handleTargetEnemyRow(seatId, row);
      }
      return;
    }
    placeCardOnRow(selectedCardInst, selectedCardDef, seatId, row);
  };

  const handleTargetEnemyUnit = (
    targetCard: ClientBoardCard,
    targetRowKey?: BoardRowKey
  ) => {
    if (!selectedCardInst || !pendingTargetRow) return;
    const targetOwner =
      'ownerSeatId' in targetCard ? targetCard.ownerSeatId : oppSeatId;
    onPlayCard({
      cardUid: selectedCardInst.uid,
      targetSeatId: pendingTargetRow.seatId,
      targetRow: pendingTargetRow.row,
      targetCardUid: targetCard.uid,
      targetUnitSeatId: targetOwner || oppSeatId || undefined,
      targetUnitRow: targetRowKey,
    });
    setSelectedCardUid(null);
    setPendingTargetRow(null);
  };

  let stepBanner = 'Menunggu...';
  let stepStyle = 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]';
  if (state.phase === 'playing') {
    const allOppPassed =
      oppSeatIds.length > 0 && oppSeatIds.every((id) => state.players[id]?.passed);
    const deficit = leadOppScore - (myTotals?.total ?? 0);
    const passHint =
      allOppPassed && deficit >= 0
        ? ` • Butuh +${deficit + 1} poin untuk unggul`
        : '';

    if (!isMyTurn) {
      stepBanner = me?.passed
        ? 'Anda sudah Pass — menunggu lawan'
        : `Giliran ${state.players[state.activeSeatId ?? '']?.name ?? 'Lawan'}`;
      stepStyle = 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]';
    } else if (pendingTargetRow) {
      const seatHasTaunt = Boolean(
        oppBoard &&
          (oppBoard.front.some((c) => !c.faceDown && !c.locked && c.taunt) ||
            oppBoard.back.some((c) => !c.faceDown && !c.locked && c.taunt))
      );
      stepBanner =
        selectedCardDef?.effect === 'scorch_highest'
          ? 'Langkah 3/3: Klik kartu di baris lawan yang ingin di-Scorch'
          : selectedCardDef?.effect === 'destroy_enemy_row'
            ? 'Langkah 3/3: Klik kartu di baris lawan untuk MENGHANCURKAN seluruh barisnya!'
            : selectedCardDef?.effect === 'curse_transform'
              ? 'Langkah 3/3: Pilih unit terkuat di salah satu baris lawan untuk dikutuk'
            : selectedCardDef?.effect === 'consume_ally_choose'
              ? 'Langkah 3/3: Klik unit Anda sendiri yang akan dimakan (Consume)'
              : seatHasTaunt
                ? 'Langkah 3/3: Lawan memiliki TAUNT — wajib target unit Taunt!'
                : 'Langkah 3/3: Klik kartu lawan yang menyala sebagai target';
      stepStyle = 'bg-[#2B1212] border-[#7E2422] text-[#FFFDF7]';
    } else if (phantomPickingClaim) {
      stepBanner = cosmicMode
        ? 'Pilih klaim Phantom (Kuat ≥200 / Ringan ≤199)'
        : 'Pilih klaim Phantom (Kuat ≥6 / Ringan ≤5)';
      stepStyle = 'bg-[#1B1515] border-[#7E2422] text-[#FFFDF7]';
    } else if (selectedCardDef) {
      stepBanner =
        selectedCardDef.effect === 'weather_clear'
          ? 'Langkah 2/2: Klik baris mana saja yang menyala'
          : phantomMode
            ? 'Langkah 2/2: Klik baris sendiri untuk kartu tertutup'
            : 'Langkah 2/2: Klik baris yang menyala';
      stepStyle = 'bg-[#211B13] border-[#A6834B] text-[#FFFDF7]';
    } else if (me?.overclockActiveThisTurn) {
      stepBanner = `Overclock Aktif: Pilih kartu (${me.actionsRemainingThisTurn} aksi)${passHint}`;
      stepStyle = 'bg-[#1B1515] border-[#7E2422] text-[#FFFDF7]';
    } else {
      stepBanner = `Langkah 1/2: Pilih 1 kartu di tangan, atau Pass${passHint}`;
      stepStyle = 'bg-[#171C18] border-[#4B6352] text-[#FFFDF7]';
    }
  }

  const myLeader = myFaction?.leader;
  const leaderAvailable =
    isMyTurn &&
    Boolean(myLeader) &&
    (myLeader?.scope === 'match'
      ? !me?.leaderUsedInMatch
      : !me?.leaderUsedThisRound);

  // Desktop keyboard shortcuts for fast Duel play (1-9 select card, L leader, Space pass, Esc cancel)
  useEffect(() => {
    if (state.phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (pendingCardPick || phantomPickingClaim || state.banDraft) {
        return;
      }

      if (e.key === 'Escape') {
        if (pendingTargetRow || selectedCardUid || phantomMode || emoteOpen) {
          e.preventDefault();
          setPendingTargetRow(null);
          setSelectedCardUid(null);
          setPhantomMode(false);
          setPhantomClaim(null);
          setEmoteOpen(false);
        }
        return;
      }

      if (!isMyTurn || me?.passed) return;

      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const hand = me?.hand ?? [];
        const picked = hand[idx];
        if (picked) {
          e.preventDefault();
          setPendingTargetRow(null);
          setSelectedCardUid((prev) => (prev === picked.uid ? null : picked.uid));
        }
        return;
      }

      if (e.key === 'l' || e.key === 'L') {
        if (leaderAvailable) {
          e.preventDefault();
          vibrateTap();
          onUseLeaderSkill();
        }
        return;
      }

      if (e.key === ' ' && !pendingTargetRow) {
        if (round1PassLocked) return;
        e.preventDefault();
        vibrateTap();
        onPass();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.phase,
    state.banDraft,
    pendingCardPick,
    phantomPickingClaim,
    pendingTargetRow,
    selectedCardUid,
    phantomMode,
    emoteOpen,
    isMyTurn,
    me?.passed,
    me?.hand,
    leaderAvailable,
    onUseLeaderSkill,
    onPass,
  ]);

  const openLeaderTip = (el: HTMLElement, pinned: boolean) => {
    if (!myLeader) return;
    const rect = el.getBoundingClientRect();
    const tipWidth = 256;
    const x = Math.max(8, Math.min(window.innerWidth - tipWidth - 8, rect.left));
    const placeAbove = rect.bottom + 140 > window.innerHeight;
    const y = placeAbove
      ? Math.max(8, rect.top - 122)
      : Math.min(window.innerHeight - 130, rect.bottom + 6);
    setLeaderTipPos({ x, y, pinned });
  };

  const overclockAvailable =
    isMyTurn &&
    state.config.mechanics.overclock &&
    !me?.overclockUsedInMatch &&
    !me?.overclockActiveThisTurn &&
    (me?.hand?.length ?? 0) >= 2;

  const arenaDef = ARENAS[state.arena];

  const arenaBackdropStyle =
    state.arena === 'front_boost' || state.arena === 'blood_eclipse'
      ? {
          backgroundImage:
            'radial-gradient(ellipse 90% 45% at 50% 42%, rgba(224,109,107,0.14), transparent 72%)',
        }
      : state.arena === 'abyssal_library'
        ? {
            backgroundImage:
              'radial-gradient(ellipse 90% 45% at 50% 42%, rgba(168,85,247,0.14), transparent 72%)',
          }
        : state.arena === 'clockwork_citadel'
          ? {
              backgroundImage:
                'radial-gradient(ellipse 90% 45% at 50% 42%, rgba(217,119,6,0.14), transparent 72%)',
            }
          : state.arena === 'celestial_shrine'
            ? {
                backgroundImage:
                  'radial-gradient(ellipse 90% 45% at 50% 42%, rgba(56,189,248,0.14), transparent 72%)',
              }
      : state.arena === 'back_boost'
        ? {
            backgroundImage:
              'radial-gradient(ellipse 90% 45% at 50% 25%, rgba(56,189,248,0.11), transparent 72%)',
          }
        : state.arena === 'underdog'
          ? {
              backgroundImage:
                'radial-gradient(ellipse 90% 50% at 50% 50%, rgba(122,163,132,0.11), transparent 74%)',
            }
          : undefined;

  const previewUnitDef = dragState?.card ?? selectedCardDef;

  const getRowScorePreview = (
    seatId: string,
    row: BoardRowKey,
    cards: ClientBoardCard[],
    currentBreakdown: ReturnType<typeof computeSeatTotal>['front'] | null
  ): { delta: number; overloadTriggered: boolean; overloadPenalty: number; chainLabel?: string } | null => {
    if (
      !isMyTurn ||
      !previewUnitDef ||
      previewUnitDef.type !== 'unit' ||
      phantomMode ||
      seatId !== state.viewerSeatId ||
      !isRowLegalForCard(previewUnitDef, seatId, row)
    ) {
      return null;
    }
    const seatBoard = state.board[seatId];
    if (!seatBoard) return null;
    const phantomGhost: BoardCard = {
      uid: '__preview_ghost__',
      cardId: previewUnitDef.id,
      factionId: me?.factionId ?? '',
      ownerSeatId: seatId,
      faceDown: false,
      claim: null,
      power: previewUnitDef.power,
      element: previewUnitDef.element,
      overloadImmune: Boolean(previewUnitDef.overloadImmune),
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    };
    const simulated = computeRowBreakdown(
      [...cards, phantomGhost],
      row,
      seatBoard.weather[row],
      state.arena,
      state.config.mechanics
    );
    const curTotal = currentBreakdown?.total ?? 0;
    const ghostUnit = simulated.units.__preview_ghost__;
    const simPenalty =
      simulated.overloadTriggered && simulated.overloadedUid
        ? Math.abs(simulated.units[simulated.overloadedUid]?.overloadPenalty ?? 0)
        : 0;
    return {
      delta: simulated.total - curTotal,
      overloadTriggered: simulated.overloadTriggered,
      overloadPenalty: simPenalty,
      chainLabel: ghostUnit?.chainLabel,
    };
  };

  const renderRow = (
    seatId: string,
    row: BoardRowKey,
    label: string,
    cards: ClientBoardCard[],
    totals: ReturnType<typeof computeSeatTotal> | null
  ) => {
    const seatBoard = state.board[seatId];
    const rowBreakdown = totals ? totals[row] : null;
    const weather = seatBoard?.weather[row] ?? null;
    const scar = state.config.mechanics.scars
      ? seatBoard?.scars[row] ?? null
      : null;
    const legal = isRowLegal(seatId, row);
    const rowTargetValidCount = isTngSelected
      ? cards.length
      : cards.filter((c) => !c.faceDown).length;
    const canPickEnemyRow = Boolean(
      pendingTargetRow &&
        isRowTargetEffect &&
        seatId !== state.viewerSeatId &&
        rowTargetValidCount > 0
    );
    const isDropHovered =
      dragState?.hoverTarget?.seatId === seatId &&
      dragState?.hoverTarget?.row === row;
    const isEnemy = seatId !== displaySelfSeatId;
    const ownerFaction = state.players[seatId]
      ? state.factionsSnapshot[state.players[seatId].factionId]
      : undefined;
    const isFull = !loopActive && cards.length >= MAX_ROW_CARDS;
    const rowPreview = getRowScorePreview(seatId, row, cards, rowBreakdown);
    const sideAccent = isEnemy
      ? 'border-l-4 border-l-[#7E2422]'
      : 'border-l-4 border-l-[#4B6352]';

    return (
      <div
        data-drop-seat={seatId}
        data-drop-row={row}
        onClick={() => handleRowClick(seatId, row)}
        className={`relative shrink-0 lg:flex-1 board-row-lane rounded-[2px] px-2 sm:px-3 py-1.5 transition flex flex-col justify-between ${cards.length === 0 ? 'board-row-empty' : ''} ${sideAccent} ${
          canPickEnemyRow
            ? 'lane-drop-danger cursor-pointer'
            : isDropHovered
              ? 'lane-drop-hover cursor-pointer'
              : legal
                ? 'lane-drop-legal cursor-pointer'
                : `tabletop-lane ${getRowWeatherTone(weather)}`
        }`}
      >
        <RowWeatherFX weather={weather} fxEnabled={fxEnabled} />
        {legal && !canPickEnemyRow && (
          <div className="pointer-events-none absolute top-1 right-2 z-20">
            <span
              className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 font-display text-[9px] font-bold uppercase tracking-[0.16em] shadow ${
                isDropHovered
                  ? 'bg-[#FFFDF7] text-[#141313]'
                  : 'bg-[#6A1B1A]/95 border border-[#C9A66B] text-[#FFFDF7]'
              }`}
            >
              {isDropHovered ? '◆ Lepaskan Di Sini' : '+ Taruh Di Sini'}
            </span>
          </div>
        )}
        {canPickEnemyRow && (
          <div className="relative z-20 mb-1 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#7E2422] border border-[#C9A66B]/75 text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] shadow animate-pulse">
              Klik untuk {selectedCardDef?.effect === 'destroy_enemy_row' ? 'Hanguskan' : 'Scorch'} Baris Ini ({rowTargetValidCount})
            </span>
          </div>
        )}
        {/* Cards Row (Positioned at top with clean headroom, Info Strip below) */}
        <div
          className={`relative z-10 flex items-center overflow-x-auto overflow-y-hidden slim-scroll pt-1 pb-1 px-0.5 flex-1 ${
            cards.length > MAX_ROW_CARDS ? 'gap-1' : 'gap-1.5'
          }`}
        >
          {cards.length === 0 &&
          !vanishedGhosts.some((g) => g.seatId === seatId && g.row === row) ? (
            <div className="text-[11px] font-quill italic text-[#5F5F5F] pl-1">
              {legal ? 'Seret atau klik kartu ke baris ini...' : 'Baris kosong'}
            </div>
          ) : (
            <>
              {cards.flatMap((card, idx) => {
              const items = [
                <BoardCardItem
                  key={card.uid}
                  card={card}
                  factionsSnapshot={state.factionsSnapshot}
                  breakdown={rowBreakdown?.units[card.uid]}
                  combatFloats={combatFloats[card.uid]}
                  highlighted={card.uid === highlightedUid}
                  targetable={(() => {
                    if (!pendingTargetRow || card.faceDown || card.hidden) return false;
                    if (isCosmicProtectedCard(card)) return false;
                    if (selectedCardDef?.effect === 'consume_ally_choose') {
                      return !isEnemy;
                    }
                    if (!isEnemy) return false;
                    if (selectedCardDef?.effect === 'curse_transform') {
                      const scoreOf = (unit: BoardCard) =>
                        rowBreakdown?.units[unit.uid]?.total ??
                        unit.power +
                          unit.permanentBonus +
                          unit.revealBonus +
                          (unit.tempPower ?? 0);
                      const eligibleUnits = cards.filter(
                        (unit): unit is BoardCard =>
                          !unit.faceDown &&
                          !unit.hidden &&
                          !unit.immune &&
                          !isUniqueProtectedTarget(unit)
                      );
                      if (eligibleUnits.length === 0) return false;
                      const strongestScore = Math.max(...eligibleUnits.map(scoreOf));
                      const hasActiveTaunt = Boolean(
                        seatBoard &&
                          (seatBoard.front.some(
                            (unit) => !unit.faceDown && !unit.locked && unit.taunt
                          ) ||
                            seatBoard.back.some(
                              (unit) => !unit.faceDown && !unit.locked && unit.taunt
                            ))
                      );
                      return (
                        !card.immune &&
                        !isUniqueProtectedTarget(card) &&
                        (hasActiveTaunt
                          ? Boolean(!card.locked && card.taunt)
                          : scoreOf(card) >= strongestScore)
                      );
                    }
                    if (selectedCardDef?.effect === 'seize_unit_choose') {
                      if (isUniqueProtectedTarget(card)) return false;
                    }
                    if (
                      selectedCardDef?.effect === 'scorch_highest' ||
                      selectedCardDef?.effect === 'destroy_enemy_row' ||
                      selectedCardDef?.effect === 'piercing_row_scorch' ||
                      selectedCardDef?.effect === 'cleaner_row_execute' ||
                      selectedCardDef?.effect === 'shuten_mass_execute' ||
                      selectedCardDef?.effect === 'lock_row_all' ||
                      selectedCardDef?.effect === 'push_enemy_row'
                    ) {
                      return true;
                    }
                    const hasActiveTaunt = Boolean(
                      seatBoard &&
                        (seatBoard.front.some((c) => !c.faceDown && !c.locked && c.taunt) ||
                          seatBoard.back.some((c) => !c.faceDown && !c.locked && c.taunt))
                    );
                    if (hasActiveTaunt) {
                      return Boolean(!card.locked && card.taunt);
                    }
                    return !card.immune;
                  })()}
                  onTargetClick={(c) => handleTargetEnemyUnit(c, row)}
                  onNonTargetClick={
                    pendingTargetRow
                      ? (c) => {
                          if (selectedCardDef?.effect === 'consume_ally_choose') {
                            if (isEnemy) {
                              showTargetReject('Efek Consume hanya dapat memakan unit Anda sendiri.');
                            } else if (c.faceDown || c.hidden) {
                              showTargetReject('Unit yang tertutup tidak dapat di-Consume.');
                            } else if (isCosmicProtectedCard(c)) {
                              showTargetReject('Entitas kosmik tidak dapat dimakan (Consume).');
                            }
                            return;
                          }
                          if (!isEnemy) {
                            showTargetReject('Klik kartu di baris lawan yang bercahaya merah sebagai target.');
                            return;
                          }
                          if (c.faceDown || c.hidden) {
                            showTargetReject('Kartu Phantom yang masih tertutup tidak dapat ditarget langsung.');
                            return;
                          }
                          if (isCosmicProtectedCard(c)) {
                            showTargetReject('Entitas kosmik kebal dari semua skill non-The Null.');
                            return;
                          }
                          if (
                            (selectedCardDef?.effect === 'seize_unit_choose' ||
                              selectedCardDef?.effect === 'curse_transform') &&
                            isUniqueProtectedTarget(c)
                          ) {
                            showTargetReject('Unit unik / sekali per pertandingan tidak dapat direbut atau dikutuk.');
                            return;
                          }
                          const hasTaunt = Boolean(
                            seatBoard &&
                              (seatBoard.front.some((u) => !u.faceDown && !u.locked && u.taunt) ||
                                seatBoard.back.some((u) => !u.faceDown && !u.locked && u.taunt))
                          );
                          if (hasTaunt && (c.locked || !c.taunt)) {
                            showTargetReject('Lawan memiliki unit TAUNT aktif — wajib target unit TAUNT terlebih dahulu!');
                            return;
                          }
                          if (c.immune) {
                            showTargetReject('Unit ini memiliki status Immune (Kebal) sehingga tidak bisa ditarget.');
                            return;
                          }
                          if (selectedCardDef?.effect === 'curse_transform') {
                            showTargetReject('Kutukan Jade Emperor hanya dapat menargetkan unit terkuat di barisnya.');
                          }
                        }
                      : undefined
                  }
                  canChallenge={
                    !pendingTargetRow &&
                    isEnemy &&
                    isMyTurn &&
                    state.config.mechanics.phantom &&
                    card.faceDown === true
                  }
                  onChallengeClick={(c) =>
                    setChallengeTarget({ seatId, card: c })
                  }
                  canActivateOrder={
                    !isEnemy &&
                    isMyTurn &&
                    !pendingTargetRow &&
                    !card.faceDown &&
                    !card.locked &&
                    Boolean(card.orderReady) &&
                    !card.orderUsed
                  }
                  onActivateOrder={(uid) =>
                    onActivateOrder(uid, oppSeatId || undefined)
                  }
                  inspected={inspectedData?.uid === card.uid}
                  isEnemy={isEnemy}
                  ownerFaction={ownerFaction}
                  fxEnabled={fxEnabled}
                  onInspect={(c, b, openDrawer) => {
                    setInspectedData({ uid: c.uid, card: c, breakdown: b });
                    if (openDrawer) setMobileDrawer('inspect');
                  }}
                />,
              ];

              const nextCard = idx < cards.length - 1 ? cards[idx + 1] : null;
              if (
                state.config.mechanics.link &&
                nextCard &&
                !card.faceDown &&
                !nextCard.faceDown &&
                !('hidden' in card && card.hidden) &&
                !('hidden' in nextCard && nextCard.hidden)
              ) {
                const chain = getElementChain(card.element, nextCard.element);
                if (chain) {
                  const colA = ELEMENT_META[card.element]?.color ?? '#D4A351';
                  const colB = ELEMENT_META[nextCard.element]?.color ?? '#7AA384';
                  const isLink = chain.kind === 'link';
                  items.push(
                    <div
                      key={`chain_${card.uid}_${nextCard.uid}`}
                      title={`${chain.label} (+${chain.bonus} poin)`}
                      className="-mx-2.5 z-20 shrink-0 flex flex-col items-center justify-center pointer-events-auto select-none"
                    >
                      <div
                        className="w-6 h-0.5 rounded-full"
                        style={{
                          background: `linear-gradient(90deg, ${colA}, ${colB})`,
                          boxShadow: `0 0 8px ${colA}`,
                        }}
                      />
                      <div
                        className={`-mt-2.5 w-5 h-5 rounded-full border flex items-center justify-center shadow-md ${
                          fxEnabled ? 'animate-chain-pulse' : ''
                        }`}
                        style={{
                          backgroundColor: '#141313',
                          borderColor: isLink ? '#7AA384' : '#D4A351',
                          color: isLink ? '#7AA384' : '#D4A351',
                          boxShadow: `0 0 10px ${colA}88`,
                        }}
                      >
                        {isLink ? (
                          <Link2 className="w-2.5 h-2.5" />
                        ) : (
                          <Zap className="w-2.5 h-2.5" />
                        )}
                      </div>
                      <span
                        className="text-[8px] font-mono font-bold px-1 rounded bg-[#141313]/90 leading-tight mt-0.5"
                        style={{ color: isLink ? '#7AA384' : '#D4A351' }}
                      >
                        +{chain.bonus}
                      </span>
                    </div>
                  );
                }
              }

              return items;
            })}
              {vanishedGhosts
                .filter((g) => g.seatId === seatId && g.row === row)
                .map((ghost) => (
                  <CardRemovalGhost key={ghost.id} ghost={ghost} />
                ))}
            </>
          )}
        </div>

        {/* Row Info Strip Below Cards (label, weather, scar, OL, count, score) */}
        <div className="relative z-10 flex items-center justify-between gap-1.5 shrink-0 border-t border-[#C9A66B]/15 pt-1 mt-0.5">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="font-display text-[10px] sm:text-xs uppercase tracking-[0.14em] text-[#C9A66B]/90 truncate">
              {label}
            </span>
            {renderWeatherPill(weather, cosmicMode)}
            {scar && (
              <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-[#C9A66B]/15 text-[#EFE6D5] border border-[#C9A66B]/55">
                <Sparkles className="w-2.5 h-2.5 text-[#C9A66B]" />
                {ELEMENT_META[scar]?.label ?? scar}
              </span>
            )}
            {rowBreakdown?.overloadTriggered ? (
              <span
                title={`Baris melebihi batas ${rowBreakdown.overloadThreshold} (total mentah ${rowBreakdown.rawTotal})`}
                className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-[#7E2422] border border-[#C9A66B]/60 text-[#FFFDF7]"
              >
                <Zap className="w-2.5 h-2.5 text-[#EFE6D5]" />
                OL -{rowBreakdown.overloadedUid ? Math.abs(rowBreakdown.units[rowBreakdown.overloadedUid]?.overloadPenalty ?? 0) : 0}
              </span>
            ) : (
              rowBreakdown &&
              state.config.mechanics.overload &&
              rowBreakdown.rawTotal >= Math.floor(rowBreakdown.overloadThreshold * 0.8) && (
                <span
                  title={`Mendekati batas Overload (${rowBreakdown.overloadThreshold})`}
                  className="inline-flex items-center gap-0.5 text-[9px] font-display font-semibold px-1.5 py-0.5 rounded-[2px] bg-[#241910] border border-[#C9A66B]/60 text-[#EFE6D5]"
                >
                  <Zap className="w-2.5 h-2.5 text-[#C9A66B]" />
                  {rowBreakdown.rawTotal}/{rowBreakdown.overloadThreshold}
                </span>
              )
            )}
            {legal && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#FFFDF7] animate-pulse">
                <CrimsonStar className="w-2 h-2" />
                {rowPreview ? (
                  <span
                    className={`font-mono px-1.5 py-0.2 rounded border ${
                      rowPreview.overloadTriggered
                        ? 'bg-[#7E2422] border-[#FCA5A5] text-[#FFFDF7]'
                        : 'bg-[#1B2A1E] border-[#7AA384] text-[#BBF7D0]'
                    }`}
                  >
                    {rowPreview.delta >= 0 ? `+${rowPreview.delta}` : rowPreview.delta}
                    {rowPreview.chainLabel ? ` (${rowPreview.chainLabel})` : ''}
                    {rowPreview.overloadTriggered && rowPreview.overloadPenalty > 0
                      ? ` ⚠ OL -${rowPreview.overloadPenalty}`
                      : ''}
                  </span>
                ) : (
                  'Klik di sini'
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {cards.length > MAX_ROW_CARDS && (
              <span className="text-[8px] font-semibold px-1 py-0.5 rounded bg-[#2B1830] text-[#F5D0FE] border border-[#E879F9]/50 leading-none">
                Geser →
              </span>
            )}
            <span
              className={`text-[9px] font-display font-semibold px-1.5 py-0.5 rounded-[2px] leading-none ${
                isFull
                  ? 'bg-[#7E2422]/85 text-[#FFFDF7]'
                  : 'text-[#D9D2C5]/65'
              }`}
              title={`Batas baris: ${cards.length} dari ${loopActive ? '∞' : MAX_ROW_CARDS} kartu`}
            >
              {loopActive
                ? `${cards.length}/∞`
                : isFull
                  ? `PENUH ${cards.length}/${MAX_ROW_CARDS}`
                  : `${cards.length}/${MAX_ROW_CARDS}`}
            </span>
            <span className="font-display text-base sm:text-lg font-bold text-[#EFE6D5] border-l border-[#C9A66B]/35 pl-2 leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
              {rowBreakdown?.hasInfinite ? '∞' : rowBreakdown?.total ?? 0}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      style={arenaBackdropStyle}
      className="relative h-[100dvh] overflow-hidden w-full tabletop-surface text-[#EFE6D5] flex flex-col landscape:flex-row lg:flex-row"
    >
      <CosmicAmbientOverlay
        activeWeathers={activeWeathers}
        dominantElement={dominantElement}
        intensity={cosmicIntensity}
        surgeTick={surgeTick}
        fxEnabled={fxEnabled}
      />
      {/* Mobile Portrait 2-Row Compact Top HUD (Zero Overlap at 360px+) */}
      <header className="landscape:hidden lg:hidden sticky top-0 z-30 bg-[#12100F]/96 border-b border-[#C9A66B]/30 px-2.5 py-2 space-y-1.5">
        {/* Row 1: Round + Arena + Opponent + Utility Icons */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-gothic text-sm px-2 py-0.5 rounded-[2px] bg-[#1A1615] border border-[#C9A66B]/55 text-[#EFE6D5] shrink-0">
              R{state.round}
            </span>
            {state.phase === 'playing' && turnCountdown > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 ${
                  turnCountdown <= 10
                    ? 'bg-[#551414] border-[#E06D6B] text-[#FCA5A5] animate-pulse'
                    : 'bg-[#1A1717] border-[#A6834B]/70 text-[#FDE68A]'
                }`}
                title="Batas waktu giliran online"
              >
                <Timer className="w-3 h-3" />
                {turnCountdown}s
              </span>
            )}
            <span
              className="text-[11px] font-semibold text-[#D9D9D9] truncate"
              title={arenaDef.description}
            >
              {arenaDef.name}
            </span>
            {state.cosmicAnomaly && COSMIC_ANOMALIES[state.cosmicAnomaly] && (
              <span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0"
                style={{
                  borderColor: COSMIC_ANOMALIES[state.cosmicAnomaly].color,
                  color: COSMIC_ANOMALIES[state.cosmicAnomaly].color,
                  backgroundColor: `${COSMIC_ANOMALIES[state.cosmicAnomaly].color}1A`,
                }}
                title={`${COSMIC_ANOMALIES[state.cosmicAnomaly].name}: ${COSMIC_ANOMALIES[state.cosmicAnomaly].description}`}
              >
                {COSMIC_ANOMALIES[state.cosmicAnomaly].badge}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {opp && (
              <div className="flex items-center gap-1.5 bg-[#1B1717] border border-[#551414] rounded px-2 py-0.5 text-[11px]">
                <span className="font-gothic text-sm truncate max-w-[70px]">
                  {opp.name}
                </span>
                {opp.passed && (
                  <span className="px-1 rounded bg-[#7E2422] text-[9px] font-bold">
                    PASS
                  </span>
                )}
                <span className="text-[#D9D9D9]/75 text-[10px]">
                  ({opp.handCount})
                </span>
                <span className="font-gothic text-base text-[#FFFDF7] border-l border-[#551414] pl-1.5 leading-none">
                  {oppTotals?.hasInfinite ? '∞' : oppTotals?.total ?? 0}
                </span>
              </div>
            )}

            <AudioMixerButton placement="down" />
            <CompactGameMenu>
              <div className="flex items-center justify-between gap-2 rounded border border-[#3C3C3C] bg-[#1A1717] px-2 py-1.5 text-[10px] text-[#D9D9D9]">
                <span>Rotasi & layar</span>
                <ScreenOrientationControl />
              </div>
              <button
                type="button"
                onClick={() =>
                  fsActive ? void exitFullscreen() : void enterFullscreenLandscape()
                }
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                {fsActive ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                {fsActive ? 'Keluar layar penuh' : 'Layar penuh lanskap'}
              </button>
              <button
                type="button"
                onClick={toggleFx}
                className="flex w-full items-center gap-2 rounded-[2px] px-2.5 py-2 text-left text-xs text-[#EFE6D5] hover:bg-[#2B2222]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#C9A66B]" />
                Grafis: {gameSettings.graphicsQuality.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="flex w-full items-center gap-2 rounded-[2px] px-2.5 py-2 text-left text-xs text-[#C9A66B] hover:bg-[#2B2222]"
              >
                <Settings className="h-3.5 w-3.5" />
                Pengaturan Lengkap
              </button>
              <button
                type="button"
                onClick={() => setBgmOn(sfx.toggleBgm())}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                <Music className="h-3.5 w-3.5" />
                {bgmOn ? 'Matikan musik' : 'Nyalakan musik'}
              </button>
              <button
                type="button"
                onClick={() => setMuted(sfx.toggleMuted())}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                {muted ? 'Nyalakan efek suara' : 'Matikan efek suara'}
              </button>
              <button
                type="button"
                onClick={() => setEmoteOpen((isOpen) => !isOpen)}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Emote cepat
              </button>
              <button
                type="button"
                onClick={() => setMobileDrawer((drawer) => (drawer === 'log' ? 'none' : 'log'))}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                <ScrollText className="h-3.5 w-3.5" />
                Riwayat aksi
              </button>
              <button
                type="button"
                onClick={() => setShowHowToPlay(true)}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Panduan bermain
              </button>
              <button
                type="button"
                onClick={() => setExitModalOpen(true)}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#FCA5A5] hover:bg-[#551414]/50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar dari duel
              </button>
            </CompactGameMenu>
          </div>
        </div>

        {/* Row 2: Own Status + Leader + Overclock + Pass */}
        {me && (
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5">
                {[0, 1].map((g) => (
                  <Gem
                    key={g}
                    className={`w-3 h-3 ${
                      g < me.gems
                        ? 'text-[#7E2422] fill-[#7E2422]'
                        : 'text-[#3C3C3C]'
                    }`}
                  />
                ))}
              </div>
              <span className="font-gothic text-base text-[#FFFDF7] leading-none">
                {myTotals?.hasInfinite ? '∞' : myTotals?.total ?? 0}
              </span>
              <span className="text-[10px] text-[#D9D9D9]/75">
                Deck {me.deckCount}
              </span>
              <button
                type="button"
                onClick={() => setGraveyardOpen(true)}
                className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.2 rounded bg-[#1A1717] border border-[#551414]/80 text-[#C084FC]"
                title="Lihat isi kuburan kartu"
              >
                <Skull className="w-2.5 h-2.5" />
                {me.discardCount}
              </button>
              {me.chronoDebt > 0 && (
                <span className="text-[9px] px-1.5 rounded-full bg-[#3C3C3C]">
                  -{me.chronoDebt}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {myLeader && (
                <div
                  className="inline-flex items-center gap-0.5"
                  onMouseEnter={(e) => openLeaderTip(e.currentTarget, false)}
                  onMouseLeave={() =>
                    setLeaderTipPos((p) => (p?.pinned ? p : null))
                  }
                >
                  <button
                    type="button"
                    disabled={!leaderAvailable}
                    onClick={() => { vibrateTap(); onUseLeaderSkill(); }}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium border bg-[#1A1717] border-[#A6834B]/70 text-[#FFFDF7] disabled:opacity-40"
                  >
                    <Crown className="w-3 h-3 text-[#A6834B]" />
                    <span className="max-w-[78px] truncate">
                      {myLeader.skillName}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (leaderTipPos?.pinned) {
                        setLeaderTipPos(null);
                      } else {
                        openLeaderTip(e.currentTarget, true);
                      }
                    }}
                    className="p-1 rounded border border-[#3C3C3C] bg-[#1A1717] text-[#A6834B]"
                    title="Lihat deskripsi skill"
                  >
                    <Info className="w-3 h-3" />
                  </button>
                </div>
              )}
              {state.config.mechanics.overclock && (
                <button
                  type="button"
                  disabled={!overclockAvailable}
                  onClick={onActivateOverclock}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium border bg-[#1A1717] border-[#7E2422] text-[#FFFDF7] disabled:opacity-40"
                >
                  <Timer className="w-3 h-3 text-[#7E2422]" />
                  OC
                </button>
              )}
              <button
                type="button"
                disabled={
                  !isMyTurn ||
                  loopActive ||
                  round1PassLocked
                }
                onClick={() => { vibrateTap(); onPass(); }}
                title={
                  loopActive
                    ? 'Pass terkunci selama Loop Abadi — panggil The Null untuk memutus Loop'
                    : round1PassLocked
                      ? 'Tidak dapat Pass di Ronde 1 — mainkan kartu di tangan Anda'
                      : 'Pass Ronde'
                }
                className="wax-seal-btn disabled:opacity-45 disabled:grayscale font-semibold px-3 py-1 text-[11px] uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
              >
                {loopActive
                  ? 'Terkunci ∞'
                  : round1PassLocked
                    ? 'Terkunci R1'
                    : me.passed
                      ? 'Pass'
                      : 'Pass'}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Desktop & Mobile-Landscape Left Tactical Sidebar */}
      <aside className="hidden landscape:flex lg:flex shrink-0 bg-gradient-to-b from-[#171314] via-[#141313] to-[#110F10] border-r border-[#A6834B]/35 px-2.5 py-2 w-40 sm:w-48 lg:w-56 xl:w-60 h-[100dvh] flex-col justify-between gap-2 overflow-y-auto slim-scroll">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-1 border-b border-[#551414]/60 pb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-quill italic uppercase tracking-widest text-[#D4A351] truncate">
                Medan Duel
              </span>
              {state.phase === 'playing' && turnCountdown > 0 && (
                <span
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 ${
                    turnCountdown <= 10
                      ? 'bg-[#551414] border-[#E06D6B] text-[#FCA5A5]'
                      : 'bg-[#1A1717] border-[#A6834B]/70 text-[#FDE68A]'
                  }`}
                  title="Batas waktu giliran online"
                >
                  <Timer className="w-2.5 h-2.5" />
                  {turnCountdown}s
                </span>
              )}
            </div>

            <div className="shrink-0 flex items-center gap-1.5">
              <AudioMixerButton placement="down" />
              <CompactGameMenu>
                <div className="flex items-center justify-between gap-2 rounded border border-[#3C3C3C] bg-[#1A1717] px-2 py-1.5 text-[10px] text-[#D9D9D9]">
                  <span>Rotasi &amp; layar</span>
                  <div className="flex items-center gap-1">
                    <ScreenOrientationControl />
                    <button
                      type="button"
                      onClick={() =>
                        fsActive
                          ? void exitFullscreen()
                          : void enterFullscreenLandscape()
                      }
                      className="p-1 rounded bg-[#141313] hover:bg-[#2B2222] border border-[#3C3C3C] text-[#D9D9D9] cursor-pointer"
                      title={fsActive ? 'Keluar Layar Penuh' : 'Layar Penuh Landscape'}
                    >
                      {fsActive ? (
                        <Minimize2 className="w-3 h-3" />
                      ) : (
                        <Maximize2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={toggleFx}
                    className="flex w-full min-w-0 items-center gap-1.5 rounded-[2px] px-2 py-2 text-left text-[10px] leading-tight text-[#EFE6D5] hover:bg-[#2B2222] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C9A66B]" />
                    GFX: {gameSettings.graphicsQuality.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    className="flex w-full min-w-0 items-center gap-1.5 rounded-[2px] px-2 py-2 text-left text-[10px] leading-tight text-[#C9A66B] hover:bg-[#2B2222] cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5 shrink-0 text-[#C9A66B]" />
                    Pengaturan
                  </button>
                  <button
                    type="button"
                    onClick={() => setBgmOn(sfx.toggleBgm())}
                    className={`flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight hover:bg-[#2B2222] cursor-pointer ${
                      bgmOn ? 'text-[#FDE68A]' : 'text-[#D9D9D9]'
                    }`}
                  >
                    <Music className="h-3.5 w-3.5 shrink-0 text-[#D4A351]" />
                    {bgmOn ? 'Musik: ON' : 'Musik: OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted(sfx.toggleMuted())}
                    className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222] cursor-pointer"
                  >
                    {muted ? (
                      <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#FCA5A5]" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {muted ? 'Suara: OFF' : 'Suara: ON'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmoteOpen((o) => !o)}
                    className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222] cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#D4A351]" />
                    Emote cepat
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMobileDrawer((d) => (d === 'log' ? 'none' : 'log'))
                    }
                    className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222] cursor-pointer"
                  >
                    <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#A6834B]" />
                    Riwayat aksi
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHowToPlay(true)}
                    className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222] cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#D4A351]" />
                    Panduan duel
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setExitModalOpen(true)}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#FCA5A5] hover:bg-[#551414]/50 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar dari duel
                </button>
              </CompactGameMenu>
            </div>
          </div>

          <div className="flex items-start gap-2 min-w-0">
            <ThornyMedallion size="sm">R{state.round}</ThornyMedallion>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-gothic text-sm text-[#FFFDF7] leading-tight truncate">
                  {arenaDef.name}
                </span>
                {state.config.allOfOne && (
                  <span className="px-1.5 py-0.2 rounded bg-[#D4A351] text-[#141313] text-[8px] font-bold shrink-0">
                    ✦ ALL OF ONE
                  </span>
                )}
                {state.cosmicAnomaly && COSMIC_ANOMALIES[state.cosmicAnomaly] && (
                  <span
                    className="px-1.5 py-0.2 rounded border text-[8px] font-bold shrink-0"
                    style={{
                      borderColor: COSMIC_ANOMALIES[state.cosmicAnomaly].color,
                      color: COSMIC_ANOMALIES[state.cosmicAnomaly].color,
                      backgroundColor: `${COSMIC_ANOMALIES[state.cosmicAnomaly].color}1A`,
                    }}
                    title={`${COSMIC_ANOMALIES[state.cosmicAnomaly].name}: ${COSMIC_ANOMALIES[state.cosmicAnomaly].description}`}
                  >
                    {COSMIC_ANOMALIES[state.cosmicAnomaly].badge}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#D9D9D9]/75 line-clamp-2 leading-snug mt-0.5">
                {state.cosmicAnomaly && COSMIC_ANOMALIES[state.cosmicAnomaly]
                  ? `${COSMIC_ANOMALIES[state.cosmicAnomaly].name}: ${COSMIC_ANOMALIES[state.cosmicAnomaly].description}`
                  : arenaDef.description}
              </div>
            </div>
          </div>

          {opp && (
            <div className="border-l-2 border-[#7E2422] bg-[#161212]/90 pl-2.5 pr-2 py-1.5 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <div className="font-display text-xs uppercase tracking-[0.08em] text-[#EFE6D5] truncate leading-none">
                    {opp.name}
                  </div>
                  {oppFaction && (
                    <div className="text-[10px] font-quill italic text-[#D9D2C5]/70 truncate mt-0.5">
                      {oppFaction.authorName}
                    </div>
                  )}
                </div>
                <span className="font-display text-lg font-bold text-[#EFE6D5] leading-none">
                  {oppTotals?.hasInfinite ? '∞' : oppTotals?.total ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 text-[10px] text-[#D9D9D9]/80">
                <div className="flex items-center gap-0.5">
                  {[0, 1].map((g) => (
                    <Gem
                      key={g}
                      className={`w-3 h-3 ${
                        g < opp.gems
                          ? 'text-[#7E2422] fill-[#7E2422]'
                          : 'text-[#3C3C3C]'
                      }`}
                    />
                  ))}
                </div>
                <span>Tangan: {opp.handCount}</span>
                {opp.passed && (
                  <span className="px-1.5 rounded-full bg-[#7E2422] text-[#FFFDF7] font-bold">
                    PASS
                  </span>
                )}
              </div>
              {!opp.isBot && !opp.connected && (
                <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#551414]/60">
                  <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-[#FDE68A]">
                    <WifiOff className="w-2.5 h-2.5" />
                    Terputus...
                  </span>
                  {me?.isHost && onKickPlayer && (
                    confirmKickSeatId === opp.seatId ? (
                      <button
                        type="button"
                        onClick={() => {
                          onKickPlayer(opp.seatId);
                          setConfirmKickSeatId(null);
                        }}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#7E2422] text-[#FFFDF7] text-[9px] font-bold cursor-pointer"
                      >
                        <UserX className="w-2.5 h-2.5" />
                        Yakin Kick?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmKickSeatId(opp.seatId)}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#141313] border border-[#7E2422] text-[#FCA5A5] text-[9px] font-semibold cursor-pointer"
                      >
                        <UserX className="w-2.5 h-2.5" />
                        Kick
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          )}

          {me && (
            <div className="border-l-2 border-[#C9A66B] bg-[#171412]/90 pl-2.5 pr-2 py-1.5 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <div className="font-display text-xs uppercase tracking-[0.08em] text-[#FFFDF7] truncate leading-none flex items-center gap-1">
                    <PlayerRankBadge size="xs" />
                    <span className="truncate">{me.name}</span>
                  </div>
                  {myFaction && (
                    <div className="text-[10px] font-quill italic text-[#C9A66B]/85 truncate mt-0.5">
                      {myFaction.authorName}
                    </div>
                  )}
                </div>
                <span className="font-display text-lg font-bold text-[#C9A66B] leading-none">
                  {myTotals?.hasInfinite ? '∞' : myTotals?.total ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 text-[10px] text-[#D9D9D9]/80">
                <div className="flex items-center gap-0.5">
                  {[0, 1].map((g) => (
                    <Gem
                      key={g}
                      className={`w-3 h-3 ${
                        g < me.gems
                          ? 'text-[#7E2422] fill-[#7E2422]'
                          : 'text-[#3C3C3C]'
                      }`}
                    />
                  ))}
                </div>
                <span>Deck: {me.deckCount}</span>
                <button
                  type="button"
                  onClick={() => setGraveyardOpen(true)}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#141313] hover:bg-[#241B24] border border-[#551414]/80 text-[#C084FC] cursor-pointer"
                  title="Lihat kartu di Kuburan"
                >
                  <Skull className="w-2.5 h-2.5" />
                  <span>{me.discardCount}</span>
                </button>
                {me.chronoDebt > 0 && (
                  <span className="px-1.5 rounded-full bg-[#3C3C3C] text-[#FFFDF7]">
                    -{me.chronoDebt}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {me && (
          <div className="flex flex-col gap-1.5 shrink-0">
            {myLeader && (
              <div
                className="flex items-stretch gap-1"
                onMouseEnter={(e) => openLeaderTip(e.currentTarget, false)}
                onMouseLeave={() =>
                  setLeaderTipPos((p) => (p?.pinned ? p : null))
                }
              >
                <button
                  type="button"
                  disabled={!leaderAvailable}
                  onClick={() => { vibrateTap(); onUseLeaderSkill(); }}
                  className="flex-1 min-w-0 inline-flex items-center justify-between gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-[#1A1717] hover:bg-[#241E1E] border-[#A6834B]/70 text-[#FFFDF7]"
                >
                  <span className="inline-flex items-center gap-1 truncate">
                    <Crown className="w-3 h-3 text-[#A6834B] shrink-0" />
                    <span className="truncate">{myLeader.skillName}</span>
                  </span>
                  <span className="text-[9px] text-[#D9D9D9]/75 shrink-0">
                    {myLeader.scope === 'match'
                      ? me.leaderUsedInMatch
                        ? 'Habis'
                        : '1x'
                      : me.leaderUsedThisRound
                        ? 'Pakai'
                        : '1x/R'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (leaderTipPos?.pinned) {
                      setLeaderTipPos(null);
                    } else {
                      openLeaderTip(e.currentTarget, true);
                    }
                  }}
                  className="shrink-0 px-1.5 rounded-md border border-[#3C3C3C] hover:border-[#A6834B] bg-[#1A1717] text-[#A6834B] cursor-pointer flex items-center justify-center"
                  title="Cek deskripsi skill pemimpin"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {state.config.mechanics.overclock && (
              <button
                type="button"
                disabled={!overclockAvailable}
                onClick={onActivateOverclock}
                className="inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-[#1A1717] hover:bg-[#551414]/40 border-[#7E2422] text-[#FFFDF7]"
              >
                <Timer className="w-3 h-3 text-[#7E2422]" />
                <span>Overclock</span>
              </button>
            )}

            <button
              type="button"
              disabled={
                !isMyTurn ||
                loopActive ||
                round1PassLocked
              }
              onClick={() => { vibrateTap(); onPass(); }}
              title={
                loopActive
                  ? 'Pass terkunci selama Loop Abadi — panggil The Null untuk memutus Loop'
                  : round1PassLocked
                    ? 'Tidak dapat Pass di Ronde 1 — mainkan kartu di tangan Anda'
                    : 'Pass Ronde'
              }
              className="wax-seal-btn disabled:opacity-45 disabled:grayscale font-gothic tracking-wider px-4 py-2 text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {loopActive
                ? 'Pass Terkunci (Loop ∞)'
                : round1PassLocked
                  ? 'Pass Terkunci (Ronde 1)'
                  : me.passed
                    ? 'Sudah Pass'
                    : 'Segel Pass Ronde'}
            </button>
          </div>
        )}
      </aside>

      {/* Center Arena + Hand (Scrollable rows in short landscape so cards NEVER get cut off!) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col px-2 sm:px-3 py-1.5 gap-1.5 relative">
        <MythicCutInOverlay
          event={lastServerEvent}
          factionsSnapshot={state.factionsSnapshot}
          fxEnabled={fxEnabled && gameSettings.cutInEnabled}
        />
        <CombatSkillVfxLayer
          event={lastServerEvent}
          factionsSnapshot={state.factionsSnapshot}
          affectedCardUids={Object.keys(combatFloats)}
          fxEnabled={fxEnabled}
        />
        {!isSpectator && me && (
          <RelicBar
            activeRelic={me.activeRelic}
            relicChoices={me.relicChoices}
            onPickRelic={onPickRelic}
          />
        )}
        {isSpectator && (
          <div className="shrink-0 rounded-md bg-[#1B1726]/95 border border-[#A6834B] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FDE68A]">
            <span className="font-semibold">
              Mode Penonton (Live) — Kartu tangan pemain dirahasiakan.
            </span>
            <button
              type="button"
              onClick={onLeave}
              className="rounded border border-[#7E2422] bg-[#2B1212] hover:bg-[#551414] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFFDF7] cursor-pointer"
            >
              Keluar Menonton
            </button>
          </div>
        )}

        {bannerEvent && (() => {
          const text = `${bannerEvent.title} ${bannerEvent.subtitle}`.toLowerCase();
          const isDramatic =
            text.includes('kutukan') ||
            text.includes('banish') ||
            text.includes('direbut') ||
            text.includes('scorch') ||
            text.includes('hangus') ||
            text.includes('the null') ||
            text.includes('there is no god');
          return (
            <div className="fixed top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-4 w-full max-w-lg">
              <div
                onClick={() => setBannerEvent(null)}
                title="Klik untuk menutup banner"
                className={`pointer-events-auto cursor-pointer animate-reveal-pop rounded-[2px] shadow-2xl px-4 py-2.5 text-center border ${
                  isDramatic
                    ? 'bg-gradient-to-r from-[#2D0E12]/95 via-[#1C1124]/95 to-[#2D0E12]/95 border-[#D4A351] ring-2 ring-[#7E2422]/60'
                    : 'bg-[#141313]/95 border-[#7E2422]'
                }`}
              >
                {isDramatic && (
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-[#FDE68A] mb-0.5">
                    ✦ Efek Skill Besar ✦
                  </div>
                )}
                <div className="flex items-center justify-center gap-1.5 font-gothic text-base sm:text-lg text-[#FFFDF7]">
                  <CrimsonStar className="w-2.5 h-2.5" />
                  <span>{bannerEvent.title}</span>
                  <CrimsonStar className="w-2.5 h-2.5" />
                </div>
                <div className="text-xs sm:text-[13px] text-[#EAE6DF] mt-0.5 font-medium">
                  {bannerEvent.subtitle}
                </div>
              </div>
            </div>
          );
        })()}

        {actionError && (
          <div className="shrink-0 rounded-md bg-[#551414]/50 border border-[#7E2422] px-3 py-1 text-[11px] text-[#FFFDF7] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#7E2422]" />
            {actionError}
          </div>
        )}

        {targetRejectToast && (
          <div className="shrink-0 rounded-md bg-[#2B1712] border border-[#D4A351] px-3 py-1 text-[11px] text-[#FDE68A] flex items-center gap-1.5 shadow">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#D4A351]" />
            <span>{targetRejectToast}</span>
          </div>
        )}

        {state.eternalLoop?.active && (
          <div className="shrink-0 rounded-md bg-gradient-to-r from-[#2D0A1B] via-[#1B0F2E] to-[#0E1826] border border-[#E879F9]/70 px-2.5 py-1 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold text-[#F5D0FE]">
                ∞ LOOP ABADI (Siklus #{state.eternalLoop.loopCycleCount}) • Baris ∞ • Auto-Isi Kartu • Segel Pantheon {state.eternalLoop.collectedApexCardIds.length}/{state.eternalLoop.requiredApexCount}
              </div>
            </div>
            {state.eternalLoop.nullReady && isMyTurn && onSummonNull && (
              <button
                type="button"
                onClick={() => onSummonNull('front')}
                className="shrink-0 rounded bg-gradient-to-r from-[#7E2422] via-[#6D28D9] to-[#0F172A] border border-[#F5D0FE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFFDF7] cursor-pointer animate-pulse"
              >
                ∞ PANGGIL THE NULL
              </button>
            )}
          </div>
        )}

        {state.phase === 'playing' &&
          !state.eternalLoop?.active &&
          state.eternalLoop?.resolvedByNullSeatId && (
            <div className="shrink-0 rounded-md bg-gradient-to-r from-[#1E1033] via-[#130E24] to-[#0F172A] border border-[#C084FC]/70 px-2.5 py-1">
              <div className="text-[11px] font-bold text-[#E9D5FF]">
                ∞ THE NULL TURUN KE MEDAN TEMPUR — Loop Abadi diputus! Semua pemain Pass untuk melebur kartu.
              </div>
            </div>
          )}

        {dissolveStage !== 'idle' && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-lg flex justify-center">
            <div
              onClick={skipDissolve}
              title="Klik untuk lewati animasi"
              className={`animate-reveal-pop rounded-[2px] px-5 py-2.5 text-center shadow-2xl border cursor-pointer ${
                state.eternalLoop?.resolvedByNullSeatId
                  ? 'bg-[#170D28]/95 border-[#C084FC] text-[#F5D0FE]'
                  : 'bg-[#1A1312]/95 border-[#D4A351] text-[#FDE68A]'
              }`}
            >
              <div className="font-gothic text-lg tracking-wide">
                {dissolveStage === 'reveal_pause'
                  ? '✦ SEMUA PEMAIN PASS — MEDAN TEMPUR TEREKAM ✦'
                  : state.eternalLoop?.resolvedByNullSeatId
                    ? '∞ KEHAMPAAN MELEBURKAN SEMUA KARTU...'
                    : '✦ MELEBURKAN SEMUA KARTU DI MEDAN TEMPUR...'}
              </div>
              <div className="text-[11px] text-[#D9D9D9]/85">
                {dissolveStage === 'reveal_pause'
                  ? 'Menyaksikan kartu terakhir sebelum peleburan...'
                  : 'Menghitung hasil akhir pertempuran... (klik untuk lewati)'}
              </div>
            </div>
          </div>
        )}

        {coachOpen && (
          <InMatchCoach
            phase={state.phase}
            round={state.round}
            isMyTurn={isMyTurn}
            mePassed={Boolean(me?.passed)}
            hasSelectedCard={Boolean(selectedCardDef)}
            isPickingTarget={Boolean(pendingTargetRow)}
            oppPassedAndWeLead={Boolean(
              oppSeatIds.length > 0 &&
                oppSeatIds.every((id) => state.players[id]?.passed) &&
                (myTotals?.total ?? 0) > leadOppScore
            )}
            onDismiss={() => setCoachOpen(false)}
          />
        )}

        {/* Step Indicator Ribbon (Always visible above board/between lanes) */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div
            className={`flex-1 rounded-md border px-2.5 py-1 text-[11px] sm:text-xs font-medium text-center flex items-center justify-center gap-1.5 ${stepStyle}`}
          >
            <CrimsonStar className="w-2 h-2" />
            <span className="truncate">{stepBanner}</span>
            <CrimsonStar className="w-2 h-2" />
          </div>
          {pendingTargetRow && (
            <button
              type="button"
              onClick={() => {
                setPendingTargetRow(null);
                setSelectedCardUid(null);
              }}
              className="shrink-0 rounded-md bg-[#3C3C3C] hover:bg-[#5F5F5F] px-2.5 py-1 text-[11px] text-[#FFFDF7] cursor-pointer"
            >
              Batal
            </button>
          )}
          <button
            type="button"
            onClick={() => setCoachOpen((v) => !v)}
            className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
              coachOpen
                ? 'bg-[#2B2214] border-[#D4A351] text-[#FDE68A]'
                : 'bg-[#1B1713] hover:bg-[#28211A] border-[#A6834B]/70 text-[#D4A351]'
            }`}
            title="Panduan interaktif langkah demi langkah & Kamus Badge"
          >
            <GraduationCap className="w-3 h-3" />
            <span className="hidden sm:inline">Coach</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            className="shrink-0 inline-flex items-center gap-1 rounded-md bg-[#1B1713] hover:bg-[#28211A] border border-[#A6834B]/70 px-2 py-1 text-[11px] font-medium text-[#D4A351] cursor-pointer"
            title="Tata cara main, rantai elemen & cuaca"
          >
            <HelpCircle className="w-3 h-3" />
            <span className="hidden sm:inline">Panduan</span>
          </button>
        </div>

        {pendingTargetRow && isRowTargetEffect && targetableEnemyRows.length > 0 && (
          <div className="shrink-0 rounded-lg bg-[#2B1012]/95 border-2 border-[#EF4444] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xl">
            <div className="text-[11px] font-bold text-[#FECACA]">
              🔥 {selectedCardDef?.name}: Pilih Baris Lawan yang Akan{' '}
              {selectedCardDef?.effect === 'destroy_enemy_row' ? 'Dihanguskan' : 'Di-Scorch'}:
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {targetableEnemyRows.map((entry) => (
                <button
                  key={`gb_pick_row_${entry.seatId}_${entry.row}`}
                  type="button"
                  onClick={() => handleTargetEnemyRow(entry.seatId, entry.row)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#7E2422] hover:bg-[#991B1B] border border-[#FCA5A5] text-[11px] font-bold text-[#FFFDF7] cursor-pointer shadow"
                >
                  🔥 {oppSeatIds.length > 1 ? `${entry.playerName} — ` : ''}
                  {entry.row === 'front' ? 'Baris Depan Lawan' : 'Baris Belakang Lawan'} ({entry.count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 4 Board Lanes: height-aware scrolling on short viewports so cards NEVER clip */}
        <main
          className={`flex-1 min-h-0 overflow-y-auto slim-scroll flex flex-col gap-1.5 pr-0.5 ${
            dissolveStage === 'melting'
              ? state.eternalLoop?.resolvedByNullSeatId
                ? 'board-dissolving-void'
                : 'board-dissolving'
              : ''
          }`}
        >
          {oppSeatIds.length > 1 && (
            <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap slim-scroll pb-0.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#D9D9D9]/70 shrink-0">
                <Users className="w-3 h-3 text-[#A6834B]" />
                Lawan:
              </span>
              {oppSeatIds.map((oId) => {
                const op = state.players[oId];
                if (!op) return null;
                const sc = seatTotals[oId]?.total ?? 0;
                const isFocused = oId === oppSeatId;
                const isTurn = state.activeSeatId === oId;
                const isLead = sc === leadOppScore && sc > 0;
                return (
                  <button
                    key={oId}
                    type="button"
                    onClick={() => setFocusedOppSeatId(oId)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] border transition cursor-pointer ${
                      isFocused
                        ? 'bg-[#2B1717] border-[#D4A351] text-[#FFFDF7] shadow'
                        : 'bg-[#171414] border-[#3C3C3C] text-[#D9D9D9]/85 hover:border-[#7E2422]'
                    }`}
                  >
                    {isTurn && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D4A351] animate-ping" />
                    )}
                    <span className="font-semibold truncate max-w-[78px]">
                      {op.name}
                    </span>
                    {isLead && <Crown className="w-2.5 h-2.5 text-[#D4A351]" />}
                    <span className="font-mono font-bold text-[#FFFDF7] bg-[#141313] px-1.5 rounded">
                      {sc}
                    </span>
                    <span className="text-[9px] text-[#D9D9D9]/65">
                      ♦{op.gems} ({op.handCount})
                    </span>
                    {op.passed && (
                      <span className="text-[8px] px-1 rounded bg-[#7E2422] text-[#FFFDF7] font-bold">
                        P
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {oppBoard &&
            renderRow(
              oppSeatId,
              'back',
              oppSeatIds.length > 1
                ? `Belakang (${opp?.name ?? 'Lawan'})`
                : 'Baris Belakang Lawan',
              oppBoard.back,
              oppTotals
            )}
          {oppBoard &&
            renderRow(
              oppSeatId,
              'front',
              oppSeatIds.length > 1
                ? `Depan (${opp?.name ?? 'Lawan'})`
                : 'Baris Depan Lawan',
              oppBoard.front,
              oppTotals
            )}

          {/* Batas Medan Tempur + Tug-of-War Balance Bar */}
          {(() => {
            const oVal = oppTotals?.total ?? 0;
            const mVal = myTotals?.total ?? 0;
            const sum = oVal + mVal;
            const oppPct = sum === 0 ? 50 : Math.round((oVal / sum) * 100);
            return (
              <div className="shrink-0 flex items-center gap-2 px-1 py-0.5 select-none">
                <div className="flex-1 h-1.5 rounded-full bg-[#1F1B1B] overflow-hidden border border-[#3C3C3C]/70 flex">
                  <div
                    className="h-full bg-gradient-to-r from-[#7E2422] to-[#E06D6B] transition-all duration-300"
                    style={{ width: `${oppPct}%` }}
                  />
                  <div
                    className="h-full bg-gradient-to-r from-[#4B6352] to-[#7AA384] transition-all duration-300"
                    style={{ width: `${100 - oppPct}%` }}
                  />
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#191515] border border-[#551414] text-[10px] font-semibold text-[#D9D9D9] shadow-sm shrink-0">
                  <span className="text-[#E06D6B] uppercase tracking-wider text-[8px] max-w-[64px] truncate">
                    {oppSeatIds.length > 1 ? opp?.name ?? 'Lawan' : 'Lawan'}
                  </span>
                  <span className="font-gothic text-xs text-[#FFFDF7]">
                    {oVal} — {mVal}
                  </span>
                  <span className="text-[#7AA384] uppercase tracking-wider text-[8px]">
                    Anda
                  </span>
                </div>
                <div className="flex-1 h-1.5 rounded-full bg-[#1F1B1B] overflow-hidden border border-[#3C3C3C]/70 flex">
                  <div
                    className="h-full bg-gradient-to-r from-[#7AA384] to-[#4B6352] transition-all duration-300"
                    style={{ width: `${100 - oppPct}%` }}
                  />
                  <div
                    className="h-full bg-gradient-to-r from-[#E06D6B] to-[#7E2422] transition-all duration-300"
                    style={{ width: `${oppPct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {myBoard &&
            renderRow(
              state.viewerSeatId,
              'front',
              'Baris Depan Anda',
              myBoard.front,
              myTotals
            )}
          {myBoard &&
            renderRow(
              state.viewerSeatId,
              'back',
              'Baris Belakang Anda',
              myBoard.back,
              myTotals
            )}
        </main>

        {/* Bottom Hand Bar (Sticky on Portrait, Extra Top Clearance so cards NEVER clip the top border) */}
        {me && (
          <div className="sticky bottom-0 z-20 shrink-0 bg-[#12100F]/96 border-t border-[#C9A66B]/25 pt-1 pb-1.5 space-y-1">
            {/* Inline Selected Hand Card Description + Phantom Control Bar */}
            {selectedCardDef && (
              <div
                className={`${
                  canPlaceAsPhantom ? '' : 'xl:hidden '
                }rounded bg-[#1B1515] border border-[#7E2422] px-2.5 py-1.5 text-[11px] space-y-1`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="xl:hidden min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-gothic text-sm text-[#FFFDF7] leading-none">
                        {selectedCardDef.name}
                      </span>
                      <span className="font-mono font-bold text-[10px] px-1.5 py-0.2 rounded bg-[#7E2422] text-[#FFFDF7]">
                        {selectedCardDef.power}
                      </span>
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-[#141313] border border-[#3C3C3C]"
                        style={{
                          color:
                            ELEMENT_META[selectedCardDef.element]?.color ??
                            '#FFFDF7',
                        }}
                      >
                        {ELEMENT_META[selectedCardDef.element]?.label ??
                          selectedCardDef.element}
                      </span>
                      <span className="text-[10px] text-[#D9D9D9]/75">
                        {selectedCardDef.type === 'weather'
                          ? 'Cuaca'
                          : selectedCardDef.row === 'front'
                            ? 'Depan'
                            : selectedCardDef.row === 'back'
                              ? 'Belakang'
                              : 'Bebas'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#D9D9D9] leading-snug">
                      {selectedCardDef.description}
                    </p>
                    {selectedCardDef.orderEffect &&
                      selectedCardDef.orderEffect !== 'none' && (
                        <div className="text-[10px] text-[#D4A351]">
                          Order:{' '}
                          {selectedCardDef.orderEffect === 'damage_enemy'
                            ? `Serang -${selectedCardDef.orderValue || 2}`
                            : selectedCardDef.orderEffect === 'buff_ally'
                              ? `Buff sekutu +${selectedCardDef.orderValue || 2}`
                              : selectedCardDef.orderEffect === 'grant_tp_ally'
                                ? `Beri +${selectedCardDef.orderValue || 2} TP sekutu`
                                : selectedCardDef.orderEffect === 'clone_self'
                                  ? `Gandakan diri (klon ${selectedCardDef.orderValue || Math.round(selectedCardDef.power * 0.75)})`
                                  : `+${selectedCardDef.orderValue || 2} Armor & Shield`}
                        </div>
                      )}
                    {selectedCardDef.deathwishEffect &&
                      selectedCardDef.deathwishEffect !== 'none' && (
                        <div className="text-[10px] text-[#C084FC]">
                          Wasiat:{' '}
                          {selectedCardDef.deathwishEffect === 'buff_neighbors'
                            ? `+${selectedCardDef.deathwishValue || 2} tetangga`
                            : selectedCardDef.deathwishEffect === 'damage_enemy_top'
                              ? `Serang terkuat -${selectedCardDef.deathwishValue || 2}`
                              : selectedCardDef.deathwishEffect === 'summon_graveyard'
                                ? `Bangkitkan kuburan (≤${selectedCardDef.deathwishValue || 6})`
                                : selectedCardDef.deathwishEffect === 'grant_tp_neighbors'
                                  ? `+${selectedCardDef.deathwishValue || 2} TP tetangga`
                                  : `Tarik +${Math.min(2, selectedCardDef.deathwishValue || 1)} kartu`}
                        </div>
                      )}
                  </div>

                  {canPlaceAsPhantom && (
                    <span className="hidden xl:inline text-[#D9D9D9] truncate">
                      Mode Kartu Terpilih ({selectedCardDef.name}):
                    </span>
                  )}

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedCardInst) {
                          setInspectedData({
                            uid: selectedCardInst.uid,
                            card: {
                              previewDef: selectedCardDef,
                              faction: selectedResolved?.faction,
                            },
                          });
                        }
                        setMobileDrawer('inspect');
                      }}
                      className="xl:hidden inline-flex items-center gap-1 rounded bg-[#141313] border border-[#A6834B]/70 px-2 py-0.5 text-[10px] font-medium text-[#D4A351] cursor-pointer"
                      title="Lihat rincian lengkap kartu"
                    >
                      <Info className="w-3 h-3" />
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCardUid(null);
                        setPhantomMode(false);
                        setPhantomPickingClaim(false);
                        setPhantomClaim(null);
                        setPendingTargetRow(null);
                      }}
                      className="xl:hidden p-1 rounded bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] cursor-pointer"
                      title="Batal pilih"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {canPlaceAsPhantom && (
                  <div className="flex items-center justify-end gap-1.5 flex-wrap pt-0.5 border-t border-[#551414]/40">
                    {!phantomPickingClaim && !phantomMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhantomMode(true);
                          setPhantomPickingClaim(true);
                        }}
                        className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-2 py-0.5 text-[10px] font-semibold text-[#FFFDF7] cursor-pointer"
                      >
                        <EyeOff className="w-3 h-3" />
                        Taruh Tertutup
                      </button>
                    )}
                    {phantomPickingClaim && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPhantomClaim('strong');
                            setPhantomPickingClaim(false);
                          }}
                          className="rounded bg-[#7E2422] px-2 py-0.5 text-[10px] font-semibold text-[#FFFDF7] cursor-pointer"
                        >
                          Klaim Kuat ({cosmicMode ? '≥200' : '≥6'})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhantomClaim('light');
                            setPhantomPickingClaim(false);
                          }}
                          className="rounded bg-[#3C3C3C] px-2 py-0.5 text-[10px] font-semibold text-[#FFFDF7] cursor-pointer"
                        >
                          Ringan ({cosmicMode ? '≤199' : '≤5'})
                        </button>
                      </>
                    )}
                    {phantomMode && phantomClaim && !phantomPickingClaim && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhantomMode(false);
                          setPhantomClaim(null);
                        }}
                        className="rounded bg-[#3C3C3C] px-2 py-0.5 text-[10px] text-[#FFFDF7] cursor-pointer"
                      >
                        Tertutup: {phantomClaim === 'strong' ? (cosmicMode ? '≥200' : '≥6') : (cosmicMode ? '≤199' : '≤5')} (Batal)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="hidden lg:flex items-center justify-between px-2 pt-1 text-[10px] text-[#D9D9D9]/55">
              <span>
                Shortcut: <kbd className="px-1 py-0.2 rounded bg-[#1E1A1B] border border-[#3C3C3C] text-[#FDE68A]">1–9</kbd> Pilih Kartu •{' '}
                <kbd className="px-1 py-0.2 rounded bg-[#1E1A1B] border border-[#3C3C3C] text-[#FDE68A]">L</kbd> Leader •{' '}
                <kbd className="px-1 py-0.2 rounded bg-[#1E1A1B] border border-[#3C3C3C] text-[#FDE68A]">Space</kbd> Pass •{' '}
                <kbd className="px-1 py-0.2 rounded bg-[#1E1A1B] border border-[#3C3C3C] text-[#FDE68A]">Esc</kbd> Batal
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto overflow-y-hidden slim-scroll pt-3 pb-1 px-1.5">
              {(me.hand ?? []).map((inst, handIdx) => {
                const resolved = findCardInFactions(
                  state.factionsSnapshot,
                  inst.cardId,
                  me.factionId
                );
                if (!resolved) return null;
                const selected = selectedCardUid === inst.uid;
                const isBeingDragged = dragState?.inst.uid === inst.uid;

                return (
                  <button
                    key={inst.uid}
                    type="button"
                    onPointerDown={(e) =>
                      handleHandPointerDown(
                        e,
                        inst,
                        resolved.card,
                        resolved.faction
                      )
                    }
                    onClick={() => handleCardClick(inst)}
                    onMouseEnter={() =>
                      setInspectedData({
                        uid: inst.uid,
                        card: {
                          previewDef: resolved.card,
                          faction: resolved.faction,
                        },
                      })
                    }
                    className={`relative hand-card-size shrink-0 text-left rounded-lg transition touch-pan-x ${
                      !isMyTurn
                        ? 'opacity-70 cursor-pointer hover:-translate-y-0.5'
                        : isBeingDragged
                          ? 'opacity-25 scale-95 cursor-grabbing'
                          : selected
                            ? 'ring-2 ring-[#7E2422] -translate-y-2 shadow-xl cursor-grab'
                            : 'hover:-translate-y-1 cursor-grab shadow-md'
                    }`}
                  >
                    {handIdx < 9 && (
                      <span className="hidden lg:flex pointer-events-none absolute -top-2 -left-1 z-30 w-4 h-4 rounded bg-[#141313]/95 border border-[#A6834B]/80 items-center justify-center text-[9px] font-mono font-bold text-[#FDE68A] shadow">
                        {handIdx + 1}
                      </span>
                    )}
                    <CardView
                      card={resolved.card}
                      faction={resolved.faction}
                      usesStatus={
                        resolved.card.maxUsesPerMatch && resolved.card.maxUsesPerMatch > 0
                          ? {
                              max: resolved.card.maxUsesPerMatch,
                              remaining: Math.max(
                                0,
                                resolved.card.maxUsesPerMatch -
                                  (state.cardUseCounts?.[resolved.card.id] ?? 0)
                              ),
                            }
                          : resolved.card.oncePerMatch
                            ? {
                                max: 1,
                                remaining: state.usedOncePerMatchIds?.includes(
                                  resolved.card.id
                                )
                                  ? 0
                                  : 1,
                              }
                            : undefined
                      }
                      enableHologram={
                        fxEnabled &&
                        (resolved.card.rarity === 'legendary' ||
                          resolved.card.rarity === 'mythic')
                      }
                      fxEnabled={fxEnabled}
                      compact
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Desktop Right Inspector Sidebar */}
      <aside className="hidden xl:flex w-64 shrink-0 border-l border-[#551414] bg-[#141313] p-3 flex-col gap-3 overflow-y-auto slim-scroll">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-[#D9D9D9]/70 font-semibold">
            <Info className="w-3 h-3 text-[#7E2422]" />
            Inspeksi Kartu
          </div>
          {inspectedData ? (
            <CardTooltip
              card={inspectedData.card}
              factionsSnapshot={state.factionsSnapshot}
              breakdown={inspectedData.breakdown}
              fxEnabled={fxEnabled}
            />
          ) : (
            <div className="rounded-lg border border-dashed border-[#3C3C3C] p-3 text-xs text-[#5F5F5F] font-quill italic">
              Arahkan kursor atau ketuk kartu untuk melihat rincian poin dan efek.
            </div>
          )}
        </div>
      </aside>

      {/* Non-Clipping Drawer for Battle Log (All sizes) & Inspector (<xl) */}
      {mobileDrawer !== 'none' && (
        <div
          className={`${
            mobileDrawer === 'inspect' ? 'xl:hidden ' : ''
          }fixed inset-0 z-40 bg-[#141313]/80 flex items-center justify-end p-3`}
          onClick={() => setMobileDrawer('none')}
        >
          <div
            className="w-72 max-h-[85dvh] bg-[#141313] border border-[#7E2422] rounded-xl p-3 space-y-2.5 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#551414] pb-2">
              <span className="font-gothic text-lg text-[#FFFDF7]">
                {mobileDrawer === 'inspect' ? 'Inspeksi Kartu' : 'Riwayat Aksi'}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer('none')}
                className="p-1 text-[#D9D9D9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {mobileDrawer === 'inspect' && inspectedData ? (
              <CardTooltip
                card={inspectedData.card}
                factionsSnapshot={state.factionsSnapshot}
                breakdown={inspectedData.breakdown}
                fxEnabled={fxEnabled}
              />
            ) : (
              <CombatLogPanel
                actionLog={state.actionLog}
                players={state.players}
                factionsSnapshot={state.factionsSnapshot}
                onInspectCard={(cardId, factionId) => {
                  const res = findCardInFactions(
                    state.factionsSnapshot,
                    cardId,
                    factionId
                  );
                  if (res) {
                    setInspectedData({
                      uid: `log_${cardId}`,
                      card: { previewDef: res.card, faction: res.faction },
                    });
                    setMobileDrawer('inspect');
                  }
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Focused Mulligan Overlay */}
      {state.phase === 'mulligan' && me && (() => {
        const isFirstTurnBonus =
          state.config.mode !== 'conquest' &&
          state.turnOrder.length === 2 &&
          state.firstTurnSeatId === me.seatId;
        return (
          <MulliganModal
            hand={me.hand ?? []}
            factionId={me.factionId}
            factionsSnapshot={state.factionsSnapshot}
            swapsLeft={me.mulliganSwapsLeft}
            maxSwaps={(state.config.allOfOne ? 3 : 2) + (isFirstTurnBonus ? 1 : 0)}
            allOfOne={Boolean(state.config.allOfOne)}
            firstTurnBonus={isFirstTurnBonus}
            done={me.mulliganDone}
            deadline={state.phaseDeadline}
            opponentDone={
              oppSeatIds.length > 0 &&
              oppSeatIds.every((id) => Boolean(state.players[id]?.mulliganDone))
            }
            fxEnabled={fxEnabled}
            onSwap={onMulliganSwap}
            onConfirm={onMulliganConfirm}
          />
        );
      })()}

      {/* Challenge Phantom Modal */}
      {challengeTarget && (
        <div className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#141313] border border-[#7E2422] rounded-xl p-5 space-y-4 shadow-2xl">
            <h3 className="font-gothic text-2xl text-[#FFFDF7]">
              Tantang Kartu Tertutup?
            </h3>
            <p className="text-sm text-[#D9D9D9]">
              Lawan mengklaim kartu ini{' '}
              <strong className="text-[#FFFDF7]">
                {challengeTarget.card.faceDown &&
                challengeTarget.card.claim === 'strong'
                  ? cosmicMode
                    ? 'Unit Kuat (≥200)'
                    : 'Unit Kuat (≥6)'
                  : cosmicMode
                    ? 'Ringan/Taktik (≤199)'
                    : 'Ringan/Taktik (≤5)'}
              </strong>
              . Jika bohong, kartu langsung hangus. Jika jujur, kartu terbuka dengan{' '}
              <strong className="text-[#7AA384]">
                +{cosmicMode ? 100 : 4} bonus permanen
              </strong>
              .
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChallengeTarget(null)}
                className="px-4 py-2 rounded-md bg-[#141313] border border-[#3C3C3C] text-sm text-[#D9D9D9] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onChallengePhantom(
                    challengeTarget.seatId,
                    challengeTarget.card.uid
                  );
                  setChallengeTarget(null);
                }}
                className="px-4 py-2 rounded-md bg-[#7E2422] hover:bg-[#551414] text-[#FFFDF7] font-medium text-sm cursor-pointer"
              >
                Tuduh Bohong!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Round Summary Modal */}
      {state.phase === 'round_summary' &&
        dissolveStage === 'idle' &&
        state.roundHistory.length > 0 && (
        <div className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4">
          {(() => {
            const latest = state.roundHistory[state.roundHistory.length - 1];
            const myScore = latest.scores[state.viewerSeatId] ?? 0;
            const oppScore = latest.scores[oppSeatId] ?? 0;
            const myNextScars = latest.nextScars[state.viewerSeatId];
            return (
              <div className="w-full max-w-lg bg-[#141313] border border-[#7E2422] rounded-xl p-5 space-y-4 shadow-2xl max-h-[92dvh] overflow-y-auto">
                <div className="text-center space-y-1">
                  <div className="font-quill italic text-xs uppercase tracking-widest text-[#D9D9D9]/80">
                    ✦ Hasil Ronde {latest.round} ✦
                  </div>
                  <h2 className="font-gothic text-3xl text-[#FFFDF7]">
                    {latest.nullifiedBySeatId
                      ? '∞ SERI KEHAMPAAN — THE NULL MEMUTUS LOOP ABADI'
                      : latest.winnerSeatId === 'draw'
                        ? 'Ronde Berakhir Seri!'
                        : latest.winnerSeatId === state.viewerSeatId
                          ? 'Anda Memenangkan Ronde Ini!'
                          : `${opp?.name ?? 'Lawan'} Memenangkan Ronde Ini`}
                  </h2>
                  {latest.nullifiedBySeatId && (
                    <p className="text-xs text-[#F5D0FE]">
                      {state.players[latest.nullifiedBySeatId]?.name ?? 'Pemain'} memanggil The Null (∞), membanish There is No God selamanya, dan tidak dihitung menang.
                    </p>
                  )}
                </div>

                <div
                  className={`grid gap-2 border border-[#551414] rounded-lg overflow-hidden ${
                    state.turnOrder.length <= 2
                      ? 'grid-cols-2 divide-x divide-[#551414]'
                      : state.turnOrder.length === 3
                        ? 'grid-cols-3 divide-x divide-[#551414]'
                        : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {state.turnOrder.map((sId) => {
                    const p = state.players[sId];
                    const sc = latest.scores[sId] ?? 0;
                    const isMe = sId === state.viewerSeatId;
                    const isWin = latest.winnerSeatId === sId;
                    return (
                      <div
                        key={sId}
                        className={`p-3 text-center ${
                          isWin ? 'bg-[#211A14]' : 'bg-[#181515]'
                        }`}
                      >
                        <div className="text-xs text-[#D9D9D9] truncate">
                          {p?.name ?? sId}
                          {isMe ? ' (Anda)' : ''}
                        </div>
                        <div
                          className={`font-gothic text-3xl mt-1 ${
                            isWin
                              ? 'text-[#D4A351]'
                              : isMe
                                ? 'text-[#FFFDF7]'
                                : 'text-[#E06D6B]'
                          }`}
                        >
                          {sc >= 999999 ? '∞' : sc}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {latest.revealedPhantoms.length > 0 && (
                  <div className="rounded-md bg-[#1A1616] border border-[#551414] p-3 space-y-1 text-xs">
                    <div className="font-semibold text-[#FFFDF7]">
                      Phantom Terbuka di Akhir Ronde:
                    </div>
                    {latest.revealedPhantoms.map((p) => {
                      const res = findCardInFactions(
                        state.factionsSnapshot,
                        p.cardId,
                        p.factionId
                      );
                      return (
                        <div key={p.uid} className="text-[#D9D9D9]">
                          {state.players[p.ownerSeatId]?.name}:{' '}
                          <strong className="text-[#FFFDF7]">
                            {res?.card.name ?? p.cardId}
                          </strong>{' '}
                          (Klaim:{' '}
                          {p.claim === 'strong'
                            ? cosmicMode
                              ? 'Kuat ≥200'
                              : 'Kuat ≥6'
                            : cosmicMode
                              ? 'Ringan ≤199'
                              : 'Ringan ≤5'}
                          )
                        </div>
                      );
                    })}
                  </div>
                )}

                {state.config.mechanics.scars && myNextScars && (
                  <div className="rounded-md bg-[#1A1714] border border-[#A6834B]/60 p-3 text-xs space-y-1">
                    <div className="font-semibold text-[#A6834B]">
                      Pratinjau Board Scars Anda untuk Ronde {latest.round + 1}:
                    </div>
                    <div className="text-[#D9D9D9]">
                      Depan:{' '}
                      <strong className="text-[#FFFDF7]">
                        {myNextScars.front
                          ? ELEMENT_META[myNextScars.front]?.label ??
                            myNextScars.front
                          : 'Tidak ada'}
                      </strong>{' '}
                      • Belakang:{' '}
                      <strong className="text-[#FFFDF7]">
                        {myNextScars.back
                          ? ELEMENT_META[myNextScars.back]?.label ??
                            myNextScars.back
                          : 'Tidak ada'}
                      </strong>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[#551414]">
                  <span className="text-xs text-[#FDE68A] font-semibold">
                    {state.phaseDeadline
                      ? `Otomatis lanjut dalam ${summaryCountdown}s`
                      : `Waktu Istirahat (Break) • ${state.turnOrder.filter((id) => state.players[id]?.roundContinueReady).length}/${state.turnOrder.length} Siap`}
                  </span>
                  <button
                    type="button"
                    disabled={me?.roundContinueReady}
                    onClick={onRoundContinue}
                    className="rounded-md bg-[#7E2422] hover:bg-[#551414] disabled:bg-[#3C3C3C] disabled:text-[#D9D9D9]/60 text-[#FFFDF7] font-medium px-5 py-2 text-sm cursor-pointer"
                  >
                    {me?.roundContinueReady ? 'Menunggu Lawan...' : 'Lanjut Ronde'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Match Over Modal */}
      {state.phase === 'match_over' && dissolveStage === 'idle' && (
        <div className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#141313] border border-[#7E2422] rounded-xl p-6 space-y-5 shadow-2xl max-h-[92dvh] overflow-y-auto">
            <div className="text-center space-y-2">
              <Trophy className="w-10 h-10 text-[#7E2422] mx-auto" />
              <h2 className="font-gothic text-3xl text-[#FFFDF7]">
                {isCampaignMatch && state.winnerSeatId !== state.viewerSeatId
                  ? 'GAME OVER — Kontrak Terputus'
                  : state.winnerSeatId === 'draw'
                    ? 'Duel Berakhir Seri!'
                    : state.winnerSeatId === state.viewerSeatId
                      ? 'Kemenangan! Anda Memenangkan Duel'
                      : `${opp?.name ?? 'Lawan'} Memenangkan Duel`}
              </h2>
              {isCampaignMatch && state.winnerSeatId !== state.viewerSeatId && (
                <p className="text-xs text-[#FCA5A5]">
                  Pasukan Rondon mundur dari medan pertempuran. Susun ulang strategi Kartu Power-mu bersama Exy!
                </p>
              )}
            </div>

            <div className="divide-y divide-[#551414] border border-[#551414] rounded-lg overflow-hidden">
              {state.roundHistory.map((r) => (
                <div
                  key={r.round}
                  className="bg-[#181515] px-4 py-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[#D9D9D9] font-semibold">
                      Ronde {r.round} ({ARENAS[r.arena].name})
                    </span>
                    <span className="text-[11px] text-[#D4A351] font-semibold">
                      {r.winnerSeatId === 'draw'
                        ? 'Seri'
                        : `Pemenang: ${state.players[r.winnerSeatId]?.name ?? r.winnerSeatId}`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-[#D9D9D9]/85">
                    {state.turnOrder.map((sId) => (
                      <span
                        key={sId}
                        className="px-1.5 py-0.5 rounded bg-[#141313] border border-[#3C3C3C] font-mono"
                      >
                        {state.players[sId]?.name ?? sId}:{' '}
                        <strong className="text-[#FFFDF7]">
                          {r.scores[sId] ?? 0}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {isCampaignMatch && state.winnerSeatId === state.viewerSeatId ? (
                <button
                  type="button"
                  onClick={onLeave}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#166534] to-[#15803D] border border-[#4ADE80]/60 text-[#FFFDF7] font-bold py-2.5 px-4 cursor-pointer"
                >
                  Lanjutkan Epilog &amp; Klaim Kartu
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onRematch}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-[#7E2422] hover:bg-[#551414] text-[#FFFDF7] font-medium py-2.5 px-4 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {isCampaignMatch ? 'Coba Lagi' : 'Main Lagi (Rematch)'}
                  </button>
                  {!isCampaignMatch && (
                    <button
                      type="button"
                      onClick={onReturnToLobby}
                      className="flex-1 rounded-md bg-[#FFFDF7] hover:bg-[#D9D9D9] text-[#141313] font-semibold py-2.5 px-4 cursor-pointer"
                    >
                      Kembali ke Lobi
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLeave}
                    className="rounded-md bg-[#141313] hover:bg-[#221E1E] border border-[#3C3C3C] text-[#D9D9D9] text-sm py-2.5 px-4 cursor-pointer"
                  >
                    {isCampaignMatch ? 'Keluar Campaign' : 'Keluar'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Leader Skill Hover / Tap Description Tooltip (Viewport-clamped, never clipped by sidebar) */}
      {leaderTipPos && myLeader && me && (
        <>
          {leaderTipPos.pinned && (
            <div
              className="fixed inset-0 z-40"
              onClick={() => setLeaderTipPos(null)}
            />
          )}
          <div
            style={{ left: `${leaderTipPos.x}px`, top: `${leaderTipPos.y}px` }}
            className="fixed z-50 w-64 rounded-lg bg-[#141313]/98 border border-[#A6834B] p-3 shadow-2xl text-xs space-y-1.5 pointer-events-auto"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#551414] pb-1.5">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 font-gothic text-base text-[#D4A351] leading-none">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{myLeader.skillName}</span>
                </div>
                <div className="text-[10px] font-quill italic text-[#D9D9D9]/75 mt-0.5">
                  Pemimpin: {myLeader.name}
                </div>
              </div>
              <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#1F1A1A] border border-[#551414] text-[#FFFDF7]">
                {myLeader.scope === 'match' ? '1x/Duel' : '1x/Ronde'}
              </span>
            </div>
            <p className="text-[11px] text-[#D9D9D9] leading-snug">
              {myLeader.description}
            </p>
            <div className="text-[10px] font-semibold pt-0.5">
              Status:{' '}
              <span
                className={
                  leaderAvailable
                    ? 'text-[#7AA384]'
                    : (
                          myLeader.scope === 'match'
                            ? me.leaderUsedInMatch
                            : me.leaderUsedThisRound
                        )
                      ? 'text-[#E06D6B]'
                      : 'text-[#A6834B]'
                }
              >
                {leaderAvailable
                  ? 'Siap Dipakai'
                  : (
                        myLeader.scope === 'match'
                          ? me.leaderUsedInMatch
                          : me.leaderUsedThisRound
                      )
                    ? 'Sudah Digunakan'
                    : 'Menunggu Giliran Anda'}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Floating Dragged Card Layer (Glides cleanly above deck border across rows) */}
      {dragState && (
        <div className="fixed inset-0 z-50 pointer-events-none">
          <div
            className="w-[72px] sm:w-[84px] drop-shadow-[0_18px_28px_rgba(0,0,0,0.85)]"
            style={{
              transform: `translate3d(${dragState.x - 36}px, ${dragState.y - 48}px, 0) scale(1.12) rotate(${dragState.tiltDeg.toFixed(1)}deg)`,
            }}
          >
            <CardView
              card={dragState.card}
              faction={dragState.faction}
              interactive={false}
              fxEnabled={fxEnabled}
              compact
            />
          </div>
        </div>
      )}

      <HowToPlayModal
        open={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
      />

      {/* Quick Emote Picker Popover & Broadcast Bubble */}
      {emoteOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setEmoteOpen(false)}
        >
          <div
            className="fixed top-14 right-3 sm:left-48 sm:right-auto z-50 w-52 rounded-lg bg-[#141313]/95 border border-[#A6834B] p-2 shadow-2xl space-y-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[10px] uppercase tracking-wider text-[#D4A351] font-semibold px-1 pb-1 border-b border-[#551414]">
              Emote Cepat
            </div>
            {QUICK_EMOTES.map((em) => (
              <button
                key={em.emoteId}
                type="button"
                onClick={() => {
                  onSendEmote(em);
                  setEmoteOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded text-xs text-[#FFFDF7] hover:bg-[#7E2422]/60 transition cursor-pointer"
              >
                {em.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeEmote && (
        <div className="fixed top-16 right-4 z-40 pointer-events-none">
          <div className="animate-emote-pop rounded-lg bg-[#1A1616]/95 border border-[#D4A351] px-3 py-1.5 shadow-2xl text-xs">
            <span className="font-semibold text-[#D4A351]">
              {activeEmote.senderName}:
            </span>{' '}
            <span className="text-[#FFFDF7]">{activeEmote.text}</span>
          </div>
        </div>
      )}

      {/* Graveyard Viewer Modal */}
      {graveyardOpen && me && (
        <div
          className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-3"
          onClick={() => setGraveyardOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85dvh] bg-[#141313] border border-[#7E2422] rounded-xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[#551414] bg-[#181515]">
              <div className="flex items-center gap-2">
                <Skull className="w-4 h-4 text-[#C084FC]" />
                <h3 className="font-gothic text-xl text-[#FFFDF7] leading-none">
                  Kuburan Kartu ({me.discardPile?.length ?? me.discardCount})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGraveyardOpen(false)}
                className="p-1.5 rounded bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 space-y-5">
              {state.turnOrder.map((sId) => {
                const p = state.players[sId];
                if (!p) return null;
                const pile = p.discardPile ?? [];
                const isSelf = sId === state.viewerSeatId;
                return (
                  <div key={sId} className="space-y-2">
                    <div className="flex items-center justify-between border-b border-[#3C3C3C] pb-1">
                      <span className="font-semibold text-xs text-[#D4A351]">
                        {isSelf ? `Kuburan Anda (${p.name})` : `Kuburan ${p.name}`}
                      </span>
                      <span className="text-[10px] font-mono text-[#D9D9D9]/70">
                        {pile.length} kartu
                      </span>
                    </div>
                    {pile.length === 0 ? (
                      <div className="text-xs font-quill italic text-[#5F5F5F] py-2">
                        Kuburan masih kosong.
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {pile.map((inst) => {
                          const res = findCardInFactions(
                            state.factionsSnapshot,
                            inst.cardId,
                            p.factionId
                          );
                          if (!res) return null;
                          return (
                            <div key={`${sId}_${inst.uid}`} className="space-y-1">
                              <CardView
                                card={res.card}
                                faction={res.faction}
                                fxEnabled={fxEnabled}
                                compact
                              />
                              <div className="text-[10px] text-center text-[#D9D9D9]/80 truncate">
                                {res.card.name}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {pendingCardPick && (
        <CardPickerModal
          open
          title={
            pendingCardPick.cardDef.effect === 'devour_hand_choose'
              ? `Makan Kartu Tangan — ${pendingCardPick.cardDef.name}`
              : pendingCardPick.cardDef.effect === 'summon_deck'
                ? `Panggil dari Deck — ${pendingCardPick.cardDef.name}`
                : pendingCardPick.cardDef.effect === 'summon_faction_card'
                  ? `Panggil Kartu Faksi — ${pendingCardPick.cardDef.name}`
                  : pendingCardPick.cardDef.effect === 'summon_any_graveyard'
                    ? `Bangkitkan dari Semua Kuburan — ${pendingCardPick.cardDef.name}`
                    : `Bangkitkan dari Kuburan — ${pendingCardPick.cardDef.name}`
          }
          subtitle={
            pendingCardPick.cardDef.effect === 'devour_hand_choose'
              ? `Pilih 1 kartu dari tangan Anda untuk dimakan (+Power kartu tersebut + ${pendingCardPick.cardDef.effectValue} poin)`
              : `Pilih 1 unit untuk dipanggil ke Baris ${pendingCardPick.row === 'front' ? 'Depan' : 'Belakang'} Anda`
          }
          candidates={getPickerCandidates(
            pendingCardPick.cardDef,
            pendingCardPick.row,
            pendingCardPick.cardInst.uid
          )}
          fxEnabled={fxEnabled}
          onSelect={(cand) => {
            onPlayCard({
              cardUid: pendingCardPick.cardInst.uid,
              targetSeatId: pendingCardPick.seatId,
              targetRow: pendingCardPick.row,
              chosenCardUid: cand.cardUid,
              chosenCardId: cand.cardId,
              chosenSourceSeatId: cand.sourceSeatId,
            });
            setPendingCardPick(null);
            setSelectedCardUid(null);
            setPendingTargetRow(null);
          }}
          onCancel={() => setPendingCardPick(null)}
        />
      )}

      {exitModalOpen && (
        <div
          className="fixed inset-0 z-[75] grimoire-backdrop flex items-center justify-center p-4"
          onClick={() => setExitModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[#7E2422] bg-[#141313] p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-gothic text-xl text-[#FFFDF7]">
                Keluar dari Duel?
              </span>
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="text-[#D9D9D9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#D9D9D9]/80 leading-relaxed">
              Pilih keluar sementara jika ingin menyambung ulang nanti (180 detik), atau keluar permanen untuk menyerah dari duel ini.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              {onTempLeave && (
                <button
                  type="button"
                  onClick={() => {
                    setExitModalOpen(false);
                    onTempLeave();
                  }}
                  className="w-full rounded-md bg-[#211A14] hover:bg-[#2F241A] border border-[#D4A351] px-3 py-2 text-xs font-semibold text-[#FDE68A] cursor-pointer"
                >
                  Keluar Sementara (Bisa Masuk Lagi)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setExitModalOpen(false);
                  onLeave();
                }}
                className="w-full rounded-md bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
              >
                Keluar Permanen (Menyerah)
              </button>
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="w-full rounded-md border border-[#3C3C3C] bg-[#181515] px-3 py-1.5 text-xs text-[#D9D9D9] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
      {showSettingsModal && (
        <GameSettingsModal onClose={() => setShowSettingsModal(false)} />
      )}
    </div>
  );
}
