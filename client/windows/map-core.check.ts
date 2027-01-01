import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arc, bounds, dashFrames, farZoom, homeView, linkLines, markerColor, neighbors, takeEcho } from './map-core.ts';
import { getState } from '../store.ts';
import type { Machine } from '../types.ts';

const m = (id: string, lat: number, lon: number, links?: string[]): Machine => ({ id, kind: 'node', load: 10, at: { lat, lon, place: id }, ...(links ? { links } : {}) });

test('bounds: all placed machines, none unplaced, null for no place at all', () => {
  assert.equal(bounds([]), null);
  assert.equal(bounds([{ id: 'x', kind: 'client' }]), null);
  assert.deepEqual(bounds([m('a', 10, -20), m('b', -5, 30), { id: 'x', kind: 'client' }]), { west: -20, east: 30, south: -5, north: 10 });
  const b = bounds(getState().machines)!;
  for (const k of getState().machines) {
    assert.ok(k.at, `${k.id} has a place`);
    assert.ok(k.at.lon >= b.west && k.at.lon <= b.east && k.at.lat >= b.south && k.at.lat <= b.north);
  }
});

test('homeView: the whole earth when far apart, closer when near, always finite', () => {
  const far = homeView(getState().machines, 500, 450);
  assert.equal(far.zoom, farZoom(500, 450));
  const near = homeView([m('a', 50, 8), m('b', 52, 10)], 500, 450);
  assert.ok(near.zoom > far.zoom);
  assert.deepEqual(near.center, [9, 51]);
  assert.ok(homeView([], 0, 0).zoom >= 0);
  assert.ok(farZoom(5000, 5000) <= 3 && farZoom(1, 1) >= 0);
});

test('linkLines: one feature per pair, from either side, bad links skipped', () => {
  const ms = [m('a', 0, 0, ['b', 'a', 'nope', 'u']), m('b', 10, 10, ['a']), m('c', 20, 20), { id: 'u', kind: 'client' } as Machine];
  const f = linkLines(ms).features;
  assert.equal(f.length, 1);
  assert.deepEqual([f[0]!.properties.a, f[0]!.properties.b], ['a', 'b']);
  assert.deepEqual(linkLines([]).features, []);
  const demo = linkLines(getState().machines).features;
  assert.ok(demo.length >= 3);
  assert.equal(new Set(demo.map((x) => [x.properties.a, x.properties.b].sort().join())).size, demo.length);
});

test('neighbors: linked from either side, never itself, never an unknown id', () => {
  const ms = [m('a', 0, 0, ['b', 'a', 'nope']), m('b', 1, 1), m('c', 2, 2, ['a'])];
  assert.deepEqual(neighbors(ms, 'a'), ['b', 'c']);
  assert.deepEqual(neighbors(ms, 'b'), ['a']);
  assert.deepEqual(neighbors(ms, 'zzz'), []);
});

test('arc: starts and ends on the machines, no segment spans the map, follows a great circle', () => {
  const a = { lat: 64.15, lon: -21.94, place: 'a' }, b = { lat: -41.29, lon: 174.78, place: 'b' };
  for (const [p, q] of [[a, b], [b, a], [a, { lat: 38.72, lon: -9.14, place: 'c' }], [a, a]] as const) {
    const parts = arc(p, q);
    assert.deepEqual(parts[0]![0], [p.lon, p.lat]);
    assert.deepEqual(parts.at(-1)!.at(-1), [q.lon, q.lat]);
    for (const part of parts) for (let i = 1; i < part.length; i++) assert.ok(Math.abs(part[i]![0] - part[i - 1]![0]) < 180);
  }
  // across the antimeridian the line is cut in two, at the edge, at one latitude
  const [west, east] = arc({ lat: 0, lon: 170, place: 'a' }, { lat: 0, lon: -170, place: 'b' }) as [[number, number][], [number, number][]];
  assert.deepEqual([west.at(-1)![0], east[0]![0]], [180, -180]);
  assert.ok(Math.abs(west.at(-1)![1] - east[0]![1]) < 1e-9);
  // the middle of a long way round passes nearer the pole than a straight line in lon/lat would
  const mid = arc({ lat: 60, lon: 0, place: 'a' }, { lat: 60, lon: 120, place: 'b' })[0]!;
  assert.ok(Math.max(...mid.map((p) => p[1])) > 62);
});

test('markerColor: a client by kind, a node by load', () => {
  assert.equal(markerColor({ kind: 'client' }), 'lcyan');
  assert.equal(markerColor({ kind: 'client', load: 99 }), 'lcyan');
  assert.equal(markerColor({ kind: 'node' }), 'gray');
  assert.deepEqual([0, 59, 60, 84, 85, 100].map((load) => markerColor({ kind: 'node', load })), ['lgreen', 'lgreen', 'yellow', 'yellow', 'lred', 'lred']);
});

test('dashFrames: every frame is one period long and the dash moves', () => {
  const frames = dashFrames(2, 3, 10);
  assert.equal(frames.length, 10);
  for (const f of frames) assert.ok(Math.abs(f.reduce((s, x) => s + x, 0) - 5) < 1e-9 && f.every((x) => x >= 0));
  assert.equal(new Set(frames.map((f) => f.join())).size, 10);
});

test('takeEcho: every state before the last echo is stale; with nothing pending the shell\'s choice wins', () => {
  const sent = ['mini', 'laptop'];
  assert.equal(takeEcho(sent, ''), true);   // a state the shell sent before the first ask reached it
  assert.deepEqual(sent, ['mini', 'laptop']);
  assert.equal(takeEcho(sent, 'mini'), true);
  assert.deepEqual(sent, ['laptop']);
  assert.equal(takeEcho(sent, 'laptop'), false);
  assert.deepEqual(sent, []);
  assert.equal(takeEcho(sent, 'vps-1'), false);
});
