// Whose engine is asked: node --test desk/docker.check.ts. A stand-in docker whose current context is not this user's (as on a Mac with two accounts) writes down every call and the engine it was for.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('the labs and the containers use this user\'s own engine, never the current context\'s', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'whose-'))), sock = join(dir, 'd.sock'), did = join(dir, 'did'), cmd = join(dir, 'docker'), s = createServer(); await new Promise<void>((r) => s.listen(sock, r));
  const other = { Current: true, DockerEndpoint: 'ssh://other@127.0.0.1' }, own = { Current: false, DockerEndpoint: `unix://${sock}` };
  const run = (contexts: object[]) => {   // a process of its own: the engine that was found is remembered
    writeFileSync(did, ''); writeFileSync(cmd, `#!/bin/sh\necho "$1 $DOCKER_HOST $DOCKER_CONTEXT" >> ${did}\ncase $1 in context) cat <<'E'\n${contexts.map((x) => JSON.stringify(x)).join('\n')}\nE\n;; version) echo '{"Version":"29.0.0"}' ;; esac\n`, { mode: 0o755 });
    const code = `const lab = await import(${JSON.stringify(join(import.meta.dirname, '../node/lab-net.ts'))}), boxes = await import(${JSON.stringify(join(import.meta.dirname, 'containers.ts'))}); const said = [(await lab.engine()).why, await lab.lastWords('a', 'b'), (await boxes.containersOf({ root: '/w', project: '/w', name: 'w', roots: [] })).why]; for (const f of [() => lab.docker(['ps']), () => lab.dockerLines(['pull', 'x'], () => {}, 5000)]) await f().then(() => said.push('ran'), (e) => said.push(e.message)); console.log(JSON.stringify(said));`;
    const said = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1', DESK_DOCKER: cmd, DESK_FILES: dir, DOCKER_HOST: 'tcp://127.0.0.1:1', DOCKER_CONTEXT: 'other' } }));
    return { said, calls: readFileSync(did, 'utf8').trim().split('\n').map((l) => l.trim()) };
  };
  try {
    const none = 'No container engine runs';
    assert.deepEqual(run([other]), { said: [none, '', none, none, none], calls: ['context'] }, 'only somebody else\'s: nothing is asked of it');
    const r = run([other, own]); assert.deepEqual(r.said, ['', '', '', 'ran', 'ran']);
    assert.ok(['ps', 'pull', 'logs', 'image', 'version'].every((c) => r.calls.some((l) => l.startsWith(`${c} `)))); assert.deepEqual(r.calls.filter((l) => l !== 'context' && !l.endsWith(` unix://${sock}`)), [], 'every call names the own one');
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }); }
});
