import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaError, type FetchResult } from '../library';
import type { MediaInfos, RealDebridApi, TorrentInfo, Transcodings, Unrestricted } from './api';
import { RealDebridError } from './api';
import { browserPlayable, createRealDebridSource, magnetHash } from './source';

const HASH = 'c12fe1c06bba254a9dc9f519b335aa7c1367a88a';
const MAGNET = `magnet:?xt=urn:btih:${HASH.toUpperCase()}&dn=Film`;

/** A Real-Debrid account in memory: torrents move to 'downloaded' once files are selected. */
class FakeApi implements RealDebridApi {
	torrents = new Map<string, TorrentInfo>();
	unrestricted = new Map<string, Unrestricted>();
	infos = new Map<string, MediaInfos>();
	transcodes = new Map<string, Transcodings>();
	torrentFiles: TorrentInfo['files'] = [];
	finalStatus: TorrentInfo['status'] = 'downloaded';
	unrestrictCount = 0;

	addMagnet = vi.fn((magnet: string) => {
		const id = `T${this.torrents.size + 1}`;
		this.torrents.set(id, {
			id,
			filename: magnet,
			status: 'waiting_files_selection',
			progress: 0,
			files: this.torrentFiles,
			links: []
		});
		return Promise.resolve(id);
	});

	torrentInfo = vi.fn((id: string) => Promise.resolve(this.torrents.get(id)!));

	selectFiles = vi.fn((id: string, fileIds: readonly number[] | 'all') => {
		const torrent = this.torrents.get(id)!;
		const chosen = torrent.files.filter((f) => fileIds === 'all' || fileIds.includes(f.id));
		this.torrents.set(id, {
			...torrent,
			status: this.finalStatus,
			progress: 100,
			links: chosen.map((f) => `https://host/${f.id}`)
		});
		return Promise.resolve();
	});

	unrestrict = vi.fn((link: string) => {
		this.unrestrictCount++;
		const found = this.unrestricted.get(link);
		if (!found) return Promise.reject(new RealDebridError(503, 'hoster_unavailable'));
		return Promise.resolve({ ...found, download: `${found.download}?n=${this.unrestrictCount}` });
	});

	mediaInfos = vi.fn((id: string) => Promise.resolve(this.infos.get(id)!));
	transcode = vi.fn((id: string) => Promise.resolve(this.transcodes.get(id)!));

	/** Registers a hoster link that unrestricts to a file with the given codecs. */
	file(link: string, id: string, filename: string, video: string, audio: string) {
		this.unrestricted.set(link, { id, filename, download: `https://dl.rd/${id}` });
		this.infos.set(id, {
			duration: 5400,
			details: { video: { und1: { codec: video } }, audio: { eng1: { codec: audio } } }
		});
		this.transcodes.set(id, {
			apple: { full: `https://stream.rd/${id}/full.m3u8` }
		});
	}
}

let api: FakeApi;
let upstream: ReturnType<typeof vi.fn<typeof fetch>>;
let responses: Map<string, () => Response>;

beforeEach(() => {
	api = new FakeApi();
	responses = new Map();
	upstream = vi.fn<typeof fetch>((input) => {
		const url = input as string;
		const respond = responses.get(url.split('?')[0]);
		return Promise.resolve(respond ? respond() : new Response('missing', { status: 404 }));
	});
});

function source() {
	return createRealDebridSource({ api, fetch: upstream, sleep: () => Promise.resolve() });
}

function ready(result: FetchResult) {
	if (result.kind !== 'ready') throw new Error(`expected ready, got ${result.kind}`);
	return result.media;
}

describe('magnetHash', () => {
	it('reads and lowercases the btih hash', () => {
		expect(magnetHash(MAGNET)).toBe(HASH);
	});
	it('rejects other URLs', () => {
		expect(magnetHash('https://example.com')).toBeNull();
		expect(magnetHash('magnet:?xt=urn:sha1:abc')).toBeNull();
	});
});

describe('browserPlayable', () => {
	it.each([
		['a.mp4', 'h264', 'aac', true],
		['a.MP4', 'avc1', 'mp3', true],
		['a.webm', 'vp9', 'opus', true],
		['a.mp4', 'av1', 'aac', true],
		['a.mkv', 'h264', 'aac', false],
		['a.mp4', 'hevc', 'aac', false],
		['a.mp4', 'h264', 'ac3', false],
		['a.mp4', 'h264', 'dts', false]
	])('%s with %s and %s → %s', (name, video, audio, expected) => {
		expect(browserPlayable(name, [video], [audio])).toBe(expected);
	});
});

describe('accepts', () => {
	it('takes magnets and web links', () => {
		const s = source();
		expect(s.prefix).toBe('rd');
		expect(s.accepts(MAGNET)).toBe(true);
		expect(s.accepts('https://hoster.example/file/123')).toBe(true);
		expect(s.accepts('ftp://hoster.example/file')).toBe(false);
		expect(s.accepts('not a url')).toBe(false);
	});
});

describe('hoster links', () => {
	it('plays a browser-friendly file directly', async () => {
		api.file('https://hoster/a', 'D1', 'Film.mp4', 'h264', 'aac');
		const media = ready(await source().fetch('https://hoster/a', 1080));
		expect(media).toEqual({ key: 'rd-D1', title: 'Film.mp4', duration: 5400, format: 'file' });
		expect(api.transcode).not.toHaveBeenCalled();
	});

	it('plays other files from the HLS transcode', async () => {
		api.file('https://hoster/b', 'D2', 'Film.mkv', 'hevc', 'eac3');
		const media = ready(await source().fetch('https://hoster/b', 1080));
		expect(media).toMatchObject({ key: 'rd-D2', format: 'hls' });
	});

	it('wraps API failures', async () => {
		await expect(source().fetch('https://hoster/unknown', 1080)).rejects.toBeInstanceOf(MediaError);
	});
});

describe('magnets', () => {
	const video = (id: number, path: string, bytes = 1000) => ({
		id,
		path,
		bytes,
		selected: 0 as const
	});

	it('selects the only video and plays it', async () => {
		api.torrentFiles = [video(1, '/Film/Film.mp4'), video(2, '/Film/info.nfo')];
		api.file('https://host/1', 'D1', 'Film.mp4', 'h264', 'aac');
		const media = ready(await source().fetch(MAGNET, 1080));
		expect(api.selectFiles).toHaveBeenCalledWith('T1', [1]);
		expect(media.key).toBe('rd-D1');
	});

	it('asks to choose when there are several videos, then reuses the torrent', async () => {
		api.torrentFiles = [
			video(1, '/S01/E01.mkv', 10),
			video(2, '/S01/E02.mkv', 20),
			video(3, '/a.txt')
		];
		api.file('https://host/2', 'D2', 'E02.mkv', 'h264', 'aac');
		const s = source();

		const first = await s.fetch(MAGNET, 1080);
		expect(first).toEqual({
			kind: 'choose',
			options: [
				{ id: '1', name: 'E01.mkv', bytes: 10 },
				{ id: '2', name: 'E02.mkv', bytes: 20 }
			]
		});

		const media = ready(await s.fetch(MAGNET, 1080, '2'));
		expect(api.addMagnet).toHaveBeenCalledTimes(1);
		expect(api.selectFiles).toHaveBeenCalledWith('T1', [2]);
		expect(media.key).toBe('rd-D2');
	});

	it('rejects a choice that is not one of the videos', async () => {
		api.torrentFiles = [video(1, '/a.mkv'), video(2, '/b.mkv')];
		await expect(source().fetch(MAGNET, 1080, '9')).rejects.toBeInstanceOf(MediaError);
	});

	it('fails when the torrent has no video', async () => {
		api.torrentFiles = [video(1, '/a.txt')];
		await expect(source().fetch(MAGNET, 1080)).rejects.toThrow(/no video/i);
	});

	it('fails when Real-Debrid cannot download the torrent', async () => {
		api.torrentFiles = [video(1, '/a.mkv')];
		api.finalStatus = 'dead';
		await expect(source().fetch(MAGNET, 1080)).rejects.toThrow(/dead/);
	});
});

describe('serving files', () => {
	beforeEach(() => api.file('https://hoster/a', 'D1', 'Film.mp4', 'h264', 'aac'));

	it('proxies the file with the Range header', async () => {
		responses.set(
			'https://dl.rd/D1',
			() =>
				new Response('abc', {
					status: 206,
					headers: { 'content-range': 'bytes 0-2/100', 'content-length': '3' }
				})
		);
		const s = source();
		await s.fetch('https://hoster/a', 1080);
		const response = (await s.serve('rd-D1', '', 'bytes=0-2'))!;
		expect(response.status).toBe(206);
		expect(response.headers.get('content-range')).toBe('bytes 0-2/100');
		expect(response.headers.get('accept-ranges')).toBe('bytes');
		expect(await response.text()).toBe('abc');
		const [, init] = upstream.mock.calls[0];
		expect(new Headers(init!.headers).get('range')).toBe('bytes=0-2');
	});

	it('refreshes an expired download link once', async () => {
		let calls = 0;
		responses.set('https://dl.rd/D1', () =>
			++calls === 1 ? new Response('gone', { status: 403 }) : new Response('ok')
		);
		const s = source();
		await s.fetch('https://hoster/a', 1080);
		const response = (await s.serve('rd-D1', '', null))!;
		expect(await response.text()).toBe('ok');
		expect(api.unrestrictCount).toBe(2);
	});

	it('knows nothing of keys it did not make', async () => {
		expect(await source().serve('rd-unknown', '', null)).toBeNull();
	});
});

describe('serving HLS', () => {
	beforeEach(() => {
		api.file('https://hoster/b', 'D2', 'Film.mkv', 'hevc', 'eac3');
		responses.set(
			'https://stream.rd/D2/full.m3u8',
			() =>
				new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nvariant/index.m3u8\n', {
					headers: { 'content-type': 'application/vnd.apple.mpegurl' }
				})
		);
		responses.set(
			'https://stream.rd/D2/variant/index.m3u8',
			() =>
				new Response(
					'#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:4,\nseg0.ts\n#EXTINF:4,\nhttps://cdn.rd/seg1.ts\n',
					{ headers: { 'content-type': 'application/vnd.apple.mpegurl' } }
				)
		);
		responses.set('https://stream.rd/D2/variant/seg0.ts', () => new Response('SEGMENT'));
	});

	async function prepared() {
		const s = source();
		await s.fetch('https://hoster/b', 1080);
		return s;
	}

	it('rewrites the playlist so every URI points back at this server', async () => {
		const s = await prepared();
		const master = await (await s.serve('rd-D2', 'index.m3u8', null))!.text();
		expect(master).toBe('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n/media/rd-D2/u/0\n');

		const variant = await (await s.serve('rd-D2', 'u/0', null))!.text();
		expect(variant).toBe(
			'#EXTM3U\n#EXT-X-MAP:URI="/media/rd-D2/u/1"\n#EXTINF:4,\n/media/rd-D2/u/2\n#EXTINF:4,\n/media/rd-D2/u/3\n'
		);
	});

	it('serves segments the playlists named', async () => {
		const s = await prepared();
		await s.serve('rd-D2', 'index.m3u8', null);
		await s.serve('rd-D2', 'u/0', null);
		expect(await (await s.serve('rd-D2', 'u/2', null))!.text()).toBe('SEGMENT');
	});

	it('refuses paths no playlist named', async () => {
		const s = await prepared();
		await s.serve('rd-D2', 'index.m3u8', null);
		expect(await s.serve('rd-D2', 'u/99', null)).toBeNull();
		expect(await s.serve('rd-D2', 'https://evil.example/x', null)).toBeNull();
	});
});
