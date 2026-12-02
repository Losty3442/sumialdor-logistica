/* =========================================================================
   MOTOR DE MISIONES — máquina de estados, puntuación, marcadores 3D,
   registro de objetos del mundo y router de estaciones.
   ========================================================================= */
import * as THREE from 'three';
import { PRODUCT, CLIENTS, COSTOS } from './data.js';
import { slotPos, slotKey, parseSlot, ZONES, POI, DESTINOS, DOCKS, RACK, YARD, WH } from './layout.js';
import * as P from '../world/props.js';
import { fmtTime, fmtMoney, v3, clamp } from '../core/utils.js';
import { buildMissions } from './missions/index.js';
import { missionTarget } from './guidance.js';

let itemSeq = 0;

export class Story {
  constructor(ctx) {
    this.ctx = ctx;
    this.defs = buildMissions(ctx);
    this.index = -1;
    this.def = null;
    this.s = {};
    this.step = 0;
    this.clock = 0;
    this.missionTime = 0;
    this.score = 0;
    this.mScore = 0;
    this.errors = 0;
    this.mErrors = 0;
    this.decisions = 0;
    this.correct = 0;
    this.paused = true;
    this.dirty = true;
    this.mInteractions = [];
    this.progress = null;
    this.log = [];
    this.beacon = this._makeBeacon();
    ctx.worldItems = ctx.worldItems || [];
  }

  /* ======================= ciclo de misión ======================= */
  start(index) {
    if (index < 0 || index >= this.defs.length) return;
    this.clearMission();
    this.index = index;
    this.def = this.defs[index];
    this.s = { def: this.def };
    this.step = 0;
    this.missionTime = 0;
    this.mScore = 0;
    this.mErrors = 0;
    this.mDecisions = 0;
    this.mCorrect = 0;
    this.paused = false;
    this.progress = null;
    this.missionStartClock = this.clock;
    this._lastBeaconKey = null;
    for (const step of this.def.steps) delete step.doneFlag;
    try {
      this.def.setup?.(this.s, this);
    } catch (e) { console.error('[misión setup]', e); }
    this.enterStep(0);
    this.ctx.hud.setMission(this.missionInfo());
    this.ctx.audio.chime();
    this.ctx.hud.openCard({
      kicker: this.def.code,
      title: this.def.title,
      body: [...this.def.intro, ...(this.def.briefing?.(this.s, this) || [])],
      tech: this.def.tech,
      onClose: () => { this.ctx.hud.focus(); }
    });
    this.refreshHUD();
    this.log.push({ t: this.clock, ev: 'INICIO', detalle: this.def.title });
  }

  enterStep(i) {
    const step = this.def.steps[i];
    if (!step) return;
    this.step = i;
    this.dirty = true;
    try { step.onEnter?.(this.s, this); } catch (e) { console.error('[paso onEnter]', e); }
  }

  advance() {
    const step = this.def.steps[this.step];
    step.doneFlag = true;
    this.ctx.audio.ok();
    const next = this.def.steps[this.step + 1];
    if (!next) return this.finish();
    this.ctx.hud.toast('✔ Objetivo cumplido', step.text, 'ok');
    this.enterStep(this.step + 1);
  }

  update(dt) {
    this.clock += dt;
    if (this.paused || !this.def) return;
    this.missionTime += dt;
    const step = this.def.steps[this.step];
    if (step) {
      try {
        step.update?.(dt, this.s, this);
        if (step.done?.(this.s, this)) this.advance();
      } catch (e) { console.error('[paso update]', e); }
    }
    if (this.s.onUpdate) { try { this.s.onUpdate(dt, this); } catch (e) { console.error(e); } }
    if (!this.paused) {
      const target = missionTarget(this);
      if (target) this.setBeacon(target.x, target.y, target.z, 0xffb020, target.label);
    }
    if (this.beacon?.visible) this.beacon.children[1].rotation.y += dt * 1.6;
    if (this.dirty) { this.refreshHUD(); this.dirty = false; }
  }

  finish() {
    this.paused = true;
    this.clearMissionInteractions();
    this.hideBeacon();
    const def = this.def;
    const timeBonus = Math.max(0, Math.round((def.targetTime - this.missionTime) * 4));
    const errPenalty = this.mErrors * 40;
    const total = Math.max(0, this.mScore + timeBonus - errPenalty);
    this.score += total;
    this.ctx.audio.chime();
    this.ctx.celebrateAll();
    const unlocked = Math.max(this.ctx.progress.unlocked || 1, this.index + 2);
    this.ctx.progress.unlocked = Math.min(unlocked, this.defs.length);
    this.ctx.saveProgress();
    this.log.push({ t: this.clock, ev: 'FIN', detalle: `${def.title} · ${total} pts · ${this.mErrors} errores` });
    this.ctx.hud.showResults({
      kicker: 'MISIÓN COMPLETADA',
      title: def.title,
      kpis: [
        { k: 'Puntaje misión', v: total, good: total > 0 },
        { k: 'Tiempo', v: fmtTime(this.missionTime) },
        { k: 'Objetivo de tiempo', v: fmtTime(def.targetTime) },
        { k: 'Errores', v: this.mErrors, bad: this.mErrors > 0 },
        { k: 'Decisiones correctas', v: `${this.mCorrect}/${this.mDecisions}` },
        { k: 'Puntaje total', v: this.score, good: true },
        { k: 'Precisión', v: this.accuracy() + '%' }
      ],
      lesson: def.lesson,
      onContinue: () => this.ctx.nextMission(),
      onRetry: () => this.start(this.index),
      onReport: () => this.downloadReport(false)
    });
  }

  accuracy() {
    if (this.mDecisions === 0) return 100;
    return Math.round((this.mCorrect / this.mDecisions) * 100);
  }

  /* ======================= objetos del mundo ======================= */
  spawnItem(kind, opts = {}) {
    let mesh;
    if (kind === 'caja') {
      const b = P.makeBox({ w: opts.w ?? 0.62, h: opts.h ?? 0.46, d: opts.d ?? 0.52, sku: opts.sku, dest: opts.dest, order: opts.order });
      mesh = b.group;
    } else if (kind === 'paquete') {
      const b = P.makeBox({ w: opts.w ?? 0.7, h: opts.h ?? 0.5, d: opts.d ?? 0.6, sku: opts.sku, dest: opts.dest, order: opts.order });
      mesh = b.group;
      const sello = new THREE.Mesh(new THREE.BoxGeometry((opts.w ?? 0.7) * 1.02, (opts.h ?? 0.5) * 0.12, (opts.d ?? 0.6) * 1.02), new THREE.MeshStandardMaterial({ color: 0xffb020, roughness: 0.6 }));
      sello.position.y = (opts.h ?? 0.5) * 0.5;
      mesh.add(sello);
    } else if (kind === 'tote') {
      const t = P.makeTote({ color: opts.color ?? 0x1f6fb2 });
      mesh = t.group;
      opts.data = { units: [], ...(opts.data || {}) };
      opts.data.units = opts.data.units || [];
    } else if (kind === 'pallet') {
      const pl = P.makePalletLoad(opts.sku || 'AGU-001', opts.layers ?? 2);
      mesh = pl.group;
    }
    const x = opts.x ?? 0, z = opts.z ?? 0;
    mesh.position.set(x, opts.y ?? 0, z);
    mesh.rotation.y = opts.rot ?? 0;
    this.ctx.scene.add(mesh);
    const item = {
      id: 'it' + (++itemSeq), kind, sku: opts.sku || null, mesh,
      pos: new THREE.Vector3(x, opts.y ?? 0, z), state: 'world', data: opts.data || {}
    };
    this.ctx.worldItems.push(item);
    return item;
  }

  removeItem(item) {
    if (!item) return;
    item.mesh.parent?.remove(item.mesh);
    const i = this.ctx.worldItems.indexOf(item);
    if (i >= 0) this.ctx.worldItems.splice(i, 1);
  }

  clearItems() {
    for (const it of this.ctx.worldItems.slice()) this.removeItem(it);
    this.ctx.worldItems.length = 0;
  }

  interact(cfg) {
    const it = this.ctx.interactions.add(cfg);
    this.mInteractions.push(it);
    return it;
  }

  clearMissionInteractions() {
    for (const it of this.mInteractions) this.ctx.interactions.remove(it);
    this.mInteractions.length = 0;
  }

  clearMission() {
    // al cambiar de misión el jugador queda a pie y con las manos libres
    const player = this.ctx.player;
    if (player?.inVehicle) { try { player.vehicle.exit(); } catch { /* ignorar */ } }
    if (player?.carry) { player.carry = null; player.model.setState('idle'); }
    this.clearMissionInteractions();
    const auto = this.ctx.world.npcForklift;
    if (auto) {
      auto.script = auto.scriptStep = auto.scriptTarget = auto.scriptDone = null;
    }
    for (const vehicle of Object.values(this.ctx.vehicles)) {
      if (vehicle.load?.item && this.ctx.worldItems.includes(vehicle.load.item)) vehicle.load = null;
    }
    this.clearItems();
    this.hideBeacon();
    this.ctx.hud.clearAlarms();
  }

  /* ======================= marcador 3D ======================= */
  _makeBeacon() {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 6, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 3;
    g.add(beam);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.07, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb020 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    g.add(ring);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 10), new THREE.MeshBasicMaterial({ color: 0xffb020 }));
    arrow.rotation.x = Math.PI;
    arrow.position.y = 3.2;
    g.add(arrow);
    g.visible = false;
    this.ctx.scene.add(g);
    return g;
  }

  setBeacon(x, y, z, color = 0xffb020, label = '') {
    if (![x, y, z].every(Number.isFinite)) return;
    this.beacon.position.set(x, y, z);
    this.beacon.visible = true;
    this.beacon.children.forEach((c) => { if (c.material) c.material.color.setHex(color); });
    this.ctx.hud.setTargets([{ x, z, label: label || this.def?.steps[this.step]?.short || this.def?.title || '' }]);
  }

  hideBeacon() {
    this.beacon.visible = false;
    this.ctx.hud.setTargets([]);
  }

  /* ======================= puntuación ======================= */
  addScore(pts, reason = '') {
    this.mScore += pts;
    this.dirty = true;
    if (reason && pts >= 60) this.ctx.hud.toast('+' + pts + ' pts', reason, 'ok');
  }

  addError(msg, { penalty = 1, points = 50 } = {}) {
    this.mErrors += penalty;
    this.errors += penalty;
    this.mScore = Math.max(0, this.mScore - points);
    this.dirty = true;
    this.ctx.audio.err();
    this.ctx.hud.toast('✖ Error logístico', msg, 'err');
    this.log.push({ t: this.clock, ev: 'ERROR', detalle: msg });
  }

  decide(correcto, msgOk = 'Decisión correcta', msgErr = 'Decisión incorrecta') {
    this.mDecisions++;
    if (correcto) { this.mCorrect++; this.addScore(60, msgOk); }
    else this.addError(msgErr);
  }

  setProgress(i, n, label) {
    this.progress = { i, n, label };
    this.dirty = true;
  }

  /* ======================= router de estaciones ======================= */
  use(id) {
    const h = this.def?.stations?.[id];
    if (h) { h(this.s, this); return true; }
    if (id.startsWith('shelf:')) return this.useShelf(id.slice(6));
    return this.generic(id);
  }

  useShelf(key) {
    const inv = this.ctx.inventory;
    const slot = inv.get(key);
    const m = this.def;
    const player = this.ctx.player;
    const item = player.carry;
    // 1) ¿Guardar caja?
    if (item && item.kind === 'caja') {
      if (this.index === 2 && !this.s.planRead) {
        this.ctx.hud.toast('Plan pendiente', 'Confirma primero el plan de almacenamiento en el WMS.', 'info');
        return true;
      }
      const plan = m?.shelfStore?.(item, key, this.s, this);
      if (plan === 'ignore') return true;
      const expect = this.storageTarget(item.sku);
      if (key !== expect) {
        this.addError(`Ubicación incorrecta: ${item.sku} debe ir a ${expect}. Consultaste ${key}.`);
        this.ctx.hud.toast('WMS', `La ubicación correcta para ${PRODUCT[item.sku]?.name} es ${expect}.`, 'info');
        return true;
      }
      if (slot && slot.sku !== item.sku && slot.qty > 0) {
        this.addError(`La ubicación ${key} ya contiene ${slot.sku}. No se puede mezclar.`);
        return true;
      }
      const units = item.data.units ?? 2;
      const stored = inv.put(key, item.sku, units);
      if (!stored.ok) return true;
      this.ctx.world.syncSlot(key);
      this.removeItem(item);
      player.carry = null;
      player.model.setState('idle');
      this.ctx.audio.scan();
      this.addScore(150, `Almacenado ${units}× ${PRODUCT[item.sku]?.name} en ${key}`);
      this.ctx.hud.toast('WMS actualizado', `+${units} unidades de ${item.sku} en ${key}. Inventario actualizado.`, 'ok');
      this.ctx.refreshWMS();
      m?.onStored?.(item, key, this.s, this);
      this.dirty = true;
      return true;
    }
    // 2) ¿Recoger unidad con tote?
    if (item && item.kind === 'tote') {
      return this.pickUnitFrom(key, item);
    }
    // 3) Información de la ubicación
    const info = slot ? `${slot.sku} · ${slot.qty} uds. · ${PRODUCT[slot.sku]?.name}` : 'Ubicación vacía';
    this.ctx.hud.toast(`Ubicación ${key}`, info, 'info');
    return true;
  }

  /** Recoge 1 unidad de la estantería dentro del tote, validando el pedido asignado */
  pickUnitFrom(key, tote) {
    const inv = this.ctx.inventory;
    const orders = this.ctx.orders;
    // El tote queda asignado a un pedido: el del propio tote o el primero que necesite este SKU.
    // (Se limpia antes de validar la ubicación: si el pedido ya se completó, el tote vuelve a quedar libre.)
    let order = tote.data.orderId ? orders.get(tote.data.orderId) : null;
    const isOpen = (o) => o && o.status === 'EN_PREPARACION' && orders.pickedUnits(o) < orders.totalUnits(o);
    if (!isOpen(order)) { order = null; tote.data.orderId = null; }
    const slot = inv.get(key);
    if (!slot || slot.qty <= 0) {
      this.addError(`La ubicación ${key} está vacía.`);
      return true;
    }
    if (!order) {
      order = this.activeOrdersFor(slot.sku)[0] || null;
      if (order) tote.data.orderId = order.id;
    }
    if (order) {
      const line = order.lines.find((l) => l.sku === slot.sku);
      if (!line || line.picked >= line.qty) {
        const other = this.activeOrdersFor(slot.sku)[0];
        this.addError(`Producto equivocado: el tote está asignado al pedido ${order.id}, que ya no necesita ${slot.sku}.`);
        this.ctx.hud.toast('Pedido', `El pedido ${order.id} solicita: ${order.lines.map((l) => `${l.sku} (${l.picked}/${l.qty})`).join(', ')}.${other ? ' Otro pedido sí necesita este producto: usa un tote nuevo.' : ''}`, 'info');
        return true;
      }
      inv.take(key, 1);
      this.ctx.world.syncSlot(key);
      line.picked++;
      tote.data.units.push(slot.sku);
      this.addUnitVisual(tote, slot.sku);
      this.ctx.audio.scan();
      this.addScore(80, `Pick ${line.picked}/${line.qty} × ${PRODUCT[slot.sku]?.name}`);
      this.ctx.hud.toast('Picking', `${PRODUCT[slot.sku]?.name} · ${line.picked}/${line.qty} · pedido ${order.id}.`, 'ok');
      if (orders.pickedUnits(order) >= orders.totalUnits(order)) {
        this.ctx.hud.toast('Pedido completo', `${order.id} tiene todas sus unidades. Llévalo y valídalo (F) en la estación de PREPARACIÓN.`, 'info');
      }
      this.ctx.refreshWMS();
      this.ctx.hud.updateOrders();
      this.dirty = true;
      return true;
    }
    // Sin pedido activo: solo informa
    this.ctx.hud.toast('Preparación', 'Primero recibe un pedido en el terminal WMS para saber qué recoger.', 'info');
    return true;
  }

  addUnitVisual(tote, sku) {
    const n = tote.data.units.length;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.16), new THREE.MeshStandardMaterial({ color: 0xcf9c6a, roughness: 0.9 }));
    b.position.set(((n - 1) % 3) * 0.17 - 0.17, 0.16 + Math.floor((n - 1) / 3) * 0.18, 0);
    tote.mesh.add(b);
  }

  activePickOrder() {
    for (const o of this.ctx.orders.list) {
      if (o.status === 'EN_PREPARACION' && this.ctx.orders.pickedUnits(o) < this.ctx.orders.totalUnits(o)) return o;
    }
    return null;
  }

  /** Pedidos en preparación que aún necesitan unidades de un SKU */
  activeOrdersFor(sku) {
    return this.ctx.orders.list.filter((o) => o.status === 'EN_PREPARACION'
      && o.lines.some((l) => l.sku === sku && l.picked < l.qty));
  }

  storageTarget(sku) {
    return this.def?.storagePlan?.[sku] || STORAGE_PLAN[sku] || 'A-01-N1';
  }

  /** Ubicación "enfocada" según lo que el jugador lleva: guía el auto-apuntado de las estanterías */
  slotFocusKey() {
    const item = this.ctx.player?.carry;
    if (!item) return null;
    if (item.kind === 'caja') {
      const custom = this.def?.shelfStore?.(item, null, this.s, this);
      if (typeof custom === 'string' && custom !== 'ignore') return custom;
      return this.storageTarget(item.sku);
    }
    if (item.kind === 'tote') {
      let order = item.data.orderId ? this.ctx.orders.get(item.data.orderId) : null;
      const orders = this.ctx.orders;
      const open = (o) => o && o.status === 'EN_PREPARACION' && orders.pickedUnits(o) < orders.totalUnits(o);
      if (!open(order)) order = this.activePickOrder();   // el pedido del tote ya se completó: apunta al siguiente
      if (order) {
        const line = order.lines.find((l) => l.picked < l.qty);
        if (line) {
          const loc = this.ctx.inventory.locationsOf(line.sku)[0];
          if (loc) return loc.key;
        }
      }
    }
    return null;
  }

  /* etiquetas dinámicas para las ubicaciones de estantería */
  slotLabel(key) {
    const player = this.ctx.player;
    const item = player.carry;
    const inv = this.ctx.inventory;
    const slot = inv.get(key);
    if (item && item.kind === 'caja') return `Guardar caja ${item.sku} en ${key}`;
    if (item && item.kind === 'tote') {
      const orders = this.ctx.orders;
      let order = item.data.orderId ? orders.get(item.data.orderId) : null;
      if (!order && slot) order = this.activeOrdersFor(slot.sku)[0] || null;
      if (order) {
        const line = order.lines.find((l) => slot && l.sku === slot.sku);
        if (line) return `Recoger ${line.picked}/${line.qty} × ${PRODUCT[line.sku]?.name} · ${order.id}`;
      }
      return `Revisar ${key}`;
    }
    return `Consultar ${key}`;
  }

  slotSub(key) {
    const slot = this.ctx.inventory.get(key);
    if (!slot || slot.qty === 0) return 'Vacía';
    return `${PRODUCT[slot.sku]?.name || slot.sku} · ${slot.qty} uds.`;
  }

  slotEnabled(key) {
    if (!this.def) return false;
    return true;
  }

  /* ======================= entrega de cargas (tecla F) ======================= */
  handleDrop(player) {
    const item = player.carry;
    if (!item) return false;
    const res = this.def?.onDrop?.(item, player, this.s, this);
    if (!res) return false;
    if (res === true) return true;
    player.dropCarryAt(res.pos);
    this.def?.onDropped?.(item, res, this.s, this);
    return true;
  }

  /* ======================= eventos del vehículo ======================= */
  onVehicleImpact(veh, speed) {
    if (this.paused) return;
    this.addError(`Impacto con ${veh.name} a ${(speed * 3.6).toFixed(0)} km/h. Reduce la velocidad en zonas de tránsito.`);
  }
  onSafetyViolation(veh) {
    if (this.paused) return;
    this.addError('Norma de seguridad: no se circula con la carga levantada. Baja las horquillas.');
  }
  onNearMiss(veh) {
    if (this.paused || this._nearMissCd > this.clock) return;
    this._nearMissCd = this.clock + 6;
    this.addError('Casi atropellas a un compañero. Prioridad de paso al peatón.', { points: 30 });
  }

  /* ======================= HUD ======================= */
  missionInfo() {
    if (!this.def) return {};
    return {
      stage: this.def.stage,
      title: this.def.title,
      objective: this.def.steps[this.step]?.text || this.def.objective,
      hint: this.def.steps[this.step]?.hint || '',
      ...this.def.instructions?.(this.s, this),
      steps: this.def.steps.map((s, i) => ({
        text: s.short || s.text,
        state: i < this.step ? 'done' : i === this.step ? 'active' : 'pending'
      })),
      progress: this.progress
    };
  }

  refreshHUD() {
    const hud = this.ctx.hud;
    hud.setMission(this.missionInfo());
    hud.setStats({
      time: this.missionTime,
      score: this.score + this.mScore,
      errors: this.errors,
      accuracy: this.accuracy(),
      orders: `${this.ctx.orders.completados.length}/${this.ctx.orders.list.length}`,
      carry: this.describeCarry(),
      tech: this.def?.tech?.[0] || '—'
    });
  }

  describeCarry() {
    const c = this.ctx.player.carry;
    if (!c) return 'Manos vacías';
    if (c.kind === 'tote') return `Tote ${c.data.orderId || 'de picking'} · ${c.data.units.length} uds`;
    if (c.kind === 'pallet') return 'Palet (montacargas)';
    return c.kind === 'paquete' ? `Paquete ${c.data.orderId || c.sku || ''}` : `Caja ${c.sku || ''}`;
  }

  pendingTasks() {
    if (!this.def) return [];
    const out = [];
    for (let i = this.step; i < this.def.steps.length; i++) out.push(this.def.steps[i].short || this.def.steps[i].text);
    return out;
  }

  /* ======================= informe ======================= */
  reportText(full = true) {
    const inv = this.ctx.inventory;
    const o = this.ctx.orders;
    const L = [];
    L.push('==============================================');
    L.push('  INFORME LOGÍSTICO — CEDIS UnpLog S.A.C.');
    L.push('==============================================');
    L.push(`Fecha de jornada : ${new Date().toLocaleString('es-PE')}`);
    L.push(`Avance           : ${this.index + 1} de ${this.defs.length} etapas`);
    L.push('');
    L.push('--- INDICADORES OPERATIVOS ---');
    L.push(`Tiempo total de operación : ${fmtTime(this.clock)}`);
    L.push(`Puntaje acumulado         : ${this.score}`);
    L.push(`Precisión de decisiones   : ${this.accuracy()}%`);
    L.push(`Errores / incidencias     : ${this.errors}`);
    L.push(`Pedidos registrados       : ${o.list.length}`);
    L.push(`Pedidos despachados       : ${o.completados.length}`);
    L.push(`Pedidos entregados        : ${o.entregados.length}`);
    L.push(`Unidades despachadas      : ${this.ctx.state.totalDespachado || 0}`);
    L.push(`Unidades recibidas        : ${this.ctx.state.totalRecibido || 0}`);
    L.push(`Kilómetros recorridos     : ${(this.ctx.state.kmRecorridos || 0).toFixed(1)} km`);
    L.push('');
    L.push('--- INVENTARIO ACTUAL (WMS) ---');
    inv.snapshot().forEach((s) => L.push(`${s.sku}  ${String(s.qty).padStart(4)} uds  ${s.name}`));
    L.push(`Total de unidades en stock: ${inv.totalUnits()}`);
    L.push(`Valor estimado del stock  : ${fmtMoney(inv.valueBySku())}`);
    L.push('');
    L.push('--- PEDIDOS (TMS) ---');
    o.list.forEach((ord) => {
      L.push(`${ord.id} ${ord.client} → ${ord.dest} [${ord.status}] valor ${fmtMoney(o.valor(ord))} peso ${o.peso(ord).toFixed(2)} kg`);
      ord.lines.forEach((l) => L.push(`    - ${l.sku} x${l.qty} (recogido ${l.picked})`));
    });
    L.push('');
    L.push('--- COSTOS LOGÍSTICOS ESTIMADOS ---');
    const c = o.costoLogistico(this.log);
    L.push(`Mano de obra (${(this.clock / 3600).toFixed(2)} h × S/ ${COSTOS.horaHombre}) : ${fmtMoney(c.manoObra)}`);
    L.push(`Transporte (${(12.5 * Math.max(1, o.entregados.length)).toFixed(1)} km × S/ ${COSTOS.costoPorKm}) : ${fmtMoney(c.transporte * Math.max(1, o.entregados.length))}`);
    L.push(`Almacenamiento            : ${fmtMoney(c.inventario)}`);
    L.push(`Penalidades por errores   : ${fmtMoney(c.errores)}`);
    const total = c.manoObra + c.transporte * Math.max(1, o.entregados.length) + c.inventario + c.errores;
    L.push(`COSTO LOGÍSTICO TOTAL     : ${fmtMoney(total)}`);
    L.push(`Costo por pedido entregado: ${fmtMoney(total / Math.max(1, o.entregados.length))}`);
    L.push('');
    L.push('--- LECCIONES DE LA JORNADA ---');
    this.defs.slice(0, this.index + 1).forEach((d) => L.push(`• ${d.title}: ${d.lesson.replace(/<[^>]+>/g, '')}`));
    L.push('');
    L.push('Generado por Logistics Tycoon · simulador de logística empresarial');
    return L.join('\n');
  }

  downloadReport(full = true) {
    const txt = this.reportText(full);
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Informe_Logistico_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ======================= genéricos ======================= */
  generic(id) {
    const hud = this.ctx.hud;
    switch (id) {
      case 'wms':
        hud.updateInventory();
        hud.togglePanel('panel-inventory');
        hud.openCard({
          kicker: 'WMS · Warehouse Management System',
          title: 'Terminal de gestión de almacén',
          body: [
            '<p>El <b>WMS</b> es el cerebro del centro de distribución: registra cada ubicación, cada unidad y cada movimiento.</p>',
            '<ul><li>Controla el inventario por ubicación (pasillo-cuerpo-nivel).</li><li>Sugiere dónde almacenar según rotación y espacio.</li><li>Genera las tareas de picking y valida cantidades.</li></ul>',
            '<p>En esta etapa no hay una tarea asignada: abre el panel de inventario para consultar el stock real del almacén.</p>'
          ],
          tech: ['WMS', 'Códigos QR', 'Trazabilidad']
        });
        return true;
      case 'tms':
        hud.updateOrders();
        hud.togglePanel('panel-orders');
        hud.openCard({
          kicker: 'TMS · Transportation Management System',
          title: 'Planificación de transporte y GPS',
          body: [
            '<p>El <b>TMS</b> planifica los vehículos, las rutas y las ventanas horarias de entrega; el <b>GPS</b> permite seguir cada unidad en tiempo real.</p>',
            '<ul><li>Asigna el camión y la bahía de despacho según el destino.</li><li>Optimiza la secuencia de entregas para reducir kilómetros.</li><li>Informa al cliente el estado del pedido (tracking).</li></ul>'
          ],
          tech: ['TMS', 'GPS', 'Telemetría']
        });
        return true;
      case 'iot':
        hud.openCard({
          kicker: 'IoT · Internet de las Cosas',
          title: 'Sensores de condiciones de almacenamiento',
          body: [
            '<p>Los sensores <b>IoT</b> miden temperatura, humedad y vibración de la mercancía en tiempo real.</p>',
            `<p>Temperatura actual del rack C: <b>${(this.ctx.state.iotTemp ?? 4.1).toFixed(1)} °C</b> (rango permitido 2-8 °C).</p>`,
            '<p>Si un producto refrigerado sale de rango, el sistema avisa y se debe reubicar o corregir el equipo de frío.</p>'
          ],
          tech: ['IoT', 'Cadena de frío', 'Alertas automáticas']
        });
        return true;
      case 'totes':
        if (this.ctx.player.carry) { hud.toast('Manos ocupadas', 'Suelta lo que llevas (F) antes de coger un tote.', 'warn'); return true; }
        this.ctx.player.pickUp(this.spawnItem('tote', { x: this.ctx.player.pos.x, z: this.ctx.player.pos.z }));
        hud.toast('Tote', 'Tote vacío en mano. Acércate a las estanterías y pulsa E para recoger unidades.', 'ok');
        return true;
      default:
        if (id.startsWith('belt_')) {
          const player = this.ctx.player;
          if (!player.carry) { hud.toast('Cinta', 'No llevas nada para colocar en la cinta.', 'warn'); return true; }
          const item = player.carry;
          const beltId = id.slice(5);
          const belt = this.ctx.world.belts.find((b) => b.id === beltId);
          const p0 = belt.pts[0];
          player.dropCarryAt({ x: p0.x, z: p0.z, y: belt.height + 0.25, rot: 0 });
          this.ctx.onBelt.push({ item, beltId, dist: 0 });
          this.ctx.audio.beep();
          hud.toast('Cinta transportadora', `La carga viaja automáticamente hacia ${beltId === 'REC' ? 'inspección' : 'clasificación'}. Es la automatización del flujo interno (conveyor).`, 'info');
          return true;
        }
        return false;
    }
  }
}

export const STORAGE_PLAN = {
  'ATU-001': 'A-05-N2',
  'ARR-001': 'B-02-N1',
  'JUG-001': 'C-07-N1',
  'DET-001': 'B-06-N1',
  'FID-001': 'A-03-N1',
  'LEC-001': 'B-04-N2',
  'GAS-001': 'C-03-N1',
  'AGU-001': 'C-05-N2'
};
