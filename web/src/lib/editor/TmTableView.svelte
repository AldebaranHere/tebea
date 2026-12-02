<script lang="ts">
	import TmAlphabetBlock from './TmAlphabetBlock.svelte';
	import TmStatesBlock from './TmStatesBlock.svelte';
	import type { TmTableProps } from './tm-table-props.ts';
	import TmTransitionsBlock from './TmTransitionsBlock.svelte';

	// The Tabel tab of the Turing editor: the accessible alternative to the diagram, so it can do
	// everything the canvas can. Every edit is a command of the document (design/screens/tm-editor.md C).
	let { doc, marked, onapply }: TmTableProps = $props();
</script>

<div class="tm-table">
	<TmAlphabetBlock {doc} {onapply} />
	<TmStatesBlock {doc} {onapply} />
	<TmTransitionsBlock {doc} {marked} {onapply} />
</div>

<style>
	.tm-table {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}
</style>
