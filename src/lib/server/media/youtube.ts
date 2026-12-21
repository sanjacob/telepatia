/**
 * MediaLibrary backed by yt-dlp. Downloads one browser-playable MP4 per video
 * and quality into a cache directory, with the index at the front so playback
 * can start before the whole file has been read.
 */
import type { Quality } from '../../rooms/model';
import type { MediaLibrary } from './library';

/** Runs a program with arguments (no shell) and resolves with its stdout. Rejects on a non-zero exit. */
export type RunProgram = (program: string, args: readonly string[]) => Promise<string>;

export interface YoutubeLibraryOptions {
	readonly cacheDir: string;
	readonly run: RunProgram;
	/** Defaults to `yt-dlp`. */
	readonly ytDlp?: string;
	/** Whether a file exists; injectable for tests. */
	readonly exists?: (path: string) => boolean;
	/** Moves a finished download into place; injectable for tests. */
	readonly rename?: (from: string, to: string) => Promise<void>;
}

/** YouTube's id for a watch, short or embed URL, or `null` if `url` is not a YouTube video. */
export function youtubeId(url: string): string | null {
	throw new Error('not implemented');
}

/** yt-dlp format selector preferring H.264 + AAC (plays everywhere) at or below `quality`. */
export function formatFor(quality: Quality): string {
	throw new Error('not implemented');
}

export function createYoutubeLibrary(options: YoutubeLibraryOptions): MediaLibrary {
	throw new Error('not implemented');
}
