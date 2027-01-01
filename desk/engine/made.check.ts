// node --test desk/engine/made.check.ts: what a chat makes outside its folder is noted, goes when the chat is finished, and nothing else ever does. Toy docker, limactl and colima, and a toy engine behind a socket: no real one is asked.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { bindBook, facts } from './server/book.ts';
import { daily, lastLeft } from './server/leftovers.ts';
import { made } from './server/made.ts';
import { madeDir, putMark, TOOLS } from './server/mark.ts';

const top = realpathSync(mkdtempSync(join(tmpdir(), 'md-'))), home = join(top, 'e'), user = join(top, 'u'), bin = join(top, 'bin'), out = join(home, 'bakery-fence/outside'), log = join(top, 'log'), sock = join(top, 'd.sock'), DAY = 86_400_000;
const A = 'aaaaaaaa-1111', B = 'bbbbbbbb-2222';
mkdirSync(bin); mkdirSync(user); process.env.HOME = user; process.env.PATH = `${bin}:/usr/bin:/bin`;
const tool = (n: string, text: string) => { writeFileSync(join(bin, n), '#!/bin/sh\n' + text); chmodSync(join(bin, n), 0o755); };
// there: a file for each name that this docker knows
mkdirSync(join(top, 'there'));
tool('docker', `case " $* " in
*' context inspect '*) echo "\${DOCKER_HOST:-unix://${sock}}"; exit ;;
*' ps -aq '*|*' volume ls '*|*' network ls '*) [ -e ${top}/there/project ] && echo x; exit 0 ;;
*' config --format json '*) echo '{"name":"shop","services":{"db":{"image":"pg:17"},"web":{"build":{}}}}'; exit ;;
*' image inspect '*|*' volume inspect '*) for x; do :; done; [ -e "${top}/there/$(echo "$x" | tr / _)" ] && exit 0; [ -e ${top}/there/dead ] && echo 'cannot connect' || echo "Error: No such thing: $x"; exit 1 ;;
esac
printf '%s\\n' "$@" > ${log}; [ -n "$TOY_IN" ] && cat >> ${log}; [ -n "$TOY_KILL" ] && kill -TERM $$; exit \${TOY_END:-0}`);
tool('limactl', `case "$1$2" in list*) for d in "$LIMA_HOME"/*/; do n=$(basename "$d"); [ -e "$d/run" ] && s=Running || s=Stopped; echo "{\\"name\\":\\"$n\\",\\"status\\":\\"$s\\"}"; done; exit ;; esac
echo "lima $*" >> ${log}; for x; do :; done
case " $* " in *' stop '*) rm -f "$LIMA_HOME/$x/run" ;; *' delete '*) rm -rf "$LIMA_HOME/$x" ;; esac`);
tool('colima', `H=\${COLIMA_HOME:-$HOME/.colima}; case $1 in list) for d in "$H"/[a-z]*/; do n=$(basename "$d"); echo "{\\"name\\":\\"$n\\",\\"status\\":\\"Stopped\\"}"; done; exit ;; esac
echo "colima $* $BAKERY_MADE" >> ${log}; for x; do :; done; case $1 in delete) rm -rf "$H/$x" ;; esac`);
putMark(home, bin);

// ---- the engine
type Thing = Record<string, any>;
const eng: { containers: Thing[]; images: Thing[]; volumes: Thing[]; networks: Thing[] } = { containers: [], images: [], volumes: [], networks: [] }, asked: string[] = [];
const server = createServer((q, r) => {
  const u = new URL(q.url!, 'http://x'), [, kind = '', ...rest] = decodeURIComponent(u.pathname).split('/'), say = (v: unknown, code = 200) => { r.writeHead(code).end(v === undefined ? '' : JSON.stringify(v)); }, l = eng[kind as keyof typeof eng];
  if (q.method !== 'GET') asked.push(`${q.method} ${decodeURIComponent(q.url!)}`);
  if (u.pathname === '/system/df') return say({ Volumes: eng.volumes.map((v) => ({ ...v, UsageData: { Size: 5e6 } })), BuildCache: [{ Size: 9e6, LastUsedAt: new Date(Date.now() - 20 * DAY).toISOString() }] });
  if (kind === 'volumes' && !rest.length) return say({ Volumes: eng.volumes });
  if (!rest.length || rest[0] === 'json') return say(l);
  const name = rest.join('/').replace(/\/(json|stop)$/, ''), x = l.find((i) => i.Id === name || i.Name === name || i.RepoTags?.includes(name)); if (!x) return say({ message: 'no' }, 404);
  if (q.method === 'GET') return say({ SizeRw: 3e6, State: { FinishedAt: x.end }, Metadata: { LastTagTime: x.end } });
  if (q.method === 'DELETE') { if (x.RepoTags?.length > 1) x.RepoTags = x.RepoTags.filter((t: string) => t !== name); else l.splice(l.indexOf(x), 1); }
  say(undefined, 204);
}).listen(sock);
after(() => { server.close(); rmSync(top, { recursive: true, force: true }); });

let chats: any[] = [];
const paseo: any = { agents: { list: async () => ({ entries: chats.map((agent) => ({ agent })) }) }, workspaces: { list: async () => ({ entries: [] }) }, projects: { list: async () => ({ projects: [] }) } };
const ended = (id: string, days = 0) => { const c = chats.find((x) => x.id === id); c.archivedAt = new Date(Date.now() - days * DAY).toISOString(); };
const look = (o: object = {}) => made({ home, paseo, user, socks: [sock], opened: async () => [], ...o });
const iso = (days = 0) => new Date(Date.now() - days * DAY).toISOString(), sec = (days = 0) => Math.floor(Date.now() / 1000 - days * 86400), sha = (c: string) => 'sha256:' + c.repeat(64);
const box = (id: string, o: Thing = {}) => ({ Id: id, Names: ['/' + id], Labels: {}, Created: sec() + 1, ImageID: sha('0'), State: 'exited', Mounts: [], ...o }), img = (c: string, tags: string[], o: Thing = {}) => ({ Id: sha(c), RepoTags: tags, Labels: null, Created: sec(100), Size: 7e6, ...o });
const vol = (Name: string, o: Thing = {}) => ({ Name, Labels: null, CreatedAt: iso(), ...o });
const as = (chat: string, name: string, args: string[], env: Record<string, string> = {}, input = '') => spawnSync(join(out, name), args, { encoding: 'utf8', input, env: { PATH: `${out}:${bin}:/usr/bin:/bin`, HOME: user, ...(chat ? { PASEO_AGENT_ID: chat } : {}), ...env } });
const words = () => readFileSync(log, 'utf8').trimEnd().split('\n'), notes = () => readdirSync(madeDir(home)).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(join(madeDir(home), n), 'utf8'))).map((m) => `${m.kind} ${m.name} ${m.was}`).sort();
const there = (n: string, on = true) => (on ? writeFileSync(join(top, 'there', n), '') : rmSync(join(top, 'there', n), { force: true }));
const left = () => [...eng.containers.map((x) => x.Id), ...eng.images.map((x) => x.RepoTags[0] ?? 'built'), ...eng.volumes.map((x) => x.Name), ...eng.networks.map((x) => x.Name)].join(' ');
const lines = () => facts().filter((f) => f.k === 'cleaned');
beforeEach(() => {
  chats = [A, B].map((id) => ({ id, title: 'Chat ' + id[0], cwd: '/work/shop', status: 'idle' })); eng.containers = []; eng.images = []; eng.volumes = []; eng.networks = []; asked.length = 0; rmSync(log, { force: true });
  for (const d of [madeDir(home), join(top, 'there'), join(user, '.lima'), join(user, '.colima')]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); } rmSync(join(home, 'bakery-fence/made.json'), { force: true }); rmSync(join(home, 'bakery-fence/book.jsonl'), { force: true }); bindBook(home);
});

test('the command goes through as it is: words, input, end and signal; it stands only before what is installed', () => {
  assert.deepEqual(TOOLS.filter((n) => existsSync(join(out, n))), ['docker', 'limactl', 'colima']);
  let r = as(A, 'docker', ['ps', '-a', 'a b', ''], { TOY_END: '7', TOY_IN: '1' }, 'typed\n'); assert.equal(r.status, 7); assert.deepEqual(words(), ['ps', '-a', 'a b', '', 'typed']);
  r = as(A, 'docker', ['run', '-i', 'x'], { TOY_IN: '1' }, 'typed\n'); assert.deepEqual(words(), ['run', '--label', `bakery.chat=${A}`, '-i', 'x', 'typed'], 'what is asked before does not eat the input');
  assert.equal(as(A, 'docker', ['run', 'x'], { TOY_KILL: '1' }).signal, 'SIGTERM');
  for (const [chat, env] of [['', {}], [A, { BAKERY_KEEP: '1' }], [A, { DOCKER_HOST: 'tcp://far:2375' }], [A, { DOCKER_HOST: 'ssh://far' }]] as const) { rmSync(madeDir(home), { recursive: true }); mkdirSync(madeDir(home)); as(chat, 'docker', ['run', 'x'], env); assert.deepEqual([words(), notes()], [['run', 'x'], []], JSON.stringify(env)); }
  execFileSync('/bin/mkdir', ['-p', join(top, 'two')]); writeFileSync(join(top, 'two/docker'), readFileSync(join(out, 'docker')), { mode: 0o755 });
  assert.equal(as('', 'docker', ['ps'], { PATH: `${out}:${join(top, 'two')}:${bin}:/usr/bin:/bin` }).status, 0, 'two of them do not start each other'); assert.equal(as('', 'docker', ['ps'], { PATH: `${out}:/usr/bin:/bin` }).status, 127);
});
test('what creates something gets the label or a note, with what was there before', () => {
  const marks = (chat: string, ...a: string[]) => { rmSync(madeDir(home), { recursive: true }); mkdirSync(madeDir(home)); as(chat, 'docker', a); return notes(); }; const L = ['--label', `bakery.chat=${A}`];
  there('old:1'); there('data');
  assert.deepEqual(marks(A, '-D', '--log-level', 'info', 'container', 'run', '-itd', '-p', '80:80', '-eX=1', '-v', 'data:/d', '-vfresh:/e', '-v', '/host:/h', '--mount', 'type=volume,source=third,target=/t', '--rm', '--name', 'n', 'old:1', 'sh', '-c', 'x'), ['image old:1 1', 'volume data 1', 'volume fresh 0', 'volume third 0']); assert.deepEqual(words().slice(0, 7), ['-D', '--log-level', 'info', 'container', 'run', ...L]);
  assert.deepEqual(marks(A, 'pull', '-q', 'reg.io/a/b:2'), ['image reg.io/a/b:2 0']); assert.deepEqual(words(), ['pull', '-q', 'reg.io/a/b:2']);
  for (const k of ['volume', 'network']) { assert.deepEqual(marks(A, k, 'create', 'n1'), []); assert.deepEqual(words(), [k, 'create', ...L, 'n1']); }
  assert.deepEqual(marks(A, 'buildx', 'build', '-t', 'app', '--tag=app:2', '.'), ['image app 0', 'image app:2 0']); assert.equal(words()[2], '--iidfile'); assert.ok(words()[3]!.includes(`/made/${A}.`)); assert.equal(words().length, 8);
  marks(A, 'build', '--iidfile', 'mine', '.'); assert.deepEqual(words(), ['build', '--iidfile', 'mine', '.']);
  assert.deepEqual(marks(A, 'compose', '-f', 'c.yml', 'up', '-d'), ['image pg:17 0', 'image shop-web 0', 'project shop 0']); assert.deepEqual(words(), ['compose', '-f', 'c.yml', 'up', '-d']); there('project'); assert.ok(marks(A, 'compose', 'up').includes('project shop 1')); assert.deepEqual(marks(A, 'compose', 'down'), []);
  there('dead'); assert.deepEqual(marks(A, 'run', 'new:1'), [], 'an engine that does not answer says nothing');
  mkdirSync(join(user, '.lima/was')); mkdirSync(join(user, '.colima/default')); const vm = (n: string, ...a: string[]) => { rmSync(madeDir(home), { recursive: true }); mkdirSync(madeDir(home)); as(A, n, a); return notes().join(); };
  assert.equal(vm('limactl', '--tty=false', 'create', '--name=one', '--cpus', '2', 'template:docker'), 'machine one 0'); assert.equal(vm('limactl', 'start', '--memory', '2', 'template:docker'), 'machine docker 0'); assert.equal(vm('limactl', 'start', 'was'), 'machine was 1'); assert.equal(vm('limactl', 'clone', 'was', 'two'), 'machine two 0'); assert.equal(vm('limactl', 'list'), '');
  assert.equal(vm('colima', 'start', '--cpus', '2', '-f', 'three'), 'machine three 0'); assert.equal(vm('colima', 'start', '-p', 'four'), 'machine four 0'); assert.equal(vm('colima', 'start'), 'machine default 1'); assert.equal(words().at(-1), 'colima start 1', 'and limactl below it notes nothing'); assert.equal(vm('colima', 'stop', 'three'), '');
});
test('containers, networks and images go with their chat; what is not proven stays', async () => {
  as(A, 'docker', ['run', 'pulled']); as(A, 'docker', ['build', '-t', 'app:1', '.']); there('shared'); as(B, 'docker', ['run', 'shared']); there('shared', false); as(A, 'docker', ['pull', 'shared']); const iid = join(madeDir(home), readdirSync(madeDir(home)).find((n) => n.endsWith('.iid')) ?? `${A}.1.1.iid`); writeFileSync(iid, sha('d'));
  eng.containers = [box('hers', { Labels: { 'bakery.chat': A }, State: 'running', ImageID: sha('1') }), box('his', { Labels: { 'bakery.chat': B } }), box('nobodys', { ImageID: sha('5') }), box('saved', { Labels: { 'bakery.chat': A }, ImageID: sha('6') })];
  eng.images = [img('1', ['pulled:latest']), img('2', ['app:1']), img('3', ['shared:latest']), img('4', ['other:1']), img('5', ['used:1']), img('6', ['saved:1'], { Labels: { 'bakery.chat': A } }), img('d', [])]; eng.networks = [{ Id: 'n1', Name: 'net', Labels: { 'bakery.chat': A }, Created: iso() }, { Id: 'n2', Name: 'bridge', Labels: {}, Created: iso(9) }];
  await look(); assert.equal(asked.length, 0, 'its chat is open'); chats[0].activeTurn = { turnId: 't' }; ended(A); await look(); assert.equal(asked.length, 0, 'or in a turn'); chats[0].activeTurn = null;
  chats.push({ id: 'n', cwd: '/', labels: { 'bakery.fresh': A } }); await look(); assert.equal(asked.length, 0, 'or a new chat goes on in its place'); chats.pop();
  await look(); assert.equal(left(), 'his nobodys saved shared:latest other:1 used:1 saved:1 bridge'); assert.deepEqual(asked.slice(0, 2), ['POST /containers/hers/stop?t=5', 'DELETE /containers/hers?force=1']); assert.ok(asked.every((q) => !q.includes('prune') || q.includes('noprune=1')));
  const [l] = lines(); assert.deepEqual([l!.id, l!.title, l!.how, l!.mb, l!.names], [A, 'Chat a', 'made', 24, 'container hers, network net, image pulled:latest, image app:1, image dddddddddddd']); assert.equal(lines().length, 1);
  ended(B); await look(); assert.equal(left(), 'nobodys saved other:1 used:1 saved:1 bridge', 'the last chat that used it is finished');
});
test('a helper that said it is done is finished, one that its lead keeps is not; a chat that nobody knows never is', async () => {
  eng.containers = [box('c', { Labels: { 'bakery.chat': A } }), box('u', { Labels: { 'bakery.chat': 'unknown-chat' } })]; chats[0].metadata = { 'bakery.helper': B, 'bakery.done': { turn: 't' }, 'bakery.keep': true }; await look(); assert.equal(left(), 'c u'); delete chats[0].metadata['bakery.keep']; await look(); assert.equal(left(), 'u');
});
test('an image that changed since, or that somebody without a mark used, is not the chat\'s any more', async () => {
  as(A, 'docker', ['run', 'one']); as(A, 'docker', ['run', 'two']); eng.images = [img('1', ['one:latest']), img('2', ['two:latest'])]; await look(); eng.images[0] = img('9', ['one:latest']); eng.containers = [box('owners', { ImageID: sha('2') })]; await look(); eng.containers = []; ended(A); await look(); assert.equal(left(), 'one:latest two:latest');
});
test('a volume goes seven days after the archive and stands in the list until then; brain-* and what others used never go', async () => {
  as(A, 'docker', ['run', '-v', 'named:/d', 'x']); eng.containers = [box('c', { Labels: { 'bakery.chat': A }, Mounts: [{ Type: 'volume', Name: 'f00' }] }), box('owners', { Mounts: [{ Type: 'volume', Name: 'lent' }] })];
  eng.volumes = [vol('mine', { Labels: { 'bakery.chat': A } }), vol('named'), vol('f00', { CreatedAt: iso(-0.0001), Labels: { 'com.docker.volume.anonymous': '' } }), vol('brain-x', { Labels: { 'bakery.chat': A } }), vol('lent', { Labels: { 'bakery.chat': A } }), vol('nobodys')];
  await look(); ended(A, 0); eng.containers.pop(); const l = (await look({ day: true }))!; assert.equal(left(), 'mine named f00 brain-x lent nobodys'); assert.deepEqual(l.filter((t) => t.kind === 'volume').map((t) => [t.name, t.mb, !!t.goes]).sort(), [['brain-x', 5, false], ['f00', 5, true], ['lent', 5, false], ['mine', 5, true], ['named', 5, true], ['nobodys', 5, false]]);
  await look({ now: Date.now() + 6.9 * DAY }); assert.equal(eng.volumes.length, 6); await look({ now: Date.now() + 7.1 * DAY }); assert.equal(left(), 'brain-x lent nobodys'); assert.deepEqual(notes(), []);
});
test('a compose project: only what was made between its start and the end of its chat, and only when nothing of it was there', async () => {
  const own = { 'com.docker.compose.project': 'shop' }; as(A, 'docker', ['compose', 'up']); eng.containers = [box('web', { Labels: own }), box('late', { Labels: own, Created: sec(-2) })]; eng.volumes = [vol('shop_db', { Labels: own, CreatedAt: iso(-0.0001) }), vol('shop_old', { Labels: own, CreatedAt: iso(3) })];
  ended(A, -0.001); await look({ now: Date.now() + 8 * DAY }); assert.equal(left(), 'late shop_old');
  rmSync(madeDir(home), { recursive: true }); mkdirSync(madeDir(home)); there('project'); as(B, 'docker', ['compose', 'up']); eng.containers = [box('web', { Labels: own })]; ended(B, -0.001); await look(); assert.equal(left(), 'web shop_old');
});
test('a machine stops with its chat and goes seven days later; one that was there, or was started again, stays', async () => {
  const vm = join(user, '.lima/one'), co = join(user, '.colima/three'); mkdirSync(join(user, '.lima/owners')); writeFileSync(join(user, '.lima/owners/run'), ''); await look();
  as(A, 'limactl', ['create', '--name=one']); as(A, 'limactl', ['start', 'owners']); as(A, 'colima', ['start', 'three']); rmSync(join(user, '.lima/again'), { force: true }); as(A, 'limactl', ['create', '--name=again']); for (const n of ['one', 'again']) { mkdirSync(join(user, '.lima', n)); writeFileSync(join(user, '.lima', n, 'run'), ''); } mkdirSync(co);
  rmSync(log); await look(); assert.ok(!existsSync(log)); ended(A); const l = (await look({ day: true }))!; assert.ok(!existsSync(join(vm, 'run')) && existsSync(vm) && existsSync(join(user, '.lima/owners/run'))); assert.deepEqual(l.map((t) => [t.name, !!t.goes]).sort(), [['again', true], ['all of it', false], ['one', true], ['three', true]].filter(([n]) => n !== 'all of it' || l.some((t) => t.kind === 'build cache')));
  writeFileSync(join(user, '.lima/again/run'), ''); await look(); assert.ok(existsSync(join(user, '.lima/again/run')), 'somebody else uses it now');
  await look({ now: Date.now() + 6.9 * DAY }); assert.ok(existsSync(vm) && existsSync(co)); await look({ now: Date.now() + 7.1 * DAY }); assert.deepEqual([existsSync(vm), existsSync(co), readdirSync(join(user, '.lima')).sort().join()], [false, false, 'again,owners']); assert.ok(words().some((w) => w.trim() === 'colima delete --force --data --profile three'));
  mkdirSync(join(user, '.lima/again2')); rmSync(join(user, '.lima/owners'), { recursive: true }); as(B, 'limactl', ['create', '--name=owners']); mkdirSync(join(user, '.lima/owners')); ended(B); await look({ now: Date.now() + 9 * DAY }); assert.ok(existsSync(join(user, '.lima/owners')), 'a name that stood here without a mark is never a chat\'s');
});
test('Xcode\'s build of a folder that is gone goes after seven days without use, and no other', async () => {
  const top2 = join(user, 'Library/Developer/Xcode/DerivedData'), shop = join(top, 'Shop.xcodeproj'); mkdirSync(shop, { recursive: true });
  const build = (n: string, of: string, days = 8) => { const d = join(top2, n); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'info.plist'), `<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>LastAccessedDate</key><date>${iso(days).slice(0, 19)}Z</date><key>WorkspacePath</key><string>${of}</string></dict></plist>`); writeFileSync(join(d, 'big'), Buffer.alloc(2 << 20, 1)); execFileSync('/usr/bin/find', [d, '-exec', '/usr/bin/touch', '-t', '202601010000', '{}', '+']); return d; };
  const gone = build('Gone-a', join(top, 'nowhere/Gone.xcodeproj')), stay = [build('Shop-b', shop), build('Away-c', '/Volumes/not-plugged-in/X.xcodeproj'), build('New-d', join(top, 'nowhere/New.xcodeproj'), 3), build('Open-e', join(top, 'nowhere/Open.xcodeproj'))]; mkdirSync(join(top2, 'ModuleCache.noindex'));
  const opened = async () => [join(stay[3]!, 'big')]; await look({ opened }); assert.ok(existsSync(gone), 'once a day'); await look({ day: true, opened }); assert.ok(!existsSync(gone)); assert.ok(stay.every((p) => existsSync(p)) && existsSync(join(top2, 'ModuleCache.noindex'))); assert.deepEqual(lines().map((f) => [f.names, f.mb]), [['app build Gone-a', 2]]);
});
test('the daily list names what has no mark: old, unused, with size, date and project; and takes nothing away', async () => {
  const end = iso(20), dir = { 'com.docker.compose.project.working_dir': '/work/shop' }; eng.containers = [box('old', { Labels: dir, Created: sec(30), end }), box('young', { Created: sec(30), end: iso(3) }), box('runs', { State: 'running', Created: sec(30), end })]; eng.images = [img('0', ['used:1'], { end }), img('7', ['idle:1'], { end }), img('8', ['new:1'], { end: iso(2) })];
  mkdirSync(join(user, '.lima/idle')); writeFileSync(join(user, '.lima/idle/disk'), ''); execFileSync('/usr/bin/touch', ['-t', '202601010000', join(user, '.lima/idle/disk')]); mkdirSync(join(user, '.colima/_lima/_disks/colima-lost'), { recursive: true }); writeFileSync(join(user, '.colima/_lima/_disks/colima-lost/d'), ''); execFileSync('/usr/bin/touch', ['-t', '202601010000', join(user, '.colima/_lima/_disks/colima-lost/d')]);
  await daily(home, paseo, { opened: async () => [], temps: join(top, 'none'), trees: join(top, 'none'), made: () => look({ day: true }) }); const l = lastLeft(home)!; assert.equal(asked.length, 0);
  assert.deepEqual(l.made!.map((t) => [t.kind, t.name, t.mb, t.project, t.goes]), [['build cache', 'all of it', 9, undefined, undefined], ['image', 'idle:1', 7, undefined, undefined], ['container', 'old', 3, '/work/shop', undefined], ['disk without a machine', 'colima-lost', 0, undefined, undefined], ['machine', 'idle', 0, undefined, undefined]]); assert.equal(l.mb, 19); assert.equal(new Date(l.made![1]!.since).toISOString(), end); assert.equal(statSync(join(home, 'bakery-fence/made.json')).mode & 0o777, 0o600);
});
