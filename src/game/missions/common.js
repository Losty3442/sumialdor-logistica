/* Ayudantes compartidos por las misiones */
import * as THREE from 'three';
import { PRODUCT, CLIENTS } from '../data.js';
import { DESTINOS, POI, ZONES, WH } from '../layout.js';

/** Punto donde el camión de reparto (T3) está estacionado en el muelle 3 */
export const TRUCK_DOCK = { x: 14, z: WH.maxZ + 5.2 };

/** Devuelve el camión de reparto (conducible) y lo reestaciona en el muelle 3 si quedó lejos */
export function ensureTruckAtDock(ctx) {
  const truck = ctx.vehicles.truck;
  if (!truck || truck.driver) return truck;
  if (Math.hypot(truck.pos.x - TRUCK_DOCK.x, truck.pos.z - TRUCK_DOCK.z) > 8) {
    truck.pos.set(TRUCK_DOCK.x, 0, TRUCK_DOCK.z);
    truck.yaw = 0;
    truck.speed = 0;
    truck.group.position.copy(truck.pos);
    truck.group.rotation.y = 0;
  }
  return truck;
}

/** Busca la zona de bahía de un destino (Norte/Sur/Este/Oeste) */
export function bayOf(dest) {
  return DESTINOS.find((d) => d.dest === dest) || DESTINOS[0];
}

/** Cargamento del aviso de llegada (ASN) del camión T1 */
export const ASN = [
  { sku: 'ATU-001', units: 2, defect: null },
  { sku: 'ARR-001', units: 2, defect: null },
  { sku: 'JUG-001', units: 2, defect: null },
  { sku: 'ATU-001', units: 2, defect: 'empaque' },
  { sku: 'DET-001', units: 2, defect: 'codigo' },
  { sku: 'JUG-001', units: 2, defect: null }
];

export const DEFECT_TEXT = {
  empaque: 'Empaque dañado: el film presenta un hueco y la caja está golpeada en una esquina.',
  codigo: 'Código QR no coincide: la etiqueta indica un lote distinto al del producto físico.'
};

export function askBoxOfOrder(ctx, box) {
  return PRODUCT[box.sku] || { name: box.sku, code: '—', cat: '—', price: 0, weight: 0 };
}

export function tableHTML(headers, rows) {
  return `<table class="data"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')
  }</tbody></table>`;
}

/** Crea las 6 cajas del cargamento si no existen ya en el mundo */
export function ensureReceivedBoxes(ctx, story, { approved = false } = {}) {
  const existing = ctx.worldItems.filter((i) => i.data.asn);
  if (existing.length >= ASN.length && !approved) return existing;
  if (existing.length >= ASN.length && approved) return existing;
  existing.forEach((i) => story.removeItem(i));
  const D = ctx.world.dockPoint || { x: -34, z: 26 };
  const list = [];
  ASN.forEach((a, i) => {
    const x = -36 + (i % 3) * 2.4;
    const z = 25 + Math.floor(i / 3) * 2.2;
    const item = story.spawnItem('caja', {
      sku: a.sku, x, z, rot: i * 0.4,
      data: {
        keep: true, asn: true, units: a.units, defect: a.defect,
        inspected: approved, approved, rejected: false,
        index: i
      }
    });
    list.push(item);
  });
  return list;
}

/** Coloca un paquete sobre la mesa de empaque y devuelve el ítem */
export function createPackageOnTable(ctx, story, order, size) {
  const sizes = { P: { w: 0.5, h: 0.4, d: 0.44 }, M: { w: 0.68, h: 0.5, d: 0.58 }, G: { w: 0.9, h: 0.62, d: 0.7 } };
  const s = sizes[size] || sizes.M;
  const item = story.spawnItem('paquete', {
    sku: order.lines[0]?.sku, order: order.id, dest: order.dest,
    x: POI.PACK_TABLE.x + 0.6, z: POI.PACK_TABLE.z + 0.9, y: 1.02,
    ...s,
    data: { keep: true, orderId: order.id, boxSize: size, weight: ctx.orders.peso(order) }
  });
  return item;
}

/** Flujo de empaque con decisión de tamaño (usado por M5 y M8) */
export function runPacking(ctx, story, order, onDone) {
  const rec = ctx.orders.recommendedBox(order);
  const vol = ctx.orders.volumen(order) * 1000;
  const peso = ctx.orders.peso(order);
  ctx.hud.openDecision({
    kicker: 'EMPAQUETADO Y ETIQUETADO',
    title: `Selecciona el embalaje para el pedido ${order.id}`,
    body: [
      `<p>Carga a embalar: <b>${ctx.orders.totalUnits(order)} unidades</b> · volumen <b>${vol.toFixed(1)} L</b> · peso <b>${peso.toFixed(2)} kg</b>.</p>`,
      `<p><b>Política de empaque:</b> menos de 6 L → caja Pequeña · de 6 a 18 L → Mediana · más de 18 L → Grande.</p>`,
      `<p>Usar una caja más grande de lo necesario aumenta el costo del material y el volumen transportado; una más pequeña daña el producto.</p>`
    ],
    options: [
      { key: '1', label: 'Caja Pequeña', value: 'P', cls: 'primary' },
      { key: '2', label: 'Caja Mediana', value: 'M' },
      { key: '3', label: 'Caja Grande', value: 'G' }
    ],
    onAnswer: (v) => {
      if (v === rec) { story.addScore(120, 'Embalaje correcto según la política'); story.decide(true, 'Embalaje correcto'); }
      else { story.decide(false, '', `Embalaje inadecuado: lo recomendado era ${rec}. Costo de material y riesgo de daño.`); }
      order.boxSize = v;
      const pkg = createPackageOnTable(ctx, story, order, v);
      story.ctx.hud.toast('Empaque', `Paquete ${v} creado sobre la mesa. Pulsa E en la impresora para generar la etiqueta.`, 'info');
      onDone?.(pkg);
    }
  });
}

/** Etiqueta el paquete y actualiza el pedido */
export function labelPackage(ctx, story, order, pkg) {
  order.status = 'EMPAQUETADO';
  ctx.orders.setStatus(order, 'EMPAQUETADO', story.clock);
  ctx.hud.updateOrders();
  ctx.audio.scan();
  story.addScore(150, `Etiqueta generada para ${order.client}`);
  ctx.hud.toast('Etiqueta de envío', `${order.id} → ${order.dest} (${order.client}). El pedido pasó a estado EMPAQUETADO.`, 'ok');
  ctx.refreshWMS();
  return pkg;
}
