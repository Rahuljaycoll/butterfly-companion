const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('companion', {
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', Boolean(ignore)),
  setFocusable: (focusable) => ipcRenderer.send('set-focusable', Boolean(focusable)),
  setScale: (scale) => ipcRenderer.send('set-scale', Number(scale)),
  updateSettings: (patch) => ipcRenderer.send('update-settings', patch),
  reportState: (state) => ipcRenderer.send('fsm-state-changed', String(state)),
  reportReady: () => ipcRenderer.send('renderer-ready'),

  getInitData: () => ipcRenderer.invoke('get-init-data'),
  fetchWeather: () => ipcRenderer.invoke('fetch-weather'),
  resetData: () => ipcRenderer.invoke('reset-data'),
  quitApp: () => ipcRenderer.send('quit-app'),

  onWindowsUpdate: (cb) => ipcRenderer.on('windows-update', (_e, data) => cb(data)),
  onCursorUpdate: (cb) => ipcRenderer.on('cursor-update', (_e, data) => cb(data)),
  onMusicUpdate: (cb) => ipcRenderer.on('music-update', (_e, data) => cb(data)),
  onSettingsUpdate: (cb) => ipcRenderer.on('settings-update', (_e, data) => cb(data)),
  onCommand: (cb) => ipcRenderer.on('command', (_e, cmd) => cb(cmd))
});
