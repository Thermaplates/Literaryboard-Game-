import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Copy,
  Crown,
  Eye,
  Flame,
  Link2,
  Lock,
  LogIn,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  CHAMPION_ROLES,
  CHAMPION_ROLE_META,
  ELEMENT_META,
  RARITY_META,
  type ChampionEncounter,
  type ChampionRarity,
  type ChampionRole,
  type ChampionRoomState,
  type ChampionSkillCard,
  type ChampionsSoloSaveSnapshot,
  type PixelSpriteAsset,
  type PublicChampionRoomListing,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider } from '../components/GothicOrnaments';
import { GothicAssetButton } from '../components/GothicAssetButton';
import { ScreenOrientationControl } from '../components/ScreenOrientationControl';
import { ChampionsVaultModal } from './ChampionsVaultModal';
import { ChampionsHistoryModal } from './ChampionsHistoryModal';
import { ChampionSelectScreen } from './ChampionSelectScreen';
import { ChampionsPartyScreen } from './ChampionsPartyScreen';
import type { ChampionsProfile } from './championsProfile';
import { getSkillArtImgStyle } from './skillArtStyle';
import { SkillDescriptionRich } from './SkillDescriptionRich';

interface ChampionsLobbyProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  initialRoomCode?: string;
  roster: ResolvedChampion[];
  encounters: ChampionEncounter[];
  pixelSprites?: PixelSpriteAsset[];
  openRooms: PublicChampionRoomListing[];
  roomsLoading: boolean;
  roomState: ChampionRoomState | null;
  busy: boolean;
  error: string | null;
  savedSession?: { token: string; roomCode: string } | null;
  onRejoinSaved?: () => void;
  onDismissSavedSession?: () => void;
  profile?: ChampionsProfile;
  soloSave?: ChampionsSoloSaveSnapshot | null;
  onResumeSoloSave?: () => void;
  onDeleteSoloSave?: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (encounterId: string, roomPassword?: string) => void;
  onJoinRoom: (roomCode: string, roomPassword?: string, spectate?: boolean) => void;
  onLeaveRoom: () => void;
  onBackToHome: () => void;
  onSelectChampion: (cardId: string) => void;
  onSetRow: (row: 'front' | 'back') => void;
  onSetEncounter: (encounterId: string) => void;
  onSetAscension?: (level: number) => void;
  onSetTurnTimer?: (seconds: number) => void;
  onToggleReady: () => void;
  onStartBattle: () => void;
  onKickPlayer: (seatId: string) => void;
}

const RARITY_BORDER: Record<ChampionRarity, string> = {
  mythic: 'border-[#F43F5E]',
  legendary: 'border-[#FACC15]',
  epic: 'border-[#C084FC]',
};

const DIFFICULTY_BADGE: Record<ChampionEncounter['difficulty'], string> = {
  normal: 'text-[#86EFAC] border-[#86EFAC]/50 bg-[#16291D]',
  hard: 'text-[#FACC15] border-[#FACC15]/50 bg-[#2D2212]',
  nightmare: 'text-[#FCA5A5] border-[#F43F5E]/60 bg-[#2B1215]',
};

export function ChampionsLobby({
  playerName,
  onChangePlayerName,
  initialRoomCode,
  roster,
  encounters,
  pixelSprites = [],
  openRooms,
  roomsLoading,
  roomState,
  busy,
  error,
  savedSession,
  onRejoinSaved,
  onDismissSavedSession,
  profile,
  soloSave,
  onResumeSoloSave,
  onDeleteSoloSave,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onBackToHome,
  onSelectChampion,
  onSetRow,
  onSetEncounter,
  onSetAscension,
  onSetTurnTimer,
  onToggleReady,
  onStartBattle,
  onKickPlayer,
}: ChampionsLobbyProps) {
  const [selectedHubEncounterId, setSelectedHubEncounterId] = useState<string>(
    () => encounters[0]?.id ?? ''
  );
  const [hubTab, setHubTab] = useState<'faction' | 'raid_boss'>(() =>
    encounters.some((e) => e.category !== 'raid_boss') ? 'faction' : 'raid_boss'
  );
  const [joinModalOpen, setJoinModalOpen] = useState<boolean>(() =>
    Boolean((initialRoomCode ?? '').trim())
  );
  const [joinCodeInput, setJoinCodeInput] = useState(
    () => (initialRoomCode ?? '').trim().toUpperCase()
  );
  const [createPassword, setCreatePassword] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<'all' | ChampionRarity>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | ChampionRole>('all');
  const [rowFilter, setRowFilter] = useState<'all' | 'front' | 'back'>('all');
  const [factionFilter, setFactionFilter] = useState<string>('all');
  const [vaultOpen, setVaultOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mobileLobbyTab, setMobileLobbyTab] = useState<'champions' | 'party'>('party');
  // In-room flow: Join/Create Room -> Pick Champion -> Room Party
  const [inRoomStage, setInRoomStage] = useState<'pick' | 'party'>('pick');
  const [hasEnteredParty, setHasEnteredParty] = useState(false);
  const prevRoomCodeRef = useRef<string | null>(null);

  useEffect(() => {
    const code = roomState?.roomCode ?? null;
    if (code !== prevRoomCodeRef.current) {
      prevRoomCodeRef.current = code;
      if (code) {
        setInRoomStage('pick');
        setHasEnteredParty(false);
      }
    }
  }, [roomState?.roomCode]);

  const factions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of roster) {
      map.set(c.factionId, c.factionName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [roster]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((c) => {
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      if (roleFilter !== 'all' && c.role !== roleFilter) return false;
      if (rowFilter !== 'all' && c.preferredRow !== rowFilter) return false;
      if (factionFilter !== 'all' && c.factionId !== factionFilter) return false;
      if (q) {
        const match =
          c.name.toLowerCase().includes(q) ||
          c.factionName.toLowerCase().includes(q) ||
          c.element.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [roster, search, rarityFilter, roleFilter, rowFilter, factionFilter]);

  const factionEncounters = useMemo(() => {
    const allFactions = encounters.filter((enc) => enc.category !== 'raid_boss');
    const withLogo = allFactions.filter((enc) => Boolean(enc.emblemUrl?.trim()));
    return withLogo.length > 0 ? withLogo : allFactions;
  }, [encounters]);

  const bossEncounters = useMemo(() => {
    const allBosses = encounters.filter((enc) => enc.category === 'raid_boss');
    const withLogo = allBosses.filter(
      (enc) => Boolean(enc.emblemUrl?.trim() || enc.finalBossTemplate?.artUrl?.trim())
    );
    return withLogo.length > 0 ? withLogo : allBosses;
  }, [encounters]);

  const wheelEncounters = useMemo(() => {
    const list = hubTab === 'faction' ? factionEncounters : bossEncounters;
    return list.length > 0 ? list : encounters;
  }, [hubTab, factionEncounters, bossEncounters, encounters]);

  const selectedHubEncounter = useMemo(() => {
    return (
      wheelEncounters.find((e) => e.id === selectedHubEncounterId) ??
      wheelEncounters[0] ??
      encounters[0] ??
      null
    );
  }, [wheelEncounters, selectedHubEncounterId, encounters]);

  const effectiveHubEncId = selectedHubEncounter?.id ?? '';

  // 2.5D Interactive Roulette Wheel state & animation refs
  const [wheelAngle, setWheelAngle] = useState<number>(Math.PI / 2);
  const wheelAngleRef = useRef<number>(Math.PI / 2);
  const wheelStageRef = useRef<HTMLDivElement | null>(null);
  const wheelAnimRef = useRef<number | null>(null);
  const wheelDragRef = useRef<{
    active: boolean;
    pointerId: number;
    lastPtrAngle: number;
    startX: number;
    startY: number;
    moved: boolean;
    velocity: number;
    lastTime: number;
  }>({
    active: false,
    pointerId: -1,
    lastPtrAngle: 0,
    startX: 0,
    startY: 0,
    moved: false,
    velocity: 0,
    lastTime: 0,
  });

  const stopWheelAnim = useCallback(() => {
    if (wheelAnimRef.current !== null) {
      cancelAnimationFrame(wheelAnimRef.current);
      wheelAnimRef.current = null;
    }
  }, []);

  const animateWheelTo = useCallback(
    (targetAngle: number, durationMs = 440) => {
      stopWheelAnim();
      const startAngle = wheelAngleRef.current;
      // Shortest angular path
      let diff = ((targetAngle - startAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const finalAngle = startAngle + diff;
      const startTime = performance.now();

      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        const next = startAngle + diff * eased;
        wheelAngleRef.current = next;
        setWheelAngle(next);
        if (t < 1) {
          wheelAnimRef.current = requestAnimationFrame(tick);
        } else {
          wheelAngleRef.current = finalAngle;
          setWheelAngle(finalAngle);
          wheelAnimRef.current = null;
        }
      };
      wheelAnimRef.current = requestAnimationFrame(tick);
    },
    [stopWheelAnim]
  );

  // Sync roulette rotation when selected encounter or tab changes
  useEffect(() => {
    if (roomState || wheelEncounters.length === 0) return;
    const idx = wheelEncounters.findIndex((e) => e.id === effectiveHubEncId);
    const safeIdx = idx >= 0 ? idx : 0;
    const step = (Math.PI * 2) / wheelEncounters.length;
    const target = Math.PI / 2 - safeIdx * step;
    animateWheelTo(target, 420);
  }, [effectiveHubEncId, wheelEncounters, roomState, animateWheelTo]);

  useEffect(() => () => stopWheelAnim(), [stopWheelAnim]);

  const handleSelectWheelIndex = useCallback(
    (idx: number) => {
      const count = wheelEncounters.length;
      if (count === 0) return;
      const wrapped = ((idx % count) + count) % count;
      const targetEnc = wheelEncounters[wrapped];
      if (targetEnc) {
        setSelectedHubEncounterId(targetEnc.id);
      }
    },
    [wheelEncounters]
  );

  const getPointerAngleOnWheel = useCallback((clientX: number, clientY: number) => {
    const el = wheelStageRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // Account for 2.5D Y foreshortening (0.80) so circular drag feels natural
    return Math.atan2((clientY - cy) / 0.8, clientX - cx);
  }, []);

  const handleWheelPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      stopWheelAnim();
      const ptrAngle = getPointerAngleOnWheel(e.clientX, e.clientY);
      wheelDragRef.current = {
        active: true,
        pointerId: e.pointerId,
        lastPtrAngle: ptrAngle,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        velocity: 0,
        lastTime: performance.now(),
      };
    },
    [getPointerAngleOnWheel, stopWheelAnim]
  );

  const handleWheelPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = wheelDragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (!drag.moved && dist > 6) {
        drag.moved = true;
        try {
          wheelStageRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      }
      if (!drag.moved) return;

      const now = performance.now();
      const ptrAngle = getPointerAngleOnWheel(e.clientX, e.clientY);
      let delta = ptrAngle - drag.lastPtrAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;

      const dt = Math.max(8, now - drag.lastTime);
      drag.velocity = delta / dt;
      drag.lastPtrAngle = ptrAngle;
      drag.lastTime = now;

      const next = wheelAngleRef.current + delta;
      wheelAngleRef.current = next;
      setWheelAngle(next);
    },
    [getPointerAngleOnWheel]
  );

  const handleWheelPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = wheelDragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      drag.active = false;
      try {
        if (wheelStageRef.current?.hasPointerCapture(e.pointerId)) {
          wheelStageRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      if (!drag.moved || wheelEncounters.length === 0) return;

      // Apply subtle roulette momentum coast then snap to closest banner at 6 o'clock (PI/2)
      const momentumOffset = Math.max(-1.6, Math.min(1.6, drag.velocity * 220));
      const projectedAngle = wheelAngleRef.current + momentumOffset;
      const count = wheelEncounters.length;
      const step = (Math.PI * 2) / count;
      const rawIdx = Math.round((Math.PI / 2 - projectedAngle) / step);
      const snappedIdx = ((rawIdx % count) + count) % count;
      const snappedTarget = Math.PI / 2 - snappedIdx * step;

      animateWheelTo(snappedTarget, 480);
      const targetEnc = wheelEncounters[snappedIdx];
      if (targetEnc) {
        setSelectedHubEncounterId(targetEnc.id);
      }
    },
    [wheelEncounters, animateWheelTo]
  );

  const handleWheelScroll = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (wheelEncounters.length <= 1) return;
      const currentIdx = Math.max(
        0,
        wheelEncounters.findIndex((enc) => enc.id === effectiveHubEncId)
      );
      const dir = e.deltaY > 0 || e.deltaX > 0 ? 1 : -1;
      handleSelectWheelIndex(currentIdx + dir);
    },
    [wheelEncounters, effectiveHubEncId, handleSelectWheelIndex]
  );

  const selectedBossChain = useMemo(() => {
    const enc = selectedHubEncounter;
    if (!enc) return [];
    const pickWaveEnemy = (waveIdx: number) => {
      const wave = enc.waves[waveIdx];
      if (!wave || wave.enemies.length === 0) return undefined;
      return wave.enemies.find((e) => e.isBoss) ?? wave.enemies[0];
    };
    const mid =
      enc.midBossTemplate ??
      (enc.waves.length >= 3 ? pickWaveEnemy(Math.floor(enc.waves.length / 3)) : pickWaveEnemy(0));
    const late =
      enc.lateBossTemplate ??
      (enc.waves.length >= 2
        ? pickWaveEnemy(Math.max(0, Math.floor((enc.waves.length * 2) / 3) - 1))
        : undefined);
    const finalB =
      enc.finalBossTemplate ??
      (enc.waves.length > 0 ? pickWaveEnemy(enc.waves.length - 1) : undefined);

    return [
      {
        tier: 'Mid-Boss',
        name: mid?.name ?? 'Penjaga Tengah',
        artUrl: mid?.artUrl,
        icon: 'mid' as const,
      },
      {
        tier: 'Late-Boss',
        name: late?.name ?? 'Panglima Kegelapan',
        artUrl: late?.artUrl,
        icon: 'late' as const,
      },
      {
        tier: 'Final Boss',
        name: finalB?.name ?? enc.name,
        artUrl: finalB?.artUrl,
        icon: 'final' as const,
      },
    ];
  }, [selectedHubEncounter]);

  // ==========================================
  // VIEW 1: ENTRY HUB (GOTHIC WAR-BANNER WHEEL)
  // ==========================================
  if (!roomState) {
    const totalStages =
      selectedHubEncounter?.expeditionConfig?.totalStages ??
      (selectedHubEncounter?.category === 'raid_boss' ? 20 : 22);
    const wheelCount = Math.max(1, wheelEncounters.length);
    const bannerSizeClass =
      wheelCount <= 10
        ? 'w-8 h-[46px] sm:w-11 sm:h-[64px] lg:w-12 lg:h-[70px] [@media(max-height:540px)]:w-7 [@media(max-height:540px)]:h-[40px]'
        : wheelCount <= 16
          ? 'w-7 h-[40px] sm:w-10 sm:h-[58px] lg:w-11 lg:h-[64px] [@media(max-height:540px)]:w-6 [@media(max-height:540px)]:h-[34px]'
          : 'w-6 h-[36px] sm:w-8 sm:h-[48px] lg:w-9 lg:h-[54px] [@media(max-height:540px)]:w-5 [@media(max-height:540px)]:h-[30px]';

    return (
      <div className="relative h-[100dvh] w-full bg-[#110D0C] text-[#EFE6D5] flex flex-col overflow-hidden select-none">
        {/* Custom Gothic Astrolabe Background Asset (`/ui/bg-expedition.jpg`) */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src="/ui/bg-expedition.jpg"
            alt=""
            className="w-full h-full object-cover object-center opacity-95"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 56% 52% at 68% 52%, rgba(140,30,26,0.22) 0%, rgba(12,9,8,0.25) 56%, rgba(8,6,5,0.58) 100%)',
            }}
          />
        </div>

        {/* TOP BAR */}
        <header className="relative z-20 shrink-0 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 safe-x-pad safe-top-pad px-3 sm:px-6 h-11 sm:h-14 [@media(max-height:540px)]:h-9 [@media(max-height:540px)]:px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1 py-1 text-[10.5px] sm:text-xs [@media(max-height:540px)]:text-[10px] font-display uppercase tracking-[0.14em] text-[#C9A66B] hover:text-[#FFFDF7] transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </button>
            <div className="h-3.5 w-px bg-[#C9A66B]/30 shrink-0" />
            <h1 className="font-display font-bold text-xs sm:text-xl [@media(max-height:540px)]:text-sm tracking-[0.12em] uppercase text-[#FFFDF7] truncate">
              Champions Raid Vilia
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <ScreenOrientationControl />
            {soloSave && onResumeSoloSave && (
              <div className="inline-flex items-center rounded-[2px] border border-[#4ADE80]/65 bg-[#122219] overflow-hidden">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onResumeSoloSave}
                  title={`Lanjutkan Solo Run: ${soloSave.encounterName} (Stage ${soloSave.expedition.currentStage}/${soloSave.expedition.totalStages})`}
                  className="px-2 sm:px-2.5 py-1 [@media(max-height:540px)]:py-0.5 text-[9.5px] sm:text-[11px] [@media(max-height:540px)]:text-[9.5px] font-display uppercase tracking-wider text-[#86EFAC] hover:bg-[#1A3526] cursor-pointer disabled:opacity-50"
                >
                  Lanjut Solo ({soloSave.expedition.currentStage}/{soloSave.expedition.totalStages})
                </button>
                {onDeleteSoloSave && (
                  <button
                    type="button"
                    onClick={onDeleteSoloSave}
                    title="Hapus Solo Save"
                    className="px-1.5 py-1 [@media(max-height:540px)]:py-0.5 border-l border-[#4ADE80]/30 text-[#86EFAC]/70 hover:text-[#FCA5A5] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
            {savedSession && onRejoinSaved && (
              <div className="inline-flex items-center rounded-[2px] border border-[#FACC15]/70 bg-[#271D11] overflow-hidden">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRejoinSaved}
                  className="px-2 sm:px-2.5 py-1 [@media(max-height:540px)]:py-0.5 text-[9.5px] sm:text-[11px] [@media(max-height:540px)]:text-[9.5px] font-display uppercase tracking-wider text-[#FDE047] hover:bg-[#3A2B16] cursor-pointer disabled:opacity-50"
                >
                  Rejoin {savedSession.roomCode}
                </button>
                {onDismissSavedSession && (
                  <button
                    type="button"
                    onClick={onDismissSavedSession}
                    title="Tutup Sesi"
                    className="px-1.5 py-1 [@media(max-height:540px)]:py-0.5 border-l border-[#FACC15]/30 text-[#FDE047]/70 hover:text-[#FFFDF7] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
            {profile && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex items-center gap-1.5 px-2 sm:px-3.5 py-1 sm:py-1.5 [@media(max-height:540px)]:py-0.5 [@media(max-height:540px)]:px-2 rounded-[2px] border border-[#C9A66B]/60 bg-[#171210] hover:border-[#F4D98B] hover:bg-[#241B16] text-[10px] sm:text-xs [@media(max-height:540px)]:text-[9.5px] font-display uppercase tracking-[0.14em] text-[#E8D5B0] cursor-pointer transition"
                title="Hall of Fame"
              >
                <Trophy className="w-3.5 h-3.5 text-[#C9A66B] sm:hidden" />
                <span className="hidden sm:inline">Hall of Fame</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setVaultOpen(true)}
              className="inline-flex items-center gap-1.5 px-2 sm:px-3.5 py-1 sm:py-1.5 [@media(max-height:540px)]:py-0.5 [@media(max-height:540px)]:px-2 rounded-[2px] border border-[#C9A66B]/70 bg-[#1B1412] hover:border-[#F4D98B] hover:bg-[#2B1D19] text-[10px] sm:text-xs [@media(max-height:540px)]:text-[9.5px] font-display uppercase tracking-[0.14em] text-[#F4D98B] cursor-pointer transition"
            >
              <span>Vault ({roster.length})</span>
            </button>
          </div>
        </header>

        {historyOpen && profile && (
          <ChampionsHistoryModal
            profile={profile}
            onClose={() => setHistoryOpen(false)}
          />
        )}

        {vaultOpen && (
          <ChampionsVaultModal
            roster={roster}
            encounters={encounters}
            pixelSprites={pixelSprites}
            onClose={() => setVaultOpen(false)}
          />
        )}

        {/* ERROR TOAST STRIP */}
        {error && (
          <div className="relative z-30 mx-3 sm:mx-6 mt-2 rounded-[2px] border border-[#F43F5E]/75 bg-[#2B1215]/95 px-3.5 py-2 text-xs text-[#FECACA] flex items-center justify-between gap-2">
            <span>{error}</span>
          </div>
        )}

        {/* MAIN STAGE: 2-COLUMN ON DESKTOP/LANDSCAPE, STACKED FIT-TO-SCREEN ON PORTRAIT */}
        <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1440px] mx-auto safe-x-pad safe-bottom-pad px-3 sm:px-6 lg:px-10 py-2 sm:py-5 [@media(max-height:540px)]:py-1.5 [@media(max-height:540px)]:px-3 flex flex-col md:flex-row items-stretch justify-between gap-2 sm:gap-6 lg:gap-10 [@media(max-height:540px)]:gap-3 overflow-hidden">
          {/* LEFT: EXPEDITION DOSSIER CARD + ATTACHED FAKSI/BOSS SIDE TABS */}
          <section className="relative order-2 md:order-1 w-full md:w-[39%] lg:w-[37.5%] [@media(max-height:540px)]:w-[41%] max-w-[510px] flex flex-col min-h-0 flex-1 md:flex-none md:h-full md:max-h-[760px] [@media(max-height:540px)]:max-h-full md:my-auto">
            {/* Protruding Side Tabs on Desktop / Landscape (Right Edge of Dossier) */}
            <div className="hidden md:flex flex-col gap-1.5 [@media(max-height:540px)]:gap-1 absolute left-full top-5 [@media(max-height:540px)]:top-2.5 -ml-px z-20">
              <button
                type="button"
                onClick={() => {
                  setHubTab('faction');
                  if (factionEncounters[0]) setSelectedHubEncounterId(factionEncounters[0].id);
                }}
                className={`px-3.5 py-2 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1 text-left text-[11px] [@media(max-height:540px)]:text-[9.5px] font-display font-bold uppercase tracking-[0.16em] border border-l-0 rounded-r-[2px] transition cursor-pointer min-w-[78px] [@media(max-height:540px)]:min-w-[54px] ${
                  hubTab === 'faction'
                    ? 'bg-gradient-to-r from-[#8B201E] to-[#5E1312] border-[#C9A66B] text-[#FFFDF7] shadow-[4px_0_16px_rgba(126,36,34,0.45)]'
                    : 'bg-[#25211E]/95 border-[#5A4B3C]/65 text-[#9B8F7F] hover:text-[#EFE6D5] hover:bg-[#302A26]'
                }`}
              >
                Faksi
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubTab('raid_boss');
                  if (bossEncounters[0]) setSelectedHubEncounterId(bossEncounters[0].id);
                }}
                className={`px-3.5 py-2 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1 text-left text-[11px] [@media(max-height:540px)]:text-[9.5px] font-display font-bold uppercase tracking-[0.16em] border border-l-0 rounded-r-[2px] transition cursor-pointer min-w-[66px] [@media(max-height:540px)]:min-w-[48px] ${
                  hubTab === 'raid_boss'
                    ? 'bg-gradient-to-r from-[#8B201E] to-[#5E1312] border-[#C9A66B] text-[#FFFDF7] shadow-[4px_0_16px_rgba(126,36,34,0.45)]'
                    : 'bg-[#25211E]/95 border-[#5A4B3C]/65 text-[#9B8F7F] hover:text-[#EFE6D5] hover:bg-[#302A26]'
                }`}
              >
                Boss
              </button>
            </div>

            {/* Dossier Frame */}
            <div className="relative flex-1 min-h-0 flex flex-col justify-between bg-[#161210]/95 border border-[#C9A66B]/70 rounded-[2px] shadow-[0_18px_50px_rgba(0,0,0,0.75),inset_0_0_24px_rgba(201,166,107,0.05)] overflow-hidden">
              {/* Mobile Portrait Faksi/Boss Top-Right Attached Tabs */}
              <div className="md:hidden flex items-center justify-between border-b border-[#C9A66B]/25 bg-[#1B1513] px-3 py-1 shrink-0">
                <span className="text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]">
                  Mode Ekspedisi
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setHubTab('faction');
                      if (factionEncounters[0]) setSelectedHubEncounterId(factionEncounters[0].id);
                    }}
                    className={`px-2.5 py-0.5 text-[9.5px] font-display font-bold uppercase tracking-[0.14em] rounded-[2px] border cursor-pointer ${
                      hubTab === 'faction'
                        ? 'bg-[#7E2422] border-[#C9A66B] text-[#FFFDF7]'
                        : 'bg-[#161210] border-[#4A3D31] text-[#A89E8E]'
                    }`}
                  >
                    Faksi ({factionEncounters.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHubTab('raid_boss');
                      if (bossEncounters[0]) setSelectedHubEncounterId(bossEncounters[0].id);
                    }}
                    className={`px-2.5 py-0.5 text-[9.5px] font-display font-bold uppercase tracking-[0.14em] rounded-[2px] border cursor-pointer ${
                      hubTab === 'raid_boss'
                        ? 'bg-[#7E2422] border-[#C9A66B] text-[#FFFDF7]'
                        : 'bg-[#161210] border-[#4A3D31] text-[#A89E8E]'
                    }`}
                  >
                    Boss ({bossEncounters.length})
                  </button>
                </div>
              </div>

              {/* Dossier Header: Circular Emblem + Expedition Title + 3 Gold Badges */}
              <div className="px-3.5 py-2.5 sm:px-6 sm:py-5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-2 border-b border-[#C9A66B]/40 flex items-center gap-3 sm:gap-5 [@media(max-height:540px)]:gap-2.5 shrink-0">
                <div className="relative w-12 h-12 sm:w-[84px] sm:h-[84px] [@media(max-height:540px)]:w-11 [@media(max-height:540px)]:h-11 aspect-square shrink-0 rounded-full p-[2px] bg-gradient-to-b from-[#E5C17B] to-[#8C6D3B] shadow-[0_0_24px_rgba(145,30,28,0.6)]">
                  <div className="w-full h-full rounded-full overflow-hidden bg-[#2A0E0E] flex items-center justify-center">
                    {selectedHubEncounter?.emblemUrl || selectedHubEncounter?.finalBossTemplate?.artUrl ? (
                      <img
                        src={selectedHubEncounter.emblemUrl || selectedHubEncounter.finalBossTemplate?.artUrl}
                        alt={selectedHubEncounter.name}
                        className="w-full h-full rounded-full object-cover scale-[1.08]"
                      />
                    ) : (
                      <Crown className="w-6 h-6 sm:w-10 sm:h-10 text-[#F4D98B]" />
                    )}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display font-bold text-sm sm:text-2xl [@media(max-height:540px)]:text-[13px] leading-[1.12] uppercase tracking-[0.04em] text-[#FFFDF7] line-clamp-2">
                    {selectedHubEncounter?.name ?? 'Pilih Ekspedisi'}
                  </h2>
                  <div className="mt-1.5 sm:mt-2.5 [@media(max-height:540px)]:mt-1 flex flex-wrap items-center gap-1 sm:gap-2 [@media(max-height:540px)]:gap-1">
                    <span
                      className={`px-1.5 sm:px-2.5 py-0.5 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-px rounded-[2px] text-[9px] sm:text-xs [@media(max-height:540px)]:text-[8.5px] font-display font-bold uppercase tracking-wider ${
                        selectedHubEncounter?.difficulty === 'nightmare'
                          ? 'bg-[#8F1D21] text-[#FFFDF7]'
                          : selectedHubEncounter?.difficulty === 'hard'
                            ? 'bg-[#C9A66B] text-[#14100E]'
                            : 'bg-[#6F8F63] text-[#111510]'
                      }`}
                    >
                      {selectedHubEncounter?.difficulty ?? 'NORMAL'}
                    </span>
                    <span className="px-1.5 sm:px-2.5 py-0.5 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-px rounded-[2px] bg-[#C9A66B] text-[#14100E] text-[9px] sm:text-xs [@media(max-height:540px)]:text-[8.5px] font-display font-bold uppercase tracking-wider">
                      {totalStages} STAGE
                    </span>
                    <span className="px-1.5 sm:px-2.5 py-0.5 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-px rounded-[2px] bg-[#C9A66B] text-[#14100E] text-[9px] sm:text-xs [@media(max-height:540px)]:text-[8.5px] font-display font-bold uppercase tracking-wider">
                      1-6P
                    </span>
                  </div>
                </div>
              </div>

              {/* Boss Progression Timeline */}
              <div className="px-3.5 py-2 sm:px-6 sm:py-4 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5 flex-1 min-h-0 flex flex-col justify-center overflow-hidden">
                <div className="text-[10px] sm:text-[13px] [@media(max-height:540px)]:text-[9.5px] font-display font-bold uppercase tracking-[0.14em] text-[#EFE6D5] mb-1.5 sm:mb-3.5 [@media(max-height:540px)]:mb-1 shrink-0">
                  Boss Progression
                </div>
                <div className="relative pl-0.5 space-y-1.5 sm:space-y-3.5 [@media(max-height:540px)]:space-y-1">
                  {/* Connecting vertical antique-gold line */}
                  <div className="pointer-events-none absolute left-[15px] sm:left-[22px] [@media(max-height:540px)]:left-[13px] top-3 bottom-3 w-px bg-[#C9A66B]/55" />
                  {selectedBossChain.map((boss) => (
                    <div
                      key={boss.tier}
                      className="relative flex items-center gap-2.5 sm:gap-4 [@media(max-height:540px)]:gap-2"
                    >
                      <div className="relative z-10 w-7 h-7 sm:w-10 sm:h-10 [@media(max-height:540px)]:w-6 [@media(max-height:540px)]:h-6 aspect-square rounded-full border border-[#C9A66B]/85 bg-[#15110F] shrink-0 overflow-hidden flex items-center justify-center shadow-[0_0_12px_rgba(0,0,0,0.75)]">
                        {boss.artUrl ? (
                          <img
                            src={boss.artUrl}
                            alt={boss.name}
                            className="w-full h-full rounded-full object-cover object-top scale-[1.06]"
                          />
                        ) : boss.icon === 'final' ? (
                          <Skull className="w-3.5 h-3.5 sm:w-5 sm:h-5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#F4D98B]" />
                        ) : boss.icon === 'late' ? (
                          <Flame className="w-3.5 h-3.5 sm:w-5 sm:h-5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#F4D98B]" />
                        ) : (
                          <Swords className="w-3.5 h-3.5 sm:w-5 sm:h-5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 text-[#C9A66B]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-[11px] sm:text-[15px] [@media(max-height:540px)]:text-[11px] leading-tight text-[#EFE6D5] truncate">
                        <span className="text-[#E6D6B8]">{boss.tier}:</span>{' '}
                        <span className="text-[#FFFDF7] font-medium">{boss.name}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Player Identity & Optional Room Password (Side-by-side on mobile & short landscape!) */}
              <div className="px-3.5 pb-2.5 pt-1 sm:px-6 sm:pb-5 sm:pt-1.5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:pb-2 [@media(max-height:540px)]:pt-1 shrink-0">
                <div className="text-[10px] sm:text-[13px] [@media(max-height:540px)]:text-[9.5px] font-display font-bold uppercase tracking-[0.14em] text-[#EFE6D5] mb-1.5 sm:mb-2.5 [@media(max-height:540px)]:mb-1">
                  Player Identity
                </div>
                <div className="grid grid-cols-2 md:grid-cols-1 [@media(max-height:540px)]:grid-cols-2 gap-1.5 sm:gap-2.5 [@media(max-height:540px)]:gap-1.5">
                  <input
                    type="text"
                    value={playerName}
                    maxLength={24}
                    onChange={(e) => onChangePlayerName(e.target.value)}
                    placeholder="Nama Pemain..."
                    className="w-full rounded-[2px] bg-[#191513] border border-[#6E5B43]/75 px-2.5 py-1.5 sm:px-3 sm:py-2.5 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1 text-xs sm:text-sm [@media(max-height:540px)]:text-[11px] text-[#FFFDF7] placeholder:text-[#8E8272] focus:outline-none focus:border-[#C9A66B] transition"
                  />
                  <input
                    type="password"
                    value={createPassword}
                    maxLength={64}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Password (Opsional)"
                    className="w-full rounded-[2px] bg-[#191513] border border-[#6E5B43]/75 px-2.5 py-1.5 sm:px-3 sm:py-2.5 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1 text-xs sm:text-sm [@media(max-height:540px)]:text-[11px] text-[#FFFDF7] placeholder:text-[#8E8272] focus:outline-none focus:border-[#C9A66B] transition"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT: 2.5D TILTED ROULETTE WAR-BANNER WHEEL + DESKTOP/LANDSCAPE ACTION BUTTONS */}
          <section className="relative order-1 md:order-2 md:flex-1 min-h-0 flex flex-col items-center justify-between gap-1 sm:gap-3 [@media(max-height:540px)]:gap-1 shrink-0 md:shrink">
            {/* Tilted 2.5D Roulette Stage (Drag / Scroll / Click to Spin) */}
            <div className="flex-1 min-h-0 w-full flex items-center justify-center py-0.5 sm:py-2 [@media(max-height:540px)]:py-0">
              <div
                ref={wheelStageRef}
                onPointerDown={handleWheelPointerDown}
                onPointerMove={handleWheelPointerMove}
                onPointerUp={handleWheelPointerUp}
                onPointerCancel={handleWheelPointerUp}
                onWheel={handleWheelScroll}
                className="relative aspect-square w-[min(72vw,230px)] md:w-auto md:h-full max-h-[230px] sm:max-h-[465px] lg:max-h-[545px] [@media(max-height:540px)]:max-h-[calc(100dvh-96px)] md:max-w-[50vw] cursor-grab active:cursor-grabbing touch-none"
                title="Geser / Scroll / Klik panji untuk memutar roulette faksi"
              >
                {/* Ground Shadow Under Tilted 3D Medallion Slab */}
                <div
                  className="pointer-events-none absolute inset-[4%] rounded-full blur-2xl opacity-75"
                  style={{
                    background:
                      'radial-gradient(ellipse at center, rgba(110,18,16,0.65) 0%, rgba(0,0,0,0.92) 64%, transparent 78%)',
                    transform: 'scaleY(0.80) translateY(20px)',
                  }}
                />

                {/* 3D Tilted Medallion Thickness Rim (Bottom Stone Bevel) */}
                <div
                  className="pointer-events-none absolute inset-[4%] rounded-full border border-[#8E6D3B]/65"
                  style={{
                    background: 'linear-gradient(180deg, #3A0A0A 0%, #1F0606 100%)',
                    transform: 'scaleY(0.80) translateY(12px)',
                  }}
                />

                {/* Tilted 2.5D Crimson Medallion Disc (rotates smoothly with wheelAngle) */}
                <div
                  className="pointer-events-none absolute inset-[4%] rounded-full border border-[#C9A66B]/75 shadow-[inset_0_0_55px_rgba(0,0,0,0.62)] overflow-hidden flex items-center justify-center"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 42%, #A62825 0%, #761816 56%, #450D0D 100%)',
                    transform: 'scaleY(0.80)',
                  }}
                >
                  {/* Rotating Inner Astrolabe Rim & Spokes */}
                  <div
                    className="absolute inset-0 will-change-transform"
                    style={{
                      transform: `rotate(${(wheelAngle * 180) / Math.PI}deg)`,
                    }}
                  >
                    <div className="absolute inset-[3.6%] rounded-full border border-[#E5C17B]/65" />
                    <div className="absolute inset-[5.4%] rounded-full border border-[#C9A66B]/45" />
                    <div className="absolute inset-[13%] rounded-full border border-[#C9A66B]/20 border-dashed" />
                    {/* Subtle radial tick marks matching roulette wheel */}
                    {wheelEncounters.map((enc, idx) => (
                      <span
                        key={`tick-${enc.id}`}
                        className="absolute left-1/2 top-1/2 w-[45%] h-px origin-left bg-gradient-to-r from-transparent via-[#C9A66B]/18 to-[#E5C17B]/45"
                        style={{
                          transform: `rotate(${(idx / wheelCount) * 360}deg)`,
                        }}
                      />
                    ))}
                  </div>

                  {/* Center Selected Emblem Watermark (radially masked, stays upright inside tilted disc) */}
                  <div
                    className="relative w-[64%] h-[64%] rounded-full overflow-hidden flex items-center justify-center"
                    style={{
                      WebkitMaskImage:
                        'radial-gradient(circle, rgba(0,0,0,1) 42%, rgba(0,0,0,0.5) 62%, rgba(0,0,0,0) 74%)',
                      maskImage:
                        'radial-gradient(circle, rgba(0,0,0,1) 42%, rgba(0,0,0,0.5) 62%, rgba(0,0,0,0) 74%)',
                    }}
                  >
                    {selectedHubEncounter?.emblemUrl || selectedHubEncounter?.finalBossTemplate?.artUrl ? (
                      <img
                        src={selectedHubEncounter.emblemUrl || selectedHubEncounter.finalBossTemplate?.artUrl}
                        alt=""
                        className="w-full h-full rounded-full object-cover opacity-38 mix-blend-multiply scale-110 transition-all duration-300"
                      />
                    ) : (
                      <Crown className="w-28 h-28 sm:w-40 sm:h-40 text-[#2A0707] opacity-55" />
                    )}
                  </div>
                </div>

                {/* War Banners Standing Upright on the Tilted 2.5D Roulette Perimeter */}
                {wheelEncounters.map((enc, idx) => {
                  const active = enc.id === effectiveHubEncId;
                  const angle = wheelAngle + (idx / wheelCount) * Math.PI * 2;
                  const rxPct = 44.5;
                  const ryPct = 44.5 * 0.8;
                  const leftPct = 50 + rxPct * Math.cos(angle);
                  const topPct = 50 + ryPct * Math.sin(angle);
                  // 3D depth factor: 0 = far back (12 o'clock), 1 = near front (6 o'clock spotlight)
                  const depth = (Math.sin(angle) + 1) / 2;
                  const depthScale = active ? 1.18 : 0.82 + depth * 0.24;
                  const zIndex = active ? 50 : Math.round(10 + depth * 30);
                  const isCrimsonBanner = idx % 2 === 0;
                  const bannerLogo = enc.emblemUrl || enc.finalBossTemplate?.artUrl;

                  return (
                    <button
                      key={enc.id}
                      type="button"
                      onClick={(e) => {
                        if (wheelDragRef.current.moved) {
                          e.preventDefault();
                          return;
                        }
                        setSelectedHubEncounterId(enc.id);
                      }}
                      title={`${enc.name} (${enc.difficulty.toUpperCase()})`}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        zIndex,
                        transform: `translate(-50%, -88%) scale(${depthScale.toFixed(3)})`,
                        filter: active
                          ? 'brightness(1.08)'
                          : `brightness(${(0.76 + depth * 0.26).toFixed(2)})`,
                      }}
                      className="group absolute flex flex-col items-center cursor-pointer focus:outline-none will-change-transform"
                    >
                      {/* Golden Flame Aura + Stylized Flame Crest on Active Spotlight Banner */}
                      {active && (
                        <>
                          <span
                            className="pointer-events-none absolute -inset-3 rounded-full blur-md opacity-85"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(254,240,138,0.85) 0%, rgba(234,88,12,0.5) 50%, transparent 74%)',
                            }}
                          />
                          <svg
                            viewBox="0 0 60 80"
                            className="pointer-events-none absolute -top-4 -right-3 w-10 h-14 sm:w-12 sm:h-16 opacity-90 drop-shadow-[0_0_8px_rgba(251,146,60,0.8)]"
                          >
                            <path
                              d="M28 74 C12 58, 18 36, 36 22 C33 34, 42 36, 48 10 C55 28, 52 52, 34 74 Z"
                              fill="url(#bannerFlameGrad)"
                            />
                            <defs>
                              <linearGradient id="bannerFlameGrad" x1="0" y1="1" x2="0" y2="0">
                                <stop offset="0%" stopColor="#DC2626" stopOpacity="0.9" />
                                <stop offset="60%" stopColor="#F97316" stopOpacity="0.95" />
                                <stop offset="100%" stopColor="#FEF08A" stopOpacity="0.95" />
                              </linearGradient>
                            </defs>
                          </svg>
                        </>
                      )}

                      {/* Top Pole Finial + Horizontal Crossbar */}
                      <span
                        className={`relative z-10 w-[3px] h-1.5 rounded-t-full mb-[-1px] ${
                          active ? 'bg-[#FEF08A]' : 'bg-[#8E6D3B]'
                        }`}
                      />
                      <span
                        className={`relative z-10 w-[116%] h-[3px] rounded-full ${
                          active
                            ? 'bg-gradient-to-r from-[#C9A66B] via-[#FEF08A] to-[#C9A66B]'
                            : 'bg-[#C9A66B]'
                        }`}
                      />

                      {/* Hanging Medieval Pennant */}
                      <span
                        className={`relative z-10 ${bannerSizeClass} p-[2px] transition-shadow ${
                          active
                            ? 'drop-shadow-[0_0_12px_rgba(250,204,21,0.95)]'
                            : 'drop-shadow-[0_5px_7px_rgba(0,0,0,0.82)]'
                        }`}
                        style={{
                          clipPath: 'polygon(0 0, 100% 0, 100% 76%, 50% 100%, 0 76%)',
                          background: active
                            ? 'linear-gradient(180deg, #FEF08A 0%, #E5C17B 100%)'
                            : '#C9A66B',
                        }}
                      >
                        <span
                          className="w-full h-full flex items-center justify-center pb-2"
                          style={{
                            clipPath: 'polygon(0 0, 100% 0, 100% 76%, 50% 100%, 0 76%)',
                            background: active
                              ? 'linear-gradient(180deg, #A32422 0%, #5B1110 100%)'
                              : isCrimsonBanner
                                ? 'linear-gradient(180deg, #8A211F 0%, #4E1110 100%)'
                                : 'linear-gradient(180deg, #252220 0%, #151211 100%)',
                          }}
                        >
                          {/* Strictly Circular Logo Medallion Inside Pennant */}
                          <span className="w-[74%] aspect-square rounded-full overflow-hidden shrink-0 border border-[#C9A66B]/75 bg-[#120E0D] flex items-center justify-center shadow-inner">
                            {bannerLogo ? (
                              <img
                                src={bannerLogo}
                                alt={enc.name}
                                draggable={false}
                                className="w-full h-full rounded-full object-cover scale-[1.1] pointer-events-none"
                              />
                            ) : (
                              <span className="font-display font-bold text-[9px] sm:text-[10px] text-[#F4D98B] uppercase">
                                {enc.name.slice(0, 2)}
                              </span>
                            )}
                          </span>
                        </span>
                      </span>

                      {/* Pole Tip + Ground Ring / Shadow */}
                      <span
                        className={`relative z-10 w-[3px] h-2.5 sm:h-3 -mt-0.5 rounded-b-full ${
                          active ? 'bg-[#FEF08A]' : 'bg-[#6A4E2A]'
                        }`}
                      />
                      <span
                        className={`w-4 h-1.5 rounded-full -mt-0.5 ${
                          active
                            ? 'bg-[#FEF08A]/70 border border-[#FEF08A] shadow-[0_0_8px_rgba(254,240,138,0.9)]'
                            : 'bg-black/60'
                        }`}
                      />

                      {/* Hover Tooltip */}
                      <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-[2px] border border-[#C9A66B]/70 bg-[#120E0D]/95 text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] shadow-lg z-40">
                        {enc.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop & Landscape Bottom-Right Gothic Action Bar */}
            <div className="hidden md:flex w-full items-center justify-end gap-2.5 sm:gap-4 [@media(max-height:540px)]:gap-2 shrink-0 pt-1 [@media(max-height:540px)]:pt-0">
              <GothicAssetButton
                type="button"
                variant="obsidian"
                onClick={() => {
                  setJoinModalOpen(true);
                  onRefreshRooms();
                }}
                className="min-w-[190px] lg:min-w-[230px] [@media(max-height:540px)]:min-w-[146px] h-11 sm:h-[52px] [@media(max-height:540px)]:h-9 px-6 [@media(max-height:540px)]:px-4 text-xs sm:text-sm [@media(max-height:540px)]:text-[10.5px]"
              >
                <span>Join Raid</span>
                {openRooms.length > 0 && (
                  <span className="px-1.5 py-px rounded-[2px] bg-[#C9A66B]/20 border border-[#C9A66B]/60 text-[10px] font-mono text-[#F4D98B]">
                    {openRooms.length}
                  </span>
                )}
              </GothicAssetButton>

              <GothicAssetButton
                type="button"
                variant="crimson"
                disabled={busy || !effectiveHubEncId || roster.length === 0}
                onClick={() => onCreateRoom(effectiveHubEncId, createPassword)}
                className="min-w-[210px] lg:min-w-[260px] [@media(max-height:540px)]:min-w-[164px] h-11 sm:h-[52px] [@media(max-height:540px)]:h-9 px-6 [@media(max-height:540px)]:px-4 text-xs sm:text-sm [@media(max-height:540px)]:text-[10.5px]"
              >
                <span>{busy ? 'Membuat Ruang...' : 'Buat Ruang Raid'}</span>
              </GothicAssetButton>
            </div>
          </section>

          {/* Mobile Portrait Bottom Action Bar (Always anchored at bottom below Dossier) */}
          <div className="md:hidden order-3 w-full flex items-center gap-2 shrink-0 pt-0.5">
            <GothicAssetButton
              type="button"
              variant="obsidian"
              onClick={() => {
                setJoinModalOpen(true);
                onRefreshRooms();
              }}
              className="flex-1 h-10 px-4 text-[11px]"
            >
              <span>Join Raid</span>
              {openRooms.length > 0 && (
                <span className="px-1.5 py-px rounded-[2px] bg-[#C9A66B]/20 border border-[#C9A66B]/60 text-[9.5px] font-mono text-[#F4D98B]">
                  {openRooms.length}
                </span>
              )}
            </GothicAssetButton>

            <GothicAssetButton
              type="button"
              variant="crimson"
              disabled={busy || !effectiveHubEncId || roster.length === 0}
              onClick={() => onCreateRoom(effectiveHubEncId, createPassword)}
              className="flex-1 h-10 px-4 text-[11px]"
            >
              <span>{busy ? 'Membuat...' : 'Buat Ruang Raid'}</span>
            </GothicAssetButton>
          </div>
        </main>

        {/* JOIN RAID MODAL (PRESERVES ROOM CODE, PASSWORD, OPEN ROOMS & SPECTATE) */}
        {joinModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
            onClick={() => setJoinModalOpen(false)}
          >
            <div
              className="w-full max-w-lg bg-[#15110F] border border-[#C9A66B]/75 rounded-[2px] shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col max-h-[86dvh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[#C9A66B]/30 flex items-center justify-between gap-2 bg-[#1A1412]">
                <div className="flex items-center gap-2">
                  <LogIn className="w-4 h-4 text-[#C9A66B]" />
                  <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.16em] text-[#FFFDF7]">
                    Join Raid
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    disabled={roomsLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] border border-[#A6834B]/50 bg-[#14100F] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#C9A66B] cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${roomsLoading ? 'animate-spin' : ''}`} />
                    Segarkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinModalOpen(false)}
                    className="p-1 rounded-[2px] text-[#C9A66B]/80 hover:text-[#FFFDF7] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 flex flex-col gap-3 min-h-0 flex-1 overflow-hidden">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCodeInput.trim()) {
                      onJoinRoom(joinCodeInput.trim(), joinPassword);
                    }
                  }}
                  className="space-y-2 shrink-0"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCodeInput}
                      maxLength={8}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Kode Ruang (mis. AB12CD)"
                      className="flex-1 rounded-[2px] bg-[#120E0D] border border-[#A6834B]/60 px-3 py-2 text-xs font-mono uppercase tracking-widest text-[#FFFDF7] focus:outline-none focus:border-[#F4D98B]"
                    />
                    <GothicAssetButton
                      type="submit"
                      variant="crimson"
                      disabled={busy || !joinCodeInput.trim()}
                      className="px-6 h-10 text-xs shrink-0"
                    >
                      Masuk
                    </GothicAssetButton>
                  </div>
                  <div className="relative">
                    <Lock className="w-3 h-3 text-[#C9A66B]/80 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={joinPassword}
                      maxLength={64}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="Password room jika terkunci (opsional)"
                      className="w-full rounded-[2px] bg-[#120E0D] border border-[#4A3D31] pl-7 pr-2.5 py-1.5 text-[11px] text-[#FFFDF7] focus:outline-none focus:border-[#C9A66B]"
                    />
                  </div>
                </form>

                <FiligreeDivider />

                <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
                  <div className="text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B]/90 shrink-0">
                    Active Raid Rooms ({openRooms.length})
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto slim-scroll space-y-2 pr-1">
                    {openRooms.length === 0 ? (
                      <div className="py-8 text-center font-quill italic text-sm text-[#EFE6D5]/55 border border-dashed border-[#3C332B] rounded-[2px]">
                        Belum ada ruang Raid terbuka. Buat ruang baru untuk bermain solo atau ajak 2–6 teman!
                      </div>
                    ) : (
                      openRooms.map((r) => (
                        <div
                          key={r.roomId}
                          className="p-3 rounded-[2px] border border-[#A6834B]/40 bg-[#1B1513] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#F4D98B]">
                                {r.roomCode}
                              </span>
                              {(r.ascensionLevel ?? 0) > 0 && (
                                <span className="px-1 py-px rounded-[2px] border border-[#FACC15]/50 bg-[#2A1F0D] text-[8.5px] font-mono text-[#FDE047]">
                                  ASC {r.ascensionLevel}
                                </span>
                              )}
                              {r.hasPassword && (
                                <span
                                  title="Room terkunci password"
                                  className="inline-flex items-center gap-0.5 px-1 py-px rounded-[2px] border border-[#F59E0B]/55 bg-[#2A1D0D] text-[8.5px] font-display uppercase text-[#FCD34D]"
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  Lock
                                </span>
                              )}
                              <span className="text-xs font-semibold text-[#FFFDF7] truncate">
                                {r.hostName}
                              </span>
                            </div>
                            <div className="text-[11px] font-quill italic text-[#EFE6D5]/70 truncate">
                              {r.encounterName} · {r.playerCount}/{r.maxClients} Pemain
                              {r.allowSpectate ? ' · Sedang Berjalan' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              if (r.hasPassword && !joinPassword.trim()) {
                                setJoinCodeInput(r.roomId);
                                return;
                              }
                              onJoinRoom(r.roomId, joinPassword, Boolean(r.allowSpectate));
                            }}
                            className={`px-3 py-1.5 rounded-[2px] border text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                              r.allowSpectate
                                ? 'bg-[#172836] hover:bg-[#213B50] border-[#60A5FA]/65 text-[#DBEAFE]'
                                : 'bg-[#6A1B1A] hover:bg-[#7E2422] border-[#C9A66B]/60'
                            }`}
                          >
                            {r.allowSpectate && <Eye className="w-3 h-3" />}
                            {r.hasPassword && !joinPassword.trim()
                              ? 'Isi Pass'
                              : r.allowSpectate
                                ? 'Tonton'
                                : 'Gabung'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW 2A: CHAMPION SELECTOR (BEFORE ENTERING PARTY ROOM)
  // ==========================================
  const me = roomState.players[roomState.viewerSeatId];
  const isHost = Boolean(me?.isHost);
  const selectedChampion = roster.find((c) => c.cardId === me?.championCardId);

  if (inRoomStage === 'pick') {
    return (
      <ChampionSelectScreen
        roster={roster}
        pixelSprites={pixelSprites}
        initialChampionId={me?.championCardId}
        backLabel={hasEnteredParty ? 'Kembali ke Party' : 'Kembali'}
        onBack={() => {
          if (hasEnteredParty) {
            setInRoomStage('party');
          } else {
            onLeaveRoom();
          }
        }}
        onConfirmChampion={(cardId) => {
          onSelectChampion(cardId);
          setHasEnteredParty(true);
          setInRoomStage('party');
        }}
      />
    );
  }

  // ==========================================
  // VIEW 2B: IN-ROOM PARTY LOBBY (6-SLOT GOTHIC PARTY SCREEN)
  // ==========================================
  return (
    <>
      <ChampionsPartyScreen
        roomState={roomState}
        roster={roster}
        encounters={encounters}
        profile={profile}
        error={error}
        onLeaveRoom={onLeaveRoom}
        onOpenChampionSelect={() => setInRoomStage('pick')}
        onOpenVault={() => setVaultOpen(true)}
        onSetRow={onSetRow}
        onSetEncounter={onSetEncounter}
        onSetAscension={onSetAscension}
        onSetTurnTimer={onSetTurnTimer}
        onToggleReady={onToggleReady}
        onStartBattle={onStartBattle}
        onKickPlayer={onKickPlayer}
      />

      {vaultOpen && (
        <ChampionsVaultModal
          roster={roster}
          encounters={encounters}
          pixelSprites={pixelSprites}
          selectedCardId={me?.championCardId}
          canSelectChampion={true}
          onSelectChampion={onSelectChampion}
          onClose={() => setVaultOpen(false)}
        />
      )}
    </>
  );
}
