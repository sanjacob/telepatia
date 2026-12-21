import { beforeEach, describe, expect, it } from 'vitest';
import { RoomRegistry } from '../rooms/registry';
import type { MediaLibrary } from './media/library';
import { createGateway, ROOM_NOT_FOUND, type Gateway, type Socket } from './gateway';

class FakeSocket implements Socket {
	sent: unknown[] = [];
	closed: number | undefined;
	#onMessage: (data: unknown) => void = () => {};
	#onClose: () => void = () => {};

	send(data: string) {
		this.sent.push(JSON.parse(data));
	}
	close(code?: number) {
		this.closed = code;
	}
	on(event: 'message' | 'close', listener: (data: unknown) => void) {
		if (event === 'message') this.#onMessage = listener;
		else this.#onClose = () => listener(undefined);
	}
	receive(message: unknown) {
		this.#onMessage(Buffer.from(JSON.stringify(message)));
	}
	hangUp() {
		this.#onClose();
	}
	ofType(type: string) {
		return this.sent.filter((m) => (m as { type: string }).type === type);
	}
}

const media: MediaLibrary = {
	fetch: () => new Promise(() => {}),
	serve: () => Promise.resolve(null)
};

let registry: RoomRegistry;
let gateway: Gateway;
let roomId: string;

beforeEach(() => {
	let n = 0;
	registry = new RoomRegistry({ media, now: () => 0, newId: () => `id${++n}` }, () => 'room');
	roomId = registry.create().id;
	gateway = createGateway(registry, () => 777);
});

function connect() {
	const socket = new FakeSocket();
	gateway.accept(socket, roomId);
	return socket;
}

describe('gateway', () => {
	it('closes sockets for unknown rooms', () => {
		const socket = new FakeSocket();
		gateway.accept(socket, 'nope');
		expect(socket.closed).toBe(ROOM_NOT_FOUND);
	});

	it('answers pings with server time, even before joining', () => {
		const socket = connect();
		socket.receive({ type: 'ping', sent: 5 });
		expect(socket.sent).toEqual([{ type: 'pong', sent: 5, serverTime: 777 }]);
	});

	it('joins the room and relays room messages', () => {
		const socket = connect();
		socket.receive({ type: 'join', name: 'Ana' });
		expect(socket.ofType('welcome')).toHaveLength(1);
		expect(
			registry
				.get(roomId)!
				.snapshot()
				.members.map((m) => m.name)
		).toEqual(['Ana']);
	});

	it('joins only once per socket', () => {
		const socket = connect();
		socket.receive({ type: 'join', name: 'Ana' });
		socket.receive({ type: 'join', name: 'Ana again' });
		expect(registry.get(roomId)!.snapshot().members).toHaveLength(1);
	});

	it('passes commands to the room', () => {
		const socket = connect();
		socket.receive({ type: 'join', name: 'Ana' });
		socket.receive({ type: 'play' });
		expect(registry.get(roomId)!.snapshot().playing).toBe(true);
	});

	it('refuses commands before joining', () => {
		const socket = connect();
		socket.receive({ type: 'play' });
		expect(socket.ofType('error')).toHaveLength(1);
		expect(registry.get(roomId)!.snapshot().playing).toBe(false);
	});

	it('reports malformed messages', () => {
		const socket = connect();
		socket.receive({ type: 'seek', position: 'soon' });
		expect(socket.ofType('error')).toHaveLength(1);
	});

	it('leaves the room when the socket closes', () => {
		const socket = connect();
		socket.receive({ type: 'join', name: 'Ana' });
		socket.hangUp();
		expect(registry.get(roomId)!.isEmpty).toBe(true);
	});
});
