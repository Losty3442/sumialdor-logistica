/* =========================================================================
   LOGISTICS TYCOON · Centro de Distribución — punto de entrada.
   Render, bucle de juego, entrada de teclado/ratón, ciclo de misiones.
   ========================================================================= */
import * as THREE from 'three';
import { clamp } from './core/utils.js';
import { CollisionWorld } from './core/collision.js';
import { Interactions } from './core/interaction.js';
import { AudioEngine } from './core/audio.js';
import { Inventory, Orders } from './game/systems/inventory.js';
import { Story } from './game/story.js';
import { HUD } from './ui/hud.js';
import { buildWorld } from './world/world.js';
import { Player } from './player/player.js';
import { Forklift, Truck } from './vehicles/vehicles.js';
import { POI, WH } from './game/layout.js';

const $ = (id) => document.getElementById(id);
const canvas = $('viewport');

/* ============================ RENDER ============================ */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const renderScale = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(renderScale);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9dc0d8);
scene.fog = new THREE.Fog(0xa9c5da, 110, 420);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(-30, 14, 70);
camera.lookAt(-10, 2, 0);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* luces */
scene.add(new THREE.HemisphereLight(0xcfe2f2, 0x59636b, 0.85));
const sun = new THREE.DirectionalLight(0xfff2dc, 1.85);
sun.position.set(70, 95, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -95;
sun.shadow.camera.right = 95;
sun.shadow.camera.top = 95;
sun.shadow.camera.bottom = -95;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 280;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(new THREE.AmbientLight(0x223038, 0.5));

/* ============================ ESTADO DEL JUEGO ============================ */
let running = false;
let paused = false;
let last = performance.now();

const ctx = {
  renderer, scene, camera,
  colliders: new CollisionWorld(),
  interactions: new Interactions(),
  audio: new AudioEngine(),
  inventory: new Inventory(),
  orders: new Orders(),
  state: {
    totalRecibido: 0, totalDespachado: 0,
    iotTemp: 4.1, iotAlarma: false,
    kmRecorridos: 0, rutaAsignada: '—'
  },
  worldItems: [],
  vehicles: {},
  stations: { list: {}, add(id, pos) { this.list[id] = pos; } },
  onBelt: [],
  progress: loadProgress()
};

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem('lt_progress') || 'null');
    return { unlocked: 1, dayDone: false, ...(p || {}) };
  } catch { return { unlocked: 1, dayDone: false }; }
}

ctx.saveProgress = () => {
  try { localStorage.setItem('lt_progress', JSON.stringify({ unlocked: ctx.progress.unlocked, dayDone: ctx.progress.dayDone })); } catch { /* modo privado */ }
  renderStartList();
};

/* ============================ MUNDO ============================ */
const hud = new HUD(ctx);
ctx.hud = hud;
ctx.inventory.init();
const world = buildWorld(ctx);
ctx.world = world;
ctx.colliders.build();

/* NPCs vs vehículos aparcados: pequeño empuje para que no los atraviesen */
const npcsVsVehicles = (dt) => {
  const C = ctx.colliders;
  for (const n of world.npcs) {
    for (const v of Object.values(ctx.vehicles)) {
      if (Math.abs(v.speed) > 0.5) continue;
      C.resolveOBB(n.pos, 0.34, { x: v.pos.x, z: v.pos.z, yaw: v.yaw, hx: v.hx, hz: v.hz });
    }
  }
};

/* ============================ JUGADOR Y VEHÍCULOS ============================ */
const player = new Player(ctx, POI.PLAYER_START);
ctx.player = player;

const forklift = new Forklift(ctx, { id: 'forklift', name: 'Montacargas', x: POI.FORKLIFT_PARK.x, z: POI.FORKLIFT_PARK.z, yaw: POI.FORKLIFT_PARK.yaw });
scene.add(forklift.group);
ctx.vehicles.forklift = forklift;

const truck = new Truck(ctx, {
  id: 'truck', name: 'Camión de reparto T3', plate: 'A7C-441', color: 0xd97706,
  x: 14, z: WH.maxZ + 5.2, yaw: 0
});
scene.add(truck.group);
ctx.vehicles.truck = truck;
if (world.npcForklift) ctx.vehicles.npcforklift = world.npcForklift;

// el camión conducible reemplaza al camión estático del muelle 3
if (world.trucks.T3) {
  world.trucks.T3.group.visible = false;
  // quita los colisionadores del camión estático: ahora los aporta el camión conducible
  ctx.colliders.boxes = ctx.colliders.boxes.filter((b) =>
    !(b.tag === 'camion'
      && Math.abs((b.minX + b.maxX) / 2 - 14) < 3.5
      && Math.abs((b.minZ + b.maxZ) / 2 - (WH.maxZ + 5.2)) < 7));
  ctx.colliders._dirty = true;
}

/* interacciones dinámicas de vehículos */
const flInt = ctx.interactions.add({
  id: 'forklift_use', pos: new THREE.Vector3(forklift.pos.x, 1.2, forklift.pos.z), radius: 3.6, priority: 4, key: 'E',
  label: () => (forklift.driver ? 'Bajar del montacargas' : 'Conducir montacargas'),
  sub: () => (forklift.driver ? 'Dejar la unidad donde está' : 'Transporta palets · R/F horquillas'),
  enabled: () => !player.inVehicle,
  action: () => { if (forklift.driver) forklift.exit(); else forklift.enter(player); }
});
const truckInt = ctx.interactions.add({
  id: 'truck_use', pos: new THREE.Vector3(truck.pos.x, 1.6, truck.pos.z), radius: 4.4, priority: 4, key: 'E',
  label: () => (truck.driver ? 'Bajar del camión' : 'Conducir camión T3'),
  sub: () => (truck.driver ? 'Estacionar el vehículo' : 'Reparto de última milla'),
  enabled: () => !player.inVehicle,
  action: () => { if (truck.driver) truck.exit(); else truck.enter(player); }
});

/* ============================ HISTORIA ============================ */
const story = new Story(ctx);
ctx.story = story;

/* ============================ ENTRADA ============================ */
const keys = {};
const input = { fwd: false, back: false, left: false, right: false, sprint: false, brake: false, forkUp: false, forkDown: false, camLeft: false, camRight: false, camUp: false, camDown: false };

ctx.input = {
  requestLock() {
    if (!running || document.pointerLockElement === canvas) return;
    try { canvas.requestPointerLock?.(); } catch { /* ignorar */ }
  }
};
hud.focus = hud.focus.bind(hud);

canvas.addEventListener('click', () => { if (running && !hud.isModalOpen() && !paused) ctx.input.requestLock(); });
canvas.addEventListener('wheel', (e) => {
  player.camDistTarget = clamp(player.camDistTarget + Math.sign(e.deltaY) * 0.5, 2.4, 10);
}, { passive: true });

// Giro de cámara con el mouse: con Pointer Lock o arrastrando (clic sostenido) si el lock no está activo
let dragLook = false;
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0 && running && !hud.isModalOpen() && !paused) dragLook = true;
});
document.addEventListener('mouseup', () => { dragLook = false; });
document.addEventListener('mousemove', (e) => {
  const locked = document.pointerLockElement === canvas;
  const dragging = dragLook && running && !paused && !hud.isModalOpen() && !hud.isScreenOpen();
  if ((!locked && !dragging) || !running || paused || hud.isModalOpen() || hud.isScreenOpen()) return;
  player.lookWithMouse(e.movementX, e.movementY);
});

document.addEventListener('pointerlockchange', () => {
  player.clearMouseLook();
  const locked = document.pointerLockElement === canvas;
  if (!locked && running && !paused && !hud.isModalOpen() && !hud.isScreenOpen()) pauseGame();
});

window.addEventListener('keydown', (e) => {
  if (hud.handleKey(e)) { e.preventDefault(); return; }
  keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); hud.togglePanel('panel-inventory'); return; }
  if (e.code === 'KeyO') { hud.togglePanel('panel-orders'); return; }
  if (e.code === 'KeyM') { hud.togglePanel('hud-map'); return; }
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'Escape') {
    if (!running || hud.isResultsOpen()) return;
    if (paused) resumeGame(); else pauseGame();
    return;
  }
  if (!running || paused) return;
  if (e.code === 'KeyE') {
    if (player.inVehicle) player.vehicle.exit();
    else player.useInteraction();
  }
  if (e.code === 'KeyF' && !player.inVehicle) onCarryAction();
  // Montacargas: F también recoge/suelta el palet (además de bajar horquillas)
  if (e.code === 'KeyF' && player.inVehicle && player.vehicle.type === 'forklift' && !e.repeat) {
    const v = player.vehicle;
    if (v.load) v.dropPallet();
    else if (v.pickCandidate?.ready) v.pickPallet(v.pickCandidate.item);
    else if (v.pickCandidate && (v.forkTipCd || 0) < story.clock) {
      v.forkTipCd = story.clock + 3;
      ctx.hud.toast('Montacargas', 'Baja del todo las horquillas (F) para insertarlas bajo el palet.', 'warn');
    }
  }
});

window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function readInput() {
  input.fwd = !!keys.KeyW;
  input.back = !!keys.KeyS;
  input.left = !!keys.KeyA;
  input.right = !!keys.KeyD;
  input.camLeft = !!keys.ArrowLeft;
  input.camRight = !!keys.ArrowRight;
  input.camUp = !!keys.ArrowUp;
  input.camDown = !!keys.ArrowDown;
  input.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
  input.brake = !!keys.Space;
  input.forkUp = !!keys.KeyR;
  input.forkDown = !!keys.KeyF;
}

/* ------------------------------ acciones ------------------------------ */
function onCarryAction() {
  if (player.carry) {
    if (!ctx.story.handleDrop(player)) player.dropInFront();
    return;
  }
  const item = player.nearestCarryable(2.4);
  if (!item) return;
  if (item.kind === 'pallet') {
    ctx.hud.toast('Carga pesada', 'Los palets se mueven con el montacargas: inserta las horquillas y recógelos con F.', 'warn');
    return;
  }
  player.pickUp(item);
}

/* ============================ PAUSA ============================ */
function pauseGame() {
  if (!running || paused) return;
  paused = true;
  player.clearMouseLook();
  fillPauseScreen();
  $('screen-pause').classList.remove('hidden');
  document.exitPointerLock?.();
}

function resumeGame() {
  paused = false;
  $('screen-pause').classList.add('hidden');
  ctx.input.requestLock();
}

function fillPauseScreen() {
  const s = story;
  $('pause-kpis').innerHTML = [
    ['Puntaje', String(s.score + s.mScore)],
    ['Tiempo', fmt(story.missionTime)],
    ['Errores', String(s.errors)],
    ['Precisión', s.accuracy() + '%'],
    ['Pedidos OK', `${ctx.orders.completados.length}/${ctx.orders.list.length}`]
  ].map(([k, v]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
  $('pause-objective').textContent = story.missionInfo().objective || '—';
}

function fmt(t) {
  const m = Math.floor(t / 60), sec = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

$('pause-resume').onclick = () => { syncPanels(); resumeGame(); };
$('pause-restart').onclick = () => { paused = false; $('screen-pause').classList.add('hidden'); syncPanels(); story.start(story.index < 0 ? 0 : story.index); ctx.input.requestLock(); };
$('pause-inventory').onclick = () => { hud.togglePanel('panel-inventory'); syncPanels(); };
$('pause-orders').onclick = () => { hud.togglePanel('panel-orders'); syncPanels(); };
function syncPanels() {
  const anyOpen = !$('panel-inventory').classList.contains('hidden') || !$('panel-orders').classList.contains('hidden');
  if (paused && !anyOpen) $('screen-pause').classList.remove('hidden');
  else $('screen-pause').classList.add('hidden');
}

/* ============================ FLUJO DE MISIONES ============================ */
function beginMission(index) {
  $('screen-start').classList.add('hidden');
  $('screen-results').classList.add('hidden');
  $('screen-pause').classList.add('hidden');
  hud.show();
  running = true;
  paused = false;
  ctx.audio.init();
  ctx.audio.resume();
  ctx.audio.ambientOn();
  story.start(clamp(index, 0, story.defs.length - 1));
  ctx.input.requestLock();
}

ctx.nextMission = () => {
  const next = story.index + 1;
  if (next < story.defs.length) beginMission(next);
  else finishDay();
};

function finishDay() {
  ctx.progress.dayDone = true;
  ctx.progress.unlocked = story.defs.length;
  ctx.saveProgress();
  const o = ctx.orders;
  hud.openCard({
    kicker: 'FIN DEL TURNO · INFORME GENERAL',
    title: '¡Jornada logística completada!',
    body: [
      `<p>Completaste las <b>${story.defs.length} etapas</b> del proceso logístico: recepción → inspección → almacenamiento → picking → empaque → despacho → distribución.</p>`,
      `<table class="data"><tbody>
        <tr><td>Puntaje total</td><td><b>${story.score}</b></td></tr>
        <tr><td>Precisión de decisiones</td><td><b>${story.accuracy()}%</b></td></tr>
        <tr><td>Errores acumulados</td><td><b>${story.errors}</b></td></tr>
        <tr><td>Pedidos registrados</td><td><b>${o.list.length}</b></td></tr>
        <tr><td>Pedidos entregados</td><td><b>${o.entregados.length}</b></td></tr>
        <tr><td>Kilómetros recorridos</td><td><b>${(ctx.state.kmRecorridos || 0).toFixed(2)} km</b></td></tr>
      </tbody></table>`,
      '<p>Usa el botón <b>Descargar informe</b> en el resumen de misión para guardar el informe logístico completo (inventario, pedidos, costos y KPIs).</p>'
    ],
    tech: ['WMS', 'TMS', 'IoT', 'GPS', 'KPIs logísticos'],
    onClose: () => { showStartScreen(); }
  });
}

function showStartScreen() {
  running = false;
  paused = false;
  $('screen-start').classList.remove('hidden');
  $('screen-results').classList.add('hidden');
  $('screen-pause').classList.add('hidden');
  hud.clearAlarms();
  renderStartList();
}

function renderStartList() {
  const ul = $('start-missions');
  ul.innerHTML = story.defs.map((d, i) => {
    const done = ctx.progress.dayDone || i < ctx.progress.unlocked - 1;
    const locked = !done && i > ctx.progress.unlocked - 1;
    return `<li class="${done ? 'done' : locked ? 'locked' : ''}" data-i="${i}" title="${locked ? 'Etapa bloqueada: avanza en la jornada para desbloquearla' : 'Clic para jugar esta etapa'}"><b>${d.title}</b><span>${d.stage} · ${d.objective}</span></li>`;
  }).join('');
  ul.querySelectorAll('li').forEach((li) => {
    li.style.cursor = li.classList.contains('locked') ? 'default' : 'pointer';
    li.onclick = () => { if (!li.classList.contains('locked')) beginMission(+li.dataset.i); };
  });
  const canContinue = ctx.progress.unlocked > 1 && !ctx.progress.dayDone;
  $('btn-continue').classList.toggle('hidden', !canContinue);
  $('btn-start').textContent = ctx.progress.dayDone ? 'NUEVO TURNO' : 'INICIAR TURNO';
}

$('btn-start').onclick = () => beginMission(0);
$('btn-continue').onclick = () => beginMission(Math.min(ctx.progress.unlocked - 1, story.defs.length - 1));
$('btn-reset').onclick = () => {
  localStorage.removeItem('lt_progress');
  ctx.progress.unlocked = 1;
  ctx.progress.dayDone = false;
  renderStartList();
  hud.toast('Progreso reiniciado', 'La jornada vuelve a empezar desde la recepción.', 'info');
};
renderStartList();

/* ============================ CINTAS TRANSPORTADORAS ============================ */
function updateBelts(dt) {
  for (const e of ctx.onBelt.slice()) {
    e.dist += 0.85 * dt;
    const p = world.beltPointAt(e.beltId, e.dist);
    if (!p) continue;
    e.item.mesh.position.set(p.x, p.y + 0.3, p.z);
    e.item.pos.set(p.x, p.y + 0.3, p.z);
    if (e.dist >= world.belts.find((b) => b.id === e.beltId).total) {
      const i = ctx.onBelt.indexOf(e);
      if (i >= 0) ctx.onBelt.splice(i, 1);
      e.item.state = 'world';
      ctx.audio.beep();
      ctx.hud.toast('Cinta transportadora',
        e.beltId === 'REC' ? 'La carga llegó a la zona de inspección.' : 'La carga llegó al área de clasificación.',
        'info');
    }
  }
}

/* ============================ BUCLE ============================ */
let hudT = 0;
let monitorT = 0;

function update(dt) {
  readInput();
  const active = running && !paused;
  if (!active) { // menú de pausa o pantalla inicial: mundo congelado
    return;
  }

  if (!hud.isModalOpen()) {
    player.update(dt, input);
  } else {
    player.update(dt, { fwd: false, back: false, left: false, right: false, sprint: false, brake: true, forkUp: false, forkDown: false, camLeft: false, camRight: false, camUp: false, camDown: false });
  }

  // personal IA del almacén
  for (const n of world.npcs) n.update(dt, ctx);
  npcsVsVehicles(dt);
  if (world.npcForklift) world.npcForklift.update(dt);

  // cintas
  for (const u of world.updatables) u.update?.(dt);
  updateBelts(dt);

  // interacciones móviles de vehículos
  flInt.pos.set(forklift.pos.x, 1.2, forklift.pos.z);
  truckInt.pos.set(truck.pos.x, 1.6, truck.pos.z);

  // km del camión de reparto
  if (truck.driver) ctx.state.kmRecorridos = (ctx.state.kmRecorridos || 0) + Math.abs(truck.speed) * dt / 1000;

  // misión
  story.update(dt);

  // HUD
  hudT += dt;
  if (hudT > 0.3) {
    hudT = 0;
    story.refreshHUD();
  }
  monitorT += dt;
  if (monitorT > 2.5) {
    monitorT = 0;
    ctx.refreshWMS?.();
    ctx.refreshTMS?.();
    ctx.refreshIoT?.();
  }
  if (player.inVehicle) {
    const v = player.vehicle;
    hud.setPrompt({ key: 'E', label: `Bajar del ${v.type === 'forklift' ? 'montacargas' : 'camión'}`, sub: 'W/S avanzar · A/D girar · ESPACIO freno' });
    hud.updateVehicle(v);
  } else {
    hud.setPrompt(player.nearestInteraction());
    if (hud.vehicle) hud.setVehicle(null);
  }
  hud.updateMinimap(dt);
}

// Optional diagnostics: ?perf=1 keeps profiling out of normal gameplay.
const perfPanel = new URLSearchParams(location.search).has('perf') ? document.createElement('pre') : null;
if (perfPanel) {
  perfPanel.id = 'performance';
  perfPanel.style.cssText = 'position:fixed;bottom:40px;right:12px;z-index:9999;background:#111;color:#fff;padding:12px;pointer-events:none';
  document.body.appendChild(perfPanel);
}
let perfElapsed = 0, perfFrames = 0, updateMs = 0, renderMs = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  // One update per rendered frame; discard only long interruptions/tab switches.
  const start = performance.now();
  update(Math.min(0.1, elapsed));
  const updated = performance.now();
  renderer.render(scene, camera);
  if (perfPanel && elapsed < 0.5) {
    updateMs += updated - start;
    renderMs += performance.now() - updated;
    perfElapsed += elapsed;
    perfFrames++;
    if (perfElapsed >= 1) {
      perfPanel.textContent = `${Math.round(perfFrames / perfElapsed)} FPS | update ${(updateMs / perfFrames).toFixed(1)} ms | render ${(renderMs / perfFrames).toFixed(1)} ms | calls ${renderer.info.render.calls}`;
      perfElapsed = perfFrames = updateMs = renderMs = 0;
    }
  }
}
/* ============================ ARRANQUE ============================ */
window.__game = ctx;           // acceso de depuración desde la consola
window.__story = story;
window.__player = player;
window.__keys = keys;
window.__input = input;
window.__flags = () => ({ running, paused, modal: hud.isModalOpen(), screen: hud.isScreenOpen(), vehicle: player.vehicle?.type || null });
// avanza la simulación N segundos aunque el navegador tenga la pestaña en segundo plano
window.__tick = (seconds = 1, dt = 1 / 60) => {
  const n = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < n; i++) update(dt);
  renderer.render(scene, camera);
  return { ok: true, frames: n };
};
setTimeout(() => {
  $('loader').classList.add('done');
  requestAnimationFrame(loop);
}, 60);
