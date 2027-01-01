/**
 * Versioned `GAMEORACLE_SYNC_V1` message contract between `gameoracle-app` and
 * the `GameOracle-Sync` Chrome extension.
 *
 * Kept strictly validated with Zod on both sides of the content-script bridge.
 */

import { z } from 'zod';
import { DEV_APP_ORIGINS, PROD_APP_ORIGINS, type BuildMode } from './manifest';

export const PROTOCOL_VERSION = 'GAMEORACLE_SYNC_V1' as const;
export const REPORT_TYPES = ['wishlists', 'cohorts', 'sales', 'utm', 'traffic'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const SLICE_MODES = ['single', 'daily', 'weekly'] as const;
export type SliceMode = (typeof SLICE_MODES)[number];

export const ERROR_CODES = [
	'consent_required',
	'not_logged_in',
	'no_permission',
	'rate_limited',
	'unexpected_format',
	'too_large',
	'network_error',
	'cancelled',
	'invalid_request',
	'unauthorized_origin'
] as const;
export type SyncErrorCode = (typeof ERROR_CODES)[number];

const isoDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const reportFetchRequestSchema = z.object({
	reportType: z.enum(REPORT_TYPES),
	from: isoDaySchema.optional(),
	to: isoDaySchema.optional(),
	sliceMode: z.enum(SLICE_MODES).optional()
});
export type ReportFetchRequest = z.infer<typeof reportFetchRequestSchema>;

export const pingPayloadSchema = z.object({}).strict();

export const checkSteamSessionPayloadSchema = z
	.object({
		appId: z.number().int().positive()
	})
	.strict();

export const fetchReportsPayloadSchema = z
	.object({
		appId: z.number().int().positive(),
		requests: z.array(reportFetchRequestSchema).min(1).max(10)
	})
	.strict();

export const setBadgePayloadSchema = z
	.object({
		dueCount: z.number().int().min(0).max(99)
	})
	.strict();

export const bridgeRequestSchema = z.discriminatedUnion('type', [
	z.object({
		protocol: z.literal(PROTOCOL_VERSION),
		direction: z.literal('request'),
		requestId: z.string().min(1).max(128),
		type: z.literal('ping'),
		payload: pingPayloadSchema
	}),
	z.object({
		protocol: z.literal(PROTOCOL_VERSION),
		direction: z.literal('request'),
		requestId: z.string().min(1).max(128),
		type: z.literal('check_steam_session'),
		payload: checkSteamSessionPayloadSchema
	}),
	z.object({
		protocol: z.literal(PROTOCOL_VERSION),
		direction: z.literal('request'),
		requestId: z.string().min(1).max(128),
		type: z.literal('fetch_reports'),
		payload: fetchReportsPayloadSchema
	}),
	z.object({
		protocol: z.literal(PROTOCOL_VERSION),
		direction: z.literal('request'),
		requestId: z.string().min(1).max(128),
		type: z.literal('set_badge'),
		payload: setBadgePayloadSchema
	}),
	z.object({
		protocol: z.literal(PROTOCOL_VERSION),
		direction: z.literal('request'),
		requestId: z.string().min(1).max(128),
		type: z.literal('cancel'),
		payload: z.object({ targetRequestId: z.string().min(1).max(128) }).strict()
	})
]);
export type BridgeRequest = z.infer<typeof bridgeRequestSchema>;

export interface SyncProgressEvent {
	protocol: typeof PROTOCOL_VERSION;
	direction: 'progress';
	requestId: string;
	type: 'sync_progress';
	payload: {
		reportType: ReportType;
		completed: number;
		total: number;
		period?: { from: string; to: string };
	};
}

export interface FetchedReportPayload {
	reportType: ReportType;
	filename: string;
	csvText: string;
	period?: { from: string; to: string };
	error?: SyncErrorCode;
}

export interface PingResponseData {
	version: string;
	capabilities: ReportType[];
}

export interface SteamSessionResponseData {
	loggedIn: boolean;
	hasAccess: boolean;
	loginUrl: string;
}

export interface FetchReportsResponseData {
	results: FetchedReportPayload[];
}

export interface SetBadgeResponseData {
	ok: true;
}

export type BridgeResponseData =
	PingResponseData | SteamSessionResponseData | FetchReportsResponseData | SetBadgeResponseData;

export interface BridgeResponse {
	protocol: typeof PROTOCOL_VERSION;
	direction: 'response';
	requestId: string;
	ok: boolean;
	data?: BridgeResponseData;
	error?: SyncErrorCode;
}

/** Verify whether a sender URL belongs to an allowed Game Oracle origin. */
export function isAllowedOrigin(urlString: string | undefined, mode: BuildMode): boolean {
	if (!urlString) return false;
	try {
		const parsed = new URL(urlString);
		const allowed: readonly string[] =
			mode === 'dev' ? [...PROD_APP_ORIGINS, ...DEV_APP_ORIGINS] : PROD_APP_ORIGINS;
		return allowed.includes(parsed.origin);
	} catch {
		return false;
	}
}
