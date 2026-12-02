/* MISIÓN 2 — INSPECCIÓN DE CALIDAD */
import * as THREE from 'three';
import { PRODUCT } from '../data.js';
import { POI, ZONES } from '../layout.js';
import { ASN, DEFECT_TEXT, ensureReceivedBoxes, tableHTML } from './common.js';

export function missionInspeccion(ctx) {
  return {
    code: 'MISIÓN 2 · ETAPA LOGÍSTICA: CONTROL DE CALIDAD',
    title: 'Inspección de mercancía',
    stage: 'ETAPA 2 · INSPECCIÓN',
    objective: 'Verificar etiquetas, códigos y estado de las cajas recibidas; separar las no conformes.',
    targetTime: 240,
    tech: ['Control de calidad', 'RFID / QR', 'WMS (gestión de incidencias)'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> La <b>inspección de calidad</b> verifica que lo recibido cumpla con lo pactado antes de ocupar espacio en el almacén.</p>',
      '<p><b>Objetivo:</b> revisar cada caja, decidir si es <b>conforme</b> o <b>no conforme</b> y derivar las incidencias.</p>',
      '<p><b>Recursos:</b> mesa de inspección, balanza, lector de códigos y zona de incidencias.</p>',
      '<p><b>Errores típicos:</b> aprobar mercancía dañada (genera devoluciones y clientes insatisfechos) o rechazar mercancía buena (sobrecostos y desabastecimiento).</p>',
      '<p><b>Impacto:</b> inspeccionar cuesta minutos; no inspeccionar cuesta devoluciones, penalidades y pérdida de confianza del cliente.</p>'
    ],
    lesson: '<b>Inspección:</b> la calidad se controla <b>en la recepción</b>, no en el cliente. Detectar una no conformidad a tiempo cuesta una llamada al proveedor; detectarla tarde cuesta una devolución, un flete y la confianza del cliente.',

    setup(s, story) {
      s.inspected = 0;
      s.approved = 0;
      s.rejected = 0;
      s.incidents = [];
      const boxes = ensureReceivedBoxes(ctx, story);
      // si la misión se inicia sin pasar por la 1, las cajas quedan listas para inspeccionar
      boxes.forEach((b) => { b.data.inspected = false; b.data.approved = false; b.data.rejected = false; });
      boxes.forEach((b, i) => {
        const x = POI.INSPECT_DROP.x + ((i % 3) - 1) * 2.2;
        const z = POI.INSPECT_DROP.z - 2 + Math.floor(i / 3) * 1.6;
        b.pos.set(x, 0, z);
        b.mesh.position.set(x, 0, z);
      });
    },

    steps: [
      {
        short: 'Inspeccionar las 6 cajas',
        text: 'Inspeccionar cada caja en la mesa de calidad y decidir: conforme o no conforme',
        hint: 'Lleva una caja (F) y suéltala en la zona azul de INSPECCIÓN: se abrirá el parte de calidad.',
        onEnter(s, story) { story.setBeacon(POI.INSPECT_DROP.x, 0, POI.INSPECT_DROP.z, 0x2f8fff); },
        update(dt, s, story) { story.setProgress(s.inspected, ASN.length, 'Cajas inspeccionadas'); },
        done: (s) => s.inspected >= ASN.length
      },
      {
        short: 'Confirmar reporte de calidad',
        text: 'Registrar el reporte de calidad en el terminal WMS',
        hint: 'El WMS registrará las unidades conformes y las no conformes.',
        onEnter(s, story) { story.setBeacon(POI.WMS_TERMINAL.x, 0, POI.WMS_TERMINAL.z, 0x2f8fff); },
        done: (s) => s.reportDone
      }
    ],

    stations: {
      wms(s, story) {
        if (s.inspected >= ASN.length && !s.reportDone) {
          const inc = s.incidents.length ? s.incidents.map((t) => `${t.sku} · ${t.motivo}`).join('<br>') : 'Ninguna';
          ctx.hud.openCard({
            kicker: 'WMS · REPORTE DE CALIDAD',
            title: 'Resultado de la inspección',
            body: [
              tableHTML(['Resultado', 'Unidades', 'Destino'], [
                ['✔ Conformes', s.approved, 'Almacenamiento'],
                ['✖ No conformes', s.rejected, 'Zona de incidencias / devolución']
              ]),
              `<p><b>Incidencias detectadas:</b><br>${inc}</p>`,
              '<p>Las unidades conformes pasan a la tarea de <b>almacenamiento</b>. El WMS registrará la ubicación definitiva.</p>'
            ],
            onClose: () => { s.reportDone = true; story.addScore(100, 'Reporte de calidad registrado'); }
          });
          return;
        }
        story.generic('wms');
      }
    },

    onDrop(item, player, s, story) {
      if (item.kind !== 'caja' || item.data.inspected) {
        if (item.kind === 'caja' && item.data.inspected) ctx.hud.toast('Inspección', 'Esta caja ya fue inspeccionada.', 'info');
        return false;
      }
      const zone = POI.INSPECT_DROP;
      const d = Math.hypot(player.pos.x - zone.x, player.pos.z - zone.z);
      if (d > zone.r + 1.5) {
        ctx.hud.toast('Zona incorrecta', 'Suelta la caja en la mesa de INSPECCIÓN (marcada en azul).', 'warn');
        return false;
      }
      const pos = { x: zone.x + (Math.random() * 1.6 - 0.8), z: zone.z + 1.2, y: 0.98, rot: Math.random() * 0.6 };
      setTimeout(() => this.openQualityForm(s, story, item), 420);
      return { pos };
    },

    openQualityForm(s, story, item) {
      const p = PRODUCT[item.sku];
      const defect = item.data.defect;
      const rows = [
        ['SKU / Producto', `${item.sku} · ${p.name}`],
        ['Categoría', p.cat],
        ['Código QR leído', defect === 'codigo' ? `${p.code} <b style="color:#ff8a80">≠ lote físico</b>` : `${p.code} ✔`],
        ['Conservación', p.temp + (p.temp.includes('Refrigerado') ? ' ⚠ verificar cadena de frío' : '')],
        ['Unidades', item.data.units + ' unidades'],
        ['Peso estimado', (p.weight * item.data.units).toFixed(2) + ' kg'],
        ['Estado del empaque', defect === 'empaque' ? '<b style="color:#ff8a80">Dañado: film roto, caja golpeada</b>' : 'Íntegro, sin golpes ✔'],
        ['Sellos y flejes', 'Completos ✔']
      ];
      ctx.hud.openDecision({
        kicker: 'CONTROL DE CALIDAD',
        title: `Parte de inspección · ${item.sku}`,
        body: [
          tableHTML(['Criterio', 'Resultado'], rows),
          '<p>Si apruebas mercancía no conforme, el cliente la rechazará y asumirás el costo de la devolución. Si rechazas mercancía conforme, generarás un desabastecimiento innecesario.</p>'
        ],
        options: [
          { key: 'E', label: 'Conforme · Aprobar', value: 'ok', cls: 'primary' },
          { key: 'Q', label: 'No conforme · Rechazar', value: 'no' }
        ],
        onAnswer: (v) => {
          const correcto = (v === 'no') === !!defect;
          s.inspected++;
          item.data.inspected = true;
          if (v === 'ok') {
            if (defect) {
              s.approved += item.data.units;
              story.decide(false, '', `Aprobaste una caja con incidencia (${defect === 'codigo' ? 'código que no coincide' : 'empaque dañado'}). El cliente la devolverá.`);
              s.incidents.push({ sku: item.sku, motivo: 'Aprobada con defecto (error del operario)' });
            } else {
              s.approved += item.data.units;
              item.data.approved = true;
              story.decide(true, 'Caja conforme aprobada');
              story.addScore(80, 'Inspección conforme');
            }
          } else {
            if (defect) {
              s.rejected += item.data.units;
              item.data.rejected = true;
              story.decide(true, 'Incidencia detectada y separada');
              story.addScore(90, 'Incidencia correctamente separada');
              s.incidents.push({ sku: item.sku, motivo: DEFECT_TEXT[defect] });
            } else {
              s.rejected += item.data.units;
              item.data.rejected = true;
              story.decide(false, '', 'Rechazaste una caja que estaba conforme: se genera un pedido de reposición innecesario.');
              s.incidents.push({ sku: item.sku, motivo: 'Rechazo injustificado (error del operario)' });
            }
          }
          // mueve la caja: conforme → mesa; no conforme → zona de incidencias
          if (item.data.rejected) {
            item.mesh.position.set(POI.INCIDENT_BIN.x + Math.random() * 2 - 1, 1.05, POI.INCIDENT_BIN.z + 1.4 + Math.random());
          } else {
            item.mesh.position.set(POI.INSPECT_TABLE.x + (Math.random() * 4 - 2), 0.98, POI.INSPECT_TABLE.z);
          }
          item.pos.copy(item.mesh.position);
          ctx.hud.updateInventory();
          story.setProgress(s.inspected, ASN.length, 'Cajas inspeccionadas');
          story.dirty = true;
        }
      });
    }
  };
}
