import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BalanceHistoryStore } from '../data/BalanceHistoryStore.js';

test('balance history persists entries and reports each faction latest status', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetherboard-balance-'));
  try {
    const store = new BalanceHistoryStore(path.join(tempDir, 'history.json'));
    store.recordChanges([
      {
        id: 'old',
        timestamp: 100,
        factionId: 'faction-a',
        factionName: 'Faction A',
        entityType: 'faction',
        entityId: 'faction-a',
        entityName: 'Faction A',
        status: 'buff',
        summary: '1 buff',
        details: ['Power naik'],
      },
    ]);
    store.recordChanges([
      {
        id: 'new',
        timestamp: 200,
        factionId: 'faction-a',
        factionName: 'Faction A',
        entityType: 'faction',
        entityId: 'faction-a',
        entityName: 'Faction A',
        status: 'nerf',
        summary: '1 nerf',
        details: ['Power turun'],
      },
      {
        id: 'card-buff',
        timestamp: 200,
        factionId: 'faction-a',
        factionName: 'Faction A',
        entityType: 'card',
        entityId: 'card-a',
        entityName: 'Card A',
        status: 'buff',
        summary: 'Power naik',
        details: ['Power: 5 → 6'],
      },
    ]);

    assert.deepEqual(store.getEntries().map((entry) => entry.id), ['old', 'new', 'card-buff']);
    assert.equal(store.getFactionStatuses()['faction-a']?.status, 'nerf');
    assert.deepEqual(
      store.getFactionBuffs('faction-a').map((entry) => entry.id),
      ['card-buff', 'old']
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
