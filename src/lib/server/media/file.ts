/**
 * Serving a file on disk to a browser, honouring a single-range Range header
 * so the video element can seek.
 */

/**
 * Responds with the file at `path` (200, or 206 for a range), or 416 when the
 * range starts past the end. Returns null if the file does not exist.
 */
export function serveFile(
	path: string,
	range: string | null,
	contentType = 'video/mp4'
): Promise<Response | null> {
	throw new Error('not implemented');
}
