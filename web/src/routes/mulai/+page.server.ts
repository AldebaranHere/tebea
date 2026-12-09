// What /mulai lists, made at build time from content/: the questions (as on /soal) and the guides
// (as on /panduan). The examples of the Sandbox are in the page's own bundle (#lib/examples).
import { guideSummaryOf, sortGuides } from '#lib/guides/list.ts';
import { sortItems } from '#lib/questions/list.ts';
import { summaryOf } from '#lib/questions/summaries.ts';
import { allGuides } from '#lib/server/guides.ts';
import { allQuestions } from '#lib/server/questions.ts';

export const prerender = true;

export function load() {
	const questions = sortItems(allQuestions().map(summaryOf));
	const guides = sortGuides(allGuides()).map((guide) => guideSummaryOf(guide, questions));
	return { questions, guides };
}
