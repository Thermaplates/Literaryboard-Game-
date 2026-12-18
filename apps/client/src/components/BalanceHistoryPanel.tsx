import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Import,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import {
  formatPatchVersion,
  type BalanceHistoryEntry,
  type BalanceStatus,
  type PatchNoteCategory,
  type PatchNoteEntry,
  type PatchNoteItem,
} from '@aetherboard/shared';
import { BalanceStatusBadge } from './BalanceStatusBadge';

type StatusFilter = 'all' | BalanceStatus;
type EntityFilter = 'all' | BalanceHistoryEntry['entityType'];

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Semua status' },
  { value: 'buff', label: 'Buff' },
  { value: 'nerf', label: 'Nerf' },
  { value: 'adjust', label: 'Adjust' },
];

const PATCH_CATEGORY_BADGE: Record<PatchNoteCategory, string> = {
  new: 'bg-sky-500/20 text-sky-300 border-sky-400/50',
  buff: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
  nerf: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
  adjust: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
};

export function BalanceHistoryPanel({
  entries,
  loading,
  onRefresh,
  adminHeaders,
}: {
  entries: BalanceHistoryEntry[];
  loading: boolean;
  onRefresh: () => void;
  adminHeaders?: () => HeadersInit;
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('all');

  // Patch Notes state
  const [patchNotes, setPatchNotes] = useState<PatchNoteEntry[]>([]);
  const [patchLoading, setPatchLoading] = useState(false);
  const [patchNotice, setPatchNotice] = useState<string | null>(null);
  const [patchError, setPatchError] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const nextPatchNumber = useMemo(
    () =>
      patchNotes.length > 0
        ? Math.max(...patchNotes.map((p) => p.patchNumber)) + 1
        : 1,
    [patchNotes]
  );

  const [draftPatchNum, setDraftPatchNum] = useState<number>(2);
  const [draftVersion, setDraftVersion] = useState<string>(() =>
    formatPatchVersion(2, new Date())
  );
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftItems, setDraftItems] = useState<PatchNoteItem[]>([
    { category: 'buff', target: '', summary: '' },
  ]);

  const fetchPatchNotes = useCallback(async () => {
    setPatchLoading(true);
    setPatchError(null);
    try {
      const res = await fetch('/api/patch-notes');
      if (!res.ok) throw new Error('Gagal memuat Patch Notes.');
      const data = (await res.json()) as { patchNotes?: PatchNoteEntry[] };
      const list = Array.isArray(data.patchNotes) ? data.patchNotes : [];
      setPatchNotes(list);
      const nextNum =
        list.length > 0 ? Math.max(...list.map((p) => p.patchNumber)) + 1 : 1;
      setDraftPatchNum(nextNum);
      setDraftVersion(formatPatchVersion(nextNum, new Date()));
    } catch (err) {
      setPatchError(
        err instanceof Error ? err.message : 'Gagal memuat Patch Notes.'
      );
    } finally {
      setPatchLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPatchNotes();
  }, [fetchPatchNotes]);

  const handleImportFromHistory = () => {
    const recent = entries
      .filter((e) => e.entityType === 'card')
      .slice(-8)
      .reverse();
    if (recent.length === 0) {
      setPatchNotice('Belum ada riwayat perubahan kartu untuk ditarik.');
      return;
    }
    const imported: PatchNoteItem[] = recent.map((e) => ({
      category: e.status,
      target: `${e.entityName} (${e.factionName})`,
      summary: e.summary || e.details.join(' · '),
    }));
    setDraftItems(imported);
    setPatchNotice(`Berhasil menarik ${imported.length} perubahan kartu terbaru.`);
  };

  const handlePublishPatch = async () => {
    if (!adminHeaders) return;
    setPatchError(null);
    setPatchNotice(null);
    const cleanedItems = draftItems
      .map((item) => ({
        category: item.category,
        target: item.target.trim(),
        summary: item.summary.trim(),
      }))
      .filter((item) => item.target && item.summary);
    if (!draftTitle.trim()) {
      setPatchError('Judul Patch Note wajib diisi.');
      return;
    }
    if (cleanedItems.length === 0) {
      setPatchError('Isi minimal satu item perubahan (target & deskripsi).');
      return;
    }
    setPublishing(true);
    try {
      const res = await fetch('/api/admin/patch-notes', {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          patchNumber: draftPatchNum,
          version: draftVersion.trim() || formatPatchVersion(draftPatchNum, new Date()),
          title: draftTitle.trim(),
          summary: draftSummary.trim(),
          items: cleanedItems,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        patchNote?: PatchNoteEntry;
        patchNotes?: PatchNoteEntry[];
      };
      if (!res.ok) {
        throw new Error(data.error ?? 'Gagal menerbitkan Patch Note.');
      }
      if (Array.isArray(data.patchNotes)) {
        setPatchNotes(data.patchNotes);
        const nextNum =
          data.patchNotes.length > 0
            ? Math.max(...data.patchNotes.map((p) => p.patchNumber)) + 1
            : 1;
        setDraftPatchNum(nextNum);
        setDraftVersion(formatPatchVersion(nextNum, new Date()));
      }
      setDraftTitle('');
      setDraftSummary('');
      setDraftItems([{ category: 'buff', target: '', summary: '' }]);
      setShowComposer(false);
      setPatchNotice(
        `Patch Note v${data.patchNote?.version ?? draftVersion} berhasil diterbitkan!`
      );
    } catch (err) {
      setPatchError(
        err instanceof Error ? err.message : 'Gagal menerbitkan Patch Note.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePatch = async (id: string, version: string) => {
    if (!adminHeaders) return;
    if (!window.confirm(`Hapus Patch Note v${version}?`)) return;
    setPatchError(null);
    setPatchNotice(null);
    try {
      const res = await fetch(`/api/admin/patch-notes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      });
      const data = (await res.json()) as {
        error?: string;
        patchNotes?: PatchNoteEntry[];
      };
      if (!res.ok) {
        throw new Error(data.error ?? 'Gagal menghapus Patch Note.');
      }
      if (Array.isArray(data.patchNotes)) {
        setPatchNotes(data.patchNotes);
      }
      setPatchNotice(`Patch Note v${version} dihapus.`);
    } catch (err) {
      setPatchError(
        err instanceof Error ? err.message : 'Gagal menghapus Patch Note.'
      );
    }
  };

  const filteredEntries = useMemo(
    () =>
      entries
        .filter((entry) => statusFilter === 'all' || entry.status === statusFilter)
        .filter((entry) => entityFilter === 'all' || entry.entityType === entityFilter)
        .slice()
        .reverse(),
    [entries, entityFilter, statusFilter]
  );

  return (
    <div className="space-y-5">
      {/* Patch Notes Manager Section */}
      <section className="rounded-xl border border-[#7E2422] bg-[#141212] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#D4A351]" />
              <h2 className="font-gothic text-2xl text-[#FDE68A]">
                Patch Notes (Versi & Rilis Besar)
              </h2>
            </div>
            <p className="mt-1 text-[11px] text-[#D9D9D9]/75">
              Format otomatis:{' '}
              <span className="font-mono text-[#FDE68A]">
                Patch.Hari.DDMM.Tahun
              </span>{' '}
              (contoh:{' '}
              <span className="font-mono text-[#FDE68A]">1.02.0812.226</span> =
              Patch #1, Selasa, 08/12, 2026). Tampil langsung di Home & Lobby pemain.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchPatchNotes()}
              disabled={patchLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#3C3C3C] bg-[#1B1919] px-3 py-2 text-xs text-[#D9D9D9] hover:border-[#A6834B] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${patchLoading ? 'animate-spin' : ''}`}
              />
              Muat ulang
            </button>
            {adminHeaders && (
              <button
                type="button"
                onClick={() => {
                  setDraftPatchNum(nextPatchNumber);
                  setDraftVersion(formatPatchVersion(nextPatchNumber, new Date()));
                  setShowComposer((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4A351] bg-[#2B1F16] px-3 py-2 text-xs font-semibold text-[#FDE68A] hover:bg-[#3A291C] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {showComposer ? 'Tutup Form' : 'Terbitkan Patch Note'}
              </button>
            )}
          </div>
        </div>

        {patchNotice && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
            {patchNotice}
          </div>
        )}
        {patchError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
            {patchError}
          </div>
        )}

        {showComposer && adminHeaders && (
          <div className="rounded-xl border border-[#A6834B]/60 bg-[#1A1615] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                Buat Patch Note Baru
              </div>
              <button
                type="button"
                onClick={handleImportFromHistory}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#A6834B]/70 bg-[#251E18] px-2.5 py-1 text-[11px] font-semibold text-[#FDE68A] hover:bg-[#32271D] cursor-pointer"
              >
                <Import className="h-3.5 w-3.5" />
                Tarik dari Riwayat Balance
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#D9D9D9]/65 mb-1">
                  Nomor Patch
                </label>
                <input
                  type="number"
                  min={1}
                  value={draftPatchNum}
                  onChange={(e) => {
                    const num = Math.max(1, Number(e.target.value) || 1);
                    setDraftPatchNum(num);
                    setDraftVersion(formatPatchVersion(num, new Date()));
                  }}
                  className="w-full rounded-lg border border-[#3C3C3C] bg-[#121010] px-3 py-1.5 text-xs text-[#FFFDF7] font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-[#D9D9D9]/65 mb-1">
                  Kode Versi (Otomatis)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftVersion}
                    onChange={(e) => setDraftVersion(e.target.value)}
                    className="flex-1 rounded-lg border border-[#3C3C3C] bg-[#121010] px-3 py-1.5 text-xs text-[#FDE68A] font-mono"
                    placeholder="1.02.0812.226"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftVersion(formatPatchVersion(draftPatchNum, new Date()))
                    }
                    className="rounded-lg border border-[#3C3C3C] bg-[#211C1B] px-2.5 py-1.5 text-[11px] text-[#D9D9D9] hover:border-[#D4A351] cursor-pointer"
                  >
                    Auto Hari Ini
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#D9D9D9]/65 mb-1">
                  Judul Patch
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Contoh: Penyeimbangan Besar Faksi & Buff Mythic"
                  className="w-full rounded-lg border border-[#3C3C3C] bg-[#121010] px-3 py-1.5 text-xs text-[#FFFDF7]"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#D9D9D9]/65 mb-1">
                  Ringkasan Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  placeholder="Highlight utama dari update ini..."
                  className="w-full rounded-lg border border-[#3C3C3C] bg-[#121010] px-3 py-1.5 text-xs text-[#FFFDF7]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase tracking-wider text-[#D9D9D9]/65">
                  Daftar Perubahan ({draftItems.length})
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      { category: 'buff', target: '', summary: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] bg-[#221D1C] px-2 py-1 text-[11px] text-[#FDE68A] hover:border-[#D4A351] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Tambah Baris
                </button>
              </div>

              {draftItems.map((item, idx) => (
                <div
                  key={`draft-item-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start rounded-lg border border-[#2F2A2A] bg-[#141212] p-2.5"
                >
                  <select
                    value={item.category}
                    onChange={(e) => {
                      const cat = e.target.value as PatchNoteCategory;
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, category: cat } : row
                        )
                      );
                    }}
                    className="sm:col-span-2 rounded border border-[#3C3C3C] bg-[#1B1919] px-2 py-1.5 text-xs text-[#FFFDF7]"
                  >
                    <option value="new">NEW</option>
                    <option value="buff">BUFF</option>
                    <option value="nerf">NERF</option>
                    <option value="adjust">ADJUST</option>
                  </select>
                  <input
                    type="text"
                    value={item.target}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, target: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Kartu / Faksi / Fitur"
                    className="sm:col-span-4 rounded border border-[#3C3C3C] bg-[#1B1919] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                  />
                  <input
                    type="text"
                    value={item.summary}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, summary: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Detail buff / nerf / penyesuaian..."
                    className="sm:col-span-5 rounded border border-[#3C3C3C] bg-[#1B1919] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) =>
                        prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                      )
                    }
                    className="sm:col-span-1 flex items-center justify-center rounded border border-[#3C3C3C] bg-[#1B1919] p-1.5 text-rose-300 hover:border-rose-400 cursor-pointer"
                    title="Hapus baris"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="rounded-md border border-[#3C3C3C] bg-[#1B1919] px-3 py-1.5 text-xs text-[#D9D9D9] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishPatch()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#992C2A] px-4 py-1.5 text-xs font-bold text-[#FFFDF7] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {publishing ? 'Menerbitkan...' : `Terbitkan v${draftVersion}`}
              </button>
            </div>
          </div>
        )}

        {/* Published Patch Notes List */}
        {patchNotes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#3C3C3C] px-4 py-6 text-center text-xs text-[#D9D9D9]/65">
            {patchLoading ? 'Memuat Patch Notes...' : 'Belum ada Patch Note.'}
          </div>
        ) : (
          <div className="space-y-3 max-h-[56vh] overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
            {patchNotes.map((note, idx) => (
              <div
                key={note.id}
                className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#D4A351]/70 bg-[#2B2016] px-2 py-0.5 font-mono text-xs font-bold text-[#FDE68A]">
                        v{note.version}
                      </span>
                      {idx === 0 && (
                        <span className="rounded-full bg-[#7E2422] px-2 py-0.5 text-[10px] font-bold uppercase text-[#FFFDF7]">
                          Terbaru
                        </span>
                      )}
                      <span className="text-[11px] text-[#D9D9D9]/60">
                        {new Date(note.publishedAt).toLocaleDateString('id-ID', {
                          weekday: 'long',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <h3 className="mt-1 font-gothic text-lg text-[#FFFDF7]">
                      {note.title}
                    </h3>
                    {note.summary && (
                      <p className="mt-0.5 text-xs text-[#D9D9D9]/75">
                        {note.summary}
                      </p>
                    )}
                  </div>
                  {adminHeaders && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePatch(note.id, note.version)}
                      className="rounded-md border border-[#3C3C3C] bg-[#1B1919] p-1.5 text-rose-300 hover:border-rose-400 cursor-pointer"
                      title={`Hapus Patch v${note.version}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {note.items.map((item, itemIdx) => (
                    <div
                      key={`${note.id}-${itemIdx}`}
                      className="rounded-lg border border-[#2D2828] bg-[#131111] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            PATCH_CATEGORY_BADGE[item.category] ??
                            PATCH_CATEGORY_BADGE.adjust
                          }`}
                        >
                          {item.category}
                        </span>
                        <span className="font-semibold text-[#FFFDF7]">
                          {item.target}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#D9D9D9]/80">
                        {item.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Automated Balance History Log */}
      <section className="rounded-xl border border-[#551414] bg-[#141313] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
          <div>
            <h2 className="font-gothic text-2xl text-[#FFFDF7]">
              Riwayat Buff, Nerf & Adjust (Otomatis)
            </h2>
            <p className="mt-1 text-[11px] text-[#D9D9D9]/75">
              Perubahan gameplay tersimpan otomatis saat faksi disimpan, di-import, dihapus, atau di-reset.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3C3C3C] bg-[#1B1919] px-3 py-2 text-xs text-[#D9D9D9] hover:border-[#A6834B] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setStatusFilter(filter.value)}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${
                statusFilter === filter.value
                  ? 'border-[#A6834B] bg-[#2B2117] text-[#F3D28B]'
                  : 'border-[#3C3C3C] bg-[#1B1919] text-[#D9D9D9]/80'
              }`}
            >
              {filter.label}
            </button>
          ))}
          <select
            value={entityFilter}
            onChange={(event) => {
              const value = event.target.value;
              setEntityFilter(value === 'faction' || value === 'card' ? value : 'all');
            }}
            className="rounded border border-[#3C3C3C] bg-[#1B1919] px-2.5 py-1.5 text-[11px] text-[#D9D9D9]"
          >
            <option value="all">Faksi & kartu</option>
            <option value="faction">Faksi</option>
            <option value="card">Kartu</option>
          </select>
          <span className="ml-auto text-[11px] text-[#D9D9D9]/60">
            {filteredEntries.length} perubahan
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#3C3C3C] px-4 py-10 text-center text-xs text-[#D9D9D9]/65">
            {loading ? 'Memuat riwayat...' : 'Belum ada perubahan keseimbangan yang tercatat.'}
          </div>
        ) : (
          <div className="overflow-auto max-h-[56vh] slim-scroll admin-scroll-pane rounded-lg border border-[#3C3C3C]">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead className="bg-[#1B1919] text-[10px] uppercase tracking-wider text-[#D9D9D9]/65">
                <tr>
                  <th className="px-3 py-2.5">Waktu</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Faksi</th>
                  <th className="px-3 py-2.5">Objek</th>
                  <th className="px-3 py-2.5">Perubahan terhitung</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="border-t border-[#3C3C3C]/70 align-top">
                    <td className="whitespace-nowrap px-3 py-3 text-[10px] text-[#D9D9D9]/65">
                      {new Date(entry.timestamp).toLocaleString('id-ID')}
                    </td>
                    <td className="px-3 py-3">
                      <BalanceStatusBadge status={entry.status} />
                    </td>
                    <td className="px-3 py-3 text-[#FFFDF7]">{entry.factionName}</td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-[#FFFDF7]">{entry.entityName}</div>
                      <div className="mt-0.5 text-[10px] capitalize text-[#D9D9D9]/55">
                        {entry.entityType}
                      </div>
                    </td>
                    <td className="max-w-[420px] px-3 py-3 text-[11px] text-[#D9D9D9]/80">
                      <div>{entry.summary}</div>
                      {entry.entityType === 'card' && entry.details.length > 0 && (
                        <div className="mt-1 space-y-0.5 text-[10px] text-[#D9D9D9]/55">
                          {entry.details.map((detail, index) => (
                            <div key={`${entry.id}-${index}`}>{detail}</div>
                          ))}
                        </div>
                      )}
                      {entry.entityType === 'faction' && entry.details.length > 0 && (
                        <div className="mt-1 space-y-0.5 text-[10px] text-[#D9D9D9]/55">
                          {entry.details.slice(0, 4).map((detail, index) => (
                            <div key={`${entry.id}-${index}`}>{detail}</div>
                          ))}
                          {entry.details.length > 4 && (
                            <div>+{entry.details.length - 4} perubahan lainnya</div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
