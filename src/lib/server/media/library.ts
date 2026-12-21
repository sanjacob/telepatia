/**
 * Where a room gets playable media from. The room only knows this interface;
 * each source (YouTube, Real-Debrid) implements it, and a router combines them.
 */
import type { FileOption, MediaFormat, Quality } from '../../rooms/model';
import type { Seconds } from '../../sync/playback';

export interface MediaInfo {
	/** Identifies the media; safe to put in a URL path. Starts with its source's prefix. */
	readonly key: string;
	readonly title: string;
	readonly duration: Seconds;
	/** How the browser should load it: one progressive file, or an HLS playlist. */
	readonly format: MediaFormat;
}

export type FetchResult =
	| { readonly kind: 'ready'; readonly media: MediaInfo }
	/** The URL holds several videos; fetch again with one option's id as the choice. */
	| { readonly kind: 'choose'; readonly options: readonly FileOption[] };

export class MediaError extends Error {}

export interface MediaLibrary {
	/**
	 * Makes `url` playable, preferring `quality` where the source offers a choice.
	 * `choice` picks one of the options from an earlier 'choose' result.
	 * Concurrent calls for the same media share the work.
	 * @throws MediaError when the URL is not supported or the media cannot be made playable.
	 */
	fetch(url: string, quality: Quality, choice?: string): Promise<FetchResult>;

	/**
	 * Answers a browser's request for `key`. `path` is empty for the media itself, or names
	 * a playlist or segment inside HLS media. `range` is the request's Range header.
	 * Returns null when the key or path is unknown.
	 */
	serve(key: string, path: string, range: string | null): Promise<Response | null>;
}

/** A library that also says which URLs and keys belong to it, so a router can combine sources. */
export interface MediaSource extends MediaLibrary {
	/** Every key this source makes starts with `${prefix}-`. */
	readonly prefix: string;
	/** Whether this source can try `url`. Cheap and offline. */
	accepts(url: string): boolean;
}

/** URL path the browser loads media from. */
export function mediaSrc(media: MediaInfo): string {
	return media.format === 'hls' ? `/media/${media.key}/index.m3u8` : `/media/${media.key}`;
}
