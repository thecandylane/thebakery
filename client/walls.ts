// The pages every sealed frame starts from (sealed.ts), with the headers that shut it in. serve.ts and the phone's door serve them by path, the same on both.
// No policy (CSP) stops WebRTC, nor a frame that leaves for another address. The header Connection-Allowlist does, in Chrome from 152 on and in the Bakery app: only what it names is ever connected to. It counts on an answer of a server only, not in a <meta> or on srcdoc, and all that is written into the page, or made by it, stays under it.
const CDNS = ['https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net', 'https://unpkg.com'], from = CDNS.join(' ');
// Images and media come from the page itself only, since an address can carry whatever the page knows to any host; no fetch, socket, form or <base>. A policy of the page's own can only narrow this.
export const ARTIFACT_CSP = ["default-src 'none'", `script-src 'unsafe-inline' 'unsafe-eval' ${from}`, `style-src 'unsafe-inline' ${from}`, `font-src data: ${from}`, 'img-src data: blob:', 'media-src data: blob:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'"].join('; ');

export interface Wall { status: number; type: string; headers: Record<string, string>; body: string }
const APART = "; sandbox allow-scripts; frame-ancestors 'self'", HTML = 'text/html; charset=utf-8', TEXT = 'text/plain; charset=utf-8';
const wall = (list: string, csp: string, body: string): Wall => ({ status: 200, type: HTML, headers: { 'Connection-Allowlist': `${list}; webrtc=block`, 'Content-Security-Policy': csp + APART }, body: `<!doctype html><meta charset="utf-8">${body}` });
// The shell hands the document over in the frame's name. It is written while this page is still being read, so it loads once, under this page's headers, with the shell as its parent.
const WRITE = "<script>{const page=name;name='';document.write(page)}</script>", OWN = '(response-origin); redirects=block';
// Around an app's page stands a page with work of its own, app-outer.html: a file, and these are its headers.
export const APP_OUTER: Readonly<Record<string, string>> = wall(OWN, "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src 'self'; form-action 'none'; base-uri 'none'", '').headers;
const answer = (status: number, body: string, headers: Record<string, string> = {}): Wall => ({ status, type: TEXT, headers: { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', ...headers }, body });
export const WALLS: Readonly<Record<string, Wall>> = {
  // an HTML page of a chat: three public CDNs and nothing else, not the desk either. A CDN sends on to a version of its own; where to, the policy says again.
  '/sealed-page.html': wall(`(${CDNS.map((c) => `"${c}"`).join(' ')}); redirects=allow`, ARTIFACT_CSP, WRITE),
  // a mod: the letters of the desk and nothing else
  '/sealed.html': wall(OWN, "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; font-src 'self'", WRITE),
  // Does this browser hold what the header says? One that does lets the first call through and stops the second, which is sent on. Both have to come out so: a desk that does not answer is no wall.
  '/sealed-probe.html': wall(OWN, "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'", `<script>const got=(p)=>fetch(p,{cache:'no-store'}).then((r)=>r.ok,()=>false);(async()=>{const yes=await got('/sealed-yes'),no=await got('/sealed-no'),again=await got('/sealed-yes');parent.postMessage({t:'probe',sure:yes&&again,walled:yes&&again&&!no},'*')})()</script>`),
  '/sealed-yes': answer(200, 'yes'),
  '/sealed-no': answer(302, '', { Location: '/sealed-yes' }),
};
