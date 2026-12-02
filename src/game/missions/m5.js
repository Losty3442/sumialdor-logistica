/* MISIÓN 5 — EMPAQUETADO Y ETIQUETADO */
import { PRODUCT } from '../data.js';
import { POI } from '../layout.js';
import { runPacking, labelPackage, tableHTML } from './common.js';

export function missionEmpaque(ctx) {
  return {
    code: 'MISIÓN 5 · ETAPA LOGÍSTICA: EMPAQUE Y ETIQUETADO',
    title: 'Empaquetar y etiquetar',
    stage: 'ETAPA 5 · EMPAQUE',
    objective: 'Elegir el embalaje correcto, cerrar el paquete y generar la etiqueta de envío.',
    targetTime: 210,
    tech: ['Manual de empaque', 'Impresora de etiquetas', 'Código QR / barras', 'WMS'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> El <b>empaquetado</b> protege la mercancía y prepara el bulto que viajará al cliente; la <b>etiqueta</b> es su identidad durante el transporte.</p>',
      '<p><b>Objetivo:</b> elegir el embalaje adecuado, cerrar el paquete y generar la etiqueta de envío con destino y código de rastreo.</p>',
      '<p><b>Recursos:</b> mesa de empaque, material de embalaje, precintos, balanza e impresora de etiquetas.</p>',
      '<p><b>Errores típicos:</b> usar una caja demasiado grande (más costo de material y de flete), demasiado pequeña (daño del producto), etiqueta ilegible o con destino erróneo.</p>',
      '<p><b>Impacto:</b> el volumen del paquete se paga en el transporte. Empaques ajustados reducen costo y daños a la vez.</p>'
    ],
    lesson: '<b>Empaque:</b> el embalaje correcto es el que <b>protege sin desperdiciar</b>. Cada litro de aire que viaja en una caja grande se convierte en costo de flete. La etiqueta con QR cierra la trazabilidad: sin etiqueta, el paquete se pierde.',

    setup(s, story) {
      s.order = ctx.orders.list.find((o) => o.status === 'EN_PREPARACION' && ctx.orders.pickedUnits(o) >= ctx.orders.totalUnits(o));
      s.pkg = null;
      s.labeled = false;
      if (!s.order) {
        // fallback: crea y completa un pedido para poder practicar el empaque
        const lines = [
          { sku: 'ATU-001', qty: 2 },
          { sku: 'ARR-001', qty: 1 },
          { sku: 'JUG-001', qty: 3 }
        ];
        const o = ctx.orders.create({ client: 'Bodega La Merced', dest: 'Norte', district: 'Av. Los Álamos 1450', lines });
        o.lines.forEach((l) => { l.picked = l.qty; });
        ctx.orders.setStatus(o, 'EN_PREPARACION', story.clock);
        ctx.hud.updateOrders();
        s.order = o;
      }
      // Mission transitions clear world items: recreate the prepared tote for
      // this exact order, also when entering this stage directly or retrying.
      const units = s.order.lines.flatMap(line => Array(line.qty).fill(line.sku));
      s.toteLeft = story.spawnItem('tote', {
        x: POI.PACK_TABLE.x - 1.2, z: POI.PACK_TABLE.z + 2.4, y: 0.96,
        data: { orderId: s.order.id, units: [], keep: true }
      });
      for (const sku of units) {
        s.toteLeft.data.units.push(sku);
        story.addUnitVisual(s.toteLeft, sku);
      }
      ctx.hud.updateOrders();
    },

    briefing(s) {
      return [
        `<p><b>Pedido asignado: ${s.order.id}</b> · ${s.order.client} · Destino: ${s.order.dest} (${s.order.district}).</p>`,
        tableHTML(['SKU', 'Producto', 'Cantidad'], s.order.lines.map(l => [l.sku, PRODUCT[l.sku]?.name || l.sku, l.qty])),
        '<p>El tote de este pedido está señalado junto a la mesa de empaque. Recógelo con F y suéltalo con F en la mesa para elegir el embalaje.</p>'
      ];
    },

    instructions(s, story) {
      if (!s.order) return {};
      const order = `${s.order.id} · ${s.order.client} · ${s.order.dest}`;
      const products = s.order.lines.map(l => `${l.qty} × ${PRODUCT[l.sku]?.name || l.sku}`).join(' · ');
      const actions = [
        ctx.player.carry === s.toteLeft ? 'Soltar el tote en la mesa de empaque con F' : 'Recoger el tote marcado con F y llevarlo a la mesa de empaque',
        'Imprimir la etiqueta con E junto a la impresora',
        'Recoger el paquete etiquetado con F para continuar a despacho'
      ];
      return { objective: `${actions[story.step]} — pedido ${order}`, hint: `Contenido: ${products}. ${story.step === 0 ? 'El tote asignado está junto a la mesa de empaque.' : `Pedido ${s.order.id} → ${s.order.district}.`}` };
    },

    stations: {
      wms(s, story) { story.generic('wms'); },
      label(s, story) {
        if (!s.pkg) {
          ctx.hud.toast('Impresora', 'Primero prepara el paquete sobre la mesa de empaque.', 'warn');
          return;
        }
        if (s.labeled) { ctx.hud.toast('Etiqueta', 'La etiqueta de este paquete ya fue generada.', 'info'); return; }
        s.labeled = true;
        s.pkg.data.labeled = true;
        labelPackage(ctx, story, s.order, s.pkg);
        ctx.state.rutaAsignada = `${s.order.dest} · BAHÍA ${s.order.dest === 'Norte' ? 1 : s.order.dest === 'Sur' ? 2 : s.order.dest === 'Este' ? 3 : 4}`;
        ctx.refreshTMS();
        story.setBeacon(POI.LABEL_PRINTER.x, 0, POI.LABEL_PRINTER.z, 0xb04fd8);
      }
    },

    steps: [
      {
        short: 'Colocar el pedido en la mesa de empaque',
        text: 'Llevar el tote con los productos a la mesa de empaque',
        hint: 'La zona de empaque está al norte-oeste, junto a las cintas.',
        onEnter(s, story) { story.setBeacon(POI.PACK_TABLE.x, 0, POI.PACK_TABLE.z + 2, 0xb04fd8); },
        done: (s) => !!s.pkg
      },
      {
        short: 'Generar la etiqueta de envío',
        text: 'Imprimir la etiqueta de envío en la impresora de etiquetas',
        hint: 'Pulsa E junto a la impresora (al lado de la mesa de empaque).',
        onEnter(s, story) { story.setBeacon(POI.LABEL_PRINTER.x, 0, POI.LABEL_PRINTER.z, 0xb04fd8); },
        done: (s) => s.labeled
      },
      {
        short: 'Llevar el paquete a despacho',
        text: 'Recoger el paquete etiquetado y llevarlo al área de despacho',
        hint: 'Pulsa F para recoger el paquete y llévalo hacia clasificación y despacho.',
        onEnter(s, story) {
          story.setBeacon(POI.SORT_TABLE.x, 0, POI.SORT_TABLE.z, 0xff6a3d);
        },
        done: (s) => ctx.player.carry === s.pkg
      }
    ],

    onDrop(item, player, s, story) {
      if (item.kind !== 'tote') return false;
      if (item.data.orderId !== s.order.id) {
        ctx.hud.toast('Pedido incorrecto', `Debes empacar el pedido ${s.order.id} de ${s.order.client}. Recoge el tote marcado.`, 'warn');
        return true;
      }
      if (s.pkg) return false;
      const zone = POI.PACK_TABLE;
      const d = Math.hypot(player.pos.x - zone.x, player.pos.z - (zone.z + 2));
      if (d > 6) return false;
      const total = ctx.orders.totalUnits(s.order);
      const picked = ctx.orders.pickedUnits(s.order);
      if (picked < total) {
        story.addError(`El pedido ${s.order.id} llegó al empaque incompleto (${picked}/${total}).`);
        ctx.hud.toast('Empaque', 'El pedido está incompleto: vuelve a prepararlo.', 'err');
        return false;
      }
      const tote = item;
      ctx.hud.toast('Empaque', 'Pedido verificado. Selecciona el embalaje en pantalla.', 'info');
      runPacking(ctx, story, s.order, (pkg) => {
        s.pkg = pkg;
        story.setBeacon(POI.LABEL_PRINTER.x, 0, POI.LABEL_PRINTER.z, 0xb04fd8);
      });
      // el tote se queda en la mesa
      return { pos: { x: zone.x + 2.6, z: zone.z + 1.4, y: 0.96, rot: 0.2 } };
    }
  };
}
