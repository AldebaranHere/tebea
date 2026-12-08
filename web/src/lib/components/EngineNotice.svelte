<script lang="ts">
	import type { EngineProblem } from '#lib/engine/problem.ts';
	import { t } from '#lib/i18n/index.svelte.ts';

	// A calm notice for a failed call to the engine (see engineProblem), with a way to try again.
	let { problem, onretry }: { problem: EngineProblem; onretry: () => void } = $props();
</script>

<div class="notice engine-notice" role="status">
	<p class="title">{t(problem.title, problem.params)}</p>
	<p>{t(problem.body, problem.params)}</p>
	<button type="button" onclick={onretry}>{t('engine.retry')}</button>
</div>
