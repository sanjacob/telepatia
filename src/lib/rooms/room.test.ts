import { beforeEach, describe, expect, it } from 'vitest';
import type { ServerMessage } from '../protocol';
import { MediaError, type FetchResult, type MediaLibrary } from '../server/media/library';
import { positionAt } from '../sync/playback';
import type { Quality, RoomSnapshot } from './model';
import { Room } from './room';

/** A media library whose downloads finish when the test says so. */
class FakeMedia implements MediaLibrary {
	pending: {
		url: string;
		quality: Quality;
		choice?: string;
		finish: () => void;
		offer: (ids: string[]) => void;
		fail: () => void;
	}[] = [];

	fetch(url: string, quality: Quality, choice?: string): Promise<FetchResult> {
		return new Promise((resolve, reject) => {
			this.pending.push({
				url,
				quality,
				choice,
				finish: () =>
					resolve({
						kind: 'ready',
						media: {
							key: `${url}${choice ? `#${choice}` : ''}-${quality}`,
							title: `Title of ${url}`,
							duration: 100,
							format: 'file'
						}
					}),
				offer: (ids) =>
					resolve({
						kind: 'choose',
						options: ids.map((id) => ({ id, name: `${id}.mkv`, bytes: 1 }))
					}),
				fail: () => reject(new MediaError('no such video'))
			});
		});
	}

	serve(): Promise<Response | null> {
		return Promise.resolve(null);
	}

	/** Finishes every pending download and lets the room react. */
	async finishAll(): Promise<void> {
		const all = this.pending.splice(0);
		all.forEach((p) => p.finish());
		await flush();
	}
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

class Client {
	messages: ServerMessage[] = [];
	send = (message: ServerMessage) => {
		this.messages.push(message);
	};
	get room(): RoomSnapshot {
		const last = this.messages.findLast((m) => m.type === 'room');
		if (!last || last.type !== 'room') throw new Error('no snapshot');
		return last.room;
	}
	get notices(): string[] {
		return this.messages.flatMap((m) => (m.type === 'notice' ? [m.text] : []));
	}
	get errors(): string[] {
		return this.messages.flatMap((m) => (m.type === 'error' ? [m.message] : []));
	}
}

let now: number;
let media: FakeMedia;
let room: Room;

beforeEach(() => {
	now = 0;
	media = new FakeMedia();
	let next = 0;
	room = new Room('r1', { media, now: () => now, newId: () => `id${++next}` });
});

function join(name: string) {
	const client = new Client();
	const id = room.join(name, client.send);
	return { client, id };
}

/** Loads a video, finishes the download, and marks every given member ready. */
async function loadReady(by: string, url: string, ...ready: string[]) {
	room.handle(by, { type: 'load', url });
	await media.finishAll();
	for (const id of ready) room.handle(id, { type: 'ready' });
}

describe('membership', () => {
	it('welcomes a member and sends a snapshot', () => {
		const { client, id } = join('Ana');
		expect(client.messages[0]).toEqual({ type: 'welcome', memberId: id });
		expect(client.room.members).toEqual([{ id, name: 'Ana' }]);
		expect(client.room.quality).toBe(1080);
	});

	it('tells existing members about newcomers and leavers', () => {
		const ana = join('Ana');
		const bo = join('Bo');
		expect(ana.client.room.members.map((m) => m.name)).toEqual(['Ana', 'Bo']);
		room.leave(bo.id);
		expect(ana.client.room.members.map((m) => m.name)).toEqual(['Ana']);
	});

	it('is empty once everyone leaves', () => {
		const { id } = join('Ana');
		expect(room.isEmpty).toBe(false);
		room.leave(id);
		expect(room.isEmpty).toBe(true);
	});

	it('waits for a newcomer while a video is current', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		const bo = join('Bo');
		expect(ana.client.room.waitingFor).toEqual([bo.id]);
		room.handle(bo.id, { type: 'ready' });
		expect(ana.client.room.waitingFor).toEqual([]);
	});

	it('stops waiting for a member who leaves', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		const bo = join('Bo');
		room.leave(bo.id);
		expect(ana.client.room.waitingFor).toEqual([]);
	});
});

describe('loading videos', () => {
	it('adds the video, makes it current and prepares it', () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'u1' });
		const snap = ana.client.room;
		expect(snap.videos).toHaveLength(1);
		expect(snap.videos[0]).toMatchObject({ url: 'u1', title: 'u1', status: { kind: 'fetching' } });
		expect(snap.current).toBe(snap.videos[0].id);
		expect(snap.preparing).toBe(true);
		expect(media.pending[0]).toMatchObject({ url: 'u1', quality: 1080 });
	});

	it('marks the video ready with its source and title', async () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'u1' });
		await media.finishAll();
		expect(ana.client.room.videos[0]).toMatchObject({
			title: 'Title of u1',
			status: { kind: 'ready', src: '/media/u1-1080', format: 'file', duration: 100 }
		});
		expect(ana.client.room.preparing).toBe(false);
	});

	it('reports failed downloads', async () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'bad' });
		media.pending.splice(0).forEach((p) => p.fail());
		await flush();
		expect(ana.client.room.videos[0].status).toEqual({ kind: 'failed', reason: 'no such video' });
		expect(ana.client.room.preparing).toBe(false);
	});

	it('requires everyone to load the new video before it runs', async () => {
		const ana = join('Ana');
		const bo = join('Bo');
		room.handle(ana.id, { type: 'play' });
		await loadReady(ana.id, 'u1', ana.id);
		expect(ana.client.room.waitingFor).toEqual([bo.id]);
		expect(ana.client.room.timeline.running).toBe(false);
		room.handle(bo.id, { type: 'ready' });
		expect(ana.client.room.timeline.running).toBe(true);
	});
});

describe('shared control', () => {
	it('plays and pauses for everyone', async () => {
		const ana = join('Ana');
		const bo = join('Bo');
		await loadReady(ana.id, 'u1', ana.id, bo.id);

		room.handle(bo.id, { type: 'play' });
		expect(ana.client.room.playing).toBe(true);
		expect(ana.client.room.timeline.running).toBe(true);
		expect(ana.client.notices).toContain('Bo played');

		now = 5000;
		room.handle(ana.id, { type: 'pause' });
		expect(bo.client.room.timeline.running).toBe(false);
		expect(positionAt(bo.client.room.timeline, 60_000)).toBeCloseTo(5);
		expect(bo.client.notices).toContain('Ana paused');
	});

	it('seeks for everyone', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		room.handle(ana.id, { type: 'seek', position: 42 });
		expect(positionAt(ana.client.room.timeline, now)).toBe(42);
	});

	it('clamps seeks to the duration', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		room.handle(ana.id, { type: 'seek', position: 500 });
		expect(positionAt(ana.client.room.timeline, now)).toBe(100);
	});

	it('restarts from the beginning when played at the end', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		room.handle(ana.id, { type: 'seek', position: 100 });
		room.handle(ana.id, { type: 'play' });
		expect(positionAt(ana.client.room.timeline, now)).toBe(0);
	});

	it('does not run before a video is ready on the server', () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'u1' });
		room.handle(ana.id, { type: 'ready' });
		room.handle(ana.id, { type: 'play' });
		expect(ana.client.room.playing).toBe(true);
		expect(ana.client.room.timeline.running).toBe(false);
	});
});

describe('stalls', () => {
	it('freezes the timeline for everyone while anyone is stalled', async () => {
		const ana = join('Ana');
		const bo = join('Bo');
		await loadReady(ana.id, 'u1', ana.id, bo.id);
		room.handle(ana.id, { type: 'play' });

		now = 3000;
		room.handle(bo.id, { type: 'stalled' });
		expect(ana.client.room.waitingFor).toEqual([bo.id]);
		expect(ana.client.room.timeline.running).toBe(false);
		expect(ana.client.room.playing).toBe(true);

		now = 10_000;
		room.handle(bo.id, { type: 'ready' });
		expect(ana.client.room.timeline.running).toBe(true);
		expect(positionAt(ana.client.room.timeline, 10_000)).toBeCloseTo(3);
	});
});

describe('switching videos', () => {
	it('saves the position of the video left and resumes the one returned to', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		const first = ana.client.room.current!;
		room.handle(ana.id, { type: 'seek', position: 30 });

		await loadReady(ana.id, 'u2', ana.id);
		expect(ana.client.room.videos.find((v) => v.id === first)!.savedPosition).toBe(30);
		expect(positionAt(ana.client.room.timeline, now)).toBe(0);

		room.handle(ana.id, { type: 'switch', videoId: first });
		expect(ana.client.room.current).toBe(first);
		expect(positionAt(ana.client.room.timeline, now)).toBe(30);
	});

	it('rejects unknown videos', () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'switch', videoId: 'nope' });
		expect(ana.client.errors).toHaveLength(1);
	});
});

describe('quality', () => {
	it('refetches the current video at the new quality', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		room.handle(ana.id, { type: 'setQuality', quality: 480 });
		expect(ana.client.room.quality).toBe(480);
		expect(ana.client.room.preparing).toBe(true);
		expect(media.pending[0]).toMatchObject({ url: 'u1', quality: 480 });
		await media.finishAll();
		expect(ana.client.room.videos[0].status).toMatchObject({ src: '/media/u1-480' });
	});

	it('refetches a video switched to if it was fetched at another quality', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		const first = ana.client.room.current!;
		await loadReady(ana.id, 'u2', ana.id);
		room.handle(ana.id, { type: 'setQuality', quality: 480 });
		await media.finishAll();
		room.handle(ana.id, { type: 'switch', videoId: first });
		expect(media.pending[0]).toMatchObject({ url: 'u1', quality: 480 });
	});

	it('ignores a download that finishes after the quality changed again', async () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'u1' });
		room.handle(ana.id, { type: 'setQuality', quality: 480 });
		const [stale, fresh] = media.pending.splice(0);
		fresh.finish();
		await flush();
		stale.finish();
		await flush();
		expect(ana.client.room.videos[0].status).toMatchObject({ src: '/media/u1-480' });
	});
});

describe('choosing', () => {
	it('asks members to choose, then fetches the choice', async () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'magnet' });
		media.pending.splice(0)[0].offer(['a', 'b']);
		await flush();
		const video = ana.client.room.videos[0];
		expect(video.status).toEqual({
			kind: 'choosing',
			options: [
				{ id: 'a', name: 'a.mkv', bytes: 1 },
				{ id: 'b', name: 'b.mkv', bytes: 1 }
			]
		});
		expect(ana.client.room.preparing).toBe(false);

		room.handle(ana.id, { type: 'choose', videoId: video.id, optionId: 'b' });
		expect(ana.client.room.videos[0].status).toEqual({ kind: 'fetching' });
		expect(media.pending[0]).toMatchObject({ url: 'magnet', choice: 'b' });
		await media.finishAll();
		expect(ana.client.room.videos[0].status).toMatchObject({ src: '/media/magnet#b-1080' });
	});

	it('keeps the choice when the quality changes', async () => {
		const ana = join('Ana');
		room.handle(ana.id, { type: 'load', url: 'magnet' });
		media.pending.splice(0)[0].offer(['a', 'b']);
		await flush();
		room.handle(ana.id, { type: 'choose', videoId: ana.client.room.videos[0].id, optionId: 'a' });
		await media.finishAll();
		room.handle(ana.id, { type: 'setQuality', quality: 720 });
		expect(media.pending[0]).toMatchObject({ choice: 'a', quality: 720 });
	});

	it('rejects choices for videos that are not choosing', async () => {
		const ana = join('Ana');
		await loadReady(ana.id, 'u1', ana.id);
		room.handle(ana.id, { type: 'choose', videoId: ana.client.room.videos[0].id, optionId: 'x' });
		expect(ana.client.errors).toHaveLength(1);
	});
});

describe('errors', () => {
	it('ignores commands from unknown members', () => {
		const ana = join('Ana');
		const before = ana.client.messages.length;
		room.handle('ghost', { type: 'play' });
		expect(ana.client.messages).toHaveLength(before);
	});
});
