import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { serveFile } from './file';

let path: string;

beforeAll(() => {
	path = join(mkdtempSync(join(tmpdir(), 'serve-')), 'clip.mp4');
	writeFileSync(path, '0123456789');
});

describe('serveFile', () => {
	it('serves the whole file without a range', async () => {
		const response = (await serveFile(path, null))!;
		expect(response.status).toBe(200);
		expect(response.headers.get('content-length')).toBe('10');
		expect(response.headers.get('accept-ranges')).toBe('bytes');
		expect(response.headers.get('content-type')).toBe('video/mp4');
		expect(await response.text()).toBe('0123456789');
	});

	it('serves a range', async () => {
		const response = (await serveFile(path, 'bytes=2-4'))!;
		expect(response.status).toBe(206);
		expect(response.headers.get('content-range')).toBe('bytes 2-4/10');
		expect(await response.text()).toBe('234');
	});

	it('refuses a range past the end', async () => {
		const response = (await serveFile(path, 'bytes=50-'))!;
		expect(response.status).toBe(416);
		expect(response.headers.get('content-range')).toBe('bytes */10');
	});

	it('returns null for a missing file', async () => {
		expect(await serveFile(join(tmpdir(), 'no-such-file.mp4'), null)).toBeNull();
	});
});
