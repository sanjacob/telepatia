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
	throw new Error('not implemented');
}
