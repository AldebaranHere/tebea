// Preloads critical fonts so the browser fetches them alongside stylesheets instead of discovering
// them after layout (which caused font-swap CLS on /panduan and delayed LCP on /, /sandbox, /soal).
import type { Handle } from '@sveltejs/kit/hooks';

export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		preload: ({ type, path }) =>
			type === 'css' ||
			(type === 'js' && event.url.pathname !== '/') ||
			(type === 'font' &&
				((event.url.pathname === '/' &&
					(path.includes('space-grotesk-latin-700') || path.includes('inter-latin-400'))) ||
					(event.url.pathname !== '/' && path.includes('plus-jakarta-sans-latin-'))))
	});
