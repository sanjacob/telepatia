import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { error } from '@sveltejs/kit';
import { getApp } from '#lib/server/app.ts';
import { parseRange } from '#lib/server/media/range.ts';
import type { RequestHandler } from './$types';

/** Streams a cached video file, honouring Range so the browser can seek. */
export const GET: RequestHandler = async ({ params, request }) => {
	const path = getApp().media.pathFor(params.key);
	if (!path) error(404, 'No such video');

	const { size } = await stat(path);
	const range = parseRange(request.headers.get('range'), size);
	const headers = {
		'accept-ranges': 'bytes',
		'content-type': 'video/mp4',
		// Files are immutable per key.
		'cache-control': 'public, max-age=31536000, immutable'
	};

	if (range === 'unsatisfiable') {
		return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
	}
	if (range === null) {
		return new Response(stream(path, 0, size - 1), {
			headers: { ...headers, 'content-length': String(size) }
		});
	}
	return new Response(stream(path, range.start, range.end), {
		status: 206,
		headers: {
			...headers,
			'content-length': String(range.end - range.start + 1),
			'content-range': `bytes ${range.start}-${range.end}/${size}`
		}
	});
};

function stream(path: string, start: number, end: number): ReadableStream {
	return Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
}
