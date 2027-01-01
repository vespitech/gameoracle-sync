import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from '../src/consent';
import { PROTOCOL_VERSION } from '../src/protocol';

type Listener = (...args: never[]) => unknown;

const POPUP_URL = 'chrome-extension://sync/popup/popup.html';
const fetchMock = vi.fn(async () => new Response('Date,Units\n2026-12-01,1', { status: 200 }));

/** Load the service worker against a fake `chrome`, starting from `stored`. */
async function startWorker(stored: Record<string, unknown> = {}) {
	const listeners: Record<string, Listener> = {};
	const on = (name: string) => ({ addListener: (fn: Listener) => (listeners[name] = fn) });
	const createTab = vi.fn(async () => undefined);
	vi.stubGlobal('chrome', {
		runtime: {
			id: 'sync',
			getURL: (path: string) => `chrome-extension://sync/${path}`,
			onConnect: on('connect'),
			onMessage: on('message'),
			onInstalled: on('installed')
		},
		storage: {
			local: {
				get: async (key: string) => (key in stored ? { [key]: stored[key] } : {}),
				set: async (values: object) => void Object.assign(stored, values)
			}
		},
		tabs: { create: createTab },
		action: { setBadgeText: vi.fn(), setBadgeBackgroundColor: vi.fn() }
	});
	vi.resetModules();
	await import('../src/background/index');

	/** Send a request the way a Game Oracle tab does, and wait for its response. */
	const request = (type: string, payload: object) =>
		new Promise<{ ok: boolean; error?: string }>((resolve) => {
			let receive: (message: unknown) => void = () => undefined;
			listeners.connect({
				name: PROTOCOL_VERSION,
				sender: { tab: { url: 'https://beta.game-oracle.com/workspace' } },
				onDisconnect: { addListener: () => undefined },
				onMessage: { addListener: (fn: typeof receive) => (receive = fn) },
				postMessage: (message: { direction: string; ok: boolean }) => {
					if (message.direction === 'response') resolve(message);
				}
			} as never);
			receive({
				protocol: PROTOCOL_VERSION,
				direction: 'request',
				requestId: 'r1',
				type,
				payload
			});
		});

	const popup = (type: string, url = POPUP_URL) =>
		new Promise<{ consented: boolean } | 'ignored'>((resolve) => {
			const handled = listeners.message(
				{ type } as never,
				{ id: 'sync', url } as never,
				resolve as never
			);
			if (!handled) resolve('ignored');
		});

	const installed = (reason: string) => listeners.installed({ reason } as never);
	return { request, popup, installed, createTab, stored };
}

const REPORTS = { appId: 480, requests: [{ reportType: 'sales' }] };

describe('data use consent', () => {
	beforeEach(() => {
		fetchMock.mockClear();
		vi.stubGlobal('fetch', fetchMock);
	});

	it.each([
		['check_steam_session', { appId: 480 }],
		['fetch_reports', REPORTS]
	])('refuses %s without contacting Steamworks until the user agrees', async (type, payload) => {
		const { request } = await startWorker();
		expect(await request(type, payload)).toMatchObject({ ok: false, error: 'consent_required' });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('still answers ping, so Game Oracle can tell the extension is installed', async () => {
		const { request } = await startWorker();
		expect(await request('ping', {})).toMatchObject({ ok: true });
	});

	it('opens the popup without contacting Steamworks until the user agrees', async () => {
		const { popup } = await startWorker();
		expect(await popup('popup_status')).toMatchObject({ consented: false });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('contacts Steamworks once the user has agreed', async () => {
		const { popup, request } = await startWorker();
		expect(await popup('grant_consent')).toMatchObject({ consented: true });
		fetchMock.mockClear();
		expect(await request('check_steam_session', { appId: 480 })).toMatchObject({ ok: true });
		expect(fetchMock).toHaveBeenCalled();
	});

	it('only takes agreement from its own popup page', async () => {
		const { popup, stored } = await startWorker();
		expect(await popup('grant_consent', 'https://www.game-oracle.com/')).toBe('ignored');
		expect(stored).toEqual({});
	});

	it('asks again when the agreement is for an older version of the data use', async () => {
		const { request } = await startWorker({ [CONSENT_STORAGE_KEY]: CONSENT_VERSION - 1 });
		expect(await request('fetch_reports', REPORTS)).toMatchObject({ error: 'consent_required' });
	});

	it('opens the consent page after installation, but not once the user has agreed', async () => {
		const fresh = await startWorker();
		fresh.installed('install');
		await vi.waitFor(() => expect(fresh.createTab).toHaveBeenCalledWith({ url: POPUP_URL }));

		const agreed = await startWorker({ [CONSENT_STORAGE_KEY]: CONSENT_VERSION });
		agreed.installed('update');
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(agreed.createTab).not.toHaveBeenCalled();
	});
});
