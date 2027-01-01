// What is behind the rights read:checks and read:check-lines (apps.ts): the tests and builds that agents ran in their chats, and the check steps of workflows. It reads what the engine and the runs hold already, and starts nothing.
// "passed" is said only when the engine told an exit of 0 AND the command cannot hide a failure (a pipe, `; echo`, `|| true` can). Whatever is not certain is "unsure".
// A command goes out as its name alone. Lines go out by a right of their own, of failed ones only, and cleaned here: an app gets nothing it would have to clean itself.
import { basename } from 'node:path';
import { redact } from '../node/redact.ts';

export type State = 'running' | 'passed' | 'failed' | 'unsure';
export interface Check { id: string; name: string; space: string; state: State; at: number; chat: string }   // chat: '' for a step of a workflow
export interface Lines { lines: string[]; cut: boolean }   // cut: some were left out
interface Found extends Check { out: string }
export const MOST = 100, LINES = 12, CHATS = 40, WIDE = 120;   // WIDE: a workflow's terminal breaks its lines there (flows.ts)

// ---- a command in its parts
const WORK = /(^|[:._-])(tests?|checks?|lint|build|types?|typecheck|tsc|verify|e2e|spec|smoke)([:._-]|$)/, FILE = /(^|[-_.])(tests?|checks?|lint|build|verify|smoke|e2e|spec)([-_.]|$)/;
const TOOLS = new Set(['vitest', 'jest', 'mocha', 'ava', 'tsc', 'eslint', 'mypy', 'pytest', 'tox', 'nox', 'flake8', 'pylint', 'pyright', 'ctest', 'ninja', 'xcodebuild', 'rspec', 'phpunit', 'shellcheck', 'rollup', 'esbuild', 'webpack', 'oxlint']);
const SUBS: Record<string, string[]> = { cargo: ['test', 'build', 'check', 'clippy', 'nextest'], go: ['test', 'build', 'vet'], swift: ['test', 'build'], dotnet: ['test', 'build'], deno: ['test', 'check', 'lint'], bun: ['test', 'build'], vite: ['build'], next: ['build', 'lint'], playwright: ['test'], cypress: ['run'], biome: ['check', 'ci', 'lint'], ruff: ['check'], docker: ['build'], 'golangci-lint': ['run'], terraform: ['validate'], helm: ['lint'], mvn: ['test', 'package', 'verify', 'install'] };
const CALM = new Set(['cd', 'export', 'set', 'echo', 'printf', ':', 'mkdir', 'pwd', 'date']);   // beside a check these are not what failed
const ODD = new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'function', '!', '{', '}', '[[', 'exit', 'return', 'trap', 'eval', 'exec', 'alias', 'source', '.', 'break', 'continue', 'unset', 'wait']);   // with one of these the exit says nothing certain
const SOFT = /^--(if-present|exit-zero|ignore-errors|fail-never|exit-0)$|failure\.ignore/;
const NOT = new Set(['--help', '-h', '--version', '--dry-run', '--list', '-list', '--listTests', '--showConfig', '--collect-only', '--co', '--no-run', '-showBuildSettings']);

type Part = { words: string[]; end: string };
// The words of each part and what ends it. null: it is written in a way this does not follow.
function parts(command: string): Part[] | null {
  let text = command, before = ''; while (text !== before) { before = text; text = text.replace(/(?<!<)<<-?[ \t]*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n(?:[\s\S]*?\n)??[ \t]*\2[ \t]*(?=\n|$)/, '$3'); }   // what a heredoc holds is no command
  if (/(?<!<)<<(?!<)/.test(text)) return null;
  const all: Part[] = []; let words: string[] = [], w = '', open = false, quote = '', deep = 0;
  const word = () => { if (open) words.push(w); w = ''; open = false; }, part = (end: string) => { word(); if (words.length || (end !== '\n' && end !== '')) all.push({ words, end }); words = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!, two = text.slice(i, i + 2);
    if (quote === '"' && two === '$(') { let d = 1, k = i + 2; for (; k < text.length && d; k++) d += text[k] === '(' ? 1 : text[k] === ')' ? -1 : 0; const inner = text.slice(i, k); if (d || /["'`\\]/.test(inner)) return null; w += inner; i = k - 1; continue; }   // quotes in quotes: not followed
    if (quote) { if (c === quote) quote = ''; else if (c === '\\' && quote === '"') w += text[++i] ?? ''; else w += c; continue; }
    if (c === '\\') { if (text[i + 1] !== '\n') { w += text[i + 1] ?? ''; open = true; } i++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; open = true; continue; }
    if (deep || two === '$(' || two === '<(' || two === '>(') { if (c === '(') deep++; else if (c === ')') deep--; w += c; open = true; if (two === '$(' || (!deep && c !== ')')) { if (c !== '(') { w += '('; i++; deep++; } } continue; }
    if (c === '(' || c === ')') return null;
    if (c === '#' && !open) { while (i + 1 < text.length && text[i + 1] !== '\n') i++; continue; }
    if (two === '&&' || two === '||') { part(two); i++; continue; }
    if (two === '|&') { part('|'); i++; continue; }
    if (c === '&' && (text[i + 1] === '>' || /[<>]$/.test(w))) { w += c; open = true; continue; }
    if (c === '\n' && !open && !words.length && all.length && /^(&&|\|\|?)$/.test(all.at(-1)!.end)) continue;
    if (c === ';' || c === '|' || c === '&' || c === '\n') { part(c); continue; }
    if (/\s/.test(c)) word(); else { w += c; open = true; }
  }
  if (quote || deep) return null; part(''); return all;
}

const loose = (words: string[]): string[] => words.filter((w, i) => !/^\d*(>>?|<|&>>?)/.test(w) && !/^\d*(>>?|<|&>>?)$/.test(words[i - 1] ?? ''));
interface Named { name: string; sure: boolean; other: boolean }   // other: when it fails, it is this check that failed
const only = (s: string): string => { const n = basename(s).slice(0, 40); return /^[\w.:-]+$/.test(n) && !random(n) && redact(n) === n ? n : ''; };
// The name of the check a part is, or null. any: it is a check whatever it is called, since a workflow says so.
function named(given: string[], any: boolean): Named | null {
  let l = loose(given), sure = true;
  for (;;) {   // what only stands in front
    const w = l[0] ?? '', n = basename(w);
    if (/^[A-Za-z_]\w*=/.test(w)) { l = l.slice(1); continue; }
    if (['env', 'time', 'command', 'nohup', 'caffeinate', 'sudo', 'nice', 'timeout', 'gtimeout', 'heavy', 'npx', 'bunx', 'uvx'].includes(n)) { l = l.slice(1); while (l[0] && (/^-/.test(l[0]) || (n !== 'npx' && /^\d+[smh]?$/.test(l[0])))) l = l.slice(1); continue; }
    if (n === 'xcrun') { l = l.slice(1); while (/^-/.test(l[0] ?? '')) l = l.slice(/^--?(sdk|toolchain)$/.test(l[0]!) ? 2 : 1); continue; }
    if (['pnpm', 'yarn', 'npm', 'uv', 'poetry', 'bundle'].includes(n) && ['exec', 'dlx', 'x'].includes(l[1] ?? '')) { l = l.slice(2); if (l[0] === '--') l = l.slice(1); continue; }
    if (['uv', 'poetry'].includes(n) && l[1] === 'run') { l = l.slice(2); continue; }
    break;
  }
  const head = basename(l[0] ?? ''), rest = l.slice(1); if (!head) return null;
  if (rest.some((w) => NOT.has(w))) return null;
  if (rest.some((w) => SOFT.test(w)) || (head === 'make' && rest.some((w) => /^-[a-z]*[in]/.test(w))) || (head === 'mvn' && rest.includes('-fn'))) sure = false;
  if (['sh', 'bash', 'zsh'].includes(head)) {
    const c = rest.findIndex((w) => /^-[a-z]*c$/.test(w));
    if (c >= 0) { const inner = read(rest[c + 1] ?? '', any); return inner.length ? { name: inner.map((x) => x.name).join(', ').slice(0, 80), sure: sure && inner.length === 1 && inner[0]!.zero, other: inner.length === 1 && inner[0]!.other } : null; }
  }
  const NEXT = /^(--prefix|-C|--cwd|--dir|-w|--workspace|--filter|-F|--project|-p|-f|--file|-j)$/, bare = rest.filter((w, i) => !/^-/.test(w) && !/^[\w.]+=/.test(w) && !NEXT.test(rest[i - 1] ?? '')), first = bare[0] ?? '', hit = (s = '') => ({ name: `${head}${s ? ` ${s}` : ''}`, sure, other: true });
  if (['npm', 'pnpm', 'yarn', 'bun'].includes(head)) {
    const run = first === 'run' || first === 'run-script', what = run ? bare[1] ?? '' : first;
    if (what === 't' && head === 'npm') return hit('test');
    if (WORK.test(what) && (run || head !== 'npm' || what === 'test') && only(what)) return hit(`${run ? 'run ' : ''}${only(what)}`);
  }
  if (head === 'node' && rest.includes('--test')) return hit('--test');
  if (/^python[\d.]*$/.test(head) && ['pytest', 'unittest', 'mypy', 'build', 'tox'].includes(rest[rest.indexOf('-m') + 1] ?? '') && rest.includes('-m')) return hit(`-m ${rest[rest.indexOf('-m') + 1]}`);
  if (Object.hasOwn(SUBS, head) && SUBS[head]!.includes(first)) return hit(first);
  if (head === 'cmake' && rest.includes('--build')) return hit('--build');
  if (head === 'prettier' && rest.some((w) => w === '--check' || w === '-c')) return hit('--check');
  if (TOOLS.has(head)) return hit();
  if (['make', 'just', 'rake', 'gradle', 'gradlew', 'turbo', 'nx'].includes(head)) { const t = bare.find((w) => WORK.test(w) && only(w)); if (t) return hit(only(t)); if (head === 'make' && !first) return hit(); }
  const script = ['sh', 'bash', 'zsh', 'node', 'python', 'python3', 'bun', 'deno', 'tsx'].includes(head) ? rest.find((w) => !/^-/.test(w) && /\.\w+$/.test(w)) ?? '' : /\//.test(l[0]!) || /\.(sh|m?[jt]s|py)$/.test(l[0]!) ? l[0]! : '';
  if (script && FILE.test(basename(script)) && only(script)) return { name: script === l[0] ? only(script) : `${head} ${only(script)}`, sure, other: true };
  return any && !CALM.has(head) ? { name: only(head) || 'sh', sure, other: true } : null;
}

// Each check in a command, by its name. zero: an exit of 0 of the whole proves that it passed. other: an exit that is not 0 proves that it failed.
export function read(command: string, any = false): { name: string; zero: boolean; other: boolean }[] {
  if (command.length > 20000) return [];
  const l = parts(command);
  if (!l) { const found = command.split(/[\n;|&(){}`]+/).map((s) => named(s.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/^['"]|['"]$/g, '')), false)).find(Boolean); return found ? [{ name: found.name, zero: false, other: false }] : any ? [{ name: 'sh', zero: false, other: false }] : []; }
  const odd = l.some((p) => ODD.has(p.words[0] ?? '')), away = l.some((p) => p.end === '&'), lines: Part[][] = [[]];
  for (const p of l) { lines.at(-1)!.push(p); if ([';', '\n', '&'].includes(p.end)) lines.push([]); }
  const full = lines.filter((g) => g.some((p) => p.words.length));
  const whole = any && !read(command).length;   // a workflow says it is a check: any name, when none is known here
  return full.flatMap((g, i) => {
    const got = g.map((p) => named(ODD.has(p.words[0] ?? '') ? p.words.slice(1) : p.words, whole)), checks = got.filter((x) => x !== null); if (!checks.length) return [];
    const clear = !odd && !away && i === full.length - 1 && g.every((p) => !['||', '|'].includes(p.end));   // only && between them, and nothing after
    return [{ name: [...new Set(checks.map((x) => x.name))].join(', ').slice(0, 80), zero: clear && checks.every((x) => x.sure), other: clear && g.every((p, k) => got[k]?.other ?? (CALM.has(p.words[0] ?? '') || p.words.every((w) => /^[A-Za-z_]\w*=/.test(w)))) }];
  });
}

// ---- the last lines of a failed one, for a page
// A run of letters and digits that no one would write by hand: a key, a hash, base64.
function random(s: string): boolean {
  if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(s)) return true;
  for (const [run] of s.matchAll(/[A-Za-z0-9+=]{16,}/g)) {
    if (run.length >= 32 && !/^[A-Za-z][a-z]+([A-Z][a-z]+)+$/.test(run)) return true;   // thisIsTheNameOfATest
    const turns = run.replace(/[A-Za-z]+/g, 'a').replace(/\d+/g, '0').length, big = (run.match(/[A-Z]/g) ?? []).length / run.length;
    if (turns >= 4 || (/^[0-9a-f]{20,}$/i.test(run) && /\d/.test(run)) || (run.length >= 20 && big > 0.3 && big < 0.7)) return true;
  }
  for (const [run] of s.matchAll(/[A-Za-z0-9_-]{28,}/g)) if ((run.match(/\d/g) ?? []).length >= 5 && /[A-Za-z]/.test(run)) return true;
  return false;
}
const NAMES = 'pass(?:word|phrase|wd|code)|secret|credential|api[_ -]?key|private[_ -]?key|access[_ -]?key|token|bearer|authorization|cookie|mnemonic|(?:seed|recovery|backup)[_ -]?(?:phrase|word|code|key)|\\bpin\\b|\\bpwd\\b';
const SHORT = '(?:pass|pw|pwd|auth|key|cred|otp)s?(?:[_-]\\w+|\\d+)?', SHUT = '["\'`\\]\\\\]*\\s*';   // SHORT: words that tests use too, so they count only with a : or = after them
const COUNT = '(?!(?<=pass["\']?\\s*[:=]\\s*)\\d{1,4}%?\\s*(?:$|[,;)}\\]|(]))';   // pass: 12
const TELLS = new RegExp(`(?:${NAMES})[\\w-]*${SHUT}(?:is|was|[:=]|=>)+\\s*\\S|${SHORT}${SHUT}(?:[:=]|=>)+\\s*${COUNT}\\S|--?[\\w-]*(?:${NAMES})[\\w-]*\\s+\\S|(?:^|\\s)--?(?:\\w+-)*${SHORT}\\s+\\S`, 'i');
const ASKS = new RegExp(`(?:${NAMES})[\\w-]*${SHUT}(?:is|was|[:=]|=>)?\\s*$|${SHORT}${SHUT}(?:[:=]|=>)+\\s*$`, 'i');
export function lastLines(out: string): Lines {
  const end = out.length > 200_000 ? out.slice(-200_000).replace(/^[^\n]*/, '') : out, text = redact(end.replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b\[[0-?]*[ -/]*[@-~]|\u001b[@-_]/g, '').replace(/\r+\n/g, '\n').replace(/[^\n]*\r/g, '')).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '');
  const all = text.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
  const secret = (l: string): boolean => l.includes('[REDACTED:') || /-----(BEGIN|END)/.test(l) || random(l) || TELLS.test(l) || /:\/\/[^\s/]*@/.test(l);
  const bad = all.map((l, i) => secret(l) || ASKS.test(all[i - 1] ?? '') || /\[REDACTED:[^\]]*\]$/.test(all[i - 1] ?? ''));
  for (let i = 0; i < all.length - 1; i++) if (all[i]!.length === WIDE && (bad[i] || bad[i + 1] || secret(redact(all[i]! + all[i + 1]!)))) bad[i] = bad[i + 1] = true;
  const bit = (l: string) => /^[A-Za-z0-9+/=_-]{3,}$/.test(l.trim());   // the rest of a key that was cut in lines
  for (let i = 1; i < all.length; i++) if (bad[i - 1] && bit(all[i]!)) bad[i] = true;
  for (let i = all.length - 2; i >= 0; i--) if (bad[i + 1] && bit(all[i]!) && !/^[A-Z]?[a-z]+$/.test(all[i]!.trim())) bad[i] = true;
  const from = Math.max(0, all.length - LINES), kept = all.slice(from).filter((_, i) => !bad[from + i]);
  return { lines: kept.map((l) => l.replace(/(\/Users|\/home)\/[^/\s]+/g, '~').slice(0, 200)), cut: bad.slice(from).some(Boolean) };
}

// ---- from a chat
const say = (v: unknown): string => (typeof v === 'string' ? v : Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : typeof x?.text === 'string' ? x.text : '')).join('\n') : '');
// The exit of a call that ended, and its words. null: nobody told it.
function exitOf(it: any, program: string): { exit: number | null; out: string } {
  const d = it.detail ?? {}, out = say(d.output);
  if (it.status === 'canceled') return { exit: null, out };
  if (Number.isInteger(d.exitCode)) return { exit: d.exitCode, out };
  if (program !== 'claude') return { exit: null, out };   // the others leave the number out without saying why
  // Claude tells no number. A call that failed says it in its first line; one it refused, or that ran out of time, does not
  if (it.status === 'failed') { const why = say(it.error?.content ?? it.error?.message ?? it.error), m = /^(?:Error: )?Exit code (\d+)\b/.exec(why.trim()); return m && Number(m[1]) ? { exit: Number(m[1]), out: why.trim().slice(m[0].length) } : { exit: null, out: '' }; }
  return { exit: it.status === 'completed' && !/^Command (running in|was .{0,40}) ?background|moved to the background|timed out/im.test(out) ? 0 : null, out };
}
export function inChat(a: { id: string; program: string; working: boolean; going: string[]; space: string }, entries: any[]): Found[] {
  const ends = new Map<string, any>(); for (const e of entries) { const it = e?.item; if (it?.type === 'tool_call' && it.name === 'task_notification' && it.metadata?.toolUseId) ends.set(String(it.metadata.toolUseId), it); }
  return entries.flatMap((e) => {
    const it = e?.item; if (it?.type !== 'tool_call' || it.detail?.type !== 'shell' || typeof it.detail.command !== 'string') return [];
    const found = read(it.detail.command); if (!found.length) return [];
    const id = String(it.callId ?? e.seqStart), at = Date.parse(e.timestamp) || 0; let running = it.status === 'running' && a.working, { exit, out } = it.status === 'running' ? { exit: null, out: '' } : exitOf(it, a.program);
    const task = /background with ID: ([\w-]+)/i.exec(out)?.[1];
    if (a.program === 'claude' && task) { const end = ends.get(id), m = /exit code (\d+)/i.exec(`${end?.detail?.label ?? ''} ${end?.error?.message ?? ''}`); out = ''; exit = m ? Number(m[1]) : null; running = !end && a.going.includes(task); }   // what it wrote is in a file, which nobody here opens
    return found.map((c, i): Found => ({ id: `${a.id}:${id}:${i}`, name: c.name, space: a.space, at, chat: a.id, state: running ? 'running' : exit === 0 && c.zero ? 'passed' : exit !== null && exit !== 0 && c.other ? 'failed' : 'unsure', out }));
  });
}
// ---- from a workflow: a step that is a check, in each of its rounds. The run keeps its last lines and whether it was 0
export function inRun(r: { id: string; recipe?: { id: string; kind: string; command?: string }[]; parts: { step: string; round: number; state: string; at: number; end?: number; out?: string; words: string }[] }, space: string): Found[] {
  return r.parts.flatMap((p) => {
    const s = r.recipe?.find((x) => x.id === p.step); if (s?.kind !== 'check' || !s.command) return [];
    const c = read(s.command, true), sure = c.length === 1 && c[0]!.zero;
    return [{ id: `${r.id}:${p.step}:${p.round}`, name: c.map((x) => x.name).join(', ').slice(0, 80) || 'sh', space, at: p.end ?? p.at, chat: '', out: p.words, state: p.state === 'running' ? 'running' : p.out === 'pass' ? (sure ? 'passed' : 'unsure') : p.out === 'again' && p.words !== 'The command was stopped' ? 'failed' : 'unsure' }];
  });
}

// ---- all of them, newest first. A chat is read again only when it moved
export interface From { chats(): Promise<{ id: string; program: string; working: boolean; going: string[]; touched: number; space: string }[]>; read(id: string): Promise<any[]>; runs(): Promise<Found[]> | Found[] }
export function resultsBook(o: From, now = Date.now) {
  const had = new Map<string, { of: string; at: number; found: Found[] }>(); let list: Promise<Found[]> | null = null, asked = 0;
  const look = async (): Promise<Found[]> => {
    const chats = (await o.chats()).sort((a, b) => b.touched - a.touched).slice(0, CHATS), left = [...chats];
    for (const id of had.keys()) if (!chats.some((c) => c.id === id)) had.delete(id);
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let c = left.shift(); c; c = left.shift()) {
        const of = JSON.stringify([c.touched, c.working, c.going, c.space]), was = had.get(c.id); if (was?.of === of && !c.working) continue;
        try { had.set(c.id, { of, at: now(), found: inChat(c, await o.read(c.id)) }); } catch { /* its machine is away: what it said before stands */ }
      }
    }));
    return [...chats.flatMap((c) => had.get(c.id)?.found ?? []), ...await o.runs()].sort((a, b) => b.at - a.at).slice(0, MOST);
  };
  const all = () => { if (!list || now() - asked > 5000) { asked = now(); const p = look(); list = p; p.catch(() => { if (list === p) list = null; }); } return list; };
  return {
    checks: async (): Promise<Check[]> => (await all()).map(({ out: _, ...c }) => c),
    lines: async (): Promise<Record<string, Lines>> => Object.fromEntries((await all()).filter((c) => c.state === 'failed').map((c) => [c.id, lastLines(c.out)])),
  };
}
export const spaceName = (project: string, title: string, root: string, cwd: string): string => { const clean = (s: string) => { const n = redact(s.replace(/[\u0000-\u001f\u007f]+/g, ' ')).trim().slice(0, 60); return random(n) ? '' : n; }, own = !root || cwd === root || cwd.startsWith(`${root}/`) ? '' : clean(basename(cwd)); return [clean(title) || project, own].filter(Boolean).join(' / '); };
