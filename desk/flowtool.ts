// The desk's side of a chat asking to start a workflow. The card is frozen when it is shown.
// A press starts a run only when the text and the programs are the ones on that card, and only once. The plugin starts nothing.
import { choiceOf } from '../flows/choice.ts';
import { heldBack } from './flows.ts';

export interface Want { id: string; chat: string; text: string; build: string; review: string; cwd: string; at: number }
export interface Place { project: string; space: string; host: string; root: string; main: string; offline?: string }
export interface Facts {
  engine: boolean;
  waiting: '' | 'needs' | 'work';
  files: number;
  programs: { runtime: string }[];
  place: Place | null;
  inRun: boolean;
  recipe: string;
  skip?: boolean;
  blocked?: string;
}
export interface Card {
  id: string; chat: string; text: string; build: string; review: string;
  project: string; space: string; host: string; root: string; main: string;
  live: { text: string; build: string; review: string };
}
export interface Press { do: string; text?: string; build?: string; review?: string; chat?: string }

const cards = new Map<string, Card>();
const held = new Set<string>();
const heldHost = new Map<string, string>();
const preparing = new Set<string>();

export function prepare(w: Want, f: Facts): { card?: Card; why?: string; skip?: boolean; local?: boolean } {
  if (f.skip) return { skip: true, why: f.blocked || 'This space is not there' };
  if (f.blocked) return { local: true, why: f.blocked };
  if (f.inRun) return { why: 'This chat is in a workflow' };
  if (!f.place) return { why: 'This space is not there' };
  if (f.place.offline) return { why: f.place.offline };
  if (f.recipe) return { why: f.recipe };
  const why = heldBack({ engine: f.engine, waiting: f.waiting, files: f.files });
  if (why) return { why };
  const known = (name: string) => f.programs.some((p) => p.runtime === name);
  const c = choiceOf(f.programs);
  const build = w.build ? (known(w.build) ? w.build : '') : c.build;
  const review = w.review ? (known(w.review) ? w.review : '') : c.review;
  if (!build || !review || !known(build) || !known(review)) return { why: 'unknown program' };
  return { card: { id: w.id, chat: w.chat, text: w.text, build, review, project: f.place.project, space: f.place.space, host: f.place.host, root: f.place.root, main: f.place.main, live: { text: w.text, build: w.build, review: w.review } } };
}

// What the page shows. Start and No, and nothing that would allow it again by itself.
export function askShape(c: Card) {
  return {
    id: c.id, kind: 'other' as const, title: 'Start a workflow?', command: c.text,
    actions: [{ id: 'start', label: 'Start', ok: true }, { id: 'no', label: 'No', ok: false }],
    flow: { build: c.build, review: c.review },
  };
}

export const cardsFor = (chat: string) => [...cards.values()].filter((c) => c.chat === chat).map(askShape);
export const cardOf = (id: string): Card | undefined => cards.get(id);

// Starts the checks for wants that have no card yet, and returns those jobs. A want already shown keeps its card; only what it asks now is noted, so a later change cannot slip into the run.
// host is this machine's list. An empty list clears that machine's cards, and no other machine's.
export function see(wants: Want[], factsOf: (w: Want) => Promise<Facts>, tell: (id: string, chat: string, why: string) => Promise<void>, host = '', extra?: { cannot?: (id: string, chat: string, why: string) => void; shown?: (id: string, chat: string) => void }): Promise<void>[] {
  const ids = new Set(wants.map((w) => w.id)), jobs: Promise<void>[] = [];
  for (const [id, c] of cards) if ((c.host || '') === host && !ids.has(id)) cards.delete(id);
  for (const id of [...held]) if (heldHost.get(id) === host && !ids.has(id)) { held.delete(id); heldHost.delete(id); }
  for (const w of wants) {
    const had = cards.get(w.id);
    if (had) { had.live = { text: w.text, build: w.build, review: w.review }; continue; }
    if (held.has(w.id) || preparing.has(w.id)) continue;
    preparing.add(w.id);
    jobs.push((async () => {
      try {
        const r = prepare(w, await factsOf(w));
        if (r.skip || r.local) { extra?.cannot?.(w.id, w.chat, r.why || 'This space is not there'); return; }
        if (r.why) { await tell(w.id, w.chat, r.why); held.add(w.id); heldHost.set(w.id, host); }
        else if (r.card && !cards.has(w.id)) { cards.set(w.id, r.card); extra?.shown?.(w.id, w.chat); }
      } catch (e) { await tell(w.id, w.chat, e instanceof Error ? e.message : 'It did not start').catch(() => {}); held.add(w.id); heldHost.set(w.id, host); }
      finally { preparing.delete(w.id); }
    })());
  }
  return jobs;
}
export function release(id: string) { held.delete(id); heldHost.delete(id); }

// A work tree is this project's if git lists it, even outside the folder. No list: refuse, do not guess the main space.
export function placeOf(cwd: string, project: { id: string; path: string } | null, trees: { id: string; path: string }[] | null): { space: string; root: string } | { why: string } | { skip: true } {
  if (!project) return { skip: true };
  if (!trees) return { why: 'This space is not there' };
  const w = trees.filter((t) => cwd === t.path || cwd.startsWith(t.path + '/')).sort((a, b) => b.path.length - a.path.length)[0];
  if (w) return { space: w.id, root: w.path };
  if (cwd === project.path) return { space: `${project.id}-main`, root: project.path };
  return { why: 'This space is not there' };
}

// What the chat is told, so a title, a no and a failure are not the same words.
export const toChat = (what: { no?: boolean; title?: string; id?: string; why?: string }): string => what.no ? 'The owner said no.' : what.id ? `Started: ${what.title ?? ''} (run ${what.id})` : `Not started: ${what.why || 'It did not start'}`;

// A press. start is set only when the text and both programs are the card's, the ask has not changed under it, and the press names that chat. A second call finds no card.
export interface Owed { host: string; id: string; chat: string; said: string; refuse?: boolean }
const owed = new Map<string, Owed>();
export const owedAnswers = (): Owed[] => [...owed.values()];
export function keepAnswer(a: Owed, send: (a: Owed) => Promise<void>): void {
  owed.set(a.id, a);
  void send(a).then(() => { if (owed.get(a.id) === a) owed.delete(a.id); }, () => {});
}
export function flushAnswers(send: (a: Owed) => Promise<void>): Promise<void> {
  return Promise.all([...owed.values()].map((a) => send(a).then(() => { if (owed.get(a.id) === a) owed.delete(a.id); }, () => {}))).then(() => {});
}
export const due = (had: { value: string; at: number } | undefined, value: string, now: number, every = 60000): boolean => !had || had.value !== value || now - had.at >= every;

export function onPress(id: string, p: Press): { said?: string; start?: Card; host?: string; chat?: string; changed?: boolean; other?: boolean; gone?: boolean } {
  const c = cards.get(id); if (!c) return { gone: true, said: 'That card is gone' };
  if (!p.chat || p.chat !== c.chat) return { other: true, said: "That card is another chat's" };
  const d = p.do.replace(/^action:/, '');
  if (d === 'no' || d === 'deny') { cards.delete(id); held.add(id); return { said: 'No', host: c.host, chat: c.chat }; }
  if (d !== 'start') return {};
  const same = p.text === c.text && p.build === c.build && p.review === c.review;
  const still = c.live.text === c.text && (!c.live.build || c.live.build === c.build) && (!c.live.review || c.live.review === c.review);
  if (!same || !still) {
    c.text = c.live.text; if (c.live.build) c.build = c.live.build; if (c.live.review) c.review = c.live.review;
    return { changed: true, said: 'It changed, look again', host: c.host, chat: c.chat };
  }
  cards.delete(id); held.add(id);
  return { start: c, host: c.host, chat: c.chat };
}
