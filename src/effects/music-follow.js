export const MAX_MUSIC_FLY_SPEED = 135;
export const ROAM_SPEED = 102;
export const CURSOR_IDLE_ROAM_DELAY = 3.0;

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export class MusicFlightController {
  constructor() {
    this.active = false;
    this.vx = 0;
    this.vy = 0;
    this.time = 0;
    this.bankTilt = 0;
    this.hoverBobY = 0;

    this.lastCursorX = null;
    this.lastCursorY = null;
    this.cursorIdleTime = 0;
    this.roaming = false;
    this.roamPhase = 'pause';
    this.roamTimer = 0;
    this.roamTargetX = 400;
    this.roamTargetY = 300;
  }

  pickRoamTarget(physics, scale) {
    const padX = Math.max(90, 80 * scale);
    const minY = Math.max(150, 175 * scale);
    const maxY = Math.max(minY + 40, physics.getFloorY() - 36);
    const minX = padX;
    const maxX = Math.max(minX + 60, physics.viewWidth - padX);

    for (let i = 0; i < 6; i++) {
      const tx = randRange(minX, maxX);
      const ty = randRange(minY, maxY);
      if (Math.hypot(tx - physics.x, ty - physics.y) > 150) {
        this.roamTargetX = tx;
        this.roamTargetY = ty;
        return;
      }
    }
    this.roamTargetX = randRange(minX, maxX);
    this.roamTargetY = randRange(minY, maxY);
  }

  update({ shouldFly, physics, cursorX, cursorY, scale, dt, level = 0 }) {
    this.time += dt;

    if (!shouldFly) {
      const wasActive = this.active;
      this.active = false;
      this.roaming = false;
      this.cursorIdleTime = 0;
      this.lastCursorX = null;
      this.lastCursorY = null;
      this.vx *= Math.exp(-8 * dt);
      this.vy *= Math.exp(-8 * dt);
      this.bankTilt *= Math.exp(-8 * dt);
      this.hoverBobY = 0;
      return {
        flying: false,
        roaming: false,
        roamPhase: 'pause',
        justStopped: wasActive,
        bankTilt: this.bankTilt,
        hoverBobY: 0,
        beatBob: 0
      };
    }

    this.active = true;
    physics.cancelArc();
    physics.onGround = false;
    physics.groundType = 'none';
    physics.groundWindow = null;

    if (this.lastCursorX === null || this.lastCursorY === null) {
      this.lastCursorX = cursorX;
      this.lastCursorY = cursorY;
      this.cursorIdleTime = 0;
    } else {
      const moveDist = Math.hypot(cursorX - this.lastCursorX, cursorY - this.lastCursorY);
      if (moveDist > 8) {
        this.lastCursorX = cursorX;
        this.lastCursorY = cursorY;
        this.cursorIdleTime = 0;
        this.roaming = false;
      } else {
        this.cursorIdleTime += dt;
      }
    }

    let targetX = cursorX;
    let targetY = cursorY;
    let maxSpeed = MAX_MUSIC_FLY_SPEED;
    let shouldMove = true;

    if (this.cursorIdleTime >= CURSOR_IDLE_ROAM_DELAY) {
      if (!this.roaming) {
        this.roaming = true;
        this.roamPhase = 'move';
        this.pickRoamTarget(physics, scale);
        this.roamTimer = randRange(3.5, 6.5);
      }

      if (this.roamPhase === 'move') {
        targetX = this.roamTargetX;
        targetY = this.roamTargetY;
        maxSpeed = ROAM_SPEED;
        this.roamTimer -= dt;
        if (Math.hypot(targetX - physics.x, targetY - physics.y) <= 18 || this.roamTimer <= 0) {
          this.roamPhase = 'pause';
          this.roamTimer = randRange(2.0, 4.2);
        }
      } else {
        shouldMove = false;
        this.roamTimer -= dt;
        if (this.roamTimer <= 0) {
          this.roamPhase = 'move';
          this.pickRoamTarget(physics, scale);
          this.roamTimer = randRange(3.5, 6.5);
        }
      }
    } else {

      const sideOffset = cursorX > physics.viewWidth * 0.65 ? -84 * scale : 84 * scale;
      targetX = Math.max(58, Math.min(physics.viewWidth - 58, cursorX + sideOffset));
      targetY = Math.max(
        140 * scale + 36,
        Math.min(physics.getFloorY() - 28, cursorY + 115 * scale)
      );
    }

    let desiredVx = 0;
    let desiredVy = 0;
    if (shouldMove) {
      const dx = targetX - physics.x;
      const dy = targetY - physics.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const speed = Math.min(maxSpeed, dist * 1.45);
        desiredVx = (dx / dist) * speed;
        desiredVy = (dy / dist) * speed;
      }
    }

    const inertia = 1 - Math.exp(-3.4 * dt);
    this.vx += (desiredVx - this.vx) * inertia;
    this.vy += (desiredVy - this.vy) * inertia;

    const curSpeed = Math.hypot(this.vx, this.vy);
    if (curSpeed > maxSpeed) {
      const k = maxSpeed / curSpeed;
      this.vx *= k;
      this.vy *= k;
    }

    physics.x = Math.max(48, Math.min(physics.viewWidth - 48, physics.x + this.vx * dt));
    physics.y = Math.max(120, Math.min(physics.getFloorY(), physics.y + this.vy * dt));
    physics.vx = this.vx;
    physics.vy = this.vy;

    const targetBank = Math.max(-0.18, Math.min(0.18, -this.vx / 680));
    this.bankTilt += (targetBank - this.bankTilt) * Math.min(1, dt * 5);
    this.hoverBobY = Math.sin(this.time * 2.5) * 9;
    const beatBob = Math.sin(this.time * 7.5) * (0.015 + level * 0.03);

    return {
      flying: true,
      roaming: this.roaming,
      roamPhase: this.roamPhase,
      justStopped: false,
      bankTilt: this.bankTilt,
      hoverBobY: this.hoverBobY,
      beatBob
    };
  }
}
