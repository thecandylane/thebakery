// A made-up answer of /live/state, for the checks that start the page without a server.
import { askOf } from './paseo-link.ts';
const agent = (id: string, project: string, title: string, working: boolean, asks: any[] = [], runtime = 'claude') => ({ id, title, project, cwd: `/work/${project}`, runtime, model: 'm', working, made: Date.now() - 60000 * id.length, asks });
export const live = {
  load: 40, tickets: true,
  machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'srv_1', title: 'Server', kind: 'server', online: true }, { id: 'srv_2', title: 'Mini', kind: 'mini', online: false }],
  projects: [{ id: 'shop-site', path: '/work/shop-site', color: 'yellow' }, { id: 'acme-api', path: '/work/acme-api', color: 'lgreen' }, { id: 'empty', path: '/work/empty', color: 'lmagenta' },
    { id: 'opera@Server', title: 'opera', machine: 'srv_1', path: '/work/opera', color: 'lcyan' }],
  agents: [agent('a1', 'shop-site', 'Fix the cart', true), agent('a22', 'shop-site', 'Ask first', true, [askOf({ id: 'p1', kind: 'tool', name: 'Bash', title: 'Run', input: { command: 'ls' }, detail: { type: 'shell', command: 'ls' } })]), agent('a333', 'acme-api', 'Tests', false, [], 'codex'), agent('a4444', 'opera@Server', 'Opera site', false)],
};
