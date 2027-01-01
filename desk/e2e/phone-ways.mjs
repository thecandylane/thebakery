// For the trials of the phone's page: from wherever it is to a place in its menu, by the menu's own button. Give it to js(), which waits for it.
// The page opens on the Baker; on a screen that was opened from another one there is Back instead of the menu, so Back is pressed first.
export const way = (sel) => `(async () => {
  const nap = () => new Promise((r) => setTimeout(r, 100)), q = (s) => document.querySelector(s);
  for (let i = 0; i < 100 && !q('.ph-hd'); i++) await nap();
  const seen = (s) => [...document.querySelectorAll(s)].find((e) => e.offsetParent);
  for (let i = 0; i < 60 && !seen('.ph-hd [data-k=menu]'); i++) { seen('.ph-hd [data-k=back]')?.click(); await nap(); }
  seen('.ph-hd [data-k=menu]').click();
  for (let i = 0; i < 60 && !q('.ph-menu ${sel}'); i++) await nap();
  q('.ph-menu ${sel}').click(); await nap();
})()`;
export const ALL = way('[data-go=all]'), PROJECTS = way('[data-k=projects]'), SETTINGS = way('[data-k=cog]');
