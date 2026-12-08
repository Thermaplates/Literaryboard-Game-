export interface RoomListingRecord {
  roomId: string;
  clients: number;
  metadata?: {
    roomCode?: unknown;
    hostName?: unknown;
    mode?: unknown;
    maxSeats?: unknown;
    playerCount?: unknown;
    phase?: unknown;
    allOfOne?: unknown;
    hasPassword?: unknown;
    isPublicRoom?: unknown;
  };
}

export interface PublicRoomListing {
  roomCode: string;
  hostName: string;
  mode: 'duel' | 'conquest';
  maxSeats: number;
  playerCount: number;
  allOfOne: boolean;
  hasPassword: boolean;
}

export function toPublicRoomListings(
  listings: RoomListingRecord[]
): PublicRoomListing[] {
  return listings.flatMap((listing) => {
    const metadata = listing.metadata;
    const maxSeats = Number(metadata?.maxSeats);
    const playerCount = Number(metadata?.playerCount ?? listing.clients);
    const mode = metadata?.mode;
    const roomCode =
      typeof metadata?.roomCode === 'string' ? metadata.roomCode : listing.roomId;

    if (
      metadata?.isPublicRoom !== true ||
      metadata.phase !== 'lobby' ||
      (mode !== 'duel' && mode !== 'conquest') ||
      !Number.isInteger(maxSeats) ||
      !Number.isInteger(playerCount) ||
      playerCount >= maxSeats
    ) {
      return [];
    }

    return [{
      roomCode,
      hostName: typeof metadata.hostName === 'string' ? metadata.hostName : 'Pemain',
      mode,
      maxSeats,
      playerCount,
      allOfOne: metadata.allOfOne === true,
      hasPassword: metadata.hasPassword === true,
    }];
  });
}
