import { Award, Crown, Flame, Skull, Swords, Trophy, X } from 'lucide-react';
import { CrimsonStar } from '../components/GothicOrnaments';
import type { ChampionsProfile } from './championsProfile';

interface ChampionsHistoryModalProps {
  profile: ChampionsProfile;
  onClose: () => void;
}

export function ChampionsHistoryModal({
  profile,
  onClose,
}: ChampionsHistoryModalProps) {
  const clearEntries = Object.entries(profile.factionClears).sort(
    (a, b) => b[1] - a[1]
  );
  const winRate =
    profile.totalRuns > 0
      ? Math.round((profile.totalWins / profile.totalRuns) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="grimoire-dialog w-full max-w-3xl max-h-[86dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grimoire-dialog-header px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#FACC15]" />
            <div>
              <div className="flex items-center gap-1.5 text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                <CrimsonStar className="w-2.5 h-2.5" />
                <span>Hall of Fame · Champions Raid</span>
              </div>
              <h2 className="font-gothic text-xl text-[#FFFDF7] leading-none">
                Riwayat Ekspedisi &amp; Rekor
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm border border-[#A6834B]/40 bg-[#1B1615] hover:border-[#C9A66B] text-[#EFE6D5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-sm border border-[#C9A66B]/45 bg-[#161312] p-2.5 text-center">
              <Crown className="w-4 h-4 text-[#FACC15] mx-auto mb-0.5" />
              <div className="text-[9px] font-display uppercase text-[#C9A66B]">
                Ascension Terbuka
              </div>
              <div className="font-mono text-lg font-bold text-[#FDE047]">
                Lv.{profile.maxAscensionUnlocked}
              </div>
            </div>
            <div className="rounded-sm border border-[#4ADE80]/40 bg-[#121D16] p-2.5 text-center">
              <Award className="w-4 h-4 text-[#86EFAC] mx-auto mb-0.5" />
              <div className="text-[9px] font-display uppercase text-[#86EFAC]">
                Kemenangan / Run
              </div>
              <div className="font-mono text-lg font-bold text-[#FFFDF7]">
                {profile.totalWins}/{profile.totalRuns}{' '}
                <span className="text-xs text-[#86EFAC]">({winRate}%)</span>
              </div>
            </div>
            <div className="rounded-sm border border-[#F43F5E]/40 bg-[#1D1214] p-2.5 text-center">
              <Swords className="w-4 h-4 text-[#FCA5A5] mx-auto mb-0.5" />
              <div className="text-[9px] font-display uppercase text-[#FCA5A5]">
                DMG Stage Terbaik
              </div>
              <div className="font-mono text-sm font-bold text-[#FFFDF7] mt-1">
                {profile.bestTotalDamage.toLocaleString('id-ID')}
              </div>
            </div>
            <div className="rounded-sm border border-[#FB923C]/40 bg-[#1D1510] p-2.5 text-center">
              <Flame className="w-4 h-4 text-[#FDBA74] mx-auto mb-0.5" />
              <div className="text-[9px] font-display uppercase text-[#FDBA74]">
                Hit Tertinggi
              </div>
              <div className="font-mono text-sm font-bold text-[#FFFDF7] mt-1">
                {profile.bestHighestHit.toLocaleString('id-ID')}
              </div>
            </div>
          </div>

          {clearEntries.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                Medali Penaklukan Wilayah
              </div>
              <div className="flex flex-wrap gap-1.5">
                {clearEntries.map(([name, count]) => (
                  <span
                    key={name}
                    className="px-2.5 py-1 rounded-sm border border-[#C9A66B]/50 bg-[#211812] text-xs font-mono text-[#F4D98B]"
                  >
                    {name} · <strong className="text-[#86EFAC]">{count}x</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
              Riwayat Ekspedisi Terbaru ({profile.recentRuns.length})
            </div>
            {profile.recentRuns.length === 0 ? (
              <div className="py-8 text-center font-quill italic text-sm text-[#EFE6D5]/55 border border-dashed border-[#3C332B] rounded-sm">
                Belum ada catatan ekspedisi. Taklukkan ekspedisi pertamamu untuk membuka Ascension Lv.1!
              </div>
            ) : (
              <div className="space-y-1.5">
                {profile.recentRuns.map((run) => (
                  <div
                    key={run.id}
                    className={`rounded-sm border p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      run.result === 'victory'
                        ? 'border-[#4ADE80]/45 bg-[#121D16]'
                        : 'border-[#F43F5E]/40 bg-[#1D1214]'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      {run.result === 'victory' ? (
                        <Trophy className="w-4 h-4 text-[#86EFAC] shrink-0" />
                      ) : (
                        <Skull className="w-4 h-4 text-[#FCA5A5] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-gothic text-sm text-[#FFFDF7] truncate">
                          {run.encounterName}
                          {run.ascensionLevel > 0 && (
                            <span className="ml-1.5 px-1 rounded-sm bg-[#2A1F0D] border border-[#FACC15]/60 text-[9px] font-mono text-[#FDE047]">
                              ASC {run.ascensionLevel}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-[#EFE6D5]/70">
                          {run.championName} ({run.role.toUpperCase()}) · {run.partySize}P · Tahap {run.stageReached}/{run.totalStages}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-[10px]">
                      <div
                        className={
                          run.result === 'victory'
                            ? 'text-[#86EFAC] font-bold uppercase'
                            : 'text-[#FCA5A5] font-bold uppercase'
                        }
                      >
                        {run.result === 'victory' ? 'MENANG' : 'GUGUR'}
                      </div>
                      <div className="text-[#F4D98B]">
                        Hit {run.highestHit.toLocaleString('id-ID')} ·{' '}
                        {new Date(run.timestamp).toLocaleDateString('id-ID')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
