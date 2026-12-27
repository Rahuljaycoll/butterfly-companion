import * as THREE from 'three';

function createWingTexture(isUpper = true) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.save();

  ctx.beginPath();
  if (isUpper) {
    ctx.moveTo(28, 370);
    ctx.bezierCurveTo(60, 210, 185, 52, 435, 68);
    ctx.bezierCurveTo(505, 76, 492, 200, 425, 290);
    ctx.bezierCurveTo(360, 368, 225, 412, 95, 408);
    ctx.bezierCurveTo(55, 405, 32, 392, 28, 370);
  } else {
    ctx.moveTo(32, 130);
    ctx.bezierCurveTo(155, 118, 325, 152, 392, 240);
    ctx.bezierCurveTo(445, 312, 365, 442, 260, 456);
    ctx.bezierCurveTo(145, 468, 65, 385, 36, 260);
    ctx.bezierCurveTo(22, 198, 20, 148, 32, 130);
  }
  ctx.closePath();

  const fillGrad = isUpper
    ? ctx.createLinearGradient(25, 390, 470, 80)
    : ctx.createLinearGradient(30, 130, 380, 450);
  if (isUpper) {
    fillGrad.addColorStop(0.0, 'rgba(0, 245, 255, 0.85)');
    fillGrad.addColorStop(0.32, 'rgba(99, 102, 241, 0.56)');
    fillGrad.addColorStop(0.7, 'rgba(236, 72, 153, 0.72)');
    fillGrad.addColorStop(1.0, 'rgba(255, 111, 198, 0.92)');
  } else {
    fillGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0.80)');
    fillGrad.addColorStop(0.45, 'rgba(168, 85, 247, 0.58)');
    fillGrad.addColorStop(0.85, 'rgba(244, 63, 94, 0.78)');
    fillGrad.addColorStop(1.0, 'rgba(251, 113, 193, 0.88)');
  }
  ctx.fillStyle = fillGrad;
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.shadowColor = '#ff4ec9';
  ctx.shadowBlur = 24;
  const strokeGrad = ctx.createLinearGradient(20, 360, 460, 100);
  strokeGrad.addColorStop(0, '#67e8f9');
  strokeGrad.addColorStop(0.5, '#f0abfc');
  strokeGrad.addColorStop(1, '#ff4ec9');
  ctx.strokeStyle = strokeGrad;
  ctx.stroke();

  ctx.lineWidth = 4.5;
  ctx.shadowColor = '#00f5ff';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  if (isUpper) {
    ctx.moveTo(38, 365); ctx.quadraticCurveTo(220, 210, 455, 98);
    ctx.moveTo(60, 368); ctx.quadraticCurveTo(245, 260, 442, 200);
    ctx.moveTo(75, 378); ctx.quadraticCurveTo(240, 325, 388, 305);
    ctx.moveTo(90, 386); ctx.quadraticCurveTo(190, 380, 290, 372);
    ctx.moveTo(155, 245); ctx.quadraticCurveTo(215, 145, 315, 86);
  } else {
    ctx.moveTo(42, 142); ctx.quadraticCurveTo(205, 195, 368, 252);
    ctx.moveTo(42, 152); ctx.quadraticCurveTo(195, 265, 345, 365);
    ctx.moveTo(42, 165); ctx.quadraticCurveTo(160, 315, 252, 435);
    ctx.moveTo(42, 185); ctx.quadraticCurveTo(115, 330, 148, 425);
  }
  ctx.stroke();

  const dots = isUpper
    ? [
        [432, 108, 8], [452, 145, 6], [446, 185, 7], [428, 224, 6],
        [402, 262, 7], [368, 298, 5.5], [326, 332, 5], [272, 360, 4.5]
      ]
    : [
        [365, 265, 6.5], [372, 308, 7], [358, 352, 6], [330, 392, 6.5],
        [292, 422, 5.5], [244, 438, 5], [194, 432, 4.5]
      ];
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffffff';
  for (const [dx, dy, r] of dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCoreGlowTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.28, 'rgba(0, 245, 255, 0.65)');
  g.addColorStop(0.6, 'rgba(236, 72, 153, 0.35)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNoteTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 44px "Segoe UI Symbol", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#00f5ff';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fff0fb';
  ctx.fillText('♪', s / 2, s / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlareSparkTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const m = s / 2;
  const g = ctx.createRadialGradient(m, m, 1, m, m, m);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.25, 'rgba(255, 180, 240, 0.85)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(m, m, m, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(m, 4); ctx.lineTo(m, s - 4);
  ctx.moveTo(4, m); ctx.lineTo(s - 4, m);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MusicModeController {
  constructor() {
    this.vrm = null;
    this.wingsRoot = null;
    this.leftUpperPivot = null;
    this.leftLowerPivot = null;
    this.rightUpperPivot = null;
    this.rightLowerPivot = null;
    this.wingMats = [];
    this.coreGlowMat = null;

    this.headphonesRoot = null;
    this.hpNeonMats = [];
    this.hpRings = [];
    this.hpBeatDiscs = [];

    this.notesGroup = null;
    this.notes = [];

    this.scene = null;
    this.smokeGroup = null;
    this.sparkPool = [];
    this.sparkSpawnTimer = 0;
    this.tmpVec = new THREE.Vector3();

    this.isPlaying = false;
    this.rawLevel = 0;
    this.smoothLevel = 0;
    this.blend = 0;
    this.flapPhase = 0;
    this.time = 0;
    this.beatPulse = 0;
  }

  attachToVRM(vrm, scene = null) {
    this.detach();
    this.vrm = vrm;
    this.scene = scene;
    if (!vrm?.humanoid) return;

    const chestBone =
      vrm.humanoid.getNormalizedBoneNode('upperChest') ||
      vrm.humanoid.getNormalizedBoneNode('chest') ||
      vrm.humanoid.getNormalizedBoneNode('spine');
    const headBone = vrm.humanoid.getNormalizedBoneNode('head');

    if (chestBone) this.buildWings(chestBone);
    if (headBone) this.buildHeadphones(headBone);
    if (headBone) this.buildMusicNotes(headBone);
    if (scene) this.buildSmokeTrail(scene);
  }

  detach() {
    if (this.wingsRoot?.parent) this.wingsRoot.parent.remove(this.wingsRoot);
    if (this.headphonesRoot?.parent) this.headphonesRoot.parent.remove(this.headphonesRoot);
    if (this.notesGroup?.parent) this.notesGroup.parent.remove(this.notesGroup);
    if (this.smokeGroup?.parent) this.smokeGroup.parent.remove(this.smokeGroup);
    this.wingsRoot = null;
    this.headphonesRoot = null;
    this.notesGroup = null;
    this.smokeGroup = null;
    this.sparkPool = [];
    this.wingMats = [];
    this.hpNeonMats = [];
    this.hpRings = [];
    this.hpBeatDiscs = [];
    this.notes = [];
    this.vrm = null;
    this.scene = null;
  }

  buildSmokeTrail(scene) {
    this.smokeGroup = new THREE.Group();
    const sparkTex = createFlareSparkTexture();

    for (let i = 0; i < 18; i++) {
      const mat = new THREE.SpriteMaterial({
        map: sparkTex,
        color: i % 2 === 0 ? 0x67e8f9 : 0xff7ae5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 1;
      this.smokeGroup.add(sprite);
      this.sparkPool.push({
        sprite, mat, active: false, life: 0, maxLife: 0.8,
        vx: 0, vy: 0, vz: 0, baseScale: 0.08, endScale: 0.02, startOpacity: 0.9
      });
    }

    scene.add(this.smokeGroup);
  }

  sampleWingEmitPoint(out) {
    const pivots = [this.rightUpperPivot, this.leftUpperPivot, this.rightLowerPivot, this.leftLowerPivot].filter(Boolean);
    if (pivots.length === 0) return false;
    const p = pivots[Math.floor(Math.random() * pivots.length)];
    const isLower = p === this.rightLowerPivot || p === this.leftLowerPivot;
    const lx = (isLower ? 0.34 : 0.56) * (0.48 + Math.random() * 0.52);
    const ly = isLower ? -0.22 - Math.random() * 0.22 : 0.08 + Math.random() * 0.28;
    out.set(lx, ly, (Math.random() - 0.5) * 0.05);
    p.localToWorld(out);
    return true;
  }

  spawnFlareSpark(beat) {
    const slot = this.sparkPool.find((p) => !p.active);
    if (!slot || !this.sampleWingEmitPoint(this.tmpVec)) return;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.55 + Math.random() * 0.45;
    slot.sprite.position.copy(this.tmpVec);
    slot.sprite.visible = true;
    slot.vx = (Math.random() - 0.5) * 0.42;
    slot.vy = 0.18 + Math.random() * 0.32;
    slot.vz = (Math.random() - 0.5) * 0.14;
    slot.baseScale = 0.085 + beat * 0.055;
    slot.endScale = 0.015;
    slot.startOpacity = 0.78 + beat * 0.22;
  }

  updateSmokeAndFlares(dt, active, ease, beat) {
    if (active && this.smokeGroup && this.wingsRoot) {
      const sparkInterval = Math.max(0.055, 0.12 - beat * 0.055);
      this.sparkSpawnTimer -= dt;
      if (this.sparkSpawnTimer <= 0) {
        this.sparkSpawnTimer = sparkInterval;
        this.spawnFlareSpark(beat);
      }
    }

    for (const s of this.sparkPool) {
      if (!s.active) continue;
      s.life += dt;
      const t = s.life / s.maxLife;
      if (t >= 1) {
        s.active = false;
        s.sprite.visible = false;
        continue;
      }
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.position.z += s.vz * dt;
      const sc = s.baseScale + (s.endScale - s.baseScale) * t;
      s.sprite.scale.set(sc, sc, 1);
      s.mat.opacity = s.startOpacity * (1 - t) * (active ? ease : 1);
    }
  }

  buildWings(chestBone) {
    this.wingsRoot = new THREE.Group();
    this.wingsRoot.position.set(0, 0.06, -0.105);
    this.wingsRoot.visible = false;

    const upperTex = createWingTexture(true);
    const lowerTex = createWingTexture(false);

    const makeWingMat = (tex, tint) => {
      const m = new THREE.MeshBasicMaterial({
        map: tex,
        color: tint,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      this.wingMats.push(m);
      return m;
    };

    const upperGeo = new THREE.PlaneGeometry(0.80, 0.72);
    upperGeo.translate(0.36, 0.18, 0);
    const lowerGeo = new THREE.PlaneGeometry(0.54, 0.54);
    lowerGeo.translate(0.24, -0.20, 0);

    this.rightUpperPivot = new THREE.Group();
    this.rightUpperPivot.position.set(0.03, 0.02, 0);
    const ruMesh = new THREE.Mesh(upperGeo, makeWingMat(upperTex, 0xffd6f6));
    ruMesh.renderOrder = -1;
    this.rightUpperPivot.add(ruMesh);

    this.rightLowerPivot = new THREE.Group();
    this.rightLowerPivot.position.set(0.035, -0.015, -0.008);
    this.rightLowerPivot.scale.set(1.18, 1.08, 1);
    const rlMesh = new THREE.Mesh(lowerGeo, makeWingMat(lowerTex, 0xb8f3ff));
    rlMesh.renderOrder = -1;
    this.rightLowerPivot.add(rlMesh);

    this.leftUpperPivot = new THREE.Group();
    this.leftUpperPivot.position.set(-0.03, 0.02, 0);
    this.leftUpperPivot.scale.x = -1;
    const luMesh = new THREE.Mesh(upperGeo, makeWingMat(upperTex, 0xffd6f6));
    luMesh.renderOrder = -1;
    this.leftUpperPivot.add(luMesh);

    this.leftLowerPivot = new THREE.Group();
    this.leftLowerPivot.position.set(-0.035, -0.015, -0.008);
    this.leftLowerPivot.scale.set(-1.18, 1.08, 1);
    const llMesh = new THREE.Mesh(lowerGeo, makeWingMat(lowerTex, 0xb8f3ff));
    llMesh.renderOrder = -1;
    this.leftLowerPivot.add(llMesh);

    this.coreGlowMat = new THREE.SpriteMaterial({
      map: createCoreGlowTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const core = new THREE.Sprite(this.coreGlowMat);
    core.scale.set(0.46, 0.46, 1);
    core.position.set(0, 0.02, 0.01);
    this.wingsRoot.add(core);

    this.wingsRoot.add(this.rightUpperPivot, this.rightLowerPivot, this.leftUpperPivot, this.leftLowerPivot);
    chestBone.add(this.wingsRoot);
  }

  buildHeadphones(headBone) {
    this.headphonesRoot = new THREE.Group();

    this.headphonesRoot.position.set(0, 0.092, 0.004);
    this.headphonesRoot.visible = false;

    const bandDarkMat = new THREE.MeshStandardMaterial({
      color: 0x18182b,
      roughness: 0.35,
      metalness: 0.75,
      transparent: true,
      opacity: 0
    });
    const cyanNeonMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0
    });
    const pinkNeonMat = new THREE.MeshBasicMaterial({
      color: 0xff3ec9,
      transparent: true,
      opacity: 0
    });
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending
    });
    this.hpNeonMats.push(bandDarkMat, cyanNeonMat, pinkNeonMat, discMat);

    const archGeo = new THREE.TorusGeometry(0.118, 0.012, 12, 36, Math.PI);
    const arch = new THREE.Mesh(archGeo, bandDarkMat);
    arch.position.set(0, 0.012, 0);
    this.headphonesRoot.add(arch);

    const neonArchGeo = new THREE.TorusGeometry(0.129, 0.0042, 8, 36, Math.PI * 0.94);
    const neonArch = new THREE.Mesh(neonArchGeo, cyanNeonMat);
    neonArch.position.set(0, 0.012, 0);
    neonArch.rotation.z = Math.PI * 0.03;
    this.headphonesRoot.add(neonArch);

    const cupGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.032, 24);
    cupGeo.rotateZ(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.038, 0.0046, 10, 28);
    ringGeo.rotateY(Math.PI / 2);
    const innerDiscGeo = new THREE.CircleGeometry(0.032, 24);
    innerDiscGeo.rotateY(Math.PI / 2);

    for (const side of [-1, 1]) {
      const cupGroup = new THREE.Group();
      cupGroup.position.set(side * 0.118, -0.005, 0);

      const cup = new THREE.Mesh(cupGeo, bandDarkMat);
      cupGroup.add(cup);

      const ring = new THREE.Mesh(ringGeo, side === -1 ? cyanNeonMat : pinkNeonMat);
      ring.position.set(side * 0.017, 0, 0);
      cupGroup.add(ring);
      this.hpRings.push(ring);

      const disc = new THREE.Mesh(innerDiscGeo, discMat);
      disc.position.set(side * 0.0165, 0, 0);
      if (side === -1) disc.rotation.y = Math.PI;
      cupGroup.add(disc);
      this.hpBeatDiscs.push(disc);

      this.headphonesRoot.add(cupGroup);
    }

    headBone.add(this.headphonesRoot);
  }

  buildMusicNotes(headBone) {
    this.notesGroup = new THREE.Group();
    this.notesGroup.visible = false;
    const tex = createNoteTexture();
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: i % 2 === 0 ? 0x67e8f9 : 0xff7ae5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(0.068, 0.068, 1);
      this.notesGroup.add(sp);
      this.notes.push({
        sprite: sp,
        mat,
        phase: (i / 4) * Math.PI * 2,
        side: i % 2 === 0 ? -1 : 1,
        speed: 0.55 + i * 0.12
      });
    }
    headBone.add(this.notesGroup);
  }

  setAudioState({ playing, level = 0 }) {
    this.isPlaying = Boolean(playing);
    this.rawLevel = Math.max(0, Math.min(1, Number(level) || 0));
  }

  update(dt) {
    this.time += dt;
    this.smoothLevel += (this.rawLevel - this.smoothLevel) * Math.min(1, dt * 10);

    this.beatPulse = Math.max(this.beatPulse * Math.exp(-8 * dt), this.smoothLevel * 1.45);

    const targetBlend = this.isPlaying ? 1 : 0;
    const speed = this.isPlaying ? 3.2 : 2.1;
    this.blend += (targetBlend - this.blend) * Math.min(1, dt * speed);
    if (this.blend < 0.008 && !this.isPlaying) {
      this.blend = 0;
    }

    const active = this.blend > 0.008;
    const ease = this.blend * this.blend * (3 - 2 * this.blend);
    const beat = Math.min(1, this.beatPulse);

    if (this.wingsRoot) this.wingsRoot.visible = active;
    if (this.headphonesRoot) this.headphonesRoot.visible = active;
    if (this.notesGroup) this.notesGroup.visible = active;

    this.updateSmokeAndFlares(dt, active, ease, beat);
    if (!active) return;

    if (this.wingsRoot) {
      const flapFreq = 4.2 + beat * 4.5;
      this.flapPhase += dt * flapFreq;
      const flap = Math.sin(this.flapPhase);
      const wingScale = 0.72 + ease * 0.34 + beat * 0.08;
      this.wingsRoot.scale.set(wingScale, wingScale, 1);

      const upperAngle = 0.24 + flap * (0.28 + beat * 0.14);
      const lowerAngle = 0.18 + Math.sin(this.flapPhase - 0.55) * (0.22 + beat * 0.12);

      this.rightUpperPivot.rotation.y = -upperAngle;
      this.rightUpperPivot.rotation.z = 0.1 + flap * 0.06;
      this.rightLowerPivot.rotation.y = -lowerAngle;

      this.leftUpperPivot.rotation.y = upperAngle;
      this.leftUpperPivot.rotation.z = -0.1 - flap * 0.06;
      this.leftLowerPivot.rotation.y = lowerAngle;

      const glowOpacity = ease * (0.72 + beat * 0.28);
      for (const m of this.wingMats) m.opacity = Math.min(1, glowOpacity);
      if (this.coreGlowMat) this.coreGlowMat.opacity = ease * (0.45 + beat * 0.45);
    }

    if (this.headphonesRoot) {
      const hpScale = 0.78 + ease * 0.22;
      this.headphonesRoot.scale.set(hpScale, hpScale, hpScale);

      const pulseScale = 1 + beat * 0.18;
      for (const r of this.hpRings) r.scale.set(pulseScale, pulseScale, 1);
      for (const d of this.hpBeatDiscs) d.scale.set(0.85 + beat * 0.32, 0.85 + beat * 0.32, 1);

      this.hpNeonMats[0].opacity = ease * 0.96;
      this.hpNeonMats[1].opacity = ease * (0.72 + beat * 0.28);
      this.hpNeonMats[2].opacity = ease * (0.72 + beat * 0.28);
      this.hpNeonMats[3].opacity = ease * (0.25 + beat * 0.65);
    }

    for (const n of this.notes) {
      n.phase = (n.phase + dt * n.speed) % 1;
      const p = n.phase;
      const sway = Math.sin(this.time * 2.8 + n.side * 1.4 + p * 6) * 0.04;
      n.sprite.position.set(
        n.side * (0.175 + p * 0.06) + sway,
        0.04 + p * 0.24,
        0.02
      );
      const fade = Math.sin(p * Math.PI);
      n.mat.opacity = ease * fade * (0.6 + beat * 0.4);
      const sc = 0.048 + fade * 0.032;
      n.sprite.scale.set(sc, sc, 1);
    }
  }
}
