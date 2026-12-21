/**
 * Combines sources into one MediaLibrary: each URL goes to the first source
 * that accepts it, and each key to the source whose prefix it carries.
 */
import { MediaError, type MediaLibrary, type MediaSource } from './library';

/** `sources` are tried in order, so put catch-all sources last. */
export function createRouter(sources: readonly MediaSource[]): MediaLibrary {
	return {
		fetch(url, quality, choice) {
			const source = sources.find((s) => s.accepts(url));
			if (!source) return Promise.reject(new MediaError('That link is not supported'));
			return source.fetch(url, quality, choice);
		},
		serve(key, path, range) {
			const source = sources.find((s) => key.startsWith(`${s.prefix}-`));
			return source ? source.serve(key, path, range) : Promise.resolve(null);
		}
	};
}
