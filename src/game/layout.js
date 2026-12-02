/* =========================================================================
   LAYOUT DEL CENTRO DE DISTRIBUCIÓN — todas las coordenadas del mundo.
   Los planos, las misiones y la IA leen de aquí, así nada se desincroniza.
   Ejes: +X = este, +Z = sur, +Y = altura. 1 unidad = 1 metro.
   ========================================================================= */

export const WH = { minX: -44, maxX: 44, minZ: -32, maxZ: 32, wallH: 10, wallT: 0.5 };

export const DOCKS = [
  { id: 'M1', x: -34, z: WH.maxZ, tipo: 'recepcion', truck: 'T1', label: 'MUELLE 1 · RECEPCIÓN' },
  { id: 'M2', x: -22, z: WH.maxZ, tipo: 'recepcion', truck: 'T2', label: 'MUELLE 2 · RECEPCIÓN' },
  { id: 'M3', x: 14, z: WH.maxZ, tipo: 'despacho', truck: 'T3', label: 'MUELLE 3 · DESPACHO' },
  { id: 'M4', x: 24, z: WH.maxZ, tipo: 'despacho', truck: 'T4', label: 'MUELLE 4 · DESPACHO' }
];

export const ZONES = {
  RECEPCION: { x: -30, z: 20, w: 26, d: 16, label: 'ZONA DE RECEPCIÓN' },
  REC_DROP: { x: -28, z: 22, r: 6.5 },
  INSPECCION: { x: -36, z: 5, w: 16, d: 12, label: 'INSPECCIÓN / CALIDAD' },
  PREPARACION: { x: -26, z: -10, w: 22, d: 14, label: 'PREPARACIÓN DE PEDIDOS' },
  ALMACEN: { x: 4, z: -12, w: 20, d: 20, label: 'ÁREA DE ALMACENAMIENTO' },
  PACKING: { x: -32, z: -27, w: 22, d: 10, label: 'EMPAQUETADO Y ETIQUETADO' },
  CLASIFICACION: { x: 21, z: -12, w: 16, d: 16, label: 'CLASIFICACIÓN' },
  DESPACHO: { x: 24, z: 6, w: 32, d: 16, label: 'DESPACHO' },
  BULK: { x: 36, z: -19, w: 14, d: 22, label: 'ALMACÉN A GRANEL (PALLETS)' },
  OFICINA: { x: 39, z: 22, w: 10, d: 12, label: 'OFICINA DE SUPERVISIÓN' }
};

/* --------- Estaciones y puntos operativos --------- */
export const POI = {
  WMS_TERMINAL: { x: -42.2, z: 24, yaw: Math.PI / 2, label: 'Terminal WMS' },
  REC_INSPECT_BELT: { x: -42, z: 20 },       // entrada de cinta recepción→inspección
  INSPECT_TABLE: { x: -36, z: 4 },
  INSPECT_DROP: { x: -33, z: 2, r: 4 },
  INCIDENT_BIN: { x: -42, z: -2 },
  RFID_PORTAL: { x: -40, z: 12 },
  PICK_STATION: { x: -26, z: -10, r: 5 },     // mesa de preparación
  TOTE_STACK: { x: -40, z: -10, r: 3.5 },
  PACK_TABLE: { x: -34, z: -27, r: 5 },
  LABEL_PRINTER: { x: -25, z: -25 },
  BOX_STACK: { x: -42.5, z: -24, r: 3.5 },
  SORT_TABLE: { x: 20, z: -10, r: 5 },
  TMS_CONSOLE: { x: 36.5, z: 22, yaw: -Math.PI / 2 },
  IOT_SENSOR: { x: 12, z: -6, r: 3 },        // sensor IoT en rack C
  FORKLIFT_PARK: { x: 25, z: -21, yaw: Math.PI },
  DRIVER_T1: { x: -34, z: 41 },
  PLAYER_START: { x: -32, z: 26, yaw: Math.PI },
  TOTE_CART: { x: -36, z: -8 }
};

/* --------- Estanterías de almacenamiento (3 filas × 8 cuerpos × 3 niveles) --------- */
export const RACK = {
  rows: [{ id: 'A', x: -4 }, { id: 'B', x: 4 }, { id: 'C', x: 12 }],
  z0: -20, bayLen: 2, bays: 8,
  levels: [0.45, 1.7, 2.95],
  depth: 2.4, width: 15.6, height: 3.65
};

export function slotKey(row, bay, level) {
  return `${row}-${String(bay).padStart(2, '0')}-N${level}`;
}

export function slotPos(row, bay, level) {
  const r = RACK.rows.find((x) => x.id === row) || RACK.rows[0];
  return {
    x: r.x,
    y: RACK.levels[(level || 1) - 1] + 0.3,
    z: RACK.z0 + (bay - 0.5) * RACK.bayLen
  };
}

export function parseSlot(key) {
  const m = /^([A-Z])-(\d+)-N(\d)$/.exec(key);
  if (!m) return null;
  return { row: m[1], bay: +m[2], level: +m[3] };
}

/* --------- Muelles de despacho por destino --------- */
export const DESTINOS = [
  { dest: 'Norte', bay: 'BAHÍA 1', x: 14, z: 8, color: 0x2f8fff },
  { dest: 'Sur', bay: 'BAHÍA 2', x: 20, z: 8, color: 0x2fbf5f },
  { dest: 'Este', bay: 'BAHÍA 3', x: 26, z: 8, color: 0xff9f1a },
  { dest: 'Oeste', bay: 'BAHÍA 4', x: 32, z: 8, color: 0xb04fd8 }
];

/* --------- Exteriores --------- */
export const YARD = {
  apronZ0: 32, apronZ1: 48,
  roadZ: 54, roadW: 13,
  highwayX: 64, highwayW: 14,
  gateX: 52,
  parking: { x: -58, z: 41, w: 22, d: 12 },
  destination: { x: 64, z: 160, r: 9 }
};

/* --------- Cintas transportadoras --------- */
export const BELTS = [
  {
    id: 'REC',
    label: 'Cinta recepción → inspección',
    width: 1.5,
    points: [[-42, 20], [-42, 8], [-34, 8], [-34, 5]]
  },
  {
    id: 'MAIN',
    label: 'Cinta principal empaque → clasificación',
    width: 1.6,
    points: [[-22, -27], [20, -27], [20, -12]]
  }
];

export const DOOR_MAIN = { x: -44, z: 28 }; // puerta peatonal oeste
