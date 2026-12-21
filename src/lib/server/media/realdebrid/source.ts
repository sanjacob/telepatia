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
import type { FileOption, Quality } from '../../../rooms/model';
import { MediaError, type FetchResult, type MediaInfo, type MediaSource } from '../library';
import type { RealDebridApi, TorrentFile, TorrentInfo, TorrentStatus } from './api';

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

const PREFIX = 'rd';
const FAILED: readonly TorrentStatus[] = ['magnet_error', 'error', 'virus', 'dead'];
const PLAYABLE_CONTAINERS = ['mp4', 'm4v', 'webm'];
const PLAYABLE_VIDEO = ['h264', 'avc', 'vp8', 'vp9', 'av1', 'av01'];
const PLAYABLE_AUDIO = ['aac', 'mp4a', 'mp3', 'opus', 'vorbis'];
/** Upstream answers that mean the download link has expired. */
const EXPIRED = [401, 403, 404, 410];

/** The btih hash of a magnet link, lowercased, or null if `url` is not a magnet. */
export function magnetHash(url: string): string | null {
	if (!url.startsWith('magnet:?')) return null;
	const match = /(?:^|&)xt=urn:btih:([A-Za-z0-9]{32,40})(?:&|$)/.exec(url.slice('magnet:?'.length));
	return match ? match[1].toLowerCase() : null;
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
	const supported = (codecs: string[], known: string[]) =>
		codecs.length > 0 &&
		codecs.every((codec) => known.some((k) => codec.toLowerCase().startsWith(k)));
	return (
		PLAYABLE_CONTAINERS.includes(extension(filename)) &&
		supported(videoCodecs, PLAYABLE_VIDEO) &&
		supported(audioCodecs, PLAYABLE_AUDIO)
	);
}

type Entry =
	/** A file proxied as it is. `link` is unrestricted again when `download` expires. */
	| { kind: 'file'; link: string; download: string }
	/** An HLS transcode. `urls` are the only upstream URLs its playlists have named, by index. */
	| { kind: 'hls'; master: string; urls: string[]; ids: Map<string, number> };

export function createRealDebridSource(options: RealDebridSourceOptions): MediaSource {
	const {
		api,
		fetch: upstream = fetch,
		sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
		pollEvery = 5000
	} = options;
	const entries = new Map<string, Entry>();
	/** Torrents added but not yet given a file, by magnet hash. */
	const awaitingChoice = new Map<string, string>();
	/** Torrents with a file selected, by `${hash}:${fileId}`. */
	const selected = new Map<string, string>();

	async function waitWhile(torrentId: string, busy: (status: TorrentStatus) => boolean) {
		for (;;) {
			const info = await api.torrentInfo(torrentId);
			if (!busy(info.status)) return info;
			await sleep(pollEvery);
		}
	}

	/** The hoster link for the chosen video of a magnet, or the options to choose from. */
	async function torrentLink(
		magnet: string,
		hash: string,
		choice?: string
	): Promise<string | FetchResult> {
		let torrentId = choice === undefined ? undefined : selected.get(`${hash}:${choice}`);
		if (!torrentId) {
			torrentId = awaitingChoice.get(hash) ?? (await api.addMagnet(magnet));
			awaitingChoice.set(hash, torrentId);
			const info = await waitWhile(torrentId, (status) => status === 'magnet_conversion');
			if (info.status === 'waiting_files_selection') {
				const file = pickFile(info, choice);
				if (!('id' in file)) return file;
				await api.selectFiles(torrentId, [file.id]);
				awaitingChoice.delete(hash);
				selected.set(`${hash}:${file.id}`, torrentId);
			}
		}
		const done = await waitWhile(
			torrentId,
			(status) => status !== 'downloaded' && !FAILED.includes(status)
		);
		if (done.status !== 'downloaded') {
			throw new MediaError(`Real-Debrid could not download the torrent (${done.status})`);
		}
		if (!done.links[0]) throw new MediaError('Real-Debrid gave no link for the torrent');
		return done.links[0];
	}

	/** Makes a hoster link playable and remembers how to serve it. */
	async function prepare(link: string, quality: Quality): Promise<MediaInfo> {
		const file = await api.unrestrict(link);
		const key = `${PREFIX}-${encodeURIComponent(file.id)}`;
		const infos = await api.mediaInfos(file.id).catch(() => null);
		const codecs = (tracks?: Record<string, { codec?: string }>) =>
			Object.values(tracks ?? {}).map((t) => t.codec ?? '');
		const duration = infos?.duration ?? 0;

		if (
			browserPlayable(file.filename, codecs(infos?.details?.video), codecs(infos?.details?.audio))
		) {
			entries.set(key, { kind: 'file', link, download: file.download });
			return { key, title: file.filename, duration, format: 'file' };
		}
		const master = pickStream((await api.transcode(file.id)).apple, quality);
		if (!master) throw new MediaError('Real-Debrid has no browser stream for this file');
		entries.set(key, { kind: 'hls', master, urls: [], ids: new Map() });
		return { key, title: file.filename, duration, format: 'hls' };
	}

	async function serveFile(entry: Extract<Entry, { kind: 'file' }>, range: string | null) {
		const get = () => upstream(entry.download, { headers: range ? { range } : {} });
		let response = await get();
		if (EXPIRED.includes(response.status)) {
			entry.download = (await api.unrestrict(entry.link)).download;
			response = await get();
		}
		const headers = passThrough(response);
		headers.set('accept-ranges', 'bytes');
		return new Response(response.body, { status: response.status, headers });
	}

	async function serveHls(
		key: string,
		entry: Extract<Entry, { kind: 'hls' }>,
		url: string,
		range: string | null
	) {
		const response = await upstream(url, { headers: range ? { range } : {} });
		const isPlaylist =
			(response.headers.get('content-type') ?? '').includes('mpegurl') ||
			new URL(url).pathname.endsWith('.m3u8');
		if (!response.ok || !isPlaylist) {
			return new Response(response.body, {
				status: response.status,
				headers: passThrough(response)
			});
		}
		const proxied = (uri: string) => {
			const absolute = new URL(uri, url).href;
			let id = entry.ids.get(absolute);
			if (id === undefined) {
				id = entry.urls.push(absolute) - 1;
				entry.ids.set(absolute, id);
			}
			return `/media/${key}/u/${id}`;
		};
		const text = rewritePlaylist(await response.text(), proxied);
		return new Response(text, {
			headers: { 'content-type': 'application/vnd.apple.mpegurl', 'cache-control': 'no-cache' }
		});
	}

	return {
		prefix: PREFIX,

		accepts(url) {
			if (magnetHash(url)) return true;
			try {
				const { protocol } = new URL(url);
				return protocol === 'https:' || protocol === 'http:';
			} catch {
				return false;
			}
		},

		async fetch(url, quality, choice) {
			try {
				const hash = magnetHash(url);
				const link = hash ? await torrentLink(url, hash, choice) : url;
				if (typeof link !== 'string') return link;
				return { kind: 'ready', media: await prepare(link, quality) };
			} catch (error) {
				if (error instanceof MediaError) throw error;
				throw new MediaError(
					`Real-Debrid: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		},

		async serve(key, path, range) {
			const entry = entries.get(key);
			if (!entry) return null;
			if (entry.kind === 'file') return path === '' ? serveFile(entry, range) : null;
			if (path === 'index.m3u8') return serveHls(key, entry, entry.master, range);
			const match = /^u\/(\d+)$/.exec(path);
			const url = match ? entry.urls[Number(match[1])] : undefined;
			return url ? serveHls(key, entry, url, range) : null;
		}
	};
}

/** The file to select: the chosen video, the only video, or the options to choose from. */
function pickFile(info: TorrentInfo, choice?: string): TorrentFile | FetchResult {
	const videos = info.files.filter((f) => VIDEO_EXTENSIONS.includes(extension(f.path)));
	if (videos.length === 0) throw new MediaError('This torrent has no video in it');
	if (choice !== undefined) {
		const chosen = videos.find((f) => String(f.id) === choice);
		if (!chosen) throw new MediaError("That file is not one of the torrent's videos");
		return chosen;
	}
	if (videos.length === 1) return videos[0];
	const options: FileOption[] = videos.map((f) => ({
		id: String(f.id),
		name: f.path.split('/').pop() ?? f.path,
		bytes: f.bytes
	}));
	return { kind: 'choose', options };
}

/** The best stream at or under `quality` when streams are named by height, otherwise the full one. */
function pickStream(streams: Record<string, string> | undefined, quality: Quality): string | null {
	if (!streams) return null;
	const byHeight = Object.entries(streams)
		.map(([name, url]) => ({ height: Number.parseInt(name, 10), url }))
		.filter((s) => Number.isFinite(s.height) && s.height <= quality)
		.sort((a, b) => b.height - a.height);
	return byHeight[0]?.url ?? streams.full ?? Object.values(streams)[0] ?? null;
}

/** Replaces every URI in an HLS playlist, both on its own lines and in URI="..." attributes. */
function rewritePlaylist(text: string, replace: (uri: string) => string): string {
	return text
		.split('\n')
		.map((line) => {
			const trimmed = line.trim();
			if (trimmed === '') return line;
			if (trimmed.startsWith('#')) {
				return line.replace(/URI="([^"]+)"/g, (_, uri: string) => `URI="${replace(uri)}"`);
			}
			return replace(trimmed);
		})
		.join('\n');
}

function passThrough(response: Response): Headers {
	const headers = new Headers();
	for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
		const value = response.headers.get(name);
		if (value) headers.set(name, value);
	}
	return headers;
}

function extension(name: string): string {
	return name.split('.').pop()?.toLowerCase() ?? '';
}
