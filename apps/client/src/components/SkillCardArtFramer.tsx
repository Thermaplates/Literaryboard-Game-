import { useEffect, useRef, useState } from 'react';
import { Move, RotateCcw, Shield, Sparkles, Swords, Wand2, ZoomIn } from 'lucide-react';
import type { ChampionCardCategory, ChampionSkillCard } from '@aetherboard/shared';
import { getSkillArtFrameValues, getSkillArtImgStyle } from '../champions/skillArtStyle';

interface SkillCardArtFramerProps {
  card: Pick<
    ChampionSkillCard,
    | 'name'
    | 'category'
    | 'energyCost'
    | 'artUrl'
    | 'artPositionX'
    | 'artPositionY'
    | 'artScale'
    | 'isPowerCard'
    | 'description'
    | 'copiesInDeck'
  >;
  artUrl?: string;
  onChange: (frame: {
    artPositionX: number;
    artPositionY: number;
    artScale: number;
  }) => void;
}

const PREVIEW_CATEGORY_STYLE: Record<
  ChampionCardCategory,
  { headerBg: string; border: string; tag: string; icon: typeof Swords }
> = {
  attack: {
    headerBg: 'bg-[#551414]',
    border: 'border-[#DC2626]/70',
    tag: 'SERANG',
    icon: Swords,
  },
  defend: {
    headerBg: 'bg-[#1D3557]',
    border: 'border-[#38BDF8]/70',
    tag: 'BERTAHAN',
    icon: Shield,
  },
  skill: {
    headerBg: 'bg-[#4C3210]',
    border: 'border-[#F59E0B]/70',
    tag: 'SKILL',
    icon: Sparkles,
  },
  spell: {
    headerBg: 'bg-[#3B1D5E]',
    border: 'border-[#A855F7]/70',
    tag: 'SIHIR',
    icon: Wand2,
  },
};

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function SkillCardArtFramer({ card, artUrl, onChange }: SkillCardArtFramerProps) {
  const effectiveUrl = artUrl || card.artUrl;
  const frame = getSkillArtFrameValues(card);
  const imgStyle = getSkillArtImgStyle({
    artPositionX: frame.x,
    artPositionY: frame.y,
    artScale: frame.scale,
  });

  const dragBoxRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const wheelStateRef = useRef({
    x: frame.x,
    y: frame.y,
    scale: frame.scale,
    onChange,
  });
  wheelStateRef.current = { x: frame.x, y: frame.y, scale: frame.scale, onChange };

  useEffect(() => {
    const el = dragBoxRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cur = wheelStateRef.current;
      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      cur.onChange({
        artPositionX: Math.round(clampVal(cur.x, 0, 100)),
        artPositionY: Math.round(clampVal(cur.y, 0, 100)),
        artScale: Math.round(clampVal(cur.scale + delta, 0.8, 2.5) * 100) / 100,
      });
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [effectiveUrl]);

  if (!effectiveUrl) {
    return null;
  }

  const catStyle = PREVIEW_CATEGORY_STYLE[card.category] ?? PREVIEW_CATEGORY_STYLE.skill;
  const CatIcon = catStyle.icon;

  const commitFrame = (x: number, y: number, scale: number) => {
    onChange({
      artPositionX: Math.round(clampVal(x, 0, 100)),
      artPositionY: Math.round(clampVal(y, 0, 100)),
      artScale: Math.round(clampVal(scale, 0.8, 2.5) * 100) / 100,
    });
  };

  return (
    <div className="rounded-sm border border-[#A6834B]/45 bg-[#110E0E] p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-display uppercase tracking-wider text-[#F4D98B]">
          <Move className="w-3.5 h-3.5 text-[#C9A66B]" />
          Atur Posisi & Zoom Gambar (Live Preview)
        </div>
        <div className="text-[10px] font-mono text-[#C9A66B]">
          X {Math.round(frame.x)}% · Y {Math.round(frame.y)}% · {frame.scale.toFixed(2)}x
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-start">
        {/* Interactive Drag & Wheel Canvas (Vault / Kartu Power Ratio) */}
        <div className="space-y-1.5">
          <div
            ref={dragBoxRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragStartRef.current = {
                clientX: e.clientX,
                clientY: e.clientY,
                startX: frame.x,
                startY: frame.y,
              };
              setDragging(true);
            }}
            onPointerMove={(e) => {
              const start = dragStartRef.current;
              const box = dragBoxRef.current;
              if (!start || !box) return;
              const rect = box.getBoundingClientRect();
              const width = Math.max(1, rect.width);
              const height = Math.max(1, rect.height);
              const dx = e.clientX - start.clientX;
              const dy = e.clientY - start.clientY;
              const nextX = clampVal(start.startX - (dx / width) * 100, 0, 100);
              const nextY = clampVal(start.startY - (dy / height) * 100, 0, 100);
              commitFrame(nextX, nextY, frame.scale);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              dragStartRef.current = null;
              setDragging(false);
            }}
            onPointerCancel={() => {
              dragStartRef.current = null;
              setDragging(false);
            }}
            className={`relative h-48 sm:h-52 w-full rounded-md overflow-hidden border bg-[#0A0808] touch-none select-none ${
              dragging
                ? 'border-[#F4D98B] cursor-grabbing ring-1 ring-[#F4D98B]/60'
                : 'border-[#C9A66B]/60 cursor-grab'
            }`}
          >
            <img
              src={effectiveUrl}
              alt={card.name || 'Preview Skill'}
              draggable={false}
              style={imgStyle}
              className="w-full h-full object-cover pointer-events-none"
            />
            <div className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-[#C9A66B]/40 text-[10px] text-[#EFE6D5]/90">
              Geser (drag) untuk atur posisi · Scroll untuk zoom
            </div>
            <div
              style={{ left: `${frame.x}%`, top: `${frame.y}%` }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-[#FDE68A] bg-[#551414]/80 shadow transition-opacity ${
                dragging ? 'opacity-100 scale-110' : 'opacity-65'
              }`}
            />
          </div>
          <div className="text-[10px] text-[#C9A66B]/75">
            Preview rasio banner Kartu Power / Vault
          </div>
        </div>

        {/* Live Mini-Replica Arena Hand Card */}
        <div className="flex flex-col items-center md:items-start gap-1.5">
          <div
            className={`w-36 h-56 shrink-0 rounded-sm border-2 bg-[#161413] flex flex-col overflow-hidden text-left shadow-lg ${catStyle.border}`}
          >
            <div className={`px-2 py-1 ${catStyle.headerBg} flex items-center justify-between gap-1`}>
              <span className="inline-flex items-center gap-1 text-[8px] font-display uppercase tracking-wider text-[#FFFDF7]">
                <CatIcon className="w-2.5 h-2.5" />
                {catStyle.tag}
              </span>
              <span className="w-5 h-5 rounded-full bg-[#141313] border border-[#C9A66B] flex items-center justify-center font-gothic text-xs text-[#F4D98B]">
                {card.energyCost}
              </span>
            </div>

            <div className="h-24 bg-[#0E0C0C] overflow-hidden shrink-0 border-b border-white/10">
              <img
                src={effectiveUrl}
                alt={card.name || 'Preview Kartu Tangan'}
                draggable={false}
                style={imgStyle}
                className="w-full h-full object-cover pointer-events-none"
              />
            </div>

            <div className="flex-1 p-2 flex flex-col justify-between min-h-0">
              <div className="space-y-0.5">
                {card.isPowerCard && (
                  <div className="text-[8px] font-display uppercase tracking-wider text-[#FACC15]">
                    ★ ULTIMATE
                  </div>
                )}
                <div className="font-gothic text-sm text-[#FFFDF7] leading-tight truncate">
                  {card.name || 'Kartu Skill'}
                </div>
                <p className="text-[9px] text-[#EFE6D5]/75 line-clamp-3 leading-snug">
                  {card.description || 'Deskripsi kartu skill.'}
                </p>
              </div>
              <div className="pt-1 border-t border-white/10 text-[9px] font-mono text-[#C9A66B] truncate">
                x{card.copiesInDeck ?? 1} di Dek
              </div>
            </div>
          </div>
          <div className="text-[10px] text-[#C9A66B]/75">Preview Kartu Tangan Arena</div>
        </div>
      </div>

      {/* Sliders & Quick Presets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1 text-[10px] text-[#C9A66B]">
          <div className="flex items-center justify-between">
            <span>Posisi X</span>
            <span className="font-mono text-[#FFFDF7]">{Math.round(frame.x)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(frame.x)}
            onChange={(e) => commitFrame(Number(e.target.value), frame.y, frame.scale)}
            className="w-full accent-[#C9A66B] cursor-pointer"
          />
        </label>
        <label className="space-y-1 text-[10px] text-[#C9A66B]">
          <div className="flex items-center justify-between">
            <span>Posisi Y</span>
            <span className="font-mono text-[#FFFDF7]">{Math.round(frame.y)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(frame.y)}
            onChange={(e) => commitFrame(frame.x, Number(e.target.value), frame.scale)}
            className="w-full accent-[#C9A66B] cursor-pointer"
          />
        </label>
        <label className="space-y-1 text-[10px] text-[#C9A66B]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1">
              <ZoomIn className="w-3 h-3" /> Zoom
            </span>
            <span className="font-mono text-[#FFFDF7]">{frame.scale.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={0.8}
            max={2.5}
            step={0.05}
            value={frame.scale}
            onChange={(e) => commitFrame(frame.x, frame.y, Number(e.target.value))}
            className="w-full accent-[#C9A66B] cursor-pointer"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => commitFrame(50, 10, frame.scale)}
          className="px-2 py-1 rounded-sm border border-[#3C332B] bg-[#161312] hover:border-[#C9A66B] text-[10px] text-[#EFE6D5] cursor-pointer"
        >
          Atas (50/10)
        </button>
        <button
          type="button"
          onClick={() => commitFrame(50, 50, frame.scale)}
          className="px-2 py-1 rounded-sm border border-[#3C332B] bg-[#161312] hover:border-[#C9A66B] text-[10px] text-[#EFE6D5] cursor-pointer"
        >
          Tengah (50/50)
        </button>
        <button
          type="button"
          onClick={() => commitFrame(50, 85, frame.scale)}
          className="px-2 py-1 rounded-sm border border-[#3C332B] bg-[#161312] hover:border-[#C9A66B] text-[10px] text-[#EFE6D5] cursor-pointer"
        >
          Bawah (50/85)
        </button>
        <button
          type="button"
          onClick={() => commitFrame(50, 20, 1)}
          className="px-2 py-1 rounded-sm border border-[#551414] bg-[#241213] hover:border-[#FCA5A5] text-[10px] text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer ml-auto"
        >
          <RotateCcw className="w-3 h-3" />
          Reset (50/20 · 1x)
        </button>
      </div>
    </div>
  );
}
