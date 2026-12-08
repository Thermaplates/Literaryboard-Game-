import type { FactionDefinition } from '@aetherboard/shared';

export interface FactionAnalysis {
  specialty: string;
  avgPower: number;
  maxPower: number;
  unitCount: number;
  controlCount: number;
  defenseCount: number;
  comboCount: number;
  weatherCount: number;
  strengths: string[];
  weaknesses: string[];
}

const CONTROL_EFFECTS = new Set([
  'damage_choose',
  'damage_enemy_top',
  'damage_row_all',
  'drain_choose',
  'engine_damage',
  'scorch_highest',
  'execute_choose',
  'lock_unit',
  'banish_choose',
  'seize_unit_choose',
  'curse_transform',
  'destroy_enemy_row',
  'move_enemy_row',
  'mark_bounty',
]);

const COMBO_EFFECTS = new Set([
  'buff_row_all',
  'buff_row_top',
  'engine_neighbor',
  'boost_per_element',
  'boost_per_tag',
  'summon_graveyard',
  'summon_any_graveyard',
  'summon_deck',
  'summon_faction_card',
  'clone_self',
  'consume_ally_choose',
  'devour_hand_choose',
  'swap_power_choose',
  'steal_buff_choose',
  'berserk_self',
  'cosmic_nova',
  'cosmic_ascend',
]);

export function analyzeFaction(faction: FactionDefinition): FactionAnalysis {
  const units = faction.cards.filter((c) => c.type === 'unit' && !c.conquestOnly);
  const unitCount = units.length;
  const avgPower =
    unitCount > 0
      ? Math.round(units.reduce((sum, c) => sum + c.power, 0) / unitCount)
      : 0;
  const maxPower = unitCount > 0 ? Math.max(...units.map((c) => c.power)) : 0;

  let controlCount = 0;
  let defenseCount = 0;
  let comboCount = 0;
  let weatherCount = 0;
  let orderCount = 0;
  let deathwishCount = 0;
  let tauntCount = 0;
  let immuneOrOverloadSafe = 0;
  let spyCount = 0;

  for (const c of faction.cards) {
    if (c.conquestOnly) continue;
    if (CONTROL_EFFECTS.has(c.effect)) controlCount += 1;
    if (COMBO_EFFECTS.has(c.effect)) comboCount += 1;
    if (c.effect.startsWith('weather_') && c.effect !== 'weather_clear') {
      weatherCount += 1;
    }
    if (c.effect === 'spy_draw') spyCount += 1;
    if (
      c.shield ||
      (c.armor ?? 0) > 0 ||
      c.resilient ||
      c.taunt ||
      c.effect === 'shield_row_all' ||
      c.effect === 'grant_tp_row' ||
      c.effect === 'stabilize_row' ||
      c.effect === 'purify_row'
    ) {
      defenseCount += 1;
    }
    if (c.orderEffect && c.orderEffect !== 'none') orderCount += 1;
    if (c.deathwishEffect && c.deathwishEffect !== 'none') deathwishCount += 1;
    if (c.taunt) tauntCount += 1;
    if (c.immune || c.overloadImmune || c.effect === 'stabilize_row') {
      immuneOrOverloadSafe += 1;
    }
  }

  let specialty = 'Seimbang & Fleksibel';
  const buckets = [
    { label: 'Agresif & Kontrol Target', score: controlCount * 2 },
    { label: 'Benteng Pertahanan & Carryover', score: defenseCount * 2 },
    { label: 'Sinergi Baris & Summon Kombo', score: (comboCount + orderCount + deathwishCount) * 1.6 },
    { label: 'Dominasi Cuaca & Gangguan', score: (weatherCount + spyCount) * 2.4 },
  ];
  buckets.sort((a, b) => b.score - a.score);
  if ((buckets[0]?.score ?? 0) >= 6) {
    specialty = buckets[0].label;
  }

  const strengths: string[] = [];
  if (avgPower >= 240) {
    strengths.push(`Skor dasar unit tinggi (rata-rata ${avgPower} power).`);
  }
  if (controlCount >= 4) {
    strengths.push(`Kaya skill kontrol & penghancur (${controlCount} kartu target/serangan).`);
  }
  if (defenseCount >= 4) {
    strengths.push(`Tahan serangan lewat Shield, Armor, TP, atau Taunt (${defenseCount} kartu).`);
  }
  if (comboCount >= 4 || orderCount + deathwishCount >= 4) {
    strengths.push('Punya banyak pemicu kombo (Buff, Summon, Order, atau Deathwish).');
  }
  if (weatherCount >= 2 || spyCount >= 1) {
    strengths.push('Unggul mengganggu formasi baris & Link lawan lewat Cuaca/Spy.');
  }
  if (strengths.length === 0) {
    strengths.push('Distribusi unit merata dan mudah beradaptasi di ronde 1–3.');
  }

  const weaknesses: string[] = [];
  if (controlCount <= 2) {
    weaknesses.push('Minim kartu remove/kontrol — sulit menghentikan engine lawan yang sudah membesar.');
  }
  if (defenseCount <= 2) {
    weaknesses.push('Pertahanan tipis (minim Shield/Armor/Taunt) — rentan terkena Execute/Scorch/Damage.');
  }
  if (immuneOrOverloadSafe === 0 && maxPower >= 280) {
    weaknesses.push('Unit besar rawan terkena penalti Overload atau Scorch jika ditumpuk di 1 baris.');
  }
  if (orderCount + deathwishCount >= 5) {
    weaknesses.push('Banyak efek Order/Deathwish yang sangat rentan terhadap kartu Lock atau Banish.');
  }
  if (tauntCount === 0 && controlCount >= 4) {
    weaknesses.push('Tidak punya Taunt alami untuk melindungi kartu kunci.');
  }
  if (weaknesses.length === 0) {
    weaknesses.push('Bergantung pada urutan turun kartu yang tepat agar sinergi maksimal.');
  }

  return {
    specialty,
    avgPower,
    maxPower,
    unitCount,
    controlCount,
    defenseCount,
    comboCount: comboCount + orderCount + deathwishCount,
    weatherCount,
    strengths: strengths.slice(0, 3),
    weaknesses: weaknesses.slice(0, 3),
  };
}
