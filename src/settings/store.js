export const DEFAULT_SETTINGS = Object.freeze({
  onboardingDone: false,
  autoStart: false,
  fullscreenAutoHide: false,
  scale: 1.0,
  opacity: 1.0,
  batteryAlertEnabled: true,
  batteryThreshold: 20,
  weatherIntervalMin: 60,
  reminderSoundEnabled: true,
  reminders: [],
  paused: false,
  debug: false
});

export function createSettingsStore(bridge) {
  const data = { ...DEFAULT_SETTINGS, reminders: [] };
  const listeners = new Set();

  function emit(patch) {
    for (const fn of listeners) fn(data, patch);
  }

  return {
    get value() {
      return data;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    applyRemote(patch) {
      if (!patch || typeof patch !== 'object') return;
      Object.assign(data, patch);
      emit(patch);
    },
    update(patch) {
      if (!patch || typeof patch !== 'object') return;
      Object.assign(data, patch);
      emit(patch);
      bridge.updateSettings?.(patch);
    }
  };
}
