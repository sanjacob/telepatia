/**
 * The shared timeline: where a room's video is, as a function of server time.
 *
 * A timeline is anchored: `position` was true at server time `anchor`, and if
 * `running` it advances one second per second from there. Every client derives
 * the same position from the same timeline, which is what keeps them together.
 */

/** Seconds into the video. */
export type Seconds = number;
/** Milliseconds on the server's clock (Date.now() on the server). */
export type ServerMillis = number;

export interface Timeline {
	readonly running: boolean;
	readonly position: Seconds;
	readonly anchor: ServerMillis;
}

/** A stopped timeline at the start of the video. */
export function startOfVideo(now: ServerMillis): Timeline {
	throw new Error('not implemented');
}

/** Position on the timeline at server time `now`. Never negative. */
export function positionAt(timeline: Timeline, now: ServerMillis): Seconds {
	throw new Error('not implemented');
}

/**
 * Starts or stops the timeline at `now`, keeping the position continuous.
 * Returns the same timeline when `running` already matches.
 */
export function setRunning(timeline: Timeline, running: boolean, now: ServerMillis): Timeline {
	throw new Error('not implemented');
}

/** Moves the timeline to `position` at `now`, keeping whether it runs. Negative positions clamp to 0. */
export function seekTo(timeline: Timeline, position: Seconds, now: ServerMillis): Timeline {
	throw new Error('not implemented');
}
