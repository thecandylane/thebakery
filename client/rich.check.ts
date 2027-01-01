// What an agent writes becomes nodes, in the stand-in DOM: every kind of block is there, and nothing of the agent's becomes HTML, a script or a silent request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './smoke/dom.ts';
const dom = installDom({ html: '<html><body></body></html>', seed: 1, width: 800, height: 600 } as any);
const { md, artifactDoc, artifactTitle, fileName, ARTIFACT_HEIGHT } = await import('./rich.ts'), { ARTIFACT_CSP } = await import('./walls.ts');
const ctx = { pic: (p: string) => `/live/pic?id=a&path=${encodeURIComponent(p)}`, file() {} };
const box = (s: string): any => { const d: any = document.createElement('div'); d.append(...md(s, ctx)); return d; }, all = (s: string, q: string): any[] => [...box(s).querySelectorAll(q)];

test('tables, tasks, nested lists, numbers that start late', () => {
  assert.equal(all('| a | b |\n|:-|-:|\n| 1 | **2** |\n| 3 | 4 |', 'td').length, 4); assert.equal(all('| a |\n|-|\n| **2** |', 'td strong').length, 1);
  assert.deepEqual(all('- [x] one\n- [ ] two', '.mbox').map((b) => b.getAttribute('aria-label')), ['done', 'to do']);
  assert.equal(all('- a\n  - b\n    - c', 'ul ul ul li').length, 1); assert.equal(all('3. c\n4. d', 'ol')[0].getAttribute('start'), '3');
});
test('sections fold, also one in another, and callouts have their kind', () => {
  const d = box('<details>\n<summary>Log of **run**</summary>\n\nInside\n\n| a |\n|-|\n| 1 |\n\n</details>\n\nAfter');
  assert.equal(d.querySelectorAll('details').length, 1); assert.match(d.querySelector('summary').textContent, /Log of run/); assert.equal(d.querySelectorAll('details td').length, 1); assert.equal(d.children.at(-1).textContent, 'After');
  assert.equal(all('<details><summary>A</summary>one line</details>', 'details p').length, 1);
  assert.equal(all('> [!WARNING]\n> Hot oven', '.mnote.warning').length, 1); assert.equal(all('> quote', 'blockquote').length, 1);
});
test('maths is not a price or a shell variable', () => {
  assert.equal(all('Energy $E = mc^2$ and \\(a+b\\)', 'span.math').length, 2); assert.equal(all('$$\n\\int_0^1 x\\,dx\n$$', 'div.math').length, 1);
  for (const s of ['It costs $5 and earns $10.', 'echo $HOME/$PATH', 'from $5-$10', 'set $A=$B now']) assert.equal(all(s, '.math').length, 0, s);
});
test('a diagram is drawn when it is whole; its text is there until then', () => {
  assert.equal(all('```mermaid\ngraph TD\nA-->B\n```', '.mdia').length, 1); assert.equal(all('```mermaid\ngraph TD\nA-->', '.mdia').length, 0); assert.match(box('```mermaid\ngraph TD\nA-->').textContent, /graph TD/);
  assert.match(all('```svg\n<svg viewBox="0 0 1 1"><script>x</script></svg>\n```', 'img')[0].getAttribute('src'), /^data:image\/svg\+xml/);   // a picture: its script never runs
});
// the browser's own answer to the try (sealed.ts): it goes away once it is known
const probe = async (holds: boolean, sure = true) => { const f: any = [...document.querySelectorAll('iframe')].find((x: any) => x.getAttribute('src') === '/sealed-probe.html'); assert.ok(f, 'the browser is asked'); dom.message({ t: 'probe', sure, walled: holds }, f.contentWindow); for (let i = 0; i < 5; i++) await null; };
test('a browser that cannot lock a page in, or gives no sure answer, draws it with no script and no way out, and is asked again only when it was not sure', async () => {
  (globalThis as any).DOMParser = class { parseFromString() { return { querySelectorAll: () => [] }; } };   // what is taken out is looked at in a real browser (desk/e2e/sealed.mjs)
  const d = box('```html\n<p>x</p>\n```'), press = (k: string) => d.querySelector(`[data-k="page-${k}"]`).click();
  press('preview'); assert.equal(d.querySelector('iframe'), null, 'nothing of the page before the answer'); await probe(false, false);
  const f = d.querySelector('iframe'); assert.equal(f.getAttribute('sandbox'), ''); assert.equal(f.getAttribute('src'), null); assert.match(f.getAttribute('srcdoc'), /^<!doctype html><meta charset="utf-8"><meta [^>]*><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><p>x<\/p>$/); press('source'); press('preview'); await probe(true);
  assert.equal(d.querySelector('iframe').getAttribute('src'), '/sealed-page.html');
});
test('an html page runs only after a press on Preview, in a frame that may run scripts and nothing more', async () => {
  const src = '<title>Sprint board</title><script>go()</script>', d = box('```html\n' + src + '\n```'), k = (x: string) => d.querySelector(`[data-k="page-${x}"]`), frames = () => [...document.querySelectorAll('iframe'), ...d.querySelectorAll('iframe')] as any[];
  assert.deepEqual([...d.querySelectorAll('[role="tab"]')].map((b: any) => [b.textContent, b.getAttribute('aria-selected')]), [['Preview', 'false'], ['Source', 'true']]);
  assert.deepEqual(['big', 'copy', 'save'].map((x) => k(x).textContent), ['Open big', 'Copy', 'Save']);
  assert.equal(d.querySelector('pre').textContent, src); assert.equal(d.querySelectorAll('script').length, 0);
  k('big').click(); assert.equal(document.querySelectorAll('.picbig.page').length, 1); assert.equal(frames().length, 0, 'Open big on Source runs nothing'); (document.querySelector('[data-k="page-close"]') as any).click(); assert.equal(document.querySelectorAll('.picbig').length, 0);
  k('preview').click(); for (let i = 0; i < 5; i++) await null; assert.equal(frames().length, 1); assert.equal(frames()[0].getAttribute('sandbox'), 'allow-scripts'); assert.equal(frames()[0].getAttribute('name'), artifactDoc(src)); assert.equal(frames()[0].getAttribute('src'), '/sealed-page.html'); assert.equal(frames()[0].getAttribute('srcdoc'), null, 'never past the page with the wall');
  k('big').click(); for (let i = 0; i < 5; i++) await null; assert.deepEqual(frames().map((f) => f.getAttribute('sandbox')), ['allow-scripts', 'allow-scripts']); (document.querySelector('[data-k="page-close"]') as any).click();
  k('source').click(); assert.equal(frames().length, 0, 'back on Source it stops');
  assert.equal(all('```html\n<b>half', '[role="tab"]').length, 0, 'one still being written is code');
});
test("a page's document: the policy comes before anything of the page's, and lets nothing out", () => {
  const page = '<!DOCTYPE html>\n<html lang="en"><head><title> Sprint   board </title><script>alert(1)</script></head><body>hi</body></html>', doc = artifactDoc(page), i = (s: string) => doc.indexOf(s);
  assert.ok(doc.startsWith('<!doctype html><meta charset')); assert.equal(doc.match(/<!doctype/gi)!.length, 1); assert.ok(doc.endsWith(page.replace('<!DOCTYPE html>', '')), 'the page itself is whole');
  assert.ok(i('Content-Security-Policy') > 0 && i('Content-Security-Policy') < i('<script') && i('x-dns-prefetch-control') < i('<script')); assert.ok(doc.includes(`postMessage({${ARTIFACT_HEIGHT}:`));
  assert.ok(!ARTIFACT_CSP.includes('"')); for (const s of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'", 'img-src data: blob:']) assert.ok(ARTIFACT_CSP.split('; ').includes(s), s);
  assert.deepEqual([...new Set(ARTIFACT_CSP.match(/https?:[^\s;]*/g))], ['https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net', 'https://unpkg.com']);
  assert.equal(artifactTitle(page), 'Sprint board'); assert.equal(artifactTitle('<div/>'), ''); assert.equal(artifactTitle('<title>'.repeat(50000)), '');
  assert.equal(fileName('Sprint board'), 'sprint-board.html'); assert.equal(fileName(' ¿? '), 'page.html'); assert.ok(fileName('a '.repeat(50)).length <= 65);
});
test('pictures: a file through the server, one from the web only after a press', () => {
  assert.equal(all('![plot](out/a b.png)'.replace(' b', '%20b'), 'img')[0].getAttribute('src'), '/live/pic?id=a&path=out%2Fa%20b.png');
  assert.equal(all('![x](https://evil.test/?q=secret)', 'img').length, 0); assert.match(all('![x](https://evil.test/?q=secret)', 'button')[0].textContent, /evil\.test/);
  assert.equal(all('![x](javascript:alert(1))', 'img').length, 0);
});
test('pictures that are gone, one message after another, are one short line', () => {
  const log: any = document.createElement('div'), H = 'f'.repeat(64);
  const msg = (s: string) => { const d: any = document.createElement('div'); d.className = 'md it'; d.append(...md(s, ctx)); const t: any = document.createElement('span'); t.className = 'itools'; t.textContent = 'copy'; d.append(t); log.append(d); return d; };
  const gone = [1, 2, 3].map(() => msg(`![Image](file:///Users/me/.paseo/paseo-attachments/${H}.png)`)), words = msg('Done.'), alone = msg(`![Image](file:///Users/me/.paseo/paseo-attachments/${H}.png)`);
  for (const d of [gone[1], gone[2], gone[0], alone]) d.querySelector('img').dispatchEvent(new Event('error'));
  assert.deepEqual(gone.map((d) => [d.hidden, d.querySelector('.mlost')?.textContent]), [[false, 'Image ×3: not found'], [true, 'Image: not found'], [true, 'Image: not found']]);
  assert.deepEqual([words.hidden, alone.hidden, alone.querySelector('.mlost').textContent], [false, false, 'Image: not found'], 'words between them end the run');
  const mixed = msg(`See ![Image](file:///Users/me/.paseo/paseo-attachments/${H}.png)`); mixed.querySelector('img').dispatchEvent(new Event('error'));
  assert.deepEqual([mixed.hidden, alone.querySelector('.mlost').textContent], [false, 'Image: not found'], 'a message with words of its own keeps its line');
});
test('links: the web opens outside, a file in the editor, nothing else is one; words that name another site say where they go', () => {
  const a = all('[docs](https://a.test/x)', 'a')[0]; assert.equal(a.getAttribute('href'), 'https://a.test/x'); assert.match(a.getAttribute('rel'), /noopener/);
  assert.equal(all('[f](src/a.ts:12)', 'button.mlink').length, 1); assert.equal(all('see https://a.test/y now', 'a').length, 1);
  for (const s of ['[x](javascript:alert(1))', '[x](data:text/html,hi)', '[x](vbscript:x)', '[x](mailto:a@b.c)']) assert.equal(all(s, 'a, button').length, 0, s);
  assert.match(all('[good.com](https://evil.test/)', 'a')[0].textContent, /evil\.test/); assert.equal(all('[www.good.com/a](https://good.com/a)', 'a')[0].textContent, 'www.good.com/a');
});
test('HTML is words', () => {
  const d = box('<img src=x onerror=alert(1)>\n\nHi <b>you</b> &lt;ok&gt;\n\n<script>alert(1)</script>'); assert.equal(d.querySelectorAll('img, script, b').length, 0); assert.match(d.textContent, /onerror/); assert.match(d.textContent, /<ok>/);
});
test('line breaks, code and strange input stay whole', () => {
  assert.equal(all('a\nb', 'br').length, 1); assert.equal(box('```ts\nconst a = 1\n\n  b\n```').querySelector('pre').textContent, 'const a = 1\n\n  b'); assert.equal(all('```diff\n+a\n-b\n c\n```', '.good').length, 1);
  for (const s of ['', '```', '<details>', '</details>', '| a |', '$$', '[', '![](', '> [!NOTE]', '\u0000']) assert.doesNotThrow(() => box(s), s);
});
