// bakery_doc, bakery_sheet, bakery_data, bakery_board, bakery_slides, bakery_3d and bakery_design: a chat reads and changes documents, sheets, looks at data, boards, decks, models and designs of its project. They lie in the desk, not here: this only carries the call there and the answer back. Nothing of it is written down.
// A desk keeps one call open and gets the next want by it (docs-next), so a chat is answered at once, also when no page is open.
import { randomUUID } from 'node:crypto';

export interface Space { space: string; cwd: string }   // where a chat's own files lie, as this engine knows it and never as the chat says: the rule of bakery_output (outputs.ts)
export interface DocWant { id: string; chat: string; by: string; project?: string; sheet?: true; data?: Space; board?: Space; slides?: Space; model?: Space; design?: Space; args: Record<string, unknown> }
interface Job extends DocWant { end: (text: string, bad: boolean) => void }
const queue: Job[] = [], out = new Map<string, Job>(), desks: ((j: Job) => void)[] = [];
const WAIT = 60_000, MOST = 1_500_000, FIELDS = ['do', 'id', 'at', 'title', 'text', 'edits', 'note'], SHEET = ['do', 'id', 'at', 'title', 'tab', 'range', 'formulas', 'changes', 'note'], DATA = ['do', 'id', 'at', 'title', 'files', 'sql', 'chart', 'note'], BOARD = ['do', 'id', 'at', 'title', 'shapes', 'arrows', 'remove', 'way', 'tidy', 'file', 'note'], SLIDES = ['do', 'id', 'at', 'title', 'look', 'slides', 'order', 'remove', 'slide', 'after', 'file', 'note'], MODEL = ['do', 'id', 'at', 'title', 'parts', 'remove', 'view', 'file', 'note'], DESIGN = ['do', 'id', 'at', 'title', 'frames', 'add', 'change', 'remove', 'looks', 'frame', 'after', 'picture', 'file', 'note'];

export function askDoc(me: { id: string; title?: string | null; provider: string; baker?: { project: string } }, raw: Record<string, unknown>, opt: { signal?: AbortSignal; wait?: number; sheet?: boolean; data?: Space; board?: Space; slides?: Space; model?: Space; design?: Space } = {}): Promise<string> {
  const args = Object.fromEntries((opt.design ? DESIGN : opt.model ? MODEL : opt.slides ? SLIDES : opt.board ? BOARD : opt.data ? DATA : opt.sheet ? SHEET : FIELDS).filter((k) => raw[k] !== undefined && raw[k] !== null).map((k) => [k, raw[k]]));
  if (JSON.stringify(args).length > MOST) throw new Error('That is too long'); if (queue.length + out.size >= 50) throw new Error('The desk is busy. Try again');
  return new Promise((done, fail) => {
    const gone = () => { const at = queue.indexOf(job); job.end(at < 0 ? `The desk did not answer in time. Read the ${opt.design ? 'design' : opt.model ? 'model' : opt.slides ? 'deck' : opt.board ? 'board' : opt.data ? 'look' : opt.sheet ? 'sheet' : 'document'} before you try again` : 'The desk did not answer. Nothing was done', true); };
    const t = setTimeout(gone, opt.wait ?? WAIT); t.unref?.();
    const job: Job = { id: randomUUID(), chat: me.id, by: (me.title || me.provider).slice(0, 200), ...(me.baker ? { project: me.baker.project } : {}), ...(opt.sheet ? { sheet: true as const } : {}), ...(opt.data ? { data: opt.data } : {}), ...(opt.board ? { board: opt.board } : {}), ...(opt.slides ? { slides: opt.slides } : {}), ...(opt.model ? { model: opt.model } : {}), ...(opt.design ? { design: opt.design } : {}), args, end: (text, bad) => { clearTimeout(t); opt.signal?.removeEventListener('abort', gone); out.delete(job.id); const at = queue.indexOf(job); if (at >= 0) queue.splice(at, 1); if (bad) fail(new Error(text)); else done(text); } };
    if (opt.signal?.aborted) { gone(); return; } opt.signal?.addEventListener('abort', gone, { once: true });
    const desk = desks.pop(); if (desk) desk(job); else queue.push(job);   // the one that asked last: an older one may have gone since
  });
}
export function nextDoc(wait: number): Promise<DocWant | null> {
  const give = (j: Job): DocWant => { out.set(j.id, j); return { id: j.id, chat: j.chat, by: j.by, ...(j.project ? { project: j.project } : {}), ...(j.sheet ? { sheet: true as const } : {}), ...(j.data ? { data: j.data } : {}), ...(j.board ? { board: j.board } : {}), ...(j.slides ? { slides: j.slides } : {}), ...(j.model ? { model: j.model } : {}), ...(j.design ? { design: j.design } : {}), args: j.args }; }, first = queue.shift(); if (first) return Promise.resolve(give(first));
  return new Promise((done) => { const take = (j: Job) => { clearTimeout(t); done(give(j)); }, t = setTimeout(() => { desks.splice(desks.indexOf(take), 1); done(null); }, wait); t.unref?.(); desks.push(take); });
}
export const doneDoc = (id: string, text: string, bad: boolean): boolean => { const j = out.get(id); j?.end(text, bad); return !!j; };
