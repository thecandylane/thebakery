// Steps for browser.mjs: the Lab pane beside a chat, on a page whose desk is played: every state a lab can be in, at three widths, in both letterings. node desk/e2e/browser.mjs desk/e2e/lab.mjs <folder> [port]
// Any server of the page will do (`PORT=… node serve.ts`, DESK=http://…). The real thing, with Docker and real findings, is lab.e2e.ts.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

export const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const machines = [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'tower', title: 'Tower', kind: 'desktop', online: true }];
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'a1', title: 'Find the cart bug', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }];
  const panes = { p1: { id: 'p1', kind: 'agent', thread: 'a1' }, p2: { id: 'p2', kind: 'lab' } };
  localStorage.setItem('bakery.spaces.v1', JSON.stringify({ 'shop-main': { tabs: [{ id: 't1', tree: { k: 's', id: 's1', dir: 'row', r: 0.5, a: { k: 'p', id: 'p1' }, b: { k: 'p', id: 'p2' } }, focus: 'p2', zoom: '' }], at: 0, drawer: '', panes } }));
  const sha = 'ab12cd34ef56'.repeat(5) + 'abcd';
  const at = () => new Date().toISOString();
  const full = {};   // run n -> { tries, meta, texts }
  const L = globalThis.LAB = { asked: [], state: { engine: { ok: true, why: '', name: 'Docker 29', tools: true }, tools: 'node:24-alpine', project: '/work/shop', labs: [] } };
  const lab = () => L.state.labs[0];
  const addRun = (kind, title, ok, texts, tries) => { const l = lab(), n = (l.runs[0]?.n ?? 0) + 1, files = Object.keys(texts).map((name) => ({ name, size: 10, sha256: sha })); l.runs.unshift({ n, kind, at: at(), ok, kept: '', title, files }); full[n] = { tries: tries ?? [], meta: { by: 'me', ...(kind === 'run' ? { cmd: title } : {}) }, texts }; return n; };
  const fenceTries = [{ what: 'web', at: 'web:8080', want: 'open', got: 'answered', ok: true }, { what: 'Internet', at: '2606:4700:4700::1111:443', want: 'shut', got: 'no way there', ok: true }, { what: 'Docker host', at: 'host.docker.internal:47911', want: 'shut', got: 'no such name', ok: true }];
  const act = {
    make: (b) => { L.state.labs.push({ id: 'l1', name: b.name, made: '', targets: [], findings: [], scopes: [], runs: [], doing: null, error: '' }); return { lab: 'l1' }; },
    scope: (b) => { const sc = { id: 's1', ...b.scope, hosts: String(b.scope.hosts).split(/[\s,]+/).filter(Boolean), rate: Number(b.scope.rate) }; lab().scopes.push(sc); return { id: 's1' }; },
    unscope: (b) => { lab().scopes = lab().scopes.filter((x) => x.id !== b.id); return {}; },
    add: (b) => { if (b.target.name === 'BAD') throw new Error('A name is small letters, digits and -'); lab().targets.push({ ...b.target, copy: '', state: 'none' }); return {}; },
    practice: (b) => { lab().targets.push({ name: b.kind, practice: b.kind, port: b.kind === 'vampi' ? 5000 : 80, copy: '', state: 'none' }); return {}; },
    get: () => { lab().doing = { what: 'Building', target: 'web', line: 'Step 2/4 : COPY server.mjs /app/server.mjs' }; return {}; },
    test: () => { addRun('fence', 'Fence test', true, { 'fence.txt': 'ok   web  web:8080  must be open: answered\n', 'recipe.json': '{}', 'results.json': '[]' }, fenceTries); return {}; },
    exec: (b) => { addRun('run', b.cmd, true, { 'out.txt': 'scanned web:8080 — 1 issue found\n', 'err.txt': '' }); lab().findings.push({ id: 'idor', made: at(), title: 'Any account reads any order', target: 'web', sev: 'high', lang: 'node', account: 'ann', poc: "const r = await fetch('http://web:8080/orders/2', { headers: { 'x-account': 'ann' } });\nconsole.log(await r.text());" }); return {}; },
    finding: (b) => { const f = { id: b.finding.id || 'f' + (lab().findings.length + 1), made: at(), target: b.finding.target, sev: b.finding.sev, lang: b.finding.lang, account: b.finding.account, title: b.finding.title, poc: b.finding.poc }; const i = lab().findings.findIndex((x) => x.id === f.id); if (i < 0) lab().findings.push(f); else lab().findings[i] = f; return { id: f.id }; },
    unfind: (b) => { lab().findings = lab().findings.filter((x) => x.id !== b.id); return {}; },
    replay: (b) => { const f = lab().findings.find((x) => x.id === b.finding); const n = addRun('replay', f.title, true, { 'out.txt': '> GET /orders/2\n< 200\n--- caller account: ann   this order belongs to: ben\nPROVEN: ann read order 2, owned by ben\n', 'poc.mjs': f.poc, 'err.txt': '' }); f.last = { n, at: at(), ok: true, differs: false, proved: true }; return {}; },
    report: () => ({ count: lab().findings.filter((f) => f.last?.ok).length, total: lab().findings.length, path: '/Users/.../labs/l1/reports/report.md', text: '# Lab report — Practice\n\n- Scope: a practice lab on this machine.\n\n## 1. Any account reads any order — HIGH\n\n**What came back**\n\n```\n--- caller account: ann   this order belongs to: ben\nPROVEN: ann read order 2, owned by ben\n```\n\n## What this proves, and what it does not\n\nIt does **not** prove origin: anyone with this computer account could rewrite the whole chain from the start.\n' }),
    run: (b) => ({ ...lab().runs.find((r) => r.n === b.n), ...full[b.n] }),
    file: (b) => ({ text: full[b.n]?.texts[b.name] ?? '' }),
    drop: () => { L.gone = L.state.labs.pop(); return {}; }, back: () => { L.state.labs.push(L.gone); return {}; },
  };
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/lab') { L.asked.push(b.op); try { return say({ ok: true, data: JSON.parse(JSON.stringify(b.op === 'list' ? L.state : act[b.op]?.(b) ?? {})) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines, projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'user_message', text: 'Why is the total wrong?' } }, { at: 2, item: { type: 'assistant_message', text: 'The discount is applied twice. I am fixing it now.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? [] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const K = (k) => `.lab [data-k="${k}"]`, has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`), until = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(200); assert.ok(await has(sel), `no ${sel}`); };
  const text = () => js(`document.querySelector('.lab').innerText`), type = async (k, v) => { await js(`document.querySelector(${JSON.stringify(K(k))}).focus()`); await send('Input.insertText', { text: v }); };
  const skin = (t, w) => js(`document.documentElement.dataset.text='${t}';document.documentElement.dataset.win='${w}'`);
  const alter = (f) => js(`(${f})(LAB.state)`), wait = () => nap(5300);
  // nothing runs over the pane's sides, and every button is whole
  const fits = async (what) => assert.deepEqual(await js(`(() => { const p = document.querySelector('.lab').getBoundingClientRect(); return [...document.querySelectorAll('.lab button, .lab input, .lab textarea, .lab span, .lab b')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > p.right + .5 || b.left < p.left - .5); }).map((e) => (e.dataset.k ?? e.className) + ' ' + e.textContent.slice(0, 30)); })()`), [], what);
  await go(URL_); await until('[data-thread="a1"]'); await click('[data-thread="a1"]'); await until(K('lab-name'));
  assert.match(await text(), /No labs/); await skin('plain', 'glass'); await nap(300); await shot('lab-empty');
  await type('lab-name', 'Practice'); await click(K('lab-make')); await until(K('lab-add')); assert.match(await text(), /Not tested[\s\S]*No targets[\s\S]*No findings[\s\S]*No runs/);
  assert.match(await text(), /Outside[\s\S]*an agent on this Mac can send the same call/); assert.equal(await has('[data-k="lab-out-go"]'), false, 'outside start is not offered');
  await click(K('lab-new-s')); await until(K('lab-s-name')); await type('lab-s-name', 'Program'); await type('lab-s-perm', 'https://program.example/scope'); await type('lab-s-hosts', 'shop.test'); await type('lab-s-forb', 'no other host'); await type('lab-s-rate', '1'); await type('lab-s-from', '2026-06-01'); await type('lab-s-to', '2026-06-30'); await shot('lab-scope'); await fits('the scope form'); await click(K('lab-s-save')); await until(K('lab-s-cut-s1')); assert.match(await text(), /Program[\s\S]*shop\.test/);
  await click(K('lab-add')); await type('lab-t-name', 'BAD'); await type('lab-t-from', 'app'); await type('lab-t-port', '8080'); await click(K('lab-folder')); await shot('lab-form'); await fits('the add-target form');
  await click(K('lab-t-add')); assert.match(await text(), /small letters/); assert.equal(await js(`document.querySelector('${K('lab-t-name').replaceAll('"', '\\"')}')?.value`.replaceAll('\\"', '"')), 'BAD');   // what was typed stays
  await js(`document.querySelector('.lab [data-k="lab-t-name"]').value=''`); await type('lab-t-name', 'web'); await click(K('lab-t-add')); await until(K('lab-get-web')); assert.match(await text(), /No copy/);
  await click(K('lab-get-web')); await nap(1300); assert.match(await text(), /Building[\s\S]*Step 2\/4/); assert.ok(await has('.lab [data-k="lab-test"][disabled]')); await shot('lab-busy');
  await alter(`(s) => { const l = s.labs[0]; l.doing = null; l.targets[0].copy = 'sha256:1'; l.targets[0].state = 'running'; l.targets.push({ name: 'api', image: 'registry.example/some/long/name/of/an/image:1.2.3-alpine', port: 3000, copy: 'sha256:2', state: 'stopped', ended: 'Error: listen EACCES' }); }`); await nap(1300); assert.match(await text(), /Running[\s\S]*Stopped[\s\S]*listen EACCES/);
  // the fence, and a kept run opened
  await click(K('lab-test')); await until(K('lab-run-1')); assert.match(await text(), /Fence held/); await click(K('lab-run-1')); await until('.lab-try'); await click(K('lab-file-1-fence.txt')); await until('.lab-pre');
  await shot('lab-open'); await fits('a run, open');
  // a finding: run a command that finds it, then make one by hand, then replay it
  await click(K('lab-run-new')); await type('lab-cmd', 'node scan.mjs'); await shot('lab-runform'); await click(K('lab-run-go')); await until(`${K('lab-open-idor')}`); assert.match(await text(), /Any account reads any order[\s\S]*Not replayed/);
  await click(K('lab-new-f')); await until(K('lab-f-title')); await type('lab-f-title', 'Search reflects HTML unescaped'); await type('lab-f-proof', 'PROVEN'); await type('lab-f-poc', "const p = '<script>alert(1)</script>';\nconst r = await fetch('http://web:8080/search?q=' + encodeURIComponent(p));\nconsole.log(await r.text());"); await shot('lab-findform'); await fits('the finding form'); assert.ok(await js(`document.querySelector(${JSON.stringify(K('lab-f-title'))}).offsetHeight <= 30 && document.querySelector(${JSON.stringify(K('lab-f-proof'))}).offsetHeight <= 30`), 'one line is one line high'); await click(K('lab-f-save')); await until(K('lab-open-f2'));
  await click(K('lab-open-idor')); await until(K('lab-replay-idor')); await click(K('lab-replay-idor')); for (let i = 0; i < 40 && !/Reproduced/.test(await text()); i++) await nap(200); assert.match(await text(), /Reproduced/); await shot('lab-findings'); await fits('the findings');
  // the report
  await click(K('lab-report')); await until(K('lab-rep-x')); assert.match(await text(), /Report — 1 of 2 reproduced[\s\S]*PROVEN[\s\S]*rewrite the whole chain/); await shot('lab-report'); await fits('the report'); await click(K('lab-rep-x'));
  // widths and letterings
  for (const w of [360, 280]) { await js(`(() => { let s = document.getElementById('nw'); if (!s) { s = document.createElement('style'); s.id = 'nw'; document.head.append(s); } s.textContent = '.sp-tree .pane { flex: 0 0 ${w}px !important; width: ${w}px !important }'; })()`); await nap(300); await fits(`at ${w}`); await shot(`lab-${w}`); }
  await skin('pixel', 'glass'); await nap(300); await fits('pixel letters'); await shot('lab-pixel-280'); await js(`document.getElementById('nw').remove()`); await nap(300); await shot('lab-pixel'); await fits('pixel letters, wide'); await skin('pixel', 'paper'); await nap(600); await shot('lab-paper'); await skin('plain', 'glass');
  // a test that was changed, a hole, an engine that is not there: each in words
  await alter(`(s) => { s.labs[0].runs.find((r) => r.kind === 'fence').kept = 'fence.txt was changed'; }`); await wait(); assert.match(await text(), /Test changed[\s\S]*fence.txt was changed/);
  await alter(`(s) => { const f = s.labs[0].runs.find((r) => r.kind === 'fence'); f.kept = ''; f.ok = false; s.labs[0].error = 'The fence is open: Internet. Targets stopped'; s.engine = { ok: false, why: 'Docker is not running', name: '', tools: false }; }`); await wait(); assert.match(await text(), /Test failed[\s\S]*Docker is not running[\s\S]*fence is open/); assert.ok(await has('.lab [data-k="lab-test"][disabled]')); await shot('lab-bad');
  // removing asks a second time, and there is a way back
  await click(K('lab-more')); await click('.k-menu [data-k="drop"], .k-menu [role="menuitem"]'); assert.match(await js(`document.querySelector('.k-menu').innerText`), /Stop and remove\?/); await click('.k-menu [data-k="drop"], .k-menu [role="menuitem"]'); await until(K('lab-back')); assert.match(await text(), /Removed Practice/); await click(K('lab-back')); await until(K('lab-more'));
  // it does not ask while nobody looks
  await click('.pane:has(.lab) [data-pact="close"]'); await nap(500); const n = await js('LAB.asked.length'); await nap(5500); assert.equal(await js('LAB.asked.length'), n);
  console.log('lab ok');
};
