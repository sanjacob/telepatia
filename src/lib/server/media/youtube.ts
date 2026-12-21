/**
 * Media source backed by yt-dlp. Downloads one browser-playable MP4 per video
 * and quality into a cache directory, with the index at the front so playback
 * can start before the whole file has been read.
 */
import { existsSync } from 'node:fs';
import { rename as renameFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isQuality, type Quality } from '../../rooms/model';
import { serveFile } from './file';
import { MediaError, type FetchResult, type MediaSource } from './library';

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

const YOUTUBE_HOSTS = new Set([
	'youtube.com',
	'www.youtube.com',
	'm.youtube.com',
	'music.youtube.com'
]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const MEDIA_KEY = /^yt-([A-Za-z0-9_-]{11})-(\d+)$/;

/** YouTube's id for a watch, short or embed URL, or `null` if `url` is not a YouTube video. */
export function youtubeId(url: string): string | null {
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

	let id: string | null = null;
	if (parsed.hostname === 'youtu.be') {
		id = parsed.pathname.slice(1);
	} else if (YOUTUBE_HOSTS.has(parsed.hostname)) {
		const [, first, second] = parsed.pathname.split('/');
		id =
			first === 'watch'
				? parsed.searchParams.get('v')
				: ['embed', 'shorts', 'live'].includes(first)
					? second
					: null;
	}
	return id && VIDEO_ID.test(id) ? id : null;
}

/** yt-dlp format selector preferring H.264 + AAC (plays everywhere) at or below `quality`. */
export function formatFor(quality: Quality): string {
	const h = `[height<=${quality}]`;
	return [
		`bv*${h}[vcodec^=avc1]+ba[acodec^=mp4a]`,
		`bv*${h}[ext=mp4]+ba[ext=m4a]`,
		`b${h}[ext=mp4]`,
		`bv*${h}+ba`,
		`b${h}`
	].join('/');
}

export function createYoutubeLibrary(options: YoutubeLibraryOptions): MediaSource {
	const { cacheDir, run, ytDlp = 'yt-dlp', exists = existsSync, rename = renameFile } = options;
	const downloads = new Map<string, Promise<void>>();

	const fileFor = (key: string) => join(cacheDir, `${key}.mp4`);

	async function describe(url: string): Promise<{ title: string; duration: number }> {
		const json = await run(ytDlp, ['--dump-json', '--no-playlist', '--', url]);
		const info = JSON.parse(json) as { title?: unknown; duration?: unknown };
		return {
			title: typeof info.title === 'string' ? info.title : url,
			duration: typeof info.duration === 'number' ? info.duration : 0
		};
	}

	async function download(url: string, quality: Quality, key: string): Promise<void> {
		const finished = fileFor(key);
		if (exists(finished)) return;
		// Download under a temporary name so a half-written file is never served.
		const partial = join(cacheDir, `${key}.download.mp4`);
		await run(ytDlp, [
			'--no-playlist',
			'--format',
			formatFor(quality),
			'--merge-output-format',
			'mp4',
			'--remux-video',
			'mp4',
			'--postprocessor-args',
			'ffmpeg:-movflags +faststart',
			'--output',
			partial,
			'--',
			url
		]);
		await rename(partial, finished);
	}

	/** One shared download per key, forgotten once settled so failures can be retried. */
	function downloadOnce(url: string, quality: Quality, key: string): Promise<void> {
		let pending = downloads.get(key);
		if (!pending) {
			pending = download(url, quality, key).finally(() => downloads.delete(key));
			downloads.set(key, pending);
		}
		return pending;
	}

	return {
		prefix: 'yt',

		accepts: (url) => youtubeId(url) !== null,

		async fetch(url, quality): Promise<FetchResult> {
			const id = youtubeId(url);
			if (!id) throw new MediaError('Only YouTube video links are supported');
			const key = `yt-${id}-${quality}`;
			try {
				const [info] = await Promise.all([describe(url), downloadOnce(url, quality, key)]);
				return { kind: 'ready', media: { key, ...info, format: 'file' } };
			} catch (error) {
				throw new MediaError(`Could not fetch the video: ${messageOf(error)}`);
			}
		},

		serve(key, path, range) {
			const match = MEDIA_KEY.exec(key);
			if (path !== '' || !match || !isQuality(Number(match[2]))) return Promise.resolve(null);
			const file = fileFor(key);
			return exists(file) ? serveFile(file, range) : Promise.resolve(null);
		}
	};
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
