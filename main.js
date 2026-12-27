const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  screen,
  nativeImage,
  globalShortcut,
  shell,
  dialog
} = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

const isDebug = process.argv.includes('--debug');
const DEFAULT_SETTINGS = {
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
  debug: isDebug
};

let mainWindow = null;
let tray = null;
let trackerProc = null;
let musicProc = null;
let musicBuffer = '';
let cursorTimer = null;
let trackerBuffer = '';
let lastIgnoreState = true;
let lastCursorKey = '';
let autoHiddenByFullscreen = false;

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

const state = {
  ...DEFAULT_SETTINGS,
  hidden: false,
  fsmState: 'LOADING'
};

function sanitizeReminders(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && typeof r === 'object')
    .slice(0, 50)
    .map((r) => ({
      id: String(r.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      title: String(r.title || 'Reminder').trim().slice(0, 80) || 'Reminder',
      time: /^\d{2}:\d{2}$/.test(String(r.time || '')) ? String(r.time) : '09:00',
      repeat: ['once', 'daily', 'weekdays', '20m', '30m', '60m', '120m'].includes(r.repeat) ? r.repeat : 'once',
      enabled: r.enabled !== false,
      lastFiredKey: String(r.lastFiredKey || '')
    }));
}

function sanitizeSettings(patch = {}) {
  const out = {};
  if (typeof patch.onboardingDone === 'boolean') out.onboardingDone = patch.onboardingDone;
  if (typeof patch.autoStart === 'boolean') out.autoStart = patch.autoStart;
  if (typeof patch.fullscreenAutoHide === 'boolean') out.fullscreenAutoHide = patch.fullscreenAutoHide;
  if (typeof patch.scale === 'number' && Number.isFinite(patch.scale)) {
    out.scale = Math.max(0.5, Math.min(2.0, patch.scale));
  }
  if (typeof patch.opacity === 'number' && Number.isFinite(patch.opacity)) {
    out.opacity = Math.max(0.3, Math.min(1.0, patch.opacity));
  }
  if (typeof patch.batteryAlertEnabled === 'boolean') out.batteryAlertEnabled = patch.batteryAlertEnabled;
  if (typeof patch.batteryThreshold === 'number' && Number.isFinite(patch.batteryThreshold)) {
    out.batteryThreshold = Math.round(Math.max(5, Math.min(95, patch.batteryThreshold)));
  }
  if (typeof patch.weatherIntervalMin === 'number' && Number.isFinite(patch.weatherIntervalMin)) {
    out.weatherIntervalMin = Math.max(0, Math.min(180, Math.round(patch.weatherIntervalMin)));
  }
  if (typeof patch.reminderSoundEnabled === 'boolean') out.reminderSoundEnabled = patch.reminderSoundEnabled;
  if (Array.isArray(patch.reminders)) {
    out.reminders = sanitizeReminders(patch.reminders);
  }
  if (typeof patch.paused === 'boolean') out.paused = patch.paused;
  if (typeof patch.debug === 'boolean') out.debug = patch.debug;
  return out;
}

function getPublicSettings() {
  return {
    onboardingDone: state.onboardingDone,
    autoStart: state.autoStart,
    fullscreenAutoHide: state.fullscreenAutoHide,
    scale: state.scale,
    opacity: state.opacity,
    batteryAlertEnabled: state.batteryAlertEnabled,
    batteryThreshold: state.batteryThreshold,
    weatherIntervalMin: state.weatherIntervalMin,
    reminderSoundEnabled: state.reminderSoundEnabled,
    reminders: state.reminders,
    paused: state.paused,
    debug: state.debug
  };
}

function loadSavedSettings() {
  try {
    const file = settingsPath();
    if (!fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    Object.assign(state, sanitizeSettings(raw));
    if (isDebug) state.debug = true;
  } catch (_err) {}
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(getPublicSettings(), null, 2), 'utf8');
  } catch (_err) {}
}

function applyAutoStart() {
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(state.autoStart) });
  } catch (_err) {}
}

function weatherCodeLabel(code) {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 67) return 'Rainy';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Weather';
}

async function fetchWeatherSummary() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const geoRes = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    if (!geoRes.ok) throw new Error('geo failed');
    const geo = await geoRes.json();
    const lat = geo.latitude;
    const lon = geo.longitude;
    const city = geo.city || 'Your Area';
    if (typeof lat !== 'number' || typeof lon !== 'number') throw new Error('bad coords');

    const wRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code`,
      { signal: controller.signal }
    );
    if (!wRes.ok) throw new Error('weather failed');
    const wData = await wRes.json();
    const cur = wData.current || {};
    const temp = Math.round(cur.temperature_2m ?? 0);
    const hum = Math.round(cur.relative_humidity_2m ?? 0);
    const desc = weatherCodeLabel(Number(cur.weather_code ?? 0));
    return {
      ok: true,
      title: `${city} · ${temp}°C`,
      body: `${desc} · Humidity ${hum}%`
    };
  } catch (_err) {
    return { ok: false, title: 'Weather', body: 'Offline — check internet' };
  } finally {
    clearTimeout(timer);
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createTrayIcon() {
  const size = 32;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = (x - cx) / 13.5;
      const dy = (y - cy) / 13.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      let r = 0, g = 0, b = 0, a = 0;
      if (dist <= 1.0) {
        if (dist > 0.86) {
          r = 194; g = 65; b = 112; a = 255;
        } else {
          const t = y / size;
          r = Math.round(255 - t * 18);
          g = Math.round(166 - t * 48);
          b = Math.round(199 - t * 32);
          a = 255;
        }
        const lx = x - 11.5, ly = y - 14;
        const rx = x - 20.5, ry = y - 14;
        if (lx * lx + ly * ly < 4.5 || rx * rx + ry * ry < 4.5) {
          r = 68; g = 34; b = 52; a = 255;
        }
        if ((x - 10.7) * (x - 10.7) + (y - 13.2) * (y - 13.2) < 1.2 ||
            (x - 19.7) * (x - 19.7) + (y - 13.2) * (y - 13.2) < 1.2) {
          r = 255; g = 255; b = 255; a = 255;
        }
        const bx = (x - 16) / 6.5;
        const by = (y - 6.5) / 3.0;
        if (bx * bx + by * by < 0.7) {
          r = 255; g = 240; b = 246; a = 255;
        }
        const sx = (x - 16) / 4.2;
        const sy = y - (18.8 + (1 - Math.min(1, sx * sx)) * 2.0);
        if (Math.abs(sx) <= 1.0 && Math.abs(sy) < 0.85) {
          r = 120; g = 42; b = 74; a = 255;
        }
      }
      raw[idx] = r; raw[idx + 1] = g; raw[idx + 2] = b; raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
  return nativeImage.createFromBuffer(png);
}

function getDisplayMetrics() {
  const display = screen.getPrimaryDisplay();
  return {
    displayBounds: display.bounds,
    workArea: display.workArea,
    scaleFactor: display.scaleFactor
  };
}

function toggleUserHidden() {
  state.hidden = !state.hidden;
  autoHiddenByFullscreen = false;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (state.hidden) {
      mainWindow.hide();
    } else {
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
  }
  rebuildTrayMenu();
}

function pushSettings() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('settings-update', getPublicSettings());
}

function applySettingsPatch(patch) {
  const clean = sanitizeSettings(patch);
  const prevAutoStart = state.autoStart;
  const prevFsHide = state.fullscreenAutoHide;
  Object.assign(state, clean);

  if (state.autoStart !== prevAutoStart) applyAutoStart();
  if (!state.fullscreenAutoHide && prevFsHide && autoHiddenByFullscreen && !state.hidden) {
    autoHiddenByFullscreen = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
  }

  saveSettings();
  pushSettings();
  rebuildTrayMenu();
}

function sendCommand(cmd) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('command', cmd);
  }
}

async function resetAllData() {
  const res = await dialog.showMessageBox({
    type: 'warning',
    title: 'Reset Data',
    message: 'Sab settings aur reminders delete karein?',
    detail: 'Saved data (settings.json) delete ho jayega aur onboarding fresh start hoga.',
    buttons: ['Cancel', 'Reset Data'],
    defaultId: 0,
    cancelId: 0
  });
  if (res.response !== 1) return;

  try {
    const file = settingsPath();
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch (_err) {}

  Object.assign(state, DEFAULT_SETTINGS, { reminders: [] });
  applyAutoStart();
  pushSettings();
  rebuildTrayMenu();
  if (state.hidden) toggleUserHidden();
  sendCommand('replay-onboarding');
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: `Butterfly Companion — ${state.fsmState}`, enabled: false },
    { type: 'separator' },
    {
      label: 'Settings & Reminders...',
      click: () => {
        if (state.hidden) toggleUserHidden();
        sendCommand('open-settings');
      }
    },
    {
      label: state.paused ? 'Resume' : 'Pause',
      click: () => applySettingsPatch({ paused: !state.paused })
    },
    {
      label: state.hidden ? 'Show Companion' : 'Hide Companion',
      click: () => toggleUserHidden()
    },
    { type: 'separator' },
    { label: 'Glitch Teleport', click: () => sendCommand('glitch') },
    { label: 'Show Onboarding Again', click: () => sendCommand('replay-onboarding') },
    { label: 'Reset All Data...', click: () => { resetAllData(); } },
    { label: 'Open Messages Folder', click: () => shell.openPath(path.join(__dirname, 'src', 'messages')) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
}

function startWindowTracker() {
  if (process.platform !== 'win32') return;
  const scriptPath = path.join(__dirname, 'win-tracker.ps1');

  trackerProc = spawn(
    'powershell.exe',
    [
      '-NoProfile', '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath,
      '-ExcludePid', String(process.pid),
      '-ParentPid', String(process.pid),
      '-IntervalMs', '300'
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }
  );

  trackerBuffer = '';
  trackerProc.stdout.on('data', (chunk) => {
    trackerBuffer += chunk.toString('utf8');
    let nlIdx;
    while ((nlIdx = trackerBuffer.indexOf('\n')) !== -1) {
      const line = trackerBuffer.slice(0, nlIdx).trim();
      trackerBuffer = trackerBuffer.slice(nlIdx + 1);
      if (!line || line[0] !== '[') continue;
      try {
        const rawWindows = JSON.parse(line);
        if (!mainWindow || mainWindow.isDestroyed() || state.hidden) continue;
        const metrics = getDisplayMetrics();
        const originX = metrics.displayBounds.x;
        const originY = metrics.displayBounds.y;
        const dispW = metrics.displayBounds.width;
        const dispH = metrics.displayBounds.height;

        const windows = rawWindows.map((w) => {
          const dip = screen.screenToDipRect(null, {
            x: w.left, y: w.top, width: w.right - w.left, height: w.bottom - w.top
          });
          return {
            hwnd: w.hwnd,
            left: dip.x - originX,
            top: dip.y - originY,
            right: dip.x + dip.width - originX,
            bottom: dip.y + dip.height - originY,
            z: w.z,
            active: w.active,
            title: w.title
          };
        });

        if (state.fullscreenAutoHide) {
          const fg = windows.find((w) => w.active);
          const isFs = Boolean(
            fg && fg.left <= 2 && fg.top <= 2 && fg.right >= dispW - 2 && fg.bottom >= dispH - 2
          );
          if (isFs && !autoHiddenByFullscreen) {
            autoHiddenByFullscreen = true;
            mainWindow.hide();
            continue;
          } else if (!isFs && autoHiddenByFullscreen) {
            autoHiddenByFullscreen = false;
            mainWindow.showInactive();
            mainWindow.setAlwaysOnTop(true, 'screen-saver');
          }
        }

        mainWindow.webContents.send('windows-update', {
          windows,
          workArea: {
            x: metrics.workArea.x - originX,
            y: metrics.workArea.y - originY,
            width: metrics.workArea.width,
            height: metrics.workArea.height
          },
          displayBounds: { x: 0, y: 0, width: dispW, height: dispH }
        });
      } catch (_err) {}
    }
  });

  trackerProc.on('error', () => { trackerProc = null; });
  trackerProc.on('exit', () => { trackerProc = null; });
}

function stopWindowTracker() {
  if (trackerProc && !trackerProc.killed) {
    try { trackerProc.kill(); } catch (_err) {}
    trackerProc = null;
  }
}

function startMusicDetector() {
  if (process.platform !== 'win32') return;
  const scriptPath = path.join(__dirname, 'music-detector.ps1');
  if (!fs.existsSync(scriptPath)) return;

  musicProc = spawn(
    'powershell.exe',
    [
      '-NoProfile', '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath,
      '-IntervalMs', '350'
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }
  );

  musicBuffer = '';
  musicProc.stdout.on('data', (chunk) => {
    musicBuffer += chunk.toString('utf8');
    let nlIdx;
    while ((nlIdx = musicBuffer.indexOf('\n')) !== -1) {
      const line = musicBuffer.slice(0, nlIdx).trim();
      musicBuffer = musicBuffer.slice(nlIdx + 1);
      if (!line || line[0] !== '{') continue;
      try {
        const data = JSON.parse(line);
        if (!mainWindow || mainWindow.isDestroyed() || state.hidden || autoHiddenByFullscreen) continue;
        mainWindow.webContents.send('music-update', {
          playing: Boolean(data.playing),
          level: Number(data.level) || 0
        });
      } catch (_err) {}
    }
  });

  musicProc.on('error', () => { musicProc = null; });
  musicProc.on('exit', () => { musicProc = null; });
}

function stopMusicDetector() {
  if (musicProc && !musicProc.killed) {
    try { musicProc.kill(); } catch (_err) {}
    musicProc = null;
  }
}

function startCursorPoller() {
  if (cursorTimer) clearInterval(cursorTimer);
  cursorTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || state.hidden || autoHiddenByFullscreen) return;
    const pt = screen.getCursorScreenPoint();
    const { displayBounds } = getDisplayMetrics();
    const lx = pt.x - displayBounds.x;
    const ly = pt.y - displayBounds.y;
    const key = `${lx},${ly}`;
    if (key === lastCursorKey) return;
    lastCursorKey = key;
    mainWindow.webContents.send('cursor-update', { x: lx, y: ly });
  }, 33);
}

function fitWindowToPrimaryDisplay() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setBounds(getDisplayMetrics().displayBounds);
  lastCursorKey = '';
}

function createWindow() {
  const { displayBounds } = getDisplayMetrics();
  mainWindow = new BrowserWindow({
    x: displayBounds.x,
    y: displayBounds.y,
    width: displayBounds.width,
    height: displayBounds.height,
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    title: '',
    transparent: true,
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  mainWindow.setMenu(null);
  mainWindow.setMenuBarVisibility(false);
  mainWindow.on('page-title-updated', (e) => e.preventDefault());
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
  lastIgnoreState = true;
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed() || state.hidden) return;
    mainWindow.showInactive();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setBounds(displayBounds);
  });
  if (isDebug) mainWindow.webContents.openDevTools({ mode: 'detach' });
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.on('set-ignore-mouse', (_e, ignore) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const next = Boolean(ignore);
  if (next === lastIgnoreState) return;
  lastIgnoreState = next;
  if (next) mainWindow.setIgnoreMouseEvents(true, { forward: true });
  else mainWindow.setIgnoreMouseEvents(false);
});

ipcMain.on('set-focusable', (_e, focusable) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {

    if (focusable) {
      mainWindow.focus();
    }
  } catch (_err) {}
});

ipcMain.on('set-scale', (_e, scale) => applySettingsPatch({ scale }));
ipcMain.on('update-settings', (_e, patch) => applySettingsPatch(patch));

ipcMain.on('fsm-state-changed', (_e, nextState) => {
  if (state.fsmState === nextState) return;
  state.fsmState = nextState;
  if (tray) tray.setToolTip(`Butterfly Companion — ${state.fsmState}`);
  rebuildTrayMenu();
});

ipcMain.handle('get-init-data', () => ({ settings: getPublicSettings() }));
ipcMain.handle('fetch-weather', () => fetchWeatherSummary());
ipcMain.handle('reset-data', () => resetAllData());
ipcMain.on('quit-app', () => app.quit());

ipcMain.on('renderer-ready', () => {
  const metrics = getDisplayMetrics();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('windows-update', {
      windows: [],
      workArea: {
        x: metrics.workArea.x - metrics.displayBounds.x,
        y: metrics.workArea.y - metrics.displayBounds.y,
        width: metrics.workArea.width,
        height: metrics.workArea.height
      },
      displayBounds: { x: 0, y: 0, width: metrics.displayBounds.width, height: metrics.displayBounds.height }
    });
  }
  pushSettings();
});

app.whenReady().then(() => {
  loadSavedSettings();
  createWindow();

  tray = new Tray(createTrayIcon());
  tray.setToolTip('Butterfly Companion');
  rebuildTrayMenu();
  tray.on('double-click', () => sendCommand('wave'));

  try {
    globalShortcut.register('CommandOrControl+Shift+M', () => toggleUserHidden());
  } catch (_err) {}

  applyAutoStart();
  startWindowTracker();
  startMusicDetector();
  startCursorPoller();

  screen.on('display-metrics-changed', fitWindowToPrimaryDisplay);
  screen.on('display-added', fitWindowToPrimaryDisplay);
  screen.on('display-removed', fitWindowToPrimaryDisplay);
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => {
  if (cursorTimer) clearInterval(cursorTimer);
  stopWindowTracker();
  stopMusicDetector();
});
app.on('window-all-closed', () => app.quit());
