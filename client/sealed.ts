// One way to shut in what is not ours: an HTML page of a chat, a mod. The frame opens a page of the desk's that has the wall in its headers (walls.ts), and the document is written into it.

// Whether this browser holds the wall: tried, not read off its name. A try that did not come through is no answer, and is made again the next time.
let known: Promise<boolean> | null = null;
export const walled = (): Promise<boolean> => (known ??= new Promise<boolean>((yes) => {
  const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.display = 'none'; f.src = '/sealed-probe.html';
  const end = (sure: boolean, ok: boolean) => { clearTimeout(late); removeEventListener('message', hear); f.remove(); if (!sure) known = null; yes(ok); };
  const hear = (e: MessageEvent) => { if (e.source === f.contentWindow && e.data?.t === 'probe') end(e.data.sure === true, e.data.walled === true); }, late = setTimeout(() => end(false, false), 5000);
  addEventListener('message', hear); document.body.append(f);
}));

// A page for a browser without the wall: drawn, and silent. Its frame has sandbox="" (no script, so no WebRTC and no refresh) and a policy that lets nothing load. What neither holds is taken out: a <link> (Safari's preconnect), also in a shadow root or a page inside, and every link to press, also one that an animation puts there.
// The tree is made anew from the text until nothing is found in it: what is shown is, letter for letter, a text that was looked through, for taking a part out can change how the rest is read.
const QUIET = `<!doctype html><meta charset="utf-8"><meta http-equiv="x-dns-prefetch-control" content="off"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">`;
export function silent(source: string): string {
  let page = QUIET + source.replace(/^\s*<!doctype[^>]*>/i, '');
  for (let i = 0; i < 20; i++) {
    const d = new DOMParser().parseFromString(page, 'text/html'); let found = false;
    for (const e of d.querySelectorAll('link, template, iframe, [attributeName*="href" i]')) { e.remove(); found = true; }
    for (const e of d.querySelectorAll('*')) for (const a of [...e.attributes]) if (a.localName === 'href' && (/^(a|area)$/.test(e.localName) || !a.value.startsWith('#'))) { e.removeAttributeNode(a); found = true; }   // a drawing's own parts (#id) stay
    if (!found) return page;
    page = `<!doctype html>${d.documentElement.outerHTML}`;
  }
  return QUIET;   // one that is never done is shown empty
}

// Gives a frame its document, before it is put into the page: one that is there already keeps the name it came with. Who calls has asked walled() first, but for a document of our own.
export function seal(f: HTMLIFrameElement, doc: string, wall: '/sealed-page.html' | '/sealed.html'): void { f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('name', doc); f.setAttribute('src', wall); }
