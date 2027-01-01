// Cards the Bakery tools put in a chat: one open question a chat. Open questions live in bakery-fence/asks.json, so a reload of the plugin keeps them.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ASK_WAIT = 9 * 60_000;
export interface AskCard { id: string; chat: string; title: string; question: string; answers: string[]; words: boolean; at: number; note?: string }
interface Pending extends AskCard { held?: true; key: string; answer?: string; finish?: (v: string) => void; told?: boolean }

const asks = new Map<string, Pending>();
const keyOf = (question: string, answers: string[], words: boolean) => JSON.stringify([question, answers, words]);
let home = '';
const fileOf = () => join(home, 'bakery-fence', 'asks.json');
const keep = () => {
  if (!home) return;
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
  const rows = [...asks.values()].map(({ finish, ...p }) => p);
  writeFileSync(fileOf() + '.new', JSON.stringify({ asks: rows }), { mode: 0o600 });
  renameSync(fileOf() + '.new', fileOf());
};
export function bindAsks(at: string) {
  home = at;
  try {
    const raw = existsSync(fileOf()) ? JSON.parse(readFileSync(fileOf(), 'utf8')) : { asks: [] };
    asks.clear();
    for (const p of Array.isArray(raw?.asks) ? raw.asks : []) if (p?.chat && p?.id) asks.set(String(p.chat), { ...p, finish: undefined });
  } catch { asks.clear(); }
}

export function asksOf(chat?: string): AskCard[] {
  return [...asks.values()].filter((p) => (p.answer === undefined || !!p.note) && (!chat || p.chat === chat)).map(({ id, chat, title, question, answers, words, at, note }) => ({ id, chat, title, question, answers, words, at, ...(note ? { note } : {}) }));
}

export function dropAsk(chat: string) {
  const p = asks.get(chat); if (p) { p.finish?.('The chat ended'); asks.delete(chat); keep(); }
}
export function tookAsk(chat: string) { asks.delete(chat); keep(); }
export function missedAsk(chat: string, note: string) {
  const p = asks.get(chat); if (!p) return;
  p.note = note; p.told = false; keep();
}

export async function askOwner(chat: string, title: string, question: string, answers: string[], words: boolean, wait = ASK_WAIT, signal?: AbortSignal, held = false): Promise<string> {   // held: the one who asks comes again for the answer, so nothing is said in the chat
  const key = keyOf(question, answers, words), had = asks.get(chat);
  if (had && had.key !== key && had.answer === undefined) throw new Error('One open question a chat');
  if (had && had.key === key && had.answer !== undefined && !had.note) { const a = had.answer; asks.delete(chat); keep(); return a; }
  const p: Pending = had && had.key === key ? had : { id: 'ask-' + randomBytes(16).toString('hex'), chat, title, question, answers, words, at: Date.now(), key, ...(held ? { held } : {}) };
  asks.set(chat, p); keep();
  if (p.answer !== undefined && !p.note) { const a = p.answer; asks.delete(chat); keep(); return a; }
  if (signal?.aborted) return 'still waiting, call again with the same words';
  return await new Promise<string>((done) => {
    const timer = setTimeout(() => { if (p.finish === finish) p.finish = undefined; done('still waiting, call again with the same words'); }, wait);
    timer.unref?.();
    const finish = (v: string) => { clearTimeout(timer); signal?.removeEventListener('abort', gone); done(v); };
    const gone = () => { if (p.finish === finish) p.finish = undefined; clearTimeout(timer); done('still waiting, call again with the same words'); };
    p.finish = finish;
    signal?.addEventListener('abort', gone, { once: true });
  });
}

export function answerAsk(id: string, chat: string, said: string): { idle?: { question: string; answer: string } } {
  const p = asks.get(chat); if (!p || p.id !== id) throw new Error('That question has ended');
  const text = said.trim(); if (!text) throw new Error('No answer');
  if (!p.words && !p.answers.includes(text) && text !== 'Dismissed') throw new Error('Not one of the answers');
  p.answer = text; delete p.note;
  if (p.finish) { const f = p.finish; p.finish = undefined; asks.delete(chat); keep(); f(text); return {}; }
  if (p.held) { keep(); return {}; }
  if (p.told) return {};
  p.told = true; keep();
  return { idle: { question: p.question, answer: text } };
}
