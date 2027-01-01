// The first script of the page. A window for a known project (?project=<id>) is the project shell; ?baker=1 is the popped-out Baker; home, and an unknown id, is the desktop. A phone (head.js) gets its own screens, whatever the address says.
// The app's real projects are listed first, so the id of a real project is already known when it is looked up.
import { tips } from './tips.ts';
import { getState, loadAgents, setRealProjects } from './store.ts';
import { goLive } from './live.ts';
import { onPhone } from './el.ts';
import { calm, firstRun } from './first-boot.ts';
import { registry } from './registry.ts';

const params = new URLSearchParams(location.search), asked = params.get('project') ?? '', pop = params.get('baker') === '1';
const isNew = !onPhone() && !asked && !pop && await firstRun();
await goLive();
if (isNew) calm(registry);
if (!onPhone() && (asked || pop)) {
  const repos = (globalThis as { bakery?: { repos?: { list(): Promise<unknown> } } }).bakery?.repos;
  if (repos) {
    let late: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const r = await repos.list();
        setRealProjects(Array.isArray(r) ? r : typeof r === 'object' && r !== null ? (r as { data?: unknown }).data : null);
        await loadAgents();   // the app's agents too, so the panel keeps the panes it saved for them
      } catch { /* the projects stay as they were */ }
    };
    await Promise.race([load(), new Promise((done) => { late = setTimeout(done, 2000); })]);   // never wait on the app for long
    clearTimeout(late);
  }
}
await import(onPhone() ? './phone.ts' : pop ? './baker-window.ts' : asked && getState().projects.some((p) => p.id === asked) ? './project-shell.ts' : './desktop.ts');
if (!onPhone()) tips();
// A file dropped where nothing takes it: refused, or the browser would leave the desk to show it.
for (const t of ['dragover', 'drop'] as const) document.addEventListener(t, (e) => { if (!e.defaultPrevented && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'none'; } });
