import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export interface RoomPasswordHash {
  salt: Buffer;
  digest: Buffer;
}

export function hashRoomPassword(password: string): RoomPasswordHash {
  const salt = randomBytes(16);
  return {
    salt,
    digest: scryptSync(password, salt, 32),
  };
}

export function verifyRoomPassword(
  password: unknown,
  passwordHash: RoomPasswordHash | null
): boolean {
  if (!passwordHash) return true;
  if (typeof password !== 'string' || password.length > 64) return false;

  const candidate = scryptSync(password, passwordHash.salt, 32);
  return timingSafeEqual(candidate, passwordHash.digest);
}
