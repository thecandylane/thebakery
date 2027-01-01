// Steps for browser.mjs: the desk with far too much of everything, all made up in the page itself, and no press may hold it still. node desk/e2e/browser.mjs desk/e2e/heavy.mjs <folder> [port]
// A freeze is one long piece of work on the page's only thread: something done once for each line, agent or file that should be done once. MOST is generous, so only that kind fails, not a busy Mac.
const MOST = Number(process.env.MOST) || 1000, URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, words = (n, s = 1) => Array.from({ length: n }, (_, i) => ['cart', 'order', 'refund', 'shop', 'total', 'mail'][(i * 7 + s) % 6]).join(' '), code = (n) => Array.from({ length: n }, (_, i) => `const total${i} = order.lines.map((l) => l.price * ${i}); // ${words(4, i)}`).join('\n');
  const N = { agents: 80, projects: 14, trees: 40, entries: 3000, changed: 3000, files: 30000, tickets: 100, jobs: 400 }, t0 = Date.now();
  const projects = Array.from({ length: N.projects }, (_, i) => ({ id: `shop-${i}`, path: `/work/shop-${i}`, color: 'yellow' }));
  const subs = (n, a) => Array.from({ length: n }, (_, i) => ({ id: `s${a}-${i}`, kind: 'agent', title: `Look at ${words(3, i)}`, note: 'Explore', state: i < 3 ? 'running' : 'completed', at: t0 - 60000 * i, end: i < 3 ? 0 : t0 }));
  let turn = 0;
  const agents = () => Array.from({ length: N.agents }, (_, i) => ({ id: `a${i}`, title: `Agent ${i} ${words(4, i)}${turn % 2 ? ' again' : ''}`, project: `shop-${i % N.projects}`, cwd: `/work/shop-${i % N.projects}`, runtime: 'claude', model: 'm', working: (i + turn) % 3 === 0, made: t0 - i * 1e6, lead: i % 9 === 8 ? `a${i - 1}` : '', subs: subs(i === 0 ? 120 : 6, i),
    asks: (i + turn) % 10 === 1 ? [{ id: `q${i}-${turn}`, kind: 'run', title: 'Bash', command: 'ls' }] : [] }));
  const entry = (i) => { const at = i + 1; switch (i % 8) {
    case 0: return { at, item: { type: 'user_message', messageId: `m${i}`, text: `Please ${words(30, i)}` } };
    case 1: return { at, item: { type: 'reasoning', text: words(200, i) } };
    case 2: return { at, item: { type: 'assistant_message', text: `## Part ${i}\n\n${words(80, i)}\n\n| a | b |\n|---|---|\n${'| cart | 12 |\n'.repeat(20)}\n\`\`\`ts\n${code(40)}\n\`\`\`\n\n- **one** ${words(9)}\n- [two](https://shop.example)` } };
    case 3: return { at, item: { type: 'tool_call', callId: `c${i}`, name: 'Edit', status: 'completed', detail: { type: 'edit', filePath: `/work/shop-0/src/f${i}.ts`, oldString: code(120), newString: code(160) } } };
    default: return { at, item: { type: 'tool_call', callId: `c${i}`, name: 'Bash', status: 'completed', detail: { type: 'shell', command: `node check-${i}.ts ${words(5, i)}`, output: `${words(12, i)}\n`.repeat(200) } } };
  } };
  const all = Array.from({ length: N.entries }, (_, i) => entry(i)); let grown = 0;
  const chat = (sub) => { grown++; const more = Array.from({ length: Math.min(grown, 30) }, (_, i) => ({ at: 1e6 + i, item: { type: 'assistant_message', text: `${words(60, i)}\n\n`.repeat(i === Math.min(grown, 30) - 1 ? (grown % 40) + 1 : 6) } })); return { v: String(grown), epoch: 'e', cwd: '/work/shop-0', working: true, asks: [], mode: 'default', model: 'm', effort: 'low', features: [], usage: { in: grown, out: grown, ctx: grown, max: 1000 }, entries: sub ? all.slice(0, 800) : [...all, ...more], subs: subs(120, 0), queue: { held: false, list: Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, text: words(30, i), files: 0 })) } }; };
  const names = Array.from({ length: N.files }, (_, i) => `src/part${i % 60}/deep${i % 700}/file${i}.ts`), hunk = (n) => ({ id: `h${n}`, header: `@@ -${n * 90 + 1},60 +${n * 90 + 1},80 @@`, plus: 40, minus: 20, lines: Array.from({ length: 80 }, (_, i) => ({ k: i % 4 === 1 ? '-' : i % 2 ? '+' : ' ', t: `  const total${i} = ${words(6, i)};` })) });
  const git = (b) => ({ worktrees: () => Array.from({ length: b.id === 'shop-0' ? N.trees : 1 }, (_, i) => ({ id: i ? `${b.id}-t${i}` : `${b.id}-main`, title: i ? `tree ${i}` : 'main', path: i ? `/trees/${b.id}-${i}` : `/work/${b.id}`, branch: i ? `b${i}` : 'main', main: !i })),
    status: () => ({ branch: 'main', upstream: 'origin/main', ahead: 1, behind: 0, initial: false, files: names.slice(0, N.changed).map((path, i) => ({ path, staged: i % 5 ? '' : 'M', unstaged: (i + turn) % 3 ? 'M' : '?' })) }),
    files: () => names, branches: () => Array.from({ length: 300 }, (_, i) => `branch-${i}`), diff: () => ({ hunks: b.args?.[1] ? [] : Array.from({ length: 60 }, (_, i) => hunk(i)) }) })[b.op]?.();
  const say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });   // no text in between: making it here would count as the page's work
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {}, q = new URLSearchParams(u.split('?')[1] ?? '');
    if (u === '/live/state') { turn++; return say({ pid: 1, baker: '', tickets: true, load: 40, projects, agents: agents() }); }
    if (u.startsWith('/live/chat?')) return say(chat(q.get('sub')));
    if (u === '/live/git') return say({ ok: true, data: git(b) ?? null });
    if (u === '/live/file') return say({ ok: true, data: { kind: 'text', text: code(12000), type: 'text/plain', at: 'now', rev: '1' } });
    if (u === '/live/kinds') return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/tickets') return say({ project: 'shop-0', list: Array.from({ length: N.tickets }, (_, i) => ({ key: `APP-${i}`, title: words(8, i), url: 'https://jira.example/x', group: ['doing', 'review', 'todo'][i % 3], prs: Array.from({ length: i % 4 }, (_, n) => ({ n: String(n), state: 'open', url: 'https://git.example/1', comments: n })) })) });
    if (u.startsWith('/live/calendar')) return say({ on: ['work'], list: Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, title: words(4, i), at: Number(q.get('from')) + (i % 20) * 36e5, end: Number(q.get('from')) + (i % 20 + 1) * 36e5, allDay: false, join: '', which: 'work' })) });
    if (u.startsWith('/live/jobs')) return say({ v: '1', zone: 'Europe/Paris', papers: [], on: [], jobs: Array.from({ length: N.jobs }, (_, i) => ({ id: `j${i}`, score: 99 - i % 30, title: words(5, i), company: 'Shop', place: 'Here', pay: '', url: 'https://jobs.example/1', via: '', state: ['found', 'preparing', 'applied'][i % 3], reason: '', deadline: null, next: '', nextDay: null, why: '', watch: '', contacts: '', notes: '', papers: [], ask: null, about: '', made: 1, at: 1, rev: 1 })) });
    if (u === '/live/notes') return say({ text: words(30000) });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
  globalThis.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) __long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
};

export default async ({ go, js, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const bad = [], step = async (name, run, wait = 1200) => {
    await js('__long.length = 0'); const t = Date.now(); if (typeof run === 'string') { const did = await js(run); if (did === false) bad.push(`${name}: nothing to press`); } else if (run) await run();
    await js('1'); await nap(wait); const l = JSON.parse(await js('JSON.stringify(__long)')), most = Math.max(0, ...l), sum = l.reduce((a, b) => a + b, 0);
    console.log(`${name.padEnd(34)} longest ${String(most).padStart(5)} ms   all ${String(sum).padStart(6)} ms   in ${Date.now() - t} ms`); if (most > MOST) bad.push(`${name}: still for ${most} ms`);
  };
  const press = (sel) => `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find((x)=>x.offsetParent);if(!e)return false;e.click();return true})()`, P = '.win[data-id="space"]';
  const first = Date.now(); await go(URL_); await js('1'); { const l = JSON.parse(await js('JSON.stringify(__long)')); const most = Math.max(0, ...l); console.log(`open: longest ${most} ms, in ${Date.now() - first} ms`); if (most > MOST) bad.push(`open: still for ${most} ms`); }
  await step('at rest, all agents change', null, 9000);
  await step('open a long thread', press('[data-thread="a0"]'), 2500);
  await step('while it writes', null, 6000);
  await step('type in its bar', async () => { await js(`document.querySelector('${P} .apane textarea').focus()`); for (const c of 'hello there') await send('Input.insertText', { text: c }); });
  await step('scroll it to the top', `(()=>{const l=document.querySelector('${P} .alog');l.scrollTop=0;return true})()`);
  await step('the line above its message box', press(`${P} [data-k="crew-working"]`));
  await step('its finished subagents', press(`${P} [data-k="crew-done"]`));
  await step('one subagent', press(`${P} .acrew-row[data-sub]`), 2500);
  await step('back from it', press(`${P} [data-k="sub-back"]`));
  await step('another long thread', press('[data-thread="a14"]'), 2500);
  await step('and back', press('[data-thread="a0"]'), 2500);
  await step('files', press(`${P} [data-k="files"]`), 2000);
  await step('changes', press(`${P} [data-k="changes"]`), 4000);
  await step('one change', press(`${P} .sp-drawer [data-path], ${P} .sp-drawer .gv-row button, ${P} .sp-drawer button[data-file]`), 3000);
  await step('a big file', `(()=>{document.dispatchEvent(new CustomEvent('desk-file',{detail:'/work/shop-0/src/part0/deep0/file0.ts'}));return true})()`, 3000);
  await step('put the panel away', press(`${P} [data-k="away"]`));
  if (bad.length) { console.log('HEAVY FAILED\n' + bad.join('\n')); process.exitCode = 1; } else console.log('HEAVY OK');
};
