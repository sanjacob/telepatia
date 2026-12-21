import { describe, expect, it } from 'vitest';
import { MAX_NAME_LENGTH, parseClientMessage, parseServerMessage } from './protocol';

const parse = (value: unknown) => parseClientMessage(JSON.stringify(value));

describe('parseClientMessage', () => {
	it.each([
		{ type: 'ping', sent: 12 },
		{ type: 'play' },
		{ type: 'pause' },
		{ type: 'seek', position: 30.5 },
		{ type: 'load', url: 'https://youtu.be/dQw4w9WgXcQ' },
		{ type: 'switch', videoId: 'v1' },
		{ type: 'choose', videoId: 'v1', optionId: '3' },
		{ type: 'setQuality', quality: 720 },
		{ type: 'stalled' },
		{ type: 'ready' }
	])('accepts $type', (message) => {
		expect(parse(message)).toEqual(message);
	});

	it('trims names on join', () => {
		expect(parse({ type: 'join', name: '  Ana ' })).toEqual({ type: 'join', name: 'Ana' });
	});

	it.each([
		['not JSON', '{'],
		['a non-object', '42'],
		['an unknown type', JSON.stringify({ type: 'explode' })],
		['an empty name', JSON.stringify({ type: 'join', name: '   ' })],
		['a long name', JSON.stringify({ type: 'join', name: 'x'.repeat(MAX_NAME_LENGTH + 1) })],
		['a negative seek', JSON.stringify({ type: 'seek', position: -1 })],
		['a non-finite seek', '{"type":"seek","position":1e999}'],
		['a string seek', JSON.stringify({ type: 'seek', position: '3' })],
		['an unsupported quality', JSON.stringify({ type: 'setQuality', quality: 999 })],
		['a missing url', JSON.stringify({ type: 'load' })],
		['a missing videoId', JSON.stringify({ type: 'switch' })],
		['a choice without an option', JSON.stringify({ type: 'choose', videoId: 'v1' })],
		['a non-numeric ping', JSON.stringify({ type: 'ping', sent: 'now' })]
	])('rejects %s', (_, raw) => {
		expect(parseClientMessage(raw)).toBeNull();
	});

	it('drops unknown fields', () => {
		expect(parse({ type: 'play', extra: true })).toEqual({ type: 'play' });
	});
});

describe('parseServerMessage', () => {
	it('reads a known message', () => {
		const message = { type: 'notice', text: 'Ana paused' };
		expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
	});

	it('rejects garbage', () => {
		expect(parseServerMessage('nope')).toBeNull();
		expect(parseServerMessage(JSON.stringify({ type: 'mystery' }))).toBeNull();
	});
});
