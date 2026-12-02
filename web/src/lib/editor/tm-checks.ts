// Turns the engine's `validateTm` issues into `CheckItem[]` with state names.
// Mirrors `pda-checks.ts`.
import type { MessageKey } from '#lib/i18n/id.ts';
import type { Params } from '#lib/i18n/translate.ts';
import type { Issue } from '../engine/types.ts';
import type { CheckItem } from './checks.ts';
import type { TmDocument } from './tm-document.ts';

export const TM_CHECK_KEYS: Record<string, MessageKey> = {
	'tm.no_start_state': 'tm.no_start_state',
	'tm.competing_transitions': 'tm.competing_transitions',
	'tm.transition_from_halting_state': 'tm.transition_from_halting_state',
	'tm.no_halting_state': 'tm.no_halting_state',
	'tm.unreachable_state': 'tm.unreachable_state',
	'fsm.too_many_issues': 'check.too_many_issues'
};

export function tmCheckItems(issues: readonly Issue[], doc: TmDocument): CheckItem[] {
	const nameOf = (id: number) => doc.states.find((s) => s.id === id)?.name;
	return issues.map((issue): CheckItem => {
		const key = TM_CHECK_KEYS[issue.message.key];
		const params: Params = {};
		const states: number[] = [];

		for (const [name, value] of Object.entries(issue.message.params)) {
			if ((name === 'from' || name === 'state') && typeof value === 'number') {
				const known = nameOf(value);
				params[name] = known ?? String(value);
				if (known !== undefined) states.push(value);
			} else if ((name === 'first' || name === 'second') && typeof value === 'number') {
				params[name] = value + 1;
			} else {
				params[name] = value;
			}
		}

		if (!key) {
			return {
				severity: issue.severity,
				key: 'check.other',
				params: { code: issue.message.key },
				states: []
			};
		}

		return { severity: issue.severity, key, params, states };
	});
}
