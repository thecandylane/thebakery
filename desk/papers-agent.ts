// What the owner and a chat have between them over the papers, the same for all seven kinds: the card in the chat for a change that waits, what the owner answered, the place a paper is opened at, and what is on the screen.
// The owner's answer goes to the chat with its next call of a paper tool, not as a message: an Accept mostly asks for nothing more, and a message would start a turn for every press. It is kept with the paper until then (papers.ts, told).
import type { Place } from '../client/paper-place.ts';
import type { Papers } from './papers.ts';
import type { Ask } from './paseo-link.ts';

type Any = Papers<any, any>;
export type Msg = 'doc' | 'sheet' | 'data' | 'board' | 'slide' | 'model' | 'design';
export type Stores = Record<Msg, Any>;
const TOOL: Record<string, string> = { docs: 'bakery_doc', sheets: 'bakery_sheet', data: 'bakery_data', boards: 'bakery_board', slides: 'bakery_slides', solids: 'bakery_3d', designs: 'bakery_design' }, CARD = 'paper-', BAKER = 'baker';
const each = (s: Stores) => Object.entries(s) as [Msg, Any][];

// ---- the cards
// By chat. of: the project a chat works in; a chat has cards only for papers of its own. The Baker, who reaches all, changes papers as 'baker': baker is the id of that chat. every: the chats of the Baker's, which work in every project.
export function cardsOf(s: Stores, of: (chat: string) => string | undefined, baker: string, every: (chat: string) => boolean = () => false): Map<string, Ask[]> {
  const all = new Map<string, (Ask & { at: number })[]>();
  for (const [kind, store] of each(s)) for (const w of store.waiting()) {
    const chat = w.chat === BAKER ? baker : w.chat; if (!chat || (w.chat !== BAKER && !every(chat) && of(chat) !== w.project)) continue;
    all.set(chat, [...(all.get(chat) ?? []), { id: `${CARD}${w.ask}`, kind: 'paper', title: w.title, ...(w.note ? { command: w.note } : {}), actions: [{ id: 'accept', label: 'Accept', ok: true }, { id: 'refuse', label: 'Refuse', ok: false }], paper: { kind, id: w.id }, at: w.at }]);
  }
  return new Map([...all].map(([chat, l]) => [chat, l.sort((a, b) => a.at - b.at).map(({ at: _, ...a }) => a)]));
}
export const isCard = (ask: unknown): boolean => String(ask).startsWith(CARD);
// The owner pressed. The caller makes sure that it was the owner. It gives back the name of the tool for that kind of paper.
export async function press(s: Stores, chat: string, ask: string, how: unknown, baker: string): Promise<string> {
  if (how !== 'action:accept' && how !== 'action:refuse') throw new Error('no such answer');
  for (const [, store] of each(s)) { await store.ready; const w = store.waiting().find((x) => `${CARD}${x.ask}` === ask && (x.chat === BAKER ? baker : x.chat) === chat); if (w) { await (how === 'action:accept' ? store.accept(w.id, w.ask) : store.refuse(w.id, w.ask)); return TOOL[store.kind.name]!; } }
  throw new Error('That card is gone');
}

// ---- a call of a chat, with what the owner answered since the last one
// A change that was refused may not come again unseen: when the chat hears of it only now, a change of the same paper is not made.
export async function hear(stores: Any[], chat: string, b: Record<string, unknown>, run: () => Promise<string>, project?: string): Promise<string> {
  const news = (await Promise.all(stores.map(async (s) => (await s.heard(chat)).map((t) => ({ ...t, one: s.kind.one }))))).flat().filter((t) => project === undefined || t.project === project).sort((x, y) => x.at - y.at);
  const said = news.map((t) => `The owner ${t.yes ? 'accepted' : 'refused'} your change to the ${t.one} "${t.title}" (${t.id})${t.note ? `: ${t.note}` : ''}`).join('\n'), no = news.some((t) => !t.yes) ? '\nDo not make a refused change again unless they ask for it.' : '';
  if (b.do === 'change' && news.findLast((t) => t.id === b.id)?.yes === false) return `${said}${no}\nNothing was changed now. Read it again, and change it only if this is something else.`;
  try { const got = await run(); return said ? `${got}\n\n${said}${no}` : got; } catch (e) { throw said ? new Error(`${(e as Error).message}\n\n${said}${no}`) : e; }
}

// ---- a place in a paper
const text = (v: unknown): string => { const s = typeof v === 'string' ? v.trim() : ''; if (!s) throw new Error('at is a few words that say the place'); if (s.length > 1000) throw new Error('at is too long'); return s; };
export async function placeIn(s: Any, id: string, at: unknown): Promise<Place> {
  const d = await s.one(id), want = text(at);
  try { return await s.kind.find(d.delta, want); } catch (e) { throw new Error(`${(e as Error).message}.${d.asks?.length ? ' What waits for the owner is not in it yet.' : ''} Without at it opens as it is`); }
}
// Of a kind whose places are things with a name: one or more, with commas between them. all: what is there, by the id the chat uses, and what else it may be called.
export const things = <P>(one: string, all: (p: P[]) => { id: string; name: string }[]) => ({
  find(p: P[], at: string): Place {
    const l = all(p), get = (w: string): string | undefined => { const s = w.trim().toLowerCase(), same = l.filter((x) => x.name.trim().toLowerCase() === s); return l.find((x) => x.id === w.trim())?.id ?? (s && same.length === 1 ? same[0]!.id : undefined); }, whole = get(at); if (whole) return { ids: [whole] };
    return { ids: at.split(',').slice(0, 200).map((w) => { const id = get(w); if (!id) throw new Error(`There is no ${one} ${w.trim().slice(0, 80)}, or more than one`); return id; }) };
  },
  say: (p: P[], at: Place): string => { if (!('ids' in at)) return ''; const has = new Set(all(p).map((x) => x.id)); return at.ids.filter((id) => has.has(id)).slice(0, 200).join(', '); },
});

// ---- what the owner has before them
export function screenOf(s: Stores, project: string): string {
  const l = each(s).flatMap(([, store]) => store.onScreen().filter((x) => x.project === project).map((x) => ({ ...x, tool: TOOL[store.kind.name]! }))).sort((a, b) => b.used - a.used);
  return l.map((x, i) => `${x.tool} | ${x.id} | ${x.title}${i ? '' : ' | in front'}${x.picked ? ` | picked: ${x.picked}` : ''}`).join('\n') || 'No paper of this project is on the owner\'s screen now';
}
