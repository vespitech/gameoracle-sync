/**
 * Pure, timezone-safe ISO day slicer for Store Traffic exports.
 *
 * Steamworks Store Traffic exports carry totals for the requested date window
 * rather than one row per day. Slicing a range into discrete daily or weekly
 * windows lets Game Oracle measure click-through and visit shifts around store
 * page changes.
 */

import type { SliceMode } from '../protocol';

export interface DateSlice {
	from: string;
	to: string;
}

/** Maximum slices executed in a single sync run to stay polite to Steamworks. */
export const MAX_TRAFFIC_SLICES = 30;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseUtcMs(day: string): number {
	const m = ISO_RE.exec(day);
	if (!m) throw new Error(`Invalid ISO day: ${day}`);
	const year = Number(m[1]);
	const month = Number(m[2]);
	const date = Number(m[3]);
	const ms = Date.UTC(year, month - 1, date);
	const check = new Date(ms);
	if (
		check.getUTCFullYear() !== year ||
		check.getUTCMonth() + 1 !== month ||
		check.getUTCDate() !== date
	) {
		throw new Error(`Non-existent calendar day: ${day}`);
	}
	return ms;
}

function formatUtcDay(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Add `deltaDays` to an ISO YYYY-MM-DD day without local timezone drift. */
export function addIsoDays(day: string, deltaDays: number): string {
	return formatUtcDay(parseUtcMs(day) + deltaDays * DAY_MS);
}

/**
 * Split `[from, to]` (inclusive) into discrete slices according to `mode`,
 * capped at `maxSlices` (keeping the most recent slices when a range exceeds
 * the cap so recent store-page changes always win).
 */
export function sliceDateRange(
	from: string,
	to: string,
	mode: SliceMode = 'single',
	maxSlices = MAX_TRAFFIC_SLICES
): DateSlice[] {
	const startMs = parseUtcMs(from);
	const endMs = parseUtcMs(to);
	if (endMs < startMs) return [];

	if (mode === 'single') {
		return [{ from, to }];
	}

	const stepDays = mode === 'daily' ? 1 : 7;
	const slices: DateSlice[] = [];
	let cursorMs = startMs;
	while (cursorMs <= endMs) {
		const sliceEndMs = Math.min(cursorMs + (stepDays - 1) * DAY_MS, endMs);
		slices.push({
			from: formatUtcDay(cursorMs),
			to: formatUtcDay(sliceEndMs)
		});
		cursorMs = sliceEndMs + DAY_MS;
	}

	if (slices.length <= maxSlices) return slices;
	// Keep the most recent `maxSlices` windows so recent store changes are prioritised.
	return slices.slice(slices.length - maxSlices);
}
