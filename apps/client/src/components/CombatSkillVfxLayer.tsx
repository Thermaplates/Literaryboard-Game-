import { useEffect, useRef, useState } from 'react';
import {
  computePresetTotalDurationMs,
  findCardInFactions,
  resolveVfxPresetFromLibrary,
  type CardDefinition,
  type FactionDefinition,
  type GameEvent,
} from '@aetherboard/shared';
import { useGameSettings } from '../utils/gameSettings';
import { useVfxLibrary } from '../contexts/VfxLibraryContext';
import { UnifiedVfxStage } from '../vfx/UnifiedVfxStage';
import type { VfxBurstRequest } from '../vfx/vfxEngineTypes';

interface CombatSkillVfxLayerProps {
  event: GameEvent | null;
  factionsSnapshot: Record<string, FactionDefinition>;
  affectedCardUids?: string[];
  fxEnabled: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface ResolvedSkillVfxPlan {
  effectKey?: string;
  presetId?: string;
  fallbackPresetId: string;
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

function resolveEffectKeyMeta(rawEff: string): {
  effectKey: string;
  fallbackPresetId: string;
} {
  const normalizedEff =
    rawEff === 'amaterasu_sunclair'
      ? 'sunclair'
      : rawEff === 'shuten_massacre'
        ? 'shuten_mass_execute'
        : rawEff === 'bounty_choose'
          ? 'mark_bounty'
          : rawEff;

  let fb = 'vfx_arcane_comet';
  if (
    normalizedEff.includes('execute') ||
    normalizedEff === 'judgement_banish'
  ) {
    fb = 'vfx_execute_cleave';
  } else if (
    normalizedEff.includes('scorch') ||
    normalizedEff === 'sunclair' ||
    normalizedEff === 'destroy_enemy_row'
  ) {
    fb = 'vfx_scorch_flame';
  } else if (
    normalizedEff.includes('banish') ||
    normalizedEff === 'curse_transform' ||
    normalizedEff === 'chronobreak' ||
    normalizedEff === 'nullify_eternal_loop' ||
    normalizedEff === 'zugo_boneeater' ||
    normalizedEff === 'summon_graveyard' ||
    normalizedEff === 'summon_any_graveyard' ||
    normalizedEff === 'siphon_ally_to_one' ||
    normalizedEff === 'consume_ally_choose' ||
    normalizedEff === 'devour_hand_choose'
  ) {
    fb = 'vfx_void_banish';
  } else if (
    normalizedEff.includes('shield') ||
    normalizedEff.includes('lock') ||
    normalizedEff === 'stabilize_row' ||
    normalizedEff === 'weather_frost'
  ) {
    fb = 'vfx_aegis_hex';
  } else if (
    normalizedEff === 'purify_row' ||
    normalizedEff === 'grant_tp_row' ||
    normalizedEff === 'spy_draw' ||
    normalizedEff === 'summon_deck' ||
    normalizedEff === 'summon_faction_card' ||
    normalizedEff === 'summon_kraken' ||
    normalizedEff === 'weather_clear' ||
    normalizedEff === 'weather_rally'
  ) {
    fb = 'vfx_sanctuary_pillars';
  } else if (
    normalizedEff.includes('buff') ||
    normalizedEff.includes('boost') ||
    normalizedEff === 'cosmic_ascend' ||
    normalizedEff === 'engine_neighbor' ||
    normalizedEff === 'clockwork_overdrive' ||
    normalizedEff === 'alchemical_transmute' ||
    normalizedEff === 'berserk_self' ||
    normalizedEff === 'swap_ally_row'
  ) {
    fb = 'vfx_solar_buff';
  } else if (
    normalizedEff === 'damage_row_all' ||
    normalizedEff === 'weather_bloodmoon' ||
    normalizedEff === 'weather_storm' ||
    normalizedEff === 'weather_corrosion' ||
    normalizedEff === 'weather_eclipse'
  ) {
    fb = 'vfx_enemy_cataclysm';
  } else if (
    normalizedEff === 'damage_enemy_top' ||
    normalizedEff === 'hunter_mark_shot' ||
    normalizedEff === 'drain_choose' ||
    normalizedEff === 'mark_bounty' ||
    normalizedEff === 'plunder_weak_to_deck' ||
    normalizedEff === 'seize_unit_choose' ||
    normalizedEff === 'steal_buff_choose' ||
    normalizedEff === 'steal_hand_card' ||
    normalizedEff === 'swap_power_choose' ||
    normalizedEff === 'engine_damage' ||
    normalizedEff === 'move_enemy_row' ||
    normalizedEff === 'push_enemy_row'
  ) {
    fb = 'vfx_crimson_cross';
  }

  return { effectKey: normalizedEff, fallbackPresetId: fb };
}

function inferEventVfxPlans(
  event: GameEvent,
  cardDef?: CardDefinition
): ResolvedSkillVfxPlan[] {
  if (
    event.kind === 'system' ||
    event.kind === 'pass' ||
    event.kind === 'auto_pass' ||
    event.kind === 'round_end' ||
    event.kind === 'play_phantom'
  ) {
    return [];
  }

  const text = `${event.title} ${event.subtitle}`.toLowerCase();

  if (event.kind === 'order_skill') {
    const ord = cardDef?.orderEffect;
    if (ord === 'execute_enemy' || ord === 'execute_aether_all') {
      return [{ effectKey: 'order_execute', fallbackPresetId: 'vfx_execute_cleave' }];
    }
    if (ord === 'armor_self') {
      return [{ effectKey: 'order_shield', fallbackPresetId: 'vfx_aegis_hex' }];
    }
    if (ord === 'buff_ally' || ord === 'grant_tp_ally') {
      return [{ effectKey: 'order_buff', fallbackPresetId: 'vfx_solar_buff' }];
    }
    if (ord === 'last_stand_scorch') {
      return [{ effectKey: 'scorch_highest', fallbackPresetId: 'vfx_scorch_flame' }];
    }
    if (ord === 'temporal_stasis') {
      return [{ effectKey: 'lock_row_all', fallbackPresetId: 'vfx_aegis_hex' }];
    }
    if (ord === 'clone_self') {
      return [{ effectKey: 'clone_self', fallbackPresetId: 'vfx_arcane_comet' }];
    }
    return [{ effectKey: 'order_damage', fallbackPresetId: 'vfx_golden_slash' }];
  }

  const plans: ResolvedSkillVfxPlan[] = [];
  const primaryEff: string = cardDef?.effect ?? '';

  if (primaryEff && primaryEff !== 'none') {
    const meta = resolveEffectKeyMeta(primaryEff);
    plans.push({
      presetId: cardDef?.vfxPresetId,
      effectKey: meta.effectKey,
      fallbackPresetId: meta.fallbackPresetId,
    });
  } else if (cardDef?.vfxPresetId) {
    plans.push({
      presetId: cardDef.vfxPresetId,
      fallbackPresetId: 'vfx_golden_slash',
    });
  }

  if (
    event.kind === 'play_card' &&
    cardDef?.extraSkills &&
    cardDef.extraSkills.length > 0
  ) {
    for (const extra of cardDef.extraSkills) {
      if (!extra.effect || extra.effect === 'none') continue;
      const meta = resolveEffectKeyMeta(extra.effect);
      const alreadyPrimary =
        plans.length > 0 && plans[0].effectKey === meta.effectKey;
      if (!alreadyPrimary) {
        plans.push({
          effectKey: meta.effectKey,
          fallbackPresetId: meta.fallbackPresetId,
        });
      }
    }
  }

  if (plans.length > 0) {
    return plans;
  }

  if (
    text.includes('chaos mode') ||
    text.includes('chronobreak') ||
    event.kind === 'overclock'
  ) {
    return [{ effectKey: 'chronobreak', fallbackPresetId: 'vfx_void_banish' }];
  }
  if (
    text.includes('execute') ||
    text.includes('eksekusi') ||
    text.includes('pembantaian') ||
    text.includes('tebas') ||
    text.includes('judgement')
  ) {
    return [{ effectKey: 'execute_choose', fallbackPresetId: 'vfx_execute_cleave' }];
  }
  if (text.includes('scorch') || text.includes('sunclair') || text.includes('hangus')) {
    return [{ effectKey: 'scorch_highest', fallbackPresetId: 'vfx_scorch_flame' }];
  }
  if (text.includes('banish') || text.includes('lebur') || text.includes('kutukan')) {
    return [{ effectKey: 'banish_choose', fallbackPresetId: 'vfx_void_banish' }];
  }
  if (text.includes('lock') || text.includes('kunci') || text.includes('stasis')) {
    return [{ effectKey: 'lock_unit', fallbackPresetId: 'vfx_aegis_hex' }];
  }
  if (event.kind === 'deathwish' || event.kind === 'null_summon' || event.kind === 'eternal_loop') {
    return [{ effectKey: 'banish_choose', fallbackPresetId: 'vfx_void_banish' }];
  }
  if (event.kind === 'weather_tick' || event.kind === 'goblin_raid' || event.kind === 'env_event') {
    return [{ effectKey: 'damage_row_all', fallbackPresetId: 'vfx_enemy_cataclysm' }];
  }
  if (
    event.kind === 'bounty_claim' ||
    text.includes('damage') ||
    text.includes('serang') ||
    text.includes('dorong') ||
    text.includes('plunder')
  ) {
    return [{ effectKey: 'damage_choose', fallbackPresetId: 'vfx_crimson_cross' }];
  }
  if (
    event.kind === 'leader_skill' ||
    event.kind === 'engine_tick' ||
    text.includes('shield') ||
    text.includes('armor') ||
    text.includes('buff') ||
    text.includes('ascend')
  ) {
    return [{ effectKey: 'buff_row_all', fallbackPresetId: 'vfx_solar_buff' }];
  }

  return [];
}

export function CombatSkillVfxLayer({
  event,
  factionsSnapshot,
  affectedCardUids = [],
}: CombatSkillVfxLayerProps) {
  const { settings } = useGameSettings();
  const vfxLibrary = useVfxLibrary();
  const [bursts, setBursts] = useState<VfxBurstRequest[]>([]);
  const lastEventIdRef = useRef<string | null>(null);
  const timeoutsRef = useRef<number[]>([]);
  const rafIdsRef = useRef<number[]>([]);

  const factionsSnapshotRef = useRef(factionsSnapshot);
  factionsSnapshotRef.current = factionsSnapshot;
  const affectedUidsRef = useRef<string[]>(affectedCardUids);
  affectedUidsRef.current = affectedCardUids;
  const vfxLibraryRef = useRef(vfxLibrary);
  vfxLibraryRef.current = vfxLibrary;
  const graphicsQualityRef = useRef(settings.graphicsQuality);
  graphicsQualityRef.current = settings.graphicsQuality;

  useEffect(() => {
    return () => {
      for (const rafId of rafIdsRef.current) {
        window.cancelAnimationFrame(rafId);
      }
      rafIdsRef.current = [];
      for (const tid of timeoutsRef.current) {
        window.clearTimeout(tid);
      }
      timeoutsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!event || lastEventIdRef.current === event.id) return;
    lastEventIdRef.current = event.id;

    const snap = factionsSnapshotRef.current;
    const lib = vfxLibraryRef.current;
    const cardDef = event.cardId
      ? findCardInFactions(snap, event.cardId)?.card
      : undefined;

    const plans = inferEventVfxPlans(event, cardDef);
    if (plans.length === 0) return;

    const quality = graphicsQualityRef.current;
    const isFull = quality === 'full';
    const isMedium = quality === 'medium';

    // Wait 1 animation frame so newly placed cards and combatFloats are mounted in DOM at exact coordinates.
    // Do NOT cancel on sibling re-renders (e.g. unstable affectedCardUids arrays).
    const rafId = window.requestAnimationFrame(() => {
      const from =
        findCardPoint(event.highlightCardUid) ||
        findRowPoint(event.actorSeatId, 'front');
      if (!from) return;

      const targetPoints: Point[] = [];
      const maxTargets = isFull ? 6 : isMedium ? 4 : 2;
      for (const uid of affectedUidsRef.current) {
        if (uid === event.highlightCardUid) continue;
        const pt = findCardPoint(uid);
        if (pt) targetPoints.push(pt);
        if (targetPoints.length >= maxTargets) break;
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

      // Self-centered sigil fallback (Buff / Shield / Chronobreak / Deathwish)
      if (targetPoints.length === 0) {
        targetPoints.push(from);
      }

      plans.forEach((plan, planIdx) => {
        const preset = resolveVfxPresetFromLibrary(lib, {
          presetId: plan.presetId,
          effectKey: plan.effectKey,
          fallbackPresetId: plan.fallbackPresetId,
        });

        const spawnBurst = () => {
          const burstId = `${event.id}_${planIdx}_${Date.now()}`;
          const isSupportSkill =
            planIdx > 0 &&
            (plan.fallbackPresetId === 'vfx_aegis_hex' ||
              plan.fallbackPresetId === 'vfx_solar_buff' ||
              plan.fallbackPresetId === 'vfx_sanctuary_pillars');
          const resolvedTargets = isSupportSkill ? [from] : targetPoints;

          const newBurst: VfxBurstRequest = {
            id: burstId,
            preset,
            from,
            targets: resolvedTargets,
            label: cardDef?.name ?? event.title,
          };

          setBursts((prev) => [...prev.slice(-6), newBurst]);

          const ttlMs = computePresetTotalDurationMs(preset) + 450;
          const tid = window.setTimeout(() => {
            setBursts((prev) => prev.filter((b) => b.id !== burstId));
          }, ttlMs);
          timeoutsRef.current.push(tid);
        };

        if (planIdx === 0) {
          spawnBurst();
        } else {
          const staggerTid = window.setTimeout(spawnBurst, planIdx * 300);
          timeoutsRef.current.push(staggerTid);
        }
      });
    });

    rafIdsRef.current.push(rafId);
  }, [event]);

  return (
    <UnifiedVfxStage
      bursts={bursts}
      graphicsQuality={settings.graphicsQuality}
      containerMode="fixed"
      className="z-[45]"
    />
  );
}
