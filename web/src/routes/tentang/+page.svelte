<script lang="ts">
	import { onMount } from 'svelte';
	import EngineNotice from '#lib/components/EngineNotice.svelte';
	import { engineVersion } from '#lib/engine/client.ts';
	import { engineProblem } from '#lib/engine/problem.ts';
	import type { EngineProblem } from '#lib/engine/problem.ts';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';

	const pageTitle = $derived(`${t('tentang.title')} · ${t('app.name')}`);
	const description = $derived(t('tentang.description'));
	const localeTag = $derived(ogLocale(getLocale()));

	const FEATURES = [
		'tentang.feature_sandbox',
		'tentang.feature_soal',
		'tentang.feature_panduan',
		'tentang.feature_convert',
		'tentang.feature_share'
	] as const;

	// The engine version, read after the first render. It proves that the worker, the WASM file and
	// the CSP work (the smoke test and the browser tests wait for it). The home page does not start
	// the engine, so this page is where it is checked. If it fails, a notice offers to try again.
	let version = $state('');
	let problem = $state<EngineProblem>();
	async function loadVersion() {
		problem = undefined;
		try {
			version = await engineVersion();
		} catch (error) {
			problem = engineProblem(error);
		}
	}
	onMount(loadVersion);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={description} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={description} />
	<meta property="og:type" content={OG_TYPE_WEBSITE} />
	<meta property="og:locale" content={localeTag} />
</svelte:head>

<div class="page">
	<article class="container">
		<header class="head">
			<h1 class="page-title">{t('tentang.title')}</h1>
			<p class="page-lead">{t('tentang.description')}</p>
		</header>

		<div class="sections">
			<section>
				<h2>{t('tentang.what_title')}</h2>
				<p>{t('tentang.what_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.why_title')}</h2>
				<p>{t('tentang.why_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.features_title')}</h2>
				<p>{t('tentang.features_intro')}</p>
				<ul class="features">
					{#each FEATURES as key (key)}
						<li>{t(key)}</li>
					{/each}
				</ul>
			</section>

			<section>
				<h2>{t('tentang.how_title')}</h2>
				<p>{t('tentang.how_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.textbooks_title')}</h2>
				<p>{t('tentang.textbooks_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.privacy_title')}</h2>
				<p>{t('tentang.privacy_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.license_title')}</h2>
				<p>{t('tentang.license_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.integrity_title')}</h2>
				<p>{t('tentang.integrity_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.team_title')}</h2>
				<p>{t('tentang.team_body')}</p>
			</section>

			<section>
				<h2>{t('tentang.bugs_title')}</h2>
				<p>{t('tentang.bugs_body')}</p>
				<ul class="links">
					<li>
						<a
							href="https://github.com/AldebaranHere/tebea"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t('tentang.link_github')}
						</a>
					</li>
					<li>
						<a
							href="https://github.com/AldebaranHere/tebea/issues"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t('tentang.link_issues')}
						</a>
					</li>
					<li>
						<a
							href="https://github.com/AldebaranHere/tebea/blob/main/CONTRIBUTING.md"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t('tentang.link_contributing')}
						</a>
					</li>
				</ul>
			</section>
		</div>

		<div class="engine">
			{#if problem}
				<EngineNotice {problem} onretry={loadVersion} />
			{/if}
			<p class="version">{t('tentang.engine')} <code>{version}</code></p>
		</div>
	</article>
</div>

<style>
	/* The column of every section page; the running text keeps the measure of the design system. */
	.page {
		max-width: var(--page-width);
		margin: 0 auto;
		padding: var(--space-10) var(--space-4) var(--space-16);
	}

	.container {
		max-width: var(--measure);
	}

	.head {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin-bottom: var(--space-10);
	}

	.sections {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	/* A section heading: the face of the page title (base.css), one step down. */
	h2 {
		margin: 0;
		color: var(--color-ink);
		font: 500 var(--text-xl) / var(--leading-tight) var(--font-display);
		letter-spacing: -0.01em;
	}

	.sections p {
		margin: 0;
		line-height: var(--leading-relaxed);
		color: var(--color-ink);
		font-size: var(--text-md);
	}

	.features {
		margin: 0;
		padding-left: var(--space-5);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		line-height: var(--leading-relaxed);
		color: var(--color-ink);
		font-size: var(--text-md);
	}

	.links {
		margin: var(--space-2) 0 0;
		padding-left: var(--space-5);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.links a {
		color: var(--color-accent);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.engine {
		display: grid;
		gap: var(--space-4);
		margin-top: var(--space-10);
		padding-top: var(--space-6);
		border-top: 1px solid var(--color-border);
	}

	.version {
		min-height: 1.5em;
		font-size: var(--text-sm);
		color: var(--color-muted);
	}

	.links a:hover {
		color: var(--color-accent-hover, var(--color-accent));
	}
</style>
