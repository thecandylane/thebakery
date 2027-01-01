// Each rule of the proof and the outside run, with the helper as an argument. No check raises a real prompt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { askOwner, hashFile, makeProofs, prepareHelper, QUIET_MS, HOLD_MS, reasonOf, scopeStamp, useHelper } from './owner-proof.ts';
import { boxArgs, buildDoor, doorTag, holes, limitMs, outBox, outDoor, outNet, outsideFiles, outWay, probeAsks, refusals, refuseStart, startOutside, stray } from './lab-outside.ts';
import type { OutEnd, OutIo } from './lab-outside.ts';
import { frontOf } from '../node/lab-door.ts';
import { openUntil } from '../client/units.ts';
import type { LabState, Scope } from '../client/lab-types.ts';

const DIR = mkdtempSync(join(tmpdir(), 'lab-out-'));
process.env.DESK_FILES = join(DIR, 'files');
const CALLS = join(DIR, 'calls'), fake = join(DIR, 'docker');
// An engine of a few lines on a socket of this user, with one practice lab that runs
const sock = join(DIR, 's'), engine = createServer().listen(sock); engine.unref(); await new Promise((r) => engine.on('listening', r));
process.env.CALLS = CALLS; process.env.DOCKER_HOST = `unix://${sock}`;
writeFileSync(fake, `#!/bin/sh
printf "%s\\n" "$*" >> "$CALLS"
case "$1 $2" in
  "version --format") echo 29.0.0; exit 0;;
  "ps -q") echo c1; exit 0;;
  "inspect c1") echo '[{"NetworkSettings":{"Networks":{"x":{"IPAddress":"10.9.9.9"}}},"Config":{"ExposedPorts":{"8080/tcp":{}}}}]'; exit 0;;
  "image inspect") [ -n "$HAVE_IMAGE" ] && echo sha256:1 && exit 0;;
  "build -t") echo "$4" > "$BUILT"; exit 0;;
esac
exit 1
`);
chmodSync(fake, 0o755);
process.env.DESK_DOCKER = fake;
const owner = join(DIR, 'owner');
writeFileSync(owner, `#!/bin/sh\nwhile [ ! -e ${JSON.stringify(join(DIR, 'go'))} ]; do sleep 0.1; done\nexit 0\n`); chmodSync(owner, 0o755);
process.env.DESK_OWNER_PROOF = owner; process.env.DESK_TEST = '1';
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const { lab, standIn } = await import('./lab.ts');
process.on('exit', () => { try { execFileSync('chmod', ['-R', 'u+w', DIR]); } catch { /* already gone */ } rmSync(DIR, { recursive: true, force: true }); });

const scope = (over: Partial<Scope> = {}): Scope => ({ id: 's1', name: 'Program', permission: 'https://program.example/scope', hosts: ['shop.test'], forbidden: 'no other host', rate: 1, from: '2026-06-01', to: '2026-06-30', ...over });
const day = '2026-06-15';
const no = async () => 1, yes = async () => 0;

test('a Mac with no swiftc, or a changed helper, cannot ask', async () => {
  const why = await prepareHelper(join(DIR, 'no'), join(DIR, 'x.swift'), join(DIR, 'missing-swiftc'));
  assert.match('why' in why ? why.why : '', /swiftc/);
  const bin = join(DIR, 'helper');
  writeFileSync(bin, '#!/bin/sh\nexit 0\n'); chmodSync(bin, 0o755);
  const hash = hashFile(bin);
  assert.equal(useHelper(bin, hash), '');
  writeFileSync(bin, '#!/bin/sh\nexit 1\n');
  assert.match(useHelper(bin, hash), /changed/);
});

test('the prompt names the scope, and a proof is memory, two hours, one scope', async () => {
  const s = scope();
  assert.match(reasonOf(s), /Program/); assert.match(reasonOf(s), /shop\.test/); assert.match(reasonOf(s), /1\/s/);
  let t = 0;
  const p = makeProofs(() => t);
  const asked: string[] = [];
  const ask = async (r: string) => { asked.push(r); return 0; };
  p.begin(s.id); p.end(s.id, (await ask(reasonOf(s))) === 0, scopeStamp(s));
  assert.equal(p.hold(s.id, scopeStamp(s))?.until, HOLD_MS);
  assert.equal(p.view(new Map([[s.id, scopeStamp(s)]])).holds.length, 1);
  assert.equal(p.view(new Map([['other', scopeStamp(s)]])).holds.length, 0, 'a page that does not own the scope is not told');
  assert.equal(p.view(new Map([[s.id, scopeStamp(scope({ ports: [8443] }))]])).holds.length, 0, 'a changed scope is not shown as open');
  assert.equal(p.hold(s.id, scopeStamp(s)), null, 'and its proof is gone, not hidden');
  p.begin(s.id); p.end(s.id, true, scopeStamp(s));
  assert.equal(p.hold(s.id, scopeStamp(scope({ hosts: ['other.test'] }))), null, 'a changed scope ends the proof');
  p.begin(s.id); p.end(s.id, true, scopeStamp(s));
  p.close(s.id);
  assert.equal(p.hold(s.id, scopeStamp(s)), null, 'Close ends it');
  assert.equal(makeProofs(() => t).hold(s.id, scopeStamp(s)), null, 'a restart ends it');
  t = 0; p.begin(s.id); p.end(s.id, true, scopeStamp(s)); t = HOLD_MS; assert.equal(p.hold(s.id, scopeStamp(s)), null, 'two hours, then it is gone');
  const q = makeProofs(() => t);
  t = 0; q.begin(s.id); q.end(s.id, false, scopeStamp(s));
  assert.equal(q.quiet(s.id), true);
  t = QUIET_MS - 1; assert.equal(q.quiet(s.id), true, 'still quiet');
  t = QUIET_MS; assert.equal(q.quiet(s.id), false, '30 s, then it can ask');
  let release: (n: number) => void = () => {};
  const slow = () => new Promise<number>((r) => { release = r; });
  q.begin('a');
  assert.throws(() => q.begin('b'), /already/);
  const bin = join(DIR, 'ask'), reason = join(DIR, 'reason');
  writeFileSync(bin, `#!/bin/sh\nprintf %s "$1" > ${JSON.stringify(reason)}\nexit 0\n`); chmodSync(bin, 0o755);
  assert.equal(await askOwner(bin, reasonOf(s)), 0);
  assert.match(readFileSync(reason, 'utf8'), /shop\.test/);
});

test('the page cannot send a proof, and an unfenced space never starts', async () => {
  writeFileSync(CALLS, '');
  const place = { project: join(DIR, 'p'), root: join(DIR, 'p') };
  const made = await lab({ op: 'make', name: 'Shop' }, place, 1) as { lab: string };
  const saved = await lab({ op: 'scope', lab: made.lab, scope: { name: 'Program', permission: scope().permission, hosts: 'shop.test', forbidden: 'no other host', rate: 1, from: '2026-12-01', to: '2099-12-31' } }, place, 1) as { id: string };
  let asked = 0;
  await assert.rejects(() => lab({ op: 'out', lab: made.lab, scope: saved.id, cmd: 'true', min: 15, proof: true, fenced: true }, place, 1, { fenced: true, ask: async () => { asked++; return 1; } }), /Not you/);
  assert.equal(asked, 1, 'the server asked; the page proof was ignored');
  assert.equal(readFileSync(CALLS, 'utf8'), '', 'a refusal starts nothing');
  await assert.rejects(() => lab({ op: 'out', lab: made.lab, scope: saved.id, cmd: 'true', min: 15 }, place, 1, { ask: yes }), /fenced/);
  assert.equal(readFileSync(CALLS, 'utf8'), '');
  await assert.rejects(() => lab({ op: 'outreplay', lab: made.lab }, place, 1, { fenced: true, ask: yes }), /not replayed/);
});

test('a start needs the fence, the dates, and no second prompt', () => {
  const s = scope();
  assert.match(refuseStart({ fenced: false, scope: s, day, quiet: false, asking: false, proved: true }), /fenced/);
  assert.match(refuseStart({ fenced: true, scope: s, day: '2026-07-01', quiet: false, asking: false, proved: true }), /ended/);
  assert.match(refuseStart({ fenced: true, scope: scope({ permission: '' }), day, quiet: false, asking: false, proved: true }), /permission/);
  assert.match(refuseStart({ fenced: true, scope: s, day, quiet: true, asking: false, proved: false }), /30 s/);
  assert.match(refuseStart({ fenced: true, scope: s, day, quiet: false, asking: true, proved: false }), /already/);
  assert.equal(refuseStart({ fenced: true, scope: s, day, quiet: false, asking: false, proved: true }), '');
  assert.throws(() => limitMs(10), /15 min/);
  assert.equal(limitMs(15), 15 * 60 * 1000);
  assert.match(stray(['bakery-lab-ab-web'], 'ab12cd34'), /outside network/);
  assert.equal(stray(['bakery-out-ab12cd34-door'], 'ab12cd34'), '');
});

test('the command box has no mount, no published port, and only the door beside it', () => {
  const a = boxArgs('ab12cd34', 'node:24-alpine', 'true');
  assert.ok(a.includes('--cap-drop') && a.includes('ALL'));
  assert.ok(!a.includes('-v') && !a.includes('--volume') && !a.includes('-p') && !a.includes('--publish'));
  assert.ok(a.includes(outNet('ab12cd34')));
  assert.ok(a.some((x) => x === 'HTTP_PROXY=http://door:8080'));
  assert.ok(!a.some((x) => x.includes('bakery-lab-')));
  assert.match(holes([{ what: 'door', open: false, got: 'no answer' }]), /door did not answer/);
  assert.match(holes([{ what: 'door', open: true, got: 'answered' }, { what: 'Mac', open: true, got: 'answered' }]), /Mac is open/);
  assert.equal(holes([{ what: 'door', open: true, got: 'answered' }, { what: 'Internet', open: false, got: 'no way there' }]), '');
  const files = outsideFiles('true', scope(), { out: 'hello', err: '', door: '{"t":"refuse","host":"evil.test","why":"not in scope"}\n', why: 'The Mac slept' });
  assert.match(files['note.txt']!, /The Mac slept/);
  for (const name of ['command.txt', 'scope.json', 'out.txt', 'err.txt', 'door.jsonl']) assert.ok(name in files, name);
  assert.match(files['door.jsonl']!, /evil\.test/);
  assert.equal(refusals(files['door.jsonl']!), 'evil.test not in scope');
});

test('the run is tried with every way the fence test of a practice lab has, on the desk\'s own port', async () => {
  const ways = await probeAsks({ IPAM: { Config: [{ Subnet: '172.30.0.0/16' }] }, Containers: {} }, 47911), at = ways.map((w) => w.at);
  assert.equal(ways[0]!.what, 'door');
  for (const x of ['default route', 'host.docker.internal:47911', '172.30.0.1:47911', '169.254.169.254:80', '1.1.1.1:443', '2606:4700:4700::1111:443', 'example.com', '100.64.0.1:22']) assert.ok(at.includes(x), x);
  const mine = Object.values(networkInterfaces()).flatMap((l) => l ?? []).filter((a) => a.family === 'IPv4' && !a.internal);
  if (mine.length) assert.ok(ways.some((w) => w.what === 'This machine' && w.at.endsWith(':47911')));
  assert.ok(at.includes('10.9.9.9:8080'), 'a practice lab that runs now, by its address');
  assert.ok(ways.slice(1).every((w) => w.want === 'shut'));
});

test('the image of the door is built only when it is not here, and in a folder nobody can guess', async () => {
  const source = 'door source', args = join(DIR, 'built');
  writeFileSync(CALLS, ''); process.env.HAVE_IMAGE = '1';
  assert.equal(await buildDoor(source), doorTag(source));
  assert.doesNotMatch(readFileSync(CALLS, 'utf8'), /^build /m, 'it is here: a run also starts with no network');
  delete process.env.HAVE_IMAGE; process.env.BUILT = args;
  await buildDoor(source);
  const a = readFileSync(args, 'utf8').trim(); await buildDoor(source); const b = readFileSync(args, 'utf8').trim();
  assert.notEqual(a, b, 'another folder each time'); assert.equal(existsSync(a), false); assert.equal(existsSync(b), false);
});

const CLOSED = { Internal: true, EnableIPv6: false, Options: { 'com.docker.network.bridge.gateway_mode_ipv4': 'isolated' }, Containers: {} };
const ID = 'ab12cd34';
// A Docker of a few lines: what is on it, and what was asked of it
function io(over: Partial<OutIo> = {}, has: { boxes?: string[]; nets?: string[]; net?: object; way?: object; stuck?: boolean } = {}) {
  const seen = { ran: false, opened: [] as string[], stopped: false, watched: 0, calls: [] as string[], boxes: new Set(has.boxes ?? []), nets: new Set(has.nets ?? []), kill: () => {}, doorGone: () => {}, text: (_t: string) => {} };
  const base: OutIo = {
    sh: async (a) => {
      seen.calls.push(a.join(' '));
      if (a[0] === 'ps') return [...seen.boxes].join('\n');
      if (a[0] === 'rm') { for (const n of a.slice(2)) seen.boxes.delete(n); if (a.includes(outBox(ID))) seen.kill(); return ''; }
      if (a[0] === 'logs') return seen.boxes.has(outDoor(ID)) ? 'all of it\n' : '';
      if (a[1] === 'ls') return [...seen.nets].join('\n');
      if (a[1] === 'rm') { if (has.stuck) throw new Error('has active endpoints'); seen.nets.delete(a[2]!); return ''; }
      if (a[1] === 'create') { const n = a.at(-1)!; if (seen.nets.has(n)) throw new Error('already exists'); seen.nets.add(n); return ''; }
      if (a[1] === 'inspect') return JSON.stringify(a.at(-1) === outWay(ID) ? { ...has.way } : { ...CLOSED, ...has.net });
      return '';
    },
    ways: async () => [{ what: 'door', at: 'door:8080', want: 'open', ask: { host: 'door', port: 8080 } }, { what: 'This machine', at: '10.1.1.1:47911', want: 'shut', ask: { host: '10.1.1.1', port: 47911 } }],
    reach: async () => [{ got: 'answered', open: true }, { got: 'no way there', open: false }],
    open: async (_s, _d, o) => { seen.opened.push(o.name, ...(o.nets ?? [])); seen.boxes.add(o.name); return { name: o.name, beat: '/beat', stop: async () => { seen.stopped = true; seen.boxes.delete(o.name); }, logs: async () => '', drop() {} }; },
    run: async (_id, _image, _cmd, wait) => { seen.ran = true; assert.equal(wait, limitMs(15)); return { out: 'ok\n', err: '', exit: 0, ms: 1 }; },
    watch: async () => { seen.watched++; return () => { seen.watched--; }; },
    follow: (_n, text, closed) => { seen.text = text; seen.doorGone = closed; return () => {}; },
    beating: () => false,
    now: Date.now,
  };
  return Object.assign(seen, base, over);
}
// a command that goes on until its box is taken away
const lasting = (s: () => ReturnType<typeof io>): OutIo['run'] => async () => { s().ran = true; return new Promise((r) => { s().kill = () => r({ out: 'so far\n', err: '', exit: 137, ms: 5 }); }); };
const START = { id: ID, scope: scope(), cmd: 'true', min: 15, day, image: 'door', port: 47911, still: () => '' };

test('a hole, or a stranger on either network, stops the run before the command', async () => {
  const hole = io({ reach: async () => [{ got: 'answered', open: true }, { got: 'answered', open: true }] });
  await assert.rejects(() => startOutside(START, hole), /This machine is open/);
  assert.equal(hole.ran, false); assert.equal(hole.stopped, true); assert.equal(hole.nets.size, 0); assert.equal(hole.watched, 0);
  const labNet = io({}, { way: { Containers: { a: { Name: outDoor(ID) }, b: { Name: 'bakery-lab-ab12-web' } } } });
  await assert.rejects(() => startOutside(START, labNet), /bakery-lab-ab12-web is on the door's way out/);
  assert.equal(labNet.ran, false); assert.equal(labNet.nets.size, 0);
  const strayNet = io({}, { net: { Containers: { a: { Name: 'shop' } } } });
  await assert.rejects(() => startOutside(START, strayNet), /outside network/);
  assert.equal(strayNet.ran, false);
});

test('an address that gives no answer is asked a second time before it counts as shut, and only that one', async () => {
  const NONE = { got: 'no answer', open: false }, DOOR = { got: 'answered', open: true };
  const asked = (second: { got: string; open: boolean }) => { const seen: string[][] = []; return Object.assign(io({ reach: async (_n, _l, asks) => { seen.push(asks.map((a: any) => a.host)); return seen.length === 1 ? [DOOR, NONE] : [second]; } }), { seen }); };
  const slow = asked({ got: 'reached, port closed', open: true });
  await assert.rejects(() => startOutside(START, slow), /This machine is open: reached, port closed/); assert.equal(slow.ran, false); assert.equal(slow.nets.size, 0);
  assert.deepEqual(slow.seen, [['door', '10.1.1.1'], ['10.1.1.1']]);
  const shut = asked(NONE); await (await startOutside(START, shut)).done; assert.equal(shut.ran, true); assert.equal(shut.seen.length, 2, 'twice, not for ever');
  let times = 0; await (await startOutside(START, io({ reach: async () => { times++; return [DOOR, { got: 'no way there', open: false }]; } }))).done; assert.equal(times, 1, 'a plain no is not asked again');
});

test('nothing runs on a network that was there before, or on one that is not closed', async () => {
  const left = io({}, { boxes: [outBox(ID), outDoor(ID)], nets: [outNet(ID), outWay(ID)] });
  await (await startOutside(START, left)).done;
  const at = (x: string) => left.calls.findIndex((c) => c.startsWith(x));
  assert.ok(at(`rm -f ${outBox(ID)}`) >= 0 && at(`rm -f ${outBox(ID)}`) < at('network create') && at(`network rm ${outNet(ID)}`) < at('network create'), 'what was left goes first');
  assert.ok(at(`network rm ${outWay(ID)}`) < at('network create'), 'its way out too');
  const wayLeft = io({}, { nets: [outWay(ID)] }); await (await startOutside(START, wayLeft)).done; assert.ok(wayLeft.calls.findIndex((c) => c === `network rm ${outWay(ID)}`) < wayLeft.calls.findIndex((c) => c.startsWith('network create')));
  const stuck = io({}, { nets: [outNet(ID)], stuck: true });
  await assert.rejects(() => startOutside(START, stuck), /still there/);
  assert.equal(stuck.opened.length, 0); assert.ok(!stuck.calls.some((c) => c.startsWith('network create')));
  const wide = io({}, { net: { Internal: false } });
  await assert.rejects(() => startOutside(START, wide), /not internal/);
  assert.equal(wide.opened.length, 0); assert.equal(wide.nets.size, 0);
  const shut = io({ open: async () => { throw new Error('no door'); } });
  await assert.rejects(() => startOutside(START, shut), /no door/);
  assert.equal(shut.nets.size, 0, 'the door did not open: the network is gone too');
});

test('the door, and only the door, gets a way out: a network of its own for that run, and the machine\'s name server', async () => {
  let given: any; const s = io(); const open = s.open; s.open = async (sc, d, o) => { given = o; return open(sc, d, o); };
  let watched: string[] = []; s.watch = async (_f, _n, nets) => { watched = nets; return () => {}; };
  await (await startOutside(START, s)).done;
  assert.deepEqual([given.front, given.nets, given.dns, given.practice], [outNet(ID), [outWay(ID)], undefined, false]);
  assert.deepEqual(watched, [outNet(ID), outWay(ID)], 'both go when the desk dies');
  const make = s.calls.find((c) => c.startsWith('network create') && c.endsWith(outWay(ID)))!; assert.ok(make && !make.includes('--internal'));
  assert.ok(!boxArgs(ID, 'x', 'true').includes(outWay(ID)));
  const ways = await probeAsks({}, 1, { IPAM: { Config: [{ Gateway: '172.31.0.1' }] }, Containers: { a: { IPv4Address: '172.31.0.2/16' } } });
  for (const x of ['172.31.0.1:8080', '172.31.0.2:8080']) assert.ok(ways.some((w) => w.at === x && w.want === 'shut'), x);
  const on = (address: string) => ({ family: 'IPv4', address }) as any;
  assert.equal(frontOf('172.30.0.0/16', [on('127.0.0.1'), on('172.31.0.2'), on('172.30.0.2')]), '172.30.0.2', 'the door listens to the run only');
  assert.throws(() => frontOf('172.30.0.0/16', [on('172.31.0.2')]), /No address/);
});

test('a script stands for the owner on a test desk only', () => {
  assert.equal(standIn({ DESK_OWNER_PROOF: '/x' }), ''); assert.equal(standIn({ DESK_OWNER_PROOF: '/x', DESK_TEST: '0' }), '');
  assert.equal(standIn({ DESK_OWNER_PROOF: '/x', DESK_TEST: '1' }), '/x');
});

test('a run of another desk on this Mac is not disturbed', async () => {
  const other = io({ beating: () => true }, { boxes: [outDoor('ffff0000')] });
  await assert.rejects(() => startOutside(START, other), /One at a time/);
  assert.ok(!other.calls.some((c) => /^(rm|network)/.test(c)));
});

test('a clear probe runs the command for the chosen minutes and then everything is gone', async () => {
  const clean = io();
  const got = await (await startOutside(START, clean)).done;
  assert.equal(clean.ran, true); assert.equal(got.out, 'ok\n'); assert.equal(got.exit, 0); assert.deepEqual([got.why, got.left], ['', '']);
  assert.deepEqual([clean.boxes.size, clean.nets.size, clean.watched], [0, 0, 0]);
});

test('what could not be taken away is said, and what the run printed is still there', async () => {
  const s = io({}, { stuck: true }), got = await (await startOutside(START, s)).done;
  assert.equal(got.out, 'ok\n'); assert.match(got.left, /network is still there/); assert.equal(s.watched, 1, 'the watcher goes on');
});

test('a sleep of the Mac, the end of the door, and a scope that is gone end the run, and it says so', async () => {
  let ahead = 0;
  const slept = io({ now: () => Date.now() + ahead }); slept.run = lasting(() => slept);
  const a = await startOutside(START, slept); ahead = 60000; let got = await a.done;
  assert.deepEqual([got.why, got.out], ['The Mac slept', 'so far\n']);

  const door = io(); door.run = lasting(() => door);
  const b = await startOutside(START, door); door.text('one line\n'); door.doorGone(); await nap(1200); door.boxes.delete(outDoor(ID)); door.doorGone(); got = await b.done;   // Docker lists it a moment longer than it lives
  assert.deepEqual([got.why, got.out, got.door], ['The door ended', 'so far\n', 'one line\n'], 'its last words are kept, though it is gone');

  // the watcher takes the box first: the door is only seen gone a moment later
  const taken = io(); taken.run = lasting(() => taken);
  const t = await startOutside(START, taken); taken.kill(); setTimeout(() => taken.boxes.delete(outDoor(ID)), 300); got = await t.done;
  assert.deepEqual([got.why, got.out], ['The door ended', 'so far\n']);

  let no = ''; const gone = io(); gone.run = lasting(() => gone);
  const c = await startOutside({ ...START, still: () => no }, gone); no = 'The scope was changed'; got = await c.done;
  assert.equal(got.why, 'The scope was changed');
  const early = io(); await assert.rejects(() => startOutside({ ...START, still: () => 'The scope was changed' }, early), /changed/); assert.equal(early.ran, false);
});

// Two projects on one desk, each with a scope. The run itself is played.
async function two() {
  const day = (n: number) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const body = { name: 'Program', permission: scope().permission, hosts: 'shop.test', forbidden: 'no other host', rate: 1, from: day(-2), to: day(2) };
  const make = async (p: string) => { const at = { project: join(DIR, p), root: join(DIR, p) }, l = (await lab({ op: 'make', name: `Lab ${Math.random()}` }, at, 1) as { lab: string }).lab, sc = (await lab({ op: 'scope', lab: l, scope: body }, at, 1) as { id: string }).id; return { at, lab: l, scope: sc }; };
  let end: (why: string) => void = () => {}, asked = 0; const ended: string[] = [];
  const start = async (): Promise<{ stop(w?: string): Promise<void>; done: Promise<OutEnd> }> => {
    const w = Promise.withResolvers<OutEnd>(); end = (why) => { ended.push(why); w.resolve({ out: 'so far\n', err: '', exit: 137, ms: 1, door: '', why, left: '' }); };
    return { stop: async (x = 'Stopped') => { end(x); }, done: w.promise };
  };
  const gate = { fenced: true, ask: async () => { asked++; return 0; }, start };
  type P = Awaited<ReturnType<typeof make>>;
  return { a: await make(`a${Math.random()}`), b: await make(`b${Math.random()}`), body, ended, asked: () => asked, out: (p: P) => lab({ op: 'out', lab: p.lab, scope: p.scope, cmd: 'true', min: 15 }, p.at, 1, gate), see: async (p: P) => (await lab({ op: 'list' }, p.at, 1) as LabState), end: () => end('') };
}

test('one project is not told of another\'s run or proof, and a second run is refused in words', async () => {
  const t = await two(); let s = await t.see(t.a);
  assert.equal(s.outside.on, false); assert.match(s.outside.why, /Looking/, 'the helper is not ready, and the first look did not wait for it');
  writeFileSync(join(DIR, 'go'), ''); for (let i = 0; i < 50 && !s.outside.on; i++) { await nap(200); s = await t.see(t.a); } assert.equal(s.outside.on, true, s.outside.why);
  await t.out(t.a);
  s = await t.see(t.a); assert.equal(s.outside.run?.scope, t.a.scope); assert.equal(s.outside.holds?.[0]?.id, t.a.scope);
  s = await t.see(t.b); assert.equal(s.outside.run, undefined); assert.equal(s.outside.holds, undefined);
  await assert.rejects(() => t.out(t.b), /One at a time/); assert.equal(t.asked(), 1, 'the owner is not prompted for nothing');
  await lab({ op: 'stop', lab: t.a.lab }, t.a.at, 1); assert.deepEqual(t.ended, ['Stopped']);
  assert.equal((await t.see(t.a)).outside.run, undefined);
  await assert.rejects(() => lab({ op: 'stop', lab: t.a.lab, target: 'shop' }, t.a.at, 1), /No such target/, 'Stop of a target is not Stop of a run');
});

test('a scope changed or taken away, or its lab, ends the run and the proof at once', async () => {
  const t = await two(), { a } = t;
  await t.out(a); await lab({ op: 'scope', lab: a.lab, scope: { ...t.body, id: a.scope } }, a.at, 1); assert.deepEqual(t.ended, [], 'saved as it was: it goes on');
  await lab({ op: 'scope', lab: a.lab, scope: { ...t.body, id: a.scope, rate: 2 } }, a.at, 1);
  assert.deepEqual(t.ended, ['The scope was changed']); let s = await t.see(a);
  assert.equal(s.outside.run, undefined); assert.equal(s.outside.holds, undefined); assert.equal(s.labs.find((l) => l.id === a.lab)!.runs[0]!.title, 'Program: The scope was changed');
  await t.out(a); assert.equal(t.asked(), 2, 'asked again'); await lab({ op: 'unscope', lab: a.lab, id: a.scope }, a.at, 1);
  assert.equal(t.ended[1], 'The scope was taken away'); assert.equal((await t.see(a)).outside.holds, undefined);
  await t.out(t.b); await lab({ op: 'drop', lab: t.b.lab }, t.b.at, 1); assert.equal(t.ended[2], 'The lab was removed');
  assert.ok(!(await t.see(t.b)).labs.some((l) => l.id === t.b.lab));
  await lab({ op: 'back', lab: t.b.lab }, t.b.at, 1); s = await t.see(t.b); assert.equal(s.labs.find((l) => l.id === t.b.lab)!.runs[0]!.kept, ''); assert.equal(s.outside.holds, undefined, 'it came back with what the run printed, and with no proof');
});

test('five past midnight is 00:05, and the pane has no clock of its own', () => {
  assert.equal(openUntil(new Date(2026, 11, 24, 0, 5).toISOString()), 'Open until 00:05');
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, '../client/lab-pane.ts'), 'utf8'), /toLocaleTimeString|hour12/);
});
