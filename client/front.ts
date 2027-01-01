// The chat in front: the last one stays lit when the window loses focus or the owner types elsewhere, until another chat is in front or its pane closes.
// Called by client/desktop.ts frontChat, client/project-shell.ts, and client/agent-list.ts rows(). No other file keeps this.
// Reads a chat id string; writes only the in-memory last id.
import { bakerProjects } from './sidebar-order.ts';
import { getState } from './store.ts';

let last = '';
export const noteFront = (id: string | null | undefined): void => { if (id) last = id; };
export const frontId = (open: (id: string) => boolean = () => true): string => {
  if (last && !open(last)) last = '';
  return last;
};
export const clearFront = (): void => { last = ''; };
export const esc = (id: string): string => id.replace(/["\\]/g, '\\$&');

// The row the cue is for pulses twice. Folded away or scrolled out: the fold line that holds it. Reduced motion: no pulse.
export function pulseRows(ids: string[], still = false): void {
  if (still || typeof document === 'undefined') return;
  const seen = (el: HTMLElement) => {
    const box = el.closest('.sl');
    if (!box) return true;
    const a = box.getBoundingClientRect(), b = el.getBoundingClientRect();
    return b.bottom > a.top && b.top < a.bottom && b.right > a.left && b.left < a.right;
  };
  // The folds that can hold a chat, nearest first: its lead's, that one's lead's, then its project and its machine. A folded row is not on the page, so the state says where it is.
  const folds = (id: string): HTMLElement[] => {
    const s = getState(), keys: string[] = [], been = new Set<string>(); let t = s.threads.find((x) => x.id === id);
    while (t && !been.has(t.id)) { been.add(t.id); const up = s.threads.find((x) => x.id === t!.lead); if (!up) break; keys.push(`fd-kids:${up.id}`); t = up; }
    if (t) { const home = s.sidebar?.home[t.project] ?? t.project; if (bakerProjects(s).has(t.project)) keys.push('fd-recents'); keys.push(`pj-${home}`, `mc-${s.projects.find((p) => p.id === home)?.machine ?? t.machine}`); }
    return keys.flatMap((k) => { const b = document.querySelector(`.side [data-k="${esc(k)}"]`) as HTMLElement | null; return b ? [(b.closest('.phr') ?? b) as HTMLElement] : []; });
  };
  // The list is drawn anew for the same news, so the row to mark is the one that stands there after that.
  setTimeout(() => { for (const id of ids) {
    const row = document.querySelector(`[data-thread="${esc(id)}"], [data-agent="${esc(id)}"]`) as HTMLElement | null;
    const el = [...(row ? [row] : []), ...folds(id)].find(seen);
    if (!el) continue;
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
    el.addEventListener('animationend', () => el.classList.remove('pulse'), { once: true });
  } }, 100);
}
