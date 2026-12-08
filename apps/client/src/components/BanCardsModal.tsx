import { useMemo, useState } from 'react';
import { Ban, Check, Search, ShieldAlert, X } from 'lucide-react';
import {
  ELEMENT_META,
  isRitualOnlyCard,
  isThereIsNoGodCard,
  THE_NULL_CARD_ID,
  type CardDefinition,
  type FactionDefinition,
} from '@aetherboard/shared';

interface BanCardsModalProps {
  open: boolean;
  factions: FactionDefinition[];
  bannedCardIds: string[];
  isHost: boolean;
  onUpdateBanned: (nextBannedIds: string[]) => void;
  onClose: () => void;
}

export function BanCardsModal({
  open,
  factions,
  bannedCardIds,
  isHost,
  onUpdateBanned,
  onClose,
}: BanCardsModalProps) {
  const [selectedFactionId, setSelectedFactionId] = useState<string>('all');
  const [query, setQuery] = useState('');

  const bannedSet = useMemo(() => new Set(bannedCardIds), [bannedCardIds]);

  const cardsWithFaction = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{ card: CardDefinition; faction: FactionDefinition }> = [];
    for (const fac of factions) {
      if (selectedFactionId !== 'all' && fac.id !== selectedFactionId) continue;
      for (const c of fac.cards) {
        if (
          c.ritualOnly ||
          isRitualOnlyCard(c) ||
          isThereIsNoGodCard(c) ||
          c.id === THE_NULL_CARD_ID
        ) {
          continue;
        }
        if (
          q &&
          !c.name.toLowerCase().includes(q) &&
          !fac.authorName.toLowerCase().includes(q) &&
          !c.element.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ card: c, faction: fac });
      }
    }
    return list;
  }, [factions, selectedFactionId, query]);

  if (!open) return null;

  const toggleBan = (cardId: string) => {
    if (!isHost) return;
    if (bannedSet.has(cardId)) {
      onUpdateBanned(bannedCardIds.filter((id) => id !== cardId));
    } else {
      if (bannedCardIds.length >= 60) return;
      onUpdateBanned([...bannedCardIds, cardId]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#141313]/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] bg-[#141313] border border-[#7E2422] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-[#181515]">
          <div className="flex items-center gap-2 min-w-0">
            <Ban className="w-4 h-4 text-[#E06D6B] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-gothic text-lg sm:text-xl leading-none truncate">
                Sistem Ban Kartu ({bannedCardIds.length}/60)
              </h3>
              <p className="text-[11px] text-[#D9D9D9]/80 mt-0.5 truncate short-ls-hide">
                {isHost
                  ? 'Klik kartu untuk melarang/mengizinkan kartu tersebut masuk ke deck atau dipanggil di duel ini.'
                  : 'Daftar kartu yang dilarang Host pada ruangan ini.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isHost && bannedCardIds.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateBanned([])}
                className="px-2.5 py-1 rounded bg-[#2B1414] hover:bg-[#551414] border border-[#7E2422] text-xs text-[#FCA5A5] cursor-pointer"
              >
                Reset Ban
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1F1A1A] hover:bg-[#551414] border border-[#3C3C3C] text-xs text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Tutup
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="shrink-0 p-2 sm:p-3 border-b border-[#3C3C3C]/70 bg-[#181515]/80 space-y-1.5 sm:space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#D9D9D9]/50 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama kartu, faksi, atau elemen..."
                className="w-full rounded bg-[#141313] border border-[#3C3C3C] pl-8 pr-3 py-1.5 text-xs text-[#FFFDF7] placeholder:text-[#D9D9D9]/45 focus:outline-none focus:border-[#D4A351]"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto slim-scroll pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedFactionId('all')}
              className={`shrink-0 px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                selectedFactionId === 'all'
                  ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                  : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
              }`}
            >
              Semua ({factions.reduce((acc, f) => acc + f.cards.length, 0)})
            </button>
            {factions.map((fac) => {
              const banCount = fac.cards.filter((c) => bannedSet.has(c.id)).length;
              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => setSelectedFactionId(fac.id)}
                  className={`shrink-0 px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                    selectedFactionId === fac.id
                      ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                      : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                  }`}
                >
                  {fac.authorName}
                  {banCount > 0 ? ` (${banCount})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cards Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3">
          {cardsWithFaction.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#D9D9D9]/60">
              Tidak ada kartu yang cocok dengan pencarian.
            </div>
          ) : (
            <div className="grid grid-cols-1 landscape:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {cardsWithFaction.map(({ card, faction }) => {
                const isBanned = bannedSet.has(card.id);
                const elMeta = ELEMENT_META[card.element];
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => toggleBan(card.id)}
                    className={`text-left rounded-lg border p-2.5 transition flex items-start justify-between gap-2 ${
                      isHost ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isBanned
                        ? 'bg-[#3B1010]/70 border-[#EF4444] text-[#FEE2E2]'
                        : 'bg-[#1A1717] border-[#3C3C3C] hover:border-[#A6834B] text-[#FFFDF7]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-xs truncate">
                          {card.name}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#141313] border border-[#3C3C3C] text-[#D4A351] shrink-0">
                          {card.type === 'weather' ? 'CUACA' : card.power}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-[#D9D9D9]/75">
                        <span>{faction.authorName}</span>
                        <span>•</span>
                        <span style={{ color: elMeta?.color ?? '#D4A351' }}>
                          {elMeta?.label ?? card.element}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#D9D9D9]/65 line-clamp-2 leading-snug">
                        {card.description}
                      </p>
                    </div>
                    <div className="shrink-0 pt-0.5">
                      {isBanned ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#991B1B] text-[#FEE2E2] text-[9px] font-bold">
                          <ShieldAlert className="w-2.5 h-2.5" />
                          BANNED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#141313] border border-[#3C3C3C] text-[#7AA384] text-[9px] font-semibold">
                          <Check className="w-2.5 h-2.5" />
                          AKTIF
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
