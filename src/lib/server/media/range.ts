/**
 * Parsing an HTTP Range header for a single byte range, which is all browsers
 * send when streaming video.
 */

/** Inclusive byte range. */
export interface ByteRange {
	readonly start: number;
	readonly end: number;
}

/**
 * Returns the whole file as `null` when there is no usable Range header (absent,
 * not bytes, or several ranges), the requested range clamped to the file, or
 * 'unsatisfiable' when it starts past the end.
 */
export function parseRange(
	header: string | null,
	size: number
): ByteRange | null | 'unsatisfiable' {
	const match = header?.match(/^bytes=(\d*)-(\d*)$/);
	if (!match) return null;
	const [, from, to] = match;
	if (from === '' && to === '') return null;

	if (from === '') {
		// Suffix range: the last `to` bytes.
		const length = Math.min(Number(to), size);
		return length === 0 ? 'unsatisfiable' : { start: size - length, end: size - 1 };
	}
	const start = Number(from);
	const end = to === '' ? size - 1 : Math.min(Number(to), size - 1);
	if (start >= size) return 'unsatisfiable';
	if (end < start) return null;
	return { start, end };
}
