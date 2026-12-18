import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Copy,
  KeyRound,
  Plus,
  Shield,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ASTRA_DEFAULT_VILIA_MAP_URL,
  type AstraCampaignMode,
  type AstraCampaignSummary,
  type AstraContentCatalog,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider, TowerCrest } from '../components/GothicOrnaments';

interface AstraCampaignHubProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  campaigns: AstraCampaignSummary[];
  catalog: AstraContentCatalog;
  loading: boolean;
  error: string | null;
  onBackToHome: () => void;
  onEnterCampaign: (campaignId: string) => void;
  onCreateCampaign: (input: {
    title: string;
    description: string;
    mode: AstraCampaignMode;
    rulesetPresetId: string;
    useViliaMap: boolean;
  }) => Promise<void>;
  onJoinByCode: (code: string, asSpectator: boolean) => Promise<void>;
  onDeleteCampaign: (campaignId: string) => Promise<void>;
}

const MODE_LABELS: Record<AstraCampaignMode, string> = {
  solo: 'Solo Adventure',
  multiplayer: 'Multiplayer Adventure',
  traditional: 'Traditional Campaign (Human GM)',
  hybrid: 'Hybrid GM Campaign',
  sandbox: 'Sandbox Open World',
};

export function AstraCampaignHub({
  playerName,
  onChangePlayerName,
  campaigns,
  catalog,
  loading,
  error,
  onBackToHome,
  onEnterCampaign,
  onCreateCampaign,
  onJoinByCode,
  onDeleteCampaign,
}: AstraCampaignHubProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<AstraCampaignMode>('traditional');
  const [presetId, setPresetId] = useState<string>(catalog.rulesets[0]?.id ?? 'astra_core');
  const [useViliaMap, setUseViliaMap] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [joinSpectator, setJoinSpectator] = useState(false);
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateCampaign({
      title: title.trim(),
      description: description.trim(),
      mode,
      rulesetPresetId: presetId,
      useViliaMap,
    });
    setTitle('');
    setDescription('');
    setCreatingOpen(false);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    await onJoinByCode(inviteCode.trim().toUpperCase(), joinSpectator);
    setInviteCode('');
  };

  return (
    <div className="relative min-h-screen bg-obsidian-grain text-[#EFE6D5] flex flex-col overflow-hidden">
      {/* Subtle Full-Bleed Benua Vilia Map Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.12] bg-cover bg-center grayscale contrast-125"
        style={{ backgroundImage: `url(${catalog.defaultMapUrl || ASTRA_DEFAULT_VILIA_MAP_URL})` }}
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#141313]/92 via-[#141313]/78 to-[#141313]/96" />

      {/* Editorial Top Bar */}
      <header className="relative z-10 border-b border-[#A6834B]/25 bg-[#141313]/90 backdrop-blur-sm px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#A6834B]/35 bg-[#181514] hover:border-[#C9A66B] text-[11px] font-display uppercase tracking-[0.14em] text-[#EFE6D5]/85 cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C9A66B]" />
            Literary Board
          </button>

          <TowerCrest className="w-8 h-9 shrink-0 hidden sm:block" />

          <div>
            <div className="flex items-center gap-2">
              <CrimsonStar className="w-2.5 h-2.5" />
              <h1 className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7] leading-none tracking-wide">
                Project ASTRA
              </h1>
              <span className="hidden md:inline-block px-2 py-0.5 rounded-sm border border-[#A6834B]/35 bg-[#1C1816] text-[9px] font-display uppercase tracking-[0.18em] text-[#C9A66B]">
                The Living Chronicle
              </span>
            </div>
            <p className="font-quill italic text-xs sm:text-sm text-[#EFE6D5]/70 mt-0.5">
              Meja Roleplay Tabletop Benua Vilia • Mixed Dice Engine &amp; Modular Sandbox
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B]/85">
            Nama Pengembara
          </span>
          <input
            type="text"
            value={playerName}
            onChange={(e) => onChangePlayerName(e.target.value)}
            maxLength={28}
            className="px-2.5 py-1 bg-transparent border-b border-[#A6834B]/50 focus:border-[#FFFDF7] outline-none font-quill text-base text-[#FFFDF7] w-44 transition"
          />
        </div>
      </header>

      {/* Main Split War-Room Layout */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-7 flex flex-col gap-6">
        {error && (
          <div className="rounded-sm border border-[#7E2422] bg-[#551414]/45 px-4 py-2.5 text-xs font-quill text-[#FFFDF7]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: War Ledger (Daftar Kronik) */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between border-b border-[#A6834B]/25 pb-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#C9A66B]" strokeWidth={1.5} />
                <h2 className="font-display text-sm uppercase tracking-[0.18em] text-[#FFFDF7]">
                  Buku Kronik Anda ({campaigns.length})
                </h2>
              </div>
              <span className="font-quill italic text-xs text-[#C9A66B]/80">
                Arsip Petualangan Tersimpan
              </span>
            </div>

            {campaigns.length === 0 ? (
              <div className="border border-dashed border-[#A6834B]/30 bg-[#181514]/70 rounded-sm p-8 text-center space-y-2">
                <CrimsonStar className="w-4 h-4 mx-auto opacity-75" />
                <p className="font-quill italic text-base text-[#EFE6D5]/75">
                  Belum ada kronik yang tercatatkan atas nama Anda.
                </p>
                <p className="text-[11px] text-[#EFE6D5]/50">
                  Mulai kronik baru sebagai Game Master atau masukkan kode segel dari GM Anda di panel kanan.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#A6834B]/20 border border-[#A6834B]/25 bg-[#161413]/90 rounded-sm">
                {campaigns.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 hover:bg-[#1E1A18]/80 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base text-[#FFFDF7] tracking-wide truncate">
                          {c.title}
                        </h3>
                        <span className="px-1.5 py-0.5 rounded-sm border border-[#A6834B]/40 bg-[#141313] text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]">
                          {c.viewerRole}
                        </span>
                        {c.combatActive && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#7E2422]/40 border border-[#7E2422] text-[9px] font-display uppercase tracking-wider text-[#FFFDF7]">
                            <Swords className="w-2.5 h-2.5" />
                            Pertempuran
                          </span>
                        )}
                      </div>
                      <p className="font-quill italic text-sm text-[#EFE6D5]/75 line-clamp-2">
                        {c.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[10px] font-display uppercase tracking-wider text-[#EFE6D5]/55">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3 text-[#C9A66B]" />
                          {c.memberCount} Anggota
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Shield className="w-3 h-3 text-[#C9A66B]" />
                          {c.characterCount} Karakter
                        </span>
                        <span>• {c.rulesetName}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(c.inviteCode);
                          setCopiedCode(c.id);
                          setTimeout(() => setCopiedCode(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/30 hover:border-[#C9A66B] text-[10px] font-mono tracking-widest text-[#C9A66B] cursor-pointer"
                        title="Salin kode segel undangan"
                      >
                        <Copy className="w-3 h-3" />
                        {copiedCode === c.id ? 'TERSALIN' : c.inviteCode}
                      </button>

                      {c.viewerRole === 'owner' && (
                        <button
                          type="button"
                          onClick={() => void onDeleteCampaign(c.id)}
                          className="p-1.5 rounded-sm border border-[#7E2422]/45 bg-[#141313] text-[#E06D6B] hover:bg-[#551414]/60 cursor-pointer"
                          title="Hapus Kronik"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onEnterCampaign(c.id)}
                        className="wax-seal-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-display uppercase tracking-[0.14em] cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Masuk Meja
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right: Meja Komando (Title Menu Style) */}
          <aside className="lg:col-span-5 space-y-5">
            <div className="border border-[#A6834B]/30 bg-[#171514]/92 rounded-sm p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs uppercase tracking-[0.2em] text-[#C9A66B]">
                  Meja Komando ASTRA
                </span>
                <CrimsonStar className="w-3 h-3" />
              </div>
              <FiligreeDivider />

              <button
                type="button"
                onClick={() => setCreatingOpen(true)}
                className="title-menu-item group cursor-pointer"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="font-display text-[11px] text-[#C9A66B] w-5 shrink-0">I</span>
                  <div className="text-left">
                    <div className="font-display text-base font-semibold tracking-[0.12em] uppercase text-[#FFFDF7]">
                      Mulai Kronik Baru
                    </div>
                    <div className="font-quill italic text-xs text-[#EFE6D5]/65">
                      Buka sesi baru sebagai Game Master &amp; bagikan kode segel
                    </div>
                  </div>
                </div>
                <Plus className="w-4 h-4 text-[#C9A66B] shrink-0" />
              </button>

              <FiligreeDivider />

              <form onSubmit={handleJoin} className="space-y-3 pt-1">
                <div className="flex items-baseline gap-3">
                  <span className="font-display text-[11px] text-[#C9A66B] w-5 shrink-0">II</span>
                  <div>
                    <div className="font-display text-sm font-semibold tracking-[0.12em] uppercase text-[#FFFDF7] flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#C9A66B]" />
                      Gabung via Kode Segel
                    </div>
                    <p className="font-quill italic text-xs text-[#EFE6D5]/65">
                      Masukkan 6 huruf segel undangan dari Game Master Anda
                    </p>
                  </div>
                </div>

                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="KODE SEGEL (MISAL: A7K9P2)"
                  maxLength={8}
                  className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/40 focus:border-[#FFFDF7] outline-none text-sm tracking-[0.24em] uppercase font-mono text-center text-[#FFFDF7]"
                />

                <label className="flex items-center gap-2 text-xs font-quill text-[#EFE6D5]/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={joinSpectator}
                    onChange={(e) => setJoinSpectator(e.target.checked)}
                    className="accent-[#7E2422]"
                  />
                  Hadir sebagai Spectator (pengamat kronik)
                </label>

                <button
                  type="submit"
                  disabled={loading || !inviteCode.trim()}
                  className="wax-seal-btn w-full py-2 font-display text-xs uppercase tracking-[0.16em] disabled:opacity-45 cursor-pointer"
                >
                  Masuk ke Meja Kronik
                </button>
              </form>
            </div>
          </aside>
        </div>
      </main>

      {/* Modal Buat Kronik Baru (.grimoire-dialog) */}
      {creatingOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="grimoire-dialog w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="grimoire-dialog-header px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CrimsonStar className="w-3 h-3" />
                <h3 className="font-display text-sm uppercase tracking-[0.18em] text-[#FFFDF7]">
                  Inisialisasi Kronik ASTRA Baru
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreatingOpen(false)}
                className="p-1 text-[#EFE6D5]/70 hover:text-[#FFFDF7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                    Judul Kronik *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Kabut Kota Baja Rondina"
                    className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none text-xs text-[#FFFDF7]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                    Mode Sesi
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as AstraCampaignMode)}
                    className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none text-xs text-[#FFFDF7]"
                  >
                    {Object.entries(MODE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                    Preset Ruleset
                  </label>
                  <select
                    value={presetId}
                    onChange={(e) => setPresetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none text-xs text-[#FFFDF7]"
                  >
                    {catalog.rulesets.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {r.description}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                    Peta Awal
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setUseViliaMap(true)}
                      className={`px-3 py-2 rounded-sm border text-[11px] font-display uppercase tracking-wider cursor-pointer ${
                        useViliaMap
                          ? 'border-[#C9A66B] bg-[#7E2422]/35 text-[#FFFDF7]'
                          : 'border-[#A6834B]/25 bg-[#141313] text-[#EFE6D5]/60'
                      }`}
                    >
                      Benua Vilia
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseViliaMap(false)}
                      className={`px-3 py-2 rounded-sm border text-[11px] font-display uppercase tracking-wider cursor-pointer ${
                        !useViliaMap
                          ? 'border-[#C9A66B] bg-[#7E2422]/35 text-[#FFFDF7]'
                          : 'border-[#A6834B]/25 bg-[#141313] text-[#EFE6D5]/60'
                      }`}
                    >
                      Grid Kosong
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                  Prolog / Premis Cerita
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tuliskan latar wilayah dan misi pembuka untuk para petualang..."
                  className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none font-quill text-sm text-[#FFFDF7]"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#A6834B]/25 flex justify-end gap-2.5 bg-[#141313]/80">
              <button
                type="button"
                onClick={() => setCreatingOpen(false)}
                className="px-4 py-1.5 rounded-sm border border-[#A6834B]/30 text-xs font-display uppercase tracking-wider text-[#EFE6D5]/75 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={loading || !title.trim()}
                className="wax-seal-btn px-5 py-1.5 text-xs font-display uppercase tracking-[0.16em] disabled:opacity-45 cursor-pointer"
              >
                Buka Meja Kronik
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
