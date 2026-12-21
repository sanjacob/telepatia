import { describe, expect, it } from 'vitest';
import { parseRange } from './range';

describe('parseRange', () => {
	it('serves the whole file without a header', () => {
		expect(parseRange(null, 1000)).toBeNull();
	});

	it('reads a closed range', () => {
		expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
	});

	it('reads an open-ended range', () => {
		expect(parseRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 });
	});

	it('reads a suffix range', () => {
		expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
	});

	it('clamps the end to the file', () => {
		expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 });
	});

	it('rejects a start past the end', () => {
		expect(parseRange('bytes=1000-', 1000)).toBe('unsatisfiable');
	});

	it.each(['items=0-1', 'bytes=0-1,5-9', 'bytes=abc', 'bytes=9-3'])(
		'ignores unusable header %s',
		(header) => {
			expect(parseRange(header, 1000)).toBeNull();
		}
	);
});
