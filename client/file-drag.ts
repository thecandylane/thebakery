// A file of a space dragged onto a chat: the Files list, the Changes list and the editor's Find a file hand it on; the chat (chat-bar.ts) writes it into the
// message as `@path`, as the `@` list does. In the agent's own space the path is the space's own; elsewhere on its machine it is the whole path; another machine's file does not go.
import type { Space } from './types.ts';

export const FILE_DRAG = 'application/x-bakery-file';
export interface Dragged { space: string; machine: string; root: string; path: string }

// el can be dragged as that file of that space.
export function dragFile(el: HTMLElement, sp: Pick<Space, 'id' | 'machine' | 'path'>, path: string): void {
  const root = sp.path;
  if (!root) return;
  el.setAttribute('draggable', 'true');
  el.addEventListener('dragstart', (e) => {
    const t = e.dataTransfer;
    if (!t) return;
    t.setData(FILE_DRAG, JSON.stringify({ space: sp.id, machine: sp.machine, root, path } satisfies Dragged));
    t.setData('text/plain', path);
    t.effectAllowed = 'copy';
  });
}

// What the chat of an agent in `space` on `machine` writes for it, or null when the file is on another machine.
export function refOf(raw: string, space: string, machine: string): string | null {
  let d: Partial<Dragged>;
  try { d = JSON.parse(raw); } catch { return null; }
  if (typeof d?.path !== 'string' || !d.path) return null;
  if (d.space === space) return d.path;
  return d.machine === machine && typeof d.root === 'string' && d.root ? `${d.root.replace(/\/+$/, '')}/${d.path}` : null;
}
// The message with `@ref ` put in at the caret, a space before it when a word stands there; and where the caret goes.
export function putAt(text: string, at: number, ref: string): { text: string; at: number } {
  const head = text.slice(0, at), tail = text.slice(at), put = `${head && !/\s$/.test(head) ? ' ' : ''}@${ref} `;
  return { text: head + put + tail.replace(/^ /, ''), at: head.length + put.length };
}
