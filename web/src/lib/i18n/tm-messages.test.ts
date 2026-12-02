import { describe, expect, it } from 'vitest';
import { en } from './en.ts';
import { id } from './id.ts';
import { tmEn, tmId } from './tm-messages.ts';
import { hasMessage, translate } from './translate.ts';

const parameters = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the Turing machine messages', () => {
	it('have the same keys in Indonesian and English', () => {
		expect(Object.keys(tmEn).sort()).toEqual(Object.keys(tmId).sort());
	});

	it('are never empty and use matching parameters in both languages', () => {
		const keys = Object.keys(tmId) as (keyof typeof tmId)[];
		for (const key of keys) {
			expect(tmId[key].trim(), `id: ${key}`).not.toBe('');
			expect(tmEn[key].trim(), `en: ${key}`).not.toBe('');
			expect(parameters(tmEn[key]), key).toEqual(parameters(tmId[key]));
		}
	});

	it('do not duplicate keys in the shared dictionary', () => {
		expect(Object.keys(tmId).filter((key) => Object.hasOwn(id, key))).toEqual([]);
		expect(Object.keys(tmEn).filter((key) => Object.hasOwn(en, key))).toEqual([]);
	});

	it('register in translate.ts and are recognized by hasMessage without prototype leaks', () => {
		expect(hasMessage('nav.sandbox')).toBe(true);
		expect(hasMessage('tm_editor.flag_halting')).toBe(true);
		expect(hasMessage('tm.no_start_state')).toBe(true);
		expect(hasMessage('does.not.exist')).toBe(false);
		expect(hasMessage('toString')).toBe(false);
		expect(hasMessage('constructor')).toBe(false);
		expect(translate('id', 'tm_editor.flag_halting')).toBe(', state henti');
		expect(translate('en', 'tm_editor.flag_halting')).toBe(', halting state');
		expect(translate('id', 'tm_editor.halting_on', { name: 'h' })).toBe('h sekarang state henti.');
		expect(translate('en', 'tm_editor.halting_on', { name: 'h' })).toBe(
			'h is now a halting state.'
		);
	});
});
