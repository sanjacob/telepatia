/**
 * Points a video element at media, using hls.js for HLS where the browser
 * cannot play it natively (everywhere but Safari, roughly).
 */
import type { MediaFormat } from '../rooms/model';

/** Starts loading `src` into `video`. Returns a function that detaches it. */
export function attachSource(
	video: HTMLVideoElement,
	src: string,
	format: MediaFormat
): () => void {
	if (format === 'file' || video.canPlayType('application/vnd.apple.mpegurl') !== '') {
		video.src = src;
		return () => {
			video.removeAttribute('src');
			video.load();
		};
	}

	let detach = () => {};
	let cancelled = false;
	void import('hls.js').then(({ default: Hls }) => {
		if (cancelled) return;
		if (!Hls.isSupported()) {
			video.src = src;
			return;
		}
		const hls = new Hls();
		hls.loadSource(src);
		hls.attachMedia(video);
		detach = () => hls.destroy();
	});
	return () => {
		cancelled = true;
		detach();
	};
}
