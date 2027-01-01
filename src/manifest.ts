/**
 * Deterministic Manifest V3 generator for GameOracle-Sync.
 *
 * Production builds (`mode: 'prod'`) strip all `localhost` origins so the
 * Chrome Web Store bundle only ever touches Game Oracle and Steamworks Partner
 * domains with strict least privilege.
 */

export type BuildMode = 'prod' | 'dev';

export const EXTENSION_VERSION = '0.2.0';

/** Production Game Oracle origins allowed to talk to the content-script bridge. */
export const PROD_APP_ORIGINS = [
	'https://www.game-oracle.com',
	'https://game-oracle.com',
	'https://beta.game-oracle.com'
] as const;

/** Local development origin added ONLY to `dist-dev/` builds. */
export const DEV_APP_ORIGINS = ['http://localhost:5173'] as const;

/** Steamworks Partner domains where the user is already authenticated. */
export const STEAMWORKS_HOST_PERMISSIONS = [
	'https://partner.steamgames.com/*',
	'https://partner.steampowered.com/*'
] as const;

export function appMatchPatterns(mode: BuildMode): string[] {
	const origins =
		mode === 'dev' ? [...PROD_APP_ORIGINS, ...DEV_APP_ORIGINS] : [...PROD_APP_ORIGINS];
	return origins.map((origin) => `${origin}/*`);
}

export function buildManifest(mode: BuildMode): chrome.runtime.ManifestV3 {
	return {
		manifest_version: 3,
		name: mode === 'dev' ? 'GameOracle-Sync (Dev)' : 'GameOracle-Sync',
		short_name: 'GameOracle-Sync',
		version: EXTENSION_VERSION,
		description:
			'Sync your Steamworks CSV reports into Game Oracle in one click using your browser session (no Steam password needed).',
		homepage_url: 'https://www.game-oracle.com/help/steamworks-sync',
		permissions: ['storage'],
		host_permissions: [...STEAMWORKS_HOST_PERMISSIONS],
		background: {
			service_worker: 'background.js',
			type: 'module'
		},
		content_scripts: [
			{
				matches: appMatchPatterns(mode),
				js: ['content/gameOracleBridge.js'],
				run_at: 'document_idle'
			}
		],
		action: {
			default_title: 'GameOracle-Sync',
			default_popup: 'popup/popup.html',
			default_icon: {
				16: 'icons/icon-16.png',
				32: 'icons/icon-32.png',
				48: 'icons/icon-48.png',
				128: 'icons/icon-128.png'
			}
		},
		icons: {
			16: 'icons/icon-16.png',
			32: 'icons/icon-32.png',
			48: 'icons/icon-48.png',
			128: 'icons/icon-128.png'
		}
	};
}
