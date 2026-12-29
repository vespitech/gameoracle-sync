# GameOracle-Sync Privacy Policy

Last updated: 2026-12-29

**GameOracle-Sync** is an open-source browser extension maintained by Vespitech Ltd (Game Oracle). Source code: <https://github.com/vespitech/gameoracle-sync>.

## Single purpose

GameOracle-Sync has one purpose: fetching your own Steamworks Partner CSV reports from your active Chrome session when you request a sync inside Game Oracle (`https://www.game-oracle.com`), and returning those CSV files to your open Game Oracle tab so Game Oracle can import them into your account.

## Data we do NOT collect or store

- **No Steam credentials:** GameOracle-Sync never reads, logs, stores, or transmits your Steam password, Steam Guard codes, or `steamLoginSecure` cookies. Requests rely solely on Chrome's native `fetch(..., { credentials: 'include' })` within your local browser session.
- **No Game Oracle credentials:** GameOracle-Sync never reads Game Oracle session cookies or API keys. Your open Game Oracle tab uploads the returned CSV files to Game Oracle directly over its own same-origin session.
- **No browsing history or telemetry:** GameOracle-Sync runs no background scraping, records no browsing history, and sends zero third-party analytics or tracking requests.
- **No remote storage inside the extension:** `chrome.storage.local` stores only a single integer (`dueSyncCount`) so the toolbar badge can display how many reports are due. No game titles, revenue figures, wishlist counts, or CSV contents are persisted by the extension.

## Permissions explained

| Permission                                                                        | Why it is needed                                                                                                       |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `storage`                                                                         | Remembers the numeric due-sync count for the extension toolbar badge.                                                  |
| `https://partner.steamgames.com/*`                                                | Fetches Store Traffic and Campaign Links (UTM) CSV exports when you click Sync.                                        |
| `https://partner.steampowered.com/*`                                              | Fetches Wishlist, Wishlist Cohort, and Sales CSV exports when you click Sync.                                          |
| Content script on `https://www.game-oracle.com/*` and `https://game-oracle.com/*` | Relays user-initiated `GAMEORACLE_SYNC_V1` sync requests between the Game Oracle tab and the extension service worker. |

## Data handling once imported into Game Oracle

Once your Game Oracle tab uploads the CSV files to your account, they are governed by the [Game Oracle Privacy Policy](https://www.game-oracle.com/privacy). You can undo any upload, exclude a game, or delete all of your Steamworks data at any time in Steamworks Settings.

## Contact

For privacy questions or support, visit <https://www.game-oracle.com/help/steamworks-sync> or open an issue at <https://github.com/vespitech/gameoracle-sync>.
