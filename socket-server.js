/**
 * Accepts WebSocket upgrades on /ws/<roomId> and hands each socket to the
 * gateway that the SvelteKit app publishes on globalThis. Shared by the Vite
 * dev server and the production server, so it stays plain JavaScript.
 */
import { WebSocketServer } from 'ws';

const GATEWAY_KEY = Symbol.for('telepatia.gateway');
const PATH = /^\/ws\/([A-Za-z0-9_-]+)$/;

/** @param {import('node:http').Server} httpServer */
export function attachSockets(httpServer) {
	const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

	httpServer.on('upgrade', (request, socket, head) => {
		const match = PATH.exec(new URL(request.url ?? '/', 'http://localhost').pathname);
		// Other upgrades (such as Vite's hot reload) belong to someone else.
		if (!match) return;

		const globals = /** @type {{ [GATEWAY_KEY]?: import('./src/lib/server/gateway').Gateway }} */ (
			/** @type {unknown} */ (globalThis)
		);
		const gateway = globals[GATEWAY_KEY];
		if (!gateway) {
			socket.destroy();
			return;
		}
		wss.handleUpgrade(request, socket, head, (ws) => gateway.accept(ws, match[1]));
	});
}
