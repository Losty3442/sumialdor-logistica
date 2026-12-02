/* =========================================================================
   Sistema de datos: inventario por ubicación (WMS) y pedidos de clientes (TMS).
   Toda acción del jugador en el mundo 3D impacta estos datos y viceversa.
   ========================================================================= */
import { PRODUCT, INITIAL_STOCK, COSTOS } from '../data.js';
import { parseSlot } from '../layout.js';

export class Inventory {
  constructor() {
    this.slots = new Map();   // 'A-01-N1' -> { row, bay, level, sku, qty, cap }
  }

  init() {
    this.slots.clear();
    for (const [key, sku, qty] of INITIAL_STOCK) this.put(key, sku, qty);
  }

  esc(key, cap = 24) {
    const p = parseSlot(key);
    return p ? { ...p, cap } : null;
  }

  put(key, sku, qty, cap = 24) {
    let s = this.slots.get(key);
    if (!s) {
      const p = parseSlot(key) || { row: 'GRANEL', bay: 1, level: 1 };
      s = { key, row: p.row, bay: p.bay, level: p.level, sku, qty: 0, cap };
      this.slots.set(key, s);
    }
    if (sku && s.sku && s.sku !== sku && s.qty > 0) return { ok: false, reason: 'OCUPADO' };
    s.sku = sku || s.sku;
    s.qty += qty;
    if (s.qty <= 0) { s.qty = 0; }
    return { ok: true, slot: s };
  }

  take(key, qty = 1) {
    const s = this.slots.get(key);
    if (!s || s.qty < qty) return null;
    s.qty -= qty;
    const sku = s.sku;
    if (s.qty === 0) this.slots.delete(key);
    return { sku, qty, key };
  }

  get(key) { return this.slots.get(key) || null; }

  locationsOf(sku) {
    const list = [];
    for (const s of this.slots.values()) if (s.sku === sku && s.qty > 0) list.push(s);
    return list.sort((a, b) => b.qty - a.qty);
  }

  totalBySku() {
    const m = new Map();
    for (const s of this.slots.values()) m.set(s.sku, (m.get(s.sku) || 0) + s.qty);
    return m;
  }

  totalUnits() {
    let n = 0;
    for (const s of this.slots.values()) n += s.qty;
    return n;
  }

  valueBySku() {
    let v = 0;
    for (const s of this.slots.values()) v += (PRODUCT[s.sku]?.price || 0) * s.qty;
    return v;
  }

  /** Inventario agregado por SKU (para el panel lateral) */
  snapshot() {
    const totals = this.totalBySku();
    return [...totals.entries()].map(([sku, qty]) => {
      const p = PRODUCT[sku] || { name: sku, cat: '—', price: 0, unit: '' };
      const locs = this.locationsOf(sku);
      return {
        sku, name: p.name, cat: p.cat, qty,
        temp: p.temp, price: p.price, unit: p.unit,
        locations: locs.map((l) => `${l.key} (${l.qty})`).join(', ') || '—',
        porcentaje: Math.min(100, Math.round((qty / 20) * 100))
      };
    }).sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
  }
}

export const ORDER_STATUS = ['PENDIENTE', 'EN_PREPARACION', 'EMPAQUETADO', 'DESPACHADO', 'ENTREGADO'];

export class Orders {
  constructor() {
    this.list = [];
    this.seq = 0;
  }

  create({ client, dest, district, lines, priority = 1, due = null, id = null, boxSize = null }) {
    const order = {
      id: id || `PED-${String(++this.seq).padStart(3, '0')}`,
      client,
      dest,
      district: district || '',
      priority,
      due,
      boxSize,
      status: 'PENDIENTE',
      lines: lines.map((l) => ({ sku: l.sku, qty: l.qty, picked: 0, packed: 0, location: l.location || null })),
      createdAt: performance.now() / 1000,
      history: [{ status: 'PENDIENTE', t: 0 }],
      incidents: []
    };
    this.list.push(order);
    return order;
  }

  get(id) { return this.list.find((o) => o.id === id) || null; }

  setStatus(order, status, clock = 0) {
    order.status = status;
    order.history.push({ status, t: clock });
  }

  get activos() { return this.list.filter((o) => o.status !== 'ENTREGADO'); }
  get completados() { return this.list.filter((o) => o.status === 'DESPACHADO' || o.status === 'ENTREGADO'); }
  get entregados() { return this.list.filter((o) => o.status === 'ENTREGADO'); }

  totalUnits(order) {
    return order.lines.reduce((n, l) => n + l.qty, 0);
  }
  pickedUnits(order) {
    return order.lines.reduce((n, l) => n + l.picked, 0);
  }
  packedUnits(order) {
    return order.lines.reduce((n, l) => n + l.packed, 0);
  }
  valor(order) {
    return order.lines.reduce((v, l) => v + (PRODUCT[l.sku]?.price || 0) * l.qty, 0);
  }
  peso(order) {
    return order.lines.reduce((v, l) => v + (PRODUCT[l.sku]?.weight || 0) * l.qty, 0);
  }
  volumen(order) {
    return order.lines.reduce((v, l) => v + (PRODUCT[l.sku]?.vol || 0) * l.qty, 0);
  }
  /** Tamaño de embalaje recomendado según volumen (regla del manual de empaque) */
  recommendedBox(order) {
    const v = this.volumen(order);
    if (v < 0.006) return 'P';
    if (v < 0.018) return 'M';
    return 'G';
  }
  costoLogistico(ordenDeEventos = []) {
    const h = ordenDeEventos.reduce((a, b) => a + (b.duracion || 0), 0) / 3600;
    const km = 12.5; // recorrido promedio CEDIS → cliente
    return {
      manoObra: h * COSTOS.horaHombre,
      transporte: km * COSTOS.costoPorKm,
      inventario: this.list.length * COSTOS.costoPorCajaDia,
      errores: ordenDeEventos.filter((e) => e.tipo === 'error').length * COSTOS.penalidadError
    };
  }

  snapshot() {
    return this.list.map((o) => ({
      id: o.id, client: o.client, dest: o.dest, status: o.status, priority: o.priority,
      lines: o.lines.map((l) => ({ ...l, name: PRODUCT[l.sku]?.name || l.sku })),
      picked: this.pickedUnits(o), total: this.totalUnits(o),
      valor: this.valor(o), peso: this.peso(o)
    }));
  }
}

export const STATUS_COLOR = {
  PENDIENTE: '#5a6570',
  EN_PREPARACION: '#b57f00',
  EMPAQUETADO: '#1a7fa8',
  DESPACHADO: '#7a3fb0',
  ENTREGADO: '#17864f'
};
