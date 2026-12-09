// Lightweight, zero-dependency, same-origin PostHog research analytics client.
// Posts anonymous aggregate events to `/api/analytics` (proxied by our Cloudflare Worker).
// Never throws, never blocks rendering, and silently skips when offline (Daerah 3T safe).

export type AnalyticsEvent =
	'$pageview' | 'question_checked' | 'tutor_opened' | 'tutor_message' | 'workstation_mode';

export type AnalyticsProps = Record<string, string | number | boolean>;

const ANON_ID_KEY = 'tebea.anon_id';
let memoryId: string | null = null;

function generateId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Returns a stable anonymous browser ID without setting cookies. */
export function getDistinctId(): string {
	if (memoryId) return memoryId;
	try {
		const stored = window.localStorage.getItem(ANON_ID_KEY);
		if (stored && stored.length >= 4) {
			memoryId = stored;
			return stored;
		}
		const fresh = generateId();
		window.localStorage.setItem(ANON_ID_KEY, fresh);
		memoryId = fresh;
		return fresh;
	} catch {
		memoryId = generateId();
		return memoryId;
	}
}

export interface CaptureTransport {
	isOnline?: () => boolean;
	send?: (payload: string) => void;
}

function defaultSend(payload: string): void {
	if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
		const blob = new Blob([payload], { type: 'application/json' });
		if (navigator.sendBeacon('/api/analytics', blob)) return;
	}
	void fetch('/api/analytics', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: payload,
		keepalive: true
	}).catch(() => undefined);
}

function isLocalHost(): boolean {
	if (typeof window === 'undefined') return true;
	const host = window.location.hostname;
	return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/** Sends one anonymous research analytics event. Never throws. */
export function captureEvent(
	event: AnalyticsEvent,
	properties: AnalyticsProps = {},
	transport?: CaptureTransport
): void {
	if (!transport && isLocalHost()) return;
	const online =
		transport?.isOnline?.() ?? (typeof navigator === 'undefined' ? true : navigator.onLine);
	if (!online) return;

	const payload = JSON.stringify({
		event,
		distinct_id: getDistinctId(),
		properties
	});
	try {
		(transport?.send ?? defaultSend)(payload);
	} catch {
		// Analytics must never interrupt learning.
	}
}

/** Records a PostHog-compatible `$pageview` event for the current route. */
export function capturePageview(
	pathname: string,
	locale: string,
	transport?: CaptureTransport
): void {
	const width = typeof window !== 'undefined' ? window.innerWidth : 0;
	const href = typeof window !== 'undefined' ? window.location.href : pathname;
	captureEvent(
		'$pageview',
		{
			$current_url: href,
			$pathname: pathname,
			$screen_width: width,
			$device_type: width > 0 && width < 768 ? 'Mobile' : 'Desktop',
			locale
		},
		transport
	);
}
