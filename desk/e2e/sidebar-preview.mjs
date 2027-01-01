// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/browser.mjs desk/e2e/sidebar-preview.mjs /tmp/build 48761
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { placement } from '../sidebar.ts';

process.env.DESK_FILES = mkdtempSync(join(tmpdir(), 'sidebar-preview-'));
process.env.PASEO_HOME = process.env.DESK_FILES;
const { shape, server } = await import('../server.ts');
const now = Date.now();
function board(id, label, names, chats) {
  return shape(names.map(name => ({ name, id: name, path: '/work/' + name })),
    chats.map(([id, projectId, title, minutes, lead, state, provider = 'claude']) => ({
      id, title, projectId, cwd: '/work/' + projectId, provider, model: 'm', createdAt: new Date(now - minutes * 60000),
      labels: { 'paseo.parent-agent-id': lead }, status: state === 'work' ? 'running' : 'idle',
      pendingPermissions: state === 'ask' ? [{ id: 'q-' + id, kind: 'tool', name: 'Bash', title: 'Run', input: { command: 'git status' } }] : [],
    })), { id, label });
}
const mac = board('', 'MacBook', ['harbor', 'harbor-ui', 'blue-iris', 'marina', 'field-notes', 'tidepool', 'drafts', 'sketches'], [
  ['lead', 'harbor', 'Port map', 16, '', 'work'],
  ['ui', 'harbor-ui', 'Map legend', 9, 'lead', 'work', 'codex'],
  ['icons', 'blue-iris', 'Buoy icons', 7, 'lead', 'work'],
  ['a', 'harbor', 'Route planner', 85, '', '', 'codex'],
  ['b', 'harbor', 'Color contrast', 5800],
  ['c', 'harbor', 'Map labels', 7300],
  ['d', 'marina', 'Bookings', 56, '', 'work', 'codex'],
  ['e', 'marina', 'Dock fees', 6100],
  ['f', 'marina', 'Receipt layout', 8900],
  ['g', 'field-notes', 'Trip report', 120],
  ['h', 'tidepool', 'Species index', 41, '', '', 'codex'],
  ['i', 'tidepool', 'Photo import', 52, 'h', 'ask'],
  ['j', 'tidepool', 'Tag photos', 54, 'h', 'work'],
]);
const remote = board('srv_1', 'Server', ['beacon', 'pier', 'charts', 'archive'], [
  ['k', 'beacon', 'Nightly sync', 36, '', 'work'],
  ['l', 'beacon', 'Health check', 160],
  ['m', 'pier', 'Tile cache', 13, 'lead', 'work'],
  ['n', 'charts', 'Depth data', 11, 'lead', 'work', 'codex'],
  ['o', 'charts', 'Place names', 12, 'lead', 'work'],
  ['p', 'archive', 'Log rotation', 380],
  ['q', 'archive', 'Disk usage', 7200],
]);
const mini = board('srv_2', 'Mini', ['harbor-build'], ['Compass', 'Tides', 'Distances', 'Bounds', 'Search', 'Scale', 'Markers', 'Layers'].map((name, i) =>
  ['builder' + i, 'harbor-build', name, 4 + i, 'a', 'work', i % 2 ? 'claude' : 'codex']));
const machines = ['MacBook', 'Server', 'Mini'].map((title, i) => ({ id: ['laptop', 'srv_1', 'srv_2'][i], title, kind: ['laptop', 'server', 'mini'][i], online: true }));
const projects = [mac, remote, mini].flatMap(b => b.projects).map((p, i) => ({ ...p, color: ['yellow', 'lgreen', 'lmagenta', 'lcyan', 'lred'][i % 5] }));
const agents = [mac, remote, mini].flatMap(b => b.agents);
const home = placement(projects.map(p => ({ ...p, common: p.id === 'harbor-ui' ? 'harbor' : p.id, worktree: p.id === 'harbor-ui' })),
  agents, ['harbor', 'marina', 'field-notes', 'tidepool', 'drafts', 'sketches', 'beacon@Server']);
const sidebar = { home, touched: Object.fromEntries(agents.map(a => [a.id, a.made])) };

// Only static client files go through to the real desk. No requests can reach a daemon.
function fixture(req, res) {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/compare') return res.end(`<!doctype html><style>
    body{margin:0;background:#0a1a3c;color:#eaf4ff;display:flex;font:600 16px system-ui}
    section{overflow:hidden;flex:none}header{height:40px;line-height:40px;padding-left:16px}iframe{border:0;display:block}
    </style>` + ['Before','After'].map(label => `<section style="width:${label === 'Before' ? 280 : 1190}px"><header>${label}</header><iframe width="1190" height="1410" src="/?${label}"></iframe></section>`).join(''));
  if (!u.pathname.startsWith('/live/')) return server.emit('request', req, res);
  const data = v => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(v)); };
  const after = req.headers.referer?.includes('After');
  if (u.pathname === '/live/state') return data({ machines, agents, projects, load: 30, pid: 1, ...(after ? { sidebar } : {}) });
  if (u.pathname === '/live/chat') {
    const a = agents.find(x => x.id === u.searchParams.get('id'));
    return data({ v: a.id, epoch: 'e', cwd: a.cwd, working: a.working, asks: a.asks, model: 'm', mode: 'default', features: [], usage: null,
      entries: [{ at: now - 960000, item: { type: 'user_message', text: 'Keep the route visible when I open the map legend.' } },
        { at: now - 910000, item: { type: 'assistant_message', text: 'I moved the legend below the map on narrow screens. I’m checking the route at 360 px now.' } }] });
  }
  if (u.pathname === '/live/git') {
    let body = ''; req.on('data', d => body += d); req.on('end', () => {
      const b = JSON.parse(body), p = projects.find(x => x.id === b.id);
      data({ ok: true, data: b.op === 'worktrees' && p ? [{ id: p.id + '-main', path: p.path, main: true, title: 'main', branch: 'main' }] : [] });
    }); return;
  }
  if (u.pathname === '/live/desk' || u.pathname === '/live/term') { res.writeHead(204); return res.end(); }
  if (u.pathname === '/live/kinds') return data([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
  if (u.pathname === '/live/mac') { res.writeHead(404); return res.end(); }
  if (u.pathname === '/live/jobs') return data([]);
  return data({ ok: true, data: [] });
}

export default async ({ go, js, shot, nap, send }) => {
  const app = createServer(fixture);
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  try {
    const root = 'http://127.0.0.1:' + app.address().port;
    const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('bakery.settings.v1', JSON.stringify({ text: location.search.includes('pixel') ? 'pixel' : 'plain', win: 'glass', time: 'night', sound: false }));
      localStorage.setItem('bakery.layout.v1', JSON.stringify({wins: {space: {x: 280, y: 154, w: 580, h: 520, state: 'closed'}}}))` });
    await size(1150, 1450);
    await go(root + '/compare');
    await js(`window.before = frames[0].document; window.after = frames[1].document;
    for (const d of [before,after]) for (const button of d.querySelectorAll('.win:not([hidden]) [aria-label^="Minimize "]')) button.click();
    after.querySelector('[data-thread="lead"]').click()`);
    await nap(1800);
    const counts = await js(`[before,after].map(d => [d.documentElement.dataset.win,d.documentElement.dataset.text,
      d.querySelector('#side').offsetWidth,d.querySelectorAll('[data-project]').length,d.querySelectorAll('[data-thread]').length])`);
    console.log(counts);
    assert.deepEqual(counts, [['glass','plain',264,11,28], ['glass','plain',264,5,8]]);
    assert.ok(await js(`after.querySelector('.apane') && [...after.querySelectorAll('.arow[data-thread]')].every(e => e.children[0].matches('.mark.icon') && e.children[1].matches('.nm'))`));
    await shot('sidebar-1');
    const press = async k => { assert.ok(await js(`!!after.querySelector('[data-k="${k}"]')`)); await js(`after.querySelector('[data-k="${k}"]').click()`); await nap(850); };
    await press('fd-kids:a');
    assert.equal(await js(`after.querySelectorAll('[data-machine="laptop"] [data-thread^="builder"]').length`), 8);
    await press('fd-kids:a');
    for (const width of [1190, 360]) for (const text of ['plain', 'pixel']) {
      await size(width, 900);
      await go(root + '/?After&' + text);
      if (width === 360) { await js(`document.querySelector('#spaces').click()`); await nap(600); }
      const check = await js(`[document.documentElement.dataset.text,document.querySelector('#side').offsetWidth,
        document.querySelectorAll('.kids').length, [...document.querySelectorAll('.kids button')].every(e => e.scrollWidth <= e.clientWidth)]`);
      console.log(width, check);
      assert.equal(check[0], text);
      assert.ok(check[1] > 0 && check[1] <= width && check[2] === 3 && check[3]);
    }
  } finally { app.close(); app.closeAllConnections(); }
};
