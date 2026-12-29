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
		expect(matches).toEqual(['https://www.game-oracle.com/*', 'https://game-oracle.com/*']);
		expect(JSON.stringify(manifest)).not.toContain('localhost');
	});

	it('adds localhost:5173 only in dev manifests', () => {
		const manifest = buildManifest('dev');
		const matches = manifest.content_scripts?.[0]?.matches ?? [];
		expect(matches).toContain('http://localhost:5173/*');
		expect(manifest.permissions).toEqual(['storage']);
	});
});
