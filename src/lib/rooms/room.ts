/**
 * One watch party: its members, its videos and the shared timeline.
 *
 * The room is the single authority. Members send commands; the room applies
 * them in arrival order and sends every member the resulting snapshot, so
 * concurrent commands resolve as "last one wins" and everyone agrees.
 *
 * The timeline runs only while members want it to play, the current video is
 * ready on the server, and no member is stalled. Anyone stalling freezes it
 * for everyone until they recover.
 */
import type { RoomCommand, ServerMessage } from '../protocol';
import type { MediaLibrary } from '../server/media/library';
import type { ServerMillis } from '../sync/playback';
import type { MemberId, Quality, RoomSnapshot } from './model';

export interface RoomDeps {
	readonly media: MediaLibrary;
	readonly now: () => ServerMillis;
	/** Makes a new unique id for members and videos. */
	readonly newId: () => string;
}

/** Delivers one message to one member. */
export type Send = (message: ServerMessage) => void;

export class Room {
	readonly id: string;

	constructor(id: string, deps: RoomDeps, quality?: Quality) {
		throw new Error('not implemented');
	}

	/**
	 * Adds a member. They are sent a welcome and then every snapshot.
	 * While a video is current, a new member counts as stalled until they report ready.
	 */
	join(name: string, send: Send): MemberId {
		throw new Error('not implemented');
	}

	/** Removes a member. Unknown ids are ignored. */
	leave(memberId: MemberId): void {
		throw new Error('not implemented');
	}

	/**
	 * Applies a member's command and broadcasts the result.
	 * `play` at or past the end restarts from 0.
	 * `load` adds the video, makes it current and starts fetching it; the room waits until it is ready.
	 * `switch` saves the current position and resumes the other video where it was left.
	 * `setQuality` refetches the current video at the new quality.
	 * Invalid commands (unknown video, unknown member) send that member an error and change nothing.
	 */
	handle(memberId: MemberId, command: RoomCommand): void {
		throw new Error('not implemented');
	}

	/** The room as members see it now. */
	snapshot(): RoomSnapshot {
		throw new Error('not implemented');
	}

	get isEmpty(): boolean {
		throw new Error('not implemented');
	}
}
