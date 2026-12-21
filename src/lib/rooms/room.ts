/**
 * One watch party: its members, its videos and the shared timeline.
 *
 * The room is the single authority. Members send commands; the room applies
 * them in arrival order and sends every member the resulting snapshot, so
 * concurrent commands resolve as "last one wins" and everyone agrees.
 *
 * The timeline runs only while members want it to play, the current video is
 * ready on the server, and no member is stalled. Anyone stalling freezes it
 * for everyone until they recover.
 */
import { formatTime } from '../format';
import type { RoomCommand, ServerMessage } from '../protocol';
import { mediaSrc, type MediaLibrary } from '../server/media/library';
import {
	positionAt,
	seekTo,
	setRunning,
	startOfVideo,
	type Seconds,
	type ServerMillis,
	type Timeline
} from '../sync/playback';
import {
	DEFAULT_QUALITY,
	type MemberId,
	type Quality,
	type RoomSnapshot,
	type Video,
	type VideoId,
	type VideoStatus
} from './model';

export interface RoomDeps {
	readonly media: MediaLibrary;
	readonly now: () => ServerMillis;
	/** Makes a new unique id for members and videos. */
	readonly newId: () => string;
}

/** Delivers one message to one member. */
export type Send = (message: ServerMessage) => void;

interface MemberEntry {
	readonly name: string;
	readonly send: Send;
}

interface VideoEntry {
	readonly id: VideoId;
	readonly url: string;
	title: string;
	status: VideoStatus;
	savedPosition: Seconds;
	/** Quality of the latest fetch, or null before the first. */
	requestedQuality: Quality | null;
	/** Increments per fetch so that a superseded fetch's result is ignored. */
	fetchToken: number;
	/** Which of the source's options members picked, if it offered a choice. */
	choice?: string;
}

export class Room {
	readonly id: string;
	readonly #deps: RoomDeps;
	#quality: Quality;
	readonly #members = new Map<MemberId, MemberEntry>();
	/** Members whose video is not ready to play at the timeline's position. */
	readonly #stalled = new Set<MemberId>();
	readonly #videos: VideoEntry[] = [];
	#current: VideoEntry | null = null;
	#playing = false;
	#timeline: Timeline;

	constructor(id: string, deps: RoomDeps, quality: Quality = DEFAULT_QUALITY) {
		this.id = id;
		this.#deps = deps;
		this.#quality = quality;
		this.#timeline = startOfVideo(deps.now());
	}

	/**
	 * Adds a member. They are sent a welcome and then every snapshot.
	 * While a video is current, a new member counts as stalled until they report ready.
	 */
	join(name: string, send: Send): MemberId {
		const id = this.#deps.newId();
		this.#members.set(id, { name, send });
		if (this.#current) this.#stalled.add(id);
		send({ type: 'welcome', memberId: id });
		this.#settle();
		return id;
	}

	/** Removes a member. Unknown ids are ignored. */
	leave(memberId: MemberId): void {
		if (!this.#members.delete(memberId)) return;
		this.#stalled.delete(memberId);
		this.#settle();
	}

	/**
	 * Applies a member's command and broadcasts the result.
	 * `play` at or past the end restarts from 0.
	 * `load` adds the video, makes it current and starts fetching it; the room waits until it is ready.
	 * `switch` saves the current position and resumes the other video where it was left.
	 * `choose` picks one of a choosing video's options and fetches it.
	 * `setQuality` refetches the current video at the new quality, keeping any choice.
	 * Invalid commands (unknown video, unknown member) send that member an error and change nothing.
	 */
	handle(memberId: MemberId, command: RoomCommand): void {
		const member = this.#members.get(memberId);
		if (!member) return;

		switch (command.type) {
			case 'play':
				if (this.#atEnd()) this.#timeline = seekTo(this.#timeline, 0, this.#deps.now());
				this.#playing = true;
				this.#notify(`${member.name} played`);
				break;
			case 'pause':
				this.#playing = false;
				this.#notify(`${member.name} paused`);
				break;
			case 'seek': {
				const position = Math.min(command.position, this.#duration() ?? Infinity);
				this.#timeline = seekTo(this.#timeline, position, this.#deps.now());
				this.#notify(`${member.name} jumped to ${formatTime(position)}`);
				break;
			}
			case 'load':
				this.#load(command.url);
				this.#notify(`${member.name} added a video`);
				break;
			case 'switch': {
				const video = this.#videos.find((v) => v.id === command.videoId);
				if (!video) {
					member.send({ type: 'error', message: 'That video is not in this room' });
					return;
				}
				this.#makeCurrent(video);
				this.#notify(`${member.name} switched to ${video.title}`);
				break;
			}
			case 'choose': {
				const video = this.#videos.find((v) => v.id === command.videoId);
				if (video?.status.kind !== 'choosing') {
					member.send({ type: 'error', message: 'That video is not waiting for a choice' });
					return;
				}
				video.choice = command.optionId;
				this.#fetch(video);
				this.#notify(`${member.name} chose a file`);
				break;
			}
			case 'setQuality':
				this.#quality = command.quality;
				if (this.#current) this.#fetchIfStale(this.#current);
				this.#notify(`${member.name} set quality to ${command.quality}p`);
				break;
			case 'stalled':
				this.#stalled.add(memberId);
				break;
			case 'ready':
				this.#stalled.delete(memberId);
				break;
		}
		this.#settle();
	}

	/** The room as members see it now. */
	snapshot(): RoomSnapshot {
		const now = this.#deps.now();
		return {
			id: this.id,
			quality: this.#quality,
			members: [...this.#members].map(([id, { name }]) => ({ id, name })),
			videos: this.#videos.map((v) => this.#describe(v, now)),
			current: this.#current?.id ?? null,
			playing: this.#playing,
			timeline: this.#timeline,
			waitingFor: [...this.#members.keys()].filter((id) => this.#stalled.has(id)),
			preparing: this.#current?.status.kind === 'fetching'
		};
	}

	get isEmpty(): boolean {
		return this.#members.size === 0;
	}

	#load(url: string): void {
		const video: VideoEntry = {
			id: this.#deps.newId(),
			url,
			title: url,
			status: { kind: 'fetching' },
			savedPosition: 0,
			requestedQuality: null,
			fetchToken: 0
		};
		this.#videos.push(video);
		this.#makeCurrent(video);
	}

	/** Leaves the current video where it is and resumes `video` where it was left. */
	#makeCurrent(video: VideoEntry): void {
		const now = this.#deps.now();
		if (this.#current) this.#current.savedPosition = positionAt(this.#timeline, now);
		this.#current = video;
		this.#timeline = seekTo(this.#timeline, video.savedPosition, now);
		this.#fetchIfStale(video);
		this.#awaitEveryone();
	}

	/** Fetches `video` unless it is fetched, or being fetched, at the room's quality. */
	#fetchIfStale(video: VideoEntry): void {
		if (video.requestedQuality !== this.#quality || video.status.kind === 'failed') {
			this.#fetch(video);
		}
	}

	#fetch(video: VideoEntry): void {
		const token = ++video.fetchToken;
		const quality = this.#quality;
		video.requestedQuality = quality;
		video.status = { kind: 'fetching' };
		this.#deps.media.fetch(video.url, quality, video.choice).then(
			(result) => {
				if (video.fetchToken !== token) return;
				if (result.kind === 'choose') {
					video.status = { kind: 'choosing', options: result.options };
				} else {
					const { media } = result;
					video.title = media.title;
					video.status = {
						kind: 'ready',
						src: mediaSrc(media),
						format: media.format,
						duration: media.duration
					};
					if (video === this.#current) this.#awaitEveryone();
				}
				this.#settle();
			},
			(error: unknown) => {
				if (video.fetchToken !== token) return;
				const reason = error instanceof Error ? error.message : 'Could not fetch the video';
				video.status = { kind: 'failed', reason };
				this.#settle();
			}
		);
	}

	/** Every member has to load the current video afresh before the timeline runs again. */
	#awaitEveryone(): void {
		for (const id of this.#members.keys()) this.#stalled.add(id);
	}

	/** Brings the timeline in line with whether it should run, then tells everyone. */
	#settle(): void {
		const shouldRun =
			this.#playing && this.#current?.status.kind === 'ready' && this.#stalled.size === 0;
		this.#timeline = setRunning(this.#timeline, shouldRun, this.#deps.now());
		this.#broadcast({ type: 'room', room: this.snapshot() });
	}

	#notify(text: string): void {
		this.#broadcast({ type: 'notice', text });
	}

	#broadcast(message: ServerMessage): void {
		for (const { send } of this.#members.values()) send(message);
	}

	/** The current video's duration, or null when it is not ready or the source did not know it. */
	#duration(): Seconds | null {
		const status = this.#current?.status;
		return status?.kind === 'ready' && status.duration > 0 ? status.duration : null;
	}

	#atEnd(): boolean {
		const duration = this.#duration();
		return duration !== null && positionAt(this.#timeline, this.#deps.now()) >= duration;
	}

	#describe(video: VideoEntry, now: ServerMillis): Video {
		const live = video === this.#current;
		return {
			id: video.id,
			url: video.url,
			title: video.title,
			status: video.status,
			savedPosition: live ? positionAt(this.#timeline, now) : video.savedPosition
		};
	}
}
