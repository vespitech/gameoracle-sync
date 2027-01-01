import { describe, expect, it } from 'vitest';
import {
	directCsvExportUrl,
	discoverCsvLink,
	isLoginRedirect,
	isPermissionDeniedHtml,
	looksLikeCsv,
	steamworksPageUrl
} from '../src/background/steamworksEndpoints';

describe('steamworksEndpoints', () => {
	it('builds canonical partner portal URLs and CSV export URLs', () => {
		expect(steamworksPageUrl(480, 'traffic')).toBe(
			'https://partner.steamgames.com/apps/navtrafficstats/480'
		);
		expect(steamworksPageUrl(480, 'utm')).toBe(
			'https://partner.steamgames.com/apps/utmtrafficstats/480'
		);
		expect(directCsvExportUrl(480, 'traffic', { from: '2026-03-01', to: '2026-03-15' })).toContain(
			'start_date=2026-03-01'
		);
		expect(directCsvExportUrl(480, 'cohorts', { from: '2026-03-01', to: '2026-03-15' })).toContain(
			'QueryWishlistCohortForCSV'
		);
	});

	it('classifies login pages, permission errors, and CSV payloads', () => {
		expect(isLoginRedirect('https://partner.steamgames.com/login/', '<html></html>')).toBe(true);
		expect(
			isLoginRedirect('https://partner.steamgames.com/apps/navtrafficstats/480', 'Steam Guard')
		).toBe(true);
		// The address Steamworks sent a signed-out browser to on 2027-01-01.
		expect(
			isLoginRedirect('https://partner.steamgames.com/?goto=%2Fapps%2Fnavtrafficstats%2F480', '')
		).toBe(true);
		expect(
			isLoginRedirect('https://partner.steamgames.com/apps/navtrafficstats/480', '<html></html>')
		).toBe(false);
		expect(
			isPermissionDeniedHtml('You do not have permission to View Marketing Traffic Data')
		).toBe(true);
		expect(looksLikeCsv('text/csv', 'Date,Adds,Deletes\n2026-03-01,10,1')).toBe(true);
		expect(looksLikeCsv('text/html', '<!DOCTYPE html><html><body>hi</body></html>')).toBe(false);
	});

	it('discovers CSV links from authenticated Steamworks HTML and ignores off-domain links', () => {
		const html = `
			<a href="https://evil.example/steal.csv">Bad</a>
			<a href="/report_csv.php?file=SteamWishlist_480&amp;params=query=QueryWishlistActionsForCSV^appID=480^dateStart=2026-01-01^dateEnd=2026-01-31">Daily</a>
			<a href="/report_csv.php?file=SteamWishlistCohort_480&amp;params=query=QueryWishlistCohortForCSV^appID=480^dateStart=2026-01-01^dateEnd=2026-01-31">Cohorts</a>
		`;
		const link = discoverCsvLink(
			html,
			'cohorts',
			'https://partner.steampowered.com/app/wishlist/480/',
			{ from: '2026-03-01', to: '2026-03-15' }
		);
		expect(link).toContain('partner.steampowered.com/report_csv.php');
		const params = new URL(link!).searchParams.get('params');
		expect(params).toContain('QueryWishlistCohortForCSV');
		expect(params).toContain('dateStart=2026-03-01');
		expect(params).toContain('dateEnd=2026-03-15');
	});
});
