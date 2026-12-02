import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CollisionWorld } from '../src/core/collision.js';
import { Player } from '../src/player/player.js';

test('camera ray can leave an overlapping rack and still detects the next wall', () => {
  const world = new CollisionWorld();
  world.addBox(0, 0, 1, 1);
  const from = { x: 0, y: 1.5, z: 0 }, to = { x: 0, y: 1.5, z: 10 };
  assert.equal(world.freeDistance(from, to, 0.3), 10);
  world.addBox(0, 5, 10, 1);
  assert.ok(Math.abs(world.freeDistance(from, to, 0.3) - 4.2) < 1e-9);
});

test('camera remains outside the operator when its pivot overlaps a rack', () => {
  const world = new CollisionWorld();
  world.addBox(0, 0, 1, 1);
  const player = Object.assign(Object.create(Player.prototype), {
    camYaw: 0, camPitch: 0.34, camDistTarget: 4.5, camPivot: null,
    camPos: new THREE.Vector3(), camera: new THREE.PerspectiveCamera(),
    ctx: { colliders: world }, model: { group: { visible: true } }
  });
  for (let i = 0; i < 120; i++) {
    player.camYaw = i * Math.PI / 60;
    player.updateCamera(1 / 60, new THREE.Vector3(), { y: 1.45 });
    assert.ok(player.camDistance > 4);
    assert.equal(player.model.group.visible, true);
  }
});

test('operator and name are hidden if a tight corner forces a close camera', () => {
  const player = Object.assign(Object.create(Player.prototype), {
    camYaw: 0, camPitch: 0.34, camDistTarget: 4.5, camPivot: null,
    camPos: new THREE.Vector3(), camera: new THREE.PerspectiveCamera(),
    ctx: { colliders: { freeDistance: () => 0.5 } }, model: { group: { visible: true } }
  });
  player.updateCamera(1 / 60, new THREE.Vector3(), { y: 1.45 });
  assert.equal(player.model.group.visible, false);
  assert.ok(player.camera.position.toArray().every(Number.isFinite));
  player.ctx.colliders.freeDistance = (a, b) => a.distanceTo(b);
  for (let i = 0; i < 120; i++) player.updateCamera(1 / 60, new THREE.Vector3(), { y: 1.45 });
  assert.equal(player.model.group.visible, true);
});
