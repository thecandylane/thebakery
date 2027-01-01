// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/sidebar.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const port = 48765, base = 'http://127.0.0.1:' + port;
for (const p of [port, 48763, 48764, 48766]) {
  if (await fetch('http://127.0.0.1:' + p).then(() => true, e => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
}
const root = realpathSync(mkdtempSync(join(tmpdir(), 'sidebar-'))), data = join(root, 'desk');
const env = (h: string) => ({ ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: root, PASEO_HOME: join(root, h), GIT_CONFIG_NOSYSTEM: '1', TMPDIR: tmpdir() });
const nap = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string) {
  for (let i = 0; i < 120; i++) { const v = await f(); if (v) return v; await nap(300); }
  throw new Error('Timed out waiting for ' + what);
}
function cli(h: string, ...args: string[]) {
  execFileSync('paseo', args, { cwd: root, env: env(h), timeout: 100000, stdio: 'ignore' });
}
function engine(h: string, action: 'start' | 'stop') {
  cli(h, 'daemon', action, '--home', join(root, h), ...(action === 'start' ? ['--timeout','90'] : []));
}
function git(cwd: string, ...args: string[]) {
  execFileSync('git', ['-c','user.name=Test','-c','user.email=test@example.invalid', ...args], { cwd, env: env('here'), stdio: 'ignore' });
}
function repo(name: string, main?: string) {
  const cwd = join(root, 'files', name);
  if (main) git(main, 'worktree', 'add', '-q', '-b', name, cwd);
  else {
    mkdirSync(cwd, { recursive: true });
    git(cwd, 'init', '-q'); git(cwd, 'commit', '--allow-empty', '-qm', 'First');
  }
  return cwd;
}
let desk: ReturnType<typeof spawn> | undefined;
try {
  mkdirSync(data);
  const toy = join(root, 'toy.mjs');
  // A local ACP provider answers a single prompt from the test repository's git.
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
createInterface({input: process.stdin}).on('line', l => { const m = JSON.parse(l);
if (m.method === 'session/prompt') {
  const names = execFileSync('git',['worktree','list','--porcelain'],{cwd:${JSON.stringify(join(root,'files','rye-toast'))},encoding:'utf8'})
    .split('\\n').filter(l => l.startsWith('worktree ')).map(l => basename(l.slice(9)));
  const text = names[0] + ' is the main checkout. The linked worktree is ' + names.slice(1).join(', ') + '.';
  console.log(JSON.stringify({jsonrpc:'2.0',method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text}}}}));
}
if(m.id != null) console.log(JSON.stringify({jsonrpc:'2.0', id:m.id, result:m.method === 'initialize' ? {protocolVersion:1,agentCapabilities:{}} : m.method === 'session/new' ? {sessionId:'s'} : {stopReason:'end_turn'}})) });`);
  for (const [i,h] of ['here','there'].entries()) {
    mkdirSync(join(root,h));
    writeFileSync(join(root,h,'config.json'), JSON.stringify({ daemon: {listen: '127.0.0.1:' + (48763 + i), relay: {enabled:false}},
      agents: {providers: {toy: {extends:'acp',label:'Toy',command:[process.execPath,toy]}}} }));
    engine(h, 'start');
  }
  cli('here','host','add','tcp://127.0.0.1:48764','--label','Server');
  const browserHome = process.env.HOME;
  Object.assign(process.env, env('here'), { PASEO_WS: '48763', DESK_FILES: data });
  const { ask, hosts, addFolder, agentsOf, projectsOf } = await import('../paseo-link.ts');
  const far = await until(async () => (await hosts()).list.find(h => h.online)?.id, 'Server');
  const dirs = new Map<string,string>();
  const remote = new Set(['beacon','charts','rye-front','rye-modern','token-bakehouse','chart-tree','mirror','old-map']);
  const files = ['rye-toast','rye-toast-look','rye-toast-setup','wrapped-pretzel','beacon','charts','rye-front','rye-modern',
    'token-bakehouse','chart-tree','mirror','baker','harbor','tidepool','field-notes','lighthouse','old-map',
    ...Array.from({length:12}, (_,i) => 'draft-' + i)];
  for (const name of files) {
    const main = name === 'rye-toast-look' ? 'rye-toast' : name === 'chart-tree' ? 'charts' : '';
    const cwd = repo(name, dirs.get(main));
    if (name === 'rye-toast' || name === 'mirror') git(cwd,'remote','add','origin','https://example.invalid/map.git');
    await addFolder(cwd, remote.has(name) ? far : '');
    dirs.set(name, cwd);
  }
  const chat = async (folder: string, title: string, lead = '') => {
    const host = remote.has(folder) ? far : '';
    const r = await ask({type:'create_agent_request', labels:lead ? {'paseo.parent-agent-id':lead} : {},
      ...(title === 'Port map' ? { initialPrompt: 'Which worktree belongs to rye-toast?' } : {}),
      config:{provider:'toy',cwd:dirs.get(folder),title}},20000,host);
    assert.ok(r.agentId);
    return r.agentId;
  };
  const baker = await chat('baker','Baker');
  writeFileSync(join(data,'baker.json'),JSON.stringify({id:baker}));
  const orc = await chat('rye-toast','Port map'), route = await chat('rye-toast','Route planner');
  const tide = await chat('tidepool','Species index');
  const signals = await chat('beacon','Signal checks');
  for (const [p,t] of [['harbor','Bookings'],['harbor','Dock fees'],['field-notes','Trip report'],['lighthouse','Night log'],['charts','Depth data'],['beacon','Daily sync']]) await chat(p!,t!);
  const children = ['wrapped-pretzel','rye-toast-look','rye-toast-setup','rye-front','rye-modern','token-bakehouse'];
  for (let i=0; i<20; i++) {
    const folder = i < 12 ? children[i%6]! : i < 16 ? 'rye-front' : i < 18 ? 'tidepool' : 'beacon';
    await chat(folder,'Check ' + (i+1), i < 12 ? orc : i < 16 ? route : i < 18 ? tide : signals);
  }
  const totals = async () => [(await projectsOf()).length + (await projectsOf(far)).length, (await agentsOf()).length + (await agentsOf(far)).length];
  assert.deepEqual(await totals(), [29,31]);
  const start = async () => {
    desk = spawn(process.execPath, [join(import.meta.dirname,'../server.ts')], {cwd:root, stdio:'ignore',
      env:{...env('here'), DESK_TEST:'1', PORT:String(port), PASEO_WS:'48763', DESK_FILES:data}});
    await until(async () => fetch(base).then(r=>r.ok,()=>false), 'desk');
  };
  const state = async (): Promise<any> => (await fetch(base+'/live/state')).json();
  const ready = async () => until(async () => {
    const s = await state(), home = s.sidebar?.home;
    return home?.['mirror@Server'] && home?.['chart-tree@Server'] && s;
  },'origin and worktree mapping');
  const post = async (what:string, body:object) => {
    const r:any = await (await fetch(base+'/live/'+what, {method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
    assert.ok(r.ok,what); return r.data;
  };
  engine('there','stop');
  await start();
  await until(async () => (await state()).sidebar?.home['rye-toast'], 'local seed');
  const offline = await state();
  assert.equal(offline.machines[1].online,false);
  assert.equal(offline.sidebar.home['rye-toast-look'],'rye-toast');
  engine('there','start');
  const first = await ready(), home = first.sidebar.home;
  assert.equal(first.projects.length,29);
  assert.equal(first.agents.length,31);
  assert.equal(first.agents.filter((a:any)=>a.lead).length,20);
  assert.equal(first.baker,baker);
  assert.equal(first.sidebar.error,undefined);
  assert.equal(home['chart-tree@Server'],'charts@Server');
  assert.equal(home['mirror@Server'],'mirror@Server','an empty project is on the first list, whatever its origin');
  for (const name of children) assert.equal(home[name + (remote.has(name) ? '@Server' : '')],'rye-toast');
  assert.equal(Object.keys(home).filter(id => home[id] === id).length,22);
  assert.ok(!JSON.stringify(first).includes('example.invalid'));
  console.log('First answer, 29 projects, 11 direct, 20 children, worktrees and origin OK');
  desk!.kill();
  await until(async () => fetch(base).then(()=>false,()=>true),'shutdown');
  await start();
  assert.deepEqual((await ready()).sidebar.home,home);
  console.log('Desk restart OK');

  const picture = await new Promise<number|null>(resolve => spawn(process.execPath,[join(import.meta.dirname,'browser.mjs'),
    join(import.meta.dirname,'sidebar-live.mjs'),'/tmp/build','48766'],{env:{...env('here'),HOME:browserHome,DESK:base},stdio:'inherit'}).on('exit',resolve));
  assert.equal(picture,0);
  assert.deepEqual(await totals(), [29,31]);
  const changed = await state();
  assert.equal(changed.sidebar.home['draft-0'],'draft-0');
  const late = repo('late'); await addFolder(late,''); dirs.set('late',late); await chat('late','Later agent');   // made by an agent after the first list: it stays in Other
  const added = await post('addproject',{path:repo('new-here')});
  const created = await post('newproject',{machine:far,into:join(root,'files'),name:'new-server'});
  // A bare test repository served only on loopback, as in machines.e2e.ts.
  const bare = join(root,'clone.git');
  git(root,'clone','--bare','-q',dirs.get('harbor')!,bare);
  git(bare,'update-server-info');
  const src = createServer((q,r) => {
    const path = new URL(q.url!,base).pathname;
    try {
      if (!path.startsWith('/clone.git/')) throw new Error();
      r.end(readFileSync(join(root,path)));
    } catch { r.statusCode = 404; r.end(); }
  });
  await new Promise<void>(ok => src.listen(0,'127.0.0.1',ok));
  const url = 'http://127.0.0.1:' + (src.address() as {port:number}).port + '/clone.git';
  let cloned: { id: string };
  try { cloned = await post('cloneproject',{into:join(root,'files'),url}); }
  finally { src.close(); src.closeAllConnections(); }
  const now = await state();
  assert.equal(now.sidebar.home[cloned.id],cloned.id);
  assert.equal(now.sidebar.home[added.id],added.id);
  assert.equal(now.sidebar.home[created.id],created.id);
  console.log('New add, clone and create OK');
  engine('there','stop');
  await until(async () => !(await state()).machines[1].online,'Server offline');
  assert.equal((await state()).sidebar.home[created.id],created.id);
  engine('there','start');
  await until(async () => (await state()).machines[1].online,'Server online');
  assert.equal((await state()).sidebar.home[created.id],created.id);
  desk!.kill();
  await until(async () => fetch(base).then(()=>false,()=>true),'shutdown');
  await start();
  const last = await ready();
  for (const id of [created.id,added.id,cloned.id,'draft-0']) assert.equal(last.sidebar.home[id],id);
  assert.equal(last.sidebar.home.late, undefined);
  assert.ok(last.agents.some((a:any) => a.project === 'late'));
  console.log('Offline, online, restart and no promotion for a later chat OK');
} finally {
  desk?.kill();
  for (const h of ['here','there']) try { engine(h,'stop'); } catch { /* failed to start */ }
  rmSync(root, {recursive:true,force:true});
}
process.exit(0);
