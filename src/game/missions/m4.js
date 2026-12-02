/* MISIÓN 4 — PREPARACIÓN DE PEDIDOS (PICKING) */
import { PRODUCT, CLIENTS } from '../data.js';
import { POI, ZONES, slotPos, parseSlot } from '../layout.js';
import { tableHTML } from './common.js';

export function missionPreparacion(ctx) {
  return {
    code: 'MISIÓN 4 · ETAPA LOGÍSTICA: PREPARACIÓN DE PEDIDOS',
    title: 'Preparar un pedido',
    stage: 'ETAPA 4 · PICKING',
    objective: 'Recoger los productos del pedido del cliente y validarlos en la estación de preparación.',
    targetTime: 300,
    tech: ['WMS', 'Picking por ubicación', 'Lector QR', 'Validación de cantidades'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> La <b>preparación (picking)</b> es la operación más cara del almacén: puede representar más del 50% del costo operativo.</p>',
      '<p><b>Objetivo:</b> seguir la lista del pedido de un cliente y recoger exactamente los productos y cantidades solicitadas.</p>',
      '<p><b>Recursos:</b> lista de picking del WMS, tote de preparación, ubicaciones codificadas y lector de códigos.</p>',
      '<p><b>Errores típicos:</b> recoger un SKU equivocado, cambiar cantidades, mezclar pedidos en un mismo tote.</p>',
      '<p><b>Impacto:</b> un error de picking se convierte en un cliente insatisfecho, una nota de crédito y un viaje extra. La exactitud (accuracy) es el indicador clave.</p>'
    ],
    lesson: '<b>Preparación:</b> el picking se hace <b>con la lista en la mano y el código en la vista</b>. Verificar el SKU contra la ubicación evita el error más costoso del almacén. Exactitud 100% = cliente satisfecho y cero reprocesos.',

    setup(s, story) {
      s.order = null;
      s.tote = null;
      s.verified = false;
      ctx.state.rutaAsignada = 'PEDIDO DE CLIENTE · PICKING';
    },

    stations: {
      wms(s, story) {
        if (!s.order) {
          const client = CLIENTS[0];
          const lines = [
            { sku: 'ATU-001', qty: 2 },
            { sku: 'ARR-001', qty: 1 },
            { sku: 'JUG-001', qty: 3 }
          ].map((l) => ({ ...l, location: ctx.inventory.locationsOf(l.sku)[0]?.key || 'A-01-N1' }));
          const order = ctx.orders.create({ client: client.name, dest: client.dest, district: client.district, lines, priority: 1 });
          ctx.orders.setStatus(order, 'EN_PREPARACION', story.clock);
          ctx.hud.updateOrders();
          ctx.refreshWMS();
          s.order = order;
          ctx.hud.openCard({
            kicker: 'WMS · ORDEN DE PICKING',
            title: `Nuevo pedido ${order.id} · ${client.name}`,
            body: [
              tableHTML(['SKU', 'Producto', 'Cantidad', 'Ubicación sugerida'], lines.map((l) => [l.sku, PRODUCT[l.sku].name, l.qty, l.location])),
              `<p>Destino: <b>${client.dest}</b> · ${client.district}. El pedido queda en estado <b>EN PREPARACIÓN</b>.</p>`,
              '<p><b>Recomendación de IA:</b> la ruta óptima es A-05 → B-02 → C-07 (pasillos en secuencia, 42 m de recorrido estimado).</p>'
            ],
            tech: ['WMS', 'Picking', 'Optimización de ruta'],
            onClose: () => { story.dirty = true; }
          });
          return;
        }
        story.generic('wms');
      }
    },

    steps: [
      {
        short: 'Recibir el pedido en el WMS',
        text: 'Recibir la orden de picking del cliente en el terminal WMS',
        hint: 'Terminal WMS (pared oeste de recepción).',
        onEnter(s, story) { story.setBeacon(POI.WMS_TERMINAL.x, 0, POI.WMS_TERMINAL.z, 0xffb020); },
        done: (s) => !!s.order
      },
      {
        short: 'Coger un tote vacío',
        text: 'Coger un tote de preparación en la pila de totes',
        hint: 'La pila de totes está junto a la zona de preparación (oeste).',
        onEnter(s, story) { story.setBeacon(POI.TOTE_STACK.x, 0, POI.TOTE_STACK.z, 0xffb020); },
        done: (s, story) => ctx.player.carry?.kind === 'tote'
      },
      {
        short: 'Recoger los productos del pedido',
        text: 'Recorrer las estanterías y recoger las cantidades exactas del pedido',
        hint: 'En cada ubicación pulsa E para tomar 1 unidad. Revisa el panel de pedidos con la tecla O.',
        onEnter(s, story) {
          if (s.order) {
            const l = s.order.lines.find((x) => x.picked < x.qty);
            if (l) {
              const loc = ctx.inventory.locationsOf(l.sku)[0]?.key || l.location;
              const slot = parseSlot(loc);
              if (slot) {
                const p = slotPos(slot.row, slot.bay, slot.level);
                story.setBeacon(p.x, p.y, p.z, 0xffb020);
              }
            }
          }
        },
        update(dt, s, story) {
          if (!s.order) return;
          const total = ctx.orders.totalUnits(s.order);
          const picked = ctx.orders.pickedUnits(s.order);
          story.setProgress(picked, total, 'Unidades recogidas');
        },
        done: (s) => s.order && ctx.orders.pickedUnits(s.order) >= ctx.orders.totalUnits(s.order)
      },
      {
        short: 'Validar el pedido en preparación',
        text: 'Llevar el tote a la estación de preparación y validar cantidades',
        hint: 'Suelta el tote (F) en la zona naranja de PREPARACIÓN.',
        onEnter(s, story) { story.setBeacon(POI.PICK_STATION.x, 0, POI.PICK_STATION.z + 3, 0xffb020); },
        done: (s) => s.verified
      }
    ],

    onDrop(item, player, s, story) {
      if (item.kind !== 'tote') return false;
      const zone = POI.PICK_STATION;
      const d = Math.hypot(player.pos.x - zone.x, player.pos.z - (zone.z + 3));
      if (d > 4.5) return false;
      if (!s.order) return false;
      const total = ctx.orders.totalUnits(s.order);
      const picked = ctx.orders.pickedUnits(s.order);
      if (picked < total) {
        ctx.hud.toast('Pedido incompleto', `Faltan ${total - picked} unidades. Revisa el panel de pedidos (tecla O).`, 'err');
        story.addError(`Intento de validar el pedido ${s.order.id} con ${picked}/${total} unidades.`);
        return false;
      }
      s.verified = true;
      story.addScore(200, `Pedido ${s.order.id} preparado y validado`);
      ctx.hud.toast('Pedido validado', `${s.order.id} · ${total} unidades correctas. Listo para empaque.`, 'ok');
      story.setProgress(total, total, 'Unidades recogidas');
      return { pos: { x: zone.x - 1.2, z: zone.z + 1.2, y: 0.96, rot: 0.4 } };
    }
  };
}

function parseKey(key) {
  const m = /^([A-Z])-(\d+)-N(\d)$/.exec(key);
  return m ? [m[1], +m[2], +m[3]] : ['A', 1, 1];
}
