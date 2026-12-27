import { SIT_GESTURES } from './sit/gestures.js';
import { SIT_EXPRESSIONS } from './sit/expressions.js';
import { createShuffleBag } from './utils/shuffle-bag.js';

export const State = Object.freeze({
  INTRO: 'INTRO',
  IDLE: 'IDLE',
  WALK: 'WALK',
  SIT_WINDOW: 'SIT_WINDOW',
  SIT_TASKBAR: 'SIT_TASKBAR',
  JUMP_TO_WINDOW: 'JUMP_TO_WINDOW',
  GLITCH_TELEPORT: 'GLITCH_TELEPORT',
  DRAGGED: 'DRAGGED',
  FALLING: 'FALLING',
  LAND_PAIN: 'LAND_PAIN',
  INTERACT: 'INTERACT'
});

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export class CompanionFSM {
  constructor(physics, callbacks = {}) {
    this.physics = physics;
    this.callbacks = callbacks;

    this.state = State.FALLING;
    this.stateTime = 0;
    this.nextDecisionTimer = randRange(5, 10);

    this.walkTargetX = physics.x;
    this.walkDir = 0;
    this.interactType = 'wave';
    this.interactDuration = 1.6;
    this.returnToSit = false;
    this.jumpOffsetY = 0;
    this.landingSquish = 0;
    this.headPatCooldown = 0;
    this.interactCooldown = 0;
    this.isHovered = false;
    this.cursorTrackTimer = 0;
    this.lastShakeTrigger = 0;
    this.sitDuration = 0;

    this.glitchPhase = 'none';
    this.glitchDuration = 0.52;
    this.glitchIntensity = 0;
    this.glitchOpacity = 1;
    this.glitchWasSitting = false;
    this.glitchTargetMode = 'stand';
    this.glitchPendingTarget = null;
    this.glitchSnapSit = false;

    this.fallStartY = physics.y;
    this.fallFromWindow = false;
    this.fallSoftLand = false;
    this.painDuration = 1.65;

    this.sitGestureTimer = randRange(10, 20);
    this.sitExprTimer = randRange(10, 20);
    this.activeSitGesture = null;
    this.sitGestureElapsed = 0;

    this.sitGestureBag = createShuffleBag(SIT_GESTURES.length);
    this.sitExprBag = createShuffleBag(SIT_EXPRESSIONS.length);

    this.bodyClickCount = 0;
    this.bodyClickDecayTimer = 0;

    this.popupTeleportTimer = 3.0;

    this.manualPlaceHwnd = null;
    this.dragDropTarget = null;
    this.dragCursorY = null;

    this.introReveal = 0;
    this.introSlide = 0;
    this.introZoom = 1;
    this.introExiting = false;
    this.introExitTime = 0;

    this.idleUntouchedTimer = 0;

    this.config = {
      autoTeleport: true,
      teleportDelay: 3.0,
      hoverTrackEnabled: true,
      hoverTrackTimeout: 5.0,
      taskbarSitEnabled: true,
      cameraSelfieEnabled: true,
      painReactionsEnabled: true,
      mood: 'normal'
    };
  }

  applyConfig(patch = {}) {
    Object.assign(this.config, patch);
    if (!this.config.hoverTrackEnabled) {
      this.cursorTrackTimer = 0;
    }
    if (!this.config.taskbarSitEnabled && this.state === State.SIT_TASKBAR) {
      this.setState(State.IDLE);
    }
  }

  setState(next, meta = {}) {
    if (this.state === next && !meta.force) return;
    const prev = this.state;
    this.state = next;
    this.stateTime = 0;

    if (prev === State.GLITCH_TELEPORT && next !== State.GLITCH_TELEPORT) {
      this.glitchPhase = 'none';
      this.glitchIntensity = 0;
      this.glitchOpacity = 1;
      this.glitchSnapSit = false;
      this.glitchPendingTarget = null;
    }

    if ((prev === State.SIT_WINDOW || prev === State.SIT_TASKBAR) &&
        next !== State.SIT_WINDOW && next !== State.SIT_TASKBAR) {
      this.activeSitGesture = null;
      this.sitGestureElapsed = 0;
      if (next !== State.INTERACT) {
        this.manualPlaceHwnd = null;
      }
    }

    if (prev === State.DRAGGED && next !== State.DRAGGED) {
      this.dragDropTarget = null;
    }

    if (prev === State.INTRO && next !== State.INTRO) {
      this.introReveal = 1;
      this.introSlide = 1;
      this.introZoom = 0;
      this.introExiting = false;
    }

    if (next === State.INTRO) {
      this.walkDir = 0;
      this.physics.vx = 0;
      this.physics.vy = 0;
      this.physics.onGround = true;
      this.physics.groundType = 'floor';
      this.physics.groundWindow = null;
      this.introReveal = 0;
      this.introSlide = 0;
      this.introZoom = 1;
      this.introExiting = false;
      this.introExitTime = 0;
      this.idleUntouchedTimer = 0;
    } else if (next === State.IDLE) {
      this.walkDir = 0;
      this.physics.vx = 0;
      this.nextDecisionTimer = randRange(4.5, 11.5);
    } else if (next === State.WALK) {
      this.walkTargetX = meta.targetX ?? this.pickWalkTarget();
      this.walkDir = Math.sign(this.walkTargetX - this.physics.x);
    } else if (next === State.SIT_WINDOW || next === State.SIT_TASKBAR) {
      this.walkDir = 0;
      this.physics.vx = 0;
      if (next === State.SIT_TASKBAR) {
        this.physics.onGround = true;
        this.physics.groundType = 'floor';
        this.physics.groundWindow = null;
        this.physics.y = this.physics.getFloorY();
      }
      this.sitDuration = randRange(12, 26);
      this.sitGestureTimer = randRange(2.5, 4.5);
      this.sitExprTimer = randRange(3.5, 6.0);
      this.activeSitGesture = null;
      this.sitGestureElapsed = 0;
    } else if (next === State.JUMP_TO_WINDOW) {
      this.walkDir = Math.sign(meta.targetX - this.physics.x);
      this.physics.startArcTo(meta.targetX, meta.targetY, meta.hwnd || null);
    } else if (next === State.GLITCH_TELEPORT) {
      this.walkDir = 0;
      this.physics.vx = 0;
      this.physics.cancelArc();
      this.glitchPhase = 'out';
      this.glitchDuration = 0.52;
      this.glitchIntensity = 0.15;
      this.glitchOpacity = 1;
      this.glitchWasSitting = (
        prev === State.SIT_WINDOW ||
        prev === State.SIT_TASKBAR ||
        (prev === State.INTERACT && this.returnToSit)
      );
      this.glitchPendingTarget = meta.target || null;
      this.glitchSnapSit = false;
      this.callbacks.onExpression?.('surprised', 0.65, 0.45);
    } else if (next === State.DRAGGED) {
      this.walkDir = 0;
      this.physics.beginDrag();
      this.callbacks.onExpression?.('surprised', 0.85, 0);
    } else if (next === State.FALLING) {
      this.walkDir = 0;
      this.physics.cancelArc();
      this.fallStartY = this.physics.y;
      this.fallFromWindow = Boolean(
        meta.fromWindow ||
        prev === State.SIT_WINDOW ||
        prev === State.GLITCH_TELEPORT
      );
      this.fallSoftLand = Boolean(meta.softLand);
      if (meta.fromDrag) {
        this.physics.endDrag();
      } else {
        this.physics.releaseGround(meta.ignoreHwnd || null);
      }
      this.callbacks.onExpression?.('surprised', 0.85, 0);
    } else if (next === State.LAND_PAIN) {
      this.walkDir = 0;
      this.physics.vx = 0;
      this.physics.vy = 0;
      this.painDuration = 2.0;
      this.landingSquish = 1.0;
      this.callbacks.onExpression?.('pain', 1.0, 1.8);
    } else if (next === State.INTERACT) {
      this.interactType = meta.type || 'wave';
      this.returnToSit = meta.returnToSit ?? (prev === State.SIT_WINDOW);
      this.walkDir = 0;
      this.physics.vx = 0;
      if (this.interactType === 'wave') {
        this.interactDuration = 2.0;
        this.callbacks.onExpression?.('happy', 0.9, 2.0);
        this.callbacks.onFx?.('~');
      } else if (this.interactType === 'jump') {
        this.interactDuration = 0.85;
        this.callbacks.onExpression?.('happy', 1.0, 1.3);
        this.callbacks.onFx?.('!');
      } else if (this.interactType === 'headpat') {
        this.interactDuration = 1.8;
        this.callbacks.onExpression?.('relaxed', 0.95, 1.9);
        this.callbacks.onFx?.('♥');
      } else if (this.interactType === 'angry') {
        this.interactDuration = 1.5;
        this.callbacks.onExpression?.('angry', 0.9, 1.5);
        this.callbacks.onFx?.('#');
      }
    }

    this.callbacks.onStateChange?.(next, prev);
  }

  pickWalkTarget() {
    const minX = this.physics.getMinX();
    const maxX = this.physics.getMaxX();
    const span = maxX - minX;

    for (let i = 0; i < 6; i++) {
      const candidate = minX + Math.random() * span;
      if (Math.abs(candidate - this.physics.x) > Math.min(180, span * 0.25)) {
        return candidate;
      }
    }
    return this.physics.x > (minX + maxX) / 2 ? minX + 100 : maxX - 100;
  }

  pickWindowCandidate(excludeHwnd = null) {
    let candidates = this.physics.getSitCandidates();
    if (excludeHwnd) {
      candidates = candidates.filter((c) => c.hwnd !== excludeHwnd);
    }
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => a.area - b.area);
    const chosen = candidates[0];
    const targetX = chosen.left + (chosen.right - chosen.left) * randRange(0.25, 0.75);
    return { hwnd: chosen.hwnd, targetX, targetY: chosen.top, mode: 'sit', area: chosen.area };
  }

  pickGlitchDestination(excludeHwnd = null) {

    const winPick = this.pickWindowCandidate(excludeHwnd);
    if (winPick) return winPick;

    const minX = this.physics.getMinX();
    const maxX = this.physics.getMaxX();
    let targetX = minX + Math.random() * (maxX - minX);
    for (let i = 0; i < 6; i++) {
      const c = minX + Math.random() * (maxX - minX);
      if (Math.abs(c - this.physics.x) > 160) {
        targetX = c;
        break;
      }
    }
    return { hwnd: null, targetX, targetY: this.physics.getFloorY(), mode: 'stand' };
  }

  isGlitchInvisible() {
    return this.state === State.GLITCH_TELEPORT && this.glitchOpacity < 0.25;
  }

  triggerGlitchTeleport() {
    if (this.state === State.DRAGGED || this.state === State.GLITCH_TELEPORT || this.state === State.LAND_PAIN) return;
    const excludeHwnd = this.physics.groundType === 'window' ? this.physics.groundWindow?.hwnd : null;
    const target = this.pickWindowCandidate(excludeHwnd);
    if (!target) {

      this.callbacks.onFx?.('?');
      this.callbacks.onExpression?.('sad', 0.45, 0.9);
      return;
    }
    this.setState(State.GLITCH_TELEPORT, { target, force: true });
  }

  completeIntro() {
    if (this.state !== State.INTRO || this.introExiting) return;
    this.introExiting = true;
    this.introExitTime = 0;
    this.callbacks.onExpression?.('happy', 0.85, 1.8);
  }

  setDragCursorY(y) {
    this.dragCursorY = Number.isFinite(y) ? y : null;
  }

  startDrag() {
    this.idleUntouchedTimer = 0;
    this.manualPlaceHwnd = null;
    this.dragDropTarget = null;
    this.setState(State.DRAGGED);
  }

  endDrag() {
    if (this.state !== State.DRAGGED) return;
    const drop = this.physics.findDropWindow(this.physics.x, this.physics.y, this.dragCursorY);
    this.dragDropTarget = null;
    this.dragCursorY = null;
    if (drop && this.physics.snapToWindow(drop)) {
      this.manualPlaceHwnd = drop.hwnd;
      this.landingSquish = 0.72;
      this.setState(State.SIT_WINDOW, { force: true });
      this.callbacks.onExpression?.('happy', 0.85, 1.3);
      this.callbacks.onFx?.('~');
      this.callbacks.onSitMessage?.();
      return;
    }
    this.setState(State.FALLING, { fromDrag: true });
  }

  setHovered(hovered) {
    const next = Boolean(hovered);
    if (next) {
      this.idleUntouchedTimer = 0;
      if (this.config.hoverTrackEnabled) {
        this.cursorTrackTimer = this.config.hoverTrackTimeout;
      }

      if (this.state === State.WALK) {
        this.physics.vx = 0;
        this.setState(State.IDLE);
      }
    }
    this.isHovered = next;
  }

  isAttentionLocked() {
    return this.isHovered || this.cursorTrackTimer > 0;
  }

  triggerClick() {
    if (this.state === State.DRAGGED || this.state === State.FALLING || this.state === State.JUMP_TO_WINDOW || this.state === State.INTRO) return;
    if (this.interactCooldown > 0) return;
    this.interactCooldown = 0.35;
    this.idleUntouchedTimer = 0;

    this.bodyClickCount += 1;
    this.bodyClickDecayTimer = 6.0;

    if (this.bodyClickCount >= 3) {
      this.bodyClickCount = 0;
      if (this.state === State.SIT_WINDOW || this.state === State.SIT_TASKBAR || this.physics.groundType === 'window') {
        this.callbacks.onExpression?.('angry', 0.9, 1.8);
        this.callbacks.onKungFuMessage?.();
      } else {
        this.setState(State.INTERACT, { type: 'angry', returnToSit: false, force: true });
        this.callbacks.onKungFuMessage?.();
      }
      return;
    }

    this.setState(State.INTERACT, {
      type: 'wave',
      returnToSit: this.state === State.SIT_WINDOW || this.state === State.SIT_TASKBAR,
      force: true
    });
  }

  isCursorTrackingEnabled() {
    return (
      this.config.hoverTrackEnabled &&
      (this.isHovered || this.cursorTrackTimer > 0) &&
      this.state !== State.FALLING &&
      this.state !== State.LAND_PAIN &&
      this.state !== State.INTRO &&
      !this.isGlitchInvisible()
    );
  }

  triggerDoubleClick() {
    if (this.state === State.DRAGGED || this.state === State.FALLING || this.state === State.JUMP_TO_WINDOW || this.state === State.INTRO) return;
    this.interactCooldown = 0.35;
    this.idleUntouchedTimer = 0;
    if (this.state === State.SIT_WINDOW) {

      this.setState(State.INTERACT, { type: 'jump', returnToSit: true, force: true });
    } else {
      this.setState(State.INTERACT, { type: 'jump', returnToSit: false, force: true });
    }
  }

  triggerHeadPat() {
    if (this.state === State.DRAGGED || this.state === State.FALLING || this.state === State.JUMP_TO_WINDOW || this.state === State.INTRO) return;
    if (this.headPatCooldown > 0) return;
    this.headPatCooldown = 2.6;
    this.idleUntouchedTimer = 0;
    this.setState(State.INTERACT, { type: 'headpat', force: true });
  }

  triggerDropFromTop() {
    this.physics.x = this.physics.viewWidth * 0.5;
    this.physics.y = Math.max(120, this.physics.workArea.y + 120);
    this.physics.vx = 0;
    this.physics.vy = 0;
    this.setState(State.FALLING, { force: true });
  }

  update(dt) {
    this.stateTime += dt;
    if (this.headPatCooldown > 0) this.headPatCooldown = Math.max(0, this.headPatCooldown - dt);
    if (this.interactCooldown > 0) this.interactCooldown = Math.max(0, this.interactCooldown - dt);
    if (this.bodyClickDecayTimer > 0) {
      this.bodyClickDecayTimer = Math.max(0, this.bodyClickDecayTimer - dt);
      if (this.bodyClickDecayTimer === 0) this.bodyClickCount = 0;
    }
    if (!this.isHovered && this.cursorTrackTimer > 0) {
      this.cursorTrackTimer = Math.max(0, this.cursorTrackTimer - dt);
    }
    if (this.landingSquish > 0) this.landingSquish = Math.max(0, this.landingSquish - dt * 4.5);
    this.jumpOffsetY = 0;

    const onTaskbarActive =
      this.state === State.IDLE ||
      this.state === State.WALK;
    const camActive = this.config.cameraSelfieEnabled && this.physics.isCameraOpen();
    if (!this.config.taskbarSitEnabled || camActive) {
      this.idleUntouchedTimer = 0;
    } else if (onTaskbarActive && !this.isAttentionLocked()) {
      this.idleUntouchedTimer += dt;
      if (this.idleUntouchedTimer >= 60.0) {
        this.idleUntouchedTimer = 0;
        this.setState(State.SIT_TASKBAR, { force: true });
        return;
      }
    }

    const teleportDelay = Math.max(1.0, this.config.teleportDelay || 3.0);
    const isLockedOnUserTab =
      this.state === State.SIT_WINDOW &&
      this.manualPlaceHwnd &&
      this.physics.groundWindow?.hwnd === this.manualPlaceHwnd;
    const canPopupTeleport =
      this.config.autoTeleport &&
      !isLockedOnUserTab &&
      !this.isAttentionLocked() &&
      !camActive &&
      (
        this.state === State.IDLE ||
        this.state === State.WALK ||
        this.state === State.SIT_WINDOW ||
        this.state === State.SIT_TASKBAR
      );
    if (canPopupTeleport) {
      const smallest = this.pickWindowCandidate(null);
      if (smallest) {
        let shouldJump = false;
        if (this.state !== State.SIT_WINDOW) {
          shouldJump = true;
        } else {
          const curWin = this.physics.groundWindow;
          const curArea = curWin ? (curWin.right - curWin.left) * (curWin.bottom - curWin.top) : Infinity;
          if (smallest.hwnd !== curWin?.hwnd && smallest.area < curArea * 0.95) {
            shouldJump = true;
          }
        }
        if (shouldJump) {
          this.popupTeleportTimer -= dt;
          if (this.popupTeleportTimer <= 0) {
            this.popupTeleportTimer = teleportDelay;
            this.setState(State.GLITCH_TELEPORT, { target: smallest });
            return;
          }
        } else {
          this.popupTeleportTimer = teleportDelay;
        }
      } else {
        this.popupTeleportTimer = teleportDelay;
      }
    } else if (this.state !== State.GLITCH_TELEPORT) {
      this.popupTeleportTimer = teleportDelay;
    }

    switch (this.state) {
      case State.INTRO: {

        this.physics.y = this.physics.getFloorY();
        this.introReveal = Math.min(1, this.stateTime / 1.3);

        if (this.stateTime <= 1.3) {
          this.introSlide = 0;
        } else {
          const st = Math.min(1, (this.stateTime - 1.3) / 1.3);
          this.introSlide = st < 0.5 ? 4 * st * st * st : 1 - Math.pow(-2 * st + 2, 3) / 2;
        }

        if (!this.introExiting) {
          this.introZoom = 1;
        } else {
          this.introSlide = 1;
          this.introExitTime += dt;
          const zt = Math.min(1, this.introExitTime / 1.45);
          const ease = zt < 0.5 ? 4 * zt * zt * zt : 1 - Math.pow(-2 * zt + 2, 3) / 2;
          this.introZoom = 1 - ease;
          if (zt >= 1) {
            this.introReveal = 1;
            this.introZoom = 0;
            this.introExiting = false;
            this.setState(State.IDLE);
          }
        }
        break;
      }

      case State.IDLE: {

        this.physics.y = this.physics.getFloorY();

        if (this.isAttentionLocked()) break;
        this.nextDecisionTimer -= dt;
        if (this.nextDecisionTimer <= 0) {
          const candidates = this.physics.getSitCandidates();
          const roll = Math.random();

          if (candidates.length > 0 && roll < 0.35) {
            const winPick = this.pickWindowCandidate();
            if (winPick) {
              this.setState(State.GLITCH_TELEPORT, { target: winPick });
              break;
            }
          }
          this.setState(State.WALK);
        }
        break;
      }

      case State.WALK: {
        if (this.isAttentionLocked()) {
          this.physics.vx = 0;
          this.setState(State.IDLE);
          break;
        }
        const res = this.physics.stepWalkToward(this.walkTargetX, dt);
        if (res.lostGround) {
          this.setState(State.FALLING);
        } else if (res.arrived) {
          this.setState(State.IDLE);
        }
        break;
      }

      case State.SIT_WINDOW:
      case State.SIT_TASKBAR: {
        if (this.state === State.SIT_WINDOW) {
          const isManual = Boolean(this.manualPlaceHwnd && this.physics.groundWindow?.hwnd === this.manualPlaceHwnd);
          if (!this.physics.trackSeatedWindow(isManual)) {
            this.manualPlaceHwnd = null;
            this.setState(State.FALLING);
            break;
          }
        } else {
          this.physics.y = this.physics.getFloorY();
        }

        if (this.activeSitGesture) {
          this.sitGestureElapsed += dt;
          if (this.sitGestureElapsed >= this.activeSitGesture.duration) {
            this.activeSitGesture = null;
            this.sitGestureElapsed = 0;
          }
        }
        if (this.isAttentionLocked()) break;

        if (!this.activeSitGesture) {
          this.sitGestureTimer -= dt;
          if (this.sitGestureTimer <= 0 && SIT_GESTURES.length > 0) {
            const idx = this.sitGestureBag.next();
            this.activeSitGesture = SIT_GESTURES[idx];
            this.sitGestureElapsed = 0;
            this.sitGestureTimer = randRange(5.5, 10.0);

            if (this.sitExprTimer < 2.2) {
              this.sitExprTimer = randRange(2.5, 4.5);
            }
            this.callbacks.onSitMessage?.();
          }
        }

        this.sitExprTimer -= dt;
        if (this.sitExprTimer <= 0 && SIT_EXPRESSIONS.length > 0) {
          const idx = this.sitExprBag.next();
          const expr = SIT_EXPRESSIONS[idx];
          this.callbacks.onExpression?.(expr.values, 1.0, expr.duration);
          this.sitExprTimer = randRange(6.5, 12.0);

          if (!this.activeSitGesture && this.sitGestureTimer < 2.2) {
            this.sitGestureTimer = randRange(2.5, 4.5);
          }
          this.callbacks.onSitMessage?.();
        }

        this.sitDuration -= dt;
        if (this.sitDuration <= 0) {
          const isManual = Boolean(this.manualPlaceHwnd && this.physics.groundWindow?.hwnd === this.manualPlaceHwnd);
          const curHwnd = this.physics.groundWindow?.hwnd || null;
          const nextWin = !isManual ? this.pickWindowCandidate(curHwnd) : null;
          if (nextWin && Math.random() < 0.45) {

            this.setState(State.GLITCH_TELEPORT, { target: nextWin });
          } else {

            this.sitDuration = randRange(12, 24);
          }
        }
        break;
      }

      case State.GLITCH_TELEPORT: {
        const p = Math.min(1, this.stateTime / this.glitchDuration);
        if (this.glitchPhase === 'out') {
          this.glitchIntensity = Math.min(1, 0.2 + p * 0.9);

          const flicker = p < 0.78 ? (Math.random() < p * 0.45 ? 0.15 : 1 - p * 0.4) : 0;
          this.glitchOpacity = Math.max(0, Math.min(1, flicker));

          if (p >= 1) {

            const excludeHwnd = this.physics.groundType === 'window' ? this.physics.groundWindow?.hwnd : null;
            const fresh = this.glitchPendingTarget;
            let dest = null;

            if (fresh && fresh.mode === 'sit' && fresh.hwnd) {
              const found = this.physics.findWindowByHwnd(fresh.hwnd);
              if (found && this.physics.isWindowSitEligible(found.win, found.index)) {
                dest = {
                  hwnd: found.win.hwnd,
                  targetX: Math.max(found.win.left + 40, Math.min(found.win.right - 40, fresh.targetX)),
                  targetY: found.win.top,
                  mode: 'sit'
                };
              }
            }
            if (!dest) {
              dest = this.pickWindowCandidate(excludeHwnd);
            }

            if (dest && dest.mode === 'sit' && dest.hwnd) {
              const found = this.physics.findWindowByHwnd(dest.hwnd);
              if (found) {
                this.physics.x = dest.targetX;
                this.physics.y = found.win.top;
                this.physics.vx = 0;
                this.physics.vy = 0;
                this.physics.onGround = true;
                this.physics.groundType = 'window';
                this.physics.groundWindow = { ...found.win };
                this.glitchTargetMode = 'sit';
              } else {

                this.glitchPhase = 'none';
                this.glitchIntensity = 0;
                this.glitchOpacity = 1;
                this.setState(State.FALLING, { fromWindow: true });
                break;
              }
            } else {

              this.glitchPhase = 'none';
              this.glitchIntensity = 0;
              this.glitchOpacity = 1;
              if (this.physics.y < this.physics.getFloorY() - 10) {
                this.setState(State.FALLING, { fromWindow: true });
              } else {
                this.setState(State.IDLE);
              }
              break;
            }

            this.glitchPhase = 'in';
            this.stateTime = 0;
            this.glitchOpacity = 0;
            this.glitchIntensity = 1;
            this.glitchSnapSit = true;
            this.callbacks.onExpression?.('happy', 0.65, 0.9);
          }
        } else {

          if (this.glitchTargetMode === 'sit' && !this.physics.trackSeatedWindow()) {
            this.setState(State.FALLING);
            break;
          }
          this.glitchIntensity = Math.max(0, (1 - p) * 1.05);
          const flicker = p < 0.2 ? 0 : (Math.random() < (1 - p) * 0.45 ? 0.25 : 0.4 + p * 0.6);
          this.glitchOpacity = p >= 0.92 ? 1 : Math.max(0, Math.min(1, flicker));

          if (p >= 1) {
            this.glitchPhase = 'none';
            this.glitchIntensity = 0;
            this.glitchOpacity = 1;
            this.glitchSnapSit = false;
            this.glitchPendingTarget = null;
            if (this.glitchTargetMode === 'sit' && this.physics.groundType === 'window') {
              this.setState(State.SIT_WINDOW);
            } else {
              this.setState(State.IDLE);
            }
          }
        }
        break;
      }

      case State.JUMP_TO_WINDOW: {
        const res = this.physics.stepJumpArc(dt);
        if (res.done) {
          if (res.landed && res.surface === 'window') {
            this.landingSquish = 0.65;
            this.setState(State.SIT_WINDOW);
          } else if (res.landed) {
            this.landingSquish = 0.7;
            this.setState(State.IDLE);
          } else {
            this.setState(State.FALLING);
          }
        }
        break;
      }

      case State.DRAGGED: {
        this.dragDropTarget = this.physics.findDropWindow(this.physics.x, this.physics.y, this.dragCursorY);
        if (this.physics.dragShakeEnergy > 3.2 && this.stateTime - this.lastShakeTrigger > 1.8) {
          this.lastShakeTrigger = this.stateTime;
          this.callbacks.onExpression?.('angry', 0.9, 1.4);
          this.callbacks.onFx?.('!');
        }
        break;
      }

      case State.FALLING: {
        const res = this.physics.stepFalling(dt);
        if (res.landed) {
          const dropDist = this.physics.y - this.fallStartY;
          if (res.surface === 'window') {
            this.landingSquish = Math.min(1, (res.impactSpeed || 300) / 850);
            this.setState(State.SIT_WINDOW);
          } else if (!this.fallSoftLand && this.config.painReactionsEnabled && (this.fallFromWindow || dropDist >= 110 || (res.impactSpeed || 0) >= 620)) {

            this.setState(State.LAND_PAIN);
          } else {
            this.fallSoftLand = false;
            this.landingSquish = Math.min(1, (res.impactSpeed || 300) / 850);
            this.setState(State.IDLE);
          }
        }
        break;
      }

      case State.LAND_PAIN: {
        this.physics.y = this.physics.getFloorY();
        if (this.stateTime >= this.painDuration) {
          this.setState(State.IDLE);
        }
        break;
      }

      case State.INTERACT: {
        if (this.returnToSit) {
          const isManual = Boolean(this.manualPlaceHwnd && this.physics.groundWindow?.hwnd === this.manualPlaceHwnd);
          if (!this.physics.trackSeatedWindow(isManual)) {
            this.manualPlaceHwnd = null;
            this.setState(State.FALLING);
            break;
          }
        } else {
          this.physics.y = this.physics.getFloorY();
        }

        if (this.interactType === 'jump') {
          const t = Math.min(1, this.stateTime / this.interactDuration);
          this.jumpOffsetY = Math.sin(t * Math.PI) * 58;
        }

        if (this.stateTime >= this.interactDuration) {
          this.jumpOffsetY = 0;
          if (this.returnToSit && this.physics.groundType === 'window') {
            this.setState(State.SIT_WINDOW);
          } else {
            this.setState(State.IDLE);
          }
        }
        break;
      }
    }
  }
}
