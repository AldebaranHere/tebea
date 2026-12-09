<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { engine } from '#lib/engine/client.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { MachineDocument } from '#lib/editor/document.ts';
	import { download } from '#lib/share/files.ts';
	import { encodeLink, shareUrl } from '#lib/share/link.ts';
	import { LANGUAGES, generate, usageSnippet } from './codegen.ts';
	import type { CodeLines, CodeWord, Language } from './codegen.ts';
	import { highlight } from './highlight.ts';
	import { ignoreMissing, missingCount, runModel, samplesOf, symbolsOf } from './model.ts';
	import { prepareMachine, prepareRegex } from './prepare.ts';
	import type { Prepared, PreparedRegex } from './prepare.ts';
	import {
		parseRegex,
		patternRegExp,
		regexAlphabetRefusal,
		regexFile,
		tidy,
		toPattern
	} from './regex.ts';
	import type { RegexWord } from './regex.ts';

	// "Ekspor ke kode": the machine as a small file of code with no dependency, in four languages, as a
	// state machine (transition + accepts) or as a regex. A native <dialog> like "Bagikan": the focus
	// trap, Esc and the return of the focus come with it; on a phone it is a sheet from the bottom.
	// The engine makes the DFSM (and the regex); the generators are plain functions of it, so the code
	// changes at once when a language or an option changes. "Uji kode" runs the same table as the code.
	let { doc, onclose }: { doc: MachineDocument; onclose: () => void } = $props();

	type Form = 'machine' | 'regex';
	const FORMS: readonly Form[] = ['machine', 'regex'];
	const STORE_KEY = 'tebea.export';
	/** A link longer than this would make the first comment of the file a wall of text. */
	const LINK_COMMENT_LIMIT = 2048;
	/** Past this many lines the code is shown without colors, so that a big machine stays fast. */
	const COLOR_LINES = 2500;

	let dialog: HTMLDialogElement;
	let form = $state<Form>('machine');
	let language = $state<Language>('ts');
	let minimize = $state(false);
	let withLink = $state(true);
	let withChecks = $state(true);
	let link = $state<string | null>(null);
	let linkTooLong = $state(false);
	let input = $state('');
	let ignoreEvents = $state(false);
	/** The step of "Uji kode" that is shown; past the end means the last one. */
	let step = $state(Number.MAX_SAFE_INTEGER);
	/** Set when the student steps, so that the code scrolls to the lit line (not when the dialog opens). */
	let follow = $state(false);
	let scroller = $state<HTMLDivElement>();
	let copy = $state<'copied' | 'failed' | null>(null);
	let saved = $state<string | null>(null);
	let attempt = $state(0);

	let prepared = $state.raw<Prepared | null>(null);
	let preparedRegex = $state.raw<PreparedRegex | null>(null);
	let machineFailed = $state(false);
	let regexFailed = $state(false);

	const codeWord = (word: CodeWord | RegexWord, params?: Record<string, string | number>) =>
		t(`export.code.${word}` as MessageKey, params);

	// ---- the engine: the DFSM, then the regex when that form is shown ----

	$effect(() => {
		const wanted = { minimize, attempt };
		void wanted;
		let stale = false;
		prepared = null;
		machineFailed = false;
		prepareMachine(engine, doc, { minimize, deadName: t('convert.dead_name') })
			.then((result) => {
				if (!stale) prepared = result;
			})
			.catch(() => {
				if (!stale) machineFailed = true;
			});
		return () => {
			stale = true;
		};
	});

	const regexBlocked = $derived(regexAlphabetRefusal(doc.alphabet));

	$effect(() => {
		const source = prepared;
		preparedRegex = null;
		regexFailed = false;
		if (form !== 'regex' || !source?.ok || regexBlocked) return;
		let stale = false;
		prepareRegex(engine, source.doc)
			.then((result) => {
				if (!stale) preparedRegex = result;
			})
			.catch(() => {
				if (!stale) regexFailed = true;
			});
		return () => {
			stale = true;
		};
	});

	// ---- what is shown ----

	// Ignoring events is about the code of the machine; the regex keeps the language of the diagram.
	const model = $derived(
		prepared?.ok
			? ignoreEvents && form === 'machine'
				? ignoreMissing(prepared.model)
				: prepared.model
			: null
	);
	const pattern = $derived.by(() => {
		if (!preparedRegex?.ok) return undefined;
		const tree = parseRegex(preparedRegex.formal);
		return tree === null ? undefined : toPattern(tidy(tree));
	});
	const regexp = $derived(pattern === undefined ? null : patternRegExp(pattern));

	const refusal = $derived.by((): MessageKey | null => {
		if (machineFailed || (form === 'regex' && regexFailed)) return 'export.failed';
		if (prepared && !prepared.ok) return prepared.key;
		if (form === 'regex' && regexBlocked) return regexBlocked;
		if (form === 'regex' && preparedRegex && !preparedRegex.ok) return preparedRegex.key;
		return null;
	});

	const file = $derived.by((): { name: string; code: string; lines?: CodeLines } | null => {
		if (!model) return null;
		const shownLink = withLink ? link : null;
		if (form === 'machine') {
			return generate(model, language, codeWord, { link: shownLink, checks: withChecks });
		}
		if (!preparedRegex?.ok || pattern === undefined) return null;
		return regexFile(
			language,
			{ title: model.title, formal: preparedRegex.formal, pattern, link: shownLink },
			codeWord
		);
	});

	const busy = $derived(file === null && refusal === null);
	const lines = $derived(file ? file.code.replace(/\n$/u, '').split('\n') : []);
	const colored = $derived(
		file && lines.length <= COLOR_LINES ? highlight(file.code.replace(/\n$/u, ''), language) : null
	);

	const samples = $derived.by(() => {
		if (!model) return [];
		const { accepted, rejected } = samplesOf(model, 2);
		return [...accepted.slice(0, 2), ...rejected.slice(0, 1)].map((list) => ({
			word: list.join(''),
			list: model.charSymbols ? undefined : list,
			accepted: accepted.includes(list)
		}));
	});
	const usage = $derived(
		file && model
			? usageSnippet(
					language,
					file,
					form === 'regex' ? samples.map(({ word, accepted }) => ({ word, accepted })) : samples,
					form === 'regex' ? 'matches' : 'accepts'
				)
			: ''
	);

	const run = $derived(model ? runModel(model, input) : null);
	const regexVerdict = $derived(
		form === 'regex' && run && model?.charSymbols
			? pattern === null
				? false
				: (regexp?.test(input) ?? null)
			: null
	);

	/** What the side says about the machine: plain sentences, the one about backtracking as a warning. */
	const notes = $derived.by((): { key: MessageKey; params?: Record<string, number> }[] => {
		if (!prepared?.ok) return [];
		const list: { key: MessageKey; params?: Record<string, number> }[] = [];
		if (prepared.stages.includes('determinize')) list.push({ key: 'export.note_determinized' });
		const after = prepared.model.states.length;
		if (prepared.stages.includes('minimize') && after < doc.states.length) {
			list.push({ key: 'export.note_minimized', params: { before: doc.states.length, after } });
		}
		if (form === 'machine' && model && model.ignored > 0) {
			list.push({ key: 'export.note_ignored', params: { count: model.ignored } });
		} else if (form === 'machine' && model && !model.complete) {
			list.push({ key: 'export.note_partial', params: { count: missingCount(model) } });
		}
		if (form === 'regex' && language === 'rust') list.push({ key: 'export.note_regex_rust' });
		if (linkTooLong && withLink) list.push({ key: 'export.note_link_long' });
		return list;
	});
	const backtracking = $derived(form === 'regex' && language !== 'rust' && prepared?.ok === true);

	// ---- a run, step by step, with the line of the code that does each step ----

	interface Step {
		/** The line of the code (from 1). */
		line: number;
		key: MessageKey;
		params: Record<string, string>;
		/** The place in the path of states. */
		at: number;
	}
	const steps = $derived.by((): Step[] => {
		const map = file?.lines;
		if (form !== 'machine' || !map || !model || !run) return [];
		const name = (i: number) => model.states[i]?.name ?? '';
		const symbols = symbolsOf(model, input);
		const path = run.path;
		const list: Step[] = [
			{ line: map.start, key: 'export.step_start', params: { state: name(path[0]!) }, at: 0 }
		];
		for (let k = 0; k + 1 < path.length; k++) {
			const j = model.alphabet.indexOf(symbols[k]!);
			list.push({
				line: map.pairs[path[k]!]![j]!,
				key: 'export.step_read',
				params: { from: name(path[k]!), symbol: symbols[k]!, to: name(path[k + 1]!) },
				at: k + 1
			});
		}
		const end = path.length - 1;
		const last = path[end]!;
		if (run.stop?.kind === 'unknown_symbol') {
			list.push({
				line: map.unknown,
				key: 'export.try_unknown',
				params: { symbol: run.stop.symbol },
				at: end
			});
		} else if (run.stop?.kind === 'missing') {
			list.push({
				line: map.pairs[last]![model.alphabet.indexOf(run.stop.symbol)]!,
				key: 'export.try_missing',
				params: { state: name(last), symbol: run.stop.symbol },
				at: end
			});
		} else {
			list.push({
				line: map.accept,
				key: run.accepted ? 'export.step_end_yes' : 'export.step_end_no',
				params: { state: name(last) },
				at: end
			});
		}
		return list;
	});
	const position = $derived(Math.min(step, steps.length - 1));
	const current = $derived(steps[position] ?? null);

	// A new input shows its whole run; the student steps back from there.
	$effect(() => {
		void input;
		step = Number.MAX_SAFE_INTEGER;
	});
	$effect(() => {
		const line = current?.line;
		if (!follow || line === undefined) return;
		void tick().then(() => {
			// Scroll the code only, never the page: the lit line goes a third of the way down.
			const row = scroller?.querySelector('.row.hot');
			if (!scroller || !row) return;
			const r = row.getBoundingClientRect();
			const box = scroller.getBoundingClientRect();
			if (r.top < box.top || r.bottom > box.bottom) {
				scroller.scrollTop += r.top - box.top - box.height / 3;
			}
		});
	});
	function go(to: number) {
		follow = true;
		step = Math.max(0, Math.min(to, steps.length - 1));
	}

	// The first time there is a machine, the try-out starts with a string it accepts: one click to step.
	let prefilled = false;
	$effect(() => {
		if (prefilled || !model) return;
		prefilled = true;
		const word = samplesOf(model, 1).accepted[0];
		if (word && input === '') input = word.join(model.charSymbols ? '' : ' ');
	});

	// ---- the link back, and the choices of last time ----

	onMount(() => {
		dialog.showModal();
		try {
			const kept = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, unknown>;
			if (LANGUAGES.includes(kept.language as Language)) language = kept.language as Language;
			if (kept.form === 'machine' || kept.form === 'regex') form = kept.form;
			if (typeof kept.checks === 'boolean') withChecks = kept.checks;
			if (typeof kept.link === 'boolean') withLink = kept.link;
		} catch {
			// Blocked site data: the defaults are fine.
		}
		void encodeLink(doc).then((fragment) => {
			const url = shareUrl(location.origin, fragment);
			linkTooLong = url.length > LINK_COMMENT_LIMIT;
			link = linkTooLong ? null : url;
		});
		return () => dialog?.open && dialog.close();
	});

	$effect(() => {
		const choice = { language, form, checks: withChecks, link: withLink };
		try {
			localStorage.setItem(STORE_KEY, JSON.stringify(choice));
		} catch {
			// Not remembered: nothing is lost.
		}
	});

	// ---- the actions ----

	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	async function copyCode() {
		if (!file) return;
		clearTimeout(copyTimer);
		try {
			await navigator.clipboard.writeText(file.code);
			copy = 'copied';
			copyTimer = setTimeout(() => (copy = null), 2200);
		} catch {
			copy = 'failed';
		}
	}

	function saveFile() {
		if (!file) return;
		download(file.name, file.code, 'text/plain');
		saved = file.name;
	}

	/** A press on the dark part around the sheet closes it. */
	function onBackdrop(event: MouseEvent) {
		if (event.target === dialog) onclose();
	}

	const languageName = (l: Language) => t(`export.lang_${l}` as MessageKey);
	const stateName = (i: number) => model?.states[i]?.name ?? '';
</script>

<dialog
	bind:this={dialog}
	class="export"
	aria-labelledby="export-title"
	{onclose}
	onclick={onBackdrop}
>
	<div class="sheet">
		<header>
			<h2 id="export-title">{t('export.title')}</h2>
			<button type="button" class="close" aria-label={t('export.close')} onclick={onclose}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
				</svg>
			</button>
		</header>

		<div class="controls">
			<fieldset class="tabs">
				<legend class="visually-hidden">{t('export.language_label')}</legend>
				{#each LANGUAGES as value (value)}
					<label class:on={language === value}>
						<input type="radio" name="export-language" {value} bind:group={language} />
						{languageName(value)}
					</label>
				{/each}
			</fieldset>
			<fieldset class="segmented">
				<legend class="visually-hidden">{t('export.form_label')}</legend>
				{#each FORMS as value (value)}
					<label class:on={form === value}>
						<input type="radio" name="export-form" {value} bind:group={form} />
						{t(value === 'machine' ? 'export.form_machine' : 'export.form_regex')}
					</label>
				{/each}
			</fieldset>
		</div>

		<div class="main">
			<section class="code" aria-busy={busy}>
				<div class="bar">
					<span class="file-name">{file?.name ?? ''}</span>
					<span class="bar-actions">
						<button type="button" disabled={!file} onclick={() => void copyCode()}>
							{t(copy === 'copied' ? 'export.copied' : 'export.copy')}
						</button>
						<button type="button" disabled={!file} onclick={saveFile}>
							{t('export.download')}
						</button>
					</span>
				</div>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					bind:this={scroller}
					class="scroll"
					role="region"
					tabindex="0"
					aria-label={file
						? t('export.code_label', { language: languageName(language), lines: lines.length })
						: t('export.working')}
				>
					{#if refusal}
						<div class="refusal">
							<p>{t(refusal)}</p>
							{#if refusal === 'export.failed'}
								<button type="button" onclick={() => attempt++}>{t('export.retry')}</button>
							{/if}
						</div>
					{:else if file}
						<pre><code
								>{#each lines as text, i (i)}<span class="row" class:hot={current?.line === i + 1}
										><span class="ln" aria-hidden="true">{i + 1}</span><span class="tx"
											>{#if colored}{#each colored[i] ?? [] as token, k (k)}<span
														class="tk-{token.kind}">{token.text}</span
													>{/each}{:else}{text}{/if}</span
										></span
									>{/each}</code
							></pre>
					{:else}
						<p class="working" role="status">{t('export.working')}</p>
					{/if}
				</div>
			</section>

			<aside class="side">
				{#if model}
					<p class="muted">
						{t('export.summary', { states: model.states.length, symbols: model.alphabet.length })}
					</p>
				{/if}
				{#each notes as note (note.key)}
					<p>{t(note.key, note.params)}</p>
				{/each}
				{#if backtracking}
					<p class="warning">{t('export.note_regex_engine')}</p>
				{/if}
				{#if form === 'regex' && preparedRegex?.ok}
					<p>
						<span class="muted">{t('export.formal_label')}</span>
						<code class="math">{preparedRegex.formal}</code>
					</p>
				{/if}

				<fieldset class="options">
					<legend class="visually-hidden">{t('export.options_label')}</legend>
					<label>
						<input type="checkbox" bind:checked={minimize} />
						<span>
							{t('export.option_minimize')}
							<span class="muted">{t('export.option_minimize_hint')}</span>
						</span>
					</label>
					<label>
						<input type="checkbox" bind:checked={withLink} disabled={linkTooLong} />
						<span>
							{t('export.option_link')}
							<span class="muted">{t('export.option_link_hint')}</span>
						</span>
					</label>
					{#if form === 'machine' && prepared?.ok && !prepared.model.complete}
						<label>
							<input type="checkbox" bind:checked={ignoreEvents} />
							<span>
								{t('export.option_ignore')}
								<span class="muted">{t('export.option_ignore_hint')}</span>
							</span>
						</label>
					{/if}
					{#if form === 'machine' && language !== 'ts'}
						<label>
							<input type="checkbox" bind:checked={withChecks} />
							<span>
								{t('export.option_checks')}
								<span class="muted">{t('export.option_checks_hint')}</span>
							</span>
						</label>
					{/if}
				</fieldset>

				{#if model}
					<section aria-labelledby="export-try">
						<h3 id="export-try">{t('export.try_title')}</h3>
						<div class="try">
							<input
								type="text"
								bind:value={input}
								oninput={() => (follow = true)}
								aria-label={t('export.try_label')}
								aria-describedby="export-try-hint"
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
							/>
							{#if run}
								<span class="verdict" class:yes={run.accepted}>
									{t(run.accepted ? 'export.try_accepted' : 'export.try_rejected')}
								</span>
							{/if}
						</div>
						<p id="export-try-hint" class="muted small">
							{t(model.charSymbols ? 'export.try_hint_chars' : 'export.try_hint_tokens')}
						</p>
						{#if run}
							<p class="path" aria-label={t('export.try_path')}>
								{#each run.path as state, i (i)}{#if i > 0}<span class="arrow" aria-hidden="true"
											>→</span
										>{/if}<span class:now={current?.at === i}>{stateName(state)}</span>{/each}
							</p>
							{#if steps.length > 1}
								<div class="stepper">
									<button
										type="button"
										aria-label={t('export.step_first')}
										disabled={position === 0}
										onclick={() => go(0)}
									>
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"
											><path
												d="M7 6v12M17 6l-7 6 7 6"
												stroke-linecap="round"
												stroke-linejoin="round"
											/></svg
										>
									</button>
									<button
										type="button"
										aria-label={t('export.step_back')}
										disabled={position === 0}
										onclick={() => go(position - 1)}
									>
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"
											><path
												d="M15 6l-6 6 6 6"
												stroke-linecap="round"
												stroke-linejoin="round"
											/></svg
										>
									</button>
									<span class="step-count">
										{t('export.step_of', { n: position + 1, total: steps.length })}
									</span>
									<button
										type="button"
										aria-label={t('export.step_next')}
										disabled={position === steps.length - 1}
										onclick={() => go(position + 1)}
									>
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"
											><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg
										>
									</button>
									<button
										type="button"
										aria-label={t('export.step_last')}
										disabled={position === steps.length - 1}
										onclick={() => go(steps.length - 1)}
									>
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"
											><path
												d="M17 6v12M7 6l7 6-7 6"
												stroke-linecap="round"
												stroke-linejoin="round"
											/></svg
										>
									</button>
								</div>
							{/if}
							<p class="step-text" role="status">
								{#if current}
									{t(current.key, current.params)}
								{:else if run.stop?.kind === 'unknown_symbol'}
									{t('export.try_unknown', { symbol: run.stop.symbol })}
								{:else if regexVerdict !== null}
									{t(regexVerdict === run.accepted ? 'export.try_agree' : 'export.try_disagree')}
								{/if}
							</p>
						{/if}
					</section>
				{/if}

				{#if usage}
					<section aria-labelledby="export-usage">
						<h3 id="export-usage">{t('export.usage_title')}</h3>
						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<!-- It scrolls sideways: a keyboard reaches it to scroll it (WCAG 2.1.1). -->
						<pre class="usage" tabindex="0" aria-labelledby="export-usage">{usage}</pre>
					</section>
				{/if}
			</aside>
		</div>
		<p class="visually-hidden" role="status">
			{copy === 'copied'
				? t('export.copy_done')
				: copy === 'failed'
					? t('export.copy_failed')
					: saved
						? t('export.saved', { name: saved })
						: ''}
		</p>
	</div>
</dialog>

<style>
	dialog.export {
		width: min(68rem, calc(100% - 2 * var(--space-4)));
		height: min(44rem, calc(100dvh - 2 * var(--space-4)));
		max-height: none;
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		color: var(--color-ink);
		box-shadow: var(--shadow-popover);
		overflow: hidden;
	}
	dialog.export::backdrop {
		background: color-mix(in srgb, var(--color-ink) 40%, transparent);
	}
	.sheet {
		display: grid;
		grid-template-rows: auto auto minmax(0, 1fr);
		height: 100%;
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
	h3 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-base);
		font-weight: var(--weight-strong);
	}
	p {
		margin: 0;
	}
	.muted {
		color: var(--color-muted);
	}
	.small {
		font-size: var(--text-xs);
	}
	.close {
		display: grid;
		place-items: center;
		width: var(--target-min);
		height: var(--target-min);
		padding: 0;
		border: 0;
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-ink);
		cursor: pointer;
	}
	.close:hover {
		background: var(--color-neutral-tint);
	}
	.close svg {
		stroke: currentColor;
		stroke-width: 2;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	input[type='radio'] {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	/* The languages are tabs over the code; the form is a small switch beside them. */
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		padding: 0 var(--space-4);
		border-bottom: 1px solid var(--color-border);
	}
	.tabs {
		display: flex;
	}
	.tabs label {
		position: relative;
		display: flex;
		align-items: center;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border-bottom: 2px solid transparent;
		color: var(--color-muted);
		cursor: pointer;
	}
	.tabs label:hover {
		color: var(--color-ink);
	}
	.tabs label.on {
		border-bottom-color: var(--color-ink);
		color: var(--color-ink);
		font-weight: var(--weight-strong);
	}
	.segmented {
		display: flex;
		padding: 2px;
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
	}
	.segmented label {
		position: relative;
		display: flex;
		align-items: center;
		min-height: calc(var(--target-min) - 6px);
		padding: 0 var(--space-3);
		border-radius: var(--radius-md);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.segmented label.on {
		background: var(--color-ink);
		color: var(--color-on-ink);
	}
	.tabs label:has(input:focus-visible),
	.segmented label:has(input:focus-visible) {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(-1 * var(--focus-ring-width));
	}

	.main {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 19rem;
		min-height: 0;
	}

	/* The code: a dark panel, so that it reads as code. */
	.code {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-height: 0;
		background: var(--color-code);
		color: var(--color-code-ink);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: 0 var(--space-1) 0 var(--space-4);
		border-bottom: 1px solid var(--color-code-line);
		background: var(--color-code-raised);
	}
	.file-name {
		overflow: hidden;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bar-actions {
		display: flex;
		flex-shrink: 0;
	}
	.bar button {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-code-ink);
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.bar button:hover:not(:disabled) {
		background: var(--color-code-hover);
	}
	.bar button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.scroll {
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
	}
	.scroll:focus-visible,
	.bar button:focus-visible {
		outline: var(--focus-ring-width) solid var(--color-code-type);
		outline-offset: calc(-1 * var(--focus-ring-width));
	}
	pre {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		line-height: 1.6;
		tab-size: 4;
		/* `===` stays three characters: a ligature would hide what is typed. */
		font-variant-ligatures: none;
	}
	.code pre {
		padding: var(--space-3) var(--space-4) var(--space-3) 0;
	}
	code {
		display: block;
		min-width: max-content;
		font: inherit;
	}
	.row {
		display: flex;
	}
	/* The line of the step that "Uji kode" shows. */
	.row.hot,
	.row.hot .ln {
		background: var(--color-code-raised);
	}
	.row.hot .ln {
		box-shadow: inset 3px 0 0 var(--color-code-keyword);
		color: var(--color-code-ink);
	}
	.ln {
		position: sticky;
		left: 0;
		flex-shrink: 0;
		width: 3rem;
		padding-right: var(--space-3);
		background: var(--color-code);
		color: var(--color-code-muted);
		text-align: right;
		user-select: none;
	}
	.tx {
		white-space: pre;
	}
	.tk-comment {
		color: var(--color-code-muted);
	}
	.tk-string {
		color: var(--color-code-string);
	}
	.tk-number {
		color: var(--color-code-number);
	}
	.tk-keyword {
		color: var(--color-code-keyword);
	}
	.tk-type {
		color: var(--color-code-type);
	}
	.tk-function {
		color: var(--color-code-function);
	}
	.working,
	.refusal {
		padding: var(--space-4);
		color: var(--color-code-muted);
		font-size: var(--text-sm);
	}
	.refusal {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-3);
		max-width: 34rem;
		color: var(--color-code-ink);
		line-height: var(--leading-relaxed);
	}
	.refusal button {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-code-muted);
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-code-ink);
		font: inherit;
		cursor: pointer;
	}

	/* The side: what the code is, the options, and a place to try it. */
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-height: 0;
		padding: var(--space-4);
		overflow-y: auto;
		border-left: 1px solid var(--color-border);
		font-size: var(--text-sm);
		line-height: var(--leading-normal);
	}
	.warning {
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
	}
	.math {
		display: block;
		margin-top: var(--space-1);
		font-family: var(--font-math);
		font-size: var(--text-md);
		overflow-wrap: anywhere;
	}
	.options {
		display: flex;
		flex-direction: column;
	}
	.options label {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		min-height: var(--target-min);
		padding: var(--space-2) 0;
		cursor: pointer;
	}
	.options input {
		width: 1.125rem;
		height: 1.125rem;
		margin: 1px 0 0;
		accent-color: var(--color-accent);
		flex-shrink: 0;
	}
	.options label > span {
		display: flex;
		flex-direction: column;
	}
	.options .muted {
		font-size: var(--text-xs);
	}
	.options label:has(input:disabled) {
		opacity: 0.5;
	}
	.try {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.try input {
		flex: 1;
		min-width: 0;
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-size: var(--text-md);
	}
	.verdict {
		flex-shrink: 0;
		color: var(--color-muted);
		font-weight: var(--weight-strong);
	}
	.verdict.yes {
		color: var(--color-success);
	}
	.try + p {
		margin-top: var(--space-1);
	}
	.path {
		margin-top: var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}
	.path .arrow {
		margin: 0 var(--space-1);
		color: var(--color-muted);
	}
	.path .now {
		padding: 0 2px;
		border-radius: var(--radius-sm);
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	.stepper {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin-top: var(--space-2);
	}
	.stepper button {
		display: grid;
		place-items: center;
		width: var(--target-min);
		height: var(--target-min);
		padding: 0;
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		cursor: pointer;
	}
	.stepper button:hover:not(:disabled) {
		background: var(--color-neutral-tint);
	}
	.stepper button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.stepper button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.stepper svg {
		stroke: currentColor;
		stroke-width: 2;
	}
	.step-count {
		flex: 1;
		white-space: nowrap;
		color: var(--color-muted);
		font-size: var(--text-xs);
		text-align: center;
	}
	.step-text {
		margin-top: var(--space-2);
	}
	.step-text:empty {
		display: none;
	}
	.usage {
		padding: var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		background: var(--color-ground);
		font-size: var(--text-xs);
		overflow-x: auto;
	}
	.options input:focus-visible,
	.usage:focus-visible,
	.try input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		border: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Not wide: the side goes under the code. */
	@media (max-width: 63.99rem) {
		.main {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: minmax(16rem, 1fr) auto;
			overflow-y: auto;
		}
		.side {
			overflow: visible;
			border-left: 0;
		}
	}
	/* A phone: a sheet from the bottom, as "Bagikan". */
	@media (max-width: 39.99rem) {
		dialog.export {
			width: 100%;
			max-width: none;
			height: 92dvh;
			margin: auto 0 0;
			border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
			padding-bottom: env(safe-area-inset-bottom);
		}
		.controls {
			padding: 0 var(--space-2) var(--space-2);
		}
		.tabs {
			width: 100%;
			justify-content: space-between;
		}
		.main {
			grid-template-rows: minmax(14rem, 50dvh) auto;
		}
	}
</style>
