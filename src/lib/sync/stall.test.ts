import { describe, expect, it } from 'vitest';
import { StallDetector } from './stall';

describe('StallDetector', () => {
	it('reports ready on the first observation with data', () => {
		const d = new StallDetector(500);
		expect(d.update(0, true)).toBe('ready');
		expect(d.update(100, true)).toBeNull();
	});

	it('ignores gaps shorter than the delay', () => {
		const d = new StallDetector(500);
		d.update(0, true);
		expect(d.update(100, false)).toBeNull();
		expect(d.update(400, false)).toBeNull();
		expect(d.update(450, true)).toBeNull();
	});

	it('reports stalled once data has been missing for the delay', () => {
		const d = new StallDetector(500);
		d.update(0, true);
		d.update(100, false);
		expect(d.update(599, false)).toBeNull();
		expect(d.update(600, false)).toBe('stalled');
		expect(d.update(700, false)).toBeNull();
	});

	it('recovers immediately', () => {
		const d = new StallDetector(500);
		d.update(0, true);
		d.update(100, false);
		d.update(700, false);
		expect(d.update(710, true)).toBe('ready');
	});

	it('restarts the delay after each recovery', () => {
		const d = new StallDetector(500);
		d.update(0, true);
		d.update(100, false);
		d.update(300, true);
		d.update(400, false);
		expect(d.update(700, false)).toBeNull();
		expect(d.update(900, false)).toBe('stalled');
	});

	it('exposes its current state', () => {
		const d = new StallDetector(500);
		expect(d.state).toBe('stalled');
		d.update(0, true);
		expect(d.state).toBe('ready');
	});
});
