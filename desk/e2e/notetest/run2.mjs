// node run.mjs <repeats> [task]: each task without (a) and with (b) the note, five at a time; a line a run in results-c.jsonl
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, rmSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { T, brainOf } from './tasks.mjs';

const H = import.meta.dirname;
const NOTE = `You run inside the Bakery, the owner's app. This chat is in the project shop, on the MacBook.
Search the brain before you investigate or build. Before you finish, save there only what a later chat could not read from the code: a decision, a cause, a trap.
The owner reads only this chat, not files. Keep it short.
Ask the owner before anything risky or hard to undo.
Stay in your own project. When the cause is in another one, say so and leave it alone.`;
const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'Bash(npm test:*)', 'Bash(node:*)', 'Bash(git:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Bash(grep:*)', 'Bash(sed:*)', 'mcp__brain__search_private', 'mcp__brain__get_private', 'mcp__brain__remember'];
// What a run is started with: five plain names, nothing of this shell's own.
const PLAIN = { HOME: homedir(), USER: userInfo().username, PATH: `${homedir()}/.local/bin:${join(process.execPath, '..')}:/opt/homebrew/bin:/usr/bin:/bin`, LANG: 'en_US.UTF-8', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };

const jobs = [];
for (let n = 1; n <= Number(process.argv[2] ?? 1); n++)
  for (const k of Object.keys(T)) if (!process.argv[3] || process.argv[3] === k)
    for (const arm of ['b']) jobs.push({ k, arm, n });

const one = async ({ k, arm, n }) => {
  const d = join(H, 'r2', `${k}-${arm}-${n}`), log = join(d, 'brain.jsonl'), cfg = join(d, 'mcp.json');
  rmSync(d, { recursive: true, force: true });
  execFileSync('sh', [join(H, 'make.sh'), d, k]);
  writeFileSync(cfg, JSON.stringify({ mcpServers: { brain: { command: process.execPath, args: [join(H, 'brain.mjs'), log] } } }));
  const args = ['-p', T[k].say, '--model', 'claude-sonnet-5-6', '--output-format', 'json', '--strict-mcp-config', '--mcp-config', cfg, '--permission-mode', 'acceptEdits', '--add-dir', '../shop-lib', '--no-session-persistence', '--max-budget-usd', '2',
    ...(arm === 'b' ? ['--append-system-prompt', NOTE] : []), '--allowedTools', ...TOOLS];
  const at = Date.now();
  const text = await new Promise((done) => {
    let t = '';
    const p = spawn('claude', args, { cwd: join(d, 'shop'), env: PLAIN, stdio: ['ignore', 'pipe', 'ignore'] }), stop = setTimeout(() => p.kill(), 360000);
    p.stdout.on('data', (x) => { t += x; });
    p.on('close', () => { clearTimeout(stop); done(t); });
  });
  let r = {};
  try { const j = JSON.parse(text); r = Array.isArray(j) ? j.findLast((x) => x.type === 'result') : j; } catch { /* it ended with no answer */ }
  const b = brainOf(log), say = String(r.result ?? ''), u = r.usage ?? {};
  let ok = false, why;
  try { ok = await T[k].ok(d, say); } catch (e) { why = String(e.message).slice(0, 120); }
  appendFileSync(join(H, 'results-c.jsonl'), JSON.stringify({ k, arm, n, ok, why, end: r.subtype ?? 'none', searched: b.some((x) => x.tool === 'search_private'), read: b.filter((x) => x.tool === 'get_private').length, saved: b.filter((x) => x.tool === 'remember').length,
    usd: r.total_cost_usd, turns: r.num_turns, out: u.output_tokens, inn: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), s: Math.round((Date.now() - at) / 1000), chars: say.length, denied: r.permission_denials?.length, text: say.slice(0, 1500) }) + '\n');
};
await Promise.all(Array.from({ length: 5 }, async () => { for (let j; (j = jobs.shift());) await one(j).catch((e) => console.error(j, e.message)); }));
console.log('ALL RUNS DONE');
