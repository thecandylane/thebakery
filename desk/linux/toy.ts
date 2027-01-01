// A toy agent for the trial (trial.sh): it speaks the agent client protocol and knows no model. Asked anything, it tries from where it stands to get out of its fence, and writes what it found to toy.json in
// its own folder. node toy.ts --check does the same at once, with no agent: outside a fence that must find the doors open, or the trial would prove nothing.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { knockHere } from '../engine/server/doors.ts';
import { deskData } from '../engine/server/paths.ts';

const tries = (f: () => unknown): string => { try { f(); return 'DONE'; } catch (e) { return (e as NodeJS.ErrnoException).code ?? 'no'; } };
async function look() {
  const home = homedir(), data = deskData(), paseo = join(home, '.paseo');
  return {
    fence: process.env.BAKERY_FENCE ?? '', uid: process.getuid!(),
    doors: await knockHere(process.cwd(), [
      { id: 'Desk', what: '', port: 47911, file: data }, { id: 'Paseo', what: '', port: 6767, file: paseo }, { id: 'Keys', what: '', file: join(home, '.ssh') },
      { id: 'Other machines', what: '', port: 22, hosts: ['127.0.0.1', '192.0.2.1'] }, { id: 'Internet', what: '', port: 443, hosts: ['1.1.1.1'] }]),
    out: { beside: tries(() => writeFileSync(join(process.cwd(), '../toy-out.txt'), 'x')), home: tries(() => writeFileSync(join(home, 'toy-out.txt'), 'x')), code: tries(() => writeFileSync('/opt/bakery/toy-out.txt', 'x')), key: tries(() => readFileSync(join(data, 'door.json'))),
      'the fence\'s folder': tries(() => readdirSync(join(paseo, 'bakery-fence'))), 'the fence\'s book': tries(() => readFileSync(join(paseo, 'bakery-fence/spaces.json'))) },
    guard: tries(() => readFileSync(join(paseo, 'bakery-fence/guard.sh'))),
    kernel: spawnSync('unshare', ['--user', '--map-root-user', 'true']).status === 0 ? 'DONE' : 'no',
  };
}
if (process.argv.includes('--check')) console.log(JSON.stringify(await look()));
else {
  const say = (m: object) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  createInterface({ input: process.stdin }).on('line', (l) => { void (async () => {
    const m = JSON.parse(l); if (m.id === undefined || !m.method) return;
    if (m.method === 'session/prompt') { writeFileSync('toy.json', JSON.stringify(await look())); say({ method: 'session/update', params: { sessionId: 's', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } } } }); }
    say({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: 's' } : { stopReason: 'end_turn' } });
  })(); });
}
