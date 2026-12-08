import { useMemo, useState } from 'react';
import {
  Crown,
  Flame,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import {
  findCardInFactions,
  type ClientPlayerState,
  type FactionDefinition,
  type GameEvent,
  type GameEventKind,
} from '@aetherboard/shared';

interface CombatLogPanelProps {
  actionLog: GameEvent[];
  players: Record<string, ClientPlayerState>;
  factionsSnapshot: Record<string, FactionDefinition>;
  onInspectCard?: (cardId: string, factionId?: string) => void;
}

type LogFilter = 'all' | 'cards' | 'effects' | 'system';

const CARD_KINDS = new Set<GameEventKind>(['play_card', 'play_phantom', 'pass', 'auto_pass']);
const EFFECT_KINDS = new Set<GameEventKind>([
  'order_skill',
  'deathwish',
  'leader_skill',
  'bounty_claim',
  'weather_tick',
  'engine_tick',
  'overclock',
  'challenge_win',
  'challenge_fail',
]);

function getEventBadgeStyle(kind: GameEventKind): {
  border: string;
  bg: string;
  color: string;
  label: string;
  Icon: typeof Swords;
} {
  switch (kind) {
    case 'order_skill':
      return {
        border: '#D4A351',
        bg: '#2A2114',
        color: '#FDE68A',
        label: 'ORDER',
        Icon: Zap,
      };
    case 'deathwish':
      return {
        border: '#8B5CF6',
        bg: '#201633',
        color: '#DDD6FE',
        label: 'WASIAT',
        Icon: Skull,
      };
    case 'leader_skill':
      return {
        border: '#F59E0B',
        bg: '#2A1D12',
        color: '#FDE68A',
        label: 'LEADER',
        Icon: Crown,
      };
    case 'eternal_loop':
      return {
        border: '#E879F9',
        bg: '#29122F',
        color: '#F5D0FE',
        label: 'KOSMIK',
        Icon: Sparkles,
      };
    case 'goblin_raid':
    case 'bounty_claim':
      return {
        border: '#EF4444',
        bg: '#2B1313',
        color: '#FECACA',
        label: kind === 'goblin_raid' ? 'BOSS' : 'BURUAN',
        Icon: Flame,
      };
    case 'shop_buy':
    case 'tech_pick':
    case 'territory_capture':
      return {
        border: '#38BDF8',
        bg: '#13222E',
        color: '#BAE6FD',
        label: kind === 'shop_buy' ? 'TOKO' : kind === 'tech_pick' ? 'TECH' : 'WILAYAH',
        Icon: ShoppingBag,
      };
    case 'challenge_win':
    case 'challenge_fail':
    case 'play_phantom':
      return {
        border: '#7E2422',
        bg: '#221515',
        color: '#FCA5A5',
        label: 'PHANTOM',
        Icon: Shield,
      };
    default:
      return {
        border: '#3C3C3C',
        bg: '#181616',
        color: '#D9D9D9',
        label: kind === 'round_end' ? 'RONDE' : 'AKSI',
        Icon: Swords,
      };
  }
}

function formatLogTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function CombatLogPanel({
  actionLog,
  players,
  factionsSnapshot,
  onInspectCard,
}: CombatLogPanelProps) {
  const [filter, setFilter] = useState<LogFilter>('all');

  const filteredEvents = useMemo(() => {
    const rev = [...actionLog].reverse();
    if (filter === 'all') return rev;
    if (filter === 'cards') return rev.filter((e) => CARD_KINDS.has(e.kind));
    if (filter === 'effects') return rev.filter((e) => EFFECT_KINDS.has(e.kind));
    return rev.filter((e) => !CARD_KINDS.has(e.kind) && !EFFECT_KINDS.has(e.kind));
  }, [actionLog, filter]);

  return (
    <div className="space-y-2">
      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1">
        {(
          [
            { id: 'all', label: 'Semua' },
            { id: 'cards', label: 'Kartu' },
            { id: 'effects', label: 'Skill/Efek' },
            { id: 'system', label: 'Sistem' },
          ] as Array<{ id: LogFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
              filter === tab.id
                ? 'bg-[#7E2422] border-[#FCA5A5]/60 text-[#FFFDF7]'
                : 'bg-[#181616] border-[#3C3C3C] text-[#D9D9D9]/75 hover:text-[#FFFDF7]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredEvents.length === 0 ? (
        <div className="rounded border border-dashed border-[#3C3C3C] p-3 text-center text-[11px] text-[#5F5F5F] font-quill italic">
          Belum ada catatan pada filter ini.
        </div>
      ) : (
        <div className="space-y-1.5">
          {filteredEvents.map((evt) => {
            const meta = getEventBadgeStyle(evt.kind);
            const Icon = meta.Icon;
            const actor = players[evt.actorSeatId];
            const cardResolved = evt.cardId
              ? findCardInFactions(factionsSnapshot, evt.cardId, actor?.factionId)
              : null;

            return (
              <div
                key={evt.id}
                className="rounded-lg border px-2.5 py-2 text-[11px] space-y-1"
                style={{ borderColor: meta.border, backgroundColor: meta.bg }}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-extrabold tracking-wider border"
                    style={{
                      borderColor: `${meta.border}99`,
                      color: meta.color,
                      backgroundColor: '#141313',
                    }}
                  >
                    <Icon className="w-2.5 h-2.5" />
                    {meta.label}
                  </span>
                  <span className="text-[9px] font-mono text-[#D9D9D9]/55">
                    {formatLogTime(evt.timestamp)}
                  </span>
                </div>

                <div className="font-semibold text-[#FFFDF7] leading-snug">
                  {evt.title}
                </div>
                {evt.subtitle && (
                  <div className="text-[10px] text-[#D9D9D9]/85 leading-snug">
                    {evt.subtitle}
                  </div>
                )}

                {cardResolved && (
                  <button
                    type="button"
                    onClick={() =>
                      onInspectCard?.(cardResolved.card.id, cardResolved.faction.id)
                    }
                    className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded bg-[#141313]/90 border border-[#A6834B]/50 hover:border-[#D4A351] text-[10px] text-[#FDE68A] cursor-pointer"
                    title="Klik untuk melihat detail kartu"
                  >
                    <span>🃏 {cardResolved.card.name}</span>
                    <span className="font-mono text-[#D9D9D9]/80">
                      ({cardResolved.card.power})
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
