<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { library } from '#lib/storage/library.svelte.ts';
	import LanguageSwitch from './LanguageSwitch.svelte';

	// The three sections of the site and the page about it. The home page is the brand on the left, so
	// no link is current there; each section is one link, so the bar needs no separate call to action.
	const links = [
		{ href: '/sandbox', label: 'nav.sandbox' },
		{ href: '/soal', label: 'nav.soal' },
		{ href: '/panduan', label: 'nav.panduan' },
		{ href: '/tentang', label: 'nav.tentang' }
	] as const;

	// The Sandbox and the page of a question fill the screen (see +layout.svelte): the bar spans the
	// full width there, does not stick, and leaves out the call to action.
	const app = $derived(page.route.id === '/sandbox' || page.route.id === '/soal/[id]');
	const onSandbox = $derived(page.route.id === '/sandbox');

	// The exact page is aria-current="page"; a page below a section (a question, a guide) marks
	// its section with aria-current="true".
	function current(href: string) {
		const path = page.url.pathname;
		if (path === href) return 'page';
		return href !== '/' && path.startsWith(`${href}/`) ? 'true' : undefined;
	}

	// On a phone the links are behind the Menu button, in a sheet under the bar.
	let open = $state(false);
	let scrollY = $state(0);
	let header: HTMLElement;
	let menuButton: HTMLButtonElement;
	afterNavigate(() => (open = false));

	function onKey(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		open = false;
		menuButton.focus();
	}
	function onClick(event: MouseEvent) {
		if (open && !header.contains(event.target as Node)) open = false;
	}
</script>

<svelte:window bind:scrollY onkeydown={onKey} onclick={onClick} />

<header bind:this={header} class:app class:raised={!app && (scrollY > 8 || open)}>
	<div class="bar">
		<a class="brand" href={resolve('/')}>
			<svg class="mark" viewBox="0 0 208 146" aria-hidden="true">
				<path
					d="M93 0C102.548 1.42273e-07 111.705 3.79264 118.456 10.5439C125.207 17.2953 129 26.4522 129 36C129 45.5478 125.207 54.7047 118.456 61.4561C111.705 68.2074 102.548 72 93 72H99C108.548 72 117.705 75.7926 124.456 82.5439C131.207 89.2952 135 98.4522 135 108C135 117.548 131.207 126.705 124.456 133.456C117.705 140.207 108.548 144 99 144H27V24H0V0H93ZM78 90C68.0589 90 60 98.0589 60 108C60 117.941 68.0589 126 78 126C87.9411 126 96 117.941 96 108C96 98.0589 87.9411 90 78 90ZM60 54L96 36L60 18V54Z"
				/>
				<path
					fill-rule="evenodd"
					d="M145.888 145.618C139.281 145.618 133.359 144.496 128.123 142.252C122.887 139.883 118.711 136.517 115.594 132.154C112.602 127.666 111.106 122.243 111.106 115.885C111.106 109.527 112.602 104.229 115.594 99.99C118.711 95.6267 122.949 92.3853 128.31 90.266C133.795 88.022 140.029 86.9 147.01 86.9H172.442V81.664C172.442 77.3007 171.071 73.7477 168.328 71.005C165.585 68.1377 161.222 66.704 155.238 66.704C149.379 66.704 145.015 68.0753 142.148 70.818C139.281 73.436 137.411 76.8643 136.538 81.103L124.5 80.5L114.846 73.81C116.342 69.0727 118.711 64.7717 121.952 60.907C125.318 56.9177 129.744 53.7387 135.229 51.37C140.839 48.8767 147.633 47.63 155.612 47.63C167.829 47.63 177.491 50.6843 184.597 56.793C191.703 62.9017 195.256 71.753 195.256 83.347V117.942C195.256 121.682 197.001 123.552 200.492 123.552H207.972V143H192.264C187.651 143 183.849 141.878 180.857 139.634C177.865 137.39 176.369 134.398 176.369 130.658V130.471H172.816C172.317 131.967 171.195 133.962 169.45 136.455C167.705 138.824 164.962 140.943 161.222 142.813C157.482 144.683 152.371 145.618 145.888 145.618ZM165.556 115.51C165.556 122.138 160.184 127.51 153.556 127.51C146.928 127.51 141.556 122.138 141.556 115.51C141.556 108.882 146.928 103.51 153.556 103.51C160.184 103.51 165.556 108.882 165.556 115.51Z"
				/>
				<path class="arc" d="M76 144C76 122 131 56.5 154.5 109.5" />
				<path class="head" d="M142 113.483L165.172 102.549L156.598 119.131L142 113.483Z" />
			</svg>
			<span>{t('app.name')}</span>
		</a>

		<nav id="site-nav" aria-label={t('nav.label')} class:open>
			<ul>
				{#each links as { href, label } (href)}
					<li>
						<a href={resolve(href)} aria-current={current(href)}>{t(label)}</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="actions">
			{#if onSandbox && library.ready}
				<button type="button" class="machines" onclick={library.show}>
					{t('library.open_button', { count: library.count })}
				</button>
			{/if}
			<LanguageSwitch />
			<button
				bind:this={menuButton}
				type="button"
				class="menu"
				aria-expanded={open}
				aria-controls="site-nav"
				onclick={() => (open = !open)}
			>
				<span class="burger" aria-hidden="true"><span></span><span></span></span>
				{t('nav.menu')}
			</button>
		</div>
	</div>
</header>

<style>
	header {
		position: relative;
		z-index: 30;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
		transition: box-shadow var(--duration-base) var(--ease-standard);
	}
	/* Content pages: the bar sticks, and the page shows through a little glass. */
	header:not(.app) {
		position: sticky;
		top: 0;
		background: var(--color-header-glass);
		-webkit-backdrop-filter: saturate(1.6) blur(14px);
		backdrop-filter: saturate(1.6) blur(14px);
	}
	/* The Sandbox and a question are app screens on a laptop: the bar is slim, so the canvas has the room. */
	@media (min-width: 64rem) {
		header.app {
			--header-height: 3rem;
		}
		.app .brand {
			font-size: var(--text-md);
		}
	}
	header.raised {
		box-shadow: var(--shadow-header);
	}

	.bar {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		height: var(--header-height);
		width: min(72rem, 100% - 2 * max(5vw, var(--space-4)));
		margin-inline: auto;
	}
	.app .bar {
		width: auto;
		padding-inline: var(--space-4);
	}
	/* App routes (/sandbox, /soal/[id]) use the UI font for the wordmark so they do not download
	   an extra display font face on initial load. */
	.app .brand {
		font-family: var(--font-ui);
		font-weight: var(--weight-strong);
	}

	.brand {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target-min);
		padding-right: var(--space-2);
		border-radius: var(--radius-md);
		color: var(--color-ink);
		font: 500 1.25rem / 1 var(--font-display);
		letter-spacing: -0.01em;
		text-decoration: none;
	}
	/* The logo: the monogram in ink, its transition in the brand color. */
	.mark {
		width: 2.75rem;
		height: auto;
		fill: currentColor;
	}
	.mark .arc {
		fill: none;
		stroke: var(--color-brand);
		stroke-width: 15;
	}
	.mark .head {
		fill: var(--color-brand);
		stroke: var(--color-brand);
	}

	/* Phone: the links are a sheet that drops under the bar. */
	nav {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		display: none;
		padding: var(--space-2) max(5vw, var(--space-4)) var(--space-4);
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
		box-shadow: var(--shadow-popover);
	}
	nav.open {
		display: block;
		animation: drop var(--duration-base) var(--ease-standard);
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(calc(-1 * var(--space-2)));
		}
	}
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	nav a {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 3rem;
		padding: 0 var(--space-3);
		border-radius: var(--radius-lg);
		color: var(--color-ink);
		font-size: var(--text-md);
		text-decoration: none;
	}
	nav a:hover {
		background: var(--color-neutral-tint);
	}
	nav a[aria-current] {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}

	.actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}
	.machines,
	.menu {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target-min);
		padding: 0 var(--space-4);
		border-radius: var(--radius-pill);
		font: inherit;
		font-size: var(--text-base);
		font-weight: var(--weight-strong);
		white-space: nowrap;
		cursor: pointer;
		transition:
			background var(--duration-fast) var(--ease-standard),
			border-color var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);
	}
	.machines,
	.menu {
		border: 1px solid var(--color-border-strong);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.machines:hover,
	.menu:hover {
		border-color: var(--color-ink);
	}
	.machines {
		display: none;
	}

	/* Two bars that turn into a cross while the sheet is open. */
	.burger {
		position: relative;
		width: 1rem;
		height: 0.625rem;
	}
	.burger span {
		position: absolute;
		left: 0;
		width: 100%;
		height: 1.5px;
		border-radius: var(--radius-pill);
		background: currentColor;
		transition:
			transform var(--duration-base) var(--ease-standard),
			top var(--duration-base) var(--ease-standard);
	}
	.burger span:first-child {
		top: 0;
	}
	.burger span:last-child {
		top: calc(100% - 1.5px);
	}
	.menu[aria-expanded='true'] .burger span {
		top: calc(50% - 0.75px);
	}
	.menu[aria-expanded='true'] .burger span:first-child {
		transform: rotate(45deg);
	}
	.menu[aria-expanded='true'] .burger span:last-child {
		transform: rotate(-45deg);
	}

	/* The one breakpoint: from here the links sit in the bar and the Menu button goes away. */
	@media (min-width: 40rem) {
		.bar {
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
			gap: var(--space-6);
		}
		.menu {
			display: none;
		}
		.machines {
			display: inline-flex;
		}
		nav,
		nav.open {
			position: static;
			display: block;
			padding: 0;
			border: 0;
			background: none;
			box-shadow: none;
			animation: none;
		}
		ul {
			display: flex;
			gap: var(--space-1);
		}
		nav a {
			height: var(--header-height);
			min-height: 0;
			padding: 0 var(--space-3);
			border-radius: 0;
			color: var(--color-muted);
			font-size: var(--text-base);
		}
		nav a:hover {
			background: none;
			color: var(--color-ink);
		}
		nav a[aria-current] {
			background: none;
			color: var(--color-ink);
		}
		/* The current section is underlined on the edge of the bar. */
		nav a[aria-current]::after {
			content: '';
			position: absolute;
			left: var(--space-3);
			right: var(--space-3);
			bottom: -1px;
			height: 2px;
			border-radius: var(--radius-pill);
			background: var(--color-accent);
		}
		nav a:focus-visible {
			outline-offset: calc(-1 * var(--space-2));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		nav.open {
			animation: none;
		}
	}
</style>
