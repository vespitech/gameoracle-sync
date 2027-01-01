import { describe, expect, it } from 'vitest';
import { bridgeRequestSchema, isAllowedOrigin, PROTOCOL_VERSION } from '../src/protocol';

describe('protocol validation', () => {
	it('accepts valid GAMEORACLE_SYNC_V1 requests', () => {
		const ping = bridgeRequestSchema.safeParse({
			protocol: PROTOCOL_VERSION,
			direction: 'request',
			requestId: 'req-1',
			type: 'ping',
			payload: {}
		});
		expect(ping.success).toBe(true);

		const fetchReq = bridgeRequestSchema.safeParse({
			protocol: PROTOCOL_VERSION,
			direction: 'request',
			requestId: 'req-2',
			type: 'fetch_reports',
			payload: {
				appId: 480,
				requests: [
					{ reportType: 'traffic', from: '2026-03-01', to: '2026-03-14', sliceMode: 'weekly' }
				]
			}
		});
		expect(fetchReq.success).toBe(true);
	});

	it('rejects malformed or unknown messages', () => {
		expect(
			bridgeRequestSchema.safeParse({
				protocol: 'WRONG_V1',
				direction: 'request',
				requestId: 'req-1',
				type: 'ping',
				payload: {}
			}).success
		).toBe(false);

		expect(
			bridgeRequestSchema.safeParse({
				protocol: PROTOCOL_VERSION,
				direction: 'request',
				requestId: 'req-2',
				type: 'fetch_reports',
				payload: { appId: -1, requests: [] }
			}).success
		).toBe(false);

		expect(
			bridgeRequestSchema.safeParse({
				protocol: PROTOCOL_VERSION,
				direction: 'request',
				requestId: 'req-3',
				type: 'set_badge',
				payload: { dueCount: 5, extra: 'nope' }
			}).success
		).toBe(false);
	});

	it('checks origin allowlist strictly by build mode', () => {
		expect(isAllowedOrigin('https://www.game-oracle.com/workspace', 'prod')).toBe(true);
		expect(isAllowedOrigin('https://game-oracle.com/steamworks', 'prod')).toBe(true);
		expect(isAllowedOrigin('https://beta.game-oracle.com/workspace', 'prod')).toBe(true);
		expect(isAllowedOrigin('https://beta.game-oracle.com.evil.com/', 'prod')).toBe(false);
		expect(isAllowedOrigin('http://localhost:5173/workspace', 'prod')).toBe(false);
		expect(isAllowedOrigin('http://localhost:5173/workspace', 'dev')).toBe(true);
		expect(isAllowedOrigin('https://evil-game-oracle.com/', 'dev')).toBe(false);
		expect(isAllowedOrigin('not a url', 'dev')).toBe(false);
		expect(isAllowedOrigin(undefined, 'prod')).toBe(false);
	});
});
