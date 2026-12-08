import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import type { BalanceHistoryEntry } from '@aetherboard/shared';
import { BalanceStatusBadge } from './BalanceStatusBadge';

export function FactionBuffModal({
  factionId,
  factionName,
  onClose,
}: {
  factionId: string;
  factionName: string;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<BalanceHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadBuffs = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/factions/${encodeURIComponent(factionId)}/buffs`
        );
        if (!res.ok) {
          throw new Error(`Gagal memuat data buff (HTTP ${res.status}).`);
        }
        const data = (await res.json()) as { entries?: BalanceHistoryEntry[] };
        if (!Array.isArray(data.entries)) {
          throw new Error('Data buff dari server tidak valid.');
        }
        if (active) setEntries(data.entries);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat data buff.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadBuffs();
    return () => {
      active = false;
    };
  }, [factionId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#141313]/90 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="faction-buff-title"
        className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#A6834B]/70 bg-[#141313] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#551414] bg-[#181515] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#D4A351]" />
            <div className="min-w-0">
              <h2
                id="faction-buff-title"
                className="truncate font-gothic text-xl text-[#FFFDF7]"
              >
                Buff Faksi: {factionName}
              </h2>
              <p className="text-[10px] text-[#D9D9D9]/65">
                Riwayat perubahan yang memperkuat faksi dan kartu-kartunya
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat buff"
            className="shrink-0 rounded-md border border-[#3C3C3C] bg-[#141313] p-1.5 text-[#D9D9D9] hover:border-[#A6834B]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="slim-scroll min-h-0 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#D9D9D9]/70">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Memuat riwayat buff...
            </div>
          ) : error ? (
            <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
              {error}
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#3C3C3C] px-4 py-12 text-center">
              <p className="text-sm font-semibold text-[#FFFDF7]">
                Belum ada buff tercatat untuk faksi ini.
              </p>
              <p className="mt-1 text-[11px] text-[#D9D9D9]/65">
                Perubahan berikutnya akan muncul setelah disimpan dari Creator Studio.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {entries.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-lg border border-emerald-900/70 bg-[#191A16] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#FFFDF7]">
                        {entry.entityType === 'faction'
                          ? 'Ringkasan faksi'
                          : entry.entityName}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#D9D9D9]/60">
                        {entry.entityType === 'faction' ? 'Faksi' : 'Kartu'} ·{' '}
                        {new Date(entry.timestamp).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <BalanceStatusBadge status={entry.status} />
                  </div>
                  <p className="mt-2 text-xs text-emerald-200">{entry.summary}</p>
                  {entry.details.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#D9D9D9]/75">
                      {entry.details.slice(0, entry.entityType === 'faction' ? 8 : 6).map((detail, index) => (
                        <li key={`${entry.id}-${index}`}>• {detail}</li>
                      ))}
                      {entry.details.length > (entry.entityType === 'faction' ? 8 : 6) && (
                        <li className="text-[#D9D9D9]/50">
                          +{entry.details.length - (entry.entityType === 'faction' ? 8 : 6)} perubahan lainnya
                        </li>
                      )}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
