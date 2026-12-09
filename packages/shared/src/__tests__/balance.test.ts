import test from 'node:test';
import assert from 'node:assert/strict';
import { compareFactionBalance, formatPatchVersion, STARTER_FACTIONS } from '../index.js';

const sourceFaction = STARTER_FACTIONS[0];

function factionWithCard(
  cardId: string,
  update: (card: (typeof sourceFaction.cards)[number]) => (typeof sourceFaction.cards)[number]
) {
  return {
    ...sourceFaction,
    cards: sourceFaction.cards.map((card) =>
      card.id === cardId ? update({ ...card }) : { ...card }
    ),
  };
}

test('balance history classifies increased unit power as a buff', () => {
  const card = sourceFaction.cards.find((item) => item.type === 'unit')!;
  const updated = factionWithCard(card.id, (item) => ({ ...item, power: item.power + 2 }));
  const changes = compareFactionBalance(sourceFaction, updated, 100);

  assert.equal(changes.find((entry) => entry.entityType === 'card')?.status, 'buff');
  assert.equal(changes.find((entry) => entry.entityType === 'faction')?.status, 'buff');
});

test('balance history treats a larger owner-benefiting effect as a buff', () => {
  const card = sourceFaction.cards.find((item) => item.effect === 'damage_enemy_top')!;
  const updated = factionWithCard(card.id, (item) => ({
    ...item,
    effectValue: item.effectValue + 1,
  }));
  const changes = compareFactionBalance(sourceFaction, updated, 101);

  assert.equal(changes.find((entry) => entry.entityType === 'card')?.status, 'buff');
});

test('balance history treats a higher scorch threshold as a nerf', () => {
  const card = sourceFaction.cards.find((item) => item.type === 'unit')!;
  const scorchFaction = factionWithCard(card.id, (item) => ({
    ...item,
    effect: 'scorch_highest',
    effectValue: 100,
  }));
  const updated = {
    ...scorchFaction,
    cards: scorchFaction.cards.map((item) =>
      item.id === card.id ? { ...item, effectValue: item.effectValue + 1 } : item
    ),
  };
  const changes = compareFactionBalance(scorchFaction, updated, 107);

  assert.equal(changes.find((entry) => entry.entityType === 'card')?.status, 'nerf');
});

test('balance history classifies mixed gameplay directions and mechanic changes as adjust', () => {
  const card = sourceFaction.cards.find((item) => item.type === 'unit')!;
  const updated = factionWithCard(card.id, (item) => ({
    ...item,
    power: item.power + 2,
    armor: (item.armor ?? 0) - 1,
  }));
  const changes = compareFactionBalance(sourceFaction, updated, 102);

  assert.equal(changes.find((entry) => entry.entityType === 'card')?.status, 'adjust');
  assert.equal(changes.find((entry) => entry.entityType === 'faction')?.status, 'adjust');
});

test('balance history ignores cosmetic edits and records faction-level summaries for multiple card changes', () => {
  const first = sourceFaction.cards.find((item) => item.type === 'unit')!;
  const second = sourceFaction.cards.find(
    (item) => item.type === 'unit' && item.id !== first.id
  )!;
  const cosmetic = {
    ...sourceFaction,
    authorName: 'Nama Baru',
    cards: sourceFaction.cards.map((card) =>
      card.id === first.id ? { ...card, name: 'Nama Kartu Baru' } : { ...card }
    ),
  };
  assert.deepEqual(compareFactionBalance(sourceFaction, cosmetic, 103), []);

  const mixed = {
    ...sourceFaction,
    cards: sourceFaction.cards.map((card) => {
      if (card.id === first.id) return { ...card, power: card.power + 1 };
      if (card.id === second.id) return { ...card, power: card.power - 1 };
      return { ...card };
    }),
  };
  const factionEntry = compareFactionBalance(sourceFaction, mixed, 104).find(
    (entry) => entry.entityType === 'faction'
  );
  assert.equal(factionEntry?.status, 'adjust');
  assert.match(factionEntry?.summary ?? '', /buff/);
  assert.match(factionEntry?.summary ?? '', /nerf/);
});

test('balance history classifies reduced power on spy_draw card as a buff', () => {
  const spyCard = sourceFaction.cards.find((item) => item.effect === 'spy_draw');
  assert.ok(spyCard, 'Starter faction includes a spy_draw card');
  const buffedSpy = factionWithCard(spyCard.id, (item) => ({
    ...item,
    power: Math.max(1, item.power - 1),
  }));
  const buffedChanges = compareFactionBalance(sourceFaction, buffedSpy, 105);
  assert.equal(buffedChanges.find((entry) => entry.entityType === 'card')?.status, 'buff');

  const nerfedSpy = factionWithCard(spyCard.id, (item) => ({
    ...item,
    power: item.power + 2,
  }));
  const nerfedChanges = compareFactionBalance(sourceFaction, nerfedSpy, 106);
  assert.equal(nerfedChanges.find((entry) => entry.entityType === 'card')?.status, 'nerf');
});

test('formatPatchVersion formats Patch.Weekday.DDMM.YearShort accurately', () => {
  // Tuesday 2026-12-08 -> patch 1, weekday 02, date 0812, year 226
  assert.equal(formatPatchVersion(1, new Date(2026, 11, 8)), '1.02.0812.226');
  // Monday 2026-12-07 -> weekday 01
  assert.equal(formatPatchVersion(2, new Date(2026, 11, 7)), '2.01.0712.226');
  // Sunday 2026-12-13 -> weekday 07
  assert.equal(formatPatchVersion(3, new Date(2026, 11, 13)), '3.07.1312.226');
  // Single-digit day & month zero-padding: Friday 2027-01-01 -> weekday 05, 0101, 227
  assert.equal(formatPatchVersion(4, new Date(2027, 0, 1)), '4.05.0101.227');
});
