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
	#state: 'stalled' | 'ready' = 'stalled';
	/** Client time data went missing, or null while there is data. */
	#missingSince: number | null = null;

	constructor(delay = 500) {
		this.#delay = delay;
	}

	/** The current debounced state. */
	get state(): 'stalled' | 'ready' {
		return this.#state;
	}

	/**
	 * Feeds one observation taken at client time `now` (ms).
	 * Returns the new state when it changes, otherwise `null`.
	 */
	update(now: number, hasData: boolean): 'stalled' | 'ready' | null {
		if (hasData) {
			this.#missingSince = null;
			return this.#become('ready');
		}
		this.#missingSince ??= now;
		return now - this.#missingSince >= this.#delay ? this.#become('stalled') : null;
	}

	#become(state: 'stalled' | 'ready'): 'stalled' | 'ready' | null {
		if (this.#state === state) return null;
		this.#state = state;
		return state;
	}
}
