// Which screens this page shows, said once, before anything is asked for: a touch screen under 700 px wide is a phone (held either way up).
// The sheets are written here, as the page is read: a phone asks for none of the desk's, and the desk has its own in the order they had.
globalThis.onPhone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 700;
document.write((globalThis.onPhone
  ? ['temple', 'agent-pane', 'git-view', 'fence', 'kit', 'baker', 'phone']
  : ['temple', 'desktop', 'sidebar', 'vendor/xterm/xterm', 'space-panel', 'git-view', 'lab', 'term-panel', 'agent-pane', 'fence', 'control-center', 'project-shell', 'kit', 'baker', 'services-pane', 'run-pane']
).map((f) => `<link rel="stylesheet" href="${f}.css">`).join(''));
