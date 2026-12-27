<div align="center">

# Butterfly Companion — Offline 3D VRM Desktop Companion

**Lightweight, 100% offline 3D desktop companion powered by pure math, physics, CoreAudio beat detection & a Finite State Machine — zero AI/LLM required.**

![Electron](https://img.shields.io/badge/Electron-35-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.172-EC4899?style=for-the-badge&logo=threedotjs&logoColor=white)
![Three--VRM](https://img.shields.io/badge/%40pixiv%2Fthree--vrm-3.3-8B5CF6?style=for-the-badge)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=for-the-badge&logo=windows&logoColor=white)
![Offline](https://img.shields.io/badge/Offline-Zero%20AI%2FLLM-10B981?style=for-the-badge)
![FPS](https://img.shields.io/badge/Capped-30%20FPS-F59E0B?style=for-the-badge)
![CI](https://img.shields.io/github/actions/workflow/status/Rahuljaycoll/butterfly-companion/ci.yml?branch=main&style=for-the-badge&label=CI)

[Quick Start](#quick-start-windows) · [Features](#features) · [Controls](#controls) · [Graphical Architecture](ARCHITECTURE.md)

</div>

---

## Features

| Feature | What It Does |
| :--- | :--- |
| **Smart Click-Through Overlay** | Always-on-top transparent window — clicks pass right through to Chrome, VS Code, or Explorer when not hovering the model. |
| **Drag & Drop onto Any Tab** | Carry her near any open window/tab titlebar — a glowing **pink-white snap guide line** appears and releasing seats her cleanly on that edge (auto-teleport won't steal her away). |
| **Music Mode (Neon Wings + Headphones)** | Plays **any audio** on Windows (Chrome, YouTube, Spotify, VLC, local player) → **neon cyan-magenta butterfly wings**, **glowing headphones**, and **floating music notes** animate to the live beat while she **glides slowly & smoothly (`<= 135 px/s`)** behind your cursor. |
| **Glitch Teleport** | Teleports cleanly onto the smallest visible floating tab/popup (never into empty space). |
| **Zero-Repeat Shuffle Bags** | 20 seated gestures, 20 seated expressions, 500 sit messages, 50 drag messages, 50 pain messages & 30 reaction messages — every item plays once before auto-refilling. |
| **Clean 2-Tab Settings & Reminders** | Glassmorphic 4-sided fade-mask popup opened `10px` right of character:<br>**Setting:** Start with Windows, Auto-Hide Fullscreen, Size (`0.5x–2.0x`), Opacity (`30%–100%`), Battery Alert (`5–95%`, notifies on **every 1% drop**), Weather Every, **Reset All Data**, and **Quit**.<br>**Reminder:** Add, toggle & delete reminders (`Once / Daily / Weekdays / Every 30m / Every 1h`) with soft Web Audio chime. |
| **Unified Top-of-Head Bubbles** | Speech bubbles and notifications share the same clean normal-weight rounded style above her head (suppressed automatically during onboarding). |
| **One-Time Onboarding** | Smooth close-up welcome wizard with popup-only particle shatter/assemble; skipped automatically on restarts. |

> Dive into the color-coded Mermaid flowcharts in **[ARCHITECTURE.md](ARCHITECTURE.md)** to see how every module connects!

---

## Quick Start (Windows)

```bash
npm install
npm start
```

Or simply double-click **`start.bat`** (clears `ELECTRON_RUN_AS_NODE` automatically).

```bash
# Debug overlays (taskbar floor, window edges, live FSM HUD)
npm run start:debug

# Syntax check all modules
npm run check

# Run automated unit tests (Node built-in test runner)
npm test
```

---

## Controls

| Action | Result |
| :--- | :--- |
| **Hover** | Stops walking, tracks cursor with eyes/head, pauses idle timers for `5s` |
| **Drag & Drop** | Carry across the screen; release near any visible tab edge to seat her there |
| **Single Click** | Wave + happy expression |
| **3x Rapid Click** | Angry reaction + warning message |
| **Double Click** | Happy jump |
| **Head-Pat** | Gently rub cursor left/right over her head |
| **Right-Click Character** | Open **Setting \| Reminder** popup |
| **`Ctrl + Shift + M`** | Global shortcut to Hide / Show companion |

---

## Stopping & Resetting Data

- **Stop / Quit:** Right-click character → **`Setting`** tab → **`Stop Companion` → `Quit`** *(or System Tray `^` → pink icon → **`Quit`**)*.
- **Reset All Data:** Right-click character → **`Setting`** tab → **`Reset All Data` → `Reset`** *(or System Tray → **`Reset All Data...`**)* — deletes `%APPDATA%\butterfly-companion\settings.json` and restarts fresh onboarding.

---

## Customization

- **Swap 3D Model:** Replace `src/assets/monika.vrm` with any VRM 1.0 or 0.x character.
- **Edit Dialogue:** Update arrays in `src/messages/{drag,pain,sit,kungfu}.js`.
- **Edit Seated Animations:** Customize poses & morphs in `src/sit/gestures.js` and `src/sit/expressions.js`.
- **Tune Music Wings & Speed:** Adjust size/colors in `src/effects/music-mode.js` and `MAX_MUSIC_FLY_SPEED` in `src/effects/music-follow.js`.

---

## Assets & Model Licensing

- The included `src/assets/monika.vrm` file is bundled for demo/personal preview only. Before redistributing or publishing derivatives, verify the model's original VRoid/creator license or replace it with your own VRM 1.0/0.x model.
- Source code is licensed under the [MIT License](LICENSE).

---

## Tech Stack

- **Electron** (`^35.0.0`) — Transparent Windows `toolbar` overlay, tray, IPC
- **Three.js** (`^0.172.0`) — WebGL renderer, procedural wings & headphones
- **`@pixiv/three-vrm`** (`^3.3.3`) — VRM 1.0 / 0.x humanoid rigging & expressions
- **PowerShell + Win32 / CoreAudio** — `win-tracker.ps1` (window bounds) & `music-detector.ps1` (live audio peak)
