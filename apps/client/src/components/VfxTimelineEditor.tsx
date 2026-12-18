import {
  Activity,
  Copy,
  Film,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  VFX_BUILTIN_SFX_OPTIONS,
  VFX_TRAJECTORIES,
  applySnappySlashCurve,
  buildDefaultTimelineForPreset,
  computePresetTotalDurationMs,
  interpolateTimelineFrames,
  type CustomVfxPreset,
  type VfxBuiltinSfx,
  type VfxFlashTarget,
  type VfxFrameAnchor,
  type VfxSlashSweepDir,
  type VfxTimelineFrame,
  type VfxTrajectory,
} from '@aetherboard/shared';
import { sfx } from '../audio/sfx';
import { AstraArtPickerField } from './AstraArtPickerField';
import { SpriteSheetCellThumb } from './SpriteSheetCellThumb';
import { VfxSpriteSheetPicker } from './VfxSpriteSheetPicker';

interface VfxTimelineEditorProps {
  preset: CustomVfxPreset;
  selectedFrameIdx: number;
  onSelectFrameIdx: (idx: number) => void;
  onUpdatePreset: (patch: Partial<CustomVfxPreset>) => void;
  onPreviewPreset?: (nextPreset: CustomVfxPreset) => void;
  uploadArtImage: (file: File) => Promise<string | null>;
  uploadAudio: (file: File) => Promise<string | null>;
}

export function VfxTimelineEditor({
  preset,
  selectedFrameIdx,
  onSelectFrameIdx,
  onUpdatePreset,
  onPreviewPreset,
  uploadArtImage,
  uploadAudio,
}: VfxTimelineEditorProps) {
  const frames = preset.frames ?? [];
  const safeIdx = Math.max(0, Math.min(frames.length - 1, selectedFrameIdx));
  const activeFrame = frames[safeIdx];

  const fps = Math.max(4, Math.min(60, preset.fps || 15));
  const defaultFrameMs = Math.round(1000 / fps);
  const totalMs = computePresetTotalDurationMs(preset);
  const hasCustomDurations = frames.some((f) => f.durationMs !== undefined);
  const cols = Math.max(1, Math.min(12, preset.spriteSheetCols ?? 1));
  const rows = Math.max(1, Math.min(12, preset.spriteSheetRows ?? 1));
  const totalCells = cols * rows;

  const updateFrameAt = (idx: number, patch: Partial<VfxTimelineFrame>) => {
    const next = frames.map((f, i) => (i === idx ? { ...f, ...patch } : f));
    onUpdatePreset({ frames: next });
  };

  const handleAddFrame = () => {
    const base = activeFrame ?? {
      id: `frame_${Date.now().toString(36)}`,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      rotationDeg: 0,
      opacity: 1,
      blendMode: 'add' as const,
      showShape: true,
    };
    const nextFrame: VfxTimelineFrame = {
      ...structuredClone(base),
      id: `frame_${Date.now().toString(36)}`,
      cellIndex:
        totalCells > 1 ? ((base.cellIndex ?? safeIdx) + 1) % totalCells : 0,
      sfxBuiltin: undefined,
      sfxUrl: undefined,
      flashTarget: undefined,
      shakeIntensity: undefined,
      emitSparks: undefined,
    };
    const next = [...frames];
    next.splice(safeIdx + 1, 0, nextFrame);
    onUpdatePreset({ frames: next.slice(0, 60) });
    onSelectFrameIdx(Math.min(59, safeIdx + 1));
  };

  const handleDuplicateFrame = () => {
    if (!activeFrame || frames.length >= 60) return;
    const copy: VfxTimelineFrame = {
      ...structuredClone(activeFrame),
      id: `frame_copy_${Date.now().toString(36)}`,
    };
    const next = [...frames];
    next.splice(safeIdx + 1, 0, copy);
    onUpdatePreset({ frames: next });
    onSelectFrameIdx(safeIdx + 1);
  };

  const handleTweenToNext = () => {
    if (!activeFrame || safeIdx >= frames.length - 1 || frames.length >= 59) return;
    const nextFrame = frames[safeIdx + 1];
    const generated = interpolateTimelineFrames(activeFrame, nextFrame, 2);
    const next = [...frames];
    next.splice(safeIdx + 1, 0, ...generated);
    onUpdatePreset({ frames: next.slice(0, 60) });
    onSelectFrameIdx(safeIdx + 1);
  };

  const handleDeleteFrame = () => {
    if (frames.length <= 1) return;
    const next = frames.filter((_, i) => i !== safeIdx);
    onUpdatePreset({ frames: next });
    onSelectFrameIdx(Math.max(0, safeIdx - 1));
  };

  const handleAuto8Frames = () => {
    onUpdatePreset({
      frames: buildDefaultTimelineForPreset(preset, 8),
    });
    onSelectFrameIdx(0);
  };

  const handleAppendCellFrame = (cellIndex: number) => {
    if (frames.length >= 60) return;
    const base = activeFrame ?? {
      id: `frame_${Date.now().toString(36)}`,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      rotationDeg: 0,
      opacity: 1,
      blendMode: 'add' as const,
      showShape: false,
    };
    const nextFrame: VfxTimelineFrame = {
      ...structuredClone(base),
      id: `frame_${Date.now().toString(36)}`,
      cellIndex,
      showShape: false,
      sfxBuiltin: undefined,
      sfxUrl: undefined,
      flashTarget: undefined,
      shakeIntensity: undefined,
      emitSparks: undefined,
    };
    const next = [...frames, nextFrame];
    onUpdatePreset({ frames: next });
    onSelectFrameIdx(next.length - 1);
  };

  const handleGenerateFromCells = (cells: number[], pureSprite: boolean) => {
    const cleanCells = cells
      .map((c) => Math.max(0, Math.min(totalCells - 1, c)))
      .slice(0, 60);
    if (cleanCells.length === 0) return;
    const impactIdx = Math.min(
      cleanCells.length - 1,
      Math.max(0, Math.floor(cleanCells.length * 0.35))
    );
    const nextFrames: VfxTimelineFrame[] = cleanCells.map((cell, i) => ({
      id: `sheet_${Date.now().toString(36)}_${i}`,
      offsetX: 0,
      offsetY: 0,
      scale: 1.0,
      rotationDeg: 0,
      opacity: 1.0,
      flipX: preset.direction === 'left',
      blendMode: 'add',
      cellIndex: cell,
      showShape: !pureSprite,
      ...(i === impactIdx
        ? {
            flashTarget: 'target' as const,
            flashColor: preset.primaryColor || '#FFFFFF',
            flashIntensity: 0.55,
            shakeIntensity: 5,
            ...(preset.sfxUrl ? { sfxUrl: preset.sfxUrl } : {}),
            ...(preset.sfxBuiltin && preset.sfxBuiltin !== 'none'
              ? { sfxBuiltin: preset.sfxBuiltin }
              : {}),
          }
        : {}),
    }));
    onUpdatePreset({
      ...(pureSprite ? { shape: 'sprite_only', shockwave: false, sparkCount: 0 } : {}),
      frames: nextFrames,
    });
    onSelectFrameIdx(0);
  };

  const handleSetAllPureSprite = (pureSprite: boolean) => {
    onUpdatePreset({
      ...(pureSprite ? { shape: 'sprite_only', shockwave: false, sparkCount: 0 } : {}),
      frames: frames.map((f) => ({ ...f, showShape: !pureSprite })),
    });
  };

  const handleSplitPathToImpact = () => {
    if (frames.length < 3) return;
    const pathEnd = Math.max(1, Math.floor(frames.length * 0.35));
    onUpdatePreset({
      ...(!preset.trajectory || preset.trajectory === 'impact_only'
        ? { trajectory: 'straight' as const }
        : {}),
      frames: frames.map((f, idx) => ({
        ...f,
        anchor: idx < pathEnd ? ('path' as const) : undefined,
      })),
    });
  };

  const handleFpsChange = (nextFps: number) => {
    const safeNextFps = Math.max(4, Math.min(60, Math.round(nextFps)));
    if (safeNextFps === fps) return;
    if (hasCustomDurations) {
      const ratio = fps / safeNextFps;
      onUpdatePreset({
        fps: safeNextFps,
        frames: frames.map((f) =>
          f.durationMs !== undefined
            ? {
                ...f,
                durationMs: Math.round(
                  Math.max(10, Math.min(1000, f.durationMs * ratio))
                ),
              }
            : f
        ),
      });
    } else {
      onUpdatePreset({ fps: safeNextFps });
    }
  };

  const handleResetCustomDurations = () => {
    onUpdatePreset({
      frames: frames.map((f) => ({ ...f, durationMs: undefined })),
    });
  };

  const handleApplySnappySlash = (dir: VfxSlashSweepDir, comboSplits: 1 | 3 = 1) => {
    if (frames.length < 2) return;
    const curved = applySnappySlashCurve(frames, {
      direction: dir,
      primaryColor: preset.primaryColor,
      sfxBuiltin: preset.sfxBuiltin,
      comboSplits,
    });
    const nextPatch: Partial<CustomVfxPreset> = {
      frames: curved,
      frameSmear: true,
      fps: Math.max(30, preset.fps || 30),
    };
    onUpdatePreset(nextPatch);
    onPreviewPreset?.({ ...preset, ...nextPatch });
  };

  const activeSheetUrl = activeFrame?.spriteUrl || preset.spriteUrl;

  return (
    <div className="space-y-3 rounded-lg border border-[#C9A66B]/35 bg-[#110E0F] p-3">
      {/* Global FPS + Sprite Sheet Grid Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pb-2 border-b border-[#2B2320]">
        <div className="space-y-1">
          <div className="flex justify-between items-center gap-1 text-[10px] text-[#C9A66B]">
            <span>Kecepatan Timeline (FPS)</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[#FFFDF7]">
                {fps} fps · total {totalMs}ms
              </span>
              {hasCustomDurations && (
                <button
                  type="button"
                  onClick={handleResetCustomDurations}
                  title="Hapus durasi per-frame agar semua frame memakai kecepatan FPS seragam"
                  className="rounded border border-[#3C332B] bg-[#1B1718] hover:border-[#C9A66B] px-1.5 py-0.5 text-[9px] text-[#D9D2C5] cursor-pointer"
                >
                  Reset Durasi
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={4}
            max={60}
            step={1}
            value={fps}
            onChange={(e) => handleFpsChange(Number(e.target.value))}
            className="w-full accent-[#C9A66B]"
          />
        </div>

        <label className="space-y-1">
          <div className="flex justify-between text-[10px] text-[#C9A66B]">
            <span>Sprite Sheet Kolom</span>
            <span className="font-mono text-[#FFFDF7]">{cols}</span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={cols}
            onChange={(e) =>
              onUpdatePreset({ spriteSheetCols: Number(e.target.value) })
            }
            className="w-full accent-[#C9A66B]"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-[10px] text-[#C9A66B]">
            <span>Sprite Sheet Baris</span>
            <span className="font-mono text-[#FFFDF7]">{rows}</span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={rows}
            onChange={(e) =>
              onUpdatePreset({ spriteSheetRows: Number(e.target.value) })
            }
            className="w-full accent-[#C9A66B]"
          />
        </label>
      </div>

      {/* Motion Smear & 1-Click Snappy Slash Curves */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2B2320] text-[11px]">
        <label className="inline-flex items-center gap-2 text-[#EFE6D5] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(preset.frameSmear)}
            onChange={(e) => onUpdatePreset({ frameSmear: e.target.checked })}
            className="accent-[#C9A66B]"
          />
          <span className="font-semibold text-[#FDE68A]">
            Motion Smear (Haluskan Transisi Frame)
          </span>
          <span className="text-[10px] text-[#9E9484] hidden sm:inline">
            · Jejak transparan frame sebelumnya agar tebasan sprite mulus
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-[#C9A66B] mr-1">Kurva Cepat:</span>
          <button
            type="button"
            disabled={frames.length < 2}
            onClick={() => handleApplySnappySlash('down_right', 1)}
            title="Terapkan kurva kecepatan, skala membesar, hitstop & geseran arah tebasan kanan-bawah"
            className="rounded border border-[#FACC15]/50 bg-[#251E10] hover:bg-[#362B16] disabled:opacity-40 px-2 py-0.5 text-[10px] font-semibold text-[#FDE047] cursor-pointer"
          >
            Tebas Dinamis ↘
          </button>
          <button
            type="button"
            disabled={frames.length < 2}
            onClick={() => handleApplySnappySlash('up_right', 1)}
            title="Kurva tebasan menyabet ke atas-kanan"
            className="rounded border border-[#FACC15]/50 bg-[#251E10] hover:bg-[#362B16] disabled:opacity-40 px-2 py-0.5 text-[10px] font-semibold text-[#FDE047] cursor-pointer"
          >
            Tebas ↗
          </button>
          <button
            type="button"
            disabled={frames.length < 2}
            onClick={() => handleApplySnappySlash('horizontal', 1)}
            title="Kurva tebasan menyabet mendatar ke kanan"
            className="rounded border border-[#FACC15]/50 bg-[#251E10] hover:bg-[#362B16] disabled:opacity-40 px-2 py-0.5 text-[10px] font-semibold text-[#FDE047] cursor-pointer"
          >
            Tebas →
          </button>
          <button
            type="button"
            disabled={frames.length < 2}
            onClick={() => handleApplySnappySlash('left', 1)}
            title="Kurva tebasan menyabet ke kiri (serangan musuh)"
            className="rounded border border-[#FACC15]/50 bg-[#251E10] hover:bg-[#362B16] disabled:opacity-40 px-2 py-0.5 text-[10px] font-semibold text-[#FDE047] cursor-pointer"
          >
            Tebas ↙
          </button>
          <button
            type="button"
            disabled={frames.length < 6}
            onClick={() => handleApplySnappySlash('down_right', 3)}
            title="Bagi frame menjadi 3 tebasan beruntun (↘ lalu ↗ lalu → dengan finisher)"
            className={`rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 ${
              frames.length >= 18
                ? 'border-[#38BDF8]/70 bg-[#102636] hover:bg-[#17364D] text-[#7DD3FC]'
                : 'border-[#38BDF8]/40 bg-[#111D24] hover:bg-[#172933] text-[#BAE6FD]'
            }`}
          >
            Kombo 3 Tebasan
          </button>
        </div>
      </div>

      {/* Filmstrip Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider text-[#FDE68A]">
          <Film className="w-3.5 h-3.5" />
          <span>Timeline Frame RPG Maker ({frames.length}/60)</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={frames.length >= 60}
            onClick={handleAddFrame}
            className="inline-flex items-center gap-1 rounded border border-[#86EFAC]/50 bg-[#14281D] hover:bg-[#1B3828] disabled:opacity-40 px-2 py-1 text-[10px] font-semibold text-[#86EFAC] cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Frame
          </button>
          <button
            type="button"
            disabled={!activeFrame || frames.length >= 60}
            onClick={handleDuplicateFrame}
            className="inline-flex items-center gap-1 rounded border border-[#3C332B] bg-[#1B1718] hover:border-[#C9A66B] disabled:opacity-40 px-2 py-1 text-[10px] text-[#EFE6D5] cursor-pointer"
          >
            <Copy className="w-3 h-3" /> Duplikat
          </button>
          <button
            type="button"
            disabled={!activeFrame || safeIdx >= frames.length - 1 || frames.length >= 59}
            onClick={handleTweenToNext}
            title="Sisipkan 2 frame interpolasi otomatis menuju frame berikutnya"
            className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/50 bg-[#11222B] hover:bg-[#18313D] disabled:opacity-40 px-2 py-1 text-[10px] text-[#BAE6FD] cursor-pointer"
          >
            <Wand2 className="w-3 h-3" /> Tween (+2)
          </button>
          <button
            type="button"
            onClick={handleAuto8Frames}
            className="inline-flex items-center gap-1 rounded border border-[#C9A66B]/60 bg-[#251C12] hover:bg-[#332617] px-2 py-1 text-[10px] text-[#FDE68A] cursor-pointer"
          >
            Auto 8 Frame
          </button>
          <button
            type="button"
            disabled={frames.length < 3}
            onClick={handleSplitPathToImpact}
            title="Tandai frame awal sebagai fase meluncur (From -> Target) dan frame akhir sebagai ledakan"
            className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/50 bg-[#0E2430] hover:bg-[#163647] disabled:opacity-40 px-2 py-1 text-[10px] text-[#7DD3FC] cursor-pointer"
          >
            Split Terbang → Ledakan
          </button>
          <button
            type="button"
            disabled={frames.length <= 1}
            onClick={handleDeleteFrame}
            className="inline-flex items-center gap-1 rounded border border-[#7E2422] bg-[#261213] hover:bg-[#3A181A] disabled:opacity-40 px-2 py-1 text-[10px] text-[#FCA5A5] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> Hapus
          </button>
        </div>
      </div>

      {/* Visual RPG Maker Sprite Sheet Slicer & Picker */}
      {!activeSheetUrl && (
        <div className="rounded border border-[#2C2522] bg-[#151112] p-2.5">
          <AstraArtPickerField
            label="Pilih / Upload Sprite Sheet Utama untuk Dipotong Per Sel"
            value={preset.spriteUrl ?? ''}
            onChange={(url) => onUpdatePreset({ spriteUrl: url || undefined })}
            onUploadFile={uploadArtImage}
          />
        </div>
      )}
      <VfxSpriteSheetPicker
        spriteUrl={activeSheetUrl}
        cols={cols}
        rows={rows}
        padTop={preset.spriteSheetPadTop ?? 0}
        padBottom={preset.spriteSheetPadBottom ?? 0}
        padLeft={preset.spriteSheetPadLeft ?? 0}
        padRight={preset.spriteSheetPadRight ?? 0}
        selectedCellIndex={activeFrame?.cellIndex ?? 0}
        canAppend={frames.length < 60}
        onChangeGrid={(nextCols, nextRows) =>
          onUpdatePreset({ spriteSheetCols: nextCols, spriteSheetRows: nextRows })
        }
        onChangePadding={(padPatch) => onUpdatePreset(padPatch)}
        onSelectCell={(cellIdx) => {
          if (activeFrame) updateFrameAt(safeIdx, { cellIndex: cellIdx });
        }}
        onAppendCellFrame={handleAppendCellFrame}
        onGenerateFromCells={handleGenerateFromCells}
        onSetAllPureSprite={handleSetAllPureSprite}
      />

      {/* Horizontal Filmstrip Cells */}
      <div className="flex items-stretch gap-1.5 overflow-x-auto slim-scroll pb-1">
        {frames.map((f, idx) => {
          const isSelected = idx === safeIdx;
          const hasSfx = Boolean(f.sfxUrl || (f.sfxBuiltin && f.sfxBuiltin !== 'none'));
          const hasFlash = Boolean(f.flashTarget && f.flashTarget !== 'none');
          const hasShake = (f.shakeIntensity ?? 0) > 0;
          const hasSparks = (f.emitSparks ?? 0) > 0;
          const thumbUrl = f.spriteUrl || preset.spriteUrl;
          return (
            <button
              key={`${f.id}_${idx}`}
              type="button"
              onClick={() => onSelectFrameIdx(idx)}
              className={`min-w-[82px] rounded-md border px-2 py-1.5 text-left transition cursor-pointer shrink-0 flex flex-col justify-between gap-1 ${
                isSelected
                  ? 'bg-[#2C191A] border-[#FACC15] shadow-md'
                  : 'bg-[#181415] border-[#332B27] hover:border-[#C9A66B]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`font-mono text-[10px] font-bold ${
                    isSelected ? 'text-[#FDE047]' : 'text-[#EFE6D5]'
                  }`}
                >
                  #{idx + 1}
                </span>
                {f.anchor && f.anchor !== 'target' && (
                  <span
                    className={`text-[8px] font-mono px-1 rounded ${
                      f.anchor === 'path'
                        ? 'bg-[#0284C7]/40 text-[#7DD3FC]'
                        : 'bg-[#78350F]/60 text-[#FDE68A]'
                    }`}
                  >
                    {f.anchor === 'path'
                      ? f.trajectory && f.trajectory !== 'impact_only'
                        ? `PATH·${f.trajectory.slice(0, 4).toUpperCase()}`
                        : 'PATH'
                      : 'CAST'}
                  </span>
                )}
                {totalCells > 1 && (
                  <span className="text-[9px] font-mono text-[#C9A66B]">
                    c{f.cellIndex ?? 0}
                  </span>
                )}
              </div>
              {thumbUrl && (
                <div className="mx-auto rounded bg-black/50 border border-white/10 p-0.5">
                  <SpriteSheetCellThumb
                    spriteUrl={thumbUrl}
                    cols={cols}
                    rows={rows}
                    cellIndex={f.cellIndex ?? 0}
                    padTop={preset.spriteSheetPadTop ?? 0}
                    padBottom={preset.spriteSheetPadBottom ?? 0}
                    padLeft={preset.spriteSheetPadLeft ?? 0}
                    padRight={preset.spriteSheetPadRight ?? 0}
                    size={40}
                    flipX={f.flipX}
                    rotationDeg={f.rotationDeg}
                    opacity={f.opacity}
                  />
                </div>
              )}
              <div className="text-[9px] font-mono text-[#D9D2C5]/75 truncate text-center">
                {f.scale}x · {f.rotationDeg}°
              </div>
              <div className="flex items-center gap-1 min-h-[12px]">
                {hasSfx && (
                  <span title="Ada SFX di frame ini">
                    <Volume2 className="w-2.5 h-2.5 text-[#38BDF8]" />
                  </span>
                )}
                {hasFlash && (
                  <span title="Ada Flash warna">
                    <Zap className="w-2.5 h-2.5 text-[#FDE047]" />
                  </span>
                )}
                {hasShake && (
                  <span title="Ada Shake/Getaran">
                    <Activity className="w-2.5 h-2.5 text-[#FB7185]" />
                  </span>
                )}
                {hasSparks && (
                  <span title="Ada Sparks">
                    <Sparkles className="w-2.5 h-2.5 text-[#C084FC]" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Frame Inspector */}
      {activeFrame && (
        <div className="rounded-lg border border-[#332B27] bg-[#161213] p-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-display uppercase tracking-wider text-[#FDE68A]">
              Inspector Frame #{safeIdx + 1}
            </span>
            <span className="text-[10px] text-[#D9D2C5]/65">
              Tip: Aktifkan <strong>Mode Edit Frame</strong> di panggung preview untuk menyeret posisi X/Y langsung!
            </span>
          </div>

          {/* Position, Scale, Rotation, Opacity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C9A66B]">
                <span>Offset X</span>
                <span className="font-mono text-[#FFFDF7]">{activeFrame.offsetX} px</span>
              </div>
              <input
                type="range"
                min={-240}
                max={240}
                step={2}
                value={activeFrame.offsetX}
                onChange={(e) =>
                  updateFrameAt(safeIdx, { offsetX: Number(e.target.value) })
                }
                className="w-full accent-[#C9A66B]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C9A66B]">
                <span>Offset Y</span>
                <span className="font-mono text-[#FFFDF7]">{activeFrame.offsetY} px</span>
              </div>
              <input
                type="range"
                min={-240}
                max={240}
                step={2}
                value={activeFrame.offsetY}
                onChange={(e) =>
                  updateFrameAt(safeIdx, { offsetY: Number(e.target.value) })
                }
                className="w-full accent-[#C9A66B]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C9A66B]">
                <span>Skala Frame</span>
                <span className="font-mono text-[#FFFDF7]">{activeFrame.scale.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={3.0}
                step={0.05}
                value={activeFrame.scale}
                onChange={(e) =>
                  updateFrameAt(safeIdx, { scale: Number(e.target.value) })
                }
                className="w-full accent-[#C9A66B]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C9A66B]">
                <span>Rotasi</span>
                <span className="font-mono text-[#FFFDF7]">{activeFrame.rotationDeg}°</span>
              </div>
              <input
                type="range"
                min={-360}
                max={360}
                step={5}
                value={activeFrame.rotationDeg}
                onChange={(e) =>
                  updateFrameAt(safeIdx, { rotationDeg: Number(e.target.value) })
                }
                className="w-full accent-[#C9A66B]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C9A66B]">
                <span>Opasitas</span>
                <span className="font-mono text-[#FFFDF7]">
                  {Math.round(activeFrame.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={activeFrame.opacity}
                onChange={(e) =>
                  updateFrameAt(safeIdx, { opacity: Number(e.target.value) })
                }
                className="w-full accent-[#C9A66B]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C9A66B]">
                <span>Durasi Khusus (Opsional)</span>
                <span className="font-mono text-[#FFFDF7]">
                  {activeFrame.durationMs ? `${activeFrame.durationMs}ms` : `Auto (${defaultFrameMs}ms)`}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={10}
                  max={1000}
                  placeholder={`${defaultFrameMs}`}
                  value={activeFrame.durationMs ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    updateFrameAt(safeIdx, {
                      durationMs: v ? Math.max(10, Math.min(1000, Number(v))) : undefined,
                    });
                  }}
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-xs font-mono"
                />
                {activeFrame.durationMs !== undefined && (
                  <button
                    type="button"
                    onClick={() => updateFrameAt(safeIdx, { durationMs: undefined })}
                    className="px-2 py-1 rounded border border-[#3C332B] text-[10px] text-[#D9D2C5] cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>
            </label>
          </div>

          {/* Toggles + Blend + Sprite Sheet Cell Picker */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#EFE6D5] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeFrame.flipX)}
                onChange={(e) => updateFrameAt(safeIdx, { flipX: e.target.checked })}
                className="accent-[#C9A66B]"
              />
              Flip Horizontal
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#EFE6D5] cursor-pointer">
              <input
                type="checkbox"
                checked={activeFrame.showShape !== false}
                onChange={(e) => updateFrameAt(safeIdx, { showShape: e.target.checked })}
                className="accent-[#C9A66B]"
              />
              Tampilkan Bentuk Prosedural
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#EFE6D5]">
              <span>Blend:</span>
              <select
                value={activeFrame.blendMode ?? 'add'}
                onChange={(e) =>
                  updateFrameAt(safeIdx, {
                    blendMode: e.target.value === 'normal' ? 'normal' : 'add',
                  })
                }
                className="rounded bg-[#FFFDF7] text-[#141313] px-2 py-0.5 text-[11px]"
              >
                <option value="add">Additive (Glow RPG Maker)</option>
                <option value="normal">Normal</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#EFE6D5]">
              <span>Posisi Frame:</span>
              <select
                value={activeFrame.anchor ?? 'target'}
                onChange={(e) => {
                  const val = e.target.value as VfxFrameAnchor;
                  updateFrameAt(safeIdx, {
                    anchor: val === 'target' ? undefined : val,
                    ...(val !== 'path' ? { trajectory: undefined } : {}),
                  });
                }}
                className="rounded bg-[#FFFDF7] text-[#141313] px-2 py-0.5 text-[11px]"
              >
                <option value="target">Target (Ledakan)</option>
                <option value="path">Lintasan (From → Target)</option>
                <option value="caster">Penyerang (Cast)</option>
              </select>
            </label>
            {activeFrame.anchor === 'path' && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#7DD3FC]">
                <span>Lintasan Frame:</span>
                <select
                  value={activeFrame.trajectory ?? 'impact_only'}
                  onChange={(e) => {
                    const val = e.target.value as VfxTrajectory;
                    updateFrameAt(safeIdx, {
                      trajectory: val === 'impact_only' ? undefined : val,
                    });
                  }}
                  className="rounded bg-[#FFFDF7] text-[#141313] px-2 py-0.5 text-[11px]"
                >
                  <option value="impact_only">Ikuti Preset Utama</option>
                  {VFX_TRAJECTORIES.filter(
                    (tr) => tr.id !== 'impact_only' && tr.id !== 'beam'
                  ).map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Sprite-Sheet Cell Note (full visual picker is above filmstrip) */}
          {totalCells > 1 && (
            <div className="text-[10px] text-[#BAE6FD]/80 rounded border border-[#2C2522] bg-[#120F10] px-2.5 py-1.5">
              Sel aktif: <strong className="font-mono text-[#FDE047]">#{activeFrame.cellIndex ?? 0}</strong> (dari grid {cols}×{rows}). Klik langsung gambar sprite sheet di atas untuk mengganti sel frame ini.
            </div>
          )}

          {/* Optional Frame Sprite Override */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-end">
            <AstraArtPickerField
              label={`Sprite Khusus Frame #${safeIdx + 1} (Opsional)`}
              value={activeFrame.spriteUrl ?? ''}
              onChange={(url) =>
                updateFrameAt(safeIdx, { spriteUrl: url || undefined })
              }
              onUploadFile={uploadArtImage}
            />
            <div className="flex items-center gap-2">
              <label className="flex-1 space-y-1">
                <span className="text-[10px] text-[#D9D2C5]/75">
                  Tint Warna Frame (Opsional)
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={activeFrame.tintColor || preset.primaryColor}
                    onChange={(e) =>
                      updateFrameAt(safeIdx, {
                        tintColor: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-8 h-7 rounded border border-[#3C332B] bg-transparent cursor-pointer"
                  />
                  <input
                    value={activeFrame.tintColor ?? ''}
                    placeholder="Bawaan Preset"
                    onChange={(e) =>
                      updateFrameAt(safeIdx, {
                        tintColor: e.target.value.trim().toUpperCase() || undefined,
                      })
                    }
                    className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-xs font-mono"
                  />
                  {activeFrame.tintColor && (
                    <button
                      type="button"
                      onClick={() => updateFrameAt(safeIdx, { tintColor: undefined })}
                      className="px-2 py-1 rounded border border-[#3C332B] text-[10px] text-[#D9D2C5] cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </label>
            </div>
          </div>

          {/* RPG Maker Flash, Shake & Sparks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded border border-[#2C2522] bg-[#120F10] p-2.5">
            <label className="space-y-1">
              <span className="text-[10px] text-[#FDE047]">Flash Layar / Target</span>
              <select
                value={activeFrame.flashTarget ?? 'none'}
                onChange={(e) => {
                  const target = e.target.value as VfxFlashTarget;
                  updateFrameAt(safeIdx, {
                    flashTarget: target === 'none' ? undefined : target,
                    flashColor:
                      target === 'none'
                        ? undefined
                        : activeFrame.flashColor || preset.primaryColor,
                    flashIntensity:
                      target === 'none' ? undefined : activeFrame.flashIntensity ?? 0.65,
                  });
                }}
                className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-xs"
              >
                <option value="none">Tanpa Flash</option>
                <option value="target">Flash di Target</option>
                <option value="screen">Flash Seluruh Layar</option>
              </select>
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#FDE047]">
                <span>Warna &amp; Kuat Flash</span>
                <span className="font-mono text-[#FFFDF7]">
                  {Math.round((activeFrame.flashIntensity ?? 0.65) * 100)}%
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  disabled={!activeFrame.flashTarget || activeFrame.flashTarget === 'none'}
                  value={activeFrame.flashColor || preset.primaryColor}
                  onChange={(e) =>
                    updateFrameAt(safeIdx, {
                      flashColor: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-8 h-6 rounded border border-[#3C332B] bg-transparent cursor-pointer disabled:opacity-40"
                />
                <input
                  type="range"
                  disabled={!activeFrame.flashTarget || activeFrame.flashTarget === 'none'}
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={activeFrame.flashIntensity ?? 0.65}
                  onChange={(e) =>
                    updateFrameAt(safeIdx, {
                      flashIntensity: Number(e.target.value),
                    })
                  }
                  className="flex-1 accent-[#FDE047] disabled:opacity-40"
                />
              </div>
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#FB7185]">
                <span>Getaran / Shake</span>
                <span className="font-mono text-[#FFFDF7]">
                  {activeFrame.shakeIntensity ?? 0} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={activeFrame.shakeIntensity ?? 0}
                onChange={(e) =>
                  updateFrameAt(safeIdx, {
                    shakeIntensity: Number(e.target.value) || undefined,
                  })
                }
                className="w-full accent-[#FB7185]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#C084FC]">
                <span>Percikan (Sparks)</span>
                <span className="font-mono text-[#FFFDF7]">
                  {activeFrame.emitSparks ?? 0}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={activeFrame.emitSparks ?? 0}
                onChange={(e) =>
                  updateFrameAt(safeIdx, {
                    emitSparks: Number(e.target.value) || undefined,
                  })
                }
                className="w-full accent-[#C084FC]"
              />
            </label>
          </div>

          {/* Per-Frame SFX Trigger */}
          <div className="rounded border border-[#38BDF8]/30 bg-[#0F171D] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider text-[#7DD3FC]">
                <Volume2 className="w-3.5 h-3.5" />
                <span>SFX Khusus Frame #{safeIdx + 1} (Timing RPG Maker)</span>
              </div>
              <button
                type="button"
                disabled={
                  !activeFrame.sfxUrl &&
                  (!activeFrame.sfxBuiltin || activeFrame.sfxBuiltin === 'none')
                }
                onClick={() =>
                  sfx.playVfxSfx({
                    url: activeFrame.sfxUrl,
                    builtin: activeFrame.sfxBuiltin,
                    volume: activeFrame.sfxVolume ?? preset.sfxVolume ?? 0.85,
                    pitch: activeFrame.sfxPitch ?? preset.sfxPitch ?? 1.0,
                    forcePreview: true,
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#142937] hover:bg-[#1B3A4E] disabled:opacity-40 px-2 py-0.5 text-[10px] font-semibold text-[#BAE6FD] cursor-pointer disabled:cursor-not-allowed"
              >
                <Volume2 className="w-3 h-3" /> Tes SFX Frame
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[#BAE6FD]/80">Suara Bawaan</span>
                <select
                  value={activeFrame.sfxBuiltin ?? 'none'}
                  onChange={(e) => {
                    const v = e.target.value as VfxBuiltinSfx;
                    updateFrameAt(safeIdx, {
                      sfxBuiltin: v === 'none' ? undefined : v,
                    });
                  }}
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                >
                  {VFX_BUILTIN_SFX_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="sm:col-span-2 space-y-1">
                <span className="text-[10px] text-[#BAE6FD]/80">
                  Audio Kustom Frame (MP3/WAV/OGG)
                </span>
                <div className="flex items-center gap-1">
                  <input
                    value={activeFrame.sfxUrl ?? ''}
                    onChange={(e) =>
                      updateFrameAt(safeIdx, {
                        sfxUrl: e.target.value.trim() || undefined,
                      })
                    }
                    placeholder="Kosong = pakai suara bawaan"
                    className="flex-1 min-w-0 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                  />
                  <label className="inline-flex items-center gap-1 rounded bg-[#233947] hover:bg-[#2E4D60] border border-[#38BDF8]/50 px-2 py-1 text-[10px] font-semibold text-[#E0F2FE] cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" /> Upload
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadAudio(f);
                        if (url) updateFrameAt(safeIdx, { sfxUrl: url });
                      }}
                    />
                  </label>
                  {activeFrame.sfxUrl && (
                    <button
                      type="button"
                      onClick={() => updateFrameAt(safeIdx, { sfxUrl: undefined })}
                      className="px-1.5 py-1 rounded border border-[#7E2422] bg-[#261213] text-[10px] text-[#FCA5A5] cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#BAE6FD]/80">
                    <span>Vol</span>
                    <span className="font-mono">
                      {Math.round((activeFrame.sfxVolume ?? preset.sfxVolume ?? 0.85) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={activeFrame.sfxVolume ?? preset.sfxVolume ?? 0.85}
                    onChange={(e) =>
                      updateFrameAt(safeIdx, { sfxVolume: Number(e.target.value) })
                    }
                    className="w-full accent-[#38BDF8]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#BAE6FD]/80">
                    <span>Pitch</span>
                    <span className="font-mono">
                      {(activeFrame.sfxPitch ?? preset.sfxPitch ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={activeFrame.sfxPitch ?? preset.sfxPitch ?? 1}
                    onChange={(e) =>
                      updateFrameAt(safeIdx, { sfxPitch: Number(e.target.value) })
                    }
                    className="w-full accent-[#38BDF8]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
