export const GRAVITY = 1850;
export const MAX_FALL_SPEED = 1400;
export const WALK_SPEED = 96;

export class PhysicsWorld {
  constructor() {
    this.viewWidth = window.innerWidth || 1920;
    this.viewHeight = window.innerHeight || 1080;
    this.workArea = {
      x: 0,
      y: 0,
      width: this.viewWidth,
      height: this.viewHeight - 48
    };
    this.windows = [];
    this.windowSittingEnabled = true;

    this.x = this.viewWidth * 0.5;
    this.y = this.getFloorY() - 120;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.groundType = 'none';
    this.groundWindow = null;
    this.ignoredHwnd = null;
    this.ignoreTimer = 0;

    this.arcActive = false;
    this.arcElapsed = 0;
    this.arcDuration = 0.7;
    this.arcStartX = 0;
    this.arcStartY = 0;
    this.arcTargetX = 0;
    this.arcTargetY = 0;
    this.arcHeight = 90;
    this.arcTargetHwnd = null;

    this.dragVelSamples = [];
    this.dragShakeEnergy = 0;
    this.marginX = 48;
  }

  getFloorY() {
    return this.workArea.y + this.workArea.height;
  }

  getMinX() {
    return this.workArea.x + this.marginX;
  }

  getMaxX() {
    return this.workArea.x + this.workArea.width - this.marginX;
  }

  clampX(x) {
    return Math.max(this.getMinX(), Math.min(this.getMaxX(), x));
  }

  updateViewport(width, height) {
    this.viewWidth = Math.max(320, width);
    this.viewHeight = Math.max(240, height);
    if (this.workArea.height <= 0 || this.workArea.width <= 0) {
      this.workArea = { x: 0, y: 0, width: this.viewWidth, height: this.viewHeight - 48 };
    }
    this.x = this.clampX(this.x);
    if (this.y > this.getFloorY()) {
      this.y = this.getFloorY();
    }
  }

  updateWindowsData(data) {
    if (data.workArea) {
      this.workArea = data.workArea;
    }
    if (Array.isArray(data.windows)) {

      this.windows = data.windows.slice().sort((a, b) => a.z - b.z);
    }
    this.x = this.clampX(this.x);
  }

  setWindowSittingEnabled(enabled) {
    this.windowSittingEnabled = Boolean(enabled);
    if (!enabled && this.groundType === 'window') {
      this.releaseGround();
    }
  }

  isPointOccluded(x, y, windowIndex) {

    for (let i = 0; i < windowIndex; i++) {
      const w = this.windows[i];
      if (x >= w.left - 4 && x <= w.right + 4 && y >= w.top - 2 && y <= w.bottom) {
        return true;
      }
    }
    return false;
  }

  isWindowSitEligible(w, index, forManual = false) {
    if (!this.windowSittingEnabled) return false;
    if (!forManual && w.hwnd === this.ignoredHwnd) return false;
    const width = w.right - w.left;
    const minW = forManual ? 120 : 170;
    if (width < minW) return false;

    const minTop = this.workArea.y + (forManual ? 65 : 110);
    const maxTop = this.getFloorY() - (forManual ? 35 : 55);
    if (w.top < minTop || w.top > maxTop) return false;
    if (index < 0) return false;
    return true;
  }

  findDropWindow(x, y, cursorY = null) {
    if (!this.windowSittingEnabled) return null;
    const snapAbove = 95;
    const snapBelow = 68;
    const sidePad = 12;
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.windows.length; i++) {
      const w = this.windows[i];
      if (!this.isWindowSitEligible(w, i, true)) continue;
      if (x < w.left - sidePad || x > w.right + sidePad) continue;

      const feetMatch = y >= w.top - snapAbove && y <= w.top + snapBelow;
      const cursorMatch =
        cursorY !== null && cursorY >= w.top - 48 && cursorY <= w.top + 52;
      if (!feetMatch && !cursorMatch) continue;

      const seatPad = Math.min(32, (w.right - w.left) * 0.25);
      const seatX = Math.max(w.left + seatPad, Math.min(w.right - seatPad, x));
      if (this.isPointOccluded(seatX, w.top + 3, i)) continue;

      const dist = feetMatch
        ? Math.abs(y - w.top)
        : Math.abs(cursorY - w.top) + 40;
      if (dist < bestDist) {
        bestDist = dist;
        best = {
          win: w,
          hwnd: w.hwnd,
          left: w.left,
          right: w.right,
          top: w.top,
          bottom: w.bottom,
          seatX,
          title: w.title
        };
      }
    }
    return best;
  }

  snapToWindow(drop) {
    if (!drop || !drop.win) return false;
    this.cancelArc();
    this.x = drop.seatX;
    this.y = drop.win.top;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.groundType = 'window';
    this.groundWindow = { ...drop.win };
    this.ignoredHwnd = null;
    this.ignoreTimer = 0;
    return true;
  }

  findWindowByHwnd(hwnd) {
    if (!hwnd) return null;
    for (let i = 0; i < this.windows.length; i++) {
      if (this.windows[i].hwnd === hwnd) {
        return { win: this.windows[i], index: i };
      }
    }
    return null;
  }

  isCameraOpen() {
    const camPattern = /\bcamera\b|\bwebcam\b|\bobs studio\b/i;
    for (let i = 0; i < this.windows.length; i++) {
      const title = this.windows[i].title || '';
      if (camPattern.test(title)) return true;
    }
    return false;
  }

  getSitCandidates() {
    if (!this.windowSittingEnabled) return [];
    const results = [];
    const pad = 42;
    for (let i = 0; i < this.windows.length; i++) {
      const w = this.windows[i];
      if (!this.isWindowSitEligible(w, i)) continue;

      const left = Math.max(this.getMinX(), w.left + pad);
      const right = Math.min(this.getMaxX(), w.right - pad);
      if (right - left < 60) continue;

      const visibleXs = [];
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const px = left + (right - left) * (s / steps);
        if (!this.isPointOccluded(px, w.top + 3, i)) {
          visibleXs.push(px);
        }
      }
      if (visibleXs.length >= 2) {
        const wWidth = w.right - w.left;
        const wHeight = w.bottom - w.top;
        results.push({
          hwnd: w.hwnd,
          top: w.top,
          left: visibleXs[0],
          right: visibleXs[visibleXs.length - 1],
          width: wWidth,
          height: wHeight,
          area: wWidth * wHeight,
          active: w.active,
          title: w.title
        });
      }
    }
    return results;
  }

  findLandingWindow(prevY, nextY, x) {
    if (!this.windowSittingEnabled) return null;
    const pad = 34;
    for (let i = 0; i < this.windows.length; i++) {
      const w = this.windows[i];
      if (!this.isWindowSitEligible(w, i)) continue;
      if (x < w.left + pad || x > w.right - pad) continue;
      if (this.isPointOccluded(x, w.top + 3, i)) continue;

      if (prevY <= w.top + 15 && nextY >= w.top - 4) {
        return w;
      }
    }
    return null;
  }

  releaseGround(ignoreHwnd = null) {
    this.onGround = false;
    this.groundType = 'none';
    this.groundWindow = null;
    if (ignoreHwnd) {
      this.ignoredHwnd = ignoreHwnd;
      this.ignoreTimer = 0.7;
    }
  }

  startArcTo(targetX, targetY, targetHwnd = null) {
    this.arcActive = true;
    this.arcElapsed = 0;
    this.arcStartX = this.x;
    this.arcStartY = this.y;
    this.arcTargetX = this.clampX(targetX);
    this.arcTargetY = targetY;
    this.arcTargetHwnd = targetHwnd;

    const dx = Math.abs(this.arcTargetX - this.arcStartX);
    const dy = this.arcStartY - this.arcTargetY;
    this.arcDuration = Math.max(0.45, Math.min(0.95, 0.42 + dx / 650 + Math.max(0, dy) / 700));
    this.arcHeight = Math.max(75, Math.min(200, Math.max(0, dy) * 0.4 + 85));
    this.releaseGround(null);
  }

  cancelArc() {
    this.arcActive = false;
    this.arcTargetHwnd = null;
  }

  beginDrag() {
    this.cancelArc();
    this.releaseGround();
    this.vx = 0;
    this.vy = 0;
    this.dragVelSamples = [];
    this.dragShakeEnergy = 0;
  }

  moveDrag(targetX, targetY, dt) {
    const safeDt = Math.max(0.008, dt);
    const clampedX = Math.max(24, Math.min(this.viewWidth - 24, targetX));
    const clampedY = Math.max(95, Math.min(this.getFloorY() + 10, targetY));

    const instVx = (clampedX - this.x) / safeDt;
    const instVy = (clampedY - this.y) / safeDt;

    if (this.dragVelSamples.length > 0) {
      const prev = this.dragVelSamples[this.dragVelSamples.length - 1];
      if (Math.sign(prev.vx) !== Math.sign(instVx) && Math.abs(instVx) > 650) {
        this.dragShakeEnergy += 1;
      }
    }
    this.dragShakeEnergy = Math.max(0, this.dragShakeEnergy - safeDt * 1.4);

    this.dragVelSamples.push({ vx: instVx, vy: instVy });
    if (this.dragVelSamples.length > 5) this.dragVelSamples.shift();

    this.vx = instVx;
    this.vy = instVy;
    this.x = clampedX;
    this.y = clampedY;
  }

  endDrag() {
    if (this.dragVelSamples.length > 0) {
      let sumX = 0;
      let sumY = 0;
      for (const s of this.dragVelSamples) {
        sumX += s.vx;
        sumY += s.vy;
      }
      const n = this.dragVelSamples.length;
      this.vx = Math.max(-680, Math.min(680, (sumX / n) * 0.45));
      this.vy = Math.max(-420, Math.min(450, (sumY / n) * 0.35));
    } else {
      this.vx = 0;
      this.vy = 0;
    }
    this.dragVelSamples = [];
    this.onGround = false;
    this.groundType = 'none';
    this.groundWindow = null;
  }

  trackSeatedWindow(forManual = false) {
    if (this.groundType !== 'window' || !this.groundWindow) return true;
    const found = this.findWindowByHwnd(this.groundWindow.hwnd);
    if (!found) {
      this.releaseGround();
      return false;
    }
    const { win, index } = found;
    if (!this.isWindowSitEligible(win, index, forManual)) {
      this.releaseGround();
      return false;
    }

    const dx = win.left - this.groundWindow.left;
    const dy = win.top - this.groundWindow.top;

    if (Math.abs(dy) > 160 || Math.abs(dx) > 260) {
      this.releaseGround();
      return false;
    }

    this.x = Math.max(win.left + 32, Math.min(win.right - 32, this.x + dx));
    this.y = win.top;
    this.groundWindow = { ...win };

    if (this.isPointOccluded(this.x, win.top + 3, index)) {
      this.releaseGround();
      return false;
    }
    return true;
  }

  stepJumpArc(dt) {
    if (!this.arcActive) return { done: false };
    this.arcElapsed += dt;
    const t = Math.min(1, this.arcElapsed / this.arcDuration);

    if (this.arcTargetHwnd) {
      const found = this.findWindowByHwnd(this.arcTargetHwnd);
      if (found && this.isWindowSitEligible(found.win, found.index)) {
        const w = found.win;
        this.arcTargetY = w.top;
        this.arcTargetX = Math.max(w.left + 40, Math.min(w.right - 40, this.arcTargetX));
      } else {
        this.cancelArc();
        return { done: true, landed: false };
      }
    }

    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const linearY = this.arcStartY + (this.arcTargetY - this.arcStartY) * t;
    const parabola = 4 * t * (1 - t) * this.arcHeight;

    this.x = this.arcStartX + (this.arcTargetX - this.arcStartX) * ease;
    this.y = linearY - parabola;

    if (t >= 1) {
      this.arcActive = false;
      const targetHwnd = this.arcTargetHwnd;
      this.arcTargetHwnd = null;
      this.vx = 0;
      this.vy = 0;

      if (targetHwnd) {
        const found = this.findWindowByHwnd(targetHwnd);
        if (found && this.isWindowSitEligible(found.win, found.index)) {
          this.onGround = true;
          this.groundType = 'window';
          this.groundWindow = { ...found.win };
          this.y = found.win.top;
          return { done: true, landed: true, surface: 'window' };
        }
        return { done: true, landed: false };
      }

      this.onGround = true;
      this.groundType = 'floor';
      this.y = this.getFloorY();
      return { done: true, landed: true, surface: 'floor' };
    }
    return { done: false };
  }

  stepFalling(dt) {
    if (this.ignoreTimer > 0) {
      this.ignoreTimer = Math.max(0, this.ignoreTimer - dt);
      if (this.ignoreTimer === 0) this.ignoredHwnd = null;
    }

    const prevY = this.y;
    this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);
    this.vx *= Math.pow(0.28, dt);

    let nextX = this.x + this.vx * dt;
    let nextY = this.y + this.vy * dt;

    const minX = this.getMinX();
    const maxX = this.getMaxX();
    if (nextX < minX) {
      nextX = minX;
      this.vx = Math.abs(this.vx) * 0.4;
    } else if (nextX > maxX) {
      nextX = maxX;
      this.vx = -Math.abs(this.vx) * 0.4;
    }

    this.x = nextX;

    if (this.vy >= 0) {
      const hitWin = this.findLandingWindow(prevY, nextY, this.x);
      if (hitWin) {
        this.y = hitWin.top;
        this.vx = 0;
        this.vy = 0;
        this.onGround = true;
        this.groundType = 'window';
        this.groundWindow = { ...hitWin };
        return { landed: true, surface: 'window', impactSpeed: prevY < nextY ? 1 : 0 };
      }
    }

    const floorY = this.getFloorY();
    if (nextY >= floorY) {
      const impact = this.vy;
      this.y = floorY;
      this.vx = 0;
      this.vy = 0;
      this.onGround = true;
      this.groundType = 'floor';
      this.groundWindow = null;
      return { landed: true, surface: 'floor', impactSpeed: impact };
    }

    this.y = nextY;
    return { landed: false };
  }

  stepWalkToward(targetX, dt) {
    if (this.groundType === 'window') {
      if (!this.trackSeatedWindow()) return { lostGround: true };
    } else {
      this.y = this.getFloorY();
    }

    const dx = targetX - this.x;
    const dist = Math.abs(dx);
    if (dist <= 4) {
      this.vx *= Math.exp(-14 * dt);
      if (Math.abs(this.vx) < 4) this.vx = 0;
      return { arrived: true, dir: 0 };
    }

    const dir = Math.sign(dx);

    const slowFactor = Math.min(1, dist / 56);
    const desiredVx = dir * WALK_SPEED * Math.max(0.22, slowFactor);
    const accel = 1 - Math.exp(-6.5 * dt);
    this.vx += (desiredVx - this.vx) * accel;

    const step = this.vx * dt;
    if (Math.abs(step) >= dist) {
      this.x = this.clampX(targetX);
      this.vx = 0;
      return { arrived: true, dir: 0 };
    }

    this.x = this.clampX(this.x + step);
    return { arrived: false, dir };
  }
}
