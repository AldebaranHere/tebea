<script lang="ts">
	import { tick } from 'svelte';
	import type { EditorCore } from './interaction/editor.ts';
	import type { LabelSlot } from './EditorCanvas.svelte';
	import type { TmCommand } from './tm-commands.ts';
	import type { TmDocument } from './tm-document.ts';
	import TmLabelForm from './TmLabelForm.svelte';

	let {
		editor,
		doc,
		labeling,
		slotData
	}: {
		editor: EditorCore<TmDocument, TmCommand>;
		doc: TmDocument;
		labeling: { from: number; to: number };
		slotData: LabelSlot;
	} = $props();

	const WIDTH = 320;
	let box: HTMLDivElement;

	let targetX = $derived(Math.max(4, slotData.x - WIDTH / 2));
	let targetY = $derived(Math.max(4, slotData.y - 44));
	let clampedX = $state<number | null>(null);
	let clampedY = $state<number | null>(null);
	let posX = $derived(clampedX ?? targetX);
	let posY = $derived(clampedY ?? targetY);

	$effect(() => {
		void targetX;
		void targetY;
		void slotData.x;
		void slotData.y;

		void tick().then(() => {
			if (!box || !box.parentElement) {
				clampedX = null;
				clampedY = null;
				return;
			}
			const parentRect = box.parentElement.getBoundingClientRect();
			const boxRect = box.getBoundingClientRect();

			if (targetX + boxRect.width > parentRect.width - 4) {
				clampedX = Math.max(4, parentRect.width - boxRect.width - 4);
			} else {
				clampedX = null;
			}

			if (targetY + boxRect.height > parentRect.height - 4) {
				clampedY = Math.max(4, parentRect.height - boxRect.height - 4);
			} else {
				clampedY = null;
			}
		});
	});
</script>

<div class="popover tm-label-popover" bind:this={box} style:left="{posX}px" style:top="{posY}px">
	<TmLabelForm {editor} {doc} {labeling} />
</div>

<style>
	.popover {
		position: absolute;
		z-index: 10;
		max-width: calc(100% - 8px);
	}
</style>
