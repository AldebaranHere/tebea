import js from '@eslint/js';
import ts from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default ts.config(
	{
		ignores: [
			'build/',
			'.svelte-kit/',
			'.wrangler/',
			'node_modules/',
			'test-results/',
			'playwright-report/'
		]
	},
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } }
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: { parserOptions: { parser: ts.parser } }
	},
	{
		files: ['src/**/*.{ts,svelte}'],
		// The worker, and the tests that run the real module (the handlers, the document).
		ignores: [
			'src/lib/engine/worker.ts',
			'src/lib/engine/handlers.test.ts',
			'src/lib/editor/conversion.wasm.test.ts',
			'src/lib/editor/regex-conversion.wasm.test.ts',
			'src/lib/editor/regex-compile.wasm.test.ts',
			'src/lib/editor/regex-simplify.wasm.test.ts',
			'src/lib/share/files.wasm.test.ts',
			'src/lib/editor/compare.wasm.test.ts',
			'src/lib/questions/grade.wasm.test.ts',
			'src/lib/share/open-file.wasm.test.ts',
			'src/lib/share/pda-files.wasm.test.ts',
			'src/lib/editor/document.wasm.test.ts',
			'src/lib/editor/run.wasm.test.ts',
			'src/lib/editor/pda-run.wasm.test.ts',
			'src/lib/examples/examples.wasm.test.ts',
			'src/lib/questions/check.wasm.test.ts',
			'src/lib/grammar/grammar-text.wasm.test.ts',
			'src/lib/grammar/grammar-to-pda.wasm.test.ts',
			'src/lib/grammar/grammar-errors.wasm.test.ts',
			'src/lib/language/language-errors.wasm.test.ts',
			'src/lib/editor/pda-document.wasm.test.ts',
			'src/lib/editor/pda-determinism.wasm.test.ts',
			'src/lib/editor/pda-conversion.wasm.test.ts',
			'src/lib/editor/pda-conversion.grammar-text.wasm.test.ts'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['**/engine/wasm/*', '**/engine/wasm'],
							message: 'Only src/lib/engine/worker.ts may import the WASM package.'
						}
					]
				}
			]
		}
	},
	{
		files: ['src/**/*.{ts,svelte}'],
		ignores: [
			'src/lib/engine/tm-worker.ts',
			'src/lib/engine/tm-handlers.test.ts',
			'src/**/*.wasm.test.ts'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['**/engine/tm-wasm/*', '**/engine/tm-wasm'],
							message: 'Only src/lib/engine/tm-worker.ts may import the Turing WASM package.'
						}
					]
				}
			]
		}
	},
	{ ignores: ['src/lib/engine/wasm/', 'src/lib/engine/tm-wasm/', 'src/lib/engine/types.ts'] }
);
