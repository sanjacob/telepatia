/**
 * The shapes a room is described by, shared by server and client.
 */
import type { Seconds, Timeline } from '../sync/playback';

/** Maximum video height. */
export const QUALITIES = [360, 480, 720, 1080, 1440, 2160] as const;
export type Quality = (typeof QUALITIES)[number];
export const DEFAULT_QUALITY: Quality = 1080;

export function isQuality(value: unknown): value is Quality {
	return QUALITIES.includes(value as Quality);
}

export type MemberId = string;
export type VideoId = string;

export interface Member {
	readonly id: MemberId;
	readonly name: string;
}

/** How the browser loads a video: one progressive file, or an HLS playlist. */
export type MediaFormat = 'file' | 'hls';

/** One video a member can pick when a link holds several, such as a torrent. */
export interface FileOption {
	readonly id: string;
	readonly name: string;
	readonly bytes: number;
}

export type VideoStatus =
	| { readonly kind: 'fetching' }
	/** Waiting for a member to pick which video to play. */
	| { readonly kind: 'choosing'; readonly options: readonly FileOption[] }
	| {
			readonly kind: 'ready';
			readonly src: string;
			readonly format: MediaFormat;
			readonly duration: Seconds;
	  }
	| { readonly kind: 'failed'; readonly reason: string };

export interface Video {
	readonly id: VideoId;
	readonly url: string;
	/** The source's title once known, otherwise the URL. */
	readonly title: string;
	readonly status: VideoStatus;
	/** Where this video was left when the room last switched away from it. */
	readonly savedPosition: Seconds;
}

/** Everything a client needs to render a room. Sent whole on every change. */
export interface RoomSnapshot {
	readonly id: string;
	readonly quality: Quality;
	readonly members: readonly Member[];
	readonly videos: readonly Video[];
	readonly current: VideoId | null;
	/** Whether members want the video to play. */
	readonly playing: boolean;
	/** The clock every client follows. Runs only when playing and nobody is waited for. */
	readonly timeline: Timeline;
	/** Members whose video is not ready, in join order. */
	readonly waitingFor: readonly MemberId[];
	/** True while the server is still fetching the current video. */
	readonly preparing: boolean;
}
