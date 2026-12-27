import { State } from './fsm.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(current, target, speed, dt) {
  return lerp(current, target, 1 - Math.exp(-speed * dt));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

const DEG2RAD = Math.PI / 180;
const MAX_LOOK_YAW = 38 * DEG2RAD;
const MAX_LOOK_PITCH = 28 * DEG2RAD;

export class VRMAnimator {
  constructor(vrm) {
    this.vrm = vrm;
    this.bones = {};
    this.time = 0;

    this.blinkTimer = 2.8;
    this.blinkProgress = -1;
    this.doubleBlinkQueued = false;

    this.exprName = null;
    this.exprRecipe = null;
    this.exprWeight = 0;
    this.exprTimer = 0;
    this.currentExprValues = {};

    this.sitBlend = 0;
    this.painBlend = 0;
    this.walkBlend = 0;
    this.walkPhase = 0;
    this.walkBobY = 0;
    this.facingYaw = 0;
    this.dragTilt = 0;
    this.bodyPitchX = 0;
    this.bodyRollZ = 0;
    this.headYaw = 0;
    this.headPitch = 0;

    const boneNames = [
      'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
      'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
      'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
      'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
      'rightUpperLeg', 'rightLowerLeg', 'rightFoot'
    ];
    for (const name of boneNames) {
      this.bones[name] = vrm.humanoid?.getNormalizedBoneNode(name) || null;
    }

    this.pose = {};
    for (const name of boneNames) {
      this.pose[name] = { x: 0, y: 0, z: 0 };
    }

    this.exprMap = this.buildExpressionMap();
  }

  buildExpressionMap() {
    const mgr = this.vrm.expressionManager;
    if (!mgr) return {};
    const names = new Set();
    if (mgr.expressionMap) {
      for (const k of Object.keys(mgr.expressionMap)) names.add(k);
    }
    if (mgr.expressions) {
      for (const ex of mgr.expressions) names.add(ex.expressionName);
    }

    const pick = (...candidates) => candidates.find((c) => names.has(c)) || null;
    return {
      happy: pick('happy', 'joy', 'Joy', 'Happy'),
      angry: pick('angry', 'Angry'),
      sad: pick('sad', 'sorrow', 'Sorrow', 'Sad'),
      relaxed: pick('relaxed', 'fun', 'Fun', 'Relaxed'),
      surprised: pick('surprised', 'Surprised'),
      blink: pick('blink', 'Blink'),
      blinkLeft: pick('blinkLeft', 'Blink_L', 'blink_l'),
      blinkRight: pick('blinkRight', 'Blink_R', 'blink_r'),
      aa: pick('aa', 'A', 'a'),
      ih: pick('ih', 'I', 'i'),
      ou: pick('ou', 'U', 'u'),
      ee: pick('ee', 'E', 'e'),
      oh: pick('oh', 'O', 'o')
    };
  }

  triggerExpression(nameOrRecipe, weight = 0.9, duration = 1.6) {
    if (nameOrRecipe && typeof nameOrRecipe === 'object') {
      this.exprName = null;
      this.exprRecipe = nameOrRecipe;
    } else {
      this.exprName = nameOrRecipe;
      this.exprRecipe = null;
    }
    this.exprWeight = weight;
    this.exprTimer = duration;
  }

  clearExpression() {
    this.exprName = null;
    this.exprRecipe = null;
    this.exprWeight = 0;
    this.exprTimer = 0;
  }

  setBoneTarget(targets, name, x = 0, y = 0, z = 0) {
    targets[name] = { x, y, z };
  }

  computeTargetPose(fsm, vx, t, musicCtx = null) {
    const targets = {};
    const state = fsm.state;
    const breathe = Math.sin(t * 2.1);
    const sway = Math.sin(t * 1.15);

    this.setBoneTarget(targets, 'hips', 0, 0, sway * 0.02);
    this.setBoneTarget(targets, 'spine', breathe * 0.02, sway * 0.025, -sway * 0.015);
    this.setBoneTarget(targets, 'chest', breathe * 0.025, 0, 0);
    this.setBoneTarget(targets, 'upperChest', breathe * 0.018, 0, 0);
    this.setBoneTarget(targets, 'neck', 0, 0, 0);
    this.setBoneTarget(targets, 'head', breathe * 0.015, 0, sway * 0.03);

    this.setBoneTarget(targets, 'leftUpperArm', 0.04, -0.08, -1.39 + breathe * 0.02);
    this.setBoneTarget(targets, 'leftLowerArm', 0, -0.24, 0);
    this.setBoneTarget(targets, 'rightUpperArm', 0.04, 0.08, 1.39 - breathe * 0.02);
    this.setBoneTarget(targets, 'rightLowerArm', 0, 0.24, 0);
    this.setBoneTarget(targets, 'leftHand', 0, 0, 0.05);
    this.setBoneTarget(targets, 'rightHand', 0, 0, -0.05);

    this.setBoneTarget(targets, 'leftUpperLeg', 0, 0, -0.02);
    this.setBoneTarget(targets, 'leftLowerLeg', 0.03, 0, 0);
    this.setBoneTarget(targets, 'leftFoot', -0.02, 0, 0);
    this.setBoneTarget(targets, 'rightUpperLeg', 0, 0, 0.02);
    this.setBoneTarget(targets, 'rightLowerLeg', 0.03, 0, 0);
    this.setBoneTarget(targets, 'rightFoot', -0.02, 0, 0);

    const isGlitchSitting =
      state === State.GLITCH_TELEPORT &&
      (fsm.glitchPhase === 'out' ? fsm.glitchWasSitting : fsm.glitchTargetMode === 'sit');

    if (state === State.WALK) {
      const pL = this.walkPhase;
      const pR = this.walkPhase + Math.PI;
      const strideL = Math.sin(pL);
      const strideR = Math.sin(pR);
      const wb = this.walkBlend;

      const swingL = Math.pow(Math.max(0, Math.cos(pL)), 1.35);
      const swingR = Math.pow(Math.max(0, Math.cos(pR)), 1.35);
      const kneeL = 0.04 + swingL * 0.62 * wb;
      const kneeR = 0.04 + swingR * 0.62 * wb;

      this.setBoneTarget(targets, 'hips', 0.03 * wb, strideL * 0.075 * wb, -strideL * 0.025 * wb);
      this.setBoneTarget(targets, 'spine', 0.045 * wb, -strideL * 0.055 * wb, strideL * 0.015 * wb);
      this.setBoneTarget(targets, 'chest', 0.025 * wb + breathe * 0.015, -strideL * 0.04 * wb, 0);
      this.setBoneTarget(targets, 'head', breathe * 0.012, 0, strideL * 0.018 * wb);

      this.setBoneTarget(targets, 'leftUpperLeg', -strideL * 0.36 * wb, 0, -0.02);
      this.setBoneTarget(targets, 'leftLowerLeg', kneeL, 0, 0);
      this.setBoneTarget(targets, 'leftFoot', (0.1 * Math.cos(pL - 0.3) + swingL * 0.16) * wb, 0, 0);

      this.setBoneTarget(targets, 'rightUpperLeg', -strideR * 0.36 * wb, 0, 0.02);
      this.setBoneTarget(targets, 'rightLowerLeg', kneeR, 0, 0);
      this.setBoneTarget(targets, 'rightFoot', (0.1 * Math.cos(pR - 0.3) + swingR * 0.16) * wb, 0, 0);

      this.setBoneTarget(targets, 'leftUpperArm', strideL * 0.28 * wb, -0.06, -1.33);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -0.22 - Math.max(0, -strideL) * 0.22 * wb, 0);
      this.setBoneTarget(targets, 'rightUpperArm', -strideL * 0.28 * wb, 0.06, 1.33);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 0.22 + Math.max(0, strideL) * 0.22 * wb, 0);
    } else if (
      state === State.SIT_WINDOW ||
      state === State.SIT_TASKBAR ||
      (state === State.INTERACT && fsm.returnToSit) ||
      isGlitchSitting
    ) {
      const dangleL = Math.sin(t * 2.6);
      const dangleR = Math.sin(t * 2.6 + Math.PI * 0.9);

      this.setBoneTarget(targets, 'hips', -0.05, 0, sway * 0.015);
      this.setBoneTarget(targets, 'spine', 0.06 + breathe * 0.02, 0, sway * 0.02);
      this.setBoneTarget(targets, 'chest', 0.03 + breathe * 0.02, 0, 0);

      this.setBoneTarget(targets, 'leftUpperLeg', -1.48, 0.08, -0.04);
      this.setBoneTarget(targets, 'rightUpperLeg', -1.48, -0.08, 0.04);

      this.setBoneTarget(targets, 'leftLowerLeg', 1.38 + dangleL * 0.26, 0, 0);
      this.setBoneTarget(targets, 'rightLowerLeg', 1.38 + dangleR * 0.26, 0, 0);
      this.setBoneTarget(targets, 'leftFoot', 0.12 - dangleL * 0.1, 0, 0);
      this.setBoneTarget(targets, 'rightFoot', 0.12 - dangleR * 0.1, 0, 0);

      this.setBoneTarget(targets, 'leftUpperArm', -0.18, -0.16, -1.24);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -0.62, 0.08);
      this.setBoneTarget(targets, 'rightUpperArm', -0.18, 0.16, 1.24);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 0.62, -0.08);

      if ((state === State.SIT_WINDOW || state === State.SIT_TASKBAR) && fsm.activeSitGesture) {
        const g = fsm.activeSitGesture;
        const gp = clamp(fsm.sitGestureElapsed / Math.max(0.1, g.duration), 0, 1);
        g.apply(targets, fsm.sitGestureElapsed, gp);
      }
    } else if (state === State.JUMP_TO_WINDOW) {
      const p = fsm.physics;
      const ratio = p.arcDuration > 0 ? p.arcElapsed / p.arcDuration : 0.5;
      const tuck = Math.sin(ratio * Math.PI);

      this.setBoneTarget(targets, 'spine', 0.18 * tuck, 0, 0);
      this.setBoneTarget(targets, 'leftUpperLeg', -0.95 * tuck, 0, -0.06);
      this.setBoneTarget(targets, 'leftLowerLeg', 1.1 * tuck, 0, 0);
      this.setBoneTarget(targets, 'rightUpperLeg', -0.75 * tuck, 0, 0.06);
      this.setBoneTarget(targets, 'rightLowerLeg', 0.95 * tuck, 0, 0);

      this.setBoneTarget(targets, 'leftUpperArm', 0, -0.1, -0.55);
      this.setBoneTarget(targets, 'rightUpperArm', 0, 0.1, 0.55);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -0.4, 0);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 0.4, 0);
    } else if (state === State.DRAGGED) {
      const swing = Math.sin(t * 5.2) * 0.12;
      const lag = clamp(vx / 1400, -0.28, 0.28);

      this.setBoneTarget(targets, 'spine', -0.08, 0, -lag * 0.4);
      this.setBoneTarget(targets, 'head', 0.14, 0, swing * 0.5 - lag * 0.3);

      this.setBoneTarget(targets, 'leftUpperArm', 0, -0.25, -0.42 + swing * 0.5);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -0.48, -0.22);
      this.setBoneTarget(targets, 'rightUpperArm', 0, 0.25, 0.42 + swing * 0.5);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 0.48, 0.22);

      this.setBoneTarget(targets, 'leftUpperLeg', -0.18 + swing, 0, -0.08);
      this.setBoneTarget(targets, 'leftLowerLeg', 0.45 + Math.abs(swing) * 0.8, 0, 0);
      this.setBoneTarget(targets, 'leftFoot', 0.35, 0, 0);
      this.setBoneTarget(targets, 'rightUpperLeg', -0.24 - swing, 0, 0.08);
      this.setBoneTarget(targets, 'rightLowerLeg', 0.52 + Math.abs(swing) * 0.8, 0, 0);
      this.setBoneTarget(targets, 'rightFoot', 0.35, 0, 0);
    } else if (state === State.FALLING) {

      const flail = Math.sin(t * 15);
      const kick = Math.cos(t * 12);
      const airWobble = Math.sin(t * 6.5);

      this.setBoneTarget(targets, 'hips', -0.18, airWobble * 0.14, flail * 0.08);
      this.setBoneTarget(targets, 'spine', -0.18, 0, flail * 0.06);
      this.setBoneTarget(targets, 'chest', -0.12, 0, 0);
      this.setBoneTarget(targets, 'head', -0.26, airWobble * 0.18, -flail * 0.08);

      this.setBoneTarget(targets, 'leftUpperArm', -0.28, -0.15, 0.22 + flail * 0.28);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -0.45, -0.25);
      this.setBoneTarget(targets, 'rightUpperArm', -0.28, 0.15, -0.22 - flail * 0.28);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 0.45, 0.25);

      this.setBoneTarget(targets, 'leftUpperLeg', -0.42 + flail * 0.34, 0, 0.14);
      this.setBoneTarget(targets, 'leftLowerLeg', 0.62 - kick * 0.32, 0, 0);
      this.setBoneTarget(targets, 'leftFoot', 0.38, 0, 0);
      this.setBoneTarget(targets, 'rightUpperLeg', -0.42 - flail * 0.34, 0, -0.14);
      this.setBoneTarget(targets, 'rightLowerLeg', 0.62 + kick * 0.32, 0, 0);
      this.setBoneTarget(targets, 'rightFoot', 0.38, 0, 0);
    } else if (state === State.LAND_PAIN) {

      const shiver = fsm.stateTime < 1.05 ? Math.sin(t * 30) * 0.022 : 0;
      const recover = clamp((fsm.stateTime - 1.05) / 0.6, 0, 1);
      const hold = 1 - recover;

      this.setBoneTarget(targets, 'hips', 0.06 * hold, 0, 0.06 * hold);
      this.setBoneTarget(targets, 'spine', 0.16 * hold, 0, 0.05 * hold + shiver);
      this.setBoneTarget(targets, 'chest', 0.1 * hold, 0, shiver * 0.6);
      this.setBoneTarget(targets, 'head', -0.06 * hold, -0.08 * hold + shiver * 1.2, 0.14 * hold);

      this.setBoneTarget(targets, 'leftUpperLeg', -1.05 * hold, 0.18 * hold, 0.16 * hold);
      this.setBoneTarget(targets, 'leftLowerLeg', 1.35 * hold, 0, 0);
      this.setBoneTarget(targets, 'leftFoot', 0.2 * hold, 0, 0);
      this.setBoneTarget(targets, 'rightUpperLeg', -0.95 * hold, -0.18 * hold, -0.16 * hold);
      this.setBoneTarget(targets, 'rightLowerLeg', 1.28 * hold, 0, 0);
      this.setBoneTarget(targets, 'rightFoot', 0.2 * hold, 0, 0);

      this.setBoneTarget(targets, 'leftUpperArm', -0.62 * hold + 0.04 * recover, -0.25 * hold, -0.48 * hold - 1.39 * recover);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -1.55 * hold - 0.24 * recover, 0.28 * hold);
      this.setBoneTarget(targets, 'rightUpperArm', -0.62 * hold + 0.04 * recover, 0.25 * hold, 0.48 * hold + 1.39 * recover);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 1.55 * hold + 0.24 * recover, -0.28 * hold);
    }

    if (musicCtx?.flying && state !== State.DRAGGED && state !== State.FALLING && state !== State.LAND_PAIN) {
      const floatSway = Math.sin(t * 2.6);
      const beatNod = (musicCtx.beatBob || 0) * 1.4;
      this.setBoneTarget(targets, 'hips', -0.06, 0, floatSway * 0.03);
      this.setBoneTarget(targets, 'spine', -0.04 + beatNod * 0.4, 0, floatSway * 0.025);
      this.setBoneTarget(targets, 'chest', -0.02, 0, 0);
      this.setBoneTarget(targets, 'head', 0.03 + beatNod * 1.6, Math.sin(t * 1.8) * 0.06, floatSway * 0.05);

      this.setBoneTarget(targets, 'leftUpperLeg', -0.22 + floatSway * 0.05, 0, -0.06);
      this.setBoneTarget(targets, 'leftLowerLeg', 0.44 + Math.cos(t * 2.2) * 0.08, 0, 0);
      this.setBoneTarget(targets, 'leftFoot', 0.36, 0, 0);
      this.setBoneTarget(targets, 'rightUpperLeg', -0.34 - floatSway * 0.05, 0, 0.06);
      this.setBoneTarget(targets, 'rightLowerLeg', 0.62 - Math.cos(t * 2.2) * 0.08, 0, 0);
      this.setBoneTarget(targets, 'rightFoot', 0.42, 0, 0);

      this.setBoneTarget(targets, 'leftUpperArm', -0.08, -0.18, -0.92 + floatSway * 0.06);
      this.setBoneTarget(targets, 'leftLowerArm', 0, -0.38, -0.12);
      this.setBoneTarget(targets, 'rightUpperArm', -0.08, 0.18, 0.92 - floatSway * 0.06);
      this.setBoneTarget(targets, 'rightLowerArm', 0, 0.38, 0.12);
    }

    if (state === State.INTERACT) {
      if (fsm.interactType === 'wave') {
        const wave = Math.sin(t * 11.5);
        this.setBoneTarget(targets, 'head', -0.05, 0, -0.14);
        this.setBoneTarget(targets, 'spine', breathe * 0.02, 0, -0.05);

        this.setBoneTarget(targets, 'rightUpperArm', -0.08, 0.24, -0.68);
        this.setBoneTarget(targets, 'rightLowerArm', 0, 0.22, -1.08 + wave * 0.36);
        this.setBoneTarget(targets, 'rightHand', 0, 0, wave * 0.2);
      } else if (fsm.interactType === 'jump') {
        const phase = clamp(fsm.stateTime / fsm.interactDuration, 0, 1);
        const air = Math.sin(phase * Math.PI);
        this.setBoneTarget(targets, 'leftUpperArm', 0, -0.15, -0.45 * air - 1.2 * (1 - air));
        this.setBoneTarget(targets, 'rightUpperArm', 0, 0.15, 0.45 * air + 1.2 * (1 - air));
        if (!fsm.returnToSit) {
          this.setBoneTarget(targets, 'leftLowerLeg', 0.45 * air, 0, 0);
          this.setBoneTarget(targets, 'rightLowerLeg', 0.45 * air, 0, 0);
        }
      } else if (fsm.interactType === 'headpat') {
        const purr = Math.sin(t * 4.5);
        this.setBoneTarget(targets, 'head', 0.16, purr * 0.08, 0.18 + purr * 0.06);
        this.setBoneTarget(targets, 'spine', 0.05, 0, 0.04);
        this.setBoneTarget(targets, 'leftUpperArm', 0.08, -0.22, -1.16);
        this.setBoneTarget(targets, 'leftLowerArm', 0, -0.65, 0);
        this.setBoneTarget(targets, 'rightUpperArm', 0.08, 0.22, 1.16);
        this.setBoneTarget(targets, 'rightLowerArm', 0, 0.65, 0);
      } else if (fsm.interactType === 'angry') {
        const shake = Math.sin(t * 22);
        this.setBoneTarget(targets, 'head', 0.08, shake * 0.12, 0.08);
        this.setBoneTarget(targets, 'spine', 0.06, 0, shake * 0.02);

        this.setBoneTarget(targets, 'leftUpperArm', 0.12, 0.15, -0.78);
        this.setBoneTarget(targets, 'leftLowerArm', 0, -1.35, 0);
        this.setBoneTarget(targets, 'rightUpperArm', 0.12, -0.15, 0.78);
        this.setBoneTarget(targets, 'rightLowerArm', 0, 1.35, 0);
      }
    }

    return targets;
  }

  updateBlink(dt) {
    if (this.blinkProgress >= 0) {
      this.blinkProgress += dt / 0.17;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = -1;
        if (this.doubleBlinkQueued) {
          this.doubleBlinkQueued = false;
          this.blinkTimer = 0.14;
        } else {
          this.blinkTimer = 2.4 + Math.random() * 4.2;
        }
      }
    } else {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkProgress = 0;
        if (Math.random() < 0.22) this.doubleBlinkQueued = true;
      }
    }
    if (this.blinkProgress < 0) return 0;
    return Math.sin(this.blinkProgress * Math.PI);
  }

  updateExpressions(dt, fsm) {
    const mgr = this.vrm.expressionManager;
    if (!mgr) return;

    if (this.exprTimer > 0) {
      this.exprTimer -= dt;
      if (this.exprTimer <= 0) {
        this.exprName = null;
        this.exprRecipe = null;
        this.exprWeight = 0;
      }
    } else if (
      this.exprName === 'surprised' &&
      fsm.state !== State.DRAGGED &&
      fsm.state !== State.FALLING
    ) {
      this.exprName = null;
      this.exprRecipe = null;
      this.exprWeight = 0;
    }

    const recipes = {
      pain: { sad: 0.78, angry: 0.48, blink: 0.88, ee: 0.48 }
    };
    const activeRecipe = this.exprRecipe || (this.exprName && recipes[this.exprName] ? recipes[this.exprName] : null);
    const controlsEyes = Boolean(
      activeRecipe &&
      (activeRecipe.blink !== undefined || activeRecipe.blinkLeft !== undefined || activeRecipe.blinkRight !== undefined)
    );
    const blinkVal = (this.exprName === 'relaxed' || controlsEyes)
      ? 0
      : this.updateBlink(dt);

    for (const [key, vrmName] of Object.entries(this.exprMap)) {
      if (!vrmName) continue;
      let target = 0;
      if (activeRecipe && activeRecipe[key] !== undefined) {
        target = activeRecipe[key] * this.exprWeight;
      } else if (key === 'blink') {
        target = blinkVal;
      } else if (!activeRecipe && key === this.exprName) {
        target = this.exprWeight;
      }
      const prev = this.currentExprValues[key] || 0;
      const next = (key === 'blink' && !activeRecipe) ? target : damp(prev, target, activeRecipe ? 14 : 10, dt);
      this.currentExprValues[key] = next;
      mgr.setValue(vrmName, next);
    }
  }

  update(dt, fsm, lookNorm, hipsLocalY, musicCtx = null) {
    this.time += dt;
    const isGlitchSitting =
      fsm.state === State.GLITCH_TELEPORT &&
      (fsm.glitchPhase === 'out' ? fsm.glitchWasSitting : fsm.glitchTargetMode === 'sit');
    const isSitting =
      !musicCtx?.flying &&
      (fsm.state === State.SIT_WINDOW ||
        fsm.state === State.SIT_TASKBAR ||
        (fsm.state === State.INTERACT && fsm.returnToSit) ||
        isGlitchSitting);
    const isWalking = !musicCtx?.flying && fsm.state === State.WALK;
    if (fsm.glitchSnapSit) {
      this.sitBlend = isGlitchSitting ? 1 : 0;
      fsm.glitchSnapSit = false;
    } else {
      this.sitBlend = damp(this.sitBlend, isSitting ? 1 : 0, 11, dt);
    }

    const speedRatio = clamp(Math.abs(fsm.physics.vx) / 96, 0, 1.3);
    this.walkBlend = damp(this.walkBlend, isWalking ? Math.max(0.15, speedRatio) : 0, 8, dt);
    if (isWalking) {
      this.walkPhase += dt * (4.8 * Math.max(0.25, speedRatio));
    } else if (this.walkBlend < 0.02) {
      this.walkPhase = 0;
    }

    this.walkBobY = Math.cos(this.walkPhase * 2) * 0.016 * this.walkBlend;

    let targetYaw = 0;
    if (fsm.state === State.WALK) {
      targetYaw = fsm.walkDir * 0.92;
    } else if (fsm.state === State.JUMP_TO_WINDOW) {
      targetYaw = fsm.walkDir * 0.65;
    }
    this.facingYaw = damp(this.facingYaw, targetYaw, 6.5, dt);

    const isFalling = fsm.state === State.FALLING;
    const isPain = fsm.state === State.LAND_PAIN;
    const painHold = isPain ? 1 - clamp((fsm.stateTime - 1.05) / 0.6, 0, 1) : 0;
    this.painBlend = damp(this.painBlend, painHold, isPain ? 14 : 8, dt);

    const targetPitch = isFalling ? Math.sin(this.time * 4.5) * 0.16 - 0.18 : 0;
    const targetRoll = isFalling
      ? Math.sin(this.time * 7.2) * 0.24
      : (isPain ? 0.14 * painHold : 0);
    this.bodyPitchX = damp(this.bodyPitchX, targetPitch, isFalling ? 7 : 10, dt);
    this.bodyRollZ = damp(this.bodyRollZ, targetRoll, isFalling ? 7 : 10, dt);

    const targetTilt = fsm.state === State.DRAGGED ? clamp(-fsm.physics.vx / 2600, -0.22, 0.22) : 0;
    this.dragTilt = damp(this.dragTilt, targetTilt, 10, dt);

    const targets = this.computeTargetPose(fsm, fsm.physics.vx, this.time, musicCtx);
    const blendSpeed = fsm.state === State.FALLING || fsm.state === State.DRAGGED || isPain ? 13 : (isWalking ? 14 : 9);

    for (const [name, bone] of Object.entries(this.bones)) {
      if (!bone || !targets[name]) continue;
      const cur = this.pose[name];
      const tgt = targets[name];
      cur.x = damp(cur.x, tgt.x, blendSpeed, dt);
      cur.y = damp(cur.y, tgt.y, blendSpeed, dt);
      cur.z = damp(cur.z, tgt.z, blendSpeed, dt);
      bone.rotation.set(cur.x, cur.y, cur.z);
    }

    const trackEnabled = !musicCtx?.roaming && Boolean(fsm.isCursorTrackingEnabled?.());
    const wantYaw = trackEnabled ? clamp(lookNorm.dx * MAX_LOOK_YAW, -MAX_LOOK_YAW, MAX_LOOK_YAW) : 0;
    const wantPitch = trackEnabled ? clamp(lookNorm.dy * MAX_LOOK_PITCH, -MAX_LOOK_PITCH, MAX_LOOK_PITCH) : 0;

    const compensatedYaw = trackEnabled
      ? clamp(wantYaw - this.facingYaw * 0.65, -MAX_LOOK_YAW, MAX_LOOK_YAW)
      : 0;
    this.headYaw = damp(this.headYaw, compensatedYaw, trackEnabled ? 8 : 5, dt);
    this.headPitch = damp(this.headPitch, wantPitch, trackEnabled ? 8 : 5, dt);

    if (this.bones.neck) {
      this.bones.neck.rotation.y += this.headYaw * 0.35;
      this.bones.neck.rotation.x += this.headPitch * 0.3;
    }
    if (this.bones.head) {
      this.bones.head.rotation.y += this.headYaw * 0.65;
      this.bones.head.rotation.x += this.headPitch * 0.7;
    }

    this.updateExpressions(dt, fsm);

    if (fsm.state === State.INTRO) {
      const sbm = this.vrm.springBoneManager;
      this.vrm.springBoneManager = null;
      this.vrm.update(dt);
      this.vrm.springBoneManager = sbm;
      sbm?.reset();
    } else {
      this.vrm.update(dt);
    }

    return {
      sitDropY: this.sitBlend * hipsLocalY * 0.87,
      painDropY: this.painBlend * hipsLocalY * 0.36,
      walkBobY: this.walkBobY,
      facingYaw: this.facingYaw,
      dragTilt: this.dragTilt,
      bodyPitchX: this.bodyPitchX,
      bodyRollZ: this.bodyRollZ
    };
  }
}
