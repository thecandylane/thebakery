// An open chat is asked for when its engine says it changed, and not each second: the real server of the desk against a stand-in engine that counts what it is asked.
// And the other way round: a line that breaks, an engine that refuses, and one that goes dumb on an open line never leave an old chat standing.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freePort, nap, standIn, until } from './engine.fixture.ts';

// what only an open chat is asked for each second
const READS = ['fetch_agent_timeline_request', 'agent.queue.sync.request'];

describe('what the engine tells', { concurrency: 2 }, () => {
test('an open chat is asked for when it changed, and never shown old', { timeout: 150000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'told-')), e = await standIn(join(dir, 'engine')), port = await freePort(), B = `http://127.0.0.1:${port}`;
  for (const id of ['still', 'busy', 'net']) e.chats.set(id, { rows: ['one'], queue: [], subs: [] });
  const desk = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: dir, stdio: 'ignore', env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH!, HOME: dir, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(dir, 'desk'), PASEO_HOME: join(dir, 'engine'), PASEO_BIN: e.bin, PASEO_WS: String(e.port), PORT: String(port) } });
  // the page: each open chat once a second, one read at a time, and a read that failed changes nothing
  const page = new Map<string, any>(); let over = false;
  const pull = async (id: string) => { const r = await fetch(`${B}/live/chat?id=${id}&v=${encodeURIComponent(page.get(id)?.v ?? '')}`).catch(() => null); if (r?.status === 200) page.set(id, await r.json()); };
  const pulls = [...e.chats.keys()].map(async (id) => { while (!over) { const t = Date.now(); await pull(id); await nap(Math.max(0, 1000 - (Date.now() - t))); } });
  const says = (id: string, text: string) => () => page.get(id)?.entries.some((x: any) => x.item.text === text) === true, reads = (id: string, from: number) => e.asked.slice(from).filter((a) => a.id === id && READS.includes(a.type) && !a.m.subscribe).length;
  const told = () => until(() => ['still', 'busy', 'net'].every((id) => [...e.subs.values()].filter((s) => s.id === id).length === 2), 'every chat is told of', 10000);
  try {
    await until(() => page.size === 3, 'the chats', 40000); await told(); await nap(2500);

    // an idle one: nothing is asked. Beside it one that changes: each change is on the page in a second or so, and only what changed is asked for
    const from = e.asked.length, quiet = nap(10000);
    const c = e.chats.get('busy')!;
    c.rows.push('two'); e.push('agent_stream', 'agent.timeline.set_subscription.request', 'busy', { agentId: 'busy', event: { type: 'timeline' } });
    assert.ok(await until(says('busy', 'two'), 'a message', 3000) < 1500);
    c.queue.push('waits'); e.push('agent.queue.update', 'agent.queue.sync.request', 'busy', { event: {} });
    assert.ok(await until(() => page.get('busy').queue.list.length === 1, 'the queue', 3000) < 1500);
    c.subs.push('helper'); e.push('agent.provider_subagents.update', 'session.events.set_subscription.request', 'busy', { kind: 'upsert', subagent: { id: 'helper', parentAgentId: 'busy' } });
    assert.ok(await until(() => page.get('busy').subs.length === 1, 'a subagent', 3000) < 1500);
    assert.equal(reads('busy', from), 2, 'one read of the chat, one of its queue');
    // what the owner does shows at the next read, also when the engine says nothing of it
    const r = await fetch(`${B}/live/send`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify({ id: 'busy', text: 'mine' }) }).then((x) => x.json()); assert.deepEqual(r, { ok: true });
    await pull('busy'); assert.ok(says('busy', 'mine')(), 'what was sent is there at once');
    await quiet; assert.equal(reads('still', from), 0, 'nothing is asked of a chat that stands still');

    // a change nobody told of: the net brings it
    e.chats.get('net')!.rows.push('missed'); await until(says('net', 'missed'), 'the net', 22000);

    // the line breaks and the engine tells no more: asked each second, as before
    e.tells = false; e.cut(); const cut = e.asked.length;
    e.chats.get('still')!.rows.push('after the cut'); await until(says('still', 'after the cut'), 'asked on the new line', 5000);
    e.chats.get('still')!.rows.push('and again'); assert.ok(await until(says('still', 'and again'), 'asked each second', 4000) < 2500);
    await nap(3000); assert.ok(reads('still', cut) >= 8, `${reads('still', cut)} reads`);

    // it is there again, and tells: nothing is asked again, and what happened in between is there
    e.tells = true; e.cut(); e.chats.get('still')!.rows.push('in between'); await told(); await until(says('still', 'in between'), 'what happened in between', 3000); await nap(2500);
    const again = e.asked.length; await nap(4000); assert.equal(reads('still', again), 0, 'told once more');

    // the line stays open and is dead. The lists are asked for as a page does, so it is found out
    e.mute(); e.chats.get('still')!.rows.push('behind a dead line'); void fetch(`${B}/live/state`).catch(() => { /* it gets none */ });
    assert.ok(await until(says('still', 'behind a dead line'), 'a new line', 20000) < 14000);
  } finally {
    over = true; desk.kill(); e.stop(); await Promise.allSettled(pulls); await nap(200); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('a way to another machine that did not open in time is taken back', { timeout: 40000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'told-')), e = await standIn(dir, { connectedHosts: true });
  Object.assign(process.env, { PASEO_BIN: e.bin, PASEO_WS: String(e.port) });
  try {
    const { ask } = await import('./paseo-link.ts'), of = (t: string) => e.asked.find((a) => a.type === `hosts.route.${t}.request`)?.m.scopeId;
    await assert.rejects(ask({ type: 'project.list.request' }, 30000, 'far'), /does not answer/);
    await until(() => !!of('close'), 'the way is closed', 2000); assert.ok(of('open')); assert.equal(of('close'), of('open'));
  } finally { e.stop(); rmSync(dir, { recursive: true, force: true }); }
});
});
