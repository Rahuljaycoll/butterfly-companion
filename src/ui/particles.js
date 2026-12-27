const PALETTE = [
  'rgba(255, 255, 255, 0.95)',
  'rgba(255, 194, 220, 0.92)',
  'rgba(251, 113, 133, 0.92)',
  'rgba(236, 72, 153, 0.88)',
  'rgba(225, 29, 72, 0.84)'
];

export class PopupParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.rafId = null;
    this.lastTime = 0;
  }

  resize(width, height) {
    this.canvas.width = Math.max(1, width);
    this.canvas.height = Math.max(1, height);
  }

  ensureLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.step(dt);
      if (this.particles.length > 0) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.canvas.style.display = 'none';
      }
    };
    this.canvas.style.display = 'block';
    this.rafId = requestAnimationFrame(tick);
  }

  shatter(rect, onComplete) {
    if (!rect || rect.width < 20 || rect.height < 20) {
      onComplete?.();
      return;
    }

    const cols = Math.max(8, Math.min(18, Math.round(rect.width / 32)));
    const rows = Math.max(6, Math.min(14, Math.round(rect.height / 28)));
    const cellW = rect.width / cols;
    const cellH = rect.height / rows;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxLife = 0.52;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {

        const nx = (c + 0.5) / cols;
        const ny = (r + 0.5) / rows;
        const edgeDist = Math.min(nx, 1 - nx, ny, 1 - ny);
        if (edgeDist < 0.08 && Math.random() < 0.65) continue;

        const px = rect.left + (c + 0.5) * cellW + (Math.random() - 0.5) * cellW * 0.5;
        const py = rect.top + (r + 0.5) * cellH + (Math.random() - 0.5) * cellH * 0.5;
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = 130 + Math.random() * 240;

        this.particles.push({
          mode: 'shatter',
          x: px,
          y: py,
          vx: (dx / dist) * speed + (Math.random() - 0.5) * 90,
          vy: (dy / dist) * speed - 30 + (Math.random() - 0.5) * 90,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 9,
          size: 3.5 + Math.random() * 5.5,
          life: 0,
          maxLife: maxLife * (0.7 + Math.random() * 0.45),
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)]
        });
      }
    }

    this.ensureLoop();
    if (onComplete) {
      setTimeout(onComplete, 260);
    }
  }

  assemble(rect, onComplete) {
    if (!rect || rect.width < 20 || rect.height < 20) {
      onComplete?.();
      return;
    }

    const cols = Math.max(8, Math.min(18, Math.round(rect.width / 32)));
    const rows = Math.max(6, Math.min(14, Math.round(rect.height / 28)));
    const cellW = rect.width / cols;
    const cellH = rect.height / rows;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxLife = 0.46;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const nx = (c + 0.5) / cols;
        const ny = (r + 0.5) / rows;
        const edgeDist = Math.min(nx, 1 - nx, ny, 1 - ny);
        if (edgeDist < 0.08 && Math.random() < 0.65) continue;

        const tx = rect.left + (c + 0.5) * cellW;
        const ty = rect.top + (r + 0.5) * cellH;
        const dx = tx - cx;
        const dy = ty - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const spread = 65 + Math.random() * 145;

        this.particles.push({
          mode: 'assemble',
          sx: tx + (dx / dist) * spread + (Math.random() - 0.5) * 40,
          sy: ty + (dy / dist) * spread + (Math.random() - 0.5) * 40,
          tx,
          ty,
          x: tx,
          y: ty,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 7,
          size: 3 + Math.random() * 5,
          life: 0,
          maxLife: maxLife * (0.78 + Math.random() * 0.35),
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)]
        });
      }
    }

    this.ensureLoop();
    if (onComplete) {
      setTimeout(onComplete, 220);
    }
  }

  step(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const alive = [];
    for (const p of this.particles) {
      p.life += dt;
      const t = Math.min(1, p.life / p.maxLife);
      if (t >= 1) continue;

      let alpha = 1;
      let sz = p.size;

      if (p.mode === 'shatter') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.vx *= Math.pow(0.28, dt);
        p.rot += p.vrot * dt;
        alpha = 1 - t * t;
        sz = p.size * (1 - t * 0.55);
      } else {
        const ease = 1 - Math.pow(1 - t, 3);
        p.x = p.sx + (p.tx - p.sx) * ease;
        p.y = p.sy + (p.ty - p.sy) * ease;
        p.rot += p.vrot * dt;
        alpha = t < 0.72 ? 0.35 + (t / 0.72) * 0.65 : (1 - t) / 0.28;
        sz = p.size * (0.75 + (1 - ease) * 0.45);
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();

      alive.push(p);
    }

    this.particles = alive;
  }
}
