import { useState } from 'react';
import {
  Flame,
  Play,
  Plus,
  Skull,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ALL_AUDIO_ELEMENT_IDS,
  BOSS_ATTACK_ABILITY_LABELS,
  CUSTOM_EVENT_EFFECT_LABELS,
  ELEMENT_META,
  getEffectiveCustomBosses,
  getEffectiveCustomEvents,
  getEffectiveCustomNpcs,
  RARITY_META,
  type BossAttackAbility,
  type BossDefinition,
  type CardDefinition,
  type CardRarity,
  type ConquestSettings,
  type CustomEventDefinition,
  type CustomEventEffectKind,
  type ElementType,
  type RowSlot,
  type TechStatDelta,
} from '@aetherboard/shared';
import { CardView } from './CardView';
import { sfx } from '../audio/sfx';

interface ConquestEventsStudioProps {
  mode: 'bosses' | 'events';
  settings: ConquestSettings;
  onChange: (next: ConquestSettings) => void;
  uploadImage: (
    kind: 'art' | 'borders' | 'backs',
    file: File
  ) => Promise<string | null>;
  uploadAudio: (file: File) => Promise<string | null>;
}

const STAT_KEYS: Array<{ key: keyof TechStatDelta; label: string; isBool?: boolean }> = [
  { key: 'flatRoundBonus', label: 'Skor Dasar/Ronde' },
  { key: 'firstUnitPower', label: 'Unit Awal' },
  { key: 'firstFrontPower', label: 'Baris Depan Awal' },
  { key: 'firstBackPower', label: 'Baris Belakang Awal' },
  { key: 'firstUnitArmor', label: 'Armor Awal' },
  { key: 'goblinBonusDmg', label: 'Damage Boss' },
  { key: 'linkExtra', label: 'Bonus Rantai' },
  { key: 'extraRoundDraw', label: 'Tarik Kartu' },
  { key: 'defenderExtra', label: 'Bonus Bertahan' },
  { key: 'bonusTechPoints', label: 'Bonus TP' },
  { key: 'firstUnitShield', label: 'Shield Awal', isBool: true },
  { key: 'weatherImmunity', label: 'Kebal Cuaca', isBool: true },
  { key: 'firstBackOverloadImmune', label: 'Kebal Overload Belakang', isBool: true },
];

export function ConquestEventsStudio({
  mode,
  settings,
  onChange,
  uploadImage,
  uploadAudio,
}: ConquestEventsStudioProps) {
  const bosses = getEffectiveCustomBosses(settings);
  const npcs = getEffectiveCustomNpcs(settings);
  const events = getEffectiveCustomEvents(settings);

  const [bossIdx, setBossIdx] = useState(0);
  const [npcIdx, setNpcIdx] = useState(0);
  const [eventIdx, setEventIdx] = useState(0);

  const selectedBoss = bosses[bossIdx] ?? bosses[0];
  const selectedNpc = npcs[npcIdx] ?? npcs[0];
  const selectedEvent = events[eventIdx] ?? events[0];

  const updateBosses = (nextBosses: BossDefinition[]) => {
    onChange({ ...settings, customBosses: nextBosses });
  };

  const updateNpcs = (nextNpcs: CardDefinition[]) => {
    onChange({ ...settings, customNpcs: nextNpcs });
  };

  const updateEvents = (nextEvents: CustomEventDefinition[]) => {
    const builtInEnabled = settings.enabledEvents.filter((id) =>
      nextEvents.find((e) => e.id === id)?.enabled ?? true
    );
    for (const ev of nextEvents) {
      if (
        ev.enabled &&
        ['clear_skies', 'blizzard', 'tempest', 'rally_season', 'plague_mist', 'grand_eclipse', 'goblin_raid'].includes(ev.id) &&
        !builtInEnabled.includes(ev.id as ConquestSettings['enabledEvents'][number])
      ) {
        builtInEnabled.push(ev.id as ConquestSettings['enabledEvents'][number]);
      }
    }
    onChange({
      ...settings,
      customEvents: nextEvents,
      enabledEvents: builtInEnabled.length > 0 ? builtInEnabled : settings.enabledEvents,
    });
  };

  if (mode === 'bosses') {
    return (
      <div className="space-y-6">
        {/* SECTION A: BOSSES */}
        <div className="rounded-xl border border-[#7E2422]/70 bg-[#181515] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3C3C3C] pb-2.5">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#A3E635]" />
              <span className="font-gothic text-lg text-[#FFFDF7]">
                Daftar Boss Arena ({bosses.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const created: BossDefinition = {
                  id: `boss_${Date.now()}`,
                  name: 'Boss Baru',
                  title: 'Penguasa Kekacauan',
                  element: 'fire',
                  baseHp: 10,
                  threatBase: 14,
                  threatPerCycle: 2,
                  raidDamage: 2,
                  attackAbility: 'damage_strongest',
                  spoilsBuff: 4,
                  spawnNpcId: npcs[0]?.id,
                  description: 'Boss acak baru yang menyerang para Lord.',
                  enabled: true,
                };
                const next = [...bosses, created];
                updateBosses(next);
                setBossIdx(next.length - 1);
              }}
              className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Boss
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 space-y-1.5 max-h-[50vh] lg:max-h-[calc(100vh-20rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {bosses.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBossIdx(i)}
                  className={`w-full text-left rounded-lg border px-3 py-2 cursor-pointer transition ${
                    i === bossIdx
                      ? 'bg-[#2B1F1E] border-[#D4A351]'
                      : 'bg-[#141313] border-[#3C3C3C] hover:border-[#A6834B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-[#FFFDF7] truncate">
                      {b.name}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 rounded ${
                        b.enabled
                          ? 'bg-[#4B6352] text-[#FFFDF7]'
                          : 'bg-[#3C3C3C] text-[#94A3B8]'
                      }`}
                    >
                      {b.enabled ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#D9D9D9]/75 mt-0.5">
                    HP {b.baseHp} • Ancaman {b.threatBase} (+{b.threatPerCycle}/putaran) • DMG -{b.raidDamage}
                  </div>
                </button>
              ))}
            </div>

            {selectedBoss && (
              <div className="md:col-span-8 space-y-3 lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[#FFFDF7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedBoss.enabled}
                      onChange={(e) => {
                        const next = [...bosses];
                        next[bossIdx] = { ...selectedBoss, enabled: e.target.checked };
                        updateBosses(next);
                      }}
                      className="accent-[#7E2422]"
                    />
                    Boss Aktif Muncul di Event Raid
                  </label>
                  {bosses.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = bosses.filter((_, idx) => idx !== bossIdx);
                        updateBosses(next);
                        setBossIdx(Math.max(0, bossIdx - 1));
                      }}
                      className="inline-flex items-center gap-1 rounded bg-[#551414] px-2.5 py-1 text-[11px] text-[#FFFDF7] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus Boss
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">Nama Boss</label>
                    <input
                      value={selectedBoss.name}
                      onChange={(e) => {
                        const next = [...bosses];
                        next[bossIdx] = { ...selectedBoss, name: e.target.value };
                        updateBosses(next);
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">Gelar Boss</label>
                    <input
                      value={selectedBoss.title}
                      onChange={(e) => {
                        const next = [...bosses];
                        next[bossIdx] = { ...selectedBoss, title: e.target.value };
                        updateBosses(next);
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">Elemen</label>
                    <select
                      value={selectedBoss.element}
                      onChange={(e) => {
                        const next = [...bosses];
                        next[bossIdx] = {
                          ...selectedBoss,
                          element: e.target.value as ElementType,
                        };
                        updateBosses(next);
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                    >
                      {ALL_AUDIO_ELEMENT_IDS.map((el) => (
                        <option key={el} value={el}>
                          {ELEMENT_META[el].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { key: 'baseHp', label: 'HP Dasar (4–40)' },
                      { key: 'threatBase', label: 'Ancaman Awal (4–40)' },
                      { key: 'threatPerCycle', label: '+Ancaman/Putaran' },
                      { key: 'raidDamage', label: 'Damage Serbuan (1–8)' },
                      { key: 'spoilsBuff', label: 'Buff Jarahan (1–10)' },
                    ] as const
                  ).map((f) => (
                    <div key={f.key}>
                      <label className="block text-[#D9D9D9]/80 mb-1 text-[10px]">
                        {f.label}
                      </label>
                      <input
                        type="number"
                        value={selectedBoss[f.key]}
                        onChange={(e) => {
                          const next = [...bosses];
                          next[bossIdx] = {
                            ...selectedBoss,
                            [f.key]: Number(e.target.value) || 0,
                          };
                          updateBosses(next);
                        }}
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5 font-mono"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">
                      Pola Serangan Boss Tiap Putaran Penuh
                    </label>
                    <select
                      value={selectedBoss.attackAbility}
                      onChange={(e) => {
                        const next = [...bosses];
                        next[bossIdx] = {
                          ...selectedBoss,
                          attackAbility: e.target.value as BossAttackAbility,
                        };
                        updateBosses(next);
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                    >
                      {(Object.keys(BOSS_ATTACK_ABILITY_LABELS) as BossAttackAbility[]).map(
                        (ab) => (
                          <option key={ab} value={ab}>
                            {BOSS_ATTACK_ABILITY_LABELS[ab]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">
                      Unit NPC yang Disisipkan Boss
                    </label>
                    <select
                      value={selectedBoss.spawnNpcId ?? npcs[0]?.id ?? ''}
                      onChange={(e) => {
                        const next = [...bosses];
                        next[bossIdx] = {
                          ...selectedBoss,
                          spawnNpcId: e.target.value,
                        };
                        updateBosses(next);
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                    >
                      {npcs.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name} ({n.power} poin)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">
                      Gambar / Avatar Boss (Opsional)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        value={selectedBoss.artImageUrl ?? ''}
                        onChange={(e) => {
                          const next = [...bosses];
                          next[bossIdx] = { ...selectedBoss, artImageUrl: e.target.value };
                          updateBosses(next);
                        }}
                        placeholder="/uploads/art/..."
                        className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                      />
                      <label className="inline-flex items-center gap-1 rounded bg-[#3C3C3C] px-2 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                        <Upload className="w-3 h-3" />
                        Upload
                        <input
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await uploadImage('art', f);
                            if (url) {
                              const next = [...bosses];
                              next[bossIdx] = { ...selectedBoss, artImageUrl: url };
                              updateBosses(next);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">
                      SFX Suara Boss Khusus (Opsional)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        value={selectedBoss.sfxUrl ?? ''}
                        onChange={(e) => {
                          const next = [...bosses];
                          next[bossIdx] = { ...selectedBoss, sfxUrl: e.target.value };
                          updateBosses(next);
                        }}
                        placeholder="Kosong = pakai SFX Goblin Raid global"
                        className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                      />
                      {selectedBoss.sfxUrl && (
                        <button
                          type="button"
                          data-sfx="none"
                          onClick={() => sfx.previewUrl(selectedBoss.sfxUrl!)}
                          className="p-1 rounded bg-[#1B2228] border border-[#38BDF8]/60 text-[#BAE6FD] cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1 rounded bg-[#3C3C3C] px-2 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                        <Upload className="w-3 h-3" />
                        Audio
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await uploadAudio(f);
                            if (url) {
                              const next = [...bosses];
                              next[bossIdx] = { ...selectedBoss, sfxUrl: url };
                              updateBosses(next);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">Deskripsi Boss</label>
                  <textarea
                    rows={2}
                    value={selectedBoss.description}
                    onChange={(e) => {
                      const next = [...bosses];
                      next[bossIdx] = { ...selectedBoss, description: e.target.value };
                      updateBosses(next);
                    }}
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* SECTION B: NPC CARDS */}
        <div className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3C3C3C] pb-2.5">
            <div className="flex items-center gap-2">
              <Skull className="w-4 h-4 text-[#E06D6B]" />
              <span className="font-gothic text-lg text-[#FFFDF7]">
                Daftar Unit Pengganggu NPC ({npcs.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const created: CardDefinition = {
                  id: `npc_${Date.now()}`,
                  name: 'Penyusup Baru',
                  type: 'unit',
                  row: 'front',
                  power: -1,
                  element: 'venom',
                  effect: 'none',
                  effectValue: 0,
                  rarity: 'common',
                  tags: ['NPC'],
                  artImageUrl: '',
                  borderImageUrl: '',
                  description: 'Unit NPC liar yang disisipkan oleh Boss atau Event.',
                };
                const next = [...npcs, created];
                updateNpcs(next);
                setNpcIdx(next.length - 1);
              }}
              className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah NPC
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 space-y-1.5 max-h-[50vh] lg:max-h-[calc(100vh-20rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {npcs.map((n, i) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setNpcIdx(i)}
                  className={`w-full text-left rounded-lg border px-3 py-2 cursor-pointer transition ${
                    i === npcIdx
                      ? 'bg-[#2B1F1E] border-[#D4A351]'
                      : 'bg-[#141313] border-[#3C3C3C] hover:border-[#A6834B]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#FFFDF7] truncate">{n.name}</span>
                    <span className="font-mono text-[#D4A351]">{n.power}</span>
                  </div>
                  <div className="text-[10px] text-[#D9D9D9]/75">
                    {ELEMENT_META[n.element]?.label} • {n.rarity ?? 'common'}
                  </div>
                </button>
              ))}
            </div>

            {selectedNpc && (
              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-12 gap-4 lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
                <div className="sm:col-span-7 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#D4A351]">
                      Edit Kartu NPC
                    </span>
                    {npcs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = npcs.filter((_, idx) => idx !== npcIdx);
                          updateNpcs(next);
                          setNpcIdx(Math.max(0, npcIdx - 1));
                        }}
                        className="inline-flex items-center gap-1 rounded bg-[#551414] px-2 py-1 text-[10px] text-[#FFFDF7] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Hapus NPC
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">Nama NPC</label>
                      <input
                        value={selectedNpc.name}
                        onChange={(e) => {
                          const next = [...npcs];
                          next[npcIdx] = { ...selectedNpc, name: e.target.value };
                          updateNpcs(next);
                        }}
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">Poin (-5 s/d 15)</label>
                      <input
                        type="number"
                        value={selectedNpc.power}
                        onChange={(e) => {
                          const next = [...npcs];
                          next[npcIdx] = {
                            ...selectedNpc,
                            power: Number(e.target.value) || 0,
                          };
                          updateNpcs(next);
                        }}
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">Elemen</label>
                      <select
                        value={selectedNpc.element}
                        onChange={(e) => {
                          const next = [...npcs];
                          next[npcIdx] = {
                            ...selectedNpc,
                            element: e.target.value as ElementType,
                          };
                          updateNpcs(next);
                        }}
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1.5"
                      >
                        {ALL_AUDIO_ELEMENT_IDS.map((el) => (
                          <option key={el} value={el}>
                            {ELEMENT_META[el].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">Rarity</label>
                      <select
                        value={selectedNpc.rarity ?? 'common'}
                        onChange={(e) => {
                          const next = [...npcs];
                          next[npcIdx] = {
                            ...selectedNpc,
                            rarity: e.target.value as CardRarity,
                          };
                          updateNpcs(next);
                        }}
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1.5"
                      >
                        {(Object.keys(RARITY_META) as CardRarity[]).map((r) => (
                          <option key={r} value={r}>
                            {RARITY_META[r].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">Baris</label>
                      <select
                        value={selectedNpc.row}
                        onChange={(e) => {
                          const next = [...npcs];
                          next[npcIdx] = {
                            ...selectedNpc,
                            row: e.target.value as RowSlot,
                          };
                          updateNpcs(next);
                        }}
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1.5"
                      >
                        <option value="front">Depan</option>
                        <option value="back">Belakang</option>
                        <option value="any">Bebas</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">Gambar Art NPC</label>
                    <div className="flex gap-1.5">
                      <input
                        value={selectedNpc.artImageUrl ?? ''}
                        onChange={(e) => {
                          const next = [...npcs];
                          next[npcIdx] = { ...selectedNpc, artImageUrl: e.target.value };
                          updateNpcs(next);
                        }}
                        placeholder="/uploads/art/..."
                        className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                      />
                      <label className="rounded bg-[#3C3C3C] px-2 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                        Upload
                        <input
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await uploadImage('art', f);
                            if (url) {
                              const next = [...npcs];
                              next[npcIdx] = { ...selectedNpc, artImageUrl: url };
                              updateNpcs(next);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#D9D9D9]/80 mb-1">Deskripsi NPC</label>
                    <textarea
                      rows={2}
                      value={selectedNpc.description}
                      onChange={(e) => {
                        const next = [...npcs];
                        next[npcIdx] = { ...selectedNpc, description: e.target.value };
                        updateNpcs(next);
                      }}
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                    />
                  </div>
                </div>

                <div className="sm:col-span-5 flex flex-col items-center justify-center bg-[#141313] border border-[#3C3C3C] rounded-xl p-3 space-y-2">
                  <span className="text-[10px] uppercase tracking-widest text-[#D9D9D9]/70">
                    Preview Kartu NPC
                  </span>
                  <div className="w-40">
                    <CardView
                      card={selectedNpc}
                      enableWebGLShader
                      enableHologram
                      interactive
                      fxEnabled
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // MODE === 'events'
  const updateStatField = (
    tier: 'baseReward' | 'enhancedReward',
    key: keyof TechStatDelta,
    rawVal: number | boolean
  ) => {
    if (!selectedEvent) return;
    const next = [...events];
    const currentReward = selectedEvent[tier];
    const nextStats = { ...currentReward.stats };
    if (typeof rawVal === 'boolean') {
      if (rawVal) (nextStats as Record<string, unknown>)[key] = true;
      else delete nextStats[key];
    } else {
      if (rawVal === 0) delete nextStats[key];
      else (nextStats as Record<string, unknown>)[key] = rawVal;
    }
    next[eventIdx] = {
      ...selectedEvent,
      [tier]: { ...currentReward, stats: nextStats },
    };
    updateEvents(next);
  };

  return (
    <div className="rounded-xl border border-[#38BDF8]/50 bg-[#181515] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3C3C3C] pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#38BDF8]" />
          <span className="font-gothic text-lg text-[#FFFDF7]">
            Daftar Event Lingkungan Acak Dinamis ({events.length})
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            const created: CustomEventDefinition = {
              id: `evt_custom_${Date.now()}`,
              name: 'Event Acak Baru',
              description: 'Fenomena misterius baru melanda arena perebutan wilayah.',
              enabled: true,
              weight: 2,
              effectKind: 'global_buff',
              effectValue: 2,
              bossId: bosses[0]?.id,
              npcId: npcs[0]?.id,
              baseReward: {
                title: 'Berkah Fenomena',
                summary: '+1 Skor Dasar/Ronde',
                stats: { flatRoundBonus: 1 },
              },
              enhancedReward: {
                title: 'Berkah Puncak Fenomena',
                summary: '+2 Skor Dasar/Ronde & +1 TP',
                stats: { flatRoundBonus: 2, bonusTechPoints: 1 },
              },
            };
            const next = [...events, created];
            updateEvents(next);
            setEventIdx(next.length - 1);
          }}
          className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Event Baru
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-4 space-y-1.5 max-h-[50vh] lg:max-h-[calc(100vh-20rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
          {events.map((ev, i) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setEventIdx(i)}
              className={`w-full text-left rounded-lg border px-3 py-2 cursor-pointer transition ${
                i === eventIdx
                  ? 'bg-[#2B1F1E] border-[#38BDF8]'
                  : 'bg-[#141313] border-[#3C3C3C] hover:border-[#38BDF8]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-[#FFFDF7] truncate">{ev.name}</span>
                <span
                  className={`text-[10px] px-1.5 rounded ${
                    ev.enabled ? 'bg-[#4B6352] text-[#FFFDF7]' : 'bg-[#3C3C3C] text-[#94A3B8]'
                  }`}
                >
                  {ev.enabled ? `Bobot ${ev.weight}` : 'Off'}
                </span>
              </div>
              <div className="text-[10px] text-[#38BDF8]/90 truncate mt-0.5">
                {CUSTOM_EVENT_EFFECT_LABELS[ev.effectKind]}
              </div>
            </button>
          ))}
        </div>

        {selectedEvent && (
          <div className="md:col-span-8 space-y-3 lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-[#FFFDF7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedEvent.enabled}
                  onChange={(e) => {
                    const next = [...events];
                    next[eventIdx] = { ...selectedEvent, enabled: e.target.checked };
                    updateEvents(next);
                  }}
                  className="accent-[#7E2422]"
                />
                Event Aktif dalam Rotasi Acak
              </label>
              {events.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = events.filter((_, idx) => idx !== eventIdx);
                    updateEvents(next);
                    setEventIdx(Math.max(0, eventIdx - 1));
                  }}
                  className="inline-flex items-center gap-1 rounded bg-[#551414] px-2.5 py-1 text-[11px] text-[#FFFDF7] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Hapus Event
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[#D9D9D9]/80 mb-1">Nama Event</label>
                <input
                  value={selectedEvent.name}
                  onChange={(e) => {
                    const next = [...events];
                    next[eventIdx] = { ...selectedEvent, name: e.target.value };
                    updateEvents(next);
                  }}
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[#D9D9D9]/80 mb-1">
                  Bobot Peluang (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={selectedEvent.weight}
                  onChange={(e) => {
                    const next = [...events];
                    next[eventIdx] = {
                      ...selectedEvent,
                      weight: Number(e.target.value) || 1,
                    };
                    updateEvents(next);
                  }}
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#D9D9D9]/80 mb-1">
                  Jenis Efek Mekanik Event
                </label>
                <select
                  value={selectedEvent.effectKind}
                  onChange={(e) => {
                    const next = [...events];
                    next[eventIdx] = {
                      ...selectedEvent,
                      effectKind: e.target.value as CustomEventEffectKind,
                    };
                    updateEvents(next);
                  }}
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                >
                  {(Object.keys(CUSTOM_EVENT_EFFECT_LABELS) as CustomEventEffectKind[]).map(
                    (ek) => (
                      <option key={ek} value={ek}>
                        {CUSTOM_EVENT_EFFECT_LABELS[ek]}
                      </option>
                    )
                  )}
                </select>
              </div>

              {(selectedEvent.effectKind === 'global_buff' ||
                selectedEvent.effectKind === 'global_damage' ||
                selectedEvent.effectKind === 'extra_draw_all') && (
                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">
                    Nilai Efek (Poin / Jumlah Kartu)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={selectedEvent.effectValue ?? 2}
                    onChange={(e) => {
                      const next = [...events];
                      next[eventIdx] = {
                        ...selectedEvent,
                        effectValue: Number(e.target.value) || 1,
                      };
                      updateEvents(next);
                    }}
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 font-mono"
                  />
                </div>
              )}

              {selectedEvent.effectKind === 'boss_raid' && (
                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">
                    Boss yang Dipanggil
                  </label>
                  <select
                    value={selectedEvent.bossId ?? ''}
                    onChange={(e) => {
                      const next = [...events];
                      next[eventIdx] = {
                        ...selectedEvent,
                        bossId: e.target.value || undefined,
                      };
                      updateEvents(next);
                    }}
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                  >
                    <option value="">Acak dari Boss Aktif</option>
                    {bosses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} (HP {b.baseHp})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedEvent.effectKind === 'spawn_npc_all' && (
                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">
                    Unit NPC yang Disisipkan
                  </label>
                  <select
                    value={selectedEvent.npcId ?? npcs[0]?.id ?? ''}
                    onChange={(e) => {
                      const next = [...events];
                      next[eventIdx] = {
                        ...selectedEvent,
                        npcId: e.target.value,
                      };
                      updateEvents(next);
                    }}
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                  >
                    {npcs.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.power} poin)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#D9D9D9]/80 mb-1">Deskripsi Event</label>
                <textarea
                  rows={2}
                  value={selectedEvent.description}
                  onChange={(e) => {
                    const next = [...events];
                    next[eventIdx] = { ...selectedEvent, description: e.target.value };
                    updateEvents(next);
                  }}
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[#D9D9D9]/80 mb-1">SFX Khusus Event (Opsional)</label>
                <div className="flex gap-1.5">
                  <input
                    value={selectedEvent.sfxUrl ?? ''}
                    onChange={(e) => {
                      const next = [...events];
                      next[eventIdx] = { ...selectedEvent, sfxUrl: e.target.value };
                      updateEvents(next);
                    }}
                    placeholder="Kosong = synth event"
                    className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5 text-[11px]"
                  />
                  {selectedEvent.sfxUrl && (
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={() => sfx.previewUrl(selectedEvent.sfxUrl!)}
                      className="p-1.5 rounded bg-[#1B2228] border border-[#38BDF8]/60 text-[#BAE6FD] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <label className="rounded bg-[#3C3C3C] px-2.5 py-1.5 text-[#FFFDF7] cursor-pointer shrink-0">
                    Audio
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const url = await uploadAudio(f);
                        if (url) {
                          const next = [...events];
                          next[eventIdx] = { ...selectedEvent, sfxUrl: url };
                          updateEvents(next);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Event Random Tech Stats Reward Editor (Base vs Enhanced) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
              {(
                [
                  { tier: 'baseReward', heading: 'Hadiah Stat Bertahan (Biasa)', border: '#3C3C3C' },
                  { tier: 'enhancedReward', heading: 'Hadiah Stat Pemenang (Unggul)', border: '#D4A351' },
                ] as const
              ).map(({ tier, heading, border }) => {
                const rew = selectedEvent[tier];
                return (
                  <div
                    key={tier}
                    className="rounded-lg border bg-[#141313] p-3 space-y-2"
                    style={{ borderColor: border }}
                  >
                    <div className="font-semibold text-[#D4A351] text-xs">{heading}</div>
                    <input
                      value={rew.title}
                      onChange={(e) => {
                        const next = [...events];
                        next[eventIdx] = {
                          ...selectedEvent,
                          [tier]: { ...rew, title: e.target.value },
                        };
                        updateEvents(next);
                      }}
                      placeholder="Judul Stat Teknologi"
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                    />
                    <input
                      value={rew.summary}
                      onChange={(e) => {
                        const next = [...events];
                        next[eventIdx] = {
                          ...selectedEvent,
                          [tier]: { ...rew, summary: e.target.value },
                        };
                        updateEvents(next);
                      }}
                      placeholder="Ringkasan efek stat"
                      className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      {STAT_KEYS.map((sk) =>
                        sk.isBool ? (
                          <label
                            key={sk.key}
                            className="flex items-center gap-1.5 text-[10px] text-[#D9D9D9] col-span-2 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(rew.stats[sk.key])}
                              onChange={(e) =>
                                updateStatField(tier, sk.key, e.target.checked)
                              }
                              className="accent-[#7E2422]"
                            />
                            {sk.label}
                          </label>
                        ) : (
                          <div key={sk.key} className="flex items-center justify-between gap-1 text-[10px]">
                            <span className="text-[#D9D9D9]/80 truncate">{sk.label}</span>
                            <input
                              type="number"
                              value={Number(rew.stats[sk.key] ?? 0)}
                              onChange={(e) =>
                                updateStatField(tier, sk.key, Number(e.target.value) || 0)
                              }
                              className="w-12 rounded bg-[#FFFDF7] text-[#141313] px-1 py-0.5 font-mono text-right"
                            />
                          </div>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
