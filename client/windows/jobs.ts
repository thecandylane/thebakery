import { jobsPage } from '../jobs-view.ts';
import { connect, on } from './window.ts';

// The owner's job search. The page of it is jobs-view.ts, which the phone shows too.
const page = jobsPage();
document.body.style.cssText = 'padding:0;height:100vh;overflow:hidden'; const app = document.getElementById('app')!; app.style.height = '100%'; app.append(page.el);
connect();
on('open', (m) => { if (typeof m.id === 'string' && m.id) page.open(m.id); });
setInterval(() => { if (!document.hidden && !(frameElement as HTMLElement | null)?.closest?.('[hidden]') && innerWidth) void page.read(); }, 10000);
addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.t === 'reread') void page.read(); });
