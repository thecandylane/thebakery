# Make the Bakery your own

You have an idea for how work with AI could look. You need not build a Bakery of your own for it: mold this one. There are three layers, small to large.

- **Primitive**: one part the Bakery gives, such as a window, a tile, storage, or the right to read what the agents do.
- **App**: a folder with a `bakery-app.json` and its pages, made of primitives. It is sealed, and has only the rights its owner switched on.
- **Preset**: a whole setup as one file. Which apps, where windows and tiles stand, the sea and the look, the workflow, first prompts.

## Which one do I need

| You want | Take |
|---|---|
| Something small for yourself, by asking | **Mods > Make an app**, and say what it should do. A chat makes it, and it opens beside the chat |
| To see or do something that is not there | an app |
| It always in sight | an app with a widget |
| A command in the ⌘K bar, or for the Baker | an app with an action |
| To give someone an app you made | **Share** on its card in Mods: one `.bakery` file |
| The desk set up for one kind of work, or one kind of person | a preset. **Mods > Presets > Save my setup** writes it |
| A new way of working, with screens of its own | an app or two, and a preset that puts them in place |
| A primitive that is not in the table | a change to the Bakery itself. Say what your app would do with it |

## The primitives

All of them go into `bakery-app.json`, or are a call of `bakery` in the page. The owner sees each right as a switch, in words.

| Primitive | What it is | Right it needs | Smallest example |
|---|---|---|---|
| Window | a page of yours on the desk, eight at most | none | `"windows": [{ "id": "main", "page": "index.html", "w": 380, "h": 260 }]` |
| Tile | a small page that stays on the desk, four at most | one switch, there once you have a widget | `"widgets": [{ "id": "next", "page": "next.html", "w": 240, "h": 160 }]` |
| Look | the desk's colours, its button and its chip | none | `<button class="btn">Add</button>` |
| Storage | what the app keeps, 5 MB | `"storage": true` | `await bakery.set('n', 1)` |
| Read agents, projects | who works, waits or is idle, and where | `"read": ["agents", "projects"]` | `await bakery.read('agents')` |
| Read numbers | usage, tests and builds, pull requests | `"read": ["usage"]`, or `checks`, `check-lines`, `pulls`, `pull-titles` | `await bakery.read('usage')` |
| Go there | opens a project, a space or a chat | `"do": ["nav"]` | `bakery.do('nav', { kind: 'thread', id })` |
| Open in the browser | a pull request, right after a press | `"do": ["open"]` | `bakery.do('open', { id })` |
| The internet | hosts you name, ten at most, by way of the desk | `"net": ["api.github.com"]` | `await bakery.fetch('https://api.github.com/zen')` |
| An address of the owner's | they type it, you never see it | `"typed": [{ "name": "calendar", "label": "Your calendar" }]` | `await bakery.fetch({ at: 'calendar' })` |
| A sign-in | the desk puts it on, you never see it | `"secrets": [{ "name": "token", "label": "GitHub token", "to": "api.github.com", "send": "bearer" }]` | `await bakery.fetch(url, { as: 'token' })` |
| A picked file or folder | the owner picks it in the system's dialog. macOS only | `"files": [{ "name": "photos", "label": "Your photos", "pick": "folder" }]` | `await bakery.files.list('photos')` |
| Action | a command for the ⌘K bar and the Baker | one switch, there once you have an action | `"actions": [{ "id": "add", "title": "Add a place", "call": "store.append:places", "input": [{ "name": "text", "label": "Place" }] }]` |
| Server part | a program of your own, locked in its folder. macOS only | one switch, there once you have a server part | `"server": { "run": "server.mjs", "calls": ["now"] }` |

The controls of the Bakery's own windows (`client/windows/kit.html` shows them all) are for the Bakery's code. A sealed page has the colours, `.btn`, `.btn.alt` and `.chip`.

**Not there yet:** tools for chats (an app cannot give an agent a new tool), and overlays (nothing may draw over the desk or another window). An app also cannot write to a chat, start an agent, or talk to another app.

## Make one by chat

**Mods > Make an app**, or the same words in the ⌘K bar. You say in one field what it should do. A chat starts in a folder of its own, in the desk's own data, and reads [MAKE.md](MAKE.md). Once the folder holds a whole app, its card asks you as for any other. Then it opens, and loads anew after each change. What goes wrong in it goes back to the chat, three times at most, then it waits for you. **Change it** goes on in the same chat. An app made this way is trusted no more than one from a stranger.

## One file to share

**Share** makes one `<name>.bakery` of an app you made. It is JSON:

`{ "bakery": 1, "kind": "app", "files": [{ "path": "index.html", "text": "…" }] }`

A file that is no text has `b64` in place of `text`. At most 200 files and 10 MB. A path that leaves its folder is refused, and so is a link, or a file that holds a path of this computer. What the app stored, its sign-ins and its rights are never in it. The other person presses **Add app** and gets the same card.

## Presets

A preset is a `bakery-preset.json`. Five are in `presets/`. A small one:

```json
{
  "name": "Calm desk", "about": "A clock and a notepad", "bakery": ">=1.0.0",
  "apps": ["bakery.clock"],
  "windows": [{ "id": "notepad", "x": 12, "y": 14, "w": 48, "h": 58 }, { "id": "bakery.clock:tile", "x": 77, "y": 3 }],
  "look": { "sea": "quiet lagoon", "time": "dusk", "win": "glass", "calm": true, "pins": ["baker", "notepad"] },
  "baker": "away",
  "workflow": [{ "kind": "build", "name": "Build" }, { "kind": "you", "name": "You look" }, { "kind": "commit", "name": "Commit" }],
  "prompts": [{ "title": "One thing", "text": "Help me choose the one thing to do today." }]
}
```

- Only `name` and `bakery` must be there. A word that is not known is refused. `client/preset-core.ts` has every word.
- `windows`: a window of the Bakery by its id, or `<app>:<window or widget>`. `x`, `y`, `w` and `h` are percent of the free desk, so one file fits every screen. Without `w` and `h` it has its own size.
- `look`: `scene` or `sea` (a few plain words), `time`, `win`, `ground`, `text`, `marks`, `calm`, `fish`, `pins`.
- `workflow`: one `build`, and at the end `you`, then `commit`. It is for projects without a workflow of their own. No step can hold a command.
- `prompts`: up to eight. A press puts one in the Baker's field; nothing is sent.
- `agents`: the agent programs it was made for, such as `["claude", "codex"]`. Only shown.
- `rules`: `{ "title", "text" }`, 12 at most, 1500 letters each. Every agent the Bakery starts is told them, in all projects. The owner's words in a chat and a project's own rules win. The Baker gets none of this.
- `skills`: names, 12 at most. The files lie in the `.bakery` file at `skills/<name>/`: `.md` and `.txt` only, 20 files and 200,000 letters at most. `SKILL.md` has `name` and `description` between two lines of `---` at its top.
- `tools`: MCP servers, 8 at most. `{ "name", "about", "npm": "package@1.2.3", "args": [] }` or `{ "name", "about", "url": "https://…" }`. Each is off until the owner turns it on. `"key": true` says that it needs a key; then it stays off. A package runs only behind a fence, and none of its install scripts run.
- There is no word for a right, a key, a sign-in, a chat, a project or a path, and words that hold an address, a path, a key or a hidden character are refused. The one address is a tool's.
- Apps are the Bakery's own by id, or packed in: a `.bakery` file of the kind `preset`, 1000 files and 20 MB at most, with each app in `apps/<id>/`.

Using one shows first what will change, and every word an agent will be told. Each app comes with its own card, and nothing is allowed by itself. The setup from before is kept, one step back.

# An app, in full

`bakery.creature/`, `bakery.usage/` and `bakery.checks/` here are whole ones. Put yours in with **Mods > Add app**, as a folder or a `.bakery` file. Read `bakery.creature/` first: one page, one right. It moves only by CSS, which the desk stops under Reduce motion and low power.

```json
{
  "id": "acme.weather", "version": "1.0.0", "title": "Weather", "publisher": "acme",
  "bakery": ">=1.0.0", "platforms": ["darwin", "linux"],
  "windows": [{ "id": "main", "page": "index.html", "icon": "map", "color": "green", "w": 380, "h": 260 }],
  "rights": { "storage": true, "read": ["agents", "projects"], "do": ["nav"] },
  "server": { "run": "server.mjs", "calls": ["now"] },
  "actions": [{ "id": "add", "title": "Add a place", "call": "store.append:places", "input": [{ "name": "text", "label": "Place" }] }]
}
```

`id` starts with `publisher`. A word the Bakery does not know is refused. The owner switches each right on or off, at any time, so every call can fail: catch it.

## The page

One html file with its script and style in it. It has no address, no storage of its own and no network, and one that navigates is stopped. The desk's colours are there as `var(--blue)` and so on, with `.btn`. What it has is `bakery`, and every call gives a promise:

| | right |
|---|---|
| `get(key)`, `set(key, value, was?)`, `onChange((key, value) => …)` | `storage`. With `was`, a value that was changed meanwhile is not written over. 1.5 MB a value, 5 MB in all |
| `read('agents')`, `read('projects')`, `read('usage')`: numbers and names of 14 days, as `Usage` in `desk/usage.ts` has them | `read` |
| `read('checks')`: the newest 100 tests and builds, as `Check` in `desk/results.ts` has them. `unsure` is no pass | `read` |
| `read('check-lines')`: of the failed ones, by `id`, up to 12 last lines. `cut`: some were left out, they may hold a secret | `read` |
| `read('pulls')`: `{ at, pulls, off }`, the owner's open pull requests as `Pull` in `desk/pulls.ts` has them. `off`: projects nothing is known of now, which is not "none open". The desk asks the host every 10 minutes at most; `read('pulls', true)`, right after a press, asks again | `read` |
| `read('pull-titles')`: their titles and branch names, by `id` | `read` |
| `do('open', { id })`, right after a press: a pull request in the browser. The page does not get its address | `do` |
| `do('nav', { kind, id })`, kind `project`, `space` or `thread` | `do` |
| `fetch('https://api.example.com/x', { method, headers, body, bytes })`, `fetch({ at: 'calendar', path })`: a call the desk makes for you, see below | `net`, `typed`, `secrets` |
| `files.list('photos', 'Trip')`, `files.read('photos', 'Trip/one.jpg', { bytes, from, size })`, `files.write('photos', 'list.txt', 'words', { add, was })`: in a file or folder the owner picked, see below | `files` |
| `call(name, args)`: a call of your server part that `calls` names | `server` |

## The internet

The page has no network, and neither has the server part. Both ask the desk: `bakery.fetch(…)` gives `{ status, ok, headers, body }`, the body as text, or as bytes with `bytes: true`.

- `"net": ["api.github.com"]`: whole host names, ten at most, each a switch of its own. Only https, port 443.
- `"typed": [{ "name": "calendar", "label": "Your calendar" }]`: an address the owner types in Mods, theirs alone. Call `fetch({ at: 'calendar' })`, or with a `path` on that host. You never get the address. A private address, such as `http://192.168.1.20:8123`, works only typed as its number.

A redirect is followed only to a host you may reach. 1 MB up, 5 MB down, 30 seconds, 6 calls at once, 120 a minute. No cookies. What comes back is data: put it in with `textContent`, never as html.

- `"secrets": [{ "name": "token", "label": "GitHub token", "to": "api.github.com", "send": "bearer" }]`: a sign-in for one place, a host of `net` or `typed:<name>`. `send` is `bearer`, `basic` (a name and a password) or a header of its own, `header:x-api-key`. Call `fetch(url, { as: 'token' })`: the desk puts it on. The owner enters it in a window of the Bakery app; you never see it, and an answer that repeats it has `***` there. Only over https, or in the owner's own network.

## Files

`"files": [{ "name": "photos", "label": "Your photos", "pick": "folder", "write": true }]`: a `folder` or one `file`, four at most. The owner picks it in the system's own dialog, from Mods; you know it by your own name for it. To see and to change are two switches, and without `write` you cannot ask to change.

`list` gives `{ entries: [{ name, kind, size, changed }], more }`, `read` gives `{ size, changed, body }`, 5 MB at once, a bigger file in parts. `write` makes a file or writes it anew, 1 MB at once; `add` puts it at the end, `was` (a `changed` you read) refuses when it was changed since. For a single `file` leave the path out.

Not there for you: hidden names, links, files with a second name, other disks inside the folder. Nothing that starts a program is written. You cannot delete, rename or make a folder. A picture or a sound goes into the page as a `data:` or `blob:` address. macOS only for now.

## Widgets

`"widgets": [{ "id": "next", "page": "next.html", "title": "Next event", "w": 240, "h": 160 }]`: small pages of your app, each a tile on the desk, four at most, 100 to 480 px a side. The same sealed page as a window's, with the same `bakery` and the same rights, and no more. The owner has one switch for all of them; off, they are gone at once. A tile is in sight all day: ask seldom, and keep still.

A page has the keyboard only after the owner pressed in it, or went in by the keyboard: Tab comes to "Go into …" before it, and Enter goes in. `focus()` in a page they are not in does nothing, and one that tries has its next press handed on by the desk: a click, and no more.

No page of a web browser can be kept from WebRTC but by a header that Chrome has from 152 on (`Connection-Allowlist`). The Bakery app has it too. In any other browser an app that was given data, files, a sign-in, an address or a program does not open. It says so.

## Tools for chats

Not there yet: `tools` is refused. [TOOLS-DESIGN.md](TOOLS-DESIGN.md) says how it could be, and the risks.

## Updates

An update is **Add app** again with another `version`. A right that is new, or has other words, is asked again.

## The server part

A Node process, started by its first call and ended after five idle minutes. It reads one JSON line for each call, `{"n": 1, "call": "now", "args": …}`, and writes one back, `{"n": 1, "ok": true, "data": …}` or `{"n": 1, "ok": false, "error": "…"}`. Anything else on stdout ends it; stderr is free. It works in its own folder, reads its own code, and has no network of its own: `bakery.fetch` is there as in the page. Where there is no fence (today: anywhere but macOS) it does not start.

## Actions

Commands for the ⌘K bar and the Baker. `call` is a call of your server part, or `store.get:<key>`, or `store.append:<key>`, which adds its one input as a line. `"asks": true` asks the owner each time.

## Who made an app

`publisher` is the app's own word, and the first part of `id`. So an app with another publisher has another id, and never comes as an update. But nobody proves the name: a folder that says the same `id` is an update, and keeps the rights, sign-ins, addresses and folders whose words did not change. Today the owner picks each folder by hand. A public store needs signed apps first, and until then no update from one may keep anything.
