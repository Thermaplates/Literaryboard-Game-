import { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import type {
  FactionDefinition,
  ServerTelemetry,
} from '@aetherboard/shared';

interface TelemetryStudioPanelProps {
  telemetry: ServerTelemetry | null;
  loading: boolean;
  factions: FactionDefinition[];
  onRefresh: () => void;
  onReset: () => void;
}

export function TelemetryStudioPanel({
  telemetry,
  loading,
  factions,
  onRefresh,
  onReset,
}: TelemetryStudioPanelProps) {
  // Map cardId -> card def & faction
  const cardLookup = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        power: number;
        element: string;
        rarity: string;
        factionName: string;
      }
    >();
    for (const f of factions) {
      for (const c of f.cards) {
        map.set(c.id, {
          name: c.name,
          power: c.power,
          element: c.element,
          rarity: c.rarity ?? 'common',
          factionName: f.universeTitle || f.authorName,
        });
      }
    }
    return map;
  }, [factions]);

  const factionLookup = useMemo(() => {
    const map = new Map<string, FactionDefinition>();
    for (const f of factions) {
      map.set(f.id, f);
    }
    return map;
  }, [factions]);

  // Sorted factions by matches then winRate
  const sortedFactions = useMemo(() => {
    if (!telemetry?.factions) return [];
    return Object.entries(telemetry.factions)
      .map(([fId, stat]) => {
        const fac = factionLookup.get(fId);
        return {
          id: fId,
          name: fac ? `${fac.universeTitle} (${fac.authorName})` : fId,
          color: fac?.themeColor ?? '#A6834B',
          ...stat,
        };
      })
      .sort((a, b) => b.matches - a.matches || b.winRate - a.winRate);
  }, [telemetry?.factions, factionLookup]);

  // Top banned cards
  const topBannedCards = useMemo(() => {
    if (!telemetry?.bannedCards) return [];
    return Object.entries(telemetry.bannedCards)
      .map(([cardId, count]) => {
        const info = cardLookup.get(cardId);
        return {
          cardId,
          count,
          name: info?.name ?? cardId,
          power: info?.power ?? 0,
          element: info?.element ?? 'neutral',
          factionName: info?.factionName ?? 'Unknown',
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [telemetry?.bannedCards, cardLookup]);

  // Top played cards
  const topPlayedCards = useMemo(() => {
    if (!telemetry?.playedCards) return [];
    return Object.entries(telemetry.playedCards)
      .map(([cardId, count]) => {
        const info = cardLookup.get(cardId);
        return {
          cardId,
          count,
          name: info?.name ?? cardId,
          power: info?.power ?? 0,
          element: info?.element ?? 'neutral',
          factionName: info?.factionName ?? 'Unknown',
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [telemetry?.playedCards, cardLookup]);

  const totalMatches = telemetry?.totalMatches ?? 0;
  const totalRounds = telemetry?.totalRounds ?? 0;
  const avgRoundSec = telemetry?.avgRoundDurationSec ?? 0;
  const avgMatchSec = telemetry?.avgMatchDurationSec ?? 0;
  const highestScore = telemetry?.highestRoundScore;

  const highestFacName = highestScore
    ? factionLookup.get(highestScore.factionId)?.universeTitle ?? highestScore.factionId
    : '-';

  return (
    <section className="bg-[#141313] border border-[#551414] rounded-xl p-5 space-y-6 text-xs text-[#FFFDF7]">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#38BDF8]" />
            <h2 className="font-gothic text-2xl text-[#FFFDF7]">
              Dashboard Telemetry & Balancing Server
            </h2>
          </div>
          <p className="text-[11px] text-[#D9D9D9]/75 mt-0.5">
            Statistik pertandingan real-time: memantau win-rate faksi, kartu paling sering di-ban, frekuensi kartu, dan outlier skor di skala Kosmik.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#3C3C3C] bg-[#181515] hover:bg-[#221F1F] text-xs font-semibold text-[#D9D9D9] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EF4444]/60 bg-[#551414]/70 hover:bg-[#7E2422] text-xs font-semibold text-[#FCA5A5] transition cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Data
          </button>
        </div>
      </div>

      <div className="lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-5">
      {/* 5 Summary Stat Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-3">
          <div className="flex items-center justify-between text-[#D9D9D9]/70 text-[11px]">
            <span>Total Pertandingan</span>
            <Swords className="w-4 h-4 text-[#D4A351]" />
          </div>
          <div className="text-2xl font-bold font-gothic text-[#FFFDF7] mt-1">
            {totalMatches}
          </div>
          <div className="text-[10px] text-[#D9D9D9]/60 mt-1 flex gap-2">
            <span>Duel: {telemetry?.modes.duel ?? 0}</span>
            <span>Wilayah: {telemetry?.modes.conquest ?? 0}</span>
            <span>All-of-One: {telemetry?.modes.allOfOne ?? 0}</span>
          </div>
        </div>

        <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-3">
          <div className="flex items-center justify-between text-[#D9D9D9]/70 text-[11px]">
            <span>Total Ronde Dimainkan</span>
            <Layers className="w-4 h-4 text-[#A855F7]" />
          </div>
          <div className="text-2xl font-bold font-gothic text-[#FFFDF7] mt-1">
            {totalRounds}
          </div>
          <div className="text-[10px] text-[#D9D9D9]/60 mt-1">
            {totalMatches > 0
              ? `Rata-rata ${(totalRounds / totalMatches).toFixed(1)} ronde/pertandingan`
              : 'Belum ada pertandingan'}
          </div>
        </div>

        <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-3">
          <div className="flex items-center justify-between text-[#D9D9D9]/70 text-[11px]">
            <span>Rata-rata Durasi Ronde</span>
            <Clock className="w-4 h-4 text-[#38BDF8]" />
          </div>
          <div className="text-2xl font-bold font-gothic text-[#FFFDF7] mt-1">
            {avgRoundSec}s
          </div>
          <div className="text-[10px] text-[#D9D9D9]/60 mt-1">
            Waktu aktif pemain menentukan tempo duel
          </div>
        </div>

        <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-3">
          <div className="flex items-center justify-between text-[#D9D9D9]/70 text-[11px]">
            <span>Rata-rata Durasi Match</span>
            <Activity className="w-4 h-4 text-[#34D399]" />
          </div>
          <div className="text-2xl font-bold font-gothic text-[#FFFDF7] mt-1">
            {avgMatchSec >= 60
              ? `${Math.floor(avgMatchSec / 60)}m ${avgMatchSec % 60}s`
              : `${avgMatchSec}s`}
          </div>
          <div className="text-[10px] text-[#D9D9D9]/60 mt-1">
            Dari pembagian kartu hingga hasil akhir
          </div>
        </div>

        <div className="bg-[#181515] border border-[#A6834B]/60 rounded-lg p-3">
          <div className="flex items-center justify-between text-[#D9D9D9]/70 text-[11px]">
            <span>Skor Puncak Ronde</span>
            <Trophy className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="text-2xl font-bold font-gothic text-[#FBBF24] mt-1">
            {highestScore ? highestScore.score.toLocaleString() : '0'}
          </div>
          <div className="text-[10px] text-[#D9D9D9]/75 mt-1 truncate">
            {highestScore
              ? `${highestFacName} (Ronde ${highestScore.round})`
              : 'Belum ada rekor tercatat'}
          </div>
        </div>
      </div>

      {/* Balancing Guardrails Active Card */}
      <div className="rounded-lg border border-[#38BDF8]/40 bg-[#0F172A]/70 p-3.5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
          <Shield className="w-4 h-4" />
          <span>Guardrail Balancing Kosmik Server yang Aktif:</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] text-[#E2E8F0]">
          <div className="bg-[#1E293B]/60 p-2.5 rounded border border-[#334155]">
            <span className="font-bold text-[#FDE68A] block">🧬 Clone Self Guard</span>
            Maksimal 1 klon aktif per baris. Rasio power seimbang 75% dari unit asli. Klon ditandai khusus dan kebal duplikasi berulang.
          </div>
          <div className="bg-[#1E293B]/60 p-2.5 rounded border border-[#334155]">
            <span className="font-bold text-[#FDE68A] block">🧲 Seize Unit Guard</span>
            Perisai (Shield) musuh pecah menangkis perebutan. Unit Kebal (Immune) & kartu ritual tidak dapat dicuri. Batas ambang rebut maks 300.
          </div>
          <div className="bg-[#1E293B]/60 p-2.5 rounded border border-[#334155]">
            <span className="font-bold text-[#FDE68A] block">💥 Row Destruction Guard</span>
            Pemusnahan baris umum tidak menembus Shield (hanya memecahkan perisai) dan unit Kebal (Immune) selamat.
          </div>
        </div>
      </div>

      {/* Faction Win-Rate Leaderboard */}
      <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-gothic text-lg text-[#FFFDF7] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#D4A351]" />
              Leaderboard & Win-Rate Faksi
            </h3>
            <p className="text-[11px] text-[#D9D9D9]/70">
              Evaluasi keadilan statistik antar 13 Faksi. Indikator hijau menandakan faksi berada di rentang kompetitif yang sehat (45% – 55%).
            </p>
          </div>
          <span className="text-[11px] text-[#D9D9D9]/60">
            {sortedFactions.length} Faksi Terdata
          </span>
        </div>

        {sortedFactions.length === 0 ? (
          <div className="py-8 text-center text-[#D9D9D9]/50 text-xs">
            Belum ada pertandingan yang selesai dicatat. Mainkan beberapa duel atau mode latihan untuk mengumpulkan data win-rate.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3C3C3C] text-[11px] text-[#D9D9D9]/70 uppercase tracking-wider">
                  <th className="py-2 px-3 font-semibold">Faksi & Semesta</th>
                  <th className="py-2 px-2 font-semibold text-center">Main</th>
                  <th className="py-2 px-2 font-semibold text-center text-[#34D399]">M</th>
                  <th className="py-2 px-2 font-semibold text-center text-[#EF4444]">K</th>
                  <th className="py-2 px-2 font-semibold text-center text-[#9CA3AF]">S</th>
                  <th className="py-2 px-3 font-semibold text-right min-w-[140px]">Win Rate</th>
                  <th className="py-2 px-3 font-semibold text-center">Status Balancing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626] text-xs">
                {sortedFactions.map((f) => {
                  let badgeColor = 'bg-[#10B981]/20 text-[#34D399] border-[#10B981]/50';
                  let statusLabel = 'Seimbang';
                  if (f.matches >= 3) {
                    if (f.winRate > 60) {
                      badgeColor = 'bg-[#F59E0B]/20 text-[#FBBF24] border-[#F59E0B]/50';
                      statusLabel = 'Perlu Monitor (Tinggi)';
                    } else if (f.winRate < 40) {
                      badgeColor = 'bg-[#EF4444]/20 text-[#F87171] border-[#EF4444]/50';
                      statusLabel = 'Potensi Butuh Buff';
                    }
                  } else {
                    badgeColor = 'bg-[#3B82F6]/20 text-[#93C5FD] border-[#3B82F6]/50';
                    statusLabel = 'Data Terbatas';
                  }

                  return (
                    <tr key={f.id} className="hover:bg-[#201D1D] transition">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: f.color }}
                          />
                          <span className="font-semibold text-[#FFFDF7]">{f.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center text-[#D9D9D9] font-medium">
                        {f.matches}
                      </td>
                      <td className="py-2.5 px-2 text-center text-[#34D399] font-semibold">
                        {f.wins}
                      </td>
                      <td className="py-2.5 px-2 text-center text-[#EF4444]">
                        {f.losses}
                      </td>
                      <td className="py-2.5 px-2 text-center text-[#9CA3AF]">
                        {f.draws}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-20 bg-[#262626] rounded-full h-2 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.min(100, Math.max(0, f.winRate))}%`,
                                backgroundColor:
                                  f.winRate > 55
                                    ? '#F59E0B'
                                    : f.winRate < 45
                                    ? '#EF4444'
                                    : '#10B981',
                              }}
                            />
                          </div>
                          <span className="font-mono text-xs font-bold text-[#FFFDF7] w-12 text-right">
                            {f.winRate.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${badgeColor}`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2 Columns: Top Banned Cards & Top Played Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Most Banned Cards */}
        <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-gothic text-base text-[#FCA5A5] flex items-center gap-2">
              <Ban className="w-4 h-4 text-[#EF4444]" />
              Top 10 Kartu Paling Sering Di-Ban
            </h3>
            <span className="text-[10px] text-[#D9D9D9]/60">Sistem Ban Pemain</span>
          </div>
          <p className="text-[11px] text-[#D9D9D9]/70">
            Kartu yang paling sering diban di lobby mengindikasikan kartu dirasa lawan terlalu dominan atau mengganggu.
          </p>

          {topBannedCards.length === 0 ? (
            <div className="py-6 text-center text-[#D9D9D9]/50 text-xs">
              Belum ada kartu yang pernah di-ban di sesi duel.
            </div>
          ) : (
            <div className="space-y-1.5">
              {topBannedCards.map((c, idx) => (
                <div
                  key={c.cardId}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-[#1F1B1B] border border-[#3C3C3C]"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="w-5 h-5 rounded bg-[#551414] text-[#FCA5A5] text-[10px] font-bold flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="truncate">
                      <div className="font-semibold text-[#FFFDF7] truncate">
                        {c.name}
                      </div>
                      <div className="text-[10px] text-[#D9D9D9]/60 truncate">
                        {c.factionName} • {c.power} Poin • {c.element}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#EF4444]/20 border border-[#EF4444]/50 text-[#FCA5A5] font-bold text-xs">
                    {c.count}x Ban
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Most Played Cards */}
        <div className="bg-[#181515] border border-[#3C3C3C] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-gothic text-base text-[#BAE6FD] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
              Top 10 Kartu Paling Sering Dimainkan
            </h3>
            <span className="text-[10px] text-[#D9D9D9]/60">Frekuensi Kartu</span>
          </div>
          <p className="text-[11px] text-[#D9D9D9]/70">
            Kartu yang paling sering turun ke arena (termasuk pada mode All of One acak faksi).
          </p>

          {topPlayedCards.length === 0 ? (
            <div className="py-6 text-center text-[#D9D9D9]/50 text-xs">
              Belum ada data pemakaian kartu yang tercatat.
            </div>
          ) : (
            <div className="space-y-1.5">
              {topPlayedCards.map((c, idx) => (
                <div
                  key={c.cardId}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-[#1F1B1B] border border-[#3C3C3C]"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="w-5 h-5 rounded bg-[#1E293B] text-[#38BDF8] text-[10px] font-bold flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="truncate">
                      <div className="font-semibold text-[#FFFDF7] truncate">
                        {c.name}
                      </div>
                      <div className="text-[10px] text-[#D9D9D9]/60 truncate">
                        {c.factionName} • {c.power} Poin • {c.element}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#38BDF8]/20 border border-[#38BDF8]/50 text-[#BAE6FD] font-bold text-xs">
                    {c.count}x Main
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
    </section>
  );
}
