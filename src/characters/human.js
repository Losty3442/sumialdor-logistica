/* =========================================================================
   PERSONAJES HUMANOS 3D — modelo con esqueleto jerárquico real y
   animación procedural (caminar, correr, cargar, trabajar, escanear,
   recoger, celebrar, conducir). Geometría compartida entre instancias.
   ========================================================================= */
import * as THREE from 'three';
import { damp, clamp, dampAngle } from '../core/utils.js';

/* --------------------------- materiales compartidos --------------------------- */
const matCache = new Map();
function std(color, o = {}) {
  const key = `${color}|${o.rough ?? 0.8}|${o.metal ?? 0.05}|${o.emissive ?? 0}|${o.ei ?? 1}|${o.flat ? 1 : 0}|${o.side ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: o.rough ?? 0.8,
      metalness: o.metal ?? 0.05,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.ei ?? 1,
      flatShading: !!o.flat,
      side: o.side === 2 ? THREE.DoubleSide : THREE.FrontSide
    });
    matCache.set(key, m);
  }
  return m;
}

const geoCache = new Map();
function geo(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}

export const SKINS = [0xe3b98d, 0xcf9c6a, 0xa97449, 0xf0cbab, 0x8c5a3c];
export const UNIFORMS = [0x1c3f6e, 0x27493a, 0x3a2f57, 0x2b3a44, 0x123f52, 0x5a2d2d];
export const VESTS = [0xff7a00, 0xf2c500, 0xffd200, 0x22c55e, 0x0ea5e9];

const HAIRS = [0x241a12, 0x0d0b0a, 0x3b2a1a, 0x5a4632, 0x1b1b1b];

/* --------------------------- pose --------------------------- */
const POSE_KEYS = [
  'hipY', 'hipRX', 'hipRZ', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR',
  'spineRX', 'spineRY', 'spineRZ', 'headRX', 'headRY',
  'armLX', 'armRX', 'armLZ', 'armRZ', 'foreLX', 'foreRX', 'handLX', 'handRX'
];

export function defaultPose() {
  return {
    hipY: 0.94, hipRX: 0, hipRZ: 0, thighL: 0, thighR: 0, shinL: 0.08, shinR: 0.08,
    footL: 0, footR: 0, spineRX: 0, spineRY: 0, spineRZ: 0, headRX: 0, headRY: 0,
    armLX: 0, armRX: 0, armLZ: -0.1, armRZ: 0.1, foreLX: -0.2, foreRX: -0.2, handLX: 0, handRX: 0
  };
}

export class Human {
  constructor(opts = {}) {
    this.opts = opts;
    this.isHuman = true;
    this.height = 1.78;
    this.group = new THREE.Group();
    this.group.name = opts.name || 'operario';

    const skinC = SKINS[(opts.skin ?? 0) % SKINS.length];
    const uniC = UNIFORMS[(opts.uniform ?? 0) % UNIFORMS.length];
    const vestC = VESTS[(opts.vest ?? 0) % VESTS.length];
    const hairC = HAIRS[(opts.hair ?? 0) % HAIRS.length];
    const helmet = opts.helmet !== false;

    this.mSkin = std(skinC, { rough: 0.88 });
    this.mUni = std(uniC, { rough: 0.78 });
    this.mVest = std(vestC, { rough: 0.55, emissive: vestC, ei: 0.16 });
    this.mRef = std(0xdfe8ee, { rough: 0.25, metal: 0.65, emissive: 0x9fb6c4, ei: 0.22 });
    this.mBoot = std(0x25211f, { rough: 0.9 });
    this.mGlove = std(0x2c2c2e, { rough: 0.85 });
    this.mHair = std(hairC, { rough: 0.95, flat: true });
    this.mHelmet = std(opts.helmetColor ?? (helmet ? 0xf2c500 : 0xffffff), { rough: 0.35, emissive: 0x3a2c00, ei: 0.12 });
    this.mVisor = std(0x9fb6c4, { rough: 0.12, metal: 0.85 });

    this._build(opts);
    this.cur = defaultPose();
    this.tgt = defaultPose();
    this.state = 'idle';
    this.prevState = 'idle';
    this.t = Math.random() * 4;
    this.gait = Math.random() * 6.283;
    this.speedNorm = 0;
    this.moving = false;
    this.talking = false;
    this.apply();
  }

  /* --------------------------- construcción del cuerpo --------------------------- */
  _build(opts) {
    const H = this;

    this.hips = new THREE.Object3D();
    this.hips.position.y = 0.94;
    this.group.add(this.hips);

    // pelvis
    const pelvis = new THREE.Mesh(geo('pelvis', () => new THREE.BoxGeometry(0.33, 0.24, 0.22)), this.mUni);
    pelvis.position.y = -0.02;
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    const belt = new THREE.Mesh(geo('belt', () => new THREE.BoxGeometry(0.35, 0.05, 0.24)), std(0x1a1a1c, { rough: 0.7 }));
    belt.position.y = 0.09;
    this.hips.add(belt);

    /* ---- piernas ---- */
    const mk = (side) => {
      const hipJ = new THREE.Object3D();
      hipJ.position.set(side * 0.105, 0, 0);
      this.hips.add(hipJ);
      const thigh = new THREE.Mesh(geo('thigh', () => new THREE.CylinderGeometry(0.088, 0.076, 0.44, 10)), this.mUni);
      thigh.position.y = -0.22; thigh.castShadow = true;
      hipJ.add(thigh);

      const knee = new THREE.Object3D();
      knee.position.y = -0.44;
      hipJ.add(knee);
      const shin = new THREE.Mesh(geo('shin', () => new THREE.CylinderGeometry(0.072, 0.056, 0.42, 10)), this.mUni);
      shin.position.y = -0.21; shin.castShadow = true;
      knee.add(shin);

      const ankle = new THREE.Object3D();
      ankle.position.y = -0.42;
      knee.add(ankle);
      const boot = new THREE.Mesh(geo('boot', () => new THREE.BoxGeometry(0.135, 0.12, 0.28)), this.mBoot);
      boot.position.set(0, -0.055, 0.03); boot.castShadow = true;
      ankle.add(boot);
      return { hipJ, knee, ankle };
    };
    const L = mk(-1), R = mk(1);
    this.legL = L.hipJ; this.shinL = L.knee; this.footL = L.ankle;
    this.legR = R.hipJ; this.shinR = R.knee; this.footR = R.ankle;

    /* ---- torso ---- */
    this.spine = new THREE.Object3D();
    this.spine.position.y = 0.16;
    this.hips.add(this.spine);

    const torso = new THREE.Mesh(geo('torso', () => new THREE.BoxGeometry(0.40, 0.46, 0.235)), this.mUni);
    torso.position.y = 0.21; torso.castShadow = true;
    this.spine.add(torso);

    const chestTop = new THREE.Mesh(geo('chestTop', () => new THREE.CylinderGeometry(0.145, 0.16, 0.14, 12)), this.mUni);
    chestTop.position.y = 0.46;
    this.spine.add(chestTop);

    if (opts.vest !== false) {
      const vest = new THREE.Mesh(geo('vest', () => new THREE.BoxGeometry(0.45, 0.44, 0.30)), this.mVest);
      vest.position.y = 0.19; vest.castShadow = true;
      this.spine.add(vest);
      const stripeY = new THREE.Mesh(geo('vstripeY', () => new THREE.BoxGeometry(0.46, 0.035, 0.31)), this.mRef);
      stripeY.position.y = 0.30; this.spine.add(stripeY);
      const stripeY2 = new THREE.Mesh(geo('vstripeY2', () => new THREE.BoxGeometry(0.46, 0.035, 0.31)), this.mRef);
      stripeY2.position.y = 0.08; this.spine.add(stripeY2);
      const stripeX = new THREE.Mesh(geo('vstripeX', () => new THREE.BoxGeometry(0.06, 0.42, 0.31)), this.mRef);
      stripeX.position.y = 0.19; this.spine.add(stripeX);
    }

    // credencial
    if (opts.badge !== false) {
      const badge = new THREE.Mesh(geo('badge', () => new THREE.BoxGeometry(0.075, 0.11, 0.012)), std(0xf0f6fa, { rough: 0.4 }));
      badge.position.set(-0.13, 0.26, 0.16);
      this.spine.add(badge);
    }

    /* ---- brazos ---- */
    const arm = (side) => {
      const sh = new THREE.Object3D();
      sh.position.set(side * 0.245, 0.34, 0);
      this.spine.add(sh);
      const upper = new THREE.Mesh(geo('upperArm', () => new THREE.CylinderGeometry(0.062, 0.055, 0.30, 10)), this.mUni);
      upper.position.y = -0.15; upper.castShadow = true;
      sh.add(upper);
      const cap = new THREE.Mesh(geo('shoulderCap', () => new THREE.SphereGeometry(0.075, 10, 8)), this.mVest);
      cap.position.y = 0.02; sh.add(cap);

      const elbow = new THREE.Object3D();
      elbow.position.y = -0.30;
      sh.add(elbow);
      const fore = new THREE.Mesh(geo('foreArm', () => new THREE.CylinderGeometry(0.055, 0.045, 0.28, 10)), this.mUni);
      fore.position.y = -0.14; fore.castShadow = true;
      elbow.add(fore);

      const wrist = new THREE.Object3D();
      wrist.position.y = -0.28;
      elbow.add(wrist);
      const hand = new THREE.Mesh(geo('hand', () => new THREE.BoxGeometry(0.09, 0.13, 0.075)), this.mGlove);
      hand.position.y = -0.06; hand.castShadow = true;
      wrist.add(hand);
      return { sh, elbow, wrist };
    };
    const AL = arm(-1), AR = arm(1);
    this.armL = AL.sh; this.foreL = AL.elbow; this.handL = AL.wrist;
    this.armR = AR.sh; this.foreR = AR.elbow; this.handR = AR.wrist;

    /* ---- cabeza ---- */
    this.head = new THREE.Object3D();
    this.head.position.y = 0.50;
    this.spine.add(this.head);

    const neck = new THREE.Mesh(geo('neck', () => new THREE.CylinderGeometry(0.055, 0.062, 0.09, 8)), this.mSkin);
    neck.position.y = -0.03;
    this.head.add(neck);

    const headMesh = new THREE.Mesh(geo('head', () => new THREE.SphereGeometry(0.115, 16, 14)), this.mSkin);
    headMesh.position.y = 0.09;
    headMesh.scale.set(1, 1.15, 1.02);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    // ojos
    const eyeGeo = geo('eye', () => new THREE.SphereGeometry(0.017, 8, 6));
    const eyeMat = std(0x1a1a1a, { rough: 0.35 });
    [-1, 1].forEach((s) => {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(s * 0.042, 0.105, 0.098);
      this.head.add(e);
      const brow = new THREE.Mesh(geo('brow', () => new THREE.BoxGeometry(0.045, 0.012, 0.012)), std(0x2a1c12));
      brow.position.set(s * 0.044, 0.135, 0.1);
      this.head.add(brow);
    });
    // boca
    const mouth = new THREE.Mesh(geo('mouth', () => new THREE.BoxGeometry(0.05, 0.012, 0.012)), std(0x7a4a45, { rough: 0.7 }));
    mouth.position.set(0, 0.045, 0.104);
    this.head.add(mouth);

    if (opts.helmet !== false) {
      const dome = new THREE.Mesh(
        geo('helmDome', () => new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        this.mHelmet
      );
      dome.position.y = 0.115; dome.castShadow = true;
      this.head.add(dome);
      const brim = new THREE.Mesh(geo('helmBrim', () => new THREE.CylinderGeometry(0.152, 0.152, 0.022, 16)), this.mHelmet);
      brim.position.y = 0.113;
      this.head.add(brim);
      const crest = new THREE.Mesh(geo('helmCrest', () => new THREE.BoxGeometry(0.035, 0.03, 0.2)), this.mRef);
      crest.position.y = 0.245;
      this.head.add(crest);
    } else {
      const hair = new THREE.Mesh(geo('hair', () => new THREE.SphereGeometry(0.121, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)), this.mHair);
      hair.position.y = 0.095;
      hair.scale.set(1, 1.15, 1.03);
      this.head.add(hair);
    }

    /* ---- punto de agarre (cajas/totes) y gafete flotante ---- */
    this.hold = new THREE.Object3D();
    this.hold.position.set(0, 0.05, 0.42);
    this.spine.add(this.hold);

    if (opts.nameTag) {
      const tag = makeTagSprite(opts.nameTag, opts.tagColor || '#ffd400');
      tag.position.y = 2.05;
      this.group.add(tag);
      this.tag = tag;
    }
    if (opts.scale && opts.scale !== 1) this.group.scale.setScalar(opts.scale);
  }

  setState(s) {
    if (this.state !== s) {
      this.prevState = this.state;
      this.state = s;
      if (s === 'pickup' || s === 'celebrate') this.t = 0;
    }
  }

  /** velocidad normalizada (0..1) y si corre */
  setLocomotion(speedNorm) {
    this.speedNorm = clamp(speedNorm, 0, 1.4);
    this.moving = this.speedNorm > 0.06;
  }

  update(dt) {
    this.t += dt;
    if (this.moving) this.gait += dt * (5.6 + 4.6 * this.speedNorm) * (this.state === 'run' ? 1.25 : 1);
    else this.gait = damp(this.gait, Math.round(this.gait / Math.PI) * Math.PI, 3, dt);
    this._computeTarget();
    const lambda = this.state === 'pickup' ? 22 : 14;
    for (const k of POSE_KEYS) this.cur[k] = damp(this.cur[k], this.tgt[k], lambda, dt);
    this.apply();
    if (this.tag) {
      const d = this.group.position.distanceTo((this._camPos || this.group.position));
      this.tag.visible = d < 30;
    }
  }

  _computeTarget() {
    const p = this.tgt;
    const base = defaultPose();
    for (const k of POSE_KEYS) p[k] = base[k];
    const g = this.gait;
    const s = Math.sin(g);
    const amp = this.state === 'run' ? 1.35 : 1;
    const st = this.state;

    /* --- piernas: ciclo de marcha cuando hay desplazamiento --- */
    if (this.moving) {
      p.thighL = -0.62 * amp * s;
      p.thighR = 0.62 * amp * s;
      p.shinL = 0.14 + 0.95 * amp * Math.max(0, Math.sin(g + 2.1));
      p.shinR = 0.14 + 0.95 * amp * Math.max(0, Math.sin(g + 2.1 + Math.PI));
      p.footL = -0.2 * amp * s;
      p.footR = 0.2 * amp * s;
      p.hipY = 0.94 - 0.025 * amp + Math.abs(Math.sin(g)) * 0.032 * amp;
      p.hipRZ = 0.03 * Math.sin(g) * amp;
      p.spineRY = -0.13 * Math.sin(g) * amp;
      p.spineRX = st === 'run' ? 0.26 : (st === 'carry' ? 0.12 : 0.07);
      p.armLX = 0.55 * amp * s;
      p.armRX = -0.55 * amp * s;
      p.foreLX = -0.35 - 0.25 * amp * Math.max(0, -s);
      p.foreRX = -0.35 - 0.25 * amp * Math.max(0, s);
      p.headRX = -0.02;
    } else {
      p.shinL = 0.09; p.shinR = 0.06;
      p.thighL = -0.02; p.thighR = 0.02;
    }

    /* --- respiración en reposo --- */
    if (!this.moving && (st === 'idle' || st === 'talk')) {
      const br = Math.sin(this.t * 1.4) * 0.012;
      p.hipY = 0.94 + br;
      p.spineRX = 0.02 + br * 0.5;
      p.headRY = Math.sin(this.t * 0.5) * 0.28;
      p.headRX = Math.sin(this.t * 0.7) * 0.05;
      p.armLX = 0.03 * Math.sin(this.t * 1.4);
      p.armRX = -0.03 * Math.sin(this.t * 1.4);
      if (st === 'talk') {
        p.armRX = -0.55 - 0.25 * Math.sin(this.t * 4.4);
        p.foreRX = -1.15 - 0.3 * Math.sin(this.t * 4.4);
        p.armLZ = -0.16; p.armRZ = 0.16;
      }
    }

    /* --- poses específicas --- */
    switch (st) {
      case 'carry': {
        p.armLX = -1.34; p.armRX = -1.34;
        p.armLZ = 0.16; p.armRZ = -0.16;
        p.foreLX = -0.92; p.foreRX = -0.92;
        p.handLX = 0.25; p.handRX = 0.25;
        p.spineRX = this.moving ? 0.12 : 0.08;
        p.headRX = this.moving ? -0.02 : 0.06;
        break;
      }
      case 'work': {
        const w = Math.sin(this.t * 3.6);
        p.hipY = 0.9;
        p.spineRX = 0.34 + 0.05 * w;
        p.headRX = 0.32;
        p.armLX = -1.0 + 0.3 * w; p.armRX = -1.18 - 0.3 * w;
        p.foreLX = -1.15; p.foreRX = -1.25;
        p.armLZ = 0.12; p.armRZ = -0.12;
        p.thighL = -0.06; p.thighR = 0.07; p.shinL = 0.14; p.shinR = 0.1;
        break;
      }
      case 'scan': {
        p.spineRX = 0.1;
        p.headRX = 0.42;
        p.armRX = -1.18; p.foreRX = -1.3; p.armRZ = -0.26; p.handRX = 0.35;
        p.armLX = -0.2; p.foreLX = -0.6;
        break;
      }
      case 'celebrate': {
        const w = Math.sin(this.t * 7);
        p.armLX = -2.55 - 0.18 * w; p.armRX = -2.55 + 0.18 * w;
        p.armLZ = -0.3; p.armRZ = 0.3;
        p.foreLX = -0.35; p.foreRX = -0.35;
        p.headRX = -0.22;
        p.hipY = 0.94 + Math.abs(Math.sin(this.t * 5.5)) * 0.075;
        break;
      }
      case 'pickup': {
        const k = clamp(this.t / 0.8, 0, 1);
        const b = Math.sin(k * Math.PI);
        p.hipY = 0.94 - 0.32 * b;
        p.spineRX = 0.8 * b; p.headRX = 0.22 * b;
        p.thighL = -0.5 * b; p.thighR = -0.45 * b;
        p.shinL = 0.8 * b; p.shinR = 0.75 * b;
        p.armRX = -1.45 * b; p.foreRX = -0.75 * b;
        p.armLX = -0.25 * b; p.foreLX = -0.4 * b;
        break;
      }
      case 'sit': {
        p.hipY = 0.55;
        p.thighL = -1.5; p.thighR = -1.45;
        p.shinL = 1.45; p.shinR = 1.4;
        p.footL = -0.12; p.footR = -0.12;
        p.spineRX = 0.12;
        p.armLX = -1.22; p.armRX = -1.22;
        p.foreLX = -0.8; p.foreRX = -0.8;
        p.armLZ = 0.16; p.armRZ = -0.16;
        break;
      }
      case 'wave': {
        p.armRX = -2.35;
        p.armRZ = 0.22 + 0.28 * Math.sin(this.t * 8);
        p.foreRX = -0.45;
        p.headRY = 0.15;
        break;
      }
      case 'point': {
        p.armRX = -1.5; p.foreRX = -0.12; p.armRZ = -0.05;
        p.headRX = 0.04;
        break;
      }
      default: break;
    }
  }

  apply() {
    const p = this.cur;
    this.hips.position.y = p.hipY;
    this.hips.rotation.x = p.hipRX;
    this.hips.rotation.z = p.hipRZ;
    this.legL.rotation.x = p.thighL;
    this.legR.rotation.x = p.thighR;
    this.shinL.rotation.x = p.shinL;
    this.shinR.rotation.x = p.shinR;
    this.footL.rotation.x = p.footL;
    this.footR.rotation.x = p.footR;
    this.spine.rotation.set(p.spineRX, p.spineRY, p.spineRZ);
    this.head.rotation.set(p.headRX, p.headRY, 0);
    this.armL.rotation.set(p.armLX, 0, p.armLZ);
    this.armR.rotation.set(p.armRX, 0, p.armRZ);
    this.foreL.rotation.x = p.foreLX;
    this.foreR.rotation.x = p.foreRX;
    this.handL.rotation.x = p.handLX;
    this.handR.rotation.x = p.handRX;
  }

  /** Coloca la posición/giro del personaje */
  setTransform(x, z, yaw, y = 0) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
  }

  lookTo(targetPos, dt, lambda = 5) {
    const dx = targetPos.x - this.group.position.x;
    const dz = targetPos.z - this.group.position.z;
    const want = Math.atan2(dx, dz);
    this.headYawTarget = want;
    const local = dampAngle(this.head.rotation.y, clamp(angleBetween(this.group.rotation.y, want), -1.1, 1.1), lambda, dt);
    this.head.rotation.y = local;
  }
}

function angleBetween(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* --------------------------- gafete de nombre flotante --------------------------- */
function makeTagSprite(text, color = '#ffd400') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(6,14,20,0.82)';
  roundRect(x, 4, 8, 248, 48, 12);
  x.fill();
  x.strokeStyle = color; x.lineWidth = 3;
  roundRect(x, 4, 8, 248, 48, 12);
  x.stroke();
  x.fillStyle = '#eaf6ff';
  x.font = 'bold 26px Segoe UI, Arial';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.5, 0.375, 1);
  sp.userData.noCollide = true;
  return sp;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* --------------------------- fábrica rápida --------------------------- */
let humanSeq = 0;
export function makeHuman(opts = {}) {
  const h = new Human(opts);
  h.id = ++humanSeq;
  return h;
}
