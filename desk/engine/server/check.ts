// The check command of a project: when a helper says it is done, the engine runs it in the helper's own fence before the lead hears of it (done.ts, seal). None is set by default.
// Only the owner sets it, through the desk: it is kept in bakery-fence, which is shut for every fenced chat, and no tool of a chat reads or changes it.
// ponytail: a green check is as good as the tests on that branch. The helper may have changed those too, so it is no review.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { redact } from './redact.ts';

export const SECONDS = 1800, WAIT = 2 * 3600_000;   // how long it may run, and how long with the time it waits for its turn (heavy)
export interface Checked { how: 'passed' | 'failed' | 'not run'; why?: string; passed?: number; failed?: number; skipped?: number; names: string[]; tail: string }

const file = (home: string) => join(home, 'bakery-fence', 'checks.json');
const all = (home: string): Record<string, string> => { try { const v = JSON.parse(readFileSync(file(home), 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
export const commandOf = (home: string, project: string): string => { const v = all(home); return Object.hasOwn(v, project) && typeof v[project] === 'string' ? v[project] : ''; };
export function setCommand(home: string, project: string, command: string) {
  const v = all(home), c = command.trim(); if (c.length > 2000 || c.includes('\0')) throw new Error('That command is too long');
  if (c) v[project] = c; else delete v[project];
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 }); writeFileSync(file(home) + '.new', JSON.stringify(v), { mode: 0o600 }); renameSync(file(home) + '.new', file(home));
}

// The exit code decides. The counts and names are read from what node, bun, pytest, jest and vitest print at their end; another program's are left out.
export function resultOf(code: number | null, raw: string): Checked {
  const lines = redact(raw.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '')).split('\n').map((l) => l.trimEnd()), count = (word: string): number | undefined => {
    for (const l of [...lines].reverse()) { const m = new RegExp(`^(?:ℹ|#) ${word}(?:ped)? (\\d+)$`).exec(l) ?? new RegExp(`(?:^|[\\s:,=|(])(\\d+) ${word}(?:ed|ped)?(?=$|[\\s,|)])`).exec(l); if (m) return Number(m[1]); }
    return undefined;
  };
  const names = [...new Set(lines.flatMap((l) => { const m = /^\s*(?:✖|✗|×|\(fail\)|not ok \d+ -|FAILED|FAIL) (.+)$/.exec(l); return m && m[1] !== 'failing tests:' ? [m[1]!.replace(/ [([][\d.]+ ?m?s[)\]]$/, '').replace(/\s+/g, ' ').trim().slice(0, 120)] : []; }))];
  const at = { passed: count('pass'), failed: count('fail'), skipped: count('skip'), names, tail: lines.filter(Boolean).slice(-20).join('\n').slice(-2000) };
  if (code === 126 || code === 127) return { ...at, how: 'not run', why: 'its command did not start' };
  if (/sandbox_apply: Operation not permitted/.test(raw) && code !== 0) return { ...at, how: 'not run', why: 'it needs a fence of its own, and none starts inside another' };
  if (code === 0) return { ...at, how: 'passed' };
  return { ...at, how: 'failed', why: code === 124 ? `it took longer than ${SECONDS / 60} minutes` : names.length ? undefined : `exit ${code ?? 'by a signal'}` };
}
export const notRun = (why: string): Checked => ({ how: 'not run', why, names: [], tail: '' });

const MOST = 10;
export function lineOf(c: Checked, commit: string): string {
  const n = [c.failed ? `${c.failed} failed` : '', c.passed !== undefined ? `${c.passed} passed` : '', c.skipped ? `${c.skipped} skipped, so not run` : ''].filter(Boolean).join(', '), at = commit ? ` at ${commit.slice(0, 9)}` : '';
  if (c.how === 'not run') return `Its check was not run: ${c.why}.`;
  if (c.how === 'passed') return `Its check passed${at}${n ? `: ${n}` : ''}.`;
  return `Its check failed${at}: ${[c.why, n].filter(Boolean).join(', ') || 'exit not 0'}.${c.names.length ? ` Failed: ${c.names.slice(0, MOST).join('; ')}${c.names.length > MOST ? `; and ${c.names.length - MOST} more` : ''}.` : ''}`;
}
