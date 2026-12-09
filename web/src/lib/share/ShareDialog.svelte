<script lang="ts">
	import { onMount } from 'svelte';
	import { engine } from '#lib/engine/client.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { id as idMessages } from '#lib/i18n/id.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { MachineDocument } from '#lib/editor/document.ts';
	import {
		DOWNLOAD_TYPE,
		JFF_EXTENSION,
		JSON_EXTENSION,
		download,
		fileName,
		jffFile,
		jsonFile,
		unusedSymbols
	} from './files.ts';
	import { diagramSvg, svgToPng } from './image.ts';
	import { LINK_CHAT_LIMIT, encodeLink, isLongForChat, shareUrl } from './link.ts';

	// "Bagikan": the machine as a link. A native <dialog> (as "Mesin saya"): the focus trap, Esc and the
	// return of the focus come with it; on a phone it is a sheet from the bottom. The link holds the whole
	// machine in its fragment, so nothing is sent to a server, and the dialog says that anyone with the
	// link can see the machine.
	let {
		doc,
		onclose,
		onexport
	}: {
		doc: MachineDocument;
		onclose: () => void;
		/** Opens "Ekspor ke kode" for the same machine (the page closes this dialog first). */
		onexport?: () => void;
	} = $props();

	let dialog: HTMLDialogElement;
	let field = $state<HTMLInputElement>();
	let url = $state('');
	let fragment = $state('');
	let copy = $state<'copied' | 'failed' | null>(null);
	// The files: what was given, or why a file could not be made. A message that has no words of its own is
	// shown as the calm "cannot".
	let saved = $state<string | null>(null);
	let fileProblem = $state<{ key: MessageKey; params: Record<string, string | number> } | null>(
		null
	);
	const unused = $derived(unusedSymbols(doc));
	const fallbackName = () => t('share.file_fallback');

	async function saveJff() {
		saved = null;
		const result = await jffFile(engine, doc);
		if (!result.ok) {
			const known = Object.hasOwn(idMessages, result.error.key);
			fileProblem = known
				? { key: result.error.key as MessageKey, params: result.error.params }
				: { key: 'share.export_failed', params: {} };
			return;
		}
		fileProblem = null;
		const name = fileName(doc.title, JFF_EXTENSION, fallbackName());
		download(name, result.value, DOWNLOAD_TYPE);
		saved = name;
	}

	/** Why a picture could not be made: a message with words of its own, or the calm "cannot". */
	function pictureProblem(error: {
		key: string;
		params: Record<string, string | number | boolean>;
	}) {
		const known = Object.hasOwn(idMessages, error.key);
		fileProblem = known
			? { key: error.key as MessageKey, params: error.params as Record<string, string | number> }
			: { key: 'image.failed', params: {} };
	}

	async function saveImage(kind: 'svg' | 'png') {
		saved = null;
		const drawn = diagramSvg(doc, t('diagram.start'));
		if (!drawn.ok) return pictureProblem(drawn.error);
		let data: string | Blob = drawn.value.svg;
		if (kind === 'png') {
			const png = await svgToPng(drawn.value);
			if (!png.ok) return pictureProblem(png.error);
			data = png.value;
		}
		fileProblem = null;
		const name = fileName(doc.title, `.${kind}`, fallbackName());
		download(name, data, kind === 'svg' ? 'image/svg+xml' : 'image/png');
		saved = name;
	}

	function saveJson() {
		fileProblem = null;
		const name = fileName(doc.title, JSON_EXTENSION, fallbackName());
		download(name, jsonFile(doc), DOWNLOAD_TYPE);
		saved = name;
	}

	// The share sheet of the system: on a phone, where the person is used to it.
	const canShare =
		typeof navigator !== 'undefined' &&
		typeof navigator.share === 'function' &&
		typeof matchMedia === 'function' &&
		matchMedia('(pointer: coarse)').matches;

	onMount(() => {
		dialog.showModal();
		void encodeLink(doc).then((link) => {
			fragment = link;
			url = shareUrl(location.origin, link);
		});
		return () => dialog?.open && dialog.close();
	});

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(url);
			copy = 'copied';
		} catch {
			// The link is in the field for the person to copy: it is selected.
			copy = 'failed';
			field?.focus();
			field?.select();
		}
	}

	async function shareLink() {
		try {
			await navigator.share({ url, title: doc.title || t('editor.untitled') });
		} catch {
			// A person who closes the sheet is not an error.
		}
	}

	/** A press on the dark part around the sheet closes it. */
	function onBackdrop(event: MouseEvent) {
		if (event.target === dialog) onclose();
	}
</script>

<dialog
	bind:this={dialog}
	class="share"
	aria-labelledby="share-title"
	{onclose}
	onclick={onBackdrop}
>
	<div class="sheet">
		<header>
			<h2 id="share-title">{t('share.title')}</h2>
			<button type="button" class="close" aria-label={t('share.close')} onclick={onclose}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
				</svg>
			</button>
		</header>
		<div class="body">
			<p>{t('share.note')}</p>
			<label class="field">
				<span class="muted">{t('share.link_label')}</span>
				<input
					type="text"
					readonly
					bind:this={field}
					value={url}
					aria-busy={url === ''}
					onfocus={(event) => event.currentTarget.select()}
				/>
			</label>
			{#if isLongForChat(fragment)}
				<p class="warning" role="status">
					{t('share.long', { count: url.length, limit: LINK_CHAT_LIMIT })}
				</p>
			{/if}
			<div class="actions">
				<button type="button" class="primary" disabled={url === ''} onclick={() => void copyLink()}>
					{t('share.copy')}
				</button>
				{#if canShare}
					<button type="button" disabled={url === ''} onclick={() => void shareLink()}>
						{t('share.sheet')}
					</button>
				{/if}
			</div>
			<p class="muted status" role="status">
				{copy === 'copied' ? t('share.copied') : copy === 'failed' ? t('share.copy_failed') : ''}
			</p>
			<p class="muted">{t('share.files_label')}</p>
			<div class="actions">
				<button type="button" onclick={() => void saveJff()}>{t('share.download_jff')}</button>
				<button type="button" onclick={saveJson}>{t('share.download_json')}</button>
			</div>
			{#if unused.length > 0}
				<p class="muted">{t('share.unused_symbols', { symbols: unused.join(', ') })}</p>
			{/if}
			<p class="muted">{t('share.images_label')}</p>
			<div class="actions">
				<button
					type="button"
					disabled={doc.states.length === 0}
					onclick={() => void saveImage('svg')}
				>
					{t('share.download_svg')}
				</button>
				<button
					type="button"
					disabled={doc.states.length === 0}
					onclick={() => void saveImage('png')}
				>
					{t('share.download_png')}
				</button>
			</div>
			{#if onexport}
				<p class="muted">{t('share.export_code_note')}</p>
				<div class="actions">
					<button type="button" onclick={onexport}>{t('share.export_code')}</button>
				</div>
			{/if}
			{#if fileProblem}
				<p class="warning" role="status">{t(fileProblem.key, fileProblem.params)}</p>
			{/if}
			<p class="muted status" role="status">
				{saved === null ? '' : t('share.saved', { name: saved })}
			</p>
		</div>
	</div>
</dialog>

<style>
	dialog.share {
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
	dialog.share::backdrop {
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
	p {
		margin: 0;
	}
	.muted {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.status:empty {
		display: none;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}
	input {
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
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
	button:disabled {
		cursor: default;
		opacity: 0.5;
	}
	.primary {
		border: 0;
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-weight: var(--weight-strong);
	}
	button:focus-visible,
	input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	@media (max-width: 39.99rem) {
		dialog.share {
			width: 100%;
			max-width: none;
			max-height: 85dvh;
			margin: auto 0 0;
			border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
			padding-bottom: env(safe-area-inset-bottom);
		}
	}
</style>
