/* MISIÓN 1 — RECEPCIÓN DE MERCANCÍA */
import * as THREE from 'three';
import { PRODUCT } from '../data.js';
import { DOCKS, POI, ZONES, WH } from '../layout.js';
import { ASN, ensureReceivedBoxes, tableHTML } from './common.js';

const D = DOCKS[0];

export function missionRecepcion(ctx) {
  return {
    code: 'MISIÓN 1 · ETAPA LOGÍSTICA: RECEPCIÓN',
    title: 'Recepción de mercancía',
    stage: 'ETAPA 1 · RECEPCIÓN',
    objective: 'Descargar el camión T1 y registrar las cajas en el sistema.',
    targetTime: 280,
    tech: ['WMS', 'RFID', 'Lector QR', 'ASN (aviso de llegada)'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> La <b>recepción</b> es la puerta de entrada del centro de distribución: la mercancía pasa del transporte al almacén.</p>',
      '<p><b>Objetivo:</b> descargar la mercancía, comprobar que lo recibido coincide con el aviso de llegada (ASN) y registrarlo en el WMS.</p>',
      '<p><b>Recursos:</b> muelle de recepción, camión, transpaleta, lector RFID/QR y terminal WMS.</p>',
      '<p><b>Errores típicos:</b> no verificar cantidades, almacenar sin registrar, dejar la carga bloqueando el muelle.</p>',
      '<p><b>Impacto en el costo:</b> una recepción mal registrada genera diferencias de inventario, quiebres de stock y reclamos. Cada minuto de camión detenido en muelle cuesta dinero.</p>'
    ],
    lesson: '<b>Recepción:</b> recibir no es solo bajar cajas; es <b>verificar</b> contra el aviso de llegada y <b>registrar</b> en el WMS. Un registro exacto evita diferencias de inventario, causa número uno de quiebres de stock y sobrecostos en almacén.',

    setup(s, story) {
      s.received = 0;
      s.unloaded = false;
      s.wmsRead = false;
      s.wmsChecked = false;
      s.receipt = [];
      ensureReceivedBoxes(ctx, story);
    },

    stations: {
      wms(s, story) {
        if (!s.wmsRead) {
          const rows = ASN.map((a) => [a.sku, PRODUCT[a.sku].name, PRODUCT[a.sku].cat, a.units + ' cajas', 'Ambiente']);
          ctx.hud.openCard({
            kicker: 'WMS · AVISO DE LLEGADA',
            title: 'ASN-4471 · Distribuidora Andina S.A.C.',
            body: [
              '<p>Llegó el camión <b>T1</b> al <b>Muelle 1</b>. El WMS espera este cargamento según el aviso de llegada anticipado (ASN):</p>',
              tableHTML(['SKU', 'Producto', 'Categoría', 'Cantidad', 'Conservación'], rows),
              '<p>Confirmar el ASN habilita la descarga y crea la tarea de recepción. El <b>ASN</b> permite preparar muelle y personal antes de que llegue el camión: menos espera, menos costo.</p>'
            ],
            tech: ['WMS', 'ASN', 'RFID'],
            onClose: () => {
              s.wmsRead = true;
              story.addScore(80, 'ASN confirmado en el WMS');
              ctx.hud.toast('Tarea creada', 'El WMS asignó la tarea de descarga del camión T1. Ve al muelle 1.', 'ok');
              story.dirty = true;
            }
          });
          return;
        }
        if (s.received >= ASN.length && !s.wmsChecked) {
          const rows = ASN.map((a, i) => [a.sku, a.units, s.receipt[i] || 0, (s.receipt[i] || 0) === a.units ? '✔ Conforme' : '⚠ Diferencia']);
          ctx.hud.openCard({
            kicker: 'WMS · VERIFICACIÓN DE RECEPCIÓN',
            title: 'Conteo físico vs. documento',
            body: [
              '<p>El WMS compara lo <b>declarado en el ASN</b> con lo <b>escaneado en el muelle</b>:</p>',
              tableHTML(['SKU', 'Declarado', 'Recibido', 'Estado'], rows),
              '<p>Todo conforme: la mercancía pasa a la etapa de <b>inspección de calidad</b>. Cualquier diferencia debe reportarse antes de almacenar.</p>'
            ],
            onClose: () => {
              s.wmsChecked = true;
              story.addScore(120, 'Conteo verificado sin diferencias');
              story.dirty = true;
            }
          });
          return;
        }
        story.generic('wms');
      },

      unload(s, story) {
        if (s.unloaded) {
          ctx.hud.toast('Camión T1', 'El camión ya fue descargado. Lleva las cajas a la zona de recepción.', 'info');
          return;
        }
        s.unloaded = true;
        // las cajas visibles dentro del camión desaparecen (fueron descargadas)
        (ctx.world.trucks.T1?.cargo || []).forEach((m) => { m.parent?.remove(m); });
        if (ctx.world.trucks.T1) ctx.world.trucks.T1.cargo = [];
        ctx.worldItems.filter((i) => i.data.asn).forEach((i, idx) => {
          i.pos.set(-36 + (idx % 3) * 2.4, 0, WH.maxZ + 1.4 + Math.floor(idx / 3) * 2.0);
          i.mesh.position.copy(i.pos);
        });
        ctx.audio.thud();
        ctx.audio.ok();
        story.addScore(100, 'Cargamento descargado del camión T1');
        ctx.hud.toast('Descarga completa', '6 cajas en el andén. Escanéalas dejándolas en la zona de recepción (F).', 'ok');
        // reacción del personal
        ctx.npcScript('recepcion', [
          { type: 'goto', x: -30, z: 26, speed: 1.6 },
          { type: 'scan', t: 3, look: { x: -34, z: 31 } },
          { type: 'talk', t: 2 }
        ]);
        story.dirty = true;
      }
    },

    steps: [
      {
        short: 'Confirmar ASN en el WMS',
        text: 'Consultar y confirmar el aviso de llegada (ASN-4471) en el terminal WMS',
        hint: 'El terminal WMS está junto a la pared oeste de la zona de recepción.',
        onEnter(s, story) { story.setBeacon(POI.WMS_TERMINAL.x, 0, POI.WMS_TERMINAL.z, 0x31d1a6); },
        done: (s) => s.wmsRead
      },
      {
        short: 'Descargar camión T1',
        text: 'Descargar las 6 cajas del camión T1 en el muelle 1',
        hint: 'Acércate a la parte trasera del camión y pulsa E para descargar.',
        onEnter(s, story) {
          story.setBeacon(D.x, 0, WH.maxZ + 4.4, 0x31d1a6);
          story.interact({
            id: 'unload', pos: new THREE.Vector3(D.x, 1.4, WH.maxZ + 3.0), radius: 5.0, priority: 6,
            label: () => 'Descargar camión T1', sub: () => 'Bajar el cargamento al andén',
            action: () => ctx.story.use('unload')
          });
        },
        done: (s) => s.unloaded
      },
      {
        short: 'Trasladar cajas a recepción',
        text: 'Trasladar las 6 cajas a la zona de recepción (escaneo RFID automático)',
        hint: 'Pulsa F para recoger una caja y F dentro de la zona verde para soltarla.',
        onEnter(s, story) { story.setBeacon(ZONES.REC_DROP.x, 0, ZONES.REC_DROP.z, 0x31d1a6); },
        update(dt, s, story) { story.setProgress(s.received, ASN.length, 'Cajas recibidas'); },
        done: (s) => s.received >= ASN.length
      },
      {
        short: 'Verificar conteo en el WMS',
        text: 'Verificar el conteo de recepción en el terminal WMS',
        hint: 'Vuelve al terminal WMS para cerrar la recepción.',
        onEnter(s, story) { story.setBeacon(POI.WMS_TERMINAL.x, 0, POI.WMS_TERMINAL.z, 0x31d1a6); },
        done: (s) => s.wmsChecked
      }
    ],

    onDrop(item, player, s, story) {
      if (item.kind !== 'caja') return false;
      const zone = ZONES.REC_DROP;
      const d = Math.hypot(player.pos.x - zone.x, player.pos.z - zone.z);
      if (d > zone.r) {
        if (d < 15) ctx.hud.toast('Zona incorrecta', 'Lleva la caja a la zona verde de RECEPCIÓN (marcada en el piso).', 'warn');
        return false;
      }
      const i = s.received;
      const pos = { x: zone.x + ((i % 3) - 1) * 1.4, z: zone.z + (Math.floor(i / 3) - 0.5) * 1.3, rot: i * 0.5 };
      s.receipt[i] = item.data.units || 2;
      s.received++;
      item.data.received = true;
      ctx.state.totalRecibido = (ctx.state.totalRecibido || 0) + (item.data.units || 2);
      ctx.audio.scan();
      ctx.audio.beep();
      ctx.hud.toast(`Lectura RFID · ${item.data.units || 2} uds`,
        `${PRODUCT[item.sku].name} (${item.sku}) · código ${PRODUCT[item.sku].code} registrado en el WMS.`, 'ok');
      story.addScore(70, 'Caja recibida y escaneada');
      ctx.refreshWMS();
      story.setProgress(s.received, ASN.length, 'Cajas recibidas');
      return { pos };
    }
  };
}
