// The Fans pane itself: both fans on Auto, lid open, the speed buttons are there.
// node desk/e2e/browser.mjs desk/e2e/fans-pane.mjs <folder>. DESK is the page whose /live/mac comes from fansNow.
// No existing check looks at these buttons. Review of the fans commit: both fans on Auto, lid open, buttons there.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47964/windows/machines.html';
export default async ({ go, js, nap }) => {
  await go(URL_); await nap(700);
  const buttons = await js(`[...document.querySelectorAll('button')].map((b) => b.textContent)`);
  assert.ok(buttons.includes('Auto') && buttons.includes('All auto') && buttons.includes('All max'), 'both fans on Auto, lid open: the buttons are there (' + buttons.join(', ') + ')');
  console.log('FANS PANE OK');
};
