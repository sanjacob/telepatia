/**
 * The one running instance of the app: the room registry, the media library
 * and the gateway, built from the environment. Kept on `globalThis` so the
 * dev server's module reloads don't drop the rooms.
 */
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { RoomRegistry } from '../rooms/registry';
import { createGateway, GATEWAY_KEY, type Gateway } from './gateway';
import type { MediaLibrary } from './media/library';
import { createRealDebridApi } from './media/realdebrid/api';
import { createRealDebridSource } from './media/realdebrid/source';
import { createRouter } from './media/router';
import { createYoutubeLibrary, type RunProgram } from './media/youtube';

export interface App {
	readonly rooms: RoomRegistry;
	readonly media: MediaLibrary;
	readonly gateway: Gateway;
}

const APP_KEY = Symbol.for('telepatia.app');
type Globals = { [APP_KEY]?: App; [GATEWAY_KEY]?: Gateway };

/** Returns the app, creating it and publishing its gateway on first use. */
export function getApp(): App {
	const globals = globalThis as Globals;
	globals[APP_KEY] ??= createApp();
	globals[GATEWAY_KEY] = globals[APP_KEY].gateway;
	return globals[APP_KEY];
}

function createApp(): App {
	const cacheDir = resolve(process.env.MEDIA_CACHE_DIR || '.cache/media');
	mkdirSync(cacheDir, { recursive: true });
	const youtube = createYoutubeLibrary({ cacheDir, run, ytDlp: process.env.YT_DLP || undefined });
	const token = process.env.REAL_DEBRID_TOKEN;
	// Real-Debrid accepts any web link, so it goes last and only when configured.
	const media = createRouter(
		token
			? [
					youtube,
					createRealDebridSource({
						api: createRealDebridApi({ token, base: process.env.REAL_DEBRID_API })
					})
				]
			: [youtube]
	);
	const now = () => Date.now();
	const rooms = new RoomRegistry({ media, now, newId: randomUUID }, newRoomId);
	return { rooms, media, gateway: createGateway(rooms, now) };
}

/** Short, unguessable, URL-safe room ids. */
function newRoomId(): string {
	return randomBytes(9).toString('base64url');
}

const run: RunProgram = (program, args) =>
	new Promise((resolve, reject) => {
		execFile(program, args, { maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
			if (error) reject(new Error(stderr.trim().split('\n').at(-1) || error.message));
			else resolve(stdout);
		});
	});
