<script lang="ts">
	import '#lib/i18n/tm-messages.ts';
	import { onMount } from 'svelte';
	import { tmEngine } from '#lib/engine/tm-client.ts';
	import type { Message } from '#lib/engine/types.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { hasMessage } from '#lib/i18n/translate.ts';
	import type { TmDocument } from '#lib/editor/tm-document.ts';
	import { DOWNLOAD_TYPE, JFF_EXTENSION, JSON_EXTENSION, download, fileName } from './files.ts';
	import { tmJffFile, tmJsonFile } from './tm-files.ts';

	// "Unduh": the open Turing machine as a file, as the pushdown dialog. A `.jff` cannot keep all of
	// a machine: the notes of the export say what changed, and the JSON keeps it all.
	let { doc, onclose }: { doc: TmDocument; onclose: () => void } = $props();

	type Shown = { key: MessageKey; params: Message['params'] };

	let dialog: HTMLDialogElement;
	let saved = $state<string | null>(null);
	let fileProblem = $state<Shown | null>(null);
	let notes = $state.raw<Shown[]>([]);
	const fallbackName = () => t('share.file_fallback');

	/** The words of an engine message, with state names for its state numbers. */
	function shown(message: Message): Shown | null {
		if (!hasMessage(message.key)) return null;
		const params = { ...message.params };
		for (const field of ['from', 'to', 'state']) {
			const state = doc.states.find((s) => s.id === params[field]);
			if (state) params[field] = state.name;
		}
		// Safe: `hasMessage` found the key.
		return { key: message.key as MessageKey, params };
	}

	async function saveJff() {
		saved = null;
		notes = [];
		let result: Awaited<ReturnType<typeof tmJffFile>>;
		try {
			result = await tmJffFile(tmEngine, doc);
		} catch {
			fileProblem = { key: 'share.export_failed', params: {} };
			return;
		}
		if (!result.ok) {
			fileProblem = shown(result.error) ?? { key: 'share.export_failed', params: {} };
			return;
		}
		fileProblem = null;
		notes = result.value.notes.map(shown).filter((note) => note !== null);
		const name = fileName(doc.title, JFF_EXTENSION, fallbackName());
		download(name, result.value.xml, DOWNLOAD_TYPE);
		saved = name;
	}

	function saveJson() {
		fileProblem = null;
		notes = [];
		const name = fileName(doc.title, JSON_EXTENSION, fallbackName());
		download(name, tmJsonFile(doc), DOWNLOAD_TYPE);
		saved = name;
	}

	onMount(() => {
		dialog.showModal();
		return () => dialog?.open && dialog.close();
	});

	/** A press on the dark part around the sheet closes it. */
	function onBackdrop(event: MouseEvent) {
		if (event.target === dialog) onclose();
	}
</script>

<dialog
	bind:this={dialog}
	class="tm-file"
	aria-labelledby="tm-file-title"
	{onclose}
	onclick={onBackdrop}
>
	<div class="sheet">
		<header>
			<h2 id="tm-file-title">{t('tm_files.dialog_title')}</h2>
			<button type="button" class="close" aria-label={t('tm_files.close')} onclick={onclose}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
				</svg>
			</button>
		</header>
		<div class="body">
			<p class="muted">{t('tm_files.note')}</p>
			<div class="actions">
				<button type="button" onclick={() => void saveJff()}>{t('tm_files.download_jff')}</button>
				<button type="button" onclick={saveJson}>{t('tm_files.download_json')}</button>
			</div>
			{#if fileProblem}
				<p class="warning" role="status">{t(fileProblem.key, fileProblem.params)}</p>
			{/if}
			{#if notes.length > 0}
				<ul class="warning">
					{#each notes as note, i (i)}<li>{t(note.key, note.params)}</li>{/each}
				</ul>
			{/if}
			<p class="muted status" role="status">
				{saved === null ? '' : t('tm_files.saved', { name: saved })}
			</p>
		</div>
	</div>
</dialog>

<style>
	dialog.tm-file {
		width: min(30rem, calc(100% - 2 * var(--space-4)));
		max-height: min(40rem, calc(100dvh - 2 * var(--space-4)));
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		color: var(--color-ink);
		box-shadow: var(--shadow-popover);
		overflow: hidden;
	}
	dialog.tm-file::backdrop {
		background: color-mix(in srgb, var(--color-ink) 40%, transparent);
	}
	.sheet {
		display: flex;
		flex-direction: column;
		max-height: inherit;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--color-border);
	}
	h2 {
		margin: 0;
		font-size: var(--text-xl);
	}
	.close {
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--target-min);
		height: var(--target-min);
		border: 0;
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-ink);
		cursor: pointer;
	}
	.close svg {
		stroke: currentColor;
		stroke-width: 2;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		overflow-y: auto;
	}
	p,
	ul {
		margin: 0;
	}
	ul {
		padding-left: var(--space-5);
	}
	.muted {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.status:empty {
		display: none;
	}
	.warning {
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	.actions {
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
		cursor: pointer;
	}
	button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	@media (max-width: 39.99rem) {
		dialog.tm-file {
			width: 100%;
			max-width: none;
			max-height: 85dvh;
			margin: auto 0 0;
			border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
			padding-bottom: env(safe-area-inset-bottom);
		}
	}
</style>
