/**
 * Serving a file on disk to a browser, honouring a single-range Range header
 * so the video element can seek.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { parseRange } from './range';

/**
 * Responds with the file at `path` (200, or 206 for a range), or 416 when the
 * range starts past the end. Returns null if the file does not exist.
 */
export async function serveFile(
	path: string,
	range: string | null,
	contentType = 'video/mp4'
): Promise<Response | null> {
	const size = await stat(path).then(
		(s) => (s.isFile() ? s.size : null),
		() => null
	);
	if (size === null) return null;

	const headers = {
		'accept-ranges': 'bytes',
		'content-type': contentType,
		// Files are immutable per key.
		'cache-control': 'public, max-age=31536000, immutable'
	};
	const wanted = parseRange(range, size);
	if (wanted === 'unsatisfiable') {
		return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
	}
	const { start, end } = wanted ?? { start: 0, end: size - 1 };
	const body = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
	const length = String(end - start + 1);
	if (!wanted) return new Response(body, { headers: { ...headers, 'content-length': length } });
	return new Response(body, {
		status: 206,
		headers: {
			...headers,
			'content-length': length,
			'content-range': `bytes ${start}-${end}/${size}`
		}
	});
}
