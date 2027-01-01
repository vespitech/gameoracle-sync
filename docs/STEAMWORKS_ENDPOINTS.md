# Steamworks Partner Portal Endpoints

This document records the Steamworks Partner Portal URLs and CSV export patterns used by `src/background/steamworksEndpoints.ts` and `src/background/steamworksClient.ts`.

All URLs target Valve's official partner domains (`partner.steamgames.com` and `partner.steampowered.com`). No real customer or studio figures are stored in this repository.

## Portal Pages & Direct Export Fast Paths

| Report type                             | Portal page URL                                               | Direct CSV fast path                                                                                                                  | Fallback discovery                                                 |
| --------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `traffic` (Store traffic)               | `https://partner.steamgames.com/apps/navtrafficstats/{appId}` | `?attribution_filter=all&preset_date_range=custom&start_date={from}&end_date={to}&export=csv`                                         | Parses `<a href>` CSV download link on `navtrafficstats/{appId}`   |
| `utm` (Campaign links, daily)           | `https://partner.steamgames.com/apps/utmtrafficstats/{appId}` | `?content=daily&start_date={from}&end_date={to}&export=csv`                                                                           | Parses `<a href>` CSV download link on `utmtrafficstats/{appId}`   |
| `wishlists`                             | `https://partner.steampowered.com/app/wishlist/{appId}/`      | `/report_csv.php?file=SteamWishlist_{appId}&params=query=QueryWishlistActionsForCSV^appID={appId}^dateStart={from}^dateEnd={to}`      | Parses `report_csv.php` wishlist link from `app/wishlist/{appId}/` |
| `cohorts` (Purchases by wishlist month) | `https://partner.steampowered.com/app/wishlist/{appId}/`      | `/report_csv.php?file=SteamWishlistCohort_{appId}&params=query=QueryWishlistCohortForCSV^appID={appId}^dateStart={from}^dateEnd={to}` | Parses `report_csv.php` cohort link from `app/wishlist/{appId}/`   |
| `sales`                                 | `https://partner.steampowered.com/app/details/{appId}/`       | `/report_csv.php?file=SteamSales_{appId}&params=query=QueryPackageSalesForCSV^appID={appId}^dateStart={from}^dateEnd={to}`            | Parses `report_csv.php` sales link from `app/details/{appId}/`     |

## Two-Stage Fetch & Safe Failure Behaviour

1. `steamworksClient.ts` tries the direct CSV fast path first with `credentials: 'include'`.
2. If the response is CSV (`looksLikeCsv`), it checks `MAX_CSV_BYTES` (40 MB) and returns the text.
3. If the response is a Steam login redirect (signed-out visitors go to `partner.steamgames.com/?goto=…`) or Steam Guard form (`isLoginRedirect`), it stops immediately with `not_logged_in`.
4. If the response is HTTP 403 or permission-denied HTML (`isPermissionDeniedHtml`), it returns `no_permission`.
5. If the direct URL returns authenticated report-page HTML instead of CSV (for instance after a Valve query-parameter change), `discoverCsvLink()` extracts the live CSV download link on `partner.steamgames.com` / `partner.steampowered.com` and fetches that URL.
6. Every returned CSV is still validated by `gameoracle-app`'s `previewCsv` / `commitCsv` parser, which matches columns by header name and refuses unexpected formats rather than storing bad numbers.

## Rate Limiting

`SteamworksClient` enforces a minimum 1,000 ms pause between portal requests (`MIN_REQUEST_GAP_MS`) and caps Store Traffic slicing to 30 slices per sync run (`MAX_TRAFFIC_SLICES`), aborting immediately on HTTP 429 (`rate_limited`) or expired sessions (`not_logged_in`).
