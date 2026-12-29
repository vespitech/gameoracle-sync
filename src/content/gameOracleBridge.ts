/**
 * Thin content-script bridge injected ONLY on Game Oracle origins.
 *
 * Relays strictly validated `GAMEORACLE_SYNC_V1` `window.postMessage` requests
 * to the MV3 service worker over `chrome.runtime.connect` and streams progress
 * and final responses back to the same origin.
 */

import { type BuildMode } from '../manifest';
import { bridgeRequestSchema, isAllowedOrigin, PROTOCOL_VERSION } from '../protocol';

declare const __BUILD_MODE__: BuildMode;
const BUILD_MODE: BuildMode = typeof __BUILD_MODE__ === 'string' ? __BUILD_MODE__ : 'prod';

let port: chrome.runtime.Port | null = null;

function ensurePort(): chrome.runtime.Port {
	if (port) return port;
	const next = chrome.runtime.connect({ name: PROTOCOL_VERSION });
	next.onMessage.addListener((message: unknown) => {
		window.postMessage(message, window.location.origin);
	});
	next.onDisconnect.addListener(() => {
		if (port === next) port = null;
	});
	port = next;
	return next;
}

window.addEventListener('message', (event: MessageEvent) => {
	if (event.source !== window) return;
	if (!isAllowedOrigin(event.origin, BUILD_MODE)) return;
	if (event.origin !== window.location.origin) return;

	const raw = event.data;
	if (
		typeof raw !== 'object' ||
		raw === null ||
		(raw as { protocol?: unknown }).protocol !== PROTOCOL_VERSION ||
		(raw as { direction?: unknown }).direction !== 'request'
	) {
		return;
	}

	const parsed = bridgeRequestSchema.safeParse(raw);
	if (!parsed.success) {
		const requestId =
			'requestId' in raw && typeof (raw as { requestId?: unknown }).requestId === 'string'
				? (raw as { requestId: string }).requestId
				: '';
		if (requestId) {
			window.postMessage(
				{
					protocol: PROTOCOL_VERSION,
					direction: 'response',
					requestId,
					ok: false,
					error: 'invalid_request'
				},
				window.location.origin
			);
		}
		return;
	}

	try {
		ensurePort().postMessage(parsed.data);
	} catch {
		window.postMessage(
			{
				protocol: PROTOCOL_VERSION,
				direction: 'response',
				requestId: parsed.data.requestId,
				ok: false,
				error: 'network_error'
			},
			window.location.origin
		);
	}
});
