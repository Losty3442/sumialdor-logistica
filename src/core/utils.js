/* Utilidades matemáticas y helpers generales */
import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const DEG = Math.PI / 180;
export const rndRange = (a, b) => a + Math.random() * (b - a);
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtMoney(v) {
  return 'S/ ' + (Math.round(v * 100) / 100).toFixed(2);
}

export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function turnToward(cur, target, maxStep) {
  const d = angleDelta(cur, target);
  if (Math.abs(d) <= maxStep) return target;
  return cur + Math.sign(d) * maxStep;
}

/** Difumina un valor angular (para giros suaves) */
export function dampAngle(cur, target, lambda, dt) {
  const d = angleDelta(cur, target);
  return cur + d * (1 - Math.exp(-lambda * dt));
}

export class EventBus {
  constructor() { this.map = new Map(); }
  on(evt, cb) {
    if (!this.map.has(evt)) this.map.set(evt, []);
    this.map.get(evt).push(cb);
    return () => this.off(evt, cb);
  }
  off(evt, cb) {
    const a = this.map.get(evt);
    if (!a) return;
    const i = a.indexOf(cb);
    if (i >= 0) a.splice(i, 1);
  }
  emit(evt, payload) {
    const a = this.map.get(evt);
    if (!a) return;
    for (const cb of a.slice()) {
      try { cb(payload); } catch (e) { console.error('[evento ' + evt + ']', e); }
    }
  }
}

export function disposeSubtree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose?.();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose?.());
    }
  });
}

export function formatLoc(loc) {
  return `${loc.row}-${String(loc.bay).padStart(2, '0')}-N${loc.level}`;
}
