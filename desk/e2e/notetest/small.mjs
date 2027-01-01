// Five read-only jobs against this checkout, with the same task for each model.
// The caller names the models to measure. Token usage comes from the CLI result, as in run2.mjs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chooseSmall, keepSmall } from '../../engine/server/small.ts';

const [lead = 'sonnet', small = 'haiku'] = process.argv.slice(2), cwd = resolve(import.meta.dirname, '../../..');
const home = mkdtempSync(join(tmpdir(), 'small-bench-')), log = join(home, 'checks.log');
const run = (...args) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8' });
writeFileSync(log, run('--test', 'desk/limits.check.ts'));
keepSmall(home, { program: 'claude/' + small, out: {} });
const cases = [
  { name: 'Find', prompt: 'Find the function that formats a Bakery helper completion report and the file that persists its delivery. Name the two files and functions.', ok: (s) => /helpers\.ts/.test(s) && /helperEnded/.test(s) && /tell\.ts/.test(s) && /recordReport/.test(s) },
  { name: 'Checks', prompt: 'Run node --test desk/engine/note.check.ts desk/engine/helpers.check.ts and say the number of passed and failed tests.', ok: (s) => /\b9\b/.test(s) && /\b0\b/.test(s) },
  { name: 'Reproduce', prompt: 'Run node --test --test-name-pattern="fenced chat refuses a picture" desk/engine/tools.check.ts to reproduce rejection of a picture outside its space. Say the exact error text expected by the check.', ok: (s) => /outside this space/.test(s) },
  { name: 'Callers', prompt: 'List the files under desk/engine/server that import projectAt from tools.ts or call it in tools.ts.', ok: (s) => /helpers\.ts/.test(s) && /tell\.ts/.test(s) && /tools\.ts/.test(s) },
  { name: 'Log', prompt: 'Read the test log at ' + log + '. Say the number of tests and failures and which timezone-related check the suite ran.', ok: (s) => /\b10\b/.test(s) && /\b0\b/.test(s) && /zone|daylight/i.test(s) },
];
function trial(job, useSmall) {
  const model = (useSmall ? chooseSmall(home, 'claude/' + lead).program : 'claude/' + lead).slice('claude/'.length);
  const text = job.prompt + (useSmall ? '\n\nSmall job: look, find or test only. Do not edit files. Report in 150 words at most.' : '');
  const args = ['-p', text, '--model', model, '--output-format', 'json', '--restricted', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--permission-mode', 'default', '--tools', 'Read,Glob,Grep,Bash', '--allowedTools', 'Read', 'Glob', 'Grep', 'Bash(node --test:*)',
    '--no-session-persistence', '--max-budget-usd', '0.25', '--add-dir', home];
  return new Promise((done) => {
    const child = spawn('claude', args, { cwd, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' } });
    let output = '';
    const stop = setTimeout(() => child.kill(), 90000);
    child.stdout.on('data', (b) => { output += b; });
    child.on('error', () => { clearTimeout(stop); done({ job: job.name, model, small: useSmall, result: 'could not start' }); });
    child.on('close', (code) => {
      clearTimeout(stop);
      try {
        const r = JSON.parse(output), u = r.usage ?? {};
        const input = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        const answer = String(r.result ?? '');
        const why = String(r.result ?? '') + ' ' + (Array.isArray(r.errors) ? r.errors.join(' ') : '');
        const blocked = /login|sign.in|authenticat|api.key|unauthorized/i.test(why) ? 'sign-in unavailable' : /network|connection|proxy|connect|fetch|socket|permission|EPERM/i.test(why) ? 'network or fence unavailable' : /model.*(invalid|unavailable|not found)|unknown model/i.test(why) ? 'model unavailable' : r.subtype ?? 'unknown';
        done({ job: job.name, model, small: useSmall, result: code || r.is_error ? 'no answer' : job.ok(answer) ? 'right' : 'wrong', ...(code || r.is_error ? { blocked } : {}), input, output: u.output_tokens, usd: r.total_cost_usd });
      } catch { done({ job: job.name, model, small: useSmall, result: 'no answer', exit: code }); }
    });
  });
}
try {
  const pair = async (job) => {
    const results = await Promise.all([trial(job, false), trial(job, true)]);
    for (const r of results) console.log(JSON.stringify(r));
    return results.some((r) => r.input);
  };
  // The first pair shows whether the program answers at all; the rest go two pairs at a time.
  if (await pair(cases[0])) for (let i = 1; i < cases.length; i += 2) await Promise.all(cases.slice(i, i + 2).map(pair));
} finally { rmSync(home, { recursive: true, force: true }); }
