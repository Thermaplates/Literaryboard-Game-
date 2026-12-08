import test from 'node:test';
import assert from 'node:assert/strict';
import { hashRoomPassword, verifyRoomPassword } from '../rooms/roomPassword.js';

test('room password hash verifies only the matching password', () => {
  const passwordHash = hashRoomPassword('aether-secret');

  assert.equal(verifyRoomPassword('aether-secret', passwordHash), true);
  assert.equal(verifyRoomPassword('wrong-secret', passwordHash), false);
  assert.equal(verifyRoomPassword(undefined, passwordHash), false);
  assert.equal(verifyRoomPassword('x'.repeat(65), passwordHash), false);
  assert.equal(verifyRoomPassword(undefined, null), true);
});
