// The pixel fonts are named in temple.css and kit.css alone; every other place says var(--k-ui) or var(--k-mono), so that Letters: Plain reaches it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('./', import.meta.url));
const FREE = /^(vendor|fonts|world)\/|^(temple|kit)\.css$|\.check\.ts$/;
const NOT_YET = new Set<string>();   // changed on a branch of its own: take it out when that is joined
const named = (text: string) => /Pixelify|VT323|Silkscreen/i.test(text.replace(/\/fonts\/[\w-]+\.woff2/g, ''));   // where a font's file lies is not its name

test('no place but temple.css and kit.css names a pixel font', () => {
  const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|ts|js|html)$/.test(f) && !FREE.test(f));
  assert.ok(files.includes('agent-pane.css') && files.includes('mods/creature/widget.ts'), 'it looks at the page');
  assert.deepEqual(files.filter((f) => !NOT_YET.has(f) && named(readFileSync(ROOT + f, 'utf8'))), []);
});
test('it sees a name', () => { assert.ok(named("font: 20px 'VT323'")); assert.ok(!named('url(/fonts/VT323-latin.woff2)')); });

test('Plain says the two letters in both sheets alike', () => {
  const two = (f: string) => readFileSync(ROOT + f, 'utf8').match(/^html\[data-text="plain"\] \{ --k-ui:.*$/m)?.[0];
  assert.ok(two('kit.css')); assert.equal(two('temple.css'), two('kit.css'));
});
