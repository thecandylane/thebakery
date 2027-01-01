// Steps for browser.mjs: the real terminal view over a made-up shell (PAGE: the port of serve.ts). What a program asked long ago is not answered again when its output is drawn
// again: the answer would be typed into the prompt. A question asked now is answered. Command with Delete and the arrows does what macOS does in a line.
import assert from 'node:assert/strict';
const ASKS = '\\x1b[c\\x1b[>c\\x1b]11;?\\x07\\x1b[?2026$p\\x1b[?2048$p\\x1b[?1010$p\\x1b[6n\\x1b[18t';

export default async ({ go, js, nap, send, click }) => {
  await go(process.env.DESK || `http://127.0.0.1:${process.env.PAGE}/`);
  await js(`(async () => {
    const { mountTermPanel } = await import('/term-panel.ts'), b64 = (s) => btoa(s), outs = new Set();
    window.said = []; window.out = (id, s) => { for (const f of outs) f(id, b64(s)); };
    const host = document.createElement('div'); host.id = 'tt'; host.style.cssText = 'position:fixed;inset:40px;z-index:99999;background:#000'; document.body.append(host);
    const mount = () => mountTermPanel(host, { key: 'tt', cwd: '/', backend: { open: (id) => { window.id = id; }, write: (id, d) => window.said.push(d), resize() {}, kill() {}, replay: async () => b64('$ old${ASKS}\\r\\n$ '), onData: (f) => { outs.add(f); return () => outs.delete(f); }, onExit: () => () => {} } });
    window.one = mount(); await new Promise((r) => setTimeout(r, 1500)); window.one.dispose(); host.replaceChildren(); window.said.length = 0; window.one = mount();
  })()`);
  await nap(2500);
  assert.ok(await js(`document.querySelector('#tt .xterm-rows, #tt .xterm-screen') !== null`), 'the real terminal is there');
  assert.deepEqual(await js('window.said'), [], 'old output: nothing is typed into the prompt');
  await js(`window.out(window.id, '\\x1b[c')`); await nap(500);
  assert.equal((await js('window.said')).length, 1, 'a question asked now is answered');
  await js('window.said.length = 0'); await click('#tt .tp-view');
  const cmd = async (key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, modifiers: 4 }); await nap(150); };
  await cmd('Backspace', 8); await cmd('ArrowLeft', 37); await cmd('ArrowRight', 39); await send('Input.insertText', { text: 'ls' }); await nap(200);
  assert.deepEqual(await js('window.said'), ['\x15', '\x01', '\x05', 'ls']);
  console.log('TERM OK');
};
