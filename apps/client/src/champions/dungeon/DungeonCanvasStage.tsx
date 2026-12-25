import { useEffect, useMemo, useRef } from 'react';
import {
  computeVisionConePolygon,
  getDungeonTileAt,
  type ChampionRoomState,
  type DungeonBiome,
  type DungeonDirection,
  type DungeonEncounterPull,
  type DungeonFloorState,
  type DungeonTickPayload,
  type PixelSpriteAsset,
} from '@aetherboard/shared';
import {
  drawCustomPixelSprite,
  drawProceduralEnemySprite,
  drawProceduralHeroSprite,
  drawProceduralPoiSprite,
} from './pixelSpriteAtlas';
import { sfx } from '../../audio/sfx';
import { useGameSettings } from '../../utils/gameSettings';

const TILE_PX = 36;

interface LerpEntity {
  x: number;
  y: number;
  tx: number;
  ty: number;
  facingAngle?: number;
  dir?: DungeonDirection;
  moving?: boolean;
  sneaking?: boolean;
  slowed?: boolean;
  dashing?: boolean;
  alertPct?: number;
  state?: 'patrol' | 'alert' | 'chasing' | 'cleared';
}

export interface DungeonCanvasStageProps {
  roomState: ChampionRoomState;
  floor: DungeonFloorState;
  pixelSprites: PixelSpriteAsset[];
  latestTickRef: React.MutableRefObject<DungeonTickPayload | null>;
  revealedSetRef: React.MutableRefObject<Uint8Array>;
  encounterPull: DungeonEncounterPull | null;
  onMoveInput: (payload: {
    vx: number;
    vy: number;
    sneaking?: boolean;
    targetX?: number;
    targetY?: number;
  }) => void;
  onToggleSneak: () => void;
  onInteract: () => void;
  onDash?: () => void;
  onDistract?: () => void;
  joystickVecRef: React.MutableRefObject<{ vx: number; vy: number }>;
}

const BIOME_PALETTES: Record<
  DungeonBiome,
  {
    void: string;
    floor: string;
    corridor: string;
    bevelA: string;
    bevelB: string;
    grout: string;
    pebble: string;
    wallCap: string;
    wallFace: string;
    wallBrick: string;
    wallBack: string;
    wallBackHi: string;
    torchGlowA: string;
    torchGlowB: string;
    torchFlame: string;
    motePrimary: string;
    moteAccent: string;
  }
> = {
  gothic: {
    void: '#070607',
    floor: '#231D1B',
    corridor: '#1C1817',
    bevelA: '#2A221F',
    bevelB: '#1A1514',
    grout: '#14100F',
    pebble: '#332924',
    wallCap: '#3A2E2B',
    wallFace: '#2B2220',
    wallBrick: '#4B3C35',
    wallBack: '#221C1B',
    wallBackHi: '#302725',
    torchGlowA: 'rgba(251, 146, 60, 0.28)',
    torchGlowB: 'rgba(234, 88, 12, 0.1)',
    torchFlame: '#F97316',
    motePrimary: '239, 230, 213',
    moteAccent: '251, 146, 60',
  },
  lovecraft: {
    void: '#050809',
    floor: '#172321',
    corridor: '#111B1A',
    bevelA: '#1E2E2B',
    bevelB: '#121D1B',
    grout: '#0C1413',
    pebble: '#2D4A42',
    wallCap: '#2B3E3B',
    wallFace: '#1D2C2A',
    wallBrick: '#3A534E',
    wallBack: '#152120',
    wallBackHi: '#223432',
    torchGlowA: 'rgba(168, 85, 247, 0.3)',
    torchGlowB: 'rgba(52, 211, 153, 0.1)',
    torchFlame: '#C084FC',
    motePrimary: '167, 243, 208',
    moteAccent: '192, 132, 252',
  },
  frost: {
    void: '#050911',
    floor: '#1B2736',
    corridor: '#151F2C',
    bevelA: '#223244',
    bevelB: '#15202D',
    grout: '#0E1621',
    pebble: '#3B5672',
    wallCap: '#384F6B',
    wallFace: '#24364B',
    wallBrick: '#4E6B8C',
    wallBack: '#1A2738',
    wallBackHi: '#2C4159',
    torchGlowA: 'rgba(56, 189, 248, 0.28)',
    torchGlowB: 'rgba(14, 165, 233, 0.1)',
    torchFlame: '#38BDF8',
    motePrimary: '224, 242, 254',
    moteAccent: '125, 211, 252',
  },
  cosmic: {
    void: '#06050D',
    floor: '#1B162C',
    corridor: '#141022',
    bevelA: '#241D3A',
    bevelB: '#151124',
    grout: '#0D0A18',
    pebble: '#433878',
    wallCap: '#3A2E63',
    wallFace: '#251D42',
    wallBrick: '#52418A',
    wallBack: '#1B1530',
    wallBackHi: '#2E2452',
    torchGlowA: 'rgba(129, 140, 248, 0.3)',
    torchGlowB: 'rgba(232, 121, 249, 0.1)',
    torchFlame: '#818CF8',
    motePrimary: '224, 231, 255',
    moteAccent: '232, 121, 249',
  },
  crimson: {
    void: '#0A0406',
    floor: '#291719',
    corridor: '#211214',
    bevelA: '#341D20',
    bevelB: '#1E1012',
    grout: '#150B0D',
    pebble: '#57282D',
    wallCap: '#4A2428',
    wallFace: '#33181B',
    wallBrick: '#663238',
    wallBack: '#261315',
    wallBackHi: '#3D1E22',
    torchGlowA: 'rgba(244, 63, 94, 0.28)',
    torchGlowB: 'rgba(251, 146, 60, 0.1)',
    torchFlame: '#FB7185',
    motePrimary: '254, 205, 211',
    moteAccent: '251, 146, 60',
  },
};

/** Builds an offscreen static canvas of the entire dungeon's floor & wall tiles (painted once per floor). */
function buildStaticTileCanvas(floor: DungeonFloorState): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = floor.width * TILE_PX;
  c.height = floor.height * TILE_PX;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;
  const pal = BIOME_PALETTES[floor.biome ?? 'gothic'] ?? BIOME_PALETTES.gothic;

  // Void backdrop
  ctx.fillStyle = pal.void;
  ctx.fillRect(0, 0, c.width, c.height);

  for (let ty = 0; ty < floor.height; ty++) {
    for (let tx = 0; tx < floor.width; tx++) {
      const code = getDungeonTileAt(floor.tiles, floor.width, floor.height, tx, ty);
      const px = tx * TILE_PX;
      const py = ty * TILE_PX;
      const hash = ((tx * 73856093) ^ (ty * 19349663)) & 0xff;

      if (code === '.' || code === 'C' || code === 'D') {
        ctx.fillStyle = code === 'C' ? pal.corridor : pal.floor;
        ctx.fillRect(px, py, TILE_PX, TILE_PX);

        ctx.fillStyle = hash % 3 === 0 ? pal.bevelA : pal.bevelB;
        ctx.fillRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4);
        ctx.fillStyle = pal.grout;
        ctx.fillRect(px, py + TILE_PX - 2, TILE_PX, 2);
        ctx.fillRect(px + TILE_PX - 2, py, 2, TILE_PX);

        if (hash % 11 === 0) {
          ctx.fillStyle = pal.pebble;
          ctx.fillRect(px + 8 + (hash % 12), py + 8 + ((hash >> 3) % 12), 4, 3);
        }
      } else if (code === 'W') {
        const below = getDungeonTileAt(floor.tiles, floor.width, floor.height, tx, ty + 1);
        const isFrontWall = below === '.' || below === 'C' || below === 'D';
        ctx.fillStyle = pal.grout;
        ctx.fillRect(px, py, TILE_PX, TILE_PX);

        if (isFrontWall) {
          ctx.fillStyle = pal.wallCap;
          ctx.fillRect(px, py, TILE_PX, 12);
          ctx.fillStyle = pal.wallFace;
          ctx.fillRect(px, py + 12, TILE_PX, TILE_PX - 12);
          ctx.fillStyle = pal.wallBrick;
          ctx.fillRect(px + 2, py + 14, 14, 6);
          ctx.fillRect(px + 20, py + 14, 14, 6);
          ctx.fillRect(px + 10, py + 24, 16, 8);
          ctx.fillStyle = pal.void;
          ctx.fillRect(px, py + TILE_PX - 2, TILE_PX, 2);
        } else {
          ctx.fillStyle = pal.wallBack;
          ctx.fillRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4);
          ctx.fillStyle = pal.wallBackHi;
          ctx.fillRect(px + 4, py + 4, TILE_PX - 8, 6);
        }
      }
    }
  }

  return c;
}

export function DungeonCanvasStage({
  roomState,
  floor,
  pixelSprites,
  latestTickRef,
  revealedSetRef,
  encounterPull,
  onMoveInput,
  onToggleSneak,
  onInteract,
  onDash,
  onDistract,
  joystickVecRef,
}: DungeonCanvasStageProps) {
  const { settings } = useGameSettings();
  const isLowGfx = settings.graphicsQuality === 'low';
  const lowGfxRef = useRef(isLowGfx);
  lowGfxRef.current = isLowGfx;
  const fpsCapRef = useRef(settings.fpsCap);
  fpsCapRef.current = settings.fpsCap;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const lerpPlayersRef = useRef<Map<string, LerpEntity>>(new Map());
  const lerpEnemiesRef = useRef<Map<string, LerpEntity>>(new Map());
  const camRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastSentVecRef = useRef<{ vx: number; vy: number; sentAt: number }>({
    vx: 0,
    vy: 0,
    sentAt: 0,
  });
  const worldPopupsRef = useRef<
    Array<{ id: string; x: number; y: number; text: string; color: string; bornAt: number }>
  >([]);
  const seenPopupLogIdsRef = useRef<Set<string>>(new Set());

  // Trigger Dungeon SFX + floating canvas popups on fresh loot/trap/heal events
  useEffect(() => {
    const logs = roomState.combatLog ?? [];
    if (seenPopupLogIdsRef.current.size === 0 && logs.length > 0) {
      logs.forEach((l) => seenPopupLogIdsRef.current.add(l.id));
      return;
    }
    const fresh = logs.filter((l) => !seenPopupLogIdsRef.current.has(l.id));
    if (fresh.length === 0) return;
    const myLerp =
      lerpPlayersRef.current.get(roomState.viewerSeatId) ??
      lerpPlayersRef.current.values().next().value;
    const px = myLerp?.x ?? 0;
    const py = myLerp?.y ?? 0;
    const now = performance.now();

    for (const entry of fresh.slice(-3)) {
      seenPopupLogIdsRef.current.add(entry.id);
      const txt = entry.text;
      if (txt.includes('JEBAKAN')) {
        sfx.playDungeonTrap(false);
        worldPopupsRef.current.push({
          id: entry.id,
          x: px,
          y: py - 0.6,
          text: txt.includes('ALARM') ? 'ALARM! · SLOW!' : 'JEBAKAN! · SLOW!',
          color: '#FB7185',
          bornAt: now,
        });
      } else if (txt.includes('menjinakkan jebakan')) {
        sfx.playDungeonTrap(true);
        worldPopupsRef.current.push({
          id: entry.id,
          x: px,
          y: py - 0.6,
          text: '+25G · JINAKKAN!',
          color: '#A78BFA',
          bornAt: now,
        });
      } else if (txt.includes('LOOT PETI') || txt.includes('LOOT PATROLI')) {
        sfx.playDungeonChest();
        worldPopupsRef.current.push({
          id: entry.id,
          x: px,
          y: py - 0.6,
          text: txt.includes('PETI') ? 'LOOT PETI!' : 'LOOT PATROLI!',
          color: '#FDE047',
          bornAt: now,
        });
      } else if (txt.includes('MATA AIR SUCI')) {
        sfx.playDungeonPortal();
        worldPopupsRef.current.push({
          id: entry.id,
          x: px,
          y: py - 0.6,
          text: '+HP · PULIH!',
          color: '#7DD3FC',
          bornAt: now,
        });
      }
    }
  }, [roomState.combatLog, roomState.viewerSeatId]);

  // Play alert SFX when encounter pull triggers & portal SFX on floor advance
  useEffect(() => {
    if (encounterPull) {
      sfx.playDungeonAlert(true);
    }
  }, [encounterPull]);

  useEffect(() => {
    if (floor.floorNumber > 1) {
      sfx.playDungeonPortal();
    }
  }, [floor.floorNumber]);

  const spriteById = useMemo(() => {
    const map = new Map<string, PixelSpriteAsset>();
    for (const sp of pixelSprites) {
      map.set(sp.id, sp);
    }
    return map;
  }, [pixelSprites]);

  // Lightweight ambient floating dust motes / embers (pure screen-space, 28 particles)
  const ambientMotes = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        x: ((i * 97) % 100) / 100,
        y: ((i * 53) % 100) / 100,
        vx: (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 5) * 0.003),
        vy: -0.012 - (i % 4) * 0.004,
        size: i % 3 === 0 ? 2 : 1.5,
        ember: i % 4 === 0,
        phase: i * 0.7,
      })),
    []
  );

  const staticTilesCanvas = useMemo(() => buildStaticTileCanvas(floor), [floor.floorNumber, floor.seed, floor.tiles]);

  // Keep dynamic props in refs so the main canvas rAF loop NEVER tears down/restarts on teammate state broadcasts!
  const floorRef = useRef(floor);
  floorRef.current = floor;
  const viewerSeatIdRef = useRef(roomState.viewerSeatId);
  viewerSeatIdRef.current = roomState.viewerSeatId;
  const spriteByIdRef = useRef(spriteById);
  spriteByIdRef.current = spriteById;
  const staticTilesCanvasRef = useRef(staticTilesCanvas);
  staticTilesCanvasRef.current = staticTilesCanvas;
  const lastInteractAtRef = useRef(0);

  // Seed initial lerp positions when floor changes
  useEffect(() => {
    const pMap = new Map<string, LerpEntity>();
    for (const av of Object.values(floor.players)) {
      pMap.set(av.seatId, {
        x: av.x,
        y: av.y,
        tx: av.x,
        ty: av.y,
        dir: av.dir,
        moving: av.moving,
        sneaking: av.sneaking,
      });
    }
    lerpPlayersRef.current = pMap;

    const eMap = new Map<string, LerpEntity>();
    for (const en of floor.enemyPacks) {
      eMap.set(en.id, {
        x: en.x,
        y: en.y,
        tx: en.x,
        ty: en.y,
        facingAngle: en.facingAngle,
        state: en.state,
        alertPct: en.alertPct,
      });
    }
    lerpEnemiesRef.current = eMap;

    const myAv = floor.players[roomState.viewerSeatId] ?? Object.values(floor.players)[0];
    if (myAv) {
      camRef.current = { x: myAv.x * TILE_PX, y: myAv.y * TILE_PX };
    }
  }, [floor.floorNumber, floor.seed, roomState.viewerSeatId]);

  // Keyboard controls (PC: WASD/Arrows, Shift/C = Sneak, E/Space = Interact)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
      } else if (k === 'c' || k === 'shift') {
        if (!e.repeat) onToggleSneak();
      } else if (k === 'q') {
        if (!e.repeat) onDash?.();
      } else if (k === 'f') {
        if (!e.repeat) onDistract?.();
      } else if (k === 'e' || k === ' ') {
        if (!e.repeat) {
          e.preventDefault();
          const now = performance.now();
          if (now - lastInteractAtRef.current >= 320) {
            lastInteractAtRef.current = now;
            onInteract();
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [onDash, onDistract, onInteract, onToggleSneak]);

  // Reset all stale movement inputs on mount, unmount, and encounter pull so avatar never keeps walking
  useEffect(() => {
    keysRef.current.clear();
    joystickVecRef.current = { vx: 0, vy: 0 };
    lastSentVecRef.current = { vx: 0, vy: 0, sentAt: 0 };
    onMoveInput({ vx: 0, vy: 0 });
    return () => {
      keysRef.current.clear();
      joystickVecRef.current = { vx: 0, vy: 0 };
    };
  }, [encounterPull, floor.floorNumber, joystickVecRef, onMoveInput]);

  // Input polling loop (15 Hz) combining keyboard + mobile virtual joystick
  useEffect(() => {
    const timer = window.setInterval(() => {
      const myAv = floor.players[roomState.viewerSeatId];
      if (myAv?.activePoiId || encounterPull) return;

      let vx = joystickVecRef.current.vx;
      let vy = joystickVecRef.current.vy;
      const ks = keysRef.current;
      if (ks.has('a') || ks.has('arrowleft')) vx -= 1;
      if (ks.has('d') || ks.has('arrowright')) vx += 1;
      if (ks.has('w') || ks.has('arrowup')) vy -= 1;
      if (ks.has('s') || ks.has('arrowdown')) vy += 1;

      const mag = Math.hypot(vx, vy);
      if (mag > 1) {
        vx /= mag;
        vy /= mag;
      }
      const rx = Math.round(vx * 100) / 100;
      const ry = Math.round(vy * 100) / 100;
      const prev = lastSentVecRef.current;
      const now = performance.now();
      const changed = Math.abs(rx - prev.vx) > 0.04 || Math.abs(ry - prev.vy) > 0.04;
      const keepAlive = (Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05) && now - prev.sentAt > 900;

      if (changed || keepAlive) {
        lastSentVecRef.current = { vx: rx, vy: ry, sentAt: now };
        onMoveInput({ vx: rx, vy: ry });
      }
    }, 85);
    return () => window.clearInterval(timer);
  }, [encounterPull, floor.players, joystickVecRef, onMoveInput, roomState.viewerSeatId]);

  // Click-to-move on canvas (PC & tap)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return; // Touch uses floating joystick
    const canvas = canvasRef.current;
    if (!canvas || encounterPull) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const worldPxX = camRef.current.x - rect.width / 2 + sx;
    const worldPxY = camRef.current.y - rect.height / 2 + sy;
    const tx = worldPxX / TILE_PX;
    const ty = worldPxY / TILE_PX;
    onMoveInput({ vx: 0, vy: 0, targetX: tx, targetY: ty });
  };

  // Main 60 FPS Canvas render loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (document.hidden) return;
      const lowQ = lowGfxRef.current;
      const targetFps = Math.max(20, Math.min(60, fpsCapRef.current || 30));
      const minIntervalMs = targetFps >= 60 ? 0 : Math.floor(1000 / targetFps) - 1;
      if (minIntervalMs > 0 && now - lastDrawTs < minIntervalMs) return;
      lastDrawTs = now;

      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const timeSec = now / 1000;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const viewW = canvas.clientWidth;
      const viewH = canvas.clientHeight;
      if (viewW <= 0 || viewH <= 0) return;
      const isMobile =
        viewW <= 900 ||
        (typeof window !== 'undefined' &&
          window.matchMedia?.('(pointer: coarse)').matches);
      const slimFx = lowQ || isMobile;
      const maxDpr = slimFx
        ? 1
        : (navigator.hardwareConcurrency || 4) <= 4
          ? 1.25
          : 1.5;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

      if (canvas.width !== Math.round(viewW * dpr) || canvas.height !== Math.round(viewH * dpr)) {
        canvas.width = Math.round(viewW * dpr);
        canvas.height = Math.round(viewH * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const floor = floorRef.current;
      const curFloor = floor;
      const curViewerSeatId = viewerSeatIdRef.current;
      const spriteById = spriteByIdRef.current;
      const curStaticTiles = staticTilesCanvasRef.current;

      // Ingest latest server tick targets
      const tick = latestTickRef.current;
      if (tick && tick.floorNumber === curFloor.floorNumber) {
        for (const [sid, p] of Object.entries(tick.players)) {
          const cur = lerpPlayersRef.current.get(sid);
          if (cur) {
            cur.tx = p.x;
            cur.ty = p.y;
            cur.dir = p.dir;
            cur.moving = p.moving;
            cur.sneaking = p.sneaking;
            cur.slowed = Boolean(p.slowed);
            cur.dashing = Boolean(p.dashing);
          } else {
            lerpPlayersRef.current.set(sid, {
              x: p.x,
              y: p.y,
              tx: p.x,
              ty: p.y,
              dir: p.dir,
              moving: p.moving,
              sneaking: p.sneaking,
              slowed: Boolean(p.slowed),
              dashing: Boolean(p.dashing),
            });
          }
        }
        for (const e of tick.enemies) {
          const cur = lerpEnemiesRef.current.get(e.id);
          if (cur) {
            cur.tx = e.x;
            cur.ty = e.y;
            cur.facingAngle = e.facingAngle;
            cur.state = e.state;
            cur.alertPct = e.alertPct;
          }
        }
      }

      // Frame-rate-independent smooth exponential lerp (butter smooth at 24/30/45/60 FPS!)
      const lerpAlpha = 1 - Math.exp(-16 * dt);
      for (const ent of lerpPlayersRef.current.values()) {
        const ddx = ent.tx - ent.x;
        const ddy = ent.ty - ent.y;
        if (ddx * ddx + ddy * ddy > 36) {
          ent.x = ent.tx;
          ent.y = ent.ty;
        } else {
          ent.x += ddx * lerpAlpha;
          ent.y += ddy * lerpAlpha;
        }
      }
      for (const ent of lerpEnemiesRef.current.values()) {
        ent.x += (ent.tx - ent.x) * lerpAlpha;
        ent.y += (ent.ty - ent.y) * lerpAlpha;
      }

      // Camera follows local player smoothly (frame-rate independent)
      const myLerp =
        lerpPlayersRef.current.get(curViewerSeatId) ??
        lerpPlayersRef.current.values().next().value;
      if (myLerp) {
        const targetCamX = myLerp.x * TILE_PX;
        const targetCamY = myLerp.y * TILE_PX;
        const camAlpha = 1 - Math.exp(-12 * dt);
        camRef.current.x += (targetCamX - camRef.current.x) * camAlpha;
        camRef.current.y += (targetCamY - camRef.current.y) * camAlpha;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#070607';
      ctx.fillRect(0, 0, viewW, viewH);

      const offsetX = Math.round(viewW / 2 - camRef.current.x);
      const offsetY = Math.round(viewH / 2 - camRef.current.y);
      ctx.translate(offsetX, offsetY);

      // 1. Static pre-rendered dungeon tiles
      ctx.drawImage(curStaticTiles, 0, 0);

      const revealed = revealedSetRef.current;
      const isTileRevealed = (wx: number, wy: number): boolean => {
        const tx = Math.floor(wx);
        const ty = Math.floor(wy);
        if (tx < 0 || ty < 0 || tx >= floor.width || ty >= floor.height) return false;
        return revealed[ty * floor.width + tx] === 1;
      };

      // 2. Enemy Vision Cones (only for revealed & non-cleared enemies)
      for (const pack of floor.enemyPacks) {
        const ent = lerpEnemiesRef.current.get(pack.id);
        const state = ent?.state ?? pack.state;
        if (state === 'cleared') continue;
        const ex = ent?.x ?? pack.x;
        const ey = ent?.y ?? pack.y;
        if (!isTileRevealed(ex, ey)) continue;

        const facing = ent?.facingAngle ?? pack.facingAngle;
        const alertPct = ent?.alertPct ?? pack.alertPct;
        const poly = computeVisionConePolygon(
          floor.tiles,
          floor.width,
          floor.height,
          ex,
          ey,
          facing,
          pack.visionRange,
          pack.visionHalfAngle,
          slimFx ? 10 : 16
        );

        ctx.save();
        ctx.beginPath();
        poly.forEach((pt, idx) => {
          const px = pt.x * TILE_PX;
          const py = pt.y * TILE_PX;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();

        if (state === 'chasing' || alertPct >= 80) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.78)';
        } else if (state === 'alert' || alertPct > 10) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
          ctx.strokeStyle = 'rgba(252, 211, 77, 0.65)';
        } else {
          ctx.fillStyle = 'rgba(234, 179, 8, 0.14)';
          ctx.strokeStyle = 'rgba(201, 166, 107, 0.35)';
        }
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2.5 Draw Dungeon Traps (Spike plates, Alarm Runes, Poison Vents)
      for (const trap of floor.traps ?? []) {
        if (!isTileRevealed(trap.x, trap.y)) continue;
        const px = trap.x * TILE_PX;
        const py = trap.y * TILE_PX;
        ctx.save();
        if (trap.triggered) {
          ctx.globalAlpha = 0.4;
        }
        if (trap.kind === 'spike') {
          ctx.fillStyle = '#2B2423';
          ctx.fillRect(px - 10, py - 10, 20, 20);
          ctx.fillStyle = trap.triggered && !trap.disarmed ? '#F43F5E' : '#94A3B8';
          const sz = trap.triggered && !trap.disarmed ? 4 : 2;
          ctx.fillRect(px - 7, py - 7, sz, sz);
          ctx.fillRect(px + 3, py - 7, sz, sz);
          ctx.fillRect(px - 7, py + 3, sz, sz);
          ctx.fillRect(px + 3, py + 3, sz, sz);
        } else if (trap.kind === 'alarm') {
          const pulse = 0.55 + Math.sin(timeSec * 5) * 0.35;
          ctx.strokeStyle = trap.disarmed ? '#64748B' : `rgba(244, 63, 94, ${pulse})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = trap.disarmed ? '#64748B' : `rgba(251, 113, 133, ${pulse})`;
          ctx.fillRect(px - 2, py - 2, 4, 4);
        } else {
          // poison_vent
          ctx.fillStyle = '#18241B';
          ctx.fillRect(px - 9, py - 9, 18, 18);
          const puff = 0.45 + Math.sin(timeSec * 3.5 + px) * 0.35;
          ctx.fillStyle = trap.disarmed ? '#475569' : `rgba(74, 222, 128, ${puff})`;
          ctx.beginPath();
          ctx.arc(px, py - (Math.sin(timeSec * 2 + py) * 3), 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const biomePal = BIOME_PALETTES[floor.biome ?? 'gothic'] ?? BIOME_PALETTES.gothic;

      // 2.8 Flickering Wall Torches (Frustum-culled; lightweight flat glow on mobile/lowQ)
      const camLeft = camRef.current.x - viewW / 2 - 96;
      const camRight = camRef.current.x + viewW / 2 + 96;
      const camTop = camRef.current.y - viewH / 2 - 96;
      const camBottom = camRef.current.y + viewH / 2 + 96;
      for (const torch of floor.torches ?? []) {
        const px = torch.x * TILE_PX;
        const py = torch.y * TILE_PX;
        if (px < camLeft || px > camRight || py < camTop || py > camBottom) continue;
        if (!isTileRevealed(torch.x, torch.y + 0.6)) continue;
        const flicker = 0.85 + Math.sin(timeSec * 11 + px * 0.3) * 0.15;
        const glowR = TILE_PX * 2.1 * flicker;
        if (slimFx) {
          ctx.fillStyle = biomePal.torchGlowB;
          ctx.beginPath();
          ctx.arc(px, py, glowR * 0.72, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const g = ctx.createRadialGradient(px, py, 2, px, py, glowR);
          g.addColorStop(0, biomePal.torchGlowA);
          g.addColorStop(0.55, biomePal.torchGlowB);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp pixel torch bracket & dancing flame
        ctx.fillStyle = '#573B26';
        ctx.fillRect(px - 2, py - 2, 4, 7);
        ctx.fillStyle = biomePal.torchFlame;
        ctx.fillRect(px - 3, py - 7 - (flicker > 0.92 ? 1 : 0), 6, 5);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(px - 1, py - 5, 2, 3);
      }

      // 2.9 Distraction Pebble Sound Ripples
      const activeDistractions = tick?.distractions ?? floor.distractions ?? [];
      for (const distPing of activeDistractions) {
        const ageSec = (Date.now() - distPing.createdAt) / 1000;
        if (ageSec < 0 || ageSec > 2.6) continue;
        const px = distPing.x * TILE_PX;
        const py = distPing.y * TILE_PX;
        const r1 = 8 + ageSec * 36;
        const a1 = Math.max(0, 0.85 - ageSec * 0.35);
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${a1})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, r1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(px - 2, py - 2, 4, 4);
        ctx.restore();
      }

      // 3. Draw POIs (Campfire, Merchant, Chest, Forge, Event, Portal)
      for (const poi of floor.pois) {
        const px = poi.x * TILE_PX;
        const py = poi.y * TILE_PX;
        if (px < camLeft || px > camRight || py < camTop || py > camBottom) continue;
        if (!isTileRevealed(poi.x, poi.y)) continue;

        // Warm ambient glow under POI
        const glowColor =
          poi.kind === 'campfire'
            ? 'rgba(249, 115, 22, 0.25)'
            : poi.kind === 'exit_portal'
              ? 'rgba(99, 102, 241, 0.28)'
              : poi.kind === 'boss_altar'
                ? 'rgba(244, 63, 94, 0.32)'
                : 'rgba(234, 179, 8, 0.2)';
        if (slimFx) {
          ctx.fillStyle = glowColor;
          ctx.beginPath();
          ctx.arc(px, py, TILE_PX * 0.78, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const grad = ctx.createRadialGradient(px, py, 2, px, py, TILE_PX * 1.15);
          grad.addColorStop(0, glowColor);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, TILE_PX * 1.15, 0, Math.PI * 2);
          ctx.fill();
        }

        const customPoiSprite = poi.pixelSpriteId ? spriteById.get(poi.pixelSpriteId) : undefined;
        const drewCustom =
          customPoiSprite &&
          drawCustomPixelSprite(ctx, customPoiSprite, px, py + 12, 'down', true, timeSec, 34);
        if (!drewCustom) {
          drawProceduralPoiSprite(ctx, poi.kind, px, py, timeSec, 32, Boolean(poi.consumed));
        }

        // Nearby interaction prompt
        if (myLerp && Math.hypot(poi.x - myLerp.x, poi.y - myLerp.y) <= 1.85) {
          ctx.save();
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          const labelText = poi.consumed ? 'Kosong' : `[E] ${poi.label}`;
          const tw = ctx.measureText(labelText).width + 12;
          ctx.fillStyle = 'rgba(18, 14, 13, 0.92)';
          ctx.strokeStyle = '#F4D98B';
          ctx.lineWidth = 1;
          ctx.fillRect(px - tw / 2, py - 34, tw, 16);
          ctx.strokeRect(px - tw / 2, py - 34, tw, 16);
          ctx.fillStyle = '#F4D98B';
          ctx.fillText(labelText, px, py - 22);
          ctx.restore();
        }
      }

      // 4. Y-Sorted Draw List (Players + Active Enemies)
      type Drawable = { sortY: number; draw: () => void };
      const drawables: Drawable[] = [];

      for (const pack of floor.enemyPacks) {
        const ent = lerpEnemiesRef.current.get(pack.id);
        const state = ent?.state ?? pack.state;
        if (state === 'cleared') continue;
        const ex = ent?.x ?? pack.x;
        const ey = ent?.y ?? pack.y;
        if (!isTileRevealed(ex, ey)) continue;

        drawables.push({
          sortY: ey,
          draw: () => {
            const px = ex * TILE_PX;
            const py = ey * TILE_PX;
            const facing = ent?.facingAngle ?? pack.facingAngle;
            const alertPct = ent?.alertPct ?? pack.alertPct;
            const sizePx = pack.isBoss ? 68 : pack.isElite ? 56 : 46;

            // Ground shadow
            ctx.fillStyle = 'rgba(0,0,0,0.52)';
            ctx.beginPath();
            ctx.ellipse(px, py + 11, sizePx * 0.34, 5, 0, 0, Math.PI * 2);
            ctx.fill();

            const customSprite = pack.pixelSpriteId ? spriteById.get(pack.pixelSpriteId) : undefined;
            const enemyDir: DungeonDirection =
              Math.abs(Math.cos(facing)) > Math.abs(Math.sin(facing))
                ? Math.cos(facing) < 0
                  ? 'left'
                  : 'right'
                : Math.sin(facing) < 0
                  ? 'up'
                  : 'down';
            const drewCustom =
              customSprite &&
              drawCustomPixelSprite(
                ctx,
                customSprite,
                px,
                py + 12,
                enemyDir,
                true,
                timeSec,
                sizePx
              );
            if (!drewCustom) {
              drawProceduralEnemySprite(
                ctx,
                pack.isBoss ? 'boss' : pack.isElite ? 'elite' : 'normal',
                px,
                py + 12,
                facing,
                true,
                timeSec,
                sizePx
              );
            }

            // Alert / Chase exclamation indicator
            if (state === 'chasing' || alertPct > 5) {
              ctx.save();
              ctx.font = 'bold 14px monospace';
              ctx.textAlign = 'center';
              ctx.fillStyle = state === 'chasing' ? '#F43F5E' : '#FACC15';
              ctx.fillText(state === 'chasing' ? '!' : '?', px, py - sizePx * 0.72);
              // Tiny alert progress bar
              if (state === 'alert') {
                ctx.fillStyle = 'rgba(0,0,0,0.75)';
                ctx.fillRect(px - 14, py - sizePx * 0.65, 28, 3);
                ctx.fillStyle = '#F59E0B';
                ctx.fillRect(px - 14, py - sizePx * 0.65, (28 * alertPct) / 100, 3);
              }
              ctx.restore();
            }

            // Ambush prompt if local player is sneaking behind this enemy
            if (
              myLerp &&
              myLerp.sneaking &&
              state !== 'chasing' &&
              Math.hypot(ex - myLerp.x, ey - myLerp.y) <= 1.65
            ) {
              ctx.save();
              ctx.font = 'bold 10px monospace';
              ctx.textAlign = 'center';
              ctx.fillStyle = '#C084FC';
              ctx.fillText('[E] AMBUSH!', px, py - sizePx * 0.85);
              ctx.restore();
            }
          },
        });
      }

      for (const av of Object.values(floor.players)) {
        const ent = lerpPlayersRef.current.get(av.seatId);
        const pxTile = ent?.x ?? av.x;
        const pyTile = ent?.y ?? av.y;
        const dir = ent?.dir ?? av.dir;
        const moving = ent?.moving ?? av.moving;
        const sneaking = ent?.sneaking ?? av.sneaking;
        const slowed = ent?.slowed ?? Boolean(av.slowed);
        const dashing = ent?.dashing ?? Boolean(av.dashing);
        const isMe = av.seatId === curViewerSeatId;

        drawables.push({
          sortY: pyTile,
          draw: () => {
            const px = pxTile * TILE_PX;
            const py = pyTile * TILE_PX;

            // Ground shadow / dash / stealth / slow ring
            ctx.fillStyle = dashing
              ? 'rgba(250, 204, 21, 0.55)'
              : slowed
                ? 'rgba(56, 189, 248, 0.45)'
                : sneaking
                  ? 'rgba(139, 92, 246, 0.35)'
                  : 'rgba(0,0,0,0.5)';
            ctx.beginPath();
            ctx.ellipse(px, py + 11, dashing ? 18 : slowed || sneaking ? 15 : 12, 5, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            if (sneaking) ctx.globalAlpha = 0.74;

            const customSprite = av.pixelSpriteId ? spriteById.get(av.pixelSpriteId) : undefined;
            const heroBaseSize = customSprite ? 54 : 38;
            const drewCustom =
              customSprite &&
              drawCustomPixelSprite(
                ctx,
                customSprite,
                px,
                py + 12,
                dir,
                moving,
                timeSec,
                heroBaseSize,
                sneaking
              );
            if (!drewCustom) {
              drawProceduralHeroSprite(
                ctx,
                av.role,
                px,
                py + 12,
                dir,
                moving,
                timeSec,
                38,
                sneaking
              );
            }
            ctx.restore();

            // Compact name label positioned cleanly ABOVE the sprite's head/crown
            const effectiveH = Math.round(heroBaseSize * (customSprite?.scale ?? 1));
            const labelY = py + 12 + (customSprite?.offsetY ?? 0) - effectiveH - 6;
            ctx.save();
            ctx.font = 'bold 9.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#070607';
            const tag = av.activePoiKind
              ? `${av.playerName} (${av.activePoiKind})`
              : slowed
                ? `${av.playerName} · SLOW`
                : sneaking
                  ? `${av.playerName} · Sneak`
                  : av.playerName;
            ctx.fillText(tag, px + 1, labelY + 1);
            ctx.fillStyle = slowed ? '#7DD3FC' : isMe ? '#F4D98B' : '#E2E8F0';
            ctx.fillText(tag, px, labelY);
            ctx.restore();
          },
        });
      }

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (const d of drawables) d.draw();

      // 5. Fog of War Layer (only iterate visible camera bounds for ultra-fast mobile FPS!)
      const minTx = Math.max(0, Math.floor((camRef.current.x - viewW / 2) / TILE_PX) - 1);
      const maxTx = Math.min(floor.width - 1, Math.ceil((camRef.current.x + viewW / 2) / TILE_PX) + 1);
      const minTy = Math.max(0, Math.floor((camRef.current.y - viewH / 2) / TILE_PX) - 1);
      const maxTy = Math.min(floor.height - 1, Math.ceil((camRef.current.y + viewH / 2) / TILE_PX) + 1);

      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const idx = ty * floor.width + tx;
          if (revealed[idx] !== 1) {
            ctx.fillStyle = '#070607';
            ctx.fillRect(tx * TILE_PX, ty * TILE_PX, TILE_PX + 1, TILE_PX + 1);
          } else if (myLerp) {
            // Soft dim outside immediate lantern radius for atmospheric roguelike depth
            const dist = Math.hypot(tx + 0.5 - myLerp.x, ty + 0.5 - myLerp.y);
            if (dist > 6.8) {
              ctx.fillStyle = 'rgba(7, 6, 7, 0.52)';
              ctx.fillRect(tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX);
            }
          }
        }
      }

      // 6. Subtle Dynamic Lantern Warmth around Local Player (Desktop High-GFX only)
      if (myLerp && !slimFx) {
        const lx = myLerp.x * TILE_PX;
        const ly = myLerp.y * TILE_PX;
        const lPulse = 0.95 + Math.sin(timeSec * 4.5) * 0.05;
        const lg = ctx.createRadialGradient(lx, ly, 8, lx, ly, TILE_PX * 4.5 * lPulse);
        lg.addColorStop(0, 'rgba(254, 240, 138, 0.08)');
        lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, TILE_PX * 4.5 * lPulse, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6.5 Floating World-Space Event Popups (Trap Slow, Disarm, Loot, Heal)
      if (worldPopupsRef.current.length > 0) {
        const activePopups = [];
        for (const pop of worldPopupsRef.current) {
          const age = (now - pop.bornAt) / 1000;
          if (age > 1.65) continue;
          activePopups.push(pop);
          const alpha = age < 1.1 ? 1 : Math.max(0, 1 - (age - 1.1) / 0.55);
          const pyRise = pop.y * TILE_PX - age * 28;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#070607';
          ctx.fillText(pop.text, pop.x * TILE_PX + 1, pyRise + 1);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x * TILE_PX, pyRise);
          ctx.restore();
        }
        worldPopupsRef.current = activePopups;
      }

      ctx.restore();

      // 7. Screen-Space Living Atmosphere: Floating Dust/Embers + Gothic Edge Vignette + Off-Screen Indicators
      ctx.save();
      ctx.scale(dpr, dpr);
      for (const m of ambientMotes) {
        const mx = (((m.x + timeSec * m.vx) % 1) + 1) % 1;
        const my = (((m.y + timeSec * m.vy) % 1) + 1) % 1;
        const alpha = 0.22 + Math.sin(timeSec * 2.2 + m.phase) * 0.16;
        ctx.fillStyle = m.ember
          ? `rgba(${biomePal.moteAccent}, ${alpha + 0.12})`
          : `rgba(${biomePal.motePrimary}, ${alpha})`;
        ctx.fillRect(Math.round(mx * viewW), Math.round(my * viewH), m.size, m.size);
      }

      // Off-screen directional arrows for teammates & discovered Exit Portal / Boss Altar
      const drawEdgeIndicator = (wx: number, wy: number, color: string, label: string) => {
        const sx = offsetX + wx * TILE_PX;
        const sy = offsetY + wy * TILE_PX;
        const pad = 28;
        if (sx >= pad && sx <= viewW - pad && sy >= pad && sy <= viewH - pad) return;
        const ang = Math.atan2(sy - viewH / 2, sx - viewW / 2);
        const rx = viewW / 2 - pad;
        const ry = viewH / 2 - pad;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const t = Math.min(
          Math.abs(cos) > 0.001 ? rx / Math.abs(cos) : Infinity,
          Math.abs(sin) > 0.001 ? ry / Math.abs(sin) : Infinity
        );
        const ix = viewW / 2 + cos * t;
        const iy = viewH / 2 + sin * t;

        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = color;
        ctx.fillText(label, ix, iy + 14);
        ctx.restore();
      };

      for (const av of Object.values(curFloor.players)) {
        if (av.seatId === curViewerSeatId) continue;
        const ent = lerpPlayersRef.current.get(av.seatId);
        drawEdgeIndicator(ent?.x ?? av.x, ent?.y ?? av.y, '#60A5FA', av.playerName.slice(0, 8));
      }
      const exitPoi = curFloor.pois.find(
        (p) => p.kind === 'exit_portal' || p.kind === 'boss_altar'
      );
      if (exitPoi && isTileRevealed(exitPoi.x, exitPoi.y)) {
        drawEdgeIndicator(
          exitPoi.x,
          exitPoi.y,
          exitPoi.kind === 'boss_altar' ? '#FB7185' : '#818CF8',
          exitPoi.kind === 'boss_altar' ? 'BOSS' : 'PORTAL'
        );
      }
      if (!slimFx) {
        const vig = ctx.createRadialGradient(
          viewW / 2,
          viewH / 2,
          Math.min(viewW, viewH) * 0.34,
          viewW / 2,
          viewH / 2,
          Math.max(viewW, viewH) * 0.72
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(5,3,4,0.62)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      ctx.restore();
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [latestTickRef, revealedSetRef]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handleCanvasPointerDown}
      className="block w-full h-full touch-none select-none cursor-crosshair"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}
