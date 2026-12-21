import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS, steer } from './controller';

const playingAt = (currentTime: number) => ({ currentTime, paused: false });
const runningAt = (position: number) => ({ position, running: true });

describe('steer', () => {
	it('leaves a video within tolerance alone', () => {
		expect(steer(playingAt(10.02), runningAt(10))).toEqual({ playing: true, rate: 1 });
	});

	it('plays faster when a little behind', () => {
		const s = steer(playingAt(9.8), runningAt(10));
		expect(s.playing).toBe(true);
		expect(s.seek).toBeUndefined();
		expect(s.rate).toBeCloseTo(1.1);
	});

	it('plays slower when a little ahead', () => {
		const s = steer(playingAt(10.1), runningAt(10));
		expect(s.rate).toBeCloseTo(0.95);
		expect(s.seek).toBeUndefined();
	});

	it('never changes rate by more than the limit', () => {
		expect(steer(playingAt(8.5), runningAt(10)).rate).toBeCloseTo(
			1 + DEFAULT_THRESHOLDS.maxRateChange
		);
		expect(steer(playingAt(11.5), runningAt(10)).rate).toBeCloseTo(
			1 - DEFAULT_THRESHOLDS.maxRateChange
		);
	});

	it('seeks when far behind', () => {
		expect(steer(playingAt(5), runningAt(10))).toEqual({ playing: true, rate: 1, seek: 10 });
	});

	it('seeks when far ahead', () => {
		expect(steer(playingAt(20), runningAt(10))).toEqual({ playing: true, rate: 1, seek: 10 });
	});

	it('starts a paused video when the timeline runs', () => {
		expect(steer({ currentTime: 10, paused: true }, runningAt(10)).playing).toBe(true);
	});

	it('pauses on the target when the timeline stops', () => {
		expect(steer(playingAt(10), { position: 12, running: false })).toEqual({
			playing: false,
			rate: 1,
			seek: 12
		});
	});

	it('does not seek a stopped video already on the target', () => {
		expect(steer({ currentTime: 12.01, paused: true }, { position: 12, running: false })).toEqual({
			playing: false,
			rate: 1
		});
	});
});
