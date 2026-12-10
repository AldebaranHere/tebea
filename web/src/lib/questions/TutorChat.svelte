<script lang="ts">
	import { captureEvent } from '#lib/analytics/posthog.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { sendTutorMessage } from './tutor-client.ts';
	import { openingOfflineReply } from './tutor-offline.ts';
	import { MAX_TURNS, MAX_USER_CHARS } from './tutor-types.ts';
	import type {
		TutorContext,
		TutorMessage,
		TutorMode,
		TutorQuickAction,
		TutorQuickActionId
	} from './tutor-types.ts';

	let {
		context,
		ontry,
		onclose
	}: {
		context: TutorContext;
		ontry: (input: string) => void;
		onclose: () => void;
	} = $props();

	let messages = $state<TutorMessage[]>([]);
	let actions = $state<TutorQuickAction[]>([]);
	let mode = $state<TutorMode>(
		typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online'
	);
	let draft = $state('');
	let sending = $state(false);
	let updatedNotice = $state(false);
	let lastContextKey = '';

	const turnsUsed = $derived(messages.filter((m) => m.role === 'user').length);
	const turnsLeft = $derived(Math.max(0, MAX_TURNS - turnsUsed));
	const limitReached = $derived(turnsLeft === 0);

	// Reset the coaching thread whenever the underlying grading context changes.
	$effect(() => {
		const key = JSON.stringify({
			q: context.questionId,
			l: context.locale,
			f: context.failure
		});
		if (key === lastContextKey) return;
		const hadPrevious = lastContextKey !== '';
		lastContextKey = key;

		const opening = openingOfflineReply(context);
		messages = [{ role: 'assistant', content: opening.content }];
		actions = opening.actions;
		mode = typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online';
		updatedNotice = hadPrevious;
		draft = '';
		sending = false;
	});

	async function submit(text: string, actionId?: TutorQuickActionId) {
		const clean = text.trim();
		if (!clean || sending || limitReached) return;
		const historySnapshot = [...messages];
		messages = [...messages, { role: 'user', content: clean }];
		draft = '';
		sending = true;
		updatedNotice = false;

		const reply = await sendTutorMessage({
			context,
			history: historySnapshot,
			userMessage: clean,
			...(actionId ? { actionId } : {})
		});

		messages = [...messages, { role: 'assistant', content: reply.content }];
		actions = reply.actions;
		mode = reply.mode;
		sending = false;
		captureEvent('tutor_message', {
			question_id: context.questionId,
			mode: reply.mode
		});
	}

	function handleFormSubmit(event: SubmitEvent) {
		event.preventDefault();
		void submit(draft);
	}

	function handleChip(chip: TutorQuickAction) {
		if (chip.id === 'try_in_sim') {
			ontry(chip.input ?? '');
			return;
		}
		void submit(chip.label, chip.id);
	}
</script>

<section class="tutor" aria-labelledby="tutor-heading">
	<div class="tutor-header">
		<div class="tutor-title">
			<h4 id="tutor-heading">{t('tutor.heading')}</h4>
			<span class="badge" class:offline={mode === 'offline'}>
				{mode === 'offline' ? t('tutor.badge_offline') : t('tutor.badge_online')}
			</span>
		</div>
		<button type="button" class="close" onclick={onclose}>
			{t('tutor.close_button')}
		</button>
	</div>

	{#if mode === 'offline'}
		<p class="notice">{t('tutor.offline_notice')}</p>
	{/if}

	{#if updatedNotice}
		<p class="notice">{t('tutor.context_updated')}</p>
	{/if}

	<ol class="transcript" aria-live="polite" aria-label={t('tutor.transcript_aria')}>
		{#each messages as msg, i (i)}
			<li
				class="msg"
				class:student={msg.role === 'user'}
				class:assistant={msg.role === 'assistant'}
			>
				<span class="role">
					{msg.role === 'user' ? t('tutor.role_student') : t('tutor.role_tutor')}
				</span>
				<p class="body">{msg.content}</p>
			</li>
		{/each}
		{#if sending}
			<li class="msg assistant thinking">
				<span class="role">{t('tutor.role_tutor')}</span>
				<p class="body">{t('tutor.thinking')}</p>
			</li>
		{/if}
	</ol>

	{#if actions.length > 0 && !limitReached}
		<div class="chips">
			{#each actions as chip (chip.id)}
				<button type="button" class="chip" disabled={sending} onclick={() => handleChip(chip)}>
					{chip.label}
				</button>
			{/each}
		</div>
	{/if}

	{#if limitReached}
		<p class="limit">{t('tutor.limit_reached')}</p>
	{:else}
		<form class="composer" onsubmit={handleFormSubmit}>
			<label class="sr-only" for="tutor-input">{t('tutor.input_label')}</label>
			<input
				id="tutor-input"
				type="text"
				bind:value={draft}
				maxlength={MAX_USER_CHARS}
				placeholder={t('tutor.input_placeholder')}
				disabled={sending}
				autocomplete="off"
			/>
			<button type="submit" class="send" disabled={sending || draft.trim().length === 0}>
				{t('tutor.send_button')}
			</button>
		</form>
		<p class="turns">{t('tutor.turns_left', { count: turnsLeft })}</p>
	{/if}
</section>

<style>
	.tutor {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
	}
	.tutor-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.tutor-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	h4,
	p,
	ol {
		margin: 0;
	}
	h4 {
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.badge {
		padding: 2px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
	}
	.badge.offline {
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
	}
	.notice {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-size: var(--text-xs);
	}
	.transcript {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-height: 20rem;
		overflow-y: auto;
		padding: 0;
		list-style: none;
	}
	.msg {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		font-size: var(--text-sm);
		line-height: 1.45;
	}
	.msg.assistant {
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
	}
	.msg.student {
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.msg.thinking {
		color: var(--color-muted);
	}
	.role {
		color: var(--color-muted);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	button {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}
	button:focus-visible,
	input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	button:disabled {
		cursor: default;
		opacity: 0.65;
	}
	.chip {
		min-width: var(--target-min);
	}
	.composer {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	input {
		flex: 1 1 11rem;
		min-width: 0;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		font-size: var(--text-sm);
	}
	.send {
		border: 0;
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-weight: var(--weight-strong);
	}
	.turns,
	.limit {
		color: var(--color-muted);
		font-size: var(--text-xs);
	}
</style>
