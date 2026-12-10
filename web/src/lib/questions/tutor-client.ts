// Browser client for the Socratic tutor.
// Calls same-origin `POST /api/tutor` when online; transparently degrades to the offline
// deterministic Socratic engine (`tutor-offline.ts`) when offline, rate-limited, or unconfigured.
import { respondOffline } from './tutor-offline.ts';
import { MAX_TURNS, MAX_USER_CHARS } from './tutor-types.ts';
import type { TutorContext, TutorMessage, TutorQuickActionId, TutorReply } from './tutor-types.ts';

interface ApiTutorResponse {
	mode?: string;
	content?: string;
	tryInput?: string;
}

export type TutorFetch = (input: string, init: RequestInit) => Promise<Response>;

export interface SendTutorOptions {
	context: TutorContext;
	history: readonly TutorMessage[];
	userMessage: string;
	actionId?: TutorQuickActionId;
	isOnline?: () => boolean;
	fetchImpl?: TutorFetch;
}

const defaultIsOnline = (): boolean => (typeof navigator === 'undefined' ? true : navigator.onLine);

/**
 * Sends one student message and returns either an online LLM reply or an offline 3T reply.
 * Never throws; any network/API error gracefully degrades to `respondOffline`.
 */
export async function sendTutorMessage(options: SendTutorOptions): Promise<TutorReply> {
	const {
		context,
		history,
		userMessage,
		actionId,
		isOnline = defaultIsOnline,
		fetchImpl = fetch
	} = options;

	const trimmed = userMessage.trim().slice(0, MAX_USER_CHARS);
	const offlineReply = respondOffline(context, history, trimmed, actionId);

	if (!isOnline()) {
		return offlineReply;
	}

	// Keep the message window within `MAX_TURNS` pairs for the API payload.
	const recent = history.slice(-(MAX_TURNS * 2 - 1));
	const messages: TutorMessage[] = [...recent, { role: 'user', content: trimmed }];

	try {
		const response = await fetchImpl('/api/tutor', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ context, messages })
		});
		if (!response.ok) {
			return offlineReply;
		}
		const data = (await response.json()) as ApiTutorResponse;
		const content = typeof data.content === 'string' ? data.content.trim() : '';
		if (!content) {
			return offlineReply;
		}
		return {
			mode: 'online',
			content,
			actions: offlineReply.actions,
			...(typeof data.tryInput === 'string'
				? { tryInput: data.tryInput }
				: offlineReply.tryInput !== undefined
					? { tryInput: offlineReply.tryInput }
					: {})
		};
	} catch {
		return offlineReply;
	}
}
