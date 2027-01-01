// The documents of the Docs window: DATA/docs. How they are kept and asked for is papers.ts; here is what a document is made of.
import { clean, cleanLook, letters, picsOf, text, words } from '../client/docs-core.ts';
import type { Look, Op } from '../client/docs-core.ts';
import { agentDo } from './docs-agent.ts';
import { fileOf, readFileAs, TYPES } from './docs-files.ts';
import { papersIn } from './papers.ts';
import type { Kind } from './papers.ts';
import { quillDelta } from './quill-delta.ts';

export const DOCS: Kind<Op, Look> = {
  name: 'docs', one: 'document', blank: [{ insert: '\n' }], clean, look: cleanLook, same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  text, count: (_, t) => words(t), size: (_, t) => t.length, empty: (p, t) => !t.trim() && !picsOf(p).length, pics: picsOf,
  Delta: quillDelta, find: (p, at) => { const words = at.replace(/^#{1,6}\s+/, ''); if (!letters(p).toLowerCase().includes(words.toLowerCase())) throw new Error('These words are not in it'); return { words }; }, say: (_, at) => ('words' in at ? `"${at.words}"` : ''),
  most: { body: 9e6, asks: 8e6, steps: 1e5 }, read: (name, b, pics) => readFileAs(name, b, pics.keep), file: async (d, as, _q, pics) => ({ data: await fileOf(d, as, pics.get) }), types: TYPES, agent: agentDo,
};
export const docsIn = (data: string, now?: () => number) => papersIn(data, DOCS, now);
