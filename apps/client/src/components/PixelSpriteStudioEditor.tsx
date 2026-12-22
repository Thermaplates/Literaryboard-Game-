import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FlipHorizontal2,
  Pause,
  Play,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  PixelSpriteAnimKey,
  PixelSpriteAsset,
  PixelSpriteDirAnim,
} from '@aetherboard/shared';
import { drawCustomPixelAnimKey } from '../champions/dungeon/pixelSpriteAtlas';
import { AstraArtPickerField } from './AstraArtPickerField';

interface PixelSpriteStudioEditorProps {
  sprite: PixelSpriteAsset;
  onChange: (next: PixelSpriteAsset) => void;
  onClose: () => void;
  uploadArtImage?: (file: File) => Promise<string | null>;
}

const WALK_TABS: Array<{ key: PixelSpriteAnimKey; label: string }> = [
  { key: 'down', label: '↓ Bawah' },
  { key: 'left', label: '← Kiri' },
  { key: 'right', label: '→ Kanan' },
  { key: 'up', label: '↑ Atas' },
];

const IDLE_TABS: Array<{ key: PixelSpriteAnimKey; label: string }> = [
  { key: 'idle_down', label: '⏸ ↓ Bawah' },
  { key: 'idle_left', label: '⏸ ← Kiri' },
  { key: 'idle_right', label: '⏸ → Kanan' },
  { key: 'idle_up', label: '⏸ ↑ Atas' },
];

const BATTLE_TABS: Array<{ key: PixelSpriteAnimKey; label: string }> = [
  { key: 'battle_idle', label: '⚔ Idle' },
  { key: 'battle_run', label: '🏃 Run / Lari' },
  { key: 'battle_attack', label: '🗡 Attack' },
  { key: 'battle_skill', label: '✦ Skill' },
  { key: 'battle_buff', label: '🛡 Buff' },
  { key: 'battle_hit', label: '💥 Hit' },
  { key: 'battle_dead', label: '☠ Dead' },
];

const ALL_ANIM_TABS = [...WALK_TABS, ...IDLE_TABS, ...BATTLE_TABS];

export function PixelSpriteStudioEditor({
  sprite,
  onChange,
  onClose,
  uploadArtImage,
}: PixelSpriteStudioEditorProps) {
  const [editorMode, setEditorMode] = useState<'explore' | 'battle'>('explore');
  const [activeKey, setActiveKey] = useState<PixelSpriteAnimKey>('right');
  const [playing, setPlaying] = useState(true);
  const [previewSneak, setPreviewSneak] = useState(false);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeAnim: PixelSpriteDirAnim = sprite.dirAnims?.[activeKey] ?? {
    frames: [],
    flipX: false,
  };
  const isBattleMode = editorMode === 'battle';
  const hasBattleBase = Boolean(sprite.battleUrl?.trim());
  const hasExtraSheet = Boolean(activeAnim.url?.trim());
  const baseUrl = isBattleMode && hasBattleBase ? sprite.battleUrl!.trim() : sprite.url;
  const baseCols = Math.max(1, (isBattleMode && hasBattleBase ? sprite.battleCols : sprite.cols) || 1);
  const baseRows = Math.max(1, (isBattleMode && hasBattleBase ? sprite.battleRows : sprite.rows) || 1);
  const baseFw = (isBattleMode && hasBattleBase ? sprite.battleFrameWidth : sprite.frameWidth) || 32;
  const baseFh = (isBattleMode && hasBattleBase ? sprite.battleFrameHeight : sprite.frameHeight) || 32;

  const sheetUrl = hasExtraSheet ? activeAnim.url!.trim() : baseUrl;
  const cols = Math.max(1, (hasExtraSheet ? activeAnim.cols : undefined) || baseCols);
  const rows = Math.max(1, (hasExtraSheet ? activeAnim.rows : undefined) || baseRows);

  const patchSprite = (patch: Partial<PixelSpriteAsset>) => {
    onChange({ ...sprite, ...patch });
  };

  const patchDirAnim = (key: PixelSpriteAnimKey, patch: Partial<PixelSpriteDirAnim>) => {
    const cur = sprite.dirAnims?.[key] ?? { frames: [], flipX: false };
    patchSprite({
      dirAnims: {
        ...(sprite.dirAnims ?? {}),
        [key]: { ...cur, ...patch },
      },
    });
  };

  const handleAutoDetectFrameSize = () => {
    if (natSize.w <= 0 || natSize.h <= 0) return;
    if (isBattleMode && hasBattleBase) {
      patchSprite({
        battleFrameWidth: Math.max(4, Math.floor(natSize.w / baseCols)),
        battleFrameHeight: Math.max(4, Math.floor(natSize.h / baseRows)),
      });
    } else {
      patchSprite({
        frameWidth: Math.max(4, Math.floor(natSize.w / baseCols)),
        frameHeight: Math.max(4, Math.floor(natSize.h / baseRows)),
      });
    }
  };

  const handleFillRow = (rowIdx: number) => {
    const seq = Array.from({ length: cols }, (_, c) => rowIdx * cols + c);
    patchDirAnim(activeKey, { frames: seq });
  };

  const isIdleKey = activeKey.startsWith('idle');

  const handleMirrorCopy = (fromSide: 'left' | 'right', toSide: 'left' | 'right') => {
    const fromKey: PixelSpriteAnimKey = isIdleKey ? `idle_${fromSide}` : fromSide;
    const toKey: PixelSpriteAnimKey = isIdleKey ? `idle_${toSide}` : toSide;
    const src = sprite.dirAnims?.[fromKey];
    const srcFrames =
      src && src.frames.length > 0
        ? [...src.frames]
        : Array.from({ length: cols }, (_, c) => c);
    patchDirAnim(toKey, {
      frames: srcFrames,
      flipX: !(src?.flipX ?? false),
      fps: src?.fps,
      url: src?.url,
      cols: src?.cols,
      rows: src?.rows,
      frameWidth: src?.frameWidth,
      frameHeight: src?.frameHeight,
    });
    setActiveKey(toKey);
  };

  // Live 60 FPS preview canvas loop
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      raf = window.requestAnimationFrame(render);
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.imageSmoothingEnabled = false;

      // Dark pixel dungeon floor backdrop
      ctx.fillStyle = '#141010';
      ctx.fillRect(0, 0, w, h);
      const tile = 24;
      for (let y = 0; y < h; y += tile) {
        for (let x = 0; x < w; x += tile) {
          ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? '#1E1918' : '#181413';
          ctx.fillRect(x, y, tile, tile);
        }
      }

      // Ground anchor shadow & crisp gold "Garis Tanah" foot alignment guide
      const cx = Math.round(w / 2);
      const cy = Math.round(h * 0.78);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(w, cy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(201, 166, 107, 0.2)';
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('GARIS TANAH', 6, cy - 4);

      const tSec = playing ? now / 1000 : 0;

      drawCustomPixelAnimKey(
        ctx,
        sprite,
        activeKey,
        cx,
        cy,
        tSec,
        96,
        playing,
        previewSneak
      );
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [activeKey, playing, previewSneak, sprite]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="grimoire-dialog w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden border-2 border-[#C9A66B]/75"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="grimoire-dialog-header px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#FACC15] shrink-0" />
            <div className="min-w-0">
              <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#F4D98B]">
                Pixel Sprite Studio · Dynamic Direction &amp; Frame Editor
              </div>
              <div className="font-gothic text-lg text-[#FFFDF7] truncate leading-tight">
                {sprite.name}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-sm border border-[#F4D98B]/60 bg-[#2A1D16] text-xs font-display uppercase text-[#FFFDF7] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Selesai Edit
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: Live Preview + Transform Controls */}
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-sm border border-[#A6834B]/50 bg-[#0F0C0C] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B]">
                  Live Preview ({ALL_ANIM_TABS.find((t) => t.key === activeKey)?.label ?? activeKey})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewSneak((v) => !v)}
                    className={`px-2 py-0.5 rounded-sm border text-[9px] font-display uppercase cursor-pointer ${
                      previewSneak
                        ? 'border-[#C084FC] bg-[#3B0764] text-[#F3E8FF]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70'
                    }`}
                  >
                    Sneak
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaying((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#C9A66B]/60 bg-[#201815] text-[9px] font-display uppercase text-[#F4D98B] cursor-pointer"
                  >
                    {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {playing ? 'Pause' : 'Play'}
                  </button>
                </div>
              </div>

              <canvas
                ref={previewCanvasRef}
                width={360}
                height={180}
                className="w-full aspect-[2/1] rounded-sm border border-white/10 block"
                style={{ imageRendering: 'pixelated' }}
              />

              {/* Mode Switcher: Eksplorasi (Dungeon) vs Battle (Arena) */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditorMode('explore');
                    if (activeKey.startsWith('battle_')) setActiveKey('right');
                  }}
                  className={`py-1.5 rounded-sm border text-[10px] font-display uppercase tracking-wider cursor-pointer ${
                    editorMode === 'explore'
                      ? 'border-[#FACC15] bg-[#362614] text-[#FEF08A]'
                      : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                  }`}
                >
                  Mode Eksplorasi (Dungeon)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditorMode('battle');
                    if (!activeKey.startsWith('battle_')) setActiveKey('battle_idle');
                  }}
                  className={`py-1.5 rounded-sm border text-[10px] font-display uppercase tracking-wider cursor-pointer ${
                    editorMode === 'battle'
                      ? 'border-[#F43F5E] bg-[#3B1018] text-[#FECACA]'
                      : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                  }`}
                >
                  Mode Battle (Arena)
                </button>
              </div>

              {/* Quick Direction / Battle Action Pads */}
              {editorMode === 'explore' ? (
                <div className="space-y-1.5">
                  <div className="space-y-1">
                    <div className="text-[8.5px] font-display uppercase tracking-wider text-[#C9A66B]">
                      Jalan (Walk)
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {WALK_TABS.map((t) => {
                        const hasCustom = (sprite.dirAnims?.[t.key]?.frames?.length ?? 0) > 0;
                        return (
                          <button
                            key={t.key}
                            type="button"
                            onClick={() => setActiveKey(t.key)}
                            className={`py-1.5 px-1 rounded-sm border text-[9px] font-display uppercase cursor-pointer transition ${
                              activeKey === t.key
                                ? 'border-[#FACC15] bg-[#551414] text-[#FFFDF7]'
                                : hasCustom
                                  ? 'border-[#4ADE80]/55 bg-[#122118] text-[#BBF7D0]'
                                  : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70'
                            }`}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[8.5px] font-display uppercase tracking-wider text-[#93C5FD]">
                      Diam (Idle · 4 Arah)
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {IDLE_TABS.map((t) => {
                        const hasCustom = (sprite.dirAnims?.[t.key]?.frames?.length ?? 0) > 0;
                        return (
                          <button
                            key={t.key}
                            type="button"
                            onClick={() => setActiveKey(t.key)}
                            className={`py-1.5 px-1 rounded-sm border text-[9px] font-display uppercase cursor-pointer transition ${
                              activeKey === t.key
                                ? 'border-[#60A5FA] bg-[#1E3A5F] text-[#FFFDF7]'
                                : hasCustom
                                  ? 'border-[#38BDF8]/55 bg-[#0F1E2E] text-[#BAE6FD]'
                                  : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70'
                            }`}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-[8.5px] font-display uppercase tracking-wider text-[#FDA4AF]">
                    Animasi Battle Pixel (Idle, Attack, Skill, Buff, Hit, Dead)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                    {BATTLE_TABS.map((t) => {
                      const hasCustom = (sprite.dirAnims?.[t.key]?.frames?.length ?? 0) > 0;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setActiveKey(t.key)}
                          className={`py-1.5 px-1 rounded-sm border text-[9px] font-display uppercase cursor-pointer transition ${
                            activeKey === t.key
                              ? 'border-[#F43F5E] bg-[#551414] text-[#FFFDF7]'
                              : hasCustom
                                ? 'border-[#4ADE80]/55 bg-[#122118] text-[#BBF7D0]'
                                : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Grid & Transform Sliders (auto-switches between Main Sheet & Battle Main Sheet!) */}
            <div className="rounded-sm border border-[#3C332B] bg-[#141110] p-3 space-y-2.5 text-[10.5px]">
              {isBattleMode && (
                <div className="rounded-sm border border-[#F43F5E]/45 bg-[#1C0F12] p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-display uppercase text-[#FDA4AF]">
                      Sprite Sheet Battle Utama
                    </span>
                    {hasBattleBase && (
                      <button
                        type="button"
                        onClick={() =>
                          patchSprite({
                            battleUrl: undefined,
                            battleCols: undefined,
                            battleRows: undefined,
                            battleFrameWidth: undefined,
                            battleFrameHeight: undefined,
                          })
                        }
                        className="px-1.5 py-0.5 rounded-sm border border-[#F43F5E]/50 text-[8.5px] font-display uppercase text-[#FECACA] cursor-pointer"
                      >
                        Hapus Sheet Battle
                      </button>
                    )}
                  </div>
                  {uploadArtImage ? (
                    <AstraArtPickerField
                      label=""
                      value={sprite.battleUrl ?? ''}
                      onChange={(url) =>
                        patchSprite({
                          battleUrl: url || undefined,
                          battleCols: url ? sprite.battleCols ?? 5 : undefined,
                          battleRows: url ? sprite.battleRows ?? 6 : undefined,
                          battleFrameWidth: url ? sprite.battleFrameWidth ?? 64 : undefined,
                          battleFrameHeight: url ? sprite.battleFrameHeight ?? 64 : undefined,
                        })
                      }
                      onUploadFile={uploadArtImage}
                    />
                  ) : (
                    <input
                      type="text"
                      value={sprite.battleUrl ?? ''}
                      onChange={(e) =>
                        patchSprite({
                          battleUrl: e.target.value || undefined,
                          battleCols: e.target.value ? sprite.battleCols ?? 5 : undefined,
                          battleRows: e.target.value ? sprite.battleRows ?? 6 : undefined,
                        })
                      }
                      placeholder="/uploads/art/... (Sheet Battle Utama)"
                      className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[10px] text-[#FFFDF7]"
                    />
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="font-display uppercase text-[#F4D98B]">
                  Grid {isBattleMode && hasBattleBase ? 'Sheet Battle' : 'Sheet Utama'} &amp; Posisi
                </span>
                {natSize.w > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoDetectFrameSize}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#60A5FA]/60 bg-[#101C2C] text-[9.5px] font-display uppercase text-[#BAE6FD] cursor-pointer"
                    title={`Gambar asli ${natSize.w}×${natSize.h}px → hitung FW/FH otomatis`}
                  >
                    <Wand2 className="w-3 h-3" /> Auto FW/FH ({natSize.w}×{natSize.h})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[#C9A66B]">Cols</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={baseCols}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                      patchSprite(isBattleMode && hasBattleBase ? { battleCols: v } : { cols: v });
                    }}
                    className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[#C9A66B]">Rows</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={baseRows}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                      patchSprite(isBattleMode && hasBattleBase ? { battleRows: v } : { rows: v });
                    }}
                    className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[#C9A66B]">FW (px)</span>
                  <input
                    type="number"
                    min={4}
                    value={baseFw}
                    onChange={(e) => {
                      const v = Math.max(4, Number(e.target.value) || 32);
                      patchSprite(
                        isBattleMode && hasBattleBase ? { battleFrameWidth: v } : { frameWidth: v }
                      );
                    }}
                    className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[#C9A66B]">FH (px)</span>
                  <input
                    type="number"
                    min={4}
                    value={baseFh}
                    onChange={(e) => {
                      const v = Math.max(4, Number(e.target.value) || 32);
                      patchSprite(
                        isBattleMode && hasBattleBase ? { battleFrameHeight: v } : { frameHeight: v }
                      );
                    }}
                    className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[#C9A66B] w-24">Scale ({(sprite.scale ?? 1).toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={3}
                    step={0.05}
                    value={sprite.scale ?? 1}
                    onChange={(e) => patchSprite({ scale: Number(e.target.value) })}
                    className="flex-1 accent-[#F4D98B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[#C9A66B] w-24">Offset X ({sprite.offsetX ?? 0})</span>
                  <input
                    type="range"
                    min={-48}
                    max={48}
                    step={1}
                    value={sprite.offsetX ?? 0}
                    onChange={(e) => patchSprite({ offsetX: Number(e.target.value) })}
                    className="flex-1 accent-[#F4D98B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[#C9A66B] w-24">Tinggi Y ({sprite.offsetY ?? 0})</span>
                  <input
                    type="range"
                    min={-48}
                    max={48}
                    step={1}
                    value={sprite.offsetY ?? 0}
                    onChange={(e) => patchSprite({ offsetY: Number(e.target.value) })}
                    className="flex-1 accent-[#F4D98B]"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => patchSprite({ offsetY: (sprite.offsetY ?? 0) - 2 })}
                      className="px-2 py-0.5 rounded-sm border border-[#3C332B] bg-[#1A1615] hover:border-[#F4D98B] text-[9.5px] text-[#FFFDF7] cursor-pointer"
                      title="Naikkan karakter 2px"
                    >
                      ↑ Naik
                    </button>
                    <button
                      type="button"
                      onClick={() => patchSprite({ offsetY: (sprite.offsetY ?? 0) + 2 })}
                      className="px-2 py-0.5 rounded-sm border border-[#3C332B] bg-[#1A1615] hover:border-[#F4D98B] text-[9.5px] text-[#FFFDF7] cursor-pointer"
                      title="Turunkan karakter agar menapak tanah"
                    >
                      ↓ Turun
                    </button>
                    <button
                      type="button"
                      onClick={() => patchSprite({ offsetX: (sprite.offsetX ?? 0) - 2 })}
                      className="px-1.5 py-0.5 rounded-sm border border-[#3C332B] bg-[#1A1615] hover:border-[#F4D98B] text-[9.5px] text-[#FFFDF7] cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => patchSprite({ offsetX: (sprite.offsetX ?? 0) + 2 })}
                      className="px-1.5 py-0.5 rounded-sm border border-[#3C332B] bg-[#1A1615] hover:border-[#F4D98B] text-[9.5px] text-[#FFFDF7] cursor-pointer"
                    >
                      →
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => patchSprite({ offsetX: 0, offsetY: 0, scale: 1 })}
                    className="px-2 py-0.5 rounded-sm border border-[#FACC15]/60 bg-[#2A2011] hover:bg-[#3A2C16] text-[9.5px] font-display uppercase text-[#FEF08A] cursor-pointer"
                  >
                    Reset ke Tanah
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Interactive Sprite Sheet Frame Picker + Per-Direction Flip X & Sequence */}
          <div className="lg:col-span-7 space-y-3">
            {/* Per-Direction Controls (Flip X, FPS, Mirror Kanan<->Kiri) */}
            <div className="rounded-sm border border-[#A6834B]/50 bg-[#141110] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-display uppercase text-[#F4D98B]">
                  Pengaturan {isIdleKey ? 'Idle' : 'Jalan'}:{' '}
                  {ALL_ANIM_TABS.find((t) => t.key === activeKey)?.label ?? activeKey}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchDirAnim(activeKey, { flipX: !activeAnim.flipX })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase cursor-pointer ${
                      activeAnim.flipX
                        ? 'border-[#C084FC] bg-[#3B0764] text-[#F3E8FF]'
                        : 'border-[#3C332B] bg-[#1A1615] text-[#EFE6D5]/80'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    Flip X (Cermin): {activeAnim.flipX ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMirrorCopy('right', 'left')}
                    className="px-2 py-1 rounded-sm border border-[#60A5FA]/50 bg-[#101C2C] text-[9.5px] font-display uppercase text-[#BAE6FD] cursor-pointer"
                    title="Salin frame Kanan ke Kiri dengan Flip X otomatis"
                  >
                    Kanan → Kiri (+Flip)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMirrorCopy('left', 'right')}
                    className="px-2 py-1 rounded-sm border border-[#60A5FA]/50 bg-[#101C2C] text-[9.5px] font-display uppercase text-[#BAE6FD] cursor-pointer"
                    title="Salin frame Kiri ke Kanan dengan Flip X otomatis"
                  >
                    Kiri → Kanan (+Flip)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-[#C9A66B]">FPS Arah Ini:</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={activeAnim.fps ?? sprite.fps}
                    onChange={(e) =>
                      patchDirAnim(activeKey, {
                        fps: Math.max(1, Math.min(24, Number(e.target.value) || sprite.fps)),
                      })
                    }
                    className="w-14 rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-0.5 text-[#FFFDF7]"
                  />
                </label>
                <span className="text-[#EFE6D5]/40">|</span>
                <span className="text-[#C9A66B]">Isi Cepat Baris:</span>
                {Array.from({ length: Math.min(rows, 8) }, (_, rIdx) => (
                  <button
                    key={rIdx}
                    type="button"
                    onClick={() => handleFillRow(rIdx)}
                    className="px-1.5 py-0.5 rounded-sm border border-[#A6834B]/45 bg-[#1D1614] hover:border-[#F4D98B] text-[9.5px] font-mono text-[#F4D98B] cursor-pointer"
                  >
                    +Baris {rIdx + 1}
                  </button>
                ))}
              </div>

              {/* Optional Per-Direction Extra Sprite Sheet (e.g. 5x2 supplement sheet for missing directions!) */}
              <div className="rounded-sm border border-[#3C332B] bg-[#0F0C0C] p-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[10px] font-display uppercase text-[#93C5FD]">
                    Sheet Tambahan Khusus Arah Ini (Opsional · mis. 5×2)
                  </span>
                  {hasExtraSheet && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDirAnim(activeKey, {
                          url: undefined,
                          cols: undefined,
                          rows: undefined,
                          frameWidth: undefined,
                          frameHeight: undefined,
                          frames: [],
                        })
                      }
                      className="px-2 py-0.5 rounded-sm border border-[#F43F5E]/55 bg-[#2C1014] text-[9px] font-display uppercase text-[#FECACA] cursor-pointer"
                    >
                      Pakai Sheet Utama
                    </button>
                  )}
                </div>
                {uploadArtImage ? (
                  <AstraArtPickerField
                    label=""
                    value={activeAnim.url ?? ''}
                    onChange={(url) =>
                      patchDirAnim(activeKey, {
                        url: url || undefined,
                        cols: url ? activeAnim.cols ?? 5 : undefined,
                        rows: url ? activeAnim.rows ?? 2 : undefined,
                        frames: [],
                      })
                    }
                    onUploadFile={uploadArtImage}
                  />
                ) : (
                  <input
                    type="text"
                    value={activeAnim.url ?? ''}
                    onChange={(e) =>
                      patchDirAnim(activeKey, {
                        url: e.target.value || undefined,
                        cols: e.target.value ? activeAnim.cols ?? 5 : undefined,
                        rows: e.target.value ? activeAnim.rows ?? 2 : undefined,
                        frames: [],
                      })
                    }
                    placeholder="/uploads/art/... (kosongkan untuk memakai sheet utama)"
                    className="w-full rounded-sm bg-[#141110] border border-[#3C332B] px-2 py-1 text-[10px] text-[#FFFDF7]"
                  />
                )}
                {hasExtraSheet && (
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <label className="flex items-center gap-1.5">
                      <span className="text-[#C9A66B]">Cols Sheet Ini:</span>
                      <input
                        type="number"
                        min={1}
                        max={32}
                        value={activeAnim.cols ?? 5}
                        onChange={(e) =>
                          patchDirAnim(activeKey, {
                            cols: Math.max(1, Math.min(32, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-14 rounded-sm bg-[#141110] border border-[#3C332B] px-1.5 py-0.5 text-[#FFFDF7]"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="text-[#C9A66B]">Rows Sheet Ini:</span>
                      <input
                        type="number"
                        min={1}
                        max={32}
                        value={activeAnim.rows ?? 2}
                        onChange={(e) =>
                          patchDirAnim(activeKey, {
                            rows: Math.max(1, Math.min(32, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-14 rounded-sm bg-[#141110] border border-[#3C332B] px-1.5 py-0.5 text-[#FFFDF7]"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Active Frame Sequence Strip */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#EFE6D5]/75">
                    Urutan Frame ({activeAnim.frames.length} frame):
                  </span>
                  {activeAnim.frames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => patchDirAnim(activeKey, { frames: [] })}
                      className="inline-flex items-center gap-0.5 text-[#FDA4AF] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Kosongkan
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1 min-h-[30px] p-1.5 rounded-sm bg-[#0B0909] border border-white/10">
                  {activeAnim.frames.length === 0 ? (
                    <span className="text-[10px] font-quill italic text-[#EFE6D5]/50">
                      Belum ada frame kustom (klik kotak pada sprite sheet di bawah atau klik &ldquo;+Baris&rdquo;).
                    </span>
                  ) : (
                    activeAnim.frames.map((cellIdx, seqIdx) => (
                      <div
                        key={`${cellIdx}_${seqIdx}`}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm border border-[#F4D98B]/60 bg-[#241A12] text-[10px] font-mono text-[#FEF08A]"
                      >
                        <span>#{cellIdx}</span>
                        {seqIdx > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...activeAnim.frames];
                              [next[seqIdx - 1], next[seqIdx]] = [next[seqIdx], next[seqIdx - 1]];
                              patchDirAnim(activeKey, { frames: next });
                            }}
                            className="text-[#EFE6D5]/70 hover:text-white cursor-pointer"
                            title="Geser kiri"
                          >
                            <ArrowLeft className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {seqIdx < activeAnim.frames.length - 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...activeAnim.frames];
                              [next[seqIdx + 1], next[seqIdx]] = [next[seqIdx], next[seqIdx + 1]];
                              patchDirAnim(activeKey, { frames: next });
                            }}
                            className="text-[#EFE6D5]/70 hover:text-white cursor-pointer"
                            title="Geser kanan"
                          >
                            <ArrowRight className="w-2.5 h-2.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const next = activeAnim.frames.filter((_, i) => i !== seqIdx);
                            patchDirAnim(activeKey, { frames: next });
                          }}
                          className="text-[#FDA4AF] hover:text-white cursor-pointer ml-0.5"
                          title="Hapus frame"
                        >
                          ×
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Interactive Clickable Sprite Sheet Grid */}
            <div className="rounded-sm border border-[#3C332B] bg-[#0B0909] p-3 space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-display uppercase text-[#C9A66B]">
                  {hasExtraSheet
                    ? 'Sheet Tambahan Khusus Aksi Ini — Klik Kotak Frame'
                    : isBattleMode && hasBattleBase
                      ? 'Sheet Battle Utama — Klik Kotak Frame untuk Menambah ke Urutan'
                      : 'Sheet Utama — Klik Kotak Frame untuk Menambah ke Urutan'}
                </span>
                <span className="font-mono text-[#EFE6D5]/60">
                  Grid {cols}×{rows} ({cols * rows} sel)
                </span>
              </div>

              {!sheetUrl ? (
                <div className="p-8 text-center text-xs text-[#EFE6D5]/55 border border-dashed border-white/15 rounded-sm">
                  Upload gambar Sprite Sheet PNG terlebih dahulu untuk memilih frame.
                </div>
              ) : (
                <div className="overflow-auto max-h-[340px] slim-scroll flex justify-center bg-[#070607] p-2 rounded-sm border border-white/10">
                  <div className="relative inline-block">
                    <img
                      src={sheetUrl}
                      alt={sprite.name}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (!hasExtraSheet) {
                          setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
                        }
                      }}
                      className="block max-w-full max-h-[300px] w-auto h-auto select-none"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    {/* Clickable Grid Overlay */}
                    <div
                      style={{
                        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                      }}
                      className="absolute inset-0 grid"
                    >
                      {Array.from({ length: cols * rows }, (_, cellIdx) => {
                        const orderPos = activeAnim.frames.indexOf(cellIdx);
                        const selected = orderPos >= 0;
                        return (
                          <button
                            key={cellIdx}
                            type="button"
                            onClick={() =>
                              patchDirAnim(activeKey, {
                                frames: [...activeAnim.frames, cellIdx],
                              })
                            }
                            className={`relative border transition cursor-pointer flex items-start justify-start p-0.5 ${
                              selected
                                ? 'border-[#FACC15] bg-[#FACC15]/20 ring-1 ring-inset ring-[#FACC15]'
                                : 'border-white/25 hover:border-[#F4D98B] hover:bg-white/10'
                            }`}
                            title={`Tambah Frame #${cellIdx}`}
                          >
                            <span className="px-1 rounded bg-black/75 text-[8px] font-mono text-[#FFFDF7] leading-tight">
                              {cellIdx}
                            </span>
                            {selected && (
                              <span className="ml-auto px-1 rounded bg-[#FACC15] text-[8px] font-mono font-bold text-black leading-tight">
                                #{orderPos + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
