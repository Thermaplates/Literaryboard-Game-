import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Backpack,
  CheckCircle2,
  Crosshair,
  Eye,
  Flame,
  Info,
  Layers,
  Lock,
  Menu,
  MessageSquare,
  RotateCcw,
  Save,
  ScrollText,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  UserX,
  Wand2,
  Wifi,
  X,
} from 'lucide-react';
import {
  CHAMPION_COMBO_META,
  CHAMPION_COST_META,
  CHAMPION_ROLE_INNATE_PASSIVE,
  CHAMPION_ROLE_META,
  CHAMPION_STATUS_DESCRIPTIONS,
  ELEMENT_META,
  RARITY_META,
  computePlayerGearTotals,
  computePresetTotalDurationMs,
  formatEquipmentStatsSummary,
  getEffectiveCardCost,
  inferCardComboColor,
  resolveEquipmentItem,
  resolveExpeditionItemMeta,
  resolveRuneMeta,
  resolveVfxPresetFromLibrary,
  type ChampionBattlePingEvent,
  type ChampionBattlePingKind,
  type ChampionBossPhaseEvent,
  type ChampionCardCategory,
  type ChampionCombatVfxEvent,
  type ChampionEmoteBroadcast,
  type ChampionEnemyInstance,
  type ChampionItemId,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRow,
  type ChampionRuneId,
  type ChampionSkillCard,
  type ChampionStatusInstance,
  type ChampionStatusKind,
  type ChampionUltimateCinematicEvent,
  type PixelSpriteAnimKey,
  type PixelSpriteAsset,
} from '@aetherboard/shared';
import { sfx } from '../audio/sfx';
import { CrimsonStar, FiligreeDivider } from '../components/GothicOrnaments';
import { ScreenOrientationControl } from '../components/ScreenOrientationControl';
import { useVfxLibrary } from '../contexts/VfxLibraryContext';
import { EquipmentIcon } from './EquipmentIcon';
import { useGameSettings } from '../utils/gameSettings';
import {
  ChampionsActiveVfxOverlay,
  ChampionsDragArrowOverlay,
  type ActiveChampionVfx,
} from './ChampionsBattleVfxOverlay';
import { ExpeditionInventoryModal } from './ExpeditionInventoryModal';
import { ExpeditionNodeOverlay } from './ExpeditionNodeOverlay';
import { ExpeditionTimelineBar } from './ExpeditionTimelineBar';
import { getSkillArtImgStyle } from './skillArtStyle';
import { BattlePixelUnitCanvas } from './dungeon/BattlePixelUnitCanvas';
import { BattleArena25DStage } from './BattleArena25DStage';
import {
  BossCinematicIntroOverlay,
  type BossCutscenePhase,
} from './BossCinematicIntroOverlay';
import { UltimateCinematicOverlay } from './UltimateCinematicOverlay';

interface ChampionsBattleStageProps {
  state: ChampionRoomState;
  pixelSprites?: PixelSpriteAsset[];
  pingMs?: number | null;
  error: string | null;
  onDismissError?: () => void;
  latestEmote?: ChampionEmoteBroadcast | null;
  onSendEmote?: (emoteId: string, text: string) => void;
  onPlayCard: (handIndex: number, targetId?: string) => void;
  onCastRageUltimate?: (targetId?: string) => void;
  onCastTeamSynthesis?: () => void;
  onSendBattlePing?: (kind: ChampionBattlePingKind) => void;
  bossPhaseEvent?: ChampionBossPhaseEvent | null;
  battlePing?: ChampionBattlePingEvent | null;
  ultimateCinematic?: ChampionUltimateCinematicEvent | null;
  onDismissUltimateCinematic?: () => void;
  onEndTurn: () => void;
  onRestartBattle: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onTempLeaveRoom?: () => void;
  onSaveAndExitSolo?: () => void;
  onKickPlayer?: (seatId: string) => void;
  onShareGold?: (targetSeatId: string, amount: number) => void;
  onShareItem?: (targetSeatId: string, itemId: ChampionItemId) => void;
  onClaimRewardCard: (cardId: string) => void;
  onClaimRewardRune: (runeId: ChampionRuneId, targetCardId: string) => void;
  onClaimRewardPassive: (passiveId: string) => void;
  onClaimRewardGear?: (equipmentId: string) => void;
  onBuyEquipment?: (equipmentId: string, autoEquip?: boolean) => void;
  onEquipGear?: (equipmentId: string, bagIndex?: number) => void;
  onUnequipGear?: (slotIndex: number) => void;
  onSellGear?: (source: 'equipped' | 'bag', index: number) => void;
  onSellItem?: (itemId: ChampionItemId) => void;
  onSellRune?: (runeId: ChampionRuneId, runeIndex: number) => void;
  onShareGear?: (targetSeatId: string, bagIndex: number) => void;
  onProceedToPaths: () => void;
  onChoosePath: (choiceId: string) => void;
  onCampfireAction: (
    action: 'rest' | 'upgrade' | 'socket_rune' | 'take_consumable' | 'swap_row' | 'reincarnation_stone',
    targetCardId?: string,
    runeId?: ChampionRuneId
  ) => void;
  onMerchantBuy: (offerId: string, targetCardId?: string) => void;
  onRuneForgeApply: (runeId: ChampionRuneId, targetCardId: string) => void;
  onRuneForgeUnsocket?: (targetCardId: string, runeIndex: number) => void;
  onRuneForgeFuseOnCard?: (targetCardId: string, runeId: ChampionRuneId) => void;
  onEventChoice: (choiceId: string) => void;
  onToggleNodeReady: () => void;
  onUseInventoryItem: (itemId: ChampionItemId) => void;
  onSocketInventoryRune: (
    runeId: ChampionRuneId,
    targetCardId: string,
    runeIndex: number
  ) => void;
  onFuseRunes?: (runeId: ChampionRuneId) => void;
  onCombineRunes?: (runeIndices: number[]) => void;
}

function canAffordCard(
  player: ChampionPlayerState,
  card: ChampionSkillCard
): boolean {
  const isStunned = player.statuses.some((s) => s.kind === 'stunned' && s.duration > 0);
  if (isStunned) {
    return false;
  }
  const isSilenced = player.statuses.some((s) => s.kind === 'silenced' && s.duration > 0);
  if (isSilenced && (card.category === 'spell' || card.isPowerCard)) {
    return false;
  }
  const costType = card.costType ?? 'mana';
  const effCost = getEffectiveCardCost(card);
  if (card.isXCost) {
    if (costType === 'mana') return player.energy >= 1;
    if (costType === 'essence') return player.essence >= 1;
    if (costType === 'poison') return player.poisonStacks >= 5;
    if (costType === 'health') {
      return player.hp > Math.max(1, Math.round(player.maxHp * 0.05));
    }
  }
  if (costType === 'mana') return player.energy >= effCost;
  if (costType === 'essence') return player.essence >= effCost;
  if (costType === 'poison') return player.poisonStacks >= effCost * 5;
  if (costType === 'health') {
    return player.hp > Math.round(player.maxHp * 0.05 * effCost);
  }
  return false;
}

const CARD_STYLE: Record<
  ChampionCardCategory,
  { border: string; headerBg: string; tag: string; icon: typeof Swords }
> = {
  attack: {
    border: 'border-[#7E2422] hover:border-[#E06D6B]',
    headerBg: 'bg-gradient-to-r from-[#551414] to-[#7E2422]',
    tag: 'ATTACK',
    icon: Swords,
  },
  defend: {
    border: 'border-[#4A6B82] hover:border-[#8BB4CE]',
    headerBg: 'bg-gradient-to-r from-[#1A2936] to-[#2C475E]',
    tag: 'DEFEND',
    icon: Shield,
  },
  skill: {
    border: 'border-[#A6834B] hover:border-[#F4D98B]',
    headerBg: 'bg-gradient-to-r from-[#3A2B16] to-[#6E5229]',
    tag: 'SKILL',
    icon: Sparkles,
  },
  spell: {
    border: 'border-[#6E4A7E] hover:border-[#C084FC]',
    headerBg: 'bg-gradient-to-r from-[#281633] to-[#4F2D63]',
    tag: 'SPELL',
    icon: Wand2,
  },
};

const STATUS_VISUAL: Record<ChampionStatusKind, { label: string; cls: string }> = {
  burning: {
    label: 'Burn',
    cls: 'bg-[#3B1510] border-[#F97316]/75 text-[#FDBA74]',
  },
  frozen: {
    label: 'Frost',
    cls: 'bg-[#0F2433] border-[#38BDF8]/75 text-[#BAE6FD]',
  },
  poisoned: {
    label: 'Poison',
    cls: 'bg-[#122B1B] border-[#4ADE80]/75 text-[#BBF7D0]',
  },
  bleeding: {
    label: 'Bleed',
    cls: 'bg-[#3A1118] border-[#F43F5E]/75 text-[#FECDD3]',
  },
  stunned: {
    label: 'Stun',
    cls: 'bg-[#33270E] border-[#FACC15]/80 text-[#FEF08A]',
  },
  shielded: {
    label: 'Shield',
    cls: 'bg-[#11273A] border-[#60A5FA]/80 text-[#DBEAFE]',
  },
  blessed: {
    label: 'Bless',
    cls: 'bg-[#33290E] border-[#FDE047]/80 text-[#FEF9C3]',
  },
  vulnerable: {
    label: 'Vuln',
    cls: 'bg-[#351329] border-[#E879F9]/75 text-[#F5D0FE]',
  },
  weakened: {
    label: 'Weak',
    cls: 'bg-[#2C2014] border-[#FB923C]/75 text-[#FED7AA]',
  },
  cursed: {
    label: 'Curse',
    cls: 'bg-[#261236] border-[#A855F7]/75 text-[#E9D5FF]',
  },
  thorns: {
    label: 'Thorns',
    cls: 'bg-[#0F2E22] border-[#10B981]/80 text-[#A7F3D0]',
  },
  regen: {
    label: 'Regen',
    cls: 'bg-[#102E24] border-[#34D399]/80 text-[#6EE7B7]',
  },
  enraged: {
    label: 'Enrage',
    cls: 'bg-[#451119] border-[#F43F5E]/85 text-[#FECDD3]',
  },
  silenced: {
    label: 'Silence',
    cls: 'bg-[#1E1B2E] border-[#94A3B8]/80 text-[#CBD5E1]',
  },
  marked: {
    label: 'Mark',
    cls: 'bg-[#3D0E1E] border-[#E11D48]/85 text-[#FDA4AF]',
  },
  stealth: {
    label: 'Stealth',
    cls: 'bg-[#201836] border-[#A78BFA]/80 text-[#DDD6FE]',
  },
  taunt: {
    label: 'Taunt',
    cls: 'bg-[#2B2010] border-[#FACC15]/85 text-[#FEF08A]',
  },
};

interface DragCastState {
  handIndex: number;
  card: ChampionSkillCard;
  origin: { x: number; y: number };
  pointer: { x: number; y: number };
  hoveredEnemyId: string | null;
  hoveredEnemyRow: ChampionRow | null;
  hoveredHeroId: string | null;
  overStage: boolean;
}

export function ChampionsBattleStage({
  state,
  pixelSprites = [],
  pingMs = null,
  error,
  onDismissError,
  latestEmote,
  onSendEmote,
  onPlayCard,
  onCastRageUltimate,
  onCastTeamSynthesis,
  onSendBattlePing,
  bossPhaseEvent,
  battlePing,
  ultimateCinematic,
  onDismissUltimateCinematic,
  onEndTurn,
  onRestartBattle,
  onReturnToLobby,
  onLeaveRoom,
  onTempLeaveRoom,
  onSaveAndExitSolo,
  onKickPlayer,
  onShareGold,
  onClaimRewardCard,
  onClaimRewardRune,
  onClaimRewardPassive,
  onClaimRewardGear,
  onBuyEquipment,
  onEquipGear,
  onUnequipGear,
  onSellGear,
  onSellItem,
  onSellRune,
  onShareGear,
  onProceedToPaths,
  onChoosePath,
  onCampfireAction,
  onMerchantBuy,
  onRuneForgeApply,
  onRuneForgeUnsocket,
  onRuneForgeFuseOnCard,
  onEventChoice,
  onToggleNodeReady,
  onUseInventoryItem,
  onSocketInventoryRune,
  onFuseRunes,
  onCombineRunes,
}: ChampionsBattleStageProps) {
  const { settings, updateSettings } = useGameSettings();
  const vfxLibrary = useVfxLibrary();
  const vfxLibraryRef = useRef(vfxLibrary);
  vfxLibraryRef.current = vfxLibrary;
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [dragState, setDragState] = useState<DragCastState | null>(null);
  const [activeVfx, setActiveVfx] = useState<ActiveChampionVfx[]>([]);
  const [meleeDashMap, setMeleeDashMap] = useState<
    Record<string, { phase: 'dash_in' | 'strike' | 'dash_back'; dx: number; dy: number; seq: number }>
  >({});
  const [impactHitMap, setImpactHitMap] = useState<Record<string, number>>({});
  const [vfxClearKey, setVfxClearKey] = useState(0);
  const [logOpen, setLogOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventoryInitialTab, setInventoryInitialTab] = useState<'gear' | 'runes' | 'deck'>('gear');
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [kickMenuOpen, setKickMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectTarget, setInspectTarget] = useState<
    | { side: 'hero'; unit: ChampionPlayerState }
    | { side: 'enemy'; unit: ChampionEnemyInstance }
    | null
  >(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pileModal, setPileModal] = useState<'draw' | 'discard' | null>(null);
  const [dismissedPopupKeys, setDismissedPopupKeys] = useState<Record<string, true>>({});
  const [dissolveSnapshot, setDissolveSnapshot] = useState<{
    enemies: ChampionEnemyInstance[];
    stage: number;
  } | null>(null);
  const dissolveTimerRef = useRef<number | null>(null);
  const [reincarnationOverlay, setReincarnationOverlay] = useState<{
    phase: 'dissolving' | 'popup';
    stage: number;
    remaining: number;
    triggeredAt: number;
  } | null>(null);
  const lastReincarnationAtRef = useRef<number>(0);
  const reincarnationTimerRef = useRef<number | null>(null);

  const unitRefs = useRef<Record<string, HTMLElement | null>>({});
  const lastUnitPosRef = useRef<Record<string, { x: number; y: number }>>({});
  const rowRefs = useRef<Record<ChampionRow, HTMLDivElement | null>>({
    front: null,
    back: null,
  });
  const dockRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const arenaGridRef = useRef<HTMLDivElement | null>(null);
  const [arenaFitScale, setArenaFitScale] = useState(1);
  const didDragRef = useRef(false);
  const vfxTimersRef = useRef<number[]>([]);
  const prevWaveRef = useRef<number>(state.waveIndex);
  const prevPhaseRef = useRef<ChampionRoomState['phase']>(state.phase);
  const seenVfxSeqRef = useRef<number>(
    Math.max(0, ...(state.vfxEvents ?? []).map((ev) => ev.seq))
  );

  const clearAllActiveVfx = useCallback(() => {
    for (const t of vfxTimersRef.current) {
      window.clearTimeout(t);
    }
    vfxTimersRef.current = [];
    setActiveVfx([]);
    setMeleeDashMap({});
    setImpactHitMap({});
    setVfxClearKey((k) => k + 1);
  }, []);

  const isSpectator = state.viewerSeatId === 'spectator';
  const me = isSpectator
    ? state.players[state.playerOrder[0] ?? '']
    : state.players[state.viewerSeatId];
  const isHost = !isSpectator && Boolean(me?.isHost);
  const timerRemainingSec =
    state.turnDeadlineAt && state.turnDeadlineAt > 0
      ? Math.max(0, Math.ceil((state.turnDeadlineAt - nowMs) / 1000))
      : null;

  useEffect(() => {
    if (!state.turnDeadlineAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.turnDeadlineAt]);
  const players = state.playerOrder
    .map((id) => state.players[id])
    .filter(Boolean);
  const heroBack = players.filter((p) => p.row === 'back');
  const heroFront = players.filter((p) => p.row === 'front');
  const reincarnationTriggeredAt =
    state.expedition?.reincarnationNotice?.triggeredAt ?? 0;
  const reincarnationStage =
    state.expedition?.reincarnationNotice?.stage ?? 1;
  const reincarnationRemaining =
    state.expedition?.reincarnationNotice?.remaining ?? 0;

  useEffect(() => {
    if (!reincarnationTriggeredAt || reincarnationTriggeredAt <= lastReincarnationAtRef.current) {
      return;
    }
    lastReincarnationAtRef.current = reincarnationTriggeredAt;
    setReincarnationOverlay({
      phase: 'dissolving',
      stage: reincarnationStage,
      remaining: reincarnationRemaining,
      triggeredAt: reincarnationTriggeredAt,
    });
    if (reincarnationTimerRef.current !== null) {
      window.clearTimeout(reincarnationTimerRef.current);
    }
    reincarnationTimerRef.current = window.setTimeout(() => {
      reincarnationTimerRef.current = null;
      setReincarnationOverlay((prev) =>
        prev && prev.triggeredAt === reincarnationTriggeredAt
          ? { ...prev, phase: 'popup' }
          : prev
      );
    }, 1350);
  }, [reincarnationTriggeredAt, reincarnationStage, reincarnationRemaining]);

  useEffect(() => {
    return () => {
      if (reincarnationTimerRef.current !== null) {
        window.clearTimeout(reincarnationTimerRef.current);
        reincarnationTimerRef.current = null;
      }
    };
  }, []);

  const renderedEnemies = dissolveSnapshot
    ? dissolveSnapshot.enemies
    : state.enemies.filter((e) => !e.defeated);
  const enemyFront = renderedEnemies.filter((e) => e.row === 'front');
  const enemyBack = renderedEnemies.filter((e) => e.row === 'back');

  const hasLivingFrontEnemy = state.enemies.some(
    (e) => !e.defeated && e.row === 'front'
  );

  const selectedCard: ChampionSkillCard | undefined = useMemo(() => {
    if (selectedHandIdx === null || !me) return undefined;
    const cardId = me.hand[selectedHandIdx];
    return cardId ? state.cardCatalog[cardId] : undefined;
  }, [selectedHandIdx, me, state.cardCatalog]);

  const activeCard = dragState?.card ?? selectedCard;

  const getUnitCenter = useCallback(
    (
      side: 'hero' | 'enemy',
      id: string,
      verticalAnchor: 'center' | 'feet' | 'head' = 'center'
    ) => {
      const key = `${side}:${id}`;
      const el = unitRefs.current[key];
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cx = rect.left + rect.width / 2;
          const cy =
            verticalAnchor === 'feet'
              ? rect.bottom - 10
              : verticalAnchor === 'head'
                ? rect.top + 14
                : rect.top + rect.height / 2;
          if (verticalAnchor === 'center') {
            lastUnitPosRef.current[key] = { x: cx, y: cy };
          }
          return { x: cx, y: cy };
        }
      }
      const cached = lastUnitPosRef.current[key];
      if (cached) {
        return {
          x: cached.x,
          y:
            verticalAnchor === 'feet'
              ? cached.y + 42
              : verticalAnchor === 'head'
                ? cached.y - 42
                : cached.y,
        };
      }
      if (side === 'enemy') {
        const rowEl = rowRefs.current.front ?? rowRefs.current.back;
        if (rowEl) {
          const r = rowEl.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            return {
              x: r.left + r.width / 2,
              y: verticalAnchor === 'feet' ? r.bottom - 14 : r.top + r.height / 2,
            };
          }
        }
      }
      return null;
    },
    []
  );

  // Snapshot live unit coordinates so wave-killing skills still resolve target positions
  useEffect(() => {
    for (const [key, el] of Object.entries(unitRefs.current)) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        lastUnitPosRef.current[key] = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
    }
  }, [state.waveIndex, state.round, state.enemies, players]);

  useEffect(() => {
    const preload = new Image();
    preload.src = '/vfx/slash-golden.png';
    return () => {
      for (const t of vfxTimersRef.current) {
        window.clearTimeout(t);
      }
      vfxTimersRef.current = [];
      if (dissolveTimerRef.current !== null) {
        window.clearTimeout(dissolveTimerRef.current);
        dissolveTimerRef.current = null;
      }
    };
  }, []);

  // Auto-clear targeting if hand changed or turn ended
  useEffect(() => {
    setSelectedHandIdx(null);
    setDragState(null);
  }, [state.round, state.waveIndex, me?.endTurnReady]);

  // Wipe lingering VFX immediately on wave transition or when battle ends (victory/defeat/lobby)
  useEffect(() => {
    const waveChanged = state.waveIndex !== prevWaveRef.current;
    const prevPhase = prevPhaseRef.current;
    const leftBattle = state.phase !== 'battle' && prevPhase === 'battle';
    prevWaveRef.current = state.waveIndex;
    prevPhaseRef.current = state.phase;

    if (
      prevPhase === 'battle' &&
      (state.phase === 'reward' || state.phase === 'victory') &&
      state.enemies.length > 0
    ) {
      setDissolveSnapshot({
        enemies: state.enemies,
        stage: state.expedition?.currentStage ?? state.waveIndex + 1,
      });
      if (dissolveTimerRef.current !== null) {
        window.clearTimeout(dissolveTimerRef.current);
      }
      dissolveTimerRef.current = window.setTimeout(() => {
        setDissolveSnapshot(null);
        dissolveTimerRef.current = null;
      }, 1150);
    } else if (state.phase === 'battle' || state.phase === 'lobby') {
      if (dissolveTimerRef.current !== null) {
        window.clearTimeout(dissolveTimerRef.current);
        dissolveTimerRef.current = null;
      }
      setDissolveSnapshot(null);
    }

    if (waveChanged || leftBattle || state.phase !== 'battle') {
      const latestSeq = Math.max(
        seenVfxSeqRef.current,
        ...(state.vfxEvents ?? []).map((ev) => ev.seq)
      );
      seenVfxSeqRef.current = latestSeq;
      if (waveChanged) {
        for (const k of Object.keys(lastUnitPosRef.current)) {
          if (k.startsWith('enemy:')) delete lastUnitPosRef.current[k];
        }
      }
      if (waveChanged || leftBattle) {
        clearAllActiveVfx();
      }
    }
  }, [state.waveIndex, state.phase, state.vfxEvents, clearAllActiveVfx]);

  // Reset VFX watermark on new battle / lobby reset
  useEffect(() => {
    if (!state.vfxEvents || state.vfxEvents.length === 0) {
      seenVfxSeqRef.current = 0;
      clearAllActiveVfx();
    }
  }, [state.vfxEvents, clearAllActiveVfx]);

  // Play incoming authoritative combat VFX events (staggering enemy actions)
  useEffect(() => {
    const events: ChampionCombatVfxEvent[] = state.vfxEvents ?? [];
    if (state.phase !== 'battle') {
      seenVfxSeqRef.current = Math.max(
        seenVfxSeqRef.current,
        ...events.map((ev) => ev.seq)
      );
      return;
    }
    const fresh = events
      .filter((ev) => ev.seq > seenVfxSeqRef.current)
      .sort((a, b) => a.seq - b.seq);
    if (fresh.length === 0) return;

    seenVfxSeqRef.current = Math.max(
      seenVfxSeqRef.current,
      ...fresh.map((ev) => ev.seq)
    );

    let enemyStaggerIdx = 0;
    for (const ev of fresh) {
      const delay = ev.actorSide === 'enemy' ? enemyStaggerIdx * 240 : 0;
      if (ev.actorSide === 'enemy') enemyStaggerIdx += 1;
      const resolvedPreset = resolveVfxPresetFromLibrary(vfxLibraryRef.current, {
        presetId: ev.vfxPresetId,
        effectKey: ev.kind,
        fallbackPresetId:
          ev.kind === 'ultimate'
            ? 'vfx_excalibur_combo'
            : ev.kind === 'enemy_aoe'
              ? 'vfx_enemy_cataclysm'
              : ev.kind === 'enemy_attack'
                ? 'vfx_enemy_rend'
                : 'vfx_golden_slash',
      });
      const presetTotalMs = computePresetTotalDurationMs(resolvedPreset);
      const minBase = ev.isUltimate || ev.kind === 'ultimate' ? 1220 : 840;
      const duration = Math.max(minBase, presetTotalMs + 450);

      const startTimer = window.setTimeout(() => {
        const actorKey = `${ev.actorSide}:${ev.actorId}`;
        const actorPlayer = ev.actorSide === 'hero' ? state.players[ev.actorId] : undefined;
        const actorEnemy =
          ev.actorSide === 'enemy'
            ? state.enemies.find((e) => e.instanceId === ev.actorId)
            : undefined;
        const heroRange: 'melee' | 'ranged' = actorPlayer
          ? actorPlayer.attackRange ??
            (actorPlayer.role === 'tank' ||
            actorPlayer.role === 'fighter' ||
            actorPlayer.role === 'assassin'
              ? 'melee'
              : 'ranged')
          : 'melee';
        const enemyRange: 'melee' | 'ranged' = actorEnemy
          ? actorEnemy.attackRange ?? (actorEnemy.row === 'front' ? 'melee' : 'ranged')
          : 'melee';
        const isMeleeHero =
          ev.actorSide === 'hero' &&
          ev.kind === 'slash' &&
          ev.targetIds.length > 0 &&
          heroRange === 'melee';
        const isMeleeEnemy =
          ev.actorSide === 'enemy' &&
          ev.kind === 'enemy_attack' &&
          ev.targetIds.length > 0 &&
          enemyRange === 'melee';

        const actorPt = (isMeleeHero || isMeleeEnemy)
          ? getUnitCenter(ev.actorSide, ev.actorId)
          : null;
        const primaryTargetPt =
          (isMeleeHero || isMeleeEnemy) && ev.targetIds[0]
            ? getUnitCenter(ev.targetSide, ev.targetIds[0])
            : null;

        const scheduleImpactHits = (hitDelayMs: number) => {
          const isOffensive =
            ev.kind === 'slash' ||
            ev.kind === 'spell' ||
            ev.kind === 'ultimate' ||
            ev.kind === 'enemy_attack' ||
            ev.kind === 'enemy_aoe';
          if (!isOffensive || ev.targetIds.length === 0) return;
          const hitTimer = window.setTimeout(() => {
            setImpactHitMap((prev) => {
              const next = { ...prev };
              for (const tid of ev.targetIds) {
                next[`${ev.targetSide}:${tid}`] = ev.seq;
              }
              return next;
            });
            const clearHitTimer = window.setTimeout(() => {
              setImpactHitMap((prev) => {
                const next = { ...prev };
                let changed = false;
                for (const tid of ev.targetIds) {
                  const k = `${ev.targetSide}:${tid}`;
                  if (next[k] === ev.seq) {
                    delete next[k];
                    changed = true;
                  }
                }
                return changed ? next : prev;
              });
            }, 460);
            vfxTimersRef.current.push(clearHitTimer);
          }, hitDelayMs);
          vfxTimersRef.current.push(hitTimer);
        };

        if ((isMeleeHero || isMeleeEnemy) && actorPt && primaryTargetPt) {
          const distX = Math.abs(primaryTargetPt.x - actorPt.x);
          const stopGap = Math.min(88, Math.max(54, distX * 0.22));
          const dx =
            primaryTargetPt.x - actorPt.x + (ev.actorSide === 'hero' ? -stopGap : stopGap);
          const dy = (primaryTargetPt.y - actorPt.y) * 0.85;

          // Phase 1: Sprint toward target (battle_run)
          setMeleeDashMap((prev) => ({
            ...prev,
            [actorKey]: { phase: 'dash_in', dx, dy, seq: ev.seq },
          }));

          // Phase 2: Arrive in front of target & swing (battle_attack)
          const strikeTimer = window.setTimeout(() => {
            setMeleeDashMap((prev) =>
              prev[actorKey]?.seq === ev.seq
                ? { ...prev, [actorKey]: { phase: 'strike', dx, dy, seq: ev.seq } }
                : prev
            );
          }, 250);
          vfxTimersRef.current.push(strikeTimer);

          // Phase 3: Exact Impact Moment -> VFX + SFX + Enemy battle_hit!
          const impactTimer = window.setTimeout(() => {
            sfx.playDamage();
            setActiveVfx((prev) => [...prev, { event: ev, startedAt: Date.now() }]);
            const endTimer = window.setTimeout(() => {
              setActiveVfx((prev) => prev.filter((a) => a.event.id !== ev.id));
            }, duration);
            vfxTimersRef.current.push(endTimer);
          }, 340);
          vfxTimersRef.current.push(impactTimer);
          scheduleImpactHits(340);

          // Phase 4: Sprint back to formation (battle_run, flipped)
          const returnTimer = window.setTimeout(() => {
            setMeleeDashMap((prev) =>
              prev[actorKey]?.seq === ev.seq
                ? { ...prev, [actorKey]: { phase: 'dash_back', dx: 0, dy: 0, seq: ev.seq } }
                : prev
            );
          }, 760);
          vfxTimersRef.current.push(returnTimer);

          // Phase 5: Back in formation -> battle_idle
          const finishTimer = window.setTimeout(() => {
            setMeleeDashMap((prev) => {
              if (prev[actorKey]?.seq !== ev.seq) return prev;
              const next = { ...prev };
              delete next[actorKey];
              return next;
            });
          }, 1020);
          vfxTimersRef.current.push(finishTimer);
        } else {
          // Ranged / Spell / Ultimate / Buff / AoE: cast in place, impact hit synced to VFX travel
          if (ev.kind === 'shield') sfx.playShieldBlock();
          else if (ev.kind === 'heal' || ev.kind === 'buff' || ev.kind === 'enemy_buff')
            sfx.playBuff();
          else if (ev.isUltimate || ev.kind === 'ultimate') sfx.playLeaderSkill();
          else sfx.playDamage();
          setActiveVfx((prev) => [...prev, { event: ev, startedAt: Date.now() }]);
          scheduleImpactHits(ev.kind === 'spell' || ev.kind === 'ultimate' ? 180 : 120);
          const endTimer = window.setTimeout(() => {
            setActiveVfx((prev) => prev.filter((a) => a.event.id !== ev.id));
          }, duration);
          vfxTimersRef.current.push(endTimer);
        }
      }, delay);
      vfxTimersRef.current.push(startTimer);
    }
  }, [state.vfxEvents, state.phase, state.players, getUnitCenter]);

  // Esc key cancels card target selection or drag
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedHandIdx(null);
        setDragState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-dismiss floating unit action badges after 2.6 seconds
  const popupKeys = useMemo(() => {
    const keys: string[] = [];
    for (const p of players) {
      if (p.lastActionText) {
        keys.push(`${p.seatId}_${state.updatedAt}_${p.lastActionText}`);
      }
    }
    for (const e of state.enemies) {
      if (e.lastActionText) {
        keys.push(`${e.instanceId}_${state.updatedAt}_${e.lastActionText}`);
      }
    }
    return keys;
  }, [players, state.enemies, state.updatedAt]);

  useEffect(() => {
    const pending = popupKeys.filter((k) => !dismissedPopupKeys[k]);
    if (pending.length === 0) return;
    const timer = window.setTimeout(() => {
      setDismissedPopupKeys((prev) => {
        const next = { ...prev };
        for (const k of pending) next[k] = true;
        return next;
      });
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [popupKeys, dismissedPopupKeys]);

  const needsEnemyTarget = Boolean(
    activeCard &&
      (activeCard.target === 'single_enemy' ||
        activeCard.target === 'front_enemy' ||
        activeCard.target === 'enemy_chosen_row')
  );
  const needsAllyTarget = Boolean(
    activeCard && activeCard.target === 'single_ally'
  );

  const rolePierce = Boolean(me && CHAMPION_ROLE_META[me.role]?.pierceAllAttacks);

  const isEnemyValidTargetForCard = (
    en: ChampionEnemyInstance,
    card?: ChampionSkillCard
  ): boolean => {
    if (en.defeated || !card) return false;
    if (card.target === 'enemy_chosen_row') {
      return true;
    }
    if (card.target === 'front_enemy') {
      return !hasLivingFrontEnemy || en.row === 'front';
    }
    if (card.target === 'single_enemy') {
      if (
        !card.pierceFrontRow &&
        !rolePierce &&
        hasLivingFrontEnemy &&
        en.row === 'back'
      ) {
        return false;
      }
      return true;
    }
    if (card.target === 'enemy_front_row') {
      return en.row === 'front';
    }
    if (card.target === 'enemy_back_row') {
      return en.row === 'back';
    }
    if (card.target === 'all_enemies') {
      return true;
    }
    return false;
  };

  const isEnemyValidTarget = (en: ChampionEnemyInstance): boolean =>
    isEnemyValidTargetForCard(en, activeCard);

  const resolveDragDrop = (
    d: DragCastState
  ): {
    valid: boolean;
    targetId?: string;
    targetPoints: Array<{ x: number; y: number }>;
    isSelfOrAlly: boolean;
    dropHint: string;
    highlightedEnemyRow: ChampionRow | null;
    highlightedEnemyIds: Set<string>;
    highlightedHeroIds: Set<string>;
  } => {
    const { card, hoveredEnemyId, hoveredEnemyRow, hoveredHeroId, overStage } = d;
    const livingEnemies = state.enemies.filter((e) => !e.defeated);
    const livingHeroes = players.filter((p) => !p.downed);

    const highlightedEnemyIds = new Set<string>();
    const highlightedHeroIds = new Set<string>();
    const pts: Array<{ x: number; y: number }> = [];

    const addHeroPoint = (id: string) => {
      highlightedHeroIds.add(id);
      const pt = getUnitCenter('hero', id);
      if (pt) pts.push(pt);
    };
    const addEnemyPoint = (id: string) => {
      highlightedEnemyIds.add(id);
      const pt = getUnitCenter('enemy', id);
      if (pt) pts.push(pt);
    };

    if (card.target === 'self') {
      const valid = Boolean(overStage || (me && hoveredHeroId === me.seatId));
      if (valid && me) {
        addHeroPoint(me.seatId);
      }
      return {
        valid,
        targetPoints: pts,
        isSelfOrAlly: true,
        dropHint: valid
          ? `Lepas untuk ${card.category === 'defend' ? 'Perisai' : 'Buff'} Diri`
          : 'Seret ke atas untuk pasang ke Diri Sendiri',
        highlightedEnemyRow: null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    if (card.target === 'all_allies') {
      if (overStage) {
        for (const h of livingHeroes) addHeroPoint(h.seatId);
      }
      return {
        valid: overStage,
        targetPoints: pts,
        isSelfOrAlly: true,
        dropHint: overStage
          ? 'Lepas untuk Buff Seluruh Party'
          : 'Seret ke atas untuk aktifkan ke Tim',
        highlightedEnemyRow: null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    if (card.target === 'single_ally') {
      const hoveredHero = hoveredHeroId
        ? livingHeroes.find((h) => h.seatId === hoveredHeroId)
        : undefined;
      if (hoveredHero) {
        addHeroPoint(hoveredHero.seatId);
        return {
          valid: true,
          targetId: hoveredHero.seatId,
          targetPoints: pts,
          isSelfOrAlly: true,
          dropHint: `Lepas ke ${hoveredHero.championName}`,
          highlightedEnemyRow: null,
          highlightedEnemyIds,
          highlightedHeroIds,
        };
      }
      return {
        valid: false,
        targetPoints: [],
        isSelfOrAlly: true,
        dropHint: 'Arahkan ke Hero Sekutu',
        highlightedEnemyRow: null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    if (card.target === 'all_enemies') {
      if (overStage) {
        for (const en of livingEnemies) addEnemyPoint(en.instanceId);
      }
      return {
        valid: overStage && livingEnemies.length > 0,
        targetPoints: pts,
        isSelfOrAlly: false,
        dropHint: overStage
          ? 'Lepas untuk Serang Semua Musuh!'
          : 'Seret ke arena untuk Serang Area',
        highlightedEnemyRow: null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    if (card.target === 'enemy_front_row' || card.target === 'enemy_back_row') {
      const targetRow: ChampionRow =
        card.target === 'enemy_front_row' ? 'front' : 'back';
      const rowEnemies = livingEnemies.filter((e) => e.row === targetRow);
      if (overStage) {
        for (const en of rowEnemies) addEnemyPoint(en.instanceId);
      }
      const valid = overStage && rowEnemies.length > 0;
      return {
        valid,
        targetPoints: pts,
        isSelfOrAlly: false,
        dropHint:
          rowEnemies.length === 0
            ? `Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'} sudah kosong`
            : overStage
              ? `Lepas: Serang Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'}`
              : 'Seret ke atas untuk tebas 1 baris',
        highlightedEnemyRow: overStage ? targetRow : null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    if (card.target === 'enemy_chosen_row') {
      const chosenRow = hoveredEnemyRow;
      if (chosenRow) {
        const rowEnemies = livingEnemies.filter((e) => e.row === chosenRow);
        if (rowEnemies.length > 0) {
          for (const en of rowEnemies) addEnemyPoint(en.instanceId);
          const pickId =
            (hoveredEnemyId &&
            rowEnemies.some((e) => e.instanceId === hoveredEnemyId)
              ? hoveredEnemyId
              : rowEnemies[0]?.instanceId) ?? undefined;
          return {
            valid: true,
            targetId: pickId,
            targetPoints: pts,
            isSelfOrAlly: false,
            dropHint:
              chosenRow === 'front'
                ? '★ Lepas: Tebas Baris Depan!'
                : '★ Lepas: Tebas Baris Belakang!',
            highlightedEnemyRow: chosenRow,
            highlightedEnemyIds,
            highlightedHeroIds,
          };
        }
      }
      return {
        valid: false,
        targetPoints: [],
        isSelfOrAlly: false,
        dropHint: 'Arahkan ke Baris Depan ATAU Belakang Musuh',
        highlightedEnemyRow: null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    // single_enemy / front_enemy
    const hoveredEnemy = hoveredEnemyId
      ? livingEnemies.find((e) => e.instanceId === hoveredEnemyId)
      : undefined;
    if (hoveredEnemy) {
      if (isEnemyValidTargetForCard(hoveredEnemy, card)) {
        addEnemyPoint(hoveredEnemy.instanceId);
        return {
          valid: true,
          targetId: hoveredEnemy.instanceId,
          targetPoints: pts,
          isSelfOrAlly: false,
          dropHint: `Lepas untuk Serang ${hoveredEnemy.name}`,
          highlightedEnemyRow: null,
          highlightedEnemyIds,
          highlightedHeroIds,
        };
      }
      return {
        valid: false,
        targetPoints: [],
        isSelfOrAlly: false,
        dropHint: 'Terhalang Garda Depan!',
        highlightedEnemyRow: null,
        highlightedEnemyIds,
        highlightedHeroIds,
      };
    }

    return {
      valid: false,
      targetPoints: [],
      isSelfOrAlly: false,
      dropHint: 'Arahkan ke Musuh Target',
      highlightedEnemyRow: null,
      highlightedEnemyIds,
      highlightedHeroIds,
    };
  };

  const dragResolution = dragState ? resolveDragDrop(dragState) : null;

  const pixelSpriteById = useMemo(() => {
    const map = new Map<string, PixelSpriteAsset>();
    const list =
      state.pixelSprites && state.pixelSprites.length > 0
        ? state.pixelSprites
        : pixelSprites;
    for (const sp of list) map.set(sp.id, sp);
    return map;
  }, [pixelSprites, state.pixelSprites]);

  const {
    lungingHeroIds,
    skillHeroIds,
    lungingEnemyIds,
    buffedHeroIds,
    buffedEnemyIds,
    heroAnimStateMap,
    enemyAnimStateMap,
    hasUltimateShake,
  } = useMemo(() => {
    const lHero = new Set<string>();
    const sHero = new Set<string>();
    const lEnemy = new Set<string>();
    const hHero = new Set<string>();
    const hEnemy = new Set<string>();
    const bHero = new Set<string>();
    const bEnemy = new Set<string>();
    const heroLatest = new Map<string, { seq: number; anim: PixelSpriteAnimKey }>();
    const enemyLatest = new Map<string, { seq: number; anim: PixelSpriteAnimKey }>();
    const setLatest = (
      map: Map<string, { seq: number; anim: PixelSpriteAnimKey }>,
      id: string,
      seq: number,
      anim: PixelSpriteAnimKey
    ) => {
      const prev = map.get(id);
      if (!prev || seq >= prev.seq) {
        map.set(id, { seq, anim });
      }
    };
    let ultShake = false;

    for (const { event: ev } of activeVfx) {
      if (ev.isUltimate || ev.kind === 'ultimate') ultShake = true;
      if (ev.actorSide === 'hero') {
        if (ev.kind === 'spell' || ev.kind === 'ultimate') {
          sHero.add(ev.actorId);
          lHero.add(ev.actorId);
          setLatest(heroLatest, ev.actorId, ev.seq, 'battle_skill');
          for (const id of ev.targetIds) {
            hEnemy.add(id);
            setLatest(enemyLatest, id, ev.seq, 'battle_hit');
          }
        } else if (ev.kind === 'slash') {
          lHero.add(ev.actorId);
          setLatest(heroLatest, ev.actorId, ev.seq, 'battle_attack');
          for (const id of ev.targetIds) {
            hEnemy.add(id);
            setLatest(enemyLatest, id, ev.seq, 'battle_hit');
          }
        } else {
          bHero.add(ev.actorId);
          setLatest(heroLatest, ev.actorId, ev.seq, 'battle_buff');
          for (const id of ev.targetIds) {
            bHero.add(id);
            setLatest(heroLatest, id, ev.seq, 'battle_buff');
          }
        }
      } else {
        if (ev.kind === 'enemy_attack' || ev.kind === 'enemy_aoe') {
          lEnemy.add(ev.actorId);
          setLatest(enemyLatest, ev.actorId, ev.seq, 'battle_attack');
          for (const id of ev.targetIds) {
            hHero.add(id);
            setLatest(heroLatest, id, ev.seq, 'battle_hit');
          }
        } else {
          bEnemy.add(ev.actorId);
          setLatest(enemyLatest, ev.actorId, ev.seq, 'battle_buff');
          for (const id of ev.targetIds) {
            bEnemy.add(id);
            setLatest(enemyLatest, id, ev.seq, 'battle_buff');
          }
        }
      }
    }
    return {
      lungingHeroIds: lHero,
      skillHeroIds: sHero,
      lungingEnemyIds: lEnemy,
      hitHeroIds: hHero,
      hitEnemyIds: hEnemy,
      buffedHeroIds: bHero,
      buffedEnemyIds: bEnemy,
      heroAnimStateMap: heroLatest,
      enemyAnimStateMap: enemyLatest,
      hasUltimateShake: ultShake,
    };
  }, [activeVfx]);

  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    handIndex: number,
    card: ChampionSkillCard
  ) => {
    if (!me || me.downed || me.endTurnReady || state.phase !== 'battle') return;
    if (!canAffordCard(me, card)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const cardRect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: cardRect.left + cardRect.width / 2,
      y: cardRect.top + 28,
    };
    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    didDragRef.current = false;

    const computeHit = (clientX: number, clientY: number): DragCastState => {
      const pad = 10;
      let hoveredEnemyId: string | null = null;
      let hoveredEnemyRow: ChampionRow | null = null;
      let hoveredHeroId: string | null = null;

      for (const en of state.enemies) {
        if (en.defeated) continue;
        const el = unitRefs.current[`enemy:${en.instanceId}`];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (
          clientX >= r.left - pad &&
          clientX <= r.right + pad &&
          clientY >= r.top - pad &&
          clientY <= r.bottom + pad
        ) {
          hoveredEnemyId = en.instanceId;
          hoveredEnemyRow = en.row;
          break;
        }
      }

      if (!hoveredEnemyRow) {
        for (const rowKey of ['front', 'back'] as const) {
          const rEl = rowRefs.current[rowKey];
          if (!rEl) continue;
          const r = rEl.getBoundingClientRect();
          if (
            clientX >= r.left &&
            clientX <= r.right &&
            clientY >= r.top &&
            clientY <= r.bottom
          ) {
            hoveredEnemyRow = rowKey;
            break;
          }
        }
      }

      for (const p of players) {
        if (p.downed) continue;
        const el = unitRefs.current[`hero:${p.seatId}`];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (
          clientX >= r.left - pad &&
          clientX <= r.right + pad &&
          clientY >= r.top - pad &&
          clientY <= r.bottom + pad
        ) {
          hoveredHeroId = p.seatId;
          break;
        }
      }

      const dockTop =
        dockRef.current?.getBoundingClientRect().top ?? window.innerHeight - 230;
      const overStage = clientY < dockTop - 8;

      return {
        handIndex,
        card,
        origin,
        pointer: { x: clientX, y: clientY },
        hoveredEnemyId,
        hoveredEnemyRow,
        hoveredHeroId,
        overStage,
      };
    };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging) {
        const dist = Math.hypot(dx, dy);
        if (
          ev.pointerType !== 'mouse' &&
          Math.abs(dx) > Math.abs(dy) * 1.3 &&
          dy > -16
        ) {
          cleanup();
          return;
        }
        if (dist < 10) return;
        dragging = true;
        didDragRef.current = true;
        setSelectedHandIdx(null);
      }
      setDragState(computeHit(ev.clientX, ev.clientY));
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onUp = (ev: PointerEvent) => {
      cleanup();
      if (dragging) {
        const finalDrag = computeHit(ev.clientX, ev.clientY);
        const drop = resolveDragDrop(finalDrag);
        setDragState(null);
        if (drop.valid) {
          onPlayCard(finalDrag.handIndex, drop.targetId);
        }
        window.setTimeout(() => {
          didDragRef.current = false;
        }, 40);
      }
    };

    const onCancel = () => {
      cleanup();
      setDragState(null);
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 40);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const handleCardClick = (handIndex: number, card: ChampionSkillCard) => {
    if (didDragRef.current) return;
    if (!me || me.downed || me.endTurnReady || state.phase !== 'battle') return;
    if (!canAffordCard(me, card)) return;

    if (selectedHandIdx === handIndex) {
      setSelectedHandIdx(null);
      return;
    }

    if (
      card.target === 'self' ||
      card.target === 'all_enemies' ||
      card.target === 'all_allies' ||
      card.target === 'enemy_front_row' ||
      card.target === 'enemy_back_row'
    ) {
      setSelectedHandIdx(null);
      onPlayCard(handIndex);
      return;
    }

    setSelectedHandIdx(handIndex);
  };

  const handleEnemyClick = (en: ChampionEnemyInstance) => {
    if (selectedHandIdx === null || !needsEnemyTarget) return;
    if (!isEnemyValidTarget(en)) return;
    const idx = selectedHandIdx;
    setSelectedHandIdx(null);
    onPlayCard(idx, en.instanceId);
  };

  const handleHeroClick = (hero: ChampionPlayerState) => {
    if (selectedHandIdx === null || !needsAllyTarget || hero.downed) return;
    const idx = selectedHandIdx;
    setSelectedHandIdx(null);
    onPlayCard(idx, hero.seatId);
  };

  const renderPopup = (id: string, text?: string) => {
    if (!text) return null;
    const key = `${id}_${state.updatedAt}_${text}`;
    if (dismissedPopupKeys[key]) return null;
    const isBlock = text.includes('BLOCK') || text.includes('TERTAHAN');
    const isTrueDmg = text.includes('[TRUE]');
    const isMagicDmg = text.includes('[MAG]');
    const isPhysicalDmg = text.includes('[PHY]');
    const isHeal =
      !isBlock &&
      !isTrueDmg &&
      !isMagicDmg &&
      !isPhysicalDmg &&
      (text.includes('HP') || text.includes('HEAL') || text.includes('PULIH'));
    const isBuff =
      !isBlock &&
      !isTrueDmg &&
      !isMagicDmg &&
      !isPhysicalDmg &&
      !isHeal &&
      (text.includes('+') || text.includes('BUFF') || text.includes('ATK') || text.includes('DEF'));
    const isCrit = text.includes('KRIT') || text.includes('CRIT');
    const displayText = text.replace(/\s*\[(PHY|MAG|TRUE)\]\s*/g, '').trim();

    // Pure MOBA-style floating combat text (no dark web box; crisp bold outlined typography)
    const colorCls = isTrueDmg
      ? 'text-[#FFFFFF]'
      : isMagicDmg
        ? 'text-[#60A5FA]'
        : isPhysicalDmg
          ? isCrit
            ? 'text-[#FDE047]'
            : 'text-[#FF6B4A]'
          : isBlock
            ? 'text-[#38BDF8]'
            : isHeal
              ? 'text-[#4ADE80]'
              : isBuff
                ? 'text-[#FACC15]'
                : isCrit
                  ? 'text-[#FDE047]'
                  : 'text-[#FF6B4A]';

    const sizeCls = isCrit
      ? 'font-gothic text-lg sm:text-2xl tracking-wide'
      : isPhysicalDmg || isMagicDmg || isTrueDmg
        ? 'font-gothic text-base sm:text-xl tracking-wide'
        : 'font-display text-xs sm:text-sm font-bold uppercase tracking-wider';

    const cleanLabel =
      isCrit && !/\b(crit|krit)\b/i.test(displayText)
        ? `CRIT! ${displayText}`
        : displayText;

    return (
      <div
        key={key}
        className={`pointer-events-none absolute top-[40%] sm:top-[44%] left-1/2 -translate-x-1/2 z-[60] whitespace-nowrap select-none animate-combat-pop ${colorCls} ${sizeCls}`}
        style={{
          textShadow:
            '0 2px 0 #000, 0 -1.5px 0 #000, 2px 0 0 #000, -2px 0 0 #000, 0 4px 12px rgba(0,0,0,0.95)',
        }}
      >
        {cleanLabel}
      </div>
    );
  };

  const renderMobaOverheadBar = (opts: {
    side: 'hero' | 'enemy';
    name: string;
    hp: number;
    maxHp: number;
    block: number;
    statuses: ChampionStatusInstance[];
    compact: boolean;
    ping?: number;
    onInspect: () => void;
  }) => {
    const totalCap = Math.max(1, opts.maxHp, opts.hp + opts.block);
    const hpW = Math.max(0, Math.min(100, (opts.hp / totalCap) * 100));
    const shieldW = Math.max(0, Math.min(100 - hpW, (opts.block / totalCap) * 100));
    const isHero = opts.side === 'hero';
    const pingCls =
      typeof opts.ping === 'number'
        ? opts.ping < 80
          ? 'text-[#86EFAC]'
          : opts.ping < 160
            ? 'text-[#FDE047]'
            : 'text-[#FCA5A5]'
        : '';

    return (
      <div
        className={`relative z-30 mb-1 flex flex-col items-center ${
          opts.compact ? 'w-[94px] sm:w-[126px]' : 'w-[104px] sm:w-[140px]'
        }`}
      >
        {/* Name + Ping + Micro Detail Button (outside target button so always clickable!) */}
        <div className="flex items-center justify-center gap-1 max-w-full mb-0.5">
          <span
            className="font-gothic text-[11px] sm:text-xs text-[#FFFDF7] leading-none truncate max-w-[82px] sm:max-w-[112px]"
            style={{ textShadow: '0 1px 3px #000, 0 0 6px #000' }}
          >
            {opts.name}
          </span>
          {typeof opts.ping === 'number' && (
            <span className={`font-display tabular-nums text-[7.5px] leading-none shrink-0 ${pingCls}`}>
              {opts.ping}ms
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              opts.onInspect();
            }}
            className="p-0.5 rounded-[2px] bg-[#141110]/90 border border-[#C9A66B]/70 hover:border-[#F4D98B] hover:bg-[#261E18] text-[#F4D98B] cursor-pointer shrink-0 leading-none"
            title="Inspect Stats & Build"
          >
            <Info className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* MOBA HP Bar with Integrated Shield Overlay & Segment Ticks */}
        <div
          className={`w-full ${
            opts.compact ? 'h-3' : 'h-3 sm:h-3.5'
          } rounded-[2px] bg-[#0B0A0A]/95 border ${
            opts.block > 0
              ? 'border-[#7DD3FC]'
              : isHero
                ? 'border-[#C9A66B]/75'
                : 'border-[#991B1B]/90'
          } overflow-hidden relative shadow-[0_2px_8px_rgba(0,0,0,0.9)]`}
        >
          {/* HP Fill */}
          <div
            style={{ width: `${hpW}%` }}
            className={`absolute left-0 top-0 bottom-0 transition-all duration-200 ${
              isHero
                ? 'bg-gradient-to-r from-[#14532D] via-[#16A34A] to-[#4ADE80]'
                : 'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#EF4444]'
            }`}
          />
          {/* MOBA Shield Overlay Segment (Ice-White/Cyan directly over/next to HP!) */}
          {opts.block > 0 && (
            <div
              style={{ left: `${hpW}%`, width: `${shieldW}%` }}
              className="absolute top-0 bottom-0 bg-gradient-to-r from-[#E0F2FE] via-[#7DD3FC] to-[#38BDF8] border-l border-white/90 transition-all duration-200"
            />
          )}
          {/* Subtle MOBA Health Bar Segment Lines */}
          <div
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent 0px, transparent 17px, rgba(0,0,0,0.75) 17px, rgba(0,0,0,0.75) 18px)',
            }}
          />
          {/* Crisp Numeric Readout */}
          <span
            className="absolute inset-0 flex items-center justify-center text-[7.5px] sm:text-[8.5px] font-display tabular-nums font-bold text-[#FFFDF7] whitespace-nowrap leading-none px-1"
            style={{ textShadow: '0 1px 2px #000, 0 0 3px #000' }}
          >
            {opts.hp.toLocaleString('id-ID')}
            {opts.block > 0 ? (
              <span className="text-[#E0F2FE] ml-0.5">
                (+{opts.block.toLocaleString('id-ID')})
              </span>
            ) : (
              <span className="opacity-80">/{opts.maxHp.toLocaleString('id-ID')}</span>
            )}
          </span>
        </div>

        {/* Status Badges right under the MOBA HP Bar (always above head, never blocked!) */}
        {opts.statuses.length > 0 && (
          <div className="flex flex-wrap justify-center gap-0.5 mt-0.5">
            {opts.statuses.slice(0, 3).map((st) => {
              const sv = STATUS_VISUAL[st.kind];
              const meta = CHAMPION_STATUS_DESCRIPTIONS[st.kind];
              return (
                <span
                  key={st.kind}
                  title={meta ? `${meta.label}: ${meta.desc}` : st.kind}
                  className={`px-1 py-px rounded-[2px] border text-[7px] sm:text-[7.5px] font-display uppercase tracking-wider font-semibold leading-tight ${
                    sv?.cls ?? 'bg-[#1D1618] border-[#C9A66B]/40 text-[#F4D98B]'
                  }`}
                >
                  {sv?.label ?? st.kind} {st.duration}
                </span>
              );
            })}
            {opts.statuses.length > 3 && (
              <span className="px-1 py-px rounded-[2px] border border-[#C9A66B]/40 bg-[#1D1618] text-[7px] font-display text-[#F4D98B]">
                +{opts.statuses.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const getHeroCardSizeClass = (laneCount: number) => {
    const effective = players.length >= 4 ? Math.max(laneCount, 3) : laneCount;
    if (effective >= 3) {
      return 'champ-portrait-unit-card champ-ls-unit-card w-[52px] h-[64px] sm:w-[86px] sm:h-[106px] xl:w-[108px] xl:h-[132px]';
    }
    return 'champ-portrait-unit-card champ-ls-unit-card w-[60px] h-[74px] sm:w-[92px] sm:h-[114px] xl:w-[116px] xl:h-[142px]';
  };

  const getEnemyCardSizeClass = (laneCount: number) => {
    if (laneCount >= 3) {
      return 'champ-portrait-unit-card champ-ls-unit-card w-[52px] h-[64px] sm:w-[86px] sm:h-[106px] xl:w-[108px] xl:h-[132px]';
    }
    return 'champ-portrait-unit-card champ-ls-unit-card w-[60px] h-[74px] sm:w-[92px] sm:h-[114px] xl:w-[116px] xl:h-[142px]';
  };

  const livingConnected = players.filter((p) => !p.downed && p.connected);
  const endTurnReadyCount = livingConnected.filter((p) => p.endTurnReady).length;
  const isLowGfx = settings.graphicsQuality === 'low';
  const characterTiltDeg = state.battleArena?.characterTiltDeg ?? 0;
  const arenaCharScale = Math.max(0.6, Math.min(2.4, state.battleArena?.characterScale ?? 1));
  const arenaCharOffsetY = Math.max(-60, Math.min(60, state.battleArena?.characterOffsetY ?? 0));
  const arenaBackRowOffsetY = Math.max(-45, Math.min(15, state.battleArena?.backRowOffsetY ?? -14));
  const arenaBackRowScale = Math.max(0.7, Math.min(1.05, state.battleArena?.backRowScale ?? 0.91));
  const arenaCenterGapPx = Math.max(0, Math.min(120, state.battleArena?.centerGapPx ?? 20));

  const primaryBossEnemy = useMemo(
    () => state.enemies.find((e) => e.isBoss) ?? state.enemies[0],
    [state.enemies]
  );
  const isBossBattleNow =
    state.phase === 'battle' &&
    (state.enemies.some((e) => e.isBoss) ||
      state.expedition?.currentNodeType === 'mid_boss' ||
      state.expedition?.currentNodeType === 'late_boss' ||
      state.expedition?.currentNodeType === 'boss');
  // Boss OTS behind-player camera activates STRICTLY for Boss Battles only
  const isBossOtsMode = isBossBattleNow && (state.battleArena?.bossOtsAuto ?? true);
  const bossOtsBossScale = Math.max(
    1.1,
    Math.min(2.2, state.battleArena?.bossOtsBossScale ?? 1.6)
  );
  const bossOtsHeroScale = Math.max(
    0.9,
    Math.min(1.7, state.battleArena?.bossOtsHeroScale ?? 1.24)
  );

  // Delayed White/Gold Damage Drain Bar % for Dark Souls Wide Boss HP Bar
  const primaryBossHpPct = primaryBossEnemy
    ? Math.max(0, Math.min(100, (primaryBossEnemy.hp / Math.max(1, primaryBossEnemy.maxHp)) * 100))
    : 0;
  const [bossDelayedHpPct, setBossDelayedHpPct] = useState<number>(100);
  useEffect(() => {
    if (!primaryBossEnemy) return;
    if (primaryBossHpPct > bossDelayedHpPct) {
      setBossDelayedHpPct(primaryBossHpPct);
      return;
    }
    const tid = window.setTimeout(() => {
      setBossDelayedHpPct(primaryBossHpPct);
    }, 340);
    return () => window.clearTimeout(tid);
  }, [primaryBossHpPct, primaryBossEnemy?.instanceId]);

  // Cinematic Boss Intro + 3D Camera Choreography state (triggers strictly once per boss encounter!)
  const [bossIntroOpen, setBossIntroOpen] = useState(false);
  const [bossCamPhase, setBossCamPhase] = useState<'settled' | BossCutscenePhase>('settled');
  const [impactShakeKey, setImpactShakeKey] = useState(0);
  const [impactFlash, setImpactFlash] = useState(false);
  const bossIntroPlayedKeyRef = useRef<string>('');
  const bossInstanceKey = primaryBossEnemy?.instanceId ?? '';

  // Dynamic BGM context switching (Boss -> goblin/intense, Normal Battle -> battle, Victory -> victory)
  useEffect(() => {
    if (state.phase === 'victory') {
      sfx.setBgmContext('victory');
    } else if (state.phase === 'battle') {
      sfx.setBgmContext(isBossBattleNow ? 'goblin' : 'battle');
    } else if (state.phase === 'campfire' || state.phase === 'merchant' || state.phase === 'event') {
      sfx.setBgmContext('council');
    }
  }, [state.phase, isBossBattleNow]);

  // Trigger brief GPU screen shake + 90ms impact flash on Rage Ultimate, Boss Phase Change, or Boss BREAK!
  const triggerImpactFeel = () => {
    setImpactShakeKey((k) => k + 1);
    setImpactFlash(true);
    window.setTimeout(() => setImpactFlash(false), 95);
  };
  useEffect(() => {
    if (ultimateCinematic?.seq) {
      const tid = window.setTimeout(triggerImpactFeel, 1120);
      return () => window.clearTimeout(tid);
    }
  }, [ultimateCinematic?.seq]);
  useEffect(() => {
    if (bossPhaseEvent?.seq) triggerImpactFeel();
  }, [bossPhaseEvent?.seq]);
  const primaryBossBroken = (primaryBossEnemy?.brokenRounds ?? 0) > 0;
  useEffect(() => {
    if (primaryBossBroken) triggerImpactFeel();
  }, [primaryBossBroken]);

  useEffect(() => {
    if (
      isBossBattleNow &&
      bossInstanceKey &&
      (state.battleArena?.bossOtsCameraPullback ?? true) &&
      bossIntroPlayedKeyRef.current !== bossInstanceKey
    ) {
      bossIntroPlayedKeyRef.current = bossInstanceKey;
      setBossCamPhase('enter');
      setBossIntroOpen(true);
    } else if (!isBossBattleNow) {
      setBossIntroOpen(false);
      setBossCamPhase('settled');
    }
  }, [isBossBattleNow, bossInstanceKey, state.battleArena?.bossOtsCameraPullback]);

  const bossCameraTransform =
    bossCamPhase === 'enter' || bossCamPhase === 'focus'
      ? 'scale(1.28) translate3d(3%, 4%, 0)'
      : `translateY(${Math.round(arenaCharOffsetY * arenaFitScale)}px) scale(${arenaFitScale})`;

  // Auto-fit formation grid inside available center stage height/width so units NEVER get covered by the bottom dock
  // (works at 100% browser zoom, 768p laptops, mobile portrait & mobile landscape, even with 6v6!)
  const maxLaneCount = Math.max(
    heroBack.length,
    heroFront.length,
    enemyFront.length,
    enemyBack.length,
    1
  );
  useEffect(() => {
    const stageEl = stageRef.current;
    const gridEl = arenaGridRef.current;
    if (!stageEl || !gridEl) return;

    const recomputeFit = () => {
      // Reserve top clearance for floating Lantai/Title/Setting HUD so overhead HP bars NEVER clip
      const availH = Math.max(96, stageEl.clientHeight - 56);
      const availW = Math.max(240, stageEl.clientWidth - 8);
      // Use stable layout measurement only on viewport resize or unit-count change
      // (never observe gridEl directly, so transient popups/status badges NEVER make the arena jump/drop!)
      const natH = Math.max(1, gridEl.offsetHeight);
      const natW = Math.max(1, gridEl.offsetWidth);
      const scaleH = availH / natH;
      const scaleW = availW / natW;
      const next = Math.max(0.45, Math.min(1, Math.min(scaleH, scaleW)));
      const rounded = Math.round(next * 100) / 100;
      setArenaFitScale((prev) => (Math.abs(prev - rounded) >= 0.03 ? rounded : prev));
    };

    // Wait 1 frame for layout to settle after phase/unit changes
    const raf = window.requestAnimationFrame(recomputeFit);
    const ro = new ResizeObserver(recomputeFit);
    ro.observe(stageEl);
    window.addEventListener('resize', recomputeFit);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', recomputeFit);
    };
  }, [maxLaneCount, players.length, renderedEnemies.length, arenaCharScale, state.phase]);

  const laneStackSpacingClass = (count: number, hasCards = false) =>
    hasCards
      ? 'gap-4 sm:gap-6'
      : count >= 3
        ? '-space-y-5 sm:-space-y-8 md:-space-y-9'
        : count === 2
          ? '-space-y-3 sm:-space-y-5'
          : '';

  const enemyHasBattleSheet = (en: ChampionEnemyInstance) => {
    const sp = en.pixelSpriteId ? pixelSpriteById.get(en.pixelSpriteId) : undefined;
    return Boolean(
      sp &&
        (sp.battleUrl?.trim() ||
          (sp.dirAnims?.battle_idle?.frames?.length ?? 0) > 0 ||
          (sp.dirAnims?.battle_attack?.frames?.length ?? 0) > 0)
    );
  };
  const heroHasBattleSheet = (p: ChampionPlayerState) => {
    const sp = p.pixelSpriteId ? pixelSpriteById.get(p.pixelSpriteId) : undefined;
    return Boolean(
      sp &&
        (sp.battleUrl?.trim() ||
          (sp.dirAnims?.battle_idle?.frames?.length ?? 0) > 0 ||
          (sp.dirAnims?.battle_attack?.frames?.length ?? 0) > 0)
    );
  };

  const renderHeroUnit = (p: ChampionPlayerState, laneCount: number, laneIdx = 0) => {
    const compactUnit = laneCount >= 3 || players.length >= 5;
    const isMe = p.seatId === me?.seatId;
    const targetableAlly =
      (needsAllyTarget && !p.downed) ||
      Boolean(dragResolution?.highlightedHeroIds.has(p.seatId));
    const rarityColor = RARITY_META[p.rarity]?.color ?? '#C9A66B';
    const elColor = ELEMENT_META[p.element]?.color ?? '#C9A66B';

    const heroDash = meleeDashMap[`hero:${p.seatId}`];
    const heroImpactSeq = impactHitMap[`hero:${p.seatId}`];
    const isDashing = Boolean(heroDash);
    const isLunging = !isDashing && lungingHeroIds.has(p.seatId);
    const isSkill = skillHeroIds.has(p.seatId);
    const isHit = Boolean(heroImpactSeq);
    const isBuffed = buffedHeroIds.has(p.seatId);
    const heroPixelSprite = p.pixelSpriteId ? pixelSpriteById.get(p.pixelSpriteId) : undefined;
    const hasHeroBattleSheet = Boolean(
      heroPixelSprite &&
        (heroPixelSprite.battleUrl?.trim() ||
          (heroPixelSprite.dirAnims?.battle_idle?.frames?.length ?? 0) > 0 ||
          (heroPixelSprite.dirAnims?.battle_attack?.frames?.length ?? 0) > 0)
    );
    const heroLatestAnim = heroAnimStateMap.get(p.seatId);
    const heroHasBackIdle = Boolean(
      heroPixelSprite &&
        ((heroPixelSprite.dirAnims?.idle_up?.frames?.length ?? 0) > 0 ||
          (heroPixelSprite.dirAnims?.up?.frames?.length ?? 0) > 0)
    );
    const heroOtsIdleKey: PixelSpriteAnimKey =
      isBossOtsMode && heroHasBackIdle
        ? (heroPixelSprite?.dirAnims?.idle_up?.frames?.length ?? 0) > 0
          ? 'idle_up'
          : 'up'
        : 'battle_idle';
    const heroBattleAnim: PixelSpriteAnimKey = p.downed
      ? 'battle_dead'
      : heroDash
        ? heroDash.phase === 'strike'
          ? 'battle_attack'
          : 'battle_run'
        : isHit
          ? 'battle_hit'
          : heroLatestAnim && heroLatestAnim.anim !== 'battle_hit'
            ? heroLatestAnim.anim
            : isSkill
              ? 'battle_skill'
              : isLunging
                ? 'battle_attack'
                : isBuffed
                  ? 'battle_buff'
                  : heroOtsIdleKey;
    const heroBattleTrigger = p.downed
      ? -1
      : heroDash
        ? heroDash.seq * 10 + (heroDash.phase === 'strike' ? 3 : heroDash.phase === 'dash_back' ? 2 : 1)
        : heroImpactSeq
          ? heroImpactSeq * 10 + 5
          : heroLatestAnim?.seq ?? 0;
    const isShieldedStatus = p.statuses.some((s) => s.kind === 'shielded');
    const isBlessedStatus = p.statuses.some((s) => s.kind === 'blessed');

    const isHeroReincarnating = reincarnationOverlay?.phase === 'dissolving';
    // Classic JRPG diagonal stagger only for vertical pixel columns (zero horizontal overlap for card rows)
    const midSlot = (laneCount - 1) / 2;
    const staggerX = hasHeroBattleSheet ? Math.round((midSlot - laneIdx) * 18) : 0;
    const depthScale = hasHeroBattleSheet ? 1 + (laneIdx - midSlot) * 0.05 : 1;
    const dashX = heroDash && heroDash.phase !== 'dash_back' ? heroDash.dx : 0;
    const dashY = heroDash && heroDash.phase !== 'dash_back' ? heroDash.dy : 0;

    return (
      <div
        key={p.seatId}
        style={{
          transform: `translate3d(${staggerX + dashX}px, ${dashY}px, 0) scale(${(arenaCharScale * depthScale).toFixed(3)}) rotateX(${characterTiltDeg}deg)`,
          transformOrigin: 'bottom center',
          zIndex: isDashing ? 40 : 10 + laneIdx,
        }}
        className={`relative flex flex-col items-center transition-transform duration-[250ms] ease-out ${
          isHeroReincarnating ? 'animate-enemy-light-dissolve pointer-events-none' : ''
        }`}
      >
      {isHeroReincarnating && (
        <div className="pointer-events-none absolute -inset-4 z-40 flex items-center justify-center overflow-visible">
          <div className="w-16 h-[160%] bg-gradient-to-t from-transparent via-[#E879F9]/75 to-white/95 blur-md animate-light-pillar-burst" />
        </div>
      )}
      {renderPopup(p.seatId, p.lastActionText)}
      {/* MOBA Overhead HP + Shield Bar (hidden in Boss OTS since Metaphor Party Strip shows clean HUD) */}
      {!isBossOtsMode &&
        renderMobaOverheadBar({
          side: 'hero',
          name: p.championName,
          hp: p.hp,
          maxHp: p.maxHp,
          block: p.block,
          statuses: p.statuses,
          compact: compactUnit,
          ping: isMe ? (pingMs ?? p.pingMs) : p.pingMs,
          onInspect: () => setInspectTarget({ side: 'hero', unit: p }),
        })}
      <button
        ref={(el) => {
          unitRefs.current[`hero:${p.seatId}`] = el;
        }}
        type="button"
        disabled={!targetableAlly || Boolean(dragState)}
        onClick={() => handleHeroClick(p)}
        className={`relative flex flex-col items-center transition-transform ${
          targetableAlly ? 'cursor-pointer hover:scale-105' : 'cursor-default'
        } ${p.downed ? 'grayscale opacity-40' : ''} ${
          isLunging
            ? 'animate-champ-lunge-right z-20'
            : isHit
              ? 'animate-champ-hit-shake z-20'
              : isBuffed
                ? 'animate-champ-buff-bounce z-20'
                : ''
        }`}
      >
        {hasHeroBattleSheet && heroPixelSprite ? (
          /* Pure Pixel Battle Character (No Card Frame!) */
          <div
            className={`relative ${
              compactUnit
                ? 'w-[92px] h-[92px] sm:w-[126px] sm:h-[126px] xl:w-[144px] xl:h-[144px]'
                : 'w-[104px] h-[104px] sm:w-[142px] sm:h-[142px] xl:w-[162px] xl:h-[162px]'
            } flex items-end justify-center overflow-visible ${
              targetableAlly ? 'ring-2 ring-[#86A87E] rounded-[2px]' : ''
            }`}
          >
            <BattlePixelUnitCanvas
              sprite={heroPixelSprite}
              animKey={heroBattleAnim}
              triggerKey={heroBattleTrigger}
              facingLeft={heroDash?.phase === 'dash_back'}
              lowQuality={isLowGfx}
              className="w-full h-full"
            />

            {!p.connected && (
              <div className="absolute top-0 right-0 px-1 py-0.5 rounded-sm bg-[#3A270B]/95 border border-[#F59E0B] text-[#FDE68A] text-[8px] font-display uppercase z-20">
                Offline
              </div>
            )}

            {p.connected && p.endTurnReady && !p.downed && (
              <div className="absolute top-0 right-0 px-1 py-0.5 rounded-sm bg-[#152D1E]/95 border border-[#86EFAC] text-[#86EFAC] text-[8px] font-display uppercase flex items-center gap-0.5 z-20">
                <CheckCircle2 className="w-2.5 h-2.5" />
                Siap
              </div>
            )}
          </div>
        ) : (
        <div
          style={{
            borderColor: targetableAlly
              ? '#34D399'
              : isBuffed
                ? '#FACC15'
                : isHit
                  ? '#F43F5E'
                  : isMe
                    ? '#F4D98B'
                    : rarityColor,
          }}
          className={`relative ${getHeroCardSizeClass(laneCount)} rounded-[2px] border-2 bg-[#141313] overflow-hidden shadow-[3px_3px_0_#000] ${
            targetableAlly
              ? 'ring-2 ring-[#86A87E]'
              : isShieldedStatus
                ? 'ring-1 ring-[#8BB4CE]'
                : isBlessedStatus
                  ? 'ring-1 ring-[#F4D98B]'
                  : ''
          }`}
        >
          {p.artUrl ? (
            <img
              src={p.artUrl}
              alt={p.championName}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#1F1818]">
              <Swords className="w-8 h-8 text-[#C9A66B]" />
            </div>
          )}

          {isHit && (
            <div className="pointer-events-none absolute inset-0 bg-[#F43F5E]/35" />
          )}
          {isBuffed && (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#34D399]/30 via-transparent to-[#FACC15]/20" />
          )}

          {p.block > 0 && (
            <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded-sm bg-[#1A2D3D]/95 border border-[#8BB4CE] text-[#D7E9F7] text-[9px] font-mono flex items-center gap-0.5">
              <Shield className="w-2.5 h-2.5" />
              {p.block.toLocaleString('id-ID')}
            </div>
          )}

          <span
            style={{
              borderColor: CHAMPION_ROLE_META[p.role]?.color ?? '#C9A66B',
              color: CHAMPION_ROLE_META[p.role]?.color ?? '#C9A66B',
            }}
            className={`absolute ${p.block > 0 ? 'top-6 left-1' : 'top-1 left-1'} px-1 py-0.5 rounded-sm bg-black/85 border text-[7px] font-display uppercase`}
            title={
              p.subRole && p.subRole !== p.role
                ? `${CHAMPION_ROLE_META[p.role]?.bonusSummary} · Sub-Role: ${CHAMPION_ROLE_META[p.subRole]?.label}`
                : CHAMPION_ROLE_META[p.role]?.bonusSummary
            }
          >
            {CHAMPION_ROLE_META[p.role]?.label ?? p.role}
            {p.subRole && p.subRole !== p.role
              ? `/${CHAMPION_ROLE_META[p.subRole]?.label?.slice(0, 3) ?? p.subRole.slice(0, 3)}`
              : ''}
          </span>

          {!p.connected && (
            <div className="absolute top-1 right-1 px-1 py-0.5 rounded-sm bg-[#3A270B]/95 border border-[#F59E0B] text-[#FDE68A] text-[8px] font-display uppercase">
              Offline
            </div>
          )}

          {p.connected && p.endTurnReady && !p.downed && (
            <div className="absolute top-1 right-1 px-1 py-0.5 rounded-sm bg-[#152D1E]/95 border border-[#86EFAC] text-[#86EFAC] text-[8px] font-display uppercase flex items-center gap-0.5">
              <CheckCircle2 className="w-2.5 h-2.5" />
              Siap
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-1 sm:p-1.5 text-left">
            <div className="font-gothic text-[10px] sm:text-sm text-[#FFFDF7] leading-none truncate">
              {p.championName}
            </div>
            <div className="hidden sm:flex champ-ls-hide items-center justify-between text-[8px] font-display uppercase mt-0.5">
              <span style={{ color: elColor }} className="truncate">
                {p.playerName}
              </span>
              <span className="text-[#C9A66B] shrink-0">ARM {p.armor.toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>
        )}
      </button>
      </div>
    );
  };

  const renderEnemyUnit = (en: ChampionEnemyInstance, laneCount: number, laneIdx = 0) => {
    const compactUnit = laneCount >= 3;
    const dragTargeted = Boolean(dragResolution?.highlightedEnemyIds.has(en.instanceId));
    const canTarget = (!dragState && isEnemyValidTarget(en)) || dragTargeted;
    const blockedByFront =
      needsEnemyTarget &&
      !en.defeated &&
      en.row === 'back' &&
      hasLivingFrontEnemy &&
      !activeCard?.pierceFrontRow &&
      !rolePierce;

    const enemyDash = meleeDashMap[`enemy:${en.instanceId}`];
    const enemyImpactSeq = impactHitMap[`enemy:${en.instanceId}`];
    const isEnemyDashing = Boolean(enemyDash);
    const isLunging = !isEnemyDashing && lungingEnemyIds.has(en.instanceId);
    const isHit = Boolean(enemyImpactSeq);
    const isBuffed = buffedEnemyIds.has(en.instanceId);
    const isDissolving = Boolean(dissolveSnapshot);
    const hasBurning = en.statuses.some((s) => s.kind === 'burning');
    const hasFrozen = en.statuses.some((s) => s.kind === 'frozen');
    const hasStunned = en.statuses.some((s) => s.kind === 'stunned');
    // Classic JRPG mirrored diagonal stagger only for pixel columns (card rows sit cleanly side-by-side)
    const isEnPixel = enemyHasBattleSheet(en);
    const midSlot = (laneCount - 1) / 2;
    const enStaggerX = isEnPixel ? Math.round((laneIdx - midSlot) * 18) : 0;
    const enDepthScale = isEnPixel ? 1 + (laneIdx - midSlot) * 0.05 : 1;
    const enDashX = enemyDash && enemyDash.phase !== 'dash_back' ? enemyDash.dx : 0;
    const enDashY = enemyDash && enemyDash.phase !== 'dash_back' ? enemyDash.dy : 0;

    return (
      <div
        key={en.instanceId}
        style={{
          transform: `translate3d(${enStaggerX + enDashX}px, ${enDashY}px, 0) scale(${(arenaCharScale * enDepthScale).toFixed(3)}) rotateX(${characterTiltDeg}deg)`,
          transformOrigin: 'bottom center',
          zIndex: isEnemyDashing ? 40 : 10 + laneIdx,
        }}
        className="relative flex flex-col items-center transition-transform duration-[250ms] ease-out"
      >
      {renderPopup(en.instanceId, en.lastActionText)}
      {/* MOBA Overhead HP + Shield Bar (hidden for Primary Boss in OTS mode since Wide Boss HP Bar sits top-center!) */}
      {!isDissolving &&
        !(isBossOtsMode && en.instanceId === primaryBossEnemy?.instanceId) &&
        renderMobaOverheadBar({
          side: 'enemy',
          name: en.name,
          hp: en.hp,
          maxHp: en.maxHp,
          block: en.block,
          statuses: en.statuses,
          compact: compactUnit,
          onInspect: () => setInspectTarget({ side: 'enemy', unit: en }),
        })}
      <button
        ref={(el) => {
          unitRefs.current[`enemy:${en.instanceId}`] = el;
        }}
        type="button"
        disabled={!canTarget || Boolean(dragState) || isDissolving}
        onClick={() => handleEnemyClick(en)}
        className={`relative flex flex-col items-center transition-transform ${
          canTarget
            ? 'cursor-pointer hover:scale-105'
            : blockedByFront
              ? 'cursor-not-allowed opacity-65'
              : 'cursor-default'
        } ${en.defeated && !isDissolving ? 'grayscale opacity-30' : ''} ${
          isDissolving
            ? 'z-30 pointer-events-none'
            : isLunging
              ? 'animate-champ-lunge-left z-20'
              : isHit
                ? 'animate-champ-hit-shake z-20'
                : isBuffed
                  ? 'animate-champ-buff-bounce z-20'
                  : ''
        }`}
      >
        {isDissolving && (
          <div className="pointer-events-none absolute -inset-4 z-40 flex items-center justify-center overflow-visible">
            <div className="w-16 h-[160%] bg-gradient-to-t from-transparent via-[#FEF08A]/75 to-white/90 blur-md animate-light-pillar-burst" />
            {[-26, -12, 0, 14, 28].map((dx, mIdx) => (
              <span
                key={mIdx}
                style={
                  {
                    '--mx': `${dx}px`,
                    animationDelay: `${mIdx * 70}ms`,
                    left: `${50 + dx * 0.6}%`,
                  } as React.CSSProperties
                }
                className="absolute bottom-4 w-2 h-2 rounded-full bg-[#FFFBEB] shadow-[0_0_12px_#FACC15] animate-light-mote-rise"
              />
            ))}
          </div>
        )}
        <div className={isDissolving ? 'animate-enemy-light-dissolve flex flex-col items-center' : 'flex flex-col items-center'}>

        {/* Enemy Intent Badge */}
        {!en.defeated ? (
          (() => {
            const isAtkIntent =
              en.intent.kind === 'attack' ||
              en.intent.kind === 'aoe_attack' ||
              en.intent.kind === 'debuff';
            const isBlessedEnemy = en.statuses.some((s) => s.kind === 'blessed');
            const isWeakEnemy = en.statuses.some(
              (s) => s.kind === 'weakened' || s.kind === 'frozen'
            );
            const effIntentVal = isAtkIntent
              ? Math.round(
                  en.intent.value *
                    (isWeakEnemy ? 0.75 : 1) *
                    (isBlessedEnemy ? 1.35 : 1) *
                    (1 + (en.damageBuffPct ?? 0) / 100)
                )
              : en.intent.value;
            const isPierce =
              isAtkIntent &&
              ((en.intent.pierceShieldPct ?? 0) > 0 || Boolean(en.intent.pierceFrontRow));
            return (
              <div
                className={`champ-ls-intent mb-1 rounded-sm border bg-[#1B1413]/95 flex flex-col items-center gap-0.5 shadow-lg ${
                  isPierce ? 'border-[#F43F5E]/85' : 'border-[#C9A66B]/70'
                } ${compactUnit ? 'px-1.5 py-0.5 max-w-[112px]' : 'px-2 py-0.5 max-w-[132px]'}`}
                title={
                  isPierce
                    ? `Menembus ${Math.round((en.intent.pierceShieldPct ?? 0) * 100)}% Perisai${en.intent.pierceFrontRow ? ' & Baris Belakang' : ''}`
                    : en.intent.label
                }
              >
                <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 max-w-full">
                  {en.intent.kind === 'defend' ? (
                    <Shield className="w-2.5 h-2.5 text-[#8BB4CE] shrink-0" />
                  ) : en.intent.kind === 'buff' ? (
                    <Sparkles className="w-2.5 h-2.5 text-[#FCD34D] shrink-0" />
                  ) : en.intent.kind === 'aoe_attack' ? (
                    <Flame className="w-2.5 h-2.5 text-[#E06D6B] shrink-0" />
                  ) : (
                    <Swords className="w-2.5 h-2.5 text-[#E06D6B] shrink-0" />
                  )}
                  <span
                    className={`hidden sm:inline champ-ls-hide font-display ${compactUnit ? 'text-[7.5px]' : 'text-[8.5px]'} uppercase tracking-wider text-[#FFFDF7] truncate`}
                  >
                    {en.intent.label}
                  </span>
                  {en.intent.kind !== 'buff' && (
                    <span
                      className={`font-mono ${compactUnit ? 'text-[8px] sm:text-[8.5px]' : 'text-[8.5px] sm:text-[9.5px]'} font-bold shrink-0 ${
                        isPierce ? 'text-[#FDA4AF]' : 'text-[#C9A66B]'
                      }`}
                    >
                      {effIntentVal.toLocaleString('id-ID')}
                    </span>
                  )}
                </div>
                {isPierce && (
                  <span className="text-[7px] font-mono font-bold uppercase tracking-wider px-1 rounded-sm bg-[#3B1018] text-[#FDA4AF] leading-tight whitespace-nowrap shrink-0">
                    <span className="champ-ls-hide">TEMBUS</span>
                    {(en.intent.pierceShieldPct ?? 0) > 0 ? ` ${Math.round((en.intent.pierceShieldPct ?? 0) * 100)}%` : ''}
                  </span>
                )}
              </div>
            );
          })()
        ) : (
          <div className="h-4" />
        )}

        {(() => {
          const enPixelSprite = en.pixelSpriteId ? pixelSpriteById.get(en.pixelSpriteId) : undefined;
          const hasEnBattleSheet = Boolean(
            enPixelSprite &&
              (enPixelSprite.battleUrl?.trim() ||
                (enPixelSprite.dirAnims?.battle_idle?.frames?.length ?? 0) > 0 ||
                (enPixelSprite.dirAnims?.battle_attack?.frames?.length ?? 0) > 0)
          );
          if (hasEnBattleSheet && enPixelSprite) {
            const enLatestAnim = enemyAnimStateMap.get(en.instanceId);
            const enBattleAnim: PixelSpriteAnimKey = en.defeated
              ? 'battle_dead'
              : enemyDash
                ? enemyDash.phase === 'strike'
                  ? 'battle_attack'
                  : 'battle_run'
                : isHit
                  ? 'battle_hit'
                  : enLatestAnim && enLatestAnim.anim !== 'battle_hit'
                    ? enLatestAnim.anim
                    : isLunging
                      ? 'battle_attack'
                      : isBuffed
                        ? 'battle_buff'
                        : 'battle_idle';
            const enBattleTrigger = en.defeated
              ? -1
              : enemyDash
                ? enemyDash.seq * 10 + (enemyDash.phase === 'strike' ? 3 : enemyDash.phase === 'dash_back' ? 2 : 1)
                : enemyImpactSeq
                  ? enemyImpactSeq * 10 + 5
                  : enLatestAnim?.seq ?? 0;
            return (
              <div
                className={`relative ${
                  en.isBoss
                    ? 'w-[116px] h-[116px] sm:w-[162px] sm:h-[162px] xl:w-[186px] xl:h-[186px]'
                    : compactUnit
                      ? 'w-[92px] h-[92px] sm:w-[126px] sm:h-[126px] xl:w-[144px] xl:h-[144px]'
                      : 'w-[104px] h-[104px] sm:w-[142px] sm:h-[142px] xl:w-[162px] xl:h-[162px]'
                } flex items-end justify-center overflow-visible ${
                  dragTargeted
                    ? 'ring-2 ring-[#F4D98B] rounded-[2px]'
                    : canTarget
                      ? 'ring-2 ring-[#991B1B] rounded-[2px]'
                      : ''
                }`}
              >
                <BattlePixelUnitCanvas
                  sprite={enPixelSprite}
                  animKey={enBattleAnim}
                  triggerKey={enBattleTrigger}
                  facingLeft={enemyDash?.phase !== 'dash_back'}
                  lowQuality={isLowGfx}
                  className="w-full h-full"
                />
                {canTarget && (
                  <span className="absolute top-0 right-0 p-0.5 rounded-full bg-[#7E2422] border border-[#FFFDF7] z-20">
                    <Crosshair className="w-3 h-3 text-[#FFFDF7]" />
                  </span>
                )}
              </div>
            );
          }
          return (
        <div
          className={`relative ${getEnemyCardSizeClass(laneCount)} rounded-[2px] border-2 bg-[#141313] overflow-hidden shadow-[3px_3px_0_#000] ${
            dragTargeted
              ? 'border-[#F4D98B] ring-2 ring-[#F4D98B]'
              : canTarget
                ? 'border-[#FFFDF7] ring-2 ring-[#991B1B]'
                : hasBurning
                  ? 'border-[#C2592B]'
                  : hasFrozen
                    ? 'border-[#6E9BB8]'
                    : hasStunned
                      ? 'border-[#C9A66B]'
                      : en.isBoss
                        ? 'border-[#991B1B]'
                        : 'border-[#7E2422]'
          }`}
        >
          {en.artUrl ? (
            <img
              src={en.artUrl}
              alt={en.name}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#291718] to-[#141313]">
              <Skull className="w-9 h-9 text-[#7E2422]" />
            </div>
          )}

          {isHit && (
            <div className="pointer-events-none absolute inset-0 bg-[#FFFDF7]/25" />
          )}
          {isBuffed && (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#F59E0B]/30 via-transparent to-transparent" />
          )}

          {canTarget && (
            <span className="absolute top-1.5 right-1.5 p-0.5 rounded-full bg-[#7E2422] border border-[#FFFDF7]">
              <Crosshair className="w-3 h-3 text-[#FFFDF7]" />
            </span>
          )}

          {(en.damageBuffPct ?? 0) > 0 && (
            <span className="absolute top-1 left-1 px-1 py-0.5 rounded-sm bg-[#3B1018]/95 border border-[#F59E0B] text-[#FCD34D] text-[7.5px] font-mono font-bold leading-none">
              +{en.damageBuffPct}% ATK
            </span>
          )}

          {blockedByFront && (
            <span
              className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 border border-[#C9A66B]/60 text-[8px] font-display uppercase text-[#C9A66B] flex items-center gap-0.5"
              title="Dilindungi oleh musuh Baris Depan"
            >
              <Lock className="w-2.5 h-2.5" />
              Garda
            </span>
          )}

          {en.block > 0 && (
            <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-[#1A2D3D]/95 border border-[#8BB4CE] text-[#D7E9F7] text-[9px] font-mono flex items-center gap-0.5">
              <Shield className="w-2.5 h-2.5" />
              {en.block.toLocaleString('id-ID')}
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-1 sm:p-1.5 text-left">
            <div className="font-gothic text-[10px] sm:text-sm text-[#FFFDF7] leading-none truncate">
              {en.name}
            </div>
            <div className="hidden sm:flex champ-ls-hide items-center justify-between text-[8px] font-display uppercase mt-0.5">
              <span className="text-[#E06D6B] truncate">
                {en.isBoss
                  ? `BOSS · P${en.bossPhase ?? 1}/${en.maxBossPhases ?? 2}`
                  : en.rarity
                    ? en.rarity.toUpperCase()
                    : en.title || (en.row === 'front' ? 'Front' : 'Back')}
              </span>
              <span className="text-[#C9A66B] shrink-0">ARM {en.armor.toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>
          );
        })()}

        {en.chargingSkill && (
          <div className="mt-1 px-1.5 py-0.5 rounded-[2px] bg-[#451119]/95 border border-[#FACC15] text-[8px] font-display uppercase tracking-wider text-[#FEF08A]">
            Charge: {en.chargingSkill.name}
          </div>
        )}
        </div>
      </button>
      </div>
    );
  };

  return (
    <div
      className={`relative h-[100dvh] w-full overflow-hidden flex flex-col bg-[#0D0B0B] text-[#EFE6D5] select-none ${
        hasUltimateShake && settings.graphicsQuality !== 'low' ? 'animate-champ-stage-shake' : ''
      }`}
    >
      {/* 2.5D Arena Background & Perspective Floor */}
      <BattleArena25DStage
        arena={state.battleArena}
        fallbackBgUrl={state.battleBgUrl}
        lowQuality={settings.graphicsQuality === 'low'}
      />

      {/* ============================================================
          ULTRA-MINIMAL FLOATING TOP HUD (LANTAI CORNER | TITLE | PING + SETTING)
          ============================================================ */}
      {(() => {
        const floorNum = state.expedition?.currentStage ?? state.waveIndex + 1;
        const totalFloors = state.expedition?.totalStages ?? state.totalWaves;
        const isBossFloor =
          state.enemies.some((e) => e.isBoss) ||
          state.expedition?.currentNodeType === 'boss' ||
          state.expedition?.currentNodeType === 'mid_boss' ||
          state.expedition?.currentNodeType === 'late_boss';

        return (
          <header className="pointer-events-none absolute top-0 inset-x-0 z-30 safe-top-pad flex items-start justify-between gap-2">
            {/* Top-Left Quarter-Circle Medallion: Lantai + Skull (Normal) or Horned Demon (Boss) */}
            <div
              title={`Lantai ${floorNum}/${totalFloors} · Ronde ${state.round}${isBossFloor ? ' (LANTAI BOSS)' : ''}`}
              className={`pointer-events-auto relative pl-2.5 pr-5 sm:pl-4 sm:pr-7 pt-1.5 pb-2.5 sm:pt-2 sm:pb-3.5 [@media(max-height:540px)]:pl-2 [@media(max-height:540px)]:pr-4 [@media(max-height:540px)]:py-1.5 rounded-br-[44px] sm:rounded-br-[58px] border-r border-b shadow-[0_8px_26px_rgba(0,0,0,0.85)] flex items-center gap-2 sm:gap-2.5 ${
                isBossFloor
                  ? 'bg-gradient-to-br from-[#3A0C12]/95 to-[#16090B]/95 border-[#F43F5E]/80'
                  : 'bg-[#120E0D]/92 border-[#C9A66B]/70'
              }`}
            >
              {isBossFloor ? (
                /* Horned Demon Skull SVG (Kepala Iblis for Boss Floors) */
                <svg
                  viewBox="0 0 36 36"
                  className="w-7 h-7 sm:w-9 sm:h-9 [@media(max-height:540px)]:w-6 [@media(max-height:540px)]:h-6 shrink-0 drop-shadow-[0_0_8px_rgba(244,63,94,0.65)]"
                  fill="none"
                >
                  <path
                    d="M9 13C4 10 3 5 6 2C7 6 9 8 12 9M27 13C32 10 33 5 30 2C29 6 27 8 24 9"
                    stroke="#F43F5E"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M18 6C11.5 6 8 10.5 8 16.5C8 20.5 10 23.5 12.5 25V29H15.5V26.5H17V29H19V26.5H20.5V29H23.5V25C26 23.5 28 20.5 28 16.5C28 10.5 24.5 6 18 6Z"
                    fill="#260A0E"
                    stroke="#F43F5E"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path d="M12.5 16L16 18L12.5 19.5Z" fill="#FDE047" />
                  <path d="M23.5 16L20 18L23.5 19.5Z" fill="#FDE047" />
                  <path d="M18 20.5L16.8 23H19.2L18 20.5Z" fill="#F43F5E" />
                </svg>
              ) : (
                /* Classic Gothic Skull SVG (Kepala Tengkorak for Regular Floors) */
                <svg
                  viewBox="0 0 36 36"
                  className="w-6 h-6 sm:w-8 sm:h-8 [@media(max-height:540px)]:w-5 [@media(max-height:540px)]:h-5 shrink-0"
                  fill="none"
                >
                  <path
                    d="M18 5C11.5 5 7.5 9.8 7.5 15.8C7.5 19.8 9.8 22.8 12.2 24.2V28.5H15.2V26H16.8V28.5H19.2V26H20.8V28.5H23.8V24.2C26.2 22.8 28.5 19.8 28.5 15.8C28.5 9.8 24.5 5 18 5Z"
                    fill="#1C1614"
                    stroke="#E5D3B3"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <circle cx="14" cy="16.5" r="2.3" fill="#E5D3B3" />
                  <circle cx="22" cy="16.5" r="2.3" fill="#E5D3B3" />
                  <path d="M18 19.8L16.8 22.3H19.2L18 19.8Z" fill="#C9A66B" />
                </svg>
              )}
              <div className="leading-none pr-1">
                <div
                  className={`font-condensed font-extrabold text-sm sm:text-lg [@media(max-height:540px)]:text-xs uppercase tracking-[0.08em] ${
                    isBossFloor ? 'text-[#FECDD3]' : 'text-[#FFFDF7]'
                  }`}
                >
                  Lantai {floorNum}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[9px] sm:text-[10px] font-mono text-[#C9A66B]">
                  <span>R{state.round}</span>
                  {isBossFloor && (
                    <span className="px-1 rounded-[1px] bg-[#7E1E1C] text-[#FEF08A] font-condensed font-bold uppercase tracking-wider text-[8px]">
                      Boss
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Top-Center Floating Expedition Title Plaque */}
            <div className="pointer-events-auto flex flex-col items-center min-w-0 max-w-[44vw] sm:max-w-[420px]">
              <div className="w-full px-3 sm:px-6 py-1 sm:py-1.5 [@media(max-height:540px)]:py-0.5 bg-[#120E0D]/88 border-x border-b border-[#C9A66B]/60 rounded-b-[4px] shadow-[0_6px_20px_rgba(0,0,0,0.8)] text-center">
                <div className="font-gothic text-xs sm:text-lg [@media(max-height:540px)]:text-xs text-[#FFFDF7] leading-tight truncate">
                  {state.encounterName}
                </div>
              </div>
              {(timerRemainingSec !== null ||
                (state.expedition?.checkpointStage && !state.expedition?.checkpointUsed) ||
                isSpectator) && (
                <div className="mt-1 flex items-center gap-1">
                  {isSpectator && (
                    <span className="px-1.5 py-0.5 rounded-[2px] border border-[#60A5FA]/70 bg-[#132230]/95 text-[9px] font-condensed font-bold uppercase text-[#DBEAFE] flex items-center gap-1">
                      <Eye className="w-3 h-3" /> Penonton
                    </span>
                  )}
                  {timerRemainingSec !== null && (
                    <span className="px-1.5 py-0.5 rounded-[2px] border border-[#F59E0B]/70 bg-[#2A1D0D]/95 text-[9px] font-mono font-bold text-[#FDE047] flex items-center gap-0.5">
                      <Timer className="w-3 h-3" /> {timerRemainingSec}s
                    </span>
                  )}
                  {state.expedition?.checkpointStage && !state.expedition?.checkpointUsed && (
                    <span
                      className="px-1.5 py-0.5 rounded-[2px] border border-[#E879F9]/75 bg-[#24132C]/95 text-[9px] font-mono font-bold text-[#F5D0FE]"
                      title="Checkpoint Batu Reinkarnasi aktif"
                    >
                      ✦ CP L{state.expedition.checkpointStage}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Top-Right Minimal Controls: Ping (ms) + Setting */}
            <div className="pointer-events-auto flex items-center gap-1.5 pt-1.5 pr-2 sm:pt-2 sm:pr-3 [@media(max-height:540px)]:pt-1 [@media(max-height:540px)]:pr-2 shrink-0">
              {typeof pingMs === 'number' && (
                <div
                  title={`Ping Jaringan Anda: ${pingMs}ms`}
                  className={`px-1.5 sm:px-2 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border text-[9px] sm:text-[10px] font-mono font-semibold flex items-center gap-1 ${
                    pingMs < 80
                      ? 'border-[#4ADE80]/45 bg-[#0F2418]/90 text-[#86EFAC]'
                      : pingMs < 160
                        ? 'border-[#FACC15]/55 bg-[#2A220D]/90 text-[#FDE047]'
                        : 'border-[#F43F5E]/65 bg-[#2E1116]/90 text-[#FCA5A5]'
                  }`}
                >
                  <Wifi className="w-3 h-3 shrink-0" />
                  <span>{pingMs}ms</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 [@media(max-height:540px)]:py-0.5 [@media(max-height:540px)]:px-2.5 rounded-[2px] border border-[#C9A66B]/75 bg-[#14100E]/92 hover:border-[#F4D98B] hover:bg-[#221916] font-condensed font-bold text-[10.5px] sm:text-xs uppercase tracking-[0.16em] text-[#F4D98B] shadow-[0_4px_14px_rgba(0,0,0,0.75)] cursor-pointer transition"
                title="Pengaturan Pertarungan (GFX, FPS, Log, Keluar)"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Setting</span>
              </button>
            </div>
          </header>
        );
      })()}

      {error && (
        <div className="relative z-20 mx-4 mt-2 rounded-sm border border-[#F43F5E]/80 bg-[#2C1214]/95 px-3 py-1.5 text-xs text-[#FECACA] flex items-center justify-between gap-2">
          <span className="flex-1 text-center">{error}</span>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="text-[#FECACA]/75 hover:text-white cursor-pointer shrink-0"
              aria-label="Tutup pesan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {latestEmote && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-sm border border-[#C9A66B]/80 bg-[#1B1412]/95 shadow-[0_8px_24px_rgba(0,0,0,0.85)] flex items-center gap-2 text-xs">
          <MessageSquare className="w-3.5 h-3.5 text-[#F4D98B] shrink-0" />
          <span className="font-display uppercase tracking-wider text-[10px] text-[#F4D98B]">
            {latestEmote.senderName}:
          </span>
          <span className="text-[#FFFDF7] font-semibold">{latestEmote.text}</span>
        </div>
      )}

      {!dissolveSnapshot &&
      reincarnationOverlay?.phase !== 'dissolving' &&
      (state.phase === 'path_select' ||
        state.phase === 'reward' ||
        state.phase === 'campfire' ||
        state.phase === 'merchant' ||
        state.phase === 'rune_forge' ||
        state.phase === 'event') ? (
        <ExpeditionNodeOverlay
          state={state}
          me={me}
          onClaimRewardCard={onClaimRewardCard}
          onClaimRewardRune={onClaimRewardRune}
          onClaimRewardPassive={onClaimRewardPassive}
          onClaimRewardGear={onClaimRewardGear}
          onBuyEquipment={onBuyEquipment}
          onUnequipGear={onUnequipGear}
          onSellGear={onSellGear}
          onSellItem={onSellItem}
          onSellRune={onSellRune}
          onProceedToPaths={onProceedToPaths}
          onChoosePath={onChoosePath}
          onCampfireAction={onCampfireAction}
          onMerchantBuy={onMerchantBuy}
          onRuneForgeApply={onRuneForgeApply}
          onRuneForgeUnsocket={onRuneForgeUnsocket}
          onRuneForgeFuseOnCard={onRuneForgeFuseOnCard}
          onEventChoice={onEventChoice}
          onToggleNodeReady={onToggleNodeReady}
          onOpenInventory={() => setInventoryOpen(true)}
          onShareGold={onShareGold}
          isSpectator={isSpectator}
          timerRemainingSec={timerRemainingSec}
        />
      ) : (
        <>
          {/* CENTER FORMATION STAGE (Side 2.5D OR Boss Over-the-Shoulder Behind-Player Camera) */}
          <div
            key={`stage-shake-${impactShakeKey}`}
            ref={stageRef}
            className={`champ-ls-stage relative z-10 flex-1 min-h-0 overflow-visible safe-x-pad px-1.5 sm:px-4 pt-12 sm:pt-16 [@media(max-height:540px)]:pt-10 pb-1 sm:pb-2 flex flex-col items-center justify-center ${
              impactShakeKey > 0 ? 'animate-champ-impact-shake' : ''
            }`}
          >
            {impactFlash && (
              <div className="pointer-events-none fixed inset-0 z-[68] bg-white/35" />
            )}
            {ultimateCinematic && onDismissUltimateCinematic && (
              <UltimateCinematicOverlay
                event={ultimateCinematic}
                onComplete={onDismissUltimateCinematic}
              />
            )}
            {/* Boss Phase Transition Banner */}
            {bossPhaseEvent && (
              <div className="pointer-events-none fixed inset-x-0 top-1/3 z-[65] flex items-center justify-center px-4">
                <div className="px-6 py-2.5 rounded-[2px] border-2 border-[#C9A66B] bg-[#1E090B]/95 shadow-[4px_4px_0_#000] -skew-x-6 text-center">
                  <div className="font-condensed font-black text-[10px] sm:text-xs uppercase tracking-[0.28em] text-[#F4D98B]">
                    FASE {bossPhaseEvent.phase}/{bossPhaseEvent.maxPhases} · MURKA BANGKIT
                  </div>
                  <div className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] uppercase tracking-wider">
                    {bossPhaseEvent.bossName}
                  </div>
                </div>
              </div>
            )}
            {/* Co-op Quick-Ping Toast */}
            {battlePing && (
              <div className="pointer-events-none fixed top-14 right-3 z-[55] px-3 py-1.5 rounded-[2px] border border-[#F4D98B] bg-[#1D1311]/95 shadow-lg text-xs font-condensed font-bold uppercase tracking-wider text-[#FFFDF7] flex items-center gap-1.5">
                <span className="text-[#FACC15]">{battlePing.championName}:</span>
                <span className="text-[#86EFAC]">{battlePing.label}</span>
              </div>
            )}
            {bossIntroOpen && primaryBossEnemy && (
              <BossCinematicIntroOverlay
                bossName={primaryBossEnemy.name}
                bossTitle={primaryBossEnemy.title}
                bossArtUrl={primaryBossEnemy.artUrl}
                bossMaxHp={primaryBossEnemy.maxHp}
                style={state.battleArena?.bossCutsceneStyle ?? 'dark_souls'}
                stageLabel={
                  state.expedition?.currentNodeType === 'boss'
                    ? 'FINAL REALM BOSS'
                    : state.expedition?.currentNodeType === 'late_boss'
                      ? 'LATE REALM BOSS'
                      : 'REALM BOSS ENCOUNTER'
                }
                onPhaseChange={(ph) => setBossCamPhase(ph)}
                onPullbackStart={() => setBossCamPhase('pullback')}
                onComplete={() => {
                  setBossCamPhase('settled');
                  setBossIntroOpen(false);
                }}
              />
            )}
            {me &&
              !me.downed &&
              state.phase === 'battle' &&
              me.statuses.some((s) => s.kind === 'stunned' && s.duration > 0) && (
                <div className="pointer-events-none absolute top-11 sm:top-14 [@media(max-height:540px)]:top-9 left-1/2 -translate-x-1/2 z-30 px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-[2px] border border-[#FACC15]/85 bg-[#2B1F0A]/95 shadow-lg text-[9px] sm:text-[10px] font-display uppercase tracking-[0.12em] text-[#FEF08A] whitespace-nowrap">
                  TERKENA STUN · Tidak dapat menyerang giliran ini — tekan Akhiri Giliran
                </div>
              )}
            {selectedCard && (
              <button
                type="button"
                onClick={() => setSelectedHandIdx(null)}
                className="absolute top-11 sm:top-14 [@media(max-height:540px)]:top-9 left-1/2 -translate-x-1/2 z-30 max-w-[92vw] px-3 py-1 rounded-sm border border-[#F4D98B] bg-[#362614]/95 shadow-xl text-[10px] font-display uppercase tracking-wider text-[#F4D98B] flex items-center gap-1.5 cursor-pointer whitespace-nowrap truncate"
              >
                <Crosshair className="w-3 h-3 shrink-0" />
                <span className="truncate">Target [{selectedCard.name}] · Batal</span>
              </button>
            )}
            {dissolveSnapshot && (
              <div
                onClick={() => {
                  if (dissolveTimerRef.current !== null) {
                    window.clearTimeout(dissolveTimerRef.current);
                    dissolveTimerRef.current = null;
                  }
                  setDissolveSnapshot(null);
                }}
                className="absolute inset-0 z-40 flex items-center justify-center bg-gradient-to-b from-transparent via-[#FEF08A]/10 to-transparent cursor-pointer"
              >
                <div className="grimoire-dialog px-6 py-3 border-2 border-[#C9A66B] text-center shadow-[4px_4px_0_#000]">
                  <div className="text-[10px] font-display uppercase tracking-[0.26em] text-[#F4D98B]">
                    Stage {dissolveSnapshot.stage} Cleared
                  </div>
                  <div className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7] tracking-wide">
                    Victory · Enemies Dissolve in Light
                  </div>
                  <div className="text-[10px] font-quill italic text-[#EFE6D5]/75 mt-0.5">
                    Click to open scoreboard &amp; rewards
                  </div>
                </div>
              </div>
            )}
        {isBossOtsMode ? (
          /* OVER-THE-SHOULDER (BEHIND-PLAYER) BOSS CAMERA — Boss Only! */
          <div className="relative max-w-[1440px] w-full h-full min-h-[260px] mx-auto overflow-visible">
            {/* 1. WIDE DARK SOULS / ELDEN RING BOSS HP BAR (Pinned Top-Center) */}
            {primaryBossEnemy && !primaryBossEnemy.defeated && (() => {
              const b = primaryBossEnemy;
              const shieldPct = Math.min(100, (b.block / Math.max(1, b.maxHp)) * 100);
              const maxPh = b.maxBossPhases ?? 1;
              const curPh = b.bossPhase ?? 1;
              return (
                <div className="pointer-events-auto absolute top-0 left-1/2 -translate-x-1/2 z-40 w-[92%] sm:w-[560px] max-w-[620px]">
                  <div className="flex items-end justify-between gap-2 mb-0.5 px-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setInspectTarget({ side: 'enemy', unit: b })}
                        className="font-gothic text-sm sm:text-lg text-[#F7E7C4] tracking-wider uppercase truncate hover:text-[#FACC15] cursor-pointer drop-shadow-[0_2px_4px_#000]"
                      >
                        {b.name}
                      </button>
                      {maxPh > 1 && (
                        <div className="flex items-center gap-0.5 shrink-0" title={`Fase ${curPh}/${maxPh}`}>
                          {Array.from({ length: maxPh }, (_, i) => (
                            <span
                              key={i}
                              className={`w-2 h-2 rotate-45 border ${
                                i < maxPh - curPh + 1
                                  ? 'bg-[#F43F5E] border-[#FACC15]'
                                  : 'bg-[#1F1516] border-[#5C3A3E]'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="font-mono text-[10px] sm:text-xs font-bold text-[#FECDD3] shrink-0 drop-shadow-[0_1px_2px_#000]">
                      {b.hp.toLocaleString('id-ID')} / {b.maxHp.toLocaleString('id-ID')}
                      {b.block > 0 && (
                        <span className="ml-1.5 text-[#7DD3FC]">
                          +{b.block.toLocaleString('id-ID')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Crimson HP + Delayed Gold Damage Drain + MOBA Shield Overlay */}
                  <div className="relative h-3 sm:h-3.5 w-full rounded-[1px] bg-[#14080A]/95 border border-[#C9A66B]/85 overflow-hidden shadow-[0_4px_16px_rgba(0,0,0,0.85)]">
                    {/* Delayed Gold/White Damage Drain Bar */}
                    <div
                      className="absolute inset-y-0 left-0 bg-[#FDE047]/85 transition-all duration-700 ease-out"
                      style={{ width: `${bossDelayedHpPct.toFixed(1)}%` }}
                    />
                    {/* Actual Crimson HP Bar */}
                    <div
                      className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#EF4444] transition-all duration-200"
                      style={{ width: `${primaryBossHpPct.toFixed(1)}%` }}
                    />
                    {/* Shield Overlay */}
                    {b.block > 0 && (
                      <div
                        className="absolute inset-y-0 left-0 bg-[#5E83A1]/75 border-r-2 border-[#B8D4E8] transition-all duration-200"
                        style={{ width: `${shieldPct.toFixed(1)}%` }}
                      />
                    )}
                  </div>

                  {/* Status Chips + Break Shield + Charging Warning + Next Intent */}
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[9px] sm:text-[10px]">
                    <div className="flex flex-wrap items-center gap-1">
                      {(b.maxBreakShield ?? 0) > 0 && (
                        (b.brokenRounds ?? 0) > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#361D0A] border border-[#F4D98B] font-condensed font-black uppercase text-[#F4D98B] shadow-[2px_2px_0_#000]">
                            BROKEN · +50% DMG
                          </span>
                        ) : (
                          <span
                            title={`Hancurkan Break Shield (${b.breakShield}/${b.maxBreakShield}) dengan serangan ${(b.breakWeaknesses ?? []).map((w) => w.toUpperCase()).join('/')}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#1A1410] border border-[#C9A66B]/80 font-mono text-[8.5px] font-bold uppercase text-[#EFE6D5] shadow-[1px_1px_0_#000]"
                          >
                            <Shield className="w-2.5 h-2.5 text-[#C9A66B] shrink-0" />
                            <span>
                              BP {b.breakShield}/{b.maxBreakShield} ({(b.breakWeaknesses ?? []).map((w) => w.slice(0, 3)).join('/')})
                            </span>
                          </span>
                        )
                      )}
                      {b.chargingSkill && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#470E11] border border-[#F4D98B] font-condensed font-extrabold uppercase text-[#F4D98B] shadow-[2px_2px_0_#000]">
                          <AlertTriangle className="w-2.5 h-2.5 text-[#F4D98B] shrink-0" />
                          <span>CHARGING: {b.chargingSkill.name}</span>
                        </span>
                      )}
                      {b.statuses.slice(0, 6).map((st, idx) => (
                        <span
                          key={`${st.kind}-${idx}`}
                          className="px-1.5 py-0.5 rounded-[2px] bg-[#1A1315]/90 border border-[#C9A66B]/45 font-mono text-[8.5px] uppercase text-[#EFE6D5]"
                        >
                          {st.kind.slice(0, 4)} {st.duration}
                        </span>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#240B0E]/95 border border-[#991B1B] font-condensed font-bold uppercase text-[#EFE6D5] shrink-0 shadow-[2px_2px_0_#000]">
                      {b.intent.kind === 'defend' ? (
                        <Shield className="w-2.5 h-2.5 text-[#8BB4CE] shrink-0" />
                      ) : (
                        <Swords className="w-2.5 h-2.5 text-[#E06D6B] shrink-0" />
                      )}
                      <span>
                        {b.intent.label}{' '}
                        {b.intent.value > 0 ? b.intent.value.toLocaleString('id-ID') : ''}
                      </span>
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* 2. SCALED STAGE: Colossal Boss + Ground Aura + Diagonal Pointer + Foreground Heroes */}
            <div
              ref={arenaGridRef}
              className="relative w-full h-full overflow-visible transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: bossCameraTransform,
              }}
            >
              {/* Colossal Boss & Adds — Center-Upper Horizon */}
              <div className="absolute inset-x-0 top-[14%] sm:top-[16%] flex items-end justify-center gap-6 sm:gap-12 z-10">
                {/* Ground Boss Aura */}
                <div
                  className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 w-56 sm:w-80 h-14 sm:h-16 rounded-full"
                  style={{
                    background:
                      'radial-gradient(ellipse, rgba(220,38,38,0.32) 0%, rgba(180,83,9,0.12) 55%, transparent 78%)',
                  }}
                />
                {enemyFront.length > 0 && (
                  <div
                    ref={(el) => {
                      rowRefs.current.front = el;
                    }}
                    className="relative flex items-end justify-center gap-5 sm:gap-8 origin-bottom"
                    style={{
                      transform: `scale(${bossOtsBossScale.toFixed(2)})`,
                    }}
                  >
                    {enemyFront.map((en, idx) => renderEnemyUnit(en, enemyFront.length, idx))}
                  </div>
                )}
                {enemyBack.length > 0 && (
                  <div
                    ref={(el) => {
                      rowRefs.current.back = el;
                    }}
                    className="flex items-end justify-center gap-4 origin-bottom"
                    style={{
                      transform: `translateY(-14px) scale(${(bossOtsBossScale * 0.85).toFixed(2)})`,
                    }}
                  >
                    {enemyBack.map((en, idx) => renderEnemyUnit(en, enemyBack.length, idx))}
                  </div>
                )}

                {/* Metaphor-Style Diagonal Target Pointer Callout */}
                {primaryBossEnemy && !primaryBossEnemy.defeated && (
                  <div className="pointer-events-none hidden sm:flex items-center gap-0 absolute right-[8%] top-[28%] z-20">
                    <div className="w-14 h-[2px] bg-[#F43F5E] -rotate-24 origin-left" />
                    <div className="px-2.5 py-0.5 bg-[#9F1239]/95 border border-[#F4D98B] -skew-x-12 shadow-[3px_3px_0_#000]">
                      <span className="font-condensed font-black text-xs uppercase tracking-wider text-[#FFFDF7]">
                        {primaryBossEnemy.name}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Foreground Bottom-Left Arc — Heroes viewed from behind facing the Boss */}
              <div
                className="absolute left-2 sm:left-8 bottom-1 sm:bottom-3 z-30 flex items-end gap-1 sm:gap-3 origin-bottom-left"
                style={{
                  transform: `scale(${bossOtsHeroScale.toFixed(2)})`,
                }}
              >
                {[...heroFront, ...heroBack].map((p, idx, arr) => (
                  <div
                    key={`ots-hero-${p.seatId}`}
                    style={{
                      transform: `translateY(${idx % 2 === 0 ? 0 : -10}px)`,
                      zIndex: 30 + idx,
                    }}
                  >
                    {renderHeroUnit(p, arr.length, idx)}
                  </div>
                ))}
              </div>
            </div>

            {/* 3. METAPHOR-STYLE COMPACT PARTY HP STRIP (Right-Bottom above hand dock) */}
            <div className="pointer-events-auto absolute right-1.5 sm:right-3 bottom-1 sm:bottom-2 z-40 flex flex-col gap-1 w-[158px] sm:w-[215px]">
              {players.map((p) => {
                const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
                const blkPct = Math.min(100, (p.block / Math.max(1, p.maxHp)) * 100);
                const isMeHero = p.seatId === me?.seatId;
                const allyCanTarget = needsAllyTarget && !p.downed;
                return (
                  <button
                    key={`ots-strip-${p.seatId}`}
                    type="button"
                    onClick={() =>
                      allyCanTarget
                        ? handleHeroClick(p)
                        : setInspectTarget({ side: 'hero', unit: p })
                    }
                    className={`w-full text-left flex items-center gap-1.5 px-1.5 py-1 rounded-[2px] border -skew-x-6 transition cursor-pointer ${
                      p.downed
                        ? 'border-[#3A2828] bg-[#120A0A]/85 opacity-55 grayscale'
                        : allyCanTarget
                          ? 'border-[#4ADE80] bg-[#132C1E]/95'
                          : isMeHero
                            ? 'border-[#F4D98B] bg-[#1B1312]/95'
                            : 'border-[#5A4837]/80 bg-[#140F0E]/92 hover:border-[#C9A66B]'
                    }`}
                  >
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[1px] border border-[#C9A66B]/60 overflow-hidden bg-[#0D0909] shrink-0 skew-x-6">
                      {p.artUrl ? (
                        <img
                          src={p.artUrl}
                          alt={p.championName}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 skew-x-6">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-condensed font-bold text-[10px] sm:text-[11px] uppercase text-[#FFFDF7] truncate leading-none">
                          {p.championName.split(',')[0]}
                        </span>
                        <span className="font-mono text-[9px] sm:text-[10px] font-bold text-[#86EFAC] shrink-0 leading-none">
                          {p.hp.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="relative h-1.5 w-full bg-[#1C1212] border border-white/15 mt-1 overflow-hidden">
                        <div
                          className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#15803D] to-[#4ADE80]"
                          style={{ width: `${hpPct.toFixed(1)}%` }}
                        />
                        {p.block > 0 && (
                          <div
                            className="absolute inset-y-0 left-0 bg-[#5E83A1]/80"
                            style={{ width: `${blkPct.toFixed(1)}%` }}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[8px] font-mono text-[#C9A66B] mt-0.5 leading-none">
                        <span>EN {p.energy}/{p.maxEnergy}</span>
                        {p.rageUltimate && p.rageUltimate.enabled !== false && (
                          <span className="text-[#FCA5A5]">
                            RAGE {p.rage ?? 0}%
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
        <div
          ref={arenaGridRef}
          className="champ-arena-grid champ-ls-arena max-w-[1440px] w-full mx-auto flex items-end justify-center gap-3 sm:gap-6 xl:gap-10 overflow-visible py-1 origin-center transition-transform duration-150"
          style={{
            perspective: '900px',
            transform: `translateY(${Math.round(arenaCharOffsetY * arenaFitScale)}px) scale(${arenaFitScale})`,
          }}
        >
          {/* Col 1: Hero Back Row (Only rendered when occupied so empty lanes never waste space!) */}
          {heroBack.length > 0 && (
            <div
              style={{
                transform: `translateY(${heroFront.length > 0 ? arenaBackRowOffsetY : 0}px) scale(${heroFront.length > 0 ? arenaBackRowScale : 1})`,
              }}
              className="champ-lane-hero-back champ-ls-lane flex flex-col items-center gap-1 rounded-sm p-1 sm:p-1.5 origin-bottom transition-transform"
            >
              <div className={`champ-ls-lane-units flex ${heroBack.some((p) => !heroHasBattleSheet(p)) ? 'flex-row flex-wrap' : 'flex-col'} items-center justify-center ${laneStackSpacingClass(heroBack.length, heroBack.some((p) => !heroHasBattleSheet(p)))} my-auto`}>
                {heroBack.map((p, idx) => renderHeroUnit(p, heroBack.length, idx))}
              </div>
              {heroFront.length > 0 && (
                <div className="mt-1 px-3 py-0.5 border-t border-[#60A5FA]/35 bg-gradient-to-r from-transparent via-black/60 to-transparent text-[7.5px] sm:text-[9px] font-display uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#93C5FD]/90 text-center leading-tight">
                  <span className="sm:hidden">Back</span>
                  <span className="hidden sm:inline">Ally · Back</span>
                </div>
              )}
            </div>
          )}

          {/* Col 2: Hero Front Row (Only rendered when occupied!) */}
          {heroFront.length > 0 && (
            <div className="champ-lane-hero-front champ-ls-lane flex flex-col items-center gap-1 rounded-sm p-1 sm:p-1.5 translate-y-1 sm:translate-y-2 origin-bottom transition-transform">
              <div className={`champ-ls-lane-units flex ${heroFront.some((p) => !heroHasBattleSheet(p)) ? 'flex-row flex-wrap' : 'flex-col'} items-center justify-center ${laneStackSpacingClass(heroFront.length, heroFront.some((p) => !heroHasBattleSheet(p)))} my-auto`}>
                {heroFront.map((p, idx) => renderHeroUnit(p, heroFront.length, idx))}
              </div>
              {heroBack.length > 0 && (
                <div className="mt-1 px-3 py-0.5 border-t border-[#C9A66B]/45 bg-gradient-to-r from-transparent via-black/60 to-transparent text-[7.5px] sm:text-[9px] font-display uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#F4D98B]/90 text-center leading-tight">
                  <span className="sm:hidden">Front</span>
                  <span className="hidden sm:inline">Ally · Frontline</span>
                </div>
              )}
            </div>
          )}

          {/* Center Frontline Space (scales cleanly to keep duelists facing each other!) */}
          <div
            className="champ-lane-divider shrink-0 self-stretch"
            style={{ width: `${Math.max(24, arenaCenterGapPx + (heroFront.length === 0 || enemyFront.length === 0 ? 28 : 0))}px` }}
          />

          {/* Col 3: Enemy Front Row (Rendered when living front enemies exist) */}
          {enemyFront.length > 0 && (
            <div
              ref={(el) => {
                rowRefs.current.front = el;
              }}
              className={`champ-lane-enemy-front champ-ls-lane flex flex-col items-center gap-1 rounded-sm p-1 sm:p-1.5 translate-y-1 sm:translate-y-2 origin-bottom transition-all ${
                dragResolution?.highlightedEnemyRow === 'front'
                  ? 'border border-[#FACC15] bg-[#2D1415]/55 ring-2 ring-[#FACC15]/70 shadow-[0_0_28px_rgba(250,204,21,0.3)]'
                  : ''
              }`}
            >
              <div className={`champ-ls-lane-units flex ${enemyFront.some((e) => !enemyHasBattleSheet(e)) ? 'flex-row flex-wrap' : 'flex-col'} items-center justify-center ${laneStackSpacingClass(enemyFront.length, enemyFront.some((e) => !enemyHasBattleSheet(e)))} my-auto`}>
                {enemyFront.map((en, idx) => renderEnemyUnit(en, enemyFront.length, idx))}
              </div>
              {(enemyBack.length > 0 || dragResolution?.highlightedEnemyRow === 'front') && (
                <div className="mt-1 px-3 py-0.5 border-t border-[#E06D6B]/45 bg-gradient-to-r from-transparent via-black/60 to-transparent text-[7.5px] sm:text-[9px] font-display uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#FCA5A5]/90 text-center leading-tight">
                  {dragResolution?.highlightedEnemyRow === 'front' ? (
                    'FRONT ROW'
                  ) : (
                    <>
                      <span className="sm:hidden">Front</span>
                      <span className="hidden sm:inline">Enemy · Frontline</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Col 4: Enemy Back Row (Rendered when living back enemies exist) */}
          {enemyBack.length > 0 && (
            <div
              ref={(el) => {
                rowRefs.current.back = el;
              }}
              style={{
                transform: `translateY(${enemyFront.length > 0 ? arenaBackRowOffsetY : 0}px) scale(${enemyFront.length > 0 ? arenaBackRowScale : 1})`,
              }}
              className={`champ-lane-enemy-back champ-ls-lane flex flex-col items-center gap-1 rounded-sm p-1 sm:p-1.5 origin-bottom transition-all ${
                dragResolution?.highlightedEnemyRow === 'back'
                  ? 'border border-[#FACC15] bg-[#261433]/55 ring-2 ring-[#FACC15]/70 shadow-[0_0_28px_rgba(250,204,21,0.3)]'
                  : ''
              }`}
            >
              <div className={`champ-ls-lane-units flex ${enemyBack.some((e) => !enemyHasBattleSheet(e)) ? 'flex-row flex-wrap' : 'flex-col'} items-center justify-center ${laneStackSpacingClass(enemyBack.length, enemyBack.some((e) => !enemyHasBattleSheet(e)))} my-auto`}>
                {enemyBack.map((en, idx) => renderEnemyUnit(en, enemyBack.length, idx))}
              </div>
              {(enemyFront.length > 0 || dragResolution?.highlightedEnemyRow === 'back') && (
                <div className="mt-1 px-3 py-0.5 border-t border-[#C084FC]/40 bg-gradient-to-r from-transparent via-black/60 to-transparent text-[7.5px] sm:text-[9px] font-display uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#D8B4FE]/90 text-center leading-tight">
                  {dragResolution?.highlightedEnemyRow === 'back' ? (
                    'BACK ROW'
                  ) : (
                    <>
                      <span className="sm:hidden">Back</span>
                      <span className="hidden sm:inline">Enemy · Back</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>

      {/* ============================================================
          BOTTOM TACTICAL CONSOLE + FANNED HAND (MATCHING WIREFRAME)
          ============================================================ */}
      <footer
        ref={dockRef}
        className="relative z-20 shrink-0 safe-x-pad px-2 sm:px-4 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[#0D0A09] via-[#120E0D]/95 to-transparent"
      >
        <div className="max-w-[1460px] mx-auto flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-1.5 sm:gap-3">
          {/* LEFT TACTICAL CONSOLE: Draw/Buang tab, Gold/Esse, Mana Orb, Tas/Rune/Deck, 2x2 Quick Items */}
          <div className="relative shrink-0 w-full sm:w-[350px] lg:w-[410px] [@media(max-height:540px)]:w-[300px] flex flex-col">
            {/* Top Edge Strip: Slanted Draw/Buang (Left) + Gold & Esse (Right) */}
            <div className="flex items-end justify-between gap-1 px-0.5">
              {/* Slanted Draw / Buang Tab */}
              <div className="inline-flex items-center bg-[#181311]/95 border border-b-0 border-[#C9A66B]/65 rounded-t-[2px] overflow-hidden text-[9.5px] sm:text-[10.5px] [@media(max-height:540px)]:text-[9px] font-condensed font-bold uppercase tracking-[0.12em]">
                <button
                  type="button"
                  onClick={() => setPileModal('draw')}
                  className="px-2 sm:px-2.5 py-0.5 text-[#EFE6D5] hover:bg-[#2A201A] hover:text-[#F4D98B] cursor-pointer transition"
                >
                  Draw <span className="font-mono text-[#F4D98B]">{me?.drawPile.length ?? 0}</span>
                </button>
                <span className="text-[#C9A66B]/55 select-none">/</span>
                <button
                  type="button"
                  onClick={() => setPileModal('discard')}
                  className="px-2 sm:px-2.5 py-0.5 text-[#EFE6D5] hover:bg-[#2A201A] hover:text-[#F4D98B] cursor-pointer transition"
                >
                  Buang <span className="font-mono text-[#F4D98B]">{me?.discardPile.length ?? 0}</span>
                </button>
              </div>

              {/* Gold, Essence & Co-op Quick-Ping Mini Buttons */}
              <div className="flex items-center gap-1">
                {players.length >= 2 && onSendBattlePing && state.phase === 'battle' && (
                  <div className="hidden sm:flex items-center gap-0.5 mr-0.5">
                    {(
                      [
                        ['focus_boss', 'Fokus'],
                        ['need_heal', 'Heal'],
                        ['hold_ult', 'Ult'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSendBattlePing(k)}
                        className="px-1.5 py-0.5 rounded-t-[2px] border border-b-0 border-[#5A4837] bg-[#161110] hover:border-[#F4D98B] font-condensed font-bold text-[9px] uppercase text-[#E6D5B8] cursor-pointer"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
                <div
                  title="Gold Ekspedisi"
                  className="px-2 py-0.5 bg-[#1B1510]/95 border border-b-0 border-[#C9A66B]/65 rounded-t-[2px] font-mono text-[9.5px] sm:text-[10.5px] [@media(max-height:540px)]:text-[9px] font-bold text-[#FACC15]"
                >
                  Gold {me?.gold ?? 0}
                </div>
                <div
                  title="Essence"
                  className="px-2 py-0.5 bg-[#111C17]/95 border border-b-0 border-[#34D399]/60 rounded-t-[2px] font-mono text-[9.5px] sm:text-[10.5px] [@media(max-height:540px)]:text-[9px] font-bold text-[#6EE7B7]"
                >
                  Esse {me?.essence ?? 0}
                </div>
              </div>
            </div>

            {/* Main Left Console Box */}
            <div className="bg-[#14100E]/95 border border-[#C9A66B]/70 rounded-[2px] rounded-tl-none p-1.5 sm:p-2.5 [@media(max-height:540px)]:p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)] grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-3 [@media(max-height:540px)]:gap-1.5">
              {/* 1. Circular Mana Orb + Rage Ultimate Orb */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="w-11 h-11 sm:w-14 sm:h-14 [@media(max-height:540px)]:w-10 [@media(max-height:540px)]:h-10 rounded-full border-2 border-[#C9A66B] bg-gradient-to-br from-[#8F2422] via-[#5E1413] to-[#2B0909] flex flex-col items-center justify-center shadow-[0_0_16px_rgba(201,166,107,0.3)] shrink-0">
                  <span className="font-condensed font-extrabold text-sm sm:text-lg [@media(max-height:540px)]:text-xs text-[#FFFDF7] leading-none">
                    {me?.energy ?? 0}/{me?.maxEnergy ?? 3}
                  </span>
                  <span className="font-condensed font-bold text-[7.5px] sm:text-[8.5px] uppercase tracking-[0.14em] text-[#F4D98B] leading-none mt-0.5">
                    Mana
                  </span>
                </div>

                {me?.rageUltimate && me.rageUltimate.enabled !== false && (() => {
                  const ult = me.rageUltimate;
                  const rageVal = me.rage ?? 0;
                  const maxR = me.maxRage ?? ult.rageCost ?? 100;
                  const ragePct = Math.max(0, Math.min(100, Math.round((rageVal / Math.max(1, maxR)) * 100)));
                  const cd = me.ultimateCooldown ?? 0;
                  const isStunOrSilenced = me.statuses.some(
                    (s) => (s.kind === 'stunned' || s.kind === 'silenced') && s.duration > 0
                  );
                  const ultReady =
                    state.phase === 'battle' &&
                    !me.downed &&
                    !isSpectator &&
                    !isStunOrSilenced &&
                    rageVal >= maxR &&
                    cd <= 0 &&
                    Boolean(onCastRageUltimate);

                  return (
                    <button
                      type="button"
                      disabled={!ultReady}
                      onClick={() => onCastRageUltimate?.()}
                      title={`${ult.name}\n${ult.description}\nRage: ${rageVal}/${maxR} · Cooldown: ${ult.cooldownRounds} ronde${cd > 0 ? ` (Sisa ${cd} ronde)` : ''}`}
                      className={`relative w-11 h-11 sm:w-14 sm:h-14 [@media(max-height:540px)]:w-10 [@media(max-height:540px)]:h-10 rounded-full border-2 overflow-hidden flex flex-col items-center justify-center shrink-0 transition ${
                        ultReady
                          ? 'border-[#FACC15] bg-[#3A0C12] ring-2 ring-[#FACC15]/55 cursor-pointer hover:scale-105'
                          : 'border-[#5C4430] bg-[#16100F] opacity-85 cursor-not-allowed'
                      }`}
                    >
                      {/* Bottom-up Rage Fill Meter */}
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 transition-all duration-300"
                        style={{
                          height: `${ragePct}%`,
                          background: ultReady
                            ? 'linear-gradient(180deg, rgba(250,204,21,0.55) 0%, rgba(220,38,38,0.85) 100%)'
                            : 'linear-gradient(180deg, rgba(244,63,94,0.35) 0%, rgba(153,27,27,0.75) 100%)',
                        }}
                      />
                      <span className="relative z-10 font-condensed font-black text-[10px] sm:text-xs [@media(max-height:540px)]:text-[9px] uppercase text-[#FFFDF7] leading-none drop-shadow-[0_1px_2px_#000]">
                        {cd > 0 ? `CD ${cd}` : ultReady ? 'ULT!' : `${ragePct}%`}
                      </span>
                      <span className="relative z-10 font-condensed font-bold text-[7px] sm:text-[8px] uppercase tracking-[0.12em] text-[#FDE047] leading-none mt-0.5 drop-shadow-[0_1px_2px_#000]">
                        Rage
                      </span>
                    </button>
                  );
                })()}

                {/* Team Synthesis Duet Button (appears when 2+ living heroes both have full Rage!) */}
                {me?.rageUltimate &&
                  me.rageUltimate.enabled !== false &&
                  onCastTeamSynthesis &&
                  state.phase === 'battle' &&
                  !me.downed &&
                  !isSpectator &&
                  (me.rage ?? 0) >= (me.maxRage ?? me.rageUltimate.rageCost ?? 100) &&
                  (me.ultimateCooldown ?? 0) <= 0 &&
                  players.some(
                    (p) =>
                      p.seatId !== me.seatId &&
                      !p.downed &&
                      p.rageUltimate &&
                      p.rageUltimate.enabled !== false &&
                      (p.rage ?? 0) >= (p.maxRage ?? p.rageUltimate.rageCost ?? 100) &&
                      (p.ultimateCooldown ?? 0) <= 0
                  ) && (
                    <button
                      type="button"
                      onClick={onCastTeamSynthesis}
                      title="TEAM SYNTHESIS! Gabungkan Rage 100% dengan 1 rekan tim untuk Serangan True DMG Raksasa + Heal & Shield Party!"
                      className="px-2 py-1.5 rounded-[2px] border-2 border-[#FACC15] bg-gradient-to-b from-[#7E1E1C] to-[#3B0A12] text-[#FEF08A] font-condensed font-black text-[9.5px] sm:text-[10.5px] uppercase tracking-wider cursor-pointer hover:brightness-125 shrink-0"
                    >
                      SYNTH!
                    </button>
                  )}
              </div>

              {/* 2. Stacked Tas / Rune / Deck Buttons */}
              <div className="flex flex-col gap-1 [@media(max-height:540px)]:gap-0.5 min-w-0">
                {([
                  { id: 'gear', label: 'Tas' },
                  { id: 'runes', label: 'Rune' },
                  { id: 'deck', label: 'Deck' },
                ] as const).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      setInventoryInitialTab(btn.id);
                      setInventoryOpen(true);
                    }}
                    className="w-full py-0.5 sm:py-1 [@media(max-height:540px)]:py-px px-2 rounded-[1px] border border-[#6E5B43]/80 bg-[#1B1513] hover:border-[#F4D98B] hover:bg-[#2A201B] font-condensed font-bold text-[10px] sm:text-xs [@media(max-height:540px)]:text-[9.5px] uppercase tracking-[0.16em] text-[#F4D98B] cursor-pointer transition text-center leading-tight"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              {/* 3. 2x2 Quick-Use Item Grid (4 Slots) */}
              <div className="grid grid-cols-2 gap-1 sm:gap-1.5 [@media(max-height:540px)]:gap-1 shrink-0">
                {Array.from({ length: 4 }, (_, slotIdx) => {
                  const usableItems = (me?.items ?? []).filter((it) => it.quantity > 0);
                  const slotItem = usableItems[slotIdx];
                  const meta = slotItem ? resolveExpeditionItemMeta(slotItem.itemId) : null;

                  if (!slotItem || !meta) {
                    return (
                      <button
                        key={`item-empty-${slotIdx}`}
                        type="button"
                        onClick={() => {
                          setInventoryInitialTab('gear');
                          setInventoryOpen(true);
                        }}
                        title="Slot Item Kosong — klik untuk buka Tas"
                        className="w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:540px)]:w-7 [@media(max-height:540px)]:h-7 rounded-[1px] border border-[#3E3328]/80 bg-[#100D0C] hover:border-[#C9A66B]/60 flex items-center justify-center text-[8px] font-condensed uppercase text-[#6E6256] cursor-pointer transition"
                      >
                        Item
                      </button>
                    );
                  }

                  return (
                    <button
                      key={`${slotItem.itemId}-${slotIdx}`}
                      type="button"
                      disabled={state.phase !== 'battle' || !me || me.downed}
                      onClick={() => onUseInventoryItem(slotItem.itemId)}
                      title={`${meta.name} (x${slotItem.quantity}) — ${meta.description}`}
                      className="relative w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:540px)]:w-7 [@media(max-height:540px)]:h-7 rounded-[1px] border border-[#C9A66B]/85 bg-[#231914] hover:border-[#FFFDF7] hover:bg-[#32221B] flex items-center justify-center px-0.5 text-center cursor-pointer disabled:opacity-50 transition"
                    >
                      <span className="font-condensed font-bold text-[8px] sm:text-[9px] leading-tight text-[#FFFDF7] line-clamp-2 uppercase">
                        {meta.name.split(' ')[0]}
                      </span>
                      <span className="absolute -bottom-0.5 -right-0.5 px-1 rounded-[1px] bg-[#7E1E1C] border border-[#C9A66B]/70 font-mono text-[7.5px] font-bold text-[#FEF08A] leading-tight">
                        {slotItem.quantity}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT SIDE: COMPACT END-TURN STRIP + FANNED HAND OF CARDS */}
          <div className="flex-1 min-w-0 flex flex-col items-end">
            {/* Compact Action Strip above Fanned Hand (Combo badge + Akhiri Giliran) */}
            <div className="w-full flex items-center justify-between sm:justify-end gap-2 mb-0.5 sm:mb-1">
              {me?.comboColor && me.comboPoints > 0 && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border text-[9px] sm:text-[10px] font-mono ${CHAMPION_COMBO_META[me.comboColor].badgeCls}`}
                  title={CHAMPION_COMBO_META[me.comboColor].thresholdEffect}
                >
                  <Flame className="w-3 h-3" />
                  <span>
                    {CHAMPION_COMBO_META[me.comboColor].attrTag}: {me.comboPoints}
                  </span>
                </span>
              )}

              <button
                type="button"
                disabled={!me || me.downed || state.phase !== 'battle'}
                onClick={onEndTurn}
                className={`px-3.5 sm:px-5 py-1 sm:py-1.5 [@media(max-height:540px)]:py-0.5 rounded-[2px] font-condensed font-extrabold text-xs sm:text-sm [@media(max-height:540px)]:text-[11px] uppercase tracking-[0.16em] border transition cursor-pointer disabled:opacity-45 ${
                  me?.endTurnReady
                    ? 'border-[#86EFAC] bg-[#163022] text-[#86EFAC]'
                    : 'wax-seal-btn border-[#C9A66B] text-[#FFFDF7]'
                }`}
              >
                {me?.endTurnReady
                  ? `Menunggu (${endTurnReadyCount}/${livingConnected.length})`
                  : 'Akhiri Giliran'}
              </button>
            </div>

            {/* Fanned Hand Container */}
            <div className="w-full overflow-x-auto slim-scroll pt-3 sm:pt-4 pb-1 [@media(max-height:540px)]:pt-2 touch-pan-x">
              <div className="flex items-end justify-center sm:justify-end w-max min-w-full px-2 sm:px-3">
                {isSpectator ? (
                  <div className="font-quill italic text-xs sm:text-sm text-[#93C5FD]/90 px-4 py-4">
                    Mode Penonton aktif ({state.spectatorCount ?? 1} penonton).
                  </div>
                ) : !me || me.downed ? (
                  <div className="font-quill italic text-xs sm:text-sm text-[#FCA5A5]/80 px-4 py-4">
                    Champion Anda tumbang — tunggu sekutu menyelesaikan pertempuran.
                  </div>
                ) : me.hand.length === 0 ? (
                  <div className="font-quill italic text-xs sm:text-sm text-[#EFE6D5]/60 px-4 py-4">
                    Tangan kosong — tekan Akhiri Giliran.
                  </div>
                ) : (
                  me.hand.map((cardId, idx) => {
                    const def = state.cardCatalog[cardId];
                    if (!def) return null;
                    const style = CARD_STYLE[def.category];
                    const Icon = style.icon;
                    const affordable =
                      state.phase === 'battle' &&
                      !me.endTurnReady &&
                      canAffordCard(me, def);
                    const costMeta = CHAMPION_COST_META[def.costType ?? 'mana'];
                    const effCost = getEffectiveCardCost(def);
                    const comboColor = inferCardComboColor(def);
                    const comboMeta = CHAMPION_COMBO_META[comboColor];
                    const upgradeLvl = def.upgradeLevel ?? 0;
                    const isBurnable =
                      Boolean(def.burnAfterPlay) &&
                      !(def.runes ?? []).includes('eternal_rune');
                    const isSelected = selectedHandIdx === idx;
                    const isBeingDragged = dragState?.handIndex === idx;
                    const statPreview = [
                      def.damageFormula ? `DMG ${def.damageFormula}` : '',
                      def.magicDamageFormula
                        ? `${def.convertMagicToPhysical ? 'MAG→PHYS' : 'MAG'} ${def.magicDamageFormula}`
                        : '',
                      def.blockFormula ? `BLK ${def.blockFormula}` : '',
                      def.healFormula ? `HEAL ${def.healFormula}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    const handLen = me.hand.length;
                    const mid = (handLen - 1) / 2;
                    const fanDeg = isSelected
                      ? 0
                      : (idx - mid) * (handLen > 6 ? 2.1 : 3.6);
                    const fanDropY = isSelected
                      ? -14
                      : Math.abs(idx - mid) * (handLen > 6 ? 1.8 : 3.2);

                    return (
                      <button
                        key={`${cardId}_${idx}`}
                        type="button"
                        disabled={!affordable}
                        draggable={false}
                        onPointerDown={(e) => handleCardPointerDown(e, idx, def)}
                        onClick={() => handleCardClick(idx, def)}
                        style={{
                          transform: isBeingDragged
                            ? 'scale(0.95)'
                            : `translateY(${fanDropY.toFixed(1)}px) rotate(${fanDeg.toFixed(1)}deg)`,
                          zIndex: isSelected ? 40 : 10 + idx,
                        }}
                        className={`group relative -ml-2.5 sm:-ml-3.5 first:ml-0 w-[86px] h-[116px] sm:w-[120px] sm:h-[164px] [@media(max-height:540px)]:w-[84px] [@media(max-height:540px)]:h-[108px] shrink-0 rounded-[2px] border-2 bg-[#161413] flex flex-col overflow-hidden text-left transition-all duration-150 origin-bottom ${
                          isBeingDragged
                            ? 'opacity-30 border-[#F4D98B] cursor-grabbing'
                            : isSelected
                              ? 'border-[#FFFDF7] ring-2 ring-[#F4D98B] cursor-grab shadow-[0_14px_28px_rgba(0,0,0,0.95)]'
                              : `${style.border} ${affordable ? 'cursor-grab' : ''}`
                        } ${
                          affordable && !isBeingDragged
                            ? 'hover:!rotate-0 hover:!-translate-y-4 hover:!z-40 hover:scale-105 hover:shadow-[0_14px_28px_rgba(0,0,0,0.95)]'
                            : !affordable
                              ? 'opacity-45 grayscale cursor-not-allowed'
                              : ''
                        }`}
                      >
                        <div
                          className={`px-1.5 py-0.5 ${style.headerBg} flex items-center justify-between gap-1 shrink-0`}
                        >
                          <span
                            className={`px-1 py-0.5 rounded border text-[8.5px] font-mono font-bold leading-none ${costMeta.bgCls}`}
                            title={costMeta.desc}
                          >
                            {def.isXCost
                              ? `X ${costMeta.shortUnit}`
                              : `${effCost} ${costMeta.shortUnit}`}
                          </span>
                          <span className="hidden lg:inline-flex items-center gap-0.5 text-[7px] font-display uppercase tracking-wider text-[#FFFDF7]/90 truncate">
                            <Icon className="w-2.5 h-2.5 shrink-0" />
                            {style.tag}
                          </span>
                          <span
                            className={`px-1 py-0.5 rounded border text-[8px] font-mono font-bold leading-none ${comboMeta.badgeCls}`}
                            title={comboMeta.thresholdEffect}
                          >
                            {comboMeta.attrTag}+{def.comboValue ?? 1}
                          </span>
                        </div>

                        {def.artUrl && (
                          <div className="h-10 sm:h-[54px] [@media(max-height:540px)]:h-9 bg-[#0E0C0C] overflow-hidden shrink-0 border-b border-white/10">
                            <img
                              src={def.artUrl}
                              alt={def.name}
                              draggable={false}
                              style={getSkillArtImgStyle(def)}
                              className="w-full h-full object-cover pointer-events-none"
                            />
                          </div>
                        )}

                        <div className="flex-1 p-1 sm:p-1.5 flex flex-col justify-between min-h-0 gap-0.5">
                          <div className="space-y-0.5 min-h-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-gothic text-[11px] sm:text-xs text-[#FFFDF7] leading-tight truncate">
                                {def.name}
                              </span>
                              {upgradeLvl > 0 && (
                                <span className="shrink-0 px-1 rounded bg-[#2B2210] border border-[#FACC15]/50 text-[8px] font-mono font-bold text-[#FDE047]">
                                  +{upgradeLvl}
                                </span>
                              )}
                            </div>
                            {(def.isPowerCard ||
                              isBurnable ||
                              (def.runes?.length ?? 0) > 0 ||
                              def.pierceFrontRow) && (
                              <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[7px] font-display uppercase tracking-wider leading-none">
                                {def.isPowerCard && (
                                  <span className="text-[#FACC15]">★ ULT</span>
                                )}
                                {isBurnable && (
                                  <span className="px-0.5 rounded bg-[#3B1018] text-[#FDA4AF] font-mono">
                                    BURN
                                  </span>
                                )}
                                {(def.runes ?? []).slice(0, 2).map((rid, rIdx) => {
                                  const rm = resolveRuneMeta(rid);
                                  return (
                                    <span
                                      key={`${rid}_${rIdx}`}
                                      className="px-0.5 rounded bg-[#14121D] border border-white/15 font-mono"
                                      style={{ color: rm.color }}
                                    >
                                      {rm.shortTag}
                                    </span>
                                  );
                                })}
                                {def.pierceFrontRow && (
                                  <span className="text-[#93C5FD]">Tembus</span>
                                )}
                              </div>
                            )}
                            <p className="hidden sm:line-clamp-2 [@media(max-height:540px)]:hidden text-[8px] text-[#EFE6D5]/75 leading-tight">
                              {def.description}
                            </p>
                          </div>

                          {statPreview && (
                            <div className="shrink-0 pt-0.5 border-t border-white/10 text-[8px] font-mono text-[#C9A66B] truncate">
                              {statPreview}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </footer>
        </>
      )}

      {/* DEDICATED TAS / RUNE / DECK MODAL (SEPARATE PER BUTTON, NO COMBINED TABS) */}
      {inventoryOpen && me && (
        <ExpeditionInventoryModal
          state={state}
          me={me}
          initialTab={inventoryInitialTab}
          lockedTab={inventoryInitialTab}
          onClose={() => setInventoryOpen(false)}
          onUseItem={onUseInventoryItem}
          onSocketInventoryRune={onSocketInventoryRune}
          onFuseRunes={onFuseRunes}
          onCombineRunes={onCombineRunes}
          onEquipGear={onEquipGear}
          onUnequipGear={onUnequipGear}
          onSellGear={onSellGear}
          onSellItem={onSellItem}
          onSellRune={onSellRune}
          onShareGear={onShareGear}
          onUnsocketRune={onRuneForgeUnsocket}
        />
      )}

      {logOpen && (
        <div className="fixed right-3 top-14 z-40 w-80 max-w-[92vw] max-h-[60vh] grimoire-dialog flex flex-col">
          <div className="grimoire-dialog-header px-3 py-2 flex items-center justify-between">
            <span className="font-display text-xs uppercase tracking-wider text-[#FFFDF7]">
              Battle Chronicle
            </span>
            <button
              type="button"
              onClick={() => setLogOpen(false)}
              className="text-[#EFE6D5] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto slim-scroll p-3 space-y-1.5 text-xs">
            {state.combatLog
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className={`p-2 rounded-sm border text-[11px] ${
                    entry.kind === 'enemy'
                      ? 'border-[#7E2422]/60 bg-[#241314] text-[#FECACA]'
                      : entry.kind === 'wave'
                        ? 'border-[#C9A66B]/60 bg-[#292014] text-[#F4D98B]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/85'
                  }`}
                >
                  <span className="font-mono text-[9px] text-[#C9A66B] mr-1.5">
                    [W{entry.wave}·R{entry.round}]
                  </span>
                  {entry.text}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* DRAW / DISCARD PILE MODAL */}
      {pileModal && me && (
        <div
          className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4"
          onClick={() => setPileModal(null)}
        >
          <div
            className="grimoire-dialog w-full max-w-2xl max-h-[75vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grimoire-dialog-header px-4 py-3 flex items-center justify-between">
              <span className="font-display text-sm uppercase tracking-wider text-[#FFFDF7]">
                {pileModal === 'draw'
                  ? `Draw Pile (${me.drawPile.length})`
                  : `Discard Pile (${me.discardPile.length})`}
              </span>
              <button
                type="button"
                onClick={() => setPileModal(null)}
                className="text-[#EFE6D5] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto slim-scroll p-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(pileModal === 'draw' ? me.drawPile : me.discardPile).map((cid, idx) => {
                  const c = state.cardCatalog[cid];
                  if (!c) return null;
                  return (
                    <div
                      key={`${cid}_${idx}`}
                      className="rounded-sm border border-[#A6834B]/50 bg-[#161312] p-2.5 flex items-start gap-2"
                    >
                      {c.artUrl && (
                        <div className="w-12 h-14 rounded-sm overflow-hidden border border-[#C9A66B]/40 bg-[#0D0B0B] shrink-0">
                          <img
                            src={c.artUrl}
                            alt={c.name}
                            style={getSkillArtImgStyle(c)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-gothic text-sm text-[#FFFDF7] truncate">
                            {c.name}
                          </span>
                          <span className="text-[10px] font-mono text-[#F4D98B] shrink-0">
                            {c.isXCost
                              ? `X ${CHAMPION_COST_META[c.costType ?? 'mana'].shortUnit}`
                              : `${getEffectiveCardCost(c)} ${CHAMPION_COST_META[c.costType ?? 'mana'].shortUnit}`}
                          </span>
                        </div>
                        <div className="text-[9px] font-display uppercase text-[#C9A66B]">
                          {c.category}
                        </div>
                        <p className="text-[10px] text-[#EFE6D5]/75 line-clamp-2">
                          {c.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {!dissolveSnapshot && (state.phase === 'victory' || state.phase === 'defeat') && (
        <div className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-4">
          <div className="grimoire-dialog w-full max-w-lg p-6 text-center space-y-4">
            {state.phase === 'victory' ? (
              <Trophy className="w-12 h-12 text-[#F4D98B] mx-auto" />
            ) : (
              <Skull className="w-12 h-12 text-[#F43F5E] mx-auto" />
            )}
            <div className="space-y-1">
              <h2 className="font-gothic text-3xl text-[#FFFDF7]">
                {state.phase === 'victory' ? 'Expedition Complete!' : 'Party Fallen'}
              </h2>
              <p className="font-quill italic text-sm text-[#EFE6D5]/80">
                {state.phase === 'victory'
                  ? `All ${state.totalWaves} stages in "${state.encounterName}" have been conquered.`
                  : `Party fell on Stage ${state.waveIndex + 1} · Round ${state.round}.`}
              </p>
            </div>
            {state.expedition?.lastStageStats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-[#141110] border border-[#C9A66B]/35 rounded-sm p-2.5">
                <div>
                  <div className="text-[9px] font-display uppercase text-[#C9A66B]">Total DMG</div>
                  <div className="font-mono text-sm font-bold text-[#F4D98B]">
                    {state.expedition.lastStageStats.totalDamageDealt.toLocaleString('id-ID')}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-display uppercase text-[#C9A66B]">Hit Tertinggi</div>
                  <div className="font-mono text-sm font-bold text-[#FCA5A5]">
                    {state.expedition.lastStageStats.highestHit.toLocaleString('id-ID')}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-display uppercase text-[#C9A66B]">Ronde</div>
                  <div className="font-mono text-sm font-bold text-[#FFFDF7]">
                    {state.expedition.lastStageStats.roundsTaken}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-display uppercase text-[#C9A66B]">Gold Akhir</div>
                  <div className="font-mono text-sm font-bold text-[#FDE047]">
                    {me?.gold ?? 0}
                  </div>
                </div>
              </div>
            )}
            <FiligreeDivider />
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {isSpectator && (
            <span className="px-2 py-1 rounded-sm border border-[#60A5FA]/70 bg-[#132230] text-[10px] font-display uppercase tracking-wider text-[#DBEAFE] flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              Mode Penonton
            </span>
          )}
          {timerRemainingSec !== null && (
            <span className="px-2 py-1 rounded-sm border border-[#F59E0B]/70 bg-[#2A1D0D] text-[10px] font-mono font-bold text-[#FDE047] flex items-center gap-1">
              <Timer className="w-3.5 h-3.5" />
              {timerRemainingSec}s
            </span>
          )}
          {state.expedition?.checkpointStage && !state.expedition?.checkpointUsed && (
            <span
              className="px-1.5 sm:px-2 py-1 rounded-sm border border-[#E879F9]/75 bg-[#24132C] text-[9px] sm:text-[10px] font-mono font-bold text-[#F5D0FE] flex items-center gap-1"
              title="Reincarnation Stone Checkpoint active — party gets 1 extra chance if defeated"
            >
              <span>✦</span>
              <span className="hidden sm:inline">CP</span>
              <span>S{state.expedition.checkpointStage}</span>
            </span>
          )}
          {isHost && onKickPlayer && players.length > 1 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setKickMenuOpen((o) => !o)}
                className="px-2 py-1.5 rounded-sm border border-[#7E2422]/70 bg-[#221213] hover:border-[#F43F5E] text-[10px] font-display uppercase tracking-wider text-[#FCA5A5] flex items-center gap-1 cursor-pointer"
                title="Keluarkan pemain AFK"
              >
                <UserX className="w-3.5 h-3.5" />
              </button>
              {kickMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 z-50 rounded-sm border border-[#7E2422] bg-[#141110]/95 shadow-2xl p-1.5 space-y-1">
                  <div className="text-[9px] font-display uppercase px-2 py-0.5 text-[#FCA5A5]">
                    Keluarkan Pemain AFK
                  </div>
                  {players
                    .filter((p) => p.seatId !== state.hostSeatId)
                    .map((p) => (
                      <button
                        key={p.seatId}
                        type="button"
                        onClick={() => {
                          onKickPlayer(p.seatId);
                          setKickMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1 rounded-sm text-[11px] text-[#EFE6D5] hover:bg-[#3A1718] flex items-center justify-between cursor-pointer"
                      >
                        <span className="truncate">{p.playerName}</span>
                        {!p.connected && (
                          <span className="text-[9px] text-[#F59E0B]">OFF</span>
                        )}
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}
          {isHost && (
                <>
                  <button
                    type="button"
                    onClick={onRestartBattle}
                    className="wax-seal-btn px-4 py-2 rounded-sm font-display text-xs uppercase tracking-wider text-[#FFFDF7] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Ulangi Raid
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToLobby}
                    className="px-4 py-2 rounded-sm border border-[#C9A66B] bg-[#1F1817] hover:bg-[#2C211E] font-display text-xs uppercase tracking-wider text-[#F4D98B] cursor-pointer"
                  >
                    Kembali ke Lobi
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-2 rounded-sm border border-[#551414] bg-[#241213] hover:bg-[#3A1718] font-display text-xs uppercase tracking-wider text-[#FCA5A5] cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNIFIED BATTLE SETTINGS MODAL (GFX, FPS, ORIENTATION, LOG, KELUAR — NO CHAT/LOBI) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[72] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="grimoire-dialog w-full max-w-xs p-4 space-y-3 border-[#C9A66B]/80"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#C9A66B]/30 pb-2">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#C9A66B]" />
                <span className="font-condensed font-extrabold text-lg uppercase tracking-[0.12em] text-[#FFFDF7]">
                  Setting Pertarungan
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="text-[#EFE6D5]/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const order = ['low', 'medium', 'full'] as const;
                  const next =
                    order[(order.indexOf(settings.graphicsQuality) + 1) % order.length];
                  updateSettings({ graphicsQuality: next });
                }}
                className="px-2 py-2 rounded-[2px] border border-[#C9A66B]/65 bg-[#1D1614] hover:border-[#F4D98B] text-[10.5px] font-condensed font-bold uppercase tracking-wider text-[#FEF08A] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {settings.graphicsQuality === 'full'
                  ? 'GFX: HIGH'
                  : settings.graphicsQuality === 'medium'
                    ? 'GFX: MED'
                    : 'GFX: LOW'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const caps = [24, 30, 45, 60] as const;
                  const nextCap =
                    caps[(caps.indexOf(settings.fpsCap) + 1) % caps.length];
                  updateSettings({ fpsCap: nextCap });
                }}
                className="px-2 py-2 rounded-[2px] border border-[#A6834B]/60 bg-[#1B1615] hover:border-[#F4D98B] text-[10.5px] font-condensed font-bold uppercase tracking-wider text-[#F4D98B] flex items-center justify-center gap-1 cursor-pointer"
              >
                FPS: {settings.fpsCap}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setLogOpen(true);
                }}
                className="px-2 py-2 rounded-[2px] border border-[#A6834B]/60 bg-[#1B1615] hover:border-[#F4D98B] text-[10.5px] font-condensed font-bold uppercase tracking-wider text-[#EFE6D5] flex items-center justify-center gap-1 cursor-pointer"
              >
                <ScrollText className="w-3.5 h-3.5 text-[#C9A66B]" />
                Log ({state.combatLog.length})
              </button>
              <div className="flex items-center justify-center">
                <ScreenOrientationControl />
              </div>
            </div>

            {isHost && onKickPlayer && players.length > 1 && (
              <div className="space-y-1 pt-2 border-t border-white/10">
                <div className="text-[9.5px] font-condensed font-bold uppercase tracking-wider text-[#FCA5A5]">
                  Keluarkan Pemain AFK
                </div>
                <div className="space-y-1">
                  {players
                    .filter((p) => p.seatId !== state.hostSeatId)
                    .map((p) => (
                      <button
                        key={p.seatId}
                        type="button"
                        onClick={() => {
                          onKickPlayer(p.seatId);
                          setMobileMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1 rounded-[2px] border border-[#7E2422]/60 bg-[#221213] hover:bg-[#3A1718] text-[11px] text-[#EFE6D5] flex items-center justify-between cursor-pointer"
                      >
                        <span className="truncate">{p.playerName}</span>
                        <span className="text-[9px] text-[#FCA5A5]">Kick</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setExitModalOpen(true);
                }}
                className="w-full py-2 rounded-[2px] border border-[#7E2422] bg-[#2C1314] hover:bg-[#42181A] font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#FCA5A5] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Keluar Ekspedisi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXIT CONFIRMATION MODAL (Mode Wilayah Reconnect Pattern) */}
      {exitModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4">
          <div className="grimoire-dialog w-full max-w-sm border-[#A6834B] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#C9A66B]/25 pb-2">
              <span className="font-gothic text-2xl text-[#FFFDF7]">
                Leave Expedition?
              </span>
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="text-[#D9D9D9] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-quill italic text-sm text-[#EFE6D5]/80 leading-relaxed">
              Pilih keluar sementara jika ingin menyambung ulang nanti (180 detik), atau keluar permanen untuk mengakhiri partisipasi Anda di ekspedisi ini.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              {onSaveAndExitSolo && players.length === 1 && !isSpectator && state.phase !== 'victory' && state.phase !== 'defeat' && (
                <button
                  type="button"
                  onClick={() => {
                    setExitModalOpen(false);
                    onSaveAndExitSolo();
                  }}
                  className="w-full rounded-[2px] bg-[#132C1E] hover:bg-[#193B28] border border-[#4ADE80]/75 px-3 py-2 text-xs font-display uppercase tracking-wider text-[#86EFAC] cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan &amp; Lanjutkan Nanti (Solo)
                </button>
              )}
              {onTempLeaveRoom && (
                <button
                  type="button"
                  onClick={() => {
                    setExitModalOpen(false);
                    onTempLeaveRoom();
                  }}
                  className="w-full rounded-[2px] bg-[#211A14] hover:bg-[#2F241A] border border-[#C9A66B] px-3 py-2 text-xs font-display uppercase tracking-wider text-[#F4D98B] cursor-pointer"
                >
                  Keluar Sementara (Bisa Masuk Lagi)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setExitModalOpen(false);
                  onLeaveRoom();
                }}
                className="w-full rounded-[2px] bg-[#7E2422] hover:bg-[#551414] border border-[#C9A66B]/40 px-3 py-2 text-xs font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
              >
                Keluar Permanen (Menyerah)
              </button>
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="w-full rounded-[2px] border border-[#3C3C3C] bg-[#181515] px-3 py-1.5 text-xs font-display uppercase tracking-wider text-[#D9D9D9] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNIT INSPECT MODAL (MOBA Stats, Teammate/Enemy Build, Intent Pattern & Status Tooltips) */}
      {inspectTarget && (() => {
        const isHero = inspectTarget.side === 'hero';
        const heroUnit = isHero ? inspectTarget.unit : null;
        const enemyUnit = !isHero ? inspectTarget.unit : null;
        const gearIds = inspectTarget.unit.equippedGearIds ?? [];
        const gearTotals = computePlayerGearTotals(gearIds);
        const effMres =
          inspectTarget.unit.magicResist ?? Math.round(inspectTarget.unit.armor * 0.7);
        const effAntiHeal = gearTotals.stats.grievousWoundsPct;

        const statCells: { label: string; value: string; color: string }[] = heroUnit
          ? [
              { label: 'HP', value: `${heroUnit.hp.toLocaleString('id-ID')}/${heroUnit.maxHp.toLocaleString('id-ID')}`, color: '#86EFAC' },
              { label: 'Block', value: heroUnit.block.toLocaleString('id-ID'), color: '#7DD3FC' },
              { label: 'ATK', value: heroUnit.physicalAttack.toLocaleString('id-ID'), color: '#FCA5A5' },
              { label: 'MAG', value: heroUnit.magicPower.toLocaleString('id-ID'), color: '#C4B5FD' },
              { label: 'Armor', value: heroUnit.armor.toLocaleString('id-ID'), color: '#93C5FD' },
              { label: 'M.Resist', value: effMres.toLocaleString('id-ID'), color: '#A5B4FC' },
              { label: 'Crit Rate', value: `${heroUnit.critChancePct}%`, color: '#FDE047' },
              { label: 'Crit DMG', value: `${Math.round(heroUnit.critMultiplier * 100) + gearTotals.stats.critDamagePct}%`, color: '#FDBA74' },
              { label: 'Lifesteal', value: `${heroUnit.lifestealPct}%`, color: '#FB7185' },
              { label: 'Spell Vamp', value: `${gearTotals.stats.spellVampPct}%`, color: '#E879F9' },
              { label: 'Armor Pen', value: `${gearTotals.stats.armorPenPct}%`, color: '#F87171' },
              { label: 'Magic Pen', value: `${gearTotals.stats.magicPenPct}%`, color: '#818CF8' },
              { label: 'DMG Reduct', value: `${gearTotals.stats.damageReductionPct}%`, color: '#60A5FA' },
              { label: 'Anti-LS', value: `${effAntiHeal}%`, color: '#F43F5E' },
              { label: 'Thorns', value: `${gearTotals.stats.thornsPct}%`, color: '#FBBF24' },
              { label: 'Energy', value: `${heroUnit.energy}/${heroUnit.maxEnergy}`, color: '#F4D98B' },
            ]
          : [
              { label: 'HP', value: `${enemyUnit!.hp.toLocaleString('id-ID')}/${enemyUnit!.maxHp.toLocaleString('id-ID')}`, color: '#FCA5A5' },
              { label: 'Block', value: enemyUnit!.block.toLocaleString('id-ID'), color: '#7DD3FC' },
              { label: 'ATK Buff', value: `+${enemyUnit!.damageBuffPct ?? 0}%`, color: '#FBBF24' },
              { label: 'Armor', value: enemyUnit!.armor.toLocaleString('id-ID'), color: '#93C5FD' },
              { label: 'M.Resist', value: effMres.toLocaleString('id-ID'), color: '#A5B4FC' },
              { label: 'DMG Reduct', value: `${gearTotals.stats.damageReductionPct}%`, color: '#60A5FA' },
              { label: 'Anti-LS', value: `${effAntiHeal}%`, color: '#F43F5E' },
              { label: 'Thorns', value: `${gearTotals.stats.thornsPct}%`, color: '#FDBA74' },
            ];

        return (
          <div
            className="fixed inset-0 z-[65] bg-black/85 flex items-center justify-center p-3 sm:p-4"
            onClick={() => setInspectTarget(null)}
          >
            <div
              className="w-full max-w-lg rounded-xl border border-[#C9A66B]/80 bg-[#141110] p-4 space-y-3 shadow-2xl max-h-[88dvh] overflow-y-auto slim-scroll"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {inspectTarget.unit.artUrl && (
                    <img
                      src={inspectTarget.unit.artUrl}
                      alt={enemyUnit ? enemyUnit.name : heroUnit!.championName}
                      className="w-12 h-14 rounded-sm object-cover object-top border border-[#C9A66B]/60 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B]">
                      {enemyUnit
                        ? enemyUnit.isBoss
                          ? `Boss · Phase ${enemyUnit.bossPhase ?? 1}/${enemyUnit.maxBossPhases ?? 2}`
                          : enemyUnit.rarity
                            ? `Enemy · ${enemyUnit.rarity.toUpperCase()}`
                            : 'Enemy'
                        : `${CHAMPION_ROLE_META[heroUnit!.role]?.label ?? heroUnit!.role}${
                            heroUnit!.subRole && heroUnit!.subRole !== heroUnit!.role
                              ? ` / ${CHAMPION_ROLE_META[heroUnit!.subRole]?.label ?? heroUnit!.subRole}`
                              : ''
                          } · ${heroUnit!.playerName}`}
                    </div>
                    <div className="font-gothic text-lg text-[#FFFDF7] truncate">
                      {enemyUnit ? enemyUnit.name : heroUnit!.championName}
                    </div>
                    <div className="text-[10px] font-mono text-[#EFE6D5]/75">
                      Row: {inspectTarget.unit.row === 'front' ? 'Frontline' : 'Backline'}
                      {heroUnit ? ` · ESS ${heroUnit.essence ?? 0} · Gold ${heroUnit.gold ?? 0}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectTarget(null)}
                  className="text-[#EFE6D5]/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* MOBA Stats Grid */}
              <div className="space-y-1">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B]">
                  Combat Stats (MOBA Profile)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {statCells.map((sc) => (
                    <div
                      key={sc.label}
                      className="rounded-sm border border-[#3C332B] bg-[#181514] px-2 py-1 flex items-center justify-between gap-1 text-[10px]"
                    >
                      <span className="text-[#EFE6D5]/65 uppercase font-display text-[8.5px]">
                        {sc.label}
                      </span>
                      <span className="font-mono font-bold" style={{ color: sc.color }}>
                        {sc.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {heroUnit && (
                <div className="rounded-sm border border-[#C9A66B]/35 bg-[#1B1614] p-2.5 text-xs space-y-1">
                  <div className="text-[9.5px] font-display uppercase text-[#F4D98B]">
                    Role Passive: {CHAMPION_ROLE_INNATE_PASSIVE[heroUnit.role].title}
                  </div>
                  <p className="text-[11px] text-[#EFE6D5]/85">
                    {CHAMPION_ROLE_INNATE_PASSIVE[heroUnit.role].summary}
                  </p>
                  {heroUnit.passiveName && (
                    <p className="text-[10px] text-[#C9A66B] italic pt-1 border-t border-white/10">
                      {heroUnit.passiveName}: {heroUnit.passiveDesc}
                    </p>
                  )}
                </div>
              )}

              {/* Equipped Items (Both Heroes/Teammates and Enemies) */}
              <div className="space-y-1">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#FACC15]">
                  Equipped Build ({gearIds.length}/6)
                </div>
                {gearIds.length === 0 ? (
                  <div className="rounded-sm border border-[#3C332B] bg-[#161312] px-2.5 py-2 text-[10.5px] text-[#EFE6D5]/55 italic">
                    No items equipped yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {gearIds.map((gid, i) => {
                      const eq = resolveEquipmentItem(gid);
                      const statList = formatEquipmentStatsSummary(eq.stats);
                      return (
                        <div
                          key={`${gid}_${i}`}
                          style={{ borderColor: `${eq.color}66` }}
                          className="rounded-sm border bg-[#161312] px-2 py-1.5 text-[10px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <EquipmentIcon item={eq} className="w-6 h-6 rounded-[2px] shrink-0" />
                              <span style={{ color: eq.color }} className="font-bold truncate">
                                {eq.name}
                              </span>
                            </div>
                            <span className="text-[8px] font-mono uppercase px-1 rounded bg-white/10 text-[#EFE6D5]/80 shrink-0">
                              {eq.shortTag}
                            </span>
                          </div>
                          {statList.length > 0 && (
                            <div className="text-[9px] font-mono text-[#EFE6D5]/75">
                              {statList.join(' · ')}
                            </div>
                          )}
                          {eq.uniquePassive && (
                            <div className="text-[9px] text-[#FDE68A]/85 leading-snug">
                              {eq.uniquePassive.name}: {eq.uniquePassive.description}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {enemyUnit && (
                <div className="space-y-1.5">
                  {enemyUnit.chargingSkill && (
                    <div className="rounded-sm border border-[#FACC15] bg-[#3B1218] p-2 text-[11px] text-[#FEF08A]">
                      <strong>⚡ CHARGING:</strong> {enemyUnit.chargingSkill.name} ({enemyUnit.chargingSkill.damage.toLocaleString('id-ID')} DMG, pierces {Math.round(enemyUnit.chargingSkill.pierceShieldPct * 100)}% shield). Apply <strong>Stun / Silence</strong> or break <strong>Block</strong> to Interrupt!
                    </div>
                  )}
                  <div className="text-[10px] font-display uppercase tracking-wider text-[#FCA5A5]">
                    Intent Pattern ({enemyUnit.intentPattern.length})
                  </div>
                  <div className="space-y-1">
                    {enemyUnit.intentPattern.map((pat, i) => (
                      <div
                        key={`${pat.label}_${i}`}
                        className={`rounded-sm border px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${
                          i === enemyUnit.intentIndex
                            ? 'border-[#F4D98B] bg-[#291C16] text-[#FFFDF7]'
                            : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/75'
                        }`}
                      >
                        <span className="truncate">
                          {i === enemyUnit.intentIndex ? '▶ ' : ''}
                          {pat.label} ({pat.kind})
                        </span>
                        <span className="font-mono text-[10px] text-[#F4D98B] shrink-0">
                          {pat.value.toLocaleString('id-ID')}
                          {(pat.pierceShieldPct ?? 0) > 0
                            ? ` · Pierce ${Math.round((pat.pierceShieldPct ?? 0) * 100)}%`
                            : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {inspectTarget.unit.statuses.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-display uppercase tracking-wider text-[#93C5FD]">
                    Active Statuses ({inspectTarget.unit.statuses.length})
                  </div>
                  {inspectTarget.unit.statuses.map((st) => {
                    const meta = CHAMPION_STATUS_DESCRIPTIONS[st.kind];
                    return (
                      <div
                        key={st.kind}
                        className="rounded-sm border border-[#3C332B] bg-[#181514] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-bold text-[#F4D98B]">
                          {meta?.label ?? st.kind} ({st.duration}t):
                        </span>{' '}
                        <span className="text-[#EFE6D5]/80">{meta?.desc}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* REINCARNATION STONE DISSOLVE & DARKENED REVIVE POPUP */}
      {reincarnationOverlay && (
        <div
          className={`fixed inset-0 z-[75] flex items-center justify-center p-4 transition-all duration-500 cursor-pointer ${
            reincarnationOverlay.phase === 'dissolving'
              ? 'bg-black/80'
              : 'bg-black/92'
          }`}
          onClick={() => {
            if (reincarnationOverlay.phase === 'dissolving') {
              if (reincarnationTimerRef.current !== null) {
                window.clearTimeout(reincarnationTimerRef.current);
                reincarnationTimerRef.current = null;
              }
              setReincarnationOverlay((prev) =>
                prev ? { ...prev, phase: 'popup' } : null
              );
            } else {
              setReincarnationOverlay(null);
            }
          }}
        >
          {reincarnationOverlay.phase === 'dissolving' ? (
            <div className="text-center space-y-2 animate-pulse">
              <div className="text-[10px] font-display uppercase tracking-[0.28em] text-[#F4D98B]">
                Reincarnation Stone
              </div>
              <div className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7]">
                Jiwa Party Melebur dalam Cahaya...
              </div>
            </div>
          ) : (
            <div
              className="grimoire-dialog w-full max-w-md p-5 sm:p-6 border-[#C9A66B] text-center space-y-3.5 shadow-[0_0_50px_rgba(201,166,107,0.28)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-11 h-11 mx-auto rounded-full border-2 border-[#C9A66B] bg-gradient-to-b from-[#3A1618] to-[#1A0D0E] flex items-center justify-center shadow-[0_0_24px_rgba(201,166,107,0.35)]">
                <CrimsonStar className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-display uppercase tracking-[0.25em] text-[#C9A66B]">
                  Batu Reinkarnasi
                </div>
                <h2 className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7]">
                  Party Dihidupkan Kembali
                </h2>
                <p className="font-quill italic text-sm text-[#EFE6D5]/85">
                  Seluruh Champion bangkit dengan 85% HP di{' '}
                  <strong className="text-[#F4D98B]">
                    Checkpoint Stage {reincarnationOverlay.stage}
                  </strong>
                  .
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm border border-[#C9A66B]/55 bg-[#1B1513] text-xs font-mono text-[#F4D98B]">
                Sisa Reinkarnasi: <strong className="text-[#FFFDF7]">{reincarnationOverlay.remaining}</strong>
              </div>
              <button
                type="button"
                onClick={() => setReincarnationOverlay(null)}
                className="w-full py-2 rounded-sm wax-seal-btn font-display text-xs uppercase tracking-[0.2em] text-[#FFFDF7] cursor-pointer"
              >
                Lanjutkan Ekspedisi
              </button>
            </div>
          )}
        </div>
      )}

      {/* ANCIENT GODS COMBAT VFX OVERLAY (SERVER AUTHORITATIVE EVENTS) */}
      <ChampionsActiveVfxOverlay
        activeEvents={state.phase === 'battle' ? activeVfx : []}
        getUnitCenter={getUnitCenter}
        graphicsQuality={settings.graphicsQuality}
        clearKey={vfxClearKey}
      />

      {/* DIRECTIONAL DRAG-TO-CAST ARROW & FLOATING CARD PREVIEW */}
      {dragState && dragResolution && (
        <>
          <div
            style={{
              left: dragState.origin.x,
              top: Math.min(dragState.origin.y - 34, dragState.pointer.y + 40),
            }}
            className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-1/2 w-28 h-36 rounded-sm border-2 border-[#F4D98B] bg-[#161413]/95 shadow-[0_14px_30px_rgba(0,0,0,0.9)] overflow-hidden rotate-[-3deg]"
          >
            {dragState.card.artUrl && (
              <img
                src={dragState.card.artUrl}
                alt={dragState.card.name}
                style={getSkillArtImgStyle(dragState.card)}
                className="w-full h-20 object-cover border-b border-[#C9A66B]/40"
              />
            )}
            <div className="p-1.5 text-center space-y-0.5">
              {dragState.card.isPowerCard && (
                <div className="text-[7px] font-display uppercase text-[#FACC15]">
                  ★ ULTIMATE
                </div>
              )}
              <div className="font-gothic text-xs text-[#FFFDF7] truncate">
                {dragState.card.name}
              </div>
              <div className="text-[9px] font-mono text-[#F4D98B]">
                {dragState.card.isXCost
                  ? `X ${CHAMPION_COST_META[dragState.card.costType ?? 'mana'].shortUnit}`
                  : `${getEffectiveCardCost(dragState.card)} ${CHAMPION_COST_META[dragState.card.costType ?? 'mana'].shortUnit}`}
              </div>
            </div>
          </div>

          <ChampionsDragArrowOverlay
            origin={{
              x: dragState.origin.x,
              y: Math.min(dragState.origin.y - 34, dragState.pointer.y + 20),
            }}
            pointer={dragState.pointer}
            card={dragState.card}
            resolvedTargetPoints={dragResolution.targetPoints}
            isSelfOrAlly={dragResolution.isSelfOrAlly}
            isValidDrop={dragResolution.valid}
            dropHint={dragResolution.dropHint}
          />
        </>
      )}
    </div>
  );
}
