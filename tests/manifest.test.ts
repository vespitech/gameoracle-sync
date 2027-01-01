import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildManifest } from '../src/manifest';

describe('buildManifest', () => {
	it('keeps strict least privilege and strips localhost from prod manifests', () => {
		const manifest = buildManifest('prod');
		expect(manifest.manifest_version).toBe(3);
		expect(manifest.permissions).toEqual(['storage']);
		expect(manifest.host_permissions).toEqual([
			'https://partner.steamgames.com/*',
			'https://partner.steampowered.com/*'
		]);
		const matches = manifest.content_scripts?.[0]?.matches ?? [];
		expect(matches).toEqual([
			'https://www.game-oracle.com/*',
			'https://game-oracle.com/*',
			'https://beta.game-oracle.com/*'
		]);
		expect(JSON.stringify(manifest)).not.toContain('localhost');
	});

	it('adds localhost:5173 only in dev manifests', () => {
		const manifest = buildManifest('dev');
		const matches = manifest.content_scripts?.[0]?.matches ?? [];
		expect(matches).toContain('http://localhost:5173/*');
		expect(manifest.permissions).toEqual(['storage']);
	});

	it('points every icon at a PNG of its declared size', () => {
		const manifest = buildManifest('prod');
		const icons = Object.entries(manifest.icons ?? {});
		expect(icons.map(([size]) => size)).toEqual(['16', '32', '48', '128']);
		expect(manifest.action?.default_icon).toEqual(manifest.icons);
		for (const [size, path] of icons) {
			const png = readFileSync(`assets/${path}`);
			// IHDR width and height
			expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([Number(size), Number(size)]);
		}
	});

	it('keeps the description within the Chrome Web Store limit and in step with the listing', () => {
		const description = buildManifest('prod').description ?? '';
		expect(description.length).toBeLessThanOrEqual(132);
		expect(readFileSync('docs/STORE_LISTING.md', 'utf8')).toContain(description);
	});
});
