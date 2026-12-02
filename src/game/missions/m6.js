/* MISIÓN 6 — DESPACHO Y CARGA EN EL CAMIÓN */
import * as THREE from 'three';
import { POI, DESTINOS } from '../layout.js';
import { createPackageOnTable, tableHTML, ensureTruckAtDock, bayOf, TRUCK_DOCK } from './common.js';

export function missionDespacho(ctx) {
  let loadInt = null;

  /** Paquete que está dentro de la zona VERIFICAR Y CARGAR */
  const pkgInZone = () => {
    const zone = ctx.world.dispatchZone;
    return ctx.worldItems.find((i) => i.kind === 'paquete' && i.state === 'world'
      && Math.hypot(i.pos.x - zone.x, i.pos.z - zone.z) <= zone.r + 1.5) || null;
  };

  /** Estiba el paquete verificado en el camión T3 */
  const loadIntoTruck = (s, story) => {
    const pkg = pkgInZone();
    if (!pkg) { ctx.hud.toast('Camión T3', 'Lleva el paquete a la zona naranja VERIFICAR Y CARGAR.', 'warn'); return; }
    const truck = ctx.vehicles.truck;
    truck.loadPackage(pkg.mesh, { orderId: s.order.id, sku: pkg.sku });
    // el ítem deja de estar "en el mundo": su malla ahora vive en el camión
    const idx = ctx.worldItems.indexOf(pkg);
    if (idx >= 0) ctx.worldItems.splice(idx, 1);
    pkg.state = 'truck';
    s.pkg = null;
    s.loaded = true;
    ctx.orders.setStatus(s.order, 'DESPACHADO', story.clock);
    ctx.state.totalDespachado = (ctx.state.totalDespachado || 0) + 1;
    ctx.audio.thud();
    ctx.audio.ok();
    story.addScore(180, `Pedido ${s.order.id} cargado en el camión`);
    ctx.hud.toast('Carga estibada', `${s.order.id} está en el camión T3. Documenta la salida en el TMS.`, 'ok');
    ctx.hud.updateOrders();
    ctx.refreshTMS();
    ctx.npcScript('despacho', [
      { type: 'goto', x: 15, z: 30, speed: 1.6 },
      { type: 'scan', t: 2.5, look: { x: 14, z: 33 } },
      { type: 'talk', t: 2 }
    ]);
    story.dirty = true;
  };

  /** Parte de verificación del bulto antes de cargarlo */
  const verifyCard = (s, story) => {
    const d = bayOf(s.order.dest);
    ctx.hud.openCard({
      kicker: 'DESPACHO · VERIFICACIÓN DE BULTO',
      title: `Bulto conforme · ${s.order.id}`,
      body: [
        tableHTML(['Control', 'Resultado'], [
          ['Etiqueta QR', `✔ Legible · ${s.order.id}`],
          ['Destino impreso', `✔ ${s.order.dest} — ${s.order.district}`],
          ['Bahía', d.bay],
          ['Peso', ctx.orders.peso(s.order).toFixed(2) + ' kg (balanza ✔)'],
          ['Cantidad de bultos', '1 de 1']
        ]),
        '<p>El bulto coincide con el pedido y su ruta. Ahora estíbalo en el <b>camión T3</b>: acércate a la puerta trasera y pulsa <b>E</b>.</p>'
      ],
      tech: ['Escaneo', 'Balanza', 'TMS'],
      onClose: () => {
        s.verified = true;
        story.addScore(80, 'Bulto verificado en despacho');
        story.dirty = true;
      }
    });
  };

  return {
    code: 'MISIÓN 6 · ETAPA LOGÍSTICA: DESPACHO',
    title: 'Despachar el pedido',
    stage: 'ETAPA 6 · DESPACHO',
    objective: 'Clasificar el paquete según su destino, verificarlo y cargarlo en el camión de reparto.',
    targetTime: 260,
    tech: ['TMS (ruteo por destino)', 'Escaneo de bultos', 'GPS / telemetría', 'Guía de remisión'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> El <b>despacho</b> es el punto de salida: el pedido pasa del almacén al transporte, ya clasificado por zona de reparto.</p>',
      '<p><b>Objetivo:</b> dirigir el paquete a la <b>bahía de su destino</b>, verificarlo contra el pedido y cargarlo en el camión correcto.</p>',
      '<p><b>Recursos:</b> zonas de clasificación por ruta, camión asignado por el TMS, escáner y guía de remisión.</p>',
      '<p><b>Errores típicos:</b> cargar un paquete en la ruta equivocada (la entrega fracasa), no verificar el contenido, no documentar la salida.</p>',
      '<p><b>Impacto:</b> un despacho cruzado se descubre recién en el cliente: implica un flete extra, un reclamo y la pérdida de confianza. Clasificar bien cuesta segundos.</p>'
    ],
    lesson: '<b>Despacho:</b> cada bulto viaja por <b>una sola ruta</b>. Verificar destino y documentar la salida (guía de remisión + rastreo GPS) evita el error más caro de la cadena: entregar en el lugar equivocado.',

    setup(s, story) {
      s.routeRead = false;
      s.classified = false;
      s.verified = false;
      s.loaded = false;
      s.closed = false;

      const truck = ensureTruckAtDock(ctx);
      if (truck && !Array.isArray(truck.cargo)) truck.cargo = [];

      // Recupera el paquete etiquetado de la etapa anterior o crea uno de práctica
      s.pkg = ctx.worldItems.find((i) => i.kind === 'paquete') || null;
      s.order = s.pkg?.data.orderId ? ctx.orders.get(s.pkg.data.orderId) : null;
      if (!s.order) s.order = ctx.orders.list.find((o) => o.status === 'EMPAQUETADO') || null;
      if (!s.order) {
        const o = ctx.orders.create({
          client: 'Bodega La Merced', dest: 'Norte', district: 'Av. Los Álamos 1450',
          lines: [{ sku: 'ATU-001', qty: 2 }, { sku: 'ARR-001', qty: 1 }, { sku: 'JUG-001', qty: 3 }]
        });
        o.lines.forEach((l) => { l.picked = l.qty; });
        ctx.orders.setStatus(o, 'EMPAQUETADO', story.clock);
        s.order = o;
      }
      if (!s.pkg) {
        s.pkg = createPackageOnTable(ctx, story, s.order, s.order.boxSize || ctx.orders.recommendedBox(s.order));
        s.pkg.data.labeled = true;
        ctx.hud.toast('Bulto listo', 'Se recuperó el paquete etiquetado para despacharlo al cliente.', 'info');
      }
      s.pkg.data.keep = true;
      s.pkg.data.orderId = s.order.id;
      ctx.state.rutaAsignada = `${s.order.dest.toUpperCase()} · ${bayOf(s.order.dest).bay}`;
      ctx.hud.updateOrders();
      ctx.refreshTMS();
    },

    stations: {
      tms(s, story) {
        const d = bayOf(s.order.dest);
        if (!s.routeRead) {
          ctx.hud.openCard({
            kicker: 'TMS · HOJA DE RUTA Y CARGA',
            title: `Ruta asignada: ${s.order.dest} · ${d.bay}`,
            body: [
              tableHTML(['Dato', 'Valor'], [
                ['Pedido', s.order.id],
                ['Cliente', s.order.client],
                ['Destino', `${s.order.dest} — ${s.order.district}`],
                ['Bahía de clasificación', d.bay],
                ['Vehículo asignado', 'T3 · muelle 3'],
                ['Peso del bulto', ctx.orders.peso(s.order).toFixed(2) + ' kg']
              ]),
              '<p>El TMS asigna la <b>bahía de clasificación</b> según la zona de reparto y reserva el camión de la ruta. El GPS seguirá la entrega en tiempo real.</p>'
            ],
            tech: ['TMS', 'GPS', 'Guía de remisión electrónica'],
            onClose: () => {
              s.routeRead = true;
              story.addScore(70, 'Hoja de ruta consultada en el TMS');
              story.dirty = true;
            }
          });
          return;
        }
        if (s.loaded && !s.closed) {
          ctx.hud.openCard({
            kicker: 'TMS · SALIDA DE UNIDAD',
            title: `Guía de remisión emitida · ${s.order.id}`,
            body: [
              '<p>El camión <b>T3</b> quedó registrado en el TMS con su carga y su ruta; el cliente ya ve el pedido en camino (tracking).</p>',
              tableHTML(['Documento', 'Estado'], [
                ['Guía de remisión', '✔ Emitida'],
                ['Pedido', `${s.order.id} → ${s.order.dest}`],
                ['Estado del pedido', 'DESPACHADO'],
                ['Seguimiento GPS', '✔ Activo']
              ]),
              '<p>La siguiente etapa es la <b>distribución física</b>: conducir y entregar al cliente.</p>'
            ],
            tech: ['Guía de remisión', 'GPS', 'TMS'],
            onClose: () => {
              s.closed = true;
              story.addScore(90, 'Salida documentada');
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
        short: 'Consultar la ruta en el TMS',
        text: 'Consultar la hoja de ruta y la bahía de clasificación en el TMS',
        hint: 'El terminal TMS está en la oficina de supervisión (zona este).',
        onEnter(s, story) { story.setBeacon(POI.TMS_CONSOLE.x, 0, POI.TMS_CONSOLE.z, 0x4fb3ff); },
        done: (s) => s.routeRead
      },
      {
        short: 'Clasificar en la bahía del destino',
        text: 'Llevar el paquete a la zona de clasificación de su destino',
        hint: 'Cada bahía está pintada en el piso con el nombre del destino. Suelta el paquete (F) dentro.',
        onEnter(s, story) {
          const d = bayOf(s.order.dest);
          story.setBeacon(d.x, 0, d.z, d.color);
        },
        done: (s) => s.classified
      },
      {
        short: 'Verificar y cargar en el camión T3',
        text: 'Verificar el bulto en la zona naranja y cargarlo en el camión del muelle 3',
        hint: 'Suelta el paquete en VERIFICAR Y CARGAR: se abre la verificación. Luego pulsa E junto a la puerta del camión.',
        onEnter(s, story) {
          const zone = ctx.world.dispatchZone;
          story.setBeacon(zone.x, 0, zone.z, 0xff6a3d);
          loadInt = story.interact({
            id: 'loadT3', pos: new THREE.Vector3(TRUCK_DOCK.x, 1.4, TRUCK_DOCK.z - 4.2), radius: 4.0, priority: 5,
            label: () => 'Cargar paquete en el camión T3', sub: () => 'Estiba en el muelle 3',
            enabled: () => !!pkgInZone() && s.verified && !s.loaded,
            action: () => loadIntoTruck(s, story)
          });
        },
        update(dt, s, story) {
          const truck = ctx.vehicles.truck;
          if (loadInt && truck) {
            const w = truck.toWorld(0, -4.2);
            loadInt.pos.set(w.x, 1.3, w.z);
          }
        },
        done: (s) => s.loaded
      },
      {
        short: 'Documentar la salida en el TMS',
        text: 'Registrar la salida del camión con su guía de remisión en el TMS',
        hint: 'Vuelve al terminal TMS para cerrar el despacho.',
        onEnter(s, story) { story.setBeacon(POI.TMS_CONSOLE.x, 0, POI.TMS_CONSOLE.z, 0x4fb3ff); },
        done: (s) => s.closed
      }
    ],

    onDrop(item, player, s, story) {
      if (item.kind !== 'paquete') return false;
      const bay = bayOf(s.order.dest);
      const dBay = Math.hypot(player.pos.x - bay.x, player.pos.z - bay.z);
      // 1) Zona de clasificación del destino correcto
      if (dBay <= 4.6) {
        if (!s.classified) {
          s.classified = true;
          item.data.bay = bay.bay;
          story.addScore(120, `Bulto clasificado en ${bay.bay}`);
          ctx.hud.toast('Clasificación', `${s.order.id} → ${bay.bay} (${s.order.dest}). Llévalo ahora a VERIFICAR Y CARGAR.`, 'ok');
          const zone = ctx.world.dispatchZone;
          story.setBeacon(zone.x, 0, zone.z, 0xff6a3d);
          ctx.audio.beep();
          story.dirty = true;
        }
        return { pos: { x: bay.x, z: bay.z + 1.2, y: 0.02, rot: 0.2 } };
      }
      // 2) Bahía equivocada
      const wrong = DESTINOS.find((d) => Math.hypot(player.pos.x - d.x, player.pos.z - d.z) <= 4.6);
      if (wrong && wrong.dest !== s.order.dest) {
        story.addError(`Clasificaste el pedido ${s.order.id} (${s.order.dest}) en la zona de ${wrong.dest}.`);
        ctx.hud.toast('Ruta equivocada', `Este paquete va a ${s.order.dest} · ${bay.bay}. Revisa la etiqueta.`, 'err');
        return true; // sigue en las manos del jugador
      }
      // 3) Zona de verificación y carga
      const zone = ctx.world.dispatchZone;
      if (Math.hypot(player.pos.x - zone.x, player.pos.z - zone.z) <= zone.r + 2) {
        if (!s.classified) {
          ctx.hud.toast('Clasificación', 'Primero clasifica el paquete en la bahía de su destino.', 'warn');
          return false;
        }
        if (!s.verified) setTimeout(() => verifyCard(s, story), 380);
        return { pos: { x: zone.x - 1.6, z: zone.z + 0.8, y: 0.02, rot: 0.4 } };
      }
      if (s.classified) ctx.hud.toast('Despacho', 'Deja el paquete en la zona naranja VERIFICAR Y CARGAR para revisarlo.', 'warn');
      return false;
    }
  };
}
