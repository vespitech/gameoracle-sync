/**
 * Renders brand artwork with an installed Chrome or Chromium, so the repository
 * needs no image-processing dependency. Only the asset scripts use this: the
 * generated PNGs are committed and a normal build never starts a browser.
 *
 * Set `CHROME_PATH` if Chrome is not found automatically.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const CANDIDATES = [
	'/usr/bin/google-chrome',
	'/usr/bin/google-chrome-stable',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];

function chromePath(): string {
	const found = process.env.CHROME_PATH ?? CANDIDATES.find((path) => existsSync(path));
	if (!found) throw new Error('Chrome not found. Set CHROME_PATH to a Chrome or Chromium binary.');
	return found;
}

function runChrome(args: string[], url: string): string {
	const profile = mkdtempSync(join(tmpdir(), 'gameoracle-sync-chrome-'));
	try {
		return execFileSync(
			chromePath(),
			[
				'--headless',
				'--no-first-run',
				'--disable-extensions',
				'--hide-scrollbars',
				'--allow-file-access-from-files',
				'--force-device-scale-factor=1',
				'--virtual-time-budget=5000',
				`--user-data-dir=${profile}`,
				...args,
				url
			],
			{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }
		);
	} finally {
		rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	}
}

export interface SvgRender {
	svg: string;
	/** Width and height of the PNG. */
	size: number;
	/** Transparent margin on each side, included in `size`. */
	padding?: number;
}

/** Draw each square SVG straight to its final pixel size, keeping transparency. */
export function renderSvgs(renders: SvgRender[]): Buffer[] {
	const jobs = renders.map(({ svg, size, padding = 0 }) => ({
		src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
		size,
		padding
	}));
	const html = `<!doctype html><pre id="out"></pre><script type="module">
		const results = [];
		for (const { src, size, padding } of ${JSON.stringify(jobs)}) {
			const image = new Image(size - padding * 2, size - padding * 2);
			image.src = src;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;
			canvas
				.getContext('2d')
				.drawImage(image, padding, padding, size - padding * 2, size - padding * 2);
			results.push(canvas.toDataURL('image/png').split(',')[1]);
		}
		document.getElementById('out').textContent = 'PNG:' + results.join(',') + ':END';
	</script>`;
	const folder = mkdtempSync(join(tmpdir(), 'gameoracle-sync-render-'));
	try {
		const page = join(folder, 'render.html');
		writeFileSync(page, html);
		const match = /PNG:([A-Za-z0-9+/=,]+):END/.exec(
			runChrome(['--dump-dom'], pathToFileURL(page).href)
		);
		if (!match) throw new Error('Chrome did not return the rendered icons.');
		return match[1].split(',').map((data) => Buffer.from(data, 'base64'));
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

/** Screenshot a local HTML file at an exact size. */
export function screenshot(htmlPath: string, width: number, height: number, outPath: string): void {
	rmSync(outPath, { force: true });
	runChrome(
		[`--window-size=${width},${height}`, `--screenshot=${outPath}`],
		pathToFileURL(htmlPath).href
	);
	if (!existsSync(outPath)) throw new Error(`Chrome did not write ${outPath}.`);
}
