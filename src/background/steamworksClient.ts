/**
 * Authenticated Steamworks CSV fetcher running inside the MV3 service worker.
 *
 * Uses `credentials: 'include'` so Chrome attaches the user's own active
 * Steamworks Partner session cookies without the extension or Game Oracle ever
 * reading, storing, or transmitting credentials.
 */

import type {
	FetchedReportPayload,
	ReportFetchRequest,
	ReportType,
	SteamSessionResponseData,
	SyncErrorCode
} from '../protocol';
import {
	buildCsvFilename,
	directCsvExportUrl,
	discoverCsvLink,
	isLoginRedirect,
	isPermissionDeniedHtml,
	looksLikeCsv,
	STEAMWORKS_LOGIN_URL,
	steamworksPageUrl
} from './steamworksEndpoints';
import { addIsoDays, sliceDateRange } from './trafficSlicer';

/** Matches `MAX_CSV_BYTES` in `gameoracle-app` (40 MB). */
export const MAX_CSV_BYTES = 40_000_000;
/** Polite minimum pause between Steamworks portal requests (matches worker rate). */
export const MIN_REQUEST_GAP_MS = 1_000;
/** Default lookback window when the caller omits dates for Store Traffic. */
const DEFAULT_TRAFFIC_DAYS = 30;

export interface FetchClientOptions {
	fetchImpl?: typeof fetch;
	sleepImpl?: (ms: number, signal?: AbortSignal) => Promise<void>;
	minGapMs?: number;
	now?: () => Date;
}

export interface ProgressCallback {
	(event: {
		reportType: ReportType;
		completed: number;
		total: number;
		period?: { from: string; to: string };
	}): void;
}

const encoder = new TextEncoder();

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
	if (ms <= 0) return Promise.resolve();
	return new Promise((resolve, reject) => {
		if (signal?.aborted) {
			reject(new DOMException('Aborted', 'AbortError'));
			return;
		}
		const timer = setTimeout(() => {
			signal?.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		const onAbort = () => {
			clearTimeout(timer);
			reject(new DOMException('Aborted', 'AbortError'));
		};
		signal?.addEventListener('abort', onAbort, { once: true });
	});
}

function classifyHttpFailure(status: number, finalUrl: string, bodySample: string): SyncErrorCode {
	if (status === 429) return 'rate_limited';
	if (isLoginRedirect(finalUrl, bodySample)) return 'not_logged_in';
	if (status === 401) return 'not_logged_in';
	if (status === 403 || isPermissionDeniedHtml(bodySample)) return 'no_permission';
	return 'unexpected_format';
}

export class SteamworksClient {
	private readonly fetchImpl: typeof fetch;
	private readonly sleepImpl: (ms: number, signal?: AbortSignal) => Promise<void>;
	private readonly minGapMs: number;
	private readonly now: () => Date;
	private lastRequestAt = 0;

	constructor(options: FetchClientOptions = {}) {
		this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
		this.sleepImpl = options.sleepImpl ?? defaultSleep;
		this.minGapMs = options.minGapMs ?? MIN_REQUEST_GAP_MS;
		this.now = options.now ?? (() => new Date());
	}

	private async throttle(signal?: AbortSignal): Promise<void> {
		if (this.lastRequestAt > 0 && this.minGapMs > 0) {
			const elapsed = this.now().getTime() - this.lastRequestAt;
			const wait = this.minGapMs - elapsed;
			if (wait > 0) await this.sleepImpl(wait, signal);
		}
		this.lastRequestAt = this.now().getTime();
	}

	private async fetchPortal(url: string, signal?: AbortSignal): Promise<Response> {
		await this.throttle(signal);
		return this.fetchImpl(url, {
			method: 'GET',
			credentials: 'include',
			redirect: 'follow',
			signal
		});
	}

	/** Check whether the browser has an active Steamworks Partner session with access to `appId`. */
	async checkSession(appId: number, signal?: AbortSignal): Promise<SteamSessionResponseData> {
		try {
			const response = await this.fetchPortal(steamworksPageUrl(appId, 'traffic'), signal);
			const text = await response.text();
			const sample = text.slice(0, 8192);
			if (response.status === 401 || isLoginRedirect(response.url || '', sample)) {
				return { loggedIn: false, hasAccess: false, loginUrl: STEAMWORKS_LOGIN_URL };
			}
			if (response.status === 403 || isPermissionDeniedHtml(sample)) {
				return { loggedIn: true, hasAccess: false, loginUrl: STEAMWORKS_LOGIN_URL };
			}
			return {
				loggedIn: response.ok,
				hasAccess: response.ok,
				loginUrl: STEAMWORKS_LOGIN_URL
			};
		} catch {
			return { loggedIn: false, hasAccess: false, loginUrl: STEAMWORKS_LOGIN_URL };
		}
	}

	private async fetchSingleCsv(
		appId: number,
		reportType: ReportType,
		period: { from: string; to: string } | undefined,
		signal?: AbortSignal
	): Promise<FetchedReportPayload> {
		const filename = buildCsvFilename(appId, reportType, period);
		const directUrl = directCsvExportUrl(appId, reportType, period);

		let response: Response;
		try {
			response = await this.fetchPortal(directUrl, signal);
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') {
				return { reportType, filename, csvText: '', period, error: 'cancelled' };
			}
			return { reportType, filename, csvText: '', period, error: 'network_error' };
		}

		const body = await response.text();
		const contentType = response.headers.get('content-type') ?? '';
		const sample = body.slice(0, 8192);

		if (!response.ok) {
			return {
				reportType,
				filename,
				csvText: '',
				period,
				error: classifyHttpFailure(response.status, response.url || directUrl, sample)
			};
		}

		if (looksLikeCsv(contentType, body)) {
			if (encoder.encode(body).byteLength > MAX_CSV_BYTES) {
				return { reportType, filename, csvText: '', period, error: 'too_large' };
			}
			return { reportType, filename, csvText: body, period };
		}

		if (isLoginRedirect(response.url || directUrl, sample)) {
			return { reportType, filename, csvText: '', period, error: 'not_logged_in' };
		}
		if (isPermissionDeniedHtml(sample)) {
			return { reportType, filename, csvText: '', period, error: 'no_permission' };
		}

		// Two-stage fallback: locate the live CSV download link from the authenticated portal HTML.
		let pageHtml = body;
		let pageUrl = response.url || directUrl;
		let discovered = discoverCsvLink(pageHtml, reportType, pageUrl, period);
		if (!discovered) {
			const canonicalUrl = steamworksPageUrl(appId, reportType);
			if (canonicalUrl !== pageUrl) {
				try {
					const pageRes = await this.fetchPortal(canonicalUrl, signal);
					pageHtml = await pageRes.text();
					pageUrl = pageRes.url || canonicalUrl;
					const pageSample = pageHtml.slice(0, 8192);
					if (isLoginRedirect(pageUrl, pageSample)) {
						return { reportType, filename, csvText: '', period, error: 'not_logged_in' };
					}
					if (pageRes.status === 403 || isPermissionDeniedHtml(pageSample)) {
						return { reportType, filename, csvText: '', period, error: 'no_permission' };
					}
					discovered = discoverCsvLink(pageHtml, reportType, pageUrl, period);
				} catch (error) {
					if (error instanceof DOMException && error.name === 'AbortError') {
						return { reportType, filename, csvText: '', period, error: 'cancelled' };
					}
					return { reportType, filename, csvText: '', period, error: 'network_error' };
				}
			}
		}

		if (!discovered) {
			return { reportType, filename, csvText: '', period, error: 'unexpected_format' };
		}

		try {
			const csvRes = await this.fetchPortal(discovered, signal);
			const csvBody = await csvRes.text();
			const csvType = csvRes.headers.get('content-type') ?? '';
			const csvSample = csvBody.slice(0, 8192);
			if (!csvRes.ok) {
				return {
					reportType,
					filename,
					csvText: '',
					period,
					error: classifyHttpFailure(csvRes.status, csvRes.url || discovered, csvSample)
				};
			}
			if (!looksLikeCsv(csvType, csvBody)) {
				return {
					reportType,
					filename,
					csvText: '',
					period,
					error: isLoginRedirect(csvRes.url || discovered, csvSample)
						? 'not_logged_in'
						: 'unexpected_format'
				};
			}
			if (encoder.encode(csvBody).byteLength > MAX_CSV_BYTES) {
				return { reportType, filename, csvText: '', period, error: 'too_large' };
			}
			return { reportType, filename, csvText: csvBody, period };
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') {
				return { reportType, filename, csvText: '', period, error: 'cancelled' };
			}
			return { reportType, filename, csvText: '', period, error: 'network_error' };
		}
	}

	/** Fetch one or more Steamworks reports (expanding Store Traffic slices when requested). */
	async fetchReports(
		appId: number,
		requests: readonly ReportFetchRequest[],
		onProgress?: ProgressCallback,
		signal?: AbortSignal
	): Promise<FetchedReportPayload[]> {
		const today = this.now().toISOString().slice(0, 10);
		const plan: Array<{ reportType: ReportType; period?: { from: string; to: string } }> = [];

		for (const req of requests) {
			if (req.reportType === 'traffic') {
				const to = req.to ?? today;
				const from = req.from ?? addIsoDays(to, -(DEFAULT_TRAFFIC_DAYS - 1));
				const slices = sliceDateRange(from, to, req.sliceMode ?? 'single');
				for (const slice of slices) {
					plan.push({ reportType: 'traffic', period: slice });
				}
			} else {
				const period = req.from && req.to ? { from: req.from, to: req.to } : undefined;
				plan.push({ reportType: req.reportType, period });
			}
		}

		const results: FetchedReportPayload[] = [];
		for (let i = 0; i < plan.length; i += 1) {
			const step = plan[i];
			if (signal?.aborted) {
				results.push({
					reportType: step.reportType,
					filename: buildCsvFilename(appId, step.reportType, step.period),
					csvText: '',
					period: step.period,
					error: 'cancelled'
				});
				break;
			}
			onProgress?.({
				reportType: step.reportType,
				completed: i,
				total: plan.length,
				period: step.period
			});
			const fetched = await this.fetchSingleCsv(appId, step.reportType, step.period, signal);
			results.push(fetched);
			onProgress?.({
				reportType: step.reportType,
				completed: i + 1,
				total: plan.length,
				period: step.period
			});
			// Stop immediately on auth or rate-limit errors instead of hammering Steamworks.
			if (fetched.error === 'not_logged_in' || fetched.error === 'rate_limited') {
				break;
			}
		}
		return results;
	}
}
