/**
 * Messages between a client and its room over the WebSocket, as JSON.
 * `parse*` validate untrusted input and return `null` for anything malformed.
 */
import {
	isQuality,
	type MemberId,
	type Quality,
	type RoomSnapshot,
	type VideoId
} from './rooms/model';
import type { Seconds } from './sync/playback';

/** Commands that change the room, attributed to the member who sent them. */
export type RoomCommand =
	| { readonly type: 'play' }
	| { readonly type: 'pause' }
	| { readonly type: 'seek'; readonly position: Seconds }
	| { readonly type: 'load'; readonly url: string }
	| { readonly type: 'switch'; readonly videoId: VideoId }
	/** Picks which of a video's options to play, when it is choosing. */
	| { readonly type: 'choose'; readonly videoId: VideoId; readonly optionId: string }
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
	const data = parseObject(raw);
	if (!data) return null;
	switch (data.type) {
		case 'join': {
			const name = typeof data.name === 'string' ? data.name.trim() : '';
			return name && name.length <= MAX_NAME_LENGTH ? { type: 'join', name } : null;
		}
		case 'ping':
			return isFiniteNumber(data.sent) ? { type: 'ping', sent: data.sent } : null;
		case 'play':
		case 'pause':
		case 'stalled':
		case 'ready':
			return { type: data.type };
		case 'seek':
			return isFiniteNumber(data.position) && data.position >= 0
				? { type: 'seek', position: data.position }
				: null;
		case 'load':
			return isNonEmptyString(data.url) ? { type: 'load', url: data.url } : null;
		case 'switch':
			return isNonEmptyString(data.videoId) ? { type: 'switch', videoId: data.videoId } : null;
		case 'choose':
			return isNonEmptyString(data.videoId) && isNonEmptyString(data.optionId)
				? { type: 'choose', videoId: data.videoId, optionId: data.optionId }
				: null;
		case 'setQuality':
			return isQuality(data.quality) ? { type: 'setQuality', quality: data.quality } : null;
		default:
			return null;
	}
}

const SERVER_TYPES = new Set(['welcome', 'pong', 'room', 'notice', 'error']);

/** Reads a message from the server. The server is trusted, so this only checks the envelope. */
export function parseServerMessage(raw: string): ServerMessage | null {
	const data = parseObject(raw);
	return data && typeof data.type === 'string' && SERVER_TYPES.has(data.type)
		? (data as unknown as ServerMessage)
		: null;
}

function parseObject(raw: string): Record<string, unknown> | null {
	try {
		const data: unknown = JSON.parse(raw);
		return typeof data === 'object' && data !== null && !Array.isArray(data)
			? (data as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0 && value.length <= 2048;
}
