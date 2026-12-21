import { getApp } from '#lib/server/app.ts';

/** Builds the app at startup so the WebSocket server can find its gateway. */
export function init(): void {
	getApp();
}
