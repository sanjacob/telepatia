import { describe, expect, it } from 'vitest';
import { estimateOffset } from './clock';

describe('estimateOffset', () => {
	it('uses the midpoint of the round trip', () => {
		// Server is 1000 ms ahead; 100 ms round trip.
		expect(estimateOffset([{ sent: 0, serverTime: 1050, received: 100 }])).toBe(1000);
	});

	it('trusts the sample with the shortest round trip', () => {
		const samples = [
			{ sent: 0, serverTime: 1400, received: 600 }, // slow, skewed
			{ sent: 1000, serverTime: 2010, received: 1020 }, // fast
			{ sent: 2000, serverTime: 3300, received: 2500 }
		];
		expect(estimateOffset(samples)).toBe(1000);
	});

	it('handles a server clock behind the client', () => {
		expect(estimateOffset([{ sent: 5000, serverTime: 3010, received: 5020 }])).toBe(-2000);
	});

	it('rejects no samples', () => {
		expect(() => estimateOffset([])).toThrow(RangeError);
	});
});
