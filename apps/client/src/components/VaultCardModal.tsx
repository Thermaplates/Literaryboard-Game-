import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crown,
  Lock,
  Maximize2,
  RotateCw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  ELEMENT_META,
  FACTION_EDITIONS,
  getElementChain,
  getFactionEdition,
  RARITY_META,
  type CardDefinition,
  type CardRarity,
  type ElementType,
  type FactionDefinition,
} from '@aetherboard/shared';
import { CardView, ElementGlyph } from './CardView';
import { CardBackView } from './CardBackView';
import { useUiSettings } from '../contexts/UiSettingsContext';
import { CrimsonStar } from './GothicOrnaments';
import { CardRelationGraph } from './CardRelationGraph';
import { CardStatsRadar } from './CardStatsRadar';
import { sfx } from '../audio/sfx';
import { useGameSettings } from '../utils/gameSettings';

interface VaultCardModalProps {
  factions: FactionDefinition[];
  initialFactionId: string;
  onClose: () => void;
}

type DetailTab =
  | 'attribute'
  | 'skill'
  | 'synergy'
  | 'faction'
  | 'relations';
type SortKey = 'power' | 'rarity' | 'name';

const RARITY_RANK: Record<CardRarity, string> = {
  mythic: 'MIT',
  legendary: 'LEG',
  epic: 'EPI',
  rare: 'RAR',
  common: 'COM',
};

const RARITY_PIPS: Record<CardRarity, number> = {
  common: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
};

const RARITY_ORDER: Record<CardRarity, number> = {
  mythic: 5,
  legendary: 4,
  epic: 3,
  rare: 2,
  common: 1,
};

const ROW_LABEL: Record<string, string> = {
  front: 'Baris Depan',
  back: 'Baris Belakang',
  any: 'Bebas (Depan/Belakang)',
};

export function VaultCardModal({
  factions,
  initialFactionId,
  onClose,
}: VaultCardModalProps) {
  const [activeFactionId, setActiveFactionId] = useState(
    () => factions.find((f) => f.id === initialFactionId)?.id ?? factions[0]?.id ?? ''
  );
  const [viewMode, setViewMode] = useState<'grid' | 'detail'>('grid');
  const [detailTab, setDetailTab] = useState<DetailTab>('attribute');
  const [skillSlotIdx, setSkillSlotIdx] = useState<0 | 1 | 2>(0);
  const [showCardFrame, setShowCardFrame] = useState(false);
  const [cardRotY, setCardRotY] = useState(0);
  const [cardRotX, setCardRotX] = useState(0);
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const [artLightboxOpen, setArtLightboxOpen] = useState(false);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    startRotY: number;
    moved: boolean;
  } | null>(null);

  const [typeFilter, setTypeFilter] = useState<'all' | 'unit' | 'weather'>('all');
  const [rarityFilter, setRarityFilter] = useState<CardRarity | 'all'>('all');
  const [elementFilter, setElementFilter] = useState<ElementType | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('power');
  const { elementLogoUrls } = useUiSettings();
  const { fxEnabled, fullGfxEnabled } = useGameSettings();

  const activeFaction =
    factions.find((f) => f.id === activeFactionId) ?? factions[0];

  const factionElements = useMemo(() => {
    if (!activeFaction) return [] as ElementType[];
    const present = new Set<ElementType>();
    for (const c of activeFaction.cards) present.add(c.element);
    return (Object.keys(ELEMENT_META) as ElementType[]).filter((el) =>
      present.has(el)
    );
  }, [activeFaction]);

  const sortedCards = useMemo(() => {
    if (!activeFaction) return [];
    const list = activeFaction.cards.filter((c) => {
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (rarityFilter !== 'all' && (c.rarity ?? 'common') !== rarityFilter) {
        return false;
      }
      if (elementFilter !== 'all' && c.element !== elementFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'rarity') {
        const diff =
          RARITY_ORDER[b.rarity ?? 'common'] -
          RARITY_ORDER[a.rarity ?? 'common'];
        if (diff !== 0) return diff;
      }
      return b.power - a.power;
    });
  }, [activeFaction, typeFilter, rarityFilter, elementFilter, sortBy]);

  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => activeFaction?.cards[0]?.id ?? ''
  );

  useEffect(() => {
    if (!sortedCards.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(sortedCards[0]?.id ?? '');
    }
  }, [sortedCards, selectedCardId]);

  const selectedIndex = Math.max(
    0,
    sortedCards.findIndex((c) => c.id === selectedCardId)
  );
  const selectedCard: CardDefinition | null =
    sortedCards[selectedIndex] ?? sortedCards[0] ?? null;

  useEffect(() => {
    setCardRotY(0);
    setCardRotX(0);
    setIsDraggingCard(false);
    setArtLightboxOpen(false);
    return () => sfx.stopPreview();
  }, [selectedCardId, viewMode, showCardFrame]);

  const stepCard = (delta: number) => {
    if (sortedCards.length === 0) return;
    const nextIdx =
      (selectedIndex + delta + sortedCards.length) % sortedCards.length;
    setSelectedCardId(sortedCards[nextIdx].id);
    setSkillSlotIdx(0);
  };

  const selectGraphCard = (cardId: string) => {
    const owner = factions.find((faction) =>
      faction.cards.some((card) => card.id === cardId)
    );
    if (owner && owner.id !== activeFactionId) {
      setActiveFactionId(owner.id);
      setTypeFilter('all');
      setRarityFilter('all');
      setElementFilter('all');
    }
    setSelectedCardId(cardId);
    setViewMode('detail');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewMode === 'detail') {
          setViewMode('grid');
        } else {
          onClose();
        }
      } else if (viewMode === 'detail' && e.key === 'ArrowLeft') {
        if (sortedCards.length === 0) return;
        const nextIdx =
          (selectedIndex - 1 + sortedCards.length) % sortedCards.length;
        setSelectedCardId(sortedCards[nextIdx].id);
        setSkillSlotIdx(0);
      } else if (viewMode === 'detail' && e.key === 'ArrowRight') {
        if (sortedCards.length === 0) return;
        const nextIdx = (selectedIndex + 1) % sortedCards.length;
        setSelectedCardId(sortedCards[nextIdx].id);
        setSkillSlotIdx(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, selectedIndex, sortedCards, onClose]);

  if (!activeFaction) return null;

  const maxPowerInFaction = Math.max(
    1,
    ...activeFaction.cards.map((c) => c.power)
  );

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden bg-[#0E1111] text-[#FFFDF7] flex flex-col select-none"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 55% at 55% 40%, rgba(28,58,52,0.38), rgba(11,13,14,0.96) 75%)',
      }}
    >
      {/* TOP CODEX BAR */}
      <header className="shrink-0 grimoire-dialog-header safe-x-pad sm:px-6 py-1.5 sm:py-2.5 short-ls-compact-py flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {viewMode === 'detail' ? (
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A6834B]/70 bg-[#181512] hover:bg-[#27211B] px-3 py-1.5 text-xs font-bold text-[#FDE68A] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Daftar Kartu</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 text-[#D4A351] shrink-0" />
              <div className="min-w-0">
                <h2 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-none truncate">
                  Daftar Kartu Faksi
                </h2>
                <span className="hidden sm:flex items-center gap-1.5 text-[10px] font-quill italic text-[#86EFAC]/75">
                  <span>Card Codex • {activeFaction.authorName}</span>
                  <span
                    title={FACTION_EDITIONS[getFactionEdition(activeFaction)].label}
                    className={`not-italic font-sans rounded px-1.5 py-[1px] text-[8px] font-extrabold tracking-wider border ${
                      getFactionEdition(activeFaction) === 'issue_1'
                        ? 'bg-[#881337]/90 border-[#FB7185]/70 text-[#FFE4E6]'
                        : 'bg-[#261E16] border-[#A6834B]/70 text-[#FDE68A]'
                    }`}
                  >
                    {FACTION_EDITIONS[getFactionEdition(activeFaction)].badge}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Faction Pill Switcher (Grouped by Edition: Classic vs Issue #1) */}
          {viewMode === 'grid' && (
            <select
              aria-label="Pilih Faksi"
              value={activeFaction.id}
              onChange={(e) => {
                setActiveFactionId(e.target.value);
                setElementFilter('all');
              }}
              className="rounded-lg border border-[#A6834B]/70 bg-[#171A19] px-2.5 py-1 text-xs font-semibold text-[#FDE68A] focus:outline-none focus:border-[#D4A351] cursor-pointer max-w-[175px] sm:max-w-xs"
            >
              <optgroup label={FACTION_EDITIONS.issue_1.label}>
                {factions
                  .filter((f) => getFactionEdition(f) === 'issue_1')
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      [Issue #1] {f.authorName} ({f.cards.length})
                    </option>
                  ))}
              </optgroup>
              <optgroup label={FACTION_EDITIONS.classic.label}>
                {factions
                  .filter((f) => getFactionEdition(f) === 'classic')
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.authorName} ({f.cards.length})
                    </option>
                  ))}
              </optgroup>
            </select>
          )}
        </div>

        {/* Right Controls: Sort/Filters in Grid, Counter/Toggle in Detail */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {viewMode === 'grid' ? (
            <>
              <select
                aria-label="Urutkan"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-md border border-[#8F7A52]/70 bg-[#171A19] px-2 py-1 text-[11px] text-[#EAE6DF] cursor-pointer focus:outline-none"
              >
                <option value="power">Urut: Power</option>
                <option value="rarity">Urut: Rarity</option>
                <option value="name">Urut: Nama</option>
              </select>
              <select
                aria-label="Filter Rarity"
                value={rarityFilter}
                onChange={(e) =>
                  setRarityFilter(e.target.value as CardRarity | 'all')
                }
                className="hidden sm:block rounded-md border border-[#8F7A52]/70 bg-[#171A19] px-2 py-1 text-[11px] text-[#EAE6DF] cursor-pointer focus:outline-none"
              >
                <option value="all">Semua Rarity</option>
                <option value="mythic">Mitos (MIT)</option>
                <option value="legendary">Legendaris (LEG)</option>
                <option value="epic">Epik (EPI)</option>
                <option value="rare">Langka (RAR)</option>
                <option value="common">Biasa (COM)</option>
              </select>
              <select
                aria-label="Filter Tipe"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as 'all' | 'unit' | 'weather')
                }
                className="rounded-md border border-[#8F7A52]/70 bg-[#171A19] px-2 py-1 text-[11px] text-[#EAE6DF] cursor-pointer focus:outline-none"
              >
                <option value="all">Semua Tipe</option>
                <option value="unit">Unit</option>
                <option value="weather">Cuaca</option>
              </select>
            </>
          ) : (
            selectedCard && (
              <>
                <span className="hidden sm:inline text-xs font-mono text-[#D9D9D9]/80 px-2">
                  {selectedIndex + 1} / {sortedCards.length} • {activeFaction.authorName}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCardFrame((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                    showCardFrame
                      ? 'border-[#D4A351] bg-[#2B2014] text-[#FDE68A]'
                      : 'border-[#8F7A52]/60 bg-[#161918] text-[#D9D9D9] hover:border-[#D4A351]'
                  }`}
                >
                  {showCardFrame ? 'Lihat Artwork Penuh' : 'Lihat Kartu Game'}
                </button>
              </>
            )
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#551414] bg-[#1D1515] hover:bg-[#551414]/60 p-1.5 text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            title="Tutup Vault"
            aria-label="Tutup Vault"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* VIEW 1: CODEX PORTRAIT GRID (Reference Image 1) */}
      {viewMode === 'grid' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Vertical Diamond Element Filter Rail */}
          <aside className="w-14 landscape:w-32 sm:w-40 shrink-0 border-r border-[#8F7A52]/25 bg-[#0C0F0F]/80 py-2 sm:py-3 px-1.5 sm:px-3 overflow-y-auto slim-scroll relative">
            <div className="hidden landscape:block sm:block absolute left-[22px] top-6 bottom-6 w-[1px] bg-gradient-to-b from-transparent via-[#8F7A52]/45 to-transparent pointer-events-none" />
            <div className="space-y-1 sm:space-y-1.5 relative z-10">
              <button
                type="button"
                onClick={() => setElementFilter('all')}
                className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 sm:py-2 text-left transition cursor-pointer ${
                  elementFilter === 'all'
                    ? 'bg-gradient-to-r from-[#1A3B32]/90 to-transparent text-[#86EFAC] font-bold'
                    : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7]'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rotate-45 border shrink-0 transition ${
                    elementFilter === 'all'
                      ? 'bg-[#C9A66B] border-[#EFE6D5]'
                      : 'bg-[#141717] border-[#8F7A52]/70'
                  }`}
                />
                <span className="text-[11px] sm:text-xs truncate">Semua</span>
              </button>

              {factionElements.map((el) => {
                const active = elementFilter === el;
                const meta = ELEMENT_META[el];
                return (
                  <button
                    key={el}
                    type="button"
                    onClick={() => setElementFilter(el)}
                    className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 sm:py-2 text-left transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#1A3B32]/90 to-transparent text-[#FDE68A] font-bold'
                        : 'text-[#D9D9D9]/75 hover:text-[#FFFDF7]'
                    }`}
                    title={meta?.label ?? el}
                  >
                    <span
                      className={`w-2.5 h-2.5 rotate-45 border shrink-0 transition ${
                        active
                          ? 'bg-[#C9A66B] border-[#EFE6D5]'
                          : 'bg-[#141717] border-[#8F7A52]/60'
                      }`}
                    />
                    <span style={{ color: meta?.color ?? '#D4A351' }}>
                      <ElementGlyph element={el} className="w-5 h-5 shrink-0" />
                    </span>
                    <span className="hidden landscape:inline sm:inline text-[11px] sm:text-xs truncate">
                      {meta?.label ?? el}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Ornate Double-Bordered Portrait Cards Grid */}
          <main className="flex-1 min-w-0 overflow-y-auto slim-scroll p-2.5 sm:p-5">
            {sortedCards.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs font-quill italic text-[#D9D9D9]/60">
                Tidak ada kartu yang cocok dengan filter ini.
              </div>
            ) : (
              <div className="grid grid-cols-2 landscape:grid-cols-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-4 max-w-6xl mx-auto">
                {sortedCards.map((c) => {
                  const rarity: CardRarity = c.rarity ?? 'common';
                  const rank = RARITY_RANK[rarity];
                  const pips = RARITY_PIPS[rarity];
                  const elMeta = ELEMENT_META[c.element];
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCardId(c.id);
                        setDetailTab('attribute');
                        setSkillSlotIdx(0);
                        setViewMode('detail');
                      }}
                      className="group relative aspect-[3/4.1] rounded-lg p-[3px] bg-gradient-to-b from-[#9E8A61] via-[#5E523A] to-[#8F7A52] shadow-xl hover:-translate-y-1 hover:from-[#FDE68A] hover:to-[#D4A351] transition-all cursor-pointer text-left"
                    >
                      <div className="relative h-full w-full rounded-[5px] overflow-hidden border border-[#2A2419] bg-[#16191A] flex flex-col justify-between">
                        {/* Full Portrait Art */}
                        {c.artImageUrl ? (
                          <img
                            src={c.artImageUrl}
                            alt={c.name}
                            loading="lazy"
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div
                            className="absolute inset-0 flex items-center justify-center opacity-50"
                            style={{
                              background: `radial-gradient(circle at 50% 35%, ${elMeta?.color ?? '#A6834B'}44, #141617 75%)`,
                            }}
                          >
                            <span style={{ color: elMeta?.color ?? '#D4A351' }}>
                              <ElementGlyph element={c.element} className="w-12 h-12 opacity-60" />
                            </span>
                          </div>
                        )}

                        {/* Inner vignette */}
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              'linear-gradient(to bottom, rgba(12,14,15,0.55) 0%, transparent 28%, rgba(12,14,15,0.2) 55%, rgba(10,12,13,0.95) 95%)',
                          }}
                        />

                        {/* Top-Left Rarity Rank + Top-Right Faction Emblem & Special Tag */}
                        <div className="relative z-10 p-2 flex items-start justify-between gap-1">
                          <span
                            className="font-gothic text-lg sm:text-xl leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
                            style={{ color: RARITY_META[rarity].color }}
                          >
                            {rank}
                          </span>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {activeFaction.emblemImageUrl && (
                              <div
                                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full overflow-hidden bg-[#090909] border border-[#D4A351]/70 shadow-[0_3px_10px_rgba(0,0,0,0.9)] flex items-center justify-center"
                                title={`Faksi: ${activeFaction.authorName}`}
                              >
                                <img
                                  src={activeFaction.emblemImageUrl}
                                  alt={activeFaction.authorName}
                                  loading="lazy"
                                  className="w-full h-full rounded-full object-cover"
                                  draggable={false}
                                />
                              </div>
                            )}
                            {(c.ritualOnly || c.conquestOnly) && (
                              <span className="rounded bg-[#2E1065]/90 border border-[#C084FC]/70 px-1 py-0.2 text-[8px] font-bold text-[#F5D0FE]">
                                {c.ritualOnly ? 'RITUAL' : 'WILAYAH'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Bottom Stats Bar: Power + Element + Stars + Name */}
                        <div className="relative z-10 px-2 pb-2 pt-3 space-y-1">
                          <div className="flex items-end justify-between gap-1">
                            <div className="flex items-baseline gap-1 leading-none">
                              <span className="text-[8px] font-semibold uppercase text-[#D9D9D9]/75">
                                PWR
                              </span>
                              <span className="font-gothic text-lg sm:text-xl text-[#FFFDF7]">
                                {c.infinitePower ? '∞' : c.power}
                              </span>
                            </div>

                            <div className="flex flex-col items-end gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  style={{ color: elMeta?.color ?? '#D4A351' }}
                                  className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                                >
                                  <ElementGlyph
                                    element={c.element}
                                    className="w-7 h-7 sm:w-8 sm:h-8"
                                  />
                                </span>
                              </div>
                              <span className="text-xs sm:text-sm leading-none tracking-[0.06em] text-[#FDE68A] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                                {'✦'.repeat(pips)}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs font-semibold text-[#FFFDF7] truncate drop-shadow">
                            {c.name}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </main>
        </div>
      )}

      {/* VIEW 2: CHARACTER / CARD DOSSIER DETAIL (Reference Image 2) */}
      {viewMode === 'detail' && selectedCard && (() => {
        const rarity: CardRarity = selectedCard.rarity ?? 'common';
        const rank = RARITY_RANK[rarity];
        const pips = RARITY_PIPS[rarity];
        const elMeta = ELEMENT_META[selectedCard.element];
        const powerPct = selectedCard.infinitePower
          ? 100
          : Math.min(100, Math.max(8, Math.round((selectedCard.power / maxPowerInFaction) * 100)));

        const activeExtraSkills = (selectedCard.extraSkills ?? []).filter(
          (s) => s.effect !== 'none'
        );
        const extraSkillSummary =
          activeExtraSkills.length > 0
            ? ` • Skill Tambahan: ${activeExtraSkills
                .map((s) => `${s.effect.replace(/_/g, ' ')} (${s.effectValue})`)
                .join(' + ')}`
            : '';

        const skillSlots = [
          {
            label:
              activeExtraSkills.length > 0
                ? `Skill Deploy (${1 + activeExtraSkills.length}x)`
                : 'Skill Deploy',
            active: selectedCard.effect !== 'none' || activeExtraSkills.length > 0,
            icon: Swords,
            detail: `${selectedCard.description}${extraSkillSummary}`,
          },
          {
            label: 'Order (Aktif)',
            active: Boolean(
              selectedCard.orderEffect && selectedCard.orderEffect !== 'none'
            ),
            icon: Zap,
            detail:
              selectedCard.orderEffect && selectedCard.orderEffect !== 'none'
                ? `Efek Order: ${selectedCard.orderEffect.replace(/_/g, ' ')} (Nilai ${selectedCard.orderValue ?? 0})`
                : 'Kartu ini tidak memiliki skill Order manual.',
          },
          {
            label: 'Deathwish (Wasiat)',
            active: Boolean(
              selectedCard.deathwishEffect &&
                selectedCard.deathwishEffect !== 'none'
            ),
            icon: Skull,
            detail:
              selectedCard.deathwishEffect &&
              selectedCard.deathwishEffect !== 'none'
                ? `Efek Deathwish: ${selectedCard.deathwishEffect.replace(/_/g, ' ')} (Nilai ${selectedCard.deathwishValue ?? 0})`
                : 'Kartu ini tidak memiliki efek Wasiat Terakhir.',
          },
        ] as const;

        const partners = (Object.keys(ELEMENT_META) as ElementType[]).filter(
          (otherEl) => {
            const chain = getElementChain(selectedCard.element, otherEl);
            return chain?.kind === 'resonance';
          }
        );

        const activeKeywords = [
          selectedCard.shield && { label: 'Shield (SHD)', desc: 'Menangkis 1x serangan atau kutukan.' },
          selectedCard.taunt && { label: 'Taunt', desc: 'Memaksa skill target tunggal lawan menyerang unit ini lebih dulu.' },
          selectedCard.immune && { label: 'Immune (Kebal)', desc: 'Tidak bisa dipilih sebagai target langsung skill lawan.' },
          selectedCard.resilient && { label: 'Resilient (RES)', desc: 'Tetap bertahan di papan saat berganti ronde.' },
          selectedCard.overloadImmune && { label: 'Kebal Overload (STBL)', desc: 'Melindungi unit & baris dari penalti Overload.' },
          selectedCard.chronoImmune && { label: 'Kebal Chronobreak', desc: 'Tetap utuh dan tidak ter-reset saat Chronobreak memutar balik waktu.' },
          selectedCard.immortal && { label: 'Immortal (Abadi)', desc: 'Tak dapat disingkirkan oleh Scorch, Execute, Banish, Seize, Transform, maupun pergantian ronde.' },
          selectedCard.repeatOrder && { label: 'Repeat Order', desc: 'Kemampuan Order otomatis terisi ulang setiap giliran tanpa batas.' },
          selectedCard.adaptive && { label: 'Adaptasi', desc: 'Terus beradaptasi dengan menambah Power permanen tiap akhir giliran & saat diserang.' },
          selectedCard.oncePerMatch && { label: 'Sekali per Duel', desc: 'Entitas unik — kebal terhadap Seize & Transform.' },
        ].filter((k): k is { label: string; desc: string } => Boolean(k));

        return (
          <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-y-auto landscape:overflow-hidden md:overflow-hidden slim-scroll relative">
            {/* Left Diamond Sub-Tab Rail */}
            <aside className="landscape:col-span-2 md:col-span-2 shrink-0 border-b landscape:border-b-0 md:border-b-0 landscape:border-r md:border-r border-[#8F7A52]/25 bg-[#0C0F0F]/70 px-3 py-1.5 landscape:py-3 lg:py-6 flex landscape:flex-col md:flex-col items-center landscape:items-stretch md:items-stretch gap-1.5 sm:gap-2 overflow-x-auto slim-scroll relative">
              <div className="hidden landscape:block md:block absolute left-[24px] top-10 bottom-10 w-[1px] bg-gradient-to-b from-transparent via-[#8F7A52]/40 to-transparent pointer-events-none" />
              {(
                [
                  { id: 'attribute', label: 'Atribut' },
                  { id: 'skill', label: 'Skill' },
                  { id: 'synergy', label: 'Sinergi' },
                  { id: 'faction', label: 'Faksi' },
                  { id: 'relations', label: 'Relasi' },
                ] as const
              ).map((tab) => {
                const active = detailTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className={`relative z-10 flex items-center gap-2 sm:gap-2.5 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'text-[#86EFAC] bg-gradient-to-r from-[#1A3B32]/85 to-transparent'
                        : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7]'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rotate-45 border shrink-0 transition ${
                        active
                          ? 'bg-[#C9A66B] border-[#EFE6D5]'
                          : 'bg-[#141717] border-[#8F7A52]/70'
                      }`}
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </aside>

            {/* Center Character / Card Artwork Spotlight */}
            <section className="landscape:col-span-5 md:col-span-5 relative flex flex-col items-center justify-between p-2.5 sm:p-4 lg:p-6 min-h-[220px] landscape:min-h-0 md:min-h-0 shrink-0 overflow-hidden">
              {/* Prev / Next Floating Gold Diamonds */}
              <button
                type="button"
                onClick={() => stepCard(-1)}
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#141717]/80 hover:bg-[#232826] border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] cursor-pointer shadow-lg"
                title="Kartu Sebelumnya"
                aria-label="Kartu Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <button
                type="button"
                onClick={() => stepCard(1)}
                className="landscape:hidden md:hidden absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#141717]/80 hover:bg-[#232826] border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] cursor-pointer shadow-lg"
                title="Kartu Berikutnya"
                aria-label="Kartu Berikutnya"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center px-7 sm:px-9">
                {showCardFrame || !selectedCard.artImageUrl ? (
                  <div className="flex flex-col items-center justify-center gap-2 w-full">
                    <div
                      className="w-44 landscape:w-40 sm:w-52 lg:w-64 max-h-full cursor-grab active:cursor-grabbing select-none"
                      style={{ perspective: '1100px', touchAction: 'none' }}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        dragStartRef.current = {
                          x: e.clientX,
                          y: e.clientY,
                          startRotY: cardRotY,
                          moved: false,
                        };
                        setIsDraggingCard(true);
                      }}
                      onPointerMove={(e) => {
                        const start = dragStartRef.current;
                        if (!start) return;
                        const dx = e.clientX - start.x;
                        const dy = e.clientY - start.y;
                        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                          start.moved = true;
                        }
                        setCardRotY(start.startRotY + dx * 0.75);
                        setCardRotX(Math.max(-12, Math.min(12, -dy * 0.12)));
                      }}
                      onPointerUp={(e) => {
                        const start = dragStartRef.current;
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        dragStartRef.current = null;
                        setIsDraggingCard(false);
                        setCardRotX(0);
                        if (start && !start.moved) {
                          // Quick tap flips 180° smoothly between front & custom back
                          setCardRotY((prev) => Math.round(prev / 180) * 180 + 180);
                        }
                      }}
                      onPointerCancel={() => {
                        dragStartRef.current = null;
                        setIsDraggingCard(false);
                        setCardRotX(0);
                      }}
                    >
                      <div
                        className="relative w-full aspect-[3/4]"
                        style={{
                          transformStyle: 'preserve-3d',
                          willChange: 'transform',
                          transform: `rotateY(${cardRotY}deg) rotateX(${cardRotX}deg)`,
                          transition: isDraggingCard
                            ? 'none'
                            : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        {/* Front Face */}
                        <div
                          className="absolute inset-0 rounded-lg shadow-2xl"
                          style={{
                            backfaceVisibility: 'hidden',
                            WebkitBackfaceVisibility: 'hidden',
                          }}
                        >
                          <CardView
                            card={selectedCard}
                            faction={activeFaction}
                            fxEnabled={fxEnabled}
                            enableHologram={
                              fullGfxEnabled &&
                              !isDraggingCard &&
                              (rarity === 'legendary' || rarity === 'mythic')
                            }
                          />
                        </div>
                        {/* Back Face (Custom Faction Card Back) */}
                        <div
                          className="absolute inset-0 rounded-lg shadow-2xl"
                          style={{
                            transform: 'rotateY(180deg)',
                            backfaceVisibility: 'hidden',
                            WebkitBackfaceVisibility: 'hidden',
                          }}
                        >
                          <CardBackView faction={activeFaction} />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCardRotY((prev) => Math.round(prev / 180) * 180 + 180)
                      }
                      className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#C9A66B]/55 bg-[#161413] hover:border-[#C9A66B] hover:bg-[#221D19] px-3 py-1 font-display uppercase tracking-[0.12em] text-[10px] text-[#EFE6D5] transition cursor-pointer"
                      title="Putar kartu depan / belakang (atau geser kartu)"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Putar Kartu (Geser / Tap)</span>
                    </button>
                  </div>
                ) : (
                  <div className="relative w-full h-full max-h-[360px] sm:max-h-[460px] landscape:max-h-[calc(100vh-145px)] lg:max-h-[calc(100vh-170px)] flex items-center justify-center group">
                    <img
                      src={selectedCard.artImageUrl}
                      alt={selectedCard.name}
                      onClick={() => setArtLightboxOpen(true)}
                      title="Klik untuk memperbesar gambar orisinal"
                      className="h-full max-h-full w-auto max-w-full rounded-xl object-contain drop-shadow-[0_18px_38px_rgba(0,0,0,0.9)] border border-[#8F7A52]/45 cursor-zoom-in transition-transform duration-200 hover:scale-[1.02]"
                    />
                    {activeFaction.emblemImageUrl && (
                      <div
                        className="pointer-events-none absolute top-2.5 right-2.5 w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden bg-[#090909] border border-[#D4A351]/75 shadow-[0_4px_14px_rgba(0,0,0,0.95)] flex items-center justify-center"
                        title={`Faksi: ${activeFaction.authorName}`}
                      >
                        <img
                          src={activeFaction.emblemImageUrl}
                          alt={activeFaction.authorName}
                          className="w-full h-full rounded-full object-cover"
                          draggable={false}
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setArtLightboxOpen(true)}
                      className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-[#0D1010]/85 hover:bg-[#1E2221] border border-[#D4A351]/60 px-2 py-1 text-[10px] font-semibold text-[#FDE68A] opacity-85 group-hover:opacity-100 transition cursor-pointer"
                      title="Perbesar Gambar Orisinal"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>Perbesar</span>
                    </button>
                  </div>
                )}
              </div>

              {artLightboxOpen && selectedCard.artImageUrl && (
                <div
                  className="fixed inset-0 z-[120] grimoire-backdrop flex items-center justify-center p-4 cursor-zoom-out"
                  onClick={() => setArtLightboxOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setArtLightboxOpen(false)}
                    className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#171515]/90 border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] hover:bg-[#2A231E] cursor-pointer"
                    aria-label="Tutup perbesaran gambar"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <img
                    src={selectedCard.artImageUrl}
                    alt={selectedCard.name}
                    className="max-h-[92vh] max-w-[94vw] rounded-xl object-contain shadow-2xl border border-[#D4A351]/50"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              )}

              {selectedCard.playSfxUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedCard.playSfxUrl) {
                      sfx.previewUrl(selectedCard.playSfxUrl);
                    }
                  }}
                  className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[#A6834B]/70 bg-[#171512]/90 px-3 py-1.5 text-xs font-semibold text-[#FDE68A] transition hover:border-[#FDE68A] hover:bg-[#27211B] cursor-pointer"
                  aria-label={`Putar suara ${selectedCard.name}`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Putar Suara Kartu
                </button>
              )}

              {/* Atmospheric Quote Strip at Bottom of Artwork */}
              <div className="relative z-10 mt-1.5 sm:mt-3 max-w-md text-center px-3 py-1.5 rounded-xl bg-[#0D1010]/75 border border-[#8F7A52]/30 short-ls-hide lg:block">
                <p className="font-quill italic text-xs sm:text-sm text-[#EAE6DF] leading-snug line-clamp-2">
                  “{selectedCard.description}”
                </p>
              </div>
            </section>

            {/* Right Aged Parchment Dossier Sheet (Reference Image 2) */}
            <section className="landscape:col-span-5 md:col-span-5 relative flex items-center justify-center p-2 sm:p-4 landscape:pr-11 md:pr-12 min-h-0 shrink-0 landscape:h-full md:h-full landscape:overflow-hidden md:overflow-hidden">
              {/* Right Floating Next Arrow (Landscape & Desktop) */}
              <button
                type="button"
                onClick={() => stepCard(1)}
                className="hidden landscape:flex md:flex absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#141717]/80 hover:bg-[#232826] border border-[#D4A351]/70 items-center justify-center text-[#FDE68A] cursor-pointer shadow-lg"
                title="Kartu Berikutnya"
                aria-label="Kartu Berikutnya"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              {/* Stacked Obsidian-Gold Backing + Dark Gothic Dossier Card */}
              <div className="relative w-full max-w-md h-auto landscape:h-full md:h-full landscape:max-h-full md:max-h-full lg:max-h-[540px] flex flex-col">
                <div className="hidden sm:block absolute -inset-1 rotate-1 rounded-xl bg-[#A6834B]/15 pointer-events-none" />
                <div className="relative flex-1 min-h-0 rounded-xl border-2 border-[#A6834B]/80 bg-gradient-to-b from-[#1B1716] via-[#151313] to-[#110F10] shadow-2xl flex flex-col justify-between overflow-hidden text-[#FFFDF7]">
                  {/* Gold Wax Seal Top-Left + Header Name + Serif Rarity */}
                  <div className="shrink-0 px-3 py-2 lg:px-4 lg:pt-3.5 lg:pb-2.5 border-b border-[#3C3C3C] bg-[#1E1816] flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      {elementLogoUrls?.[selectedCard.element] ? (
                        <img
                          src={elementLogoUrls[selectedCard.element]}
                          alt={elMeta?.label ?? selectedCard.element}
                          title={elMeta?.label ?? selectedCard.element}
                          className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                          draggable={false}
                        />
                      ) : (
                        <div
                          className="w-11 h-11 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-full bg-gradient-to-br from-[#FDE68A] via-[#C69C43] to-[#785719] border-2 border-[#FFFDF7]/50 shadow-lg flex items-center justify-center shrink-0"
                          title={elMeta?.label ?? selectedCard.element}
                        >
                          <span className="text-[#1A1309]">
                            <ElementGlyph element={selectedCard.element} className="w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10" />
                          </span>
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-gothic text-lg sm:text-xl lg:text-2xl text-[#FFFDF7] leading-tight truncate">
                          {selectedCard.name}
                        </h3>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#D9D9D9]/80">
                          <span className="text-sm sm:text-base tracking-widest text-[#FDE68A] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                            {'✦'.repeat(pips)}
                          </span>
                          <span>• {elMeta?.label ?? selectedCard.element}</span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className="font-gothic text-xl sm:text-2xl lg:text-3xl leading-none font-bold drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]"
                        style={{ color: RARITY_META[rarity].color }}
                      >
                        {rank}
                      </div>
                      <div className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider text-[#D9D9D9]/70">
                        {RARITY_META[rarity].label}
                      </div>
                    </div>
                  </div>

                  {/* Power Gauge Strip */}
                  <div className="shrink-0 px-3 py-1.5 lg:px-4 lg:py-2 border-b border-[#2C2828] bg-[#141313]/85 space-y-1">
                    <div className="flex items-baseline justify-between text-xs font-bold">
                      <span className="text-[#D9D9D9]">
                        Power{' '}
                        <span className="font-gothic text-base lg:text-lg text-[#FDE68A]">
                          {selectedCard.infinitePower ? '∞' : selectedCard.power}
                        </span>
                        <span className="text-[#D9D9D9]/55 font-normal">
                          {' '}
                          / {maxPowerInFaction}
                        </span>
                      </span>
                      <span className="text-[10px] text-[#A6834B] uppercase tracking-wider">
                        {selectedCard.type === 'weather' ? 'Kartu Cuaca' : 'Unit Tempur'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#2A2626] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7E2422] via-[#B45309] to-[#D4A351]"
                        style={{ width: `${powerPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Dark Gothic Body Content */}
                  <div className="flex-1 min-h-0 overflow-y-auto slim-scroll px-3 py-2 lg:px-4 lg:py-3 space-y-2.5 lg:space-y-3 text-xs">
                    {detailTab === 'attribute' && (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-[#D4A351]">
                            <CrimsonStar className="w-2 h-2" />
                            <span>Atribut</span>
                          </div>
                          <div className="divide-y divide-[#2C2828] rounded-lg border border-[#3C3C3C] bg-[#141313]/90 px-3 py-1">
                            <div className="py-1 flex justify-between">
                              <span className="text-[#D9D9D9]/70">Power Dasar</span>
                              <span className="font-mono font-bold text-[#FDE68A]">
                                {selectedCard.infinitePower ? '∞ (Tak Terbatas)' : selectedCard.power}
                              </span>
                            </div>
                            <div className="py-1 flex justify-between">
                              <span className="text-[#D9D9D9]/70">Posisi Baris</span>
                              <span className="font-semibold text-[#FFFDF7]">
                                {ROW_LABEL[selectedCard.row] ?? selectedCard.row}
                              </span>
                            </div>
                            <div className="py-1 flex justify-between">
                              <span className="text-[#D9D9D9]/70">Armor Awal</span>
                              <span className="font-mono font-bold text-[#7DD3FC]">
                                {selectedCard.armor ?? 0}
                              </span>
                            </div>
                            <div className="py-1 flex justify-between">
                              <span className="text-[#D9D9D9]/70">Nilai Efek</span>
                              <span className="font-mono font-bold text-[#FFFDF7]">
                                {selectedCard.effectValue || 0}
                              </span>
                            </div>
                          </div>
                        </div>

                        {selectedCard.lore && (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-[#D4A351]">
                              <CrimsonStar className="w-2 h-2" />
                              <span>Biografi &amp; Latar Belakang</span>
                            </div>
                            <div className="rounded-lg border border-[#A6834B]/45 bg-gradient-to-b from-[#1E1915]/95 to-[#141212]/95 px-3 py-2.5">
                              <p className="font-quill italic text-xs text-[#F3EDE2] leading-relaxed">
                                {selectedCard.lore}
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-[#D4A351]">
                            <CrimsonStar className="w-2 h-2" />
                            <span>Radar Atribut · Skala Relatif 0–5</span>
                          </div>
                          <CardStatsRadar
                            factions={factions}
                            cardId={selectedCard.id}
                            showHeader={false}
                            showRawStats={false}
                          />
                        </div>

                        {/* 3-Slot Skill Boxes */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-[#D4A351]">
                            <CrimsonStar className="w-2 h-2" />
                            <span>Skill ({skillSlots[skillSlotIdx].label})</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {skillSlots.map((slot, idx) => {
                              const Icon = slot.icon;
                              const isPicked = skillSlotIdx === idx;
                              return (
                                <button
                                  key={slot.label}
                                  type="button"
                                  onClick={() => setSkillSlotIdx(idx as 0 | 1 | 2)}
                                  className={`relative rounded-lg border py-2 flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                                    isPicked
                                      ? 'border-[#C9A66B] bg-[#241414] text-[#FFFDF7]'
                                      : slot.active
                                        ? 'border-[#551414] bg-[#1C1717] text-[#EAE6DF] hover:border-[#A6834B]'
                                        : 'border-[#2C2828] bg-[#121111] text-[#7A7570]'
                                  }`}
                                >
                                  {slot.active ? (
                                    <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#FDE68A]" />
                                  ) : (
                                    <Lock className="w-4 h-4 opacity-60" />
                                  )}
                                  <span className="text-[9px] font-bold leading-none">
                                    {idx === 0 ? 'Deploy' : idx === 1 ? 'Order' : 'Deathwish'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="rounded-lg bg-[#141313]/95 border border-[#3C3C3C] p-2.5 text-[11px] text-[#EAE6DF] leading-snug">
                            {skillSlots[skillSlotIdx].detail}
                          </p>
                        </div>
                      </>
                    )}

                    {detailTab === 'skill' && (
                      <div className="space-y-2">
                        {skillSlots.map((slot) => (
                          <div
                            key={slot.label}
                            className="rounded-lg border border-[#3C3C3C] bg-[#141313]/90 p-2.5 space-y-0.5"
                          >
                            <div className="font-bold text-[#FDE68A] flex items-center justify-between">
                              <span>{slot.label}</span>
                              <span
                                className={`text-[10px] uppercase font-bold ${
                                  slot.active ? 'text-[#86EFAC]' : 'text-[#D9D9D9]/45'
                                }`}
                              >
                                {slot.active ? 'Aktif' : 'Tidak Ada'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#D9D9D9]/85 leading-snug">
                              {slot.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {detailTab === 'synergy' && (
                      <div className="space-y-2.5">
                        <div className="rounded-lg border border-[#A6834B]/50 bg-[#141313]/90 p-2.5 space-y-1">
                          <div className="font-bold text-[#FDE68A] flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-[#D4A351]" />
                            <span>Reaksi Elemen ({elMeta?.label ?? selectedCard.element})</span>
                          </div>
                          <p className="text-[11px] text-[#D9D9D9]/85">
                            Bersebelahan elemen sama memberi <strong className="text-[#86EFAC]">+2 Spatial Link</strong>; bersebelahan dengan{' '}
                            <strong className="text-[#FDE68A]">
                              {partners.length > 0
                                ? partners.map((p) => ELEMENT_META[p]?.label ?? p).join(', ')
                                : 'elemen komplementer'}
                            </strong>{' '}
                            memberi <strong className="text-[#7DD3FC]">+1 Resonance</strong>.
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="font-bold text-[11px] text-[#D4A351] uppercase tracking-wider">
                            Keyword &amp; Status Aktif
                          </div>
                          {activeKeywords.length === 0 ? (
                            <p className="text-[11px] italic text-[#D9D9D9]/60">
                              Unit ini tidak memiliki keyword pertahanan tambahan.
                            </p>
                          ) : (
                            activeKeywords.map((kw) => (
                              <div
                                key={kw.label}
                                className="rounded-lg border border-[#3C3C3C] bg-[#141313]/90 p-2 flex items-start gap-2"
                              >
                                <Shield className="w-3.5 h-3.5 text-[#86EFAC] shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold text-[#FFFDF7]">{kw.label}</div>
                                  <div className="text-[10px] text-[#D9D9D9]/75">{kw.desc}</div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {detailTab === 'faction' && (
                      <div className="space-y-2.5">
                        <CardStatsRadar
                          factions={factions}
                          factionId={activeFaction.id}
                        />
                        <div className="rounded-lg border border-[#3C3C3C] bg-[#141313]/90 p-2.5 space-y-1">
                          <div className="font-gothic text-lg text-[#FDE68A]">
                            {activeFaction.authorName}
                          </div>
                          <div className="text-[10px] font-quill italic text-[#D4A351]">
                            {activeFaction.universeTitle}
                          </div>
                          <p className="text-[11px] text-[#D9D9D9]/85 leading-snug">
                            {activeFaction.description}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#A6834B]/50 bg-[#141313]/90 p-2.5 space-y-1">
                          <div className="font-bold text-[#FDE68A] flex items-center gap-1">
                            <Crown className="w-3.5 h-3.5 text-[#D4A351]" />
                            <span>Leader: {activeFaction.leader.skillName}</span>
                          </div>
                          <p className="text-[11px] text-[#D9D9D9]/85 leading-snug">
                            {activeFaction.leader.description}
                          </p>
                        </div>
                        <CardRelationGraph
                          factions={factions}
                          factionId={activeFaction.id}
                          compact
                          onSelectCard={selectGraphCard}
                        />
                      </div>
                    )}

                    {detailTab === 'relations' && selectedCard && (
                      <CardRelationGraph
                        factions={factions}
                        cardId={selectedCard.id}
                        compact
                        onSelectCard={selectGraphCard}
                      />
                    )}

                  </div>

                  {/* Bottom Dark Gothic Navigation Buttons */}
                  <div className="shrink-0 px-3 py-2 lg:px-4 lg:py-3 border-t border-[#3C3C3C] grid grid-cols-2 gap-2.5 bg-[#141313]">
                    <button
                      type="button"
                      onClick={() => stepCard(-1)}
                      className="rounded-lg bg-[#1C1818] hover:bg-[#2A221C] border border-[#A6834B]/70 py-1.5 lg:py-2 text-xs font-bold text-[#FDE68A] cursor-pointer shadow transition"
                    >
                      ← Sebelumnya
                    </button>
                    <button
                      type="button"
                      onClick={() => stepCard(1)}
                      className="rounded-lg bg-gradient-to-r from-[#7E2422] to-[#92400E] hover:brightness-110 border border-[#D4A351] py-1.5 lg:py-2 text-xs font-bold text-[#FFFDF7] cursor-pointer shadow transition"
                    >
                      Berikutnya →
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        );
      })()}
    </div>
  );
}
