// What a note is, for the desk and the pages alike: the words of a document (docs-core.ts), a colour, and whether it is pinned. It has no title of its own: its first line is it.
import { picsOf } from './docs-core.ts';
import type { Op } from './docs-core.ts';

export const TINTS = { yellow: '#fff3a3', green: '#d3f2c2', blue: '#cfe6ff', pink: '#ffd9e6', purple: '#e6dbff', white: '#fbfbf8' } as const;
export type Tint = keyof typeof TINTS;
export interface NoteLook { color: Tint; pin: boolean }
export const cleanNoteLook = (v: unknown): NoteLook => { const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>; return { color: typeof o.color === 'string' && Object.hasOwn(TINTS, o.color) ? o.color as Tint : 'yellow', pin: o.pin === true }; };
export interface NoteRow { id: string; title: string; rev: number; changed: number; deleted?: number; color: Tint; pin: boolean; more: string }

const said = (text: string): string[] => text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
export const titleOf = (ops: Op[], text: string): string => said(text)[0]?.slice(0, 80) ?? (picsOf(ops).length ? 'Picture' : 'New note');
export const moreOf = (text: string): string => said(text).slice(1).join(' ').slice(0, 120);

// Lines that ⌘K or the Baker puts into a note, each as it is, with the few signs one writes in a list.
export function linesOf(text: string): Op[] {
  return text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').flatMap((l): Op[] => {
    const box = /^\s*[-*] \[([ xX])\] (.*)$/.exec(l), dot = /^\s*[-*•] (.*)$/.exec(l), num = /^\s*\d+[.)] (.*)$/.exec(l), head = /^(#{1,3}) (.*)$/.exec(l);
    const [s, a] = box ? [box[2]!, { list: box[1] === ' ' ? 'unchecked' : 'checked' }] : dot ? [dot[1]!, { list: 'bullet' }] : num ? [num[1]!, { list: 'ordered' }] : head ? [head[2]!, { header: head[1]!.length }] : [l, null];
    return [...(s ? [{ insert: s }] : []), a ? { insert: '\n', attributes: a } : { insert: '\n' }];
  });
}
