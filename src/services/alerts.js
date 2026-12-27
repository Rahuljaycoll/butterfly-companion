export class AlertScheduler {
  constructor({ store, bridge, notify, isBlocked = () => false }) {
    this.store = store;
    this.bridge = bridge;
    this.notify = notify;
    this.isBlocked = isBlocked;

    this.battery = null;
    this.lastNotifiedPct = null;
    this.lastBatteryEnabled = null;
    this.lastBatteryThreshold = null;
    this.weatherTimer = null;
    this.lastWeatherInterval = -1;
    this.reminderInterval = null;
  }

  start() {
    this.lastBatteryEnabled = Boolean(this.store.value.batteryAlertEnabled);
    this.lastBatteryThreshold = Number(this.store.value.batteryThreshold);

    this.initBatteryWatcher();
    this.syncWeatherTimer();
    this.store.subscribe((data) => {
      if (Number(data.weatherIntervalMin || 0) !== this.lastWeatherInterval) {
        this.syncWeatherTimer();
      }
      const nextEnabled = Boolean(data.batteryAlertEnabled);
      const nextThreshold = Number(data.batteryThreshold);

      if (nextEnabled !== this.lastBatteryEnabled || nextThreshold !== this.lastBatteryThreshold) {
        this.lastBatteryEnabled = nextEnabled;
        this.lastBatteryThreshold = nextThreshold;
        this.lastNotifiedPct = null;
        this.checkBattery();
      }
    });

    this.reminderInterval = setInterval(() => this.checkReminders(), 15000);
    setTimeout(() => this.checkReminders(), 3500);
  }

  stop() {
    if (this.weatherTimer) clearInterval(this.weatherTimer);
    if (this.reminderInterval) clearInterval(this.reminderInterval);
  }

  async initBatteryWatcher() {
    try {
      if (!navigator.getBattery) return;
      this.battery = await navigator.getBattery();
      this.battery.addEventListener('levelchange', () => this.checkBattery());
      this.battery.addEventListener('chargingchange', () => this.checkBattery());
      setTimeout(() => this.checkBattery(), 5000);
    } catch (_err) {
      this.battery = null;
    }
  }

  checkBattery() {
    const s = this.store.value;
    if (!s.batteryAlertEnabled || !this.battery) return;

    const pct = Math.round(this.battery.level * 100);
    const threshold = Number(s.batteryThreshold);

    if (this.battery.charging || pct > threshold) {
      this.lastNotifiedPct = null;
      return;
    }

    if (this.isBlocked()) return;

    if (this.lastNotifiedPct === null || pct < this.lastNotifiedPct) {
      this.lastNotifiedPct = pct;
      this.notify.show({
        title: `Battery Low (${pct}%)`,
        body: 'Charger laga do, power kam ho rahi hai!',
        sound: true,
        durationMs: 5000
      });
    }
  }

  syncWeatherTimer() {
    const mins = Number(this.store.value.weatherIntervalMin || 0);
    if (mins === this.lastWeatherInterval) return;
    this.lastWeatherInterval = mins;

    if (this.weatherTimer) {
      clearInterval(this.weatherTimer);
      this.weatherTimer = null;
    }
    if (mins <= 0) return;

    this.weatherTimer = setInterval(() => this.triggerWeather(), mins * 60 * 1000);
  }

  async triggerWeather() {
    if (this.isBlocked()) return;
    try {
      const res = await this.bridge.fetchWeather?.();
      if (!res || this.isBlocked()) return;
      this.notify.show({
        title: res.title || 'Weather',
        body: res.body || '',
        sound: false,
        durationMs: 5000
      });
    } catch (_err) {}
  }

  checkReminders() {
    if (this.isBlocked()) return;
    const list = this.store.value.reminders;
    if (!Array.isArray(list) || list.length === 0) return;

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const curHHMM = `${hh}:${mm}`;
    const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const isWeekday = now.getDay() >= 1 && now.getDay() <= 5;
    const nowEpochMin = Math.floor(now.getTime() / 60000);

    let changed = false;
    const nextList = list.map((r) => {
      if (!r.enabled) return r;

      let shouldFire = false;
      let fireKey = `${dayKey} ${curHHMM}`;

      if (r.repeat === 'once' || r.repeat === 'daily') {
        if (r.time === curHHMM && r.lastFiredKey !== fireKey) shouldFire = true;
      } else if (r.repeat === 'weekdays') {
        if (isWeekday && r.time === curHHMM && r.lastFiredKey !== fireKey) shouldFire = true;
      } else if (['20m', '30m', '60m', '120m'].includes(r.repeat)) {
        const step = parseInt(r.repeat, 10) || 60;
        const [rh, rm] = (r.time || '00:00').split(':').map(Number);
        const curMin = now.getHours() * 60 + now.getMinutes();
        const anchor = (rh || 0) * 60 + (rm || 0);
        const diff = (curMin - anchor + 1440) % 1440;
        fireKey = `m:${nowEpochMin}`;
        if (diff % step === 0 && r.lastFiredKey !== fireKey) shouldFire = true;
      }

      if (shouldFire) {
        changed = true;
        this.notify.show({
          title: 'Reminder',
          body: r.title,
          sound: this.store.value.reminderSoundEnabled !== false,
          durationMs: 5000
        });
        return {
          ...r,
          enabled: r.repeat === 'once' ? false : r.enabled,
          lastFiredKey: fireKey
        };
      }
      return r;
    });

    if (changed) {
      this.store.update({ reminders: nextList });
    }
  }
}
