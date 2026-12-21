/**
 * Creates and finds rooms. Rooms live in memory only, so a restart clears them.
 */
import { Room, type RoomDeps } from './room';

export class RoomRegistry {
	constructor(deps: RoomDeps, newRoomId: () => string) {
		throw new Error('not implemented');
	}

	create(): Room {
		throw new Error('not implemented');
	}

	get(id: string): Room | undefined {
		throw new Error('not implemented');
	}
}
