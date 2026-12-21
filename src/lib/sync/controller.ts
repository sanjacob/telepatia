/**
 * Steering one client's video towards the shared timeline.
 *
 * Small drift is corrected smoothly by changing the playback rate; large drift
 * by seeking. Pure: the caller observes the video, asks for a steering, and
 * applies it.
 */
import type { Seconds } from './playback';

export interface Thresholds {
	/** Drift within this is left alone. */
	readonly tolerance: Seconds;
	/** Drift beyond this is fixed by seeking instead of changing rate. */
	readonly seekBeyond: Seconds;
	/** Rate change per second of drift. */
	readonly gain: number;
	/** The rate never moves further than this from 1. */
	readonly maxRateChange: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
	tolerance: 0.04,
	seekBeyond: 2,
	gain: 0.5,
	maxRateChange: 0.1
};

/** What the video element is doing now. */
export interface Observed {
	readonly currentTime: Seconds;
	readonly paused: boolean;
}

/** Where the shared timeline says the video should be. */
export interface Target {
	readonly position: Seconds;
	readonly running: boolean;
}

/**
 * What to do to the video element. `seek` is absent when no seek is needed.
 * `playing` is whether the element should be playing after this step.
 */
export interface Steering {
	readonly playing: boolean;
	readonly rate: number;
	readonly seek?: Seconds;
}

/**
 * Decides how to move the video towards the target.
 * When the target is stopped, the video pauses on the target position.
 * When it runs, drift within `tolerance` plays at rate 1, drift up to
 * `seekBeyond` plays faster when behind and slower when ahead, and larger
 * drift seeks to the target.
 */
export function steer(
	observed: Observed,
	target: Target,
	thresholds: Thresholds = DEFAULT_THRESHOLDS
): Steering {
	const drift = target.position - observed.currentTime;
	const offTarget = Math.abs(drift) > thresholds.tolerance;

	if (!target.running) {
		return offTarget
			? { playing: false, rate: 1, seek: target.position }
			: { playing: false, rate: 1 };
	}
	if (Math.abs(drift) > thresholds.seekBeyond) {
		return { playing: true, rate: 1, seek: target.position };
	}
	if (!offTarget) return { playing: true, rate: 1 };

	const change = clamp(drift * thresholds.gain, thresholds.maxRateChange);
	return { playing: true, rate: 1 + change };
}

function clamp(value: number, limit: number): number {
	return Math.min(limit, Math.max(-limit, value));
}
