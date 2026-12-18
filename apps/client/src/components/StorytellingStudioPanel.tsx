import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Copy,
  Eye,
  Image as ImageIcon,
  Music,
  Play,
  Plus,
  RotateCcw,
  Save,
  Smile,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';
import { VnSpriteLivePreview } from './VnSpriteLivePreview';
import {
  CAMPAIGN_EXPRESSION_PRESETS,
  type BotDifficulty,
  type CampaignChapter,
  type CampaignCharacter,
  type CampaignConfig,
  type CampaignDialogueLine,
  type CampaignDialogueMode,
  type CampaignLineTransition,
  type CampaignSpeakerAccent,
  type CampaignSpeakerPosition,
  type CampaignStageBehavior,
  type FactionDefinition,
} from '@aetherboard/shared';

interface StorytellingStudioPanelProps {
  config: CampaignConfig;
  factions: FactionDefinition[];
  onChange: (next: CampaignConfig) => void;
  uploadArt: (file: File) => Promise<string | null>;
  uploadAudio: (file: File) => Promise<string | null>;
  onSave: (next: CampaignConfig) => Promise<void>;
  onReset: () => Promise<void>;
}

function makeBlankLine(idx: number): CampaignDialogueLine {
  return {
    id: `line_${Date.now()}_${idx}`,
    characterId: 'char_exy',
    speaker: 'Exy',
    role: 'Asisten & Pemanggil Unit',
    position: 'right',
    accent: 'exy',
    mode: 'standard',
    stageBehavior: 'auto',
    text: 'Dialog baru...',
  };
}

function makeBlankChapter(nextNum: number, defaultFactionId: string): CampaignChapter {
  return {
    id: `ch_${nextNum}_${Date.now()}`,
    number: nextNum,
    title: `Babak ${nextNum} — Pertempuran Baru`,
    region: 'Benua Vilia',
    subtitle: 'Deskripsi singkat misi babak ini.',
    enemyName: 'Komandan Lawan',
    enemyTitle: 'Lawan Babak',
    difficultyLabel: `Babak ${nextNum}`,
    botName: `Bot Babak ${nextNum}`,
    botFactionId: defaultFactionId,
    botDifficulty: 'tactical',
    preBattleDialogue: [
      {
        id: `pre_${Date.now()}_1`,
        speaker: 'Exy',
        role: 'Asisten & Pemanggil Unit',
        position: 'right',
        accent: 'exy',
        text: 'Pasukan musuh sudah terlihat di depan mata, Orchestrator!',
      },
    ],
    postBattleDialogue: [
      {
        id: `post_${Date.now()}_1`,
        speaker: 'Orchestrator',
        role: 'Pemilik Kontrak — Rondon',
        position: 'left',
        accent: 'orchestrator',
        text: 'Pertempuran ini selesai. Mari lanjutkan langkah kita.',
      },
    ],
    rewardCard: {
      id: `camp_reward_${nextNum}_${Date.now()}`,
      name: `Sekutu Kontrak #${nextNum}`,
      title: 'Kartu Karakter Baru',
      element: 'Kosmik',
      power: 280,
      skillSummary: 'Deploy: Memperkuat barisan sekutu.',
      lore: 'Sekutu baru yang bergabung bersama Orchestrator dan Exy.',
    },
  };
}

export function StorytellingStudioPanel({
  config,
  factions,
  onChange,
  uploadArt,
  uploadAudio,
  onSave,
  onReset,
}: StorytellingStudioPanelProps) {
  const [section, setSection] = useState<'characters' | 'global' | 'chapter'>('characters');
  const [chapterIdx, setChapterIdx] = useState(0);
  const [dialogueScope, setDialogueScope] = useState<'pre' | 'post'>('pre');
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<string>(
    () => config.characters?.[0]?.id ?? ''
  );
  const [previewLineIdx, setPreviewLineIdx] = useState(0);
  const [expandedExprCharId, setExpandedExprCharId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const characters = config.characters ?? [];
  const selectedCharacter =
    characters.find((c) => c.id === selectedCharId) ?? characters[0];

  const safeChapterIdx = Math.min(chapterIdx, Math.max(0, config.chapters.length - 1));
  const chapter = config.chapters[safeChapterIdx];

  const updateCharacterById = (charId: string, patch: Partial<CampaignCharacter>) => {
    const updatedList = characters.map((item) =>
      item.id === charId ? { ...item, ...patch } : item
    );
    const nextCfg: CampaignConfig = { ...config, characters: updatedList };
    if (charId === 'char_orchestrator') {
      if (patch.name !== undefined) nextCfg.orchestratorName = patch.name;
      if (patch.defaultSpriteUrl !== undefined)
        nextCfg.orchestratorSpriteUrl = patch.defaultSpriteUrl;
    } else if (charId === 'char_exy') {
      if (patch.name !== undefined) nextCfg.exyName = patch.name;
      if (patch.defaultSpriteUrl !== undefined)
        nextCfg.exySpriteUrl = patch.defaultSpriteUrl;
    }
    onChange(nextCfg);
  };

  const togglePreviewAudio = (url?: string) => {
    if (!url) return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (playingUrl === url) {
      setPlayingUrl(null);
      return;
    }
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    setPlayingUrl(url);
    audio.onended = () => setPlayingUrl(null);
    audio.onerror = () => setPlayingUrl(null);
    void audio.play().catch(() => setPlayingUrl(null));
  };

  const updateChapter = (updater: (ch: CampaignChapter) => CampaignChapter) => {
    const nextChapters = config.chapters.map((c, idx) =>
      idx === safeChapterIdx ? updater(c) : c
    );
    onChange({ ...config, chapters: nextChapters });
  };

  const renderDialogueEditor = (
    lines: CampaignDialogueLine[],
    onChangeLines: (next: CampaignDialogueLine[]) => void,
    fallbackBgUrl?: string,
    activeChapter?: CampaignChapter | null
  ) => {
    const safePreviewIdx = Math.min(previewLineIdx, Math.max(0, lines.length - 1));
    return (
    <div className="space-y-3">
      <VnSpriteLivePreview
        mode="scene"
        config={config}
        lines={lines}
        lineIdx={safePreviewIdx}
        onSelectLineIdx={setPreviewLineIdx}
        fallbackBgUrl={fallbackBgUrl}
        chapter={activeChapter}
        onUpdateLine={(idx, patch) =>
          onChangeLines(lines.map((l, li) => (li === idx ? { ...l, ...patch } : l)))
        }
        onUpdateCharacter={updateCharacterById}
      />

      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#FDE68A]">
          Baris Dialog ({lines.length})
        </span>
        <button
          type="button"
          onClick={() => {
            onChangeLines([...lines, makeBlankLine(lines.length + 1)]);
            setPreviewLineIdx(lines.length);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-[#A6834B] bg-[#1F1A17] hover:bg-[#2C231D] px-2.5 py-1 text-[11px] font-semibold text-[#FDE68A] cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          Tambah Baris
        </button>
      </div>

      <div className="max-h-[55vh] lg:max-h-[calc(100vh-27rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-3">
      {lines.map((line, i) => {
        const updateLine = (patch: Partial<CampaignDialogueLine>) => {
          onChangeLines(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
        };
        const moveLine = (dir: -1 | 1) => {
          const target = i + dir;
          if (target < 0 || target >= lines.length) return;
          const next = [...lines];
          const [item] = next.splice(i, 1);
          next.splice(target, 0, item);
          onChangeLines(next);
        };
        const selectCharacterValue =
          line.accent === 'narrator' && !line.characterId
            ? '__narrator__'
            : line.characterId && characters.some((c) => c.id === line.characterId)
              ? line.characterId
              : '__custom__';
        const isPreviewed = safePreviewIdx === i;

        return (
          <div
            key={`${line.id}_${i}`}
            className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
              isPreviewed
                ? 'border-[#D4A351] bg-[#1C1718]'
                : 'border-[#3C3C3C] bg-[#171415]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold text-[#D4A351]">
                  Baris #{i + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewLineIdx(i)}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    isPreviewed
                      ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                      : 'bg-[#110F10] border-[#3C3C3C] text-[#E5C07B] hover:border-[#A6834B]'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  {isPreviewed ? 'Sedang Di-Preview' : 'Live Preview'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => moveLine(-1)}
                  className="rounded border border-[#3C3C3C] disabled:opacity-35 p-1 text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer"
                  title="Naikkan baris"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={i === lines.length - 1}
                  onClick={() => moveLine(1)}
                  className="rounded border border-[#3C3C3C] disabled:opacity-35 p-1 text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer"
                  title="Turunkan baris"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const copy: CampaignDialogueLine = {
                      ...line,
                      id: `line_${Date.now()}_${lines.length + 1}`,
                    };
                    const next = [...lines];
                    next.splice(i + 1, 0, copy);
                    onChangeLines(next);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] px-1.5 py-0.5 text-[10px] text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer"
                  title="Duplikat baris"
                >
                  <Copy className="w-3 h-3" /> Duplikat
                </button>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onChangeLines(lines.filter((_, idx) => idx !== i))}
                    className="inline-flex items-center gap-1 text-[10px] text-[#FCA5A5] hover:underline cursor-pointer ml-1"
                  >
                    <Trash2 className="w-3 h-3" /> Hapus
                  </button>
                )}
              </div>
            </div>

            {/* Row 1: Character Preset + Mode + Stage Behavior + Transition */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[#E5C07B]">Pilih Karakter</span>
                <select
                  value={selectCharacterValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__narrator__') {
                      updateLine({
                        characterId: undefined,
                        speaker: 'Narator',
                        role: 'Kronik Benua Vilia',
                        accent: 'narrator',
                        position: 'narrator',
                      });
                    } else if (val === '__custom__') {
                      updateLine({ characterId: undefined });
                    } else {
                      const picked = characters.find((c) => c.id === val);
                      if (picked) {
                        updateLine({
                          characterId: picked.id,
                          speaker: picked.name,
                          role: picked.role,
                          accent: picked.accent,
                          position: picked.isProtagonist ? 'left' : 'right',
                          mode: line.mode === 'narration_black' ? 'standard' : line.mode ?? 'standard',
                        });
                      }
                    }
                  }}
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="__narrator__">Narator (Tanpa Karakter)</option>
                  {characters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name} {ch.isProtagonist ? '(MC • Kiri)' : ''}
                    </option>
                  ))}
                  <option value="__custom__">Kustom (Tulis Manual)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-[#93C5FD]">Mode Adegan</span>
                <select
                  value={line.mode ?? 'standard'}
                  onChange={(e) =>
                    updateLine({ mode: e.target.value as CampaignDialogueMode })
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="standard">Dialog Normal (Kotak Bawah)</option>
                  <option value="narration_black">Narator Layar Hitam (Teks Tengah)</option>
                  <option value="cg_focus">Fokus Latar / Tanpa Sprite</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-[#C4B5FD]">Tata Panggung Sprite</span>
                <select
                  value={line.stageBehavior ?? 'auto'}
                  onChange={(e) =>
                    updateLine({ stageBehavior: e.target.value as CampaignStageBehavior })
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="auto">Otomatis Geser (1 Tengah → 2 Kiri/Kanan, MC Kiri)</option>
                  <option value="fixed">Posisi Tetap (Sesuai Kolom Posisi)</option>
                  <option value="clear">Kosongkan Panggung Sebelum Baris Ini</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-[#86EFAC]">Transisi Layar</span>
                <select
                  value={line.transition ?? 'none'}
                  onChange={(e) =>
                    updateLine({ transition: e.target.value as CampaignLineTransition })
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="none">Halus / Standar</option>
                  <option value="fade_black">Fade Black (Gelap Penuh)</option>
                  <option value="dissolve">Dissolve Teks</option>
                  <option value="flash">Kilatan Kejutan (Flash)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/70">Nama Pembicara</span>
                <input
                  value={line.speaker}
                  onChange={(e) => updateLine({ speaker: e.target.value })}
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/70">Peran / Gelar</span>
                <input
                  value={line.role}
                  onChange={(e) => updateLine({ role: e.target.value })}
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#FDE68A]">Ekspresi Sprite</span>
                {(() => {
                  const matchedChar =
                    (line.characterId
                      ? characters.find((c) => c.id === line.characterId)
                      : undefined) ??
                    characters.find(
                      (c) => c.name.toLowerCase() === line.speaker.toLowerCase()
                    );
                  const exprMap = matchedChar?.expressions ?? {};
                  return (
                    <select
                      value={line.expression ?? ''}
                      onChange={(e) =>
                        updateLine({ expression: e.target.value || undefined })
                      }
                      className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                    >
                      <option value="">Netral (Bawaan)</option>
                      {CAMPAIGN_EXPRESSION_PRESETS.filter((p) => p.key !== 'neutral').map(
                        (p) => (
                          <option key={p.key} value={p.key}>
                            {p.label} {exprMap[p.key] ? '✓' : ''}
                          </option>
                        )
                      )}
                    </select>
                  );
                })()}
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/70">Posisi (Mode Tetap)</span>
                <select
                  value={line.position}
                  onChange={(e) =>
                    updateLine({ position: e.target.value as CampaignSpeakerPosition })
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="left">Kiri (MC)</option>
                  <option value="right">Kanan</option>
                  <option value="center">Tengah</option>
                  <option value="narrator">Narator</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/70">Aksen Warna</span>
                <select
                  value={line.accent}
                  onChange={(e) =>
                    updateLine({ accent: e.target.value as CampaignSpeakerAccent })
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="orchestrator">Emas (Orchestrator)</option>
                  <option value="exy">Biru (Exy)</option>
                  <option value="enemy">Merah (Lawan)</option>
                  <option value="narrator">Netral (Narator)</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] text-[#D9D9D9]/70">Teks Dialog</span>
              <textarea
                rows={2}
                value={line.text}
                onChange={(e) => updateLine({ text: e.target.value })}
                className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {/* Custom Voice Upload per dialogue */}
              <div className="flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <input
                  value={line.voiceUrl ?? ''}
                  placeholder="URL Voice Line..."
                  onChange={(e) => updateLine({ voiceUrl: e.target.value || undefined })}
                  className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#131F26] hover:bg-[#1B2D38] px-2 py-1 text-[10px] font-semibold text-[#BAE6FD] cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" /> Voice
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadAudio(f);
                      if (url) updateLine({ voiceUrl: url });
                    }}
                  />
                </label>
                {line.voiceUrl && (
                  <button
                    type="button"
                    onClick={() => togglePreviewAudio(line.voiceUrl)}
                    className="rounded border border-[#3C3C3C] bg-[#1B1818] p-1 text-[#FDE68A] cursor-pointer"
                    title="Putar / Hentikan Voice"
                  >
                    {playingUrl === line.voiceUrl ? (
                      <Square className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>

              {/* Optional Sprite override per dialogue */}
              <div className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#D4A351] shrink-0" />
                <input
                  value={line.spriteUrl ?? ''}
                  placeholder="Sprite Ekspresi (opsional)..."
                  onChange={(e) => updateLine({ spriteUrl: e.target.value || undefined })}
                  className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#A6834B]/60 bg-[#1F1A16] hover:bg-[#2B231C] px-2 py-1 text-[10px] font-semibold text-[#FDE68A] cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" /> Sprite
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadArt(f);
                      if (url) updateLine({ spriteUrl: url });
                    }}
                  />
                </label>
              </div>

              {/* Optional Scene Background override per dialogue */}
              <div className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#C084FC] shrink-0" />
                <input
                  value={line.bgUrl ?? ''}
                  placeholder="Latar Baris Ini (opsional)..."
                  onChange={(e) => updateLine({ bgUrl: e.target.value || undefined })}
                  className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#C084FC]/60 bg-[#1F162B] hover:bg-[#2B1D3D] px-2 py-1 text-[10px] font-semibold text-[#E9D5FF] cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" /> Latar
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadArt(f);
                      if (url) updateLine({ bgUrl: url });
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
  };

  return (
    <section className="bg-[#141313] border border-[#551414] rounded-xl p-4 sm:p-5 space-y-5 text-xs">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
        <div>
          <h2 className="font-gothic text-2xl text-[#FFFDF7] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#C084FC]" />
            Storytelling &amp; Campaign Studio (Visual Novel)
          </h2>
          <p className="text-[11px] text-[#D9D9D9]/75">
            Atur sprite Orchestrator &amp; Exy, dialog visual novel per baris, voice line, BGM, serta faksi &amp; kesulitan Bot tiap chapter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onReset()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3C3C3C] hover:border-[#7E2422] bg-[#181515] px-3 py-1.5 text-xs text-[#D9D9D9] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Bawaan
          </button>
          <button
            type="button"
            onClick={() => void onSave(config)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] border border-[#D4A351] px-4 py-1.5 text-xs font-bold text-[#FFFDF7] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Simpan Campaign
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setSection('characters');
            setPreviewLineIdx(0);
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            section === 'characters'
              ? 'bg-[#2E1065] border-[#C084FC] text-[#FFFDF7]'
              : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          1. Karakter Dialog ({characters.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('global');
            setPreviewLineIdx(0);
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            section === 'global'
              ? 'bg-[#2E1065] border-[#C084FC] text-[#FFFDF7]'
              : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]'
          }`}
        >
          2. Prolog &amp; Pengaturan Utama
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('chapter');
            setPreviewLineIdx(0);
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            section === 'chapter'
              ? 'bg-[#2E1065] border-[#C084FC] text-[#FFFDF7]'
              : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]'
          }`}
        >
          3. Editor Chapter, Dialog &amp; Duel Bot ({config.chapters.length})
        </button>
      </div>

      <div className="lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-4">
      {section === 'characters' ? (
        <div className="space-y-3">
          {selectedCharacter && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-[#D9D9D9]/70 mr-1">
                  Pilih Karakter Preview:
                </span>
                {characters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedCharId(ch.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                      selectedCharacter.id === ch.id
                        ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                        : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]/80 hover:border-[#A6834B]'
                    }`}
                  >
                    {ch.name}
                  </button>
                ))}
              </div>
              <VnSpriteLivePreview
                mode="character"
                config={config}
                character={selectedCharacter}
                onSelectCharacter={(id) => setSelectedCharId(id)}
                onUpdateCharacter={(patch) =>
                  updateCharacterById(selectedCharacter.id, patch)
                }
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#D9D9D9]/75">
              Tambahkan karakter apa pun untuk dipakai di dialog Visual Novel. Karakter bertanda <strong>MC</strong> otomatis berada di sisi kiri saat adegan 2 karakter.
            </p>
            <button
              type="button"
              onClick={() => {
                const newChar: CampaignCharacter = {
                  id: `char_${Date.now()}`,
                  name: `Karakter Baru #${characters.length + 1}`,
                  role: 'Sekutu / NPC Benua Vilia',
                  accent: 'exy',
                  isProtagonist: false,
                  nameColor: '#FDE68A',
                };
                onChange({ ...config, characters: [...characters, newChar] });
                setSelectedCharId(newChar.id);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#A6834B] bg-[#1F1A17] hover:bg-[#2C231D] px-3 py-1.5 text-xs font-semibold text-[#FDE68A] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Karakter
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {characters.map((ch, idx) => {
              const updateChar = (patch: Partial<CampaignCharacter>) =>
                updateCharacterById(ch.id, patch);
              const isSelectedChar = selectedCharacter?.id === ch.id;
              const hasCustomTransform =
                ch.spriteScale !== undefined ||
                ch.spriteOffsetX !== undefined ||
                ch.spriteOffsetY !== undefined ||
                ch.spriteFlipX;

              return (
                <div
                  key={ch.id}
                  className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
                    isSelectedChar
                      ? 'border-[#D4A351] bg-[#1D1819]'
                      : 'border-[#3C3C3C] bg-[#171415]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#FDE68A]">
                      {ch.name} {ch.isProtagonist ? '• MC (Kiri)' : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCharId(ch.id)}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                          isSelectedChar
                            ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                            : 'bg-[#110F10] border-[#3C3C3C] text-[#E5C07B] hover:border-[#A6834B]'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        {isSelectedChar ? 'Aktif di Preview' : 'Atur di Live Preview'}
                      </button>
                      {characters.length > 1 && ch.id !== 'char_orchestrator' && (
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...config,
                              characters: characters.filter((_, i) => i !== idx),
                            })
                          }
                          className="inline-flex items-center gap-1 text-[10px] text-[#FCA5A5] hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus
                        </button>
                      )}
                    </div>
                  </div>
                  {hasCustomTransform && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#D9D9D9]/80">
                      <span className="rounded bg-[#110F10] border border-[#3C3C3C] px-1.5 py-0.5">
                        Ukuran: {Math.round((ch.spriteScale ?? 1) * 100)}%
                      </span>
                      <span className="rounded bg-[#110F10] border border-[#3C3C3C] px-1.5 py-0.5">
                        X: {ch.spriteOffsetX ?? 0}%
                      </span>
                      <span className="rounded bg-[#110F10] border border-[#3C3C3C] px-1.5 py-0.5">
                        Y: {ch.spriteOffsetY ?? 0}%
                      </span>
                      {ch.spriteFlipX && (
                        <span className="rounded bg-[#1E293B] border border-[#38BDF8]/50 px-1.5 py-0.5 text-[#BAE6FD]">
                          Flip
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#D9D9D9]/70">Nama</span>
                      <input
                        value={ch.name}
                        onChange={(e) => updateChar({ name: e.target.value })}
                        className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#D9D9D9]/70">Peran / Gelar</span>
                      <input
                        value={ch.role}
                        onChange={(e) => updateChar({ role: e.target.value })}
                        className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-center">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#D9D9D9]/70">Aksen</span>
                      <select
                        value={ch.accent}
                        onChange={(e) =>
                          updateChar({ accent: e.target.value as CampaignSpeakerAccent })
                        }
                        className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                      >
                        <option value="orchestrator">Emas</option>
                        <option value="exy">Biru</option>
                        <option value="enemy">Merah</option>
                        <option value="narrator">Netral</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#D9D9D9]/70">Warna Nama</span>
                      <input
                        type="color"
                        value={ch.nameColor ?? '#FDE68A'}
                        onChange={(e) => updateChar({ nameColor: e.target.value })}
                        className="h-7 w-full rounded border border-[#3C3C3C] bg-[#110F10] cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(ch.isProtagonist)}
                        onChange={(e) => updateChar({ isProtagonist: e.target.checked })}
                      />
                      <span className="text-[11px] text-[#E5C07B]">MC (Kiri)</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      value={ch.defaultSpriteUrl ?? ''}
                      onChange={(e) =>
                        updateChar({ defaultSpriteUrl: e.target.value || undefined })
                      }
                      placeholder="URL Sprite Bawaan (Netral)..."
                      className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px]"
                    />
                    <label className="inline-flex items-center gap-1 rounded border border-[#A6834B] bg-[#221A14] px-2.5 py-1 text-[11px] text-[#FDE68A] cursor-pointer shrink-0">
                      <Upload className="w-3 h-3" /> Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          const url = await uploadArt(f);
                          if (url) updateChar({ defaultSpriteUrl: url });
                        }}
                      />
                    </label>
                  </div>

                  {/* Character Expression Presets */}
                  <div className="pt-1 border-t border-[#2A2526]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedExprCharId((prev) => (prev === ch.id ? null : ch.id))
                      }
                      className="w-full flex items-center justify-between text-[11px] font-semibold text-[#C4B5FD] hover:text-[#E9D5FF] cursor-pointer py-0.5"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Smile className="w-3.5 h-3.5" />
                        Ekspresi Sprite ({Object.keys(ch.expressions ?? {}).length} terisi)
                      </span>
                      <span className="text-[10px] text-[#D9D9D9]/60">
                        {expandedExprCharId === ch.id ? 'Tutup ▲' : 'Atur ▼'}
                      </span>
                    </button>

                    {expandedExprCharId === ch.id && (
                      <div className="mt-2 space-y-1.5 rounded-md bg-[#121011] border border-[#2D282A] p-2">
                        {CAMPAIGN_EXPRESSION_PRESETS.filter((p) => p.key !== 'neutral').map(
                          (preset) => {
                            const exprUrl = ch.expressions?.[preset.key] ?? '';
                            const setExpr = (val: string) => {
                              const nextMap = { ...(ch.expressions ?? {}) };
                              if (val.trim()) nextMap[preset.key] = val.trim();
                              else delete nextMap[preset.key];
                              updateChar({
                                expressions:
                                  Object.keys(nextMap).length > 0 ? nextMap : undefined,
                              });
                            };
                            return (
                              <div
                                key={preset.key}
                                className="flex items-center gap-1.5 text-[10px]"
                              >
                                <span className="w-20 shrink-0 font-semibold text-[#FDE68A]/90 truncate">
                                  {preset.label}
                                </span>
                                <input
                                  value={exprUrl}
                                  onChange={(e) => setExpr(e.target.value)}
                                  placeholder={`URL sprite ${preset.label.toLowerCase()}...`}
                                  className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#181515] px-1.5 py-0.5 text-[10px] text-[#FFFDF7]"
                                />
                                <label className="inline-flex items-center gap-0.5 rounded border border-[#A6834B]/60 bg-[#221A14] px-1.5 py-0.5 text-[10px] text-[#FDE68A] cursor-pointer shrink-0">
                                  <Upload className="w-2.5 h-2.5" />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (!f) return;
                                      const url = await uploadArt(f);
                                      if (url) setExpr(url);
                                    }}
                                  />
                                </label>
                                {exprUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setExpr('')}
                                    className="rounded border border-[#551414] px-1 py-0.5 text-[#FCA5A5] cursor-pointer"
                                    title="Hapus ekspresi"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : section === 'global' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-[#D9D9D9]/80">Judul Campaign</span>
              <input
                value={config.title}
                onChange={(e) => onChange({ ...config, title: e.target.value })}
                className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#D9D9D9]/80">Faksi Default Orchestrator (Masuk Duel Otomatis)</span>
              <select
                value={config.orchestratorFactionId}
                onChange={(e) =>
                  onChange({ ...config, orchestratorFactionId: e.target.value })
                }
                className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
              >
                {factions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.authorName} ({f.cards.length} kartu)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Orchestrator Sprite */}
            <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-2">
              <div className="font-semibold text-[#FDE68A]">
                Protagonis Kiri (Orchestrator)
              </div>
              <input
                value={config.orchestratorName}
                onChange={(e) =>
                  onChange({ ...config, orchestratorName: e.target.value })
                }
                placeholder="Nama Orchestrator"
                className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1 text-xs text-[#FFFDF7]"
              />
              <div className="flex items-center gap-2">
                <input
                  value={config.orchestratorSpriteUrl ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      orchestratorSpriteUrl: e.target.value || undefined,
                    })
                  }
                  placeholder="URL Sprite Orchestrator (Kiri)"
                  className="flex-1 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#A6834B] bg-[#221A14] px-2.5 py-1 text-[11px] font-semibold text-[#FDE68A] cursor-pointer">
                  <Upload className="w-3 h-3" /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadArt(f);
                      if (url) onChange({ ...config, orchestratorSpriteUrl: url });
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Exy Sprite */}
            <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-2">
              <div className="font-semibold text-[#BAE6FD]">
                Asisten Kanan (Exy — Pemanggil Unit)
              </div>
              <input
                value={config.exyName}
                onChange={(e) => onChange({ ...config, exyName: e.target.value })}
                placeholder="Nama Exy"
                className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1 text-xs text-[#FFFDF7]"
              />
              <div className="flex items-center gap-2">
                <input
                  value={config.exySpriteUrl ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      exySpriteUrl: e.target.value || undefined,
                    })
                  }
                  placeholder="URL Sprite Exy (Kanan)"
                  className="flex-1 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#38BDF8] bg-[#131E26] px-2.5 py-1 text-[11px] font-semibold text-[#BAE6FD] cursor-pointer">
                  <Upload className="w-3 h-3" /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadArt(f);
                      if (url) onChange({ ...config, exySpriteUrl: url });
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Prolog BG & BGM */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#FDE68A] flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5" /> Background Prolog (Black Gate)
              </span>
              <div className="flex items-center gap-2">
                <input
                  value={config.prologueBgUrl ?? ''}
                  onChange={(e) =>
                    onChange({ ...config, prologueBgUrl: e.target.value || undefined })
                  }
                  placeholder="URL Background Prolog"
                  className="flex-1 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#A6834B] bg-[#221A14] px-2.5 py-1 text-[11px] text-[#FDE68A] cursor-pointer">
                  <Upload className="w-3 h-3" /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadArt(f);
                      if (url) onChange({ ...config, prologueBgUrl: url });
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#BAE6FD] flex items-center gap-1">
                <Music className="w-3.5 h-3.5" /> BGM Prolog
              </span>
              <div className="flex items-center gap-2">
                <input
                  value={config.prologueBgmUrl ?? ''}
                  onChange={(e) =>
                    onChange({ ...config, prologueBgmUrl: e.target.value || undefined })
                  }
                  placeholder="URL BGM Prolog"
                  className="flex-1 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                />
                <label className="inline-flex items-center gap-1 rounded border border-[#38BDF8] bg-[#131E26] px-2.5 py-1 text-[11px] text-[#BAE6FD] cursor-pointer">
                  <Upload className="w-3 h-3" /> Audio
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const url = await uploadAudio(f);
                      if (url) onChange({ ...config, prologueBgmUrl: url });
                    }}
                  />
                </label>
                {config.prologueBgmUrl && (
                  <button
                    type="button"
                    onClick={() => togglePreviewAudio(config.prologueBgmUrl)}
                    className="rounded border border-[#3C3C3C] bg-[#1B1818] p-1 text-[#BAE6FD] cursor-pointer"
                  >
                    {playingUrl === config.prologueBgmUrl ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {renderDialogueEditor(
            config.prologue,
            (nextPrologue) => onChange({ ...config, prologue: nextPrologue }),
            config.prologueBgUrl,
            null
          )}
        </div>
      ) : chapter ? (
          <div className="space-y-4">
            {/* Chapter selector bar */}
            <div className="flex flex-wrap items-center gap-2">
              {config.chapters.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setChapterIdx(idx);
                    setPreviewLineIdx(0);
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    idx === safeChapterIdx
                      ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                      : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]'
                  }`}
                >
                  Ch.{ch.number}: {ch.title}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const nextNum = config.chapters.length + 1;
                  const newCh = makeBlankChapter(nextNum, config.orchestratorFactionId);
                  onChange({ ...config, chapters: [...config.chapters, newCh] });
                  setChapterIdx(config.chapters.length);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-[#A6834B] text-[#FDE68A] hover:bg-[#1F1A16] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Chapter
              </button>
              {config.chapters.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onChange({
                      ...config,
                      chapters: config.chapters
                        .filter((_, idx) => idx !== safeChapterIdx)
                        .map((c, idx) => ({ ...c, number: idx + 1 })),
                    });
                    setChapterIdx(0);
                  }}
                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#7E2422]/70 text-[#FCA5A5] hover:bg-[#2A1414] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus Chapter
                </button>
              )}
            </div>

            {/* Metadata + Duel Bot Setup */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3">
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/75">Judul Chapter</span>
                <input
                  value={chapter.title}
                  onChange={(e) => updateChapter((c) => ({ ...c, title: e.target.value }))}
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/75">Wilayah (Benua Vilia)</span>
                <input
                  value={chapter.region}
                  onChange={(e) => updateChapter((c) => ({ ...c, region: e.target.value }))}
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#D9D9D9]/75">Label Babak</span>
                <input
                  value={chapter.difficultyLabel}
                  onChange={(e) =>
                    updateChapter((c) => ({ ...c, difficultyLabel: e.target.value }))
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                />
              </label>

              {/* Duel Bot Setup */}
              <label className="space-y-1">
                <span className="text-[10px] text-[#FDE68A]">Faksi Orchestrator (Babak Ini)</span>
                <select
                  value={chapter.orchestratorFactionId ?? ''}
                  onChange={(e) =>
                    updateChapter((c) => ({
                      ...c,
                      orchestratorFactionId: e.target.value || undefined,
                    }))
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="">Ikuti Default Orchestrator</option>
                  {factions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.authorName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#FCA5A5]">Faksi Bot Lawan</span>
                <select
                  value={chapter.botFactionId ?? ''}
                  onChange={(e) =>
                    updateChapter((c) => ({
                      ...c,
                      botFactionId: e.target.value || undefined,
                    }))
                  }
                  className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                >
                  <option value="">Otomatis</option>
                  {factions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.authorName} ({f.cards.length} kartu)
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#FCA5A5]">Nama Bot Duel</span>
                  <input
                    value={chapter.botName ?? chapter.enemyName}
                    onChange={(e) =>
                      updateChapter((c) => ({ ...c, botName: e.target.value }))
                    }
                    className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#FCA5A5]">AI Bot</span>
                  <select
                    value={chapter.botDifficulty ?? 'tactical'}
                    onChange={(e) =>
                      updateChapter((c) => ({
                        ...c,
                        botDifficulty: e.target.value as BotDifficulty,
                      }))
                    }
                    className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                  >
                    <option value="casual">Casual (Santai)</option>
                    <option value="tactical">Tactical (Tantangan)</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Chapter Visuals & BGM */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3">
              <div className="space-y-1">
                <span className="text-[10px] text-[#FDE68A]">Background Babak</span>
                <div className="flex items-center gap-1.5">
                  <input
                    value={chapter.bgUrl ?? ''}
                    onChange={(e) =>
                      updateChapter((c) => ({ ...c, bgUrl: e.target.value || undefined }))
                    }
                    placeholder="URL Background"
                    className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px]"
                  />
                  <label className="rounded border border-[#A6834B] bg-[#221A14] px-2 py-1 text-[10px] text-[#FDE68A] cursor-pointer">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadArt(f);
                        if (url) updateChapter((c) => ({ ...c, bgUrl: url }));
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-[#FCA5A5]">Sprite Musuh Babak (Kanan)</span>
                <div className="flex items-center gap-1.5">
                  <input
                    value={chapter.enemySpriteUrl ?? ''}
                    onChange={(e) =>
                      updateChapter((c) => ({
                        ...c,
                        enemySpriteUrl: e.target.value || undefined,
                      }))
                    }
                    placeholder="URL Sprite Lawan"
                    className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px]"
                  />
                  <label className="rounded border border-[#FCA5A5]/60 bg-[#2B1416] px-2 py-1 text-[10px] text-[#FECACA] cursor-pointer">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadArt(f);
                        if (url) updateChapter((c) => ({ ...c, enemySpriteUrl: url }));
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-[#BAE6FD]">BGM Khusus Babak</span>
                <div className="flex items-center gap-1.5">
                  <input
                    value={chapter.bgmUrl ?? ''}
                    onChange={(e) =>
                      updateChapter((c) => ({ ...c, bgmUrl: e.target.value || undefined }))
                    }
                    placeholder="URL BGM Chapter"
                    className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px]"
                  />
                  <label className="rounded border border-[#38BDF8] bg-[#131E26] px-2 py-1 text-[10px] text-[#BAE6FD] cursor-pointer">
                    Audio
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadAudio(f);
                        if (url) updateChapter((c) => ({ ...c, bgmUrl: url }));
                      }}
                    />
                  </label>
                  {chapter.bgmUrl && (
                    <button
                      type="button"
                      onClick={() => togglePreviewAudio(chapter.bgmUrl)}
                      className="rounded border border-[#3C3C3C] bg-[#1B1818] p-1 text-[#BAE6FD] cursor-pointer"
                    >
                      {playingUrl === chapter.bgmUrl ? (
                        <Square className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Dialogue Editor Switch */}
            <div className="space-y-3">
              <div className="inline-flex rounded-lg border border-[#3C3C3C] bg-[#181515] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setDialogueScope('pre');
                    setPreviewLineIdx(0);
                  }}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    dialogueScope === 'pre'
                      ? 'bg-[#7E2422] text-[#FFFDF7]'
                      : 'text-[#D9D9D9]/75'
                  }`}
                >
                  Dialog Sebelum Pertempuran ({chapter.preBattleDialogue.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDialogueScope('post');
                    setPreviewLineIdx(0);
                  }}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    dialogueScope === 'post'
                      ? 'bg-[#7E2422] text-[#FFFDF7]'
                      : 'text-[#D9D9D9]/75'
                  }`}
                >
                  Dialog Epilog Setelah Menang ({chapter.postBattleDialogue.length})
                </button>
              </div>

              {dialogueScope === 'pre'
                ? renderDialogueEditor(
                    chapter.preBattleDialogue,
                    (nextLines) =>
                      updateChapter((c) => ({ ...c, preBattleDialogue: nextLines })),
                    chapter.bgUrl || config.prologueBgUrl,
                    chapter
                  )
                : renderDialogueEditor(
                    chapter.postBattleDialogue,
                    (nextLines) =>
                      updateChapter((c) => ({ ...c, postBattleDialogue: nextLines })),
                    chapter.bgUrl || config.prologueBgUrl,
                    chapter
                  )}
            </div>

            {/* Reward Card */}
            <div className="rounded-lg border border-[#A6834B]/60 bg-[#1A1513] p-3 space-y-2">
              <div className="text-xs font-bold text-[#FDE68A]">
                Hadiah Kartu Karakter (Didapat Setelah Chapter Selesai)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={chapter.rewardCard.name}
                  onChange={(e) =>
                    updateChapter((c) => ({
                      ...c,
                      rewardCard: { ...c.rewardCard, name: e.target.value },
                    }))
                  }
                  placeholder="Nama Kartu"
                  className="rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                />
                <input
                  value={chapter.rewardCard.title}
                  onChange={(e) =>
                    updateChapter((c) => ({
                      ...c,
                      rewardCard: { ...c.rewardCard, title: e.target.value },
                    }))
                  }
                  placeholder="Gelar"
                  className="rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                />
                <input
                  value={chapter.rewardCard.element}
                  onChange={(e) =>
                    updateChapter((c) => ({
                      ...c,
                      rewardCard: { ...c.rewardCard, element: e.target.value },
                    }))
                  }
                  placeholder="Elemen"
                  className="rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                />
                <input
                  type="number"
                  value={chapter.rewardCard.power}
                  onChange={(e) =>
                    updateChapter((c) => ({
                      ...c,
                      rewardCard: {
                        ...c.rewardCard,
                        power: Math.max(1, Number(e.target.value) || 250),
                      },
                    }))
                  }
                  placeholder="Power"
                  className="rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
                />
              </div>
              <input
                value={chapter.rewardCard.skillSummary}
                onChange={(e) =>
                  updateChapter((c) => ({
                    ...c,
                    rewardCard: { ...c.rewardCard, skillSummary: e.target.value },
                  }))
                }
                placeholder="Ringkasan Skill"
                className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs"
              />
            </div>

            {/* Optional Branching Story Choice Editor */}
            <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#E9D5FF]">
                    Pilihan Takdir Akhir Babak (Story Choice)
                  </div>
                  <p className="text-[10px] text-[#D9D9D9]/70">
                    Beri pemain pilihan bercabang setelah epilog untuk menentukan arah cerita ke depan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (chapter.storyChoice) {
                      updateChapter((c) => ({ ...c, storyChoice: undefined }));
                    } else {
                      updateChapter((c) => ({
                        ...c,
                        storyChoice: {
                          choiceKey: `ch${c.number}_choice`,
                          prompt: 'Bagaimana keputusan Orchestrator di babak ini?',
                          options: [
                            {
                              id: 'diplomasi',
                              label: 'Jalur Diplomasi',
                              alignment: 'diplomasi',
                              desc: 'Mengajak pihak lawan bersekutu menghadapi Black Gate.',
                            },
                            {
                              id: 'dominasi',
                              label: 'Jalur Dominasi',
                              alignment: 'dominasi',
                              desc: 'Mengambil alih komando secara tegas demi ketertiban.',
                            },
                          ],
                        },
                      }));
                    }
                  }}
                  className={`px-3 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                    chapter.storyChoice
                      ? 'bg-[#2E1065] border-[#C084FC] text-[#FFFDF7]'
                      : 'bg-[#110F10] border-[#3C3C3C] text-[#D9D9D9]'
                  }`}
                >
                  {chapter.storyChoice ? 'Aktif (Klik untuk Nonaktifkan)' : '+ Aktifkan Pilihan Takdir'}
                </button>
              </div>

              {chapter.storyChoice && (
                <div className="space-y-2 pt-1">
                  <input
                    value={chapter.storyChoice.prompt}
                    onChange={(e) =>
                      updateChapter((c) =>
                        c.storyChoice
                          ? { ...c, storyChoice: { ...c.storyChoice, prompt: e.target.value } }
                          : c
                      )
                    }
                    placeholder="Pertanyaan Keputusan Takdir..."
                    className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1 text-xs"
                  />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {chapter.storyChoice.options.map((opt, oi) => (
                      <div
                        key={opt.id}
                        className="rounded border border-[#3C3C3C] bg-[#121011] p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-[#FDE68A]">
                            Opsi #{oi + 1}
                          </span>
                          <select
                            value={opt.alignment}
                            onChange={(e) => {
                              const val: 'diplomasi' | 'dominasi' =
                                e.target.value === 'dominasi' ? 'dominasi' : 'diplomasi';
                              updateChapter((c) => {
                                if (!c.storyChoice) return c;
                                const nextOpts = c.storyChoice.options.map((o, idx) =>
                                  idx === oi ? { ...o, alignment: val } : o
                                );
                                return {
                                  ...c,
                                  storyChoice: { ...c.storyChoice, options: nextOpts },
                                };
                              });
                            }}
                            className="rounded border border-[#3C3C3C] bg-[#181515] px-1.5 py-0.5 text-[10px]"
                          >
                            <option value="diplomasi">Diplomasi</option>
                            <option value="dominasi">Dominasi</option>
                          </select>
                        </div>
                        <input
                          value={opt.label}
                          onChange={(e) =>
                            updateChapter((c) => {
                              if (!c.storyChoice) return c;
                              const nextOpts = c.storyChoice.options.map((o, idx) =>
                                idx === oi ? { ...o, label: e.target.value } : o
                              );
                              return {
                                ...c,
                                storyChoice: { ...c.storyChoice, options: nextOpts },
                              };
                            })
                          }
                          placeholder="Label Pilihan"
                          className="w-full rounded border border-[#3C3C3C] bg-[#181515] px-2 py-1 text-xs"
                        />
                        <input
                          value={opt.desc}
                          onChange={(e) =>
                            updateChapter((c) => {
                              if (!c.storyChoice) return c;
                              const nextOpts = c.storyChoice.options.map((o, idx) =>
                                idx === oi ? { ...o, desc: e.target.value } : o
                              );
                              return {
                                ...c,
                                storyChoice: { ...c.storyChoice, options: nextOpts },
                              };
                            })
                          }
                          placeholder="Deskripsi dampak singkat..."
                          className="w-full rounded border border-[#3C3C3C] bg-[#181515] px-2 py-1 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
        <div className="rounded-xl border border-dashed border-[#A6834B]/50 bg-[#171415] p-6 text-center space-y-3">
          <div className="font-gothic text-lg text-[#FDE68A]">
            Belum Ada Chapter Pertempuran
          </div>
          <p className="text-xs text-[#D9D9D9]/75 max-w-md mx-auto">
            Semua chapter sebelumnya telah dikosongkan. Kamu bisa menyusun Prolog / Adegan I terlebih dahulu di tab 2, atau tambahkan Chapter pertempuran baru kapan saja saat siap.
          </p>
          <button
            type="button"
            onClick={() => {
              const newCh = makeBlankChapter(1, config.orchestratorFactionId);
              onChange({ ...config, chapters: [newCh] });
              setChapterIdx(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#A6834B] bg-[#221A14] hover:bg-[#2E2219] px-4 py-2 text-xs font-bold text-[#FDE68A] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> + Buat Chapter Pertama
          </button>
        </div>
      )}
      </div>
    </section>
  );
}
