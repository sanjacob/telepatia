/**
 * Where a room gets playable files from. The room only knows this interface;
 * the YouTube adapter is one implementation.
 */
import type { Quality } from '../../rooms/model';
import type { Seconds } from '../../sync/playback';

export interface MediaInfo {
	/** Identifies the file; safe to put in a URL path. */
	readonly key: string;
	readonly title: string;
	readonly duration: Seconds;
}

export class MediaError extends Error {}

export interface MediaLibrary {
	/**
	 * Makes `url` available at `quality`, downloading it if not cached.
	 * Concurrent calls for the same video and quality share one download.
	 * @throws MediaError when the URL is not supported or the download fails.
	 */
	fetch(url: string, quality: Quality): Promise<MediaInfo>;
	/** Path of the cached file for `key`, or `null` if there is none or the key is invalid. */
	pathFor(key: string): string | null;
}

/** URL path clients load a media file from. */
export function mediaSrc(key: string): string {
	return `/media/${key}`;
}
