/* =========================================================================
   HUD — interfaz completa del juego: misión, estadísticas, avisos,
   tarjetas educativas, decisiones, resultados, paneles y minimapa 2D.
   ========================================================================= */
import { fmtTime } from '../core/utils.js';
import { PRODUCT } from '../game/data.js';
import { RACK, YARD } from '../game/layout.js';

export class HUD {
  constructor(ctx) {
    this.ctx = ctx;
    this.modal = null;          // { kind:'card'|'decision', onClose?, options?, onAnswer? }
    this.targets = [];
    this.alarms = new Map();
    this.vehicle = null;
    this._mmT = 0;
    this._cache = {};
    this.miniCanvas = document.getElementById('minimap');
    this.mini = this.miniCanvas?.getContext('2d') || null;
    this.navigation = document.createElement('div');
    this.navigation.id = 'hud-navigation';
    this.navigation.style.cssText = 'margin-top:8px;color:#ffd36a;font-size:12px;font-weight:600';
    this.$('hud-mission')?.appendChild(this.navigation);
  }

  $(id) { return document.getElementById(id); }

  show() { this.$('hud')?.classList.remove('hidden'); }

  /* ============================ MISIÓN ============================ */
  setMission(info) {
    if (!info) return;
    this.$('hud-stage').textContent = info.stage || '';
    this.$('hud-title').textContent = info.title || '';
    this.$('hud-objective').textContent = info.objective || '';
    this.$('hud-hint').textContent = info.hint || '';
    const ul = this.$('hud-steps');
    ul.innerHTML = (info.steps || []).map((st) => {
      const cls = st.state === 'done' ? ' class="done"' : st.state === 'active' ? ' class="active"' : '';
      const box = st.state === 'done' ? '✔' : st.state === 'active' ? '▶' : '';
      return `<li${cls}><span class="box">${box}</span><span>${st.text}</span></li>`;
    }).join('');
    // barra de progreso del objetivo
    let bar = this.$('hud-progress');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'hud-progress';
      bar.className = 'progress';
      bar.innerHTML = '<i></i>';
      ul.parentElement.insertBefore(bar, ul.nextSibling);
    }
    const p = info.progress;
    if (p && p.n) {
      bar.style.display = '';
      bar.querySelector('i').style.width = Math.min(100, Math.round((p.i / p.n) * 100)) + '%';
      if (info.hint) this.$('hud-hint').textContent = `${info.hint} — ${p.label}: ${p.i}/${p.n}`;
    } else {
      bar.style.display = 'none';
    }
  }

  /* ============================ ESTADÍSTICAS ============================ */
  setStats(st) {
    if (!st) return;
    const c = this._cache;
    const put = (id, v, key) => { if (c[key] !== v) { c[key] = v; this.$(id).textContent = v; } };
    put('stat-time', fmtTime(st.time || 0), 'time');
    put('stat-orders', String(st.orders ?? '0/0'), 'orders');
    put('stat-score', String(st.score ?? 0), 'score');
    put('stat-errors', String(st.errors ?? 0), 'errors');
    put('stat-accuracy', String(st.accuracy ?? 100) + '%', 'acc');
    put('stat-carry', st.carry || 'Manos vacías', 'carry');
    put('stat-tech', 'Tecnología: ' + (st.tech || '—'), 'tech');
  }

  /* ============================ PROMPT DE INTERACCIÓN ============================ */
  setPrompt(it) {
    const el = this.$('hud-prompt');
    if (!it) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    this.$('prompt-key').textContent = it.key || 'E';
    this.$('prompt-text').textContent = typeof it.label === 'function' ? it.label() : (it.label || 'Interactuar');
    const sub = typeof it.sub === 'function' ? it.sub() : (it.sub || '');
    this.$('prompt-sub').textContent = sub;
  }

  /* ============================ TOASTS ============================ */
  toast(title, text, kind = 'info') {
    const list = this.$('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = `<b>${title}</b>${text || ''}`;
    list.appendChild(el);
    while (list.children.length > 5) list.removeChild(list.firstChild);
    setTimeout(() => {
      el.classList.add('fade');
      setTimeout(() => el.remove(), 430);
    }, 4600);
  }

  /* ============================ ALARMAS ============================ */
  addAlarm(id, { title, text }) {
    const cont = this.$('hud-alarms');
    if (this.alarms.has(id)) return;
    const el = document.createElement('div');
    el.className = 'alarm';
    el.innerHTML = `<b>${title}</b>${text || ''}`;
    cont.appendChild(el);
    this.alarms.set(id, el);
  }

  clearAlarms() {
    this.alarms.forEach((el) => el.remove());
    this.alarms.clear();
  }

  /* ============================ TARJETAS Y DECISIONES ============================ */
  isModalOpen() { return !!this.modal; }
  isResultsOpen() { return !this.$('screen-results').classList.contains('hidden'); }
  isScreenOpen() { return this.isResultsOpen() || !this.$('screen-pause').classList.contains('hidden'); }

  _bodyHTML(body, tech) {
    const parts = Array.isArray(body) ? body : [body || ''];
    let html = parts.join('');
    if (tech && tech.length) {
      html += `<div class="tech-row">${tech.map((t) => `<span class="tech-chip">${t}</span>`).join('')}</div>`;
    }
    return html;
  }

  openCard({ kicker, title, body, tech, onClose }) {
    this.modal = { kind: 'card', onClose };
    const card = this.$('edu-card');
    this.$('edu-kicker').textContent = kicker || 'INFORMACIÓN';
    this.$('edu-title').textContent = title || '';
    this.$('edu-body').innerHTML = this._bodyHTML(body, tech);
    const act = card.querySelector('.edu-actions');
    act.innerHTML = '<button id="edu-ok" class="btn primary">Entendido <span class="kbd">ESPACIO</span></button>';
    act.querySelector('#edu-ok').onclick = () => this._closeCard();
    card.classList.remove('hidden');
    document.exitPointerLock?.();
  }

  _closeCard() {
    const m = this.modal;
    this.modal = null;
    this.$('edu-card').classList.add('hidden');
    m?.onClose?.();
  }

  openDecision({ kicker, title, body, options, onAnswer }) {
    this.modal = { kind: 'decision', options: options || [], onAnswer };
    const card = this.$('edu-card');
    this.$('edu-kicker').textContent = kicker || 'DECISIÓN';
    this.$('edu-title').textContent = title || '';
    this.$('edu-body').innerHTML = this._bodyHTML(body, null);
    const act = card.querySelector('.edu-actions');
    act.innerHTML = (options || []).map((o) =>
      `<button class="btn ${o.cls || ''}" data-value="${o.value}">${o.label} <span class="kbd">${o.key}</span></button>`
    ).join('');
    act.querySelectorAll('button').forEach((btn, i) => {
      btn.onclick = () => this.answer(options[i].value);
    });
    card.classList.remove('hidden');
    document.exitPointerLock?.();
  }

  answer(v) {
    const m = this.modal;
    if (!m || m.kind !== 'decision') return;
    this.modal = null;
    this.$('edu-card').classList.add('hidden');
    m.onAnswer?.(v);
  }

  /** Teclas dentro de modales. Devuelve true si la tecla fue consumida. */
  handleKey(e) {
    if (!this.modal) return false;
    if (this.modal.kind === 'decision') {
      const map = { KeyE: 'E', KeyQ: 'Q', Digit1: '1', Digit2: '2', Digit3: '3', Numpad1: '1', Numpad2: '2', Numpad3: '3' };
      const k = map[e.code];
      if (k) {
        const opt = this.modal.options.find((o) => o.key === k);
        if (opt) { this.answer(opt.value); return true; }
      }
      return true;
    }
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Escape') {
      this._closeCard();
      return true;
    }
    return true;
  }

  focus() {
    this.ctx.input?.requestLock?.();
  }

  /* ============================ RESULTADOS DE MISIÓN ============================ */
  showResults({ kicker, title, kpis, lesson, onContinue, onRetry, onReport }) {
    this.$('res-kicker').textContent = kicker || 'MISIÓN COMPLETADA';
    this.$('res-title').textContent = title || '';
    this.$('res-kpis').innerHTML = (kpis || []).map((k) =>
      `<div class="kpi"><div class="k">${k.k}</div><div class="v ${k.bad ? 'bad' : k.good ? 'good' : ''}">${k.v}</div></div>`
    ).join('');
    this.$('res-lesson').innerHTML = lesson || '';
    this.$('res-continue').onclick = () => { this.$('screen-results').classList.add('hidden'); onContinue?.(); };
    this.$('res-retry').onclick = () => { this.$('screen-results').classList.add('hidden'); onRetry?.(); };
    this.$('res-report').onclick = () => onReport?.();
    this.$('screen-results').classList.remove('hidden');
    document.exitPointerLock?.();
  }

  /* ============================ VEHÍCULO ============================ */
  setVehicle(v) {
    this.vehicle = v || null;
    const panel = this.$('hud-vehicle');
    if (!v) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    const isFl = v.type === 'forklift';
    panel.querySelector('.vt').textContent = isFl ? 'MONTACARGAS · SEGURIDAD' : 'CAMIÓN DE REPARTO · CONDUCCIÓN';
    this.$('veh-fork').parentElement.style.display = isFl ? '' : 'none';
    this.$('veh-load').parentElement.style.display = isFl ? '' : 'none';
    this.$('veh-safe').style.display = isFl ? '' : 'none';
    panel.querySelector('.vkeys').innerHTML = isFl
      ? 'W/S avanzar · A/D girar · ESPACIO freno · R subir horquillas · F bajar · F engancha/suelta el palet · E bajar del vehículo'
      : 'W/S avanzar · A/D girar · ESPACIO freno · E bajar del camión';
    this.updateVehicle(v);
  }

  updateVehicle(v) {
    if (!v) return;
    this.$('veh-speed').textContent = Math.round(Math.abs(v.speed) * 3.6) + ' km/h';
    if (v.type !== 'forklift') return;
    const d = v.hudData ? v.hudData() : null;
    if (!d) return;
    this.$('veh-fork').textContent = d.fork.toFixed(2) + ' m';
    this.$('veh-load').textContent = d.load;
    const safe = this.$('veh-safe');
    safe.classList.toggle('bad', !d.safe);
    safe.textContent = d.safe ? '✔ Conducción segura' : '⚠ CARGA LEVANTADA EN MOVIMIENTO — BAJA LAS HORQUILLAS';
  }

  /* ============================ PANELES LATERALES ============================ */
  togglePanel(id) {
    const el = this.$(id);
    if (!el) return;
    const hidden = el.classList.toggle('hidden');
    if (id === 'panel-inventory' && !hidden) this.updateInventory();
    if (id === 'panel-orders' && !hidden) this.updateOrders();
    return !hidden;
  }

  updateInventory() {
    const inv = this.ctx.inventory;
    const snap = inv.snapshot();
    const ocup = [...inv.slots.values()].filter((s) => s.qty > 0).length;
    let html = `<div class="kpis">
      <div class="kpi"><div class="k">Unidades en stock</div><div class="v">${inv.totalUnits()}</div></div>
      <div class="kpi"><div class="k">Ubicaciones ocupadas</div><div class="v">${ocup} / 72</div></div>
      <div class="kpi"><div class="k">Valor del inventario</div><div class="v good">S/ ${inv.valueBySku().toFixed(2)}</div></div>
    </div>`;
    if (!snap.length) {
      html += '<p style="color:#9fb3c2">El almacén está vacío. Recibe mercancía para llenarlo.</p>';
    } else {
      let cat = null;
      html += '<table class="data"><thead><tr><th>SKU</th><th>Producto</th><th>Ubicaciones</th><th style="text-align:right">Uds</th></tr></thead><tbody>';
      snap.forEach((s) => {
        if (s.cat !== cat) { cat = s.cat; html += `<tr><td colspan="4" class="section-title" style="margin:8px 0 2px">${s.cat}</td></tr>`; }
        html += `<tr><td>${s.sku}</td><td>${s.name}</td><td style="font-size:10.5px">${s.locations}</td><td style="text-align:right">${s.qty}</td></tr>`;
      });
      html += '</tbody></table>';
    }
    this.$('inventory-body').innerHTML = html;
  }

  updateOrders() {
    const o = this.ctx.orders;
    let html = '';
    if (!o.list.length) {
      html = '<p style="color:#9fb3c2">Aún no hay pedidos. Recibe una orden en el terminal WMS para empezar.</p>';
    } else {
      html = o.list.slice().reverse().map((ord) => {
        const lines = ord.lines.map((l) => {
          const name = PRODUCT[l.sku]?.name || l.sku;
          const done = l.picked >= l.qty;
          return `<div class="ol">${done ? '✔' : '•'} ${l.qty}× ${name} <s style="opacity:.75">(recogido ${l.picked})</s>${l.location ? ' · ' + l.location : ''}</div>`;
        }).join('');
        return `<div class="order-card">
          <div class="oh"><span>${ord.id} · ${ord.client}</span><span class="badge ${ord.status}">${ord.status.replace('_', ' ')}</span></div>
          <div class="ol">Destino: <b>${ord.dest}</b>${ord.district ? ' — ' + ord.district : ''} ${ord.priority === 0 ? '<b style="color:#ff9f1a">· URGENTE</b>' : ''}</div>
          ${lines}
          <div class="ol">Valor S/ ${o.valor(ord).toFixed(2)} · Peso ${o.peso(ord).toFixed(2)} kg · ${ord.boxSize ? 'Embalaje ' + ord.boxSize : 'Sin embalar'}</div>
        </div>`;
      }).join('');
    }
    this.$('orders-body').innerHTML = html;
  }

  /* ============================ MINIMAPA ============================ */
  setTargets(list) {
    this.targets = (list || []).filter(t => Number.isFinite(t.x) && Number.isFinite(t.z));
    const target = this.targets[0];
    const pos = this.ctx.player?.vehicle?.pos || this.ctx.player?.pos;
    const text = target ? `📍 ${target.label || 'Objetivo'}${pos ? ` · ${Math.round(Math.hypot(target.x - pos.x, target.z - pos.z))} m` : ''}` : '';
    if (this.navigation.textContent !== text) this.navigation.textContent = text;
  }

  updateMinimap(dt) {
    this._mmT += dt;
    if (this._mmT < 0.09 || !this.mini) return;
    this._mmT = 0;
    if (this.$('hud-map').classList.contains('hidden')) return;
    const g = this.mini;
    const W = 240, H = 200;
    const positions = [{ x: -52, z: -38 }, { x: 52, z: 48 }, ...this.targets];
    if (this.ctx.player) positions.push(this.ctx.player.vehicle?.pos || this.ctx.player.pos);
    const minX = Math.min(...positions.map(p => p.x)) - 6, maxX = Math.max(...positions.map(p => p.x)) + 6;
    const minZ = Math.min(...positions.map(p => p.z)) - 6, maxZ = Math.max(...positions.map(p => p.z)) + 6;
    const S = Math.min(224 / (maxX - minX), 184 / (maxZ - minZ));
    const CX = (minX + maxX) / 2, CZ = (minZ + maxZ) / 2;
    const mx = (x) => 120 + (x - CX) * S;
    const my = (z) => 100 + (z - CZ) * S;
    g.clearRect(0, 0, W, H);

    const rect = (x0, z0, x1, z1, fill, stroke) => {
      g.beginPath();
      g.rect(mx(x0), my(z0), (x1 - x0) * S, (z1 - z0) * S);
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
    };

    // almacén
    rect(-44, -32, 44, 32, 'rgba(120,150,175,0.16)', 'rgba(180,210,235,0.55)');
    // zonas
    rect(-43, 12, -17, 28, 'rgba(47,191,95,0.16)');      // recepción
    rect(-44, -1, -28, 11, 'rgba(79,179,255,0.16)');     // inspección
    rect(-37, -17, -15, -3, 'rgba(255,176,32,0.14)');    // preparación
    rect(-43, -32, -21, -22, 'rgba(176,79,216,0.16)');   // empaque
    rect(13, -20, 29, -4, 'rgba(0,194,209,0.16)');       // clasificación
    rect(8, -2, 40, 14, 'rgba(255,106,61,0.14)');        // despacho
    rect(29, -30, 43, -8, 'rgba(255,176,32,0.13)');      // granel
    rect(34, 16, 44, 28, 'rgba(49,209,166,0.16)');       // oficina
    // estanterías
    RACK.rows.forEach(({ x }) => rect(x - RACK.depth / 2, RACK.z0, x + RACK.depth / 2, RACK.z0 + RACK.bays * RACK.bayLen, 'rgba(235,245,255,0.35)'));
    if (maxZ > 90) {
      g.strokeStyle = '#7e9aaa'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(mx(14), my(40)); g.lineTo(mx(14), my(YARD.roadZ));
      g.lineTo(mx(YARD.highwayX), my(YARD.roadZ)); g.lineTo(mx(YARD.destination.x), my(YARD.destination.z)); g.stroke();
    }
    // cintas
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1.5;
    [[-42, 20, -42, 8, -34, 8, -34, 5], [-22, -27, 20, -27, 20, -12]].forEach((pts) => {
      g.beginPath();
      g.moveTo(mx(pts[0]), my(pts[1]));
      for (let i = 2; i < pts.length; i += 2) g.lineTo(mx(pts[i]), my(pts[i + 1]));
      g.stroke();
    });
    // muelles
    g.fillStyle = 'rgba(47,143,255,0.9)';
    [-34, -22, 14, 24].forEach((x) => g.fillRect(mx(x) - 2, my(32) - 2, 5, 4));
    // vehículo del jugador (camión o montacargas)
    Object.values(this.ctx.vehicles || {}).forEach((v) => {
      if (!v || v.type === 'npc') return;
      g.fillStyle = v.type === 'forklift' ? '#f2c500' : '#2f6bb0';
      g.fillRect(mx(v.pos.x) - 2.5, my(v.pos.z) - 2.5, 5, 5);
    });
    // NPCs
    g.fillStyle = '#4fb3ff';
    (this.ctx.world?.npcs || []).forEach((n) => {
      g.beginPath(); g.arc(mx(n.pos.x), my(n.pos.z), 1.6, 0, 7); g.fill();
    });
    // objetivos de misión
    this.targets.forEach((t) => {
      const x = mx(t.x), y = my(t.z);
      const pulse = 2.6 + Math.sin(performance.now() / 220) * 1.2;
      g.fillStyle = '#ff4fa3';
      g.beginPath(); g.arc(Math.max(4, Math.min(236, x)), Math.max(4, Math.min(196, y)), pulse, 0, 7); g.fill();
      const label = t.label || 'Objetivo';
      g.font = 'bold 10px Segoe UI, Arial';
      const width = Math.min(220, g.measureText(label).width + 8);
      const lx = Math.max(2, Math.min(238 - width, x - width / 2));
      const ly = y < 24 ? y + 10 : y - 21;
      g.fillStyle = 'rgba(4,12,18,0.92)'; g.fillRect(lx, ly, width, 15);
      g.fillStyle = '#fff'; g.fillText(label, lx + 4, ly + 11, width - 8);
    });
    // jugador
    const p = this.ctx.player;
    if (p) {
      const px = mx(p.pos.x), py = my(p.pos.z);
      const a = (p.vehicle ? p.vehicle.yaw : p.yaw) + Math.PI;
      g.save();
      g.translate(px, py);
      g.rotate(-a);
      g.fillStyle = '#ffd400';
      g.beginPath();
      g.moveTo(0, -6); g.lineTo(4.2, 4.5); g.lineTo(-4.2, 4.5);
      g.closePath(); g.fill();
      g.restore();
    }
  }
}
