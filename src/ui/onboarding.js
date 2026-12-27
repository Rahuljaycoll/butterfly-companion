export class OnboardingWizard {
  constructor({ panel, store, particles, onComplete }) {
    this.panel = panel;
    this.store = store;
    this.particles = particles;
    this.onComplete = onComplete;
    this.step = 0;
    this.visible = false;
    this.transitioning = false;
    this.renderStep();
  }

  get isVisible() {
    return this.visible;
  }

  show() {
    if (this.visible) return;
    this.visible = true;
    this.step = 0;
    this.transitioning = false;
    this.renderStep();
    this.panel.classList.add('visible');
    this.panel.classList.remove('shattering');
  }

  hideInstant() {
    this.visible = false;
    this.transitioning = false;
    this.panel.classList.remove('visible', 'shattering');
  }

  transitionTo(nextStep) {
    if (this.transitioning || !this.visible) return;
    this.transitioning = true;
    const rect = this.panel.getBoundingClientRect();

    this.panel.classList.add('shattering');
    this.particles.shatter(rect, () => {
      this.step = nextStep;
      this.renderStep();
      const nextRect = this.panel.getBoundingClientRect();
      this.particles.assemble(nextRect, () => {
        this.panel.classList.remove('shattering');
        this.transitioning = false;
      });
    });
  }

  finish() {
    if (this.transitioning || !this.visible) return;
    this.transitioning = true;
    const rect = this.panel.getBoundingClientRect();
    this.panel.classList.add('shattering');
    this.visible = false;
    this.particles.shatter(rect, () => {
      this.panel.classList.remove('visible', 'shattering');
      this.transitioning = false;
      this.onComplete?.();
    });
  }

  isPointInside(x, y) {
    if (!this.visible) return false;
    const r = this.panel.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  renderStep() {
    const name = this.store.value.characterName || 'Butterfly Companion';
    const dots = [0, 1, 2]
      .map((i) => `<span class="ob-dot${i === this.step ? ' active' : ''}"></span>`)
      .join('');

    if (this.step === 0) {
      this.panel.innerHTML = `
        <div class="onboard-badge">3D DESKTOP COMPANION</div>
        <h1 class="onboard-title">${this.escapeHtml(name)}</h1>
        <p class="onboard-subtitle">Offline · Physics · Finite State Machine</p>
        <p class="onboard-desc">
          Aapke desktop, tabs aur windows par live rehne wali 3D companion — drag, head-pat, gestures aur random bakwas ke saath.
        </p>
        <div class="ob-footer">
          <div class="ob-dots">${dots}</div>
          <div class="ob-actions">
            <button id="ob-next-btn" class="ob-btn-primary" type="button">Next</button>
          </div>
        </div>
      `;
      this.panel.querySelector('#ob-next-btn').addEventListener('click', () => this.transitionTo(1));
    } else if (this.step === 1) {
      this.panel.innerHTML = `
        <div class="onboard-badge">STEP 2 · INTERACTIONS</div>
        <h2 class="onboard-step-title">Kaise Khelna Hai</h2>
        <ul class="ob-tips">
          <li><b>Hover</b> — Cursor track karegi (walking pause)</li>
          <li><b>Drag &amp; Drop</b> — Hawa mein utha ke kahin bhi chhodo</li>
          <li><b>Head-Pat</b> — Sir pe smoothly mouse hilao</li>
          <li><b>3x Click</b> — Kung-fu action reaction</li>
          <li><b>Window Edges</b> — Khuli hui tabs pe aaram se baithegi</li>
        </ul>
        <div class="ob-footer">
          <div class="ob-dots">${dots}</div>
          <div class="ob-actions">
            <button id="ob-back-btn" class="ob-btn-ghost" type="button">Back</button>
            <button id="ob-next-btn" class="ob-btn-primary" type="button">Next</button>
          </div>
        </div>
      `;
      this.panel.querySelector('#ob-back-btn').addEventListener('click', () => this.transitionTo(0));
      this.panel.querySelector('#ob-next-btn').addEventListener('click', () => this.transitionTo(2));
    } else {
      this.panel.innerHTML = `
        <div class="onboard-badge">STEP 3 · READY</div>
        <h2 class="onboard-step-title">All Set!</h2>
        <p class="onboard-desc">
          ${this.escapeHtml(name)} ab aapke desktop pe aane ke liye bilkul ready hai. Kisi bhi waqt settings badalne ke liye character par <b>right-click</b> karein ya <b>Ctrl + Shift + M</b> se hide/show karein.
        </p>
        <div class="ob-footer">
          <div class="ob-dots">${dots}</div>
          <div class="ob-actions">
            <button id="ob-back-btn" class="ob-btn-ghost" type="button">Back</button>
            <button id="ob-start-btn" class="ob-btn-primary" type="button">Start</button>
          </div>
        </div>
      `;
      this.panel.querySelector('#ob-back-btn').addEventListener('click', () => this.transitionTo(1));
      this.panel.querySelector('#ob-start-btn').addEventListener('click', () => this.finish());
    }
  }

  escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
  }
}
