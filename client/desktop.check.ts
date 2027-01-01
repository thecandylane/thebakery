import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clamp, anchor, placed, mergeLayout, parseCommand, clipPathFor, addWin, dropWin, snapTarget, toggleFill, keyStep, circleHitsRect, topWinAt, buildGeo, windowZ, FRONT_Z } from './wm-core.ts';
import { registry, mods, widgetWin } from './registry.ts';
import { ICONS } from './icons.ts';
import { getState } from './store.ts';

const AREA = { w: 1000, h: 800 };
const demo = structuredClone(getState());
const def = (id: string) => { const r = registry.find((q) => q.id === id)!; return { x: r.x, y: r.y, w: r.w, h: r.h, state: r.start }; };
const guard = (id: string) => {
  const g = registry.find((r) => r.id === id)!.guard;
  assert.ok(g, `${id} has a guard`);
  return g;
};

test('clamp keeps a window clear of the sidebar strip on the left', () => {
  assert.deepEqual(clamp({ x: 0, y: 0, w: 300, h: 300 }, AREA, 280), { x: 280, y: 0, w: 300, h: 300 });
  assert.equal(clamp({ x: -500, y: 0, w: 300, h: 300 }, AREA, 72).x, 72);
  assert.equal(clamp({ x: 2000, y: 0, w: 300, h: 300 }, AREA, 280).x, 920);
  assert.equal(clamp({ x: 300, y: 0, w: 5000, h: 300 }, AREA, 280).w, 720, 'no wider than the desk beside it');
  assert.deepEqual(clamp({ x: 400, y: 10, w: 300, h: 300 }, AREA, 280), { x: 400, y: 10, w: 300, h: 300 });
  assert.deepEqual(clamp({ x: -1000, y: 0, w: 300, h: 300 }, AREA, 0), clamp({ x: -1000, y: 0, w: 300, h: 300 }, AREA));
});

test('snap, fill and the keys keep to the desk beside the sidebar', () => {
  const a = { w: 1000, h: 600 };
  assert.deepEqual(snapTarget({ x: 500, y: 4 }, a, 280), { x: 280, y: 0, w: 720, h: 600 });
  assert.deepEqual(snapTarget({ x: 290, y: 300 }, a, 280), { x: 280, y: 0, w: 360, h: 600 });
  assert.deepEqual(snapTarget({ x: 995, y: 300 }, a, 280), { x: 640, y: 0, w: 360, h: 600 });
  assert.equal(snapTarget({ x: 20, y: 300 }, a, 280)?.x, 280, 'a drop over the sidebar snaps to the desk beside it');
  const f = { x: 400, y: 50, w: 300, h: 200 }, first = toggleFill(f, undefined, a, 280);
  assert.deepEqual(first, { rect: { x: 280, y: 0, w: 720, h: 600 }, before: f });
  assert.deepEqual(toggleFill(first.rect, first.before, a, 280), { rect: f });
  assert.equal(keyStep({ x: 290, y: 0, w: 300, h: 200 }, 'ArrowLeft', false, a, 280)!.x, 280);
});

test('clamp keeps a window usable and inside the area', () => {
  assert.deepEqual(clamp({ x: 0, y: 0, w: 50, h: 50 }, AREA), { x: 0, y: 0, w: 200, h: 120 });
  assert.deepEqual(clamp({ x: 0, y: 0, w: 5000, h: 5000 }, AREA), { x: 0, y: 0, w: 1000, h: 800 });
  assert.equal(clamp({ x: 0, y: -40, w: 300, h: 300 }, AREA).y, 0);
  assert.equal(clamp({ x: 0, y: 900, w: 300, h: 300 }, AREA).y, 774);
  assert.equal(clamp({ x: -1000, y: 0, w: 300, h: 300 }, AREA).x, -220);
  assert.equal(clamp({ x: 2000, y: 0, w: 300, h: 300 }, AREA).x, 920);
});

test('mergeLayout falls back to the registry for garbage', () => {
  const ids = registry.map((r) => r.id);
  for (const bad of [undefined, null, 5, 'x', [], { order: 'x', wins: 7, mods: 3 }]) {
    const m = mergeLayout(registry, bad);
    assert.deepEqual(m.order, ids);
    assert.deepEqual(Object.keys(m.wins), ids);
    assert.deepEqual(m.mods, {});
    assert.deepEqual(m.wins.machines, def('machines'));
    assert.equal(m.wins.terminal.state, 'min');
  }
});

test('mergeLayout keeps valid entries and drops the rest', () => {
  const m = mergeLayout(registry, {
    order: ['toolkit', 'toolkit', 'ghost', 'machines'],
    wins: {
      toolkit: { x: 1, y: 2, w: 300, h: 200, state: 'closed' },
      machines: { x: NaN, y: 0, w: 300, h: 200, state: 'open' },
      needs: { x: 0, y: 0, w: Infinity, h: 200, state: 'open' },
      mods: { x: 0, y: 0, w: 300, h: 200, state: 'gone' },
      map: { x: '1', y: 0, w: 300, h: 200, state: 'open' },
      ghost: { x: 0, y: 0, w: 300, h: 200, state: 'open' },
    },
    mods: { spider: false, fish: 'yes' },
  });
  assert.deepEqual(m.wins.toolkit, { x: 1, y: 2, w: 300, h: 200, state: 'closed' });
  assert.deepEqual(m.wins.machines, def('machines'));
  assert.equal(m.wins.needs.w, def('needs').w);
  assert.equal(m.wins.mods.state, def('mods').state);
  assert.equal(m.wins.map.x, def('map').x);
  assert.equal('ghost' in m.wins, false);
  assert.deepEqual(m.order.slice(0, 2), ['toolkit', 'machines']);
  assert.equal(m.order.length, registry.length);
  assert.deepEqual(m.mods, { spider: false });
});

test('a saved layout that names the removed windows opens as if they were never there', () => {
  const at = { x: 5, y: 6, w: 300, h: 200, state: 'open' }, gone = ['checks', 'workshop', 'brain'];
  const m = mergeLayout(registry, { order: [...gone, 'toolkit'], wins: { checks: at, workshop: at, brain: at, toolkit: at }, mods: {} });
  for (const id of gone) assert.ok(!(id in m.wins) && !m.order.includes(id), id);
  assert.deepEqual([m.order[0], m.wins.toolkit], ['toolkit', at]);
});

test('parseCommand splits the first two words', () => {
  assert.deepEqual(parseCommand('run  terminal '), { cmd: 'run', arg: 'terminal' });
  assert.deepEqual(parseCommand('help'), { cmd: 'help', arg: '' });
  assert.deepEqual(parseCommand('   '), { cmd: '', arg: '' });
  assert.deepEqual(parseCommand(undefined), { cmd: '', arg: '' });
});

test('clipPathFor cuts one hole per rect and never doubles an overlap', () => {
  const area = { w: 100, h: 50 };
  assert.equal(clipPathFor(area, []), 'path(evenodd, "M0 0H100V50H0Z")');
  assert.equal(clipPathFor(area, [{ x: 10, y: 5, w: 20, h: 10 }]), 'path(evenodd, "M0 0H100V50H0Z M10 5H30V15H10Z")');
  assert.equal(clipPathFor(area, [{ x: 90, y: 0, w: 50, h: 10 }]), 'path(evenodd, "M0 0H100V50H0Z M90 0H100V10H90Z")');
  assert.equal(clipPathFor(area, [{ x: 200, y: 0, w: 5, h: 5 }]), 'path(evenodd, "M0 0H100V50H0Z")');
  assert.equal(
    clipPathFor(area, [{ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }]),
    'path(evenodd, "M0 0H100V50H0Z M0 0H10V10H0Z M5 10H15V15H5Z M10 5H15V10H10Z")',
  );
});

test('registry is consistent', () => {
  const ids = registry.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const r of registry) {
    for (const t of r.can) assert.ok(['nav', 'baker', 'made', 'preset', 'approve', 'mod.set', 'mod.grant', 'mod.add', 'mod.remove', 'wm', 'ticket.start', 'run', 'doc.give', 'doc.move', 'sheet.give', 'sheet.move', 'data.give', 'data.move', 'data.sheet', 'board.give', 'board.move', 'slide.give', 'slide.move', 'model.give', 'model.move', 'design.give', 'design.move', 'apps', 'keys.app', 'note.out', 'agent.tell', 'agent.stop', 'space.open'].includes(t), `${r.id} can ${t}`);
    assert.ok(r.icon in ICONS, `${r.id} icon`);
    assert.ok(r.guard === false || typeof r.guard === 'function', `${r.id} guard`);
  }
  assert.equal(guard('needs')(demo), true);
  assert.ok(!ids.includes('threads') && !ids.includes('thread'), 'the space panel took the place of the Threads and Thread windows');
  for (const m of mods) {
    assert.ok(m.icon in ICONS, `${m.id} icon`);
    assert.ok(!ids.includes(m.id), `${m.id} is a window`);
    assert.ok(m.overlay?.length || m.widget?.length, `${m.id} has code`);
    for (const u of [...(m.overlay ?? []), ...(m.widget ?? [])]) assert.match(u, /^mods\/[\w/.-]+\.ts$/, `${m.id} url`);
  }
  assert.equal(new Set(mods.map((m) => m.id)).size, mods.length);
  assert.deepEqual(registry.find((r) => r.id === 'mods')!.can, ['mod.set', 'mod.grant', 'mod.add', 'mod.remove', 'apps', 'keys.app', 'made', 'preset']);
  // Only the decision surfaces are guarded; a widget window never is.
  assert.deepEqual(registry.filter((r) => r.guard).map((r) => r.id).sort(), ['agents', 'needs', 'space']);
  // the space panel: a desk item with a body the shell builds
  const sp = registry.find((r) => r.id === 'space')!;
  assert.deepEqual([sp.kind, sp.src, sp.can], ['panel', '', []]);
});

test('tiles, the Baker and the nav rows', () => {
  const tiles = registry.filter((r) => r.kind === 'tile');
  assert.deepEqual(tiles.map((r) => r.id), ['sonar', 'bomb', 'scenes', 'urchins', 'status', 'crawler']);
  for (const r of tiles) assert.deepEqual([r.src, r.can, r.guard], ['', [], false], `${r.id} is a plain tile`);
  assert.deepEqual(tiles.map((r) => r.start), ['open', 'open', 'closed', 'closed', 'closed', 'closed']);
  assert.ok(registry.every((r) => r.kind === undefined || r.kind === 'tile' || r.kind === 'panel' || r.kind === 'baker'));
  const baker = registry.find((r) => r.id === 'baker')!;
  assert.deepEqual([baker.src, baker.can, baker.start, baker.kind, baker.guard], ['', [], 'min', 'baker', false], 'the Baker widget is a shell body: the demo page is retired');
  for (const id of ['needs', 'machines', 'map']) assert.ok(registry.find((r) => r.id === id)!.can.includes('nav'), `${id} can nav`);
  assert.ok(!registry.some((r) => r.can.includes('thread.select')));
  // a tile never overlaps a window that starts open
  const open = registry.filter((r) => r.start === 'open' && r.kind !== 'tile');
  for (const t of tiles) for (const w of open) assert.ok(t.x + t.w <= w.x || w.x + w.w <= t.x || t.y >= w.y + w.h || w.y >= t.y + t.h, `${t.id} sits on ${w.id}`);
  assert.deepEqual(mods.map((m) => m.on), [false, false, false]);
});

test('a window with no decision pending is not guarded', () => {
  const none = { ...demo, approvals: [] };
  assert.equal(guard('space')(none), false);
  assert.equal(guard('needs')(none), false);
});

test('icon grids are rectangular and use only . and hex digits', () => {
  for (const [name, grid] of Object.entries(ICONS)) {
    assert.ok(grid.length > 0 && grid.length <= 12, `${name} height`);
    assert.ok(grid[0].length <= 16, `${name} width`);
    for (const row of grid) {
      assert.equal(row.length, grid[0].length, `${name} row width`);
      assert.match(row, /^[.0-9A-F]+$/, `${name} chars`);
    }
  }
});

test('widgetWin names the window w:<id> and is never guarded', () => {
  const w = widgetWin({ id: 'creature', title: 'crawler', icon: 'spider' }, 0);
  assert.equal(w.id, 'w:creature');
  assert.equal(w.mod, 'creature');
  assert.equal(w.guard, false);
  assert.deepEqual([w.w, w.h, w.color], [320, 360, 'lgreen']);
  const u = widgetWin({ id: 'u-1', title: 'mine', icon: 'mods' }, 7);
  assert.deepEqual([u.w, u.h, u.color], [320, 300, 'lmagenta']);
  assert.notDeepEqual([u.x, u.y], [widgetWin({ id: 'u-2', title: 'm', icon: 'mods' }, 8).x, widgetWin({ id: 'u-2', title: 'm', icon: 'mods' }, 8).y]);
});

test('addWin keeps a saved frame and dropWin forgets one', () => {
  const m = mergeLayout(registry, null);
  const e = { ...widgetWin({ id: 'u-1', title: 'a', icon: 'mods' }, 0), start: 'open' as const };
  addWin(m, e);
  assert.equal(m.wins['w:u-1']!.state, 'open');
  assert.equal(m.order.at(-1), 'w:u-1');
  m.wins['w:u-1']!.x = 5;
  addWin(m, e);
  assert.equal(m.wins['w:u-1']!.x, 5);
  assert.equal(m.order.filter((i) => i === 'w:u-1').length, 1);
  dropWin(m, 'w:u-1');
  assert.equal('w:u-1' in m.wins, false);
  assert.equal(m.order.includes('w:u-1'), false);
});

test('mergeLayout keeps a saved widget frame when its mod is known', () => {
  const w = widgetWin({ id: 'creature', title: 'crawler', icon: 'spider' }, 0);
  const m = mergeLayout([...registry, w], { wins: { 'w:creature': { x: 9, y: 8, w: 300, h: 200, state: 'open' }, 'w:gone': { x: 1, y: 1, w: 300, h: 200, state: 'open' } }, order: ['w:gone', 'w:creature'] });
  assert.deepEqual(m.wins['w:creature'], { x: 9, y: 8, w: 300, h: 200, state: 'open' });
  assert.equal('w:gone' in m.wins, false);
  assert.equal(mergeLayout([...registry, w], null).wins['w:creature']!.state, 'min');
});

test('snapTarget: sides take halves, the top takes the desk, the middle takes nothing', () => {
  const a = { w: 1001, h: 600 };
  assert.deepEqual(snapTarget({ x: 12, y: 300 }, a), { x: 0, y: 0, w: 500, h: 600 });
  assert.deepEqual(snapTarget({ x: 989, y: 300 }, a), { x: 500, y: 0, w: 501, h: 600 });
  assert.deepEqual(snapTarget({ x: 500, y: 12 }, a), { x: 0, y: 0, w: 1001, h: 600 });
  assert.deepEqual(snapTarget({ x: 3, y: -20 }, a), { x: 0, y: 0, w: 1001, h: 600 });
  assert.equal(snapTarget({ x: 13, y: 13 }, a), null);
  assert.equal(snapTarget({ x: 988, y: 300 }, a), null);
});

test('toggleFill fills, then goes back to the frame before', () => {
  const a = { w: 1000, h: 600 }, f = { x: 40, y: 50, w: 300, h: 200 };
  const first = toggleFill(f, undefined, a);
  assert.deepEqual(first, { rect: { x: 0, y: 0, w: 1000, h: 600 }, before: f });
  assert.deepEqual(toggleFill(first.rect, first.before, a), { rect: f });
  assert.deepEqual(toggleFill(first.rect, undefined, a), { rect: first.rect });
});

test('keyStep moves and resizes by 20 through clamp', () => {
  const a = { w: 1000, h: 600 }, r = { x: 100, y: 100, w: 300, h: 200 };
  assert.deepEqual(keyStep(r, 'ArrowRight', false, a), { ...r, x: 120 });
  assert.deepEqual(keyStep(r, 'ArrowUp', false, a), { ...r, y: 80 });
  assert.deepEqual(keyStep(r, 'ArrowDown', true, a), { ...r, h: 220 });
  assert.deepEqual(keyStep(r, 'ArrowLeft', true, a), { ...r, w: 280 });
  assert.equal(keyStep(r, 'a', false, a), null);
  assert.equal(keyStep(r, 'toString', false, a), null);
  assert.equal(keyStep({ x: 0, y: 0, w: 300, h: 200 }, 'ArrowUp', false, a)!.y, 0);
  assert.equal(keyStep({ x: 0, y: 0, w: 200, h: 120 }, 'ArrowLeft', true, a)!.w, 200);
});

test('circleHitsRect counts an edge touch and a centre inside', () => {
  const r = { x: 100, y: 100, w: 50, h: 50 };
  assert.equal(circleHitsRect(125, 125, 8, r), true);
  assert.equal(circleHitsRect(90, 125, 10, r), true);
  assert.equal(circleHitsRect(89, 125, 10, r), false);
  assert.equal(circleHitsRect(90, 90, 14, r), false);
  assert.equal(circleHitsRect(90, 90, 15, r), true);
});

test('topWinAt returns the front-most window under the point', () => {
  const wins = [{ id: 'a', x: 0, y: 0, w: 100, h: 100 }, { id: 'b', x: 50, y: 50, w: 100, h: 100 }];
  assert.equal(topWinAt(wins, 60, 60)!.id, 'b');
  assert.equal(topWinAt(wins, 10, 10)!.id, 'a');
  assert.equal(topWinAt(wins, 150, 150), null);
  assert.equal(topWinAt([], 1, 1), null);
});

test('buildGeo rounds, marks only the top window as front and puts the shelf under the desk', () => {
  const geo = buildGeo({ w: 800.4, h: 500.6 }, [{ x: 1.4, y: 2.5, w: 100, h: 50 }, { x: 10, y: 10, w: 200, h: 100 }], [{ x: 10, y: 10, w: 200, h: 100 }]);
  assert.deepEqual(geo, {
    w: 800, h: 501,
    wins: [{ x: 1, y: 3, w: 100, h: 50, front: false }, { x: 10, y: 10, w: 200, h: 100, front: true }],
    guard: [{ x: 10, y: 10, w: 200, h: 100 }],
    shelfY: 501,
  });
  assert.deepEqual(buildGeo({ w: 10, h: 10 }, [], []).wins, []);
});

test('windowZ: the front window is above #sea1 (500) and every other one below it', () => {
  assert.equal(windowZ(7, true), FRONT_Z);
  assert.ok(FRONT_Z > 500);
  // more windows than any desk will hold still stay under the sea layer between
  for (let i = 0; i < 400; i++) assert.ok(windowZ(i, false) < 500);
  assert.ok(windowZ(1, false) < windowZ(2, false));
});

test('anchor keeps the gap to the real right and bottom edge', () => {
  const e = (id: string) => registry.find((r) => r.id === id)!;
  const big = { w: 1728, h: 1083 }, design = { w: 1440, h: 866 };
  const f = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x, y: r.y, w: r.w, h: r.h });
  assert.deepEqual(anchor(e('machines'), big), { ...f(e('machines')), x: 1728 - (1440 - 1106) });
  assert.deepEqual(anchor(e('bomb'), big), { ...f(e('bomb')), y: 1083 - (866 - 690) });
  assert.deepEqual(anchor(e('status'), big), { ...f(e('status')), x: 1728 - 334, y: 1083 - 166 });
  assert.deepEqual(anchor(e('map'), big), f(e('map')), 'no edge, no change');
  for (const r of registry) assert.deepEqual(anchor(r, design), r.w > design.w ? { ...f(r), x: 0 } : f(r), `${r.id} stays put on the design desk`);
  assert.equal(anchor(e('machines'), { w: 200, h: 100 }).x, 0, 'never below 0');
  assert.equal(anchor(e('bomb'), { w: 200, h: 100 }).y, 0);
  const app = { id: 'a:x:main', x: 680, y: 350, w: 720, h: 640, start: 'open' as const };
  assert.deepEqual(anchor(app, { w: 1200, h: 800 }), { x: 480, y: 160, w: 720, h: 640 }, 'a window that would run off the right or the bottom stands whole');
  const edges = Object.fromEntries(registry.filter((r) => r.edge).map((r) => [r.id, r.edge]));
  assert.deepEqual(edges, { needs: 'r', jobs: 'r', machines: 'r', mods: 'r', crawler: 'r', bomb: 'b', scenes: 'b', urchins: 'b', status: 'rb' });
});

test('placed: a missing or default frame sits on the real edges, a moved one stays', () => {
  const big = { w: 1728, h: 1083 }, e = (id: string) => registry.find((r) => r.id === id)!;
  const m = mergeLayout(registry, { wins: {
    mods: { ...def('mods'), state: 'min' },
    bomb: { ...def('bomb'), x: def('bomb').x + 1 },
    scenes: { x: 40, y: 50, w: 300, h: 190, state: 'open' },
  } });
  const at = (id: string) => placed(e(id), m.wins[id]!, big);
  assert.deepEqual(at('machines'), { x: 1728 - 334, y: 244, w: 300, h: 176 }, 'no saved frame');
  assert.deepEqual(at('mods'), { x: 1728 - 334, y: 422, w: 300, h: 260 }, 'a saved frame still at the default (an older build saved every frame)');
  assert.equal(at('bomb'), m.wins.bomb, 'a moved frame is never changed');
  assert.deepEqual(at('status'), { x: 1728 - 334, y: 1083 - 166, w: 300, h: 170 });
  assert.deepEqual(m.wins.mods, { ...def('mods'), state: 'min' }, 'the saved layout itself keeps the default');
  assert.deepEqual(m.wins.scenes, { ...def('scenes'), state: 'open' }, 'Scenes at its first size had no room for the pictures');
});
