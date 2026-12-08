import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CloudRain,
  Eye,
  Flame,
  Layers,
  Minus,
  Plus,
  Radio,
  Search,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  COSMIC_ANOMALIES,
  ELEMENT_META,
  ENVIRONMENT_EVENT_CATALOG,
  RARITY_META,
  THERE_IS_NO_GOD_CARD_ID,
  getFactionApexCards,
  isRitualOnlyCard,
  type CardDefinition,
  type CardRarity,
  type ClientGameState,
  type CosmicAnomalyId,
  type ElementType,
  type FactionDefinition,
  type WeatherType,
} from '@aetherboard/shared';
import { ElementGlyph } from './CardView';

interface PracticeDeckModalProps {
  open: boolean;
  state: ClientGameState;
  onClose: () => void;
  onApplyConfig: (config: {
    isPractice: boolean;
    practiceCustomDeck: string[];
    enableThereIsNoGod: boolean;
    forcedWeather: WeatherType | null;
    forcedCosmicAnomaly: CosmicAnomalyId | null;
    forcedEnvironmentEvent: string | null;
  }) => void;
}

const WEATHER_OPTIONS: Array<{ value: WeatherType | ''; label: string }> = [
  { value: '', label: 'Normal / Acak' },
  { value: 'frost', label: 'Frost (Salju Beku)' },
  { value: 'storm', label: 'Storm (Badai Petir)' },
  { value: 'bloodmoon', label: 'Bloodmoon (Bulan Darah)' },
  { value: 'corrosion', label: 'Corrosion (Korosi Racun)' },
  { value: 'eclipse', label: 'Eclipse (Gerhana)' },
  { value: 'rally', label: 'Rally (Kobaran Tempur)' },
];

const SAVED_DECKS_STORAGE_KEY = 'aetherboard_practice_decks_v1';
const MAX_SAVED_DECKS = 12;

interface SavedPracticeDeck {
  id: string;
  name: string;
  cardIds: string[];
  updatedAt: number;
}

function isSavedPracticeDeck(value: unknown): value is SavedPracticeDeck {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'cardIds' in value &&
    Array.isArray(value.cardIds) &&
    value.cardIds.every((id) => typeof id === 'string') &&
    'updatedAt' in value &&
    typeof value.updatedAt === 'number'
  );
}

export function PracticeDeckModal({
  open,
  state,
  onClose,
  onApplyConfig,
}: PracticeDeckModalProps) {
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>(
    state.config.practiceCustomDeck ? [...state.config.practiceCustomDeck] : []
  );
  const [search, setSearch] = useState('');
  const [factionFilter, setFactionFilter] = useState<string>('all');
  const [elementFilter, setElementFilter] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [enableTng, setEnableTng] = useState<boolean>(
    Boolean(state.config.enableThereIsNoGod)
  );
  const [forcedWeather, setForcedWeather] = useState<WeatherType | ''>(
    state.config.forcedWeather ?? ''
  );
  const [forcedAnomaly, setForcedAnomaly] = useState<CosmicAnomalyId | ''>(
    state.config.forcedCosmicAnomaly ?? ''
  );
  const [forcedEvent, setForcedEvent] = useState<string>(
    state.config.forcedEnvironmentEvent ?? ''
  );
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'deck'>('catalog');
  const [savedDecks, setSavedDecks] = useState<SavedPracticeDeck[]>([]);
  const [selectedSavedDeckId, setSelectedSavedDeckId] = useState('');
  const [editingSavedDeckId, setEditingSavedDeckId] = useState('');
  const [savedDeckName, setSavedDeckName] = useState('');
  const [savedDeckNotice, setSavedDeckNotice] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    setSelectedCardIds(
      state.config.practiceCustomDeck ? [...state.config.practiceCustomDeck] : []
    );
    setEnableTng(Boolean(state.config.enableThereIsNoGod));
    setForcedWeather(state.config.forcedWeather ?? '');
    setForcedAnomaly(state.config.forcedCosmicAnomaly ?? '');
    setForcedEvent(state.config.forcedEnvironmentEvent ?? '');
  }, [
    open,
    state.config.practiceCustomDeck,
    state.config.enableThereIsNoGod,
    state.config.forcedWeather,
    state.config.forcedCosmicAnomaly,
    state.config.forcedEnvironmentEvent,
  ]);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = window.localStorage.getItem(SAVED_DECKS_STORAGE_KEY);
      if (!raw) {
        setSavedDecks([]);
        setSavedDeckNotice(null);
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        setSavedDecks([]);
        setSavedDeckNotice('Data dek tersimpan tidak valid.');
        return;
      }
      const validDecks = parsed.filter(isSavedPracticeDeck);
      setSavedDecks(validDecks.slice(0, MAX_SAVED_DECKS));
      setSavedDeckNotice(
        validDecks.length === parsed.length
          ? null
          : 'Sebagian data dek tersimpan tidak valid dan diabaikan.'
      );
    } catch {
      setSavedDecks([]);
      setSavedDeckNotice('Dek tersimpan tidak dapat dibaca dari browser.');
    }
  }, [open]);

  const allCards = useMemo(() => {
    const list: Array<{ card: CardDefinition; faction: FactionDefinition }> = [];
    const seen = new Set<string>();
    for (const f of Object.values(state.factionsSnapshot)) {
      if (f.id === 'npc_goblin_horde') continue;
      for (const card of f.cards) {
        if (!seen.has(card.id)) {
          seen.add(card.id);
          list.push({ card, faction: f });
        }
      }
    }
    return list;
  }, [state.factionsSnapshot]);

  const cardLookup = useMemo(() => {
    const map = new Map<string, { card: CardDefinition; faction: FactionDefinition }>();
    for (const entry of allCards) {
      map.set(entry.card.id, entry);
    }
    return map;
  }, [allCards]);

  const countByCardId = useMemo(() => {
    const map = new Map<string, number>();
    for (const id of selectedCardIds) {
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [selectedCardIds]);

  const filteredCards = useMemo(() => {
    return allCards.filter(({ card, faction }) => {
      if (factionFilter !== 'all' && faction.id !== factionFilter) return false;
      if (elementFilter !== 'all' && card.element !== elementFilter) return false;
      if (rarityFilter !== 'all' && (card.rarity ?? 'common') !== rarityFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = card.name.toLowerCase().includes(q);
        const matchDesc = (card.description || '').toLowerCase().includes(q);
        const matchFaction = (faction.universeTitle || '').toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchFaction) return false;
      }
      return true;
    });
  }, [allCards, factionFilter, elementFilter, rarityFilter, search]);

  const inspectedEntry = useMemo(() => {
    if (inspectedCardId && cardLookup.has(inspectedCardId)) {
      return cardLookup.get(inspectedCardId)!;
    }
    return filteredCards[0] ?? allCards[0] ?? null;
  }, [inspectedCardId, cardLookup, filteredCards, allCards]);

  const selectedSummary = useMemo(() => {
    const grouped: Array<{
      cardId: string;
      count: number;
      entry: { card: CardDefinition; faction: FactionDefinition } | undefined;
    }> = [];
    const order: string[] = [];
    for (const id of selectedCardIds) {
      if (!order.includes(id)) order.push(id);
    }
    for (const id of order) {
      grouped.push({
        cardId: id,
        count: countByCardId.get(id) ?? 0,
        entry: cardLookup.get(id),
      });
    }
    return grouped;
  }, [selectedCardIds, countByCardId, cardLookup]);

  if (!open) return null;

  const addCardCopy = (card: CardDefinition) => {
    if (isRitualOnlyCard(card)) return;
    if (selectedCardIds.length >= 40) return;
    const current = countByCardId.get(card.id) ?? 0;
    const maxCopy = card.oncePerMatch || card.id === THERE_IS_NO_GOD_CARD_ID ? 1 : 3;
    if (current >= maxCopy) return;
    setSelectedCardIds([...selectedCardIds, card.id]);
    setInspectedCardId(card.id);
  };

  const removeCardCopy = (cardId: string) => {
    const idx = selectedCardIds.lastIndexOf(cardId);
    if (idx === -1) return;
    const next = [...selectedCardIds];
    next.splice(idx, 1);
    setSelectedCardIds(next);
  };

  const handleCardTileClick = (card: CardDefinition) => {
    setInspectedCardId(card.id);
    if (isRitualOnlyCard(card)) return;
    const current = countByCardId.get(card.id) ?? 0;
    if (current === 0) {
      addCardCopy(card);
    } else {
      removeCardCopy(card.id);
    }
  };

  const handleApply = () => {
    onApplyConfig({
      isPractice: true,
      practiceCustomDeck: selectedCardIds,
      enableThereIsNoGod: enableTng,
      forcedWeather: forcedWeather ? forcedWeather : null,
      forcedCosmicAnomaly: forcedAnomaly ? forcedAnomaly : null,
      forcedEnvironmentEvent: forcedEvent ? forcedEvent : null,
    });
    onClose();
  };

  const persistSavedDecks = (nextDecks: SavedPracticeDeck[]): boolean => {
    try {
      window.localStorage.setItem(
        SAVED_DECKS_STORAGE_KEY,
        JSON.stringify(nextDecks)
      );
      setSavedDecks(nextDecks);
      setSavedDeckNotice(null);
      return true;
    } catch {
      setSavedDeckNotice('Dek tidak dapat disimpan di penyimpanan browser.');
      return false;
    }
  };

  const loadSavedDeck = () => {
    const savedDeck = savedDecks.find(
      (deck) => deck.id === selectedSavedDeckId
    );
    if (!savedDeck) return;

    const nextCardIds: string[] = [];
    const counts = new Map<string, number>();
    for (const cardId of savedDeck.cardIds) {
      const card = cardLookup.get(cardId)?.card;
      if (!card || isRitualOnlyCard(card) || nextCardIds.length >= 40) continue;
      const count = counts.get(cardId) ?? 0;
      const maxCopy =
        card.oncePerMatch || card.id === THERE_IS_NO_GOD_CARD_ID ? 1 : 3;
      if (count >= maxCopy) continue;
      nextCardIds.push(cardId);
      counts.set(cardId, count + 1);
    }

    setSelectedCardIds(nextCardIds);
    setSavedDeckName(savedDeck.name);
    setEditingSavedDeckId(savedDeck.id);
    setSavedDeckNotice(
      nextCardIds.length === savedDeck.cardIds.length
        ? `Dek "${savedDeck.name}" berhasil dimuat.`
        : 'Sebagian kartu tidak tersedia atau melewati batas dek dan tidak dimuat.'
    );
  };

  const saveCurrentDeck = () => {
    const name = savedDeckName.trim().slice(0, 32);
    if (!name) {
      setSavedDeckNotice('Masukkan nama dek terlebih dahulu.');
      return;
    }
    if (selectedCardIds.length === 0) {
      setSavedDeckNotice('Tambahkan kartu sebelum menyimpan dek.');
      return;
    }

    const existingIndex = savedDecks.findIndex(
      (deck) => deck.id === editingSavedDeckId
    );
    if (existingIndex < 0 && savedDecks.length >= MAX_SAVED_DECKS) {
      setSavedDeckNotice(`Maksimal ${MAX_SAVED_DECKS} dek tersimpan.`);
      return;
    }

    const id =
      existingIndex >= 0
        ? savedDecks[existingIndex].id
        : `practice_deck_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const deck: SavedPracticeDeck = {
      id,
      name,
      cardIds: [...selectedCardIds],
      updatedAt: Date.now(),
    };
    const nextDecks =
      existingIndex >= 0
        ? savedDecks.map((saved, index) =>
            index === existingIndex ? deck : saved
          )
        : [deck, ...savedDecks];

    if (persistSavedDecks(nextDecks)) {
      setSelectedSavedDeckId(id);
      setEditingSavedDeckId(id);
      setSavedDeckName(name);
      setSavedDeckNotice(`Dek "${name}" berhasil disimpan.`);
    }
  };

  const deleteSelectedDeck = () => {
    const deck = savedDecks.find(
      (saved) => saved.id === selectedSavedDeckId
    );
    if (!deck) return;
    const nextDecks = savedDecks.filter(
      (saved) => saved.id !== selectedSavedDeckId
    );
    if (persistSavedDecks(nextDecks)) {
      if (editingSavedDeckId === deck.id) {
        setEditingSavedDeckId('');
        setSavedDeckName('');
      }
      setSelectedSavedDeckId('');
      setSavedDeckNotice(`Dek "${deck.name}" dihapus.`);
    }
  };

  const applyPresetOuterPantheon = () => {
    const apexEntries = getFactionApexCards(state.factionsSnapshot);
    const picked: string[] = [];
    const seen = new Set<string>();

    const tngCard = allCards.find(({ card }) => card.id === THERE_IS_NO_GOD_CARD_ID);
    if (tngCard) {
      picked.push(tngCard.card.id);
      seen.add(tngCard.card.id);
    }

    for (const apex of apexEntries) {
      if (picked.length >= 16) break;
      if (!seen.has(apex.cardId)) {
        picked.push(apex.cardId);
        seen.add(apex.cardId);
      }
    }

    for (const { card } of allCards) {
      if (picked.length >= 20) break;
      if (isRitualOnlyCard(card) || seen.has(card.id)) continue;
      if (card.rarity === 'mythic' || card.power >= 120) {
        picked.push(card.id);
        seen.add(card.id);
      }
    }

    setSelectedCardIds(picked.slice(0, 40));
    setEnableTng(true);
  };

  const applyPresetApex = () => {
    const apex = allCards
      .filter(
        ({ card }) =>
          !isRitualOnlyCard(card) &&
          (card.rarity === 'mythic' || card.rarity === 'legendary')
      )
      .map(({ card }) => card.id)
      .slice(0, 18);
    setSelectedCardIds(apex);
  };

  const renderCardPreviewPanel = () => {
    if (!inspectedEntry) return null;
    const { card, faction } = inspectedEntry;
    const rMeta = RARITY_META[card.rarity ?? 'common'] ?? RARITY_META.common;
    const elMeta = ELEMENT_META[card.element] ?? { label: card.element, color: '#D4A351' };
    const count = countByCardId.get(card.id) ?? 0;
    const isRitual = isRitualOnlyCard(card);

    return (
      <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-2.5">
        <div className="flex gap-2.5">
          <div
            className="w-20 h-28 shrink-0 rounded-md overflow-hidden border relative bg-[#141313]"
            style={{
              borderColor: rMeta.borderColor,
              background: `radial-gradient(circle at 50% 35%, ${faction.accentColor}35 0%, ${faction.themeColor} 65%, #141313 100%)`,
            }}
          >
            {card.artImageUrl ? (
              <img
                src={card.artImageUrl}
                alt={card.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center opacity-50" style={{ color: elMeta.color }}>
                <ElementGlyph element={card.element} className="w-8 h-8" />
              </div>
            )}
            <div className="absolute top-1 right-1 px-1.5 py-0.2 rounded bg-[#141313]/90 border border-[#A6834B] font-mono text-[11px] font-black text-[#FDE68A]">
              {card.infinitePower ? '∞' : card.power}
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              <span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded border"
                style={{
                  color: rMeta.color,
                  borderColor: `${rMeta.borderColor}66`,
                  backgroundColor: `${rMeta.borderColor}18`,
                }}
              >
                {rMeta.badge}
              </span>
              <span
                className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#141313] border border-[#3C3C3C]"
                style={{ color: elMeta.color }}
              >
                <ElementGlyph element={card.element} className="w-2.5 h-2.5" />
                {elMeta.label}
              </span>
            </div>

            <h4 className="font-gothic text-base text-[#FFFDF7] leading-tight">
              {card.name}
            </h4>
            <div className="text-[10px] text-[#A3A3A3] truncate">
              {faction.universeTitle} • Baris {card.row === 'any' ? 'Bebas' : card.row === 'front' ? 'Depan' : 'Belakang'}
            </div>

            <div className="flex flex-wrap gap-1 pt-0.5">
              {card.shield && (
                <span className="inline-flex items-center gap-0.5 text-[9px] px-1 rounded bg-[#0369A1]/30 text-[#7DD3FC] border border-[#38BDF8]/40">
                  <Shield className="w-2.5 h-2.5" /> Shield
                </span>
              )}
              {card.immune && (
                <span className="text-[9px] px-1 rounded bg-[#1E293B] text-[#E2E8F0] border border-[#64748B]/40">
                  Immune
                </span>
              )}
              {card.resilient && (
                <span className="text-[9px] px-1 rounded bg-[#166534]/30 text-[#86EFAC] border border-[#22C55E]/40">
                  Resilient
                </span>
              )}
              {card.orderEffect && card.orderEffect !== 'none' && (
                <span className="inline-flex items-center gap-0.5 text-[9px] px-1 rounded bg-[#A6834B]/25 text-[#FDE68A] border border-[#D4A351]/50">
                  <Zap className="w-2.5 h-2.5" /> Order
                </span>
              )}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-[#D9D9D9]/90 leading-relaxed">
          {card.description || 'Unit Tempur.'}
        </p>

        {isRitual ? (
          <div className="rounded bg-[#2D1B36]/80 border border-[#C084FC]/60 px-2.5 py-1.5 text-[10px] text-[#F3E8FF]">
            ✦ Kartu Ritual Outer Pantheon: Tidak bisa dimasukkan manual ke dek — otomatis terbuka via tombol <strong>∞ PANGGIL THE NULL</strong> saat Loop Abadi There is No God aktif & Segel Pantheon terkumpul!
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#3C3C3C]/60">
            <span className="text-[11px] text-[#D9D9D9]">
              Di Dek: <strong className="font-mono text-[#FDE68A]">{count}</strong>
              {card.oncePerMatch || card.id === THERE_IS_NO_GOD_CARD_ID ? ' / 1' : ' / 3'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={count <= 0}
                onClick={() => removeCardCopy(card.id)}
                className="p-1 rounded bg-[#2B1414] border border-[#7E2422] text-[#FCA5A5] disabled:opacity-35 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={
                  selectedCardIds.length >= 40 ||
                  count >= (card.oncePerMatch || card.id === THERE_IS_NO_GOD_CARD_ID ? 1 : 3)
                }
                onClick={() => addCardCopy(card)}
                className="px-2 py-1 rounded bg-[#B45309] hover:bg-[#D97706] text-[#FFFDF7] text-[11px] font-bold disabled:opacity-35 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Tambah
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDeckTray = () => (
    <div className="flex flex-col gap-2">
      <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-semibold text-[#D9D9D9]">
          <span>Dek Tersimpan</span>
          <span className="font-mono text-[#A3A3A3]">
            {savedDecks.length}/{MAX_SAVED_DECKS}
          </span>
        </div>
        <div className="flex gap-1">
          <select
            aria-label="Pilih dek tersimpan"
            value={selectedSavedDeckId}
            onChange={(event) => {
              const nextId = event.target.value;
              setSelectedSavedDeckId(nextId);
              if (nextId !== editingSavedDeckId) {
                setEditingSavedDeckId('');
                setSavedDeckName('');
              }
            }}
            className="min-w-0 flex-1 rounded bg-[#1C1814] border border-[#3C3C3C] px-1.5 py-1 text-[10px] text-[#FFFDF7]"
          >
            <option value="">Pilih dek...</option>
            {savedDecks.map((deck) => (
              <option key={deck.id} value={deck.id}>
                {deck.name} ({deck.cardIds.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedSavedDeckId}
            onClick={loadSavedDeck}
            className="rounded border border-[#D4A351]/50 px-2 text-[10px] font-semibold text-[#FDE68A] disabled:opacity-35 cursor-pointer"
          >
            Muat
          </button>
          <button
            type="button"
            disabled={!selectedSavedDeckId}
            onClick={deleteSelectedDeck}
            aria-label="Hapus dek tersimpan"
            className="rounded border border-[#7E2422]/70 px-1.5 text-[#FCA5A5] disabled:opacity-35 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
        <div className="flex gap-1">
          <input
            value={savedDeckName}
            onChange={(event) => setSavedDeckName(event.target.value)}
            maxLength={32}
            aria-label="Nama dek"
            placeholder="Nama dek baru"
            className="min-w-0 flex-1 rounded bg-[#1C1814] border border-[#3C3C3C] px-1.5 py-1 text-[10px] text-[#FFFDF7] placeholder:text-[#6B7280]"
          />
          <button
            type="button"
            onClick={() => {
              setEditingSavedDeckId('');
              setSelectedSavedDeckId('');
              setSavedDeckName('');
              setSavedDeckNotice(null);
            }}
            title="Buat dek baru"
            className="rounded border border-[#3C3C3C] px-1.5 text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={saveCurrentDeck}
            className="inline-flex items-center gap-1 rounded border border-[#D4A351]/60 bg-[#261E14] px-2 text-[10px] font-semibold text-[#FDE68A] hover:border-[#D4A351] cursor-pointer"
          >
            <Save className="h-3 w-3" />
            {editingSavedDeckId ? 'Perbarui' : 'Simpan'}
          </button>
        </div>
        {savedDeckNotice && (
          <p role="status" className="text-[10px] text-[#FDE68A]">
            {savedDeckNotice}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between text-xs font-semibold text-[#FDE68A]">
        <span className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-[#D4A351]" />
          Susunan Dek ({selectedCardIds.length}/40)
        </span>
        {selectedCardIds.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedCardIds([])}
            className="text-[10px] text-[#FCA5A5] hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Reset
          </button>
        )}
      </div>

      {selectedSummary.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#3C3C3C] p-3 text-[11px] text-[#A3A3A3] font-quill italic text-center">
          Belum ada kartu kustom dipilih. Klik kartu di sebelah kiri atau pilih Preset cepat di atas — jika kosong, sistem memakai dek reguler faksi Anda.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-[260px] lg:max-h-[300px] overflow-y-auto slim-scroll pr-1">
          {selectedSummary.map(({ cardId, count, entry }) => {
            const card = entry?.card;
            const elColor = card ? ELEMENT_META[card.element]?.color ?? '#D4A351' : '#D4A351';
            return (
              <div
                key={cardId}
                onClick={() => setInspectedCardId(cardId)}
                className="flex items-center justify-between gap-2 rounded-md border border-[#3C3C3C] bg-[#181515] hover:border-[#D4A351]/70 px-2 py-1.5 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {card?.artImageUrl ? (
                    <img
                      src={card.artImageUrl}
                      alt={card.name}
                      className="w-7 h-9 rounded object-cover shrink-0 border border-[#3C3C3C]"
                    />
                  ) : (
                    <div
                      className="w-7 h-9 rounded shrink-0 border border-[#3C3C3C] flex items-center justify-center bg-[#141313]"
                      style={{ color: elColor }}
                    >
                      {card && <ElementGlyph element={card.element} className="w-3.5 h-3.5" />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#FFFDF7] truncate">
                      {card?.name ?? cardId}
                    </div>
                    <div className="text-[10px] text-[#A3A3A3] flex items-center gap-1.5">
                      <span className="font-mono text-[#FDE68A] font-bold">
                        {card?.infinitePower ? '∞' : card?.power ?? '?'} P
                      </span>
                      <span>• ×{count}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {card && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        addCardCopy(card);
                      }}
                      disabled={
                        selectedCardIds.length >= 40 ||
                        count >= (card.oncePerMatch || card.id === THERE_IS_NO_GOD_CARD_ID ? 1 : 3)
                      }
                      className="p-1 rounded bg-[#261E14] border border-[#D4A351]/50 text-[#FDE68A] disabled:opacity-30 cursor-pointer"
                      title="Tambah 1 salinan"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCardCopy(cardId);
                    }}
                    className="p-1 rounded bg-[#2B1414] border border-[#7E2422] text-[#FCA5A5] cursor-pointer"
                    title="Kurangi 1 salinan"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#141313]/92 backdrop-blur-sm flex items-center justify-center p-1.5 sm:p-4 text-[#FFFDF7]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[94dvh] bg-[#141313] border border-[#D4A351] rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-1.5 sm:py-2.5 short-ls-compact-py border-b border-[#551414] bg-[#181515]">
          <div className="flex items-center gap-2 min-w-0">
            <Wrench className="w-4 h-4 sm:w-5 sm:h-5 text-[#F59E0B] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-gothic text-lg sm:text-2xl text-[#FDE68A] leading-none truncate">
                Laboratorium & Dek Kustom Mode Latihan
              </h2>
              <p className="text-[11px] font-quill italic text-[#D9D9D9]/80 mt-0.5 short-ls-hide">
                Racik hingga 40 kartu dari 13 faksi, pratinjau ilustrasi kartu, dan atur event kosmik uji kombo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Control Bar: Event & Anomali Simulator */}
        <div className="shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#1C1814] border-b border-[#3C3C3C] grid grid-cols-1 sm:grid-cols-2 landscape:grid-cols-4 lg:grid-cols-4 gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
          <div className="flex items-center justify-between gap-1.5 p-1.5 sm:p-2 rounded bg-[#141313] border border-[#551414]">
            <div className="min-w-0">
              <span className="font-bold text-[#F59E0B] flex items-center gap-1 truncate">
                <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#EF4444] shrink-0" />
                <span className="truncate">There is No God</span>
              </span>
              <span className="text-[10px] text-[#D9D9D9]/70 block short-ls-hide">
                {enableTng ? 'Langsung di tangan R1' : 'Off (Drop 0.05%)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setEnableTng(!enableTng)}
              className={`shrink-0 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded text-[10px] sm:text-[11px] font-bold border transition cursor-pointer ${
                enableTng
                  ? 'bg-[#B45309] border-[#FBBF24] text-[#FFFDF7]'
                  : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]'
              }`}
            >
              {enableTng ? 'AKTIF' : 'OFF'}
            </button>
          </div>

          <div className="flex flex-col gap-0.5 sm:gap-1 p-1.5 sm:p-2 rounded bg-[#141313] border border-[#3C3C3C]">
            <span className="font-semibold text-[#D9D9D9] flex items-center gap-1 short-ls-hide">
              <CloudRain className="w-3.5 h-3.5 text-[#38BDF8]" />
              Cuaca Arena:
            </span>
            <select
              aria-label="Cuaca Arena"
              value={forcedWeather}
              onChange={(e) => setForcedWeather(e.target.value as WeatherType | '')}
              className="bg-[#1C1814] border border-[#3C3C3C] rounded px-2 py-0.5 text-[11px] sm:text-xs text-[#FFFDF7] focus:outline-none"
            >
              {WEATHER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-0.5 sm:gap-1 p-1.5 sm:p-2 rounded bg-[#141313] border border-[#3C3C3C]">
            <span className="font-semibold text-[#D9D9D9] flex items-center gap-1 short-ls-hide">
              <Radio className="w-3.5 h-3.5 text-[#C084FC]" />
              Anomali Kosmik:
            </span>
            <select
              aria-label="Anomali Kosmik"
              value={forcedAnomaly}
              onChange={(e) => setForcedAnomaly(e.target.value as CosmicAnomalyId | '')}
              className="bg-[#1C1814] border border-[#3C3C3C] rounded px-2 py-0.5 text-[11px] sm:text-xs text-[#FFFDF7] focus:outline-none"
            >
              <option value="">Normal / Acak</option>
              {Object.values(COSMIC_ANOMALIES).map((anom) => (
                <option key={anom.id} value={anom.id}>
                  {anom.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-0.5 sm:gap-1 p-1.5 sm:p-2 rounded bg-[#141313] border border-[#3C3C3C]">
            <span className="font-semibold text-[#D9D9D9] flex items-center gap-1 short-ls-hide">
              <BookOpen className="w-3.5 h-3.5 text-[#FBBF24]" />
              Event Wilayah:
            </span>
            <select
              aria-label="Event Wilayah"
              value={forcedEvent}
              onChange={(e) => setForcedEvent(e.target.value)}
              className="bg-[#1C1814] border border-[#3C3C3C] rounded px-2 py-0.5 text-[11px] sm:text-xs text-[#FFFDF7] focus:outline-none"
            >
              <option value="">Normal / Acak</option>
              {Object.entries(ENVIRONMENT_EVENT_CATALOG).map(([key, ev]) => (
                <option key={key} value={key}>
                  {ev.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Presets & Mobile Tabs */}
        <div className="shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#161311] border-b border-[#3C3C3C]/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={applyPresetOuterPantheon}
              className="px-2 py-1 rounded bg-[#2D1B36] border border-[#A855F7]/70 hover:border-[#C084FC] text-[#E9D5FF] text-[10px] sm:text-[11px] font-semibold transition cursor-pointer"
            >
              ✦ Preset Kosmik &amp; Ritual Null
            </button>
            <button
              type="button"
              onClick={applyPresetApex}
              className="px-2 py-1 rounded bg-[#261E14] border border-[#D4A351]/60 hover:border-[#D4A351] text-[#FDE68A] text-[10px] sm:text-[11px] font-semibold transition cursor-pointer"
            >
              ✦ Preset Mythic &amp; Legendary
            </button>
            {selectedCardIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCardIds([])}
                className="px-2 py-1 rounded bg-[#2B1414] border border-[#EF4444]/60 hover:border-[#EF4444] text-[#FCA5A5] text-[10px] sm:text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Kosongkan ({selectedCardIds.length})
              </button>
            )}
          </div>

          <div className="flex landscape:hidden md:hidden items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileTab('catalog')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                mobileTab === 'catalog'
                  ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                  : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
              }`}
            >
              Katalog ({filteredCards.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('deck')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                mobileTab === 'deck'
                  ? 'bg-[#B45309] border-[#FBBF24] text-[#FFFDF7]'
                  : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
              }`}
            >
              Dek ({selectedCardIds.length}/40)
            </button>
          </div>
        </div>

        {/* Main Body: Left Card Catalog + Right Inspector & Deck Tray */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Column: Search + Visual Card Grid */}
          <div
            className={`flex-1 min-w-0 flex-col overflow-hidden ${
              mobileTab === 'deck' ? 'hidden landscape:flex md:flex' : 'flex'
            }`}
          >
            {/* Search & Filters */}
            <div className="shrink-0 px-3 sm:px-4 py-2 bg-[#141313] border-b border-[#3C3C3C]/60 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#A3A3A3] absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama kartu, faksi, atau efek..."
                  className="w-full bg-[#1C1814] border border-[#3C3C3C] rounded-md pl-8 pr-3 py-1 text-xs text-[#FFFDF7] placeholder:text-[#6B7280] focus:outline-none focus:border-[#D4A351]"
                />
              </div>

              <select
                value={factionFilter}
                onChange={(e) => setFactionFilter(e.target.value)}
                className="bg-[#1C1814] border border-[#3C3C3C] rounded-md px-2 py-1 text-xs text-[#FFFDF7] focus:outline-none"
              >
                <option value="all">Semua Faksi</option>
                {Object.values(state.factionsSnapshot)
                  .filter((f) => f.id !== 'npc_goblin_horde')
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.universeTitle || f.id}
                    </option>
                  ))}
              </select>

              <select
                value={elementFilter}
                onChange={(e) => setElementFilter(e.target.value)}
                className="bg-[#1C1814] border border-[#3C3C3C] rounded-md px-2 py-1 text-xs text-[#FFFDF7] focus:outline-none"
              >
                <option value="all">Semua Elemen</option>
                {(Object.keys(ELEMENT_META) as ElementType[]).map((el) => (
                  <option key={el} value={el}>
                    {ELEMENT_META[el].label}
                  </option>
                ))}
              </select>

              <select
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value)}
                className="bg-[#1C1814] border border-[#3C3C3C] rounded-md px-2 py-1 text-xs text-[#FFFDF7] focus:outline-none"
              >
                <option value="all">Semua Langka</option>
                {(['mythic', 'legendary', 'epic', 'rare', 'common'] as CardRarity[]).map((r) => (
                  <option key={r} value={r}>
                    {RARITY_META[r].label}
                  </option>
                ))}
              </select>
            </div>

            {/* Visual Card Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4">
              {filteredCards.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-[#A3A3A3] font-quill italic">
                  Tidak ada kartu yang sesuai filter pencarian.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {filteredCards.map(({ card, faction }) => {
                    const count = countByCardId.get(card.id) ?? 0;
                    const isSelected = count > 0;
                    const isInspected = inspectedEntry?.card.id === card.id;
                    const isTng = card.id === THERE_IS_NO_GOD_CARD_ID;
                    const isRitual = isRitualOnlyCard(card);
                    const rMeta = RARITY_META[card.rarity ?? 'common'] ?? RARITY_META.common;
                    const elMeta = ELEMENT_META[card.element] ?? {
                      label: card.element,
                      color: '#D4A351',
                    };

                    return (
                      <div
                        key={card.id}
                        onMouseEnter={() => setInspectedCardId(card.id)}
                        onClick={() => handleCardTileClick(card)}
                        className={`group relative rounded-lg border overflow-hidden flex flex-col transition cursor-pointer select-none ${
                          isSelected
                            ? 'bg-[#261C12] border-[#F59E0B] ring-2 ring-[#F59E0B]/70 shadow-lg shadow-amber-950/30'
                            : isInspected
                              ? 'bg-[#1D1919] border-[#D4A351]'
                              : 'bg-[#171515] border-[#3C3C3C] hover:border-[#D4A351]/80'
                        }`}
                      >
                        {/* Upper Art Window */}
                        <div
                          className="relative h-24 sm:h-28 w-full overflow-hidden bg-[#141313]"
                          style={{
                            background: `radial-gradient(circle at 50% 35%, ${faction.accentColor}30 0%, ${faction.themeColor} 65%, #141313 100%)`,
                          }}
                        >
                          {card.artImageUrl ? (
                            <img
                              src={card.artImageUrl}
                              alt={card.name}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center opacity-35"
                              style={{ color: elMeta.color }}
                            >
                              <ElementGlyph element={card.element} className="w-9 h-9" />
                            </div>
                          )}

                          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#171515] via-[#171515]/70 to-transparent" />

                          {/* Top Left Rarity / Special Pill */}
                          <span
                            className="absolute top-1.5 left-1.5 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded uppercase backdrop-blur-sm border"
                            style={{
                              color: rMeta.color,
                              borderColor: `${rMeta.borderColor}88`,
                              backgroundColor: 'rgba(20,19,19,0.85)',
                            }}
                          >
                            {isTng ? '✦ ENDGOD' : isRitual ? '∞ RITUAL' : card.rarity || 'common'}
                          </span>

                          {/* Top Right Power Pill */}
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#141313]/90 border border-[#A6834B]/80 font-mono text-[11px] font-black text-[#FDE68A]">
                            {card.infinitePower ? '∞' : card.power}
                          </span>

                          {/* Inspect eye button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectedCardId(card.id);
                            }}
                            className="absolute bottom-1.5 right-1.5 p-1 rounded bg-[#141313]/80 border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] opacity-80 group-hover:opacity-100 cursor-pointer"
                            title="Lihat detail kartu"
                          >
                            <Eye className="w-3 h-3" />
                          </button>

                          {/* Selected Copy Badge */}
                          {isSelected && (
                            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#B45309] border border-[#FBBF24] text-[#FFFDF7] font-mono text-[10px] font-extrabold shadow">
                              ✓ ×{count}
                            </span>
                          )}
                        </div>

                        {/* Lower Info Body */}
                        <div className="p-2 flex-1 flex flex-col justify-between gap-1">
                          <div>
                            <h4 className="font-gothic text-[13px] text-[#FFFDF7] leading-tight line-clamp-1">
                              {card.name}
                            </h4>
                            <div className="flex items-center gap-1 text-[9px] text-[#A3A3A3] mt-0.5">
                              <span className="truncate">{faction.universeTitle}</span>
                              <span>•</span>
                              <span
                                className="inline-flex items-center gap-0.5 shrink-0 font-semibold"
                                style={{ color: elMeta.color }}
                              >
                                <ElementGlyph element={card.element} className="w-2.5 h-2.5" />
                                {elMeta.label}
                              </span>
                            </div>
                          </div>

                          <p className="text-[9.5px] text-[#D9D9D9]/75 line-clamp-2 leading-snug">
                            {card.description || 'Unit Tempur'}
                          </p>

                          <div className="pt-1 flex items-center justify-between border-t border-[#3C3C3C]/50 text-[9.5px]">
                            <span className="text-[#A3A3A3] capitalize">
                              {card.row === 'any' ? 'Bebas' : card.row}
                            </span>

                            {isRitual ? (
                              <span className="inline-flex items-center gap-0.5 text-[#E879F9] font-semibold">
                                <Sparkles className="w-2.5 h-2.5" />
                                Ritual Only
                              </span>
                            ) : (
                              <div
                                className="flex items-center gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {count > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => removeCardCopy(card.id)}
                                    className="w-5 h-5 rounded bg-[#2B1414] border border-[#7E2422] text-[#FCA5A5] flex items-center justify-center hover:brightness-125 cursor-pointer"
                                    title="Kurangi 1"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={
                                    selectedCardIds.length >= 40 ||
                                    count >=
                                      (card.oncePerMatch || card.id === THERE_IS_NO_GOD_CARD_ID ? 1 : 3)
                                  }
                                  onClick={() => addCardCopy(card)}
                                  className={`px-1.5 py-0.5 rounded border font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-35 ${
                                    isSelected
                                      ? 'bg-[#B45309] border-[#FBBF24] text-[#FFFDF7]'
                                      : 'bg-[#1F1C18] border-[#551414] text-[#D9D9D9] hover:border-[#D4A351]'
                                  }`}
                                >
                                  {isSelected ? (
                                    <>
                                      <Plus className="w-2.5 h-2.5" />
                                      Salin
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-2.5 h-2.5" />
                                      Pilih
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Inspector + Selected Deck List */}
          <aside
            className={`w-full landscape:w-64 md:w-72 lg:w-80 shrink-0 border-l border-[#3C3C3C] bg-[#151313] p-2.5 sm:p-3 flex-col gap-2.5 sm:gap-3 overflow-y-auto slim-scroll ${
              mobileTab === 'deck' ? 'flex' : 'hidden landscape:flex md:flex'
            }`}
          >
            {renderCardPreviewPanel()}
            <div className="border-t border-[#3C3C3C]/70 pt-2.5">
              {renderDeckTray()}
            </div>
          </aside>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:py-2.5 short-ls-compact-py border-t border-[#551414] bg-[#181515]">
          <div className="text-xs text-[#D9D9D9]/85">
            Gold Toko Perang:{' '}
            <strong className="text-[#FDE68A]">99.999G (Unlimited)</strong> • Kartu terpilih:{' '}
            <strong className="font-mono text-[#FFFDF7]">{selectedCardIds.length}/40</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-md bg-[#1C1814] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] text-xs font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-5 py-1.5 rounded-md bg-gradient-to-r from-[#B45309] to-[#78350F] hover:from-[#D97706] hover:to-[#92400E] text-[#FFFDF7] text-xs font-bold shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Terapkan Konfigurasi Latihan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
