// What the end-to-end checks share: the desk page in the stand-in DOM, in front of a real desk/server.ts on 47913 and the throwaway Paseo engine behind it.
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { installDom, ROOT } from '../../client/smoke/dom.ts';

const BASE = 'http://127.0.0.1:47913', later = setTimeout, clock = Date.now;
export const nap = (ms: number) => new Promise((r) => later(r, ms));
export const dom: any = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 7, width: 1600, height: 900 });
(globalThis as any).fetch = (u: string, o: any = {}) => new Promise((done, fail) => {
  const r = request(BASE + u, { method: o.method ?? 'GET', headers: { ...o.headers, Origin: BASE } }, (m) => { let b = ''; m.setEncoding('utf8'); m.on('data', (x) => { b += x; }); m.on('end', () => done({ ok: m.statusCode! < 300, status: m.statusCode, json: async () => JSON.parse(b) })); });
  r.on('error', fail); r.end(o.body);
});
(globalThis as any).EventSource = class {
  onopen: any; onmessage: any;
  constructor(u: string) {
    request(BASE + u, (m) => {
      this.onopen?.(); let b = ''; m.setEncoding('utf8');
      m.on('data', (x) => { b += x; let i; while ((i = b.indexOf('\n\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 2); if (l.startsWith('data: ')) this.onmessage?.({ data: l.slice(6) }); } });
    }).end();
  }
};
await import('../../client/boot.ts');
const store = await import('../../client/store.ts');
export const S = () => store.getState();
export const T = (id: string) => S().threads.find((t) => t.id === id) as any;
export const q = (sel: string) => dom.doc.querySelector(sel);
export const P = '.win[data-id="space"]';
export const rows = () => dom.$$(`${P} .alog > *`).map((x: any) => x.textContent);
const where = () => JSON.stringify([S().threads.map((t) => [t.title, t.status, t.space]), rows().map((x: string) => x.slice(0, 80)).slice(-6), dom.$$(`${P} .cerr`).map((x: any) => x.textContent), dom.$$(`${P} .acard`).map((x: any) => x.textContent.slice(0, 200))]);
export const spin = async (ok: () => unknown, what: string, ms = 40000) => {
  const end = clock() + ms;
  for (;;) { dom.settle(); await dom.idle(2); dom.run(0.3); if (ok()) return; if (clock() > end) assert.fail(`${what}: ${where()}`); await nap(120); }
};
export const press = (sel: string) => { const e = q(sel); assert.ok(e, `no ${sel} ${where()}`); dom.press(e); };
export const say = (text: string) => { const ta = q(`${P} .apane textarea`); ta.value = text; press(`${P} .apane [data-k="send"]`); };
// Picks a row of a pill of the chat bar.
export const choose = async (k: string, value: string) => { press(`${P} .crow [data-k="${k}"]`); await dom.idle(2); press(`.k-menu [data-value="${value}"]`); };
export const pillText = (k: string) => q(`${P} .crow [data-k="${k}"]`)?.textContent.replace('▾', '') ?? '';
export const bridge = (globalThis as any).bakery;
export const make = async (title: string, mode = 'default'): Promise<string> => {
  await spin(() => S().spaces.some((x) => x.id === 'toy-main'), 'the toy project');
  const r = await bridge.agents.create({ project: 'toy', space: 'toy-main', runtime: 'claude', model: 'claude-haiku-5-5', mode, title });
  assert.ok(r.ok, JSON.stringify(r));
  await spin(() => T(r.data.id), `${title} is in the list`);
  press(`[data-thread="${r.data.id}"]`);
  await spin(() => q(`${P} .apane[data-thread="${r.data.id}"]`), 'its pane is out in the panel');
  return r.data.id;
};
export const finish = () => { assert.deepEqual(dom.noise, []); process.exit(0); };
