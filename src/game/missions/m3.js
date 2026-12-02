/* MISIÓN 3 — ALMACENAMIENTO Y UBICACIÓN (con montacargas) */
import { PRODUCT } from '../data.js';
import { POI, ZONES, slotPos, RACK } from '../layout.js';
import { STORAGE_PLAN } from '../story.js';
import { ensureReceivedBoxes, tableHTML } from './common.js';

export function missionAlmacenamiento(ctx) {
  const palletTarget = { x: 36, z: -10, r: 3.8 };

  return {
    code: 'MISIÓN 3 · ETAPA LOGÍSTICA: ALMACENAMIENTO',
    title: 'Almacenar los productos',
    stage: 'ETAPA 3 · ALMACENAMIENTO',
    objective: 'Ubicar cada caja en su posición definitiva y trasladar el palet con el montacargas.',
    targetTime: 320,
    tech: ['WMS (ubicación dirigida)', 'Montacargas', 'IA de ruteo sugerido'],
    intro: [
      '<p><b>¿Qué etapa logística es?</b> El <b>almacenamiento</b> decide en qué ubicación se guarda cada producto para que luego sea fácil y rápido encontrarlo.</p>',
      '<p><b>Objetivo:</b> guardar cada caja en la ubicación que sugiere el WMS y llevar el palet a granel con el montacargas.</p>',
      '<p><b>Recursos:</b> estanterías selectivas (pasillo-cuerpo-nivel), montacargas, transpaleta y código de ubicación.</p>',
      '<p><b>Errores típicos:</b> guardar en una ubicación equivocada (el sistema deja de encontrar el producto), mezclar SKU en una misma posición, no registrar el movimiento.</p>',
      '<p><b>Impacto:</b> una buena ubicación reduce el tiempo de picking hasta 50%. La IA propone el recorrido más corto para agrupar tareas y ahorrar desplazamientos.</p>'
    ],
    lesson: '<b>Almacenamiento:</b> la ubicación es información, no solo espacio. Guardar según el sistema (y registrar el movimiento) hace que el picking posterior sea rápido. Mezclar SKU o guardar "donde haya hueco" destruye la productividad del almacén.',

    setup(s, story) {
      s.stored = 0;
      s.planRead = false;
      s.agv = false;
      s.palletDone = false;
      s.boxes = [];
      const all = ensureReceivedBoxes(ctx, story, { approved: true });
      const approvedBoxes = all.filter((b) => !b.data.rejected);
      const list = approvedBoxes.length ? approvedBoxes : all;
      list.forEach((b) => {
        b.data.approved = true;
        b.data.keep = true;
        const key = STORAGE_PLAN[b.sku] || 'A-01-N1';
        b.data.target = key;
        s.boxes.push({ item: b, key });
      });
      s.pending = s.boxes.length;
      // palet a granel para el montacargas
      s.pallet = story.spawnItem('pallet', {
        sku: 'AGU-001', layers: 2, x: -26, z: 25, rot: 0.2,
        data: { keep: true, bulk: true }
      });
      ctx.hud.toast('Tarea de almacenamiento', 'El WMS asignó ubicaciones. Consulta el plan en el terminal WMS.', 'info');
    },

    storagePlan: STORAGE_PLAN,

    stations: {
      wms(s, story) {
        if (!s.planRead) {
          const rows = s.boxes.map((b) => {
            const p = PRODUCT[b.item.sku];
            return [b.item.sku, p.name, p.cat, b.key, 'Nivel ' + b.key.slice(-1)];
          });
          ctx.hud.openDecision({
            kicker: 'WMS · UBICACIÓN DIRIGIDA',
            title: 'Plan de almacenamiento sugerido',
            body: [
              '<p>El WMS calcula la mejor ubicación según rotación, peso, categoría y espacio libre:</p>',
              tableHTML(['SKU', 'Producto', 'Categoría', 'Ubicación', 'Nivel'], rows),
              `<p><b>Ruta sugerida por IA:</b> Pasillo A → Pasillo B → Pasillo C (menor recorrido y agrupación por familia de productos).</p>`,
              `<p>El palet de carga a granel debe ir con el <b>montacargas</b> a la <b>zona de palets</b> señalizada en el almacén a granel.</p>`,
              '<p>Puedes mover el palet tú mismo (mejor puntaje) o solicitar el montacargas automático.</p>'
            ],
            options: [
              { key: 'E', label: 'Confirmar plan y moverlo yo', value: 'manual', cls: 'primary' },
              { key: 'Q', label: 'Solicitar montacargas automático', value: 'agv' }
            ],
            onAnswer: (v) => {
              s.planRead = true;
              s.agv = v === 'agv';
              story.addScore(60, 'Plan de almacenamiento confirmado');
              if (s.agv) {
                story.addScore(40, 'Asistencia automática solicitada');
                ctx.hud.toast('Montacargas automático', 'La unidad asignada se dirige a recoger el palet. La operación se ejecutará sola (puntaje reducido).', 'info');
                ctx.world.npcForklift?.runScript([
                  { goto: { x: -26, z: 28 }, pick: s.pallet },
                  { goto: { x: 36, z: -6 } },
                  { goto: { x: 36, z: -10 }, drop: true }
                ], () => {
                  if (story.s !== s) return;
                  s.palletDone = true;
                  ctx.inventory.put('BULK-P1', 'AGU-001', 24, 99);
                  ctx.refreshWMS();
                  ctx.hud.toast('Montacargas automático', 'Palet ubicado en la zona de palets. Tarea completada.', 'ok');
                  story.addScore(80, 'Palet ubicado (asistido)');
                });
              }
              story.dirty = true;
            }
          });
          return;
        }
        story.generic('wms');
      }
    },

    steps: [
      {
        short: 'Consultar el plan en el WMS',
        text: 'Consultar el plan de almacenamiento sugerido por el WMS',
        hint: 'Terminal WMS, junto a la pared oeste de recepción.',
        onEnter(s, story) { story.setBeacon(POI.WMS_TERMINAL.x, 0, POI.WMS_TERMINAL.z, 0xffb020); },
        done: (s) => s.planRead
      },
      {
        short: 'Guardar las cajas aprobadas',
        text: 'Guardar cada caja en la ubicación indicada por el WMS',
        hint: 'Lleva la caja (F) hasta la estantería indicada y pulsa E para guardarla.',
        onEnter(s, story) {
          const b = s.boxes.find((x) => !x.done);
          if (b) { const p = slotPos(...parseKey(b.key)); story.setBeacon(p.x, 0, p.z, 0xffb020); }
        },
        update(dt, s, story) {
          story.setProgress(s.stored, s.pending, 'Cajas almacenadas');
          const carried = ctx.player.carry;
          if (carried && carried.data.target && story._lastBeaconKey !== carried.data.target) {
            story._lastBeaconKey = carried.data.target;
            const p = slotPos(...parseKey(carried.data.target));
            story.setBeacon(p.x, 0, p.z, 0xffb020);
          }
        },
        done: (s) => s.stored >= s.pending
      },
      {
        short: 'Ubicar el palet con el montacargas',
        text: 'Trasladar el palet de la recepción a la zona de palets del almacén a granel',
        hint: 'Sube al montacargas (E), baja las horquillas con F, insértalas en el palet y recógelo con F. Luego conduce hasta la zona marcada y suéltalo con F.',
        onEnter(s, story) {
          story.setBeacon(-26, 0, 25, 0xff6a3d);
        },
        update(dt, s, story) {
          if (s.palletDone) return;
          const pl = s.pallet;
          const d = Math.hypot(pl.pos.x - palletTarget.x, pl.pos.z - palletTarget.z);
          if (d < palletTarget.r && pl.state === 'world') {
            s.palletDone = true;
            ctx.hud.toast('Palet ubicado', 'Carga a granel guardada en la zona de palets. Inventario actualizado.', 'ok');
            story.addScore(180, 'Palet almacenado correctamente');
            ctx.inventory.put('BULK-P1', 'AGU-001', 24, 99);
            ctx.refreshWMS();
          }
        },
        done: (s) => s.palletDone
      }
    ],

    onStored(item, key, s, story) {
      const rec = s.boxes.find((b) => b.item === item);
      if (!rec || rec.done) return;
      s.stored++;
      rec.done = true;
      const next = s.boxes.find((b) => !b.done);
      if (next) {
        const p = slotPos(...parseKey(next.key));
        story.setBeacon(p.x, 0, p.z, 0xffb020);
      } else {
        story.setBeacon(-26, 0, 25, 0xff6a3d);
      }
      story.setProgress(s.stored, s.pending, 'Cajas almacenadas');
      story.dirty = true;
    },

    onDrop(item, player, s, story) {
      if (item.kind === 'caja') {
        ctx.hud.toast('Almacenamiento', 'Para guardar la caja acércate a la estantería indicada y pulsa E (no la dejes en el suelo).', 'warn');
        return false;
      }
      return false;
    }
  };
}

function parseKey(key) {
  const m = /^([A-Z])-(\d+)-N(\d)$/.exec(key);
  return m ? [m[1], +m[2], +m[3]] : ['A', 1, 1];
}
