/**
 * MV3 Service Worker for GameOracle-Sync.
 *
 * Verifies every incoming port against the allowed Game Oracle origin list,
 * runs Steamworks CSV fetches using the user's own browser session, streams
 * progress events back to the Game Oracle tab, and maintains a minimal numeric
 * toolbar badge count (never storing game names, figures, or credentials).
 */

import { EXTENSION_VERSION, type BuildMode } from '../manifest';
import {
	bridgeRequestSchema,
	isAllowedOrigin,
	PROTOCOL_VERSION,
	REPORT_TYPES,
	type BridgeRequest,
	type BridgeResponse,
	type SyncProgressEvent
} from '../protocol';
import { SteamworksClient } from './steamworksClient';

declare const __BUILD_MODE__: BuildMode;
const BUILD_MODE: BuildMode = typeof __BUILD_MODE__ === 'string' ? __BUILD_MODE__ : 'prod';

const BADGE_STORAGE_KEY = 'dueSyncCount';
const client = new SteamworksClient();
const activeJobs = new Map<string, AbortController>();

async function applyBadge(dueCount: number): Promise<void> {
	const clamped = Math.max(0, Math.min(99, Math.trunc(dueCount)));
	await chrome.storage.local.set({ [BADGE_STORAGE_KEY]: clamped });
	await chrome.action.setBadgeText({ text: clamped > 0 ? String(clamped) : '' });
	if (clamped > 0) {
		await chrome.action.setBadgeBackgroundColor({ color: '#d4163c' });
	}
}

async function handleRequest(
	request: BridgeRequest,
	post: (message: BridgeResponse | SyncProgressEvent) => void
): Promise<void> {
	const reply = (response: Omit<BridgeResponse, 'protocol' | 'direction' | 'requestId'>) => {
		post({
			protocol: PROTOCOL_VERSION,
			direction: 'response',
			requestId: request.requestId,
			...response
		});
	};

	switch (request.type) {
		case 'ping':
			reply({
				ok: true,
				data: {
					version: EXTENSION_VERSION,
					capabilities: [...REPORT_TYPES]
				}
			});
			return;

		case 'set_badge':
			await applyBadge(request.payload.dueCount);
			reply({ ok: true, data: { ok: true } });
			return;

		case 'cancel': {
			const controller = activeJobs.get(request.payload.targetRequestId);
			controller?.abort();
			reply({ ok: true, data: { ok: true } });
			return;
		}

		case 'check_steam_session': {
			const status = await client.checkSession(request.payload.appId);
			reply({ ok: true, data: status });
			return;
		}

		case 'fetch_reports': {
			const controller = new AbortController();
			activeJobs.set(request.requestId, controller);
			try {
				const results = await client.fetchReports(
					request.payload.appId,
					request.payload.requests,
					(progress) => {
						post({
							protocol: PROTOCOL_VERSION,
							direction: 'progress',
							requestId: request.requestId,
							type: 'sync_progress',
							payload: progress
						});
					},
					controller.signal
				);
				reply({ ok: true, data: { results } });
			} finally {
				activeJobs.delete(request.requestId);
			}
			return;
		}
	}
}

chrome.runtime.onConnect.addListener((port) => {
	if (port.name !== PROTOCOL_VERSION) return;
	const senderUrl = port.sender?.tab?.url ?? port.sender?.url;
	if (!isAllowedOrigin(senderUrl, BUILD_MODE)) {
		port.disconnect();
		return;
	}

	let disconnected = false;
	const portRequestIds = new Set<string>();

	const safePost = (msg: BridgeResponse | SyncProgressEvent) => {
		if (disconnected) return;
		try {
			port.postMessage(msg);
		} catch {
			disconnected = true;
		}
	};

	port.onDisconnect.addListener(() => {
		disconnected = true;
		for (const id of portRequestIds) {
			activeJobs.get(id)?.abort();
		}
		portRequestIds.clear();
	});

	port.onMessage.addListener((raw: unknown) => {
		const parsed = bridgeRequestSchema.safeParse(raw);
		if (!parsed.success) {
			const maybeId =
				typeof raw === 'object' && raw !== null && 'requestId' in raw
					? String((raw as { requestId?: unknown }).requestId ?? '')
					: '';
			if (maybeId) {
				safePost({
					protocol: PROTOCOL_VERSION,
					direction: 'response',
					requestId: maybeId,
					ok: false,
					error: 'invalid_request'
				});
			}
			return;
		}
		portRequestIds.add(parsed.data.requestId);
		void handleRequest(parsed.data, safePost).finally(() => {
			portRequestIds.delete(parsed.data.requestId);
		});
	});
});

// Popup status checks (from the extension's own origin only).
chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
	if (sender.id !== chrome.runtime.id) return false;
	if (
		typeof message === 'object' &&
		message !== null &&
		(message as { type?: unknown }).type === 'popup_status'
	) {
		const appId = Number((message as { appId?: unknown }).appId ?? 0);
		void (async () => {
			const stored = await chrome.storage.local.get(BADGE_STORAGE_KEY);
			const dueCount = Number(stored[BADGE_STORAGE_KEY] ?? 0);
			const session = appId > 0 ? await client.checkSession(appId) : await client.checkSession(480);
			sendResponse({
				version: EXTENSION_VERSION,
				dueCount,
				loggedIn: session.loggedIn
			});
		})();
		return true;
	}
	return false;
});
