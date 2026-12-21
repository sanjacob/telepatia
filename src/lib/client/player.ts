/**
 * Keeps a video element on the shared timeline: on every tick it observes the
 * element, asks the controller how to steer, applies that, and reports when
 * the element lacks data so the room can wait for it.
 */
import { DEFAULT_THRESHOLDS, steer, type Target } from '../sync/controller';
import { StallDetector } from '../sync/stall';

export interface TimelineSource {
	/** Where the video should be now, or null when there is nothing to follow. */
	target(): Target | null;
	/** Whether the room currently counts this client as stalled. */
	awaited(): boolean;
	/** Tells the room this client is stalled or ready. */
	report(state: 'stalled' | 'ready'): void;
	/** Called when the browser refuses to start playback without a click. */
	blocked?(): void;
}

const TICK_MS = 200;
/** Minimum gap between repeated reports while the room catches up. */
const REPORT_EVERY_MS = 500;
/** Near the end there is nothing left to buffer, so lacking data there is not a stall. */
const END_MARGIN = 0.3;

/** Starts following. Returns a function that stops. */
export function followTimeline(video: HTMLVideoElement, source: TimelineSource): () => void {
	const stall = new StallDetector();
	let lastReport = -Infinity;

	const tick = () => {
		const target = source.target();
		if (!target) return;

		const atEnd =
			Number.isFinite(video.duration) && video.currentTime >= video.duration - END_MARGIN;
		const hasData =
			!video.seeking && (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA || atEnd);
		const now = performance.now();
		stall.update(now, hasData);
		// Reconcile with the room's view rather than only reporting changes: the room
		// also marks everyone stalled on its own when the video changes.
		const believed = source.awaited() ? 'stalled' : 'ready';
		if (stall.state !== believed && now - lastReport >= REPORT_EVERY_MS) {
			source.report(stall.state);
			lastReport = now;
		}

		// Let a seek finish before judging the position again.
		if (video.seeking) return;

		const ended = Number.isFinite(video.duration) && target.position >= video.duration;
		const position = ended ? video.duration : target.position;
		const steering = steer(
			{ currentTime: video.currentTime, paused: video.paused },
			{ position, running: target.running && !ended },
			DEFAULT_THRESHOLDS
		);

		if (steering.seek !== undefined) video.currentTime = steering.seek;
		if (video.playbackRate !== steering.rate) video.playbackRate = steering.rate;
		if (steering.playing && video.paused) {
			video.play().catch(() => source.blocked?.());
		} else if (!steering.playing && !video.paused) {
			video.pause();
		}
	};

	const timer = setInterval(tick, TICK_MS);
	return () => clearInterval(timer);
}
