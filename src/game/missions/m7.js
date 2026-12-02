/* MISIÓN 7 — DISTRIBUCIÓN: CONDUCIR Y ENTREGAR AL CLIENTE */
import * as THREE from 'three';
import { POI, YARD } from '../layout.js';
import { ensureTruckAtDock, TRUCK_DOCK, tableHTML } from './common.js';

export function missionDistribucion(ctx) {
  const dest = YARD.destination;
  let deliverInt = null;

  /** Descarga la mercancía en el cliente y marca los pedidos como ENTREGADOS */
  const doDelivery = (s, story) => {
    const truck = ctx.vehicles.truck;
    const ordersDone = [];
    truck.cargo.forEach((c, i) => {
      c.mesh.parent?.remove(c.mesh);
      c.mesh.position.set(dest.x + (i % 2 ? 1.8 : -1.8), 0, dest.z + 2.4 + Math.floor(i / 2) * 1.2);
      c.mesh.rotation.set(0, i * 0.4, 0);
      ctx.scene.add(c.mesh);
      const o = ctx.orders.get(c.orderId);
      if (o && o.status !== 'ENTREGADO') {
        ctx.orders.setStatus(o, 'ENTREGADO', story.clock);
        ordersDone.push(o);
      }
    });
    truck.cargo.length = 0;
    s.delivered = true;
    story.addScore(250, 'Entrega confirmada en el cliente');
    ctx.hud.toast('Entrega confirmada', `${ordersDone.map((o) => o.id).join(', ') || s.order.id} entregado(s) en ${s.order.client}. Firma digital registrada.`, 'ok');
    ctx.hud.updateOrders();
    ctx.refreshTMS();
    ctx.celebrateAll();
    ctx.npcScript('conductor', [
      { type: 'goto', x: 16, z: 34, speed: 1.5 },
      { type: 'talk', t: 2.5 }
    ]);
    story.dirty = true;
  };

  return {
    code: 'MISIÓN 7 · ETAPA LOGÍSTICA: DISTRIBUCIÓN',
    title: 'Ruta de distribución',
    stage: 'ETAPA 7 · ENTREGA AL CLIENTE',
    objective: 'Conducir el camión T3 con el pedido hasta el cliente y confirmar la entrega.',
    targetTime: 420,
    tech: ['TMS', 'GPS / telemetría', 'Hoja de ruta', 'Prueba de entrega digital'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> La <b>distribución</b> (última milla) lleva el pedido desde el centro de distribución hasta el cliente.</p>',
      '<p><b>Objetivo:</b> subir al camión <b>T3</b>, conducir con seguridad hasta la zona de entrega y confirmar la recepción del cliente.</p>',
      '<p><b>Recursos:</b> camión de reparto, hoja de ruta del TMS, GPS y prueba de entrega digital.</p>',
      '<p><b>Errores típicos:</b> exceso de velocidad en patio, entrega en dirección equivocada, no confirmar la entrega (el pedido queda "en camino" para siempre).</p>',
      '<p><b>Impacto:</b> la última milla es la parte más cara del transporte. Rutas bien planificadas y entregas confirmadas reducen kilómetros, combustible y reclamos.</p>'
    ],
    lesson: '<b>Distribución:</b> el pedido no termina hasta que el <b>cliente confirma</b>. La última milla se mide en kilómetros, tiempo y cumplimiento (OTIF). Conducir con seguridad dentro del patio es parte del servicio.',

    setup(s, story) {
      s.routeRead = false;
      s.arrived = false;
      s.delivered = false;
      s.returned = false;
      s.km0 = ctx.state.kmRecorridos || 0;

      const truck = ensureTruckAtDock(ctx);
      s.order = null;
      // pedido ya cargado en el camión (de la misión de despacho)
      for (let i = truck.cargo.length - 1; i >= 0; i--) {
        const o = ctx.orders.get(truck.cargo[i].orderId);
        if (o) { s.order = o; break; }
      }
      if (!s.order) s.order = ctx.orders.list.find((o) => o.status === 'DESPACHADO') || null;

      // Sin camión cargado: prepara una entrega de práctica
      if (!s.order || !truck.cargo.length) {
        if (!s.order) {
          const o = ctx.orders.create({
            client: 'Bodega La Merced', dest: 'Norte', district: 'Av. Los Álamos 1450',
            lines: [{ sku: 'ATU-001', qty: 2 }, { sku: 'ARR-001', qty: 1 }, { sku: 'JUG-001', qty: 3 }]
          });
          o.lines.forEach((l) => { l.picked = l.qty; });
          ctx.orders.setStatus(o, 'DESPACHADO', story.clock);
          s.order = o;
        }
        const pkg = story.spawnItem('paquete', {
          sku: s.order.lines[0].sku, order: s.order.id, dest: s.order.dest,
          x: TRUCK_DOCK.x, z: TRUCK_DOCK.z - 6,
          data: { keep: true, orderId: s.order.id, labeled: true }
        });
        ctx.vehicles.truck.loadPackage(pkg.mesh, { orderId: s.order.id, sku: pkg.sku });
        const idx = ctx.worldItems.indexOf(pkg);
        if (idx >= 0) ctx.worldItems.splice(idx, 1);
        pkg.state = 'truck';
      }
      ctx.state.rutaAsignada = `CEDIS → ${s.order.dest} · ${s.order.district}`;
      ctx.hud.updateOrders();
      ctx.refreshTMS();
    },

    stations: {
      tms(s, story) {
        if (!s.routeRead) {
          const km = (Math.hypot(dest.x - TRUCK_DOCK.x, dest.z - TRUCK_DOCK.z) / 1000).toFixed(2);
          ctx.hud.openCard({
            kicker: 'TMS · HOJA DE RUTA DE REPARTO',
            title: `Entrega a ${s.order.client}`,
            body: [
              tableHTML(['Dato', 'Valor'], [
                ['Pedido', s.order.id],
                ['Cliente', s.order.client],
                ['Dirección', s.order.district],
                ['Zona', s.order.dest],
                ['Bultos en el camión', String(ctx.vehicles.truck.cargo.length)],
                ['Distancia estimada', km + ' km (ida)'],
                ['Unidad', 'T3 · A7C-441']
              ]),
              '<p>El <b>TMS</b> calcula la ruta más corta hacia la zona del cliente y el <b>GPS</b> registra cada kilómetro para la liquidación del transporte.</p>',
              '<p><b>Seguridad:</b> dentro del patio circula a menos de 15 km/h y respeta al personal de a pie.</p>'
            ],
            tech: ['TMS', 'GPS', 'Telemetría'],
            onClose: () => {
              s.routeRead = true;
              story.addScore(60, 'Hoja de ruta revisada');
              story.dirty = true;
            }
          });
          return;
        }
        story.generic('tms');
      }
    },

    steps: [
      {
        short: 'Revisar la hoja de ruta en el TMS',
        text: 'Consultar la hoja de ruta de reparto en el terminal TMS',
        hint: 'El TMS está en la oficina de supervisión (zona este del almacén).',
        onEnter(s, story) { story.setBeacon(POI.TMS_CONSOLE.x, 0, POI.TMS_CONSOLE.z, 0x4fb3ff); },
        done: (s) => s.routeRead
      },
      {
        short: 'Conducir hasta la zona de entrega',
        text: 'Subir al camión T3 (E) y conducir hasta la zona de entrega del cliente',
        hint: 'El camión está en el muelle 3. Sal del almacén por el patio, toma la vía y sigue la carretera hacia el sur hasta la zona marcada.',
        onEnter(s, story) { story.setBeacon(dest.x, 0, dest.z, 0x2fbf5f); },
        update(dt, s, story) {
          const truck = ctx.vehicles.truck;
          if (!s.arrived && truck.driver) {
            const d = Math.hypot(truck.pos.x - dest.x, truck.pos.z - dest.z);
            if (d < dest.r + 4 && Math.abs(truck.speed) < 2.5) {
              s.arrived = true;
              story.addScore(120, 'Llegada al punto de entrega');
              ctx.hud.toast('Llegada', `Estás en la zona de entrega de ${s.order.client}. Estaciona y baja del camión (E).`, 'ok');
              story.dirty = true;
            }
          }
        },
        done: (s) => s.arrived
      },
      {
        short: 'Confirmar la entrega al cliente',
        text: 'Bajar del camión y confirmar la recepción del pedido en la zona de entrega',
        hint: 'Baja del camión (E), acércate al punto verde de entrega y pulsa E para registrar la prueba de entrega.',
        onEnter(s, story) {
          story.setBeacon(dest.x, 0, dest.z, 0x2fbf5f);
          deliverInt = story.interact({
            id: 'deliver', pos: new THREE.Vector3(dest.x, 1.2, dest.z), radius: 10, priority: 6,
            label: () => 'Confirmar entrega del pedido', sub: () => 'Prueba de entrega digital (firma + QR)',
            enabled: () => !ctx.player.inVehicle && !!ctx.vehicles.truck.cargo.length,
            action: () => doDelivery(s, story)
          });
        },
        done: (s) => s.delivered
      },
      {
        short: 'Regresar al CEDIS',
        text: 'Conducir el camión T3 de vuelta al centro de distribución',
        hint: 'Vuelve al muelle 3 y detén el camión. El ciclo se repite cada día.',
        onEnter(s, story) { story.setBeacon(TRUCK_DOCK.x, 0, TRUCK_DOCK.z, 0xffb020); },
        update(dt, s, story) {
          const truck = ctx.vehicles.truck;
          if (!s.returned) {
            const d = Math.hypot(truck.pos.x - TRUCK_DOCK.x, truck.pos.z - TRUCK_DOCK.z);
            if (d < 10 && Math.abs(truck.speed) < 1.5) {
              s.returned = true;
              story.addScore(100, 'Camión de vuelta en el CEDIS');
              ctx.hud.toast('Regreso', 'El camión T3 está de vuelta en el muelle 3. ¡Ciclo de distribución completado!', 'ok');
              story.dirty = true;
            }
          }
        },
        done: (s) => s.returned
      }
    ]
  };
}
