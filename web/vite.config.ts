import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vite';

export default defineConfig({
	build: {
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [
						{
							name: 'svelte-internal',
							test: /node_modules\/svelte\/src\/internal\/client\//
						},
						{
							name: 'app-storage',
							test: /src\/lib\/storage\//
						},
						{
							name: 'editor-core',
							test: /src\/lib\/(editor\/(checks|checker|tester|run|run-text|panel-tab|panel-width|panel-height|tour|autosave-binding|interaction\/|diagram\/)|engine\/(client|problem)|examples\/|workstation-mode)/
						}
					]
				}
			}
		}
	},
	plugins: [
		sveltekit({
			adapter: adapter({ strict: true }),
			// Register after window load in +layout.svelte so precaching never competes with LCP.
			serviceWorker: { register: false },
			prerender: {
				// A guide's "Buka di editor" link for a machine drawn in the guide is a share link,
				// `/sandbox#m1u=...` (src/lib/share/link.ts): the fragment holds the machine, it is not the
				// id of an element. Any other missing id is still an error.
				handleMissingId: ({ path, id, message }) => {
					if (path === '/sandbox' && /^m1u?=/.test(id)) return;
					throw new Error(message);
				}
			},
			// Prerendered pages get this as a <meta> tag, with a hash for SvelteKit's one inline script.
			// Directives that only work as headers (frame-ancestors) live in static/_headers.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self'],
					// SvelteKit's route announcer (for screen readers) has one inline style attribute.
					// This allows exactly that string and nothing else inline.
					'style-src-attr': [
						'unsafe-hashes',
						'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo='
					],
					'img-src': ['self', 'data:'],
					'connect-src': ['self'],
					'worker-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			}
		})
	]
});
