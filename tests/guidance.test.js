import test from 'node:test';
import assert from 'node:assert/strict';
import { missionTarget, shelfTarget } from '../src/game/guidance.js';

import { POI, RACK, YARD } from '../src/game/layout.js';

function fixture(index, step) {
  const item = { kind: 'caja', sku: 'ATU-001', state: 'world', pos: { x: -30, z: 20 }, data: { target: 'A-05-N2' } };
  const pallet = { kind: 'pallet', state: 'world', pos: { x: -26, z: 25 }, data: {} };
  return { index, step, paused: false, s: { boxes: [{ item, key: 'A-05-N2' }], pallet },
    slotFocusKey: () => 'C-07-N1', storageTarget: () => 'A-05-N2',
    ctx: { player: { pos: { x: -20, z: 20 }, carry: null }, worldItems: [item],
      vehicles: { forklift: { pos: { x: 25, z: -21 }, load: null }, truck: { pos: { x: 14, z: 37.2 }, toWorld: () => ({ x: 14, z: 33 }) } },
      world: { dispatchZone: { x: 25, z: 10 } }, orders: { get: () => ({ dest: 'Norte' }) } } };
}
test('storage guides pickup, exact shelf level, next box, forklift, pallet and bulk destination', () => {
  const story = fixture(2, 1);
  assert.match(missionTarget(story).label, /Recoger/);
  story.ctx.player.carry = story.s.boxes[0].item;
  let t = missionTarget(story);
  assert.match(t.label, /A-05-N2/); assert.ok(t.y > 1);
  assert.ok(Math.abs(t.x - RACK.rows[0].x) > RACK.depth / 2);
  story.ctx.player.carry = null;
  story.s.boxes[0].done = true;
  const next = { ...story.s.boxes[0].item, pos: { x: -25, z: 20 } };
  story.s.boxes.push({ item: next, key: 'B-02-N1' });
  assert.equal(missionTarget(story).x, -25);
  story.step = 2;
  assert.match(missionTarget(story).label, /Subir/);
  story.ctx.player.inVehicle = true;
  assert.equal(missionTarget(story).x, -26);
  story.ctx.vehicles.forklift.load = { item: story.s.pallet };
  assert.equal(missionTarget(story).x, 36);
});
test('picking points to totes then to numeric shelf coordinates', () => {
  const story = fixture(3, 2);
  assert.equal(missionTarget(story).x, POI.TOTE_STACK.x);
  story.ctx.player.carry = { kind: 'tote', data: {} };
  const t = missionTarget(story);
  assert.ok([t.x, t.y, t.z].every(Number.isFinite)); assert.match(t.label, /C-07-N1/);
  assert.equal(shelfTarget('invalid', story.ctx.player), null);
});
test('receiving and inspection switch from pickup to drop zones', () => {
  for (const [index, step, label] of [[0, 2, /recepción/], [1, 0, /Inspeccionar/]]) {
    const story = fixture(index, step);
    assert.match(missionTarget(story).label, /Recoger/);
    story.ctx.player.carry = story.ctx.worldItems[0];
    assert.match(missionTarget(story).label, label);
  }
});
test('dispatch follows classification, verification and loading states', () => {
  const story = fixture(5, 2);
  story.s.pkg = { kind: 'paquete', state: 'carried', data: {} };
  story.s.order = { dest: 'Norte' }; story.ctx.player.carry = story.s.pkg;
  assert.match(missionTarget(story).label, /BAHÍA 1/);
  story.s.classified = true;
  assert.match(missionTarget(story).label, /Verificar/);
  story.s.verified = true;
  assert.match(missionTarget(story).label, /Camión/);
});
test('delivery points to the truck before driving and then to the customer', () => {
  const story = fixture(6, 1);
  assert.match(missionTarget(story).label, /Camión/);
  story.ctx.player.inVehicle = true;
  assert.equal(missionTarget(story).z, YARD.destination.z);
});
test('packing pickup and full-day closure guide the active action', () => {
  const story = fixture(4, 2);
  story.s.pkg = { pos: { x: -34, z: -25 } };
  assert.match(missionTarget(story).label, /Recoger paquete/);
  story.index = 7; story.step = 5;
  assert.match(missionTarget(story).label, /TMS/);
});
