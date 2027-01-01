/**
 * The user's agreement to how GameOracle-Sync uses their data.
 *
 * The extension doesn't contact Steamworks until this is stored. Raise
 * `CONSENT_VERSION` when the extension starts using data in a new way, so
 * everyone is asked again.
 */

export const CONSENT_STORAGE_KEY = 'dataUseConsent';
export const CONSENT_VERSION = 1;

export async function hasConsent(): Promise<boolean> {
	const stored = await chrome.storage.local.get(CONSENT_STORAGE_KEY);
	return stored[CONSENT_STORAGE_KEY] === CONSENT_VERSION;
}

export async function grantConsent(): Promise<void> {
	await chrome.storage.local.set({ [CONSENT_STORAGE_KEY]: CONSENT_VERSION });
}
