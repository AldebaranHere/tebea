// Turning a message key into text, and remembering the language the user chose. Plain functions
// with no Svelte, so that they are easy to test. Registers `en` synchronously for unit tests;
// browser runtime code imports `core.ts` or `index.svelte.ts` so `en.ts` loads on demand.
import { en } from './en.ts';
import {
	DEFAULT_LOCALE,
	LOCALES,
	MESSAGES,
	STORAGE_KEY,
	addMessages,
	format,
	hasMessage,
	isLocale,
	readLocale,
	saveLocale,
	setLocaleMessages,
	translate
} from './core.ts';
import type { Locale, Params, StorageLike } from './core.ts';

setLocaleMessages('en', en);

export {
	DEFAULT_LOCALE,
	LOCALES,
	MESSAGES,
	STORAGE_KEY,
	addMessages,
	format,
	hasMessage,
	isLocale,
	readLocale,
	saveLocale,
	translate
};
export type { Locale, Params, StorageLike };
