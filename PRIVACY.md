# GameOracle-Sync Privacy Policy

Last updated: 2027-01-01

The full policy is the [GameOracle-Sync section of the Game Oracle Privacy Policy](https://www.game-oracle.com/privacy#gameoracle-sync). This page adds the technical detail.

**GameOracle-Sync** is an open-source browser extension maintained by Vespitech Ltd (Game Oracle). Source code: <https://github.com/vespitech/gameoracle-sync>.

## Single purpose

GameOracle-Sync has one purpose: fetching your own Steamworks Partner CSV reports from your active Chrome session when you request a sync inside Game Oracle (`https://www.game-oracle.com` or `https://beta.game-oracle.com`), and returning those CSV files to your open Game Oracle tab so Game Oracle can import them into your account.

## Your agreement

The extension explains how it uses your data when you install it, and it does not contact Steamworks until you choose **Agree and continue**. To withdraw your agreement, remove the extension from your browser.

## Data it handles

During a sync, it downloads the reports you choose. They can cover store traffic, campaign links, wishlists, purchases by wishlist month and sales. It passes them to your open Game Oracle tab and keeps no copy. It also checks whether you are signed in to Steamworks when you start a sync or open its menu.

## Data we do NOT collect or store

- **No Steam credentials:** GameOracle-Sync never reads, logs, stores, or transmits your Steam password, Steam Guard codes, or `steamLoginSecure` cookies. Requests rely solely on Chrome's native `fetch(..., { credentials: 'include' })` within your local browser session.
- **No Game Oracle credentials:** GameOracle-Sync never reads Game Oracle session cookies or API keys. Your open Game Oracle tab uploads the returned CSV files to Game Oracle directly over its own same-origin session.
- **No browsing history or telemetry:** GameOracle-Sync runs no background scraping, records no browsing history, and sends zero third-party analytics or tracking requests.
- **No remote storage inside the extension:** `chrome.storage.local` stores a single integer (`dueSyncCount`), so the toolbar badge can display how many reports are due, and the version of the data use you agreed to (`dataUseConsent`). No game titles, revenue figures, wishlist counts, or CSV contents are persisted by the extension.

## Permissions explained

| Permission                                                                                                          | Why it is needed                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `storage`                                                                                                           | Remembers the due-sync count for the toolbar badge and your agreement to the data use.                                 |
| `https://partner.steamgames.com/*`                                                                                  | Fetches Store Traffic and Campaign Links (UTM) CSV exports when you click Sync.                                        |
| `https://partner.steampowered.com/*`                                                                                | Fetches Wishlist, Wishlist Cohort, and Sales CSV exports when you click Sync.                                          |
| Content script on `https://www.game-oracle.com/*`, `https://game-oracle.com/*` and `https://beta.game-oracle.com/*` | Relays user-initiated `GAMEORACLE_SYNC_V1` sync requests between the Game Oracle tab and the extension service worker. |

## Data handling once imported into Game Oracle

Once your Game Oracle tab uploads the CSV files to your account, they are governed by the [Game Oracle Privacy Policy](https://www.game-oracle.com/privacy).

GameOracle-Sync's use of information received from Google APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies#limited_use), including the Limited Use requirements. You can undo any upload, exclude a game, or delete all of your Steamworks data at any time in Steamworks Settings.

## Contact

For privacy questions or support, visit <https://www.game-oracle.com/help/steamworks-sync> or open an issue at <https://github.com/vespitech/gameoracle-sync>.
