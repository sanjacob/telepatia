/**
 * The Real-Debrid media source. Accepts magnet links and any web link
 * Real-Debrid can unrestrict, and streams the result through this server
 * without storing it.
 *
 * Torrents are added and downloaded on Real-Debrid first; one with several
 * videos asks the room to choose. Files a browser can play are proxied as they
 * are, with Range passed through. Others (MKV, HEVC, AC3...) are played from
 * Real-Debrid's HLS transcode, whose playlists are rewritten so every request
 * still goes through this server, and only to URLs those playlists named.
 */
import type { MediaSource } from '../library';
import type { RealDebridApi } from './api';

export interface RealDebridSourceOptions {
	readonly api: RealDebridApi;
	/** Fetches upstream media and playlists; injectable for tests. */
	readonly fetch?: typeof fetch;
	/** Waits between torrent status polls; injectable for tests. */
	readonly sleep?: (ms: number) => Promise<void>;
	readonly pollEvery?: number;
}

/** File extensions treated as video when listing a torrent's files. */
export const VIDEO_EXTENSIONS = ['mkv', 'mp4', 'm4v', 'webm', 'avi', 'mov', 'ts', 'wmv'];

/** The btih hash of a magnet link, lowercased, or null if `url` is not a magnet. */
export function magnetHash(url: string): string | null {
	throw new Error('not implemented');
}

/**
 * Whether a browser can play the file directly: an MP4 or WebM container with
 * H.264, VP9 or AV1 video and AAC, MP3, Opus or Vorbis audio.
 */
export function browserPlayable(
	filename: string,
	videoCodecs: string[],
	audioCodecs: string[]
): boolean {
	throw new Error('not implemented');
}

export function createRealDebridSource(options: RealDebridSourceOptions): MediaSource {
	throw new Error('not implemented');
}
