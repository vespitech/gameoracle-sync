import { describe, expect, it } from 'vitest';
import { addIsoDays, MAX_TRAFFIC_SLICES, sliceDateRange } from '../src/background/trafficSlicer';

describe('trafficSlicer', () => {
	it('steps calendar days cleanly across month and leap-year boundaries', () => {
		expect(addIsoDays('2024-02-28', 1)).toBe('2024-02-29');
		expect(addIsoDays('2024-02-29', 1)).toBe('2024-03-01');
		expect(addIsoDays('2026-03-01', -1)).toBe('2026-02-28');
	});

	it('returns a single range for single mode and empty for reversed bounds', () => {
		expect(sliceDateRange('2026-03-01', '2026-03-31', 'single')).toEqual([
			{ from: '2026-03-01', to: '2026-03-31' }
		]);
		expect(sliceDateRange('2026-03-31', '2026-03-01', 'daily')).toEqual([]);
	});

	it('splits daily and weekly ranges accurately', () => {
		expect(sliceDateRange('2026-03-01', '2026-03-03', 'daily')).toEqual([
			{ from: '2026-03-01', to: '2026-03-01' },
			{ from: '2026-03-02', to: '2026-03-02' },
			{ from: '2026-03-03', to: '2026-03-03' }
		]);

		expect(sliceDateRange('2026-03-01', '2026-03-16', 'weekly')).toEqual([
			{ from: '2026-03-01', to: '2026-03-07' },
			{ from: '2026-03-08', to: '2026-03-14' },
			{ from: '2026-03-15', to: '2026-03-16' }
		]);
	});

	it('caps slices at MAX_TRAFFIC_SLICES keeping the most recent windows', () => {
		const slices = sliceDateRange('2026-01-01', '2026-03-31', 'daily');
		expect(slices).toHaveLength(MAX_TRAFFIC_SLICES);
		expect(slices.at(-1)).toEqual({ from: '2026-03-31', to: '2026-03-31' });
		expect(slices[0]).toEqual({ from: '2026-03-02', to: '2026-03-02' });
	});
});
