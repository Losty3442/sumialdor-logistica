/* =========================================================================
   Mundo de colisiones: cajas AABB en planta (XZ) con rango vertical.
   Optimizado con grilla espacial: cientos de colliders sin coste apreciable.
   ========================================================================= */
import { clamp } from './utils.js';

export class CollisionWorld {
  constructor(cellSize = 8) {
    this.cell = cellSize;
    this.boxes = [];
    this.grid = new Map();
    this._dirty = true;
    this._stamp = 0;
  }

  /**
   * Registra un obstáculo.
   * @param {number} cx centro X  @param {number} cz centro Z
   * @param {number} sx tamaño X  @param {number} sz tamaño Z
   */
  addBox(cx, cz, sx, sz, { minY = 0, maxY = 4, tag = '', solid = true } = {}) {
    const b = {
      minX: cx - sx / 2, maxX: cx + sx / 2,
      minZ: cz - sz / 2, maxZ: cz + sz / 2,
      minY, maxY, tag, solid
    };
    this.boxes.push(b);
    this._dirty = true;
    return b;
  }

  /** Registra colliders a partir de un objeto estático ya posicionado en la escena */
  addFromObject(obj, { tag = '', maxY = null, margin = 0 } = {}) {
    obj.updateWorldMatrix(true, true);
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (o.userData.noCollide) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const corners = [
        [bb.min.x, bb.min.y, bb.min.z], [bb.max.x, bb.min.y, bb.min.z],
        [bb.min.x, bb.min.y, bb.max.z], [bb.max.x, bb.min.y, bb.max.z],
        [bb.min.x, bb.max.y, bb.min.z], [bb.max.x, bb.max.y, bb.min.z],
        [bb.min.x, bb.max.y, bb.max.z], [bb.max.x, bb.max.y, bb.max.z]
      ];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxYv = -Infinity;
      for (const [x, y, z] of corners) {
        const v = { x, y, z };
        const wx = o.matrixWorld.elements;
        const px = wx[0] * v.x + wx[4] * v.y + wx[8] * v.z + wx[12];
        const py = wx[1] * v.x + wx[5] * v.y + wx[9] * v.z + wx[13];
        const pz = wx[2] * v.x + wx[6] * v.y + wx[10] * v.z + wx[14];
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxYv = Math.max(maxYv, py);
        minZ = Math.min(minZ, pz); maxZ = Math.max(maxZ, pz);
      }
      this.addBox(
        (minX + maxX) / 2, (minZ + maxZ) / 2,
        (maxX - minX) + margin * 2, (maxZ - minZ) + margin * 2,
        { minY, maxY: maxY ?? maxYv, tag }
      );
    });
  }

  build() {
    this.grid.clear();
    const c = this.cell;
    for (const b of this.boxes) {
      const i0 = Math.floor(b.minX / c), i1 = Math.floor(b.maxX / c);
      const j0 = Math.floor(b.minZ / c), j1 = Math.floor(b.maxZ / c);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const k = i + ',' + j;
          let cell = this.grid.get(k);
          if (!cell) { cell = []; this.grid.set(k, cell); }
          cell.push(b);
        }
      }
    }
    this._dirty = false;
  }

  /** Cajas candidatas cercanas al círculo (x,z,r) */
  query(x, z, r, out = []) {
    if (this._dirty) this.build();
    out.length = 0;
    this._stamp++;
    const c = this.cell;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c);
    const j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const cell = this.grid.get(i + ',' + j);
        if (!cell) continue;
        for (const b of cell) {
          if (b.__q === this._stamp) continue;
          b.__q = this._stamp;
          out.push(b);
        }
      }
    }
    return out;
  }

  _candidates = [];

  /** Empuja un círculo (jugador/personaje) fuera de los obstáculos. Devuelve true si hubo corrección. */
  resolveCircle(pos, radius, { yBottom = 0.05, yTop = 1.75 } = {}) {
    let moved = false;
    for (let pass = 0; pass < 3; pass++) {
      const near = this.query(pos.x, pos.z, radius + 0.5);
      let corrected = false;
      for (const b of near) {
        if (!b.solid) continue;
        if (b.maxY <= yBottom + 0.02 || b.minY >= yTop) continue;
        const nx = clamp(pos.x, b.minX, b.maxX);
        const nz = clamp(pos.z, b.minZ, b.maxZ);
        const dx = pos.x - nx, dz = pos.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius - 1e-9) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2), push = radius - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          } else {
            const pl = pos.x - b.minX, pr = b.maxX - pos.x;
            const pt = pos.z - b.minZ, pb = b.maxZ - pos.z;
            const m = Math.min(pl, pr, pt, pb);
            if (m === pl) pos.x = b.minX - radius;
            else if (m === pr) pos.x = b.maxX + radius;
            else if (m === pt) pos.z = b.minZ - radius;
            else pos.z = b.maxZ + radius;
          }
          corrected = true; moved = true;
        }
      }
      if (!corrected) break;
    }
    return moved;
  }

  /** Resolución contra un obstáculo orientado (vehículos) */
  resolveOBB(pos, radius, obb) {
    const cos = Math.cos(-obb.yaw), sin = Math.sin(-obb.yaw);
    const dx = pos.x - obb.x, dz = pos.z - obb.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const nx = clamp(lx, -obb.hx, obb.hx);
    const nz = clamp(lz, -obb.hz, obb.hz);
    let ox = lx - nx, oz = lz - nz;
    let d2 = ox * ox + oz * oz;
    const inside = d2 < 1e-9;
    if (inside) {
      const pl = lx + obb.hx, pr = obb.hx - lx, pt = lz + obb.hz, pb = obb.hz - lz;
      const m = Math.min(pl, pr, pt, pb);
      ox = 0; oz = 0;
      if (m === pl) ox = -(pl + radius); else if (m === pr) ox = pr + radius;
      else if (m === pt) oz = -(pt + radius); else oz = pb + radius;
      ox -= 0; // desplazamiento directo
      const wx = ox * Math.cos(obb.yaw) - oz * Math.sin(obb.yaw);
      const wz = ox * Math.sin(obb.yaw) + oz * Math.cos(obb.yaw);
      pos.x += wx; pos.z += wz;
      return true;
    }
    if (d2 < radius * radius) {
      const d = Math.sqrt(d2), push = radius - d;
      ox = (ox / d) * push; oz = (oz / d) * push;
      const wx = ox * Math.cos(obb.yaw) - oz * Math.sin(obb.yaw);
      const wz = ox * Math.sin(obb.yaw) + oz * Math.cos(obb.yaw);
      pos.x += wx; pos.z += wz;
      return true;
    }
    return false;
  }

  /** ¿El punto (x,z) está libre de obstáculos sólidos hasta cierta altura? */
  isFree(x, z, r = 0.4, yBottom = 0.1, yTop = 1.7) {
    const near = this.query(x, z, r);
    for (const b of near) {
      if (!b.solid) continue;
      if (b.maxY <= yBottom + 0.02 || b.minY >= yTop) continue;
      const nx = clamp(x, b.minX, b.maxX), nz = clamp(z, b.minZ, b.maxZ);
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }

  /** Distancia libre desde `from` hacia `to` (para la cámara y líneas de visión) */
  freeDistance(from, to, radius = 0.35) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return len;
    // Continuous segment/AABB intersection avoids distance jumps between samples.
    let hit = from.y < 0.15 ? 0 : (to.y < 0.15 ? (0.15 - from.y) / dy : 1);
    const near = this.query((from.x + to.x) / 2, (from.z + to.z) / 2,
      Math.max(Math.abs(dx), Math.abs(dz)) / 2 + radius);
    for (const b of near) {
      if (!b.solid) continue;
      // A camera pivot can overlap an expanded rack/beam even when the player
      // fits beside it. Allow the ray to leave that volume instead of pinning
      // the camera to its origin; subsequent obstacles still block the ray.
      if (from.x >= b.minX - radius && from.x <= b.maxX + radius &&
          from.y >= b.minY - 0.1 && from.y <= b.maxY + 0.1 &&
          from.z >= b.minZ - radius && from.z <= b.maxZ + radius) continue;
      let enter = 0, exit = 1;
      for (const [origin, delta, min, max] of [
        [from.x, dx, b.minX - radius, b.maxX + radius],
        [from.y, dy, b.minY - 0.1, b.maxY + 0.1],
        [from.z, dz, b.minZ - radius, b.maxZ + radius]
      ]) {
        if (Math.abs(delta) < 1e-9) {
          if (origin < min || origin > max) { exit = -1; break; }
        } else {
          const a = (min - origin) / delta, c = (max - origin) / delta;
          enter = Math.max(enter, Math.min(a, c));
          exit = Math.min(exit, Math.max(a, c));
        }
        if (enter > exit) break;
      }
      if (enter <= exit) hit = Math.min(hit, enter);
    }
    return hit * len;
  }
}
