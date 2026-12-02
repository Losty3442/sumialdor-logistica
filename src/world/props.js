/* =========================================================================
   BIBLIOTECA DE OBJETOS 3D del centro de distribución.
   Cada fábrica devuelve { group, colliders[], update? } para que el mundo
   registre geometría, obstáculos y animaciones de forma homogénea.
   ========================================================================= */
import * as THREE from 'three';
import {
  concreteTex, metalPanelTex, corrugatedTex, cardboardTex, woodTex, hazardTex,
  signTex, floorPaintTex, rackTagTex, labelTex, screenTex, asphaltTex, rustyMetalTex
} from '../core/textures.js';

const M = (color, rough = 0.8, metal = 0.05, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

const mat = {
  metal: M(0x9aa4ad, 0.45, 0.75),
  metalBlue: M(0x2d4a6b, 0.45, 0.6),
  metalDark: M(0x3a4046, 0.5, 0.7),
  steel: M(0xb8c2ca, 0.35, 0.85),
  beam: M(0xe0662a, 0.55, 0.35),
  beamBlue: M(0x1f4f8a, 0.5, 0.4),
  rubber: M(0x1c1c1e, 0.95, 0.05),
  wood: M(0xffffff, 0.85, 0, { map: woodTex() }),
  card: M(0xffffff, 0.88, 0, { map: cardboardTex() }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc7dd, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32 }),
  red: M(0xc0392b, 0.6, 0.2),
  yellow: M(0xf2c500, 0.5, 0.2),
  green: M(0x2fbf5f, 0.5, 0.2),
  white: M(0xe8eef2, 0.6, 0.1),
  orange: M(0xef6c1a, 0.55, 0.2),
  black: M(0x1e2226, 0.75, 0.25)
};

/* =============================== CAJAS Y PALÉS =============================== */
export function makeBox({ w = 0.5, h = 0.36, d = 0.38, sku = null, dest = null, order = null, label = true } = {}) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat.card);
  box.castShadow = true; box.receiveShadow = true;
  box.position.y = h / 2;
  g.add(box);
  // cinta de sellado
  const tape = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.01, d * 1.01), M(0xd9c9a8, 0.9));
  tape.position.y = h / 2;
  g.add(tape);
  if (label && sku) {
    const ltex = labelTex({ sku, name: sku, dest, order, weight: 0 });
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, h * 0.72), new THREE.MeshStandardMaterial({ map: ltex, roughness: 0.75 }));
    lp.position.set(0, h / 2, d / 2 + 0.004);
    lp.userData.noCollide = true;
    g.add(lp);
    const qp = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.5, h * 0.55), new THREE.MeshStandardMaterial({ map: ltex, roughness: 0.75 }));
    qp.position.set(0, h / 2, -d / 2 - 0.004);
    qp.rotation.y = Math.PI;
    qp.userData.noCollide = true;
    g.add(qp);
  }
  g.userData.kind = 'caja';
  return { group: g, colliders: [{ x: 0, z: 0, sx: w, sz: d, minY: 0, maxY: h, tag: 'caja' }] };
}

export function makePallet() {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 1.0), mat.wood);
  deck.position.y = 0.14; deck.castShadow = true; deck.receiveShadow = true;
  g.add(deck);
  for (let i = -1; i <= 1; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.14), mat.wood);
    b.position.set(0, 0.04, i * 0.42);
    g.add(b);
  }
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.0), mat.wood);
  mid.position.y = 0.09; g.add(mid);
  g.userData.kind = 'pallet';
  g.userData.forkSlot = { y: 0.17, hx: 0.45, hz: 0.5 };
  return { group: g, colliders: [{ x: 0, z: 0, sx: 1.2, sz: 1.0, minY: 0, maxY: 0.2, tag: 'pallet' }] };
}

export function makePalletLoad(sku = 'ARR-001', layers = 3) {
  const g = new THREE.Group();
  const p = makePallet();
  g.add(p.group);
  let y = 0.2;
  for (let i = 0; i < layers; i++) {
    const b = makeBox({ w: 1.05, h: 0.4, d: 0.85, sku, label: i === layers - 1 });
    b.group.position.y = y;
    g.add(b.group);
    y += 0.4;
  }
  g.userData.kind = 'palletLoad';
  g.userData.height = y;
  return { group: g, colliders: [{ x: 0, z: 0, sx: 1.2, sz: 1.0, minY: 0, maxY: y, tag: 'pallet' }] };
}

/* =============================== ESTANTERÍAS =============================== */
/** Cuerpo de estantería de picking. Devuelve las posiciones de cada nivel. */
export function makeRackRow({ bays = 8, bayLen = 2, levels = [0.45, 1.7, 2.95], depth = 2.4, height = 3.65 }) {
  const g = new THREE.Group();
  const len = bays * bayLen;
  const colliders = [];

  // Montantes
  for (const sx of [-1, 1]) {
    for (const sz of [0, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, height, 0.14), mat.beamBlue);
      post.position.set(sx * (depth / 2 - 0.07), height / 2, -len / 2 + sz * len);
      post.castShadow = true;
      g.add(post);
    }
  }
  // Largueros y bandejas
  for (let i = 0; i <= bays; i++) {
    const z = -len / 2 + i * bayLen;
    for (const lv of levels) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.06, 0.12, 0.1), mat.beam);
      beam.position.set(0, lv - 0.06, z);
      beam.castShadow = true;
      g.add(beam);
    }
    if (i < bays) {
      for (const lv of levels) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(depth - 0.1, 0.04, bayLen - 0.1), M(0x6b7480, 0.7, 0.5));
        deck.position.set(0, lv - 0.02, z + bayLen / 2);
        deck.receiveShadow = true;
        g.add(deck);
      }
    }
  }
  // Cruzado superior
  const top = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.1, 0.1, len), mat.beamBlue);
  top.position.y = height - 0.05;
  g.add(top);

  colliders.push({ x: 0, z: 0, sx: depth, sz: len, minY: 0, maxY: height, tag: 'rack' });
  return { group: g, colliders, size: { depth, len, height }, levels };
}

/** Cartelas con el código de ubicación (A-01-N1) en el frente de la estantería */
export function makeRackTags(rowId, bays, bayLen, levels) {
  const g = new THREE.Group();
  for (let i = 1; i <= bays; i++) {
    for (let l = 1; l <= levels.length; l++) {
      const key = `${rowId}-${String(i).padStart(2, '0')}-N${l}`;
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshStandardMaterial({ map: rackTagTex(key), roughness: 0.7 }));
      t.position.set(1.28, levels[l - 1] + 0.16, -bays * bayLen / 2 + (i - 0.5) * bayLen);
      t.rotation.y = Math.PI / 2;
      t.userData.noCollide = true;
      g.add(t);
    }
  }
  return g;
}

/* =============================== CINTAS TRANSPORTADORAS =============================== */
let beltTexRef = null;
function beltTexture() {
  if (beltTexRef) return beltTexRef;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#26292c'; x.fillRect(0, 0, 128, 64);
  x.fillStyle = '#3a4045';
  for (let i = 0; i < 128; i += 16) x.fillRect(i, 0, 8, 64);
  x.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 64; i += 4) x.fillRect(0, i, 128, 1);
  beltTexRef = new THREE.CanvasTexture(c);
  beltTexRef.colorSpace = THREE.SRGBColorSpace;
  beltTexRef.wrapS = beltTexRef.wrapT = THREE.RepeatWrapping;
  return beltTexRef;
}

export function makeConveyorSegment(ax, az, bx, bz, width = 1.5, height = 0.8) {
  const g = new THREE.Group();
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  g.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  g.rotation.y = yaw;

  const tex = beltTexture().clone();
  tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, len / 0.8), 1);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(width, len), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  surface.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  surface.position.y = height;
  surface.receiveShadow = true;
  g.add(surface);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.22, len), mat.metalDark);
  frame.position.y = height - 0.13;
  frame.castShadow = true;
  g.add(frame);

  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, len), mat.metal);
    rail.position.set(s * (width / 2 + 0.03), height + 0.08, 0);
    g.add(rail);
  }
  const nLegs = Math.max(2, Math.round(len / 3));
  for (let i = 0; i < nLegs; i++) {
    const z = -len / 2 + (len / (nLegs - 1 || 1)) * i * (nLegs > 1 ? 1 : 0);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, height, 0.07), mat.metal);
      leg.position.set(s * (width / 2 - 0.1), height / 2, z);
      g.add(leg);
    }
  }
  const update = (dt) => { tex.offset.x -= dt * 0.85; };
  return {
    group: g, update,
    colliders: [{ x: 0, z: 0, sx: width, sz: len, minY: 0, maxY: height, tag: 'cinta' }],
    dir: { x: Math.sin(yaw), z: Math.cos(yaw) }, length: len
  };
}

/* =============================== VEHÍCULOS =============================== */
function wheel(radius, width, x, y, z) {
  const w = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), mat.rubber);
  w.rotation.z = Math.PI / 2;
  w.position.set(x, y, z);
  w.castShadow = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, width + 0.02, 10), mat.metal);
  hub.rotation.z = Math.PI / 2;
  hub.position.copy(w.position);
  return { wheel: w, hub };
}

/** Camión de carga pesada orientado hacia +Z (cabina delante) */
export function makeTruck({ color = 0x2b6cb0, plate = 'V1A-234', containerColor = 0xe8eef2 } = {}) {
  const g = new THREE.Group();
  const wheels = [];

  // Chasis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 7.6), mat.metalDark);
  chassis.position.set(0, 0.85, 0.4);
  g.add(chassis);

  // Cabina
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.0, 2.2), M(color, 0.35, 0.5));
  cabBody.position.set(0, 2.0, 3.5); cabBody.castShadow = true;
  g.add(cabBody);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.08), M(0x2a3a46, 0.12, 0.4));
  windshield.position.set(0, 2.5, 4.58);
  g.add(windshield);
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 1.4), M(0x2a3a46, 0.12, 0.4));
  sideWin.position.set(1.18, 2.45, 3.4); g.add(sideWin);
  const sideWin2 = sideWin.clone(); sideWin2.position.x = -1.18; g.add(sideWin2);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.1), mat.metal);
  grille.position.set(0, 1.5, 4.58); g.add(grille);
  for (const s of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.1), M(0xffe9a8, 0.3, 0.2, { emissive: 0xffd166, emissiveIntensity: 0.7 }));
    lamp.position.set(s * 0.75, 1.85, 4.6); g.add(lamp);
  }
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 0.25), mat.metal);
  bumper.position.set(0, 1.05, 4.62); g.add(bumper);

  // Contenedor
  const cont = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.7, 5.6), M(containerColor, 0.55, 0.35, { map: corrugatedTex('#e9eef2') }));
  cont.position.set(0, 2.35, -0.9); cont.castShadow = true; cont.receiveShadow = true;
  g.add(cont);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 5.7), mat.metal);
  roof.position.set(0, 3.72, -0.9); g.add(roof);
  // Puertas traseras abiertas
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.6, 0.1), M(0xd8dee2, 0.6, 0.3, { map: corrugatedTex('#cfd6da') }));
    door.position.set(s * 1.55, 2.3, -3.85);
    door.rotation.y = s * 1.15;
    g.add(door);
  }
  // Rampa de descarga
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.6), mat.metal);
  ramp.position.set(0, 0.55, -4.4);
  ramp.rotation.x = -0.32;
  g.add(ramp);

  // Ruedas
  const w1 = wheel(0.62, 0.36, 1.15, 0.62, 3.8); const w2 = wheel(0.62, 0.36, -1.15, 0.62, 3.8);
  const w3 = wheel(0.62, 0.4, 1.15, 0.62, 0.2); const w4 = wheel(0.62, 0.4, -1.15, 0.62, 0.2);
  const w5 = wheel(0.62, 0.4, 1.15, 0.62, -1.9); const w6 = wheel(0.62, 0.4, -1.15, 0.62, -1.9);
  [w1, w2, w3, w4, w5, w6].forEach((o) => { g.add(o.wheel); g.add(o.hub); wheels.push(o.wheel); });

  // Placa y nombre
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.24), new THREE.MeshStandardMaterial({ map: signTex(plate, { bg: '#f5f5f5', fg: '#111', w: 256, h: 96 }), roughness: 0.5 }));
  placa.position.set(0, 1.1, 4.76); g.add(placa);

  g.userData.kind = 'camion';
  g.userData.cargoDoor = { x: 0, y: 1.3, z: -4.2 };
  g.userData.cargoZone = { x: 0, y: 2.3, z: -0.9, sx: 2.2, sy: 2.5, sz: 5.2 };
  g.userData.wheels = wheels;
  return {
    group: g, wheels,
    colliders: [
      { x: 0, z: -0.9, sx: 2.5, sz: 5.7, minY: 0, maxY: 3.8, tag: 'camion' },
      { x: 0, z: 3.5, sx: 2.4, sz: 2.3, minY: 0, maxY: 3.0, tag: 'camion' }
    ]
  };
}

/** Montacargas: horquillas elevables, contrapeso, torre y jaula antivuelco */
export function makeForklift({ color = 0xf2c500 } = {}) {
  const g = new THREE.Group();
  const wheels = [];

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 1.7), M(color, 0.45, 0.55));
  body.position.set(0, 0.72, -0.15); body.castShadow = true;
  g.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.3, 0.7), M(color, 0.5, 0.5));
  hood.position.set(0, 1.12, -0.55); g.add(hood);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 0.5), mat.metalDark);
  counter.position.set(0, 0.78, -1.15); counter.castShadow = true; g.add(counter);

  // Asiento y volante
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.5), M(0x2b2b2e, 0.9));
  seat.position.set(0, 1.06, -0.15); g.add(seat);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.12), M(0x2b2b2e, 0.9));
  seatBack.position.set(0, 1.3, -0.4); g.add(seatBack);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.6, 8), mat.metalDark);
  col.position.set(0, 1.2, 0.42); col.rotation.x = 0.5; g.add(col);
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 16), mat.black);
  steer.position.set(0, 1.42, 0.3); steer.rotation.x = 1.1; g.add(steer);

  // Torre (mast)
  const mast = new THREE.Group();
  mast.position.set(0, 0, 0.72);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.6, 0.12), mat.metalDark);
    rail.position.set(s * 0.42, 1.3, 0);
    rail.castShadow = true;
    mast.add(rail);
  }
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.12), mat.metalDark);
  crossBar.position.set(0, 2.5, 0);
  mast.add(crossBar);
  const hyd = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), M(0xc0c8ce, 0.25, 0.9));
  hyd.position.set(0, 1.0, 0.1);
  mast.add(hyd);
  g.add(mast);

  // Carro porta-horquillas (nodo móvil)
  const carriage = new THREE.Group();
  carriage.position.set(0, 0.16, 0.8);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.08), mat.metal);
  plate.position.y = 0.3; carriage.add(plate);
  for (const s of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.15), mat.steel);
    fork.position.set(s * 0.28, -0.03, 0.62);
    fork.castShadow = true;
    carriage.add(fork);
  }
  g.add(carriage);

  // Jaula antivuelco
  const cage = new THREE.Group();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.07), mat.metalDark);
      p.position.set(sx * 0.6, 1.1 + 0.75, -0.25 + sz * 0.6);
      cage.add(p);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.07, 1.45), M(0x30363b, 0.6, 0.6, { transparent: true, opacity: 0.9 }));
  roof.position.set(0, 2.62, -0.25);
  cage.add(roof);
  g.add(cage);

  // Baliza
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10), M(0xff8a00, 0.3, 0.1, { emissive: 0xff6a00, emissiveIntensity: 0.9 }));
  beacon.position.set(0, 2.72, -0.25);
  g.add(beacon);

  const w1 = wheel(0.32, 0.26, 0.68, 0.32, 0.62); const w2 = wheel(0.32, 0.26, -0.68, 0.32, 0.62);
  const w3 = wheel(0.24, 0.2, 0.55, 0.24, -1.05); const w4 = wheel(0.24, 0.2, -0.55, 0.24, -1.05);
  [w1, w2, w3, w4].forEach((o) => { g.add(o.wheel); g.add(o.hub); wheels.push(o.wheel); });

  g.userData.kind = 'montacargas';
  g.userData.carriage = carriage;
  g.userData.forkRest = 0.16;
  g.userData.seatLocal = { x: 0, y: 1.05, z: -0.15 };
  g.userData.forkTipLocal = { z: 1.9, hx: 0.32, hz: 0.55 };
  return {
    group: g, wheels, carriage,
    colliders: [
      { x: 0, z: 0.1, sx: 1.3, sz: 2.3, minY: 0, maxY: 2.6, tag: 'montacargas' }
    ]
  };
}

export function makeCar({ color = 0xc0392b } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.62, 4.1), M(color, 0.3, 0.6));
  body.position.y = 0.72; body.castShadow = true; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.62, 2.1), M(color, 0.3, 0.6));
  cab.position.set(0, 1.3, -0.15); g.add(cab);
  const glassM = M(0x24333e, 0.1, 0.5);
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.06), glassM);
  wind.position.set(0, 1.32, 0.92); wind.rotation.x = 0.35; g.add(wind);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.06), glassM);
  back.position.set(0, 1.32, -1.22); back.rotation.x = -0.35; g.add(back);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 1.5), glassM);
    sw.position.set(s * 0.8, 1.35, -0.15); g.add(sw);
  }
  const ws = [
    wheel(0.33, 0.22, 0.86, 0.33, 1.35), wheel(0.33, 0.22, -0.86, 0.33, 1.35),
    wheel(0.33, 0.22, 0.86, 0.33, -1.35), wheel(0.33, 0.22, -0.86, 0.33, -1.35)
  ];
  ws.forEach((o) => { g.add(o.wheel); g.add(o.hub); });
  g.userData.kind = 'auto';
  return { group: g, colliders: [{ x: 0, z: 0, sx: 1.9, sz: 4.2, minY: 0, maxY: 1.6, tag: 'auto' }] };
}

/* =============================== MOBILIARIO Y ESTACIONES =============================== */
export function makeTable({ w = 2.4, d = 1.2, h = 0.92, color = 0x8d959c, top = 0x4a5259 } = {}) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), M(top, 0.6, 0.4));
  t.position.y = h; t.castShadow = true; t.receiveShadow = true;
  g.add(t);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.07), M(color, 0.5, 0.6));
    leg.position.set(sx * (w / 2 - 0.1), h / 2, sz * (d / 2 - 0.1));
    g.add(leg);
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.05, d - 0.2), M(color, 0.6, 0.5));
  shelf.position.y = h * 0.4;
  g.add(shelf);
  return { group: g, colliders: [{ x: 0, z: 0, sx: w, sz: d, minY: 0, maxY: h + 0.1, tag: 'mesa' }] };
}

export function makeOficina() {
  const g = new THREE.Group();
  const W = 10, D = 12, H = 3.4;
  // Muros de vidrio
  const wall = (w, h, d, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat.glass);
    m.position.set(x, y, z); m.rotation.y = ry; m.userData.noCollide = true; g.add(m);
  };
  wall(W, H, 0.1, 0, H / 2, -D / 2);
  wall(0.1, H, D, -W / 2, H / 2, 0);
  wall(W, H, 0.1, 0, H / 2, D / 2);
  wall(0.1, H, D, W / 2, H / 2, 0);
  // Marco
  const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3), mat.metalDark);
  frame.position.y = H; g.add(frame);
  // Escritorios
  const d1 = makeTable({ w: 2.6, d: 1.2, h: 0.78, top: 0x2f3941 });
  d1.group.position.set(-2.4, 0, -3.4); g.add(d1.group);
  const d2 = makeTable({ w: 2.6, d: 1.2, h: 0.78, top: 0x2f3941 });
  d2.group.position.set(-2.4, 0, 2.2); g.add(d2.group);
  // Sillas
  for (const z of [-3.4, 2.2]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), mat.black);
    seat.position.set(-1.2, 0.48, z); g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.1), mat.black);
    back.position.set(-0.95, 0.75, z); g.add(back);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), mat.metalDark);
    post.position.set(-1.2, 0.25, z); g.add(post);
  }
  // Archivadores y plantas
  for (let i = 0; i < 3; i++) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.6), M(0x6b7480, 0.5, 0.5));
    cab.position.set(3.6, 0.8, -4 + i * 1.4);
    cab.castShadow = true;
    g.add(cab);
  }
  return { group: g, colliders: [
    { x: 0, z: -D / 2, sx: W, sz: 0.2, minY: 0, maxY: H, tag: 'oficina' },
    { x: -W / 2, z: 0, sx: 0.2, sz: D, minY: 0, maxY: H, tag: 'oficina' },
    { x: 0, z: D / 2, sx: W, sz: 0.2, minY: 0, maxY: H, tag: 'oficina' },
    { x: W / 2, z: 0, sx: 0.2, sz: D, minY: 0, maxY: H, tag: 'oficina' }
  ], size: { W, D, H } };
}

export function makeMonitor({ kind = 'wms', lines = [], title = 'WMS', w = 1.6, h = 1.0, y = 1.2, tilt = 0 } = {}) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.08), mat.black);
  g.add(frame);
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: screenTex(kind, lines, title) })
  );
  scr.position.z = 0.05;
  scr.userData.noCollide = true;
  scr.userData.screen = { kind, lines, title };
  g.add(scr);
  g.position.y = y;
  g.rotation.x = tilt;
  g.userData.monitor = scr;
  return { group: g, colliders: [] };
}

export function updateMonitor(monitorMesh, kind, lines, title) {
  const s = monitorMesh.userData?.screen;
  if (!s) return;
  s.lines = lines; s.title = title ?? s.title; s.kind = kind ?? s.kind;
  monitorMesh.material.map?.dispose();
  monitorMesh.material.map = screenTex(s.kind, s.lines, s.title);
  monitorMesh.material.needsUpdate = true;
}

/** Pórtico de lectura RFID/QR */
export function makeRFIDPortal({ w = 3.2, h = 2.9, color = 0x2f8fff } = {}) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, h, 0.17), mat.metalDark);
    post.position.set(s * w / 2, h / 2, 0);
    post.castShadow = true;
    g.add(post);
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.1, h * 0.6, 0.06), M(color, 0.4, 0.2, { emissive: color, emissiveIntensity: 0.7 }));
    light.position.set(s * (w / 2 - 0.1), h / 2, 0.1);
    g.add(light);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.3, 0.3), mat.metalDark);
  top.position.y = h + 0.1;
  g.add(top);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, 0.45), new THREE.MeshStandardMaterial({ map: signTex('LECTOR RFID / QR', { sub: 'Trazabilidad automática', bg: '#0b3a63', w: 512, h: 160 }), roughness: 0.6 }));
  sign.position.set(0, h + 0.42, 0.16);
  sign.userData.noCollide = true;
  g.add(sign);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, 0.25), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2;
  beam.position.y = 0.02;
  beam.userData.noCollide = true;
  g.add(beam);
  return { group: g, colliders: [
    { x: -w / 2, z: 0, sx: 0.2, sz: 0.2, minY: 0, maxY: h, tag: 'portal' },
    { x: w / 2, z: 0, sx: 0.2, sz: 0.2, minY: 0, maxY: h, tag: 'portal' }
  ] };
}

export function makeLabelPrinter() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.7), M(0x2c3238, 0.5, 0.4));
  body.position.y = 1.15; body.castShadow = true; g.add(body);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.2), M(0x11151a, 0.4, 0.3));
  slot.position.set(0, 1.05, 0.36); g.add(slot);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), new THREE.MeshStandardMaterial({ map: labelTex({ sku: 'ETIQUETA', name: 'Envío', dest: '—', order: '', weight: 0 }), roughness: 0.8 }));
  paper.position.set(0, 1.0, 0.42);
  paper.rotation.x = -1.35;
  paper.userData.noCollide = true;
  g.add(paper);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), M(0x2fbf5f, 0.3, 0.2, { emissive: 0x2fbf5f, emissiveIntensity: 0.8 }));
  led.position.set(0.34, 1.42, 0.2); g.add(led);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), mat.metal);
  stand.position.y = 0.45; g.add(stand);
  return { group: g, colliders: [{ x: 0, z: 0, sx: 0.9, sz: 0.7, minY: 0, maxY: 1.5, tag: 'impresora' }] };
}

export function makeScale() { // balanza / báscula de recepción
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.1), mat.metalDark);
  base.position.y = 0.07; g.add(base);
  const plat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 1.0), mat.steel);
  plat.position.y = 0.18; g.add(plat);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), mat.metal);
  post.position.set(-0.55, 0.6, -0.45); g.add(post);
  const disp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.12), mat.black);
  disp.position.set(-0.55, 1.05, -0.42); g.add(disp);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.22), new THREE.MeshBasicMaterial({ map: signTex('0.0 kg', { bg: '#07131c', fg: '#31d1a6', w: 256, h: 128 }) }));
  screen.position.set(-0.55, 1.05, -0.35); g.add(screen);
  return { group: g, colliders: [{ x: 0, z: 0, sx: 1.3, sz: 1.1, minY: 0, maxY: 0.3, tag: 'balanza' }] };
}

export function makeChute({ w = 1.6, d = 3.0, h = 1.0, color = 0x2f8fff } = {}) {
  const g = new THREE.Group();
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), M(0x555c63, 0.6, 0.4));
  ramp.position.y = h; ramp.rotation.x = -0.32; ramp.castShadow = true; g.add(ramp);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, d), M(color, 0.5, 0.3));
    rail.position.set(s * w / 2, h + 0.14, 0); rail.rotation.x = -0.32; g.add(rail);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 0.5), new THREE.MeshStandardMaterial({ map: signTex('', { bg: '#0d2b45', w: 256, h: 128 }), roughness: 0.6 }));
  sign.position.set(0, h + 1.0, -d / 2 + 0.2);
  sign.userData.noCollide = true;
  g.add(sign);
  return { group: g, colliders: [{ x: 0, z: 0, sx: w, sz: d, minY: 0, maxY: h + 0.4, tag: 'chute' }] };
}

/* =============================== EXTERIOR =============================== */
export function makeTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.2, 8), M(0x6b4d2f, 0.95));
  trunk.position.y = 1.1; trunk.castShadow = true; g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.5 - i * 0.35, 1.8, 8), M(0x2f6b3a, 0.95, 0, { flatShading: true }));
    c.position.y = 2.2 + i * 0.85;
    c.castShadow = true;
    g.add(c);
  }
  return { group: g, colliders: [{ x: 0, z: 0, sx: 0.45, sz: 0.45, minY: 0, maxY: 2.5, tag: 'arbol' }] };
}

export function makeStreetLight({ height = 8 } = {}) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, height, 8), mat.metalDark);
  pole.position.y = height / 2; pole.castShadow = true; g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.14), mat.metalDark);
  arm.position.set(1.0, height - 0.1, 0); g.add(arm);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.18, 0.4), M(0x2a2f34, 0.6, 0.5));
  lamp.position.set(1.9, height - 0.2, 0); g.add(lamp);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.35), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }));
  glow.rotation.x = Math.PI / 2;
  glow.position.set(1.9, height - 0.3, 0); g.add(glow);
  return { group: g, colliders: [{ x: 0, z: 0, sx: 0.3, sz: 0.3, minY: 0, maxY: height, tag: 'poste' }] };
}

export function makeCone() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), M(0x22262a, 0.9));
  base.position.y = 0.025; g.add(base);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 10), M(0xef6c1a, 0.7));
  cone.position.y = 0.35; cone.castShadow = true; g.add(cone);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.09, 10), M(0xe8eef2, 0.6));
  band.position.y = 0.33; g.add(band);
  return { group: g, colliders: [] };
}

export function makeBarrel() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), M(0x2f6bb0, 0.5, 0.6));
  b.position.y = 0.45; b.castShadow = true; g.add(b);
  for (const y of [0.28, 0.62]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.06, 14), mat.metal);
    r.position.y = y; g.add(r);
  }
  return { group: g, colliders: [{ x: 0, z: 0, sx: 0.66, sz: 0.66, minY: 0, maxY: 0.95, tag: 'barril' }] };
}

export function makeFenceRun(x0, z0, x1, z1, { height = 2.6, postEvery = 4 } = {}) {
  const g = new THREE.Group();
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const mid = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, height, 0.1), mat.metal);
  for (let t = 0; t <= len; t += postEvery) {
    const p = new THREE.Mesh(post.geometry, mat.metal);
    p.position.set(mid.x + Math.sin(yaw) * (t - len / 2), height / 2, mid.z + Math.cos(yaw) * (t - len / 2));
    g.add(p);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, len), mat.metal);
  rail.position.set(mid.x, height - 0.2, mid.z); rail.rotation.y = yaw; g.add(rail);
  const rail2 = rail.clone(); rail2.position.y = height - 0.75; rail2.position.set(mid.x, height - 0.75, mid.z); g.add(rail2);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, height - 0.9),
    new THREE.MeshStandardMaterial({ color: 0x9fb0bb, transparent: true, opacity: 0.18, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 }));
  mesh.position.set(mid.x, (height - 0.9) / 2 + 0.1, mid.z);
  mesh.rotation.y = yaw + Math.PI / 2;
  mesh.userData.noCollide = true;
  g.add(mesh);
  return { group: g, colliders: [{ x: mid.x, z: mid.z, sx: Math.abs(dx) + 0.3, sz: Math.abs(dz) + 0.3, minY: 0, maxY: height, tag: 'cerco' }] };
}

export function makeSignBoard({ text, sub = '', w = 3, h = 1, bg = '#0b5aa8', fg = '#ffffff', h2 = 3.2, color = null } = {}) {
  const g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTex(text, { sub, bg, fg, accent: color }), roughness: 0.6, side: THREE.DoubleSide }));
  p.position.y = h2;
  p.userData.noCollide = true;
  g.add(p);
  return { group: g, colliders: [] };
}

export function makeFloorDecal({ text, color = '#f0d000', w = 6, h = 3, x = 0, z = 0, yaw = 0, big = false }) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: floorPaintTex(text, color, 512, 256, big), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  m.rotation.set(-Math.PI / 2, 0, yaw);
  m.position.set(x, 0.015, z);
  m.renderOrder = 1;
  m.userData.noCollide = true;
  return m;
}

export function makeZoneMark({ text, color = '#31d1a6', w = 6, h = 6, x = 0, z = 0 }) {
  const g = new THREE.Group();
  const border = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.18, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  border.rotation.x = -Math.PI / 2;
  border.position.set(x, 0.016, z);
  border.renderOrder = 1;
  border.userData.noCollide = true;
  g.add(border);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)),
    new THREE.LineBasicMaterial({ color })
  );
  edges.rotation.x = -Math.PI / 2;
  edges.position.set(x, 0.02, z);
  g.add(edges);
  if (text) {
    const dec = makeFloorDecal({ text, color, w: w * 0.9, h: h * 0.45, x, z, big: true });
    g.add(dec);
  }
  return g;
}

export function makePalletRack({ bays = 6, bayLen = 2.6, h = 4.2 } = {}) {
  const g = new THREE.Group();
  const len = bays * bayLen;
  for (const sx of [-1, 1]) {
    for (let i = 0; i <= bays; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), mat.beamBlue);
      post.position.set(sx * 0.6, h / 2, -len / 2 + i * bayLen);
      post.castShadow = true;
      g.add(post);
    }
  }
  for (const y of [2.0, 4.0]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, len), mat.beam);
    for (const sx of [-1, 1]) {
      const b = beam.clone();
      b.position.set(sx * 0.6, y, 0);
      g.add(b);
    }
  }
  return { group: g, colliders: [{ x: 0, z: 0, sx: 1.4, sz: len, minY: 0, maxY: h, tag: 'rackPallet' }], size: { len, h } };
}

export function makeCart() { // carrito de picking
  const g = new THREE.Group();
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 1.0), M(0x2f6bb0, 0.5, 0.5));
  basket.position.y = 0.85; basket.castShadow = true; g.add(basket);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.35, 0.9), M(0x1b2b3a, 0.8, 0.2));
  inner.position.y = 0.92; g.add(inner);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), mat.metal);
  handle.position.set(0, 1.15, 0.5); g.add(handle);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = wheel(0.09, 0.06, sx * 0.29, 0.09, sz * 0.4);
    g.add(w.wheel);
  }
  return { group: g, colliders: [{ x: 0, z: 0, sx: 0.75, sz: 1.05, minY: 0, maxY: 1.1, tag: 'carrito' }] };
}

export function makeTote({ color = 0x1f6fb2 } = {}) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.45), M(color, 0.6, 0.15));
  b.position.y = 0.2; b.castShadow = true; g.add(b);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.36), M(0x10202c, 0.9, 0.1));
  inner.position.y = 0.24; g.add(inner);
  g.userData.kind = 'tote';
  return { group: g, colliders: [] };
}

export function makePalletJack() { // transpaleta manual
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 1.1), M(0xd34b2a, 0.5, 0.6));
  body.position.set(0, 0.22, 0); body.castShadow = true; g.add(body);
  for (const s of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.15), mat.steel);
    fork.position.set(s * 0.28, 0.12, 0.6); g.add(fork);
  }
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.0, 0.09), M(0x2b2b2e, 0.7, 0.4));
  handle.position.set(0, 0.7, -0.5); handle.rotation.x = -0.25; g.add(handle);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.09), M(0xd34b2a, 0.6, 0.3));
  grip.position.set(0, 1.18, -0.62); g.add(grip);
  return { group: g, colliders: [{ x: 0, z: 0.3, sx: 0.65, sz: 1.5, minY: 0, maxY: 0.35, tag: 'transpaleta' }] };
}

export function makeCrate({ w = 1.2, h = 0.9, d = 0.9 } = {}) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat.wood);
  b.position.y = h / 2; b.castShadow = true; g.add(b);
  return { group: g, colliders: [{ x: 0, z: 0, sx: w, sz: d, minY: 0, maxY: h, tag: 'caja' }] };
}

export function makePipeRack() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 1.0), mat.metalDark);
  base.position.y = 0.12; g.add(base);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), mat.metalDark);
    post.position.set(s * 1.4, 0.8, 0); g.add(post);
  }
  for (let i = 0; i < 3; i++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.0, 12), M(0x8a949c, 0.4, 0.8));
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 0.45 + i * 0.45, -0.15 + i * 0.06);
    pipe.castShadow = true;
    g.add(pipe);
  }
  return { group: g, colliders: [{ x: 0, z: 0, sx: 3.1, sz: 1.1, minY: 0, maxY: 1.5, tag: 'tuberia' }] };
}

export { mat as materials };
