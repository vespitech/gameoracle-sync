/**
 * Deterministic multi-entry Vite build for GameOracle-Sync.
 *
 * Usage:
 *   tsx scripts/build.ts prod  -> dist/      (Chrome Web Store build, zero localhost)
 *   tsx scripts/build.ts dev   -> dist-dev/  (Local unpacked build, includes localhost:5173)
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';
import { buildManifest, type BuildMode } from '../src/manifest';

const modeArg = process.argv[2] === 'dev' ? 'dev' : 'prod';
const mode: BuildMode = modeArg;
const outDir = resolve(mode === 'dev' ? 'dist-dev' : 'dist');

async function main(): Promise<void> {
	rmSync(outDir, { recursive: true, force: true });
	mkdirSync(resolve(outDir, 'content'), { recursive: true });
	mkdirSync(resolve(outDir, 'popup'), { recursive: true });
	mkdirSync(resolve(outDir, 'icons'), { recursive: true });
	mkdirSync(resolve(outDir, 'fonts'), { recursive: true });

	const sharedDefine = {
		__BUILD_MODE__: JSON.stringify(mode)
	};

	// 1. MV3 Service Worker (ES module)
	await build({
		configFile: false,
		logLevel: 'warn',
		define: sharedDefine,
		build: {
			outDir,
			emptyOutDir: false,
			sourcemap: mode === 'dev',
			minify: mode === 'prod' ? 'esbuild' : false,
			lib: {
				entry: resolve('src/background/index.ts'),
				formats: ['es'],
				fileName: () => 'background.js'
			}
		}
	});

	// 2. Content Script (IIFE so Chrome loads it directly without module wrapper)
	await build({
		configFile: false,
		logLevel: 'warn',
		define: sharedDefine,
		build: {
			outDir: resolve(outDir, 'content'),
			emptyOutDir: false,
			sourcemap: mode === 'dev',
			minify: mode === 'prod' ? 'esbuild' : false,
			lib: {
				entry: resolve('src/content/gameOracleBridge.ts'),
				name: 'GameOracleSyncBridge',
				formats: ['iife'],
				fileName: () => 'gameOracleBridge.js'
			}
		}
	});

	// 3. Popup Script (ES module)
	await build({
		configFile: false,
		logLevel: 'warn',
		define: sharedDefine,
		build: {
			outDir: resolve(outDir, 'popup'),
			emptyOutDir: false,
			sourcemap: mode === 'dev',
			minify: mode === 'prod' ? 'esbuild' : false,
			lib: {
				entry: resolve('src/popup/popup.ts'),
				formats: ['es'],
				fileName: () => 'popup.js'
			}
		}
	});

	// 4. Static popup HTML/CSS, logo, fonts (with their licence) and PNG icons
	copyFileSync(resolve('src/popup/popup.html'), resolve(outDir, 'popup/popup.html'));
	copyFileSync(resolve('src/popup/popup.css'), resolve(outDir, 'popup/popup.css'));
	copyFileSync(resolve('assets/brand/mark.svg'), resolve(outDir, 'icons/mark.svg'));
	for (const file of readdirSync(resolve('assets/fonts'))) {
		copyFileSync(resolve('assets/fonts', file), resolve(outDir, 'fonts', file));
	}

	for (const size of [16, 32, 48, 128]) {
		const iconPath = resolve(`assets/icons/icon-${size}.png`);
		if (!existsSync(iconPath)) {
			throw new Error(`Missing icon ${iconPath}. Run "pnpm icons" first.`);
		}
		copyFileSync(iconPath, resolve(outDir, `icons/icon-${size}.png`));
	}

	// 5. Manifest V3 JSON
	const manifest = buildManifest(mode);
	writeFileSync(resolve(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

	console.log(`Built GameOracle-Sync (${mode}) -> ${outDir}`);
}

void main();
