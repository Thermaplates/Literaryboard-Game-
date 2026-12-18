import { useEffect, useMemo, useRef, useState } from 'react';
import { Grid, Layers, PlusCircle, ScanSearch, Sparkles, SlidersHorizontal, Wand2 } from 'lucide-react';
import {
  detectSpriteSheetGridFromImage,
  scanSpriteSheetNonEmptyCells,
} from '../vfx/vfxMath';

interface VfxSpriteSheetPickerProps {
  spriteUrl?: string;
  cols: number;
  rows: number;
  padTop?: number;
  padBottom?: number;
  padLeft?: number;
  padRight?: number;
  selectedCellIndex: number;
  onChangeGrid: (cols: number, rows: number) => void;
  onChangePadding: (patch: {
    spriteSheetPadTop?: number;
    spriteSheetPadBottom?: number;
    spriteSheetPadLeft?: number;
    spriteSheetPadRight?: number;
  }) => void;
  onSelectCell: (cellIndex: number) => void;
  onAppendCellFrame: (cellIndex: number) => void;
  onGenerateFromCells: (cells: number[], pureSprite: boolean) => void;
  onSetAllPureSprite: (pureSprite: boolean) => void;
  canAppend: boolean;
  title?: string;
  highlightedCells?: number[];
  assignLabel?: string;
  appendLabel?: string;
  generateLabelPrefix?: string;
  hidePureSpriteAllButton?: boolean;
  hidePureSpriteCheckbox?: boolean;
}

const GRID_PRESETS: Array<{ cols: number; rows: number }> = [
  { cols: 1, rows: 1 },
  { cols: 4, rows: 2 },
  { cols: 4, rows: 4 },
  { cols: 5, rows: 2 },
  { cols: 5, rows: 4 },
  { cols: 5, rows: 5 },
  { cols: 5, rows: 6 },
  { cols: 6, rows: 4 },
  { cols: 6, rows: 5 },
  { cols: 6, rows: 8 },
  { cols: 8, rows: 2 },
  { cols: 8, rows: 4 },
];

export function VfxSpriteSheetPicker({
  spriteUrl,
  cols,
  rows,
  padTop = 0,
  padBottom = 0,
  padLeft = 0,
  padRight = 0,
  selectedCellIndex,
  onChangeGrid,
  onChangePadding,
  onSelectCell,
  onAppendCellFrame,
  onGenerateFromCells,
  onSetAllPureSprite,
  canAppend,
  title = 'Pemotong Sprite Sheet Visual',
  highlightedCells,
  assignLabel = 'Pasang ke Frame Aktif',
  appendLabel = 'Klik = Tambah Frame Baru',
  generateLabelPrefix = 'Ambil',
  hidePureSpriteAllButton = false,
  hidePureSpriteCheckbox = false,
}: VfxSpriteSheetPickerProps) {
  const safeCols = Math.max(1, Math.min(12, cols));
  const safeRows = Math.max(1, Math.min(12, rows));
  const totalCells = safeCols * safeRows;

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [clickMode, setClickMode] = useState<'assign' | 'append'>('assign');
  const [zoomPct, setZoomPct] = useState<number>(125);
  const [showMarginControls, setShowMarginControls] = useState<boolean>(false);
  const [rangeStart, setRangeStart] = useState<number>(0);
  const [rangeEnd, setRangeEnd] = useState<number>(() => Math.max(0, totalCells - 1));
  const [skipEmptyCells, setSkipEmptyCells] = useState<boolean>(true);
  const [pureSprite, setPureSprite] = useState<boolean>(true);
  const [nonEmptySet, setNonEmptySet] = useState<Set<number> | null>(null);
  const [detectMsg, setDetectMsg] = useState<string>('');

  useEffect(() => {
    setRangeStart((prev) => Math.max(0, Math.min(totalCells - 1, prev)));
    setRangeEnd((prev) =>
      Math.max(0, Math.min(totalCells - 1, prev === 0 && totalCells > 1 ? totalCells - 1 : prev))
    );
  }, [totalCells]);

  useEffect(() => {
    if (!spriteUrl) {
      imgRef.current = null;
      setImgSize(null);
      setNonEmptySet(null);
      setDetectMsg('');
      return;
    }
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active || img.naturalWidth <= 0) return;
      imgRef.current = img;
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      if (!active) return;
      imgRef.current = null;
      setImgSize(null);
      setNonEmptySet(null);
    };
    img.src = spriteUrl;
    return () => {
      active = false;
    };
  }, [spriteUrl]);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !imgSize) return;
    const activeCells = scanSpriteSheetNonEmptyCells(img, safeCols, safeRows, {
      top: padTop,
      bottom: padBottom,
      left: padLeft,
      right: padRight,
    });
    setNonEmptySet(new Set(activeCells));
  }, [imgSize, safeCols, safeRows, padTop, padBottom, padLeft, padRight]);

  const handleAutoDetect = () => {
    const img = imgRef.current;
    if (!img) return;
    const result = detectSpriteSheetGridFromImage(img, {
      top: padTop,
      bottom: padBottom,
      left: padLeft,
      right: padRight,
    });
    if (!result) {
      setDetectMsg('Gagal membaca pixel gambar (pastikan latar transparan/PNG).');
      return;
    }
    onChangeGrid(result.cols, result.rows);
    const firstValid = result.nonEmptyCells[0] ?? 0;
    const lastValid =
      result.nonEmptyCells[result.nonEmptyCells.length - 1] ??
      result.cols * result.rows - 1;
    setRangeStart(firstValid);
    setRangeEnd(lastValid);
    setNonEmptySet(new Set(result.nonEmptyCells));
    setDetectMsg(
      `Terdeteksi ${result.cols}×${result.rows} (${result.nonEmptyCells.length} sel terisi)`
    );
  };

  const cellsToGenerate = useMemo(() => {
    const s = Math.max(0, Math.min(totalCells - 1, rangeStart));
    const e = Math.max(0, Math.min(totalCells - 1, rangeEnd));
    const step = s <= e ? 1 : -1;
    const out: number[] = [];
    for (let c = s; step > 0 ? c <= e : c >= e; c += step) {
      if (skipEmptyCells && nonEmptySet && !nonEmptySet.has(c)) continue;
      out.push(c);
      if (out.length >= 60) break;
    }
    return out;
  }, [rangeStart, rangeEnd, totalCells, skipEmptyCells, nonEmptySet]);

  if (!spriteUrl) {
    return (
      <div className="rounded-lg border border-dashed border-[#C9A66B]/40 bg-[#151213] p-3 text-center text-[11px] text-[#D9D2C5]/70">
        Unggah atau pilih gambar <strong>Sprite Sheet</strong> terlebih dahulu untuk memotong dan mengambil sprite satu per satu seperti RPG Maker.
      </div>
    );
  }

  const innerWFrac = Math.max(0.1, 1 - (padLeft + padRight) / 100);
  const innerHFrac = Math.max(0.1, 1 - (padTop + padBottom) / 100);
  const cellW = imgSize ? Math.round((imgSize.w * innerWFrac) / safeCols) : null;
  const cellH = imgSize ? Math.round((imgSize.h * innerHFrac) / safeRows) : null;
  const previewMaxH = Math.round(310 * (zoomPct / 100));

  return (
    <div className="rounded-lg border border-[#C9A66B]/40 bg-[#151112] p-3 space-y-2.5 text-xs">
      {/* Header + Auto-Detect + Dimensions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider text-[#FDE68A]">
          <Grid className="w-3.5 h-3.5 text-[#C9A66B]" />
          <span>{title}</span>
          {detectMsg && (
            <span className="ml-1 px-1.5 py-0.5 rounded bg-[#142D1E] border border-[#4ADE80]/50 text-[#86EFAC] font-sans normal-case font-semibold">
              {detectMsg}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {imgSize && (
            <span className="text-[10px] font-mono text-[#BAE6FD]">
              {imgSize.w}×{imgSize.h}px · {safeCols}×{safeRows} ({totalCells} sel · {cellW}×{cellH}px)
            </span>
          )}
          <button
            type="button"
            onClick={handleAutoDetect}
            title="Deteksi otomatis jumlah Kolom × Baris dari celah transparan sprite sheet"
            className="inline-flex items-center gap-1 rounded border border-[#4ADE80]/60 bg-[#132C1E] hover:bg-[#193D29] px-2 py-0.5 text-[10px] font-semibold text-[#86EFAC] cursor-pointer"
          >
            <ScanSearch className="w-3 h-3" /> Auto-Deteksi Grid
          </button>
        </div>
      </div>

      {/* Grid Size Controls + Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-[#D9D2C5]/70 mr-1">Grid:</span>
          {GRID_PRESETS.map((gp) => {
            const active = gp.cols === safeCols && gp.rows === safeRows;
            return (
              <button
                key={`${gp.cols}x${gp.rows}`}
                type="button"
                onClick={() => {
                  onChangeGrid(gp.cols, gp.rows);
                  setRangeStart(0);
                  setRangeEnd(gp.cols * gp.rows - 1);
                  setDetectMsg('');
                }}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                  active
                    ? 'bg-[#C9A66B] border-[#FDE047] text-[#141110] font-bold'
                    : 'bg-[#1C1718] border-[#332B27] text-[#D9D2C5] hover:border-[#C9A66B]'
                }`}
              >
                {gp.cols}×{gp.rows}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <label className="inline-flex items-center gap-1 text-[#C9A66B]">
            <span>Kolom</span>
            <input
              type="number"
              min={1}
              max={12}
              value={safeCols}
              onChange={(e) =>
                onChangeGrid(
                  Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                  safeRows
                )
              }
              className="w-12 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-0.5 font-mono text-[11px]"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[#C9A66B]">
            <span>Baris</span>
            <input
              type="number"
              min={1}
              max={12}
              value={safeRows}
              onChange={(e) =>
                onChangeGrid(
                  safeCols,
                  Math.max(1, Math.min(12, Number(e.target.value) || 1))
                )
              }
              className="w-12 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-0.5 font-mono text-[11px]"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[#D9D2C5]">
            <span>Zoom</span>
            <input
              type="range"
              min={75}
              max={240}
              step={15}
              value={zoomPct}
              onChange={(e) => setZoomPct(Number(e.target.value))}
              className="w-16 accent-[#C9A66B]"
            />
            <span className="font-mono text-[#FDE68A]">{zoomPct}%</span>
          </label>
          <button
            type="button"
            onClick={() => setShowMarginControls((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer ${
              showMarginControls || padTop > 0 || padBottom > 0 || padLeft > 0 || padRight > 0
                ? 'bg-[#261D15] border-[#C9A66B] text-[#FDE68A]'
                : 'bg-[#1C1718] border-[#332B27] text-[#D9D2C5]'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" /> Margin
          </button>
        </div>
      </div>

      {/* Collapsible Margin Trim Bar */}
      {showMarginControls && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center rounded border border-[#C9A66B]/30 bg-[#120F10] p-2 text-[10px]">
          <label className="space-y-0.5">
            <div className="flex justify-between text-[#D9D2C5]">
              <span>Atas</span>
              <span className="font-mono">{padTop}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={0.5}
              value={padTop}
              onChange={(e) => onChangePadding({ spriteSheetPadTop: Number(e.target.value) })}
              className="w-full accent-[#C9A66B]"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[#D9D2C5]">
              <span>Bawah</span>
              <span className="font-mono">{padBottom}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={0.5}
              value={padBottom}
              onChange={(e) => onChangePadding({ spriteSheetPadBottom: Number(e.target.value) })}
              className="w-full accent-[#C9A66B]"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[#D9D2C5]">
              <span>Kiri</span>
              <span className="font-mono">{padLeft}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={0.5}
              value={padLeft}
              onChange={(e) => onChangePadding({ spriteSheetPadLeft: Number(e.target.value) })}
              className="w-full accent-[#C9A66B]"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[#D9D2C5]">
              <span>Kanan</span>
              <span className="font-mono">{padRight}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={0.5}
              value={padRight}
              onChange={(e) => onChangePadding({ spriteSheetPadRight: Number(e.target.value) })}
              className="w-full accent-[#C9A66B]"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              onChangePadding({
                spriteSheetPadTop: undefined,
                spriteSheetPadBottom: undefined,
                spriteSheetPadLeft: undefined,
                spriteSheetPadRight: undefined,
              })
            }
            className="rounded border border-[#7E2422] bg-[#261213] py-1 text-[10px] text-[#FCA5A5] cursor-pointer"
          >
            Reset 0%
          </button>
        </div>
      )}

      {/* Click Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#2C2522] bg-[#100D0E] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-[#D9D2C5]/75">Saat klik sel di bawah:</span>
          <button
            type="button"
            onClick={() => setClickMode('assign')}
            className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
              clickMode === 'assign'
                ? 'bg-[#2B2014] border-[#FACC15] text-[#FDE047]'
                : 'bg-[#191516] border-[#332B27] text-[#D9D2C5]'
            }`}
          >
            {assignLabel}
          </button>
          <button
            type="button"
            disabled={!canAppend}
            onClick={() => setClickMode('append')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer disabled:opacity-40 ${
              clickMode === 'append'
                ? 'bg-[#142B1D] border-[#4ADE80] text-[#86EFAC]'
                : 'bg-[#191516] border-[#332B27] text-[#D9D2C5]'
            }`}
          >
            <PlusCircle className="w-3 h-3" /> {appendLabel}
          </button>
        </div>

        {!hidePureSpriteAllButton && (
          <button
            type="button"
            onClick={() => onSetAllPureSprite(true)}
            title="Matikan bentuk prosedural di seluruh frame agar sprite tampil bersih apa adanya"
            className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/50 bg-[#12222C] hover:bg-[#19303E] px-2 py-0.5 text-[10px] text-[#BAE6FD] cursor-pointer"
          >
            <Layers className="w-3 h-3" /> Semua Frame Murni Sprite
          </button>
        )}
      </div>

      {/* Visual Sliced Sprite Sheet Grid */}
      <div className="max-h-[420px] overflow-auto slim-scroll admin-scroll-pane rounded border border-[#3C332B] bg-[repeating-conic-gradient(#1b1819_0%_25%,#121011_0%_50%)] [background-size:16px_16px] p-2.5 flex justify-center">
        <div className="relative inline-block">
          <img
            src={spriteUrl}
            alt="Sprite Sheet Preview"
            style={{ maxHeight: `${previewMaxH}px` }}
            className="block w-auto h-auto max-w-none select-none pointer-events-none"
          />
          <div
            className="absolute grid border border-[#C9A66B]/60"
            style={{
              top: `${padTop}%`,
              bottom: `${padBottom}%`,
              left: `${padLeft}%`,
              right: `${padRight}%`,
              gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${safeRows}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: totalCells }, (_, idx) => {
              const isSelected = idx === selectedCellIndex;
              const isEmpty = Boolean(nonEmptySet && !nonEmptySet.has(idx));
              const seqIdx = highlightedCells ? highlightedCells.indexOf(idx) : -1;
              const isInSequence = seqIdx >= 0;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (clickMode === 'append' && canAppend) {
                      onAppendCellFrame(idx);
                    } else {
                      onSelectCell(idx);
                    }
                  }}
                  title={
                    isEmpty
                      ? `Sel #${idx} (kosong/transparan)`
                      : clickMode === 'append'
                        ? `Tambah sel #${idx} ke urutan`
                        : `Pilih sel #${idx}`
                  }
                  className={`relative border transition cursor-pointer group ${
                    isSelected
                      ? 'border-[#FACC15] bg-[#FACC15]/20 ring-1 ring-inset ring-[#FACC15]'
                      : isInSequence
                        ? 'border-[#38BDF8] bg-[#38BDF8]/18 ring-1 ring-inset ring-[#38BDF8]/70'
                        : isEmpty
                          ? 'border-white/10 bg-black/35 hover:border-white/40'
                          : 'border-white/25 hover:border-[#38BDF8] hover:bg-[#38BDF8]/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 px-1 rounded text-[9px] font-mono leading-tight ${
                      isSelected
                        ? 'bg-[#FACC15] text-[#141110] font-bold'
                        : isInSequence
                          ? 'bg-[#0284C7] text-white font-bold'
                          : isEmpty
                            ? 'bg-black/50 text-white/35'
                            : 'bg-black/75 text-white/85 group-hover:bg-[#38BDF8] group-hover:text-black'
                    }`}
                  >
                    {idx}
                  </span>
                  {isInSequence && (
                    <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[8px] font-mono text-[#7DD3FC]">
                      #{seqIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 1-Click Range Sequence Generator */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#2C2522] bg-[#100D0E] px-2.5 py-2 text-[10px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[#FDE68A] font-semibold flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Ambil Rentang:
          </span>
          <label className="inline-flex items-center gap-1 text-[#D9D2C5]">
            <span>Dari Sel</span>
            <input
              type="number"
              min={0}
              max={totalCells - 1}
              value={rangeStart}
              onChange={(e) =>
                setRangeStart(Math.max(0, Math.min(totalCells - 1, Number(e.target.value) || 0)))
              }
              className="w-12 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-0.5 font-mono text-[11px]"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[#D9D2C5]">
            <span>s/d</span>
            <input
              type="number"
              min={0}
              max={totalCells - 1}
              value={rangeEnd}
              onChange={(e) =>
                setRangeEnd(Math.max(0, Math.min(totalCells - 1, Number(e.target.value) || 0)))
              }
              className="w-12 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-0.5 font-mono text-[11px]"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[#D9D2C5] cursor-pointer">
            <input
              type="checkbox"
              checked={skipEmptyCells}
              onChange={(e) => setSkipEmptyCells(e.target.checked)}
              className="accent-[#4ADE80]"
            />
            <span>Lewati Sel Kosong</span>
          </label>
          {!hidePureSpriteCheckbox && (
            <label className="inline-flex items-center gap-1 text-[#D9D2C5] cursor-pointer">
              <input
                type="checkbox"
                checked={pureSprite}
                onChange={(e) => setPureSprite(e.target.checked)}
                className="accent-[#C9A66B]"
              />
              <span>Murni Sprite</span>
            </label>
          )}
        </div>

        <button
          type="button"
          disabled={cellsToGenerate.length === 0}
          onClick={() => onGenerateFromCells(cellsToGenerate, pureSprite)}
          className="inline-flex items-center gap-1 rounded border border-[#C9A66B] bg-[#2B1F14] hover:bg-[#3A291A] disabled:opacity-40 px-2.5 py-1 font-semibold text-[#FDE68A] cursor-pointer"
        >
          <Wand2 className="w-3 h-3" /> {generateLabelPrefix} {cellsToGenerate.length} Sel
        </button>
      </div>
    </div>
  );
}
