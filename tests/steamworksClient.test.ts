import { describe, expect, it, vi } from 'vitest';
import { MAX_CSV_BYTES, SteamworksClient } from '../src/background/steamworksClient';

function makeResponse(
	body: string,
	init: { status?: number; contentType?: string; url?: string } = {}
): Response {
	const res = new Response(body, {
		status: init.status ?? 200,
		headers: { 'content-type': init.contentType ?? 'text/csv' }
	});
	if (init.url) {
		Object.defineProperty(res, 'url', { value: init.url });
	}
	return res;
}

describe('SteamworksClient', () => {
	it('fetches CSV directly, throttles between requests, and emits progress', async () => {
		const sleeps: number[] = [];
		let clock = 10_000;
		const fetchImpl = vi.fn(async () =>
			makeResponse('Page / Category,Page / Feature,Impressions,Visits\nStore,Search,100,10')
		);
		const client = new SteamworksClient({
			fetchImpl: fetchImpl as unknown as typeof fetch,
			sleepImpl: async (ms) => {
				sleeps.push(ms);
				clock += ms;
			},
			minGapMs: 1_000,
			now: () => new Date(clock)
		});

		const progressEvents: number[] = [];
		const results = await client.fetchReports(
			480,
			[{ reportType: 'traffic', from: '2026-03-01', to: '2026-03-02', sliceMode: 'daily' }],
			(event) => progressEvents.push(event.completed)
		);

		expect(results).toHaveLength(2);
		expect(results[0]).toMatchObject({
			reportType: 'traffic',
			period: { from: '2026-03-01', to: '2026-03-01' }
		});
		expect(results[0].error).toBeUndefined();
		expect(sleeps).toEqual([1_000]);
		expect(progressEvents).toEqual([0, 1, 1, 2]);
		expect(fetchImpl).toHaveBeenCalledWith(
			expect.stringContaining('start_date=2026-03-01'),
			expect.objectContaining({ credentials: 'include' })
		);
	});

	it('falls back to HTML CSV link discovery when direct export returns portal HTML', async () => {
		const fetchImpl = vi
			.fn()
			.mockResolvedValueOnce(
				makeResponse(
					'<!doctype html><html><body><a href="/apps/utmtrafficstats/480?content=daily&amp;csv=1">Download CSV</a></body></html>',
					{
						contentType: 'text/html',
						url: 'https://partner.steamgames.com/apps/utmtrafficstats/480'
					}
				)
			)
			.mockResolvedValueOnce(
				makeResponse(
					'Date,utm_source,utm_campaign,Total Visits,Tracked Visits,Wishlists,Purchases,Activations\n2026-03-01,reddit,launch,50,20,5,1,0'
				)
			);

		const client = new SteamworksClient({
			fetchImpl: fetchImpl as unknown as typeof fetch,
			minGapMs: 0
		});
		const [result] = await client.fetchReports(480, [{ reportType: 'utm' }]);
		expect(result.error).toBeUndefined();
		expect(result.csvText).toContain('reddit,launch');
		expect(fetchImpl).toHaveBeenCalledTimes(2);
	});

	it('detects expired sessions, 403 permission errors, 429 rate limits, and oversized payloads', async () => {
		const loginClient = new SteamworksClient({
			fetchImpl: vi.fn(async () =>
				makeResponse('<html>Sign in to Steamworks</html>', {
					contentType: 'text/html',
					url: 'https://partner.steamgames.com/login'
				})
			) as unknown as typeof fetch,
			minGapMs: 0
		});
		expect(await loginClient.checkSession(480)).toMatchObject({
			loggedIn: false,
			hasAccess: false
		});
		const [loginResult] = await loginClient.fetchReports(480, [
			{ reportType: 'utm' },
			{ reportType: 'cohorts' }
		]);
		expect(loginResult.error).toBe('not_logged_in');

		const forbiddenClient = new SteamworksClient({
			fetchImpl: vi.fn(async () =>
				makeResponse('Forbidden', { status: 403, contentType: 'text/html' })
			) as unknown as typeof fetch,
			minGapMs: 0
		});
		const [forbiddenResult] = await forbiddenClient.fetchReports(480, [{ reportType: 'sales' }]);
		expect(forbiddenResult.error).toBe('no_permission');

		const rateLimitClient = new SteamworksClient({
			fetchImpl: vi.fn(async () =>
				makeResponse('Slow down', { status: 429, contentType: 'text/plain' })
			) as unknown as typeof fetch,
			minGapMs: 0
		});
		const [rateResult] = await rateLimitClient.fetchReports(480, [{ reportType: 'wishlists' }]);
		expect(rateResult.error).toBe('rate_limited');

		const hugeBody = 'a,b\n' + '1,2\n'.repeat(Math.ceil(MAX_CSV_BYTES / 4) + 1);
		const hugeClient = new SteamworksClient({
			fetchImpl: vi.fn(async () => makeResponse(hugeBody)) as unknown as typeof fetch,
			minGapMs: 0
		});
		const [hugeResult] = await hugeClient.fetchReports(480, [{ reportType: 'sales' }]);
		expect(hugeResult.error).toBe('too_large');
	});
});
