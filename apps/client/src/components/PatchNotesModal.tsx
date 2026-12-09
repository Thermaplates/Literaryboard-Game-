import { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import type { PatchNoteCategory, PatchNoteEntry } from '@aetherboard/shared';

interface PatchNotesModalProps {
  open: boolean;
  onClose: () => void;
}

type CategoryFilter = 'all' | PatchNoteCategory;

const CATEGORY_META: Record<
  PatchNoteCategory,
  {
    label: string;
    badgeClass: string;
    borderClass: string;
    Icon: typeof Sparkles;
  }
> = {
  new: {
    label: 'NEW',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/50',
    borderClass: 'border-l-sky-400/70',
    Icon: Sparkles,
  },
  buff: {
    label: 'BUFF',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
    borderClass: 'border-l-emerald-400/70',
    Icon: TrendingUp,
  },
  nerf: {
    label: 'NERF',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
    borderClass: 'border-l-rose-400/70',
    Icon: TrendingDown,
  },
  adjust: {
    label: 'ADJUST',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    borderClass: 'border-l-amber-400/70',
    Icon: Wrench,
  },
};

const WEEKDAY_ID: Record<string, string> = {
  '01': 'Senin',
  '02': 'Selasa',
  '03': 'Rabu',
  '04': 'Kamis',
  '05': 'Jumat',
  '06': 'Sabtu',
  '07': 'Minggu',
};

function explainPatchVersion(version: string): string | null {
  const parts = version.split('.');
  if (parts.length !== 4) return null;
  const [patchNo, weekday, ddmm, yr] = parts;
  if (ddmm.length !== 4 || yr.length !== 3) return null;
  const dayName = WEEKDAY_ID[weekday] ?? `Hari-${weekday}`;
  const dd = ddmm.slice(0, 2);
  const mm = ddmm.slice(2, 4);
  const fullYear = `${yr[0]}0${yr.slice(1)}`;
  return `Patch #${patchNo} • ${dayName} • ${dd}/${mm}/${fullYear}`;
}

export function PatchNotesModal({ open, onClose }: PatchNotesModalProps) {
  const [notes, setNotes] = useState<PatchNoteEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetch('/api/patch-notes')
      .then((res) => {
        if (!res.ok) throw new Error('Gagal memuat Patch Notes.');
        return res.json() as Promise<{ patchNotes?: PatchNoteEntry[] }>;
      })
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data.patchNotes) ? data.patchNotes : [];
        setNotes(list);
        if (list.length > 0) {
          setSelectedId((prev) =>
            prev && list.some((n) => n.id === prev) ? prev : list[0].id
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat Patch Notes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? notes[0] ?? null,
    [notes, selectedId]
  );

  const filteredItems = useMemo(() => {
    if (!activeNote) return [];
    const q = query.trim().toLowerCase();
    return activeNote.items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.target.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [activeNote, categoryFilter, query]);

  const counts = useMemo(() => {
    const base = { all: 0, new: 0, buff: 0, nerf: 0, adjust: 0 };
    if (!activeNote) return base;
    base.all = activeNote.items.length;
    for (const item of activeNote.items) {
      base[item.category] += 1;
    }
    return base;
  }, [activeNote]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col w-full max-w-4xl max-h-[90vh] rounded-2xl border border-[#A6834B]/70 bg-[#121010] text-[#FFFDF7] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#551414] bg-gradient-to-r from-[#1D1414] via-[#171212] to-[#1D1414] px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4A351]/60 bg-[#261B14] text-[#FDE68A] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-gothic text-lg sm:text-xl tracking-wide text-[#FDE68A] truncate">
                Patch Notes & Catatan Pembaruan
              </h2>
              <p className="text-[11px] text-[#D9D9D9]/70 truncate">
                Format versi: Patch.Hari.DDMM.Tahun — contoh{' '}
                <span className="font-mono text-[#FDE68A]">1.02.0812.226</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#3C3C3C] bg-[#1B1818] p-1.5 text-[#D9D9D9] hover:border-[#D4A351] hover:text-[#FFFDF7] cursor-pointer"
            aria-label="Tutup Patch Notes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
          {/* Sidebar Patch List */}
          <aside className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-[#3C3C3C]/70 bg-[#151212] p-3 overflow-x-auto md:overflow-y-auto slim-scroll">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#A6834B] mb-2">
              Daftar Patch ({notes.length})
            </div>
            <div className="flex md:flex-col gap-2">
              {notes.map((note, idx) => {
                const isSelected = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(note.id);
                      setCategoryFilter('all');
                      setQuery('');
                    }}
                    className={`text-left rounded-xl border px-3 py-2 transition shrink-0 md:shrink w-48 md:w-full cursor-pointer ${
                      isSelected
                        ? 'border-[#D4A351] bg-[#261C15] text-[#FFFDF7]'
                        : 'border-[#2E2A2A] bg-[#191616] text-[#D9D9D9]/80 hover:border-[#A6834B]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#FDE68A]">
                        v{note.version}
                      </span>
                      {idx === 0 && (
                        <span className="rounded-full bg-[#7E2422] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FFFDF7]">
                          Terbaru
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] font-medium line-clamp-2 text-[#FFFDF7]/90">
                      {note.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Content */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {loading ? (
              <div className="flex-1 flex items-center justify-center p-10 text-xs text-[#D9D9D9]/70">
                Memuat Patch Notes...
              </div>
            ) : error ? (
              <div className="flex-1 flex items-center justify-center p-10 text-xs text-rose-300">
                {error}
              </div>
            ) : !activeNote ? (
              <div className="flex-1 flex items-center justify-center p-10 text-xs text-[#D9D9D9]/65">
                Belum ada Patch Note yang diterbitkan.
              </div>
            ) : (
              <>
                {/* Active Patch Header + Filters */}
                <div className="border-b border-[#3C3C3C]/70 bg-[#161313] px-4 sm:px-5 py-3.5 space-y-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-[#D4A351]/70 bg-[#2B2016] px-2 py-0.5 font-mono text-xs font-bold text-[#FDE68A]">
                        Patch {activeNote.version}
                      </span>
                      {explainPatchVersion(activeNote.version) && (
                        <span className="text-[11px] text-[#D4A351]/90">
                          {explainPatchVersion(activeNote.version)}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 font-gothic text-lg sm:text-xl text-[#FFFDF7]">
                      {activeNote.title}
                    </h3>
                    {activeNote.summary && (
                      <p className="mt-1 text-xs leading-relaxed text-[#D9D9D9]/80">
                        {activeNote.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { id: 'all', label: `Semua (${counts.all})` },
                        { id: 'new', label: `NEW (${counts.new})` },
                        { id: 'buff', label: `BUFF (${counts.buff})` },
                        { id: 'nerf', label: `NERF (${counts.nerf})` },
                        { id: 'adjust', label: `ADJUST (${counts.adjust})` },
                      ] as Array<{ id: CategoryFilter; label: string }>
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCategoryFilter(f.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          categoryFilter === f.id
                            ? 'border-[#D4A351] bg-[#2B2117] text-[#FDE68A]'
                            : 'border-[#3C3C3C] bg-[#1B1919] text-[#D9D9D9]/75 hover:border-[#A6834B]/60'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}

                    <div className="relative ml-auto w-full sm:w-52">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#D9D9D9]/50" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Cari kartu / faksi..."
                        className="w-full rounded-lg border border-[#3C3C3C] bg-[#1B1919] pl-8 pr-2.5 py-1 text-xs text-[#FFFDF7] placeholder:text-[#D9D9D9]/45 focus:border-[#D4A351] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Items List */}
                <div className="flex-1 overflow-y-auto slim-scroll p-4 sm:p-5 space-y-2.5">
                  {filteredItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#3C3C3C] py-10 text-center text-xs text-[#D9D9D9]/60">
                      Tidak ada perubahan yang cocok dengan filter.
                    </div>
                  ) : (
                    filteredItems.map((item, idx) => {
                      const meta = CATEGORY_META[item.category] ?? CATEGORY_META.adjust;
                      const Icon = meta.Icon;
                      return (
                        <div
                          key={`${activeNote.id}-item-${idx}`}
                          className={`rounded-xl border border-[#2F2A2A] border-l-4 ${meta.borderClass} bg-[#181515] p-3.5`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider ${meta.badgeClass}`}
                            >
                              <Icon className="w-3 h-3" />
                              {meta.label}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-[#FFFDF7]">
                              {item.target}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#D9D9D9]/85">
                            {item.summary}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
