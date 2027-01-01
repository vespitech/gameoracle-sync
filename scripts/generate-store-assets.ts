/**
 * Renders the Chrome Web Store graphics from the HTML templates in
 * `assets/store/src/`. Run through `pnpm store-assets`, which builds `dist/`
 * first: screenshot 3 shows the real popup, given sample status values.
 */

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { EXTENSION_VERSION } from '../src/manifest';
import { screenshot } from './lib/chrome';

const GRAPHICS = [
	{ name: 'promo-small', width: 440, height: 280 },
	{ name: 'promo-marquee', width: 1400, height: 560 },
	{ name: 'screenshot-1-sync', width: 1280, height: 800 },
	{ name: 'screenshot-2-reports', width: 1280, height: 800 },
	{ name: 'screenshot-3-popup', width: 1280, height: 800 }
];

const SAMPLE_STATUS = { version: EXTENSION_VERSION, consented: true, loggedIn: true, dueCount: 2 };
const POPUP_SCRIPT = '<script type="module" src="popup.js">';

const folder = mkdtempSync(join(tmpdir(), 'gameoracle-sync-store-'));
try {
	cpSync(resolve('assets'), join(folder, 'assets'), { recursive: true });
	for (const part of ['popup', 'icons', 'fonts']) {
		cpSync(resolve('dist', part), join(folder, part), { recursive: true });
	}

	// Answer the popup's one message, which the service worker handles in Chrome.
	const popupPath = join(folder, 'popup/popup.html');
	const popup = readFileSync(popupPath, 'utf8');
	if (!popup.includes(POPUP_SCRIPT)) throw new Error('popup.html no longer loads popup.js.');
	const stub = `<script>chrome.runtime = { sendMessage: async () => (${JSON.stringify(SAMPLE_STATUS)}) };</script>`;
	writeFileSync(popupPath, popup.replace(POPUP_SCRIPT, stub + POPUP_SCRIPT));

	for (const { name, width, height } of GRAPHICS) {
		const out = resolve('assets/store', `${name}-${width}x${height}.png`);
		screenshot(join(folder, 'assets/store/src', `${name}.html`), width, height, out);
		console.log(`Generated ${out}`);
	}
} finally {
	rmSync(folder, { recursive: true, force: true });
}
