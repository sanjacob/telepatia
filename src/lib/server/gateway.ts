/**
 * Connects WebSockets to rooms: translates JSON frames into room calls and
 * room messages back into frames. Knows nothing about HTTP or the ws library
 * beyond the small Socket interface below.
 */
import { parseClientMessage, type ServerMessage } from '../protocol';
import type { MemberId } from '../rooms/model';
import type { RoomRegistry } from '../rooms/registry';

/** The part of a WebSocket the gateway uses. `ws` sockets satisfy it. */
export interface Socket {
	send(data: string): void;
	close(code?: number, reason?: string): void;
	on(event: 'message', listener: (data: unknown) => void): unknown;
	on(event: 'close', listener: () => void): unknown;
}

export interface Gateway {
	/** Serves one socket for room `roomId` until it closes. Closes it at once with 4404 if the room does not exist. */
	accept(socket: Socket, roomId: string): void;
}

/** WebSocket close code for an unknown room. */
export const ROOM_NOT_FOUND = 4404;

/** Key on `globalThis` where the running app publishes its gateway for the HTTP server to find. */
export const GATEWAY_KEY = Symbol.for('telepatia.gateway');

export function createGateway(registry: RoomRegistry, now: () => number): Gateway {
	return {
		accept(socket, roomId) {
			const room = registry.get(roomId);
			if (!room) {
				socket.close(ROOM_NOT_FOUND, 'Room not found');
				return;
			}
			const send = (message: ServerMessage) => socket.send(JSON.stringify(message));
			let memberId: MemberId | null = null;

			socket.on('message', (data) => {
				const message = parseClientMessage(String(data));
				if (!message) {
					send({ type: 'error', message: 'Malformed message' });
				} else if (message.type === 'ping') {
					send({ type: 'pong', sent: message.sent, serverTime: now() });
				} else if (message.type === 'join') {
					memberId ??= room.join(message.name, send);
				} else if (memberId === null) {
					send({ type: 'error', message: 'Join the room first' });
				} else {
					room.handle(memberId, message);
				}
			});

			socket.on('close', () => {
				if (memberId !== null) room.leave(memberId);
			});
		}
	};
}
