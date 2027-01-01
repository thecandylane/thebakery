// The job search on the phone (jobs-view.ts): the list and one job, on one screen.
import { h } from './el.ts';
import { jobsPage } from './jobs-view.ts';
import { closeMenus } from './menu.ts';

// open: the job the phone's address names; opened: one was pressed
export function jobsScreen(head: (title: string, sub: string) => HTMLElement, open: () => string, opened: (id: string) => void) {
  let shown = ''; const p = jobsPage({ small: true, opened: (id) => { shown = id; opened(id); } }), t = setInterval(() => { if (!document.hidden) void p.read(); }, 10000);
  return { el: h('div', { class: 'ph-page deep' }, head('Jobs', ''), h('div', { class: 'ph-box' }, p.el)), draw: () => { const id = open(); if (id !== shown) { shown = id; closeMenus(); p.open(id); } }, dispose: () => { clearInterval(t); p.dispose(); } };
}
