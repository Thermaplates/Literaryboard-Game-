import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  Columns,
  Cpu,
  Crosshair,
  Crown,
  EyeOff,
  Flame,
  Gift,
  HelpCircle,
  Info,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Music,
  RotateCcw,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  UserX,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ARENAS,
  BASE_FACTION_TECH_NODES,
  buildDefaultConquestEnding,
  computeConquestSeatBreakdown,
  COSMIC_ANOMALIES,
  ELEMENT_META,
  findCardInFactions,
  isCosmicFactionSet,
  isRitualOnlyCard,
  isThereIsNoGodCard,
  MAX_ROW_CARDS,
  THE_NULL_CARD_ID,
  TECH_CATALOG,
  type BoardCard,
  type BoardRowKey,
  type CardDefinition,
  type CardInstance,
  type ClientBoardCard,
  type ClientGameState,
  type ConquestLayoutMode,
  type ElementType,
  type EmoteBroadcast,
  type EmotePayload,
  type FactionDefinition,
  type GameEvent,
  type PhantomClaim,
  type PlayCardPayload,
  type RelicId,
  type RowWeatherState,
  type ShopItemId,
  type TechCardId,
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
import { ConquestEndingModal } from './ConquestEndingModal';
import { ConquestMapModal } from './ConquestMapModal';
import { CosmicAmbientOverlay } from './CosmicAmbientOverlay';
import { CrimsonStar } from './GothicOrnaments';
import { HowToPlayModal } from './HowToPlayModal';
import { MulliganModal } from './MulliganModal';
import { ScreenOrientationControl } from './ScreenOrientationControl';
import { RowWeatherFX } from './RowWeatherFX';
import { ShareCardModal } from './ShareCardModal';
import { ShopModal } from './ShopModal';
import { TechDraftModal } from './TechDraftModal';
import { TechPanelModal } from './TechPanelModal';
import { sfx } from '../audio/sfx';
import {
  CardRemovalGhost,
  inferRemovalFxKind,
  type VanishedCardGhost,
} from './CardRemovalGhost';
import { MythicCutInOverlay } from './MythicCutInOverlay';
import { CombatSkillVfxLayer } from './CombatSkillVfxLayer';
import { RelicBar } from './RelicBar';
import { useRoundDissolve } from '../utils/useRoundDissolve';
import { vibrateTap, vibrateTurn } from '../utils/haptics';
import { useGameSettings } from '../utils/gameSettings';
import { GameSettingsModal } from './GameSettingsModal';

interface ConquestBoardProps {
  state: ClientGameState;
  lastServerEvent: GameEvent | null;
  latestEmote: EmoteBroadcast | null;
  actionError: string | null;
  onMulliganSwap: (cardUid: string) => void;
  onMulliganConfirm: () => void;
  onPlayCard: (payload: PlayCardPayload) => void;
  onPass: () => void;
  onPickRelic?: (relicId: RelicId) => void;
  onUseLeaderSkill: () => void;
  onActivateOverclock: () => void;
  onActivateOrder: (
    cardUid: string,
    targetUnitSeatId?: string,
    targetGoblin?: boolean
  ) => void;
  onChallengePhantom: (targetSeatId: string, cardUid: string) => void;
  onSendEmote: (payload: EmotePayload) => void;
  onCastVote: (territoryId: string) => void;
  onSendDiplomacy: (text: string, targetTerritoryId?: string) => void;
  onMarkCoalition: (targetSeatId: string) => void;
  onPickTech: (techId: TechCardId) => void;
  onUnlockTechNode: (nodeId: string) => void;
  onShareCard: (targetSeatId: string, cardUid: string) => void;
  onBuyShopItem: (itemId: ShopItemId) => void;
  onKickPlayer?: (targetSeatId: string) => void;
  onRoundContinue: () => void;
  onSummonNull?: (targetRow?: BoardRowKey) => void;
  onRematch: () => void;
  onReturnToLobby: () => void;
  onTempLeave?: () => void;
  onLeave: () => void;
}

const SEAT_COLORS = [
  '#E06D6B',
  '#38BDF8',
  '#A78BFA',
  '#22C55E',
  '#FACC15',
  '#FB923C',
];

const QUICK_EMOTES: EmotePayload[] = [
  { emoteId: 'nice', text: 'Langkah bagus!' },
  { emoteId: 'hmm', text: 'Menarik...' },
  { emoteId: 'watch', text: 'Hati-hati!' },
  { emoteId: 'gob', text: 'Fokus Goblin!' },
  { emoteId: 'gg', text: 'GG!' },
];

const LAYOUT_LABEL: Record<ConquestLayoutMode, string> = {
  compact_ring: 'Ringkas',
  dual_ring: '2-Baris',
  hybrid_ring: 'Hybrid',
};

export function ConquestBoard({
  state,
  lastServerEvent,
  latestEmote,
  actionError,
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
  onCastVote,
  onSendDiplomacy,
  onMarkCoalition,
  onPickTech,
  onUnlockTechNode,
  onShareCard,
  onBuyShopItem,
  onKickPlayer,
  onRoundContinue,
  onSummonNull,
  onRematch,
  onReturnToLobby,
  onTempLeave,
  onLeave,
}: ConquestBoardProps) {
  const cq = state.conquest;
  const { dissolveStage, skipDissolve } = useRoundDissolve(state.phase);
  const victorySoundPlayedRef = useRef(false);
  const endingAutoShownRef = useRef(false);
  const [showEndingCinematic, setShowEndingCinematic] = useState(false);
  const [endingResultStage, setEndingResultStage] = useState<
    'hidden' | 'enter' | 'hold' | 'exit'
  >('hidden');

  useEffect(() => {
    if (state.phase === 'match_over' && dissolveStage === 'idle') {
      if (!victorySoundPlayedRef.current) {
        victorySoundPlayedRef.current = true;
        sfx.playVictory(state.winnerSeatId === state.viewerSeatId);
      }
      if (
        !endingAutoShownRef.current &&
        state.winnerSeatId &&
        state.winnerSeatId !== 'draw'
      ) {
        endingAutoShownRef.current = true;
        setShowEndingCinematic(true);
      }
    } else if (state.phase !== 'match_over') {
      victorySoundPlayedRef.current = false;
      endingAutoShownRef.current = false;
      setShowEndingCinematic(false);
      setEndingResultStage('hidden');
    }
  }, [state.phase, dissolveStage, state.winnerSeatId, state.viewerSeatId]);

  useEffect(() => {
    if (endingResultStage !== 'enter') return;
    const frame = window.requestAnimationFrame(() =>
      setEndingResultStage('hold')
    );
    return () => window.cancelAnimationFrame(frame);
  }, [endingResultStage]);

  useEffect(() => {
    if (endingResultStage !== 'hold') return;
    const timer = window.setTimeout(() => setEndingResultStage('exit'), 2500);
    return () => window.clearTimeout(timer);
  }, [endingResultStage]);

  useEffect(() => {
    if (endingResultStage !== 'exit') return;
    const timer = window.setTimeout(
      () => setEndingResultStage('hidden'),
      720
    );
    return () => window.clearTimeout(timer);
  }, [endingResultStage]);

  const enabledLayouts = cq?.settings.enabledLayouts ?? ['compact_ring', 'dual_ring', 'hybrid_ring'];
  const [layoutMode, setLayoutMode] = useState<ConquestLayoutMode>(
    () => cq?.settings.defaultLayout ?? enabledLayouts[0] ?? 'compact_ring'
  );

  useEffect(() => {
    if (!enabledLayouts.includes(layoutMode)) {
      setLayoutMode(enabledLayouts[0] ?? 'compact_ring');
    }
  }, [enabledLayouts, layoutMode]);

  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [phantomMode, setPhantomMode] = useState(false);
  const [phantomPickingClaim, setPhantomPickingClaim] = useState(false);
  const [phantomClaim, setPhantomClaim] = useState<PhantomClaim | null>(null);
  const [pendingTargetRow, setPendingTargetRow] = useState<{
    seatId: string;
    row: BoardRowKey;
  } | null>(null);
  const [pendingOrderCard, setPendingOrderCard] = useState<{
    uid: string;
    name: string;
  } | null>(null);
  const [pendingCardPick, setPendingCardPick] = useState<{
    cardInst: CardInstance;
    cardDef: CardDefinition;
    seatId: string;
    row: BoardRowKey;
  } | null>(null);
  const [inspectedData, setInspectedData] = useState<{
    card:
      | ClientBoardCard
      | { previewDef: CardDefinition; faction?: FactionDefinition };
    breakdown?: UnitScoreBreakdown;
    uid: string;
  } | null>(null);
  const [drawer, setDrawer] = useState<'none' | 'inspect' | 'log'>('none');
  const [mapOpen, setMapOpen] = useState(false);
  const [techPanelOpen, setTechPanelOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [confirmKickSeatId, setConfirmKickSeatId] = useState<string | null>(null);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [graveyardOpen, setGraveyardOpen] = useState(false);
  const [surgeTick, setSurgeTick] = useState(0);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [activeEmote, setActiveEmote] = useState<EmoteBroadcast | null>(null);
  const [bannerEvent, setBannerEvent] = useState<GameEvent | null>(null);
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
  const lastHandledEventIdRef = useRef<string | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const [chapterBanner, setChapterBanner] = useState<{
    key: string;
    tag: string;
    title: string;
    subtitle: string;
  } | null>(null);
  const lastChapterKeyRef = useRef<string>('');
  const chapterTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (chapterTimerRef.current !== null) {
        window.clearTimeout(chapterTimerRef.current);
      }
    };
  }, []);
  const [leaderTipOpen, setLeaderTipOpen] = useState(false);
  const [focusedLordSeatId, setFocusedLordSeatId] = useState<string | null>(null);
  const [highlightedUid, setHighlightedUid] = useState<string | null>(null);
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
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [bgmOn, setBgmOn] = useState(() => sfx.isBgmEnabled());
  const { settings: gameSettings, updateSettings, fxEnabled } = useGameSettings();
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const cycleGfx = () => {
    const order = ['low', 'medium', 'full'] as const;
    const nextIdx = (order.indexOf(gameSettings.graphicsQuality) + 1) % order.length;
    updateSettings({ graphicsQuality: order[nextIdx] });
  };
  const [summaryCountdown, setSummaryCountdown] = useState(8);
  const [turnCountdown, setTurnCountdown] = useState(0);
  const [dragState, setDragState] = useState<{
    inst: CardInstance;
    card: CardDefinition;
    faction?: FactionDefinition;
    x: number;
    y: number;
    hoverTarget: { seatId: string; row: BoardRowKey } | null;
  } | null>(null);
  const dragIntentRef = useRef<{
    inst: CardInstance;
    card: CardDefinition;
    faction?: FactionDefinition;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const isSpectator = state.viewerSeatId === 'spectator';
  const me = state.players[state.viewerSeatId];
  const cosmicMode = useMemo(
    () => isCosmicFactionSet(state.factionsSnapshot),
    [state.factionsSnapshot]
  );
  const { activeWeathers, dominantElement, cosmicIntensity } = useMemo(() => {
    const weathers: WeatherType[] = [];
    const elCount = new Map<ElementType, number>();
    let totalCards = 0;
    for (const sId of state.turnOrder) {
      const b = state.board[sId];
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
      cosmicIntensity: Math.min(1, weathers.length * 0.28 + totalCards * 0.04),
    };
  }, [state.board, state.turnOrder]);
  const myFaction = me ? state.factionsSnapshot[me.factionId] : undefined;
  const isEliminated = Boolean(cq?.eliminatedSeats.includes(state.viewerSeatId));
  const isMyTurn =
    state.phase === 'playing' &&
    state.activeSeatId === state.viewerSeatId &&
    !me?.passed &&
    !isEliminated;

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

  const canShareFeature = state.turnOrder.length > 2 && !isEliminated;
  const sharesUsedThisRound = cq?.cardSharesUsedThisRound?.[state.viewerSeatId] ?? 0;
  const sharesLeft = Math.max(0, 1 - sharesUsedThisRound);
  const canShareNow =
    canShareFeature &&
    sharesLeft > 0 &&
    (state.phase === 'council_vote' ||
      (state.phase === 'playing' && !me?.passed)) &&
    (me?.hand?.length ?? 0) > 0;

  const seatTotals = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeConquestSeatBreakdown>> = {};
    for (const sId of state.turnOrder) {
      const b = state.board[sId];
      if (b) {
        map[sId] = computeConquestSeatBreakdown(
          b,
          state.arena,
          state.config.mechanics,
          cq,
          sId,
          cosmicMode
        );
      }
    }
    return map;
  }, [state.turnOrder, state.board, state.arena, state.config.mechanics, cq, cosmicMode]);

  const myBoard = state.board[state.viewerSeatId];
  const hasPlayableCardInHand = useMemo(() => {
    if (!me?.hand?.length || !myBoard) return false;
    const rowLimit = loopActive ? Number.POSITIVE_INFINITY : MAX_ROW_CARDS;
    const frontOpen = myBoard.front.length < rowLimit;
    const backOpen = myBoard.back.length < rowLimit;
    const oppFrontOpen = state.turnOrder.some(
      (otherId) =>
        otherId !== state.viewerSeatId &&
        (state.board[otherId]?.front.length ?? MAX_ROW_CARDS) < rowLimit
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
  }, [me?.hand, me?.factionId, myBoard, loopActive, state.turnOrder, state.board, state.factionsSnapshot, state.viewerSeatId]);
  const round1PassLocked = state.round === 1 && hasPlayableCardInHand;
  const selectedCardInst = me?.hand?.find((c) => c.uid === selectedCardUid);
  const selectedResolved = selectedCardInst
    ? findCardInFactions(state.factionsSnapshot, selectedCardInst.cardId, me?.factionId)
    : null;
  const selectedCardDef = selectedResolved?.card;

  const goblinRaid = cq?.goblinRaid;
  const goblinActive = Boolean(goblinRaid?.active && !goblinRaid.defeated);

  const canTargetGoblinEffect = (effect?: string) =>
    effect === 'damage_choose' ||
    effect === 'drain_choose' ||
    effect === 'damage_enemy_top' ||
    effect === 'scorch_highest' ||
    effect === 'execute_choose' ||
    effect === 'destroy_enemy_row';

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

  const canPlaceAsPhantom =
    Boolean(selectedCardDef) &&
    Boolean(state.config.mechanics.phantom) &&
    !me?.phantomUsedThisRound &&
    selectedCardDef?.type === 'unit' &&
    selectedCardDef?.effect !== 'spy_draw' &&
    !(selectedCardDef && isThereIsNoGodCard(selectedCardDef));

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

  const targetableEnemyRows = useMemo(() => {
    const rows: Array<{
      seatId: string;
      playerName: string;
      row: BoardRowKey;
      count: number;
    }> = [];
    for (const sId of state.turnOrder) {
      if (sId === state.viewerSeatId || cq?.eliminatedSeats.includes(sId)) continue;
      const b = state.board[sId];
      if (!b) continue;
      const pName = state.players[sId]?.name ?? sId;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        const units = b[rk];
        const count = isTngSelected
          ? units.filter((c) => !isCosmicProtectedCard(c)).length
          : units.filter((c) => !c.faceDown && !isCosmicProtectedCard(c)).length;
        if (count > 0) {
          rows.push({ seatId: sId, playerName: pName, row: rk, count });
        }
      }
    }
    return rows;
  }, [state.turnOrder, state.viewerSeatId, state.board, state.players, cq?.eliminatedSeats, isTngSelected]);

  const anyEnemyScorchable = targetableEnemyRows.length > 0;

  const anyEnemyTargetable = useMemo(() => {
    const isSeize = selectedCardDef?.effect === 'seize_unit_choose';
    return state.turnOrder.some((sId) => {
      if (sId === state.viewerSeatId || cq?.eliminatedSeats.includes(sId)) return false;
      const b = state.board[sId];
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
  }, [state.turnOrder, state.viewerSeatId, state.board, cq?.eliminatedSeats, selectedCardDef?.effect]);

  const anyEnemyCurseTarget = useMemo(() => {
    return state.turnOrder.some((seatId) => {
      if (
        seatId === state.viewerSeatId ||
        cq?.eliminatedSeats.includes(seatId)
      ) {
        return false;
      }
      const board = state.board[seatId];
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
          seatTotals[seatId]?.[row].units[card.uid]?.total ??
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
  }, [
    state.turnOrder,
    state.viewerSeatId,
    state.board,
    state.factionsSnapshot,
    seatTotals,
    cq?.eliminatedSeats,
  ]);

  const needsManualTarget =
    Boolean(selectedCardDef) &&
    !phantomMode &&
    ((isSingleTargetEffect(selectedCardDef?.effect) &&
      (selectedCardDef?.effect === 'curse_transform'
        ? anyEnemyCurseTarget
        : anyEnemyTargetable ||
        (goblinActive && canTargetGoblinEffect(selectedCardDef?.effect)))) ||
      ((selectedCardDef?.effect === 'scorch_highest' ||
        selectedCardDef?.effect === 'destroy_enemy_row') &&
        (anyEnemyScorchable || goblinActive)) ||
      (selectedCardDef?.effect === 'consume_ally_choose' && ownHasFaceUpUnits) ||
      (goblinActive && selectedCardDef?.effect === 'damage_enemy_top'));

  useEffect(() => {
    if (!isMyTurn || !selectedCardInst) {
      setSelectedCardUid(null);
      setPhantomMode(false);
      setPhantomPickingClaim(false);
      setPhantomClaim(null);
      setPendingTargetRow(null);
      setPendingCardPick(null);
    }
    if (!isMyTurn) {
      setPendingOrderCard(null);
    }
  }, [isMyTurn, selectedCardInst]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        selectedCardUid ||
        pendingTargetRow ||
        pendingCardPick ||
        pendingOrderCard ||
        phantomMode
      ) {
        setSelectedCardUid(null);
        setPendingTargetRow(null);
        setPendingCardPick(null);
        setPendingOrderCard(null);
        setPhantomMode(false);
        setPhantomPickingClaim(false);
        setPhantomClaim(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedCardUid,
    pendingTargetRow,
    pendingCardPick,
    pendingOrderCard,
    phantomMode,
  ]);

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
      const b = state.board[sId];
      if (!b) continue;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        for (const card of b[rk]) {
          if ('hidden' in card && card.hidden) continue;
          const unitBd = seatTotals[sId]?.[rk].units[card.uid];
          const curScore = unitBd?.total ?? card.power + card.permanentBonus + card.revealBonus;
          const curShield = Boolean(card.shield);
          const curArmor = Math.max(0, card.armor ?? 0);
          const curTp = Math.max(0, card.tempPower ?? 0);
          const curBounty = Boolean(card.bounty);
          const resolvedCard = findCardInFactions(
            state.factionsSnapshot,
            card.cardId,
            card.factionId
          );
          nextSnap[card.uid] = {
            score: curScore,
            shield: curShield,
            armor: curArmor,
            tempPower: curTp,
            bounty: curBounty,
            seatId: sId,
            row: rk,
            name: resolvedCard?.card.name ?? card.cardId,
            artImageUrl: resolvedCard?.card.artImageUrl,
          };

          const prev = prevBoardSnapRef.current[card.uid];
          if (!prev) continue;
          const entries: CombatFloatEntry[] = [];
          if (prev.shield && !curShield) {
            sfx.playShieldBlock();
            entries.push({ id: `cf_${now}_${card.uid}_shd`, text: 'SHIELD!', tone: 'shield' });
          }
          if (curTp < prev.tempPower) {
            entries.push({
              id: `cf_${now}_${card.uid}_tplost`,
              text: `-${prev.tempPower - curTp} TP`,
              tone: 'shield',
            });
          } else if (curTp > prev.tempPower) {
            entries.push({
              id: `cf_${now}_${card.uid}_tpgain`,
              text: `+${curTp - prev.tempPower} TP`,
              tone: 'buff',
            });
          }
          if (curArmor < prev.armor) {
            entries.push({
              id: `cf_${now}_${card.uid}_arm`,
              text: `-${prev.armor - curArmor} ARM`,
              tone: 'shield',
            });
          }
          const delta = curScore - prev.score;
          if (delta !== 0) {
            entries.push({
              id: `cf_${now}_${card.uid}_hp`,
              text: delta > 0 ? `+${delta}` : `${delta}`,
              tone: delta > 0 ? 'buff' : 'dmg',
            });
          }
          if (!prev.bounty && curBounty) {
            entries.push({ id: `cf_${now}_${card.uid}_bnt`, text: 'BURUAN!', tone: 'bounty' });
          }
          if (entries.length > 0) {
            spawned[card.uid] = entries;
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
    if (!lastServerEvent || lastServerEvent.kind === 'system') return;
    if (lastHandledEventIdRef.current === lastServerEvent.id) return;
    lastHandledEventIdRef.current = lastServerEvent.id;
    setBannerEvent(lastServerEvent);
    setHighlightedUid(lastServerEvent.highlightCardUid ?? null);

    if (
      lastServerEvent.kind === 'play_card' ||
      lastServerEvent.kind === 'order_skill' ||
      lastServerEvent.kind === 'deathwish' ||
      lastServerEvent.kind === 'weather_tick' ||
      lastServerEvent.kind === 'goblin_raid' ||
      lastServerEvent.kind === 'env_event' ||
      lastServerEvent.kind === 'leader_skill'
    ) {
      setSurgeTick((n) => n + 1);
    }

    const k = lastServerEvent.kind;
    if (k === 'goblin_raid') {
      if (cq?.goblinRaid?.bossSfxUrl) sfx.playUrl(cq.goblinRaid.bossSfxUrl);
      else sfx.playGoblinRaid();
    } else if (k === 'env_event') {
      if (cq?.environmentEvent?.sfxUrl) sfx.playUrl(cq.environmentEvent.sfxUrl);
      else sfx.playWeather();
    } else if (k === 'territory_capture') sfx.playTerritoryCapture();
    else if (k === 'council_vote') sfx.playCouncilVote();
    else if (k === 'tech_pick') sfx.playTechUnlock();
    else if (k === 'play_phantom') sfx.playPhantom();
    else if (k === 'challenge_win') sfx.playChallenge(true);
    else if (k === 'challenge_fail') sfx.playChallenge(false);
    else if (k === 'pass' || k === 'auto_pass') sfx.playPass();
    else if (k === 'overclock') sfx.playOverclock();
    else if (k === 'bounty_claim') sfx.playBountyClaim();
    else if (k === 'card_share') sfx.playBuff();
    else if (k === 'shop_buy') sfx.playTechUnlock();
    else if (k === 'engine_tick') sfx.playBuff();
    else if (k === 'weather_tick') sfx.playDamage();
    else if (k === 'leader_skill') {
      const actor = state.players[lastServerEvent.actorSeatId];
      const fac = actor ? state.factionsSnapshot[actor.factionId] : undefined;
      sfx.playLeaderSkill(fac?.leader);
    } else if (k === 'order_skill') {
      const res = lastServerEvent.cardId
        ? findCardInFactions(state.factionsSnapshot, lastServerEvent.cardId)
        : null;
      sfx.playOrderSkill(res?.card);
    } else if (k === 'deathwish') {
      const res = lastServerEvent.cardId
        ? findCardInFactions(state.factionsSnapshot, lastServerEvent.cardId)
        : null;
      sfx.playDeathwish(res?.card);
    } else if (k === 'round_end') {
      sfx.playRoundEnd();
    } else if (k === 'play_card') {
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

    const dramaticSub = `${lastServerEvent.title} ${lastServerEvent.subtitle}`.toLowerCase();
    const isDramaticSkill =
      dramaticSub.includes('kutukan') ||
      dramaticSub.includes('banish') ||
      dramaticSub.includes('direbut') ||
      dramaticSub.includes('scorch') ||
      dramaticSub.includes('hangus') ||
      dramaticSub.includes('the null') ||
      dramaticSub.includes('there is no god');
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    const eventId = lastServerEvent.id;
    bannerTimerRef.current = window.setTimeout(() => {
      setBannerEvent((p) => (p?.id === eventId ? null : p));
      setHighlightedUid(null);
      bannerTimerRef.current = null;
    }, isDramaticSkill ? 3400 : 1600);
  }, [lastServerEvent, state.phase, state.winnerSeatId, state.viewerSeatId]);

  useEffect(() => {
    if (!latestEmote) return;
    setActiveEmote(latestEmote);
    sfx.playEmote();
    const t = setTimeout(() => {
      setActiveEmote((p) => (p?.id === latestEmote.id ? null : p));
    }, 2600);
    return () => clearTimeout(t);
  }, [latestEmote]);

  useEffect(() => {
    if (state.phase !== 'round_summary' || !state.phaseDeadline) return;
    const tick = () =>
      setSummaryCountdown(Math.max(0, Math.ceil((state.phaseDeadline! - Date.now()) / 1000)));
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
      setTurnCountdown(Math.max(0, Math.ceil((state.phaseDeadline! - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [state.phase, state.phaseDeadline]);

  const isRowLegal = (
    def: CardDefinition | undefined,
    seatId: string,
    row: BoardRowKey
  ): boolean => {
    if (!isMyTurn || !def || pendingTargetRow || pendingCardPick || pendingOrderCard) return false;
    if (cq?.eliminatedSeats.includes(seatId)) return false;

    if (phantomMode) {
      return (
        seatId === state.viewerSeatId &&
        def.type === 'unit' &&
        def.effect !== 'spy_draw' &&
        !isThereIsNoGodCard(def) &&
        (myBoard?.[row].length ?? 0) < effectiveRowLimit &&
        (def.row === 'any' || def.row === row)
      );
    }

    if (def.type === 'weather') {
      if (
        def.effect === 'weather_frost' ||
        def.effect === 'weather_corrosion' ||
        def.effect === 'weather_storm' ||
        def.effect === 'cleaner_row_execute' ||
        def.effect === 'scorch_highest' ||
        def.effect === 'damage_row_all'
      ) {
        return seatId !== state.viewerSeatId;
      }
      if (def.effect === 'weather_rally' || def.effect === 'weather_bloodmoon') {
        return seatId === state.viewerSeatId;
      }
      return true;
    }
    if (def.effect === 'spy_draw') {
      return (
        seatId !== state.viewerSeatId &&
        row === 'front' &&
        (state.board[seatId]?.front.length ?? 0) < effectiveRowLimit
      );
    }
    if (seatId !== state.viewerSeatId) return false;
    if ((myBoard?.[row].length ?? 0) >= effectiveRowLimit) return false;
    return def.row === 'any' || def.row === row;
  };

  const getAutoLegalRowForSeat = (
    def: CardDefinition | undefined,
    seatId: string
  ): BoardRowKey | null => {
    if (!def) return null;
    if (isRowLegal(def, seatId, 'front')) return 'front';
    if (isRowLegal(def, seatId, 'back')) return 'back';
    return null;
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

  const placeCard = (
    inst: CardInstance,
    def: CardDefinition,
    seatId: string,
    row: BoardRowKey
  ) => {
    if (!isRowLegal(def, seatId, row)) return;

    if (
      phantomMode &&
      phantomClaim &&
      def.type === 'unit' &&
      def.effect !== 'spy_draw' &&
      !isThereIsNoGodCard(def)
    ) {
      onPlayCard({
        cardUid: inst.uid,
        targetSeatId: seatId,
        targetRow: row,
        faceDown: true,
        claim: phantomClaim,
      });
      setSelectedCardUid(null);
      setPhantomMode(false);
      setPhantomPickingClaim(false);
      setPhantomClaim(null);
      setPendingTargetRow(null);
      return;
    }

    if (
      def.effect === 'summon_graveyard' ||
      def.effect === 'summon_any_graveyard' ||
      def.effect === 'summon_deck' ||
      def.effect === 'summon_faction_card' ||
      def.effect === 'devour_hand_choose'
    ) {
      const candidates = getPickerCandidates(def, row, inst.uid);
      if (candidates.length > 0) {
        setSelectedCardUid(inst.uid);
        setPendingCardPick({ cardInst: inst, cardDef: def, seatId, row });
        return;
      }
    }
    const isDirectEnemyRowPower =
      def.type === 'weather' &&
      seatId !== state.viewerSeatId &&
      (def.effect === 'scorch_highest' ||
        def.effect === 'cleaner_row_execute' ||
        def.effect === 'damage_row_all');

    const needsPick =
      !isDirectEnemyRowPower &&
      ((isSingleTargetEffect(def.effect) &&
        (def.effect === 'curse_transform'
          ? anyEnemyCurseTarget
          : anyEnemyTargetable ||
          (goblinActive && canTargetGoblinEffect(def.effect)))) ||
      ((def.effect === 'scorch_highest' ||
        def.effect === 'destroy_enemy_row' ||
        def.effect === 'piercing_row_scorch' ||
        def.effect === 'cleaner_row_execute' ||
        def.effect === 'shuten_mass_execute' ||
        def.effect === 'lock_row_all' ||
        def.effect === 'push_enemy_row') &&
        (anyEnemyScorchable || goblinActive)) ||
      (def.effect === 'consume_ally_choose' && ownHasFaceUpUnits) ||
      (goblinActive && def.effect === 'damage_enemy_top'));

    if (needsPick) {
      setSelectedCardUid(inst.uid);
      setPendingTargetRow({ seatId, row });
      return;
    }

    onPlayCard({
      cardUid: inst.uid,
      targetSeatId: seatId,
      targetRow: row,
      ...(isDirectEnemyRowPower
        ? { targetUnitSeatId: seatId, targetUnitRow: row }
        : {}),
    });
    setSelectedCardUid(null);
    setPendingTargetRow(null);
  };

  const dragPlaceRef = useRef(placeCard);
  const dragLegalRef = useRef(isRowLegal);
  const dragAutoRef = useRef(getAutoLegalRowForSeat);
  dragPlaceRef.current = placeCard;
  dragLegalRef.current = isRowLegal;
  dragAutoRef.current = getAutoLegalRowForSeat;

  useEffect(() => {
    const findDrop = (
      x: number,
      y: number,
      def: CardDefinition
    ): { seatId: string; row: BoardRowKey } | null => {
      const els = document.elementsFromPoint(x, y);
      for (const el of els) {
        if (!(el instanceof HTMLElement)) continue;
        const dropEl = el.closest('[data-cq-seat]') as HTMLElement | null;
        if (!dropEl) continue;
        const seatId = dropEl.dataset.cqSeat;
        const explicitRow = dropEl.dataset.cqRow as BoardRowKey | undefined;
        if (!seatId) continue;
        if (explicitRow && dragLegalRef.current(def, seatId, explicitRow)) {
          return { seatId, row: explicitRow };
        }
        const autoRow = dragAutoRef.current(def, seatId);
        if (autoRow) return { seatId, row: autoRow };
      }
      return null;
    };

    const onMove = (e: PointerEvent) => {
      const intent = dragIntentRef.current;
      if (!intent) return;
      const dx = e.clientX - intent.startX;
      const dy = e.clientY - intent.startY;
      if (!intent.active) {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.15 || dy > -8) {
          dragIntentRef.current = null;
          return;
        }
        intent.active = true;
        suppressNextClickRef.current = true;
        sfx.playSelect();
        setSelectedCardUid(intent.inst.uid);
        setPendingTargetRow(null);
      }
      setDragState({
        inst: intent.inst,
        card: intent.card,
        faction: intent.faction,
        x: e.clientX,
        y: e.clientY,
        hoverTarget: findDrop(e.clientX, e.clientY, intent.card),
      });
    };

    const onUp = (e: PointerEvent) => {
      const intent = dragIntentRef.current;
      dragIntentRef.current = null;
      if (!intent || !intent.active) return;
      const hit = findDrop(e.clientX, e.clientY, intent.card);
      setDragState(null);
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
      if (hit) {
        dragPlaceRef.current(intent.inst, intent.card, hit.seatId, hit.row);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handleHandClick = (inst: CardInstance) => {
    if (suppressNextClickRef.current) return;
    const res = findCardInFactions(state.factionsSnapshot, inst.cardId, me?.factionId);
    if (res) {
      setInspectedData({
        uid: inst.uid,
        card: { previewDef: res.card, faction: res.faction },
      });
    }
    if (!isMyTurn) {
      sfx.playSelect();
      setDrawer('inspect');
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
    setPendingOrderCard(null);
  };

  const handleTargetEnemyCard = (
    card: ClientBoardCard,
    ownerSeat: string,
    targetRowKey?: BoardRowKey
  ) => {
    if (pendingOrderCard) {
      if (ownerSeat !== state.viewerSeatId) {
        onActivateOrder(pendingOrderCard.uid, ownerSeat, false);
        setPendingOrderCard(null);
      }
      return;
    }
    if (!selectedCardInst || !pendingTargetRow) return;
    onPlayCard({
      cardUid: selectedCardInst.uid,
      targetSeatId: pendingTargetRow.seatId,
      targetRow: pendingTargetRow.row,
      targetCardUid: card.uid,
      targetUnitSeatId: ownerSeat,
      targetUnitRow: targetRowKey,
    });
    setSelectedCardUid(null);
    setPendingTargetRow(null);
  };

  const handleTargetEnemyRow = (ownerSeat: string, targetRowKey: BoardRowKey) => {
    if (!selectedCardInst || !pendingTargetRow) return;
    onPlayCard({
      cardUid: selectedCardInst.uid,
      targetSeatId: pendingTargetRow.seatId,
      targetRow: pendingTargetRow.row,
      targetUnitSeatId: ownerSeat,
      targetUnitRow: targetRowKey,
    });
    setSelectedCardUid(null);
    setPendingTargetRow(null);
  };

  const handleAttackGoblin = () => {
    if (!goblinActive) return;
    if (pendingOrderCard) {
      onActivateOrder(pendingOrderCard.uid, undefined, true);
      setPendingOrderCard(null);
      return;
    }
    if (selectedCardInst && pendingTargetRow) {
      onPlayCard({
        cardUid: selectedCardInst.uid,
        targetSeatId: pendingTargetRow.seatId,
        targetRow: pendingTargetRow.row,
        targetGoblin: true,
      });
      setSelectedCardUid(null);
      setPendingTargetRow(null);
    }
  };

  const getSeatColor = (seatId: string) => {
    const idx = state.turnOrder.indexOf(seatId);
    return SEAT_COLORS[(idx >= 0 ? idx : 0) % SEAT_COLORS.length];
  };

  // Reorder seats clockwise starting from Viewer so Viewer is anchored at bottom in circular layout
  const viewerIdx = Math.max(0, state.turnOrder.indexOf(state.viewerSeatId));
  const orderedSeats = [
    ...state.turnOrder.slice(viewerIdx),
    ...state.turnOrder.slice(0, viewerIdx),
  ];
  const rivalSeats = orderedSeats.slice(1);

  const contestedTerritory = cq?.territories.find(
    (t) => t.id === cq.contestedTerritoryId
  );

  useEffect(() => {
    if (state.phase !== 'council_vote' && state.phase !== 'playing') return;
    const key = `${state.round}:${state.phase}:${contestedTerritory?.id ?? ''}`;
    if (lastChapterKeyRef.current === key) return;
    lastChapterKeyRef.current = key;
    const tag =
      state.phase === 'council_vote'
        ? `DEWAN PERANG · RONDE ${state.round}`
        : `BABAK ${state.round} · PEREBUTAN WILAYAH`;
    const title =
      state.phase === 'council_vote'
        ? 'Pemilihan Target Penaklukan'
        : contestedTerritory?.name ?? 'Medan Perang Lord';
    const subtitle =
      state.phase === 'council_vote'
        ? 'Para Lord menentukan wilayah yang akan diperebutkan ronde ini'
        : `Arena ${ARENAS[state.arena].name} — rebut kendali wilayah sebelum lawan!`;
    setChapterBanner({ key, tag, title, subtitle });
    if (chapterTimerRef.current !== null) {
      window.clearTimeout(chapterTimerRef.current);
    }
    chapterTimerRef.current = window.setTimeout(() => {
      setChapterBanner((prev) => (prev?.key === key ? null : prev));
      chapterTimerRef.current = null;
    }, 1650);
  }, [state.round, state.phase, contestedTerritory?.id, contestedTerritory?.name, state.arena]);

  const envWeatherPreview: RowWeatherState | null = useMemo(() => {
    const ek = cq?.environmentEvent?.effectKind;
    if (ek) {
      switch (ek) {
        case 'weather_front_frost':
          return { type: 'frost', turnsLeft: null };
        case 'weather_back_storm':
          return { type: 'storm', turnsLeft: 2 };
        case 'weather_front_rally':
          return { type: 'rally', turnsLeft: null };
        case 'weather_front_corrosion':
          return { type: 'corrosion', turnsLeft: null };
        case 'weather_back_eclipse':
          return { type: 'eclipse', turnsLeft: null };
        case 'weather_front_bloodmoon':
        case 'boss_raid':
          return { type: 'bloodmoon', turnsLeft: null };
        default:
          return null;
      }
    }
    switch (cq?.environmentEvent?.type) {
      case 'blizzard':
        return { type: 'frost', turnsLeft: null };
      case 'tempest':
        return { type: 'storm', turnsLeft: 2 };
      case 'rally_season':
        return { type: 'rally', turnsLeft: null };
      case 'plague_mist':
        return { type: 'corrosion', turnsLeft: null };
      case 'grand_eclipse':
        return { type: 'eclipse', turnsLeft: null };
      case 'goblin_raid':
        return { type: 'bloodmoon', turnsLeft: null };
      default:
        return null;
    }
  }, [cq?.environmentEvent?.type, cq?.environmentEvent?.effectKind]);

  const myLeader = myFaction?.leader;
  const leaderAvailable =
    isMyTurn &&
    Boolean(myLeader) &&
    (myLeader?.scope === 'match'
      ? !me?.leaderUsedInMatch
      : !me?.leaderUsedThisRound);

  const renderLordZone = (
    seatId: string,
    mode: 'compact' | 'dual' | 'large_viewer'
  ) => {
    const p = state.players[seatId];
    const b = state.board[seatId];
    if (!p || !b) return null;
    const faction = state.factionsSnapshot[p.factionId];
    const total = seatTotals[seatId];
    const isMe = seatId === state.viewerSeatId;
    const isTurn = state.activeSeatId === seatId && state.phase === 'playing';
    const elim = Boolean(cq?.eliminatedSeats.includes(seatId));
    const terrCount =
      cq?.territories.filter((t) => t.ownerSeatId === seatId).length ?? p.gems;
    const isDefender = cq?.defenderSeatId === seatId;
    const color = getSeatColor(seatId);

    const activeDef = dragState?.card ?? selectedCardDef;
    const isFrontLegal = isRowLegal(activeDef, seatId, 'front');
    const isBackLegal = isRowLegal(activeDef, seatId, 'back');
    const needsCompactRowChoice = mode === 'compact' && isFrontLegal && isBackLegal;
    const autoRow = needsCompactRowChoice ? null : getAutoLegalRowForSeat(activeDef, seatId);

    const seatHasActiveTaunt =
      b.front.some((c) => !c.faceDown && !c.locked && c.taunt) ||
      b.back.some((c) => !c.faceDown && !c.locked && c.taunt);

    const renderUnit = (
      card: ClientBoardCard,
      bd?: UnitScoreBreakdown,
      rowKey?: BoardRowKey
    ) => (
      <BoardCardItem
        key={card.uid}
        card={card}
        factionsSnapshot={state.factionsSnapshot}
        breakdown={bd}
        combatFloats={combatFloats[card.uid]}
        highlighted={highlightedUid === card.uid}
        targetable={(() => {
          if (elim || card.faceDown || card.hidden) {
            return false;
          }
          if (isCosmicProtectedCard(card)) {
            return false;
          }
          if (pendingOrderCard) {
            if (isMe) return false;
            if (seatHasActiveTaunt) {
              return Boolean(!card.locked && card.taunt);
            }
            return !card.immune;
          }
          if (
            !pendingTargetRow ||
            selectedCardDef?.effect === 'damage_enemy_top'
          ) {
            return false;
          }
          if (selectedCardDef?.effect === 'consume_ally_choose') {
            return isMe;
          }
          if (isMe) return false;
          if (selectedCardDef?.effect === 'curse_transform') {
            if (!rowKey) return false;
            const eligibleUnits = b[rowKey].filter(
              (unit): unit is BoardCard =>
                !unit.faceDown &&
                !unit.hidden &&
                !unit.immune &&
                !isUniqueProtectedTarget(unit)
            );
            if (eligibleUnits.length === 0) return false;
            const scoreOf = (unit: BoardCard) =>
              total?.[rowKey]?.units[unit.uid]?.total ??
              unit.power +
                unit.permanentBonus +
                unit.revealBonus +
                (unit.tempPower ?? 0);
            const strongestScore = Math.max(...eligibleUnits.map(scoreOf));
            return (
              !card.immune &&
              !isUniqueProtectedTarget(card) &&
              (seatHasActiveTaunt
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
          if (seatHasActiveTaunt) {
            return Boolean(!card.locked && card.taunt);
          }
          return !card.immune;
        })()}
        onTargetClick={(c) => handleTargetEnemyCard(c, seatId, rowKey)}
        onNonTargetClick={
          pendingTargetRow || pendingOrderCard
            ? (c) => {
                if (elim) {
                  showTargetReject('Lord ini sudah tereliminasi dari pertempuran.');
                  return;
                }
                if (pendingOrderCard) {
                  if (isMe) {
                    showTargetReject('Klik unit lawan yang bercahaya merah untuk target Order.');
                  } else if (c.faceDown || c.hidden) {
                    showTargetReject('Kartu Phantom yang masih tertutup tidak bisa menjadi target Order.');
                  } else if (isCosmicProtectedCard(c)) {
                    showTargetReject('Entitas kosmik kebal dari skill Order.');
                  } else if (seatHasActiveTaunt && (c.locked || !c.taunt)) {
                    showTargetReject('Lawan memiliki unit TAUNT aktif — wajib menyerang unit TAUNT terlebih dahulu!');
                  } else if (c.immune) {
                    showTargetReject('Unit ini memiliki status Immune (Kebal).');
                  }
                  return;
                }
                if (selectedCardDef?.effect === 'consume_ally_choose') {
                  if (!isMe) {
                    showTargetReject('Efek Consume hanya dapat memakan unit Anda sendiri.');
                  } else if (c.faceDown || c.hidden) {
                    showTargetReject('Unit tertutup tidak dapat di-Consume.');
                  } else if (isCosmicProtectedCard(c)) {
                    showTargetReject('Entitas kosmik tidak dapat dimakan (Consume).');
                  }
                  return;
                }
                if (isMe) {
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
                if (seatHasActiveTaunt && (c.locked || !c.taunt)) {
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
          !pendingOrderCard &&
          !isMe &&
          isMyTurn &&
          state.config.mechanics.phantom &&
          card.faceDown === true
        }
        onChallengeClick={(c) => onChallengePhantom(seatId, c.uid)}
        canActivateOrder={
          isMe &&
          isMyTurn &&
          !pendingTargetRow &&
          !pendingOrderCard &&
          !card.faceDown &&
          !card.locked &&
          Boolean(card.orderReady) &&
          !card.orderUsed
        }
        onActivateOrder={(uid) => {
          const orderRes = !card.hidden
            ? findCardInFactions(state.factionsSnapshot, card.cardId, card.factionId)
            : null;
          if (
            orderRes?.card.orderEffect === 'damage_enemy' &&
            goblinActive &&
            anyEnemyTargetable
          ) {
            setSelectedCardUid(null);
            setPendingOrderCard({ uid, name: orderRes.card.name });
            return;
          }
          onActivateOrder(uid, undefined, goblinActive && orderRes?.card.orderEffect === 'damage_enemy');
        }}
        inspected={inspectedData?.uid === card.uid}
        isEnemy={!isMe}
        ownerFaction={faction}
        fxEnabled={fxEnabled}
        onInspect={(c, br, openDrw) => {
          setInspectedData({ uid: c.uid, card: c, breakdown: br });
          if (openDrw) setDrawer('inspect');
        }}
      />
    );

    const combinedCards = [
      ...b.front.map((c) => ({ card: c, bd: total?.front.units[c.uid], row: 'front' as BoardRowKey })),
      ...b.back.map((c) => ({ card: c, bd: total?.back.units[c.uid], row: 'back' as BoardRowKey })),
    ];

    return (
      <div
        key={seatId}
        data-cq-seat={seatId}
        onClick={() => {
          if (mode === 'compact' && selectedCardInst && selectedCardDef && autoRow && !needsCompactRowChoice) {
            placeCard(selectedCardInst, selectedCardDef, seatId, autoRow);
          }
        }}
        style={{ borderColor: isTurn ? '#C9A66B' : isMe ? 'rgba(201,166,107,0.55)' : color }}
        className={`relative grimoire-frame rounded-[2px] p-2 flex flex-col gap-1.5 transition ${
          elim ? 'opacity-45 grayscale' : ''
        } ${
          mode === 'compact' && (autoRow || needsCompactRowChoice)
            ? 'lane-drop-legal cursor-pointer'
            : ''
        }`}
      >
        {mode === 'compact' && (autoRow || needsCompactRowChoice) && (
          <div className="pointer-events-none absolute top-1 right-2 z-20">
            <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#6A1B1A]/95 border border-[#C9A66B] px-1.5 py-0.5 font-display text-[8px] font-bold uppercase tracking-[0.14em] text-[#FFFDF7]">
              + Taruh Di Sini
            </span>
          </div>
        )}
        {/* Lord Header */}
        <div className="flex items-center justify-between gap-1.5 border-b border-[#C9A66B]/18 pb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2 h-2 rotate-45 shrink-0"
              style={{ backgroundColor: color }}
            />
            <span className="font-display text-xs uppercase tracking-[0.08em] text-[#EFE6D5] truncate">
              {isMe && <PlayerRankBadge size="xs" className="mr-1 align-middle" />}
              {p.name}
              {isMe ? ' (Anda)' : ''}
            </span>
            {isDefender && (
              <span
                className="text-[8px] font-bold px-1 rounded bg-[#7E2422] text-[#FFFDF7]"
                title="Pemilik wilayah yang sedang diserang (+2 unit pertama)"
              >
                BERTAHAN
              </span>
            )}
            {cq?.coalitionTargetSeatId === seatId && (
              <span
                className="text-[8px] font-bold px-1 rounded bg-[#551414] border border-[#E06D6B] text-[#FCA5A5]"
                title="Target Koalisi! Penyerang pertama per ronde mendapat +2 poin"
              >
                KOALISI
              </span>
            )}
            {isTurn && (
              <span className="text-[8px] font-bold px-1 rounded bg-[#D4A351] text-[#141313] animate-pulse">
                GILIRAN
              </span>
            )}
            {p.passed && !elim && (
              <span className="text-[8px] font-bold px-1 rounded bg-[#3C3C3C] text-[#D9D9D9]">
                PASS
              </span>
            )}
            {elim && (
              <span className="text-[8px] font-bold px-1 rounded bg-[#551414] text-[#FCA5A5]">
                GUGUR
              </span>
            )}
            {!p.isBot && !p.connected && !elim && (
              <span
                className="inline-flex items-center gap-0.5 text-[8px] font-bold px-1 rounded bg-[#362814] border border-[#FACC15]/60 text-[#FDE68A]"
                title="Pemain terputus — menunggu koneksi kembali"
              >
                <WifiOff className="w-2.5 h-2.5" />
                TERPUTUS
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {me?.isHost && onKickPlayer && !isMe && !p.isBot && !elim && (
              confirmKickSeatId === seatId ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onKickPlayer(seatId);
                    setConfirmKickSeatId(null);
                  }}
                  onMouseLeave={() => setConfirmKickSeatId(null)}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#7E2422] text-[#FFFDF7] text-[8px] font-bold cursor-pointer"
                  title="Klik lagi untuk mengeluarkan pemain"
                >
                  <UserX className="w-2.5 h-2.5" />
                  Kick?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmKickSeatId(seatId);
                  }}
                  className={`p-0.5 rounded border cursor-pointer ${
                    !p.connected
                      ? 'bg-[#551414]/80 border-[#E06D6B] text-[#FCA5A5]'
                      : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]/70 hover:text-[#FCA5A5] hover:border-[#7E2422]'
                  }`}
                  title={`Keluarkan ${p.name} dari arena`}
                >
                  <UserX className="w-2.5 h-2.5" />
                </button>
              )
            )}
            <span
              className="inline-flex items-center gap-0.5 text-[10px] font-display font-semibold text-[#C9A66B]"
              title={`${terrCount} Wilayah dikuasai`}
            >
              <Crown className="w-3 h-3" strokeWidth={1.6} />
              {terrCount}
            </span>
            <span className="text-[9px] text-[#D9D2C5]/60">
              ({p.handCount})
            </span>
            {((total?.startingBonus ?? 0) +
              (total?.linkBonus ?? 0) +
              (total?.techBonus ?? 0) +
              (total?.shopBonus ?? 0)) >
              0 && (
              <span
                className="text-[9px] font-display px-1 rounded-[2px] bg-[#241B14] border border-[#C9A66B]/45 text-[#C9A66B]"
                title={`Bonus Wilayah: +${total?.startingBonus ?? 0} | Bonus Rantai: +${total?.linkBonus ?? 0} | Teknologi/Event: +${total?.techBonus ?? 0} | Toko: +${total?.shopBonus ?? 0}`}
              >
                +
                {(total?.startingBonus ?? 0) +
                  (total?.linkBonus ?? 0) +
                  (total?.techBonus ?? 0) +
                  (total?.shopBonus ?? 0)}
              </span>
            )}
            <span className="font-display text-base font-bold text-[#EFE6D5] border-l border-[#C9A66B]/30 pl-1.5 leading-none">
              {total?.hasInfinite ? '∞' : total?.total ?? 0}
            </span>
            {focusedLordSeatId !== seatId && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFocusedLordSeatId(seatId);
                }}
                className="p-0.5 rounded bg-[#181515] border border-[#3C3C3C] text-[#D9D9D9]/80 hover:text-[#D4A351] hover:border-[#A6834B] cursor-pointer"
                title={`Perbesar papan ${p.name}`}
              >
                <Maximize2 className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>

        {/* Cards Zone */}
        {mode === 'compact' ? (
          <div className="space-y-1">
            {needsCompactRowChoice && selectedCardInst && selectedCardDef && (
              <div className="flex flex-wrap items-center gap-1">
                {(['front', 'back'] as BoardRowKey[]).map((rk) => (
                  <button
                    key={`compact_place_${seatId}_${rk}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      placeCard(selectedCardInst, selectedCardDef, seatId, rk);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2A2013] hover:bg-[#3F2E1A] border border-[#D4A351] text-[10px] font-bold text-[#FDE68A] cursor-pointer shadow"
                  >
                    ⚔ {rk === 'front' ? 'Baris Depan' : 'Baris Belakang'} ({b[rk].length}/{loopActive ? '∞' : MAX_ROW_CARDS})
                  </button>
                ))}
              </div>
            )}
            {pendingTargetRow && isRowTargetEffect && !isMe && !elim && (
              <div className="flex flex-wrap items-center gap-1">
                {(['front', 'back'] as BoardRowKey[]).map((rk) => {
                  const rowUnits = b[rk];
                  const validCount = isTngSelected
                    ? rowUnits.length
                    : rowUnits.filter((c) => !c.faceDown).length;
                  if (validCount === 0) return null;
                  return (
                    <button
                      key={`compact_row_${seatId}_${rk}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTargetEnemyRow(seatId, rk);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#6A1B1A] hover:bg-[#7E2422] border border-[#C9A66B]/80 font-display text-[9px] uppercase tracking-wider text-[#FFFDF7] cursor-pointer shadow animate-pulse"
                    >
                      {selectedCardDef?.effect === 'destroy_enemy_row' ? 'Hanguskan' : 'Scorch'}{' '}
                      {rk === 'front' ? 'Depan' : 'Belakang'} ({validCount})
                    </button>
                  );
                })}
              </div>
            )}
            <div className="relative flex items-center gap-1 overflow-x-auto slim-scroll min-h-[78px] py-0.5">
              {combinedCards.length === 0 &&
              !vanishedGhosts.some((g) => g.seatId === seatId) ? (
                <div className="text-[10px] font-quill italic text-[#5F5F5F] px-1">
                  {autoRow
                    ? `Klik/seret kartu ke ${p.name}`
                    : 'Belum ada unit'}
                </div>
              ) : (
                <>
                  {combinedCards.map(({ card, bd, row }) => renderUnit(card, bd, row))}
                  {vanishedGhosts
                    .filter((g) => g.seatId === seatId)
                    .map((ghost) => (
                      <CardRemovalGhost key={ghost.id} ghost={ghost} compact />
                    ))}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-1">
            {(['front', 'back'] as BoardRowKey[]).map((rk) => {
              const legalRow = rk === 'front' ? isFrontLegal : isBackLegal;
              const rowCards = b[rk];
              const rowWeather = b.weather[rk];
              const rowTargetValidCount = isTngSelected
                ? rowCards.length
                : rowCards.filter((c) => !c.faceDown).length;
              const canPickEnemyRow = Boolean(
                pendingTargetRow && isRowTargetEffect && !isMe && !elim && rowTargetValidCount > 0
              );
              return (
                <div
                  key={rk}
                  data-cq-seat={seatId}
                  data-cq-row={rk}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canPickEnemyRow) {
                      handleTargetEnemyRow(seatId, rk);
                      return;
                    }
                    if (selectedCardInst && selectedCardDef && legalRow) {
                      placeCard(selectedCardInst, selectedCardDef, seatId, rk);
                    }
                  }}
                  className={`relative rounded-[2px] px-1.5 py-1 transition ${rowCards.length === 0 ? 'cq-row-empty' : ''} ${
                    canPickEnemyRow
                      ? 'lane-drop-danger cursor-pointer'
                      : legalRow
                        ? 'lane-drop-legal cursor-pointer'
                        : 'tabletop-lane'
                  }`}
                >
                  <RowWeatherFX weather={rowWeather} fxEnabled={fxEnabled} />
                  {legalRow && !canPickEnemyRow && (
                    <div className="pointer-events-none absolute top-0.5 right-1.5 z-20">
                      <span className="inline-flex items-center rounded-[2px] bg-[#6A1B1A]/95 border border-[#C9A66B] px-1.5 py-0.2 font-display text-[8px] font-bold uppercase tracking-[0.12em] text-[#FFFDF7]">
                        + Taruh
                      </span>
                    </div>
                  )}
                  <div className="relative z-10 flex items-center justify-between text-[9px] text-[#D9D2C5]/75 mb-0.5 border-b border-[#C9A66B]/12 pb-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-[9px] uppercase tracking-[0.14em] text-[#C9A66B]/85">
                        {rk === 'front' ? 'Garda Depan' : 'Baris Belakang'}
                      </span>
                      <span className="text-[9px] text-[#D9D2C5]/45">
                        {rowCards.length}/{loopActive ? '∞' : MAX_ROW_CARDS}
                      </span>
                      {canPickEnemyRow && (
                        <span className="px-1.5 py-0.2 rounded-[2px] bg-[#6A1B1A] border border-[#C9A66B] font-display text-[8px] uppercase tracking-wider text-[#FFFDF7] animate-pulse">
                          Klik untuk {selectedCardDef?.effect === 'destroy_enemy_row' ? 'Hanguskan' : 'Scorch'} Baris Ini
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {rowCards.length > MAX_ROW_CARDS && (
                        <span className="text-[8px] font-display uppercase px-1 rounded-[2px] bg-[#241A15] text-[#C9A66B] border border-[#C9A66B]/45">
                          Geser →
                        </span>
                      )}
                      <span className="font-display text-xs font-bold text-[#EFE6D5]">
                        {total?.[rk].hasInfinite ? '∞' : total ? total[rk].total : 0}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`cq-row-cards relative z-10 flex items-center overflow-x-auto slim-scroll ${
                      rowCards.length > MAX_ROW_CARDS ? 'gap-0.5' : 'gap-1'
                    } ${
                      mode === 'large_viewer' ? 'min-h-[96px]' : 'min-h-[68px]'
                    }`}
                  >
                    {rowCards.length === 0 &&
                    !vanishedGhosts.some((g) => g.seatId === seatId && g.row === rk) ? (
                      <span className="font-quill italic text-[11px] text-[#9E9489]/55 pl-1">
                        {legalRow
                          ? '+ Klik atau seret kartu ke baris ini'
                          : rk === 'front'
                            ? '— Baris Depan —'
                            : '— Baris Belakang —'}
                      </span>
                    ) : (
                      <>
                        {rowCards.map((c) => renderUnit(c, total?.[rk].units[c.uid], rk))}
                        {vanishedGhosts
                          .filter((g) => g.seatId === seatId && g.row === rk)
                          .map((ghost) => (
                            <CardRemovalGhost key={ghost.id} ghost={ghost} compact />
                          ))}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Distribute rivals visually for circular table
  const topRivals = rivalSeats.slice(0, Math.min(3, rivalSeats.length));
  const leftRival = rivalSeats.length >= 4 ? rivalSeats[3] : undefined;
  const rightRival = rivalSeats.length >= 5 ? rivalSeats[4] : undefined;

  return (
    <div
      className="relative h-[100dvh] w-full overflow-hidden tabletop-surface text-[#EFE6D5] flex flex-col"
    >
      <CosmicAmbientOverlay
        activeWeathers={activeWeathers}
        dominantElement={dominantElement}
        intensity={cosmicIntensity}
        surgeTick={surgeTick}
        fxEnabled={fxEnabled}
      />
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
      {chapterBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[65] flex justify-center px-4 select-none">
          <div
            onClick={() => setChapterBanner(null)}
            className="pointer-events-auto cursor-pointer animate-reveal-pop w-full max-w-md rounded-[2px] border-y border-[#C9A66B]/85 bg-[#120F0E]/96 px-6 py-2.5 text-center shadow-[0_14px_36px_rgba(0,0,0,0.88)]"
          >
            <div className="font-display text-[9px] uppercase tracking-[0.26em] text-[#C9A66B]">
              {chapterBanner.tag}
            </div>
            <div className="font-gothic text-xl sm:text-2xl text-[#FFFDF7] leading-tight mt-0.5">
              {chapterBanner.title}
            </div>
            <div className="font-quill italic text-xs text-[#D9D2C5]/80 mt-0.5">
              {chapterBanner.subtitle}
            </div>
          </div>
        </div>
      )}
      {/* Compact Top Bar */}
      <header className="shrink-0 bg-[#110F0E]/96 border-b border-[#C9A66B]/25 px-2.5 sm:px-4 py-1.5 flex flex-nowrap sm:flex-wrap items-center justify-between gap-2 z-30">
        <div className="flex flex-1 items-center gap-2 min-w-0">
          <span className="font-display text-xs font-bold tracking-[0.14em] px-2 py-0.5 rounded-[2px] bg-[#6A1B1A] border border-[#C9A66B]/70 text-[#FFFDF7] shrink-0">
            R{state.round}/{state.config.maxRounds ?? cq?.settings.defaultMaxRounds ?? 6}
          </span>
          {state.config.allOfOne && (
            <span className="antique-tag px-1.5 py-0.5 text-[8px] font-bold text-[#C9A66B] shrink-0">
              ALL OF ONE
            </span>
          )}
          {state.phase === 'playing' && turnCountdown > 0 && (
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-display font-bold border shrink-0 ${
                turnCountdown <= 10
                  ? 'bg-[#551414] border-[#E06D6B] text-[#FCA5A5] animate-pulse'
                  : 'bg-[#171413] border-[#C9A66B]/55 text-[#EFE6D5]'
              }`}
              title="Batas waktu giliran online"
            >
              <Timer className="w-3 h-3 text-[#C9A66B]" />
              {turnCountdown}s
            </span>
          )}
          <div className="min-w-0">
            <div className="font-display text-xs uppercase tracking-[0.12em] text-[#C9A66B] truncate flex items-center gap-1">
              <Crown className="w-3 h-3 shrink-0" />
              <span>{contestedTerritory?.name ?? 'Perang Lord'}</span>
            </div>
            <div className="text-[10px] text-[#D9D9D9]/75 truncate">
              {ARENAS[state.arena].name} •{' '}
              {isMyTurn
                ? pendingTargetRow
                  ? selectedCardDef?.effect === 'consume_ally_choose'
                    ? 'Pilih unit Anda sendiri untuk dimakan!'
                    : selectedCardDef?.effect === 'destroy_enemy_row'
                      ? 'Pilih kartu di baris lawan untuk menghancurkan 1 barisnya!'
                      : selectedCardDef?.effect === 'curse_transform'
                        ? 'Pilih unit terkuat di salah satu baris lawan untuk dikutuk'
                      : 'Pilih target lawan atau Goblin Boss!'
                  : selectedCardDef
                    ? 'Klik baris Anda untuk menempatkan kartu'
                    : 'Giliran Anda!'
                : me?.passed
                  ? 'Anda sudah Pass'
                  : isEliminated
                    ? 'Anda tereliminasi (Mode Penonton)'
                    : `Giliran ${state.players[state.activeSeatId ?? '']?.name ?? '...'}`}
            </div>
          </div>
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

        <div className="hidden items-center gap-1.5 flex-wrap xl:flex">
          <ScreenOrientationControl />
          {/* Trial Layout Switcher from Admin Settings */}
          {enabledLayouts.length > 1 && (
            <div className="inline-flex items-center rounded-md border border-[#3C3C3C] bg-[#181515] p-0.5">
              {enabledLayouts.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setLayoutMode(m)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                    layoutMode === m
                      ? 'bg-[#7E2422] text-[#FFFDF7]'
                      : 'text-[#D9D9D9]/75 hover:text-[#FFFDF7]'
                  }`}
                >
                  {m === 'compact_ring' ? (
                    <LayoutGrid className="w-2.5 h-2.5" />
                  ) : m === 'dual_ring' ? (
                    <Columns className="w-2.5 h-2.5" />
                  ) : (
                    <Swords className="w-2.5 h-2.5" />
                  )}
                  <span className="hidden sm:inline">{LAYOUT_LABEL[m]}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#171413] border border-[#C9A66B]/45 hover:border-[#C9A66B] font-display uppercase tracking-[0.1em] text-[10px] text-[#EFE6D5] transition cursor-pointer"
          >
            <MapIcon className="w-3 h-3 text-[#C9A66B]" />
            <span>Peta</span>
          </button>

          {cq?.settings.techTreeEnabled !== false && (() => {
            const myTp = cq?.techPoints?.[state.viewerSeatId] ?? 0;
            const myUnlocked = cq?.unlockedTechNodes?.[state.viewerSeatId] ?? [];
            const canAfford = !isEliminated && BASE_FACTION_TECH_NODES.some(
              (n) =>
                !myUnlocked.includes(n.id) &&
                (!n.requires || myUnlocked.includes(n.requires)) &&
                myTp >= n.cost
            );
            return (
              <button
                type="button"
                onClick={() => setTechPanelOpen(true)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#171413] border font-display uppercase tracking-[0.1em] text-[10px] transition cursor-pointer ${
                  canAfford
                    ? 'border-[#C9A66B] text-[#FFFDF7]'
                    : 'border-[#C9A66B]/30 text-[#D9D2C5]/85 hover:border-[#C9A66B]/70'
                }`}
                title="Panel Pohon Teknologi Faksi & Statistik Event Random"
              >
                <Cpu className="w-3 h-3 text-[#C9A66B]" />
                <span>Tech</span>
                <span className="text-[9px] text-[#C9A66B]">
                  {myTp}TP
                </span>
              </button>
            );
          })()}

          {!isEliminated && (
            <button
              type="button"
              onClick={() => setShopOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#1B1613] border border-[#C9A66B]/65 hover:border-[#C9A66B] font-display uppercase tracking-[0.1em] text-[10px] text-[#EFE6D5] transition cursor-pointer"
              title="Buka Toko Wilayah & Perbekalan"
            >
              <ShoppingBag className="w-3 h-3 text-[#C9A66B]" />
              <span>Toko</span>
              <span className="text-[9px] text-[#C9A66B]">
                {state.config.isPractice ? '∞' : `${cq?.gold?.[state.viewerSeatId] ?? 0}G`}
              </span>
            </button>
          )}

          {canShareFeature && (
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#171413] border font-display uppercase tracking-[0.1em] text-[10px] transition cursor-pointer ${
                canShareNow
                  ? 'border-[#C9A66B] text-[#FFFDF7]'
                  : 'border-[#C9A66B]/25 text-[#D9D2C5]/65'
              }`}
              title="Berbagi 1 kartu ke Lord lain (3–6 pemain)"
            >
              <Gift className="w-3 h-3 text-[#C9A66B]" />
              <span className="hidden sm:inline">Berbagi</span>
              <span className="text-[9px] text-[#C9A66B]">
                {sharesLeft}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="p-1.5 rounded-[2px] bg-[#171413] border border-[#C9A66B]/55 text-[#C9A66B] hover:border-[#C9A66B] cursor-pointer"
            title={`Pengaturan Grafis (${gameSettings.graphicsQuality.toUpperCase()}) & Suara`}
          >
            <Settings className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setEmoteOpen((o) => !o)}
            className="p-1.5 rounded bg-[#1A1717] border border-[#3C3C3C] text-[#D9D9D9] cursor-pointer"
            title="Emote Cepat"
          >
            <MessageSquare className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setDrawer((d) => (d === 'log' ? 'none' : 'log'))}
            className="p-1.5 rounded bg-[#1A1717] border border-[#3C3C3C] text-[#D9D9D9] cursor-pointer"
            title="Riwayat Aksi"
          >
            <ScrollText className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            className="p-1.5 rounded bg-[#1A1717] border border-[#A6834B]/70 text-[#D4A351] cursor-pointer"
            title="Panduan Perang Lord"
          >
            <HelpCircle className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setExitModalOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1A1717] hover:bg-[#551414]/50 border border-[#7E2422] text-[10px] font-semibold text-[#FCA5A5] cursor-pointer"
            title="Keluar dari arena"
          >
            <LogOut className="w-3 h-3" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
        <div className="ml-auto flex items-center gap-1.5 xl:hidden shrink-0">
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1A1717] border border-[#A6834B]/70 text-[10px] font-semibold text-[#D4A351] cursor-pointer"
          >
            <MapIcon className="w-3 h-3" />
            <span className="hidden sm:inline">Peta</span>
          </button>
          {cq?.settings.techTreeEnabled !== false && (
            <button
              type="button"
              onClick={() => setTechPanelOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1A1717] border border-[#38BDF8]/60 text-[10px] font-semibold text-[#BAE6FD] cursor-pointer"
            >
              <Cpu className="w-3 h-3" />
              <span className="font-mono">{cq?.techPoints?.[state.viewerSeatId] ?? 0}TP</span>
            </button>
          )}
          {!isEliminated && (
            <button
              type="button"
              onClick={() => setShopOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#211A14] border border-[#D4A351] text-[10px] font-semibold text-[#FDE68A] cursor-pointer"
            >
              <ShoppingBag className="w-3 h-3 text-[#D4A351]" />
              <span className="font-mono">
                {state.config.isPractice ? '∞' : `${cq?.gold?.[state.viewerSeatId] ?? 0}G`}
              </span>
            </button>
          )}
          <AudioMixerButton placement="down" />
          <CompactGameMenu>
            <div className="flex items-center justify-between gap-2 rounded border border-[#3C3C3C] bg-[#1A1717] px-2 py-1.5 text-[10px] text-[#D9D9D9]">
              <span>Rotasi & layar</span>
              <ScreenOrientationControl />
            </div>
            {enabledLayouts.length > 1 && (
              <div className="rounded border border-[#3C3C3C] bg-[#1A1717] p-1">
                <p className="px-1.5 py-1 text-[10px] text-[#D9D9D9]/70">Tata letak meja</p>
                <div className="flex flex-wrap gap-1">
                  {enabledLayouts.map((layout) => (
                    <button
                      key={layout}
                      type="button"
                      onClick={() => setLayoutMode(layout)}
                      className={`rounded px-2 py-1 text-[10px] ${
                        layoutMode === layout
                          ? 'bg-[#7E2422] text-[#FFFDF7]'
                          : 'bg-[#242020] text-[#D9D9D9]'
                      }`}
                    >
                      {LAYOUT_LABEL[layout]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setMapOpen(true)}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-[#D4A351]" />
              Peta wilayah
            </button>
            {cq?.settings.techTreeEnabled !== false && (
              <button
                type="button"
                onClick={() => setTechPanelOpen(true)}
                className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                <Cpu className="h-3.5 w-3.5 shrink-0 text-[#BAE6FD]" />
                Teknologi · {cq?.techPoints?.[state.viewerSeatId] ?? 0} TP
              </button>
            )}
            {!isEliminated && (
              <button
                type="button"
                onClick={() => setShopOpen(true)}
                className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#FDE68A] hover:bg-[#2B2222]"
              >
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                Toko · {state.config.isPractice ? '∞ 99k' : `${cq?.gold?.[state.viewerSeatId] ?? 0}G`}
              </button>
            )}
            {canShareFeature && (
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
              >
                <Gift className="h-3.5 w-3.5 shrink-0" />
                Berbagi kartu · {sharesLeft}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBgmOn(sfx.toggleBgm())}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
            >
              <Music className="h-3.5 w-3.5 shrink-0" />
              {bgmOn ? 'Matikan musik' : 'Nyalakan musik'}
            </button>
            <button
              type="button"
              onClick={() => setMuted(sfx.toggleMuted())}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 shrink-0" />
              )}
              {muted ? 'Nyalakan efek suara' : 'Matikan efek suara'}
            </button>
            <button
              type="button"
              onClick={cycleGfx}
              className="flex w-full min-w-0 items-center gap-1.5 rounded-[2px] px-2 py-2 text-left text-[10px] leading-tight text-[#EFE6D5] hover:bg-[#2B2222]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C9A66B]" />
              Grafis: {gameSettings.graphicsQuality.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="flex w-full min-w-0 items-center gap-1.5 rounded-[2px] px-2 py-2 text-left text-[10px] leading-tight text-[#C9A66B] hover:bg-[#2B2222]"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" />
              Pengaturan Lengkap
            </button>
            <button
              type="button"
              onClick={() => setEmoteOpen((isOpen) => !isOpen)}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              Emote cepat
            </button>
            <button
              type="button"
              onClick={() => setDrawer((drawer) => (drawer === 'log' ? 'none' : 'log'))}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
            >
              <ScrollText className="h-3.5 w-3.5 shrink-0" />
              Riwayat aksi
            </button>
            <button
              type="button"
              onClick={() => setShowHowToPlay(true)}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-2 text-left text-[10px] leading-tight text-[#D9D9D9] hover:bg-[#2B2222]"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0" />
              Panduan bermain
            </button>
            </div>
            <button
              type="button"
              onClick={() => setExitModalOpen(true)}
              className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-[#FCA5A5] hover:bg-[#551414]/50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar dari arena
            </button>
          </CompactGameMenu>
        </div>
      </header>

      {/* Eternal Loop & Pantheon Summon Banner */}
      {state.eternalLoop?.active && (
        <div className="shrink-0 bg-gradient-to-r from-[#2D0A1B] via-[#1B0F2E] to-[#0E1826] border-b border-[#E879F9]/70 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#F5D0FE]">
              <span className="px-1.5 py-0.2 rounded bg-[#7E2422] border border-[#F43F5E] text-[#FFFDF7]">
                ∞ LOOP ABADI (Siklus #{state.eternalLoop.loopCycleCount})
              </span>
              <span>Baris ∞ • Auto-Isi Kartu • Tak Ada Pemenang</span>
            </div>
            <div className="text-[10px] text-[#E2E8F0]/90 truncate">
              Segel Pantheon ({state.eternalLoop.collectedApexCardIds.length}/
              {state.eternalLoop.requiredApexCount}):{' '}
              {state.eternalLoop.collectedApexCardIds.length > 0
                ? state.eternalLoop.collectedApexCardIds
                    .map(
                      (cId) =>
                        findCardInFactions(state.factionsSnapshot, cId)?.card.name ?? cId
                    )
                    .join(', ')
                : 'Belum ada — turunkan kartu angka tertinggi faksi!'}
            </div>
          </div>
          {state.eternalLoop.nullReady && isMyTurn && onSummonNull && (
            <button
              type="button"
              onClick={() => onSummonNull('front')}
              className="shrink-0 rounded-lg bg-gradient-to-r from-[#7E2422] via-[#6D28D9] to-[#0F172A] hover:brightness-110 border border-[#F5D0FE] px-3 py-1 text-[11px] font-extrabold text-[#FFFDF7] shadow-lg cursor-pointer animate-pulse"
              title="Memanggil The Null (∞): Putuskan Loop Abadi & banish There is No God. Pemanggil tidak menang!"
            >
              ∞ PANGGIL THE NULL (Putus Loop • Tidak Menang)
            </button>
          )}
        </div>
      )}

      {state.phase === 'playing' &&
        !state.eternalLoop?.active &&
        state.eternalLoop?.resolvedByNullSeatId && (
          <div className="shrink-0 bg-gradient-to-r from-[#1E1033] via-[#130E24] to-[#0F172A] border-b border-[#C084FC]/70 px-3 py-1.5 flex items-center justify-between gap-2 z-20">
            <div className="text-[11px] font-bold text-[#E9D5FF]">
              ∞ THE NULL TURUN KE MEDAN TEMPUR — Loop Abadi diputus! Selesaikan giliran atau semua Lord klik Pass untuk melebur kartu.
            </div>
          </div>
        )}

      {/* Dissolve Choreography Banner (shown right after everyone passes, before Win/Loss popup) */}
      {dissolveStage !== 'idle' && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-lg flex justify-center">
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
                ? 'Menyaksikan formasi kartu terakhir sebelum peleburan...'
                : 'Menghitung hasil akhir pertempuran... (klik untuk lewati)'}
            </div>
          </div>
        </div>
      )}

      {isSpectator && (
        <div className="shrink-0 mx-3 mt-1 rounded-md bg-[#1B1726]/95 border border-[#A6834B] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FDE68A] z-20">
          <span className="font-semibold">
            Mode Penonton (Live) — Kartu tangan para Lord dirahasiakan.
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

      {/* Banners & Errors */}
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
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-4 w-full max-w-lg">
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
              <div className="flex items-center justify-center gap-1.5 font-gothic text-sm sm:text-base text-[#FFFDF7]">
                <CrimsonStar className="w-2.5 h-2.5" />
                <span>{bannerEvent.title}</span>
              </div>
              <div className="text-[11px] sm:text-xs text-[#EAE6DF] mt-0.5 font-medium">
                {bannerEvent.subtitle}
              </div>
            </div>
          </div>
        );
      })()}

      {actionError && (
        <div className="shrink-0 mx-3 mt-1 rounded bg-[#551414]/60 border border-[#7E2422] px-3 py-1 text-[11px] flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-[#E06D6B]" />
          {actionError}
        </div>
      )}

      {targetRejectToast && (
        <div className="shrink-0 mx-3 mt-1 rounded bg-[#2B1712] border border-[#D4A351] px-3 py-1 text-[11px] text-[#FDE68A] flex items-center gap-1.5 shadow">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#D4A351]" />
          <span>{targetRejectToast}</span>
        </div>
      )}

      {pendingTargetRow && isRowTargetEffect && targetableEnemyRows.length > 0 && (
        <div className="shrink-0 mx-2 sm:mx-3 mt-1 rounded-lg bg-[#2B1012]/95 border-2 border-[#EF4444] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-xl z-20">
          <div className="text-[11px] font-bold text-[#FECACA]">
            🔥 {selectedCardDef?.name}: Pilih Baris Lawan yang Akan {selectedCardDef?.effect === 'destroy_enemy_row' ? 'Dihanguskan' : 'Di-Scorch'}:
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {targetableEnemyRows.map((entry) => (
              <button
                key={`pick_row_${entry.seatId}_${entry.row}`}
                type="button"
                onClick={() => handleTargetEnemyRow(entry.seatId, entry.row)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#7E2422] hover:bg-[#991B1B] border border-[#FCA5A5] text-[11px] font-bold text-[#FFFDF7] cursor-pointer shadow"
              >
                🔥 {entry.playerName} — {entry.row === 'front' ? 'Depan' : 'Belakang'} ({entry.count})
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSelectedCardUid(null);
                setPendingTargetRow(null);
              }}
              className="px-2.5 py-1 rounded bg-[#1C1818] border border-[#5F5F5F] text-[11px] font-semibold text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              Batal (Esc)
            </button>
          </div>
        </div>
      )}

      {pendingTargetRow && !isRowTargetEffect && (
        <div className="shrink-0 mx-2 sm:mx-3 mt-1 rounded-lg bg-[#1F151A]/95 border-2 border-[#D4A351] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xl z-20">
          <div className="text-[11px] font-bold text-[#FDE68A]">
            🎯 {selectedCardDef?.name}:{' '}
            {selectedCardDef?.effect === 'consume_ally_choose'
              ? 'Pilih unit sekutu di papan Anda untuk dimakan.'
              : 'Klik target unit lawan (atau Goblin Boss jika aktif).'}
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedCardUid(null);
              setPendingTargetRow(null);
            }}
            className="px-2.5 py-1 rounded bg-[#1C1818] border border-[#5F5F5F] text-[11px] font-semibold text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
          >
            Batal (Esc)
          </button>
        </div>
      )}

      {pendingOrderCard && (
        <div className="shrink-0 mx-2 sm:mx-3 mt-1 rounded-lg bg-[#1A1525]/95 border-2 border-[#38BDF8] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xl z-20">
          <div className="text-[11px] font-bold text-[#BAE6FD]">
            ⚡ Order {pendingOrderCard.name}: Pilih Goblin Boss atau klik unit Lord lawan!
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {goblinActive && (
              <button
                type="button"
                onClick={handleAttackGoblin}
                className="px-2.5 py-1 rounded bg-[#7E2422] hover:bg-[#991B1B] border border-[#FCA5A5] text-[11px] font-bold text-[#FFFDF7] cursor-pointer"
              >
                🔥 Serang Boss Goblin
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onActivateOrder(pendingOrderCard.uid, undefined, false);
                setPendingOrderCard(null);
              }}
              className="px-2.5 py-1 rounded bg-[#1E3A5F] hover:bg-[#254B7A] border border-[#38BDF8] text-[11px] font-bold text-[#FFFDF7] cursor-pointer"
            >
              ⚔ Serang Lord Terkuat
            </button>
            <button
              type="button"
              onClick={() => setPendingOrderCard(null)}
              className="px-2.5 py-1 rounded bg-[#1C1818] border border-[#5F5F5F] text-[11px] font-semibold text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              Batal (Esc)
            </button>
          </div>
        </div>
      )}

      {/* Main Circular Single-Board Table + Optional Desktop Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main
          className={`flex-1 min-w-0 min-h-0 overflow-y-auto slim-scroll p-2 sm:p-3 flex flex-col gap-2 ${
            dissolveStage === 'melting'
              ? state.eternalLoop?.resolvedByNullSeatId
                ? 'board-dissolving-void'
                : 'board-dissolving'
              : ''
          }`}
        >
          {/* Top Ring Rivals */}
          {topRivals.length > 0 && (
            <div
              className={`grid gap-2 ${
                topRivals.length === 1
                  ? 'grid-cols-1'
                  : topRivals.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              {topRivals.map((sId) =>
                renderLordZone(
                  sId,
                  layoutMode === 'dual_ring' ? 'dual' : 'compact'
                )
              )}
            </div>
          )}

          {/* Middle Ring: Flank Rivals + Central Contested Hub & Goblin Boss */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch">
            {leftRival && (
              <div className="lg:col-span-3">
                {renderLordZone(
                  leftRival,
                  layoutMode === 'dual_ring' ? 'dual' : 'compact'
                )}
              </div>
            )}

            {/* Central Contested Arena Hub */}
            <div
              className={`${
                leftRival && rightRival
                  ? 'lg:col-span-6'
                  : leftRival || rightRival
                    ? 'lg:col-span-9'
                    : 'lg:col-span-12'
              } relative grimoire-frame rounded-[2px] px-3 py-2.5 overflow-hidden flex flex-col justify-between gap-2`}
            >
              <RowWeatherFX weather={envWeatherPreview} fxEnabled={fxEnabled} />
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#D4A351] font-semibold">
                    Arena Tengah Diperebutkan
                  </div>
                  <div className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-tight">
                    {contestedTerritory?.name ?? 'Peta Wilayah'}
                  </div>
                  {contestedTerritory && (
                    <div className="text-[10px] text-[#D9D9D9]/80">
                      Pasif: <strong className="text-[#D4A351]">{contestedTerritory.passiveLabel}</strong> • {ARENAS[contestedTerritory.arena].description}
                    </div>
                  )}
                </div>

                {cq?.environmentEvent && (
                  <div className="rounded-lg bg-[#141313]/90 border border-[#551414] px-2.5 py-1.5 text-right max-w-xs">
                    <div className="text-[10px] font-bold text-[#38BDF8]">
                      ✦ {cq.environmentEvent.name}
                    </div>
                    <div className="text-[10px] text-[#D9D9D9]/80 leading-snug">
                      {cq.environmentEvent.description}
                    </div>
                  </div>
                )}
              </div>

              {/* Goblin Boss Raid Interactive Panel */}
              {goblinRaid && goblinRaid.active && (
                <div
                  onClick={
                    pendingOrderCard ||
                    (pendingTargetRow && canTargetGoblinEffect(selectedCardDef?.effect))
                      ? handleAttackGoblin
                      : undefined
                  }
                  className={`relative z-10 rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition ${
                    goblinRaid.defeated
                      ? 'bg-[#152218]/90 border-[#4B6352]'
                      : pendingOrderCard ||
                          (pendingTargetRow && canTargetGoblinEffect(selectedCardDef?.effect))
                        ? 'bg-[#361616]/95 border-[#FFFDF7] ring-2 ring-[#E06D6B] cursor-pointer animate-pulse'
                        : 'bg-[#221515]/90 border-[#7E2422]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {goblinRaid.bossArtUrl ? (
                      <img
                        src={goblinRaid.bossArtUrl}
                        alt={goblinRaid.bossName ?? 'Boss'}
                        className="w-8 h-8 rounded-full object-cover border shrink-0"
                        style={{
                          borderColor:
                            (goblinRaid.bossElement &&
                              ELEMENT_META[goblinRaid.bossElement]?.color) ??
                            '#A3E635',
                        }}
                      />
                    ) : (
                      <div
                        className="p-1.5 rounded-full bg-[#141313] border shrink-0"
                        style={{
                          borderColor:
                            (goblinRaid.bossElement &&
                              ELEMENT_META[goblinRaid.bossElement]?.color) ??
                            '#A3E635',
                        }}
                      >
                        <Flame
                          className="w-4 h-4"
                          style={{
                            color:
                              (goblinRaid.bossElement &&
                                ELEMENT_META[goblinRaid.bossElement]?.color) ??
                              '#A3E635',
                          }}
                        />
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-bold text-[#FFFDF7] flex items-center gap-1.5 flex-wrap">
                        <span>
                          {goblinRaid.defeated
                            ? `${goblinRaid.bossName ?? 'Goblin Boss'} Tumbang!`
                            : `${goblinRaid.bossName ?? 'Goblin Boss'} (${goblinRaid.bossTitle ?? 'Musuh Bersama'})`}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 rounded bg-[#141313] text-[#FACC15]">
                          Ancaman: {goblinRaid.threatScore}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#D9D9D9]/80">
                        {goblinRaid.defeated
                          ? `Jarahan diraih ${state.players[goblinRaid.spoilsWinnerSeatId ?? '']?.name ?? 'Lord'}!`
                          : `HP Boss: ${goblinRaid.bossHp}/${goblinRaid.maxHp} • Serbuan (-${goblinRaid.raidDamage}) tiap putaran penuh (+${goblinRaid.threatPerCycle ?? 2} Ancaman).`}
                      </div>
                    </div>
                  </div>

                  {!goblinRaid.defeated && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-[#141313] overflow-hidden border border-[#3C3C3C]">
                        <div
                          className="h-full bg-gradient-to-r from-[#7E2422] to-[#C9A66B]"
                          style={{
                            width: `${Math.round((goblinRaid.bossHp / Math.max(1, goblinRaid.maxHp)) * 100)}%`,
                          }}
                        />
                      </div>
                      {pendingTargetRow && canTargetGoblinEffect(selectedCardDef?.effect) && (
                        <>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#7E2422] text-[10px] font-bold text-[#FFFDF7]">
                            <Crosshair className="w-3 h-3" />
                            Serang Boss!
                          </span>
                          {(selectedCardDef?.effect === 'damage_enemy_top' ||
                            selectedCardDef?.effect === 'scorch_highest') && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!selectedCardInst) return;
                                onPlayCard({
                                  cardUid: selectedCardInst.uid,
                                  targetSeatId: pendingTargetRow.seatId,
                                  targetRow: pendingTargetRow.row,
                                });
                                setSelectedCardUid(null);
                                setPendingTargetRow(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1A1717] border border-[#A6834B]/80 text-[10px] font-semibold text-[#D4A351] hover:bg-[#2B2222] cursor-pointer"
                            >
                              Serang Lawan Otomatis
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {rightRival && (
              <div className="lg:col-span-3">
                {renderLordZone(
                  rightRival,
                  layoutMode === 'dual_ring' ? 'dual' : 'compact'
                )}
              </div>
            )}
          </div>

          {/* Viewer's Own Zone (Bottom of Circle — large 2-row in Hybrid mode) */}
          {renderLordZone(
            state.viewerSeatId,
            layoutMode === 'hybrid_ring'
              ? 'large_viewer'
              : layoutMode === 'dual_ring'
                ? 'dual'
                : 'compact'
          )}
        </main>

        {/* Desktop Right Inspector & Live Battle Intel */}
        <aside className="hidden xl:flex w-64 shrink-0 border-l border-[#C9A66B]/22 bg-[#110F0E] p-3 flex-col gap-2.5 overflow-y-auto slim-scroll">
          <div className="flex items-center justify-between gap-1.5 border-b border-[#C9A66B]/18 pb-1.5">
            <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.16em] text-[#C9A66B]">
              <Info className="w-3 h-3" />
              {inspectedData ? 'Inspeksi Kartu' : 'Laporan Medan'}
            </span>
            <span className="font-display text-[8px] uppercase tracking-[0.16em] text-[#D9D2C5]/50">
              GFX {gameSettings.graphicsQuality}
            </span>
          </div>
          {inspectedData ? (
            <CardTooltip
              card={inspectedData.card}
              factionsSnapshot={state.factionsSnapshot}
              breakdown={inspectedData.breakdown}
              fxEnabled={fxEnabled}
            />
          ) : (
            <div className="space-y-3 text-xs">
              <div className="border-l-2 border-[#C9A66B]/70 bg-[#161312] pl-2.5 pr-2 py-2 space-y-1">
                <div className="font-display text-[9px] uppercase tracking-[0.16em] text-[#C9A66B]">
                  Arena · {ARENAS[state.arena].name}
                </div>
                <p className="font-quill text-xs text-[#EFE6D5]/80 leading-snug">
                  {ARENAS[state.arena].description}
                </p>
              </div>

              {contestedTerritory && (
                <div className="border-l-2 border-[#7E2422] bg-[#161212] pl-2.5 pr-2 py-2 space-y-1">
                  <div className="font-display text-[9px] uppercase tracking-[0.16em] text-[#D88280]">
                    Perebutan · {contestedTerritory.name}
                  </div>
                  <p className="font-quill text-xs text-[#EFE6D5]/80 leading-snug">
                    {contestedTerritory.passiveLabel}: {contestedTerritory.passiveDesc}
                  </p>
                </div>
              )}

              <div className="space-y-1.5 pt-1 border-t border-[#C9A66B]/15">
                <div className="font-display text-[9px] uppercase tracking-[0.16em] text-[#C9A66B]/85">
                  Kronik Aksi Terbaru
                </div>
                {state.actionLog.length === 0 ? (
                  <p className="font-quill italic text-xs text-[#8C847B]">
                    Menunggu langkah pertama para Lord...
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {state.actionLog.slice(-5).reverse().map((entry) => (
                      <div
                        key={entry.id}
                        className="border-l border-[#C9A66B]/30 pl-2 text-[10px] leading-snug text-[#D9D2C5]/80"
                      >
                        <div className="font-semibold text-[#EFE6D5]">{entry.title}</div>
                        {entry.subtitle && (
                          <div className="text-[#D9D2C5]/65">{entry.subtitle}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#C9A66B]/15 font-quill italic text-[11px] text-[#8C847B]">
                Ketuk kartu mana saja untuk membuka detail &amp; skill.
                {gameSettings.graphicsQuality === 'low' && (
                  <span className="block mt-1 text-[#C9A66B]/75">
                    Tip: Ubah Grafis ke Medium/Full di Pengaturan untuk efek salju &amp; VFX penuh.
                  </span>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Action & Hand Bar */}
      {me && (
        <div className="cq-bottom-hand-bar shrink-0 max-h-[45dvh] overflow-y-auto bg-[#141313]/95 border-t border-[#551414] px-2.5 py-1 space-y-0.5 z-20 sm:max-h-none sm:overflow-visible sm:py-1.5 sm:space-y-1">
          {/* Selected Card Preview (Mobile) + Phantom Controls + Desktop Cancel */}
          {selectedCardDef && (
            <div
              className={`${
                canPlaceAsPhantom || isMyTurn ? '' : 'xl:hidden '
              }rounded bg-[#1B1515] border border-[#7E2422] px-2.5 py-1 text-[11px] space-y-1`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="xl:hidden min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-gothic text-sm text-[#FFFDF7]">
                      {selectedCardDef.name}
                    </span>
                    <span className="font-mono font-bold text-[10px] px-1.5 rounded bg-[#7E2422]">
                      {selectedCardDef.power}
                    </span>
                    <span
                      className="text-[10px] font-semibold"
                      style={{ color: ELEMENT_META[selectedCardDef.element]?.color }}
                    >
                      {ELEMENT_META[selectedCardDef.element]?.label}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#D9D9D9] leading-snug">
                    {selectedCardDef.description}
                  </p>
                </div>
                <span className="hidden xl:inline text-[11px] text-[#D9D9D9] truncate">
                  Kartu terpilih: <strong className="text-[#FFFDF7]">{selectedCardDef.name}</strong>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDrawer('inspect')}
                    className="xl:hidden px-2 py-0.5 rounded bg-[#141313] border border-[#A6834B]/70 text-[10px] text-[#D4A351] cursor-pointer"
                  >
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
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#141313] border border-[#3C3C3C] text-[10px] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
                    title="Batalkan pilihan kartu (Esc)"
                  >
                    <X className="w-3 h-3" />
                    <span className="hidden xl:inline">Batal (Esc)</span>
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
                      Taruh Tertutup (Phantom)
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

          {/* Controls + Scrollable Hand */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex flex-col gap-1 shrink-0">
              <div className="flex items-center gap-1">
                {myLeader && (
                  <button
                    type="button"
                    disabled={!leaderAvailable}
                    onClick={() => { vibrateTap(); onUseLeaderSkill(); }}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium border bg-[#1A1717] border-[#A6834B]/70 text-[#FFFDF7] disabled:opacity-40 cursor-pointer"
                    title={myLeader.description}
                  >
                    <Crown className="w-3 h-3 text-[#A6834B]" />
                    <span className="max-w-[74px] truncate">{myLeader.skillName}</span>
                  </button>
                )}
                {myLeader && (
                  <button
                    type="button"
                    onClick={() => setLeaderTipOpen((v) => !v)}
                    className="p-1 rounded border border-[#3C3C3C] bg-[#1A1717] text-[#A6834B] cursor-pointer"
                  >
                    <Info className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                {state.config.mechanics.overclock && (
                  <button
                    type="button"
                    disabled={
                      !isMyTurn ||
                      me.overclockUsedInMatch ||
                      me.overclockActiveThisTurn ||
                      (me.hand?.length ?? 0) < 2
                    }
                    onClick={onActivateOverclock}
                    className="p-1 rounded bg-[#1A1717] border border-[#7E2422] text-[10px] text-[#FFFDF7] disabled:opacity-40 cursor-pointer"
                    title="Overclock"
                  >
                    <Timer className="w-3 h-3 text-[#7E2422]" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGraveyardOpen(true)}
                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[2px] bg-[#171413] border border-[#C9A66B]/30 text-[10px] font-display text-[#D9D2C5] cursor-pointer"
                  title="Kuburan & Deck"
                >
                  <Skull className="w-3 h-3 text-[#C9A66B]" />
                  <span>{me.discardCount}</span>
                  <span className="text-[#D9D2C5]/55">/{me.deckCount}D</span>
                </button>
                {!isEliminated && (
                  <button
                    type="button"
                    onClick={() => setShopOpen(true)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[2px] bg-[#1D1713] border border-[#C9A66B]/70 text-[10px] font-display font-bold text-[#C9A66B] cursor-pointer"
                    title="Toko Wilayah & Perbekalan"
                  >
                    <ShoppingBag className="w-3 h-3 text-[#C9A66B]" />
                    <span>{state.config.isPractice ? '∞' : `${cq?.gold?.[state.viewerSeatId] ?? 0}G`}</span>
                  </button>
                )}

          {canShareFeature && (
                  <button
                    type="button"
                    disabled={!canShareNow}
                    onClick={() => setShareModalOpen(true)}
                    className="p-1 rounded bg-[#1A1717] border border-[#A6834B]/70 text-[#FDE68A] disabled:opacity-40 cursor-pointer"
                    title={`Berbagi Kartu (${sharesLeft}/1 tersisa)`}
                  >
                    <Gift className="w-3 h-3" />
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
                  className="wax-seal-btn disabled:opacity-45 disabled:grayscale font-display uppercase tracking-wider px-3 py-1 text-[10px] cursor-pointer disabled:cursor-not-allowed"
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
            <RelicBar
              activeRelic={me.activeRelic}
              relicChoices={me.relicChoices}
              onPickRelic={onPickRelic}
            />

            <div className="flex-1 min-w-0 flex items-end gap-1.5 overflow-x-auto slim-scroll pt-0.5 pb-0">
              {(me.hand ?? []).map((inst) => {
                const res = findCardInFactions(
                  state.factionsSnapshot,
                  inst.cardId,
                  me.factionId
                );
                if (!res) return null;
                const sel = selectedCardUid === inst.uid;
                return (
                  <button
                    key={inst.uid}
                    type="button"
                    onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
                      if (!isMyTurn || (e.pointerType === 'mouse' && e.button !== 0)) return;
                      dragIntentRef.current = {
                        inst,
                        card: res.card,
                        faction: res.faction,
                        startX: e.clientX,
                        startY: e.clientY,
                        active: false,
                      };
                    }}
                    onClick={() => handleHandClick(inst)}
                    onMouseEnter={() =>
                      setInspectedData({
                        uid: inst.uid,
                        card: { previewDef: res.card, faction: res.faction },
                      })
                    }
                    className={`cq-hand-card-size sm:w-[66px] shrink-0 rounded-lg transition touch-pan-x cursor-pointer ${
                      !isMyTurn
                        ? 'opacity-70'
                        : sel
                          ? 'ring-2 ring-[#7E2422] -translate-y-1.5 shadow-xl'
                          : 'hover:-translate-y-1'
                    }`}
                  >
                    <CardView
                      card={res.card}
                      faction={res.faction}
                      usesStatus={
                        res.card.maxUsesPerMatch && res.card.maxUsesPerMatch > 0
                          ? {
                              max: res.card.maxUsesPerMatch,
                              remaining: Math.max(
                                0,
                                res.card.maxUsesPerMatch -
                                  (state.cardUseCounts?.[res.card.id] ?? 0)
                              ),
                            }
                          : res.card.oncePerMatch
                            ? {
                                max: 1,
                                remaining: state.usedOncePerMatchIds?.includes(
                                  res.card.id
                                )
                                  ? 0
                                  : 1,
                              }
                            : undefined
                      }
                      fxEnabled={fxEnabled}
                      compact
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Drawers & Overlays */}
      {drawer !== 'none' && (
        <div
          className={`${drawer === 'inspect' ? 'xl:hidden ' : ''}fixed inset-0 z-40 bg-[#141313]/80 flex items-center justify-end p-3`}
          onClick={() => setDrawer('none')}
        >
          <div
            className="w-72 max-h-[85dvh] grimoire-dialog animate-reveal-pop p-3 space-y-2 overflow-y-auto slim-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#551414] pb-1.5">
              <span className="font-gothic text-lg text-[#FFFDF7]">
                {drawer === 'inspect' ? 'Inspeksi Kartu' : 'Riwayat Perang'}
              </span>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                className="p-1 text-[#D9D9D9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {drawer === 'inspect' && inspectedData ? (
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
                    setDrawer('inspect');
                  }
                }}
              />
            )}
          </div>
        </div>
      )}

      {leaderTipOpen && myLeader && (
        <div
          className="fixed inset-0 z-50 bg-[#141313]/60 flex items-end sm:items-center justify-center p-4"
          onClick={() => setLeaderTipOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-lg bg-[#141313] border border-[#A6834B] p-4 space-y-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-gothic text-lg text-[#D4A351]">
                {myLeader.skillName}
              </span>
              <button
                type="button"
                onClick={() => setLeaderTipOpen(false)}
                className="text-[#D9D9D9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#D9D9D9]">{myLeader.description}</p>
          </div>
        </div>
      )}

      {state.phase === 'mulligan' && me && (
        <MulliganModal
          hand={me.hand ?? []}
          factionId={me.factionId}
          factionsSnapshot={state.factionsSnapshot}
          swapsLeft={me.mulliganSwapsLeft}
          maxSwaps={state.config.allOfOne ? 3 : 2}
          allOfOne={Boolean(state.config.allOfOne)}
          done={me.mulliganDone}
          deadline={state.phaseDeadline}
          opponentDone={state.turnOrder
            .filter((id) => id !== state.viewerSeatId)
            .every((id) => Boolean(state.players[id]?.mulliganDone))}
          fxEnabled={fxEnabled}
          onSwap={onMulliganSwap}
          onConfirm={onMulliganConfirm}
        />
      )}

      {focusedLordSeatId && state.players[focusedLordSeatId] && (
        <div
          className="fixed inset-0 z-40 grimoire-backdrop flex items-center justify-center p-2 sm:p-4"
          onClick={() => setFocusedLordSeatId(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90dvh] grimoire-dialog animate-reveal-pop flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#551414] bg-[#181515]">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-widest text-[#D4A351] font-semibold truncate">
                  Fokus Meja — {state.players[focusedLordSeatId].name} (
                  {state.factionsSnapshot[state.players[focusedLordSeatId].factionId]?.authorName ?? 'Faksi'})
                </div>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {(cq?.territories.filter((t) => t.ownerSeatId === focusedLordSeatId) ?? []).map((t) => (
                    <span
                      key={t.id}
                      className="text-[9px] px-1.5 py-0.5 rounded bg-[#1B1714] border border-[#A6834B]/50 text-[#FDE68A]"
                    >
                      🏰 {t.name} ({t.passiveLabel})
                    </span>
                  ))}
                  {(cq?.activeTechBuffs[focusedLordSeatId] ?? []).map((tid, idx) => (
                    <span
                      key={`${tid}_${idx}`}
                      className="text-[9px] px-1.5 py-0.5 rounded bg-[#182128] border border-[#38BDF8]/50 text-[#BAE6FD]"
                    >
                      ✦ {TECH_CATALOG[tid]?.name ?? tid}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFocusedLordSeatId(null)}
                className="p-1.5 rounded bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto slim-scroll">
              {renderLordZone(focusedLordSeatId, 'large_viewer')}
            </div>
          </div>
        </div>
      )}

      {(state.phase === 'council_vote' || mapOpen) && (
        <ConquestMapModal
          state={state}
          viewOnly={state.phase !== 'council_vote'}
          onClose={() => setMapOpen(false)}
          onCastVote={onCastVote}
          onSendDiplomacy={onSendDiplomacy}
          onMarkCoalition={onMarkCoalition}
          onOpenShareCard={() => setShareModalOpen(true)}
          sharesLeft={sharesLeft}
          onOpenShop={() => setShopOpen(true)}
          myGold={cq?.gold?.[state.viewerSeatId] ?? 0}
        />
      )}

      {shopOpen && (
        <ShopModal
          state={state}
          onClose={() => setShopOpen(false)}
          onBuyItem={onBuyShopItem}
        />
      )}

      {exitModalOpen && (
        <div
          className="fixed inset-0 z-[75] grimoire-backdrop flex items-center justify-center p-4"
          onClick={() => setExitModalOpen(false)}
        >
          <div
            className="w-full max-w-sm grimoire-dialog animate-reveal-pop p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-gothic text-xl text-[#FFFDF7]">
                Keluar dari Arena?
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
              Pilih keluar sementara jika ingin menyambung ulang nanti (180 detik), atau keluar permanen untuk mengakhiri partisipasi Anda.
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

      {shareModalOpen && (
        <ShareCardModal
          state={state}
          initialCardUid={selectedCardUid}
          fxEnabled={fxEnabled}
          onClose={() => setShareModalOpen(false)}
          onShareCard={(targetSeatId, cardUid) => {
            onShareCard(targetSeatId, cardUid);
            setSelectedCardUid(null);
            setPendingTargetRow(null);
            setShareModalOpen(false);
          }}
        />
      )}

      {techPanelOpen && (
        <TechPanelModal
          state={state}
          onClose={() => setTechPanelOpen(false)}
          onUnlockTechNode={onUnlockTechNode}
        />
      )}

      {state.phase === 'tech_draft' && (
        <TechDraftModal state={state} onPickTech={onPickTech} />
      )}

      {state.phase === 'round_summary' &&
        dissolveStage === 'idle' &&
        state.roundHistory.length > 0 && (
        <div className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4">
          {(() => {
            const latest = state.roundHistory[state.roundHistory.length - 1];
            return (
              <div className="w-full max-w-xl grimoire-dialog animate-reveal-pop p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
                <div className="text-center space-y-1">
                  <div className="text-xs font-quill italic text-[#D4A351]">
                    ✦ Hasil Ronde {latest.round} — {contestedTerritory?.name ?? 'Wilayah'} ✦
                  </div>
                  <h2 className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7]">
                    {latest.nullifiedBySeatId
                      ? '∞ SERI KEHAMPAAN — THE NULL MEMUTUS LOOP ABADI'
                      : latest.winnerSeatId === 'draw'
                        ? 'Perebutan Seri / Direbut Goblin!'
                        : `Lord ${state.players[latest.winnerSeatId]?.name ?? ''} Merebut Wilayah!`}
                  </h2>
                  {latest.nullifiedBySeatId && (
                    <p className="text-xs text-[#F5D0FE]">
                      {state.players[latest.nullifiedBySeatId]?.name ?? 'Lord'} memanggil The Null (∞), membanish There is No God selamanya, dan tidak dihitung menang.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {state.turnOrder.map((sId) => {
                    const p = state.players[sId];
                    const elim = cq?.eliminatedSeats.includes(sId);
                    const terr =
                      cq?.territories.filter((t) => t.ownerSeatId === sId).length ?? 0;
                    return (
                      <div
                        key={sId}
                        className={`rounded-lg border p-2.5 text-center ${
                          latest.winnerSeatId === sId
                            ? 'bg-[#211A14] border-[#D4A351]'
                            : 'bg-[#181515] border-[#3C3C3C]'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">
                          {p?.name}
                        </div>
                        <div className="font-gothic text-2xl text-[#FFFDF7]">
                          {(latest.scores[sId] ?? 0) >= 999999 ? '∞' : latest.scores[sId] ?? 0}
                        </div>
                        <div className="text-[10px] text-[#D4A351]">
                          {elim ? 'TERELIMINASI' : `🏰 ${terr} Wilayah`}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#551414]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-[#FDE68A] font-semibold">
                      {state.phaseDeadline
                        ? `Dekrit Teknologi dalam ${summaryCountdown}s`
                        : `Waktu Istirahat (Break) • ${state.turnOrder.filter((id) => state.players[id]?.roundContinueReady).length}/${state.turnOrder.length} Siap`}
                    </span>
                    {!isEliminated && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShopOpen(true)}
                          className="inline-flex items-center gap-1 rounded bg-[#211A14] border border-[#D4A351] px-2.5 py-1 text-[11px] font-semibold text-[#FDE68A] cursor-pointer"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          Toko ({state.config.isPractice ? '∞' : `${cq?.gold?.[state.viewerSeatId] ?? 0}G`})
                        </button>
                        {cq?.settings.techTreeEnabled !== false && (
                          <button
                            type="button"
                            onClick={() => setTechPanelOpen(true)}
                            className="inline-flex items-center gap-1 rounded bg-[#182128] border border-[#38BDF8]/60 px-2.5 py-1 text-[11px] font-semibold text-[#BAE6FD] cursor-pointer"
                          >
                            <Cpu className="w-3 h-3" />
                            Teknologi ({cq?.techPoints?.[state.viewerSeatId] ?? 0}TP)
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={me?.roundContinueReady}
                    onClick={onRoundContinue}
                    className="rounded-md bg-[#7E2422] hover:bg-[#551414] disabled:bg-[#3C3C3C] text-[#FFFDF7] font-medium px-5 py-2 text-sm cursor-pointer"
                  >
                    {me?.roundContinueReady ? 'Menunggu Lord Lain...' : 'Siap Lanjut'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {state.phase === 'match_over' && dissolveStage === 'idle' && (() => {
        const hasWinner = Boolean(state.winnerSeatId && state.winnerSeatId !== 'draw');
        const winnerPlayer = hasWinner ? state.players[state.winnerSeatId!] : undefined;
        const winnerFaction = winnerPlayer?.factionId
          ? state.factionsSnapshot[winnerPlayer.factionId] ?? null
          : null;
        const winnerEnding = hasWinner
          ? (winnerPlayer?.factionId
              ? cq?.settings.factionEndings?.[winnerPlayer.factionId]
              : undefined) ?? buildDefaultConquestEnding(winnerFaction, winnerPlayer?.name)
          : null;

        if (showEndingCinematic && winnerEnding) {
          return (
            <ConquestEndingModal
              open={true}
              ending={winnerEnding}
              faction={winnerFaction}
              winnerName={winnerPlayer?.name}
              finishLabel="Lanjut ke Klasemen Akhir"
              onFinish={() => {
                setShowEndingCinematic(false);
                setEndingResultStage('enter');
              }}
            />
          );
        }

        return (
          <>
        <div className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4">
          <div className="w-full max-w-lg grimoire-dialog animate-reveal-pop p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="text-center space-y-2">
              <Trophy className="w-10 h-10 text-[#D4A351] mx-auto" />
              <h2 className="font-gothic text-3xl text-[#FFFDF7]">
                {state.winnerSeatId === 'draw'
                  ? 'Perang Lord Berakhir Seri!'
                  : state.winnerSeatId === state.viewerSeatId
                    ? 'Kejayaan! Anda Penguasa Peta!'
                    : `Lord ${state.players[state.winnerSeatId ?? '']?.name ?? 'Lawan'} Menguasai Wilayah!`}
              </h2>
            </div>

            {winnerEnding && (
              <button
                type="button"
                onClick={() => setShowEndingCinematic(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4A351]/75 bg-[#1E1713] hover:bg-[#2A2018] py-2 px-4 text-xs font-serif font-semibold text-[#FDE68A] cursor-pointer transition"
              >
                <Crown className="w-4 h-4 text-[#E5C07B]" />
                Putar Ulang Ending Faksi — {winnerEnding.title}
              </button>
            )}

            <div className="divide-y divide-[#551414] border border-[#551414] rounded-lg overflow-hidden">
              {state.turnOrder.map((sId) => {
                const p = state.players[sId];
                const terr =
                  cq?.territories.filter((t) => t.ownerSeatId === sId).length ?? 0;
                return (
                  <div
                    key={sId}
                    className="flex items-center justify-between bg-[#181515] px-4 py-2 text-xs"
                  >
                    <span className="font-semibold">
                      {p?.name} {sId === state.winnerSeatId ? '👑' : ''}
                    </span>
                    <span className="font-mono text-[#D4A351]">
                      🏰 {terr} Wilayah
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={onRematch}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] text-[#FFFDF7] font-medium py-2 px-4 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Perang Ulang
              </button>
              <button
                type="button"
                onClick={onReturnToLobby}
                className="flex-1 rounded-md bg-[#FFFDF7] hover:bg-[#D9D9D9] text-[#141313] font-semibold py-2 px-4 cursor-pointer"
              >
                Lobi
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="rounded-md bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] text-sm py-2 px-4 cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
        {endingResultStage !== 'hidden' && (
          <div
            aria-live="assertive"
            className={`fixed inset-0 z-[65] flex items-center justify-center bg-[#080607] px-5 transition-opacity duration-700 ease-in-out ${
              endingResultStage === 'exit' ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <div
              className={`w-full max-w-2xl grimoire-dialog px-6 py-10 text-center transition-all duration-700 ease-out sm:px-12 ${
                endingResultStage === 'hold'
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'translate-y-3 scale-95 opacity-0'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.35em] text-[#D4A351] sm:text-xs">
                Klasemen Akhir
              </div>
              <h2 className="mt-4 font-gothic text-2xl text-[#FFFDF7] sm:text-4xl">
                {winnerEnding?.title ?? 'Kemenangan Wilayah'}
              </h2>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#A6834B]/40 bg-[#1A1514] px-4 py-2 text-xs text-[#FDE68A] sm:text-sm">
                {winnerFaction?.emblemImageUrl ||
                winnerFaction?.leader?.artImageUrl ||
                winnerFaction?.bannerImageUrl ? (
                  <img
                    src={
                      winnerFaction.emblemImageUrl ??
                      winnerFaction.leader?.artImageUrl ??
                      winnerFaction.bannerImageUrl
                    }
                    alt=""
                    className="h-6 w-6 rounded-full border border-[#D4A351]/70 object-cover"
                  />
                ) : (
                  <Crown className="h-4 w-4 text-[#D4A351]" />
                )}
                <span>
                  Ending Faksi · {winnerFaction?.authorName ?? 'Pemenang Wilayah'}
                </span>
              </div>
              <div className="mx-auto mt-7 max-w-md border-t border-[#A6834B]/30 pt-5">
                <div className="text-[9px] font-bold uppercase tracking-[0.3em] text-[#D9D9D9]/60">
                  Pemenang
                </div>
                <div className="mt-1 font-gothic text-2xl text-[#FDE68A] sm:text-3xl">
                  {winnerPlayer?.name ?? 'Pemain'}
                </div>
              </div>
            </div>
          </div>
        )}
          </>
        );
      })()}

      {emoteOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setEmoteOpen(false)}>
          <div
            className="fixed top-12 right-3 z-50 w-48 rounded-lg bg-[#141313]/95 border border-[#A6834B] p-2 shadow-2xl space-y-1"
            onClick={(e) => e.stopPropagation()}
          >
            {QUICK_EMOTES.map((em) => (
              <button
                key={em.emoteId}
                type="button"
                onClick={() => {
                  onSendEmote(em);
                  setEmoteOpen(false);
                }}
                className="w-full text-left px-2.5 py-1 rounded text-xs text-[#FFFDF7] hover:bg-[#7E2422]/60 cursor-pointer"
              >
                {em.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeEmote && (
        <div className="fixed top-14 right-4 z-40 pointer-events-none">
          <div className="animate-emote-pop rounded-lg bg-[#1A1616]/95 border border-[#D4A351] px-3 py-1.5 shadow-2xl text-xs">
            <strong className="text-[#D4A351]">{activeEmote.senderName}:</strong>{' '}
            <span>{activeEmote.text}</span>
          </div>
        </div>
      )}

      {graveyardOpen && me && (
        <div
          className="fixed inset-0 z-50 bg-[#141313]/88 flex items-center justify-center p-3"
          onClick={() => setGraveyardOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[82dvh] grimoire-dialog animate-reveal-pop flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#551414] bg-[#181515]">
              <span className="font-gothic text-lg flex items-center gap-2">
                <Skull className="w-4 h-4 text-[#C084FC]" />
                Kuburan ({me.discardPile?.length ?? me.discardCount}) — Sisa Deck: {me.deckCount}
              </span>
              <button
                type="button"
                onClick={() => setGraveyardOpen(false)}
                className="p-1 text-[#D9D9D9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto slim-scroll p-4 space-y-4">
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
                      <div className="text-xs font-quill italic text-[#5F5F5F] py-1">
                        Kuburan kosong.
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {pile.map((inst) => {
                          const res = findCardInFactions(
                            state.factionsSnapshot,
                            inst.cardId,
                            p.factionId
                          );
                          if (!res) return null;
                          return (
                            <CardView
                              key={`${sId}_${inst.uid}`}
                              card={res.card}
                              faction={res.faction}
                              fxEnabled={fxEnabled}
                              compact
                            />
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

      {dragState && (
        <div className="fixed inset-0 z-50 pointer-events-none">
          <div
            className="w-[68px]"
            style={{
              transform: `translate3d(${dragState.x - 34}px, ${dragState.y - 44}px, 0) scale(1.1)`,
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
      {showSettingsModal && (
        <GameSettingsModal onClose={() => setShowSettingsModal(false)} />
      )}
    </div>
  );
}
