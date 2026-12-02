<script lang="ts">
	import '#lib/i18n/tm-messages.ts'; // Lazy Turing messages: travel only with this chunk.
	import { onDestroy, onMount } from 'svelte';
	import { createAutosave } from '#lib/storage/autosave.ts';
	import type { TmAutosave } from '#lib/storage/autosave.ts';
	import { library } from '#lib/storage/library.svelte.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { createMemoryStore } from '#lib/storage/memory.ts';
	import type { MachineStore } from '#lib/storage/store.ts';
	import { openLatestTm, placeTmExample, tmDocumentCodec } from '#lib/storage/tm-work.ts';
	import type { OpenedTm } from '#lib/storage/tm-work.ts';
	import type { FirstRunRow } from './FirstRun.svelte';
	import TmEditor from './TmEditor.svelte';
	import { aToBSample, sameEndsSample, successorSample } from './tm-samples.ts';

	const EXAMPLES = [
		{
			id: 'a-to-b',
			sample: aToBSample,
			title: 'tm_first.function_title',
			description: 'tm_first.function_description',
			chip: 'tm_first.chip_function'
		},
		{
			id: 'same-ends',
			sample: sameEndsSample,
			title: 'tm_first.ends_title',
			description: 'tm_first.ends_description',
			chip: 'tm_first.chip_recognizer'
		},
		{
			id: 'successor',
			sample: successorSample,
			title: 'tm_first.successor_title',
			description: 'tm_first.successor_description',
			chip: 'tm_first.chip_function'
		}
	] as const;

	const examples = $derived(
		EXAMPLES.map((example): FirstRunRow => ({
			id: example.id,
			title: t(example.title),
			description: t(example.description),
			chip: t(example.chip)
		}))
	);

	let opened = $state<OpenedTm | null>(null);
	let autosave = $state<TmAutosave | null>(null);
	let persistent = $state(true);
	let machineStore: MachineStore | null = null;
	/** The last example could not be written: the card says so and the editor stays. */
	let failed = $state(false);
	/** An example put into the empty record keeps its id: the editor is made again when this changes. */
	let editorKey = $state(0);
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
			machineStore = store;
			opened = result;
			autosave = createAutosave({
				store,
				base: result.record,
				codec: tmDocumentCodec
			});
		})();
	});

	/** Takes a record that is on the device as the open one, with an autosave of its own. */
	function show(store: MachineStore, next: OpenedTm) {
		autosave?.dispose();
		opened = next;
		autosave = createAutosave({ store, base: next.record, codec: tmDocumentCodec });
		editorKey++;
	}

	/** Copies a sample into the record of the empty machine, or into a new one. */
	async function openExample(id: string) {
		const example = EXAMPLES.find((item) => item.id === id);
		const store = machineStore;
		if (!example || !store) return;
		failed = false;
		try {
			await autosave?.flush();
			const placed = await placeTmExample(store, opened?.record.id, example.sample());
			show(store, { record: placed.record, doc: placed.doc, skipped: [] });
			await library.refresh();
		} catch {
			failed = true;
		}
	}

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
	{#key editorKey}
		<TmEditor
			doc={opened.doc}
			{autosave}
			{persistent}
			firstRun={{ examples, failed, onexample: (id) => void openExample(id) }}
		/>
	{/key}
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
