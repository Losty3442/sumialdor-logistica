/* =========================================================================
   JUGADOR — personaje humano en tercera persona con colisiones, cámara
   orbital, recogida/transporte de cargas e interacción con estaciones.
   ========================================================================= */
import * as THREE from 'three';
import { makeHuman } from '../characters/human.js';
import { clamp, dampAngle, v3 } from '../core/utils.js';

export class Player {
  constructor(ctx, start) {
    this.ctx = ctx;
    this.model = makeHuman({
      nameTag: 'Tú · Operario',
      tagColor: '#ffb020',
      skin: 2, uniform: 0, vest: 0,
      helmet: true, helmetColor: 0xffffff
    });
    this.model.group.name = 'jugador';
    ctx.scene.add(this.model.group);

    this.pos = new THREE.Vector3(start.x, 0, start.z);
    this.yaw = start.yaw ?? 0;
    this.camYaw = this.yaw;
    this.camPitch = 0.34;
    this.camDist = 4.5;
    this.camDistTarget = 4.5;
    this.radius = 0.34;
    this.speedWalk = 2.7;
    this.speedRun = 5.3;
    this.vel = new THREE.Vector3();
    this.carry = null;
    this.vehicle = null;
    this.busy = false;
    this.busyT = 0;
    this.interactLock = 0;
    this.camera = ctx.camera;
    this.camPos = new THREE.Vector3();
    this.camPivot = null;
    this.mouseYaw = 0;
    this.mousePitch = 0;
    this.curSpeed = 0;
    this.model.setTransform(this.pos.x, this.pos.z, this.yaw);
  }

  get carrying() { return !!this.carry; }
  get inVehicle() { return !!this.vehicle; }

  lookWithMouse(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.mouseYaw -= dx * 0.0023;
    this.mousePitch += dy * 0.0019;
  }

  clearMouseLook() {
    this.mouseYaw = this.mousePitch = 0;
  }

  /* --------------------------------- update --------------------------------- */
  update(dt, input) {
    // Integrate event deltas once per frame with a short, frame-rate independent filter.
    const mouseBlend = 1 - Math.exp(-45 * dt);
    this.camYaw += this.mouseYaw * mouseBlend;
    this.camPitch = clamp(this.camPitch + this.mousePitch * mouseBlend, -0.2, 1.1);
    this.mouseYaw *= 1 - mouseBlend;
    this.mousePitch *= 1 - mouseBlend;
    if (this.camPitch === -0.2 || this.camPitch === 1.1) this.mousePitch = 0;
    // cámara con las flechas del teclado (funciona a pie y conduciendo)
    const camTurn = 2.0, camPitchSpd = 1.3;
    if (input.camLeft) this.camYaw += camTurn * dt;
    if (input.camRight) this.camYaw -= camTurn * dt;
    if (input.camUp) this.camPitch = clamp(this.camPitch - camPitchSpd * dt, -0.2, 1.1);
    if (input.camDown) this.camPitch = clamp(this.camPitch + camPitchSpd * dt, -0.2, 1.1);
    if (this.vehicle) {
      this.model.group.visible = false;
      this.vehicle.driverUpdate(dt, input);
      this.updateCamera(dt, this.vehicle.group.position, this.vehicle.camTarget());
      return;
    }
    this.model.group.visible = true;

    // Bloqueo breve durante animaciones (recoger/dejar)
    if (this.busy) {
      this.busyT -= dt;
      if (this.busyT <= 0) this.busy = false;
    }

    let mx = 0, mz = 0;
    if (!this.busy) {
      const fwd = input.fwd ? 1 : 0, back = input.back ? 1 : 0;
      const lf = input.left ? 1 : 0, rt = input.right ? 1 : 0;
      const f = fwd - back, s = rt - lf;
      const dirX = Math.sin(this.camYaw), dirZ = Math.cos(this.camYaw);
      const rX = -Math.cos(this.camYaw), rZ = Math.sin(this.camYaw);
      mx = dirX * f + rX * s;
      mz = dirZ * f + rZ * s;
      const len = Math.hypot(mx, mz);
      if (len > 1) { mx /= len; mz /= len; }
    }
    const mag = Math.hypot(mx, mz);
    const running = input.sprint && mag > 0.1;
    const targetSpeed = mag > 0.05 ? (running ? this.speedRun : this.speedWalk) : 0;
    this.curSpeed = targetSpeed;

    if (mag > 0.05) {
      const step = targetSpeed * dt;
      this.pos.x += mx * step;
      this.pos.z += mz * step;
      const want = Math.atan2(mx, mz);
      this.yaw = dampAngle(this.yaw, want, 12, dt);
    }

    // Colisiones: estáticas + NPCs + vehículos
    const C = this.ctx.colliders;
    C.resolveCircle(this.pos, this.radius);
    for (const n of this.ctx.world.npcs) {
      const dx = this.pos.x - n.pos.x, dz = this.pos.z - n.pos.z;
      const d = Math.hypot(dx, dz);
      const rr = this.radius + 0.34;
      if (d < rr && d > 0.001) {
        this.pos.x = n.pos.x + (dx / d) * rr;
        this.pos.z = n.pos.z + (dz / d) * rr;
      }
    }
    for (const veh of Object.values(this.ctx.vehicles)) {
      if (veh.driver) continue;
      C.resolveOBB(this.pos, this.radius, { x: veh.pos.x, z: veh.pos.z, yaw: veh.yaw, hx: veh.hx, hz: veh.hz });
    }

    // Modelo
    this.model.setTransform(this.pos.x, this.pos.z, this.yaw);
    this.model.setLocomotion(mag > 0.05 ? (running ? 1.15 : 0.52) : 0);
    if (this.carry) this.model.setState('carry');
    else if (mag > 0.05) this.model.setState(running ? 'run' : 'walk');
    else this.model.setState('idle');
    this.model.update(dt);

    this.updateCamera(dt, this.model.group.position, { x: 0, y: 1.45, z: 0 });
  }

  updateCamera(dt, targetPos, offset) {
    const target = new THREE.Vector3(targetPos.x + (offset.x || 0),
      (targetPos.y || 0) + (offset.y ?? 1.45), targetPos.z + (offset.z || 0));
    if (!this.camPivot) this.camPivot = target.clone();
    else this.camPivot.copy(target);
    const { x: tx, y: ty, z: tz } = this.camPivot;
    const dist = this.vehicle ? 8.5 : this.camDistTarget;
    const cosP = Math.cos(this.camPitch), sinP = Math.sin(this.camPitch);
    const cx = tx - Math.sin(this.camYaw) * dist * cosP;
    const cz = tz - Math.cos(this.camYaw) * dist * cosP;
    const cy = ty + dist * sinP + 0.25;
    const want = new THREE.Vector3(cx, cy, cz);
    // Evita atravesar paredes
    const free = this.ctx.colliders.freeDistance(new THREE.Vector3(tx, ty, tz), want, 0.32);
    const dWant = want.distanceTo(new THREE.Vector3(tx, ty, tz));
    const safeDistance = Math.max(0, Math.min(dWant, free - (free < dWant ? 0.15 : 0)));
    // Retract immediately for safety, return gradually when an obstacle clears.
    this.camDistance = this.camDistance == null ? safeDistance : Math.min(safeDistance,
      this.camDistance + (safeDistance - this.camDistance) * (1 - Math.exp(-8 * dt)));
    want.lerpVectors(this.camPivot, want, this.camDistance / dWant);
    // Follow the pivot smoothly, but keep rotation on its orbit instead of cutting chords.
    this.camPos.copy(want);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(tx, ty + 0.1, tz);
    // At tight corners the camera can approach the body: do not render from
    // inside the helmet or enlarge the name label across the whole screen.
    if (!this.vehicle) this.model.group.visible = this.camDistance >= 1.1;
  }

  lookDir() {
    return { x: Math.sin(this.camYaw), z: Math.cos(this.camYaw) };
  }

  /* ------------------------------ interacción ------------------------------ */
  get headPos() { return v3(this.pos.x, 1.5, this.pos.z); }

  nearestInteraction() {
    const dir = this.lookDir();
    return this.ctx.interactions.nearest(v3(this.pos.x, 0.9, this.pos.z), dir, 3.4);
  }

  useInteraction() {
    const it = this.nearestInteraction();
    if (!it) return false;
    it.action(this.ctx);
    return true;
  }

  /* ------------------------------ cargas ------------------------------ */
  nearestCarryable(maxDist = 2.4) {
    let best = null, bd = maxDist;
    for (const item of this.ctx.worldItems) {
      if (item.state !== 'world') continue;
      const d = Math.hypot(item.pos.x - this.pos.x, item.pos.z - this.pos.z);
      if (d < bd) { bd = d; best = item; }
    }
    return best;
  }

  pickUp(item) {
    if (!item || this.carry) return false;
    this.carry = item;
    item.state = 'carried';
    item.mesh.parent?.remove(item.mesh);
    this.model.hold.add(item.mesh);
    item.mesh.position.set(0, -0.16, 0.02);
    item.mesh.rotation.set(0, 0, 0);
    this.model.setState('carry');
    this.busy = true; this.busyT = 0.35;
    this.ctx.audio.thud();
    return true;
  }

  /** Suelta la carga. place: {x,z,y,rot} */
  dropCarryAt(place) {
    const item = this.carry;
    if (!item) return null;
    this.model.hold.remove(item.mesh);
    this.ctx.scene.add(item.mesh);
    item.mesh.position.set(place.x, place.y ?? 0, place.z);
    item.mesh.rotation.set(0, place.rot ?? this.yaw, 0);
    item.pos.set(place.x, place.y ?? 0, place.z);
    item.state = 'world';
    this.carry = null;
    this.busy = true; this.busyT = 0.35;
    this.ctx.audio.thud();
    return item;
  }

  dropInFront(extra = 0.9) {
    const d = this.lookDir();
    return this.dropCarryAt({ x: this.pos.x + d.x * extra, z: this.pos.z + d.z * extra, rot: this.yaw });
  }

  setPos(x, z) {
    this.pos.set(x, 0, z);
    this.model.setTransform(x, z, this.yaw);
    this.updateCamera(0.016, this.model.group.position, { x: 0, y: 1.45, z: 0 });
  }
}
