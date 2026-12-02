/* =========================================================================
   IA DE PERSONAL DEL CENTRO DE DISTRIBUCIÓN
   Cada NPC es un trabajador humano con cola de tareas: rutas, trabajo en
   estación, transporte de cajas, escaneo y reacciones a eventos del jugador.
   ========================================================================= */
import * as THREE from 'three';
import { Human } from './human.js';
import { clamp, dampAngle } from '../core/utils.js';
import { cardboardTex } from '../core/textures.js';

const boxMat = new THREE.MeshStandardMaterial({ map: cardboardTex(), roughness: 0.85 });
const boxGeo = new THREE.BoxGeometry(0.42, 0.3, 0.32);

export class NPC extends Human {
  constructor(cfg) {
    super(cfg);
    this.isNPC = true;
    this.role = cfg.role || 'operario';
    this.puesto = cfg.puesto || cfg.role || 'Operario';
    this.pos = new THREE.Vector3(cfg.start.x, 0, cfg.start.z);
    this.yaw = cfg.yaw ?? 0;
    this.speed = cfg.speed ?? 1.32;
    this.runSpeed = cfg.runSpeed ?? 2.5;
    this.queue = [];
    this.loop = false;
    this.task = null;
    this.timer = 0;
    this.carrying = null;
    this.scripted = null;    // cola temporal (reacciones)
    this.savedQueue = null;
    this.reactCooldown = 0;
    this.setTransform(this.pos.x, this.pos.z, this.yaw);
  }

  setQueue(q, loop = false) {
    this.queue = (q || []).slice();
    this.loop = loop;
    this.task = null;
    this._nextTask();
  }

  /** Interrumpe temporalmente la rutina y luego la retoma */
  runScript(q, onDone = null) {
    this.savedQueue = this.queue.slice();
    this.savedLoop = this.loop;
    this.onScriptDone = onDone;
    this.queue = q.slice();
    this.loop = false;
    this.task = null;
    this._nextTask();
  }

  _nextTask() {
    if (this.task) return;
    if (this.queue.length === 0) {
      if (this.loop && this.savedQueue && this.savedQueue.length) {
        this.queue = this.savedQueue.slice();
        this.savedQueue = null;
        this.onScriptDone?.();
        this.onScriptDone = null;
        return this._nextTask();
      }
      if (this.savedQueue) {
        this.queue = this.savedQueue.slice();
        this.loop = this.savedLoop;
        this.savedQueue = null;
        const cb = this.onScriptDone; this.onScriptDone = null;
        cb?.();
        return this._nextTask();
      }
      this.setState('idle');
      return;
    }
    const t = this.queue.shift();
    this.task = t;
    this.timer = 0;
    if (t.type === 'call') { t.fn?.(this); this.task = null; return this._nextTask(); }
    if (t.type === 'goto') { this.targetX = t.x; this.targetZ = t.z; }
    if (t.type === 'carryBox') {
      this.carryPhase = 'take';
      this.targetX = t.take.x; this.targetZ = t.take.z;
    }
    if (t.type === 'face') {
      this.targetYaw = t.yaw ?? Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
    }
    if (t.type === 'animate') this.setState(t.state);
  }

  _finishTask(ctx) {
    const t = this.task;
    this.task = null;
    t?.after?.(this, ctx);
    this._nextTask();
  }

  update(dt, ctx) {
    this.t += dt;
    this.reactCooldown = Math.max(0, this.reactCooldown - dt);
    const t = this.task;
    let moving = false;
    let speedNorm = 0;

    if (t) {
      switch (t.type) {
        case 'goto':
        case 'carryBox': {
          const spd = t.speed ?? (this.carrying ? this.speed * 0.85 : this.speed);
          const dx = this.targetX - this.pos.x, dz = this.targetZ - this.pos.z;
          const d = Math.hypot(dx, dz);
          const arrive = t.arrive ?? (t.type === 'carryBox' ? 1.0 : 0.3);
          if (d > arrive) {
            // evita empujar al jugador
            const pd = ctx?.player ? Math.hypot(ctx.player.pos.x - this.pos.x, ctx.player.pos.z - this.pos.z) : 99;
            const slow = pd < 1.5 ? 0.15 : 1;
            const step = spd * slow * dt;
            const nx = this.pos.x + (dx / d) * step;
            const nz = this.pos.z + (dz / d) * step;
            this.pos.x = nx; this.pos.z = nz;
            const want = Math.atan2(dx, dz);
            this.yaw = dampAngle(this.yaw, want, 7, dt);
            moving = true;
            speedNorm = (spd / 2.6) * slow;
            if (this.carrying) this.setState('carry'); else this.setState(spd > 1.8 ? 'run' : 'walk');
          } else {
            if (t.type === 'carryBox') {
              if (this.carryPhase === 'take') {
                this.setState('pickup');
                if (this.timer > 0.55) { this._takeBox(t); this.carryPhase = 'walk'; this.targetX = t.drop.x; this.targetZ = t.drop.z; }
              } else {
                this._dropBox(t);
                this._finishTask(ctx);
              }
            } else if (this.task) {
              this._finishTask(ctx);
            }
          }
          break;
        }
        case 'wait': {
          this.setState('idle');
          if (this.timer >= (t.t ?? 1)) this._finishTask(ctx);
          break;
        }
        case 'work': {
          this.setState('work');
          if (t.face) { this.yaw = dampAngle(this.yaw, t.face, 6, dt); }
          if (t.look) this.lookTo2(t.look, dt);
          if (this.timer >= (t.t ?? 4)) this._finishTask(ctx);
          break;
        }
        case 'scan': {
          this.setState('scan');
          if (t.look) this.lookTo2(t.look, dt);
          if (this.timer >= (t.t ?? 2)) this._finishTask(ctx);
          break;
        }
        case 'celebrate': case 'wave': case 'point': case 'talk': case 'sit': case 'idle': {
          this.setState(t.type);
          if (this.timer >= (t.t ?? 2)) this._finishTask(ctx);
          break;
        }
        case 'face': {
          this.yaw = dampAngle(this.yaw, this.targetYaw ?? this.yaw, 5, dt);
          if (Math.abs(diff(this.yaw, this.targetYaw ?? this.yaw)) < 0.06 || this.timer > 1.4) {
            this.yaw = this.targetYaw ?? this.yaw;
            this._finishTask(ctx);
          }
          break;
        }
        case 'dropBox': {
          if (this.timer >= 0.4) this._finishTask(ctx);
          break;
        }
        default: this._finishTask(ctx);
      }
      this.timer += dt;
    }

    // resolución suave contra obstáculos estáticos
    if (ctx?.colliders) ctx.colliders.resolveCircle(this.pos, 0.34);
    this.setTransform(this.pos.x, this.pos.z, this.yaw);
    this.setLocomotion(moving ? speedNorm : 0);
    super.update(dt);
  }

  lookTo2(p, dt) {
    const want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.yaw = dampAngle(this.yaw, want, 4, dt);
  }

  _takeBox(t) {
    const mesh = new THREE.Mesh(boxGeo, boxMat);
    mesh.castShadow = true;
    this.hold.add(mesh);
    mesh.position.set(0, -0.02, 0);
    this.carrying = { mesh, sku: t.sku || null, marker: t.marker };
  }

  _dropBox() {
    if (!this.carrying) return;
    this.hold.remove(this.carrying.mesh);
    this.carrying = null;
  }

  lookAtPoint(p, dt, lambda = 5) {
    const want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.yaw = dampAngle(this.yaw, want, lambda, dt);
  }
}

function diff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* =========================================================================
   Rutinas ambientales por puesto de trabajo
   ========================================================================= */
export function routineFor(npc) {
  switch (npc.role) {
    case 'recepcion':
      return {
        queue: [
          { type: 'goto', x: npc.home.x - 6, z: npc.home.z - 2 },
          { type: 'work', t: 4, face: npc.home.yaw ?? 0, look: { x: npc.home.x, z: npc.home.z } },
          { type: 'goto', x: npc.home.x + 4, z: npc.home.z + 3 },
          { type: 'scan', t: 3, look: { x: npc.home.x, z: npc.home.z } },
          { type: 'goto', x: npc.home.x, z: npc.home.z },
          { type: 'wait', t: 3 }
        ], loop: true
      };
    case 'almacen':
      return {
        queue: [
          { type: 'carryBox', take: { x: npc.home.x - 3, z: npc.home.z + 4 }, drop: { x: npc.home.x + 5, z: npc.home.z - 6 }, speed: 1.25 },
          { type: 'goto', x: npc.home.x - 4, z: npc.home.z },
          { type: 'work', t: 4 },
          { type: 'goto', x: npc.home.x, z: npc.home.z + 2 },
          { type: 'wait', t: 2.5 }
        ], loop: true
      };
    case 'picking':
      return {
        queue: [
          { type: 'goto', x: npc.home.x, z: npc.home.z + 8, speed: 1.5 },
          { type: 'scan', t: 2.5, look: { x: npc.home.x, z: npc.home.z } },
          { type: 'goto', x: npc.home.x, z: npc.home.z - 8, speed: 1.5 },
          { type: 'scan', t: 2.5, look: { x: npc.home.x, z: npc.home.z } },
          { type: 'goto', x: npc.home.x, z: npc.home.z },
          { type: 'wait', t: 2 }
        ], loop: true
      };
    case 'packing':
      return {
        queue: [
          { type: 'work', t: 5, face: npc.home.yaw ?? 0 },
          { type: 'goto', x: npc.home.x + 2.2, z: npc.home.z + 3 },
          { type: 'work', t: 4, face: (npc.home.yaw ?? 0) + 0.6 },
          { type: 'wait', t: 2 },
          { type: 'talk', t: 2.5 }
        ], loop: true
      };
    case 'supervisor':
      return {
        queue: [
          { type: 'goto', x: -20, z: 16, speed: 1.5 },
          { type: 'talk', t: 3 },
          { type: 'goto', x: 7, z: 4, speed: 1.5 },
          { type: 'scan', t: 3, look: { x: 7, z: -4 } },
          { type: 'goto', x: 20, z: -8, speed: 1.5 },
          { type: 'talk', t: 2.5 },
          { type: 'goto', x: -26, z: -8, speed: 1.6 },
          { type: 'talk', t: 3 },
          { type: 'goto', x: 38, z: 22, speed: 1.5 },
          { type: 'sit', t: 5 }
        ], loop: true
      };
    case 'conductor':
      return {
        queue: [
          { type: 'goto', x: npc.home.x + 3, z: npc.home.z + 2 },
          { type: 'work', t: 3, face: npc.home.yaw ?? 0 },
          { type: 'goto', x: npc.home.x - 3, z: npc.home.z + 6 },
          { type: 'talk', t: 2.5 },
          { type: 'goto', x: npc.home.x, z: npc.home.z },
          { type: 'wait', t: 3 }
        ], loop: true
      };
    case 'despacho':
      return {
        queue: [
          { type: 'goto', x: npc.home.x, z: npc.home.z + 4 },
          { type: 'scan', t: 2.5, look: npc.home },
          { type: 'goto', x: npc.home.x + 5, z: npc.home.z },
          { type: 'work', t: 4 },
          { type: 'wait', t: 2 }
        ], loop: true
      };
    case 'clasificacion':
      return {
        queue: [
          { type: 'work', t: 5, face: npc.home.yaw ?? 0, look: { x: 20, z: -12 } },
          { type: 'goto', x: 20, z: -6 },
          { type: 'work', t: 4 },
          { type: 'wait', t: 2 }
        ], loop: true
      };
    default:
      return { queue: [{ type: 'wait', t: 4 }], loop: true };
  }
}
