<script lang="ts">
	import type { Component } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.svelte.ts';
	import AsciiBand from './AsciiBand.svelte';

	// The footer of the site: a band of ASCII, a landscape under it, and the links on the deep green
	// at its foot. The landscape is lazy-loaded via `SiteFooterHills` when the footer comes near the
	// view, so a page pays for its canvas script and picture only when it is scrolled to. The app
	// routes (`/sandbox`, `/soal/[id]`) have no footer at all.

	let Hills = $state<Component | null>(null);
	let placeholder = $state<HTMLElement>();
	$effect(() => {
		if (Hills || !placeholder) return;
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

<AsciiBand />
<footer class="site-footer">
	{#if Hills}
		<Hills />
	{:else}
		<div class="land-placeholder" bind:this={placeholder} aria-hidden="true"></div>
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
		position: relative;
		padding: 0 0 var(--space-8);
		background: var(--color-hills-shade);
		color: var(--color-hills-muted);
		font-size: var(--text-sm);
	}

	.land-placeholder {
		height: clamp(16rem, 36vw, 30rem);
		background: var(--hills-to-shade), var(--color-ground);
	}

	.inner {
		position: relative;
		max-width: 72rem;
		margin: calc(-1 * var(--space-10)) auto 0;
		padding: 0 var(--space-4);
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.brand-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		color: var(--color-hills-ink);
	}

	.brand-name {
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 600;
		color: var(--color-hills-ink);
	}

	.brand-sep,
	.brand-tagline {
		color: var(--color-hills-muted);
	}

	.brand-tagline {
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
		color: var(--color-hills-link);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.footer-links a:hover {
		color: var(--color-hills-ink);
	}

	a:focus-visible {
		outline: var(--focus-ring-width) solid var(--color-hills-ink);
		outline-offset: var(--focus-ring-offset);
	}

	.meta-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-xs);
		color: var(--color-hills-muted);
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
</style>
