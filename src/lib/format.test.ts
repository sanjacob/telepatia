import { expect, it } from 'vitest';
import { formatTime } from './format';

it.each([
	[0, '0:00'],
	[9.9, '0:09'],
	[75, '1:15'],
	[3600, '1:00:00'],
	[3725, '1:02:05'],
	[-3, '0:00']
])('formats %s as %s', (seconds, text) => {
	expect(formatTime(seconds)).toBe(text);
});
