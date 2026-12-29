/** Popup controller showing Steamworks login status and pending sync badge count. */

interface PopupStatusResponse {
	version: string;
	dueCount: number;
	loggedIn: boolean;
}

async function init(): Promise<void> {
	const versionEl = document.getElementById('version');
	const steamEl = document.getElementById('steam-status');
	const dueEl = document.getElementById('due-count');

	try {
		const response = (await chrome.runtime.sendMessage({
			type: 'popup_status'
		})) as PopupStatusResponse | undefined;
		if (!response) return;
		if (versionEl) versionEl.textContent = `v${response.version}`;
		if (steamEl) {
			steamEl.textContent = response.loggedIn ? 'Signed in' : 'Sign in needed';
			steamEl.classList.add(response.loggedIn ? 'ok' : 'warn');
		}
		if (dueEl) {
			dueEl.textContent =
				response.dueCount === 0
					? 'All caught up'
					: response.dueCount === 1
						? '1 report due'
						: `${response.dueCount} reports due`;
		}
	} catch {
		if (steamEl) {
			steamEl.textContent = 'Unavailable';
			steamEl.classList.add('warn');
		}
	}
}

void init();
