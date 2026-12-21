/**
 * A browser's live link to one room: joins, keeps the latest snapshot,
 * estimates the server clock, and reconnects when the link drops.
 */
import {
	parseServerMessage,
	type ClientMessage,
	type RoomCommand,
	type ServerMessage
} from '../protocol';
import type { MemberId, RoomSnapshot } from '../rooms/model';
import { estimateOffset, type PingSample } from '../sync/clock';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'not-found';

export interface Notice {
	readonly id: number;
	readonly text: string;
}

const ROOM_NOT_FOUND = 4404;
const KEPT_SAMPLES = 12;
const NOTICE_MS = 3000;

/** Client clock in ms. Monotonic, unlike Date.now(), so offsets stay valid. */
const clientNow = () => performance.timeOrigin + performance.now();

export class RoomConnection {
	room = $state<RoomSnapshot | null>(null);
	memberId = $state<MemberId | null>(null);
	status = $state<ConnectionStatus>('connecting');
	notices = $state<Notice[]>([]);
	lastError = $state<string | null>(null);

	readonly #url: string;
	readonly #name: string;
	#socket: WebSocket | null = null;
	#samples: PingSample[] = [];
	#offset = 0;
	#timers: ReturnType<typeof setTimeout>[] = [];
	#pingTimer: ReturnType<typeof setInterval> | undefined;
	#retries = 0;
	#closed = false;
	#nextNoticeId = 0;

	/** Connects to room `roomId` at once as `name`. */
	constructor(roomId: string, name: string) {
		const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
		this.#url = `${protocol}//${location.host}/ws/${encodeURIComponent(roomId)}`;
		this.#name = name;
		this.#connect();
	}

	/** Best estimate of the server's clock right now, in ms. */
	serverNow(): number {
		return clientNow() + this.#offset;
	}

	/** Sends a command to the room. Dropped while disconnected; the next snapshot shows what happened. */
	send(command: RoomCommand): void {
		this.#send(command);
	}

	/** Disconnects for good. */
	close(): void {
		this.#closed = true;
		clearInterval(this.#pingTimer);
		this.#timers.forEach(clearTimeout);
		this.#socket?.close();
	}

	#connect(): void {
		const socket = new WebSocket(this.#url);
		this.#socket = socket;

		socket.onopen = () => {
			this.status = 'open';
			this.#retries = 0;
			this.#send({ type: 'join', name: this.#name });
			this.#startPinging();
		};
		socket.onmessage = (event) => {
			const message = parseServerMessage(String(event.data));
			if (message) this.#receive(message);
		};
		socket.onclose = (event) => {
			clearInterval(this.#pingTimer);
			if (this.#closed) return;
			if (event.code === ROOM_NOT_FOUND) {
				this.status = 'not-found';
				return;
			}
			this.status = 'reconnecting';
			const delay = Math.min(10_000, 500 * 2 ** this.#retries++);
			this.#timers.push(setTimeout(() => this.#connect(), delay));
		};
	}

	/** A quick burst to settle the offset, then occasional pings to follow clock drift. */
	#startPinging(): void {
		const ping = () => this.#send({ type: 'ping', sent: clientNow() });
		for (let i = 0; i < 5; i++) this.#timers.push(setTimeout(ping, i * 150));
		this.#pingTimer = setInterval(ping, 10_000);
	}

	#receive(message: ServerMessage): void {
		switch (message.type) {
			case 'welcome':
				this.memberId = message.memberId;
				break;
			case 'pong':
				this.#samples = [
					...this.#samples.slice(1 - KEPT_SAMPLES),
					{ sent: message.sent, serverTime: message.serverTime, received: clientNow() }
				];
				this.#offset = estimateOffset(this.#samples);
				break;
			case 'room':
				this.room = message.room;
				break;
			case 'notice':
				this.#notice(message.text);
				break;
			case 'error':
				this.lastError = message.message;
				this.#notice(message.message);
				break;
		}
	}

	#notice(text: string): void {
		const notice = { id: this.#nextNoticeId++, text };
		this.notices = [...this.notices, notice];
		this.#timers.push(
			setTimeout(() => {
				this.notices = this.notices.filter((n) => n !== notice);
			}, NOTICE_MS)
		);
	}

	#send(message: ClientMessage): void {
		if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
	}
}
