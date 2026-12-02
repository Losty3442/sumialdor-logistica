/* =========================================================================
   CONSTRUCCIÓN DEL MUNDO 3D — Centro de Distribución UnpLog
   Planta de 88 × 64 m + patio de maniobras, carreteras y zona de reparto.
   ========================================================================= */
import * as THREE from 'three';
import {
  concreteTex, asphaltTex, grassTex, corrugatedTex, metalPanelTex, hazardTex,
  signTex, concreteTex as conc, rackTagTex
} from '../core/textures.js';
import * as P from './props.js';
import { WH, DOCKS, ZONES, POI, RACK, DESTINOS, YARD, BELTS, slotPos, slotKey } from '../game/layout.js';
import { NPC, routineFor } from '../characters/npc.js';
import { makeHuman } from '../characters/human.js';
import { NPCForklift } from '../vehicles/vehicles.js';
import { PRODUCT } from '../game/data.js';
import { fmtTime } from '../core/utils.js';

function rep(tex, rx, ry) {
  const t = tex.clone();
  t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

const M = (color, rough = 0.8, metal = 0.05, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

/* ------------------------------------------------------------------------- */
export function buildWorld(ctx) {
  const { scene, colliders } = ctx;
  const W = {
    updatables: [], belts: [], npcs: [], npcVehicles: [], trucks: {}, vehicles: {},
    shelfModels: new Map(), stations: {}, monitors: {}, points: {}, decos: []
  };

  const place = (obj, x, z, yaw = 0, y = 0, { collide = true, tag = '' } = {}) => {
    obj.group.position.set(x, y, z);
    obj.group.rotation.y = yaw;
    obj.group.traverse((o) => { if (o.isMesh) o.updateMatrixWorld(); });
    scene.add(obj.group);
    if (collide && obj.colliders) {
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      for (const c of obj.colliders) {
        const cx = x + c.x * cos + c.z * sin;
        const cz = z - c.x * sin + c.z * cos;
        const sx = Math.abs(c.sx * cos) + Math.abs(c.sz * sin);
        const sz = Math.abs(c.sx * sin) + Math.abs(c.sz * cos);
        colliders.addBox(cx, cz, sx, sz, { minY: (c.minY ?? 0) + y, maxY: (c.maxY ?? 4) + y, tag: c.tag || tag });
      }
    }
    return obj.group;
  };

  /* ===================== 1. TERRENO Y EXTERIORES ===================== */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), M(0xffffff, 0.95, 0, { map: rep(grassTex(), 220, 220) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  ground.userData.noCollide = true;
  scene.add(ground);

  // Pavimento del patio de maniobras
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(160, 26), M(0xffffff, 0.92, 0, { map: rep(asphaltTex(), 40, 7) }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-8, -0.005, 41);
  apron.receiveShadow = true;
  apron.userData.noCollide = true;
  scene.add(apron);

  // Carretera principal
  const road = new THREE.Mesh(new THREE.PlaneGeometry(320, YARD.roadW), M(0xffffff, 0.9, 0, { map: rep(asphaltTex(), 80, 3) }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(-20, 0, YARD.roadZ);
  road.receiveShadow = true;
  road.userData.noCollide = true;
  scene.add(road);
  // Autopista al destino
  const hw = new THREE.Mesh(new THREE.PlaneGeometry(YARD.highwayW, 200), M(0xffffff, 0.9, 0, { map: rep(asphaltTex(), 4, 50) }));
  hw.rotation.x = -Math.PI / 2;
  hw.position.set(YARD.highwayX, 0.002, 130);
  hw.receiveShadow = true;
  hw.userData.noCollide = true;
  scene.add(hw);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf0e9c8 });
  const dash = (x0, z0, x1, z1, w = 0.22, dashLen = 3, gap = 3.6, y = 0.02) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const n = Math.floor(len / (dashLen + gap));
    for (let i = 0; i < n; i++) {
      const t = i * (dashLen + gap) + dashLen / 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, dashLen), lineMat);
      m.rotation.set(-Math.PI / 2, 0, yaw);
      m.position.set(x0 + (dx / len) * t, y, z0 + (dz / len) * t);
      m.userData.noCollide = true;
      scene.add(m);
    }
  };
  dash(-150, YARD.roadZ, 130, YARD.roadZ);
  dash(YARD.highwayX, 56, YARD.highwayX, 240);
  // Borde de vereda junto a la nave
  const curb = new THREE.Mesh(new THREE.BoxGeometry(150, 0.16, 0.4), M(0xc9cfd4, 0.85));
  curb.position.set(-10, 0.08, 49.4);
  curb.userData.noCollide = true;
  scene.add(curb);

  /* Zona de entrega (cliente) */
  const dest = new THREE.Group();
  const destSlab = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), M(0xffffff, 0.9, 0, { map: rep(asphaltTex(), 9, 7) }));
  destSlab.rotation.x = -Math.PI / 2;
  destSlab.position.set(YARD.destination.x + 8, 0.01, YARD.destination.z + 4);
  destSlab.receiveShadow = true;
  destSlab.userData.noCollide = true;
  dest.add(destSlab);
  const store = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 14), M(0xd8dde2, 0.75, 0.1, { map: rep(corrugatedTex('#dfe4e9'), 6, 3) }));
  store.position.set(YARD.destination.x + 16, 4, YARD.destination.z + 14);
  store.castShadow = true;
  dest.add(store);
  const storeGlass = new THREE.Mesh(new THREE.BoxGeometry(19, 1.6, 0.2), M(0x2a3a46, 0.15, 0.4));
  storeGlass.position.set(YARD.destination.x + 16, 5.6, YARD.destination.z + 6.9);
  dest.add(storeGlass);
  const storeSign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2), new THREE.MeshStandardMaterial({ map: signTex('CLIENTE', { sub: 'Zona de entrega Norte', bg: '#0b3a63', w: 512, h: 160 }), roughness: 0.6 }));
  storeSign.position.set(YARD.destination.x + 16, 7.4, YARD.destination.z + 6.95);
  dest.add(storeSign);
  scene.add(dest);
  colliders.addBox(YARD.destination.x + 16, YARD.destination.z + 14, 20, 14, { minY: 0, maxY: 8, tag: 'cliente' });

  /* Vallas perimetrales del predio */
  [
    P.makeFenceRun(-70, 30, -70, 62),
    P.makeFenceRun(-70, 62, 52, 62),
    P.makeFenceRun(-70, 30, -46, 30),
    // cerco este con abertura en el portón (x=52, z 34–46)
    P.makeFenceRun(52, 30, 52, 34),
    P.makeFenceRun(52, 46, 52, 62),
    P.makeFenceRun(52, 62, 57, 62)
  ].forEach((f) => place(f, 0, 0, 0));

  /* Estacionamiento */
  const parkBase = new THREE.Mesh(new THREE.PlaneGeometry(YARD.parking.w, YARD.parking.d), M(0xffffff, 0.92, 0, { map: rep(asphaltTex(), 6, 4) }));
  parkBase.rotation.x = -Math.PI / 2;
  parkBase.position.set(YARD.parking.x, 0.005, YARD.parking.z);
  parkBase.receiveShadow = true;
  parkBase.userData.noCollide = true;
  scene.add(parkBase);
  const carColors = [0xc0392b, 0x2b6cb0, 0xe8eef2, 0x2fbf5f, 0xf2c500, 0x8d959c];
  for (let i = 0; i < 6; i++) {
    const car = P.makeCar({ color: carColors[i % carColors.length] });
    place(car, YARD.parking.x - 8 + (i % 3) * 8, YARD.parking.z - 3 + Math.floor(i / 3) * 6, 0);
  }
  // Árboles y postes
  const treePositions = [[-76, 36], [-76, 52], [-60, 68], [-30, 70], [0, 72], [30, 70], [56, 40], [56, 56], [80, 60], [80, 90], [40, 250], [90, 250], [46, 200], [84, 200]];
  treePositions.forEach(([x, z]) => place(P.makeTree(), x, z, 0));
  [[-70, 63], [0, 63], [46, 63], [74, 90], [74, 140], [74, 200], [30, 63], [-40, 63]].forEach(([x, z]) => {
    const l = P.makeStreetLight({});
    place(l, x, z, x > 60 ? Math.PI / 2 : 0);
    const glow = new THREE.PointLight(0xffe0a8, 12, 26, 2);
    glow.position.set(x, 7.7, z);
    scene.add(glow);
  });
  // Cartel de la empresa
  const billboard = new THREE.Group();
  const bbBoard = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), new THREE.MeshStandardMaterial({ map: signTex('UnpLog', { sub: 'Centro de Distribución · Logística Inteligente', bg: '#07283d', w: 1024, h: 320 }), roughness: 0.6 }));
  bbBoard.position.set(0, 7, 0);
  billboard.add(bbBoard);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), M(0x8d959c, 0.5, 0.7));
    leg.position.set(s * 6, 3.5, -0.2);
    billboard.add(leg);
  }
  place({ group: billboard, colliders: [{ x: -6, z: -0.2, sx: 0.6, sz: 0.6, minY: 0, maxY: 7 }, { x: 6, z: -0.2, sx: 0.6, sz: 0.6, minY: 0, maxY: 7 }] }, 24, 66, Math.PI);

  /* Portón de acceso */
  const gate = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), M(0xf2c500, 0.5, 0.5));
    post.position.set(52, 3, 40 + s * 6);
    gate.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 12), M(0xf2c500, 0.5, 0.5));
  beam.position.set(52, 6, 40);
  gate.add(beam);
  const gSign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.6), new THREE.MeshStandardMaterial({ map: signTex('ACCESO DE VEHÍCULOS', { sub: 'Máx. 15 km/h', bg: '#0d2b45', w: 512, h: 128 }), roughness: 0.6, side: THREE.DoubleSide }));
  gSign.position.set(52, 4.6, 40);
  gate.add(gSign);
  scene.add(gate);

  /* ===================== 2. NAVE INDUSTRIAL ===================== */
  const floorTex = rep(concreteTex('#8f9498'), 22, 16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(WH.maxX - WH.minX, WH.maxZ - WH.minZ), M(0xffffff, 0.9, 0, { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((WH.minX + WH.maxX) / 2, 0.01, (WH.minZ + WH.maxZ) / 2);
  floor.receiveShadow = true;
  floor.userData.noCollide = true;
  scene.add(floor);

  // Zócalo perimetral
  const wallMat = M(0xdde3e8, 0.7, 0.15, { map: rep(corrugatedTex('#e2e7eb'), 30, 3) });
  const baseMat = M(0x9aa2a8, 0.85, 0.05, { map: metalPanelTex('#9aa2a8') });
  const wallH = WH.wallH, T = WH.wallT;

  const addWall = (x, z, sx, sz, h = wallH, y = 0) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.4, sz), baseMat);
    base.position.set(x, y + 0.7, z);
    base.castShadow = true; base.receiveShadow = true;
    scene.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(sx, h - 1.4, sz), wallMat);
    top.position.set(x, y + 1.4 + (h - 1.4) / 2, z);
    top.castShadow = true; top.receiveShadow = true;
    scene.add(top);
    const band = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.04, 0.9, sz + 0.04), M(0x2b3d4d, 0.5, 0.3, { emissive: 0x0d1c26, emissiveIntensity: 0.6 }));
    band.position.set(x, 5.4, z);
    scene.add(band);
    colliders.addBox(x, z, sx, sz, { minY: y, maxY: y + h, tag: 'muro' });
  };

  // Muro sur con aberturas de muelle
  const openings = DOCKS.map((d) => [d.x - 2.6, d.x + 2.6]).sort((a, b) => a[0] - b[0]);
  let cursor = WH.minX;
  for (const [a, b] of openings) {
    if (a - cursor > 0.2) addWall((cursor + a) / 2, WH.maxZ, a - cursor, T);
    // dintel sobre la puerta
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(b - a, wallH - 6.2, T), wallMat);
    lintel.position.set((a + b) / 2, 6.2 + (wallH - 6.2) / 2, WH.maxZ);
    lintel.castShadow = true;
    scene.add(lintel);
    cursor = b;
  }
  if (WH.maxX - cursor > 0.2) addWall((cursor + WH.maxX) / 2, WH.maxZ, WH.maxX - cursor, T);

  addWall((WH.minX + WH.maxX) / 2, WH.minZ, WH.maxX - WH.minX, T);       // norte
  addWall(WH.minX, 0, T, WH.maxZ - WH.minZ);                             // oeste
  addWall(WH.maxX, 0, T, WH.maxZ - WH.minZ);                             // este

  // Puerta peatonal oeste
  const pedDoor = new THREE.Mesh(new THREE.BoxGeometry(T + 0.1, 2.4, 2.2), M(0x2f6bb0, 0.6, 0.3));
  pedDoor.position.set(WH.minX, 1.2, 28);
  pedDoor.userData.noCollide = true;
  scene.add(pedDoor);
  const pedSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.8), new THREE.MeshStandardMaterial({ map: signTex('SALIDA', { bg: '#146b3a', w: 256, h: 96 }), roughness: 0.6, side: THREE.DoubleSide }));
  pedSign.position.set(WH.minX - 0.3, 3.0, 28);
  pedSign.rotation.y = -Math.PI / 2;
  scene.add(pedSign);

  // Estructura de techo: cerchas y correas (sin losa opaca = luz natural)
  const trussMat = M(0x6d7780, 0.5, 0.6);
  for (let x = WH.minX + 8; x <= WH.maxX - 6; x += 8) {
    for (let z = WH.minZ + 6; z <= WH.maxZ - 4; z += 10) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, wallH, 0.5), M(0xb8c0c6, 0.5, 0.5));
      col.position.set(x, wallH / 2, z);
      col.castShadow = true;
      scene.add(col);
      colliders.addBox(x, z, 0.6, 0.6, { minY: 0, maxY: wallH, tag: 'columna' });
    }
  }
  for (let x = WH.minX + 4; x <= WH.maxX - 4; x += 8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, WH.maxZ - WH.minZ), trussMat);
    beam.position.set(x, wallH - 0.4, 0);
    scene.add(beam);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, WH.maxZ - WH.minZ), trussMat);
    beam2.position.set(x + 1.6, wallH - 1.1, 0);
    scene.add(beam2);
  }
  for (let z = WH.minZ + 4; z <= WH.maxZ - 4; z += 8) {
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(WH.maxX - WH.minX, 0.22, 0.22), trussMat);
    purlin.position.set(0, wallH - 0.9, z);
    scene.add(purlin);
  }
  // Paneles translúcidos + luminarias LED
  for (let x = WH.minX + 12; x < WH.maxX - 6; x += 16) {
    for (let z = WH.minZ + 8; z < WH.maxZ - 6; z += 16) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
      pane.rotation.x = Math.PI / 2;
      pane.position.set(x, wallH - 0.15, z);
      scene.add(pane);
      const led = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
      led.position.set(x, wallH - 1.3, z + 4);
      scene.add(led);
      const pl = new THREE.PointLight(0xfff0d0, 9, 30, 2);
      pl.position.set(x, wallH - 1.6, z + 4);
      scene.add(pl);
    }
  }
  const sun = new THREE.PointLight(0xffffff, 6, 90, 2);
  sun.position.set(0, wallH - 2, 4);
  scene.add(sun);

  /* ===================== 3. SEÑALÉTICA Y PINTURA DE PISO ===================== */
  const zonePaint = (z, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.d), M(color, 0.95, 0, { transparent: true, opacity: 0.16, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(z.x, 0.014, z.z);
    m.userData.noCollide = true;
    scene.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(z.w, z.d)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    e.rotation.x = -Math.PI / 2;
    e.position.set(z.x, 0.016, z.z);
    scene.add(e);
    const dec = P.makeFloorDecal({ text: z.label, color: '#ffffff', w: Math.min(z.w * 0.8, 12), h: 1.6, x: z.x, z: z.z - z.d / 2 + 1.4 });
    scene.add(dec);
  };
  zonePaint(ZONES.RECEPCION, 0x2fbf5f);
  zonePaint(ZONES.INSPECCION, 0x2f8fff);
  zonePaint(ZONES.PREPARACION, 0xffb020);
  zonePaint(ZONES.ALMACEN, 0x8d959c);
  zonePaint(ZONES.PACKING, 0xb04fd8);
  zonePaint(ZONES.CLASIFICACION, 0x00c2d1);
  zonePaint(ZONES.DESPACHO, 0xff6a3d);
  zonePaint(ZONES.BULK, 0xa0a8b0);

  // Franjas de seguridad en los muelles
  const hazTex = hazardTex();
  DOCKS.forEach((d) => {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 0.9), M(0xffffff, 0.9, 0, { map: rep(hazTex, 4, 1) }));
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(d.x, 0.018, WH.maxZ - 1.2);
    stripe.userData.noCollide = true;
    scene.add(stripe);
    const numberSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.0), new THREE.MeshStandardMaterial({ map: signTex(d.label, { bg: d.tipo === 'recepcion' ? '#146b3a' : '#a8410f', w: 512, h: 140 }), roughness: 0.6 }));
    numberSign.position.set(d.x, 5.4, WH.maxZ - 0.35);
    numberSign.rotation.y = Math.PI;
    numberSign.userData.noCollide = true;
    scene.add(numberSign);
  });

  // Pasillos peatonales pintados
  const aislePaint = (x, z0, z1) => {
    const len = z1 - z0;
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.14, len), M(0xf6d743, 0.95, 0, { transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
      l.rotation.x = -Math.PI / 2;
      l.position.set(x + s * 1.3, 0.018, (z0 + z1) / 2);
      l.userData.noCollide = true;
      scene.add(l);
    }
  };
  aislePaint(0, RACK.z0 - 1, -3);
  aislePaint(8, RACK.z0 - 1, -3);
  aislePaint(-8, RACK.z0 - 1, -3);
  aislePaint(16, RACK.z0 - 1, -3);
  // Escaleras de paso / cruces
  [[0, -2.2], [8, -2.2], [-8, -2.2]].forEach(([x, z]) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), M(0xffffff, 0.95, 0, { transparent: true, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }));
    c.rotation.x = -Math.PI / 2;
    c.position.set(x, 0.02, z);
    c.userData.noCollide = true;
    scene.add(c);
  });
  // Señales de seguridad murales
  const wallSigns = [
    { t: 'USO OBLIGATORIO DE CASCO', s: 'Seguridad industrial', bg: '#1b5f9e', x: -43.6, z: 2, ry: Math.PI / 2 },
    { t: 'ZONA DE MONTACARGAS', s: 'Precaución', bg: '#c9a227', x: -43.6, z: -18, ry: Math.PI / 2 },
    { t: 'SALIDA DE EMERGENCIA', s: 'Mantenga libre', bg: '#146b3a', x: 43.6, z: 0, ry: -Math.PI / 2 },
    { t: 'NO BLOQUEAR MUELLE', s: 'Operación 24/7', bg: '#a8410f', x: 12, z: 31.6, ry: Math.PI }
  ];
  wallSigns.forEach((s) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), new THREE.MeshStandardMaterial({ map: signTex(s.t, { sub: s.s, bg: s.bg, w: 512, h: 160 }), roughness: 0.6 }));
    m.position.set(s.x, 3.4, s.z);
    m.rotation.y = s.ry;
    m.userData.noCollide = true;
    scene.add(m);
  });

  /* ===================== 4. ESTANTERÍAS Y ALMACENAMIENTO ===================== */
  RACK.rows.forEach((row) => {
    const r = P.makeRackRow({ bays: RACK.bays, bayLen: RACK.bayLen, levels: RACK.levels, depth: RACK.depth, height: RACK.height });
    place(r, row.x, RACK.z0 + (RACK.bays * RACK.bayLen) / 2, 0);
    const tags1 = P.makeRackTags(row.id, RACK.bays, RACK.bayLen, RACK.levels);
    tags1.position.set(row.x, 0, RACK.z0 + (RACK.bays * RACK.bayLen) / 2);
    scene.add(tags1);
    const tags2 = P.makeRackTags(row.id, RACK.bays, RACK.bayLen, RACK.levels);
    tags2.rotation.y = Math.PI;
    tags2.position.set(row.x, 0, RACK.z0 + (RACK.bays * RACK.bayLen) / 2);
    scene.add(tags2);
    // Cabecera de pasillo
    const head = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.9), new THREE.MeshStandardMaterial({ map: signTex('PASILLO ' + row.id, { bg: '#0d2b45', w: 512, h: 200 }), roughness: 0.6, side: THREE.DoubleSide }));
    head.position.set(row.x, 4.2, RACK.z0 - 0.4);
    scene.add(head);
  });

  /* Interacciones de cada ubicación de estantería (guardar caja / recoger unidad / consultar) */
  RACK.rows.forEach((row) => {
    for (let bay = 1; bay <= RACK.bays; bay++) {
      for (let level = 1; level <= RACK.levels.length; level++) {
        const key = slotKey(row.id, bay, level);
        const p = slotPos(row.id, bay, level);
        ctx.interactions.add({
          id: 'slot_' + key,
          pos: new THREE.Vector3(p.x, 1.25, p.z),
          radius: level === 3 ? 2.6 : 2.9,
          priority: () => ((ctx.story.slotFocusKey?.() === key) ? 15 : (level === 1 ? 3 : level === 2 ? 2 : 1)),
          label: () => ctx.story.slotLabel(key),
          sub: () => ctx.story.slotSub(key),
          enabled: () => ctx.story.slotEnabled(key),
          action: () => ctx.story.use('shelf:' + key)
        });
      }
    }
  });

  /** Sincroniza los bultos visibles de una ubicación con el inventario */
  W.syncSlot = (key) => {
    const prev = W.shelfModels.get(key);
    if (prev) { prev.forEach((m) => { m.parent?.remove(m); }); W.shelfModels.delete(key); }
    const slot = ctx.inventory.get(key);
    if (!slot || slot.qty <= 0) return;
    const pos = slotPos(slot.row, slot.bay, slot.level);
    const n = slot.qty > 10 ? 3 : slot.qty > 4 ? 2 : 1;
    const list = [];
    for (let i = 0; i < n; i++) {
      const b = P.makeBox({ w: 0.52, h: 0.4, d: 0.46, sku: slot.sku, label: i === 0 });
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 0.56;
      b.group.position.set(pos.x, pos.y - 0.3, pos.z + off);
      b.group.rotation.y = (i % 2 ? 0.06 : -0.05);
      scene.add(b.group);
      list.push(b.group);
    }
    W.shelfModels.set(key, list);
  };

  /* ===================== 5. ALMACÉN A GRANEL (PALLETS) ===================== */
  [33, 40].forEach((x) => {
    const pr = P.makePalletRack({ bays: 6, bayLen: 2.6, h: 4.4 });
    place(pr, x, -19, 0);
    for (let b = 0; b < 6; b++) {
      for (const y of [0, 2.05]) {
        if ((b + (y ? 1 : 0)) % 3 === 0) continue;
        const skus = ['ARR-001', 'AGU-001', 'GAS-001', 'ACE-001', 'DET-001'];
        const load = P.makePalletLoad(skus[(b + (y ? 2 : 0)) % skus.length], 2);
        load.group.position.set(x, y, -19 - 7.8 + (b + 0.5) * 2.6);
        scene.add(load.group);
      }
    }
  });
  // Pallets sueltos en el área
  [[24, -14], [27, -10], [30, -6]].forEach(([x, z], i) => {
    const pl = P.makePalletLoad(['AGU-001', 'GAS-001', 'ARR-001'][i], 2);
    place(pl, x, z, i * 0.3);
  });
  // Zona marcada para dejar palets (destino del montacargas)
  scene.add(P.makeZoneMark({ text: 'ZONA PALETS', color: '#ffb020', w: 5, h: 5, x: 36, z: -10 }));
  W.palletDropZone = { x: 36, z: -10, r: 3.6 };

  /* ===================== 6. RECEPCIÓN / INSPECCIÓN ===================== */
  // Terminal WMS con monitor grande
  const wmsDesk = P.makeTable({ w: 2.6, d: 1.0, h: 1.0, top: 0x3a4249 });
  place(wmsDesk, -42, 24, Math.PI / 2);
  const wmsMon = P.makeMonitor({ kind: 'wms', lines: [], title: 'WMS · Recepción', w: 1.7, h: 1.05, y: 1.75 });
  wmsMon.group.position.set(-42.2, 0, 24);
  wmsMon.group.rotation.y = Math.PI / 2;
  wmsMon.group.scale.setScalar(1.35);
  scene.add(wmsMon.group);
  W.monitors.wms = wmsMon.group.userData.monitor;
  ctx.refreshWMS = () => P.updateMonitor(W.monitors.wms, 'wms', wmsLines(ctx), 'WMS · Recepción');
  ctx.refreshWMS();

  // Mesa de inspección + balanza
  const inspTable = P.makeTable({ w: 5.0, d: 1.6, h: 0.95, top: 0x4f5a63 });
  place(inspTable, POI.INSPECT_TABLE.x, POI.INSPECT_TABLE.z, 0);
  const scale = P.makeScale();
  place(scale, POI.INSPECT_TABLE.x + 3.2, POI.INSPECT_TABLE.z, 0);
  scene.add(P.makeZoneMark({ text: 'INSPECCIÓN', color: '#2f8fff', w: 6, h: 5, x: POI.INSPECT_DROP.x, z: POI.INSPECT_DROP.z }));
  // Contenedor de incidencias
  const bin = P.makeCrate({ w: 1.4, h: 0.9, d: 1.4 });
  const binMat = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.0, 1.45), M(0xb03030, 0.7, 0.2));
  binMat.position.y = 0.5;
  place({ group: binMat, colliders: [{ x: 0, z: 0, sx: 1.5, sz: 1.5, minY: 0, maxY: 1.0, tag: 'incidencias' }] }, POI.INCIDENT_BIN.x, POI.INCIDENT_BIN.z, 0);
  const binSign = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.7), new THREE.MeshStandardMaterial({ map: signTex('INCIDENCIAS', { bg: '#8e2020', w: 256, h: 96 }), roughness: 0.6 }));
  binSign.position.set(POI.INCIDENT_BIN.x, 1.7, POI.INCIDENT_BIN.z);
  binSign.userData.noCollide = true;
  scene.add(binSign);
  // Pórtico RFID
  const portal = P.makeRFIDPortal({});
  place(portal, POI.RFID_PORTAL.x, POI.RFID_PORTAL.z, 0);
  W.points.rfidPortal = { x: POI.RFID_PORTAL.x, z: POI.RFID_PORTAL.z };

  /* ===================== 7. PREPARACIÓN Y EMPAQUE ===================== */
  const prepTable = P.makeTable({ w: 4.0, d: 1.4, h: 0.95, top: 0x5b6470 });
  place(prepTable, POI.PICK_STATION.x, POI.PICK_STATION.z, 0);
  scene.add(P.makeZoneMark({ text: 'PREPARACIÓN', color: '#ffb020', w: 7, h: 5, x: POI.PICK_STATION.x, z: POI.PICK_STATION.z + 3 }));
  // Carrito y pilas de totes
  const cart = P.makeCart();
  place(cart, POI.TOTE_CART.x, POI.TOTE_CART.z, 0.4);
  W.toteStack = [];
  for (let i = 0; i < 4; i++) {
    const t = P.makeTote({ color: [0x1f6fb2, 0xd97706, 0x2fbf5f, 0x8d959c][i] });
    place(t, POI.TOTE_STACK.x, POI.TOTE_STACK.z + (i - 1.5) * 0.8, 0);
    W.toteStack.push(t.group);
  }
  // Mesa de empaque + impresora + pila de cajas
  const packTable = P.makeTable({ w: 5.5, d: 1.6, h: 0.95, top: 0x59636d });
  place(packTable, POI.PACK_TABLE.x, POI.PACK_TABLE.z, 0);
  const printer = P.makeLabelPrinter();
  place(printer, POI.LABEL_PRINTER.x, POI.LABEL_PRINTER.z, 0);
  const boxStack = new THREE.Group();
  [[0, 0], [0.62, 0.1], [0.3, 0.55]].forEach(([dx, dz], i) => {
    const b = P.makeBox({ w: 0.62, h: 0.48, d: 0.52, sku: null, label: false });
    b.group.position.set(dx, 0, dz);
    b.group.rotation.y = i * 0.25;
    boxStack.add(b.group);
  });
  place({ group: boxStack, colliders: [{ x: 0, z: 0, sx: 1.5, sz: 1.5, minY: 0, maxY: 1.0, tag: 'cajas' }] }, POI.BOX_STACK.x, POI.BOX_STACK.z, 0);
  scene.add(P.makeZoneMark({ text: 'EMPAQUE', color: '#b04fd8', w: 6, h: 5, x: POI.PACK_TABLE.x + 1, z: POI.PACK_TABLE.z + 3 }));
  // Monitor de empaque
  const packMon = P.makeMonitor({ kind: 'wms', lines: [], title: 'WMS · Empaque', w: 1.4, h: 0.9, y: 1.65 });
  packMon.group.position.set(POI.PACK_TABLE.x - 2.2, 0, POI.PACK_TABLE.z - 0.9);
  packMon.group.rotation.y = 0.2;
  scene.add(packMon.group);
  W.monitors.pack = packMon.group.userData.monitor;
  // Báscula de empaque
  const packScale = P.makeScale();
  place(packScale, POI.PACK_TABLE.x + 2.6, POI.PACK_TABLE.z, 0);

  /* ===================== 8. CLASIFICACIÓN Y DESPACHO ===================== */
  const sortTable = P.makeTable({ w: 3.4, d: 2.2, h: 0.95, top: 0x4c565f });
  place(sortTable, POI.SORT_TABLE.x, POI.SORT_TABLE.z, 0);
  scene.add(P.makeZoneMark({ text: 'CLASIFICACIÓN', color: '#00c2d1', w: 8, h: 6, x: POI.SORT_TABLE.x, z: POI.SORT_TABLE.z + 4 }));
  const sortMon = P.makeMonitor({ kind: 'tms', lines: [], title: 'Clasificación', w: 1.5, h: 0.95, y: 1.9 });
  sortMon.group.position.set(POI.SORT_TABLE.x + 3.4, 0, POI.SORT_TABLE.z);
  sortMon.group.rotation.y = -0.6;
  scene.add(sortMon.group);
  W.monitors.sort = sortMon.group.userData.monitor;

  DESTINOS.forEach((d) => {
    scene.add(P.makeZoneMark({ text: d.dest.toUpperCase(), color: '#' + d.color.toString(16).padStart(6, '0'), w: 5, h: 5, x: d.x, z: d.z }));
    const chute = P.makeChute({ w: 2.2, d: 3.4, h: 1.0, color: d.color });
    place(chute, d.x, d.z + 4.2, Math.PI);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7), new THREE.MeshStandardMaterial({ map: signTex(`RUTA ${d.dest}`, { sub: d.bay, bg: '#0d2b45', w: 512, h: 160 }), roughness: 0.6, side: THREE.DoubleSide }));
    sign.position.set(d.x, 3.6, d.z + 5.6);
    scene.add(sign);
  });
  // Zona de verificación y carga
  scene.add(P.makeZoneMark({ text: 'VERIFICAR Y CARGAR', color: '#ff6a3d', w: 8, h: 4, x: 19, z: 30 }));
  W.dispatchZone = { x: 19, z: 30, r: 4.5 };

  /* ===================== 9. OFICINA DE SUPERVISIÓN ===================== */
  const ofi = P.makeOficina();
  place(ofi, ZONES.OFICINA.x, ZONES.OFICINA.z, 0);
  const tmsDesk = P.makeTable({ w: 3.0, d: 1.2, h: 1.0, top: 0x333c44 });
  place(tmsDesk, POI.TMS_CONSOLE.x, POI.TMS_CONSOLE.z, 0);
  const tmsMon = P.makeMonitor({ kind: 'tms', lines: [], title: 'TMS · Control de flota', w: 2.0, h: 1.25, y: 1.8 });
  tmsMon.group.position.set(POI.TMS_CONSOLE.x + 0.4, 0, POI.TMS_CONSOLE.z);
  tmsMon.group.rotation.y = -Math.PI / 2;
  tmsMon.group.scale.setScalar(1.4);
  scene.add(tmsMon.group);
  W.monitors.tms = tmsMon.group.userData.monitor;
  ctx.refreshTMS = () => P.updateMonitor(W.monitors.tms, 'tms', tmsLines(ctx), 'TMS · Control de flota');
  ctx.refreshTMS();
  const iotMon = P.makeMonitor({ kind: 'iot', lines: [], title: 'IoT · Sensores', w: 1.4, h: 0.9, y: 1.6 });
  iotMon.group.position.set(POI.TMS_CONSOLE.x, 0, POI.TMS_CONSOLE.z + 2.4);
  iotMon.group.rotation.y = -Math.PI / 2 + 0.3;
  scene.add(iotMon.group);
  W.monitors.iot = iotMon.group.userData.monitor;
  ctx.refreshIoT = () => P.updateMonitor(W.monitors.iot, 'iot', iotLines(ctx), 'IoT · Sensores');
  ctx.refreshIoT();

  /* ===================== 10. PUESTOS DE TRABAJO (mesas + equipos) ===================== */
  // Computadoras en la oficina
  for (let i = 0; i < 2; i++) {
    const pc = P.makeMonitor({ kind: 'wms', lines: ['PEDIDOS HOY   12', 'ENTREGADOS     8', 'TASA OTIF   96%'], title: 'KPI Diario', w: 0.9, h: 0.6, y: 1.1 });
    pc.group.position.set(ZONES.OFICINA.x - 2.4, 0, ZONES.OFICINA.z - 3.4 + i * 5.6);
    pc.group.rotation.y = Math.PI + 0.4;
    scene.add(pc.group);
  }

  /* ===================== 11. CINTAS TRANSPORTADORAS ===================== */
  BELTS.forEach((belt) => {
    const pts = belt.points.map(([x, z]) => ({ x, z }));
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const s = P.makeConveyorSegment(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z, belt.width);
      scene.add(s.group);
      const cos = Math.cos(s.group.rotation.y), sin = Math.sin(s.group.rotation.y);
      const c = s.colliders[0];
      colliders.addBox(s.group.position.x, s.group.position.z, Math.abs(c.sx * cos) + Math.abs(c.sz * sin), Math.abs(c.sx * sin) + Math.abs(c.sz * cos), { minY: 0, maxY: 0.95, tag: 'cinta' });
      W.updatables.push(s);
      segs.push(s);
    }
    // longitud acumulada
    const cum = [0];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      cum.push(total);
    }
    W.belts.push({ id: belt.id, label: belt.label, pts, cum, total, width: belt.width, height: 0.8 });
  });

  W.beltPointAt = (beltId, dist) => {
    const b = W.belts.find((x) => x.id === beltId);
    if (!b) return null;
    const d = Math.max(0, Math.min(dist, b.total));
    let i = 0;
    while (i < b.cum.length - 2 && b.cum[i + 1] < d) i++;
    const t = (d - b.cum[i]) / Math.max(0.001, b.cum[i + 1] - b.cum[i]);
    const p0 = b.pts[i], p1 = b.pts[i + 1];
    return { x: p0.x + (p1.x - p0.x) * t, z: p0.z + (p1.z - p0.z) * t, y: b.height };
  };
  W.beltNear = (x, z, radius = 2.2) => {
    for (const b of W.belts) {
      for (let i = 0; i < b.pts.length; i++) {
        const d = Math.hypot(b.pts[i].x - x, b.pts[i].z - z);
        if (d < radius) return { belt: b, index: i, entryDist: b.cum[i] };
      }
    }
    return null;
  };

  /* ===================== 12. CAMIONES Y MUELLES ===================== */
  const truckCfg = [
    { id: 'T1', dock: 'M1', color: 0x2b6cb0, plate: 'V2A-118', cargo: true },
    { id: 'T2', dock: 'M2', color: 0x2f7d5b, plate: 'T4B-902', cargo: true },
    { id: 'T3', dock: 'M3', color: 0xd97706, plate: 'A7C-441', cargo: false },
    { id: 'T4', dock: 'M4', color: 0x8d959c, plate: 'C1D-777', cargo: false }
  ];
  truckCfg.forEach((cfg) => {
    const dock = DOCKS.find((d) => d.id === cfg.dock);
    const tk = P.makeTruck({ color: cfg.color, plate: cfg.plate });
    const z = WH.maxZ + 5.2;
    const t = place(tk, dock.x, z, 0, 0, { tag: 'camion' });
    t.userData.truckId = cfg.id;
    t.userData.dockId = dock.id;
    W.trucks[cfg.id] = { id: cfg.id, group: t, dock, home: { x: dock.x, z }, cargo: [], loaded: 0 };
    if (cfg.cargo) {
      // Carga visible dentro del contenedor
      const skus = ['ARR-001', 'ATU-001', 'JUG-001', 'DET-001', 'FID-001', 'GAS-001'];
      for (let i = 0; i < 6; i++) {
        const b = P.makeBox({ w: 0.6, h: 0.45, d: 0.5, sku: skus[i], label: false });
        b.group.position.set(dock.x + (i % 2 ? 0.7 : -0.7), 1.1 + Math.floor(i / 4) * 0.45, z - 1.2 - (i % 4) * 0.9);
        b.group.rotation.y = i * 0.2;
        scene.add(b.group);
        W.trucks[cfg.id].cargo.push(b.group);
      }
    }
    // Tope de muelle
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 0.3), M(0x22262a, 0.8));
    bumper.position.set(dock.x, 0.6, WH.maxZ + 0.35);
    scene.add(bumper);
    // Nivelador
    const leveler = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.2), M(0xb8c0c6, 0.4, 0.8));
    leveler.position.set(dock.x, 0.75, WH.maxZ - 0.5);
    leveler.rotation.x = -0.06;
    scene.add(leveler);
  });

  /* Zona de descarga marcada junto a los muelles de recepción */
  scene.add(P.makeZoneMark({ text: 'DESCARGA', color: '#2fbf5f', w: 9, h: 5, x: DOCKS[0].x, z: WH.maxZ - 6 }));
  W.unloadZone = { x: DOCKS[0].x, z: WH.maxZ - 6, r: 6.5 };

  /* Montacargas automático del almacén (asistente IA: mueve palets por los pasillos) */
  const npcFl = new NPCForklift(ctx, {
    id: 'npcfl', x: -16, z: 19, yaw: Math.PI / 2,
    route: [
      { x: -16, z: 19 }, { x: 0, z: 19 }, { x: 0, z: -21.5 }, { x: -16, z: -21.5 }
    ]
  });
  scene.add(npcFl.group);
  W.npcVehicles.push(npcFl);
  W.npcForklift = npcFl;

  /* ===================== 13. SENSOR IoT (rack C) ===================== */
  const iot = new THREE.Group();
  const iotBox = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.22), M(0x2c3238, 0.5, 0.4));
  iot.add(iotBox);
  const iotLed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M(0x31d1a6, 0.3, 0.2, { emissive: 0x31d1a6, emissiveIntensity: 1 }));
  iotLed.position.set(0, 0.13, 0.12);
  iot.add(iotLed);
  const iotScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), new THREE.MeshBasicMaterial({ map: signTex('4.1°C', { bg: '#07131c', fg: '#31d1a6', w: 128, h: 96 }) }));
  iotScreen.position.set(0, -0.03, 0.12);
  iot.add(iotScreen);
  iot.position.set(POI.IOT_SENSOR.x, 2.4, POI.IOT_SENSOR.z);
  iot.rotation.y = -Math.PI / 2;
  iot.userData.led = iotLed;
  iot.userData.screen = iotScreen;
  scene.add(iot);
  W.iot = iot;
  const iotSign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.6), new THREE.MeshStandardMaterial({ map: signTex('SENSOR IoT', { sub: 'Temperatura 2-8 °C', bg: '#0b3a63', w: 512, h: 160 }), roughness: 0.6 }));
  iotSign.position.set(POI.IOT_SENSOR.x, 3.4, POI.IOT_SENSOR.z);
  iotSign.userData.noCollide = true;
  scene.add(iotSign);

  /* ===================== 14. PERSONAL DEL ALMACÉN (IA) ===================== */
  const staff = [
    { role: 'recepcion', name: 'Luis', puesto: 'Operario de recepción', start: { x: -40, z: 22 }, yaw: 0.4, skin: 1, uniform: 0, vest: 0, helmetColor: 0xf2c500 },
    { role: 'recepcion', name: 'Ana', puesto: 'Operaria de recepción', start: { x: -25, z: 26 }, yaw: -0.5, skin: 0, uniform: 0, vest: 1, helmetColor: 0xffffff },
    { role: 'almacen', name: 'Carlos', puesto: 'Almacenero', start: { x: -8, z: -8 }, yaw: 1.6, skin: 2, uniform: 2, vest: 3, helmetColor: 0xf2c500 },
    { role: 'almacen', name: 'María', puesto: 'Almacenera', start: { x: 16, z: -14 }, yaw: 3.1, skin: 3, uniform: 2, vest: 1, helmetColor: 0xffffff },
    { role: 'picking', name: 'José', puesto: 'Preparador de pedidos', start: { x: -8, z: -14 }, yaw: 0, skin: 4, uniform: 3, vest: 0, helmetColor: 0xf2c500 },
    { role: 'picking', name: 'Ruth', puesto: 'Preparadora de pedidos', start: { x: 8, z: -14 }, yaw: 3.1, skin: 0, uniform: 3, vest: 4, helmetColor: 0xffffff },
    { role: 'packing', name: 'Rosa', puesto: 'Empaquetadora', start: { x: -35, z: -25 }, yaw: 0, skin: 1, uniform: 4, vest: 2, helmetColor: 0xffffff },
    { role: 'packing', name: 'Diego', puesto: 'Empaquetador', start: { x: -30, z: -25 }, yaw: 0, skin: 2, uniform: 4, vest: 2, helmetColor: 0xf2c500 },
    { role: 'clasificacion', name: 'Kelly', puesto: 'Clasificadora', start: { x: 17, z: -8 }, yaw: 1.4, skin: 3, uniform: 1, vest: 3, helmetColor: 0xffffff },
    { role: 'despacho', name: 'Iván', puesto: 'Operario de despacho', start: { x: 17, z: 3 }, yaw: 0.2, skin: 4, uniform: 5, vest: 0, helmetColor: 0xf2c500 },
    { role: 'despacho', name: 'Sofía', puesto: 'Operaria de despacho', start: { x: 30, z: 3 }, yaw: -0.3, skin: 0, uniform: 5, vest: 1, helmetColor: 0xffffff },
    { role: 'conductor', name: 'Pedro', puesto: 'Conductor de reparto', start: { x: -30, z: 36 }, yaw: 2.6, skin: 2, uniform: 3, vest: 3, helmet: false, vestOn: true },
    { role: 'conductor', name: 'Marco', puesto: 'Conductor de reparto', start: { x: 18, z: 36 }, yaw: 2.2, skin: 1, uniform: 3, vest: 3, helmet: false },
    { role: 'supervisor', name: 'Ing. Vega', puesto: 'Supervisora de operaciones', start: { x: 38, z: 22 }, yaw: -1.6, skin: 0, uniform: 1, vest: 4, helmet: false, vestOn: true }
  ];

  staff.forEach((cfg, i) => {
    const npc = new NPC({
      ...cfg,
      nameTag: cfg.name,
      tagColor: cfg.role === 'supervisor' ? '#31d1a6' : '#ffd400',
      badge: true,
      skin: cfg.skin, uniform: cfg.uniform, vest: cfg.vest,
      helmet: cfg.helmet !== false,
      helmetColor: cfg.helmetColor
    });
    npc.home = { x: cfg.start.x, z: cfg.start.z, yaw: cfg.yaw };
    npc.puesto = cfg.puesto;
    scene.add(npc.group);
    const r = routineFor(npc);
    npc.setQueue(r.queue, r.loop);
    W.npcs.push(npc);
  });
  W.byRole = (r) => W.npcs.filter((n) => n.role === r);

  ctx.npcScript = (role, queue, onDone) => {
    const list = W.byRole(role);
    if (!list.length) return null;
    const n = list[0];
    n.runScript(queue, onDone);
    return n;
  };
  ctx.celebrateAll = (role = null) => {
    const list = role ? W.byRole(role) : W.npcs;
    list.forEach((n, i) => {
      setTimeout(() => {
        if (!n.carries) n.runScript([{ type: 'celebrate', t: 2.6 }, { type: 'wait', t: 0.5 }]);
      }, i * 120);
    });
  };

  /* ===================== 15. ESTACIONES INTERACTIVAS ===================== */
  const S = ctx.stations;
  // Terminal WMS
  S.add('wms', { x: POI.WMS_TERMINAL.x, z: POI.WMS_TERMINAL.z, y: 1.0 });
  ctx.interactions.add({
    id: 'wms', pos: new THREE.Vector3(POI.WMS_TERMINAL.x, 1.0, POI.WMS_TERMINAL.z), radius: 3.2, priority: 2,
    label: () => 'Usar terminal WMS', sub: () => 'Consultar inventario y tareas',
    action: () => ctx.story.use('wms')
  });
  // TMS / oficina
  ctx.interactions.add({
    id: 'tms', pos: new THREE.Vector3(POI.TMS_CONSOLE.x, 1.2, POI.TMS_CONSOLE.z), radius: 3.4, priority: 2,
    label: () => 'Consultar TMS / GPS', sub: () => 'Rutas, flota y entregas',
    action: () => ctx.story.use('tms')
  });
  // Sensor IoT
  ctx.interactions.add({
    id: 'iot', pos: new THREE.Vector3(POI.IOT_SENSOR.x, 1.6, POI.IOT_SENSOR.z), radius: 3.0, priority: 1,
    label: () => 'Revisar sensor IoT', sub: () => 'Temperatura y cadena de frío',
    action: () => ctx.story.use('iot')
  });
  // Cinta principal: colocar paquete
  W.belts.forEach((b) => {
    const p0 = b.pts[0];
    ctx.interactions.add({
      id: 'belt_' + b.id, pos: new THREE.Vector3(p0.x, 1.0, p0.z), radius: 2.6, key: 'E', priority: 1,
      label: () => 'Colocar en la cinta', sub: () => b.label,
      enabled: () => !!ctx.player.carry,
      action: () => ctx.story.use('belt_' + b.id)
    });
  });
  // Montacargas fijo del jugador
  // (se registra al crear el vehículo en vehicles.js)
  // Totes
  ctx.interactions.add({
    id: 'totes', pos: new THREE.Vector3(POI.TOTE_STACK.x, 0.6, POI.TOTE_STACK.z), radius: 3.0, key: 'E', priority: 1,
    label: () => 'Coger tote vacío', sub: () => 'Para preparar un pedido',
    enabled: () => !ctx.player.carry,
    action: () => ctx.story.use('totes')
  });
  // Impresora de etiquetas
  ctx.interactions.add({
    id: 'printer', pos: new THREE.Vector3(POI.LABEL_PRINTER.x, 1.2, POI.LABEL_PRINTER.z), radius: 3.0, key: 'E', priority: 2,
    label: () => 'Imprimir etiqueta de envío', sub: () => 'Genera el rótulo con destino y QR',
    action: () => ctx.story.use('label')
  });
  // Incidencias
  ctx.interactions.add({
    id: 'incidencias', pos: new THREE.Vector3(POI.INCIDENT_BIN.x, 0.8, POI.INCIDENT_BIN.z), radius: 2.6, priority: 1,
    label: () => 'Zona de incidencias', sub: () => 'Productos rechazados por calidad',
    action: () => ctx.hud.toast('Calidad', 'Aquí se acumulan las unidades no conformes para su devolución al proveedor.', 'info')
  });

  return W;
}

/* ---------------- textos de monitores ---------------- */
function wmsLines(ctx) {
  const inv = ctx.inventory;
  const orders = ctx.orders;
  const ocup = [...inv.slots.values()].filter((s) => s.qty > 0).length;
  return [
    `UBICACIONES OCUPADAS  ${String(ocup).padStart(3)} / 72`,
    `UNIDADES EN STOCK     ${String(inv.totalUnits()).padStart(4)}`,
    `VALORIZADO            S/ ${inv.valueBySku().toFixed(2)}`,
    `PEDIDOS ACTIVOS       ${String(orders.activos.length).padStart(3)}`,
    `RECIBIDO HOY          ${String(ctx.state.totalRecibido || 0).padStart(3)} cajas`,
    `DESPACHADO HOY        ${String(ctx.state.totalDespachado || 0).padStart(3)} pedidos`,
    '',
    '--- TAREAS PENDIENTES ---',
    ...(ctx.story?.pendingTasks?.().slice(0, 5).map((t) => '• ' + t) || ['• Sin tareas pendientes'])
  ];
}

function tmsLines(ctx) {
  const lines = ['FLOTA: 4 unidades', '---'];
  Object.values(ctx.world?.trucks || {}).forEach((t) => {
    lines.push(`${t.id}  ${t.dock.id}   ${t.loaded ? 'CARGADO' : 'DISPONIBLE'}`);
  });
  lines.push('---', `RUTA ASIGNADA: ${ctx.state.rutaAsignada || '—'}`, `KM RECORRIDOS: ${(ctx.state.kmRecorridos || 0).toFixed(2)}`, `ENTREGAS: ${ctx.orders.entregados.length}`);
  return lines;
}

function iotLines(ctx) {
  const temp = ctx.state.iotTemp ?? 4.1;
  return [
    `RACK C · SENSOR C-07`,
    `TEMP ACTUAL   ${temp.toFixed(1)} °C`,
    `RANGO        2 - 8 °C`,
    `HUMEDAD      62 %`,
    `ESTADO       ${ctx.state.iotAlarma ? '! ALARMA' : 'NORMAL'}`,
    '',
    'ULTIMAS LECTURAS',
    '04:10  4.2 °C  OK',
    '04:20  4.6 °C  OK',
    '04:30  5.1 °C  OK'
  ];
}
