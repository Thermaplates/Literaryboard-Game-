import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Film,
  Flame,
  Layers,
  Move,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_VFX_PRESETS,
  VFX_ANIMATION_STYLES,
  VFX_BINDING_GROUPS,
  VFX_BUILTIN_SFX_OPTIONS,
  VFX_CATEGORIES,
  VFX_SHAPES,
  VFX_TRAJECTORIES,
  buildDefaultTimelineForPreset,
  computePresetTotalDurationMs,
  validateVfxLibraryConfig,
  type CustomVfxPreset,
  type VfxAnimationStyle,
  type VfxBuiltinSfx,
  type VfxCategory,
  type VfxDirection,
  type VfxLibraryConfig,
  type VfxShape,
  type VfxTimelineFrame,
  type VfxTrajectory,
} from '@aetherboard/shared';
import { sfx } from '../audio/sfx';
import type { GraphicsQuality } from '../utils/gameSettings';
import { UnifiedVfxStage } from '../vfx/UnifiedVfxStage';
import type { VfxBurstRequest } from '../vfx/vfxEngineTypes';
import { AstraArtPickerField } from './AstraArtPickerField';
import { SpriteSheetCellThumb } from './SpriteSheetCellThumb';
import { VfxSpriteSheetPicker } from './VfxSpriteSheetPicker';
import { VfxTimelineEditor } from './VfxTimelineEditor';

interface VfxStudioPanelProps {
  config: VfxLibraryConfig;
  onChange: (next: VfxLibraryConfig) => void;
  onSave: (next: VfxLibraryConfig) => Promise<void>;
  onReset: () => Promise<void>;
  uploadArtImage: (file: File) => Promise<string | null>;
  uploadAudio: (file: File) => Promise<string | null>;
}

const COLOR_SWATCHES: Array<{
  label: string;
  primary: string;
  secondary: string;
  core: string;
}> = [
  { label: 'Emas Excalibur', primary: '#FDE047', secondary: '#F59E0B', core: '#FFFDF7' },
  { label: 'Merah Crimson', primary: '#FB7185', secondary: '#E11D48', core: '#FFE4E6' },
  { label: 'Api Scorch', primary: '#F97316', secondary: '#DC2626', core: '#FEF08A' },
  { label: 'Biru Aegis', primary: '#38BDF8', secondary: '#0EA5E9', core: '#E0F2FE' },
  { label: 'Ungu Void', primary: '#C084FC', secondary: '#6D28D9', core: '#FAF5FF' },
  { label: 'Zamrud Heal', primary: '#34D399', secondary: '#10B981', core: '#ECFDF5' },
];

export function VfxStudioPanel({
  config,
  onChange,
  onSave,
  onReset,
  uploadArtImage,
  uploadAudio,
}: VfxStudioPanelProps) {
  const [subTab, setSubTab] = useState<'editor' | 'bindings'>('editor');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | VfxCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(
    () => config.presets[0]?.id ?? DEFAULT_VFX_PRESETS[0].id
  );
  const [selectedFrameIdx, setSelectedFrameIdx] = useState<number>(0);
  const [editFrameOnStage, setEditFrameOnStage] = useState<boolean>(true);
  const [onionSkin, setOnionSkin] = useState<boolean>(true);
  const [previewTier, setPreviewTier] = useState<GraphicsQuality>('full');
  const [autoLoop, setAutoLoop] = useState(false);
  const [showProjSlicer, setShowProjSlicer] = useState(false);
  const [bursts, setBursts] = useState<VfxBurstRequest[]>([]);
  const [saving, setSaving] = useState(false);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    origOffX: number;
    origOffY: number;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const attackerRef = useRef<HTMLDivElement | null>(null);
  const target1Ref = useRef<HTMLDivElement | null>(null);
  const target2Ref = useRef<HTMLDivElement | null>(null);
  const burstSeqRef = useRef(0);
  const timeoutIdsRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const tid of timeoutIdsRef.current) {
        window.clearTimeout(tid);
      }
      timeoutIdsRef.current = [];
    };
  }, []);

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return config.presets.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.shape.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [config.presets, search, catFilter]);

  const activePreset =
    config.presets.find((p) => p.id === selectedId) ?? config.presets[0];

  useEffect(() => {
    if (activePreset && activePreset.id !== selectedId) {
      setSelectedId(activePreset.id);
    }
  }, [activePreset, selectedId]);

  useEffect(() => {
    setSelectedFrameIdx(0);
  }, [selectedId]);

  const getLocalCenter = useCallback((el: HTMLElement | null) => {
    const stage = stageRef.current;
    if (!stage || !el) return null;
    const sr = stage.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return {
      x: er.left - sr.left + er.width / 2,
      y: er.top - sr.top + er.height / 2,
    };
  }, []);

  const triggerPreview = useCallback(
    (presetOverride?: CustomVfxPreset, singleTargetIdx?: 1 | 2) => {
      const preset = presetOverride ?? activePreset;
      if (!preset) return;
      const stage = stageRef.current;
      const width = stage?.clientWidth ?? 560;
      const height = stage?.clientHeight ?? 230;

      const hasTravelTrajectory =
        Boolean(preset.trajectory) && preset.trajectory !== 'impact_only';
      const isSelfShape =
        !hasTravelTrajectory &&
        (preset.shape === 'hex_shield' ||
          preset.shape === 'light_pillars' ||
          preset.category === 'defense' ||
          preset.category === 'heal');

      const from = getLocalCenter(attackerRef.current) ?? {
        x: width * 0.22,
        y: height * 0.54,
      };
      const t1 = getLocalCenter(target1Ref.current) ?? {
        x: width * 0.68,
        y: height * 0.44,
      };
      const t2 = getLocalCenter(target2Ref.current) ?? {
        x: width * 0.82,
        y: height * 0.66,
      };

      const targets =
        singleTargetIdx === 1
          ? [t1]
          : singleTargetIdx === 2
            ? [t2]
            : isSelfShape && preset.direction !== 'left'
              ? [from]
              : [t1, ...(preset.beats > 1 ? [t2] : [])];

      burstSeqRef.current += 1;
      const id = `studio_prev_${burstSeqRef.current}_${Date.now()}`;
      const req: VfxBurstRequest = {
        id,
        preset: { ...preset },
        from,
        targets,
        label: preset.name,
      };
      setBursts((prev) => [...prev.slice(-4), req]);

      const totalDur = computePresetTotalDurationMs(preset);
      const tid = window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, totalDur + 450);
      timeoutIdsRef.current.push(tid);
    },
    [activePreset, getLocalCenter]
  );

  useEffect(() => {
    if (!autoLoop || subTab !== 'editor' || !activePreset) return;
    triggerPreview(activePreset);
    const totalDur = computePresetTotalDurationMs(activePreset);
    const interval = window.setInterval(() => {
      triggerPreview(activePreset);
    }, Math.max(950, totalDur + 320));
    return () => window.clearInterval(interval);
  }, [autoLoop, subTab, activePreset, triggerPreview]);

  const updateActivePreset = (patch: Partial<CustomVfxPreset>) => {
    if (!activePreset) return;
    onChange({
      ...config,
      presets: config.presets.map((p) =>
        p.id === activePreset.id ? { ...p, ...patch } : p
      ),
    });
  };

  const handleCreatePreset = () => {
    const id = `vfx_custom_${Date.now().toString(36)}`;
    const created: CustomVfxPreset = {
      id,
      name: `Efek Kustom ${config.presets.length + 1}`,
      description: 'Efek animasi VFX kustom buatan Creator Studio.',
      category: 'attack',
      shape: 'crescent_slash',
      animationStyle: 'small_to_large',
      primaryColor: '#FDE047',
      secondaryColor: '#F59E0B',
      coreColor: '#FFFDF7',
      durationMs: 600,
      radius: 88,
      thickness: 24,
      beats: 1,
      sparkCount: 18,
      shockwave: true,
      direction: 'right',
      spriteUrl: '/vfx/slash-golden.png',
      spriteScale: 1.0,
      builtIn: false,
    };
    onChange({
      ...config,
      presets: [created, ...config.presets],
    });
    setSelectedId(id);
    setSubTab('editor');
  };

  const handleDuplicatePreset = () => {
    if (!activePreset) return;
    const id = `${activePreset.id}_copy_${Date.now().toString(36)}`;
    const clone: CustomVfxPreset = {
      ...structuredClone(activePreset),
      id,
      name: `${activePreset.name} (Salinan)`,
      builtIn: false,
    };
    onChange({
      ...config,
      presets: [clone, ...config.presets],
    });
    setSelectedId(id);
  };

  const handleDeletePreset = () => {
    if (!activePreset || config.presets.length <= 1) return;
    const remaining = config.presets.filter((p) => p.id !== activePreset.id);
    const fallbackId = remaining[0].id;
    const nextBindings: Record<string, string> = {};
    for (const [k, v] of Object.entries(config.effectBindings)) {
      nextBindings[k] = v === activePreset.id ? fallbackId : v;
    }
    onChange({
      ...config,
      presets: remaining,
      effectBindings: nextBindings,
    });
    setSelectedId(fallbackId);
  };

  const validation = useMemo(() => validateVfxLibraryConfig(config), [config]);

  const missingBuiltIns = useMemo(() => {
    const existingIds = new Set(config.presets.map((p) => p.id));
    return DEFAULT_VFX_PRESETS.filter((bp) => !existingIds.has(bp.id));
  }, [config.presets]);

  const handleLoadMissingBuiltIns = () => {
    if (missingBuiltIns.length === 0) return;
    const cloned = missingBuiltIns.map((p) => ({ ...p }));
    onChange({
      ...config,
      presets: [...config.presets, ...cloned],
    });
    setSubTab('editor');
    setSelectedId(cloned[0].id);
    window.setTimeout(() => triggerPreview(cloned[0]), 60);
  };

  const handleSave = async () => {
    if (!validation.valid) return;
    setSaving(true);
    try {
      await onSave(config);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Studio Header Bar */}
      <div className="rounded-xl border border-[#C9A66B]/30 bg-[#151213] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#FDE68A] font-display text-sm uppercase tracking-[0.14em]">
            <Sparkles className="w-4 h-4" />
            <span>VFX Studio Dinamis — Low (2D) · Medium (2D+) · High (PixiJS)</span>
          </div>
          <p className="text-xs text-[#D9D2C5]/75 mt-0.5">
            Rancang efek animasi tebasan, sihir, perisai & ledakan kustom untuk <strong>Champions Raid</strong>,{' '}
            <strong>Mode Wilayah</strong>, dan <strong>Mode Duel</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('editor')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
              subTab === 'editor'
                ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                : 'bg-[#1C1819] border-[#3C332B] text-[#D9D2C5] hover:border-[#A6834B]'
            }`}
          >
            Library &amp; Editor VFX ({config.presets.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bindings')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
              subTab === 'bindings'
                ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                : 'bg-[#1C1819] border-[#3C332B] text-[#D9D2C5] hover:border-[#A6834B]'
            }`}
          >
            Mapping Efek Global
          </button>
          {missingBuiltIns.length > 0 && (
            <button
              type="button"
              onClick={handleLoadMissingBuiltIns}
              title="Tambahkan preset efek bawaan baru (Cakaran, Petir, Tombak, Es, Gigitan, Rune, Retakan) tanpa menimpa preset kustom"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#102636] hover:bg-[#17374F] border border-[#38BDF8]/70 px-3 py-1.5 text-xs font-semibold text-[#BAE6FD] cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Muat {missingBuiltIns.length} Preset Pixi Baru
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Kembalikan seluruh preset VFX & mapping global ke pengaturan bawaan?'
                )
              ) {
                void onReset();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#221415] hover:bg-[#351B1D] border border-[#7E2422] px-3 py-1.5 text-xs text-[#FCA5A5] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            disabled={saving || !validation.valid}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A66B] hover:bg-[#E0BD7E] disabled:opacity-45 text-[#141110] font-bold px-3.5 py-1.5 text-xs cursor-pointer disabled:cursor-not-allowed shadow-md"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Library VFX'}
          </button>
        </div>
      </div>

      {!validation.valid && (
        <div className="rounded-lg border border-red-500/50 bg-red-950/40 px-4 py-2 text-xs text-red-200">
          <strong>Validasi gagal:</strong> {validation.errors[0]}
        </div>
      )}

      {subTab === 'editor' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT: Library Preset List */}
          <div className="lg:col-span-4 rounded-xl border border-[#3C332B] bg-[#141112] p-3 flex flex-col gap-3 max-h-[50vh] lg:max-h-none lg:h-[calc(100vh-13.5rem)] overflow-hidden">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#A6834B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama / bentuk VFX..."
                  className="w-full rounded-lg bg-[#1D191A] border border-[#3C332B] focus:border-[#C9A66B] outline-none pl-8 pr-2.5 py-1.5 text-xs text-[#FFFDF7]"
                />
              </div>
              <button
                type="button"
                onClick={handleCreatePreset}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7E2422] hover:bg-[#992C2A] border border-[#D4A351]/70 px-2.5 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat VFX
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                  catFilter === 'all'
                    ? 'bg-[#C9A66B] text-[#141110] border-[#C9A66B]'
                    : 'bg-[#1B1718] text-[#D9D2C5]/80 border-[#3C332B]'
                }`}
              >
                Semua ({config.presets.length})
              </button>
              {VFX_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                    catFilter === c.id
                      ? 'bg-[#C9A66B] text-[#141110] border-[#C9A66B]'
                      : 'bg-[#1B1718] text-[#D9D2C5]/80 border-[#3C332B]'
                  }`}
                >
                  {c.id.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll admin-scroll-pane space-y-1.5 pr-1">
              {filteredPresets.map((p) => {
                const isSelected = p.id === activePreset?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      triggerPreview(p);
                    }}
                    className={`w-full text-left rounded-lg p-2.5 border transition cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-[#28181A] border-[#C9A66B] shadow-md'
                        : 'bg-[#191516] border-[#2E2724] hover:border-[#A6834B]/60'
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-md shrink-0 border border-white/20 flex items-center justify-center shadow-inner"
                      style={{
                        background: `radial-gradient(circle at 35% 35%, ${p.coreColor}, ${p.primaryColor} 55%, ${p.secondaryColor})`,
                      }}
                    >
                      <Flame className="w-3.5 h-3.5 text-black/60" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#FFFDF7] truncate">
                          {p.name}
                        </span>
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-black/40 text-[#FDE68A] shrink-0">
                          {p.category}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#D9D2C5]/65 truncate mt-0.5">
                        {p.shape} · {p.animationStyle} · {computePresetTotalDurationMs(p)}ms
                        {p.trajectory && p.trajectory !== 'impact_only' ? ` · ${p.trajectory}` : ''}
                        {p.spriteUrl ? ' · Sprite' : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Live Preview Stage + Controls */}
          {activePreset && (
            <div className="lg:col-span-8 flex flex-col gap-3 min-h-0 lg:h-[calc(100vh-13.5rem)]">
              {/* Live Interactive Preview Stage */}
              <div className="shrink-0 rounded-xl border border-[#C9A66B]/40 bg-[#120F10] overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[#3C332B] bg-[#181415] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-display uppercase tracking-widest text-[#C9A66B]">
                      Engine Preview:
                    </span>
                    {(['low', 'medium', 'full'] as GraphicsQuality[]).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => {
                          setPreviewTier(tier);
                          window.setTimeout(() => triggerPreview(activePreset), 90);
                        }}
                        className={`px-2.5 py-1 rounded text-[10px] font-mono uppercase border cursor-pointer transition ${
                          previewTier === tier
                            ? 'bg-[#C9A66B] text-[#141110] border-[#FDE68A] font-bold'
                            : 'bg-[#1D191A] text-[#D9D2C5] border-[#3C332B] hover:border-[#C9A66B]/60'
                        }`}
                      >
                        {tier === 'low'
                          ? 'LOW · 2D'
                          : tier === 'medium'
                            ? 'MEDIUM · 2D+'
                            : 'HIGH · PIXIJS'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#D9D2C5] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoLoop}
                        onChange={(e) => setAutoLoop(e.target.checked)}
                        className="accent-[#C9A66B]"
                      />
                      Loop Otomatis
                    </label>
                    <button
                      type="button"
                      onClick={() => triggerPreview(activePreset)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#7E2422] hover:bg-[#9E2D2A] border border-[#FACC15]/70 px-3 py-1 text-xs font-semibold text-[#FFFDF7] cursor-pointer shadow"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Putar Preview
                    </button>
                  </div>
                </div>

                {/* Embedded Arena Preview Canvas */}
                <div
                  ref={stageRef}
                  onPointerMove={(e: ReactPointerEvent<HTMLDivElement>) => {
                    const drag = dragOriginRef.current;
                    if (!drag || !activePreset?.useTimeline || !activePreset.frames?.length) {
                      return;
                    }
                    const dx = Math.round(e.clientX - drag.startX);
                    const dy = Math.round(e.clientY - drag.startY);
                    const safeIdx = Math.max(
                      0,
                      Math.min(activePreset.frames.length - 1, selectedFrameIdx)
                    );
                    const nextX = Math.max(-240, Math.min(240, drag.origOffX + dx));
                    const nextY = Math.max(-240, Math.min(240, drag.origOffY + dy));
                    updateActivePreset({
                      frames: activePreset.frames.map((f, i) =>
                        i === safeIdx ? { ...f, offsetX: nextX, offsetY: nextY } : f
                      ),
                    });
                  }}
                  onPointerUp={() => {
                    dragOriginRef.current = null;
                  }}
                  onPointerLeave={() => {
                    dragOriginRef.current = null;
                  }}
                  className="relative h-44 sm:h-48 w-full bg-[radial-gradient(ellipse_at_center,_rgba(68,31,34,0.35),_rgba(12,10,11,0.96))] overflow-hidden select-none"
                >
                  <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#C9A66B]/40 to-transparent" />
                  <div className="relative z-10 h-full px-6 sm:px-12 flex items-center justify-between">
                    {/* Attacker Dummy */}
                    <div
                      ref={attackerRef}
                      onClick={() => triggerPreview(activePreset)}
                      title="Klik untuk menembakkan VFX dari penyerang"
                      className="w-24 h-32 rounded-lg border-2 border-[#C9A66B]/70 bg-[#1B1718]/90 flex flex-col items-center justify-center gap-1.5 shadow-xl cursor-pointer hover:border-[#FDE047] transition"
                    >
                      <div className="w-9 h-9 rounded-full bg-[#3A2814] border border-[#FDE047]/70 flex items-center justify-center text-xs font-bold text-[#FDE047]">
                        ATK
                      </div>
                      <span className="text-[10px] font-display uppercase text-[#EFE6D5]">
                        Penyerang
                      </span>
                      <span className="text-[9px] text-[#C9A66B]/80">Klik Tes</span>
                    </div>

                    {/* Target Dummies */}
                    <div className="flex items-center gap-5 sm:gap-10">
                      <div
                        ref={target1Ref}
                        onClick={() => triggerPreview(activePreset, 1)}
                        title="Klik untuk uji hantaman Target 1"
                        className="relative w-24 h-32 rounded-lg border-2 border-[#7E2422]/80 bg-[#1A1314]/90 flex flex-col items-center justify-center gap-1.5 shadow-xl cursor-pointer hover:border-[#FB7185] transition"
                      >
                        <div className="w-9 h-9 rounded-full bg-[#3A1419] border border-[#FB7185]/70 flex items-center justify-center text-xs font-bold text-[#FB7185]">
                          T1
                        </div>
                        <span className="text-[10px] font-display uppercase text-[#EFE6D5]">
                          Target Depan
                        </span>
                        <span className="text-[9px] text-[#FB7185]/80">Klik Tes</span>

                        {/* Static RPG Maker Frame Editor Ghost + Draggable Frame Overlay */}
                        {activePreset.useTimeline &&
                          editFrameOnStage &&
                          bursts.length === 0 &&
                          activePreset.frames &&
                          activePreset.frames.length > 0 && (() => {
                            const fList = activePreset.frames;
                            const safeIdx = Math.max(0, Math.min(fList.length - 1, selectedFrameIdx));
                            const curFrame = fList[safeIdx];
                            const prevFrame = safeIdx > 0 ? fList[safeIdx - 1] : null;
                            const renderStaticCell = (
                              f: VfxTimelineFrame,
                              isGhost: boolean
                            ) => {
                              const spUrl = f.spriteUrl || activePreset.spriteUrl;
                              const cols = Math.max(1, activePreset.spriteSheetCols ?? 1);
                              const rows = Math.max(1, activePreset.spriteSheetRows ?? 1);
                              const cellIdx = f.cellIndex ?? 0;
                              const sizePx = Math.max(
                                28,
                                Math.round(108 * (activePreset.spriteScale ?? 1) * f.scale)
                              );
                              return (
                                <div
                                  onPointerDown={
                                    isGhost
                                      ? undefined
                                      : (ev) => {
                                          ev.stopPropagation();
                                          dragOriginRef.current = {
                                            startX: ev.clientX,
                                            startY: ev.clientY,
                                            origOffX: f.offsetX,
                                            origOffY: f.offsetY,
                                          };
                                        }
                                  }
                                  style={{
                                    width: `${sizePx}px`,
                                    height: `${sizePx}px`,
                                    left: `calc(50% + ${f.offsetX}px)`,
                                    top: `calc(50% + ${f.offsetY}px)`,
                                    borderColor: isGhost
                                      ? 'rgba(255,255,255,0.22)'
                                      : f.flashColor || activePreset.primaryColor,
                                    mixBlendMode:
                                      f.blendMode === 'normal' ? 'normal' : 'screen',
                                  }}
                                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed flex items-center justify-center ${
                                    isGhost
                                      ? 'pointer-events-none'
                                      : 'cursor-move z-30 shadow-[0_0_16px_rgba(250,204,21,0.35)]'
                                  }`}
                                  title={
                                    isGhost
                                      ? undefined
                                      : `Seret untuk geser Frame #${safeIdx + 1} (${f.offsetX}, ${f.offsetY})`
                                  }
                                >
                                  {spUrl ? (
                                    <SpriteSheetCellThumb
                                      spriteUrl={spUrl}
                                      cols={cols}
                                      rows={rows}
                                      cellIndex={cellIdx}
                                      padTop={activePreset.spriteSheetPadTop ?? 0}
                                      padBottom={activePreset.spriteSheetPadBottom ?? 0}
                                      padLeft={activePreset.spriteSheetPadLeft ?? 0}
                                      padRight={activePreset.spriteSheetPadRight ?? 0}
                                      size={sizePx}
                                      flipX={f.flipX}
                                      rotationDeg={f.rotationDeg}
                                      opacity={isGhost ? f.opacity * 0.28 : f.opacity * 0.94}
                                    />
                                  ) : (
                                    <div
                                      className="w-full h-full rounded-full"
                                      style={{
                                        opacity: isGhost ? f.opacity * 0.16 : f.opacity * 0.45,
                                        background: `radial-gradient(circle, ${activePreset.coreColor}, ${f.tintColor || activePreset.primaryColor} 60%, transparent)`,
                                      }}
                                    />
                                  )}
                                  {!isGhost && (
                                    <span className="absolute -top-4 left-1/2 -translate-x-1/2 px-1 rounded bg-black/80 text-[9px] font-mono text-[#FDE047] whitespace-nowrap">
                                      #{safeIdx + 1} ({f.offsetX},{f.offsetY})
                                    </span>
                                  )}
                                </div>
                              );
                            };

                            return (
                              <>
                                {onionSkin && prevFrame && renderStaticCell(prevFrame, true)}
                                {renderStaticCell(curFrame, false)}
                              </>
                            );
                          })()}
                      </div>

                      <div
                        ref={target2Ref}
                        onClick={() => triggerPreview(activePreset, 2)}
                        title="Klik untuk uji hantaman Target 2"
                        className="hidden sm:flex w-24 h-32 rounded-lg border-2 border-[#4C1D95]/70 bg-[#16121A]/90 flex-col items-center justify-center gap-1.5 shadow-xl cursor-pointer hover:border-[#C084FC] transition"
                      >
                        <div className="w-9 h-9 rounded-full bg-[#24143A] border border-[#C084FC]/70 flex items-center justify-center text-xs font-bold text-[#C084FC]">
                          T2
                        </div>
                        <span className="text-[10px] font-display uppercase text-[#EFE6D5]">
                          Target Area
                        </span>
                        <span className="text-[9px] text-[#C084FC]/80">Klik Tes</span>
                      </div>
                    </div>
                  </div>

                  {/* Real Dual-Engine VFX Canvas Overlay */}
                  <UnifiedVfxStage
                    bursts={bursts}
                    graphicsQuality={previewTier}
                    containerMode="absolute"
                    className="z-20"
                    forceAudioPreview
                  />
                </div>

                {/* RPG Maker Frame Toolbar Strip under Stage when Timeline active */}
                {activePreset.useTimeline && activePreset.frames && activePreset.frames.length > 0 && (
                  <div className="px-3 py-1.5 border-t border-[#2E2724] bg-[#161213] flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditFrameOnStage((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer ${
                          editFrameOnStage
                            ? 'bg-[#2B2014] border-[#FACC15] text-[#FDE047] font-semibold'
                            : 'bg-[#1D191A] border-[#3C332B] text-[#D9D2C5]'
                        }`}
                      >
                        <Move className="w-3 h-3" /> Mode Edit Frame
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnionSkin((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer ${
                          onionSkin
                            ? 'bg-[#1C2331] border-[#38BDF8] text-[#BAE6FD]'
                            : 'bg-[#1D191A] border-[#3C332B] text-[#D9D2C5]'
                        }`}
                      >
                        <Eye className="w-3 h-3" /> Onion Skin
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFrameIdx((i) => Math.max(0, i - 1))
                        }
                        className="p-1 rounded border border-[#3C332B] bg-[#1D191A] text-[#EFE6D5] hover:border-[#C9A66B] cursor-pointer"
                        title="Frame sebelumnya"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-[#FDE68A] px-1">
                        Frame #{Math.min(selectedFrameIdx + 1, activePreset.frames.length)} /{' '}
                        {activePreset.frames.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFrameIdx((i) =>
                            Math.min(activePreset.frames!.length - 1, i + 1)
                          )
                        }
                        className="p-1 rounded border border-[#3C332B] bg-[#1D191A] text-[#EFE6D5] hover:border-[#C9A66B] cursor-pointer"
                        title="Frame berikutnya"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Controls Form */}
              <div className="flex-1 min-h-0 max-h-[58vh] lg:max-h-none overflow-y-auto slim-scroll admin-scroll-pane rounded-xl border border-[#3C332B] bg-[#141112] p-4 space-y-4 pr-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2E2724]">
                  <div>
                    <span className="text-[10px] font-mono text-[#C9A66B]">
                      ID: {activePreset.id}
                    </span>
                    <h3 className="font-display text-base text-[#FFFDF7]">
                      {activePreset.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextTimeline = !activePreset.useTimeline;
                        const seededFrames =
                          nextTimeline &&
                          (!activePreset.frames || activePreset.frames.length === 0)
                            ? buildDefaultTimelineForPreset(activePreset, 8)
                            : activePreset.frames;
                        updateActivePreset({
                          useTimeline: nextTimeline,
                          fps: activePreset.fps ?? 15,
                          frames: seededFrames,
                        });
                      }}
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        activePreset.useTimeline
                          ? 'bg-[#2B2014] border-[#FACC15] text-[#FDE047]'
                          : 'bg-[#1C1819] border-[#3C332B] text-[#EFE6D5] hover:border-[#C9A66B]'
                      }`}
                    >
                      <Film className="w-3 h-3" />
                      {activePreset.useTimeline ? 'Timeline RPG Maker: AKTIF' : 'Aktifkan Timeline Frame'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicatePreset}
                      className="inline-flex items-center gap-1 rounded border border-[#3C332B] hover:border-[#C9A66B] bg-[#1C1819] px-2.5 py-1 text-[11px] text-[#EFE6D5] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Duplikat
                    </button>
                    <button
                      type="button"
                      disabled={config.presets.length <= 1}
                      onClick={handleDeletePreset}
                      className="inline-flex items-center gap-1 rounded border border-[#7E2422] bg-[#261213] hover:bg-[#3A181A] disabled:opacity-40 px-2.5 py-1 text-[11px] text-[#FCA5A5] cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  </div>
                </div>

                {/* Identity & Shape */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                      Nama Efek VFX
                    </span>
                    <input
                      value={activePreset.name}
                      onChange={(e) => updateActivePreset({ name: e.target.value })}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                      Kategori
                    </span>
                    <select
                      value={activePreset.category}
                      onChange={(e) =>
                        updateActivePreset({ category: e.target.value as VfxCategory })
                      }
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                    >
                      {VFX_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                      Arah Ayunan
                    </span>
                    <select
                      value={activePreset.direction}
                      onChange={(e) =>
                        updateActivePreset({ direction: e.target.value as VfxDirection })
                      }
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                    >
                      <option value="right">Kiri → Kanan (Penyerang)</option>
                      <option value="left">Kanan → Kiri (Musuh/Balas)</option>
                      <option value="both">Simetris / Bolak-Balik</option>
                    </select>
                  </label>
                </div>

                {/* Posisi Vertikal (Bawah Kaki / Lantai 2.5D) & Pipihkan Rune */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#F4D98B]">
                      Posisi Vertikal Efek di Karakter
                    </span>
                    <select
                      value={activePreset.verticalAnchor ?? ''}
                      onChange={(e) =>
                        updateActivePreset({
                          verticalAnchor: (e.target.value || undefined) as
                            | 'center'
                            | 'feet'
                            | 'head'
                            | undefined,
                        })
                      }
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Otomatis (Rune/Ring → Bawah Kaki · Lainnya → Tubuh)</option>
                      <option value="feet">Bawah Kaki / Lantai 2.5D (Rune Circle / Aura)</option>
                      <option value="center">Tengah Tubuh (Tebasan / Ledakan)</option>
                      <option value="head">Atas Kepala (Buff / Debuff)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 rounded border border-[#C9A66B]/35 bg-[#191412] px-3 py-2 cursor-pointer self-end">
                    <input
                      type="checkbox"
                      checked={Boolean(activePreset.groundPerspective)}
                      onChange={(e) =>
                        updateActivePreset({ groundPerspective: e.target.checked })
                      }
                      className="accent-[#C9A66B] w-4 h-4"
                    />
                    <span className="text-[11px] text-[#EFE6D5] leading-tight">
                      <strong className="text-[#F4D98B]">Pipihkan ke Lantai 2.5D</strong>
                      <span className="block text-[10px] text-zinc-400">
                        Membuat lingkaran rune/siihir rebah rata di bawah kaki karakter
                      </span>
                    </span>
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                    Deskripsi Singkat
                  </span>
                  <input
                    value={activePreset.description ?? ''}
                    onChange={(e) => updateActivePreset({ description: e.target.value })}
                    placeholder="Keterangan pemakaian animasi ini..."
                    className="w-full rounded bg-[#1B1718] border border-[#3C332B] text-[#FFFDF7] px-2.5 py-1.5 text-xs"
                  />
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                      Bentuk Efek (Shape)
                    </span>
                    <select
                      value={activePreset.shape}
                      onChange={(e) => {
                        updateActivePreset({ shape: e.target.value as VfxShape });
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                    >
                      {VFX_SHAPES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-[#D9D2C5]/60">
                      {VFX_SHAPES.find((s) => s.id === activePreset.shape)?.summary}
                    </p>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                      Gaya Gerakan Animasi
                    </span>
                    <select
                      value={activePreset.animationStyle}
                      onChange={(e) => {
                        updateActivePreset({
                          animationStyle: e.target.value as VfxAnimationStyle,
                        });
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                    >
                      {VFX_ANIMATION_STYLES.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-[#D9D2C5]/60">
                      {
                        VFX_ANIMATION_STYLES.find(
                          (a) => a.id === activePreset.animationStyle
                        )?.summary
                      }
                    </p>
                  </label>
                </div>

                {/* 3-Phase Projectile Trajectory & Dynamic Motion (Anti-Stiff Sprite) */}
                <div className="rounded-lg border border-[#38BDF8]/30 bg-[#12161B] p-3 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-display uppercase tracking-wider text-[#7DD3FC]">
                        Lintasan Proyektil & Gerak Dinamis (Anti-Kaku)
                      </span>
                      <p className="text-[10px] text-[#D9D2C5]/65">
                        Atur efek meluncur dari kartu penyerang ke musuh, jatuh miring meteor, ekor bayangan & efek melar.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'impact_only', label: 'Di Target', patch: { trajectory: 'impact_only' as VfxTrajectory } },
                          {
                            id: 'slash_wave',
                            label: 'Wave Tebasan (Membelah)',
                            patch: {
                              trajectory: 'slash_wave' as VfxTrajectory,
                              travelDurationMs: 340,
                              arcHeight: 20,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 4,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'straight',
                            label: 'Shot Lurus',
                            patch: {
                              trajectory: 'straight' as VfxTrajectory,
                              travelDurationMs: 260,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 4,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'arc',
                            label: 'Arc / Meriam',
                            patch: {
                              trajectory: 'arc' as VfxTrajectory,
                              travelDurationMs: 420,
                              arcHeight: 130,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 4,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'meteor_drop',
                            label: 'Meteor Miring',
                            patch: {
                              trajectory: 'meteor_drop' as VfxTrajectory,
                              travelDurationMs: 380,
                              arcHeight: 170,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 5,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'zigzag_bolt',
                            label: 'Kilat Zig-Zag',
                            patch: {
                              trajectory: 'zigzag_bolt' as VfxTrajectory,
                              travelDurationMs: 240,
                              arcHeight: 44,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 4,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'spiral_homing',
                            label: 'Spiral Homing',
                            patch: {
                              trajectory: 'spiral_homing' as VfxTrajectory,
                              travelDurationMs: 440,
                              arcHeight: 76,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 5,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'boomerang',
                            label: 'Bumerang',
                            patch: {
                              trajectory: 'boomerang' as VfxTrajectory,
                              travelDurationMs: 520,
                              arcHeight: 95,
                              spinSpeedDeg: 720,
                              autoRotateToPath: false,
                              stretchOnMove: false,
                              trailCount: 4,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'ground_eruption',
                            label: 'Gelombang Tanah',
                            patch: {
                              trajectory: 'ground_eruption' as VfxTrajectory,
                              travelDurationMs: 380,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 3,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'sky_barrage',
                            label: 'Hujan Langit',
                            patch: {
                              trajectory: 'sky_barrage' as VfxTrajectory,
                              travelDurationMs: 300,
                              arcHeight: 0,
                              autoRotateToPath: true,
                              stretchOnMove: true,
                              trailCount: 4,
                              castFlash: true,
                            },
                          },
                          {
                            id: 'beam',
                            label: 'Sinar Beam',
                            patch: {
                              trajectory: 'beam' as VfxTrajectory,
                              autoRotateToPath: true,
                              castFlash: true,
                            },
                          },
                        ] as const
                      ).map((q) => {
                        const active = (activePreset.trajectory ?? 'impact_only') === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => updateActivePreset(q.patch)}
                            className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                              active
                                ? 'bg-[#0284C7] border-[#7DD3FC] text-white font-semibold'
                                : 'bg-[#181E24] border-[#2E3B47] text-[#BAE6FD] hover:border-[#38BDF8]'
                            }`}
                          >
                            {q.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-[#C9A66B]">
                        Jenis Lintasan
                      </span>
                      <select
                        value={activePreset.trajectory ?? 'impact_only'}
                        onChange={(e) =>
                          updateActivePreset({ trajectory: e.target.value as VfxTrajectory })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                      >
                        {VFX_TRAJECTORIES.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-[#D9D2C5]/60">
                        {
                          VFX_TRAJECTORIES.find(
                            (tr) => tr.id === (activePreset.trajectory ?? 'impact_only')
                          )?.summary
                        }
                      </p>
                    </label>

                    {(activePreset.trajectory ?? 'impact_only') !== 'impact_only' && (
                      <AstraArtPickerField
                        label="Sprite Proyektil Khusus (Opsional — mis. Peluru / Meteor)"
                        value={activePreset.projectileSpriteUrl ?? ''}
                        onChange={(url) =>
                          updateActivePreset({ projectileSpriteUrl: url || undefined })
                        }
                        onUploadFile={uploadArtImage}
                      />
                    )}
                  </div>

                  {(activePreset.trajectory ?? 'impact_only') !== 'impact_only' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {activePreset.trajectory !== 'beam' && (
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10px] text-[#C9A66B]">
                              <span>Durasi Terbang</span>
                              <span className="font-mono text-[#FFFDF7]">
                                {activePreset.travelDurationMs ?? 320} ms
                              </span>
                            </div>
                            <input
                              type="range"
                              min={120}
                              max={1200}
                              step={20}
                              value={activePreset.travelDurationMs ?? 320}
                              onChange={(e) =>
                                updateActivePreset({ travelDurationMs: Number(e.target.value) })
                              }
                              className="w-full accent-[#38BDF8]"
                            />
                          </label>
                        )}

                        {(activePreset.trajectory === 'arc' ||
                          activePreset.trajectory === 'meteor_drop' ||
                          activePreset.trajectory === 'slash_wave' ||
                          activePreset.trajectory === 'zigzag_bolt' ||
                          activePreset.trajectory === 'boomerang' ||
                          activePreset.trajectory === 'spiral_homing' ||
                          activePreset.trajectory === 'sky_barrage') && (
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10px] text-[#C9A66B]">
                              <span>
                                {activePreset.trajectory === 'meteor_drop'
                                  ? 'Sudut Miring Meteor'
                                  : activePreset.trajectory === 'zigzag_bolt'
                                    ? 'Amplitudo Zig-Zag'
                                    : activePreset.trajectory === 'spiral_homing'
                                      ? 'Lebar Putaran Spiral'
                                      : activePreset.trajectory === 'boomerang'
                                        ? 'Lebar Ayunan Bumerang'
                                        : activePreset.trajectory === 'slash_wave'
                                          ? 'Kelengkungan Wave'
                                          : activePreset.trajectory === 'sky_barrage'
                                            ? 'Geser Posisi Jatuh'
                                            : 'Tinggi Lengkungan'}
                              </span>
                              <span className="font-mono text-[#FFFDF7]">
                                {activePreset.arcHeight ?? 140} px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-280}
                              max={280}
                              step={10}
                              value={activePreset.arcHeight ?? 140}
                              onChange={(e) =>
                                updateActivePreset({ arcHeight: Number(e.target.value) })
                              }
                              className="w-full accent-[#38BDF8]"
                            />
                          </label>
                        )}

                        {activePreset.trajectory !== 'beam' && (
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10px] text-[#C9A66B]">
                              <span>Ekor Bayangan (Afterimage)</span>
                              <span className="font-mono text-[#FFFDF7]">
                                {activePreset.trailCount ?? 3} lapis
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={6}
                              step={1}
                              value={activePreset.trailCount ?? 3}
                              onChange={(e) =>
                                updateActivePreset({ trailCount: Number(e.target.value) })
                              }
                              className="w-full accent-[#38BDF8]"
                            />
                          </label>
                        )}

                        <label className="space-y-1">
                          <div className="flex justify-between text-[10px] text-[#C9A66B]">
                            <span>Skala Proyektil</span>
                            <span className="font-mono text-[#FFFDF7]">
                              {(activePreset.projectileScale ?? 1).toFixed(2)}x
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={2.5}
                            step={0.05}
                            value={activePreset.projectileScale ?? 1}
                            onChange={(e) =>
                              updateActivePreset({ projectileScale: Number(e.target.value) })
                            }
                            className="w-full accent-[#38BDF8]"
                          />
                        </label>

                        <label className="space-y-1">
                          <div className="flex justify-between text-[10px] text-[#C9A66B]">
                            <span>Offset Sudut Gambar</span>
                            <span className="font-mono text-[#FFFDF7]">
                              {activePreset.spriteAngleOffsetDeg ?? 0}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={15}
                            value={activePreset.spriteAngleOffsetDeg ?? 0}
                            onChange={(e) =>
                              updateActivePreset({
                                spriteAngleOffsetDeg: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[#38BDF8]"
                          />
                        </label>

                        {activePreset.trajectory !== 'beam' && (
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10px] text-[#C9A66B]">
                              <span>Putaran Berputar (Spin)</span>
                              <span className="font-mono text-[#FFFDF7]">
                                {activePreset.spinSpeedDeg ?? 0}°/dtk
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-720}
                              max={720}
                              step={30}
                              value={activePreset.spinSpeedDeg ?? 0}
                              onChange={(e) =>
                                updateActivePreset({ spinSpeedDeg: Number(e.target.value) })
                              }
                              className="w-full accent-[#38BDF8]"
                            />
                          </label>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#EFE6D5]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activePreset.autoRotateToPath !== false}
                            onChange={(e) =>
                              updateActivePreset({ autoRotateToPath: e.target.checked })
                            }
                            className="accent-[#38BDF8]"
                          />
                          Auto-Rotasi Mengikuti Kurva
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activePreset.stretchOnMove !== false}
                            onChange={(e) =>
                              updateActivePreset({ stretchOnMove: e.target.checked })
                            }
                            className="accent-[#38BDF8]"
                          />
                          Efek Melar (Stretch & Squash)
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activePreset.castFlash !== false}
                            onChange={(e) =>
                              updateActivePreset({ castFlash: e.target.checked })
                            }
                            className="accent-[#38BDF8]"
                          />
                          Kilatan Awal Penyerang
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(activePreset.projectilePureSprite)}
                            onChange={(e) =>
                              updateActivePreset({ projectilePureSprite: e.target.checked })
                            }
                            className="accent-[#4ADE80]"
                          />
                          Murni Sprite Proyektil (Tanpa Pita/Efek Prosedural)
                        </label>
                      </div>

                      {activePreset.projectileSpriteUrl && (
                        <div className="rounded border border-[#38BDF8]/30 bg-[#0E1318] p-2.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-display uppercase tracking-wider text-[#7DD3FC]">
                              Pemotong Sprite Sheet Proyektil (Per Sel / Urutan Terbang)
                            </span>
                            <div className="flex items-center gap-1.5">
                              {activePreset.projectileCells &&
                                activePreset.projectileCells.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActivePreset({ projectileCells: undefined })
                                    }
                                    className="px-2 py-0.5 rounded border border-[#7E2422] bg-[#261213] text-[10px] text-[#FCA5A5] cursor-pointer"
                                  >
                                    Reset Urutan Sel
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => setShowProjSlicer((v) => !v)}
                                className="px-2.5 py-0.5 rounded border border-[#38BDF8]/60 bg-[#142534] hover:bg-[#1B3348] text-[10px] text-[#BAE6FD] font-semibold cursor-pointer"
                              >
                                {showProjSlicer
                                  ? 'Tutup Pemotong Sheet'
                                  : `Atur Grid (${activePreset.projectileSheetCols ?? 1}×${activePreset.projectileSheetRows ?? 1}) & Pilih Sel`}
                              </button>
                            </div>
                          </div>

                          {activePreset.projectileCells &&
                            activePreset.projectileCells.length > 0 && (
                              <div className="flex items-center gap-1.5 overflow-x-auto slim-scroll pb-1">
                                {activePreset.projectileCells.map((cell, cIdx) => (
                                  <div
                                    key={`${cell}_${cIdx}`}
                                    className="relative shrink-0 rounded border border-[#38BDF8]/50 bg-black/60 p-1 flex flex-col items-center gap-0.5"
                                  >
                                    <SpriteSheetCellThumb
                                      spriteUrl={activePreset.projectileSpriteUrl!}
                                      cols={Math.max(1, activePreset.projectileSheetCols ?? 1)}
                                      rows={Math.max(1, activePreset.projectileSheetRows ?? 1)}
                                      cellIndex={cell}
                                      padTop={activePreset.projectileSheetPadTop ?? 0}
                                      padBottom={activePreset.projectileSheetPadBottom ?? 0}
                                      padLeft={activePreset.projectileSheetPadLeft ?? 0}
                                      padRight={activePreset.projectileSheetPadRight ?? 0}
                                      size={38}
                                    />
                                    <span className="text-[9px] font-mono text-[#7DD3FC]">
                                      #{cIdx + 1} · c{cell}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActivePreset({
                                          projectileCells: activePreset.projectileCells!.filter(
                                            (_, i) => i !== cIdx
                                          ),
                                        })
                                      }
                                      title="Hapus sel ini dari urutan terbang"
                                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#7E2422] text-white text-[9px] flex items-center justify-center cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                          {showProjSlicer && (
                            <VfxSpriteSheetPicker
                              spriteUrl={activePreset.projectileSpriteUrl}
                              cols={Math.max(1, activePreset.projectileSheetCols ?? 1)}
                              rows={Math.max(1, activePreset.projectileSheetRows ?? 1)}
                              padTop={activePreset.projectileSheetPadTop ?? 0}
                              padBottom={activePreset.projectileSheetPadBottom ?? 0}
                              padLeft={activePreset.projectileSheetPadLeft ?? 0}
                              padRight={activePreset.projectileSheetPadRight ?? 0}
                              selectedCellIndex={activePreset.projectileCells?.[0] ?? 0}
                              highlightedCells={activePreset.projectileCells}
                              canAppend={(activePreset.projectileCells?.length ?? 0) < 60}
                              title="Potong Sprite Sheet Proyektil"
                              assignLabel="Pakai 1 Sel Ini (Tunggal)"
                              appendLabel="Klik = Tambah ke Urutan Terbang"
                              generateLabelPrefix="Pakai Urutan"
                              hidePureSpriteAllButton
                              hidePureSpriteCheckbox
                              onChangeGrid={(nextCols, nextRows) =>
                                updateActivePreset({
                                  projectileSheetCols: nextCols,
                                  projectileSheetRows: nextRows,
                                })
                              }
                              onChangePadding={(padPatch) =>
                                updateActivePreset({
                                  ...(padPatch.spriteSheetPadTop !== undefined ||
                                  'spriteSheetPadTop' in padPatch
                                    ? { projectileSheetPadTop: padPatch.spriteSheetPadTop }
                                    : {}),
                                  ...(padPatch.spriteSheetPadBottom !== undefined ||
                                  'spriteSheetPadBottom' in padPatch
                                    ? { projectileSheetPadBottom: padPatch.spriteSheetPadBottom }
                                    : {}),
                                  ...(padPatch.spriteSheetPadLeft !== undefined ||
                                  'spriteSheetPadLeft' in padPatch
                                    ? { projectileSheetPadLeft: padPatch.spriteSheetPadLeft }
                                    : {}),
                                  ...(padPatch.spriteSheetPadRight !== undefined ||
                                  'spriteSheetPadRight' in padPatch
                                    ? { projectileSheetPadRight: padPatch.spriteSheetPadRight }
                                    : {}),
                                })
                              }
                              onSelectCell={(cellIdx) =>
                                updateActivePreset({ projectileCells: [cellIdx] })
                              }
                              onAppendCellFrame={(cellIdx) =>
                                updateActivePreset({
                                  projectileCells: [
                                    ...(activePreset.projectileCells ?? []),
                                    cellIdx,
                                  ].slice(0, 60),
                                })
                              }
                              onGenerateFromCells={(cells) =>
                                updateActivePreset({
                                  projectileCells: cells,
                                  projectilePureSprite: true,
                                })
                              }
                              onSetAllPureSprite={() =>
                                updateActivePreset({ projectilePureSprite: true })
                              }
                            />
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Color Pickers + Swatches */}
                <div className="rounded-lg border border-[#2E2724] bg-[#181415] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                      Palet Warna Efek
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.label}
                          type="button"
                          onClick={() =>
                            updateActivePreset({
                              primaryColor: sw.primary,
                              secondaryColor: sw.secondary,
                              coreColor: sw.core,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] border border-[#3C332B] bg-[#120F10] hover:border-[#C9A66B] text-[#EFE6D5] cursor-pointer"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: sw.primary }}
                          />
                          {sw.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    {(
                      [
                        ['primaryColor', 'Warna Utama'],
                        ['secondaryColor', 'Warna Sekunder / Glow'],
                        ['coreColor', 'Warna Inti / Kilau'],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="space-y-1">
                        <span className="text-[10px] text-[#D9D2C5]/75">{label}</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={activePreset[field]}
                            onChange={(e) =>
                              updateActivePreset({
                                [field]: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-9 h-7 rounded border border-[#3C332B] bg-transparent cursor-pointer"
                          />
                          <input
                            value={activePreset[field]}
                            onChange={(e) =>
                              updateActivePreset({
                                [field]: e.target.value.toUpperCase(),
                              })
                            }
                            className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-xs font-mono"
                          />
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Numeric Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Durasi Animasi</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activePreset.durationMs} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={250}
                      max={1600}
                      step={20}
                      value={activePreset.durationMs}
                      onChange={(e) =>
                        updateActivePreset({ durationMs: Number(e.target.value) })
                      }
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Radius / Jangkauan</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activePreset.radius} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={220}
                      step={2}
                      value={activePreset.radius}
                      onChange={(e) =>
                        updateActivePreset({ radius: Number(e.target.value) })
                      }
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Ketebalan Bilah / Ring</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activePreset.thickness} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={64}
                      step={1}
                      value={activePreset.thickness}
                      onChange={(e) =>
                        updateActivePreset({ thickness: Number(e.target.value) })
                      }
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Jumlah Tebasan / Beat</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activePreset.beats}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={1}
                      value={activePreset.beats}
                      onChange={(e) =>
                        updateActivePreset({ beats: Number(e.target.value) })
                      }
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Percikan Partikel</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activePreset.sparkCount}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={2}
                      value={activePreset.sparkCount}
                      onChange={(e) =>
                        updateActivePreset({ sparkCount: Number(e.target.value) })
                      }
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>

                  <div className="flex items-center justify-between rounded-lg border border-[#3C332B] bg-[#181415] px-3 py-2">
                    <span className="text-[11px] text-[#EFE6D5]">
                      Gelombang Kejut (Shockwave)
                    </span>
                    <input
                      type="checkbox"
                      checked={activePreset.shockwave}
                      onChange={(e) =>
                        updateActivePreset({ shockwave: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#C9A66B]"
                    />
                  </div>
                </div>

                {/* Optional Custom Texture Sprite */}
                <div className="rounded-lg border border-[#2E2724] bg-[#181415] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Tekstur Sprite VFX Opsional (PNG Transparan)</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateActivePreset({
                            shape: 'sprite_only',
                            shockwave: false,
                            sparkCount: 0,
                            ...(activePreset.frames
                              ? {
                                  frames: activePreset.frames.map((f) => ({
                                    ...f,
                                    showShape: false,
                                  })),
                                }
                              : {}),
                          })
                        }
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                          activePreset.shape === 'sprite_only'
                            ? 'border-[#4ADE80] bg-[#142D1E] text-[#86EFAC]'
                            : 'border-[#38BDF8]/50 bg-[#12222C] hover:bg-[#193140] text-[#BAE6FD]'
                        }`}
                      >
                        Mode Full Sprite (Tanpa Efek Bentuk)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cols =
                            (activePreset.spriteSheetCols ?? 1) === 1 &&
                            (activePreset.spriteSheetRows ?? 1) === 1
                              ? 5
                              : activePreset.spriteSheetCols ?? 1;
                          const rows =
                            (activePreset.spriteSheetCols ?? 1) === 1 &&
                            (activePreset.spriteSheetRows ?? 1) === 1
                              ? 2
                              : activePreset.spriteSheetRows ?? 1;
                          const seededFrames =
                            activePreset.frames && activePreset.frames.length > 0
                              ? activePreset.frames.map((f) => ({ ...f, showShape: false }))
                              : buildDefaultTimelineForPreset(
                                  {
                                    ...activePreset,
                                    shape: 'sprite_only',
                                    spriteSheetCols: cols,
                                    spriteSheetRows: rows,
                                  },
                                  8
                                );
                          updateActivePreset({
                            useTimeline: true,
                            shape: 'sprite_only',
                            shockwave: false,
                            sparkCount: 0,
                            fps: activePreset.fps ?? 15,
                            spriteSheetCols: cols,
                            spriteSheetRows: rows,
                            frames: seededFrames,
                          });
                        }}
                        className="rounded border border-[#38BDF8]/60 bg-[#12222C] hover:bg-[#193140] px-2 py-0.5 text-[10px] text-[#BAE6FD] cursor-pointer"
                      >
                        Potong Sprite Sheet (Mode Timeline)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActivePreset({ spriteUrl: '/vfx/slash-golden.png' })
                        }
                        className="rounded border border-[#C9A66B]/60 bg-[#281E12] hover:bg-[#3A2B18] px-2 py-0.5 text-[10px] text-[#FDE68A] cursor-pointer"
                      >
                        Pakai Slash Emas Bawaan
                      </button>
                      {activePreset.spriteUrl && (
                        <button
                          type="button"
                          onClick={() => updateActivePreset({ spriteUrl: undefined })}
                          className="rounded border border-[#7E2422] bg-[#261213] px-2 py-0.5 text-[10px] text-[#FCA5A5] cursor-pointer"
                        >
                          Lepas Sprite
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                    <div className="md:col-span-2">
                      <AstraArtPickerField
                        label="Upload / Pilih Sprite VFX"
                        value={activePreset.spriteUrl ?? ''}
                        onChange={(url) =>
                          updateActivePreset({ spriteUrl: url || undefined })
                        }
                        onUploadFile={uploadArtImage}
                      />
                    </div>
                    <label className="space-y-1 text-xs">
                      <div className="flex justify-between text-[10px] text-[#C9A66B]">
                        <span>Skala Sprite</span>
                        <span className="font-mono text-[#FFFDF7]">
                          {(activePreset.spriteScale ?? 1).toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={2.0}
                        step={0.05}
                        value={activePreset.spriteScale ?? 1}
                        onChange={(e) =>
                          updateActivePreset({ spriteScale: Number(e.target.value) })
                        }
                        className="w-full accent-[#C9A66B]"
                      />
                    </label>
                  </div>
                </div>

                {/* Animation SFX Settings (Global / Preset Audio) */}
                <div className="rounded-lg border border-[#38BDF8]/30 bg-[#10161B] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider text-[#7DD3FC]">
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>SFX Animasi Utama (Suara Efek VFX)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        sfx.playVfxSfx({
                          url: activePreset.sfxUrl,
                          builtin: activePreset.sfxBuiltin,
                          volume: activePreset.sfxVolume ?? 0.85,
                          pitch: activePreset.sfxPitch ?? 1.0,
                          forcePreview: true,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#162C3B] hover:bg-[#1E3B4F] px-2.5 py-1 text-[10px] font-semibold text-[#BAE6FD] cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" /> Tes SFX
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#BAE6FD]/80">
                        Suara Bawaan (Web Audio Synth)
                      </span>
                      <select
                        value={activePreset.sfxBuiltin ?? 'none'}
                        onChange={(e) =>
                          updateActivePreset({
                            sfxBuiltin: e.target.value as VfxBuiltinSfx,
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                      >
                        {VFX_BUILTIN_SFX_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="space-y-1">
                      <span className="text-[10px] text-[#BAE6FD]/80">
                        Audio Kustom (Upload MP3/WAV/OGG)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          value={activePreset.sfxUrl ?? ''}
                          onChange={(e) =>
                            updateActivePreset({
                              sfxUrl: e.target.value.trim() || undefined,
                            })
                          }
                          placeholder="Kosong = pakai suara bawaan"
                          className="flex-1 min-w-0 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5 text-xs"
                        />
                        <label className="inline-flex items-center gap-1 rounded bg-[#233947] hover:bg-[#2E4D60] border border-[#38BDF8]/50 px-2.5 py-1.5 text-[11px] font-semibold text-[#E0F2FE] cursor-pointer shrink-0">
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
                              if (url) updateActivePreset({ sfxUrl: url });
                            }}
                          />
                        </label>
                        {activePreset.sfxUrl && (
                          <button
                            type="button"
                            onClick={() => updateActivePreset({ sfxUrl: undefined })}
                            className="px-2 py-1.5 rounded border border-[#7E2422] bg-[#261213] text-[10px] text-[#FCA5A5] cursor-pointer"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[#BAE6FD]/80">
                        <span>Volume SFX</span>
                        <span className="font-mono text-[#FFFDF7]">
                          {Math.round((activePreset.sfxVolume ?? 0.85) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={activePreset.sfxVolume ?? 0.85}
                        onChange={(e) =>
                          updateActivePreset({ sfxVolume: Number(e.target.value) })
                        }
                        className="w-full accent-[#38BDF8]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[#BAE6FD]/80">
                        <span>Pitch / Tempo SFX</span>
                        <span className="font-mono text-[#FFFDF7]">
                          {(activePreset.sfxPitch ?? 1).toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        value={activePreset.sfxPitch ?? 1}
                        onChange={(e) =>
                          updateActivePreset({ sfxPitch: Number(e.target.value) })
                        }
                        className="w-full accent-[#38BDF8]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[#BAE6FD]/80">
                        <span>Delay SFX Utama</span>
                        <span className="font-mono text-[#FFFDF7]">
                          {activePreset.sfxDelayMs ?? 0} ms
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1200}
                        step={20}
                        value={activePreset.sfxDelayMs ?? 0}
                        onChange={(e) =>
                          updateActivePreset({ sfxDelayMs: Number(e.target.value) })
                        }
                        className="w-full accent-[#38BDF8]"
                      />
                    </label>
                  </div>
                </div>

                {/* RPG Maker Frame-by-Frame Timeline Editor */}
                {activePreset.useTimeline && (
                  <VfxTimelineEditor
                    preset={activePreset}
                    selectedFrameIdx={selectedFrameIdx}
                    onSelectFrameIdx={setSelectedFrameIdx}
                    onUpdatePreset={updateActivePreset}
                    onPreviewPreset={(nextPreset) => triggerPreview(nextPreset)}
                    uploadArtImage={uploadArtImage}
                    uploadAudio={uploadAudio}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: Global Effect Bindings */
        <div className="space-y-4">
          {/* Compact Inline Test Strip so Admin can test any bound effect directly */}
          <div className="rounded-xl border border-[#C9A66B]/30 bg-[#141112] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#D9D2C5]/80">
              Setiap kartu tanpa override VFX kustom akan memakai mapping efek global di bawah ini secara otomatis di <strong>Champions Raid</strong>, <strong>Mode Wilayah</strong>, dan <strong>Mode Duel</strong>.
            </div>
            <div className="flex items-center gap-1.5">
              {(['low', 'medium', 'full'] as GraphicsQuality[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setPreviewTier(tier)}
                  className={`px-2 py-1 rounded text-[10px] font-mono uppercase border cursor-pointer ${
                    previewTier === tier
                      ? 'bg-[#C9A66B] text-[#141110] border-[#FDE68A] font-bold'
                      : 'bg-[#1D191A] text-[#D9D2C5] border-[#3C332B]'
                  }`}
                >
                  {tier === 'low' ? 'LOW 2D' : tier === 'medium' ? 'MED 2D+' : 'HIGH PIXI'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-h-[65vh] lg:max-h-[calc(100vh-17.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
            {VFX_BINDING_GROUPS.map((group) => (
              <div
                key={group.id}
                className="rounded-xl border border-[#3C332B] bg-[#141112] p-4 space-y-3"
              >
                <div>
                  <h3 className="font-display text-sm uppercase tracking-wider text-[#FDE68A]">
                    {group.title}
                  </h3>
                  <p className="text-[11px] text-[#D9D2C5]/65">{group.subtitle}</p>
                </div>

                <div className="space-y-2 max-h-[42vh] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
                  {group.items.map((item) => {
                    const currentPresetId =
                      config.effectBindings[item.key] ?? config.presets[0]?.id ?? '';
                    const boundPreset = config.presets.find(
                      (p) => p.id === currentPresetId
                    );
                    return (
                      <div
                        key={item.key}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-[#2B2421] bg-[#191516] px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#FFFDF7] truncate">
                            {item.label}
                          </div>
                          <div className="text-[10px] font-mono text-[#C9A66B]/75 truncate">
                            {item.key}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto">
                          <select
                            value={currentPresetId}
                            onChange={(e) =>
                              onChange({
                                ...config,
                                effectBindings: {
                                  ...config.effectBindings,
                                  [item.key]: e.target.value,
                                },
                              })
                            }
                            className="flex-1 sm:w-52 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-xs"
                          >
                            {config.presets.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.shape})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              if (!boundPreset) return;
                              setSelectedId(boundPreset.id);
                              setSubTab('editor');
                              window.setTimeout(() => triggerPreview(boundPreset), 120);
                            }}
                            title="Buka & putar preview preset ini"
                            className="inline-flex items-center gap-1 rounded border border-[#C9A66B]/60 bg-[#241B14] hover:bg-[#33241A] px-2 py-1 text-[10px] font-semibold text-[#FDE68A] cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Tes
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
