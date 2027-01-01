// "The mini" is here a Mac that runs agents as a user of their own, `agents` in these lines, and "the MacBook" the Mac its owner sits at. What the mini's front needs, in one folder: node desk/phone-pack.ts <new folder>. Run it from a checkout the owner trusts (the MacBook's), never from one that `agents` can write. It needs bun; the mini then needs none.
// In the folder: the front's own code as it stands here, the page made once, and both service files. An update is the same folder made anew.
//
// The steps, by the owner's hand on the mini as its admin user:
//   0. on the mini      the folder of `agents` that the back runs from (WorkingDirectory in the back's .plist) at the joined commit; look: ls desk/phone-back.ts there. Without that file the back does not start.
//      on the MacBook   node desk/phone-pack.ts ~/phone-front && scp -r ~/phone-front <the mini, as its admin>:
//   1. the account      sudo dscl . -create /Groups/_bakeryphone PrimaryGroupID 470
//                       sudo sysadminctl -addUser _bakeryphone -fullName "Bakery phone" -UID 470 -GID 470 -shell /usr/bin/false -home /var/empty -roleAccount
//                       sudo dscl . -create /Users/_bakeryphone IsHidden 1
//   2. folders          sudo install -d -o root -g wheel -m 755 /Library/Bakery /Library/Bakery/phone /Library/Bakery/phone/bin
//                       sudo install -d -o _bakeryphone -g _bakeryphone -m 700 /private/var/db/bakery-phone
//   3. node, from nodejs.org (arm64 archive): 22.18, 24.2 or newer, tried with 26. Looked at and copied
//                       codesign --verify -R='anchor apple generic and certificate leaf[subject.OU] = "HX7739G8FX"' bin/node
//                       sudo install -o root -g wheel -m 755 bin/node /Library/Bakery/phone/bin/node
//   4. the copy         sudo ditto --norsrc --noextattr --noacl ~/phone-front /Library/Bakery/phone/front
//                       sudo chown -R root:wheel /Library/Bakery; sudo chmod -R u=rwX,go=rX /Library/Bakery
//   5. the key          openssl rand -hex 32 | sudo -u _bakeryphone sh -c 'umask 077; cat > /private/var/db/bakery-phone/back.key'
//                       sudo cat /private/var/db/bakery-phone/back.key | sudo -u agents sh -c 'umask 077; D="/Users/<that user>/Library/Application Support/Bakery Desk/server"; mkdir -p "$D"; cat > "$D/phone-back.key"'
//   6. the services     both .plist files to /Library/LaunchDaemons (root:wheel, 644, MINI_NAME, AGENT_USER and CHECKOUT replaced), then sudo launchctl bootstrap system <file>, the back first
//   7. look             curl -i http://127.0.0.1:47912/ says 403 "Not here"; /private/var/db/bakery-phone/log says the front is up
//   8. Tailscale, last  tailscale serve --bg --https=47912 http://127.0.0.1:47912      (never "localhost": only 127.0.0.1 is held)
//   9. a code           cd /; sudo -u _bakeryphone /Library/Bakery/phone/bin/node /Library/Bakery/phone/front/desk/phone-code.ts
// Update: 0; 4 into front.new; sudo mv front to front.old and front.new to front; sudo launchctl kickstart -k system/dev.bakery.phone-front. Open pages load the new one by themselves.
// Undo, in this order: tailscale serve --https=47912 off; sudo launchctl bootout system/dev.bakery.phone-front, then phone-back; both .plist files, /Library/Bakery/phone, /private/var/db/bakery-phone and phone-back.key away;
//   sudo sysadminctl -deleteUser _bakeryphone; sudo dscl . -delete /Groups/_bakeryphone; and in the MacBook's Phone tile take out the phone.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { phoneBundle } from './phone-bundle.ts';
import type { Listed } from './phone-page.ts';

const TYPES: Record<string, string> = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2' };
// Every file of this repository that these reach by an import (types are gone when it runs). A package is none of ours, and there is none on the mini.
export function reached(root: string, from: string[]): string[] {
  const all = new Set<string>(), go = (file: string) => {
    if (all.has(file)) return; all.add(file);
    for (const [, name] of readFileSync(join(root, file), 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+'([^']+)'/gm)) { if (name!.startsWith('.')) go(posix.join(posix.dirname(file), name!)); else if (!name!.startsWith('node:')) throw new Error(`${file} needs ${name}, which is not on the mini`); }
  };
  from.forEach(go); return [...all].sort();
}

export async function pack(to: string, root = resolve(import.meta.dirname, '..')): Promise<{ code: string[]; page: Listed }> {
  mkdirSync(to);   // a new folder only: nothing of an older one stays
  const code = reached(root, ['desk/phone-front.ts', 'desk/phone-code.ts']), put = (file: string, from = join(root, file)) => { mkdirSync(dirname(join(to, file)), { recursive: true }); copyFileSync(from, join(to, file)); };
  for (const f of code) put(f);
  const made = await phoneBundle(join(root, 'client')).made(), page: Listed = { version: made.version, files: {} }; mkdirSync(join(to, 'page'));
  made.files.forEach(([path, a, keep], i) => { const file = path === '/' ? 'shell.html' : path.slice(1); if (/[^\w.-]/.test(file)) throw new Error(`file ${i}`); writeFileSync(join(to, 'page', file), a.body); page.files[path] = { file, type: a.type, ...(keep ? { keep } : {}) }; });
  // the letters, and what a chat loads when it shows code, a formula or a drawing
  for (const f of [...readdirSync(join(root, 'client/fonts')).map((x) => `fonts/${x}`), 'vendor/codemirror.js', ...['xterm.js', 'xterm.css', 'addon-fit.js', 'addon-unicode11.js'].map((x) => `vendor/xterm/${x}`), ...readdirSync(join(root, 'client/vendor/render')).map((x) => `vendor/render/${x}`)]) { const type = TYPES[f.split('.').at(-1)!]; if (type) { put(`page/${f}`, join(root, 'client', f)); page.files[`/${f}`] = { file: f, type }; } }
  writeFileSync(join(to, 'page/page.json'), JSON.stringify(page, null, 1));
  for (const f of ['front', 'back']) copyFileSync(join(root, `desk/engine/dev.bakery.phone-${f}.plist`), join(to, `dev.bakery.phone-${f}.plist`));
  return { code, page };
}

if (import.meta.main) {
  try { const to = process.argv[2]; if (!to) throw new Error('node desk/phone-pack.ts <new folder>'); const p = await pack(resolve(to)); console.log(`${relative(process.cwd(), resolve(to)) || to}: ${p.code.length} files of code, ${Object.keys(p.page.files).length} of the page, version ${p.page.version}`); process.exit(0); } catch (e) { console.error((e as NodeJS.ErrnoException).code === 'EEXIST' ? 'That folder is there already: name a new one' : (e as Error).message); process.exit(1); }
}
