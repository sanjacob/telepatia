import { describe, expect, it, vi } from 'vitest';
import { createRealDebridApi, RealDebridError } from './api';

function fakeFetch(status: number, body: unknown) {
	return vi.fn<typeof fetch>(() =>
		Promise.resolve(
			new Response(status === 204 ? null : JSON.stringify(body), {
				status,
				headers: { 'content-type': 'application/json' }
			})
		)
	);
}

function call(mock: ReturnType<typeof fakeFetch>) {
	const [url, init] = mock.mock.calls[0];
	return { url: url as string, init: init! };
}

describe('createRealDebridApi', () => {
	it('authenticates with a bearer token', async () => {
		const fetch = fakeFetch(200, { id: 'T1' });
		await createRealDebridApi({ token: 'secret', fetch, base: 'https://rd' }).torrentInfo('T1');
		const { url, init } = call(fetch);
		expect(url).toBe('https://rd/torrents/info/T1');
		expect(new Headers(init.headers).get('authorization')).toBe('Bearer secret');
	});

	it('adds a magnet as a form post and returns its id', async () => {
		const fetch = fakeFetch(201, { id: 'T1', uri: 'x' });
		const api = createRealDebridApi({ token: 't', fetch, base: 'https://rd' });
		expect(await api.addMagnet('magnet:?xt=urn:btih:abc')).toBe('T1');
		const { url, init } = call(fetch);
		expect(url).toBe('https://rd/torrents/addMagnet');
		expect(init.method).toBe('POST');
		expect(init.body as string).toBe(
			new URLSearchParams({ magnet: 'magnet:?xt=urn:btih:abc' }).toString()
		);
	});

	it('selects files by id', async () => {
		const fetch = fakeFetch(204, null);
		await createRealDebridApi({ token: 't', fetch, base: 'https://rd' }).selectFiles('T1', [2, 5]);
		const { url, init } = call(fetch);
		expect(url).toBe('https://rd/torrents/selectFiles/T1');
		expect(init.body as string).toBe('files=2%2C5');
	});

	it('unrestricts a link', async () => {
		const answer = { id: 'D1', filename: 'a.mkv', download: 'https://dl/a.mkv' };
		const fetch = fakeFetch(200, answer);
		const api = createRealDebridApi({ token: 't', fetch, base: 'https://rd' });
		expect(await api.unrestrict('https://host/file')).toEqual(answer);
		expect(call(fetch).url).toBe('https://rd/unrestrict/link');
	});

	it('escapes ids in paths', async () => {
		const fetch = fakeFetch(200, {});
		await createRealDebridApi({ token: 't', fetch, base: 'https://rd' }).mediaInfos('../x');
		expect(call(fetch).url).toBe('https://rd/streaming/mediaInfos/..%2Fx');
	});

	it('turns error answers into RealDebridError with the API message', async () => {
		const fetch = fakeFetch(403, { error: 'permission_denied', error_code: 9 });
		const api = createRealDebridApi({ token: 't', fetch, base: 'https://rd' });
		const error = await api.transcode('D1').catch((e: unknown) => e);
		expect(error).toBeInstanceOf(RealDebridError);
		expect(error).toMatchObject({ status: 403, message: 'permission_denied' });
	});
});
