/**
 * Steamworks Partner Portal page URLs, direct CSV export URLs, session/HTML
 * classifiers, and HTML link discovery fallback.
 *
 * Informed by Valve's Steamworks Partner Portal structure and public open-source
 * Steamworks tooling (`Flakky/steamworks-extras`, `bscotch/stitch`,
 * `fourgames/website`, and Steamworks Partner docs).
 */

import type { ReportType } from '../protocol';

export const STEAMWORKS_LOGIN_URL = 'https://partner.steamgames.com/';

/** Canonical Steamworks Partner Portal web page for each report type. */
export function steamworksPageUrl(appId: number, reportType: ReportType): string {
	const id = Math.trunc(appId);
	switch (reportType) {
		case 'traffic':
			return `https://partner.steamgames.com/apps/navtrafficstats/${id}`;
		case 'utm':
			return `https://partner.steamgames.com/apps/utmtrafficstats/${id}`;
		case 'wishlists':
		case 'cohorts':
			return `https://partner.steampowered.com/app/wishlist/${id}/`;
		case 'sales':
			return `https://partner.steampowered.com/app/details/${id}/`;
	}
}

/**
 * Direct CSV export URL used as the fast path. If Steamworks returns the report
 * page HTML instead of CSV (for example after a portal query-param change),
 * `steamworksClient.ts` automatically falls back to `discoverCsvLink()`.
 */
export function directCsvExportUrl(
	appId: number,
	reportType: ReportType,
	range?: { from: string; to: string }
): string {
	const id = Math.trunc(appId);
	switch (reportType) {
		case 'traffic': {
			const url = new URL(`https://partner.steamgames.com/apps/navtrafficstats/${id}`);
			url.searchParams.set('attribution_filter', 'all');
			if (range) {
				url.searchParams.set('preset_date_range', 'custom');
				url.searchParams.set('start_date', range.from);
				url.searchParams.set('end_date', range.to);
			}
			url.searchParams.set('export', 'csv');
			return url.toString();
		}
		case 'utm': {
			const url = new URL(`https://partner.steamgames.com/apps/utmtrafficstats/${id}`);
			url.searchParams.set('content', 'daily');
			if (range) {
				url.searchParams.set('start_date', range.from);
				url.searchParams.set('end_date', range.to);
			}
			url.searchParams.set('export', 'csv');
			return url.toString();
		}
		case 'wishlists': {
			const parts = [`query=QueryWishlistActionsForCSV`, `appID=${id}`];
			if (range) parts.push(`dateStart=${range.from}`, `dateEnd=${range.to}`);
			return `https://partner.steampowered.com/report_csv.php?file=SteamWishlist_${id}&params=${encodeURIComponent(parts.join('^'))}`;
		}
		case 'cohorts': {
			const parts = [`query=QueryWishlistCohortForCSV`, `appID=${id}`];
			if (range) parts.push(`dateStart=${range.from}`, `dateEnd=${range.to}`);
			return `https://partner.steampowered.com/report_csv.php?file=SteamWishlistCohort_${id}&params=${encodeURIComponent(parts.join('^'))}`;
		}
		case 'sales': {
			const parts = [`query=QueryPackageSalesForCSV`, `appID=${id}`];
			if (range) parts.push(`dateStart=${range.from}`, `dateEnd=${range.to}`);
			return `https://partner.steampowered.com/report_csv.php?file=SteamSales_${id}&params=${encodeURIComponent(parts.join('^'))}`;
		}
	}
}

/** Allowed hosts when following discovered download links. */
const ALLOWED_STEAMWORKS_HOSTS = new Set(['partner.steamgames.com', 'partner.steampowered.com']);

/** Signed-out visitors are sent to the portal's home page, with the page they wanted in `goto`. */
function isSignInHomePage(finalUrl: string): boolean {
	if (!URL.canParse(finalUrl)) return false;
	const { hostname, pathname, searchParams } = new URL(finalUrl);
	return ALLOWED_STEAMWORKS_HOSTS.has(hostname) && pathname === '/' && searchParams.has('goto');
}

/** Detect whether a response URL or HTML body represents a Steamworks login/Steam Guard page. */
export function isLoginRedirect(finalUrl: string, bodySample: string): boolean {
	if (isSignInHomePage(finalUrl)) return true;
	if (/\/login\b|steamcommunity\.com\/openid|store\.steampowered\.com\/login/i.test(finalUrl)) {
		return true;
	}
	return (
		/<form[^>]+(?:login|signin)/i.test(bodySample) ||
		/steam\s*guard|sign\s*in\s*to\s*steamworks|id="input_username"/i.test(bodySample)
	);
}

/** Detect whether an HTML body indicates the signed-in user lacks permission for this app/report. */
export function isPermissionDeniedHtml(bodySample: string): boolean {
	return /do not have permission|access denied|not authorized to view|view marketing traffic data|view financial info/i.test(
		bodySample
	);
}

/** Decide whether a response looks like CSV rather than HTML. */
export function looksLikeCsv(contentType: string, body: string): boolean {
	const trimmed = body.trimStart();
	if (trimmed.length === 0) return false;
	if (/^(?:<!doctype\s+html|<html\b|<head\b|<body\b|<script\b)/i.test(trimmed)) return false;
	if (/text\/csv|application\/csv|application\/vnd\.ms-excel|text\/plain/i.test(contentType)) {
		return trimmed.includes(',') || trimmed.includes('\t');
	}
	// Some portal handlers serve CSV with application/octet-stream or missing type.
	return !trimmed.startsWith('<') && (trimmed.includes(',') || trimmed.includes('\t'));
}

const REPORT_LINK_HINTS: Record<ReportType, RegExp> = {
	traffic: /navtrafficstats|traffic|csv/i,
	utm: /utm|daily|csv/i,
	wishlists: /wishlist(?!.*cohort)|QueryWishlistActionsForCSV/i,
	cohorts: /cohort|QueryWishlistCohortForCSV/i,
	sales: /sales|QueryPackageSalesForCSV|report_csv\.php/i
};

function decodeHtmlEntities(raw: string): string {
	return raw.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'");
}

/**
 * Scan an authenticated Steamworks report page HTML for a CSV download URL
 * matching `reportType`. Never follows links off Steamworks partner hosts.
 */
export function discoverCsvLink(
	html: string,
	reportType: ReportType,
	baseUrl: string,
	range?: { from: string; to: string }
): string | null {
	const hrefPattern = /href\s*=\s*["']([^"']+)["']/gi;
	const candidates: string[] = [];
	let match: RegExpExecArray | null;
	while ((match = hrefPattern.exec(html)) !== null) {
		const rawHref = decodeHtmlEntities(match[1].trim());
		if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;
		if (!/(?:report_csv\.php|\.csv\b|[?&](?:export=csv|csv=1|format=csv))/i.test(rawHref)) {
			continue;
		}
		try {
			const resolved = new URL(rawHref, baseUrl);
			if (!ALLOWED_STEAMWORKS_HOSTS.has(resolved.hostname)) continue;
			candidates.push(resolved.toString());
		} catch {
			// Ignore malformed href attributes.
		}
	}

	const preferred = candidates.find((url) => REPORT_LINK_HINTS[reportType].test(url));
	const chosen = preferred ?? candidates[0] ?? null;
	if (!chosen || !range) return chosen;

	const url = new URL(chosen);
	if (url.pathname.endsWith('report_csv.php')) {
		const rawParams = url.searchParams.get('params');
		if (rawParams) {
			const updated = rawParams
				.replace(/dateStart=\d{4}-\d{2}-\d{2}/, `dateStart=${range.from}`)
				.replace(/dateEnd=\d{4}-\d{2}-\d{2}/, `dateEnd=${range.to}`);
			url.searchParams.set('params', updated);
		}
	} else {
		if (!url.searchParams.has('start_date')) url.searchParams.set('start_date', range.from);
		if (!url.searchParams.has('end_date')) url.searchParams.set('end_date', range.to);
	}
	return url.toString();
}

/** Deterministic filename for one fetched CSV export. */
export function buildCsvFilename(
	appId: number,
	reportType: ReportType,
	period?: { from: string; to: string }
): string {
	const suffix = period ? `_${period.from}_to_${period.to}` : '';
	return `steamworks_${reportType}_${Math.trunc(appId)}${suffix}.csv`;
}
