/* =========================================================================
   Texturas procedurales (canvas 2D -> THREE.CanvasTexture)
   Evita depender de archivos externos: todo el almacén se texturiza en runtime.
   ========================================================================= */
import * as THREE from 'three';
import { hashStr, mulberry32 } from './utils.js';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTex(c, { repeat = [1, 1], aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

function memo(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

function noise(ctx, w, h, amount, alpha, rng) {
  for (let i = 0; i < amount; i++) {
    const x = rng() * w, y = rng() * h, r = 0.4 + rng() * 1.6;
    const v = Math.floor(rng() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(x, y, r, r);
  }
}

/* ----------------------------- Suelos ----------------------------- */
export function concreteTex(tint = '#8d9196', seed = 7) {
  return memo('concrete' + tint, () => {
    const c = canvas(256, 256), x = c.getContext('2d');
    const rng = mulberry32(seed);
    x.fillStyle = tint; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) {
      x.fillStyle = `rgba(0,0,0,${0.02 + rng() * 0.05})`;
      const s = 8 + rng() * 60;
      x.fillRect(rng() * 256, rng() * 256, s, s * 0.6);
    }
    noise(x, 256, 256, 2600, 0.05, rng);
    // juntas de dilatación
    x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 2;
    x.strokeRect(0.5, 0.5, 255, 255);
    x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
    return toTex(c, { repeat: [1, 1] });
  });
}

export function asphaltTex() {
  return memo('asphalt', () => {
    const c = canvas(256, 256), x = c.getContext('2d');
    const rng = mulberry32(31);
    x.fillStyle = '#3a3d41'; x.fillRect(0, 0, 256, 256);
    noise(x, 256, 256, 5000, 0.09, rng);
    for (let i = 0; i < 30; i++) {
      x.fillStyle = `rgba(120,120,125,${0.05 + rng() * 0.08})`;
      x.beginPath(); x.arc(rng() * 256, rng() * 256, 2 + rng() * 9, 0, 7); x.fill();
    }
    return toTex(c, { repeat: [1, 1] });
  });
}

export function grassTex() {
  return memo('grass', () => {
    const c = canvas(128, 128), x = c.getContext('2d');
    const rng = mulberry32(99);
    x.fillStyle = '#4c6b33'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      x.strokeStyle = `rgba(${60 + rng() * 60},${90 + rng() * 70},${40 + rng() * 40},0.55)`;
      x.lineWidth = 1;
      const px = rng() * 128, py = rng() * 128;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + rng() * 3 - 1.5, py - 2 - rng() * 3); x.stroke();
    }
    return toTex(c, { repeat: [1, 1] });
  });
}

/* ----------------------------- Metales ----------------------------- */
export function metalPanelTex(color = '#9aa4ad') {
  return memo('metal' + color, () => {
    const c = canvas(128, 128), x = c.getContext('2d');
    const rng = mulberry32(5);
    x.fillStyle = color; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 4) {
      x.fillStyle = `rgba(255,255,255,${0.02 + (i % 8 === 0 ? 0.05 : 0)})`;
      x.fillRect(0, i, 128, 1);
    }
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, 8); x.lineTo(128, 8); x.stroke();
    noise(x, 128, 128, 600, 0.05, rng);
    return toTex(c);
  });
}

export function corrugatedTex(color = '#b9c3cb') {
  return memo('corr' + color, () => {
    const c = canvas(128, 128), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 8) {
      const g = x.createLinearGradient(i, 0, i + 8, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.16)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0.16)');
      x.fillStyle = g; x.fillRect(i, 0, 8, 128);
    }
    return toTex(c);
  });
}

export function rustyMetalTex() {
  return memo('rusty', () => {
    const c = canvas(128, 128), x = c.getContext('2d');
    const rng = mulberry32(17);
    x.fillStyle = '#4c5155'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 50; i++) {
      x.fillStyle = `rgba(140,74,32,${0.05 + rng() * 0.25})`;
      x.beginPath(); x.arc(rng() * 128, rng() * 128, 2 + rng() * 12, 0, 7); x.fill();
    }
    noise(x, 128, 128, 900, 0.06, rng);
    return toTex(c);
  });
}

/* ----------------------------- Cartón / madera ----------------------------- */
export function cardboardTex() {
  return memo('cardboard', () => {
    const c = canvas(128, 128), x = c.getContext('2d');
    const rng = mulberry32(23);
    x.fillStyle = '#b98a56'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 3) {
      x.fillStyle = `rgba(120,80,40,${0.03 + rng() * 0.05})`;
      x.fillRect(0, i, 128, 1);
    }
    noise(x, 128, 128, 800, 0.05, rng);
    return toTex(c);
  });
}

export function woodTex() {
  return memo('wood', () => {
    const c = canvas(128, 128), x = c.getContext('2d');
    const rng = mulberry32(71);
    x.fillStyle = '#a9814f'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 60; i++) {
      x.strokeStyle = `rgba(90,62,32,${0.05 + rng() * 0.22})`;
      x.lineWidth = 0.6 + rng() * 2;
      x.beginPath();
      const y = rng() * 128;
      x.moveTo(0, y);
      x.bezierCurveTo(42, y + rng() * 8 - 4, 86, y + rng() * 8 - 4, 128, y + rng() * 6 - 3);
      x.stroke();
    }
    return toTex(c);
  });
}

/* ----------------------------- Señalética ----------------------------- */
export function hazardTex(colorA = '#f2c500', colorB = '#1b1b1b', repeat = [4, 1]) {
  return memo('hazard' + colorA + colorB, () => {
    const c = canvas(128, 32), x = c.getContext('2d');
    x.fillStyle = colorA; x.fillRect(0, 0, 128, 32);
    x.fillStyle = colorB;
    for (let i = -32; i < 128; i += 24) {
      x.beginPath();
      x.moveTo(i, 32); x.lineTo(i + 12, 0); x.lineTo(i + 24, 0); x.lineTo(i + 12, 32);
      x.closePath(); x.fill();
    }
    return toTex(c, { repeat });
  });
}

export function signTex(text, { sub = '', bg = '#0b5aa8', fg = '#ffffff', accent = null, w = 512, h = 160 } = {}) {
  return memo('sign' + text + sub + bg, () => {
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 6;
    x.strokeRect(8, 8, w - 16, h - 16);
    if (accent) { x.fillStyle = accent; x.fillRect(8, h - 34, w - 16, 26); }
    x.fillStyle = fg;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `bold ${Math.floor(h * (sub ? 0.34 : 0.44))}px Segoe UI, Arial`;
    x.fillText(text, w / 2, h * (sub ? 0.4 : 0.52));
    if (sub) {
      x.font = `600 ${Math.floor(h * 0.2)}px Segoe UI, Arial`;
      x.fillStyle = accent || 'rgba(255,255,255,0.9)';
      x.fillText(sub, w / 2, h * 0.72);
    }
    return toTex(c, { repeat: [1, 1] });
  });
}

/** Texto de pintura de piso (fondo transparente para usar con alphaTest) */
export function floorPaintTex(text, color = '#f0d000', w = 512, h = 256, big = false) {
  return memo('floor' + text + color, () => {
    const c = canvas(w, h), x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    x.fillStyle = color;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `bold ${big ? h * 0.72 : h * 0.55}px Segoe UI, Arial`;
    x.globalAlpha = 0.85;
    x.fillText(text, w / 2, h / 2);
    const t = toTex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

export function rackTagTex(text) {
  return memo('racktag' + text, () => {
    const c = canvas(256, 96), x = c.getContext('2d');
    x.fillStyle = '#f5f7f9'; x.fillRect(0, 0, 256, 96);
    x.fillStyle = '#102a43'; x.fillRect(0, 0, 256, 22);
    x.fillStyle = '#e6f0f7';
    x.font = 'bold 15px Segoe UI, Arial'; x.textAlign = 'center';
    x.fillText('UBICACIÓN', 128, 16);
    x.fillStyle = '#102a43';
    x.font = 'bold 46px Consolas, monospace';
    x.fillText(text, 128, 68);
    return toTex(c, { repeat: [1, 1] });
  });
}

/* --------------------- Etiquetas, códigos QR y barras --------------------- */
export function barcodeCanvas(ctx, data, x, y, w, h, color = '#111') {
  const rng = mulberry32(hashStr(data));
  ctx.fillStyle = color;
  let px = x;
  while (px < x + w) {
    const bw = 1 + Math.floor(rng() * 4);
    if (rng() > 0.38) ctx.fillRect(px, y, bw, h);
    px += bw + 1;
  }
}

export function qrCanvas(ctx, data, x, y, size) {
  const rng = mulberry32(hashStr(data));
  const n = 21, m = size / n;
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#000';
  const finder = (fx, fy) => {
    ctx.fillRect(x + fx * m, y + fy * m, 7 * m, 7 * m);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + (fx + 1) * m, y + (fy + 1) * m, 5 * m, 5 * m);
    ctx.fillStyle = '#000';
    ctx.fillRect(x + (fx + 2) * m, y + (fy + 2) * m, 3 * m, 3 * m);
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const inFinder = (i < 8 && j < 8) || (i > n - 9 && j < 8) || (i < 8 && j > n - 9);
      if (inFinder) continue;
      if (rng() > 0.52) ctx.fillRect(x + i * m, y + j * m, m, m);
    }
  }
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
}

export function labelTex({ sku, name, dest, order, weight }) {
  return memo('label' + sku + dest + order, () => {
    const c = canvas(384, 256), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 384, 256);
    x.strokeStyle = '#111'; x.lineWidth = 3; x.strokeRect(2, 2, 380, 252);
    x.fillStyle = '#0d2b45'; x.font = 'bold 20px Segoe UI, Arial';
    x.fillText('UnpLog · ETIQUETA DE ENVÍO', 14, 30);
    x.fillStyle = '#111'; x.font = 'bold 15px Segoe UI, Arial';
    x.fillText(`PEDIDO: ${order || '—'}`, 14, 58);
    x.fillText(`SKU: ${sku}`, 14, 80);
    x.font = '14px Segoe UI, Arial';
    x.fillText(name.slice(0, 30), 14, 102);
    x.font = 'bold 14px Segoe UI, Arial';
    x.fillText(`DESTINO: ${dest || '—'}`, 14, 126);
    x.font = '13px Segoe UI, Arial';
    x.fillText(`PESO: ${weight ? weight.toFixed(2) + ' kg' : '—'}`, 14, 148);
    barcodeCanvas(x, sku + (order || ''), 14, 160, 230, 52);
    qrCanvas(x, sku + '|' + (order || ''), 268, 118, 100);
    x.fillStyle = '#111'; x.font = '11px Consolas, monospace';
    x.fillText(`${sku}-${order || '000'}`, 14, 232);
    return toTex(c, { repeat: [1, 1] });
  });
}

/* --------------------- Pantallas / monitores --------------------- */
export function screenTex(kind, lines = [], title = '') {
  const key = 'screen' + kind + title + lines.join('|');
  return memo(key, () => {
    const c = canvas(512, 320), x = c.getContext('2d');
    x.fillStyle = '#07131c'; x.fillRect(0, 0, 512, 320);
    // barra superior
    x.fillStyle = '#0d2b3d'; x.fillRect(0, 0, 512, 34);
    x.fillStyle = '#5fd3ff'; x.font = 'bold 17px Segoe UI, Arial';
    x.fillText(title || kind.toUpperCase(), 12, 24);
    x.fillStyle = '#31d1a6'; x.fillRect(0, 34, 512, 2);
    if (kind === 'wms') {
      x.font = '13px Consolas, monospace';
      x.fillStyle = '#9fd6ef';
      x.fillText('LOC           SKU        CANT   ESTADO', 14, 58);
      x.fillStyle = '#e8f6ff';
      lines.slice(0, 14).forEach((l, i) => {
        x.fillStyle = i % 2 ? '#cfe6f3' : '#eaf7ff';
        x.fillText(l, 14, 80 + i * 17);
      });
    } else if (kind === 'tms') {
      // mapa de ruta con GPS
      x.fillStyle = '#0b2130'; x.fillRect(14, 48, 320, 250);
      x.strokeStyle = '#2b6f8f'; x.lineWidth = 1;
      for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(14 + i * 32, 48); x.lineTo(14 + i * 32, 298); x.stroke(); }
      for (let j = 0; j < 8; j++) { x.beginPath(); x.moveTo(14, 48 + j * 31); x.lineTo(334, 48 + j * 31); x.stroke(); }
      x.strokeStyle = '#ffb020'; x.lineWidth = 5; x.setLineDash([12, 8]);
      x.beginPath(); x.moveTo(40, 280); x.lineTo(150, 280); x.lineTo(150, 120); x.lineTo(300, 120); x.lineTo(300, 70); x.stroke();
      x.setLineDash([]);
      x.fillStyle = '#31d1a6'; x.beginPath(); x.arc(40, 280, 7, 0, 7); x.fill();
      x.fillStyle = '#ff5a52'; x.beginPath(); x.arc(300, 70, 7, 0, 7); x.fill();
      x.fillStyle = '#dfefff'; x.font = 'bold 12px Segoe UI';
      x.fillText('CEDIS', 22, 272); x.fillText('CLIENTE', 258, 60);
      x.font = '13px Consolas, monospace'; x.fillStyle = '#eaf7ff';
      lines.slice(0, 8).forEach((l, i) => x.fillText(l, 348, 66 + i * 20));
    } else if (kind === 'iot') {
      x.font = '13px Consolas, monospace';
      lines.slice(0, 12).forEach((l, i) => {
        x.fillStyle = l.startsWith('!') ? '#ff7a72' : '#cfeaf5';
        x.fillText(l, 16, 62 + i * 20);
      });
      x.strokeStyle = '#31d1a6'; x.lineWidth = 3;
      x.beginPath();
      for (let i = 0; i <= 60; i++) {
        const px = 16 + i * 8;
        const py = 280 - Math.sin(i * 0.28) * 22 - 22;
        i ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.stroke();
    } else {
      x.fillStyle = '#eaf7ff'; x.font = '14px Consolas, monospace';
      lines.slice(0, 12).forEach((l, i) => x.fillText(l, 16, 66 + i * 20));
    }
    // viñeta de escaneo
    x.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 320; i += 3) { x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
    return toTex(c, { repeat: [1, 1] });
  });
}

export function paintStripeTex(color = '#f2c500') {
  return memo('stripe' + color, () => {
    const c = canvas(64, 64), x = c.getContext('2d');
    x.clearRect(0, 0, 64, 64);
    x.fillStyle = color;
    for (let i = 0; i < 64; i += 16) x.fillRect(i, 0, 8, 64);
    const t = toTex(c, { repeat: [1, 1] });
    return t;
  });
}

export function tvLogoTexture() {
  return memo('tvlogo', () => {
    const c = canvas(512, 256), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 512, 256);
    g.addColorStop(0, '#062032'); g.addColorStop(1, '#0b3c3c');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#ffb020'; x.font = 'bold 58px Segoe UI, Arial';
    x.textAlign = 'center';
    x.fillText('UnpLog', 256, 110);
    x.fillStyle = '#31d1a6'; x.font = 'bold 26px Segoe UI, Arial';
    x.fillText('LOGÍSTICA INTELIGENTE', 256, 156);
    x.fillStyle = '#cfe6f3'; x.font = '16px Segoe UI, Arial';
    x.fillText('WMS · TMS · RFID · IoT · GPS', 256, 196);
    return toTex(c, { repeat: [1, 1] });
  });
}
