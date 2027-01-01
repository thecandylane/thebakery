// Dictation with an engine of ours (speech.ts), on an engine made up here that keeps its settings and its model as Paseo 0.22.3 does. The real one: e2e/speech.e2e.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { QUIET, quietHome, speech, why } from './speech.ts';

const ID = 'parakeet', SIZE = 482440461;
function engine(more: { ours?: boolean; free?: number; stt?: object } = {}) {
  const w = { on: false, m: { status: 'not_installed' } as Record<string, unknown>, free: more.free ?? 5e10, asked: [] as string[] };
  const ask = async (q: any) => {
    w.asked.push(q.type);
    if (q.type === 'get_daemon_config_request') return { config: { features: { dictation: { enabled: w.on, stt: more.stt ?? { provider: 'local' } } } } };
    if (q.type === 'set_daemon_config_request') { assert.deepEqual(q.config, { features: { dictation: { enabled: true } } }, 'nothing else of the settings'); w.on = true; return {}; }
    if (q.type === 'speech.local_models.download.request') { assert.equal(q.modelId, ID); w.m = { status: 'downloading', receivedBytes: 0, totalBytes: 0 }; return {}; }
    return { models: [{ id: 'kokoro', kind: 'tts', isDefault: true, status: 'not_installed', downloadSizeBytes: 1 }, { id: ID, kind: 'stt', isDefault: true, downloadSizeBytes: SIZE, ...w.m }] };
  };
  return { w, s: speech({ ours: () => more.ours ?? true, home: tmpdir(), mic: async () => true, ask, free: () => w.free }) };
}
const writes = (a: string[]) => a.filter((t) => /set_|download/.test(t));

test('a new home has dictation and voice off, one with settings stays as it is', () => {
  const dir = mkdtempSync(join(tmpdir(), 'speech-')), read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  try {
    const home = join(dir, 'new'), file = join(home, 'config.json'); assert.equal(quietHome(home), true);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).features, { dictation: { enabled: false }, voiceMode: { enabled: false } }); assert.equal(statSync(file).mode & 0o777, 0o600);
    writeFileSync(file, '{"version":1}'); assert.equal(quietHome(home), false); assert.equal(readFileSync(file, 'utf8'), '{"version":1}');
    // the two other places that write such a home
    const line = read('linux/bakery.sh').split('\n').find((l) => l.includes('.paseo/config.json" ] || printf'))!, json = /printf "%s\\n" "(\{.*\})" >/.exec(line)![1]!.replaceAll('\\"', '"');
    assert.deepEqual(JSON.parse(json).features, QUIET); assert.ok(read('mac/place.mjs').includes('features: { dictation: { enabled: false }, voiceMode: { enabled: false } }'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('it asks first; the yes turns it on and fetches, and it says how far, and when it is there', async () => {
  const { w, s } = engine(); assert.deepEqual(await s.state(), { mic: true, need: 'ask', mb: 482 }); assert.deepEqual(writes(w.asked), [], 'looking changes nothing');
  assert.deepEqual(await s.get(), { mic: true, mb: 482, need: 'coming', of: 0 }); assert.equal(w.on, true); assert.deepEqual(writes(w.asked), ['set_daemon_config_request', 'speech.local_models.download.request']);
  w.m = { status: 'downloading', receivedBytes: SIZE / 4, totalBytes: SIZE }; assert.equal((await s.state()).of, 0.25); await s.get(); assert.equal(writes(w.asked).length, 2, 'a second press fetches nothing twice');
  w.m = { status: 'extracting' }; assert.equal((await s.state()).need, 'coming'); w.m = { status: 'installed' }; assert.deepEqual(await s.state(), { mic: true, mb: 482 });
});

test('no network and a full disk are said plainly, and the next press tries again', async () => {
  const { w, s } = engine(); await s.get(); w.m = { status: 'failed', error: 'fetch failed' };
  assert.deepEqual(await s.state(), { mic: true, mb: 482, need: 'failed', text: 'No internet. Check your connection.' }); assert.equal((await s.get()).need, 'coming'); assert.equal(writes(w.asked).filter((t) => t.startsWith('set_')).length, 1);
  assert.match(why('tar exited with code 1', 1e8), /almost full/); assert.match(why('Model archive size mismatch: expected 2, got 1', 5e10), /not the file it should be/); assert.match(why('ENOSPC: no space left on device, write', 5e9), /almost full/); assert.match(why('Failed to download x: 503 no', 5e10), /did not come/);
  const full = engine({ free: 1e9 }); await assert.rejects(full.s.get(), /This disk is almost full\. Free 1\.2 GB first\./); assert.deepEqual(writes(full.w.asked), [], 'nothing was begun'); assert.equal((await full.s.state()).need, 'ask');
});

test('a model that is here is only turned on; a Paseo of the person’s own, and a service of theirs, are left alone', async () => {
  const here = engine(); here.w.m = { status: 'installed' }; assert.equal((await here.s.state()).need, 'off'); assert.deepEqual(await here.s.get(), { mic: true, mb: 482 }); assert.deepEqual(writes(here.w.asked), ['set_daemon_config_request']);
  const theirs = engine({ ours: false }); assert.deepEqual(await theirs.s.state(), { mic: true }); assert.deepEqual(await theirs.s.get(), { mic: true }); assert.deepEqual(theirs.w.asked, [], 'not even asked');
  const service = engine({ stt: { provider: 'openai' } }); assert.deepEqual(await service.s.get(), { mic: true }); assert.deepEqual(writes(service.w.asked), []);
});
