# Chrome Web Store listing

Text and images for the GameOracle-Sync listing. The short description is the `description` in `src/manifest.ts`; change both together.

## Name

GameOracle-Sync

## Short description

Sync your Steamworks CSV reports into Game Oracle in one click using your browser session (no Steam password needed).

## Full description

GameOracle-Sync pulls your Steamworks CSV reports straight into Game Oracle so you don't have to download files by hand and re-upload them one by one.

Valve's Financial Web API only covers daily wishlists and sales. For store traffic (where page visits come from and how often people click through), campaign UTM links and purchases by wishlist month, Steamworks only gives you manual CSV exports. This extension fetches them using your open browser session, and it can sync wishlists and sales too if a game isn't connected to a Financial API key.

How it works

When you install the extension, it explains how it uses your data and asks you to agree. Sign in to Steamworks and Game Oracle in the same browser profile, then open your game's Data and settings tab in Game Oracle and click Sync with GameOracle-Sync. Pick the reports you want, hit Sync now, and valid exports will import right away (you can undo any upload later).

A badge on the toolbar icon tracks how many reports are due. Click it anytime to check if your Steamworks session is still signed in.

Privacy

Requests run through your existing Steamworks session, so the extension never touches your Steam password, Steam Guard codes or cookies. Reports go straight from your browser to your Game Oracle account. It saves only the count of due reports for the toolbar badge and the fact that you agreed to the data use, with no analytics or tracking.

The source code is open under the Apache License 2.0 at https://github.com/vespitech/gameoracle-sync if you'd like to inspect it yourself.

You'll need a paid Game Oracle account with a linked game, plus Steamworks access to that game's reports. Steamworks syncing is in beta at beta.game-oracle.com, which opens to invited accounts first. Made by Vespitech Ltd (the team behind Game Oracle), and not affiliated with or endorsed by Valve.

## Category and links

| Field          | Value                                               |
| -------------- | --------------------------------------------------- |
| Category       | Developer Tools                                     |
| Language       | English                                             |
| Website        | https://www.game-oracle.com                         |
| Support        | https://www.game-oracle.com/help/steamworks-sync    |
| Privacy policy | https://www.game-oracle.com/privacy#gameoracle-sync |

## Single purpose

Fetches your Steamworks Partner CSV reports using your active browser session when you trigger a sync in Game Oracle, and passes them back to your open Game Oracle tab for import.

## Permission justifications

| Permission                                                                                                          | Justification                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                                                                                           | Stores the count of due reports to display on the toolbar badge, and the user's agreement to the data use.                                                              |
| `https://partner.steamgames.com/*`                                                                                  | Checks whether the user is signed in to Steamworks when they open the popup or start a sync, and fetches the Store traffic and Campaign links CSV exports they request. |
| `https://partner.steampowered.com/*`                                                                                | Fetches the Wishlists, Purchases by wishlist month and Sales CSV exports when the user starts a sync.                                                                   |
| Content script on `https://www.game-oracle.com/*`, `https://game-oracle.com/*` and `https://beta.game-oracle.com/*` | Passes the user's sync requests and the returned CSV files between the Game Oracle tab and the extension. The beta address is where syncing is available first.         |

Remote code: none. All scripts are in the package.

## Data use disclosures

On the Privacy practices tab, tick only these two types, which cover the reports:

- **Financial and payment information**, because the Sales report holds the game's revenue.
- **Website content**, because the reports are downloaded from Steamworks pages.

## Test instructions

Reviewers need a paid Game Oracle account on the beta site and Steamworks access, so fill in the account details in the dashboard and never in this file.

> 1. Install the extension. A page opens that explains the data use. Choose "Agree and continue".
> 2. Sign in to https://beta.game-oracle.com with the test account provided.
> 3. Open the linked game's "Data and settings" tab. The "Sync with GameOracle-Sync" button appears above "Report coverage".
> 4. Click it. Without a Steamworks partner session, the dialog asks you to sign in to Steamworks. With one, choose the reports and click "Sync now".

The test account must be on the beta whitelist and have a linked game. Without the whitelist, signing in sends the reviewer to the live site, which has no sync button yet.

## When syncing reaches the live site

Point **Open Game Oracle** in `src/popup/popup.html` at `https://www.game-oracle.com/`, remove the beta sentence from the full description, use the live address in the test instructions, and release a new version.

## Images

| Store slot         | File in `assets/store/`             |
| ------------------ | ----------------------------------- |
| Store icon         | `icon-128.png`                      |
| Small promo tile   | `promo-small-440x280.png`           |
| Marquee promo tile | `promo-marquee-1400x560.png`        |
| Screenshot 1       | `screenshot-1-sync-1280x800.png`    |
| Screenshot 2       | `screenshot-2-reports-1280x800.png` |
| Screenshot 3       | `screenshot-3-popup-1280x800.png`   |

The app screens in `assets/store/src/captures/` show invented sample data, not a real game's figures.
