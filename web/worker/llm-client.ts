// OpenAI-compatible LLM client for `/api/tutor`.
// Defaults to DeepSeek (`https://api.deepseek.com/v1`, `deepseek-chat`) and works with
// Gemini OpenAI-compatible endpoints or any OpenAI-compatible provider via env vars.
import type { TutorMessage } from '../src/lib/questions/tutor-types.ts';

export const DEFAULT_AI_BASE_URL = 'https://api.deepseek.com/v1';
export const DEFAULT_AI_MODEL = 'deepseek-chat';
const TIMEOUT_MS = 12_000;
const MAX_TOKENS = 240;

export interface LlmConfig {
	apiKey: string;
	baseUrl?: string;
	model?: string;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type LlmResult =
	{ ok: true; content: string } | { ok: false; status: number; reason: string };

interface OpenAiChatResponse {
	choices?: { message?: { content?: string | null } }[];
}

/**
 * Sends a single non-streaming chat completion request with strict timeout and token cap.
 */
export async function callLlm(
	config: LlmConfig,
	systemPrompt: string,
	messages: readonly TutorMessage[],
	fetchImpl: FetchLike = fetch
): Promise<LlmResult> {
	const base = (config.baseUrl ?? DEFAULT_AI_BASE_URL).replace(/\/+$/, '');
	const model = config.model ?? DEFAULT_AI_MODEL;
	const url = `${base}/chat/completions`;

	let response: Response;
	try {
		response = await fetchImpl(url, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				authorization: `Bearer ${config.apiKey}`
			},
			body: JSON.stringify({
				model,
				temperature: 0.4,
				max_tokens: MAX_TOKENS,
				messages: [
					{ role: 'system', content: systemPrompt },
					...messages.map((m) => ({ role: m.role, content: m.content }))
				]
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch {
		return { ok: false, status: 503, reason: 'Upstream LLM request failed or timed out.' };
	}

	if (!response.ok) {
		return {
			ok: false,
			status: response.status === 429 ? 429 : 503,
			reason: `Upstream LLM returned HTTP ${response.status}.`
		};
	}

	let data: OpenAiChatResponse;
	try {
		data = (await response.json()) as OpenAiChatResponse;
	} catch {
		return { ok: false, status: 503, reason: 'Upstream LLM returned invalid JSON.' };
	}

	const content = data.choices?.[0]?.message?.content?.trim();
	if (!content) {
		return { ok: false, status: 503, reason: 'Upstream LLM returned an empty reply.' };
	}

	return { ok: true, content };
}
