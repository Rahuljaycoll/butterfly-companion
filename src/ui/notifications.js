export class NotificationManager {
  constructor(el) {
    this.el = el;
    this.hideTimer = null;
    this.visible = false;
    this.audioCtx = null;
    this.lastHead = { x: 400, y: 300, scale: 1, viewW: 1280, viewH: 720 };
  }

  playChime() {
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtor();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});

      const now = this.audioCtx.currentTime;
      const notes = [659.25, 880.0, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.42);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.45);
      });
    } catch (_err) {

    }
  }

  show({ title, body = '', sound = false, durationMs = 5000 }) {
    if (!this.el) return;
    if (sound) this.playChime();

    this.el.innerHTML = `
      <div class="notif-title">${this.esc(title || 'Notification')}</div>
      ${body ? `<div class="notif-body">${this.esc(body)}</div>` : ''}
    `;

    this.visible = true;
    this.applyPosition();
    this.el.classList.add('show');
    this.el.classList.remove('pop');
    void this.el.offsetWidth;
    this.el.classList.add('pop');

    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hide(), durationMs);
  }

  hide() {
    this.visible = false;
    this.el?.classList.remove('show', 'pop');
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  updatePosition(headX, headY, scale, viewW, viewH) {
    this.lastHead = { x: headX, y: headY, scale, viewW, viewH };
    if (!this.visible || !this.el) return;
    this.applyPosition();
  }

  applyPosition() {
    if (!this.el) return;
    const { x: headX, y: headY, scale, viewW, viewH } = this.lastHead;
    const marginX = 135;
    const bx = Math.max(marginX, Math.min(viewW - marginX, headX));
    let by = Math.max(68, Math.min(viewH - 60, headY - 58 * scale));

    const speechEl = document.getElementById('speech-bubble');
    if (speechEl && speechEl.classList.contains('visible')) {
      const bubbleTop = speechEl.getBoundingClientRect().top;
      if (bubbleTop > 0) {
        by = Math.max(68, Math.min(by, bubbleTop - 14));
      }
    }

    this.el.style.left = `${bx.toFixed(1)}px`;
    this.el.style.top = `${by.toFixed(1)}px`;
  }

  esc(s) {
    return String(s).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
  }
}
