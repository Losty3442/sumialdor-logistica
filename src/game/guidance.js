import { POI, ZONES, RACK, slotPos, parseSlot, DESTINOS, YARD } from './layout.js';

const point = (p, label, y = 0) => p && ({ x: p.x, y, z: p.z, label });
export function shelfTarget(key, player) {
  const slot = parseSlot(key);
  if (!slot) return null;
  const p = slotPos(slot.row, slot.bay, slot.level);
  // Mark the accessible aisle, and name the exact bay and level.
  p.x += (player.pos.x < p.x ? -1 : 1) * (RACK.depth / 2 + 0.8);
  return point(p, `Ubicación ${key}`, p.y);
}

export function missionTarget(story) {
  const { ctx, s, step, index } = story;
  const player = ctx.player, carry = player.carry;
  const items = ctx.worldItems;
  const nearest = (list) => list.filter(Boolean).sort((a, b) =>
    Math.hypot(a.pos.x - player.pos.x, a.pos.z - player.pos.z) -
    Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z))[0];
  const pickup = (item, label) => item && point(item.pos, label || `Recoger ${item.sku || item.kind}`);
  const station = (id, label) => point(POI[id], label || POI[id].label || id);
  const pack = () => point({ x: POI.PACK_TABLE.x, z: POI.PACK_TABLE.z + 2 }, 'Mesa de empaque');
  const prep = () => point({ x: POI.PICK_STATION.x, z: POI.PICK_STATION.z + 3 }, 'Validar pedido en preparación');
  const truck = () => point(ctx.vehicles.truck.toWorld(0, -4.2), 'Camión T3 · muelle 3');
  const picking = () => {
    if (carry?.kind !== 'tote') return station('TOTE_STACK', 'Recoger tote vacío');
    const key = story.slotFocusKey();
    return key ? shelfTarget(key, player) : prep();
  };
  const dispatch = (pkg, order, classified = pkg?.data.bayOk, verified = pkg?.data.verified) => {
    if (!pkg) return null;
    if (pkg.state === 'world' && carry !== pkg && !verified) return pickup(pkg);
    if (!classified) {
      const bay = DESTINOS.find(b => b.dest === order?.dest);
      return point(bay, `${bay?.bay} · ${order?.dest}`);
    }
    return verified ? truck() : point(ctx.world.dispatchZone, 'Verificar bulto en despacho');
  };
  if (index === 0 && step === 2) return carry?.kind === 'caja'
    ? point(ZONES.REC_DROP, 'Depositar caja en recepción')
    : pickup(nearest(items.filter(i => i.kind === 'caja' && i.state === 'world' && !i.data.received)));
  if (index === 1 && step === 0) return carry?.kind === 'caja' && !carry.data.inspected
    ? station('INSPECT_DROP', 'Inspeccionar caja')
    : pickup(nearest(items.filter(i => i.kind === 'caja' && i.state === 'world' && !i.data.inspected)));
  if (index === 2) {
    if (step === 0) return station('WMS_TERMINAL');
    if (step === 1) {
      if (carry?.kind === 'caja') return shelfTarget(carry.data.target || story.storageTarget(carry.sku), player);
      return pickup(nearest(s.boxes.filter(b => !b.done && b.item.state === 'world').map(b => b.item)), 'Recoger caja para almacenar');
    }
    if (step === 2 && !s.palletDone) {
      if (s.agv) return pickup(s.pallet, 'Palet · traslado automático');
      if (!player.inVehicle) return point(ctx.vehicles.forklift.pos, 'Subir al montacargas · E');
      return ctx.vehicles.forklift.load?.item === s.pallet
        ? point({ x: 36, z: -10 }, 'Depositar palet en almacén a granel · F')
        : pickup(s.pallet, 'Recoger palet · bajar horquillas con F');
    }
  }
  if (index === 3 && step === 2) return picking();
  if (index === 4) {
    const order = s.order ? `${s.order.id} · ${s.order.client}` : 'asignado';
    if (step === 0) return carry === s.toteLeft
      ? point({ x: POI.PACK_TABLE.x, z: POI.PACK_TABLE.z + 2 }, `Empacar ${order}`)
      : pickup(s.toteLeft, `Recoger tote ${order}`);
    if (step === 1) return station('LABEL_PRINTER', `Etiquetar pedido ${order}`);
    if (step === 2) return pickup(s.pkg, `Recoger paquete etiquetado ${order}`);
  }
  if (index === 5 && (step === 1 || step === 2)) return dispatch(s.pkg, s.order, s.classified, s.verified);
  if (index === 6 && (step === 1 || step === 3)) return !player.inVehicle ? truck()
    : point(step === 1 ? YARD.destination : { x: 14, z: 37.2 }, step === 1 ? 'Cliente · entrega' : 'Regresar al muelle 3');
  if (index === 7) {
    if (step === 1) return picking();
    if (step === 2) {
      const order = s.orderList.find(o => !s.labeled[o.id]);
      if (!order) return null;
      if (s.packed[order.id]) return station('LABEL_PRINTER', 'Imprimir etiqueta');
      if (carry?.kind === 'tote' && s.prep[carry.data.orderId]) return pack();
      return pickup(items.find(i => i.kind === 'tote' && i.state === 'world' && s.prep[i.data.orderId] && !s.packed[i.data.orderId]), 'Recoger tote validado') || pack();
    }
    if (step === 3) {
      const pkg = carry?.kind === 'paquete' ? carry : items.find(i => i.kind === 'paquete' && !s.loaded[i.data.orderId]);
      return dispatch(pkg, pkg && ctx.orders.get(pkg.data.orderId));
    }
    if (step === 4) return !player.inVehicle && Math.hypot(ctx.vehicles.truck.pos.x - YARD.destination.x, ctx.vehicles.truck.pos.z - YARD.destination.z) > 15
      ? truck() : point(YARD.destination, 'Cliente · confirmar entregas');
    if (step === 5) return Math.hypot(ctx.vehicles.truck.pos.x - 14, ctx.vehicles.truck.pos.z - 37.2) < 10
      ? station('TMS_CONSOLE', 'Cerrar jornada en TMS') : (!player.inVehicle ? truck() : point({ x: 14, z: 37.2 }, 'Regresar al CEDIS'));
  }
  return null;
}
