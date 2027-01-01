// The installed app's start (build.sh): its places first, then the app itself (../app.mjs), which reads them.
import { app, dialog } from 'electron';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { envOf, place } from './place.mjs';
import { remove } from './remove.mjs';

const code = join(import.meta.dirname, '../..'), resources = dirname(code), bundle = dirname(dirname(resources)), home = homedir();
// Opened inside its disk image, or from where macOS puts a download that was never moved: the server would go on there after the app quits.
if (/^\/Volumes\/|\/AppTranslocation\//.test(bundle)) {
  void app.whenReady().then(() => { dialog.showMessageBoxSync({ message: 'Drag The Bakery into Applications, then open it there.', buttons: ['Quit'] }); app.exit(0); });
} else {
  const at = await place(home); Object.assign(process.env, envOf(at, resources, JSON.parse(readFileSync(join(code, 'build.json'), 'utf8')).app, home));
  globalThis.bakeryMenu = [{ label: 'Remove The Bakery…', click: async () => {
    const { response } = await dialog.showMessageBox({ type: 'warning', message: 'Remove The Bakery?', detail: existsSync(join(at.data, 'engine/current')) ? 'The app, its settings and its copy of Paseo go to the Trash. Your projects stay.' : 'The app and its settings go to the Trash. Your projects and Paseo stay.', buttons: ['Remove', 'Cancel'], defaultId: 1, cancelId: 1 });
    if (response !== 0) return;
    try { await remove({ at, home, bundle }); app.exit(0); } catch (e) { dialog.showErrorBox('The Bakery was not removed', e.message); }
  } }];
  await import('../app.mjs');
}
