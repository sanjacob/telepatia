/**
 * Combines sources into one MediaLibrary: each URL goes to the first source
 * that accepts it, and each key to the source whose prefix it carries.
 */
import type { MediaLibrary, MediaSource } from './library';

/** `sources` are tried in order, so put catch-all sources last. */
export function createRouter(sources: readonly MediaSource[]): MediaLibrary {
	throw new Error('not implemented');
}
