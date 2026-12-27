const REPEAT_LABELS = {
  once: 'Once',
  daily: 'Daily',
  weekdays: 'Weekdays',
  '20m': 'Every 20 min',
  '30m': 'Every 30 min',
  '60m': 'Every 1 hour',
  '120m': 'Every 2 hours'
};

const QUICK_PRESETS = [
  { key: 'water', title: 'Drink Water', label: 'Water · 1h', repeat: '60m', icon: 'drop' },
  { key: 'eye', title: 'Eye Rest', label: 'Eye Rest · 20m', repeat: '20m', icon: 'eye' },
  { key: 'stretch', title: 'Stand Up & Stretch', label: 'Stretch · 2h', repeat: '120m', icon: 'stretch' }
];

const ICONS = {
  wand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4V2m0 14v-2M8 9h2m10 0h2M17.8 11.8 19 13m-1.2-7.8L19 4M3 21l9-9m.2-5.8L11 5"/></svg>`,
  drop: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.6S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.6 12 2.6z"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  stretch: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.5" r="2"/><path d="M7 9.5l5 2 5-2M12 11.5v5m0 0l-3 5m3-5l3 5"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6m5 5v6m4-6v6"/></svg>`
};

function getReminderIcon(title = '') {
  const t = title.toLowerCase();
  if (/water|paani|drink|hydrate/.test(t)) return ICONS.drop;
  if (/eye|screen|look|blink/.test(t)) return ICONS.eye;
  if (/stretch|stand|walk|yoga|exercise|gym/.test(t)) return ICONS.stretch;
  return ICONS.bell;
}

function formatTime12h(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${ampm}`;
}

function getCurrentHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function formatMeta(r) {
  if (['20m', '30m', '60m', '120m'].includes(r.repeat)) {
    return REPEAT_LABELS[r.repeat];
  }
  return `${formatTime12h(r.time)} · ${REPEAT_LABELS[r.repeat] || 'Once'}`;
}

export class SettingsPanel {
  constructor({ panel, store, particles, bridge }) {
    this.panel = panel;
    this.store = store;
    this.particles = particles;
    this.bridge = bridge;

    this.isOpen = false;
    this.activeTab = 'setting';
    this.transitioning = false;
    this.lastAnchor = { x: 400, y: 400, scale: 1 };

    this.store.subscribe((_data, patch) => {
      if (!this.isOpen || this.activeTab !== 'reminder') return;
      if ('reminders' in patch || 'reminderSoundEnabled' in patch) {

        if (document.activeElement?.id === 'rem-title') return;
        this.render();
      }
    });
    this.render();
  }

  isPointInside(x, y) {
    if (!this.isOpen) return false;
    const r = this.panel.getBoundingClientRect();
    return x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;
  }

  positionNearCharacter(charX, charY, scale, viewW, viewH) {
    this.lastAnchor = { x: charX, y: charY, scale };
    const panelW = this.panel.offsetWidth || 416;
    const panelH = this.panel.offsetHeight || 500;
    const charHalfW = 54 * scale;

    let left = charX + charHalfW + 14;
    if (left + panelW > viewW - 14) {
      const flipLeft = charX - charHalfW - 14 - panelW;
      left = flipLeft >= 14 ? flipLeft : Math.max(14, viewW - panelW - 14);
    }

    const centerY = charY - 155 * scale;
    const top = Math.max(18, Math.min(viewH - panelH - 18, centerY - panelH * 0.5));
    this.panel.style.left = `${Math.round(left)}px`;
    this.panel.style.top = `${Math.round(top)}px`;
  }

  open(charX, charY, scale, viewW, viewH) {
    this.render();
    this.panel.classList.add('open');
    this.panel.classList.remove('shattering');
    this.positionNearCharacter(charX, charY, scale, viewW, viewH);
    this.isOpen = true;
    this.bridge.setFocusable?.(true);

    const rect = this.panel.getBoundingClientRect();
    this.panel.classList.add('shattering');
    this.particles.assemble(rect, () => {
      this.panel.classList.remove('shattering');
    });
  }

  close() {
    if (!this.isOpen || this.transitioning) return;
    this.transitioning = true;
    const rect = this.panel.getBoundingClientRect();
    this.panel.classList.add('shattering');
    this.isOpen = false;
    this.bridge.setFocusable?.(false);
    this.particles.shatter(rect, () => {
      this.panel.classList.remove('open', 'shattering');
      this.transitioning = false;
    });
  }

  switchTab(tab) {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.render();
    this.positionNearCharacter(
      this.lastAnchor.x,
      this.lastAnchor.y,
      this.lastAnchor.scale,
      window.innerWidth,
      window.innerHeight
    );
  }

  addReminder({ title, time, repeat }) {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || !time) return;
    const next = [
      ...(this.store.value.reminders || []),
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle.slice(0, 80),
        time,
        repeat,
        enabled: true,
        lastFiredKey: ''
      }
    ];
    this.store.update({ reminders: next });
    this.render();
  }

  renderSettingBody(s) {
    return `
      <div class="sp-list-card">
        <div class="sp-kv-row">
          <span class="sp-label">Start with Windows</span>
          <label class="sp-toggle-inline">
            <input data-key="autoStart" type="checkbox"${s.autoStart ? ' checked' : ''} />
            <i class="sp-switch"></i>
          </label>
        </div>

        <div class="sp-kv-row">
          <span class="sp-label">Auto-Hide Fullscreen</span>
          <label class="sp-toggle-inline">
            <input data-key="fullscreenAutoHide" type="checkbox"${s.fullscreenAutoHide ? ' checked' : ''} />
            <i class="sp-switch"></i>
          </label>
        </div>

        <div class="sp-kv-row">
          <span class="sp-label">Size</span>
          <div class="sp-right-ctrl">
            <input data-key="scale" type="range" min="0.5" max="2.0" step="0.05" value="${s.scale}" />
            <strong class="sp-val" data-val="scale">${s.scale.toFixed(2)}x</strong>
          </div>
        </div>

        <div class="sp-kv-row">
          <span class="sp-label">Opacity</span>
          <div class="sp-right-ctrl">
            <input data-key="opacity" type="range" min="0.3" max="1.0" step="0.05" value="${s.opacity}" />
            <strong class="sp-val" data-val="opacity">${Math.round(s.opacity * 100)}%</strong>
          </div>
        </div>

        <div class="sp-kv-row">
          <span class="sp-label">Battery Alert</span>
          <div class="sp-right-ctrl">
            <input data-key="batteryThreshold" type="number" min="5" max="95" step="1" value="${s.batteryThreshold}" class="sp-num" />
            <span class="sp-unit">%</span>
            <label class="sp-toggle-inline">
              <input data-key="batteryAlertEnabled" type="checkbox"${s.batteryAlertEnabled ? ' checked' : ''} />
              <i class="sp-switch"></i>
            </label>
          </div>
        </div>

        <div class="sp-kv-row">
          <span class="sp-label">Weather Every</span>
          <select data-key="weatherIntervalMin" class="sp-select">
            <option value="0"${s.weatherIntervalMin === 0 ? ' selected' : ''}>Off</option>
            <option value="15"${s.weatherIntervalMin === 15 ? ' selected' : ''}>15 min</option>
            <option value="30"${s.weatherIntervalMin === 30 ? ' selected' : ''}>30 min</option>
            <option value="60"${s.weatherIntervalMin === 60 ? ' selected' : ''}>1 hour</option>
            <option value="120"${s.weatherIntervalMin === 120 ? ' selected' : ''}>2 hours</option>
            <option value="180"${s.weatherIntervalMin === 180 ? ' selected' : ''}>3 hours</option>
          </select>
        </div>

        <div class="sp-kv-row">
          <span class="sp-label">Reset All Data</span>
          <button class="sp-outline-btn" data-action="reset-data" type="button">Reset</button>
        </div>
      </div>

      <div class="sp-footer">
        <div class="sp-footer-left">
          <span class="sp-footer-text">Stop Companion</span>
        </div>
        <button class="sp-quit-btn" data-action="quit-app" type="button">Quit</button>
      </div>
    `;
  }

  renderReminderBody(s) {
    const list = Array.isArray(s.reminders) ? s.reminders : [];
    const soundOn = s.reminderSoundEnabled !== false;
    const defTime = getCurrentHHMM();

    const presetPills = QUICK_PRESETS.map(
      (p) => `
      <button class="rem-preset-pill" type="button" data-preset="${p.key}">
        <span class="rem-ic">${ICONS[p.icon]}</span>
        <span>${p.label}</span>
      </button>
    `
    ).join('');

    const itemsHtml = list.length === 0
      ? `<div class="rem-empty-note">No active reminders — add one above or tap a quick preset.</div>`
      : list
          .map(
            (r) => `
          <div class="rem-item${r.enabled ? '' : ' off'}">
            <span class="rem-row-icon">${getReminderIcon(r.title)}</span>
            <div class="rem-info">
              <div class="rem-item-title">${this.esc(r.title)}</div>
              <div class="rem-item-meta">${this.esc(formatMeta(r))}</div>
            </div>
            <div class="rem-item-actions">
              <label class="sp-toggle-inline">
                <input type="checkbox" data-rem-toggle="${this.escAttr(r.id)}"${r.enabled ? ' checked' : ''} />
                <i class="sp-switch"></i>
              </label>
              <button class="rem-trash-btn" type="button" data-rem-del="${this.escAttr(r.id)}" aria-label="Delete">${ICONS.trash}</button>
            </div>
          </div>
        `
          )
          .join('');

    return `
      <div class="rem-section">
        <div class="rem-section-title">Add Reminder</div>
        <form id="rem-form" class="rem-inline-form">
          <div class="rem-title-wrap">
            <span class="rem-input-ic">${ICONS.wand}</span>
            <input id="rem-title" type="text" maxlength="80" placeholder="Remind me to..." required />
          </div>
          <input id="rem-time" class="rem-time-inp" type="time" value="${defTime}" required />
          <select id="rem-repeat" class="rem-repeat-sel">
            <option value="daily" selected>Daily</option>
            <option value="once">Once</option>
            <option value="weekdays">Weekdays</option>
            <option value="20m">20m</option>
            <option value="30m">30m</option>
            <option value="60m">1h</option>
            <option value="120m">2h</option>
          </select>
          <button type="submit" class="rem-add-btn">+ Add</button>
        </form>
        <div class="rem-presets">${presetPills}</div>
      </div>

      <div class="rem-section rem-list-section">
        <div class="rem-section-head">
          <span class="rem-section-title">Active Reminders</span>
          <span class="rem-count">(${list.length})</span>
        </div>
        <div class="rem-list">${itemsHtml}</div>
      </div>

      <div class="sp-footer">
        <div class="sp-footer-left">
          <span class="rem-ic bell">${ICONS.bell}</span>
          <span class="sp-footer-text">Sound Alert</span>
          <label class="sp-toggle-inline">
            <input id="rem-sound-toggle" type="checkbox"${soundOn ? ' checked' : ''} />
            <i class="sp-switch"></i>
          </label>
        </div>
        <button class="sp-outline-btn" type="button" data-action="clear-all"${list.length === 0 ? ' disabled' : ''}>Clear All</button>
      </div>
    `;
  }

  render() {
    const s = this.store.value;
    const body =
      this.activeTab === 'setting'
        ? this.renderSettingBody(s)
        : this.renderReminderBody(s);

    this.panel.innerHTML = `
      <div class="sp-header">
        <div class="sp-tabs">
          <button class="sp-tab${this.activeTab === 'setting' ? ' active' : ''}" data-tab="setting" type="button">Setting</button>
          <button class="sp-tab${this.activeTab === 'reminder' ? ' active' : ''}" data-tab="reminder" type="button">Reminder</button>
        </div>
        <button class="sp-close-btn" data-action="close" type="button" aria-label="Close">×</button>
      </div>
      <div class="sp-body">${body}</div>
    `;

    this.bindEvents();
  }

  bindEvents() {
    this.panel.querySelectorAll('.sp-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    this.panel.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.action;
        if (act === 'close') this.close();
        else if (act === 'reset-data') this.bridge.resetData?.();
        else if (act === 'quit-app') this.bridge.quitApp?.();
        else if (act === 'clear-all') {
          this.store.update({ reminders: [] });
          this.render();
        }
      });
    });

    this.panel.querySelectorAll('[data-key]').forEach((el) => {
      const key = el.dataset.key;
      if (el.type === 'checkbox') {
        el.addEventListener('change', () => {
          this.store.update({ [key]: el.checked });
        });
      } else if (el.type === 'range') {
        el.addEventListener('input', () => {
          const val = Number(el.value);
          const out = this.panel.querySelector(`[data-val="${key}"]`);
          if (out) {
            out.textContent = key === 'scale' ? `${val.toFixed(2)}x` : `${Math.round(val * 100)}%`;
          }
          this.store.update({ [key]: val });
        });
      } else if (el.type === 'number') {
        const apply = () => {
          const val = Math.round(Math.max(5, Math.min(95, Number(el.value) || 20)));
          el.value = String(val);
          this.store.update({ [key]: val });
        };
        el.addEventListener('blur', apply);
        el.addEventListener('change', apply);
      } else if (el.tagName === 'SELECT') {
        el.addEventListener('change', () => {
          this.store.update({ [key]: Number(el.value) });
        });
      }
    });

    const form = this.panel.querySelector('#rem-form');
    if (form) {
      const titleInput = form.querySelector('#rem-title');
      titleInput?.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        this.bridge.setFocusable?.(true);
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.addReminder({
          title: titleInput.value,
          time: form.querySelector('#rem-time').value,
          repeat: form.querySelector('#rem-repeat').value
        });
      });
    }

    this.panel.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = QUICK_PRESETS.find((x) => x.key === btn.dataset.preset);
        if (!p) return;
        this.addReminder({ title: p.title, time: getCurrentHHMM(), repeat: p.repeat });
      });
    });

    const soundToggle = this.panel.querySelector('#rem-sound-toggle');
    if (soundToggle) {
      soundToggle.addEventListener('change', () => {
        this.store.update({ reminderSoundEnabled: soundToggle.checked });
      });
    }

    this.panel.querySelectorAll('[data-rem-toggle]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.remToggle;
        const next = (this.store.value.reminders || []).map((r) =>
          r.id === id ? { ...r, enabled: chk.checked, lastFiredKey: '' } : r
        );
        this.store.update({ reminders: next });
        this.render();
      });
    });

    this.panel.querySelectorAll('[data-rem-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.remDel;
        const next = (this.store.value.reminders || []).filter((r) => r.id !== id);
        this.store.update({ reminders: next });
        this.render();
      });
    });
  }

  esc(s) {
    return String(s).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
  }

  escAttr(s) {
    return this.esc(s);
  }
}
