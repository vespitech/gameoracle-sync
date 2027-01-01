/**
 * Renders the extension icons from the SVG sources in `assets/brand/`.
 *
 * Detail drops out as the icon shrinks: the full mark at 48 and 128 px, the eye
 * and sync arrows at 32 px, and a pixel-aligned simplified version at 16 px.
 * The 128 px icon has the 16 px transparent margin the Chrome Web Store asks for.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderSvgs } from './lib/chrome';

const ICONS_DIR = resolve('assets/icons');
const STORE_DIR = resolve('assets/store');

const ICONS = [
	{ size: 16, source: 'icon-tiny.svg', padding: 0 },
	{ size: 32, source: 'icon-small.svg', padding: 0 },
	{ size: 48, source: 'icon.svg', padding: 0 },
	{ size: 128, source: 'icon.svg', padding: 16 }
];

mkdirSync(ICONS_DIR, { recursive: true });
mkdirSync(STORE_DIR, { recursive: true });

const pngs = renderSvgs(
	ICONS.map(({ size, source, padding }) => ({
		svg: readFileSync(resolve('assets/brand', source), 'utf8'),
		size,
		padding
	}))
);
ICONS.forEach(({ size }, index) => {
	writeFileSync(resolve(ICONS_DIR, `icon-${size}.png`), pngs[index]);
	if (size === 128) writeFileSync(resolve(STORE_DIR, 'icon-128.png'), pngs[index]);
});
console.log(`Generated icons in ${ICONS_DIR} and ${STORE_DIR}`);
