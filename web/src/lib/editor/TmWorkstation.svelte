<script lang="ts">
	import '#lib/i18n/tm-messages.ts'; // Lazy Turing messages: travel only with this chunk.
	import { onDestroy, onMount } from 'svelte';
	import { createAutosave } from '#lib/storage/autosave.ts';
	import type { TmAutosave } from '#lib/storage/autosave.ts';
	import { library } from '#lib/storage/library.svelte.ts';
	import { createMemoryStore } from '#lib/storage/memory.ts';
	import { openLatestTm, tmDocumentCodec } from '#lib/storage/tm-work.ts';
	import type { OpenedTm } from '#lib/storage/tm-work.ts';
	import TmEditor from './TmEditor.svelte';

	let opened = $state<OpenedTm | null>(null);
	let autosave = $state<TmAutosave | null>(null);
	let persistent = $state(true);
	let active = true;
	let started = false;

	$effect(() => {
		if (!active || !library.ready || !library.store || started) return;
		started = true;
		let store = library.store;
		let isPersistent = library.persistent;
		persistent = isPersistent;
		void (async () => {
			let result: OpenedTm;
			try {
				result = await openLatestTm(store, () => Date.now());
			} catch {
				store = createMemoryStore();
				isPersistent = false;
				result = await openLatestTm(store, () => Date.now());
			}
			if (!active) return;
			persistent = isPersistent;
			opened = result;
			autosave = createAutosave({
				store,
				base: result.record,
				codec: tmDocumentCodec
			});
		})();
	});

	onMount(() => {
		active = true;
		return () => {
			active = false;
		};
	});

	onDestroy(() => {
		active = false;
		void autosave?.flush();
		autosave?.dispose();
	});
</script>

{#if opened && autosave}
	<TmEditor doc={opened.doc} {autosave} {persistent} />
{:else}
	<div class="frame" aria-busy="true"></div>
{/if}

<style>
	.frame {
		flex: 1;
		min-height: 0;
		background: var(--color-ground);
	}
</style>
