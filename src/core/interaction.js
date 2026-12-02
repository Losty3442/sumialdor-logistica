/* =========================================================================
   Sistema de interacción: registro de puntos interactivos del mundo.
   ========================================================================= */

export class Interactions {
  constructor() {
    this.items = [];
    this._n = 0;
  }

  /**
   * @param {object} it
   *  id, pos:Vector3, radius, label:()=>string, sub?:()=>string, key?:'E'|'F',
   *  action:(ctx)=>void, enabled?:()=>bool, priority?:number, icon?:string, focus?:Vector3
   */
  add(it) {
    it.id = it.id || 'int' + (++this._n);
    it.radius = it.radius ?? 2.6;
    it.key = it.key || 'E';
    this.items.push(it);
    return it;
  }

  remove(it) {
    const i = this.items.indexOf(it);
    if (i >= 0) this.items.splice(i, 1);
  }

  removeById(id) {
    const i = this.items.findIndex((x) => x.id === id);
    if (i >= 0) this.items.splice(i, 1);
  }

  /** Interacción más relevante cerca de `pos`, con bonus por estar al frente */
  nearest(pos, lookDir = null, maxDist = 3.4) {
    let best = null, bestScore = -Infinity;
    for (const it of this.items) {
      if (it.enabled && !it.enabled()) continue;
      const dx = pos.x - it.pos.x, dz = pos.z - it.pos.z;
      const dy = (pos.y + 0.9) - it.pos.y;
      const d = Math.hypot(dx, dz, dy);
      const r = Math.min(it.radius, maxDist);
      if (d > r) continue;
      const pr = typeof it.priority === 'function' ? it.priority() : (it.priority ?? 0);
      let score = (r - d) * 10 + pr;
      if (lookDir) {
        const len = Math.hypot(dx, dz) || 1;
        const dot = (dx / len) * lookDir.x + (dz / len) * lookDir.z;
        score += dot * 6;
      }
      if (score > bestScore) { bestScore = score; best = it; }
    }
    return best;
  }

  clear() { this.items.length = 0; }
}
