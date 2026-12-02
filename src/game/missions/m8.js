/* MISIÓN 8 — JORNADA LOGÍSTICA COMPLETA (3 pedidos, prioridades, incidentes) */
import * as THREE from 'three';
import { CLIENTS, PRODUCT } from '../data.js';
import { POI, YARD } from '../layout.js';
import { runPacking, labelPackage, tableHTML, ensureTruckAtDock, bayOf, TRUCK_DOCK } from './common.js';

export function missionJornada(ctx) {
  const dest = YARD.destination;
  let loadInt = null;

  /* Tres pedidos del día: bebidas → Norte, abarrotes → Sur, conservas → Este */
  const BATCH = [
    { client: CLIENTS[0], lines: [{ sku: 'GAS-001', qty: 2 }, { sku: 'AGU-001', qty: 2 }], ventana: '09:00 – 11:00' },
    { client: CLIENTS[1], lines: [{ sku: 'FID-001', qty: 3 }, { sku: 'AZU-001', qty: 2 }], ventana: '11:00 – 13:00' },
    { client: CLIENTS[2], lines: [{ sku: 'ATU-001', qty: 3 }, { sku: 'CON-001', qty: 2 }], ventana: '13:00 – 15:00' }
  ];

  const pkgInZone = () => {
    const zone = ctx.world.dispatchZone;
    return ctx.worldItems.find((i) => i.kind === 'paquete' && i.state === 'world'
      && Math.hypot(i.pos.x - zone.x, i.pos.z - zone.z) <= zone.r + 1.5) || null;
  };

  const loadOne = (s, story) => {
    const pkg = pkgInZone();
    if (!pkg) { ctx.hud.toast('Carga', 'Lleva el bulto a la zona naranja VERIFICAR Y CARGAR.', 'warn'); return; }
    const order = ctx.orders.get(pkg.data.orderId);
    if (!order) { ctx.hud.toast('Carga', 'Este bulto no tiene pedido asociado.', 'err'); return; }
    if (!pkg.data.bayOk) { ctx.hud.toast('Clasificación', `Clasifica el bulto de ${order.id} en su bahía antes de cargarlo.`, 'warn'); return; }
    const truck = ctx.vehicles.truck;
    truck.loadPackage(pkg.mesh, { orderId: order.id, sku: pkg.sku });
    const idx = ctx.worldItems.indexOf(pkg);
    if (idx >= 0) ctx.worldItems.splice(idx, 1);
    pkg.state = 'truck';
    s.loaded[order.id] = true;
    ctx.orders.setStatus(order, 'DESPACHADO', story.clock);
    ctx.state.totalDespachado = (ctx.state.totalDespachado || 0) + 1;
    ctx.audio.thud(); ctx.audio.ok();
    story.addScore(150, `Pedido ${order.id} cargado en el camión`);
    ctx.hud.toast('Carga estibada', `${order.id} → ${order.dest} está en el camión T3 (${truck.cargo.length} bultos).`, 'ok');
    ctx.hud.updateOrders(); ctx.refreshTMS();
    story.dirty = true;
  };

  const verifyCard = (s, story, pkg) => {
    const order = ctx.orders.get(pkg.data.orderId);
    ctx.hud.openCard({
      kicker: 'DESPACHO · VERIFICACIÓN DE BULTO',
      title: `Bulto conforme · ${order.id}`,
      body: [
        tableHTML(['Control', 'Resultado'], [
          ['Etiqueta QR', `✔ ${order.id}`],
          ['Destino impreso', `✔ ${order.dest} — ${order.district}`],
          ['Bahía', bayOf(order.dest).bay],
          ['Peso', ctx.orders.peso(order).toFixed(2) + ' kg'],
          ['Estado', 'Listo para estiba']
        ]),
        '<p>Bulto verificado. Estíbalo en el <b>camión T3</b> (E junto a la puerta trasera).</p>'
      ],
      tech: ['Escaneo', 'Balanza', 'TMS'],
      onClose: () => { pkg.data.verified = true; story.dirty = true; }
    });
  };

  const labelStation = (s, story) => {
    const pkg = ctx.worldItems.find((i) => i.kind === 'paquete' && !i.data.labeled && ctx.orders.get(i.data.orderId));
    if (!pkg) { ctx.hud.toast('Impresora', 'Primero lleva un tote preparado a la mesa de empaque.', 'warn'); return; }
    const order = ctx.orders.get(pkg.data.orderId);
    pkg.data.labeled = true;
    pkg.data.keep = true;
    labelPackage(ctx, story, order, pkg);
    s.labeled[order.id] = true;
    story.setProgress(Object.keys(s.labeled).length, 3, 'Pedidos etiquetados');
    story.dirty = true;
  };

  const doDelivery = (s, story) => {
    const truck = ctx.vehicles.truck;
    let n = 0;
    truck.cargo.forEach((c, i) => {
      c.mesh.parent?.remove(c.mesh);
      c.mesh.position.set(dest.x + (i % 3 - 1) * 2.2, 0, dest.z + 2.6);
      c.mesh.rotation.set(0, i * 0.5, 0);
      ctx.scene.add(c.mesh);
      const o = ctx.orders.get(c.orderId);
      if (o && o.status !== 'ENTREGADO') { ctx.orders.setStatus(o, 'ENTREGADO', story.clock); n++; }
    });
    truck.cargo.length = 0;
    s.delivered = true;
    story.addScore(300, 'Ruta completada: 3 pedidos entregados');
    ctx.hud.toast('Entregas confirmadas', `${n} pedidos entregados y firmados en la ruta consolidada.`, 'ok');
    ctx.hud.updateOrders(); ctx.refreshTMS();
    ctx.celebrateAll();
    story.dirty = true;
  };

  return {
    code: 'MISIÓN 8 · JORNADA LOGÍSTICA COMPLETA',
    title: 'Jornada completa en el CEDIS',
    stage: 'JORNADA COMPLETA · DE LA RECEPCIÓN A LA ENTREGA',
    objective: 'Preparar, empacar, despachar y entregar 3 pedidos priorizando según las ventanas horarias y resolviendo incidentes.',
    targetTime: 900,
    tech: ['WMS', 'TMS', 'Picking por ubicación', 'IoT (incidencias)', 'GPS', 'IA de ruteo'],
    intro: [
      '<p><b>La jornada completa:</b> hoy operas el centro de distribución de inicio a fin con <b>3 pedidos reales</b> y un <b>límite de tiempo de 15 minutos</b>.</p>',
      '<p><b>Prioridades:</b> cada cliente tiene una ventana horaria. Planifica: primero el picking, luego el empaque, la clasificación por ruta y una <b>ruta consolidada</b> de reparto.</p>',
      '<p><b>Incidentes:</b> durante la jornada pueden dispararse alarmas (temperatura IoT) o replanificaciones del TMS. Atenderlas a tiempo evita penalidades.</p>',
      '<p><b>Errores típicos:</b> mezclar pedidos en un tote, empacar con la caja equivocada, entregar sin clasificar por ruta, ignorar las alarmas.</p>',
      '<p><b>Evaluación:</b> exactitud de las decisiones, cumplimiento del tiempo, uso correcto de las estaciones y pedidos completados sin incidencias.</p>'
    ],
    lesson: '<b>Jornada completa:</b> la logística es un sistema: un error en el picking se paga en el empaque, el despacho y la entrega. Priorizar por ventanas horarias, consolidar la ruta y atender los incidentes a tiempo es lo que separa una operación rentable de una que pierde clientes.',

    setup(s, story) {
      s.activated = false;
      s.orderList = [];
      s.prep = {};     // pedido validado en la estación de preparación
      s.packed = {};   // paquete creado sobre la mesa de empaque
      s.labeled = {};  // pedido etiquetado (EMPAQUETADO)
      s.loaded = {};   // pedido cargado en el camión (DESPACHADO)
      s.delivered = false;
      s.closed = false;
      s.verifiedOnce = false;
      s.iot = { triggered: false, at: 0, fixed: false, penalized: false };
      s.prioAlert = false;
      s.timeWarn = false;

      ensureTruckAtDock(ctx);
      ctx.state.rutaAsignada = 'JORNADA COMPLETA · 3 PEDIDOS';
      ctx.hud.updateOrders();
      story.setProgress(0, 3, 'Pedidos del día');

      s.onUpdate = (dt, st) => {
        // --- Incidente 1: alarma de temperatura IoT a los ~90 s ---
        if (!s.iot.triggered && st.missionTime > 90) {
          s.iot.triggered = true;
          s.iot.at = st.clock;
          ctx.state.iotTemp = 9.8;
          ctx.state.iotAlarma = true;
          ctx.world.iot.userData.led.material.color.setHex(0xff5a52);
          ctx.world.iot.userData.led.material.emissive?.setHex?.(0xff5a52);
          ctx.refreshIoT();
          ctx.audio.alarm();
          ctx.hud.addAlarm('iot-alarma', { title: 'ALARMA IoT · RACK C', text: 'Temperatura 9.8 °C fuera de rango (2-8 °C). Ve al sensor del pasillo C y verifícalo (E).' });
          ctx.hud.toast('⚠ Alarma IoT', 'Cadena de frío en riesgo en el rack C. Atiende el sensor en menos de 2 minutos.', 'err');
        }
        if (s.iot.triggered && !s.iot.fixed && !s.iot.penalized && st.clock - s.iot.at > 120) {
          s.iot.penalized = true;
          st.addError('La alarma de temperatura no se atendió a tiempo: se perdieron productos refrigerados.', { points: 100 });
          ctx.hud.toast('Mantenimiento', 'El equipo de frío se corrigió de emergencia, pero hubo merma. Revisa siempre el sistema IoT.', 'warn');
          ctx.state.iotAlarma = false;
          ctx.state.iotTemp = 4.2;
          ctx.refreshIoT();
          ctx.hud.clearAlarms();
        }
        // --- Incidente 2: el TMS adelanta la ventana del cliente del Este ---
        if (!s.prioAlert && st.missionTime > 300 && !s.delivered) {
          s.prioAlert = true;
          const o = s.orderList[2];
          if (o) {
            o.priority = 0;
            ctx.refreshTMS();
            ctx.hud.openCard({
              kicker: 'TMS · REPLANIFICACIÓN EN VIVO',
              title: 'Cliente urgente: Autoservicio El Sol',
              body: [
                `<p>El cliente <b>${o.client}</b> adelantó su ventana de entrega por una promoción. El TMS reprograma su pedido <b>${o.id} (Este)</b> como máxima prioridad.</p>`,
                '<p><b>Optimización en vivo:</b> los sistemas TMS recalculan prioridades y rutas cuando cambia la demanda. La flexibilidad operativa se paga sola.</p>',
                '<p>Completa su despacho junto al resto de la ruta consolidada para no perder la ventana.</p>'
              ],
              tech: ['TMS', 'IA de ruteo', 'Reprogramación dinámica'],
              onClose: () => { st.addScore(50, 'Replanificación atendida'); st.dirty = true; }
            });
          }
        }
        // --- Aviso de tiempo objetivo ---
        if (!s.timeWarn && st.missionTime > 720) {
          s.timeWarn = true;
          ctx.hud.toast('Tiempo', 'Quedan ~3 minutos de la jornada. Prioriza cargar y salir a ruta.', 'warn');
        }
      };
    },

    stations: {
      wms(s, story) {
        if (!s.activated) {
          const rows = BATCH.map((b, i) => {
            const o = `${b.client.name}`;
            return [`PEDIDO ${i + 1}`, o, b.client.dest, b.ventana,
              b.lines.map((l) => `${l.qty}× ${PRODUCT[l.sku].name}`).join('<br>')];
          });
          ctx.hud.openCard({
            kicker: 'WMS · PLANIFICACIÓN DE LA JORNADA',
            title: '3 pedidos esperan preparación',
            body: [
              tableHTML(['Orden', 'Cliente', 'Zona', 'Ventana', 'Productos'], rows),
              '<p><b>Plan sugerido:</b> prepara los pedidos uno por uno (un tote por pedido), valídalos en la estación de preparación y empácalos según el manual. Después clasifícalos por zona y cárgalos en el camión T3 para una sola ruta de reparto.</p>',
              '<p><b>Prioridad inicial:</b> Norte (ventana más temprana) → Sur → Este. Si el TMS cambia una prioridad, ajústate: así funciona la logística real.</p>'
            ],
            tech: ['WMS', 'TMS', 'Planificación por ventanas'],
            onClose: () => {
              BATCH.forEach((b, i) => {
                if (b.order) return;
                const lines = b.lines.map((l) => ({ ...l, location: ctx.inventory.locationsOf(l.sku)[0]?.key || null }));
                const o = ctx.orders.create({ client: b.client.name, dest: b.client.dest, district: b.client.district, lines, priority: i + 1 });
                ctx.orders.setStatus(o, 'EN_PREPARACION', story.clock);
                b.order = o;
                s.orderList.push(o);
              });
              s.activated = true;
              story.addScore(60, 'Jornada planificada en el WMS');
              ctx.hud.toast('Jornada activada', 'Tareas de picking creadas para 3 pedidos. Coge un tote y comienza a recoger.', 'ok');
              ctx.hud.updateOrders();
              ctx.refreshWMS();
              story.setBeacon(POI.TOTE_STACK.x, 0, POI.TOTE_STACK.z, 0xffb020);
              story.dirty = true;
            }
          });
          return;
        }
        story.generic('wms');
      },

      iot(s, story) {
        if (ctx.state.iotAlarma) {
          ctx.state.iotAlarma = false;
          ctx.state.iotTemp = 4.3;
          ctx.world.iot.userData.led.material.color.setHex(0x31d1a6);
          ctx.world.iot.userData.led.material.emissive?.setHex?.(0x31d1a6);
          ctx.refreshIoT();
          ctx.hud.clearAlarms();
          s.iot.fixed = true;
          ctx.audio.ok();
          story.addScore(150, 'Alarma IoT atendida a tiempo');
          ctx.hud.toast('Sensor verificado', 'Temperatura estabilizada en 4.3 °C. El frío del rack C quedó restablecido.', 'ok');
          story.dirty = true;
          return;
        }
        story.generic('iot');
      },

      tms(s, story) {
        if (s.delivered && !s.closed) {
          const o = ctx.orders;
          ctx.hud.openCard({
            kicker: 'CIERRE DE JORNADA · TMS + WMS',
            title: 'Informe de la jornada logística',
            body: [
              tableHTML(['Indicador', 'Resultado'], [
                ['Pedidos del día', '3'],
                ['Pedidos despachados', String(o.completados.length)],
                ['Pedidos entregados', String(o.entregados.length)],
                ['Unidades entregadas', String(o.entregados.reduce((n, x) => n + o.totalUnits(x), 0))],
                ['Kilómetros recorridos', (ctx.state.kmRecorridos || 0).toFixed(2) + ' km'],
                ['Alarma IoT', s.iot.fixed ? 'Atendida a tiempo ✔' : (s.iot.triggered ? 'Atendida con retraso ⚠' : 'Sin incidentes ✔')],
                ['Errores de la jornada', String(story.mErrors)],
                ['Tiempo de operación', Math.round(story.missionTime) + ' s']
              ]),
              '<p><b>KPIs de clase mundial:</b> exactitud de pedidos (99%+), OTIF (entregas a tiempo y completas) y costo logístico por pedido. La jornada de hoy entra al informe final descargable.</p>'
            ],
            tech: ['WMS', 'TMS', 'KPIs logísticos'],
            onClose: () => {
              s.closed = true;
              story.addScore(120, 'Jornada cerrada con informe');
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
        short: 'Activar la jornada en el WMS',
        text: 'Recibir en el WMS los 3 pedidos del día con sus ventanas horarias',
        hint: 'Terminal WMS junto a recepción. Revisa prioridades y planifica.',
        onEnter(s, story) { story.setBeacon(POI.WMS_TERMINAL.x, 0, POI.WMS_TERMINAL.z, 0x31d1a6); },
        done: (s) => s.activated
      },
      {
        short: 'Preparar los 3 pedidos (picking)',
        text: 'Coger un tote por pedido, recoger las unidades exactas y validar cada pedido en PREPARACIÓN',
        hint: 'Un tote por pedido: al recoger la primera unidad el tote queda asignado a ese pedido. Valídalo soltándolo (F) en la zona naranja de PREPARACIÓN.',
        onEnter(s, story) { story.setBeacon(POI.TOTE_STACK.x, 0, POI.TOTE_STACK.z, 0xffb020); },
        update(dt, s, story) {
          let picked = 0, total = 0;
          s.orderList.forEach((o) => { picked += ctx.orders.pickedUnits(o); total += ctx.orders.totalUnits(o); });
          story.setProgress(picked, total, 'Unidades recogidas');
        },
        done: (s) => s.orderList.length === 3 && s.orderList.every((o) => s.prep[o.id])
      },
      {
        short: 'Empacar y etiquetar los 3 pedidos',
        text: 'Llevar cada tote validado a la mesa de empaque, elegir el embalaje y generar su etiqueta',
        hint: 'Suelta el tote en la mesa de empaque para elegir el embalaje; luego imprime la etiqueta (E en la impresora).',
        onEnter(s, story) {
          story.setBeacon(POI.PACK_TABLE.x, 0, POI.PACK_TABLE.z + 2, 0xb04fd8);
          story.interact({
            id: 'label8', pos: new THREE.Vector3(POI.LABEL_PRINTER.x, 1.3, POI.LABEL_PRINTER.z), radius: 3.0, priority: 5,
            label: () => 'Imprimir etiqueta de envío', sub: () => 'Genera el rótulo con destino y QR',
            action: () => labelStation(s, story)
          });
        },
        update(dt, s, story) { story.setProgress(Object.keys(s.labeled).length, 3, 'Pedidos empacados'); },
        done: (s) => s.orderList.length === 3 && s.orderList.every((o) => s.labeled[o.id])
      },
      {
        short: 'Clasificar y cargar los bultos',
        text: 'Clasificar cada paquete en la bahía de su zona, verificarlo y cargarlo en el camión T3',
        hint: 'Bahía correcta → zona naranja de verificación → E junto a la puerta del camión del muelle 3.',
        onEnter(s, story) {
          loadInt = story.interact({
            id: 'load8', pos: new THREE.Vector3(TRUCK_DOCK.x, 1.4, TRUCK_DOCK.z - 4.2), radius: 4.0, priority: 5,
            label: () => 'Cargar bulto en el camión T3', sub: () => 'Estiba en el muelle 3',
            enabled: () => !!pkgInZone(),
            action: () => loadOne(s, story)
          });
          const pend = s.orderList.find((o) => !s.loaded[o.id]);
          if (pend) {
            const bay = bayOf(pend.dest);
            story.setBeacon(bay.x, 0, bay.z, bay.color);
          }
        },
        update(dt, s, story) {
          if (loadInt) {
            const truck = ctx.vehicles.truck;
            const w = truck.toWorld(0, -4.2);
            loadInt.pos.set(w.x, 1.3, w.z);
          }
          story.setProgress(Object.keys(s.loaded).length, 3, 'Pedidos cargados');
        },
        done: (s) => s.orderList.length === 3 && s.orderList.every((o) => s.loaded[o.id])
      },
      {
        short: 'Entregar la ruta consolidada',
        text: 'Conducir el camión T3 hasta la zona de entrega y confirmar los 3 pedidos',
        hint: 'Sube al camión (E), sal al patio y conduce hasta el punto verde de entrega. Baja y confirma con E.',
        onEnter(s, story) {
          story.setBeacon(dest.x, 0, dest.z, 0x2fbf5f);
          story.interact({
            id: 'deliver8', pos: new THREE.Vector3(dest.x, 1.2, dest.z), radius: 10, priority: 6,
            label: () => 'Confirmar las entregas del día', sub: () => 'Prueba de entrega digital',
            enabled: () => !ctx.player.inVehicle && !!ctx.vehicles.truck.cargo.length,
            action: () => doDelivery(s, story)
          });
        },
        update(dt, s, story) {
          const truck = ctx.vehicles.truck;
          if (!s.delivered && truck.driver && !s._toldArrive) {
            const d = Math.hypot(truck.pos.x - dest.x, truck.pos.z - dest.z);
            if (d < dest.r + 4 && Math.abs(truck.speed) < 2.5) {
              s._toldArrive = true;
              ctx.hud.toast('Llegada', 'Estás en la zona de entrega. Estaciona, baja del camión (E) y confirma la recepción.', 'ok');
            }
          }
        },
        done: (s) => s.delivered
      },
      {
        short: 'Regresar y cerrar la jornada',
        text: 'Volver al CEDIS con el camión y cerrar la jornada en el TMS',
        hint: 'Deja el camión en el muelle 3 y cierra la jornada en el terminal TMS de la oficina.',
        onEnter(s, story) {
          story.setBeacon(TRUCK_DOCK.x, 0, TRUCK_DOCK.z, 0xffb020);
        },
        done: (s) => s.closed
      }
    ],

    onDrop(item, player, s, story) {
      /* --- totes: validar en preparación / soltar en empaque --- */
      if (item.kind === 'tote') {
        const prep = POI.PICK_STATION;
        const dPrep = Math.hypot(player.pos.x - prep.x, player.pos.z - (prep.z + 3));
        if (dPrep <= 4.5) {
          const order = item.data.orderId ? ctx.orders.get(item.data.orderId) : null;
          if (!order) {
            ctx.hud.toast('Preparación', 'Este tote no tiene pedido asignado: recoge unidades de un pedido primero.', 'warn');
            return false;
          }
          if (s.prep[order.id]) { ctx.hud.toast('Preparación', `El pedido ${order.id} ya fue validado.`, 'info'); return { pos: { x: prep.x - 1.6, z: prep.z + 1.4, y: 0.96, rot: 0.4 } }; }
          const total = ctx.orders.totalUnits(order);
          const picked = ctx.orders.pickedUnits(order);
          if (picked < total) {
            story.addError(`Validaste el pedido ${order.id} incompleto (${picked}/${total}).`);
            ctx.hud.toast('Pedido incompleto', `Faltan ${total - picked} unidades de ${order.id}. Revisa el panel de pedidos (tecla O).`, 'err');
            return false;
          }
          s.prep[order.id] = true;
          story.addScore(150, `Pedido ${order.id} preparado y validado`);
          ctx.hud.toast('Pedido validado', `${order.id} · ${total} unidades correctas. Llévalo al empaque.`, 'ok');
          ctx.npcScript('picking', [
            { type: 'goto', x: prep.x + 3, z: prep.z + 3, speed: 1.6 },
            { type: 'scan', t: 2.5, look: { x: prep.x, z: prep.z } }
          ]);
          story.dirty = true;
          return { pos: { x: prep.x - 1.6, z: prep.z + 1.4 + Math.random() * 0.8, y: 0.96, rot: 0.4 } };
        }
        const pack = POI.PACK_TABLE;
        const dPack = Math.hypot(player.pos.x - pack.x, player.pos.z - (pack.z + 2));
        if (dPack <= 6) {
          const order = item.data.orderId ? ctx.orders.get(item.data.orderId) : null;
          if (!order) { ctx.hud.toast('Empaque', 'Este tote no tiene pedido asignado.', 'warn'); return false; }
          if (!s.prep[order.id]) {
            ctx.hud.toast('Empaque', `El pedido ${order.id} aún no fue validado en PREPARACIÓN.`, 'warn');
            return false;
          }
          if (s.packed[order.id] || s.labeled[order.id]) {
            ctx.hud.toast('Empaque', `El pedido ${order.id} ya está empacado.`, 'info');
            return { pos: { x: pack.x - 3.2, z: pack.z + 1.5, y: 0.96, rot: 0.2 } };
          }
          runPacking(ctx, story, order, (pkg) => {
            s.packed[order.id] = pkg;
            ctx.hud.toast('Empaque', `Paquete de ${order.id} creado. Imprime su etiqueta en la impresora (E).`, 'info');
            story.dirty = true;
          });
          return { pos: { x: pack.x - 3.2, z: pack.z + 1.5, y: 0.96, rot: 0.2 } };
        }
        return false;
      }

      /* --- paquetes: clasificar por bahía y verificar en despacho --- */
      if (item.kind !== 'paquete') return false;
      const order = item.data.orderId ? ctx.orders.get(item.data.orderId) : null;
      if (!order) return false;

      const bay = bayOf(order.dest);
      if (Math.hypot(player.pos.x - bay.x, player.pos.z - bay.z) <= 4.6) {
        if (!item.data.bayOk) {
          item.data.bayOk = true;
          story.addScore(100, `Bulto de ${order.id} clasificado en ${bay.bay}`);
          ctx.hud.toast('Clasificación', `${order.id} → ${bay.bay} (${order.dest}). Llévalo a VERIFICAR Y CARGAR.`, 'ok');
          const zone = ctx.world.dispatchZone;
          story.setBeacon(zone.x, 0, zone.z, 0xff6a3d);
          ctx.audio.beep();
          story.dirty = true;
        }
        return { pos: { x: bay.x + 0.8, z: bay.z + 1.3, y: 0.02, rot: 0.3 } };
      }
      const wrong = [0, 1, 2, 3].map((i) => bayOf(['Norte', 'Sur', 'Este', 'Oeste'][i]))
        .find((d) => Math.hypot(player.pos.x - d.x, player.pos.z - d.z) <= 4.6);
      if (wrong && wrong.dest !== order.dest) {
        story.addError(`Bulto de ${order.id} (${order.dest}) dejado en la bahía ${wrong.bay} (${wrong.dest}).`);
        ctx.hud.toast('Ruta equivocada', `Corresponde a ${order.dest} · ${bay.bay}.`, 'err');
        return true;
      }
      const zone = ctx.world.dispatchZone;
      if (Math.hypot(player.pos.x - zone.x, player.pos.z - zone.z) <= zone.r + 2) {
        if (!item.data.bayOk) {
          ctx.hud.toast('Clasificación', 'Clasifica el bulto en la bahía de su zona antes de llevarlo al camión.', 'warn');
          return false;
        }
        if (!s.verifiedOnce) {
          s.verifiedOnce = true;
          setTimeout(() => verifyCard(s, story, item), 350);
        } else if (!item.data.verified) {
          item.data.verified = true;
          ctx.hud.toast('Verificación', `${order.id} verificado por balanza y escáner. Estíbalo en el camión.`, 'ok');
          story.addScore(50, 'Bulto verificado');
        }
        return { pos: { x: zone.x - 1.4, z: zone.z + 1.0, y: 0.02, rot: 0.5 } };
      }
      return false;
    }
  };
}
