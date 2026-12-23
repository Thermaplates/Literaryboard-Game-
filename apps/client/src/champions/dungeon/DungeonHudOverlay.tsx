import { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Coins,
  DoorOpen,
  EyeOff,
  Footprints,
  Hand,
  KeyRound,
  LogOut,
  Menu,
  MessageSquare,
  Save,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wifi,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  getDungeonTileAt,
  isWalkableTileCode,
  type ChampionEmoteBroadcast,
  type ChampionItemId,
  type ChampionRoomState,
  type ChampionRuneId,
  type DungeonEncounterPull,
  type DungeonFloorState,
  type DungeonTickPayload,
} from '@aetherboard/shared';
import { sfx } from '../../audio/sfx';
import { ScreenOrientationControl } from '../../components/ScreenOrientationControl';
import { ExpeditionNodeOverlay } from '../ExpeditionNodeOverlay';

export interface DungeonHudOverlayProps {
  roomState: ChampionRoomState;
  floor: DungeonFloorState;
  pingMs?: number | null;
  latestTickRef: React.MutableRefObject<DungeonTickPayload | null>;
  revealedSetRef: React.MutableRefObject<Uint8Array>;
  encounterPull: DungeonEncounterPull | null;
  joystickVecRef: React.MutableRefObject<{ vx: number; vy: number }>;
  onToggleSneak: () => void;
  onInteract: () => void;
  onDash?: () => void;
  onDistract?: () => void;
  onClosePoi: () => void;
  onOpenInventory: (tab?: 'gear' | 'runes' | 'deck') => void;
  onLeaveRoom: () => void;
  onReturnLobby: () => void;
  onSaveAndExitSolo?: () => void;
  onSendEmote?: (emoteId: string, text: string) => void;
  latestEmote?: ChampionEmoteBroadcast | null;
  // Albion-style personal POI callbacks
  onCampfireAction: (
    action: 'rest' | 'upgrade' | 'socket_rune' | 'take_consumable' | 'swap_row' | 'reincarnation_stone',
    targetCardId?: string,
    runeId?: ChampionRuneId
  ) => void;
  onMerchantBuy: (offerId: string, targetCardId?: string) => void;
  onBuyEquipment: (equipmentId: string, autoEquip?: boolean) => void;
  onUnequipGear: (slotIndex: number) => void;
  onSellGear: (source: 'equipped' | 'bag', index: number) => void;
  onSellItem?: (itemId: ChampionItemId) => void;
  onSellRune?: (runeId: ChampionRuneId, runeIndex: number) => void;
  onRuneForgeApply: (runeId: ChampionRuneId, targetCardId: string) => void;
  onRuneForgeUnsocket?: (targetCardId: string, runeIndex: number) => void;
  onRuneForgeFuseOnCard?: (targetCardId: string, runeId: ChampionRuneId) => void;
  onEventChoice: (choiceId: string) => void;
  onShareGold: (targetSeatId: string, amount: number) => void;
  onClaimRewardCard: (cardId: string) => void;
  onClaimRewardRune: (runeId: ChampionRuneId, targetCardId?: string) => void;
  onClaimRewardPassive: (passiveId: string) => void;
  onClaimRewardGear: (equipmentId: string) => void;
  onProceedToPaths: () => void;
  onChoosePath: (choiceId: string) => void;
  onToggleNodeReady: () => void;
  onUseItem?: (itemId: ChampionItemId) => void;
}

export function DungeonHudOverlay({
  roomState,
  floor,
  pingMs = null,
  latestTickRef,
  revealedSetRef,
  encounterPull,
  joystickVecRef,
  onToggleSneak,
  onInteract,
  onDash,
  onDistract,
  onClosePoi,
  onOpenInventory,
  onLeaveRoom,
  onReturnLobby,
  onSaveAndExitSolo,
  onSendEmote,
  latestEmote,
  onCampfireAction,
  onMerchantBuy,
  onBuyEquipment,
  onUnequipGear,
  onSellGear,
  onSellItem,
  onSellRune,
  onRuneForgeApply,
  onRuneForgeUnsocket,
  onRuneForgeFuseOnCard,
  onEventChoice,
  onShareGold,
  onClaimRewardCard,
  onClaimRewardRune,
  onClaimRewardPassive,
  onClaimRewardGear,
  onProceedToPaths,
  onChoosePath,
  onToggleNodeReady,
}: DungeonHudOverlayProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [lootToasts, setLootToasts] = useState<Array<{ id: string; text: string; kind: string }>>([]);
  const seenLogIdsRef = useRef<Set<string>>(new Set());
  const [joyActive, setJoyActive] = useState<{
    pointerId: number;
    originX: number;
    originY: number;
    dx: number;
    dy: number;
  } | null>(null);

  const me = roomState.players[roomState.viewerSeatId];
  const myAvatar = floor.players[roomState.viewerSeatId];
  const myTick = latestTickRef.current?.players[roomState.viewerSeatId];
  const isSneaking = Boolean(myTick?.sneaking ?? myAvatar?.sneaking);
  const dashCdSec = Math.ceil((myTick?.dashCooldownMs ?? myAvatar?.dashCooldownMs ?? 0) / 1000);
  const distractCdSec = Math.ceil((myTick?.distractCooldownMs ?? myAvatar?.distractCooldownMs ?? 0) / 1000);
  const activePoiKind = myAvatar?.activePoiKind;
  const isHost = roomState.viewerSeatId === roomState.hostSeatId;
  const isSolo = roomState.playerOrder.length === 1;

  // Watch combatLog for new loot / item / system messages and pop auto-fading toasts
  useEffect(() => {
    const logs = roomState.combatLog ?? [];
    if (seenLogIdsRef.current.size === 0 && logs.length > 0) {
      // Seed existing logs on initial mount (only show the very latest one if it's a wave/loot)
      logs.slice(0, -1).forEach((l) => seenLogIdsRef.current.add(l.id));
    }
    const fresh = logs.filter((l) => !seenLogIdsRef.current.has(l.id));
    if (fresh.length === 0) return;

    const timers: number[] = [];
    for (const entry of fresh.slice(-3)) {
      seenLogIdsRef.current.add(entry.id);
      setLootToasts((prev) => [...prev.slice(-2), { id: entry.id, text: entry.text, kind: entry.kind }]);
      const t = window.setTimeout(() => {
        setLootToasts((prev) => prev.filter((x) => x.id !== entry.id));
      }, 4200);
      timers.push(t);
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [roomState.combatLog]);

  const QUICK_DUNGEON_EMOTES = [
    { id: 'sneak', label: 'Sneak!', text: 'Hati-hati, pakai Sneak!' },
    { id: 'portal', label: 'Ayo Portal', text: 'Kumpul di Portal lantai berikutnya!' },
    { id: 'shop', label: 'Mampir Toko', text: 'Sebentar, aku mampir Toko/Campfire dulu.' },
    { id: 'ambush', label: 'Siap Ambush', text: 'Siap menyergap musuh dari belakang!' },
  ];

  // Lightweight 6 FPS minimap painter
  useEffect(() => {
    const id = window.setInterval(() => {
      const c = minimapRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const scaleX = c.width / floor.width;
      const scaleY = c.height / floor.height;
      ctx.fillStyle = '#090707';
      ctx.fillRect(0, 0, c.width, c.height);

      const rev = revealedSetRef.current;
      for (let ty = 0; ty < floor.height; ty++) {
        for (let tx = 0; tx < floor.width; tx++) {
          if (rev[ty * floor.width + tx] !== 1) continue;
          const code = getDungeonTileAt(floor.tiles, floor.width, floor.height, tx, ty);
          if (isWalkableTileCode(code)) {
            ctx.fillStyle = '#3B2F28';
            ctx.fillRect(tx * scaleX, ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
          } else if (code === 'W') {
            ctx.fillStyle = '#6B5544';
            ctx.fillRect(tx * scaleX, ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
          }
        }
      }

      // Discovered POIs
      for (const poi of floor.pois) {
        const idx = Math.floor(poi.y) * floor.width + Math.floor(poi.x);
        if (rev[idx] !== 1) continue;
        ctx.fillStyle =
          poi.kind === 'campfire'
            ? '#F97316'
            : poi.kind === 'merchant'
              ? '#4ADE80'
              : poi.kind === 'exit_portal'
                ? '#818CF8'
                : poi.kind === 'boss_altar'
                  ? '#F43F5E'
                  : '#FACC15';
        ctx.fillRect(poi.x * scaleX - 2, poi.y * scaleY - 2, 4, 4);
      }

      // Active enemies in revealed tiles
      const tick = latestTickRef.current;
      const enemies = tick?.enemies ?? floor.enemyPacks;
      for (const en of enemies) {
        if (en.state === 'cleared') continue;
        const idx = Math.floor(en.y) * floor.width + Math.floor(en.x);
        if (rev[idx] !== 1) continue;
        ctx.fillStyle = '#FB7185';
        ctx.fillRect(en.x * scaleX - 1.5, en.y * scaleY - 1.5, 3, 3);
      }

      // Party dots
      const playersMap = tick?.players ?? floor.players;
      for (const [sid, p] of Object.entries(playersMap)) {
        const isMe = sid === roomState.viewerSeatId;
        ctx.fillStyle = isMe ? '#FEF08A' : '#60A5FA';
        ctx.beginPath();
        ctx.arc(p.x * scaleX, p.y * scaleY, isMe ? 2.6 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 160);
    return () => window.clearInterval(id);
  }, [floor, latestTickRef, revealedSetRef, roomState.viewerSeatId]);

  // Touch Virtual Joystick handlers (Left side zone)
  const MAX_JOY_R = 42;
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePoiKind || encounterPull) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoyActive({
      pointerId: e.pointerId,
      originX: e.clientX,
      originY: e.clientY,
      dx: 0,
      dy: 0,
    });
    joystickVecRef.current = { vx: 0, vy: 0 };
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyActive || e.pointerId !== joyActive.pointerId) return;
    const rawDx = e.clientX - joyActive.originX;
    const rawDy = e.clientY - joyActive.originY;
    const dist = Math.hypot(rawDx, rawDy);
    const clamped = Math.min(MAX_JOY_R, dist);
    const nx = dist > 2 ? rawDx / dist : 0;
    const ny = dist > 2 ? rawDy / dist : 0;
    setJoyActive({
      ...joyActive,
      dx: nx * clamped,
      dy: ny * clamped,
    });
    const norm = clamped / MAX_JOY_R;
    joystickVecRef.current = norm > 0.14 ? { vx: nx * norm, vy: ny * norm } : { vx: 0, vy: 0 };
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyActive || e.pointerId !== joyActive.pointerId) return;
    setJoyActive(null);
    joystickVecRef.current = { vx: 0, vy: 0 };
  };

  // Build synthetic roomState for Albion-style personal POI overlay
  const personalPoiRoomState: ChampionRoomState | null =
    activePoiKind &&
    (activePoiKind === 'campfire' ||
      activePoiKind === 'merchant' ||
      activePoiKind === 'rune_forge' ||
      activePoiKind === 'event')
      ? {
          ...roomState,
          phase: activePoiKind,
        }
      : null;

  const myBagCount =
    (me?.runeInventory?.length ?? 0) +
    (me?.items?.reduce((s, it) => s + it.quantity, 0) ?? 0) +
    (me?.gearInventoryIds?.length ?? 0);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none overflow-hidden">
      {/* TOP-LEFT: Compact Diablo-style Party Portraits */}
      <div className="pointer-events-auto absolute top-2 left-2 flex flex-col gap-1.5">
        {roomState.playerOrder.map((sid) => {
          const p = roomState.players[sid];
          if (!p) return null;
          const av = floor.players[sid];
          const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
          const isMe = sid === roomState.viewerSeatId;
          return (
            <div
              key={sid}
              className={`flex items-center gap-1.5 pr-2 pl-1 py-0.5 rounded-full border backdrop-blur-sm ${
                isMe
                  ? 'border-[#F4D98B]/80 bg-[#14100E]/85'
                  : 'border-[#A6834B]/40 bg-[#0F0C0B]/75'
              }`}
            >
              <div className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden border border-[#C9A66B]/70 bg-[#1B1514] shrink-0">
                {p.artUrl ? (
                  <img
                    src={p.artUrl}
                    alt={p.championName}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] font-gothic text-[#F4D98B]">
                    {p.championName.slice(0, 1)}
                  </div>
                )}
                {av?.sneaking && (
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#6D28D9] border border-white flex items-center justify-center">
                    <EyeOff className="w-2 h-2 text-white" />
                  </span>
                )}
              </div>
              <div className="w-20 sm:w-24 min-w-0">
                <div className="flex items-center justify-between gap-1 leading-tight">
                  <span className="text-[9px] font-display text-[#FFFDF7] truncate">
                    {p.playerName}
                  </span>
                  {(() => {
                    const shownPing = isMe ? (pingMs ?? p.pingMs) : p.pingMs;
                    if (typeof shownPing !== 'number') return null;
                    const pCls =
                      shownPing < 80
                        ? 'text-[#86EFAC]'
                        : shownPing < 160
                          ? 'text-[#FDE047]'
                          : 'text-[#FCA5A5]';
                    return (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[8px] font-mono shrink-0 ${pCls}`}
                        title={`Ping ${p.playerName}: ${shownPing}ms`}
                      >
                        <Wifi className="w-2 h-2" />
                        {shownPing}ms
                      </span>
                    );
                  })()}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#1C1615] border border-[#7E2422]/60 overflow-hidden mt-0.5">
                  <div
                    style={{ width: `${hpPct}%` }}
                    className="h-full bg-gradient-to-r from-[#7E2422] to-[#EF4444]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* TOP-RIGHT: Minimap + 1-line Objective */}
      <div className="pointer-events-auto absolute top-2 right-2 flex flex-col items-end gap-1">
        <div className="relative rounded-sm border-2 border-[#A6834B]/70 bg-[#0B0909]/90 p-0.5 shadow-xl">
          <canvas
            ref={minimapRef}
            width={132}
            height={96}
            className="w-[104px] h-[76px] sm:w-[132px] sm:h-[96px] block"
            style={{ imageRendering: 'pixelated' }}
          />
          <span className="absolute top-1 left-1 px-1 rounded-sm bg-black/75 text-[8px] font-mono text-[#F4D98B]">
            F{floor.floorNumber}/{floor.totalFloors}
          </span>
        </div>
        <div className="px-2 py-0.5 rounded-sm bg-[#120E0D]/85 border border-[#A6834B]/45 text-[9px] font-display uppercase tracking-wider text-[#F4D98B] flex items-center gap-1.5">
          <DoorOpen className="w-3 h-3 text-[#818CF8]" />
          <span>
            {floor.nodeType === 'boss' ||
            floor.nodeType === 'late_boss' ||
            floor.nodeType === 'mid_boss'
              ? 'Cari Altar Boss'
              : 'Temukan Portal'}
          </span>
        </div>

        {/* Co-op Portal Ready Counter (shows when teammate is waiting at Exit Portal) */}
        {(() => {
          const livingConnected = roomState.playerOrder.filter((sid) => {
            const p = roomState.players[sid];
            return Boolean(p && p.connected && !p.downed);
          });
          const readyMap = latestTickRef.current?.portalReadySeats ?? floor.portalReadySeats ?? {};
          const readyCount = livingConnected.filter((sid) => Boolean(readyMap[sid])).length;
          if (livingConnected.length <= 1 || readyCount === 0) return null;
          return (
            <div className="px-2 py-0.5 rounded-sm bg-[#1E1B4B]/90 border border-[#818CF8]/75 text-[9px] font-mono text-[#E0E7FF] animate-pulse">
              Portal: {readyCount}/{livingConnected.length} Siap
            </div>
          );
        })()}

        {/* Ultra-compact Functional Utility Strip (Log, Chat, Audio, Orientation) */}
        <div className="flex items-center gap-1 mt-0.5">
          <button
            type="button"
            onClick={() => {
              setLogOpen((v) => !v);
              setChatOpen(false);
              setMenuOpen(false);
            }}
            className={`p-1.5 rounded-sm border backdrop-blur-sm cursor-pointer ${
              logOpen
                ? 'border-[#F4D98B] bg-[#362614]/90 text-[#F4D98B]'
                : 'border-[#A6834B]/45 bg-[#120E0D]/85 text-[#EFE6D5]/85 hover:border-[#F4D98B]'
            }`}
            title="Log Ekspedisi & Loot"
          >
            <ScrollText className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setChatOpen((v) => !v);
              setLogOpen(false);
              setMenuOpen(false);
            }}
            className={`p-1.5 rounded-sm border backdrop-blur-sm cursor-pointer ${
              chatOpen
                ? 'border-[#F4D98B] bg-[#362614]/90 text-[#F4D98B]'
                : 'border-[#A6834B]/45 bg-[#120E0D]/85 text-[#EFE6D5]/85 hover:border-[#F4D98B]'
            }`}
            title="Pesan Cepat Party"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = sfx.toggleMuted();
              setMuted(next);
            }}
            className="p-1.5 rounded-sm border border-[#A6834B]/45 bg-[#120E0D]/85 text-[#EFE6D5]/85 hover:border-[#F4D98B] backdrop-blur-sm cursor-pointer"
            title={muted ? 'Nyalakan Audio' : 'Bisukan Audio'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-[#FCA5A5]" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <ScreenOrientationControl />
        </div>
      </div>

      {/* FLOATING ITEM / LOOT TOAST FEED (Auto-fades in 4.2s) */}
      {(lootToasts.length > 0 || latestEmote) && !activePoiKind && !encounterPull && (
        <div className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 max-w-[82vw] sm:max-w-[460px]">
          {latestEmote && (
            <div className="px-2.5 py-1 rounded-sm border border-[#60A5FA]/70 bg-[#0F172A]/90 text-[10px] text-[#E0F2FE] shadow-lg backdrop-blur-sm truncate max-w-full">
              <span className="font-display text-[#93C5FD] mr-1">{latestEmote.senderName}:</span>
              {latestEmote.text}
            </div>
          )}
          {lootToasts.map((t) => {
            const isLoot =
              t.text.includes('LOOT') ||
              t.text.includes('Gold') ||
              t.text.includes('Item') ||
              t.text.includes('Rune') ||
              t.text.includes('membeli');
            return (
              <div
                key={t.id}
                className={`px-2.5 py-1 rounded-sm border text-[10px] shadow-lg backdrop-blur-sm flex items-center gap-1.5 max-w-full ${
                  isLoot
                    ? 'border-[#F4D98B]/80 bg-[#23190E]/92 text-[#FEF3C7]'
                    : 'border-[#A6834B]/50 bg-[#14100E]/88 text-[#EFE6D5]'
                }`}
              >
                {isLoot && <Sparkles className="w-3 h-3 text-[#FACC15] shrink-0" />}
                <span className="truncate">{t.text}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* LEFT-BOTTOM TOUCH JOYSTICK ZONE */}
      <div
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto absolute bottom-0 left-0 w-[42vw] max-w-[230px] h-[44vh] max-h-[210px] touch-none"
      >
        {joyActive ? (
          <div
            style={{
              left: joyActive.originX - 42,
              top: joyActive.originY - 42,
            }}
            className="fixed w-[84px] h-[84px] rounded-full border-2 border-[#F4D98B]/50 bg-[#14100E]/45 flex items-center justify-center pointer-events-none"
          >
            <div
              style={{
                transform: `translate(${joyActive.dx}px, ${joyActive.dy}px)`,
              }}
              className="w-9 h-9 rounded-full bg-[#F4D98B]/80 border border-white/60 shadow-lg"
            />
          </div>
        ) : (
          <div className="absolute bottom-4 left-4 w-16 h-16 rounded-full border border-[#C9A66B]/30 bg-[#14100E]/35 flex items-center justify-center text-[8px] font-display uppercase text-[#C9A66B]/55 pointer-events-none">
            Gerak
          </div>
        )}
      </div>

      {/* BOTTOM-CENTER: Ultra-slim HP / Gold / Menu Bar */}
      <div className="pointer-events-auto absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#A6834B]/60 bg-[#120E0D]/90 shadow-xl">
        {me && (
          <>
            <span className="text-[10px] font-mono text-[#FCA5A5] font-bold">
              HP {me.hp.toLocaleString('id-ID')}
            </span>
            <span className="text-[#A6834B]/40">·</span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#F4D98B]">
              <Coins className="w-3 h-3" />
              {me.gold}
            </span>
            {(me.vaultKeys ?? 0) > 0 && (
              <>
                <span className="text-[#A6834B]/40">·</span>
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#E879F9] font-bold"
                  title="Kunci Brankas Rahasia"
                >
                  <KeyRound className="w-3 h-3" />
                  {me.vaultKeys}
                </span>
              </>
            )}
          </>
        )}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="ml-1 p-1 rounded-full border border-[#A6834B]/45 bg-[#1B1514] text-[#EFE6D5] hover:border-[#F4D98B] cursor-pointer"
          title="Menu"
        >
          <Menu className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* BOTTOM-RIGHT: Tactile Circular Game Buttons (BATU, DASH, TAS, SNEAK, AKSI) */}
      <div className="pointer-events-auto absolute bottom-3 right-3 flex items-end gap-1.5 sm:gap-2">
        {onDistract && (
          <button
            type="button"
            disabled={distractCdSec > 0}
            onClick={onDistract}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex flex-col items-center justify-center shadow-lg active:scale-95 ${
              distractCdSec > 0
                ? 'border-[#3C332B] bg-[#141110]/85 text-[#EFE6D5]/40 cursor-not-allowed'
                : 'border-[#FACC15]/70 bg-[#211A0E]/90 text-[#FEF08A] cursor-pointer'
            }`}
            title="Lempar Batu / Pancing Musuh [F]"
          >
            {distractCdSec > 0 ? (
              <span className="text-[10px] font-mono font-bold">{distractCdSec}s</span>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span className="text-[6.5px] font-display uppercase">Batu</span>
              </>
            )}
          </button>
        )}

        {onDash && (
          <button
            type="button"
            disabled={dashCdSec > 0}
            onClick={onDash}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex flex-col items-center justify-center shadow-lg active:scale-95 ${
              dashCdSec > 0
                ? 'border-[#3C332B] bg-[#141110]/85 text-[#EFE6D5]/40 cursor-not-allowed'
                : 'border-[#38BDF8]/75 bg-[#0F1E2E]/90 text-[#BAE6FD] cursor-pointer'
            }`}
            title="Dash / Roll [Q]"
          >
            {dashCdSec > 0 ? (
              <span className="text-[10px] font-mono font-bold">{dashCdSec}s</span>
            ) : (
              <>
                {isSneaking ? <Zap className="w-3.5 h-3.5" /> : <Wind className="w-3.5 h-3.5" />}
                <span className="text-[6.5px] font-display uppercase">Dash</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenInventory('deck')}
          className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#C084FC]/70 bg-[#1B1322]/90 text-[#E9D5FF] flex flex-col items-center justify-center shadow-lg active:scale-95 cursor-pointer"
          title="Deck & Passive"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="text-[6.5px] font-display uppercase">Deck</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenInventory('runes')}
          className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#60A5FA]/70 bg-[#121D29]/90 text-[#BAE6FD] flex flex-col items-center justify-center shadow-lg active:scale-95 cursor-pointer"
          title="Koleksi & Tree Rune"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="text-[6.5px] font-display uppercase">Rune</span>
          {(me?.runeInventory?.length ?? 0) > 0 && (
            <span className="absolute -top-1 -right-1 px-1 rounded-full bg-[#1D4ED8] border border-[#BAE6FD] text-[8px] font-mono text-white">
              {me!.runeInventory!.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenInventory('gear')}
          className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-[#C9A66B]/70 bg-[#161211]/90 text-[#F4D98B] flex flex-col items-center justify-center shadow-lg active:scale-95 cursor-pointer"
          title="Backpack & Equipment"
        >
          <Backpack className="w-4 h-4" />
          <span className="text-[7px] font-display uppercase">Tas</span>
          {myBagCount > 0 && (
            <span className="absolute -top-1 -right-1 px-1 rounded-full bg-[#7E2422] border border-[#F4D98B] text-[8px] font-mono text-white">
              {myBagCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleSneak}
          className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-95 cursor-pointer transition-colors ${
            isSneaking
              ? 'border-[#C084FC] bg-[#3B0764]/95 text-[#F3E8FF] shadow-[0_0_16px_rgba(192,132,252,0.55)]'
              : 'border-[#A6834B]/70 bg-[#161211]/90 text-[#EFE6D5]'
          }`}
          title="Sneak / Menyelinap [C / Shift]"
        >
          {isSneaking ? <EyeOff className="w-4 h-4" /> : <Footprints className="w-4 h-4" />}
          <span className="text-[7px] font-display uppercase">Sneak</span>
        </button>

        <button
          type="button"
          onClick={onInteract}
          className="w-14 h-14 sm:w-15 sm:h-15 rounded-full border-2 border-[#F4D98B] bg-gradient-to-b from-[#6B1D1B] to-[#3B0D0C] text-[#FFFDF7] flex flex-col items-center justify-center shadow-[0_0_20px_rgba(126,36,34,0.6)] active:scale-95 cursor-pointer"
          title="Interaksi / Ambush [E / Space]"
        >
          {isSneaking ? <Swords className="w-5 h-5" /> : <Hand className="w-5 h-5" />}
          <span className="text-[7.5px] font-display uppercase font-bold">
            {isSneaking ? 'Ambush' : 'Aksi'}
          </span>
        </button>
      </div>

      {/* COMPACT LOG DRAWER */}
      {logOpen && (
        <div className="pointer-events-auto absolute top-32 right-2 w-64 sm:w-72 max-h-48 rounded-sm border border-[#C9A66B]/65 bg-[#120E0D]/95 p-2 shadow-2xl flex flex-col">
          <div className="flex items-center justify-between text-[10px] font-display uppercase text-[#F4D98B] pb-1 border-b border-white/10">
            <span>Log Loot &amp; Ekspedisi</span>
            <button type="button" onClick={() => setLogOpen(false)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto slim-scroll space-y-1 pt-1 text-[10px]">
            {(roomState.combatLog ?? []).slice(-18).reverse().map((entry) => (
              <div
                key={entry.id}
                className={`px-1.5 py-0.5 rounded-sm leading-snug ${
                  entry.text.includes('LOOT') || entry.text.includes('Gold') || entry.text.includes('Rune')
                    ? 'bg-[#251A0F] text-[#FEF08A] border-l-2 border-[#F4D98B]'
                    : 'text-[#EFE6D5]/80'
                }`}
              >
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMPACT QUICK CHAT / EMOTE POPUP */}
      {chatOpen && (
        <div className="pointer-events-auto absolute top-32 right-2 w-56 rounded-sm border border-[#C9A66B]/65 bg-[#120E0D]/95 p-2 shadow-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-display uppercase text-[#F4D98B] pb-1 border-b border-white/10">
            <span>Sinyal Cepat Party</span>
            <button type="button" onClick={() => setChatOpen(false)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {QUICK_DUNGEON_EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onSendEmote?.(em.id, em.text);
                  setChatOpen(false);
                }}
                className="px-2 py-1.5 rounded-sm border border-[#A6834B]/45 bg-[#1C1614] hover:border-[#F4D98B] text-[9.5px] font-display text-[#FFFDF7] cursor-pointer"
              >
                {em.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* COMPACT MENU POPUP */}
      {menuOpen && (
        <div className="pointer-events-auto absolute bottom-14 left-1/2 -translate-x-1/2 w-52 rounded-sm border border-[#C9A66B]/70 bg-[#14100E]/95 p-2 shadow-2xl flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-display uppercase text-[#F4D98B] px-1">
            <span>Room {roomState.roomCode}</span>
            <button type="button" onClick={() => setMenuOpen(false)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-[9px] text-[#EFE6D5]/75 px-1">
            PC: WASD · C Sneak · Q Dash · F Batu · E Aksi
          </div>
          {isSolo && onSaveAndExitSolo && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onSaveAndExitSolo();
              }}
              className="w-full py-1.5 px-2 rounded-sm border border-[#60A5FA]/50 bg-[#101C2C] text-[10px] font-display uppercase text-[#BAE6FD] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Save className="w-3 h-3" /> Simpan &amp; Keluar Solo
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onReturnLobby();
              }}
              className="w-full py-1.5 px-2 rounded-sm border border-[#A6834B]/45 bg-[#1E1715] text-[10px] font-display uppercase text-[#F4D98B] hover:border-[#F4D98B] cursor-pointer"
            >
              Kembali ke Lobi
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onLeaveRoom();
            }}
            className="w-full py-1.5 px-2 rounded-sm border border-[#F43F5E]/50 bg-[#2C1014] text-[10px] font-display uppercase text-[#FECACA] flex items-center justify-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3 h-3" /> Keluar Room
          </button>
        </div>
      )}

      {/* ALBION-STYLE PERSONAL POI DRAWER (Only opens for THIS player while others keep walking!) */}
      {personalPoiRoomState && !encounterPull && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] flex flex-col">
          <div className="shrink-0 flex items-center justify-between px-3 py-1.5 bg-[#120E0D] border-b border-[#C9A66B]/60">
            <span className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B]">
              Interaksi Mandiri · Pemain lain tetap bergerak di Dungeon
            </span>
            <button
              type="button"
              onClick={onClosePoi}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#F4D98B]/70 bg-[#2A1D16] text-[10px] font-display uppercase text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-3 h-3" /> Kembali ke Dungeon
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <ExpeditionNodeOverlay
              state={personalPoiRoomState}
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
              isDungeonPoi
              onProceedToPaths={onClosePoi}
              onChoosePath={onChoosePath}
              onCampfireAction={onCampfireAction}
              onMerchantBuy={onMerchantBuy}
              onRuneForgeApply={onRuneForgeApply}
              onRuneForgeUnsocket={onRuneForgeUnsocket}
              onRuneForgeFuseOnCard={onRuneForgeFuseOnCard}
              onEventChoice={onEventChoice}
              onToggleNodeReady={onToggleNodeReady}
              onOpenInventory={() => onOpenInventory('gear')}
              onShareGold={onShareGold}
            />
          </div>
        </div>
      )}

      {/* GLOBAL ENCOUNTER PULL OVERLAY (Any 1 player caught -> pulls ENTIRE party into Battle!) */}
      {encounterPull && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#1A0508]/75 backdrop-blur-[2px] animate-pulse">
          <div className="px-6 py-4 rounded-sm border-2 border-[#F43F5E] bg-[#140B0C]/95 text-center shadow-[0_0_50px_rgba(244,63,94,0.65)] max-w-[90vw]">
            <div className="inline-flex items-center gap-1.5 text-xs font-display uppercase tracking-[0.22em] text-[#FDA4AF]">
              <ShieldAlert className="w-4 h-4" />
              {encounterPull.mode === 'ambush'
                ? 'AMBUSH! FIRST STRIKE'
                : encounterPull.mode === 'boss'
                  ? 'BOSS ENCOUNTER'
                  : 'TERTANGKAP! PARTY DITARIK'}
            </div>
            <div className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7] mt-1">
              {encounterPull.enemyName}
            </div>
            <div className="text-xs font-quill italic text-[#EFE6D5]/85 mt-1">
              {encounterPull.mode === 'ambush'
                ? `${encounterPull.caughtPlayerName} menyergap dari belakang! (+1 Energy & musuh Vulnerable)`
                : `${encounterPull.caughtPlayerName} terdeteksi! Seluruh party ditarik paksa ke arena pertarungan...`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
