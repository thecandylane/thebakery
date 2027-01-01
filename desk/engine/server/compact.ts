// Every chat of the Bakery compacts at this many tokens, or at a higher number the owner chose for it. It is set as a chat's program starts, never in the owner's own settings, and it wins over them.
// A start is not told the model. Claude Code, Codex and Oh My Pi each take a number above the model's window as the window's own limit, so a smaller model keeps its own.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

export const COMPACT_AT = 200_000, CLAUDE_AT = 300_000;   // Claude Code starts at about 47,000 (tools, rules, skills), so it gets more room
// Claude Code keeps 33,000 of the window it is given in reserve and compacts there: its own /context says "Autocompact buffer 33k" (2.1.354, at 233k, 1m and 200k).
// So it is given that much more. A model with a 200k window stays at its own limit, 167,000.
export const CLAUDE_KEEPS = 33_000;
// Grok takes only a share of a window the start does not know, OpenCode no token count, and Pi has nothing per start: they keep their own.
// The owner's choice for one chat is a level, not a number, so it goes along when the chat is handed to another program.
export const LEVELS = ['Normal', 'Higher', 'Highest'] as const;
const SET: [string, [number, number, number]][] = [['claude', [CLAUDE_AT, 500_000, 800_000]], ['codex', [COMPACT_AT, 350_000, 700_000]], ['omp', [COMPACT_AT, 350_000, 700_000]]];
const numbers = (program: string) => SET.find(([k]) => program === k || program.startsWith(`${k}-`))?.[1];
export const atLevel = (program: string, level = 0): number | undefined => numbers(program)?.[level];
export const compactAt = (program: string): number | undefined => atLevel(program);
// Where a chat that runs compacts: the number its program was started with. A later choice counts from the next start.
export const runsAt = (program: string, own?: { at?: number }): number | undefined => (numbers(program) ? own?.at ?? atLevel(program) : undefined);
// What a chat may choose, by its model's window. Claude Code keeps its reserve of it, and Codex goes no higher than nine tenths; Oh My Pi is held to the same. A window nobody knows holds nothing above Normal.
export function offers(program: string, window?: number): { level: number; name: string; at: number }[] {
  const most = window ? (program.startsWith('claude') ? window - CLAUDE_KEEPS : Math.floor(window * 0.9)) : 0;
  return (numbers(program) ?? []).flatMap((n, level) => (!level ? [{ level, name: LEVELS[level]!, at: most ? Math.min(n, most) : n }] : n <= most ? [{ level, name: LEVELS[level]!, at: n }] : []));
}

// The choices, kept in the engine's home, which no fence opens. at: the number the chat's program was last started with. files: what was written for Oh My Pi, to go with the chat.
export interface Own { level: number; at?: number; files?: string[] }
const bookFile = (home: string) => join(home, 'bakery-fence', 'compact.json');
export function ownBook(home: string): Record<string, Own> { try { return JSON.parse(readFileSync(bookFile(home), 'utf8')); } catch { return {}; } }
function keepBook(home: string, book: Record<string, Own>): void {
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
  writeFileSync(bookFile(home) + '.new', JSON.stringify(book), { mode: 0o600 }); renameSync(bookFile(home) + '.new', bookFile(home));
}
const isChat = (id: string) => /^[A-Za-z0-9_-]{1,200}$/.test(id);
export const levelOf = (home: string, chat: string): number => ownBook(home)[chat]?.level ?? 0;
export function setLevel(home: string, chat: string, level: number): void {
  if (!isChat(chat) || !Number.isInteger(level) || !LEVELS[level]) throw new Error('No such choice');
  const book = ownBook(home); book[chat] = { ...book[chat], level }; keepBook(home, book);
}
// A program of this chat starts, with this number, or with none when the Bakery does not set it.
export function noteStart(home: string, chat: string, s: Start): void {
  const book = ownBook(home), had = book[chat]; if (!isChat(chat) || (!had && !s.at)) return;
  const files = [...new Set([...(had?.files ?? []), ...(s.file ? [s.file] : [])])];
  book[chat] = { level: had?.level ?? 0, ...(s.at ? { at: s.at } : {}), ...(files.length ? { files } : {}) }; keepBook(home, book);
}
export function dropOwn(home: string, chat: string): void {
  const book = ownBook(home), had = book[chat]; if (!had) return;
  // the book first: once its file is gone, nothing knows the chat any more
  delete book[chat]; keepBook(home, book);
  for (const f of had.files ?? []) try { rmSync(f, { force: true }); } catch { /* it stays: one number only */ }
}

export interface Start { env?: Record<string, string>; wrap?: [string, ...string[]]; at?: number; file?: string }
// kind: the program as the fence knows it. dir: a folder the program may read, for the file Oh My Pi is pointed at. chat: '' for a helper of Paseo's own, which is never archived.
export function compactStart(kind: string, env: Record<string, string> = {}, dir: () => string, own = process.env.PI_CONFIG_FILES, { level = 0, chat = '' } = {}): Start {
  const n = atLevel(kind, level) ?? atLevel(kind);
  // its own words: in its asking modes Claude asks the owner before each tool of the Bakery. bakery_past only reads this chat, so that one, by its whole name, needs no card
  if (kind === 'claude') return { at: n, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(n! + CLAUDE_KEEPS) }, wrap: ['/bin/sh', '-c', 'exec "$@" --allowedTools mcp__paseo__bakery_past', 'sh'] };
  // after the program's own words: [sh, …, codex, app-server] becomes `codex app-server -c …`
  if (kind === 'codex') return { at: n, wrap: ['/bin/sh', '-c', `exec "$@" -c model_auto_compact_token_limit=${n}`, 'sh'] };
  if (kind === 'omp') {
    // a file for each chat: two chats of one folder may have different numbers
    const at = dir(), file = join(at, isChat(chat) ? `omp-compact-${chat}.yml` : 'omp-compact.yml');
    mkdirSync(at, { recursive: true });
    // the folder may be one a fenced program writes in: a link it left there is taken away, never written through
    rmSync(file, { force: true });
    writeFileSync(file, `compaction:\n  thresholdTokens: ${n}\n`, { flag: 'wx', mode: 0o600 });
    return { at: n, file, env: { PI_CONFIG_FILES: [env.PI_CONFIG_FILES ?? own, file].filter(Boolean).join(delimiter) } };
  }
  return {};
}
