import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { BalanceHistoryEntry, BalanceStatus } from '@aetherboard/shared';
import { BalanceStatusBadge } from './BalanceStatusBadge';

type StatusFilter = 'all' | BalanceStatus;
type EntityFilter = 'all' | BalanceHistoryEntry['entityType'];

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Semua status' },
  { value: 'buff', label: 'Buff' },
  { value: 'nerf', label: 'Nerf' },
  { value: 'adjust', label: 'Adjust' },
];

export function BalanceHistoryPanel({
  entries,
  loading,
  onRefresh,
}: {
  entries: BalanceHistoryEntry[];
  loading: boolean;
  onRefresh: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('all');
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
    <section className="rounded-xl border border-[#551414] bg-[#141313] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
        <div>
          <h2 className="font-gothic text-2xl text-[#FFFDF7]">
            Riwayat Buff, Nerf & Adjust
          </h2>
          <p className="mt-1 text-[11px] text-[#D9D9D9]/75">
            Perubahan gameplay tersimpan otomatis saat faksi disimpan, di-import, dihapus, atau di-reset.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#3C3C3C] bg-[#1B1919] px-3 py-2 text-xs text-[#D9D9D9] hover:border-[#A6834B] disabled:opacity-50"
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
            className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${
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
        <div className="overflow-x-auto rounded-lg border border-[#3C3C3C]">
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
  );
}
