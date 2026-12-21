/**
 * Messages between a client and its room over the WebSocket, as JSON.
 * `parse*` validate untrusted input and return `null` for anything malformed.
 */
import type { MemberId, Quality, RoomSnapshot, VideoId } from './rooms/model';
import type { Seconds } from './sync/playback';

/** Commands that change the room, attributed to the member who sent them. */
export type RoomCommand =
	| { readonly type: 'play' }
	| { readonly type: 'pause' }
	| { readonly type: 'seek'; readonly position: Seconds }
	| { readonly type: 'load'; readonly url: string }
	| { readonly type: 'switch'; readonly videoId: VideoId }
	| { readonly type: 'setQuality'; readonly quality: Quality }
	| { readonly type: 'stalled' }
	| { readonly type: 'ready' };

export type ClientMessage =
	| { readonly type: 'join'; readonly name: string }
	| { readonly type: 'ping'; readonly sent: number }
	| RoomCommand;

export type ServerMessage =
	| { readonly type: 'welcome'; readonly memberId: MemberId }
	| { readonly type: 'pong'; readonly sent: number; readonly serverTime: number }
	| { readonly type: 'room'; readonly room: RoomSnapshot }
	/** A short human-readable note about what someone did, e.g. "Ana paused". */
	| { readonly type: 'notice'; readonly text: string }
	| { readonly type: 'error'; readonly message: string };

/** Longest display name accepted, after trimming. */
export const MAX_NAME_LENGTH = 32;

/** Validates a message from a client. Names are trimmed and must be non-empty. */
export function parseClientMessage(raw: string): ClientMessage | null {
	throw new Error('not implemented');
}

/** Reads a message from the server. The server is trusted, so this only checks the envelope. */
export function parseServerMessage(raw: string): ServerMessage | null {
	throw new Error('not implemented');
}
