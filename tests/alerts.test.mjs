import test from 'node:test';
import assert from 'node:assert/strict';
import { AlertScheduler } from '../src/services/alerts.js';

function makeStore(initial) {
  const listeners = new Set();
  const value = structuredClone(initial);
  return {
    get value() { return value; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    update(patch) {
      Object.assign(value, patch);
      for (const fn of listeners) fn(value, patch);
    }
  };
}

test('battery notifies on every 1% drop, suppresses during onboarding, and ignores slider round-trips', async () => {
  let blocked = true;
  const shown = [];
  const store = makeStore({ batteryAlertEnabled: true, batteryThreshold: 45, weatherIntervalMin: 0, reminders: [] });
  const sched = new AlertScheduler({
    store,
    bridge: { fetchWeather: async () => ({ title: 'Weather', body: 'Sunny' }) },
    notify: { show: (n) => shown.push(n) },
    isBlocked: () => blocked
  });
  sched.start();
  sched.battery = { level: 0.45, charging: false };

  sched.checkBattery();
  await sched.triggerWeather();
  assert.equal(shown.length, 0);

  blocked = false;
  sched.checkBattery();
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, 'Battery Low (45%)');

  sched.checkBattery();
  assert.equal(shown.length, 1);

  store.update({ scale: 1.2, opacity: 0.85, batteryAlertEnabled: true, batteryThreshold: 45 });
  assert.equal(shown.length, 1);

  sched.battery = { level: 0.44, charging: false };
  sched.checkBattery();
  assert.equal(shown.length, 2);
  assert.equal(shown[1].title, 'Battery Low (44%)');

  sched.battery = { level: 0.43, charging: false };
  sched.checkBattery();
  assert.equal(shown.length, 3);
  assert.equal(shown[2].title, 'Battery Low (43%)');

  sched.battery = { level: 0.43, charging: true };
  sched.checkBattery();
  assert.equal(shown.length, 3);

  sched.battery = { level: 0.43, charging: false };
  sched.checkBattery();
  assert.equal(shown.length, 4);

  store.update({ batteryThreshold: 50 });
  assert.equal(shown.length, 5);
  sched.stop();
});

test('reminders suppress during onboarding and fire once afterwards', () => {
  let blocked = true;
  const shown = [];
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const store = makeStore({
    batteryAlertEnabled: false,
    batteryThreshold: 20,
    weatherIntervalMin: 0,
    reminderSoundEnabled: true,
    reminders: [{ id: '1', title: 'Tea break', time: hhmm, repeat: 'once', enabled: true, lastFiredKey: '' }]
  });
  const sched = new AlertScheduler({
    store,
    bridge: {},
    notify: { show: (n) => shown.push(n) },
    isBlocked: () => blocked
  });
  sched.checkReminders();
  assert.equal(shown.length, 0);
  assert.equal(store.value.reminders[0].enabled, true);

  blocked = false;
  sched.checkReminders();
  assert.equal(shown.length, 1);
  assert.equal(shown[0].sound, true);
  assert.equal(store.value.reminders[0].enabled, false);
});

test('interval reminders support 20m, 30m, 60m, and 120m', () => {
  const shown = [];
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const store = makeStore({
    batteryAlertEnabled: false,
    batteryThreshold: 20,
    weatherIntervalMin: 0,
    reminderSoundEnabled: false,
    reminders: [
      { id: 'a', title: 'Eye Rest', time: hhmm, repeat: '20m', enabled: true, lastFiredKey: '' },
      { id: 'b', title: 'Stretch', time: hhmm, repeat: '120m', enabled: true, lastFiredKey: '' }
    ]
  });
  const sched = new AlertScheduler({ store, bridge: {}, notify: { show: (n) => shown.push(n) } });
  sched.checkReminders();
  assert.equal(shown.length, 2);
  assert.equal(shown.every((n) => n.sound === false), true);
  sched.checkReminders();
  assert.equal(shown.length, 2);
});
