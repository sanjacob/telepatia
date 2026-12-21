import { describe, expect, it, vi } from 'vitest';
import { MediaError, type MediaSource } from './library';
import { createRouter } from './router';

function source(prefix: string, accepts: (url: string) => boolean) {
	const fetch = vi.fn<MediaSource['fetch']>(() =>
		Promise.resolve({
			kind: 'ready' as const,
			media: { key: `${prefix}-x`, title: prefix, duration: 1, format: 'file' as const }
		})
	);
	const serve = vi.fn<MediaSource['serve']>(() => Promise.resolve(new Response(prefix)));
	const source: MediaSource = { prefix, accepts, fetch, serve };
	return { source, fetch, serve };
}

describe('createRouter', () => {
	const yt = source('yt', (url) => url.includes('youtube'));
	const rd = source('rd', () => true);
	const router = createRouter([yt.source, rd.source]);

	it('sends a URL to the first source that accepts it, with quality and choice', async () => {
		await router.fetch('https://youtube.com/watch?v=x', 720, 'c1');
		expect(yt.fetch).toHaveBeenCalledWith('https://youtube.com/watch?v=x', 720, 'c1');
		await router.fetch('magnet:?xt=urn:btih:abc', 720);
		expect(rd.fetch).toHaveBeenCalledWith('magnet:?xt=urn:btih:abc', 720, undefined);
	});

	it('rejects URLs no source accepts', async () => {
		const strict = createRouter([yt.source]);
		await expect(strict.fetch('https://vimeo.com/1', 720)).rejects.toBeInstanceOf(MediaError);
	});

	it('sends a key to the source with its prefix', async () => {
		const response = await router.serve('rd-abc', 'index.m3u8', 'bytes=0-');
		expect(await response!.text()).toBe('rd');
		expect(rd.serve).toHaveBeenCalledWith('rd-abc', 'index.m3u8', 'bytes=0-');
	});

	it('returns null for keys without a known prefix', async () => {
		expect(await router.serve('zz-abc', '', null)).toBeNull();
		expect(await router.serve('ytabc', '', null)).toBeNull();
	});
});
