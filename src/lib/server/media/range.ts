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
	throw new Error('not implemented');
}
