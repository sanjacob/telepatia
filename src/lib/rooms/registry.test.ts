import { describe, expect, it } from 'vitest';
import type { MediaLibrary } from '../server/media/library';
import { RoomRegistry } from './registry';

const media: MediaLibrary = {
	fetch: () => Promise.reject(new Error('unused')),
	serve: () => Promise.resolve(null)
};

describe('RoomRegistry', () => {
	it('creates rooms that can be found by id', () => {
		let n = 0;
		const registry = new RoomRegistry(
			{ media, now: () => 0, newId: () => 'x' },
			() => `room${++n}`
		);
		const a = registry.create();
		const b = registry.create();
		expect(a.id).toBe('room1');
		expect(registry.get('room1')).toBe(a);
		expect(registry.get('room2')).toBe(b);
		expect(registry.get('room3')).toBeUndefined();
	});
});
