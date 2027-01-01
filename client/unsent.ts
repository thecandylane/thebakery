// Words the owner typed and has not sent: a chat's message, the answers on a card, a commit message, a workflow's task.
// They are kept on this machine as they are typed, so a page loaded anew, a restart or a closed window loses none. Sending them takes them away; what is left for 30 days goes too.
const KEY = 'bakery.unsent.v1', AGE = 30 * 86400_000, MOST = 200, WAIT = 150, STILL = 60_000;
interface Kept { at: number; v: string }

const read = (): [string, Kept][] => {
  try { const all = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return Object.entries(all as Record<string, Kept>).filter(([, k]) => typeof k?.v === 'string' && k.at > Date.now() - AGE); } catch { return []; }
};
const mine = new Map(read().map(([id, k]) => [id, k.v])), dirty = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

// Only what this window changed is written over what is there: another window has words of its own.
export function flush(): void {
  clearTimeout(timer); timer = undefined;
  if (!dirty.size) return;
  const all = new Map(read()), at = Date.now();
  for (const id of dirty) { const v = mine.get(id); if (v === undefined) all.delete(id); else all.set(id, { at, v }); }
  dirty.clear();
  let list = [...all].sort((a, b) => b[1].at - a[1].at).slice(0, MOST);
  for (;;) {
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(list))); return; }
    catch { if (list.length < 2) return; list = list.slice(0, list.length >> 1); }   // no room: the oldest go
  }
}
const put = (id: string, v: string | undefined) => {
  if (mine.get(id) === v) return;
  if (v === undefined) mine.delete(id); else mine.set(id, v);
  dirty.add(id); timer ??= setTimeout(flush, WAIT);
};
export interface Box { get(id: string): string | undefined; set(id: string, v: string): void; delete(id: string): void }
export const unsent = (kind: string): Box => ({ get: (id) => mine.get(`${kind}:${id}`), set: (id, v) => put(`${kind}:${id}`, v.trim() ? v : undefined), delete: (id) => put(`${kind}:${id}`, undefined) });

// The answers on a card, by its id. sign: what was asked, so an id that comes again for another question brings nothing back.
export interface Answers { picks: number[][]; texts: string[] }
const cards = unsent('card');
export const answersOf = (ask: string, sign: string): Answers | null => { try { const v = JSON.parse(cards.get(ask) ?? ''); return v.sign === sign && Array.isArray(v.picks) && Array.isArray(v.texts) ? v : null; } catch { return null; } };
export const keepAnswers = (ask: string, sign: string, a: Answers): void => { if (a.picks.some((p) => p.length) || a.texts.some((t) => t.trim())) cards.set(ask, JSON.stringify({ sign, ...a })); else cards.delete(ask); };
export const dropAnswers = (ask: string): void => cards.delete(ask);

let last = -Infinity;
if (typeof document !== 'undefined') {
  document.addEventListener('input', () => { last = Date.now(); }, true);
  addEventListener('pagehide', flush);
  addEventListener('storage', (e: StorageEvent) => { if (e.key !== KEY) return; const now = new Map(read().map(([id, k]) => [id, k.v])); for (const id of new Set([...mine.keys(), ...now.keys()])) if (!dirty.has(id)) { const v = now.get(id); if (v === undefined) mine.delete(id); else mine.set(id, v); } });
}
// The owner is writing: nothing loads the page anew under their hands. Words that only stand there are kept above; files on a message are not, so they hold it too.
export const typing = (): boolean => {
  const at = document.activeElement as HTMLTextAreaElement | null;
  return Date.now() - last < STILL || (!!at?.matches?.('textarea, input[type="text"]') && !!at.value.trim()) || document.querySelectorAll('.cb-chips:not([hidden])').length > 0;
};
