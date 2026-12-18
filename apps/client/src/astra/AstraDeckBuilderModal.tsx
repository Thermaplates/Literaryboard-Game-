import { useMemo, useState } from 'react';
import { Layers, Minus, Plus, Save, Shield, Sparkles, Swords, Wand2, X } from 'lucide-react';
import {
  buildDefaultDeckForClass,
  type AstraBattleCard,
  type AstraBattleCardCategory,
  type AstraCharacter,
  type AstraContentCatalog,
} from '@aetherboard/shared';
import { CrimsonStar } from '../components/GothicOrnaments';

interface AstraDeckBuilderModalProps {
  character: AstraCharacter;
  catalog: AstraContentCatalog;
  onClose: () => void;
  onSaveDeck: (characterId: string, battleDeckIds: string[]) => void;
}

const CATEGORY_META: Record<
  AstraBattleCardCategory,
  { label: string; badgeCls: string; icon: typeof Swords }
> = {
  attack: {
    label: 'Attack',
    badgeCls: 'border-[#7E2422] bg-[#551414]/70 text-[#FFFDF7]',
    icon: Swords,
  },
  defend: {
    label: 'Defend',
    badgeCls: 'border-[#4A6B82] bg-[#16232D] text-[#D7E9F7]',
    icon: Shield,
  },
  skill: {
    label: 'Skill',
    badgeCls: 'border-[#A6834B] bg-[#241D13] text-[#F4D98B]',
    icon: Sparkles,
  },
  spell: {
    label: 'Spell',
    badgeCls: 'border-[#6E4A7E] bg-[#211528] text-[#E9D5F5]',
    icon: Wand2,
  },
};

export function AstraDeckBuilderModal({
  character,
  catalog,
  onClose,
  onSaveDeck,
}: AstraDeckBuilderModalProps) {
  const initialDeck =
    character.battleDeckIds && character.battleDeckIds.length >= 6
      ? character.battleDeckIds
      : buildDefaultDeckForClass(character.classId, catalog.battleCards);

  const [deckIds, setDeckIds] = useState<string[]>(initialDeck);
  const [filter, setFilter] = useState<'all' | AstraBattleCardCategory>('all');

  const cardMap = useMemo(() => {
    const m = new Map<string, AstraBattleCard>();
    for (const c of catalog.battleCards) m.set(c.id, c);
    return m;
  }, [catalog.battleCards]);

  const deckCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of deckIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [deckIds]);

  const availableCards = catalog.battleCards.filter((c) => {
    const catMatch = filter === 'all' || c.category === filter;
    const classOk = !c.classId || c.classId === 'any' || c.classId === character.classId;
    return catMatch && classOk;
  });

  const addCard = (id: string) => {
    if (deckIds.length >= 18) return;
    if ((deckCounts.get(id) ?? 0) >= 4) return;
    setDeckIds((prev) => [...prev, id]);
  };

  const removeCardAt = (idx: number) => {
    setDeckIds((prev) => {
      const next = [...prev];
      next.splice(idx, 1);
      return next;
    });
  };

  const valid = deckIds.length >= 6 && deckIds.length <= 18;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="grimoire-dialog w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grimoire-dialog-header px-5 py-3.5 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-gothic text-xl text-[#FFFDF7] flex items-center gap-2">
              <CrimsonStar className="w-3 h-3" />
              Penyusun Deck Pertempuran — {character.name}
            </h3>
            <p className="font-quill italic text-xs text-[#C9A66B]">
              Atur 6–18 kartu Attack, Defend, Skill, dan Spell yang akan ditarik di panggung pertempuran.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#EFE6D5]/70 hover:text-[#FFFDF7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT: Available Cards Collection */}
          <div className="lg:col-span-7 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-[#A6834B]/25">
            <div className="p-3 border-b border-[#A6834B]/20 bg-[#141313] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'Semua'],
                    ['attack', 'Attack'],
                    ['defend', 'Defend'],
                    ['skill', 'Skill'],
                    ['spell', 'Spell'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider cursor-pointer ${
                      filter === key
                        ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                        : 'border-[#A6834B]/25 bg-[#181514] text-[#EFE6D5]/70'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] font-mono text-[#C9A66B]">
                Kelas: {character.classId.toUpperCase()} + Umum
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {availableCards.map((card) => {
                const countInDeck = deckCounts.get(card.id) ?? 0;
                const meta = CATEGORY_META[card.category];
                const Icon = meta.icon;
                return (
                  <div
                    key={card.id}
                    className="p-2.5 rounded-sm border border-[#A6834B]/30 bg-[#181514] flex gap-2.5"
                  >
                    <div className="w-14 h-16 rounded-sm border border-[#A6834B]/40 bg-[#141313] overflow-hidden shrink-0 flex items-center justify-center">
                      {card.artUrl ? (
                        <img src={card.artUrl} alt={card.name} className="w-full h-full object-cover" />
                      ) : (
                        <Icon className="w-6 h-6 text-[#C9A66B]/70" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
                      <div>
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-display text-xs text-[#FFFDF7] truncate">
                            {card.name}
                          </span>
                          <span className="shrink-0 px-1.5 py-0.5 rounded-sm bg-[#7E2422] border border-[#C9A66B]/60 text-[9px] font-mono text-[#FFFDF7]">
                            {card.energyCost}E
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className={`px-1 py-0.2 rounded-sm border text-[8px] font-display uppercase ${meta.badgeCls}`}>
                            {meta.label}
                          </span>
                          {card.damageFormula && (
                            <span className="text-[9px] font-mono text-[#E06D6B]">DMG {card.damageFormula}</span>
                          )}
                          {card.blockFormula && (
                            <span className="text-[9px] font-mono text-[#8BB4CE]">BLK {card.blockFormula}</span>
                          )}
                          {card.healFormula && (
                            <span className="text-[9px] font-mono text-[#8AC49A]">HEAL {card.healFormula}</span>
                          )}
                        </div>
                        <p className="font-quill italic text-[11px] text-[#EFE6D5]/70 line-clamp-2 mt-1">
                          {card.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[9px] font-mono text-[#C9A66B]">
                          Di Deck: {countInDeck}/4
                        </span>
                        <button
                          type="button"
                          disabled={deckIds.length >= 18 || countInDeck >= 4}
                          onClick={() => addCard(card.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#A6834B]/50 bg-[#141313] hover:border-[#C9A66B] text-[10px] font-display uppercase text-[#FFFDF7] disabled:opacity-35 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#C9A66B]" />
                          Tambah
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Active Deck List */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-[#141313]/90">
            <div className="p-3 border-b border-[#A6834B]/20 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-[#FFFDF7]">
                <Layers className="w-4 h-4 text-[#C9A66B]" />
                Deck Aktif ({deckIds.length}/18)
              </div>
              <button
                type="button"
                onClick={() =>
                  setDeckIds(buildDefaultDeckForClass(character.classId, catalog.battleCards))
                }
                className="text-[10px] font-display uppercase text-[#C9A66B] hover:underline cursor-pointer"
              >
                Reset Standar
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
              {deckIds.map((id, idx) => {
                const card = cardMap.get(id);
                if (!card) return null;
                const meta = CATEGORY_META[card.category];
                return (
                  <div
                    key={`${id}_${idx}`}
                    className="px-2.5 py-1.5 rounded-sm border border-[#A6834B]/25 bg-[#181514] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-sm bg-[#7E2422] text-[9px] font-mono text-[#FFFDF7] shrink-0">
                        {card.energyCost}E
                      </span>
                      <span className="font-display text-xs text-[#FFFDF7] truncate">
                        {card.name}
                      </span>
                      <span className={`px-1 rounded-sm border text-[8px] font-display uppercase ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCardAt(idx)}
                      className="p-1 rounded-sm border border-[#7E2422]/60 text-[#E06D6B] hover:bg-[#551414] cursor-pointer shrink-0"
                      title="Keluarkan dari deck"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="p-3 border-t border-[#A6834B]/25 flex items-center justify-between gap-2 shrink-0">
              <span className={`text-[10px] font-quill italic ${valid ? 'text-[#A9D6B5]' : 'text-[#E06D6B]'}`}>
                {valid ? 'Deck siap tempur!' : 'Minimal 6 kartu diperlukan.'}
              </span>
              <button
                type="button"
                disabled={!valid}
                onClick={() => {
                  onSaveDeck(character.id, deckIds);
                  onClose();
                }}
                className="wax-seal-btn inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-display uppercase tracking-wider disabled:opacity-45 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Deck
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
