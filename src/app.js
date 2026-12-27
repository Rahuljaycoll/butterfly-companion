import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { PhysicsWorld } from './physics.js';
import { CompanionFSM, State } from './fsm.js';
import { VRMAnimator } from './animator.js';
import { DRAG_MESSAGES } from './messages/drag.js';
import { PAIN_MESSAGES } from './messages/pain.js';
import { SIT_MESSAGES } from './messages/sit.js';
import { KUNGFU_MESSAGES } from './messages/kungfu.js';
import { createSettingsStore } from './settings/store.js';
import { PopupParticles } from './ui/particles.js';
import { OnboardingWizard } from './ui/onboarding.js';
import { SettingsPanel } from './ui/settings-panel.js';
import { NotificationManager } from './ui/notifications.js';
import { AlertScheduler } from './services/alerts.js';
import { createShuffleBag } from './utils/shuffle-bag.js';
import { MusicModeController } from './effects/music-mode.js';
import { MusicFlightController } from './effects/music-follow.js';

const canvas = document.getElementById('scene-canvas');
const glitchCanvas = document.getElementById('glitch-canvas');
const glitchCtx = glitchCanvas.getContext('2d');
const particlesCanvas = document.getElementById('particles-canvas');
const fxLayer = document.getElementById('fx-layer');
const speechBubble = document.getElementById('speech-bubble');
const notifPopupEl = document.getElementById('notification-popup');
const onboardingPanelEl = document.getElementById('onboarding-panel');
const settingsPanelEl = document.getElementById('settings-panel');
const debugCanvas = document.getElementById('debug-canvas');
const debugHud = document.getElementById('debug-hud');
const debugCtx = debugCanvas.getContext('2d');
const errorBanner = document.getElementById('error-banner');

const bridge = window.companion || {
  setIgnoreMouse: () => {},
  setFocusable: () => {},
  setScale: () => {},
  updateSettings: () => {},
  reportState: () => {},
  reportReady: () => {},
  getInitData: async () => null,
  fetchWeather: async () => ({ ok: false, title: 'Weather', body: 'Offline' }),
  onWindowsUpdate: () => {},
  onCursorUpdate: () => {},
  onMusicUpdate: () => {},
  onSettingsUpdate: () => {},
  onCommand: () => {}
};

const store = createSettingsStore(bridge);
const settings = store.value;

const particles = new PopupParticles(particlesCanvas);

const notifications = new NotificationManager(notifPopupEl);

const alerts = new AlertScheduler({
  store,
  bridge,
  notify: notifications,
  isBlocked: () => !vrm || fsm.state === State.INTRO
});

const musicMode = new MusicModeController();
const musicFlight = new MusicFlightController();

const renderer = new THREE.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  premultipliedAlpha: false,
  powerPreference: 'low-power'
});
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();

const CAM_FOV = 30;
const CAM_DIST = 6.0;
const camera = new THREE.PerspectiveCamera(CAM_FOV, window.innerWidth / window.innerHeight, 0.1, 40);
camera.position.set(0, 0, CAM_DIST);
camera.lookAt(0, 0, 0);

const hemiLight = new THREE.HemisphereLight(0xfff6f8, 0x8d97b5, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff4ea, 0.88);
keyLight.position.set(2.2, 3.2, 4.0);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xd9e8ff, 0.32);
rimLight.position.set(-2.6, 2.0, -2.5);
scene.add(rimLight);

const characterRoot = new THREE.Group();
scene.add(characterRoot);

function createShadowTexture() {
  const size = 128;
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = size;
  shadowCanvas.height = size;
  const ctx = shadowCanvas.getContext('2d');
  const gradient = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.12,
    size * 0.5,
    size * 0.5,
    size * 0.46
  );
  gradient.addColorStop(0, 'rgba(15, 15, 18, 0.72)');
  gradient.addColorStop(0.48, 'rgba(15, 15, 18, 0.58)');
  gradient.addColorStop(0.72, 'rgba(15, 15, 18, 0.24)');
  gradient.addColorStop(0.86, 'rgba(15, 15, 18, 0.08)');
  gradient.addColorStop(1, 'rgba(20, 18, 24, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(shadowCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const shadowTexture = createShadowTexture();
const backShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.5, 1.8),
  new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.30
  })
);
backShadow.renderOrder = -2;
backShadow.position.z = -1.2;
scene.add(backShadow);

const lookAtTarget = new THREE.Object3D();
lookAtTarget.position.set(0, 0, 2.5);
scene.add(lookAtTarget);

const physics = new PhysicsWorld();
let vrm = null;
let animator = null;
let vrmMeshes = [];
let modelHeight = 1.55;
let modelFootOffset = 0;
let hipsLocalY = 0.82;
let currentWorldScale = 1;

const raycaster = new THREE.Raycaster();
const ndcPointer = new THREE.Vector2(-10, -10);
const cursorPx = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
const lastHeadScreen = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };

let isHoveringModel = false;
let hoverGraceTimer = 0;
let isPointerDown = false;
let isDragging = false;
let pointerDownPos = { x: 0, y: 0 };
let dragGrabOffset = { x: 0, y: 0 };
let lastClickTime = 0;
let singleClickTimer = null;

let headPatAccum = 0;
let lastPatX = null;

let worldH = 1;
let worldW = 1;
let viewW = window.innerWidth;
let viewH = window.innerHeight;
let lastRafTime = performance.now();
let lastFrameTime = performance.now();

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.style.display = 'block';
  console.error(msg);
}

function spawnFx(symbol) {
  const el = document.createElement('div');
  el.className = 'fx-pop';
  el.textContent = symbol;
  el.style.left = `${lastHeadScreen.x + (Math.random() - 0.5) * 34}px`;
  el.style.top = `${lastHeadScreen.y - 28}px`;
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

const fsm = new CompanionFSM(physics, {
  onStateChange: (next, prev) => {
    bridge.reportState(next);
    handleBubbleStateChange(next, prev);
  },
  onFx: (symbol) => {
    spawnFx(symbol);
  },
  onExpression: (name, weight, dur) => {
    animator?.triggerExpression(name, weight, dur);
  },
  onSitMessage: () => {
    triggerSitBubble();
  },
  onKungFuMessage: () => {
    triggerKungFuBubble();
  }
});

const bubble = {
  mode: 'none',
  remaining: 0,
  tickTimer: 0,
  dragBag: createShuffleBag(DRAG_MESSAGES.length),
  painBag: createShuffleBag(PAIN_MESSAGES.length),
  sitBag: createShuffleBag(SIT_MESSAGES.length),
  kungFuBag: createShuffleBag(KUNGFU_MESSAGES.length)
};

function showBubbleMessage(mode) {
  let text = '';
  if (mode === 'drag') {
    text = DRAG_MESSAGES[bubble.dragBag.next()];
  } else if (mode === 'pain') {
    text = PAIN_MESSAGES[bubble.painBag.next()];
  } else if (mode === 'sit') {
    text = SIT_MESSAGES[bubble.sitBag.next()];
  } else if (mode === 'kungfu') {
    text = KUNGFU_MESSAGES[bubble.kungFuBag.next()];
  } else {
    return;
  }

  speechBubble.textContent = text;
  speechBubble.classList.remove('mode-pain', 'mode-sit', 'mode-kungfu', 'theme-red-pink', 'theme-sky-blue', 'theme-dark-glass');
  speechBubble.classList.toggle('mode-pain', mode === 'pain');
  speechBubble.classList.toggle('mode-sit', mode === 'sit');
  speechBubble.classList.toggle('mode-kungfu', mode === 'kungfu');
  speechBubble.classList.add('visible');

  speechBubble.classList.remove('pop');
  void speechBubble.offsetWidth;
  speechBubble.classList.add('pop');
}

function canShowBubble() {
  return true;
}

function triggerKungFuBubble() {
  if (!canShowBubble()) return;
  if (bubble.mode === 'drag' || bubble.mode === 'pain') return;
  bubble.mode = 'kungfu';
  bubble.remaining = 4.5;
  bubble.tickTimer = 0;
  showBubbleMessage('kungfu');
}

function triggerSitBubble() {
  if (!canShowBubble()) return;

  if (bubble.mode === 'drag' || bubble.mode === 'pain') return;
  if (bubble.mode === 'sit' && bubble.remaining > 2.5) return;
  bubble.mode = 'sit';
  bubble.remaining = 5.0;
  bubble.tickTimer = 0;
  showBubbleMessage('sit');
}

function hideBubble() {
  bubble.mode = 'none';
  bubble.remaining = 0;
  bubble.tickTimer = 0;
  speechBubble.classList.remove('visible', 'mode-pain', 'mode-sit', 'mode-kungfu', 'theme-red-pink', 'theme-sky-blue', 'theme-dark-glass', 'pop');
}

function handleBubbleStateChange(next, prev) {
  if (next === State.INTRO) {
    hideBubble();
    notifications.hide();
    return;
  }
  if (next === State.DRAGGED) {
    if (!canShowBubble()) return;
    bubble.mode = 'drag';
    bubble.remaining = 0;
    bubble.tickTimer = 5.0;
    showBubbleMessage('drag');
  } else if (prev === State.DRAGGED && next !== State.DRAGGED) {

    if (bubble.mode === 'drag') hideBubble();
  }

  if (
    (prev === State.SIT_WINDOW || prev === State.SIT_TASKBAR) &&
    next !== State.SIT_WINDOW &&
    next !== State.SIT_TASKBAR &&
    bubble.mode === 'sit'
  ) {
    hideBubble();
  }

  if (next === State.LAND_PAIN) {
    if (!canShowBubble()) return;
    bubble.mode = 'pain';
    bubble.remaining = 5.0;
    bubble.tickTimer = 0;
    showBubbleMessage('pain');
  }
}

function updateSpeechBubble(dt) {
  if (bubble.mode === 'none') return;

  if (bubble.mode === 'drag') {
    if (fsm.state !== State.DRAGGED) {
      hideBubble();
      return;
    }
    bubble.tickTimer -= dt;
    if (bubble.tickTimer <= 0) {
      bubble.tickTimer = 5.0;
      showBubbleMessage('drag');
    }
  } else if (bubble.mode === 'pain' || bubble.mode === 'sit' || bubble.mode === 'kungfu') {
    bubble.remaining -= dt;
    if (bubble.remaining <= 0) {
      hideBubble();
      return;
    }
  }

  const marginX = 135;
  const introLift = fsm.state === State.INTRO && fsm.introZoom > 0.05 ? 115 * fsm.introZoom : 0;
  const bx = Math.max(marginX, Math.min(viewW - marginX, lastHeadScreen.x));
  const by = Math.max(68, Math.min(viewH - 60, lastHeadScreen.y - 58 * settings.scale - introLift));
  speechBubble.style.left = `${bx.toFixed(1)}px`;
  speechBubble.style.top = `${by.toFixed(1)}px`;
}

function handleResize() {
  viewW = Math.max(320, window.innerWidth);
  viewH = Math.max(240, window.innerHeight);

  renderer.setSize(viewW, viewH, false);
  glitchCanvas.width = viewW;
  glitchCanvas.height = viewH;
  particles.resize(viewW, viewH);
  debugCanvas.width = viewW;
  debugCanvas.height = viewH;

  camera.aspect = viewW / viewH;
  camera.updateProjectionMatrix();

  worldH = 2 * Math.tan((CAM_FOV * Math.PI) / 360) * CAM_DIST;
  worldW = worldH * camera.aspect;

  physics.updateViewport(viewW, viewH);
  updateCharacterScale();
}

function screenToWorld(px, py) {
  return {
    x: (px / viewW - 0.5) * worldW,
    y: (0.5 - py / viewH) * worldH
  };
}

function worldToScreen(vec3) {
  const p = vec3.clone().project(camera);
  return {
    x: (p.x * 0.5 + 0.5) * viewW,
    y: (-p.y * 0.5 + 0.5) * viewH
  };
}

function updateCharacterScale() {
  if (!vrm) return;
  const targetPxHeight = 285 * settings.scale;
  const targetWorldHeight = (targetPxHeight / viewH) * worldH;
  currentWorldScale = targetWorldHeight / Math.max(0.2, modelHeight);
  characterRoot.scale.setScalar(currentWorldScale);
}

let loadedModelPath = null;

function loadVRM(targetPath = settings.modelPath || './assets/monika.vrm', enterIntro = true) {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  loader.load(
    targetPath,
    (gltf) => {
      const loaded = gltf.userData.vrm;
      if (!loaded) {
        showError(`Failed to parse VRM data from ${targetPath}`);
        return;
      }

      if (vrm) {
        characterRoot.remove(vrm.scene);
        try {
          VRMUtils.deepDispose(vrm.scene);
        } catch (_err) {}
        vrm = null;
        animator = null;
      }

      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      const metaVer = loaded.meta?.metaVersion;
      if (metaVer === '0') {
        VRMUtils.rotateVRM0(loaded);
      }

      loaded.update(0);
      loaded.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(loaded.scene);
      modelHeight = Math.max(0.5, box.max.y - box.min.y);
      modelFootOffset = -box.min.y;
      loaded.scene.position.y = modelFootOffset;

      const hipsNode = loaded.humanoid?.getNormalizedBoneNode('hips');
      if (hipsNode) {
        const hp = new THREE.Vector3();
        hipsNode.getWorldPosition(hp);
        hipsLocalY = Math.max(0.35, hp.y + modelFootOffset);
      } else {
        hipsLocalY = modelHeight * 0.52;
      }

      vrmMeshes = [];
      loaded.scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.frustumCulled = false;
          vrmMeshes.push(obj);
        }
      });

      if (loaded.lookAt) {
        loaded.lookAt.target = lookAtTarget;
      }

      vrm = loaded;
      loadedModelPath = targetPath;
      animator = new VRMAnimator(vrm);
      musicMode.attachToVRM(vrm, scene);
      characterRoot.add(vrm.scene);
      updateCharacterScale();

      physics.x = viewW * 0.5;
      physics.y = physics.getFloorY();
      physics.vx = 0;
      physics.vy = 0;
      physics.onGround = true;
      physics.groundType = 'floor';
      physics.groundWindow = null;
      if (enterIntro) {
        fsm.setState(State.INTRO, { force: true });
      } else {
        fsm.setState(State.IDLE, { force: true });
      }
      bridge.reportState(fsm.state);
      bridge.reportReady();
    },
    undefined,
    (err) => {
      showError(`Could not load ${targetPath}: ${err?.message || err}`);
    }
  );
}

function checkModelHit(px, py) {
  if (!vrm) return false;
  if (fsm.state === State.INTRO) return false;
  if (fsm.isGlitchInvisible?.()) return false;

  const isSit =
    fsm.state === State.SIT_WINDOW ||
    fsm.state === State.SIT_TASKBAR ||
    (fsm.state === State.INTERACT && fsm.returnToSit);
  const halfW = 54 * settings.scale;
  const topY = isSit ? physics.y - 210 * settings.scale : physics.y - 295 * settings.scale;
  const botY = isSit ? physics.y + 92 * settings.scale : physics.y + 12 * settings.scale;
  if (px >= physics.x - halfW && px <= physics.x + halfW && py >= topY && py <= botY) {
    return true;
  }

  if (vrmMeshes.length === 0) return false;
  ndcPointer.x = (px / viewW) * 2 - 1;
  ndcPointer.y = -(py / viewH) * 2 + 1;
  raycaster.setFromCamera(ndcPointer, camera);
  return raycaster.intersectObjects(vrmMeshes, false).length > 0;
}

const onboardingWizard = new OnboardingWizard({
  panel: onboardingPanelEl,
  store,
  particles,
  bridge,
  onComplete: () => {
    store.update({ onboardingDone: true });
    fsm.completeIntro();
  }
});

const settingsPanel = new SettingsPanel({
  panel: settingsPanelEl,
  store,
  particles,
  bridge
});

function syncSettingsEffects(data) {
  updateCharacterScale();
  document.body.classList.toggle('debug-on', Boolean(data.debug));
  if (settingsPanel.isOpen) {
    settingsPanel.positionNearCharacter(physics.x, physics.y, data.scale, viewW, viewH);
  }
}

store.subscribe((data) => {
  syncSettingsEffects(data);
});

function updateClickThrough(dt) {

  if (isDragging || isPointerDown) {
    if (!isHoveringModel) {
      isHoveringModel = true;
      bridge.setIgnoreMouse(false);
    }
    return;
  }

  const overPopup =
    settingsPanel.isPointInside(cursorPx.x, cursorPx.y) ||
    onboardingWizard.isPointInside(cursorPx.x, cursorPx.y);
  const hit = checkModelHit(cursorPx.x, cursorPx.y);
  if (hit) {
    hoverGraceTimer = 0.14;
    if (!isHoveringModel) {
      isHoveringModel = true;
      bridge.setIgnoreMouse(false);
      document.body.classList.add('hovering');
    }
  } else {
    hoverGraceTimer = Math.max(0, hoverGraceTimer - dt);
    if (isHoveringModel && hoverGraceTimer <= 0) {
      isHoveringModel = false;
      document.body.classList.remove('hovering');
    }
    if (!isHoveringModel) {
      bridge.setIgnoreMouse(!overPopup);
    }
  }
}

function checkHeadPat(dt) {
  if (!isHoveringModel || isDragging || settings.paused) {
    headPatAccum = 0;
    lastPatX = null;
    return;
  }
  const distToHead = Math.hypot(cursorPx.x - lastHeadScreen.x, cursorPx.y - (lastHeadScreen.y - 6));
  const patRadius = 56 * settings.scale;

  if (distToHead <= patRadius) {
    if (lastPatX !== null) {
      const move = Math.abs(cursorPx.x - lastPatX);
      if (move > 1 && move < 45) {
        headPatAccum += dt + move * 0.008;
      }
    }
    lastPatX = cursorPx.x;
    if (headPatAccum >= 0.75) {
      headPatAccum = 0;
      fsm.triggerHeadPat();
    }
  } else {
    headPatAccum = Math.max(0, headPatAccum - dt * 1.5);
    lastPatX = null;
  }
}

function drawDebugOverlay() {
  if (!settings.debug) return;
  debugCtx.clearRect(0, 0, viewW, viewH);

  const floorY = physics.getFloorY();
  debugCtx.strokeStyle = 'rgba(34, 197, 94, 0.85)';
  debugCtx.lineWidth = 2;
  debugCtx.beginPath();
  debugCtx.moveTo(0, floorY);
  debugCtx.lineTo(viewW, floorY);
  debugCtx.stroke();

  const candidates = physics.getSitCandidates();
  for (const c of candidates) {
    debugCtx.strokeStyle = c.active ? 'rgba(244, 114, 182, 0.95)' : 'rgba(56, 189, 248, 0.8)';
    debugCtx.lineWidth = 3;
    debugCtx.beginPath();
    debugCtx.moveTo(c.left, c.top);
    debugCtx.lineTo(c.right, c.top);
    debugCtx.stroke();
  }

  debugCtx.fillStyle = '#facc15';
  debugCtx.beginPath();
  debugCtx.arc(physics.x, physics.y, 5, 0, Math.PI * 2);
  debugCtx.fill();

  debugHud.innerHTML = [
    `State: <b>${fsm.state}</b> (${fsm.stateTime.toFixed(1)}s)`,
    `Pos: (${Math.round(physics.x)}, ${Math.round(physics.y)}) Ground: ${physics.groundType}`,
    `Cursor: (${Math.round(cursorPx.x)}, ${Math.round(cursorPx.y)}) Hit: ${isHoveringModel} | Track: ${fsm.isCursorTrackingEnabled() ? `${fsm.cursorTrackTimer.toFixed(1)}s` : 'OFF'}`,
    `Windows: ${physics.windows.length} | Sit edges: ${candidates.length} | Cam: ${physics.isCameraOpen() ? 'ON' : 'OFF'}`,
    `FPS cap: 30 | Scale: ${settings.scale}x | Paused: ${settings.paused}`
  ].join('<br>');
}

function maybePromoteDrag(x, y) {
  if (isPointerDown && !isDragging) {
    const dist = Math.hypot(x - pointerDownPos.x, y - pointerDownPos.y);
    if (dist > 5) {
      isDragging = true;
      document.body.classList.add('dragging');
      fsm.startDrag();
    }
  }
}

window.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !vrm) return;
  if (settingsPanel.isOpen && settingsPanelEl.contains(e.target)) return;
  if (onboardingWizard.isVisible && onboardingPanelEl.contains(e.target)) return;
  if (!isHoveringModel && !checkModelHit(e.clientX, e.clientY)) return;

  isPointerDown = true;
  isDragging = false;
  pointerDownPos = { x: e.clientX, y: e.clientY };
  dragGrabOffset = {
    x: physics.x - e.clientX,
    y: physics.y - e.clientY
  };
  bridge.setIgnoreMouse(false);
});

window.addEventListener('mousemove', (e) => {
  cursorPx.x = e.clientX;
  cursorPx.y = e.clientY;

  if ((isDragging || isPointerDown) && (e.buttons & 1) === 0) {
    finishPointer();
    return;
  }

  maybePromoteDrag(e.clientX, e.clientY);
});

window.addEventListener('contextmenu', (e) => {
  if (!vrm || fsm.state === State.INTRO) return;
  if (!isHoveringModel && !checkModelHit(e.clientX, e.clientY)) return;
  e.preventDefault();
  settingsPanel.open(physics.x, physics.y, settings.scale, viewW, viewH);
});

window.addEventListener('mousedown', (e) => {
  if (e.button === 0 && settingsPanel.isOpen && !settingsPanelEl.contains(e.target)) {
    settingsPanel.close();
  }
});

function finishPointer() {
  if (!isPointerDown && !isDragging) return;
  const wasDragging = isDragging;
  isPointerDown = false;
  isDragging = false;

  if (wasDragging) {
    document.body.classList.remove('dragging');
    fsm.endDrag();
    return;
  }

  const now = performance.now();
  if (now - lastClickTime < 280) {
    lastClickTime = 0;
    if (singleClickTimer) {
      clearTimeout(singleClickTimer);
      singleClickTimer = null;
    }
    fsm.triggerDoubleClick();
  } else {
    lastClickTime = now;
    singleClickTimer = setTimeout(() => {
      singleClickTimer = null;
      fsm.triggerClick();
    }, 220);
  }
}

window.addEventListener('mouseup', () => {
  finishPointer();
});

window.addEventListener('blur', () => {
  if (isDragging) finishPointer();
});

bridge.onCursorUpdate(({ x, y }) => {
  cursorPx.x = x;
  cursorPx.y = y;
  maybePromoteDrag(x, y);
});

bridge.onWindowsUpdate((data) => {
  physics.updateWindowsData(data);
});

bridge.onMusicUpdate?.((data) => {
  musicMode.setAudioState(data);
});

bridge.onSettingsUpdate((next) => {
  store.applyRemote(next);
});

bridge.onCommand((cmd) => {
  if (cmd === 'drop-from-top') fsm.triggerDropFromTop();
  if (cmd === 'wave') fsm.triggerClick();
  if (cmd === 'glitch') fsm.triggerGlitchTeleport();
  if (cmd === 'open-settings') {
    if (vrm && fsm.state !== State.INTRO) {
      settingsPanel.open(physics.x, physics.y, settings.scale, viewW, viewH);
    }
  }
  if (cmd === 'reset-position') {
    physics.x = viewW * 0.5;
    physics.y = physics.getFloorY();
    physics.vx = 0;
    physics.vy = 0;
    physics.onGround = true;
    physics.groundType = 'floor';
    physics.groundWindow = null;
    fsm.setState(State.IDLE, { force: true });
  }
  if (cmd === 'replay-onboarding') {
    if (settingsPanel.isOpen) settingsPanel.close();
    fsm.setState(State.INTRO, { force: true });
  }
});

window.addEventListener('resize', handleResize);

let glitchWasActive = false;
let dragGuideWasActive = false;

function renderDragDropGuide() {
  const drop = fsm.state === State.DRAGGED ? fsm.dragDropTarget : null;
  if (!drop) {
    if (dragGuideWasActive) {
      dragGuideWasActive = false;
      if (fsm.state !== State.GLITCH_TELEPORT && fsm.state !== State.INTRO) {
        glitchCtx.clearRect(0, 0, viewW, viewH);
        glitchCanvas.style.display = 'none';
      }
    }
    return;
  }

  dragGuideWasActive = true;
  glitchCanvas.style.display = 'block';
  glitchCtx.clearRect(0, 0, viewW, viewH);

  const y = drop.top;
  const lineGrad = glitchCtx.createLinearGradient(drop.left, y, drop.right, y);
  lineGrad.addColorStop(0, 'rgba(251, 113, 133, 0)');
  lineGrad.addColorStop(0.14, 'rgba(251, 113, 133, 0.92)');
  lineGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.98)');
  lineGrad.addColorStop(0.86, 'rgba(236, 72, 153, 0.92)');
  lineGrad.addColorStop(1, 'rgba(236, 72, 153, 0)');

  glitchCtx.save();
  glitchCtx.strokeStyle = lineGrad;
  glitchCtx.lineWidth = 4;
  glitchCtx.lineCap = 'round';
  glitchCtx.shadowColor = 'rgba(236, 72, 153, 0.85)';
  glitchCtx.shadowBlur = 14;
  glitchCtx.beginPath();
  glitchCtx.moveTo(drop.left + 6, y);
  glitchCtx.lineTo(drop.right - 6, y);
  glitchCtx.stroke();

  glitchCtx.fillStyle = '#ffffff';
  glitchCtx.beginPath();
  glitchCtx.arc(drop.seatX, y, 5.5, 0, Math.PI * 2);
  glitchCtx.fill();
  glitchCtx.restore();
}

let introWasActive = false;

function getIntroCenterScaleMult() {

  return Math.max(29.6, Math.min(37.6, (viewH * 5.92) / Math.max(120, 285 * settings.scale)));
}

function getIntroPortraitScaleMult() {

  return Math.max(17.6, Math.min(23.2, (viewH * 3.84) / Math.max(120, 285 * settings.scale)));
}

function renderIntroReveal() {
  if (fsm.state !== State.INTRO) {
    onboardingWizard.hideInstant();
    if (introWasActive) {
      introWasActive = false;
      canvas.style.clipPath = '';
      canvas.style.webkitMaskImage = '';
      canvas.style.maskImage = '';
      if (fsm.state !== State.GLITCH_TELEPORT) {
        canvas.style.opacity = String(settings.opacity);
        glitchCtx.clearRect(0, 0, viewW, viewH);
        glitchCanvas.style.display = 'none';
      }
    }
    return;
  }

  introWasActive = true;
  const p = fsm.introReveal;
  const s = fsm.introSlide;
  const z = fsm.introZoom;

  if (!fsm.introExiting && s > 0.55) {
    onboardingWizard.show();
  } else if (fsm.introExiting) {
    onboardingWizard.hideInstant();
  }

  canvas.style.clipPath = '';
  canvas.style.webkitMaskImage = '';
  canvas.style.maskImage = '';
  canvas.style.opacity = Math.min(settings.opacity, p).toFixed(2);

  if (p < 1) {
    glitchCanvas.style.display = 'block';
    glitchCtx.clearRect(0, 0, viewW, viewH);
    const cx = viewW * (0.50 - 0.20 * s);
    const cy = viewH * 0.46;
    const r = Math.min(viewW, viewH) * (0.28 + p * 0.14);
    const grad = glitchCtx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 111, 163, ${((1 - p) * 0.24).toFixed(2)})`);
    grad.addColorStop(0.55, `rgba(0, 245, 255, ${((1 - p) * 0.18).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    glitchCtx.fillStyle = grad;
    glitchCtx.fillRect(0, 0, viewW, viewH);
  } else {
    glitchCtx.clearRect(0, 0, viewW, viewH);
    glitchCanvas.style.display = 'none';
  }
}

function renderGlitchEffect() {
  if (fsm.state !== State.GLITCH_TELEPORT) {
    if (glitchWasActive) {
      glitchWasActive = false;
      canvas.style.opacity = String(settings.opacity);
      canvas.style.transform = '';
      glitchCtx.clearRect(0, 0, viewW, viewH);
      glitchCanvas.style.display = 'none';
    }
    return;
  }

  glitchWasActive = true;
  glitchCanvas.style.display = 'block';
  glitchCtx.clearRect(0, 0, viewW, viewH);

  const intensity = fsm.glitchIntensity;
  const opacity = fsm.glitchOpacity;

  canvas.style.opacity = opacity.toFixed(2);
  const shakeX = intensity > 0.25 && Math.random() < 0.7 ? (Math.random() - 0.5) * 18 * intensity : 0;
  canvas.style.transform = shakeX !== 0 ? `translateX(${shakeX.toFixed(1)}px)` : '';

  const dprX = canvas.width / viewW;
  const dprY = canvas.height / viewH;

  const isSit = fsm.glitchPhase === 'out' ? fsm.glitchWasSitting : fsm.glitchTargetMode === 'sit';
  const boxH = (isSit ? 245 : 310) * settings.scale;
  const boxW = 190 * settings.scale;
  const boxLeft = Math.max(0, physics.x - boxW * 0.5);
  const boxTop = Math.max(0, physics.y - (isSit ? boxH * 0.68 : boxH * 0.96));

  if (opacity > 0.08) {
    const slices = Math.floor(3 + intensity * 10);
    for (let i = 0; i < slices; i++) {
      const sliceH = 4 + Math.random() * (14 + intensity * 16);
      const syCss = boxTop + Math.random() * Math.max(10, boxH - sliceH);
      const shift = (Math.random() - 0.5) * (28 + intensity * 72);
      const sx = Math.max(0, Math.floor(boxLeft * dprX));
      const sy = Math.max(0, Math.floor(syCss * dprY));
      const sw = Math.min(canvas.width - sx, Math.floor(boxW * dprX));
      const sh = Math.min(canvas.height - sy, Math.floor(sliceH * dprY));
      if (sw <= 2 || sh <= 2) continue;

      glitchCtx.save();
      glitchCtx.globalAlpha = Math.min(0.95, 0.35 + intensity * 0.6);
      glitchCtx.drawImage(canvas, sx, sy, sw, sh, boxLeft + shift, syCss, sw / dprX, sh / dprY);
      glitchCtx.restore();
    }
  }

  const bars = Math.floor(3 + intensity * 12);
  for (let i = 0; i < bars; i++) {
    const bw = (30 + Math.random() * 140) * settings.scale * (0.6 + intensity * 0.7);
    const bh = Math.random() < 0.7 ? 2 + Math.random() * 4 : 6 + Math.random() * 12;
    const bx = physics.x + (Math.random() - 0.5) * (boxW * (1.0 + intensity * 0.8)) - bw * 0.5;
    const by = boxTop + Math.random() * boxH;
    const pick = Math.random();
    if (pick < 0.42) {
      glitchCtx.fillStyle = `rgba(0, 245, 255, ${(0.35 + intensity * 0.55).toFixed(2)})`;
    } else if (pick < 0.82) {
      glitchCtx.fillStyle = `rgba(255, 46, 136, ${(0.35 + intensity * 0.55).toFixed(2)})`;
    } else {
      glitchCtx.fillStyle = `rgba(255, 255, 255, ${(0.45 + intensity * 0.5).toFixed(2)})`;
    }
    glitchCtx.fillRect(bx, by, bw, bh);
  }
}

function animate(now) {
  requestAnimationFrame(animate);

  const minInterval = 1000 / 30;
  if (now - lastRafTime < minInterval - 1.5) return;
  lastRafTime = now;

  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  updateClickThrough(dt);
  fsm.setHovered(isHoveringModel);

  if (isDragging) {
    fsm.setDragCursorY(cursorPx.y);
    physics.moveDrag(cursorPx.x + dragGrabOffset.x, cursorPx.y + dragGrabOffset.y, dt);
  }

  const canMusicFly = Boolean(
    vrm &&
    !settings.paused &&
    !isDragging &&
    !settingsPanel.isOpen &&
    musicMode.isPlaying &&
    fsm.state !== State.INTRO &&
    fsm.state !== State.DRAGGED &&
    fsm.state !== State.FALLING &&
    fsm.state !== State.LAND_PAIN &&
    fsm.state !== State.GLITCH_TELEPORT
  );
  const musicCtx = musicFlight.update({
    shouldFly: canMusicFly,
    physics,
    cursorX: cursorPx.x,
    cursorY: cursorPx.y,
    scale: settings.scale,
    dt,
    level: musicMode.smoothLevel
  });
  if (musicCtx.justStopped && vrm && fsm.state !== State.DRAGGED && fsm.state !== State.INTRO) {

    if (physics.y < physics.getFloorY() - 8) {
      fsm.setState(State.FALLING, { fromWindow: false, softLand: true });
    } else {
      fsm.setState(State.IDLE, { force: true });
    }
  }
  if (vrm && (!settings.paused || isDragging)) {
    if (!musicCtx.flying) {
      fsm.update(dt);
      checkHeadPat(dt);
    } else {

      fsm.idleUntouchedTimer = 0;
    }
  }
  if (vrm) {
    musicMode.update(dt);
  }

  if (vrm && animator) {

    const headBone = vrm.humanoid?.getNormalizedBoneNode('head');
    const headWorld = new THREE.Vector3();
    if (headBone) {
      headBone.getWorldPosition(headWorld);
      const screenHead = worldToScreen(headWorld);
      lastHeadScreen.x = screenHead.x;
      lastHeadScreen.y = screenHead.y;
    }

    if (musicCtx.roaming) {
      fsm.cursorTrackTimer = 0;
    }
    const trackActive = !musicCtx.roaming && fsm.isCursorTrackingEnabled();
    if (trackActive) {
      const cursorW = screenToWorld(cursorPx.x, cursorPx.y);
      lookAtTarget.position.x += (cursorW.x - lookAtTarget.position.x) * Math.min(1, dt * 10);
      lookAtTarget.position.y += (cursorW.y - lookAtTarget.position.y) * Math.min(1, dt * 10);
      lookAtTarget.position.z += (2.2 - lookAtTarget.position.z) * Math.min(1, dt * 10);
    } else {
      const fx = headWorld.x + Math.sin(animator.facingYaw) * 2.5;
      const fy = headWorld.y;
      const fz = headWorld.z + Math.cos(animator.facingYaw) * 2.5;
      lookAtTarget.position.x += (fx - lookAtTarget.position.x) * Math.min(1, dt * 6);
      lookAtTarget.position.y += (fy - lookAtTarget.position.y) * Math.min(1, dt * 6);
      lookAtTarget.position.z += (fz - lookAtTarget.position.z) * Math.min(1, dt * 6);
    }

    const lookNorm = {
      dx: (cursorPx.x - lastHeadScreen.x) / (viewW * 0.35),
      dy: (cursorPx.y - lastHeadScreen.y) / (viewH * 0.35)
    };

    const poseOut = animator.update(dt, fsm, lookNorm, hipsLocalY, musicCtx);

    let renderX = physics.x;
    let renderY = physics.y - fsm.jumpOffsetY - (musicCtx.hoverBobY || 0);
    let introScaleMult = 1;
    if (fsm.state === State.INTRO && fsm.introZoom > 0.001) {
      const z = fsm.introZoom;
      const s = fsm.introSlide;
      const centerMult = getIntroCenterScaleMult();
      const leftMult = getIntroPortraitScaleMult();
      const portraitMult = centerMult + (leftMult - centerMult) * s;
      const portraitPxH = 285 * settings.scale * portraitMult;
      const targetX = viewW * (0.50 - 0.20 * s);
      const portraitFeetY = viewH * (0.48 - 0.04 * s) + portraitPxH * 0.87;
      introScaleMult = 1 + (portraitMult - 1) * z;
      renderX = physics.x + (targetX - physics.x) * z;
      renderY = renderY + (portraitFeetY - renderY) * z;
    }

    const worldPos = screenToWorld(renderX, renderY);
    characterRoot.position.set(worldPos.x, worldPos.y, 0);

    const introCloseup = fsm.state === State.INTRO ? fsm.introZoom : 0;
    const characterWidthWorld = (82 * settings.scale * introScaleMult / viewW) * worldW;
    const characterHeightWorld = (210 * settings.scale * introScaleMult / viewH) * worldH;
    backShadow.position.set(worldPos.x - 8 * (worldW / viewW), worldPos.y + characterHeightWorld * 0.16, -1.2);
    backShadow.scale.set(characterWidthWorld, characterHeightWorld, 1);
    backShadow.material.opacity = introCloseup > 0.5 ? 0.40 : 0.30;

    characterRoot.rotation.set(
      poseOut.bodyPitchX || 0,
      poseOut.facingYaw,
      poseOut.dragTilt + (poseOut.bodyRollZ || 0) + (musicCtx.bankTilt || 0)
    );

    const squishY = 1 - fsm.landingSquish * 0.08;
    const squishXZ = 1 + fsm.landingSquish * 0.05;
    characterRoot.scale.set(
      currentWorldScale * introScaleMult * squishXZ,
      currentWorldScale * introScaleMult * squishY,
      currentWorldScale * introScaleMult * squishXZ
    );

    vrm.scene.position.y =
      modelFootOffset - poseOut.sitDropY - (poseOut.painDropY || 0) + (poseOut.walkBobY || 0);
  }

  renderer.render(scene, camera);
  renderIntroReveal();
  renderGlitchEffect();
  renderDragDropGuide();
  if (fsm.state !== State.INTRO && fsm.state !== State.GLITCH_TELEPORT) {
    canvas.style.opacity = String(settings.opacity);
  }
  updateSpeechBubble(dt);
  notifications.updatePosition(lastHeadScreen.x, lastHeadScreen.y, settings.scale, viewW, viewH);
  drawDebugOverlay();
}

handleResize();
(async () => {
  try {
    const init = await bridge.getInitData?.();
    if (init?.settings) store.applyRemote(init.settings);
  } catch (_err) {}
  syncSettingsEffects(store.value);
  alerts.start();
  loadVRM('./assets/monika.vrm', !store.value.onboardingDone);
  requestAnimationFrame(animate);
})();
