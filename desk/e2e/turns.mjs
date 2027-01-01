// Steps for browser.mjs: what a turn changed beside its edit tools, made up with test data. After the turn's last entry one card lists the files commands changed, with
// + and -, a secret's name only; each file opens its diff; the commit the turn made has its own card, and several share one, shut. node desk/e2e/browser.mjs desk/e2e/turns.mjs <folder> [port]
// The chat is what desk/paseo-link.ts makes of one as Paseo gives it. Any server of the page will do (`PORT=… node serve.ts`).
import assert from 'node:assert/strict';
const { chatView } = await import('../paseo-link.ts');

let seq = 0;
const e = (item) => ({ turnId: 't1', seqStart: ++seq, seqEnd: seq, item });
const sh = (n, command, output) => e({ type: 'tool_call', callId: `c${n}`, name: 'Bash', status: 'completed', error: null, detail: { type: 'shell', command, output } });
const entries = [
  e({ type: 'user_message', messageId: 'u1', text: 'Bump the version and regenerate the lock file' }),
  e({ type: 'tool_call', callId: 'c1', name: 'Edit', status: 'completed', error: null, detail: { type: 'edit', filePath: '/work/shop/package.json', unifiedDiff: '@@ -1,3 +1,3 @@\n {\n-  "version": "1.2.0",\n+  "version": "1.3.0",\n   "name": "shop"' } }),
  sh(2, 'npm install && npm run build', 'added 3 packages\nbuilt dist/'),
  sh(3, "sed -i '' 's/1.2.0/1.3.0/' README.md && git commit -qam 'Version 1.3.0'", ''),
  e({ type: 'assistant_message', messageId: 'm1', text: 'Done: 1.3.0, the lock file regenerated, committed.' }),
  { ...e({ type: 'user_message', messageId: 'u2', text: 'Now the three small ones' }), turnId: 't2' }, { ...e({ type: 'assistant_message', messageId: 'm2', text: 'All three are in.' }), turnId: 't2' },
];
const file = (path, plus, minus, more = {}) => ({ path, plus, minus, ...more });
const turn = { k: 'k1', epoch: 'e', after: seq - 2, host: '', root: '/work/shop', shared: false, a: '', b: '',
  files: [file('package-lock.json', 14, 6), file('src/version.ts', 1, 1), file('.env.local', 0, 0, { secret: true }), file('logo.png', 0, 0, { bin: true })],
  commits: [{ sha: 'abc1234def', short: 'abc1234', subject: 'Version 1.3.0', files: [file('README.md', 1, 1), file('package.json', 1, 1)] }] };
const small = (n, subject, path) => ({ sha: `${n}`.repeat(9), short: `${n}`.repeat(7), subject, files: [file(path, n, 1)] });
const three = { ...turn, k: 'k2', after: seq, files: [], commits: [small(1, 'Mend the clock', 'src/clock.ts'), small(2, 'Name the shop', 'src/name.ts'), small(3, 'Shorten the notes', 'NOTES.md')] };
const VIEW = { ...chatView({ epoch: 'e', hasOlder: false, agent: { id: 'd1', cwd: '/work/shop', status: 'idle', provider: 'claude', model: 'm' }, entries }, undefined, [turn, three]), subs: [] };
const DIFF = '@@ -1,4 +1,4 @@\n-export const VERSION = "1.2.0";\n+export const VERSION = "1.3.0";\n export const NAME = "shop";';

const inPage = (view, diff) => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v, status = 200) => Promise.resolve({ ok: status < 300, status, json: async () => v });
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }],
      agents: [{ id: 'd1', title: 'Version', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return u.includes('&v=') && !u.endsWith('&v=') ? say(null, 204) : say(view);
    if (u.startsWith('/live/turn?')) return u.includes('path=src%2Fversion.ts') ? say({ diff }) : say({ error: 'No longer kept' }, 404);
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify(VIEW)}, ${JSON.stringify(DIFF)})` });
  const P = '.apane[data-thread="d1"]', has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  await go(`http://127.0.0.1:${process.env.PAGE || 47913}/`);
  for (let i = 0; i < 40 && !await has('[data-thread="d1"]'); i++) await nap(250);
  await click('[data-thread="d1"]');
  for (let i = 0; i < 40 && !await has(`${P} .changesit`); i++) await nap(250);
  const box = async () => { await js(`document.querySelector('${P} .changesit')?.scrollIntoView({ block: 'end' })`); await nap(400); return js(`(() => { const r = document.querySelector('${P}').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`); };
  const all = `${P} .changesit [data-k="files"]`, heads = await js(`[...document.querySelectorAll('${all}')].map((b) => b.textContent)`);
  assert.deepEqual(heads, ['±Changed this turn4 files+15−7', '±Commit abc1234Version 1.3.0+2−2', '±Committed this turn3 commits+6−3'], 'one commit is its own line, several are one');
  assert.equal(await has(`${P} .crow[data-file], ${P} .ebody`), false, 'shut until it is opened, the edit tool\'s diff too');
  await shot('turns-shut', await box());
  await click(`${P} [data-k="changed"] [data-k="files"]`); await click(`${P} [data-k="commit"] [data-k="files"]`); await nap(200);
  const rows = () => js(`[...document.querySelector('${P} .changesit').querySelectorAll('.ccard')].map((c) => ({ k: c.dataset.k, cap: c.querySelector('.tl').textContent,
    rows: [...c.querySelectorAll('.crow')].map((r) => [r.dataset.file, r.tagName, [...r.querySelectorAll('.good, .bad')].map((x) => x.textContent).join(' ')]) }))`);
  const got = await rows();
  assert.deepEqual(got, [
    { k: 'changed', cap: 'Changed this turn', rows: [['package-lock.json', 'BUTTON', '+14 −6'], ['src/version.ts', 'BUTTON', '+1 −1'], ['.env.local', 'DIV', ''], ['logo.png', 'DIV', '']] },
    { k: 'commit', cap: 'Commit abc1234', rows: [['README.md', 'BUTTON', '+1 −1'], ['package.json', 'BUTTON', '+1 −1']] },
  ]);
  assert.equal(await js(`(() => { const l = [...document.querySelectorAll('${P} .alog > .it, ${P} .it')]; return l.indexOf(document.querySelector('${P} .changesit')) > l.indexOf(document.querySelector('${P} .it.tool')); })()`), true, 'after the turn');
  await click(`${P} .crow[data-file="src/version.ts"]`);
  for (let i = 0; i < 20 && !await has(`${P} .ccard .ebody .gl`); i++) await nap(150);
  assert.deepEqual(await js(`[...document.querySelectorAll('${P} .ccard .ebody .gl span')].map((s) => s.textContent)`), ['-export const VERSION = "1.2.0";', '+export const VERSION = "1.3.0";', ' export const NAME = "shop";']);
  await click(`${P} .crow[data-file="package-lock.json"]`);
  for (let i = 0; i < 20 && !await has(`${P} .ccard .cwait`); i++) await nap(150);
  await nap(300);
  assert.equal(await js(`document.querySelector('${P} .ccard .cwait')?.textContent`), 'No longer kept', 'a diff that is gone says so');
  assert.equal(await js(`document.querySelector('${P} .grp > summary').textContent`), 'Edit 1 · Run 2 +1 −1', 'an edit folds with the steps beside it');
  await click(`${P} .grp > summary`); await nap(200);
  await click(`${P} [data-call="c1"] [data-k="toggle"]`); await nap(200); assert.equal(await has(`${P} [data-call="c1"] .ebody .gl`), true, 'the edit opens its diff');
  await shot('turns-plain', await box());
  const C = `${P} [data-k="commits"]`, seen = async () => { await js(`document.querySelector('${C}').scrollIntoView({ block: 'end' })`); await nap(400); }; await seen(); await click(`${C} > [data-k="files"]`); await nap(200);
  assert.deepEqual(await js(`[...document.querySelectorAll('${C} [data-k="commit"] > .thd')].map((b) => b.textContent)`), ['±Commit 1111111Mend the clock+1−1', '±Commit 2222222Name the shop+2−1', '±Commit 3333333Shorten the notes+3−1']);
  await seen(); await click(`${C} [data-k="commit"]:nth-child(3) > .thd`); await nap(200);
  assert.deepEqual(await js(`[...document.querySelectorAll('${C} .crow')].map((r) => r.dataset.file)`), ['src/name.ts'], 'a commit in the list opens its files');
  await js(`[...document.querySelectorAll('${P} .changesit')].at(-1).scrollIntoView({ block: 'end' })`); await nap(400);
  await shot('turns-commits', await js(`(() => { const r = document.querySelector('${P}').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`));
  await js(`document.documentElement.dataset.text = 'pixel'`); await nap(300);
  await shot('turns-pixel', await box());
  await js(`document.documentElement.dataset.text = 'plain'; (() => { const s = document.createElement('style'); s.textContent = '${P} { width: 360px !important; max-width: 360px !important; flex: 0 0 360px !important }'; document.head.append(s); })()`); await nap(400);
  const b = await box(), wide = await js(`(() => { const p = document.querySelector('${P}'), r = p.getBoundingClientRect(); return [...p.querySelectorAll('.ccard .crow span')].every((s) => s.getBoundingClientRect().right <= r.right + 1); })()`);
  await shot('turns-360', b);
  assert.equal(wide, true, 'at 360 px every row stays inside its pane');
  console.log('TURNS OK');
};
