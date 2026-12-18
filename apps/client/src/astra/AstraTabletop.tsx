import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Globe,
  HeartPulse,
  Map as MapIcon,
  MessageSquare,
  Package,
  Plus,
  Save,
  ScrollText,
  Send,
  Shield,
  Skull,
  Swords,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ASTRA_ATTRIBUTES,
  ASTRA_DEFAULT_VILIA_MAP_URL,
  getAttributeDie,
  type AstraCharacterDraft,
  type AstraClientCampaignState,
  type AstraCombatActionType,
  type AstraContentCatalog,
  type AstraGridType,
  type AstraMapPing,
  type AstraMovementMode,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider, TowerCrest } from '../components/GothicOrnaments';
import { AstraCharacterWizard } from './AstraCharacterWizard';
import { AstraBattleStage } from './AstraBattleStage';
import { AstraDeckBuilderModal } from './AstraDeckBuilderModal';
import { AstraMapCanvas, type AstraHudPrefs } from './AstraMapCanvas';
import { AstraPlayerHud } from './AstraPlayerHud';
import { uploadAstraArt, uploadAstraMap } from './astraService';

interface AstraTabletopProps {
  campaign: AstraClientCampaignState;
  catalog: AstraContentCatalog;
  pings: AstraMapPing[];
  actionError: string | null;
  onDismissError: () => void;
  onExitToHub: () => void;
  onSend: (type: string, payload?: Record<string, unknown>) => void;
}

const DEFAULT_HUD_PREFS: AstraHudPrefs = {
  showGrid: true,
  showTokenNames: true,
  showHpBars: true,
  compactHud: false,
  showRightDock: true,
  diceSfx: true,
};

function loadHudPrefs(): AstraHudPrefs {
  if (typeof window === 'undefined') return DEFAULT_HUD_PREFS;
  try {
    const raw = window.localStorage.getItem('astra_hud_prefs');
    if (!raw) return DEFAULT_HUD_PREFS;
    return { ...DEFAULT_HUD_PREFS, ...(JSON.parse(raw) as Partial<AstraHudPrefs>) };
  } catch {
    return DEFAULT_HUD_PREFS;
  }
}

type DockTab = 'kronik' | 'karakter' | 'dunia' | 'gm';

const OUTCOME_BADGES: Record<string, { label: string; cls: string }> = {
  critical_failure: { label: 'Critical Failure', cls: 'bg-[#551414] text-[#FFFDF7] border-[#7E2422]' },
  failure: { label: 'Failure', cls: 'bg-[#551414]/65 text-[#F2B8B5] border-[#7E2422]/70' },
  partial_failure: { label: 'Partial Failure', cls: 'bg-[#2B2014] text-[#E6C78B] border-[#A6834B]/50' },
  success: { label: 'Success', cls: 'bg-[#17281D] text-[#A9D6B5] border-[#5B8A68]/60' },
  great_success: { label: 'Great Success', cls: 'bg-[#1B3325] text-[#D7F5DF] border-[#6FA880]' },
  critical_success: { label: 'Critical Success', cls: 'bg-[#A6834B]/25 text-[#FFFDF7] border-[#C9A66B]' },
};

export function AstraTabletop({
  campaign,
  catalog,
  pings,
  actionError,
  onDismissError,
  onExitToHub,
  onSend,
}: AstraTabletopProps) {
  const [dockTab, setDockTab] = useState<DockTab>('kronik');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [deckBuilderOpen, setDeckBuilderOpen] = useState(false);
  const [peekOverworld, setPeekOverworld] = useState(false);
  const [quickEnemyIds, setQuickEnemyIds] = useState<string[]>(() =>
    catalog.creatures[0]?.id ? [catalog.creatures[0].id] : []
  );
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [fogBrushActive, setFogBrushActive] = useState(false);
  const [pingMode, setPingMode] = useState(false);
  const [hudPrefs, setHudPrefs] = useState<AstraHudPrefs>(() => loadHudPrefs());
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeCharId, setActiveCharId] = useState<string>('');

  const updateHudPrefs = (patch: Partial<AstraHudPrefs>) => {
    setHudPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('astra_hud_prefs', JSON.stringify(next));
        } catch {
          // ignore storage error
        }
      }
      return next;
    });
  };

  // Chat states
  const [chatText, setChatText] = useState('');
  const [chatKind, setChatKind] = useState<'narrative' | 'ooc' | 'gm_announcement'>('narrative');

  // GM Studio states
  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [newQuestDesc, setNewQuestDesc] = useState('');
  const [gmNotesDraft, setGmNotesDraft] = useState(campaign.gmNotes ?? '');
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [mapUploading, setMapUploading] = useState(false);

  const isGm =
    campaign.viewerRole === 'owner' ||
    campaign.viewerRole === 'gm' ||
    campaign.viewerRole === 'co_gm';

  const myCharacters = campaign.characters.filter((c) => c.ownerId === campaign.viewerId);
  const activeCheckChar =
    campaign.characters.find((c) => c.id === activeCharId) ??
    myCharacters[0] ??
    campaign.characters[0];

  const handleUploadPortrait = async (file: File): Promise<string | null> => {
    try {
      return await uploadAstraArt(campaign.id, campaign.viewerId, file);
    } catch {
      return null;
    }
  };

  const combatActive = campaign.combat.phase === 'ACTIVE';
  const activeParticipant = combatActive
    ? campaign.combat.participants[campaign.combat.activeIndex] ?? null
    : null;
  const activeTokenId = activeParticipant?.tokenId ?? null;
  const canActInCombat = Boolean(
    combatActive &&
      activeParticipant &&
      (isGm || activeParticipant.ownerId === campaign.viewerId)
  );
  const activeActorChar = activeTokenId
    ? (() => {
        const tok = campaign.map.tokens.find((t) => t.id === activeTokenId);
        return tok?.characterId
          ? campaign.characters.find((c) => c.id === tok.characterId)
          : undefined;
      })()
    : undefined;

  const onlineCount = campaign.members.filter((m) => m.online).length;

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSend('astra:narrative_message', {
      content: chatText.trim(),
      kind: chatKind,
      speaker: chatKind === 'narrative' ? activeCheckChar?.name : undefined,
    });
    setChatText('');
  };

  const handleCombatAction = (action: AstraCombatActionType, spellId?: string) => {
    const targetId =
      selectedTokenId && selectedTokenId !== activeTokenId
        ? selectedTokenId
        : selectedTokenId ??
          campaign.map.tokens.find((t) => t.id !== activeTokenId)?.id;
    onSend('astra:combat_action', {
      action,
      targetTokenId: targetId,
      spellId,
    });
  };

  const handleMapUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMapUploading(true);
    try {
      const url = await uploadAstraMap(campaign.id, campaign.viewerId, file);
      onSend('astra:update_map', { imageUrl: url });
    } catch {
      // handled visually by server or next refresh
    } finally {
      setMapUploading(false);
    }
  };

  return (
    <div className="h-screen bg-obsidian-grain text-[#EFE6D5] flex flex-col overflow-hidden">
      {/* Top Editorial Grimoire Bar */}
      <header className="px-4 py-2 border-b border-[#A6834B]/30 bg-[#141313]/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExitToHub}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#A6834B]/35 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-[0.14em] text-[#EFE6D5] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C9A66B]" />
            Hub
          </button>
          <TowerCrest className="w-6 h-7 shrink-0 hidden sm:block" />
          <div>
            <div className="flex items-center gap-2">
              <CrimsonStar className="w-2.5 h-2.5" />
              <h1 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none tracking-wide">
                {campaign.title}
              </h1>
              <span className="px-1.5 py-0.5 rounded-sm bg-[#1A1715] border border-[#A6834B]/40 text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]">
                {campaign.viewerRole}
              </span>
            </div>
            <div className="text-[10px] font-quill italic text-[#EFE6D5]/65 flex items-center gap-2">
              <span>
                {campaign.ruleset.name} (v{campaign.ruleset.version})
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[#C9A66B]" />
                {onlineCount}/{campaign.members.length} Pengembara Hadir
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(campaign.inviteCode);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 1500);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#181514] border border-[#A6834B]/35 hover:border-[#C9A66B] text-[10px] font-mono tracking-widest text-[#C9A66B] cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            {copiedCode ? 'TERSALIN' : `SEGEL: ${campaign.inviteCode}`}
          </button>
          {isGm && (
            <button
              type="button"
              onClick={() =>
                onSend('astra:checkpoint_save', { label: `Quick Save R${campaign.combat.round}` })
              }
              className="wax-seal-btn inline-flex items-center gap-1 px-3 py-1 text-[10px] font-display uppercase tracking-[0.14em] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Kronik
            </button>
          )}
        </div>
      </header>

      {actionError && (
        <div className="px-4 py-2 bg-[#551414]/90 border-b border-[#7E2422] text-xs font-quill text-[#FFFDF7] flex items-center justify-between shrink-0">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="text-[10px] font-display uppercase tracking-wider underline ml-4 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Guided Alur Bar (Outside Combat) */}
      {!combatActive && (
        <div className="px-4 py-1.5 border-b border-[#A6834B]/20 bg-[#171413] flex flex-wrap items-center justify-between gap-2 text-[10px] shrink-0">
          <div className="flex flex-wrap items-center gap-2 font-display uppercase tracking-wider">
            <span className="text-[#C9A66B]">Alur:</span>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className={`px-2 py-0.5 rounded-sm border cursor-pointer ${
                campaign.characters.length === 0
                  ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                  : 'border-[#5B8A68]/50 bg-[#152219] text-[#A9D6B5]'
              }`}
            >
              1. Buat Karakter ({campaign.characters.length})
            </button>
            <span className="text-[#A6834B]">→</span>
            <button
              type="button"
              disabled={!activeCheckChar}
              onClick={() => setDeckBuilderOpen(true)}
              className="px-2 py-0.5 rounded-sm border border-[#A6834B]/40 bg-[#141313] hover:border-[#C9A66B] text-[#FFFDF7] disabled:opacity-40 cursor-pointer"
            >
              2. Atur Deck ({activeCheckChar?.battleDeckIds?.length ?? 10} Kartu)
            </button>
            <span className="text-[#A6834B]">→</span>
            <span className="text-[#EFE6D5]/75">
              3. Eksplorasi Peta &amp; Uji Skill
            </span>
            <span className="text-[#A6834B]">→</span>
            <button
              type="button"
              disabled={(!isGm && campaign.mode !== 'solo') || campaign.characters.length === 0}
              onClick={() =>
                onSend('astra:quick_encounter', {
                  templateIds:
                    quickEnemyIds.length > 0
                      ? quickEnemyIds
                      : [catalog.creatures[0]?.id ?? 'goblin_raider'],
                })
              }
              className="wax-seal-btn px-2.5 py-0.5 text-[10px] font-display uppercase tracking-wider disabled:opacity-40 cursor-pointer"
            >
              4. Mulai Pertempuran Deckbuilder
            </button>
          </div>
        </div>
      )}

      {/* Active Battle Floating Banner when peeking at Overworld Map */}
      {combatActive && peekOverworld && (
        <div className="px-4 py-2 border-b border-[#7E2422] bg-[#241011] flex items-center justify-between gap-2 shrink-0">
          <span className="font-display text-xs uppercase tracking-wider text-[#FFFDF7]">
            Pertempuran Deckbuilder Sedang Berjalan (Ronde {campaign.combat.round})
          </span>
          <button
            type="button"
            onClick={() => setPeekOverworld(false)}
            className="wax-seal-btn px-3 py-1 text-[10px] font-display uppercase tracking-wider cursor-pointer"
          >
            Kembali ke Panggung Pertempuran
          </button>
        </div>
      )}

      {/* Main Split Workspace OR Side-View Deckbuilding Battle Stage */}
      {combatActive && !peekOverworld ? (
        <AstraBattleStage
          campaign={campaign}
          catalog={catalog}
          isGm={isGm}
          onPeekOverworld={() => setPeekOverworld(true)}
          onSend={onSend}
        />
      ) : (
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left/Center Map + Game-Style RPG Player HUD */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <AstraMapCanvas
            map={campaign.map}
            viewerId={campaign.viewerId}
            isGm={isGm}
            combatActive={combatActive}
            activeTokenId={activeTokenId}
            selectedTokenId={selectedTokenId}
            fogBrushActive={fogBrushActive}
            pingMode={pingMode}
            pings={pings}
            hudPrefs={hudPrefs}
            statusDefs={catalog.statusEffects}
            onSelectToken={setSelectedTokenId}
            onMoveToken={(tokenId, x, y) => onSend('astra:move_token', { tokenId, x, y })}
            onToggleFogCell={(cellKey) => onSend('astra:toggle_fog', { cellKey })}
            onPingMap={(x, y) => {
              onSend('astra:ping_map', { x, y });
              setPingMode(false);
            }}
          />

          <AstraPlayerHud
            viewerId={campaign.viewerId}
            isGm={isGm}
            characters={campaign.characters}
            activeCharId={activeCheckChar?.id ?? ''}
            onSelectCharId={setActiveCharId}
            selectedTokenId={selectedTokenId}
            tokensOnMap={campaign.map.tokens}
            combat={campaign.combat}
            catalog={catalog}
            pingMode={pingMode}
            onTogglePingMode={() => setPingMode((p) => !p)}
            hudPrefs={hudPrefs}
            onUpdateHudPrefs={updateHudPrefs}
            onOpenWizard={() => setWizardOpen(true)}
            onOpenDeckBuilder={() => setDeckBuilderOpen(true)}
            onUploadPortrait={handleUploadPortrait}
            onSend={onSend}
          />
        </div>

        {/* Right Editorial Grimoire Dock */}
        {hudPrefs.showRightDock && (
          <aside className="w-full lg:w-[400px] border-t lg:border-t-0 lg:border-l border-[#A6834B]/30 bg-[#151313] flex flex-col min-h-[260px] lg:min-h-0 shrink-0">
          <div className="grid grid-cols-4 border-b border-[#A6834B]/25 bg-[#141313] text-[10px] font-display uppercase tracking-wider shrink-0">
            {[
              { id: 'kronik', label: 'Kronik', icon: MessageSquare },
              { id: 'karakter', label: 'Karakter', icon: Shield },
              { id: 'dunia', label: 'Dunia', icon: Globe },
              ...(isGm ? [{ id: 'gm', label: 'GM Studio', icon: Crown }] : []),
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDockTab(t.id as DockTab)}
                  className={`py-2.5 flex items-center justify-center gap-1 border-b-2 cursor-pointer transition ${
                    dockTab === t.id
                      ? 'border-[#C9A66B] text-[#FFFDF7] bg-[#7E2422]/25'
                      : 'border-transparent text-[#EFE6D5]/55 hover:text-[#EFE6D5]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#C9A66B]" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {/* TAB: KRONIK */}
            {dockTab === 'kronik' && (
              <div className="flex flex-col h-full gap-3">
                <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {campaign.feed.map((entry) => {
                    const badge = entry.roll?.classification
                      ? OUTCOME_BADGES[entry.roll.classification]
                      : null;
                    return (
                      <div
                        key={entry.id}
                        className={`p-3 rounded-sm border text-[11px] ${
                          entry.kind === 'gm_announcement'
                            ? 'border-[#C9A66B]/60 bg-[#261E14]'
                            : entry.kind === 'combat'
                              ? 'border-[#7E2422]/75 bg-[#201213]'
                              : entry.kind === 'dice_roll'
                                ? 'border-[#4A6B82]/55 bg-[#14181E]'
                                : 'border-[#A6834B]/20 bg-[#181514]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-display uppercase tracking-wider text-[#C9A66B]">
                            {entry.speaker
                              ? `${entry.speaker} (${entry.actorName})`
                              : entry.actorName}
                          </span>
                          <span className="font-mono text-[#EFE6D5]/45">
                            {new Date(entry.timestamp).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-1 font-quill text-sm text-[#FFFDF7]/95 leading-snug">
                          {entry.content}
                        </p>
                        {entry.roll && (
                          <div className="mt-2 pt-1.5 border-t border-[#A6834B]/20 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                            <span className="font-mono text-[#C9A66B]">
                              [{entry.roll.rolls.map((r) => `${r.notation}:${r.rolls.join(',')}`).join(' + ')}]
                              {entry.roll.modifiers !== 0
                                ? ` ${entry.roll.modifiers > 0 ? '+' : ''}${entry.roll.modifiers}`
                                : ''}{' '}
                              = <strong className="text-[#FFFDF7] text-xs">{entry.roll.total}</strong>
                            </span>
                            {badge && (
                              <span
                                className={`px-1.5 py-0.5 rounded-sm border font-display text-[9px] uppercase tracking-wider ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            )}
                            {entry.roll.naturalResult && (
                              <span className="px-1.5 py-0.5 rounded-sm border border-[#C9A66B] bg-[#7E2422]/40 font-display text-[#FFFDF7] text-[9px]">
                                {entry.roll.naturalResult.toUpperCase()}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="space-y-2 pt-2.5 border-t border-[#A6834B]/25"
                >
                  <div className="flex gap-1 text-[9px] font-display uppercase tracking-wider">
                    {(
                      (['narrative', 'ooc', ...(isGm ? ['gm_announcement'] : [])]) as Array<
                        'narrative' | 'ooc' | 'gm_announcement'
                      >
                    ).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setChatKind(k)}
                        className={`px-2 py-0.5 rounded-sm border cursor-pointer ${
                          chatKind === k
                            ? 'border-[#C9A66B] bg-[#7E2422]/40 text-[#FFFDF7]'
                            : 'border-[#A6834B]/20 text-[#EFE6D5]/60'
                        }`}
                      >
                        {k === 'narrative'
                          ? 'In-Character'
                          : k === 'ooc'
                            ? 'OOC'
                            : 'Titah GM'}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Tuliskan aksi roleplay atau dialog tokoh..."
                      className="flex-1 px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none font-quill text-sm text-[#FFFDF7]"
                    />
                    <button type="submit" className="wax-seal-btn px-3 py-1.5 cursor-pointer">
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB: KARAKTER */}
            {dockTab === 'karakter' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setWizardOpen(true)}
                  className="wax-seal-btn w-full py-2 font-display text-[11px] uppercase tracking-[0.14em] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Daftarkan Karakter Baru (9 Tahap)
                </button>

                {campaign.characters.length === 0 ? (
                  <div className="p-5 rounded-sm border border-dashed border-[#A6834B]/30 text-center font-quill italic text-sm text-[#EFE6D5]/60">
                    Belum ada lembaran karakter di dalam kronik ini.
                  </div>
                ) : (
                  campaign.characters.map((ch) => {
                    const onMap = campaign.map.tokens.some((t) => t.characterId === ch.id);
                    const canControl = isGm || ch.ownerId === campaign.viewerId;
                    return (
                      <div
                        key={ch.id}
                        className="p-3.5 rounded-sm border border-[#A6834B]/30 bg-[#181514] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              style={{ borderColor: ch.portraitColor }}
                              className="w-10 h-10 rounded-sm border bg-[#141313] overflow-hidden shrink-0 flex items-center justify-center"
                            >
                              {ch.portraitUrl ? (
                                <img src={ch.portraitUrl} alt={ch.name} className="w-full h-full object-cover" />
                              ) : (
                                <span className="font-gothic text-sm text-[#FFFDF7]">
                                  {ch.name.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-gothic text-lg text-[#FFFDF7] leading-none truncate">
                                {ch.name}
                              </div>
                              <div className="font-quill italic text-xs text-[#C9A66B] mt-0.5 truncate">
                                Lv.{ch.level} • {ch.raceId} • {ch.classId} • {ch.ownerName}
                              </div>
                            </div>
                          </div>
                          {canControl && (
                            <div className="flex items-center gap-1">
                              {!onMap && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSend('astra:spawn_token', { characterId: ch.id })
                                  }
                                  className="px-2 py-1 rounded-sm border border-[#5B8A68] bg-[#16281C] text-[#D7F5DF] font-display text-[9px] uppercase tracking-wider cursor-pointer"
                                >
                                  Taruh Token
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onSend('astra:delete_character', { characterId: ch.id })
                                }
                                className="p-1 rounded-sm border border-[#7E2422]/60 text-[#E06D6B] cursor-pointer"
                                title="Hapus Karakter"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 text-[10px] font-display">
                          <div className="px-2 py-1 rounded-sm bg-[#201314] border border-[#7E2422]/55 text-[#FFFDF7]">
                            HP {ch.hp}/{ch.derived.maxHp}
                          </div>
                          <div className="px-2 py-1 rounded-sm bg-[#131920] border border-[#4A6B82]/55 text-[#FFFDF7]">
                            MP {ch.mp}/{ch.derived.maxMp}
                          </div>
                          <div className="px-2 py-1 rounded-sm bg-[#1E1912] border border-[#A6834B]/45 text-[#FFFDF7]">
                            SP {ch.sp}/{ch.derived.maxSp}
                          </div>
                          <div className="px-2 py-1 rounded-sm bg-[#141A15] border border-[#5B8A68]/55 text-[#FFFDF7]">
                            AC {ch.derived.armorRating}
                          </div>
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center text-[9px]">
                          {ASTRA_ATTRIBUTES.map((a) => {
                            const rank = ch.attributes[a.key];
                            const die = getAttributeDie(rank);
                            return (
                              <div
                                key={a.key}
                                className="p-1 rounded-sm bg-[#141313] border border-[#A6834B]/20"
                              >
                                <div className="font-display text-[#C9A66B]">{a.abbr}</div>
                                <div className="font-bold text-[#FFFDF7]">{rank}</div>
                                <div className="font-mono text-[#EFE6D5]/65">
                                  D{die.sides}
                                  {die.bonus ? `+${die.bonus}` : ''}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {canControl && (
                          <>
                            <div className="flex flex-wrap gap-1 pt-1 border-t border-[#A6834B]/15">
                              {Object.entries(ch.skills).map(([skId, rank]) => {
                                const skDef = catalog.skills.find((s) => s.id === skId);
                                if (!skDef) return null;
                                return (
                                  <button
                                    key={skId}
                                    type="button"
                                    onClick={() =>
                                      onSend('astra:skill_check', {
                                        characterId: ch.id,
                                        attribute: skDef.primaryAttribute,
                                        skillId: skDef.id,
                                        dc: 15,
                                        modifier: 0,
                                        rollMode: 'normal',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#141313] hover:border-[#C9A66B] border border-[#A6834B]/25 text-[9px] font-display uppercase tracking-wider text-[#EFE6D5] cursor-pointer"
                                    title="Klik untuk uji skill vs DC 15"
                                  >
                                    {skDef.artUrl && (
                                      <img src={skDef.artUrl} alt={skDef.name} className="w-3.5 h-3.5 rounded-sm object-cover" />
                                    )}
                                    {skDef.name} ({rank})
                                  </button>
                                );
                              })}
                            </div>
                            {ch.inventory.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1 border-t border-[#A6834B]/15">
                                {ch.inventory.map((it) => {
                                  const itArt =
                                    it.artUrl || catalog.items.find((ci) => ci.id === it.id)?.artUrl;
                                  return (
                                    <span
                                      key={it.id}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#141313] border border-[#A6834B]/20 text-[9px] text-[#EFE6D5]/85"
                                    >
                                      {itArt ? (
                                        <img src={itArt} alt={it.name} className="w-3.5 h-3.5 rounded-sm object-cover" />
                                      ) : (
                                        <Package className="w-3 h-3 text-[#C9A66B]" />
                                      )}
                                      {it.name}
                                      {it.quantity > 1 ? ` ×${it.quantity}` : ''}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB: DUNIA & QUEST */}
            {dockTab === 'dunia' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-sm border border-[#A6834B]/35 bg-[#181514] space-y-1.5">
                  <div className="font-gothic text-lg text-[#FFFDF7] flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-[#C9A66B]" />
                    {campaign.world.worldName}
                  </div>
                  <FiligreeDivider />
                  <div className="text-[11px]">
                    <span className="text-[#C9A66B] font-display uppercase text-[9px] mr-1">
                      Wilayah:
                    </span>
                    {campaign.world.currentRegion}
                  </div>
                  <div className="text-[11px]">
                    <span className="text-[#C9A66B] font-display uppercase text-[9px] mr-1">
                      Lokasi:
                    </span>
                    {campaign.world.locationName}
                  </div>
                  <div className="text-[11px]">
                    <span className="text-[#C9A66B] font-display uppercase text-[9px] mr-1">
                      Waktu &amp; Cuaca:
                    </span>
                    {campaign.world.timeOfDay} • {campaign.world.weather}
                  </div>
                  <p className="font-quill italic text-sm text-[#EFE6D5]/75 pt-1">
                    {campaign.world.politicalState}
                  </p>
                </div>

                <div className="space-y-2">
                  <h3 className="font-display text-[11px] uppercase tracking-[0.16em] text-[#C9A66B] flex items-center gap-1.5">
                    <ScrollText className="w-3.5 h-3.5" />
                    Catatan Quest ({campaign.quests.length})
                  </h3>
                  {campaign.quests.map((q) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-sm border border-[#A6834B]/25 bg-[#181514] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs uppercase tracking-wider text-[#FFFDF7]">
                          {q.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-sm border border-[#A6834B]/30 bg-[#141313] font-display text-[9px] uppercase text-[#C9A66B]">
                          {q.status}
                        </span>
                      </div>
                      <p className="font-quill italic text-sm text-[#EFE6D5]/75">{q.description}</p>
                      <div className="text-[10px] font-display text-[#A9D6B5]">
                        {q.rewardSummary}
                      </div>
                      {isGm && q.status === 'active' && (
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => onSend('astra:quest_upsert', { ...q, status: 'completed' })}
                            className="px-2 py-0.5 rounded-sm border border-[#5B8A68] bg-[#16281C] text-[#FFFDF7] font-display text-[9px] uppercase cursor-pointer"
                          >
                            Selesai
                          </button>
                          <button
                            type="button"
                            onClick={() => onSend('astra:quest_upsert', { ...q, status: 'failed' })}
                            className="px-2 py-0.5 rounded-sm border border-[#7E2422] bg-[#551414] text-[#FFFDF7] font-display text-[9px] uppercase cursor-pointer"
                          >
                            Gagal
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: GM STUDIO */}
            {dockTab === 'gm' && isGm && (
              <div className="space-y-3.5">
                <div className="p-3 rounded-sm border border-[#7E2422] bg-[#201213] space-y-2.5">
                  <div className="font-display text-[11px] uppercase tracking-wider text-[#FFFDF7] flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#C9A66B]" />
                    Peluncur Pertempuran Deckbuilder
                  </div>
                  {!combatActive ? (
                    <>
                      <div className="text-[10px] font-quill italic text-[#EFE6D5]/75">
                        Pilih 1–3 musuh untuk langsung masuk ke Panggung Pertempuran sisi-kiri vs sisi-kanan:
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {catalog.creatures.map((tpl) => {
                          const picked = quickEnemyIds.includes(tpl.id);
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() =>
                                setQuickEnemyIds((prev) =>
                                  picked
                                    ? prev.filter((id) => id !== tpl.id)
                                    : prev.length >= 3
                                      ? [...prev.slice(1), tpl.id]
                                      : [...prev, tpl.id]
                                )
                              }
                              className={`px-2 py-0.5 rounded-sm border text-[9px] font-display cursor-pointer ${
                                picked
                                  ? 'border-[#C9A66B] bg-[#7E2422] text-[#FFFDF7]'
                                  : 'border-[#A6834B]/30 bg-[#141313] text-[#EFE6D5]/70'
                              }`}
                            >
                              {tpl.name}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onSend('astra:quick_encounter', {
                            templateIds: quickEnemyIds,
                          })
                        }
                        className="wax-seal-btn w-full py-1.5 font-display text-[11px] uppercase tracking-wider cursor-pointer"
                      >
                        Luncurkan Pertempuran Cepat ({quickEnemyIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => onSend('astra:combat_start')}
                        className="w-full py-1 rounded-sm border border-[#A6834B]/40 bg-[#141313] text-[#C9A66B] font-display text-[10px] uppercase tracking-wider cursor-pointer"
                      >
                        Atau Pakai Token yang Ada di Peta
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSend('astra:combat_end')}
                      className="w-full py-1.5 rounded-sm border border-[#7E2422] bg-[#141313] text-[#E06D6B] font-display text-[11px] uppercase tracking-wider cursor-pointer"
                    >
                      Akhiri Pertempuran
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-sm border border-[#A6834B]/25 bg-[#181514] space-y-2">
                  <div className="font-display text-[11px] uppercase tracking-wider text-[#C9A66B] flex items-center gap-1.5">
                    <Skull className="w-3.5 h-3.5" />
                    Spawn Makhluk / NPC ke Peta
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {catalog.creatures.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-sm bg-[#141313] border border-[#A6834B]/20"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            style={{ borderColor: tpl.color }}
                            className="w-8 h-8 rounded-sm border bg-[#181514] overflow-hidden shrink-0 flex items-center justify-center"
                          >
                            {tpl.artUrl ? (
                              <img src={tpl.artUrl} alt={tpl.name} className="w-full h-full object-cover" />
                            ) : (
                              <Skull className="w-4 h-4 text-[#C9A66B]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-[11px] text-[#FFFDF7] truncate">{tpl.name}</div>
                            <div className="text-[9px] text-[#EFE6D5]/60">
                              HP {tpl.maxHp} • AC {tpl.armorRating} • {tpl.attackFormula}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSend('astra:spawn_token', { templateId: tpl.id })}
                          className="px-2 py-1 rounded-sm border border-[#A6834B]/50 bg-[#7E2422]/30 text-[#FFFDF7] font-display text-[9px] uppercase cursor-pointer shrink-0"
                        >
                          + Spawn
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedTokenId && (
                  <div className="p-3 rounded-sm border border-[#C9A66B]/45 bg-[#1C1716] space-y-2">
                    <div className="font-display text-[10px] uppercase tracking-wider text-[#C9A66B]">
                      Opsi Token Terpilih
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSend('astra:toggle_token_visibility', {
                            tokenId: selectedTokenId,
                            visibility: 'public',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#A6834B]/30 bg-[#141313] text-[10px] cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Publik
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSend('astra:toggle_token_visibility', {
                            tokenId: selectedTokenId,
                            visibility: 'gm_only',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#7E2422] bg-[#551414]/60 text-[10px] cursor-pointer"
                      >
                        <EyeOff className="w-3 h-3" /> GM Only
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSend('astra:remove_token', { tokenId: selectedTokenId });
                          setSelectedTokenId(null);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#7E2422] bg-[#7E2422] text-[10px] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-sm border border-[#A6834B]/25 bg-[#181514] space-y-2">
                  <div className="font-display text-[11px] uppercase tracking-wider text-[#C9A66B] flex items-center gap-1.5">
                    <MapIcon className="w-3.5 h-3.5" />
                    Konfigurasi Peta &amp; Fog of War
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSend('astra:update_map', {
                          movementMode:
                            campaign.map.movementMode === 'grid'
                              ? 'free'
                              : ('grid' as AstraMovementMode),
                        })
                      }
                      className="px-2 py-1.5 rounded-sm border border-[#A6834B]/25 bg-[#141313] text-[10px] font-display uppercase cursor-pointer"
                    >
                      Mode: {campaign.map.movementMode === 'grid' ? 'Grid' : 'Free'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSend('astra:update_map', {
                          gridType:
                            campaign.map.gridType === 'square'
                              ? 'hex'
                              : ('square' as AstraGridType),
                        })
                      }
                      className="px-2 py-1.5 rounded-sm border border-[#A6834B]/25 bg-[#141313] text-[10px] font-display uppercase cursor-pointer"
                    >
                      Grid: {campaign.map.gridType === 'square' ? 'Square' : 'Hex'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFogBrushActive((v) => !v)}
                      className={`px-2 py-1.5 rounded-sm border text-[10px] font-display uppercase cursor-pointer ${
                        fogBrushActive
                          ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                          : 'border-[#A6834B]/25 bg-[#141313]'
                      }`}
                    >
                      {fogBrushActive ? 'Matikan Fog' : 'Kuas Fog'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSend('astra:toggle_fog', { clearAll: true })}
                      className="px-2 py-1.5 rounded-sm border border-[#A6834B]/25 bg-[#141313] text-[10px] font-display uppercase cursor-pointer"
                    >
                      Buka Semua Fog
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSend('astra:update_map', {
                          imageUrl: catalog.defaultMapUrl || ASTRA_DEFAULT_VILIA_MAP_URL,
                          name: `Peta ${catalog.defaultWorld.worldName}`,
                        })
                      }
                      className="px-2.5 py-1 rounded-sm border border-[#A6834B]/40 bg-[#141313] text-[10px] font-display uppercase text-[#C9A66B] cursor-pointer"
                    >
                      Peta Default Katalog
                    </button>
                    <label className="px-2.5 py-1 rounded-sm border border-[#A6834B]/30 bg-[#141313] text-[10px] font-display uppercase cursor-pointer">
                      {mapUploading ? 'Mengunggah...' : 'Unggah Peta'}
                      <input type="file" accept="image/*" onChange={handleMapUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="p-3 rounded-sm border border-[#A6834B]/25 bg-[#181514] space-y-2">
                  <div className="font-display text-[11px] uppercase tracking-wider text-[#C9A66B] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Ruleset Sandbox
                  </div>
                  <select
                    value={campaign.ruleset.id}
                    onChange={(e) =>
                      onSend('astra:ruleset_update', {
                        presetId: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/30 text-[11px] text-[#FFFDF7]"
                  >
                    {catalog.rulesets.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.actionPointsPerTurn} AP • {r.startingPointBudget} Pts)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 rounded-sm border border-[#A6834B]/25 bg-[#181514] space-y-2">
                  <div className="font-display text-[11px] uppercase tracking-wider text-[#C9A66B] flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Terbitkan Quest
                  </div>
                  <input
                    type="text"
                    value={newQuestTitle}
                    onChange={(e) => setNewQuestTitle(e.target.value)}
                    placeholder="Judul Quest..."
                    className="w-full px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/30 text-[11px] text-[#FFFDF7]"
                  />
                  <textarea
                    rows={2}
                    value={newQuestDesc}
                    onChange={(e) => setNewQuestDesc(e.target.value)}
                    placeholder="Deskripsi misi..."
                    className="w-full px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/30 font-quill text-sm text-[#FFFDF7]"
                  />
                  <button
                    type="button"
                    disabled={!newQuestTitle.trim()}
                    onClick={() => {
                      onSend('astra:quest_upsert', {
                        title: newQuestTitle.trim(),
                        description: newQuestDesc.trim(),
                        status: 'active',
                      });
                      setNewQuestTitle('');
                      setNewQuestDesc('');
                    }}
                    className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider disabled:opacity-45 cursor-pointer"
                  >
                    Terbitkan Quest
                  </button>
                </div>

                <div className="p-3 rounded-sm border border-[#A6834B]/35 bg-[#181514] space-y-2">
                  <div className="font-display text-[10px] uppercase tracking-wider text-[#C9A66B]">
                    Catatan Rahasia GM (Hanya GM)
                  </div>
                  <textarea
                    rows={3}
                    value={gmNotesDraft}
                    onChange={(e) => setGmNotesDraft(e.target.value)}
                    placeholder="Plot tersembunyi, jebakan, dan rahasia dunia..."
                    className="w-full px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/30 font-quill text-sm text-[#FFFDF7]"
                  />
                  <button
                    type="button"
                    onClick={() => onSend('astra:gm_notes_update', { notes: gmNotesDraft })}
                    className="w-full py-1.5 rounded-sm border border-[#A6834B]/40 bg-[#141313] hover:border-[#C9A66B] font-display text-[10px] uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                  >
                    Simpan Catatan Rahasia
                  </button>
                </div>

                <div className="p-3 rounded-sm border border-[#A6834B]/25 bg-[#181514] space-y-2">
                  <div className="font-display text-[10px] uppercase tracking-wider text-[#C9A66B]">
                    Arsip Checkpoint Sesi
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={checkpointLabel}
                      onChange={(e) => setCheckpointLabel(e.target.value)}
                      placeholder="Label arsip..."
                      className="flex-1 px-2 py-1 rounded-sm bg-[#141313] border border-[#A6834B]/30 text-[11px] text-[#FFFDF7]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSend('astra:checkpoint_save', { label: checkpointLabel });
                        setCheckpointLabel('');
                      }}
                      className="wax-seal-btn px-2.5 py-1 font-display text-[10px] uppercase cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                  {(campaign.checkpoints ?? []).map((cp) => (
                    <div
                      key={cp.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-sm border border-[#A6834B]/20 bg-[#141313] text-[10px]"
                    >
                      <span className="font-quill text-sm">{cp.label}</span>
                      <button
                        type="button"
                        onClick={() => onSend('astra:checkpoint_restore', { checkpointId: cp.id })}
                        className="px-2 py-0.5 rounded-sm border border-[#C9A66B]/50 bg-[#7E2422]/40 font-display text-[9px] uppercase text-[#FFFDF7] cursor-pointer"
                      >
                        Pulihkan
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
        )}
      </div>
      )}

      {wizardOpen && (
        <AstraCharacterWizard
          ruleset={campaign.ruleset}
          catalog={catalog}
          onUploadPortrait={handleUploadPortrait}
          onClose={() => setWizardOpen(false)}
          onSubmit={(draft: AstraCharacterDraft) => {
            onSend('astra:create_character', draft as unknown as Record<string, unknown>);
            setWizardOpen(false);
          }}
        />
      )}

      {deckBuilderOpen && activeCheckChar && (
        <AstraDeckBuilderModal
          character={activeCheckChar}
          catalog={catalog}
          onClose={() => setDeckBuilderOpen(false)}
          onSaveDeck={(characterId, battleDeckIds) =>
            onSend('astra:update_character_deck', { characterId, battleDeckIds })
          }
        />
      )}
    </div>
  );
}
