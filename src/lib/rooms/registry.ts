/**
 * Creates and finds rooms. Rooms live in memory only, so a restart clears them.
 */
import { Room, type RoomDeps } from './room';

export class RoomRegistry {
	readonly #rooms = new Map<string, Room>();
	readonly #deps: RoomDeps;
	readonly #newRoomId: () => string;

	constructor(deps: RoomDeps, newRoomId: () => string) {
		this.#deps = deps;
		this.#newRoomId = newRoomId;
	}

	create(): Room {
		const room = new Room(this.#newRoomId(), this.#deps);
		this.#rooms.set(room.id, room);
		return room;
	}

	get(id: string): Room | undefined {
		return this.#rooms.get(id);
	}
}
