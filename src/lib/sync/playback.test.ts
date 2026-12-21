import { describe, expect, it } from 'vitest';
import { positionAt, seekTo, setRunning, startOfVideo } from './playback';

describe('timeline', () => {
	it('starts stopped at zero', () => {
		const t = startOfVideo(1000);
		expect(t.running).toBe(false);
		expect(positionAt(t, 50_000)).toBe(0);
	});

	it('advances one second per second while running', () => {
		const t = setRunning(startOfVideo(0), true, 1000);
		expect(positionAt(t, 3500)).toBeCloseTo(2.5);
	});

	it('keeps position continuous when stopping', () => {
		const running = setRunning(startOfVideo(0), true, 0);
		const stopped = setRunning(running, false, 4000);
		expect(positionAt(stopped, 4000)).toBeCloseTo(4);
		expect(positionAt(stopped, 99_000)).toBeCloseTo(4);
	});

	it('returns the same timeline when running already matches', () => {
		const t = startOfVideo(0);
		expect(setRunning(t, false, 5000)).toBe(t);
	});

	it('seeks while keeping whether it runs', () => {
		const running = setRunning(startOfVideo(0), true, 0);
		const moved = seekTo(running, 60, 1000);
		expect(moved.running).toBe(true);
		expect(positionAt(moved, 3000)).toBeCloseTo(62);
	});

	it('clamps negative seeks to zero', () => {
		expect(positionAt(seekTo(startOfVideo(0), -5, 0), 0)).toBe(0);
	});

	it('never reports a negative position for times before the anchor', () => {
		const t = setRunning(startOfVideo(0), true, 1000);
		expect(positionAt(t, 0)).toBe(0);
	});
});
