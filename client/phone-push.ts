// Notifications of the phone's page (desk/phone-push.ts sends them, phone-sw.ts shows them). phone.ts imports this file; it gives the page its switch as globalThis.phonePush, only where the phone can do it:
// on an iPhone that is the Home Screen app, not Safari. It also keeps the badge at the count of what waits, while the page is open.
import { doorGet, doorPost, others } from './phone-doors.ts';
import { getState, subscribe } from './store.ts';

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.register('/phone-sw.ts', { scope: '/', updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready) : null;
worker?.catch(() => { /* the page still works without offline storage */ });
if (worker && 'PushManager' in window && 'Notification' in window) {
  worker.catch(() => { /* on() says it is not there */ });
  // Each door seals and signs with a key of its own, and one worker holds one address for one key. So each other machine has a worker of its own, which does nothing but show what that machine sends.
  const at = async (tag: string): Promise<ServiceWorkerRegistration> => {
    if (!tag) return worker;
    const r = await navigator.serviceWorker.register('/phone-sw.ts?push', { scope: `/door/${tag}/`, updateViaCache: 'none' }), w = r.active ? null : r.installing ?? r.waiting;
    if (w) await new Promise<void>((done, fail) => { const look = () => { if (w.state === 'activated') done(); else if (w.state === 'redundant') fail(new Error()); }; w.addEventListener('statechange', look); look(); });
    return r;
  };
  const one = async (tag: string, on: boolean): Promise<string> => {
    try {
      const push = (await at(tag)).pushManager;
      await (await push.getSubscription())?.unsubscribe();   // one made with another key would be refused
      if (!on) { const r = await doorPost(tag, 'push', { op: 'off' }); return r.ok ? '' : r.error ?? 'It did not change'; }
      const d = await doorGet(tag, 'push'); if (!d.ok) return d.error ?? 'It did not change';
      const sub = await push.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(d.data.key) }), r = await doorPost(tag, 'push', { op: 'on', sub: sub.toJSON() });
      if (!r.ok) await sub.unsubscribe();
      return r.ok ? '' : r.error ?? 'It did not change';
    } catch { return 'It did not change'; }
  };
  const isOn = async (): Promise<boolean> => { const [own, d] = await Promise.all([worker.then((w) => w.pushManager.getSubscription()), doorGet('', 'push')]); if (!d.ok) throw new Error('not there'); return !!own && d.data.on && Notification.permission === 'granted'; };
  (globalThis as { phonePush?: object }).phonePush = {
    on: isOn,
    // Called in the press itself: iOS asks its question only then, so that comes before anything is waited for.
    set: async (on: boolean): Promise<string> => {
      if (on && await Notification.requestPermission() !== 'granted') return 'Allow it in Settings, Notifications, Bakery';
      const why = await one('', on); if (why) return why;
      const said = await Promise.all(others().filter((o) => !o.out).map((o) => one(o.tag, on)));
      return said.find(Boolean) ?? '';
    },
    added: async (tag: string): Promise<string> => (await isOn() ? one(tag, true) : ''),   // a machine that comes later rings too, when this phone does
    removed: async (tag: string): Promise<void> => { await (await navigator.serviceWorker.getRegistration(`/door/${tag}/`))?.unregister(); },
  };
  let shown = -1;
  const badge = () => { const n = getState().approvals.length; if (n === shown) return; shown = n; void (navigator as { setAppBadge?(n: number): Promise<void> }).setAppBadge?.(n).catch(() => { /* not allowed yet */ }); };
  badge(); subscribe(badge);
}
