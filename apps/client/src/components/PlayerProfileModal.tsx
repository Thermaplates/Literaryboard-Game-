import {
  Award,
  BarChart3,
  Crown,
  Film,
  History,
  Lock,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  buildDefaultConquestEnding,
  DEFAULT_CONQUEST_SETTINGS,
  type ConquestFactionEnding,
  type ConquestSettings,
  type FactionDefinition,
} from '@aetherboard/shared';
import {
  computeUnlockedTitles,
  getPlayerRankProgress,
  loadPlayerProfile,
  resetPlayerProfile,
  type PlayerProfile,
} from '../utils/playerProfile';
import { useUiSettings } from '../contexts/UiSettingsContext';
import { useEffect, useState } from 'react';
import { CrimsonStar } from './GothicOrnaments';
import { ConquestEndingModal } from './ConquestEndingModal';

interface PlayerProfileModalProps {
  open: boolean;
  playerName: string;
  onClose: () => void;
}

const MODE_LABEL: Record<string, string> = {
  duel: 'Duel',
  conquest: 'Conquest',
  allOfOne: 'All of One',
  practice: 'Latihan',
};

export function PlayerProfileModal({
  open,
  playerName,
  onClose,
}: PlayerProfileModalProps) {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [rightTab, setRightTab] = useState<'history' | 'factions' | 'endings'>('history');
  const [factions, setFactions] = useState<FactionDefinition[]>([]);
  const [conquestSettings, setConquestSettings] = useState<ConquestSettings>(
    DEFAULT_CONQUEST_SETTINGS
  );
  const [globalMeta, setGlobalMeta] = useState<{
    totalMatches: number;
    factions: Record<string, { matches: number; wins: number; winRate: number }>;
  } | null>(null);
  const [watchingEnding, setWatchingEnding] = useState<{
    ending: ConquestFactionEnding;
    faction: FactionDefinition;
  } | null>(null);
  const { rankBadgeUrls } = useUiSettings();

  useEffect(() => {
    if (!open) return;
    setProfile(loadPlayerProfile());
    let active = true;
    void Promise.all([
      fetch('/api/factions').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/conquest-settings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/meta-stats').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([facData, cqData, metaData]) => {
      if (!active) return;
      const facList = Array.isArray(facData?.factions)
        ? (facData.factions as FactionDefinition[])
        : Array.isArray(facData)
          ? (facData as FactionDefinition[])
          : [];
      if (facList.length > 0) setFactions(facList);
      if (cqData?.settings) setConquestSettings(cqData.settings as ConquestSettings);
      if (metaData && typeof metaData.totalMatches === 'number') {
        setGlobalMeta({
          totalMatches: metaData.totalMatches,
          factions: metaData.factions ?? {},
        });
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const titles = computeUnlockedTitles(profile);
  const rankProgress = getPlayerRankProgress(profile.wins);
  const rankBadgeUrl = rankBadgeUrls?.[rankProgress.rank.id];
  const winRate =
    profile.matches > 0
      ? Math.round((profile.wins / profile.matches) * 100)
      : 0;
  const resolveFactionName = (facId: string) =>
    factions.find((f) => f.id === facId)?.authorName ||
    profile.factionNames[facId] ||
    facId;
  const favFaction = Object.entries(profile.factionPlays).sort(
    (a, b) => b[1] - a[1]
  )[0];
  const factionStats = Object.entries(profile.factionPlays)
    .map(([facId, plays]) => {
      const wins = profile.factionWins[facId] ?? 0;
      const wr = plays > 0 ? Math.round((wins / plays) * 100) : 0;
      return {
        facId,
        name: resolveFactionName(facId),
        plays,
        wins,
        winRate: wr,
        faction: factions.find((f) => f.id === facId),
      };
    })
    .sort((a, b) => b.plays - a.plays || b.wins - a.wins);
  const unlockedEndingsCount = factions.filter((f) =>
    profile.unlockedEndingFactionIds.includes(f.id)
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141313]/88 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] rounded-2xl border-2 border-[#A6834B]/80 bg-[#141313] shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-4 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2A1D12] border border-[#D4A351]/70 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-[#D4A351]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest text-[#D4A351] font-semibold">
                Catatan Pertempuran Lord
              </div>
              <h2 className="font-gothic text-lg sm:text-xl leading-none truncate">
                {playerName || 'Pemain'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#1A1717] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-y-auto landscape:overflow-hidden md:overflow-hidden slim-scroll p-3 sm:p-4 gap-3 sm:gap-4">
          {/* Left Column: Stats & Achievements */}
          <div className="shrink-0 landscape:shrink md:shrink landscape:col-span-5 md:col-span-5 landscape:overflow-y-auto md:overflow-y-auto slim-scroll space-y-3 pr-0.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[#3C3C3C] bg-gradient-to-br from-[#1C1818] to-[#141313] p-2.5 text-center">
                <div className="text-[10px] text-[#D9D9D9]/70">Total Match</div>
                <div className="font-gothic text-2xl text-[#FFFDF7]">
                  {profile.matches}
                </div>
              </div>
              <div className="rounded-xl border border-[#4B6352] bg-gradient-to-br from-[#16241A] to-[#121613] p-2.5 text-center">
                <div className="text-[10px] text-[#86EFAC]">Menang / Win Rate</div>
                <div className="font-gothic text-2xl text-[#86EFAC]">
                  {profile.wins}{' '}
                  <span className="text-xs font-mono">({winRate}%)</span>
                </div>
              </div>
              <div className="rounded-xl border border-[#A6834B]/70 bg-gradient-to-br from-[#231B13] to-[#151210] p-2.5 text-center">
                <div className="text-[10px] text-[#FDE68A]">Rekor Skor Ronde</div>
                <div className="font-gothic text-2xl text-[#FDE68A]">
                  {profile.highestRoundScore}
                </div>
              </div>
              <div className="rounded-xl border border-[#6D28D9]/70 bg-gradient-to-br from-[#1E142D] to-[#14111B] p-2.5 text-center">
                <div className="text-[10px] text-[#E879F9]">Ritual The Null</div>
                <div className="font-gothic text-2xl text-[#E879F9]">
                  {profile.nullSummons}x
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3C3C3C] bg-[#181616] px-3 py-2 text-[11px]">
              <span>
                M: <strong className="text-[#86EFAC]">{profile.wins}</strong> • K:{' '}
                <strong className="text-[#FCA5A5]">{profile.losses}</strong> • S:{' '}
                <strong className="text-[#D9D9D9]">{profile.draws}</strong>
              </span>
              {favFaction && (
                <span className="text-[#D4A351] truncate">
                  Favorit: <strong>{resolveFactionName(favFaction[0])}</strong> ({favFaction[1]}x)
                </span>
              )}
            </div>

            {/* Rank Progress */}
            <div className="rounded-xl border border-[#A6834B]/70 bg-gradient-to-br from-[#231B13] to-[#151210] p-3 space-y-2">
              <div className="flex items-center gap-3">
                {rankBadgeUrl ? (
                  <img
                    src={rankBadgeUrl}
                    alt={rankProgress.rank.label}
                    className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
                    draggable={false}
                  />
                ) : (
                  <div
                    className="relative w-12 h-12 rounded-full border-2 bg-[#110F10] overflow-hidden flex items-center justify-center shrink-0"
                    style={{ borderColor: rankProgress.rank.color }}
                  >
                    <Trophy
                      className="w-6 h-6"
                      style={{ color: rankProgress.rank.color }}
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-widest text-[#D4A351] font-semibold">
                    Rank Saat Ini
                  </div>
                  <div
                    className="font-gothic text-xl leading-none"
                    style={{ color: rankProgress.rank.color }}
                  >
                    {rankProgress.rank.label}
                  </div>
                </div>
              </div>
              {rankProgress.nextRank ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[#D9D9D9]/75">
                    <span>
                      Menuju <strong style={{ color: rankProgress.nextRank.color }}>
                        {rankProgress.nextRank.label}
                      </strong>
                    </span>
                    <span>
                      {profile.wins} / {rankProgress.nextRank.minWins}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#141313] border border-[#3C3C3C] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${rankProgress.progressPercent}%`,
                        background: `linear-gradient(90deg, ${rankProgress.rank.color}, ${rankProgress.nextRank.color})`,
                      }}
                    />
                  </div>
                  <div className="text-[10px] text-[#D9D9D9]/60 text-right">
                    {rankProgress.winsToNext} kemenangan lagi
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-[#D9D9D9]/60 text-center font-quill italic">
                  Rank tertinggi tercapai — mahakarya abadi.
                </div>
              )}
            </div>

            {/* Titles / Achievements */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D4A351]">
                <Award className="w-3.5 h-3.5" />
                Gelar &amp; Pencapaian ({titles.filter((t) => t.unlocked).length}/{titles.length})
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {titles.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-[2px] border p-2 flex items-start gap-2 ${
                      t.unlocked
                        ? 'border-[#C9A66B]/55 bg-[#1B1714]'
                        : 'border-[#2D2A2A] bg-[#141313] opacity-55'
                    }`}
                  >
                    <CrimsonStar className="w-3 h-3 mt-1 shrink-0" />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-bold flex items-center gap-1.5"
                        style={{ color: t.unlocked ? t.color : '#8C8C8C' }}
                      >
                        <span>{t.label}</span>
                        <span className="text-[9px] uppercase tracking-wider opacity-75">
                          {t.unlocked ? 'Terbuka' : 'Terkunci'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#D9D9D9]/80">
                        {t.description}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Tabs (Riwayat / Statistik Faksi / Galeri Ending) */}
          <div className="shrink-0 landscape:shrink md:shrink landscape:col-span-7 md:col-span-7 landscape:overflow-y-auto md:overflow-y-auto slim-scroll grimoire-frame rounded-[2px] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#C9A66B]/20 pb-2">
              <button
                type="button"
                onClick={() => setRightTab('history')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[11px] font-bold uppercase tracking-wider border cursor-pointer transition ${
                  rightTab === 'history'
                    ? 'bg-[#7E2422] border-[#C9A66B] text-[#FFFDF7]'
                    : 'bg-[#121011] border-[#3C3C3C] text-[#D9D9D9]/75 hover:border-[#C9A66B]/45 hover:text-[#FFFDF7]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Riwayat ({profile.recentMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('factions')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[11px] font-bold uppercase tracking-wider border cursor-pointer transition ${
                  rightTab === 'factions'
                    ? 'bg-[#7E2422] border-[#C9A66B] text-[#FFFDF7]'
                    : 'bg-[#121011] border-[#3C3C3C] text-[#D9D9D9]/75 hover:border-[#C9A66B]/45 hover:text-[#FFFDF7]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Statistik Faksi ({factionStats.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('endings')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[11px] font-bold uppercase tracking-wider border cursor-pointer transition ${
                  rightTab === 'endings'
                    ? 'bg-[#7E2422] border-[#C9A66B] text-[#FFFDF7]'
                    : 'bg-[#121011] border-[#3C3C3C] text-[#D9D9D9]/75 hover:border-[#C9A66B]/45 hover:text-[#FFFDF7]'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Galeri Ending ({unlockedEndingsCount}/{factions.length})
              </button>
            </div>

            {rightTab === 'history' ? (
              profile.recentMatches.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#3C3C3C] p-6 text-center text-xs text-[#8C8C8C] font-quill italic">
                  Belum ada riwayat pertandingan tersimpan di perangkat ini.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {profile.recentMatches.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                        m.result === 'win'
                          ? 'border-[#4B6352]/70 bg-[#131C16]'
                          : m.result === 'loss'
                            ? 'border-[#7E2422]/60 bg-[#1B1314]'
                            : 'border-[#3C3C3C] bg-[#181616]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Swords className="w-3.5 h-3.5 text-[#A6834B] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#FFFDF7] truncate">
                            {MODE_LABEL[m.mode] ?? m.mode} • {m.factionName}
                            {m.opponentSummary ? (
                              <span className="text-[#D9D9D9]/65 font-normal">
                                {' '}
                                ({m.opponentSummary})
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[10px] text-[#D9D9D9]/70">
                            {m.rounds} ronde • Skor terbaik: {m.score} poin
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          m.result === 'win'
                            ? 'bg-[#166534] text-[#DCFCE7]'
                            : m.result === 'loss'
                              ? 'bg-[#7E2422] text-[#FEE2E2]'
                              : 'bg-[#3C3C3C] text-[#D9D9D9]'
                        }`}
                      >
                        {m.result === 'win' ? 'Menang' : m.result === 'loss' ? 'Kalah' : 'Seri'}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : rightTab === 'factions' ? (
              factionStats.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#3C3C3C] p-6 text-center text-xs text-[#8C8C8C] font-quill italic">
                  Mainkan pertandingan untuk mencatat statistik per faksi.
                </div>
              ) : (
                <div className="space-y-2">
                  {factionStats.map((fs) => (
                    <div
                      key={fs.facId}
                      className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          {fs.faction?.emblemImageUrl ? (
                            <img
                              src={fs.faction.emblemImageUrl}
                              alt=""
                              className="w-6 h-6 rounded-full object-cover border border-[#A6834B]/60 shrink-0"
                            />
                          ) : (
                            <Crown className="w-4 h-4 text-[#D4A351] shrink-0" />
                          )}
                          <span className="font-semibold text-[#FFFDF7] truncate">
                            {fs.name}
                          </span>
                        </div>
                        <div className="shrink-0 font-mono text-[11px] flex items-center gap-2">
                          <span className="text-[#D9D9D9]/75">{fs.plays} Main</span>
                          <span className="text-[#86EFAC] font-bold">{fs.wins}M</span>
                          <span className="text-[#FDE68A] font-bold">{fs.winRate}%</span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#110F10] border border-[#2C2828] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#7E2422] via-[#D4A351] to-[#86EFAC]"
                          style={{ width: `${fs.winRate}%` }}
                        />
                      </div>
                    </div>
                  ))}

                  {globalMeta && Object.keys(globalMeta.factions).length > 0 && (
                    <div className="mt-4 rounded-xl border border-[#A6834B]/55 bg-[#151212] p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#FDE68A]">
                        <span>Meta Global Server (Top Win-Rate)</span>
                        <span className="font-mono text-[10px] text-[#D9D9D9]/65">
                          {globalMeta.totalMatches} Match
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {Object.entries(globalMeta.factions)
                          .filter(([, s]) => s.matches > 0)
                          .sort((a, b) => b[1].winRate - a[1].winRate || b[1].matches - a[1].matches)
                          .slice(0, 6)
                          .map(([fid, st]) => (
                            <div
                              key={`gmeta_${fid}`}
                              className="flex items-center justify-between text-[11px] bg-[#1C1818] rounded-lg px-2.5 py-1 border border-[#2D2828]"
                            >
                              <span className="text-[#FFFDF7] font-medium truncate">
                                {resolveFactionName(fid)}
                              </span>
                              <span className="font-mono text-[10px] shrink-0">
                                <span className="text-[#86EFAC] font-bold">{st.winRate}%</span>{' '}
                                <span className="text-[#D9D9D9]/60">({st.wins}M/{st.matches})</span>
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : factions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#3C3C3C] p-6 text-center text-xs text-[#8C8C8C] font-quill italic">
                Memuat daftar faksi...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {factions.map((fac) => {
                  const unlocked = profile.unlockedEndingFactionIds.includes(fac.id);
                  const customEnding = conquestSettings.factionEndings?.[fac.id];
                  const ending = customEnding ?? buildDefaultConquestEnding(fac, playerName);
                  const previewImg =
                    ending.slides[0]?.artUrl ||
                    fac.bannerImageUrl ||
                    fac.leader.artImageUrl;
                  return (
                    <div
                      key={fac.id}
                      className={`rounded-xl border overflow-hidden flex flex-col justify-between ${
                        unlocked
                          ? 'border-[#D4A351]/80 bg-[#1B1614]'
                          : 'border-[#2D2929] bg-[#141213] opacity-75'
                      }`}
                    >
                      <div className="relative h-24 bg-[#0D0B0C] overflow-hidden">
                        {previewImg ? (
                          <img
                            src={previewImg}
                            alt={fac.authorName}
                            className={`w-full h-full object-cover ${
                              unlocked ? 'opacity-85' : 'opacity-25 grayscale'
                            }`}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Crown className="w-8 h-8 text-white/15" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                        <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wider text-[#E5C07B] truncate">
                              {fac.authorName}
                            </div>
                            <div className="font-gothic text-sm text-[#FFFDF7] truncate">
                              {unlocked ? ending.title : 'Ending Terkunci'}
                            </div>
                          </div>
                          {!unlocked && (
                            <Lock className="w-4 h-4 text-white/50 shrink-0 mb-0.5" />
                          )}
                        </div>
                      </div>
                      <div className="p-2 flex items-center justify-between gap-2 text-[10px]">
                        {unlocked ? (
                          <>
                            <span className="text-[#86EFAC] font-semibold">
                              ✓ Terbuka ({ending.slides.length} slide)
                            </span>
                            <button
                              type="button"
                              onClick={() => setWatchingEnding({ ending, faction: fac })}
                              className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] border border-[#D4A351] px-2.5 py-1 text-[10px] font-bold text-[#FFFDF7] cursor-pointer"
                            >
                              <Play className="w-3 h-3" /> Putar Ending
                            </button>
                          </>
                        ) : (
                          <span className="text-[#D9D9D9]/55 italic">
                            Menangkan Mode Wilayah dengan {fac.authorName} untuk membuka.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center justify-between px-4 py-2 sm:py-2.5 short-ls-compact-py border-t border-[#551414] bg-[#181515]">
          <button
            type="button"
            onClick={() => setProfile(resetPlayerProfile())}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#551414] text-[11px] text-[#FCA5A5] hover:bg-[#551414]/40 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Statistik
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[#7E2422] hover:bg-[#551414] text-xs font-semibold text-[#FFFDF7] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>

      {watchingEnding && (
        <ConquestEndingModal
          open={true}
          ending={watchingEnding.ending}
          faction={watchingEnding.faction}
          winnerName={playerName || 'Lord'}
          finishLabel="Kembali ke Galeri Ending"
          onFinish={() => setWatchingEnding(null)}
        />
      )}
    </div>
  );
}
