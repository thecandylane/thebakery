// The notes of the Notepad: DATA/notes. They are kept as documents are (papers.ts, docs.ts), at /live/notes. A note goes by its first line; a colour and a pin are its look. Its pictures lie with those of the documents.
//   POST /live/notes {op: add, id?, fresh?, text}: lines at the end of a note, without id of the one last changed, or a new one (fresh). {op: old, text}: what the old notepad left in a browser
// No chat has them: they are not among the papers of server.ts. The Baker has the actions of desktop.ts.
// The old notepad was one file, DATA/notes.md. It is taken in once and stays where it is. What is written to it later (an older Bakery, the Baker with its old orders) comes in too, as a note of its own.
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { text } from '../client/docs-core.ts';
import type { Op } from '../client/docs-core.ts';
import { cleanNoteLook, linesOf, moreOf, titleOf } from '../client/note-core.ts';
import type { NoteLook } from '../client/note-core.ts';
import { DOCS } from './docs.ts';
import { toMarkdown } from './docs-md.ts';
import { papersIn } from './papers.ts';
import type { Kind, Papers } from './papers.ts';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const idOf = (s: string) => sha(s).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');   // the same words are the same note, however often they come in
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
type Notes = Papers<Op, NoteLook>;

async function add(notes: Notes, b: { id?: unknown; text?: unknown; fresh?: unknown }): Promise<unknown> {
  if (typeof b.text !== 'string' || !b.text.trim() || b.text.length > 200000) throw new Error('No words');
  const put = linesOf(b.text);
  for (let n = 0; n < 20; n++) {
    const id = b.fresh === true ? undefined : b.id || notes.list().sort((x, y) => y.changed - x.changed)[0]?.id; if (!id) { const d = await notes.make({ delta: put }); return { id: d.id, title: d.title, rev: d.rev, made: true }; }
    const d = await notes.one(String(id)); if (d.deleted) throw new Error('This note is in the bin');
    const empty = !d.delta.some((x) => typeof x.insert !== 'string' || x.insert.trim()), r = await notes.save({ id, rev: d.rev, delta: empty ? put : [...d.delta, ...put] });
    if (!r.stale) return { id, title: r.doc.title, rev: r.doc.rev, was: d.delta };
  }
  throw new Error('It changed, try again');
}

export function notesIn(data: string, now?: () => number) {
  const file = join(data, 'notes.md'), mark = join(data, 'notes', 'taken.json');
  const bring = async (text: string): Promise<void> => { const id = idOf(text); if (!await notes.one(id).catch(() => null)) await notes.make({ delta: [{ insert: text }] }, '', id); };
  // What an earlier notepad kept, a browser's or an app's: a note of its own, unless its words are here already.
  const old = async (t: string): Promise<void> => {
    await notes.ready; const words = flat(t), has = (x: string) => flat(x).includes(words); if (!words || await readFile(file, 'utf8').then(has, () => false)) return;
    for (const { id } of notes.list()) if (has(text((await notes.one(id)).delta))) return; await bring(t);
  };
  const kind: Kind<Op, NoteLook> = {
    ...DOCS, view: undefined, name: 'notes', one: 'note', look: cleanNoteLook, title: titleOf, row: (d, text) => ({ color: d.look.color, pin: d.look.pin, more: moreOf(text) }), top: (l) => l.pin,
    types: { md: DOCS.types.md! }, file: async (d, as) => { if (as !== 'md') throw new Error('no such file'); return { data: Buffer.from(toMarkdown(d.delta)) }; }, read: async () => { throw new Error('No files here'); },
    agent: async () => { throw new Error('No chat has the notes'); },
    act: async (op, b, papers) => {
      if (op === 'add') return add(papers, b);
      if (op === 'old') { await old(typeof b.text === 'string' ? b.text.slice(0, 200000) : ''); return {}; }
      throw new Error('unknown');
    },
  };
  const notes = papersIn(data, kind, now);
  let busy: Promise<void> | null = null;
  const take = async (): Promise<void> => {
    await notes.ready; const all = await readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; }); if (!all.trim()) return;
    const had = await readFile(mark, 'utf8').then((s) => JSON.parse(s) as { long: number; sha: string }, () => null); if (had && had.long === all.length && had.sha === sha(all)) return;
    const rest = had && sha(all.slice(0, had.long)) === had.sha ? all.slice(had.long) : all; if (rest.trim()) await bring(rest);   // only what was written behind what is here already
    await writeFile(`${mark}.new`, JSON.stringify({ long: all.length, sha: sha(all) }), { mode: 0o600 }); await rename(`${mark}.new`, mark);
  };
  const taken = () => (busy ??= take().finally(() => { busy = null; }));
  const serve = async (req: IncomingMessage, res: ServerResponse, origin: string) => { await taken().catch((e: Error) => console.error('notes: notes.md could not be taken in:', e.message)); return notes.serve(req, res, origin); };
  return { ...notes, old, taken, serve };
}
