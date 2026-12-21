import { describe, expect, it, vi } from 'vitest';
import { MediaError } from './library';
import { createYoutubeLibrary, formatFor, youtubeId, type RunProgram } from './youtube';

const ID = 'dQw4w9WgXcQ';

describe('youtubeId', () => {
	it.each([
		`https://www.youtube.com/watch?v=${ID}`,
		`https://youtube.com/watch?v=${ID}&t=42`,
		`https://m.youtube.com/watch?v=${ID}`,
		`https://music.youtube.com/watch?v=${ID}`,
		`https://youtu.be/${ID}`,
		`https://youtu.be/${ID}?si=abc`,
		`https://www.youtube.com/embed/${ID}`,
		`https://www.youtube.com/shorts/${ID}`
	])('reads %s', (url) => {
		expect(youtubeId(url)).toBe(ID);
	});

	it.each([
		'not a url',
		'https://vimeo.com/123',
		'https://www.youtube.com/watch?v=short',
		'https://evil.example/watch?v=dQw4w9WgXcQ',
		'file:///etc/passwd',
		'--exec=rm'
	])('rejects %s', (url) => {
		expect(youtubeId(url)).toBeNull();
	});
});

describe('formatFor', () => {
	it('caps the height', () => {
		expect(formatFor(720)).toContain('height<=720');
		expect(formatFor(720)).not.toContain('1080');
	});
});

function fakeLibrary(cached: string[] = []) {
	const files = new Set(cached);
	const run = vi.fn<RunProgram>((_program, args) => {
		if (args.includes('--dump-json')) {
			return Promise.resolve(JSON.stringify({ id: ID, title: 'Never Gonna', duration: 213 }));
		}
		files.add(args[args.indexOf('--output') + 1]);
		return Promise.resolve('');
	});
	const rename = vi.fn((from: string, to: string) => {
		files.delete(from);
		files.add(to);
		return Promise.resolve();
	});
	const library = createYoutubeLibrary({
		cacheDir: '/cache',
		run,
		exists: (path) => files.has(path),
		rename
	});
	return { library, run, files };
}

describe('createYoutubeLibrary', () => {
	it('downloads and reports the media', async () => {
		const { library, files } = fakeLibrary();
		const result = await library.fetch(`https://youtu.be/${ID}`, 720);
		expect(result).toEqual({
			kind: 'ready',
			media: { key: `yt-${ID}-720`, title: 'Never Gonna', duration: 213, format: 'file' }
		});
		expect(files.has(`/cache/yt-${ID}-720.mp4`)).toBe(true);
	});

	it('passes the URL after -- so it cannot be read as an option', async () => {
		const { library, run } = fakeLibrary();
		await library.fetch(`https://youtu.be/${ID}`, 720);
		for (const [, args] of run.mock.calls) {
			expect(args.at(-2)).toBe('--');
		}
	});

	it('skips the download when cached', async () => {
		const { library, run } = fakeLibrary([`/cache/yt-${ID}-1080.mp4`]);
		await library.fetch(`https://youtu.be/${ID}`, 1080);
		expect(run.mock.calls.filter(([, args]) => !args.includes('--dump-json'))).toHaveLength(0);
	});

	it('shares one download between concurrent requests', async () => {
		const { library, run } = fakeLibrary();
		const url = `https://youtu.be/${ID}`;
		await Promise.all([library.fetch(url, 720), library.fetch(url, 720)]);
		expect(run.mock.calls.filter(([, args]) => !args.includes('--dump-json'))).toHaveLength(1);
	});

	it('rejects URLs that are not YouTube videos without running anything', async () => {
		const { library, run } = fakeLibrary();
		await expect(library.fetch('https://vimeo.com/1', 720)).rejects.toBeInstanceOf(MediaError);
		expect(run).not.toHaveBeenCalled();
	});

	it('wraps download failures', async () => {
		const library = createYoutubeLibrary({
			cacheDir: '/cache',
			run: () => Promise.reject(new Error('exit 1')),
			exists: () => false,
			rename: async () => {}
		});
		await expect(library.fetch(`https://youtu.be/${ID}`, 720)).rejects.toBeInstanceOf(MediaError);
	});

	it('accepts only YouTube video links', () => {
		const { library } = fakeLibrary();
		expect(library.prefix).toBe('yt');
		expect(library.accepts(`https://youtu.be/${ID}`)).toBe(true);
		expect(library.accepts('https://vimeo.com/1')).toBe(false);
	});

	it('refuses keys that could escape the cache, or that it has not cached', async () => {
		const { library } = fakeLibrary([`/cache/yt-${ID}-720.mp4`]);
		expect(await library.serve('yt-../etc/passwd', '', null)).toBeNull();
		expect(await library.serve(`yt-${ID}-999`, '', null)).toBeNull();
		expect(await library.serve(`yt-${ID}-480`, '', null)).toBeNull();
		expect(await library.serve(`yt-${ID}-720`, 'segment', null)).toBeNull();
	});
});
