# Writing a mod

- One file, one script. No imports, no `export`. It runs with a global `bakery` (types: `bakery.d.ts`).
- First line may be `// @bakery {"title":"my mod","kind":"overlay"}`. `kind` is `overlay` or `widget`.
- An overlay runs in a worker and paints over the desk. A widget runs in a sandboxed frame inside its own window.
- Nothing runs in the shell. A call without its grant does nothing.

Grants (off for a mod you add; switch them in the Mods window):

- `feed`: `bakery.on` hears counts, thread titles and decisions. Never the text of a line.
- `desk`: `bakery.geo` has the window rectangles; `bakery.at(x, y, r)` ripples text near a point.
- `storage`: `bakery.store` keeps small values (4096 characters a key) between visits.
- `sound`: `bakery.blip(hz, ms)` plays a short quiet beep.

```js
// @bakery {"title":"dot","kind":"overlay"}
let x = 0;
bakery.frame((t, dt) => {
  x = (x + 40 * dt) % bakery.width;
  bakery.ctx.fillStyle = '#AA0000';
  bakery.ctx.fillRect(Math.round(x), bakery.height - 40, 8, 8);
});
```
