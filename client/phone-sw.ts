// The phone's service worker keeps a versioned shell and shows notifications.
// The words are here, not in the message. Each message must show one: iOS takes the permission back otherwise. A plain script, no import and no export.
// The door prefixes this script with the exact assets of its build.
declare const SHELL: { version: string; files: string[] };
{
  const offline = typeof SHELL !== 'undefined' && !location.search ? SHELL : null;   // ?push: the one that only hears another machine's door
  const name = offline ? `bakery-phone-shell-${offline.version}` : '';
  interface Push extends Event { data?: { json(): unknown }; notification: { close(): void }; waitUntil(p: Promise<unknown>): void }
  interface Tab { focus(): Promise<unknown> }
  const sw = globalThis as unknown as { addEventListener(t: string, f: (e: Push) => void): void; skipWaiting(): Promise<void>; registration: { showNotification(title: string, o: object): Promise<void> }; navigator: { setAppBadge?(n: number): Promise<void> }; clients: { claim(): Promise<void>; matchAll(o: object): Promise<Tab[]>; openWindow(url: string): Promise<unknown> } };
  sw.addEventListener('install', (e) => e.waitUntil((async () => {
    if (offline) {
      const page = await fetch('/?shell=' + offline.version, { cache: 'no-store' });
      if (!page.ok || !(await page.clone().text()).includes(`content="${offline.version}"`)) throw new Error('The phone shell changed');
      const c = await caches.open(name); await c.addAll(offline.files); await c.put('/', page);
    }
    await sw.skipWaiting();
  })()));
  sw.addEventListener('activate', (e) => e.waitUntil((async () => {
    // The two before this one stay: a page that is still open asks for its own later chunks.
    if (offline) for (const key of (await caches.keys()).filter((k) => k.startsWith('bakery-phone-shell-') && k !== name).slice(0, -2)) await caches.delete(key);
    await sw.clients.claim();
  })()));
  if (offline) globalThis.addEventListener('fetch', ((e: Event & { request: Request; respondWith(p: Promise<Response>): void }) => {
    const u = new URL(e.request.url);
    if (e.request.method !== 'GET' || u.origin !== location.origin) return;
    if (e.request.mode === 'navigate' && u.pathname === '/' && !u.search) {
      e.respondWith(caches.open(name).then(async (c) => await c.match('/') ?? fetch(e.request)));
    } else if (/^\/phone-(?:boot-)?[a-z0-9]{8,20}\.(?:js|css)$/.test(u.pathname)) {   // the name holds the hash, so the copy of any version is the right one
      e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request)));
    }
  }) as EventListener);
  sw.addEventListener('push', (e) => {
    let d: { t?: unknown; n?: unknown } = {}; try { d = e.data!.json() as typeof d; } catch { /* it still shows something */ }
    const n = Number(d?.n);
    e.waitUntil(Promise.all([sw.registration.showNotification(d?.t === 'done' ? 'A chat is done' : 'A chat needs you', { icon: '/icon.png' }), Number.isInteger(n) && n >= 0 ? sw.navigator.setAppBadge?.(n).catch(() => { /* no badge here */ }) : undefined]));
  });
  sw.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => (l[0] ? l[0].focus() : sw.clients.openWindow('/')))); });
}
