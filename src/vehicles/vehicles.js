/* =========================================================================
   VEHÍCULOS CONDUCIBLES — Montacargas y camión de reparto.
   Física arcade, colisiones, horquillas elevables y reglas de seguridad.
   ========================================================================= */
import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/utils.js';
import * as P from '../world/props.js';
import { makeHuman } from '../characters/human.js';

let vehicleSeq = 0;

export class Vehicle {
  constructor(ctx, cfg) {
    this.ctx = ctx;
    this.id = cfg.id || 'veh' + (++vehicleSeq);
    this.name = cfg.name || 'Vehículo';
    this.type = cfg.type || 'generic';
    this.model = cfg.model;
    this.group = this.model.group;
    this.group.userData.vehicle = this;
    this.pos = new THREE.Vector3(cfg.x || 0, 0, cfg.z || 0);
    this.yaw = cfg.yaw ?? 0;
    this.speed = 0;
    this.maxSpeed = cfg.maxSpeed ?? 6;
    this.maxReverse = cfg.maxReverse ?? 3;
    this.accel = cfg.accel ?? 3.2;
    this.brakePower = cfg.brake ?? 5;
    this.turnRate = cfg.turnRate ?? 1.5;
    this.hx = cfg.hx ?? 0.8;
    this.hz = cfg.hz ?? 1.2;
    this.wheelRadius = cfg.wheelRadius ?? 0.5;
    this.camHeight = cfg.camHeight ?? 2.2;
    this.driver = null;
    this.wheelSpin = 0;
    this.hitCooldown = 0;
    this.reverseBeep = 0;
    this.safetyTimer = 0;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  camTarget() { return { x: 0, y: this.camHeight, z: 0 }; }

  /** Conducción estándar. Los vehículos con lógica especial (montacargas) la sobrescriben. */
  driverUpdate(dt, input) {
    this.drive(dt, input);
  }

  enter(player) {
    if (this.driver) return false;
    this.driver = player;
    player.vehicle = this;
    // sienta al personaje del jugador en el vehículo
    player.model.group.parent?.remove(player.model.group);
    this.group.add(player.model.group);
    const s = this.model.group.userData.seatLocal || { x: 0, y: 1.1, z: 0 };
    player.model.group.position.set(s.x, s.y, s.z);
    player.model.group.rotation.set(0, 0, 0);
    player.model.setState('sit');
    player.model.setLocomotion(0);
    this.ctx.audio.engineOn();
    this.ctx.hud.setVehicle(this);
    return true;
  }

  exit() {
    if (!this.driver) return;
    const player = this.driver;
    this.driver = null;
    player.model.group.parent?.remove(player.model.group);
    this.ctx.scene.add(player.model.group);
    player.vehicle = null;
    const off = this.model.group.userData.exitLocal || { x: 1.6, z: -0.6 };
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    let px = this.pos.x + off.x * cos + off.z * sin;
    let pz = this.pos.z - off.x * sin + off.z * cos;
    if (!this.ctx.colliders.isFree(px, pz, 0.4)) {
      px = this.pos.x - off.x * cos - off.z * sin;
      pz = this.pos.z + off.x * sin - off.z * cos;
    }
    player.setPos(px, pz);
    player.model.setState('idle');
    this.ctx.audio.engineOff();
    this.ctx.hud.setVehicle(null);
  }

  /** Física de conducción + colisiones */
  drive(dt, input) {
    const throttle = (input.fwd ? 1 : 0) - (input.back ? 1 : 0);
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    let target = 0;
    if (throttle > 0) target = this.maxSpeed;
    else if (throttle < 0) target = -this.maxReverse;
    if (input.brake) target = 0;
    const lambda = target === 0 ? 2.6 : 1.4;
    this.speed = damp(this.speed, target, lambda, dt);
    if (Math.abs(this.speed) < 0.02) this.speed = 0;

    // Giro proporcional a la velocidad (no gira parado)
    const grip = clamp(Math.abs(this.speed) / (this.maxSpeed * 0.35), 0, 1);
    const dir = this.speed >= 0 ? 1 : -1;
    this.yaw += steer * this.turnRate * grip * dir * dt * (this.speedOnlyForward ? 0 : 1);

    const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt;
    const nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
    this.pos.x = nx; this.pos.z = nz;

    this._collide(dt);

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;

    // ruedas
    this.wheelSpin += (this.speed / this.wheelRadius) * dt;
    for (const w of this.model.wheels || []) w.rotation.x = this.wheelSpin;

    // marcha atrás: aviso acústico
    if (this.speed < -0.4) {
      this.reverseBeep -= dt;
      if (this.reverseBeep <= 0) { this.reverseBeep = 1.1; this.ctx.audio.beep(); }
    }
    // motor
    this.ctx.audio.engineRev(clamp(Math.abs(this.speed) / this.maxSpeed, 0, 1), !!this.driver);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
  }

  _collide(dt) {
    const C = this.ctx.colliders;
    const offs = [-this.hz * 0.75, 0, this.hz * 0.75];
    let pushX = 0, pushZ = 0, hits = 0;
    for (const o of offs) {
      const px = this.pos.x + Math.sin(this.yaw) * o;
      const pz = this.pos.z + Math.cos(this.yaw) * o;
      const p = new THREE.Vector3(px, 0, pz);
      const before = { x: p.x, z: p.z };
      if (C.resolveCircle(p, this.hx, { yBottom: 0.1, yTop: 1.6 })) {
        pushX += p.x - before.x;
        pushZ += p.z - before.z;
        hits++;
      }
    }
    if (hits) {
      this.pos.x += pushX / hits;
      this.pos.z += pushZ / hits;
      const before = Math.abs(this.speed);
      this.speed *= -0.15;
      if (before > 1.2 && this.hitCooldown <= 0 && this.driver) {
        this.hitCooldown = 1.2;
        this.ctx.audio.thud();
        this.ctx.story?.onVehicleImpact?.(this, before);
      }
    }
    // Aviso por personal en la trayectoria (solo si conduce el jugador)
    if (this.driver) {
      for (const n of this.ctx.world.npcs) {
        const dx = n.pos.x - this.pos.x, dz = n.pos.z - this.pos.z;
        if (Math.hypot(dx, dz) < 2.2 && Math.abs(this.speed) > 1.5) {
          const local = this.toLocal(n.pos.x, n.pos.z);
          if (local.z > 0 && local.z < 4 && Math.abs(local.x) < 1.6) {
            this.ctx.story?.onNearMiss?.(this);
          }
        }
      }
    }
  }

  toLocal(x, z) {
    const cos = Math.cos(-this.yaw), sin = Math.sin(-this.yaw);
    const dx = x - this.pos.x, dz = z - this.pos.z;
    return { x: dx * cos + dz * sin, z: -dx * sin + dz * cos };
  }

  toWorld(lx, lz) {
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    return { x: this.pos.x + lx * cos + lz * sin, z: this.pos.z - lx * sin + lz * cos };
  }
}

/* ========================================================================= */
export class Forklift extends Vehicle {
  constructor(ctx, cfg) {
    const model = P.makeForklift({ color: cfg.color ?? 0xf2c500 });
    super(ctx, {
      ...cfg, model, type: 'forklift', name: 'Montacargas',
      maxSpeed: cfg.maxSpeed ?? 4.6, maxReverse: 2.4, accel: 3, brake: 5,
      turnRate: 1.6, hx: 0.85, hz: 1.35, wheelRadius: 0.32, camHeight: 2.6
    });
    this.forkHeight = 0.16;
    this.maxFork = 2.3;
    this.load = null;         // { item, mesh }
    this.safetyWarn = 0;
    this.violations = 0;
    this.group.userData.seatLocal = { x: 0, y: 0.92, z: -0.15 };
    this.group.userData.exitLocal = { x: 1.7, z: -0.5 };
    this.carriage = model.carriage;
  }

  updateVisuals() {
    this.carriage.position.y = 0.16 + this.forkHeight;
  }

  /** ¿Las horquillas están bajo un palet? */
  checkPickable() {
    if (this.load) return null;
    for (const item of this.ctx.worldItems) {
      if (item.kind !== 'pallet' || item.state !== 'world') continue;
      const l = this.toLocal(item.pos.x, item.pos.z);
      const alignedFork = Math.abs(l.x) < 0.55 && l.z > 0.85 && l.z < 2.35;
      const lowFork = this.forkHeight < 0.34;
      if (alignedFork) return { item, ready: lowFork, local: l };
    }
    return null;
  }

  pickPallet(item) {
    if (this.load) return false;
    this.load = { item };
    item.state = 'carried';
    item.mesh.parent?.remove(item.mesh);
    this.carriage.add(item.mesh);
    item.mesh.position.set(0, -0.14, 0.75);
    item.mesh.rotation.set(0, 0, 0);
    this.ctx.audio.thud();
    this.ctx.hud.toast('Montacargas', `Carga asegurada: palet sobre horquillas. Elévelo y muévalo.`, 'info');
    return true;
  }

  dropPallet() {
    if (!this.load) return false;
    if (this.forkHeight > 0.4) {
      this.ctx.hud.toast('Seguridad', 'Baje la carga al suelo antes de soltarla.', 'warn');
      return false;
    }
    if (Math.abs(this.speed) > 0.25) {
      this.ctx.hud.toast('Seguridad', 'Detenga el montacargas para dejar la carga.', 'warn');
      return false;
    }
    const item = this.load.item;
    const w = this.toWorld(0, 1.05);
    this.carriage.remove(item.mesh);
    this.ctx.scene.add(item.mesh);
    item.mesh.position.set(w.x, 0, w.z);
    item.mesh.rotation.set(0, this.yaw, 0);
    item.pos.set(w.x, 0, w.z);
    item.state = 'world';
    this.load = null;
    this.ctx.audio.thud();
    return true;
  }

  driverUpdate(dt, input) {
    // horquillas
    if (input.forkUp) this.forkHeight = clamp(this.forkHeight + 1.1 * dt, 0, this.maxFork);
    if (input.forkDown) this.forkHeight = clamp(this.forkHeight - 1.1 * dt, 0, this.maxFork);

    // seguridad: no circular con la carga alta
    if (this.load && this.forkHeight > 0.75 && Math.abs(this.speed) > 0.4) {
      this.safetyWarn += dt;
      if (this.safetyWarn > 2.2) {
        this.safetyWarn = 0;
        this.violations++;
        this.ctx.story?.onSafetyViolation?.(this);
      }
    } else {
      this.safetyWarn = Math.max(0, this.safetyWarn - dt * 0.6);
    }

    const speedFactor = this.load && this.forkHeight > 0.75 ? 0.5 : 1;
    const max = this.maxSpeed * speedFactor;
    const keepMax = this.maxSpeed;
    this.maxSpeed = max;
    this.drive(dt, input);
    this.maxSpeed = keepMax;
    this.updateVisuals();

    // recoger palet
    const pick = this.checkPickable();
    this.pickCandidate = pick;
  }

  camTarget() { return { x: 0, y: this.camHeight, z: 0 }; }

  hudData() {
    return {
      speed: Math.abs(this.speed) * 3.6,
      fork: this.forkHeight,
      load: this.load ? 'Palet asegurado' : (this.pickCandidate ? (this.pickCandidate.ready ? 'Listo para recoger' : 'Horquillas altas') : 'Sin carga'),
      safe: !(this.load && this.forkHeight > 0.75 && Math.abs(this.speed) > 0.4),
      warn: this.pickCandidate && !this.pickCandidate.ready
    };
  }
}

/* ========================================================================= */
export class Truck extends Vehicle {
  constructor(ctx, cfg) {
    const model = P.makeTruck({ color: cfg.color ?? 0xd97706, plate: cfg.plate ?? 'A7C-441' });
    super(ctx, {
      ...cfg, model, type: 'truck', name: 'Camión de reparto',
      maxSpeed: cfg.maxSpeed ?? 11.5, maxReverse: 4, accel: 3, brake: 6,
      turnRate: 1.05, hx: 1.35, hz: 4.6, wheelRadius: 0.62, camHeight: 3.4
    });
    this.cargo = [];
    this.group.userData.seatLocal = { x: -0.6, y: 1.15, z: 3.4 };
    this.group.userData.exitLocal = { x: 2.0, z: 3.5 };
  }

  loadPackage(mesh, data = {}) {
    mesh.parent?.remove(mesh);
    this.group.add(mesh);
    const idx = this.cargo.length;
    mesh.position.set(idx % 2 ? 0.6 : -0.6, 1.15 + Math.floor(idx / 2) * 0.5, -1.4 - (idx % 3) * 1.1);
    mesh.rotation.set(0, idx * 0.3, 0);
    this.cargo.push({ mesh, ...data });
    this.ctx.audio.thud();
    return true;
  }

  hudData() {
    return null;
  }
}

/* =========================================================================
   Montacargas con conductor NPC (recorre el almacén con carga)
   ========================================================================= */
export class NPCForklift extends Forklift {
  constructor(ctx, cfg) {
    super(ctx, { ...cfg, color: 0x2f7d5b });
    this.auto = true;
    this.route = cfg.route || [];
    this.routeIndex = 0;
    this.pauseT = 0;
    this.hasPallet = false;
    this.script = null;
    this.scriptStep = null;
    this.scriptTarget = null;
    this.scriptDone = null;
    const driver = makeHuman({ helmet: true, vest: 0, uniform: 3, skin: 1, nameTag: null });
    driver.setState('sit');
    driver.group.position.set(0, 0.92, -0.15);
    driver.group.scale.setScalar(0.95);
    this.group.add(driver.group);
    this.driverModel = driver;
    if (cfg.pallet) {
      const pl = P.makePalletLoad('AGU-001', 2);
      this.carriage.add(pl.group);
      pl.group.position.set(0, 0.0, 0.75);
      this.forkHeight = 0.5;
      this.updateVisuals();
      this.carryVisual = pl.group;
    }
  }

  /** Ejecuta un guion de tareas asistidas: [{goto:{x,z}, pick:item}, {goto:{x,z}}, {goto:{x,z}, drop:true}] */
  runScript(steps, onDone = null) {
    this.script = (steps || []).slice();
    this.scriptDone = onDone;
    this._scriptNext();
  }

  _scriptNext() {
    this.scriptStep = this.script?.[0] || null;
    if (!this.scriptStep) {
      this.script = null;
      this.scriptTarget = null;
      const cb = this.scriptDone;
      this.scriptDone = null;
      const px = this.pos.x, pz = this.pos.z;
      this.route = [{ x: px, z: pz }, ...this.route.filter((p) => Math.hypot(p.x - px, p.z - pz) > 4)];
      this.routeIndex = 0;
      cb?.();
      return;
    }
    this.scriptTarget = this.scriptStep.goto
      ? { x: this.scriptStep.goto.x, z: this.scriptStep.goto.z }
      : { x: this.pos.x, z: this.pos.z };
  }

  update(dt) {
    if (this.script && this.scriptStep) { this._updateScript(dt); return; }
    // IA de ruta simple
    if (this.pauseT > 0) {
      this.pauseT -= dt;
      this.speed = damp(this.speed, 0, 3, dt);
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.yaw;
      return;
    }
    const target = this.route[this.routeIndex % this.route.length];
    if (!target) return;
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.0) {
      this.routeIndex = (this.routeIndex + 1) % this.route.length;
      this.pauseT = 1.2 + Math.random() * 1.5;
      return;
    }
    const want = Math.atan2(dx, dz);
    this.yaw = dampAngle(this.yaw, want, 1.8, dt);
    this.speed = damp(this.speed, 2.4, 1.2, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt;
    this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    this._collide(dt);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.wheelSpin += (this.speed / this.wheelRadius) * dt;
    for (const w of this.model.wheels || []) w.rotation.x = this.wheelSpin;
    // sube y baja la carga al llegar
    this.forkHeight = damp(this.forkHeight, this.pauseT > 0 ? 1.6 : 0.4, 1.5, dt);
    this.updateVisuals();
    this.driverModel.update(dt);
    this.ctx.audio.engineRev(clamp(this.speed / this.maxSpeed, 0, 1), false);
  }

  _updateScript(dt) {
    const step = this.scriptStep;
    const t = this.scriptTarget || { x: this.pos.x, z: this.pos.z };
    const dx = t.x - this.pos.x, dz = t.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.7) {
      const want = Math.atan2(dx, dz);
      this.yaw = dampAngle(this.yaw, want, 2.4, dt);
      this.speed = damp(this.speed, 2.6, 1.5, dt);
      this.pos.x += Math.sin(this.yaw) * this.speed * dt;
      this.pos.z += Math.cos(this.yaw) * this.speed * dt;
      this._collide(dt);
      this.forkHeight = damp(this.forkHeight, this.load ? 0.5 : 0.16, 1.8, dt);
    } else {
      this.speed = damp(this.speed, 0, 3.5, dt);
      if (step.pick && !this.load) {
        this.forkHeight = damp(this.forkHeight, 0.16, 3, dt);
        if (this.forkHeight < 0.22 && Math.abs(this.speed) < 0.4) {
          this.pickPallet(step.pick);
          this.script.shift();
          this._scriptNext();
        }
      } else if (step.drop && this.load) {
        if (this.forkHeight > 0.32) this.forkHeight = damp(this.forkHeight, 0.16, 2.6, dt);
        else if (Math.abs(this.speed) < 0.25) {
          this.dropPallet();
          this.script.shift();
          this._scriptNext();
        }
      } else {
        this.script.shift();
        this._scriptNext();
      }
    }
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.wheelSpin += (this.speed / this.wheelRadius) * dt;
    for (const w of this.model.wheels || []) w.rotation.x = this.wheelSpin;
    this.updateVisuals();
    this.driverModel.update(dt);
    this.ctx.audio.engineRev(clamp(this.speed / this.maxSpeed, 0, 1), false);
  }
}
