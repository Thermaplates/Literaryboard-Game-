import { useEffect, useRef, useState } from 'react';
import {
  findCardInFactions,
  type FactionDefinition,
  type GameEvent,
} from '@aetherboard/shared';
import { useGameSettings } from '../utils/gameSettings';

interface CombatSkillVfxLayerProps {
  event: GameEvent | null;
  factionsSnapshot: Record<string, FactionDefinition>;
  affectedCardUids?: string[];
  fxEnabled: boolean;
}

type SkillVfxKind =
  | 'slash_execute'
  | 'scorch_fire'
  | 'siphon_drain'
  | 'damage_bolt'
  | 'banish_void'
  | 'buff_aegis'
  | 'lock_chain'
  | 'chrono_clock'
  | 'chaos_rupture'
  | 'deathwish_soul';

interface Point {
  x: number;
  y: number;
}

interface ActiveSkillVfx {
  id: string;
  kind: SkillVfxKind;
  from: Point;
  targets: Point[];
  primaryColor: string;
  coreColor: string;
}

function getCenter(el: Element | null): Point | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function findCardPoint(uid?: string | null): Point | null {
  if (!uid) return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(uid)
      : uid.replace(/"/g, '\\"');
  return getCenter(document.querySelector(`[data-card-uid="${escaped}"]`));
}

function findRowPoint(seatId?: string, row?: string): Point | null {
  if (!seatId) return null;
  if (row) {
    const duelRow = getCenter(
      document.querySelector(
        `[data-drop-seat="${seatId}"][data-drop-row="${row}"]`
      )
    );
    if (duelRow) return duelRow;
    const cqRow = getCenter(
      document.querySelector(
        `[data-cq-seat="${seatId}"][data-cq-row="${row}"]`
      )
    );
    if (cqRow) return cqRow;
  }
  return (
    getCenter(
      document.querySelector(`[data-drop-seat="${seatId}"][data-drop-row="front"]`)
    ) ||
    getCenter(
      document.querySelector(`[data-cq-seat="${seatId}"][data-cq-row="front"]`)
    ) ||
    getCenter(document.querySelector(`[data-drop-seat="${seatId}"]`)) ||
    getCenter(document.querySelector(`[data-cq-seat="${seatId}"]`))
  );
}

function inferSkillKind(
  event: GameEvent,
  factionsSnapshot: Record<string, FactionDefinition>
): SkillVfxKind | null {
  if (
    event.kind === 'system' ||
    event.kind === 'pass' ||
    event.kind === 'auto_pass' ||
    event.kind === 'round_end' ||
    event.kind === 'play_phantom'
  ) {
    return null;
  }

  const text = `${event.title} ${event.subtitle}`.toLowerCase();
  const cardDef = event.cardId
    ? findCardInFactions(factionsSnapshot, event.cardId)?.card
    : undefined;
  const eff: string = cardDef?.effect ?? '';

  if (text.includes('chaos mode')) return 'chaos_rupture';
  if (text.includes('chronobreak') || event.kind === 'overclock') {
    return 'chrono_clock';
  }
  if (
    text.includes('siphon') ||
    text.includes('kuras') ||
    text.includes('drain') ||
    text.includes('mencuri') ||
    eff === 'siphon_ally_to_one' ||
    eff === 'drain_choose' ||
    eff === 'steal_buff_choose'
  ) {
    return 'siphon_drain';
  }
  if (
    text.includes('execute') ||
    text.includes('eksekusi') ||
    text.includes('pembantaian') ||
    text.includes('true damage') ||
    text.includes('tebas') ||
    eff === 'execute_choose' ||
    eff === 'cleaner_row_execute' ||
    eff === 'shuten_massacre'
  ) {
    return 'slash_execute';
  }
  if (
    text.includes('scorch') ||
    text.includes('sunclair') ||
    text.includes('hangus') ||
    text.includes('last stand') ||
    eff === 'scorch_highest' ||
    eff === 'destroy_enemy_row' ||
    eff === 'piercing_row_scorch' ||
    eff === 'amaterasu_sunclair'
  ) {
    return 'scorch_fire';
  }
  if (
    text.includes('banish') ||
    text.includes('lebur') ||
    text.includes('kutukan') ||
    text.includes('the null') ||
    text.includes('eldritch') ||
    eff === 'banish_choose' ||
    eff === 'curse_transform'
  ) {
    return 'banish_void';
  }
  if (
    text.includes('lock') ||
    text.includes('kunci') ||
    text.includes('stasis') ||
    text.includes('beku') ||
    eff === 'lock_unit'
  ) {
    return 'lock_chain';
  }
  if (event.kind === 'deathwish') return 'deathwish_soul';
  if (
    event.kind === 'bounty_claim' ||
    event.kind === 'order_skill' ||
    text.includes('damage') ||
    text.includes('serang') ||
    text.includes('kerusakan') ||
    text.includes('dorong') ||
    eff.startsWith('damage') ||
    eff === 'push_enemy_row' ||
    eff === 'move_enemy_row' ||
    eff === 'bounty_choose'
  ) {
    return 'damage_bolt';
  }
  if (
    event.kind === 'leader_skill' ||
    text.includes('shield') ||
    text.includes('armor') ||
    text.includes('buff') ||
    text.includes('ikatan lore') ||
    text.includes('rival lore') ||
    text.includes('ascend') ||
    eff.startsWith('buff') ||
    eff.startsWith('shield') ||
    eff === 'grant_tp_row' ||
    eff === 'stabilize_row' ||
    eff === 'cosmic_ascend'
  ) {
    return 'buff_aegis';
  }

  return null;
}

const VFX_PALETTE: Record<SkillVfxKind, { primary: string; core: string }> = {
  slash_execute: { primary: '#A3312E', core: '#FFFDF7' },
  scorch_fire: { primary: '#C9A66B', core: '#DC2626' },
  siphon_drain: { primary: '#B91C1C', core: '#E5C07B' },
  damage_bolt: { primary: '#C9A66B', core: '#A3312E' },
  banish_void: { primary: '#9B6B9E', core: '#EFE6D5' },
  buff_aegis: { primary: '#C9A66B', core: '#FFFDF7' },
  lock_chain: { primary: '#94A3B8', core: '#C9A66B' },
  chrono_clock: { primary: '#7DD3FC', core: '#C9A66B' },
  chaos_rupture: { primary: '#9B6B9E', core: '#DC2626' },
  deathwish_soul: { primary: '#D9D2C5', core: '#C9A66B' },
};

function buildArcPath(from: Point, to: Point): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const curve = Math.min(48, dist * 0.16);
  const nx = dist > 1 ? -dy / dist : 0;
  const ny = dist > 1 ? dx / dist : -1;
  const cx = mx + nx * curve;
  const cy = my + ny * curve;
  return `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

export function CombatSkillVfxLayer({
  event,
  factionsSnapshot,
  affectedCardUids = [],
  fxEnabled,
}: CombatSkillVfxLayerProps) {
  const { settings } = useGameSettings();
  const [active, setActive] = useState<ActiveSkillVfx | null>(null);
  const lastEventIdRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const isMediumOrFull =
    fxEnabled &&
    (settings.graphicsQuality === 'medium' ||
      settings.graphicsQuality === 'full');
  const isFull = settings.graphicsQuality === 'full';

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isMediumOrFull) {
      setActive(null);
      return;
    }
    if (!event || lastEventIdRef.current === event.id) return;
    lastEventIdRef.current = event.id;

    const kind = inferSkillKind(event, factionsSnapshot);
    if (!kind) return;

    // Wait 1 animation frame so newly placed cards are mounted in the DOM at exact coordinates
    const raf = window.requestAnimationFrame(() => {
      const from =
        findCardPoint(event.highlightCardUid) ||
        findRowPoint(event.actorSeatId, 'front');
      if (!from) return;

      const targetPoints: Point[] = [];
      for (const uid of affectedCardUids) {
        if (uid === event.highlightCardUid) continue;
        const pt = findCardPoint(uid);
        if (pt) targetPoints.push(pt);
        if (targetPoints.length >= (isFull ? 5 : 3)) break;
      }

      if (targetPoints.length === 0 && event.targetRow) {
        const rowPt = findRowPoint(event.targetRow.seatId, event.targetRow.row);
        if (rowPt) targetPoints.push(rowPt);
      }

      if (
        targetPoints.length === 0 &&
        event.targetSeatId &&
        event.targetSeatId !== event.actorSeatId
      ) {
        const enemyPt = findRowPoint(event.targetSeatId, 'front');
        if (enemyPt) targetPoints.push(enemyPt);
      }

      // Self-centered sigil fallback (Buff / Shield / Chronobreak / Chaos Mode / Deathwish)
      if (targetPoints.length === 0) {
        targetPoints.push(from);
      }

      const palette = VFX_PALETTE[kind];
      const next: ActiveSkillVfx = {
        id: event.id,
        kind,
        from,
        targets: targetPoints,
        primaryColor: palette.primary,
        coreColor: palette.core,
      };
      setActive(next);

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const eventId = event.id;
      timerRef.current = window.setTimeout(() => {
        setActive((prev) => (prev?.id === eventId ? null : prev));
        timerRef.current = null;
      }, 780);
    });

    return () => window.cancelAnimationFrame(raf);
  }, [event, factionsSnapshot, affectedCardUids, isMediumOrFull, isFull]);

  if (!isMediumOrFull || !active) return null;

  const isProjectileKind =
    active.kind === 'slash_execute' ||
    active.kind === 'scorch_fire' ||
    active.kind === 'siphon_drain' ||
    active.kind === 'damage_bolt' ||
    active.kind === 'lock_chain';

  return (
    <svg
      key={active.id}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[72] h-full w-full overflow-visible"
    >
      {/* Trajectory Beams / Tethers (Only when origin != target) */}
      {isProjectileKind &&
        active.targets.map((pt, idx) => {
          const dist = Math.hypot(pt.x - active.from.x, pt.y - active.from.y);
          if (dist < 18) return null;
          const d = buildArcPath(active.from, pt);
          const animClass =
            active.kind === 'siphon_drain' ? 'vfx-siphon-path' : 'vfx-proj-path';
          return (
            <g key={`beam_${idx}`}>
              {isFull && (
                <path
                  d={d}
                  fill="none"
                  stroke={active.primaryColor}
                  strokeWidth={6}
                  strokeOpacity={0.34}
                  strokeLinecap="round"
                  pathLength={100}
                  className={animClass}
                />
              )}
              <path
                d={d}
                fill="none"
                stroke={active.primaryColor}
                strokeWidth={2.5}
                strokeLinecap="round"
                pathLength={100}
                className={animClass}
              />
              <path
                d={d}
                fill="none"
                stroke={active.coreColor}
                strokeWidth={1.1}
                strokeLinecap="round"
                pathLength={100}
                className={animClass}
              />
            </g>
          );
        })}

      {/* Precision Impact / Localized Sigil at exact Target Coordinates */}
      {active.targets.map((pt, idx) => (
        <g key={`imp_${idx}`}>
          {/* Execute / Slash Cross-Cut */}
          {active.kind === 'slash_execute' && (
            <>
              <line
                x1={pt.x - 28}
                y1={pt.y - 28}
                x2={pt.x + 28}
                y2={pt.y + 28}
                stroke={active.primaryColor}
                strokeWidth={isFull ? 4.5 : 3}
                strokeLinecap="round"
                pathLength={60}
                className="vfx-slash-cross"
              />
              <line
                x1={pt.x + 28}
                y1={pt.y - 28}
                x2={pt.x - 28}
                y2={pt.y + 28}
                stroke={active.coreColor}
                strokeWidth={isFull ? 2.2 : 1.6}
                strokeLinecap="round"
                pathLength={60}
                className="vfx-slash-cross"
              />
            </>
          )}

          {/* Banish / Void Implosion Ring */}
          {active.kind === 'banish_void' && (
            <>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={30}
                fill="none"
                stroke={active.primaryColor}
                strokeWidth={2}
                strokeDasharray="6 4"
                className="vfx-void-ring"
              />
              {isFull && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={18}
                  fill="none"
                  stroke={active.coreColor}
                  strokeWidth={1.2}
                  className="vfx-void-ring"
                />
              )}
            </>
          )}

          {/* Lock / Shackle Diamond */}
          {active.kind === 'lock_chain' && (
            <polygon
              points={`${pt.x},${pt.y - 24} ${pt.x + 24},${pt.y} ${pt.x},${pt.y + 24} ${pt.x - 24},${pt.y}`}
              fill="none"
              stroke={active.coreColor}
              strokeWidth={2}
              className="vfx-sigil-ring"
            />
          )}

          {/* Chronobreak Astrolabe / Buff Halo / Chaos Rupture */}
          {(active.kind === 'chrono_clock' ||
            active.kind === 'buff_aegis' ||
            active.kind === 'chaos_rupture' ||
            active.kind === 'deathwish_soul') && (
            <>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={34}
                fill="none"
                stroke={active.primaryColor}
                strokeWidth={2}
                strokeDasharray={
                  active.kind === 'chrono_clock' ? '4 4' : '12 4'
                }
                className="vfx-sigil-ring"
              />
              {isFull && (
                <polygon
                  points={`${pt.x},${pt.y - 26} ${pt.x + 26},${pt.y} ${pt.x},${pt.y + 26} ${pt.x - 26},${pt.y}`}
                  fill="none"
                  stroke={active.coreColor}
                  strokeWidth={1.2}
                  className="vfx-sigil-ring"
                />
              )}
            </>
          )}

          {/* Crisp Expanding Impact Ring for Damage / Scorch / Siphon / Execute */}
          {(active.kind === 'damage_bolt' ||
            active.kind === 'scorch_fire' ||
            active.kind === 'siphon_drain' ||
            active.kind === 'slash_execute') && (
            <>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={active.kind === 'scorch_fire' ? 36 : 22}
                fill="none"
                stroke={active.primaryColor}
                strokeWidth={isFull ? 2.4 : 1.6}
                className="vfx-impact-ring"
              />
              {isFull && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={12}
                  fill="none"
                  stroke={active.coreColor}
                  strokeWidth={1.2}
                  className="vfx-impact-ring"
                />
              )}
            </>
          )}
        </g>
      ))}
    </svg>
  );
}
