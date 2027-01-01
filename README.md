# GameOracle-Sync

<img src="assets/brand/wordmark.svg" alt="" width="520" />

Open-source Manifest V3 Chrome extension for 1-click syncing of Steamworks CSV reports (**Store traffic**, **Campaign links / UTM**, **Purchases by wishlist month**, and **Sales / Wishlists** for CSV-only accounts) straight into [Game Oracle](https://www.game-oracle.com).

Licensed under the [Apache License 2.0](LICENSE).

## Why GameOracle-Sync exists

Valve's Financial Web API exposes daily sales and wishlists, but **Store traffic**, **Campaign links (UTM)**, and **Purchases by wishlist month** are only available as CSV downloads inside the Steamworks Partner web portal.

GameOracle-Sync bridges your own authenticated Steamworks browser session to Game Oracle without ever asking for, reading, storing, or transmitting your Steam password, Steam Guard codes, or cookies.

## How it works

1. You stay signed into both Steamworks (`partner.steamgames.com` / `partner.steampowered.com`) and Game Oracle (`www.game-oracle.com`) in Chrome (or Chromium-based browsers such as Edge or Brave).
2. Before it contacts Steamworks for the first time, the extension explains how it uses your data and asks you to agree.
3. When you click **Sync with GameOracle-Sync** inside Game Oracle, a minimal content script relays a validated `GAMEORACLE_SYNC_V1` request to the extension's MV3 service worker.
4. The service worker verifies the sender tab origin, fetches the requested Steamworks CSV exports using `fetch(..., { credentials: 'include' })` with polite rate-limiting (at least 1 second between requests), and returns the CSV text back to your Game Oracle tab.
5. The Game Oracle web app gzips each CSV and submits it to its own same-origin `POST /api/steamworks/import` endpoint using your normal Game Oracle session.

## Strict least-privilege permissions

- `permissions`: `["storage"]` (stores the number of due reports for the toolbar badge and your agreement to the data use, never game names, figures, or credentials).
- `host_permissions`:
  - `https://partner.steamgames.com/*`
  - `https://partner.steampowered.com/*`
- `content_scripts`:
  - Production builds match only `https://www.game-oracle.com/*`, `https://game-oracle.com/*` and `https://beta.game-oracle.com/*`.
  - Development builds (`pnpm build:dev`) additionally allow `http://localhost:5173/*`.

Never requested: `cookies`, `tabs`, `webRequest`, `history`, or `<all_urls>`.

## Local development & loading unpacked

```bash
pnpm install
pnpm icons
pnpm build:dev
```

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `dist-dev/`.
4. Run `gameoracle-app` locally at `http://localhost:5173` and open a linked game's **Data and settings** page.

## Building for Chrome Web Store

```bash
pnpm check
pnpm lint
pnpm test
pnpm package
```

`pnpm package` builds `dist/` (verifying zero `localhost` references in `manifest.json`) and writes a reproducible ZIP archive to `dist-zip/gameoracle-sync-v<version>.zip`.

## Brand assets

SVG sources live in `assets/brand/` and the store templates are in `assets/store/src/`. After changing them, regenerate the committed PNGs (this needs Chrome or Chromium; set `CHROME_PATH` if it isn't found):

```bash
pnpm icons          # extension icons, 16 to 128 px
pnpm store-assets   # Chrome Web Store tiles and screenshots
```

The Apache License covers the code. It doesn't grant rights to the Game Oracle name or logo, which belong to Vespitech Ltd, so please use your own name and icon if you publish a fork. Titillium Web is bundled under the [SIL Open Font License](assets/fonts/OFL.txt).

## Documentation

- [Chrome Web Store listing](docs/STORE_LISTING.md)
- [Privacy Policy](PRIVACY.md)
- [Steamworks Portal Endpoints](docs/STEAMWORKS_ENDPOINTS.md)
- [User Help Guide](https://www.game-oracle.com/help/steamworks-sync)
