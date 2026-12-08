import { useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Cpu,
  Lock,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  computeSeatTechStats,
  getFactionTechTree,
  type ClientGameState,
  type FactionTechNode,
  type TechBranchId,
} from '@aetherboard/shared';

interface TechPanelModalProps {
  state: ClientGameState;
  onClose: () => void;
  onUnlockTechNode: (nodeId: string) => void;
}

const BRANCH_META: Record<
  TechBranchId,
  { label: string; subtitle: string; accent: string; Icon: typeof Swords }
> = {
  military: {
    label: 'Jalur Militer',
    subtitle: 'Serangan depan, Boss Goblin & skor tempur',
    accent: '#E06D6B',
    Icon: Swords,
  },
  defense: {
    label: 'Jalur Pertahanan',
    subtitle: 'Armor awal, Shield & kekebalan cuaca',
    accent: '#38BDF8',
    Icon: Shield,
  },
  arcana: {
    label: 'Jalur Aether',
    subtitle: 'Rantai elemen, tarik kartu & Baris Belakang',
    accent: '#C084FC',
    Icon: Sparkles,
  },
};

export function TechPanelModal({
  state,
  onClose,
  onUnlockTechNode,
}: TechPanelModalProps) {
  const cq = state.conquest;
  const [tab, setTab] = useState<'tree' | 'stats' | 'events'>('tree');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');

  if (!cq) return null;

  const me = state.players[state.viewerSeatId];
  const myFaction = me ? state.factionsSnapshot[me.factionId] : undefined;
  const nodes = getFactionTechTree(myFaction);
  const unlocked = cq.unlockedTechNodes?.[state.viewerSeatId] ?? [];
  const techPoints = cq.techPoints?.[state.viewerSeatId] ?? 0;
  const eventEntries = cq.eventTechStats?.[state.viewerSeatId] ?? [];
  const agg = computeSeatTechStats(cq, state.viewerSeatId);
  const isEliminated = cq.eliminatedSeats.includes(state.viewerSeatId);
  const canResearchPhase =
    state.phase === 'council_vote' ||
    state.phase === 'playing' ||
    state.phase === 'round_summary' ||
    state.phase === 'tech_draft';
  const techTreeEnabled = cq.settings.techTreeEnabled !== false;

  const branches: TechBranchId[] = ['military', 'defense', 'arcana'];
  const selectedNode: FactionTechNode | undefined =
    nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];

  const renderNodeAction = (node: FactionTechNode) => {
    const isUnlocked = unlocked.includes(node.id);
    const reqMet = !node.requires || unlocked.includes(node.requires);
    const affordable = techPoints >= node.cost;
    const canUnlock =
      techTreeEnabled &&
      !isEliminated &&
      canResearchPhase &&
      !isUnlocked &&
      reqMet &&
      affordable;
    return { isUnlocked, reqMet, affordable, canUnlock };
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B090A]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[94dvh] bg-[#0F0D0E] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Slim Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:py-2.5 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#151314] to-[#1D1415]">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 text-[#D4A351] shrink-0" />
            <h2 className="font-gothic text-lg sm:text-2xl text-[#FDE68A] leading-none truncate">
              Skill &amp; Statistik — {myFaction?.authorName ?? 'Lord'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#241B12] border border-[#D4A351]/80 text-[11px] font-mono font-bold text-[#FDE68A]">
              <Zap className="w-3 h-3 text-[#D4A351]" />
              <span>{techPoints} TP</span>
            </div>
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#181515] border border-[#3C3C3C] text-[11px] font-mono text-[#D9D9D9]">
              <span>
                {unlocked.length}/{nodes.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Left Dark Sidebar + Right Skill Stage (Reference Images 3 & 4) */}
        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-hidden">
          <aside className="landscape:col-span-3 md:col-span-3 shrink-0 border-b landscape:border-b-0 md:border-b-0 landscape:border-r md:border-r border-[#A6834B]/30 bg-[#121011] px-2.5 py-1.5 landscape:py-3 md:py-4 flex landscape:flex-col md:flex-col justify-between gap-2 overflow-x-auto slim-scroll">
            <div className="flex landscape:flex-col md:flex-col gap-1">
              {(
                [
                  { id: 'tree', label: `SKILL (${unlocked.length}/${nodes.length})`, icon: Cpu },
                  { id: 'stats', label: 'STATISTIK LORD', icon: Activity },
                  { id: 'events', label: `EVENT ACAK (${eventEntries.length})`, icon: Award },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] sm:text-xs font-bold tracking-wider uppercase whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#2D2218] to-[#1A1513] border border-[#A6834B]/80 text-[#FDE68A]'
                        : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7] border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden landscape:block md:block rounded-xl border border-[#3C3C3C] bg-[#161414] p-2.5 space-y-1 text-[10px] text-[#D9D9D9]/75">
              <div className="font-bold text-[#D4A351] uppercase tracking-wider">Pemasukan TP</div>
              <p>Tiap akhir ronde: +1 TP (+2 bila menang ronde).</p>
            </div>
          </aside>

          {/* Right Stage */}
          <div className="flex-1 min-h-0 landscape:col-span-9 md:col-span-9 flex flex-col overflow-hidden bg-[#0E0D0E]">
            {!techTreeEnabled && (
              <div className="shrink-0 mx-3 mt-2 rounded-lg border border-[#7E2422] bg-[#551414]/30 px-3 py-1.5 text-xs text-[#FCA5A5]">
                Pohon Teknologi Faksi &amp; Stat Event Acak sedang dinonaktifkan di Admin Panel (`/admin`).
              </div>
            )}

            {tab === 'tree' && (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4 space-y-2.5">
                  {branches.map((branchId) => {
                    const meta = BRANCH_META[branchId];
                    const BranchIcon = meta.Icon;
                    const branchNodes = nodes
                      .filter((n) => n.branch === branchId)
                      .sort((a, b) => a.tier - b.tier);

                    return (
                      <div
                        key={branchId}
                        className="rounded-xl border border-[#3C3C3C]/90 bg-[#141213] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 sm:w-44 shrink-0">
                          <div
                            className="p-2 rounded-lg bg-[#1A1717] border shrink-0"
                            style={{ borderColor: meta.accent }}
                          >
                            <BranchIcon className="w-4 h-4" style={{ color: meta.accent }} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-gothic text-base text-[#FFFDF7] leading-tight">
                              {meta.label}
                            </div>
                            <div className="text-[10px] text-[#D9D9D9]/65 truncate">
                              {meta.subtitle}
                            </div>
                          </div>
                        </div>

                        {/* Connected Diamond Nodes */}
                        <div className="flex-1 flex items-center justify-around gap-1 relative py-1">
                          <div className="absolute left-8 right-8 top-1/2 -translate-y-1/2 h-[2px] bg-[#3C3C3C] pointer-events-none" />
                          {branchNodes.map((node) => {
                            const { isUnlocked, canUnlock } = renderNodeAction(node);
                            const isSelected = selectedNode?.id === node.id;
                            return (
                              <button
                                key={node.id}
                                type="button"
                                onClick={() => setSelectedNodeId(node.id)}
                                className="relative z-10 flex flex-col items-center gap-1.5 group cursor-pointer"
                                title={node.name}
                              >
                                <div
                                  className={`w-10 h-10 sm:w-11 sm:h-11 rotate-45 rounded-lg border-2 flex items-center justify-center transition ${
                                    isUnlocked
                                      ? 'bg-[#19281D] border-[#86EFAC] shadow-[0_0_12px_rgba(134,239,172,0.3)]'
                                      : isSelected
                                        ? 'bg-[#2B1617] border-[#D4A351] ring-2 ring-[#D4A351]/50 shadow-[0_0_12px_rgba(212,163,81,0.3)]'
                                        : canUnlock
                                          ? 'bg-[#231B13] border-[#D4A351]'
                                          : 'bg-[#151314] border-[#3C3C3C] opacity-75 group-hover:border-[#A6834B]'
                                  }`}
                                >
                                  <span className="-rotate-45 flex items-center justify-center">
                                    {isUnlocked ? (
                                      <CheckCircle2 className="w-4 h-4 text-[#86EFAC]" />
                                    ) : canUnlock ? (
                                      <Zap className="w-4 h-4 text-[#FDE68A]" />
                                    ) : (
                                      <Lock className="w-3.5 h-3.5 text-[#94A3B8]" />
                                    )}
                                  </span>
                                </div>
                                <span
                                  className={`text-[9px] sm:text-[10px] font-semibold max-w-[78px] truncate ${
                                    isSelected
                                      ? 'text-[#FDE68A]'
                                      : isUnlocked
                                        ? 'text-[#86EFAC]'
                                        : 'text-[#D9D9D9]/75'
                                  }`}
                                >
                                  T{node.tier} {node.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Selected Node Inspector & Unlock Bar */}
                {selectedNode && (() => {
                  const { isUnlocked, reqMet, affordable, canUnlock } = renderNodeAction(selectedNode);
                  return (
                    <div className="shrink-0 border-t border-[#A6834B]/40 bg-[#141213] px-3 sm:px-4 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#211A14] border border-[#A6834B]/70 text-[#FDE68A]">
                            Tier {selectedNode.tier}
                          </span>
                          <span className="font-gothic text-base sm:text-lg text-[#FFFDF7] truncate">
                            {selectedNode.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#D9D9D9]/85 line-clamp-2 mt-0.5">
                          {selectedNode.description}
                        </p>
                      </div>

                      {isUnlocked ? (
                        <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#143320] border border-[#4ADE80]/60 text-xs font-bold text-[#86EFAC]">
                          <CheckCircle2 className="w-4 h-4" />
                          Aktif
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canUnlock}
                          onClick={() => onUnlockTechNode(selectedNode.id)}
                          className={`shrink-0 px-4 py-1.5 rounded-lg text-xs font-bold border transition ${
                            canUnlock
                              ? 'bg-gradient-to-r from-[#7E2422] to-[#92400E] hover:brightness-110 border-[#D4A351] text-[#FFFDF7] cursor-pointer shadow'
                              : 'bg-[#1B1919] border-[#3C3C3C] text-[#737373] cursor-not-allowed'
                          }`}
                        >
                          {!reqMet
                            ? `Riset T${selectedNode.tier - 1} Dulu`
                            : !affordable
                              ? `Butuh ${selectedNode.cost} TP`
                              : !canResearchPhase
                                ? 'Saat Dewan/Tempur'
                                : `Buka Skill (-${selectedNode.cost} TP)`}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </>
            )}

            {tab === 'stats' && (
              <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4 space-y-3">
                <div className="rounded-xl border border-[#A6834B]/40 bg-[#141213] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#D4A351] border-b border-[#2C2828] pb-1.5 mb-2">
                    Statistik Tempur Lord
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                    {[
                      { label: 'Skor Dasar / Ronde', value: `+${agg.flatRoundBonus}`, active: agg.flatRoundBonus > 0 },
                      { label: 'Bonus Unit Awal', value: `+${agg.firstUnitPower}`, active: agg.firstUnitPower > 0 },
                      { label: 'Bonus Baris Depan', value: `+${agg.firstFrontPower}`, active: agg.firstFrontPower > 0 },
                      { label: 'Bonus Baris Belakang', value: `+${agg.firstBackPower}`, active: agg.firstBackPower > 0 },
                      { label: 'Armor Unit Awal', value: `+${agg.firstUnitArmor}`, active: agg.firstUnitArmor > 0 },
                      { label: 'Shield Unit Awal', value: agg.firstUnitShield ? 'Aktif' : 'Tidak', active: agg.firstUnitShield },
                      { label: 'Bonus Rantai/Reaksi', value: `+${agg.linkExtra}`, active: agg.linkExtra > 0 },
                      { label: 'Tarik Kartu/Ronde', value: `+${agg.extraRoundDraw}`, active: agg.extraRoundDraw > 0 },
                      { label: 'Damage Goblin Boss', value: `+${agg.goblinBonusDmg}`, active: agg.goblinBonusDmg > 0 },
                      { label: 'Bonus Bertahan', value: `+${agg.defenderExtra}`, active: agg.defenderExtra > 0 },
                      { label: 'Kebal Cuaca Awal', value: agg.weatherImmunity ? 'Aktif' : 'Tidak', active: agg.weatherImmunity },
                      { label: 'Kebal Overload Belakang', value: agg.firstBackOverloadImmune ? 'Aktif' : 'Tidak', active: agg.firstBackOverloadImmune },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between py-1.5 border-b border-[#262323]"
                      >
                        <span className="text-[#D9D9D9]/80">{row.label}</span>
                        <span
                          className={`font-mono font-bold ${
                            row.active ? 'text-[#FDE68A]' : 'text-[#6B7280]'
                          }`}
                        >
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#3C3C3C] bg-[#141213] p-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-[#D9D9D9]/75 font-semibold">
                    Kemajuan Riset Lord:
                  </span>
                  {state.turnOrder.map((sId) => {
                    const p = state.players[sId];
                    if (!p) return null;
                    const count = cq.unlockedTechNodes?.[sId]?.length ?? 0;
                    const tp = cq.techPoints?.[sId] ?? 0;
                    const evCnt = cq.eventTechStats?.[sId]?.length ?? 0;
                    return (
                      <span
                        key={sId}
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                          sId === state.viewerSeatId
                            ? 'bg-[#211A14] border-[#D4A351] text-[#FDE68A]'
                            : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                        }`}
                      >
                        {p.name}: {count}/9 • {evCnt} Ev • {tp}TP
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'events' && (
              <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4 space-y-2.5">
                {eventEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#3C3C3C] bg-[#161414] p-6 text-center text-xs text-[#D9D9D9]/75 font-quill italic">
                    Belum ada statistik event acak yang terkumpul. Bertahanlah hingga akhir ronde event untuk mendapatkan mutasi statistik permanen!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {eventEntries.map((ev) => (
                      <div
                        key={ev.id}
                        className={`rounded-xl border p-3 space-y-1 ${
                          ev.enhanced
                            ? 'bg-[#211A14] border-[#D4A351]'
                            : 'bg-[#161414] border-[#3C3C3C]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#141313] border border-[#3C3C3C] text-[#38BDF8]">
                            R{ev.round} • {ev.eventName}
                          </span>
                          {ev.enhanced && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7E2422] text-[#FDE68A]">
                              <Award className="w-3 h-3" />
                              Unggul
                            </span>
                          )}
                        </div>
                        <div className="font-gothic text-base text-[#FFFDF7]">
                          {ev.title}
                        </div>
                        <div className="text-[11px] text-[#86EFAC] font-semibold">
                          {ev.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
