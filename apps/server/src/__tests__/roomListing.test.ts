import test from 'node:test';
import assert from 'node:assert/strict';
import { toPublicRoomListings } from '../rooms/roomListing.js';

test('public room listings contain only available online lobby rooms', () => {
  const rooms = toPublicRoomListings([
    {
      roomId: 'room-1',
      clients: 1,
      metadata: {
        roomCode: 'AB234',
        hostName: 'Host',
        mode: 'duel',
        maxSeats: 2,
        playerCount: 1,
        phase: 'lobby',
        hasPassword: true,
        isPublicRoom: true,
      },
    },
    {
      roomId: 'room-2',
      clients: 1,
      metadata: {
        mode: 'duel',
        maxSeats: 2,
        playerCount: 1,
        phase: 'playing',
        isPublicRoom: true,
      },
    },
    {
      roomId: 'room-3',
      clients: 1,
      metadata: {
        mode: 'duel',
        maxSeats: 2,
        playerCount: 1,
        phase: 'lobby',
        isPublicRoom: false,
      },
    },
    {
      roomId: 'room-4',
      clients: 2,
      metadata: {
        mode: 'duel',
        maxSeats: 2,
        playerCount: 2,
        phase: 'lobby',
        isPublicRoom: true,
      },
    },
  ]);

  assert.deepEqual(rooms, [
    {
      roomCode: 'AB234',
      hostName: 'Host',
      mode: 'duel',
      maxSeats: 2,
      playerCount: 1,
      allOfOne: false,
      hasPassword: true,
    },
  ]);
});
