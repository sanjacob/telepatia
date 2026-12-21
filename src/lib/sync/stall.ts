/**
 * Debounces "this client can't play right now" so brief hiccups don't pause
 * the whole room. A client becomes stalled only after lacking data for
 * `delay` ms, and recovers as soon as it has data again.
 *
 * It starts stalled, matching how a room treats a member who just joined, so
 * the first observation with data reports 'ready'.
 */
export class StallDetector {
	readonly #delay: number;

	constructor(delay = 500) {
		this.#delay = delay;
	}

	/**
	 * Feeds one observation taken at client time `now` (ms).
	 * Returns the new state when it changes, otherwise `null`.
	 */
	update(now: number, hasData: boolean): 'stalled' | 'ready' | null {
		throw new Error('not implemented');
	}
}
