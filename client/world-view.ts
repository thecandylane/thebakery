// The living sea in the shell: three canvases (#sea0 behind every window, #sea1 under the front one, #sea2 in front of all),
// the frame loop, the camera, the pointer, scenes, sound, and the feed from the store into the world.
// Port of the mockup's dom.js. Tiles and the Baker use `View` only. Bombs go in where `bombs:` is marked.
import {
  WW, COLS, T, G, P, clamp, snap, mix, GREENFISH, SCENES, SPECIES, makeWorld, makeScene, sceneFromText, recipeFromText,
  drawGround, drawStill, drawSky, drawWater, drawFar, drawRays, drawSnow, drawBuoy, drawFlag, pole, drawLive, drawFood, drawBubbles, drawCritter,
  drawGear, nameOf, SMALL, lightsOf, drawLight, skyAt, mark, mild, stepWorld, populate, restock, settle, fit, spawn, place, kill, addFish, feed, bub, mood, nearestGroup, onScreen,
  TAU, FONT, TIMES, wave, hashText, sectorVec, bombPix, fmt, join, poke as pokeWorld, WORK_AT, R, SEA, use, tintBy,
} from './world/core.ts';
import { PLANES, drawForest, drawNear, horizon, paintBed, paintFlat, paintPlane, spanOf } from './world/depth.ts';
import { DEEP, caveLights, caveW, caveX, drawCave, drawMarine, drawShade, midOf, overTrench, paintCave } from './world/deep.ts';
import { drawDuel, drawSmall, inDuel } from './world/meet.ts';
import { WORLDS, openWorld, type World } from './world/worlds/list.ts';
import type { Realm } from './world/realm.ts';
import { many } from './world/many.ts';
import { VW, clock, drawVessel, lineOf, roleOf, setFleet, topOf } from './vessels.ts';
import { stillQuery } from './still.ts';
import type { Settings } from './settings.ts';
import { waits } from './types.ts';
import { projectsOf } from './widgets.ts';
import type { NavKind, State, StoreEvent } from './types.ts';
import type { Layer } from './world/schools.ts';

export interface ViewRect { id: string; x: number; y: number; w: number; h: number; color: string; guard: boolean }   // an open window or tile in desk px; color: palette name

// What the shell gives the view.
export interface ViewDeps {
  settings(): Settings;
  state(): State;
  rects(): ViewRect[];                    // open windows and tiles, bottom to top
  phone(): boolean;
  audio(): AudioContext | null;           // the shell's one context; null until the first press
  nav(kind: NavKind, id: string): void;   // a press on a boat or a pennant is a link
  open(id: string): void;                 // the red buoy opens Needs You
  schools?: Layer;                        // projects and chats as animals (world/schools.ts), drawn while settings.fish is on
  chose(c: any): void;                    // a creature was pressed on the bare desk
  working(on: boolean): void;            // the owner is at work (or has stopped): every open window becomes a rock for the creatures
  world(id: string): void;                // another world is shown ('sea' for all its scenes): the pictures of machines are others
  knock(on: boolean): void;               // a crawler knocks: the Needs You title bar flashes
  frame(t: number, dt: number): void;     // after every drawn frame, for the open tiles
  shove(b: { x: number; y: number }): void;   // a bomb landed at a desk point: a window over it steps aside
  jolt(id: string): void;                 // a blast was near this window: it shakes
  bare(): boolean;                        // a press on the bare sea: true when the shell spent it (it put the space panel or the drawer away)
  covered?(): boolean;                    // no part of the sea is seen: no frame is drawn until refresh() says the windows moved
}

// A timer bomb: it flies from the tile, slows, and sticks to the glass where it stops. Then it counts down on the wall clock.
export interface Bomb { x: number; y: number; vx: number; vy: number; secs: number; st: 'fly' | 'tick'; due: number; left: number }
export interface BombStep { landed: boolean; beep: number; boom: boolean }   // beep: a pitch in Hz, or 0

// Pure. `now` is performance.now() in ms; a bomb that sticks starts its countdown then.
export function stickBomb(b: Bomb, now: number) { b.st = 'tick'; b.vx = b.vy = 0; b.due = now + b.secs * 1000; b.left = b.secs; }
export function stepBomb(b: Bomb, dt: number, now: number, W: number, H: number): BombStep {
  if (b.st === 'fly') {
    b.x += b.vx * dt; b.y += b.vy * dt;
    const k = Math.exp(-2.4 * dt); b.vx *= k; b.vy *= k;
    if (b.x < 20 || b.x > W - 20) { b.vx *= -0.6; b.x = clamp(b.x, 20, W - 20); }
    if (b.y < 20 || b.y > H - 24) { b.vy *= -0.6; b.y = clamp(b.y, 20, H - 24); }
    if (Math.hypot(b.vx, b.vy) < 30) { stickBomb(b, now); return { landed: true, beep: 0, boom: false }; }
    return { landed: false, beep: 0, boom: false };
  }
  const before = b.left;
  b.left = (b.due - now) / 1000;
  const step = b.left < 10 ? 0.5 : 1;   // a beep every second, every half second for the last ten
  return { landed: false, beep: Math.floor(before / step) !== Math.floor(b.left / step) ? (b.left < 10 ? 1320 : 880) : 0, boom: b.left <= 0 };
}

// What tiles and the Baker may use. `any` is a creature, a scene or the world as core.ts makes them.
export interface View {
  readonly world: any;                                          // the world on the desk, the sea or another: ask for it each time; change it only through these calls
  size(): { w: number; h: number };                             // the desk in px
  camera(): number;                                             // left edge of what the desk shows, in world px, 0..WW - w
  look(x: number): void;                                        // put x at the left edge now; the drift waits 20 s
  glide(x: number): void;                                       // sail until x is at the left edge
  goto(kind: 'project' | 'machine', id: string): void;          // glide to the waters of a project or to the nearest vessel of a machine
  scenes(): any[];                                              // the scenes of the sea, the other worlds, then the made ones; { id, name, water }
  addScene(words: string): any;                                 // makes (or finds) the scene for these words; does not switch to it
  called(c: any): string;                                       // the name of a creature's kind
  kinds(): { sp: string; name: string; many: string }[];                    // who can live here, by the name one reads
  sea(): boolean;                                               // the sea is on the desk, and not another world
  overlay(k: 'rays' | 'snow' | 'storm', on?: boolean): boolean; // reads, or sets, one of the effects over the sea
  add(species: string, n?: number): any[];                      // creatures of that kind, in the water or on the glass; a new kind needs its recipe in SPECIES
  remove(c: any): void;
  usual(): void;                                                // before the numbers set for this world are dropped: back to its own
  home(): string;                                               // the world on the desk, the name its numbers are saved under
  counts(sp: string): boolean;                                  // whether a number set for that kind is kept: not for the ships of machines, nor for a kind that is set aside
  creatures(): any[];
  crawlers(): any[];
  chosen(): any | null;                                         // the creature the crawler card shows
  choose(c: any | null): void;
  recipe(name: string): any;                                    // the species of that name, made from the name when it is new
  blip(f: number, ms: number, vol?: number, after?: number): void;   // a square beep, if sound is on; after: ms to wait
  bomb(at: { x: number; y: number }, i: number, speed: number, fast?: boolean): void;   // throw a bomb from a desk point toward time i of TIMES (minutes); fast: a minute is a second
  pull(from: { x: number; y: number } | null, to?: { x: number; y: number }): void;     // the pull line while a bomb is dragged; null clears
  bombs(): Bomb[];
  twin(c: any): any | null;                                     // another creature of the same seed beside c
  fish(at: { x: number; y: number }, n: number): any[];         // fish let out at a desk point
  still(): boolean;                                             // reduced motion: no timer runs, a frame is drawn once per change
  local(clientX: number, clientY: number): { x: number; y: number };   // a document point in desk px
  pointer(clientX: number, clientY: number): void;              // the cursor moved; a window page forwards its own, shifted by its frame
  pointerOut(): void;
  poke(id?: string): void;                                      // a click or key in the window id (or elsewhere in the shell): the owner is working, and that window gets room
  apply(): void;                                                // settings changed: scene, time, calm, rate
  sync(s: State, ev?: StoreEvent): void;                        // the store changed: boats, the buoy, thread bubbles
  refresh(): void;                                              // draw again (a window moved)
  dispose(): void;
}

const LK = 12;                                                  // the light: one cell for every 12 px of screen
const tone = (m: { kind: string; load?: number }) => (m.kind === 'client' ? P.lcyan : typeof m.load !== 'number' ? P.gray : m.load >= 85 ? P.lred : m.load >= 60 ? P.yellow : P.lgreen);
const hourOf = (time: Settings['time']): number => (time === 'now' ? new Date().getHours() + new Date().getMinutes() / 60 : { day: 12, dusk: 18.4, night: 23 }[time]);

export function createView(desk: HTMLElement, deps: ViewDeps): View {
  const cv = ['sea0', 'sea1', 'sea2'].map((id) => document.getElementById(id) as HTMLCanvasElement), cx = cv.map((c) => c.getContext('2d')!);
  const ground = document.createElement('canvas'), gctx = ground.getContext('2d')!, GH = 16 * T;   // the bed and its still parts, painted once for each scene
  const planes = PLANES.map(() => document.createElement('canvas')), flat = document.createElement('canvas'), pctx = planes.map((c) => c.getContext('2d')!), fctx = flat.getContext('2d')!;   // the depths (world/depth.ts), in art pixels
  const caves = [0, 1].map(() => document.createElement('canvas')), vctx = caves.map((c) => c.getContext('2d')!);   // the cave under the trench: its back, its front (world/deep.ts)
  let deepFor = '', flatFor = '', caveFor = '', dip = 0, dipGoal = 0;   // dip: how far the view went down into the trench, in px
  const lamp = document.createElement('canvas'), lctx = lamp.getContext('2d')!;
  const mqr = stillQuery;   // Reduce motion, or low power (still.ts)
  const still = () => mqr.matches;
  const narrow = () => deps.phone();
  let world: any = makeWorld(20261127), realm: Realm | null = null, want = '', ships: any[] = [];   // realm: the world in use when it is not the sea; want: the scene that was chosen, which may still be loading; ships: the machines of a realm
  const seaWorld = world, full = new WeakSet();   // the sea waits as it was left; full: who lives in it is there
  const scenes: any[] = [...SCENES, ...WORLDS];
  const over = { rays: true, snow: true, storm: false };
  let W = 0, H = 0, cam = 0, camDir = 1, camHold = 0, camGoal: number | null = null, scene: any = null, far = ['#000000', '#000000'];
  let sel: any = null, press: { x: number; cam: number; moved: boolean; q: { x: number; y: number } } | null = null;
  let raf = 0, last = 0, lastDraw = 0, wasPending = false, wasWorking = false, knocking = false, nextLetters = 4, lineAt: number[] = [];
  const ptr = { x: -999, y: -999, v: 0, at: 0, in: false };
  const seed16 = () => Math.floor(world.rnd() * 65536);
  const pick = <T>(a: T[]): T => a[Math.floor(world.rnd() * a.length)]!;
  const seaTop = () => (realm ? realm.top?.(world) ?? 0 : clamp(snap(H * 0.125), 60, 96));
  const settings = () => deps.settings();

  const kick = () => { if (!raf && !document.hidden && !deps.covered?.()) raf = requestAnimationFrame(frame); };

  // ---- size
  function size() {
    const w = desk.clientWidth, h = desk.clientHeight, r = devicePixelRatio || 1, d = Number.isInteger(r) ? 1 : Math.min(r, 2);   // one art pixel is G of these: on a screen with two dots to a pixel the browser blows it up sharp (.sea), for a quarter of the work
    if (!w || !h) return;
    W = w; H = h;
    cv.forEach((c, i) => {
      c.width = Math.round(W * d); c.height = Math.round(H * d);
      cx[i]!.setTransform(d, 0, 0, d, 0, 0); cx[i]!.imageSmoothingEnabled = false;
    });
    lamp.width = Math.max(1, Math.ceil(W / LK)); lamp.height = Math.max(1, Math.ceil(H / LK));
    Object.assign(world, { W, H, top: seaTop() });
    if (world.scene || realm) { fit(world); settle(world); }
    kick();
  }
  const ro = new ResizeObserver(size);
  ro.observe(desk);

  function deepen() { // the stacks when the scene or the screen changes, the far bed whenever the view moves
    const k = `${scene.id} ${W} ${H}`, f = `${k} ${world.cam}`;
    if (deepFor !== k) { deepFor = k; planes.forEach((c, i) => { c.width = spanOf(PLANES[i]!.z, W); c.height = Math.ceil(H / G); paintPlane(pctx[i]!, world, i); }); flat.width = Math.ceil(W / G); flat.height = Math.max(1, Math.ceil((H - horizon(world)) / G)); }
    if (flatFor !== f) { flatFor = f; paintFlat(fctx, world); }
  }
  function cave() { // painted when somebody first looks down
    const k = `${scene.id} ${W} ${H}`; if (caveFor === k) return;
    caveFor = k; for (const c of caves) { c.width = caveW(W); c.height = DEEP; } paintCave(vctx[0]!, vctx[1]!, world);
  }
  const under = (c: CanvasRenderingContext2D, i: number) => { const at = caveX(world) - world.cam, x = Math.max(0, -at), n = Math.min(W, caves[i]!.width - x); if (n > 0) c.drawImage(caves[i]!, x, 0, n, DEEP, Math.max(0, at), H, n, DEEP); };
  function dive(on: boolean) { // a press on the trench goes down into it, the next one brings the view up again
    if (on) { glide(midOf(world) - W / 2); camHold = Infinity; dipGoal = DEEP; } else { dipGoal = 0; camHold = performance.now() + 20000; }
    kick();
  }
  const slide = (c: CanvasRenderingContext2D, i: number) => { const p = planes[i]!, at = Math.floor(world.cam * PLANES[i]!.z), x = Math.floor(at / G), n = Math.min(p.width - x, Math.ceil(W / G) + 1); if (n > 0) c.drawImage(p, x, 0, n, p.height, x * G - at, 0, n * G, p.height * G); };

  // ---- scenes
  function useScene(id: string) { // a hot change: the sea is rebuilt, everything that lives in it stays
    const def = scenes.find((d) => d.id === id && !d.load) || scenes[0];
    dip = dipGoal = 0; caveFor = ''; scene = makeScene(def); world.scene = scene; world.top = seaTop();
    far = [mix(def.water[1], def.water[2], 0.5), mix(def.water[2], def.water[3], 0.4)];
    world.farPal = { k: mix(def.water[1], def.water[2], 0.75), b: mix(def.water[1], def.water[2], 0.55), e: def.water[3] };
    ground.width = WW; ground.height = GH; paintBed(gctx, scene, GH); drawStill(gctx, scene, GH);
    settle(world); fill(); kick();
  }
  const home = () => realm?.id ?? 'sea', stock = () => settings().stock?.[home()];   // the three seas are one world
  function fill() { if (full.has(world)) return; full.add(world); world.day = Math.floor(Date.now() / 864e5); world.stock = stock(); populate(world); restock(world); if (!realm) return; if (still()) { world.lull = world.t + 60; for (let i = 0; i < 250; i++) stepWorld(world, 0.1); } else stepWorld(world, 0.05); }   // people and rides come in the first tick; under reduced motion there is no other, so the world runs 25 s unseen, without a big moment, until all are in their places
  function choose(id: string) { // a scene of the sea, or a world, which is fetched first; the one before it stays on the desk until then
    const def = scenes.find((d) => d.id === id) || scenes[0]; if (want === def.id) return;
    want = def.id; const go = (r: any) => { if (want !== def.id) return; swap(r, def.id); tame(); sync(deps.state()); };
    if (def.load) openWorld(def as World).then(go, () => { if (want === def.id) { want = ''; if (!realm && !world.scene) choose(scenes[0].id); } }); else go(null);
  }
  function swap(r: any, id: string) {
    if ((r?.realm ?? null) !== realm) { // from one world to another: what was in the hand is put back
      tame(false); for (const c of crawlers()) giveBack(c); sel = null; dip = dipGoal = 0; if (knocking) { knocking = false; deps.knock(false); }
      const was = world; realm = r?.realm ?? null; use(r ?? SEA); world = realm ? makeWorld(20261127) : seaWorld; ships = []; nextLetters = world.t + 4;
      Object.assign(world, { W, H, cam: Math.round(cam), hour: hourOf(settings().time), asked: 0, calm: settings().calm, rects: was.rects, ptr: was.ptr, work: was.work, busy: was.busy, hush: was.hush, projects: was.projects }); world.top = seaTop();
    }
    setFleet(realm?.fleet ?? null); deps.world(home()); if (realm) { fill(); kick(); } else useScene(id);
  }
  function addScene(words: string) {
    const def = sceneFromText(words);
    if (!scenes.some((d) => d.id === def.id)) scenes.push(def);
    return def;
  }
  // ---- projects as animals: while they are here, the wild ones that could be taken for one are set aside, and come back as they were
  let own: Layer | null = null, aside: any[] = [], schools: any[] = [];
  function tame(may = true) {
    const on = (may && settings().fish && (!realm || realm.roster.length) && deps.schools) || null;
    if (on === own) return;
    own = on; world.tame = !!on;
    if (on) {
      const wild = (c: any) => !mild(c.sp);
      aside = world.list.filter(wild); schools = world.groups.filter(wild);
      world.list = world.list.filter((c: any) => !wild(c)); world.groups = world.groups.filter((g: any) => !wild(g));
      if (sel && wild(sel)) sel = null;
      on.look();
    } else {
      (world.list as any[]).push(...aside.splice(0)); (world.groups as any[]).push(...schools.splice(0)); settle(world); desk.style.cursor = '';
    }
  }
  function apply() {
    const st = settings(); world.stock = stock();
    for (const w of st.made) addScene(w);
    choose(st.scene);
    tame(); own?.look();   // the sidebar may be wider or gone
    kick();
  }

  // ---- camera
  const lookAt = (x: number) => { cam = clamp(x, 0, Math.max(0, WW - W)); camHold = performance.now() + 20000; camGoal = null; dipGoal = 0; kick(); };
  const glide = (x: number) => { camGoal = clamp(x, 0, Math.max(0, WW - W)); camHold = performance.now() + 20000; dipGoal = 0; kick(); };
  function goto(kind: 'project' | 'machine', id: string) {
    if (kind === 'project') { const p = deps.state().projects.find((q) => q.id === id); if (p) glide(p.x - W / 2); }
    else { // the vessel of that machine nearest the middle of the screen
      let best: any = null;
      for (const c of realm ? ships : world.list) if ((realm || c.sp === 'boat') && c.tag === id && (!best || Math.abs(c.x - cam - W / 2) < Math.abs(best.x - cam - W / 2))) best = c;
      if (best) glide(best.x - W / 2);
    }
  }

  // ---- sound: square beeps through the shell's one context
  function blip(f: number, ms: number, vol = 0.035, after = 0) {
    const ac = deps.audio();
    if (!settings().sound || !ac || ac.state !== 'running') return;
    try {
      const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + after / 1000;
      o.type = 'square'; o.frequency.value = f; g.gain.value = vol; o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + ms / 1000);
    } catch { /* no sound on this device */ }
  }

  // ---- creatures
  function fish(at: { x: number; y: number }, n: number) {
    if (realm && !world.groups.length) { feed(world, at.x + world.cam, at.y); kick(); return []; }
    const out: any[] = [];
    for (let i = 0; i < n && world.list.length < (realm ? 700 : 320); i++) {
      const f = addFish(world, clamp(at.x + world.cam, 40, WW - 40), seed16());
      f.y = clamp(at.y, world.top + 20, H - 80); out.push(f);
    }
    kick();
    return out;
  }
  function twin(c: any) { // the same seed gives the same creature
    if (!c || c.dead || world.list.length >= (realm ? 700 : 320)) return null;
    const t = c.g ? join(world, c.g, c.x + 24, c.y, c.seed) : spawn(world, c.sp, c.x + 30, c.y, c.seed, c.S.pals ? c.pal : undefined);
    t.home = c.home; kick();
    return t;
  }
  const crawlers = () => world.list.filter((c: any) => c.S.brain === 'crawler');
  function add(sp: string, n = 1) {
    const out: any[] = [];
    for (let i = 0; i < n && world.list.length < (realm ? 700 : 320) && SPECIES[sp]; i++) {
      const x = clamp(world.cam + W * (0.15 + 0.7 * world.rnd()), 40, WW - 40);
      out.push(place(world, sp, x, seed16()));
    }
    kick();   // under reduced motion nothing else would draw them
    return out;
  }
  function giveBack(c: any) { if (c.carry) { c.carry.el.textContent += c.carry.ch; c.carry = null; } }
  function remove(c: any) { if (!c) return; giveBack(c); kill(world, c); if (sel === c) sel = null; kick(); }
  function usual() { // the numbers the owner set go: what is missing comes, what is too many goes, guests leave after a while
    for (const sp of Object.keys(world.stock ?? {})) { const S = SPECIES[sp]; if (!S) continue; const have = world.list.filter((c: any) => c.sp === sp); if (S.guest) for (const c of have) c.until = world.t + 60 * world.rnd(); else { add(sp, S.min - have.length); for (const c of have.slice(Math.max(S.min, S.cap))) remove(c); } }
  }
  const midOfIt = (c: any) => (realm ? c.y - (R.over?.(c) ?? 0) / 2 : c.S.space === 'top' && c.sp !== 'gull' ? world.top - 14 : c.y);   // the middle of its picture
  const lampAt = () => (realm ? { x: realm.alarm.x, y: realm.alarm.y(world) } : { x: scene?.buoy ?? WW / 2, y: world.top - 24 });   // the red light of Needs You
  const shipAt = (q: { x: number; y: number }) => ships.find((s) => Math.abs(s.x - world.cam - q.x) < VW * G / 2 && q.y > s.y - (lineOf(s.m) - topOf(s.m) + 8) * G && q.y < s.y + 9);
  function pickAt(q: { x: number; y: number }) { // the creature under a point of the desk
    let best = null, bd = Infinity;
    for (const c of world.list) {
      if (c.S.far && c.sp !== 'sub' || c.gone || c.rides) continue;
      const d = Math.hypot(onScreen(world, c) - q.x, midOfIt(c) - (c.S.space === 'glass' ? 0 : world.dip) - q.y);
      if (d < c.S.r + 8 && d < bd) { bd = d; best = c; }
    }
    return best;
  }
  const deskBox = () => desk.getBoundingClientRect();
  function spotOf(el: Element) {
    const b = el.getBoundingClientRect(), d = deskBox();
    return b.width ? { x: b.left - d.left + b.width + 4, y: b.top - d.top + b.height / 2 } : null;
  }
  function lettersTick() { // now and then a crawler takes the last letter of a window title, and brings it back later
    for (const c of crawlers()) {
      if (c.mode !== 'wander' || c.errand) continue;
      if (c.carry) {
        if (world.t > c.carry.back) { const el = c.carry.el; c.errand = { at: () => spotOf(el), done: () => giveBack(c), must: true }; mood(c, 'errand', 12); }
        continue;
      }
      if (world.rnd() > 0.15) continue;
      const ts = [...desk.querySelectorAll('.win:not([hidden]):not(.guard) .title')].filter((e) => (e.textContent ?? '').length > 3 && !world.list.some((o: any) => o.carry && o.carry.el === e));
      if (!ts.length) continue;
      const el = pick(ts);
      c.errand = { at: () => spotOf(el), done: () => { const s = el.textContent ?? ''; if (s.length > 3 && !c.carry) { c.carry = { el, ch: s.slice(-1), back: world.t + 7 }; el.textContent = s.slice(0, -1); } } };
      mood(c, 'errand', 9);
    }
  }

  // ---- bombs: thrown from the Bomb tile; sticky, ticking on the wall clock, then a blast
  const bombs: Bomb[] = [], blasts: { x: number; y: number; at: number }[] = [], scorch: { x: number; y: number; at: number }[] = [];
  let aim: { from: { x: number; y: number }; to: { x: number; y: number } } | null = null, wake: ReturnType<typeof setTimeout> | 0 = 0;
  function throwBomb(at: { x: number; y: number }, i: number, speed: number, fast = false) {
    if (!Number.isInteger(i) || i < 0 || i >= TIMES.length || !Number.isFinite(speed) || bombs.length >= 12) return;
    const v = sectorVec(i), b: Bomb = { x: at.x, y: at.y, vx: v.x * speed, vy: v.y * speed, secs: TIMES[i]! * (fast ? 1 : 60), st: 'fly', due: 0, left: 0 };
    if (still()) { b.x = clamp(at.x + v.x * speed / 2.4, 20, W - 20); b.y = clamp(at.y + v.y * speed / 2.4, 20, H - 24); stickBomb(b, performance.now()); deps.shove(b); }
    bombs.push(b); blip(520, 60); kick();
  }
  function boom(b: Bomb, now: number) {
    blasts.push({ x: b.x, y: b.y, at: now }); scorch.push({ x: b.x, y: b.y, at: now });
    world.scare.push({ x: b.x + world.cam, y: b.y, r: 300, until: world.t + 1.4, big: true });
    if (!still()) for (let i = 0; i < 26; i++) world.bubbles.push(bub(world, b.x + world.cam + (world.rnd() - 0.5) * 90, b.y + (world.rnd() - 0.5) * 60));
    for (const r of deps.rects()) {
      if (r.guard) continue;   // a window with a decision button never shakes
      if (Math.hypot(Math.max(r.x - b.x, 0, b.x - r.x - r.w), Math.max(r.y - b.y, 0, b.y - r.y - r.h)) < 240) deps.jolt(r.id);
    }
    for (let i = 0; i < 3; i++) blip(160, 220, 0.08, i * 280);
  }
  function stepBombs(dt: number, now: number) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i]!, r = stepBomb(b, dt, now, W, H);
      if (r.landed) deps.shove(b);
      if (r.beep) blip(r.beep, 40);
      if (r.boom) { bombs.splice(i, 1); boom(b, now); }
    }
    for (let i = blasts.length - 1; i >= 0; i--) if (now - blasts[i]!.at > 600) blasts.splice(i, 1);
    for (let i = scorch.length - 1; i >= 0; i--) if (now - scorch[i]!.at > 10000) scorch.splice(i, 1);
    // ponytail: under reduced motion there is no frame loop, so a ticking bomb wakes one frame a second; hidden tabs boom when they come back
    if (still() && !wake && bombs.some((b) => b.st === 'tick')) wake = setTimeout(() => { wake = 0; kick(); }, 1000);
  }

  // ---- the feed from the store
  const rectOf = (id: string) => deps.rects().find((r) => r.id === id);
  function point(on: boolean) { // the nearest school points at the window that needs you
    for (const g of world.groups) g.duty = false;
    const r = on && rectOf('needs');
    const g = r && nearestGroup(world, r.x + world.cam, r.y);
    if (g) g.duty = true;
  }
  // a boat's seed comes from its key, so the sea's own dice are not spent on it
  function boats(s: State) { // a vessel in the waters of every project where a machine holds a space; a machine with no space lies by the buoy
    const want = new Map<string, { m: State['machines'][number]; x: number }>();
    const spots: { m: State['machines'][number]; at: number }[] = [];
    for (const m of s.machines) {
      const ps = new Set<string>();
      if (s.demo) for (const sp of s.spaces) if (sp.machine === m.id) ps.add(sp.project);   // on live data a machine is one ship, by the buoy
      for (const p of ps.size ? ps : ['']) spots.push({ m, at: s.projects.find((q) => q.id === p)?.x ?? lampAt().x });
    }
    for (const a of spots) { // machines that share a mooring lie side by side
      const mates = spots.filter((b) => b.at === a.at), i = mates.indexOf(a);
      want.set(`${a.m.id}|${a.at}`, { m: a.m, x: clamp(a.at + (i - (mates.length - 1) / 2) * 110, 60, WW - 60) });
    }
    if (realm) { ships = [...want].map(([key, v]) => ({ key, m: v.m, tag: v.m.id, home: v.x, x: v.x, y: 0, rock: 0, tone: tone(v.m), ph: hashText(key) % 7 })); return; }
    for (const c of [...world.list]) if (c.sp === 'boat' && !want.has(c.key)) kill(world, c);
    for (const [key, v] of want) {
      let b: any = world.list.find((c: any) => c.sp === 'boat' && c.key === key);
      if (!b) { b = spawn(world, 'boat', v.x, world.top, hashText(key)); b.tag = v.m.id; b.key = key; }
      b.home = v.x; b.m = v.m; b.tone = tone(v.m); b.fixed = roleOf(v.m) === 'island';
    }
  }
  function sync(s: State, ev?: StoreEvent) {
    boats(s); own?.look();
    const pending = waits(s) > 0, cs = crawlers();
    if (pending && (!wasPending || ev?.type === 'approval.new')) { point(true); for (const c of cs) mood(c, 'knock', 0, '!'); }
    else if (ev?.type === 'approval.resolved') {
      point(pending);
      if (ev.decision === 'allow') { if (!realm) addFish(world, clamp(world.cam - 20, 40, WW - 40), seed16()).pal = GREENFISH; for (const c of cs) mood(c, 'happy', 2.2, '♥'); }
      else for (const c of cs) mood(c, 'sulk', 5, '...');
    } else if (!pending) point(false);
    wasPending = pending;
    if (ev?.type === 'thread.line') {
      const now = performance.now();
      lineAt = [...lineAt.filter((t) => now - t < 2000), now];
      if (lineAt.length >= 5) { world.surge = 4; for (const c of cs) c.fast = 4; lineAt = []; } // a rush of work is a surge in the water
      const r = rectOf('space');
      if (r && !narrow() && !still() && s.threads.find((t) => t.id === ev.thread)?.space === s.threads.find((t) => t.id === s.current)?.space) {   // a still sea never steps, so its bubbles would never rise or be trimmed // each new line in the open space lets a bubble go at the foot of the space panel
        world.bubbles.push(bub(world, (world.rnd() < 0.5 ? r.x - 6 : r.x + r.w + 6) + world.cam, r.y + r.h));
        const c = cs.find((q: any) => q.mode === 'wander');
        if (c && world.rnd() < 0.2) { c.tx = clamp(r.x + r.w + 10, 14, W - 14); c.ty = clamp(r.y + r.h - 20, 14, H - 14); c.pause = 1.5; }
      }
    }
    kick();
  }

  // ---- pointer: positions from the document; a window page forwards its own
  const local = (cx0: number, cy0: number) => { const b = deskBox(); return { x: cx0 - b.left, y: cy0 - b.top }; };
  function pointer(clientX: number, clientY: number) {
    const q = local(clientX, clientY), n = performance.now(), inside = q.x >= 0 && q.y >= 0 && q.x <= W && q.y <= H;
    const v = Math.hypot(q.x - ptr.x, q.y - ptr.y) / Math.max(1, n - ptr.at) * 1000;
    ptr.v = ptr.in ? ptr.v * 0.6 + v * 0.4 : 0;
    Object.assign(ptr, q, { at: n, in: inside });
    Object.assign(world.ptr, { x: q.x, y: q.y + world.dip, in: inside });   // a tile that reads the pointer sees it now, not at the next frame (under reduced motion there is none)
  }
  const pointerOut = () => { ptr.in = false; world.ptr.in = false; };
  const bareSea = (t: EventTarget | null) => { const e = t as Element | null; return !e?.classList || e === desk || e === document.body || e === document.documentElement || e.classList.contains('sea'); };
  const poke = (id?: string) => { pokeWorld(world, narrow() || !id ? undefined : deps.rects().find((r) => r.id === id)); kick(); };
  const onMove = (e: PointerEvent) => {
    world.ptr.cover = !bareSea(e.target); pointer(e.clientX, e.clientY);
    if (own && !press) { const on = !world.ptr.cover && own.hit(ptr) ? 'pointer' : ''; if (desk.style.cursor !== on) desk.style.cursor = on; if (still()) kick(); }   // under reduced motion nothing else would draw the name
  };
  document.addEventListener('pointermove', onMove);
  document.documentElement.addEventListener('pointerleave', pointerOut);

  const bare = (e: Event) => e.target === desk || e.target === cv[0];
  function onDown(e: PointerEvent) { // on the bare desk: a creature, a pennant, the buoy, or a press that feeds or pans. Never inside a window.
    if (!bare(e) || deps.bare()) return;   // with the space panel out, the press only puts it away
    const q = local(e.clientX, e.clientY);
    const bi = bombs.findIndex((b) => b.st === 'tick' && Math.hypot(b.x - q.x, b.y - q.y) < 22);
    if (bi >= 0) { bombs.splice(bi, 1); blip(220, 90); kick(); return; }   // a press on a ticking bomb defuses it, before anything else
    const chat = own?.hit(q); if (chat) { chat(); return; }          // an animal of a project is a chat of it
    const hit = pickAt(q), flag = projectsOf(deps.state()).find((p) => Math.abs(q.x - (p.x - world.cam) - 10) < 24 && Math.abs(q.y + world.dip - ((realm ? realm.flag(world, p.x) : world.top) - 18 - (up.get(p.id) ?? 0))) < 24), ship = shipAt(q), red = lampAt();
    if (ship) { deps.nav('machine', ship.tag); return; }
    if (hit && hit.tag) { deps.nav('machine', hit.tag); return; }   // a boat is a machine
    if (hit) { sel = hit; deps.chose(hit); return; }
    if (flag) { deps.nav('project', flag.id); return; }              // a pennant is a project
    if (waits(deps.state()) && Math.abs(q.x - (red.x - world.cam)) < 20 && Math.abs(q.y + world.dip - (red.y + 10)) < 22) { deps.open('needs'); return; } // the red buoy needs you
    press = { x: e.clientX, cam, moved: false, q };
    if (!narrow()) { desk.setPointerCapture(e.pointerId); desk.classList.add('pan'); }
  }
  function onDrag(e: PointerEvent) { // a drag along the bare desk moves the view along the sea
    if (!press || narrow()) return;
    const dx = e.clientX - press.x;
    if (Math.abs(dx) > 6) press.moved = true;
    if (press.moved) lookAt(press.cam - dx);
  }
  function onUp(e: PointerEvent) {
    const p0 = press;
    press = null; desk.classList.remove('pan');
    if (!p0 || p0.moved || e.type !== 'pointerup') return;
    if (!realm && (dipGoal || (p0.q.y > H - 130 && overTrench(world, p0.q.x + world.cam)))) { dive(!dipGoal); return; }
    feed(world, p0.q.x + world.cam, Math.max(p0.q.y, world.top + 16)); // a press that did not move drops food, and a crumb for the crawler
    if (crawlers().length) world.crumb = { x: p0.q.x, y: p0.q.y };
    for (const c of crawlers()) if (c.mode !== 'knock') mood(c, 'crumb');
    kick();
  }
  function onWheel(e: WheelEvent) { // a sideways scroll moves the view too
    if (!bare(e) || narrow() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); lookAt(cam + e.deltaX);
  }
  desk.addEventListener('pointerdown', onDown);
  desk.addEventListener('pointermove', onDrag);
  desk.addEventListener('pointerup', onUp);
  desk.addEventListener('pointercancel', onUp);
  desk.addEventListener('wheel', onWheel, { passive: false });

  // ---- another world than the sea: what it draws itself, and between that everything every world shares
  function dawn() { const c = cx[0]!, g = c.createLinearGradient(0, 0, 0, H); (scenes.find((d) => d.id === want)?.water ?? []).forEach((v: string, i: number, a: string[]) => g.addColorStop(i / (a.length - 1), v)); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  const near = (q: any) => q.S.space !== 'glass' && !q.S.far && !q.S.back;
  const up = new Map<string, number>();   // how much higher a pennant stands, so that its name and that of a vessel at the same place can both be read
  function flags(c: CanvasRenderingContext2D, s: State, at?: (x: number, gaps: number[]) => number) {
    c.font = SMALL; const names = (realm ? ships : world.list).filter((q: any) => q.tag && q.m).map((q: any) => ({ x: q.x, half: c.measureText(q.m.title ?? q.tag).width / 2 + 3, y: Math.max((realm ? q.y - (lineOf(q.m) - topOf(q.m)) * G : world.top + wave(world, q.x) - 12 * G), 14) }));
    for (const p of projectsOf(s)) if (s.demo || s.scope.project === p.id || s.threads.some((q) => q.project === p.id)) {
      const gaps = names.filter((q: any) => Math.abs(q.x - p.x - 1) < q.half).map((q: any) => q.y), y = at?.(p.x, gaps), foot = snap(y ?? world.top + wave(world, p.x)) - 8 * G, wide = Math.max(c.measureText(p.id).width + 6, 10 * G) + G; let n = 0;
      for (let k = 0; k < 4; k++) { const o = names.find((q: any) => q.x + q.half > p.x && q.x - q.half < p.x + wide && q.y > foot - n - 4 * G - 18 && q.y - 15 < foot - n); if (!o) break; n = snap(foot - o.y + 15) + G; }
      up.set(p.id, n); drawFlag(c, world, p.x, (P as Record<string, string>)[p.color] ?? P.white, p.id, s.scope.project === p.id, y, n, gaps);
    }
  }
  function drawRealm(c: CanvasRenderingContext2D, r: Realm, t: number, approval: boolean, seen: (c: any) => boolean, show: (c: CanvasRenderingContext2D, q: any) => void) {
    const s = deps.state(), d = r.draw, m = world.moment, here = world.list.filter((q: any) => seen(q)), moved = (f: () => void) => { c.save(); c.translate(-world.cam, 0); f(); c.restore(); }, tint = d.tint?.(world) ?? null;
    d.back(c, world, t); tintBy(tint);
    moved(() => { for (const q of here) if (q.S.far) drawCritter(c, q, t, world); for (const q of here) if (q.S.back && !q.S.far) show(c, q); }); tintBy(null);
    d.mid?.(c, world, t);
    moved(() => {
      ships.forEach((q, i) => { // side by side where the world has them lie
        const b = r.berth(world, q.home); q.x = b.x; for (let k = 1; k < 40 && ships.some((o, j) => j < i && Math.abs(o.x - q.x) < VW * G + 6); k++) q.x = b.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 28;
        q.y = b.y + (still() ? 0 : Math.round(Math.sin(t * 0.9 + q.ph) * b.rock));
      });
      flags(c, s, (x, gaps) => { const y = r.flag(world, x), l = r.levels(world)[0]!.y(world, x); if (l > y && l - y < 240) { c.fillStyle = r.pennant?.pole ?? '#FFFFFF'; pole(c, x, snap(y) - 2 * G, snap(y) + snap(l - y), gaps); } return y; });
      for (const q of ships) { if (q.x < world.cam - 100 || q.x > world.cam + W + 100) continue;
        const top = Math.max(q.y - (lineOf(q.m) - topOf(q.m)) * G, 14); r.moor?.(c, world, q.x, q.y); drawVessel(c, q.m, world.vt, snap(q.x - VW * G / 2), snap(q.y - lineOf(q.m) * G), G, q.tone);
        c.font = SMALL; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillStyle = P.black; c.fillText(q.m.title ?? q.tag, q.x + 1, top + 1); c.fillStyle = P.white; c.fillText(q.m.title ?? q.tag, q.x, top);
      }
      const y = r.alarm.y(world), x = snap(r.alarm.x); c.fillStyle = '#2A2A34'; c.fillRect(x - 2 * G, snap(y) - 2 * G, 4 * G, 4 * G); c.fillStyle = approval ? (Math.floor(t * 4) % 2 ? '#FF3B3B' : '#6E1010') : '#55FF55'; c.fillRect(x - G, snap(y) - G, 2 * G, 2 * G);
      drawFood(c, world); drawBubbles(c, world); m?.m.back?.(c, world, m); tintBy(tint);
      const row = (q: any) => (q.on ? 1 + (q.row || 0) : 0); for (const q of here.filter((q: any) => q.z === 0 && near(q)).sort((a: any, b: any) => row(a) - row(b) || a.y - b.y)) show(c, q);   // those who walk nearer to the eye cover the others
      tintBy(null); m?.m.front?.(c, world, m);
    });
    d.front?.(c, world, t);
  }

  // ---- one frame
  function frame(ms: number) {
    raf = 0;
    const st = settings(), still0 = still();
    if (!still0 && ms - lastDraw < 1000 / st.rate - 4) { kick(); return; }   // a screen may ask for 120 pictures a second: it gets no more than the setting says
    const t = ms / 1000, rdt = clamp(t - last, 0, 0.05), dt = still0 ? 0 : rdt, now = performance.now(), maxCam = Math.max(0, WW - W);
    last = t; lastDraw = ms;
    const all = deps.rects(), rs = narrow() ? [] : all.map((r) => ({ ...r, col: (P as Record<string, string>)[r.color] }));
    const guards = all.filter((r) => r.guard), guard = guards.find((r) => r.id === 'needs') || guards[0] || null;
    const s = deps.state(), approval = waits(s) > 0;
    if (now - ptr.at > 120) ptr.v *= 0.8;
    if (camGoal !== null) { cam = still0 ? camGoal : cam + (camGoal - cam) * Math.min(1, rdt * 4); if (Math.abs(camGoal - cam) < 1) camGoal = null; } // sailing to a project or a boat
    if (!st.calm && !still0 && !press && now > camHold) { cam += camDir * 4 * dt; if (cam <= 0) camDir = 1; else if (cam >= maxCam) camDir = -1; } // the desk drifts slowly along the sea
    cam = clamp(cam, 0, maxCam);
    if (dip !== dipGoal) { dip = still0 ? dipGoal : dip + (dipGoal - dip) * Math.min(1, rdt * 2.2); if (Math.abs(dipGoal - dip) < 1) dip = dipGoal; }
    const D = snap(dip);   // whole art pixels
    if (!realm && !world.scene) { dawn(); deps.frame(t, rdt); if (!still0) kick(); return; }   // the first world is still being fetched
    const camR = Math.round(cam), sk = skyAt(hourOf(st.time)), seen = (c: any) => !c.gone && !c.rides && c.x > camR - 170 && c.x < camR + W + 170 && c.y < H + D + 110;
    Object.assign(world, { vt: still0 ? 0 : clock(), W, H, cam: camR, rects: rs, guard, calm: st.calm, night: sk.night, hour: hourOf(st.time), asked: clamp(still0 ? Number(over.storm) : (world.asked ?? 0) + (over.storm ? dt : -dt) / 8, 0, 1), dip: D, top: seaTop(), projects: s.projects, amp: over.storm ? 14 : 6, gloom: over.storm ? 0.12 : 0 });
    Object.assign(world.ptr, { x: ptr.x, y: ptr.y + D, v: ptr.v, in: ptr.in, idle: (now - ptr.at) / 1000 });
    stepWorld(world, dt);
    const working = world.work > WORK_AT; if (working !== wasWorking) { wasWorking = working; deps.working(working); }
    if (dt && world.t > nextLetters) { nextLetters = world.t + 4; lettersTick(); }
    stepBombs(rdt, now);
    const k = crawlers().length ? world.list.some((c: any) => c.knock) : wasPending && Math.floor(now / 260) % 8 === 0;   // where no crawler lives the bar knocks by itself
    if (k !== knocking) { knocking = k; deps.knock(k); }
    if (sel && sel.dead) sel = null;

    const [c0, c1, c2] = cx as [CanvasRenderingContext2D, CanvasRenderingContext2D, CanvasRenderingContext2D];
    const water = (c: any) => c.S.space === 'water' || c.S.space === 'floor';
    const show = (c: CanvasRenderingContext2D, q: any) => { drawCritter(c, q, t, world); if (q === sel) mark(c, q.x, midOfIt(q), q.S.r); };
    const hv = ptr.in && !own?.hit(ptr) && !press && !world.over && !narrow() ? pickAt(ptr) : null, named = hv && !hv.tag && hv.S.space !== 'glass';   // the one under the cursor says what it is
    const used = (z: number) => world.list.some((q: any) => q.z === z) || z === 2 && !!(named || aim || world.crumb || blasts.length || bombs.some((b) => b.st === 'fly' || narrow()));
    [c1, c2].forEach((c, i) => { const on = used(i + 1) ? '' : 'none', el = cv[i + 1]!; if (el.style.display !== on) el.style.display = on; if (!on) c.clearRect(0, 0, W, H); });   // a layer with nothing on it is not there: it would cost as much as a full one
    c0.clearRect(0, 0, W, H);
    const ls = lightsOf(world), red = lampAt();
    for (const b of bombs) if (b.st === 'tick') ls.push({ x: b.x, y: b.y, r: 60, a: 0.7, col: '#FF5555' });
    if (approval) ls.push({ x: red.x - camR, y: red.y - D, r: 80, a: 0.5, col: '#FF3B3B' });
    if (realm) { drawRealm(c0, realm, t, approval, seen, show); const lamps = realm.draw.lamps?.(world) ?? []; for (const l of lamps) ls.push({ ...l, x: l.x - camR, col: l.col ?? null }); world.dark = lamps.length ? 0.55 : 0; } else {
    // layer 0, from the back: sky, boats, water, what is far, the bed, what lives low, then the dark
    c0.save(); c0.translate(0, -D);
    drawSky(c0, world, sk, t, over.storm);
    c0.save(); c0.translate(-camR, 0);
    drawBuoy(c0, world, scene.buoy, t, approval);
    flags(c0, s);
    for (const q of world.list) if (q.S.space === 'top' && seen(q)) show(c0, q);
    c0.restore();
    drawWater(c0, world);
    deepen();
    drawFar(c0, world, 0, far[0]!); drawFar(c0, world, 1, far[1]!);
    c0.drawImage(flat, 0, 0, flat.width, flat.height, 0, horizon(world), flat.width * G, flat.height * G);
    if (D) { cave(); under(c0, 0); }
    slide(c0, 0);
    if (world.shade) { c0.save(); c0.translate(-camR, 0); drawShade(c0, world); c0.restore(); }
    c0.save(); c0.translate(-camR, 0);
    for (const q of world.list) if (q.S.far && seen(q) && !(world.duel && inDuel(world, q))) drawCritter(c0, q, t, world);   // the whale, the submarine and the small far fish pass between the stacks
    if (world.duel) drawDuel(c0, world);
    c0.restore();
    slide(c0, 1);
    if (over.rays && !over.storm) drawRays(c0, world, sk, t);
    if (over.snow) drawSnow(c0, world, t);
    slide(c0, 2);
    const sw = Math.min(W, WW - camR);
    if (sw > 0) c0.drawImage(ground, camR, 0, sw, GH, 0, H - GH, sw, GH);
    if (D) under(c0, 1);
    c0.save(); c0.translate(-camR, 0);
    if (D) drawCave(c0, world, t);
    drawMarine(c0, world, t);
    drawForest(c0, world, t); drawLive(c0, world, t); drawGear(c0, world);
    drawFood(c0, world); drawSmall(c0, world); drawBubbles(c0, world);
    for (const q of world.list) if (q.z === 0 && water(q) && !q.S.far && seen(q) && !(world.duel && inDuel(world, q))) show(c0, q);
    c0.restore();
    c0.restore();
    drawNear(c0, world); ls.push(...caveLights(world, camR));
    }
    drawLight(lctx, world, sk, ls, LK);
    c0.drawImage(lamp, 0, 0, lamp.width, lamp.height, 0, 0, lamp.width * LK, lamp.height * LK);
    c0.fillStyle = 'rgba(0,0,0,0.45)';
    for (const s of scorch) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 16 && (i + j) % 2 === 0) c0.fillRect(snap(s.x) + i * G, snap(s.y) + j * G, G, G);
    for (const q of world.list) if (q.z === 0 && q.S.space === 'glass') show(c0, q);
    own?.draw(c0, world, t, rdt);   // behind every window: nothing of it covers what is read
    // layers 1 and 2
    for (const [z, c] of [[1, c1], [2, c2]] as [number, CanvasRenderingContext2D][]) {
      c.save(); c.translate(-camR, -D);
      for (const q of world.list) if (q.z === z && (realm ? near(q) : water(q)) && seen(q)) show(c, q);
      c.translate(camR, D);
      for (const q of world.list) if (q.z === z && q.S.space === 'glass') show(c, q);
      c.restore();
    }
    for (const b of bombs) { // a thrown bomb flies in front, then sits on the glass behind the windows
      const c = b.st === 'fly' || narrow() ? c2 : c0;
      bombPix(c, b.x, b.y, t);
      if (b.st === 'tick') { c.font = FONT; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillStyle = '#FF5555'; c.fillText(fmt(b.left), b.x, b.y + 16); }
    }
    if (!still0) for (const b of blasts) {
      const r = (now - b.at) / 1000 * 460;
      c2.fillStyle = now - b.at < 250 ? P.yellow : P.lred;
      for (let a = 0; a < 40; a++) {
        const an = a / 40 * TAU;
        c2.fillRect(snap(b.x + Math.cos(an) * r), snap(b.y + Math.sin(an) * r), G * 2, G * 2);
        c2.fillRect(snap(b.x + Math.cos(an + 0.08) * r * 0.6), snap(b.y + Math.sin(an + 0.08) * r * 0.6), G, G);
      }
    }
    if (aim) { // the pull line while the bomb is dragged
      c2.fillStyle = P.lred;
      for (let u = 0.1; u < 1; u += 0.1) c2.fillRect(snap(aim.from.x + (aim.to.x - aim.from.x) * u), snap(aim.from.y + (aim.to.y - aim.from.y) * u), G, G);
    }
    if (world.crumb) { c2.fillStyle = '#E8C547'; c2.fillRect(snap(world.crumb.x), snap(world.crumb.y), G * 2, G * 2); }
    if (named) {
      const s0 = nameOf(hv); c2.font = SMALL; c2.textAlign = 'center'; c2.textBaseline = 'middle';
      const wd = c2.measureText(s0).width + 14, x = clamp(hv.x - camR, wd / 2 + 4, W - wd / 2 - 4), y = !realm && hv.S.space === 'top' && hv.sp !== 'gull' ? world.top + 22 - D : Math.min(H - 14, midOfIt(hv) - D + Math.min(46, hv.S.r) + 16);
      c2.fillStyle = P.black; c2.fillRect(Math.round(x - wd / 2), Math.round(y - 10), Math.round(wd), 20); c2.fillStyle = P.yellow; c2.fillText(s0, x, y + 1);
    }
    // no creature covers a window that shows a decision button: this stays last
    for (const c of [c1, c2]) for (const g of guards) c.clearRect(g.x, g.y, g.w, g.h);
    deps.frame(t, rdt);
    if (!still0) kick();
  }

  // start: the desk opens over the waters of the project in scope
  size();
  const st0 = settings(), s0 = deps.state();
  for (const w of st0.made) addScene(w);
  cam = clamp((s0.projects.find((p) => p.id === s0.scope.project)?.x ?? 1900) - W / 2, 0, Math.max(0, WW - W));
  Object.assign(world, { cam: Math.round(cam), calm: st0.calm });
  choose(st0.scene); sync(s0);
  document.addEventListener('visibilitychange', kick);
  mqr.addEventListener('change', kick);
  kick();

  return {
    get world() { return world; },
    size: () => ({ w: W, h: H }),
    camera: () => Math.round(cam),
    look: lookAt, glide, goto,
    scenes: () => scenes, addScene,
    overlay(k, on) { if (typeof on === 'boolean') { over[k] = on; kick(); } return over[k]; },
    add, remove, home, usual, counts: (sp) => sp !== 'boat' && !(world.tame && !mild(sp)),
    creatures: () => world.list, crawlers,
    chosen: () => sel,
    choose(c) { sel = c; kick(); },
    recipe(name) { if (!Object.hasOwn(SPECIES, name)) { const S = recipeFromText(name); SPECIES[name] = R.recipe?.(S, name) ?? S; } return SPECIES[name]; },
    called: (c) => (realm ? nameOf(c).split(' · ')[0]! : c.sp), sea: () => !realm,
    kinds: () => Object.keys(SPECIES).filter((sp) => SPECIES[sp].body !== 'ride').map((sp) => { const name = realm ? R.called?.[sp] ?? SPECIES[sp].called ?? sp : sp; return { sp, name, many: many(name, realm?.many) }; }),
    blip, still, local, pointer, pointerOut, poke, apply, sync, refresh: kick,
    bomb: throwBomb, bombs: () => bombs, twin, fish,
    pull(from, to) { aim = from && to ? { from, to } : null; kick(); },
    dispose() {
      cancelAnimationFrame(raf); raf = 0; if (wake) clearTimeout(wake);
      ro.disconnect();
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', pointerOut);
      document.removeEventListener('visibilitychange', kick);
      mqr.removeEventListener('change', kick);
      desk.removeEventListener('pointerdown', onDown);
      desk.removeEventListener('pointermove', onDrag);
      desk.removeEventListener('pointerup', onUp);
      desk.removeEventListener('pointercancel', onUp);
      desk.removeEventListener('wheel', onWheel);
    },
  };
}
