/**
 * Popup controller. Asks for agreement to the data use first, then shows the
 * Steamworks login status and how many reports are due. The same page opens in
 * a tab after installation.
 */

interface PopupStatusResponse {
	version: string;
	consented: boolean;
	dueCount: number;
	loggedIn: boolean;
}

function setStatus(element: HTMLElement | null, text: string, tone: 'ok' | 'warn'): void {
	if (!element) return;
	element.textContent = text;
	element.classList.remove('ok', 'warn');
	element.classList.add(tone);
}

function dueLabel(dueCount: number): string {
	if (dueCount === 0) return 'All caught up';
	return dueCount === 1 ? '1 report due' : `${dueCount} reports due`;
}

function showView(consented: boolean): void {
	const consentView = document.getElementById('consent-view');
	const statusView = document.getElementById('status-view');
	if (consentView) consentView.hidden = consented;
	if (statusView) statusView.hidden = !consented;
}

function render(response: PopupStatusResponse): void {
	const versionEl = document.getElementById('version');
	if (versionEl) versionEl.textContent = `v${response.version}`;
	showView(response.consented);
	if (!response.consented) return;
	setStatus(
		document.getElementById('steam-status'),
		response.loggedIn ? 'Signed in' : 'Sign in needed',
		response.loggedIn ? 'ok' : 'warn'
	);
	const dueEl = document.getElementById('due-count');
	if (dueEl) dueEl.textContent = dueLabel(response.dueCount);
}

async function ask(type: 'popup_status' | 'grant_consent'): Promise<void> {
	const response = (await chrome.runtime.sendMessage({ type })) as PopupStatusResponse | undefined;
	if (!response) throw new Error('No answer from the service worker.');
	render(response);
}

async function agree(): Promise<void> {
	const button = document.getElementById('agree') as HTMLButtonElement | null;
	const errorEl = document.getElementById('consent-error');
	if (button) button.disabled = true;
	if (errorEl) errorEl.hidden = true;
	try {
		await ask('grant_consent');
		document.getElementById('status-heading')?.focus();
	} catch {
		if (errorEl) errorEl.hidden = false;
	} finally {
		if (button) button.disabled = false;
	}
}

async function init(): Promise<void> {
	document.getElementById('agree')?.addEventListener('click', () => void agree());
	try {
		await ask('popup_status');
	} catch {
		showView(true);
		setStatus(document.getElementById('steam-status'), 'Unavailable', 'warn');
	}
}

void init();
