<script lang="ts">
	import type { Component } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.svelte.ts';

	// The footer of the site. On the home page (`scenic`) it stands under a landscape (lazy-loaded
	// via `SiteFooterHills` so app routes like `/sandbox` do not pay for its canvas script and CSS).
	let { scenic = false }: { scenic?: boolean } = $props();

	let Hills = $state<Component | null>(null);
	let placeholder = $state<HTMLElement>();
	$effect(() => {
		if (!scenic || Hills || !placeholder) return;
		const load = () => {
			if (!Hills) {
				void import('./SiteFooterHills.svelte').then((module) => (Hills = module.default));
			}
		};
		if (typeof IntersectionObserver === 'undefined') {
			load();
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				observer.disconnect();
				load();
			},
			{ rootMargin: '400px 0px' }
		);
		observer.observe(placeholder);
		return () => observer.disconnect();
	});
</script>

<footer class="site-footer" class:scenic>
	{#if scenic}
		{#if Hills}
			<Hills />
		{:else}
			<div class="land-placeholder" bind:this={placeholder} aria-hidden="true"></div>
		{/if}
	{/if}
	<div class="inner">
		<div class="brand-row">
			<span class="brand-name">{t('app.name')}</span>
			<span class="brand-sep" aria-hidden="true">·</span>
			<span class="brand-tagline">{t('footer.tagline')}</span>
		</div>

		<nav class="footer-links" aria-label={t('footer.about')}>
			<a href={resolve('/tentang')}>{t('footer.about')}</a>
			<span aria-hidden="true">·</span>
			<a href="https://github.com/AldebaranHere/tebea" target="_blank" rel="noopener noreferrer">
				{t('footer.github')}
			</a>
		</nav>

		<div class="meta-row">
			<span>{t('footer.code_license')}</span>
			<span aria-hidden="true">·</span>
			<span>{t('footer.content_license')}</span>
			<span aria-hidden="true">·</span>
			<span>{t('app.privacy')}</span>
		</div>
	</div>
</footer>

<style>
	.site-footer {
		border-top: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-muted);
		font-size: var(--text-sm);
		padding: var(--space-6) var(--space-4);
	}

	.inner {
		max-width: 72rem;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.brand-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		color: var(--color-ink);
	}

	.brand-name {
		font-weight: 600;
	}

	.brand-sep {
		color: var(--color-muted);
	}

	.brand-tagline {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-block: calc(-1 * var(--space-2));
	}

	.footer-links a {
		/* A link of the footer is a touch target too: the full height, with the text in its middle. */
		display: inline-flex;
		align-items: center;
		min-height: var(--target-min);
		color: var(--color-accent);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.footer-links a:hover {
		color: var(--color-accent-hover, var(--color-accent));
	}

	.meta-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-xs);
		color: var(--color-muted);
	}

	/* A phone wraps these rows: a dot at the end of a line reads as a stray mark, so the dots go and
	   the tagline and each licence take their own line. */
	@media (max-width: 40rem) {
		.brand-sep,
		.meta-row > [aria-hidden='true'] {
			display: none;
		}
		.brand-row,
		.meta-row {
			flex-direction: column;
			align-items: flex-start;
			gap: var(--space-1);
		}
	}

	/* ---- The home page: the landscape, and the footer on the deep green under it ---- */
	.scenic {
		position: relative;
		padding: 0 0 var(--space-8);
		border-top: 0;
		background: var(--color-hills-shade);
		color: var(--color-hills-muted);
	}
	.land-placeholder {
		height: clamp(16rem, 36vw, 30rem);
		background: var(--hills-to-shade), var(--color-ground);
	}
	.scenic .inner {
		position: relative;
		margin-top: calc(-1 * var(--space-10));
		padding: 0 var(--space-4);
	}
	.scenic .brand-row,
	.scenic .brand-name {
		color: var(--color-hills-ink);
	}
	.scenic .brand-name {
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}
	.scenic .brand-sep,
	.scenic .brand-tagline,
	.scenic .meta-row {
		color: var(--color-hills-muted);
	}
	.scenic .footer-links a {
		color: var(--color-hills-link);
	}
	.scenic .footer-links a:hover {
		color: var(--color-hills-ink);
	}
	.scenic a:focus-visible {
		outline: var(--focus-ring-width) solid var(--color-hills-ink);
		outline-offset: var(--focus-ring-offset);
	}
</style>
