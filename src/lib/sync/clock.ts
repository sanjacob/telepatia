/**
 * Estimating the server's clock from the client, NTP style.
 *
 * Each ping records the client time it was sent and received, and the server
 * time the server stamped on the reply. The sample with the shortest round trip
 * gives the tightest bound, so the estimate uses that one.
 */

export interface PingSample {
	/** Client time (ms) when the ping was sent. */
	readonly sent: number;
	/** Server time (ms) stamped on the reply. */
	readonly serverTime: number;
	/** Client time (ms) when the reply arrived. */
	readonly received: number;
}

/**
 * Milliseconds to add to the client clock to get the server clock.
 * @throws RangeError when `samples` is empty.
 */
export function estimateOffset(samples: readonly PingSample[]): number {
	if (samples.length === 0) throw new RangeError('estimateOffset needs at least one sample');
	const best = samples.reduce((a, b) => (roundTrip(b) < roundTrip(a) ? b : a));
	return best.serverTime - (best.sent + best.received) / 2;
}

function roundTrip(sample: PingSample): number {
	return sample.received - sample.sent;
}
