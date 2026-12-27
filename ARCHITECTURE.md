# Architecture & How It Works

![Electron](https://img.shields.io/badge/Electron-35-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.172-EC4899?style=for-the-badge&logo=threedotjs&logoColor=white)
![Three--VRM](https://img.shields.io/badge/%40pixiv%2Fthree--vrm-3.3-8B5CF6?style=for-the-badge)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=for-the-badge&logo=windows&logoColor=white)
![Offline](https://img.shields.io/badge/100%25%20Offline-Zero%20AI%2FLLM-10B981?style=for-the-badge)

This visual guide explains how the **3D VRM Desktop Companion** works under the hood using pure math, physics, a Finite State Machine (FSM), CoreAudio beat detection, and procedural VRM animations.


---

## 1. System Architecture

The app splits into **four color-coded layers** connected through a safe `contextBridge` IPC layer (`preload.js`):

```mermaid
flowchart LR
    classDef os fill:#0F172A,stroke:#38BDF8,stroke-width:2px,color:#E0F2FE
    classDef main fill:#1E1B4B,stroke:#8B5CF6,stroke-width:2px,color:#EDE9FE
    classDef bridge fill:#3B0764,stroke:#F472B6,stroke-width:2px,color:#FCE7F3
    classDef rend fill:#064E3B,stroke:#34D399,stroke-width:2px,color:#D1FAE5
    classDef fx fill:#500724,stroke:#FB7185,stroke-width:2px,color:#FFE4E6

    subgraph OS["Windows OS Layer"]
        W32["win-tracker.ps1\nWin32 + DWM Bounds"]:::os
        AUD["music-detector.ps1\nCoreAudio Peak Meter"]:::os
        FS["settings.json\nuserData Persistence"]:::os
        MET["Open-Meteo + ipapi.co\nOptional Weather API"]:::os
    end

    subgraph MAIN["Electron Main Process (main.js)"]
        WIN["Overlay Window\ntype: toolbar, alwaysOnTop"]:::main
        TRAY["System Tray\n& Ctrl + Shift + M"]:::main
        POLL["Cursor Poller (33ms)\nWindow & Music Pipes"]:::main
        IPC_M["IPC Handlers\nsettings, weather, reset, quit"]:::main
    end

    BRIDGE["preload.js\ncontextBridge IPC"]:::bridge

    subgraph REND["Renderer Process (src/)"]
        APP["app.js\nThree.js + 30 FPS Loop"]:::rend
        FSM["fsm.js\n11-State FSM"]:::rend
        PHY["physics.js\nGravity + Occlusion + Snap"]:::rend
        ANIM["animator.js\nVRM Bones & Morphs"]:::rend
        BAG["utils/shuffle-bag.js\nZero-Repeat Random"]:::rend
        ALERTS["services/alerts.js\nBattery, Weather, Reminders"]:::rend
        UI["ui/\nOnboarding, Settings, Bubbles"]:::fx
        MUSIC["effects/\nNeon Wings, Headphones, Flight"]:::fx
    end

    W32 -- "JSON rects (300ms)" --> POLL
    AUD -- "playing + level (350ms)" --> POLL
    POLL --> IPC_M
    FS <--> IPC_M
    MET -. "interval" .-> IPC_M
    WIN <--> TRAY
    IPC_M <--> BRIDGE
    BRIDGE <--> APP
    APP --> FSM
    APP --> PHY
    APP --> ANIM
    APP --> UI
    APP --> ALERTS
    APP --> MUSIC
    FSM --> PHY
    FSM --> BAG
    APP --> BAG
```

| Layer | Color | Files | Responsibility |
| :--- | :---: | :--- | :--- |
| **OS Bridges** | Cyan | `win-tracker.ps1`, `music-detector.ps1` | Reads visible window titlebars (Per-Monitor V2 DPI, z-order) & live CoreAudio playback peak levels across every browser/player. |
| **Main Process** | Violet | `main.js`, `start.bat` | Creates click-through `toolbar` overlay, manages tray, global shortcut, auto-start, fullscreen hide, `settings.json`, quit & reset. |
| **Safe Bridge** | Pink | `preload.js` | Exposes strictly scoped `window.companion` IPC APIs (`contextIsolation: true`, `nodeIntegration: false`). |
| **Core Engine** | Emerald | `src/app.js`, `src/fsm.js`, `src/physics.js`, `src/animator.js`, `src/utils/shuffle-bag.js`, `src/services/alerts.js` | Three.js 30 FPS WebGL loop, FSM logic, gravity, occlusion, drag-to-tab snapping, bone/expression poses, shuffle bags & alerts. |
| **UI & Music FX** | Rose | `src/ui/*`, `src/effects/*` | Onboarding wizard, particle shatter/assemble, 2-tab `Setting \| Reminder` panel, top-of-head bubbles, neon wings & headphones. |

---

## 2. Startup & Per-Frame Execution Loop

```mermaid
sequenceDiagram
    autonumber
    participant M as main.js
    participant R as src/app.js
    participant S as settings.json
    participant P as PowerShell Trackers

    rect rgb(30, 27, 75)
        M->>S: loadSavedSettings()
        M->>R: Create toolbar overlay (showInactive + click-through)
        M->>P: Spawn win-tracker.ps1 (300ms) & music-detector.ps1 (350ms)
        R->>M: getInitData()
        M-->>R: Settings (onboardingDone, scale, opacity, reminders...)
        R->>R: Load src/assets/monika.vrm + attach neon wings & headphones
    end

    alt First Launch (onboardingDone = false)
        rect rgb(80, 7, 36)
            R->>R: Enter INTRO (big face -> slide left -> Onboarding Wizard)
            R->>R: Suppress all alerts & notifications during INTRO
            R->>M: On Start -> updateSettings({ onboardingDone: true })
        end
    else Restart (onboardingDone = true)
        rect rgb(6, 78, 59)
            R->>R: Enter IDLE directly on taskbar
        end
    end

    loop Every frame (30 FPS cap)
        P-->>M: windows-update & music-update
        M-->>R: Forward DIP window rects, cursor, audio peak
        R->>R: updateClickThrough() (hitbox + raycast)
        R->>R: musicFlight / fsm.update(dt) / musicMode.update(dt)
        R->>R: animator.update(dt) (bones, blink, lookAt, expressions)
        R->>R: Render WebGL + glitch/drag-guide canvas + bubbles/alerts
    end
```

---

## 3. Finite State Machine (FSM)

All behavior runs on deterministic math and weighted timers inside `src/fsm.js`:

```mermaid
stateDiagram-v2
    classDef boot fill:#3B0764,stroke:#E879F9,stroke-width:2px,color:#FAE8FF
    classDef idle fill:#064E3B,stroke:#34D399,stroke-width:2px,color:#D1FAE5
    classDef sit fill:#0C4A6E,stroke:#38BDF8,stroke-width:2px,color:#E0F2FE
    classDef drag fill:#78350F,stroke:#FBBF24,stroke-width:2px,color:#FEF3C7
    classDef fx fill:#831843,stroke:#FB7185,stroke-width:2px,color:#FFE4E6
    classDef danger fill:#7F1D1D,stroke:#F87171,stroke-width:2px,color:#FEE2E2

    [*] --> INTRO : First launch
    [*] --> IDLE : Restart
    INTRO --> IDLE : Click Start

    IDLE --> WALK : Random timer (4.5-11.5s)
    WALK --> IDLE : Reached target X
    IDLE --> GLITCH_TELEPORT : Visible tab open
    IDLE --> SIT_TASKBAR : 60s untouched

    IDLE --> DRAGGED : Hold + drag (>5px)
    WALK --> DRAGGED : Hold + drag (>5px)
    SIT_WINDOW --> DRAGGED : Hold + drag (>5px)
    SIT_TASKBAR --> DRAGGED : Hold + drag (>5px)

    DRAGGED --> SIT_WINDOW : Drop near tab edge (locked)
    DRAGGED --> FALLING : Drop in empty air

    FALLING --> SIT_WINDOW : Land on window edge
    FALLING --> LAND_PAIN : Hard fall (non-soft)
    FALLING --> IDLE : Soft taskbar land
    LAND_PAIN --> IDLE : Recover (2.0s)

    GLITCH_TELEPORT --> SIT_WINDOW : Smallest visible tab
    GLITCH_TELEPORT --> FALLING : Tab closed mid-glitch

    SIT_WINDOW --> FALLING : Tab closed / occluded
    SIT_WINDOW --> GLITCH_TELEPORT : Only if not user-placed

    IDLE --> INTERACT : Click / 2x Click / Head-Pat / 3x Click
    SIT_WINDOW --> INTERACT : Click / Head-Pat / 3x Click
    INTERACT --> IDLE : Standing return
    INTERACT --> SIT_WINDOW : Seated return

    class INTRO boot
    class IDLE,WALK idle
    class SIT_WINDOW,SIT_TASKBAR sit
    class DRAGGED,FALLING drag
    class GLITCH_TELEPORT,INTERACT fx
    class LAND_PAIN danger
```

### Quick Behavior Highlights
- **Hover Lock:** Hovering stops `WALK`, enables eye/head cursor tracking, and pauses idle timers for `5s`.
- **No Auto-Teleport Into Air:** Teleports only when a real visible tab/popup exists (picks **smallest area** popup after `3s` idle).
- **Manual Tab Lock:** Dragging her onto a tab sets `manualPlaceHwnd`, so auto-teleport never steals her away.
- **No Auto-Fall:** Never falls off a tab on her own unless you drag her, close/minimize the tab, or trigger Glitch Teleport.

---

## 4. Music Mode: Neon Butterfly Wings, Headphones & Slow Flight

Whenever **any audio plays on Windows** (browser, YouTube, Spotify, VLC, local player), `music-detector.ps1` detects the live CoreAudio peak level and activates Music Mode:

```mermaid
flowchart LR
    classDef audio fill:#0C4A6E,stroke:#22D3EE,stroke-width:2px,color:#CFFAFE
    classDef detect fill:#1E1B4B,stroke:#A78BFA,stroke-width:2px,color:#EDE9FE
    classDef wings fill:#500724,stroke:#F472B6,stroke-width:2px,color:#FCE7F3
    classDef fly fill:#064E3B,stroke:#34D399,stroke-width:2px,color:#D1FAE5
    classDef land fill:#78350F,stroke:#FBBF24,stroke-width:2px,color:#FEF3C7

    SRC["Any Windows Audio\nChrome / YouTube / Spotify / VLC"]:::audio
    METER["music-detector.ps1\nIAudioMeterInformation (350ms)"]:::detect
    HYST{"Peak > 0.015\nfor 2 ticks?"}:::detect

    WINGS["music-mode.js\nNeon Butterfly Wings\n(0.80x0.72 upper, 0.54x0.54 lower)"]:::wings
    HP["music-mode.js\nNeon Headphones\n+ Pulsing Rings & Floating Notes"]:::wings
    FLIGHT["music-follow.js\nSlow Cursor Follow\nMAX_SPEED = 135 px/s"]:::fly
    POSE["animator.js\nAiry Floating Pose\n+ Beat Head Bob"]:::fly
    SOFT["Music Stops (3.2s hold)\nFade out + Soft Pain-Free Land"]:::land

    SRC --> METER --> HYST
    HYST -- "playing: true + level" --> WINGS
    HYST -- "playing: true + level" --> HP
    HYST -- "playing: true + level" --> FLIGHT --> POSE
    HYST -- "playing: false" --> SOFT
```

- **Hard Speed Ceiling (`135 px/s`):** Even if you whip the cursor across the entire monitor in milliseconds, she always glides **slowly, dreamily, and smoothly** behind it.
- **No Pain on Music Stop:** When audio ends, wings & headphones fade out over ~`0.5s` and she floats gently down to the taskbar with `softLand: true` (zero `LAND_PAIN`).

---

## 5. Smart Click-Through & Drag-to-Tab Pipeline

```mermaid
flowchart TD
    classDef input fill:#1E293B,stroke:#94A3B8,stroke-width:2px,color:#F1F5F9
    classDef pass fill:#064E3B,stroke:#34D399,stroke-width:2px,color:#D1FAE5
    classDef cap fill:#500724,stroke:#FB7185,stroke-width:2px,color:#FFE4E6
    classDef snap fill:#3B0764,stroke:#C084FC,stroke-width:2px,color:#F3E8FF

    CUR["Cursor (px, py)"]:::input --> LOCK{"Dragging, pointer down,\nor over popup?"}:::input
    LOCK -- "Yes" --> CAP["Capture Input\nsetIgnoreMouseEvents(false)"]:::cap
    LOCK -- "No" --> HIT{"Live body hitbox\nor Three.js raycast?"}:::input
    HIT -- "Yes" --> CAP
    HIT -- "No" --> PASS["Click-Through\nsetIgnoreMouseEvents(true, forward)"]:::pass

    CAP --> DRAG["While Dragged"]:::snap
    DRAG --> FIND["findDropWindow(feetX, feetY, cursorY)"]:::snap
    FIND --> OCC{"Unoccluded edge?\nwidth >= 120px"}:::snap
    OCC -- "Yes" --> GUIDE["Glowing Pink Snap Line\n+ White Seat Dot"]:::cap
    OCC -- "No" --> FREE["Free Air (gravity on drop)"]:::pass
    GUIDE --> SEAT["Release -> snapToWindow()\nmanualPlaceHwnd lock\nState = SIT_WINDOW"]:::snap
```

- Works whether you pick her up by her **feet/skirt** (`feetY`) or her **head/shoulders** (`cursorY`).
- Z-order occlusion check prevents snapping through a foreground app onto a hidden background window.

---

## 6. Seated Life: Staggered Timing & Zero-Repeat Shuffle Bags

```mermaid
flowchart LR
    classDef start fill:#0C4A6E,stroke:#38BDF8,stroke-width:2px,color:#E0F2FE
    classDef bag fill:#3B0764,stroke:#E879F9,stroke-width:2px,color:#FAE8FF
    classDef play fill:#064E3B,stroke:#34D399,stroke-width:2px,color:#D1FAE5
    classDef pause fill:#78350F,stroke:#FBBF24,stroke-width:2px,color:#FEF3C7

    SIT["Enter SIT_WINDOW / SIT_TASKBAR"]:::start --> INIT["First Gesture: 2.5-4.5s\nFirst Expression: 3.5-6.0s"]:::start
    INIT --> LOCK{"Hover / 5s Track?"}:::pause
    LOCK -- "Yes" --> HOLD["Pause Timers"]:::pause
    LOCK -- "No" --> POP["Pop from Shuffle Bag\n(shuffle-bag.js)"]:::bag
    POP --> EMPTY{"Bag Empty?"}:::bag
    EMPTY -- "Yes" --> REFILL["Fisher-Yates Reshuffle\nNo boundary repeat"]:::bag
    EMPTY -- "No" --> RUN["Play + Stagger >= 2.2s\nShow Sit Message (5s)"]:::play
    REFILL --> RUN
```

| Pool | File | Items | Timing / Behavior |
| :--- | :--- | :---: | :--- |
| Seated hand gestures | `src/sit/gestures.js` | **20** | Every `5.5–10.0s`, zero repeat until all 20 complete |
| Seated expressions | `src/sit/expressions.js` | **20** | Every `6.5–12.0s`, zero repeat until all 20 complete |
| Sit messages | `src/messages/sit.js` | **500** | Normal weight (`400`), `5s`, zero repeat until all 500 complete |
| Drag messages | `src/messages/drag.js` | **50** | Cycles every `5s` while held, zero repeat |
| Pain messages | `src/messages/pain.js` | **50** | Shown on hard fall (`5s`), zero repeat |
| 3x-click reactions | `src/messages/kungfu.js` | **30** | Angry pose + warning (`4.5s`), zero repeat |

---

## 7. Settings, Reminders, Battery Alerts & Data Reset

```mermaid
flowchart TD
    classDef ui fill:#500724,stroke:#FB7185,stroke-width:2px,color:#FFE4E6
    classDef store fill:#1E1B4B,stroke:#818CF8,stroke-width:2px,color:#E0E7FF
    classDef svc fill:#0C4A6E,stroke:#38BDF8,stroke-width:2px,color:#E0F2FE
    classDef out fill:#064E3B,stroke:#34D399,stroke-width:2px,color:#D1FAE5

    OPEN["Right-Click Character\nor Tray Menu"]:::ui --> PANEL["2-Tab Glass Panel\n(10px right of character)"]:::ui
    PANEL --> SET["Setting Tab\nStart w/ Windows, Auto-Hide FS,\nSize, Opacity, Battery Alert %,\nWeather Every, Reset All Data, Quit"]:::ui
    PANEL --> REM["Reminder Tab\nEmpty: + Create Reminder\nAdd / Toggle / Delete / Time / Repeat"]:::ui

    SET --> STORE["store.js -> main.js\n-> settings.json"]:::store
    REM --> STORE
    STORE --> ALERTS["services/alerts.js\nSuppressed during INTRO"]:::svc
    ALERTS --> BAT["Battery Watcher (5-95%)\nFires every 1% drop below target\nNo slider round-trip spam"]:::svc
    ALERTS --> WEA["Weather Interval\nOpen-Meteo IPC"]:::svc
    ALERTS --> RM["Reminder Checker (15s)\nonce / daily / weekdays / 30m / 60m"]:::svc
    BAT --> NOTIF["Top-of-Head Bubble\nSame style as speech bubble\nNormal weight (400) + 5s + Chime"]:::out
    WEA --> NOTIF
    RM --> NOTIF
```

---

## 8. Windows 11 Frameless Transparent Overlay Fix

Toggling `setFocusable(true/false)` or calling `blur()` on a standard `frame: false, transparent: true` Electron window causes Windows 11 DWM to repaint a native white-blue caption strip (`1536×23`, `maxRGB=253`) across the top edge.

This project prevents that permanently:
- `type: 'toolbar'` (Win32 `WS_EX_TOOLWINDOW` — no native caption frame)
- `frame: false`, `transparent: true`, `thickFrame: false`, `roundedCorners: false`, `title: ''`
- `focusable: true`, `show: false`, then `showInactive()` on `ready-to-show`
- `setMenu(null)`, `setMenuBarVisibility(false)`, `page-title-updated` prevented
- `setIgnoreMouseEvents(true, { forward: true })` for seamless click-through
- `set-focusable` IPC calls **only** `focus()` when opening Settings — **never** `setFocusable()` or `blur()`

---

## 9. Project Directory Map

```text
butterfly-companion/
├── .github/
│   └── workflows/
│       └── ci.yml            # GitHub Actions CI (syntax check + unit tests)
├── main.js                   # Electron main process, tray, IPC, window/cursor/music pipes
├── preload.js                # Safe contextBridge IPC wrapper
├── win-tracker.ps1           # Win32/DWM window bounds tracker (Windows)
├── music-detector.ps1        # CoreAudio live audio/beat detector (Windows)
├── start.bat                 # Windows launcher (safe relative path + clears ELECTRON_RUN_AS_NODE)
├── package.json              # Scripts & dependencies (electron, three, @pixiv/three-vrm)
├── package-lock.json         # Locked dependency versions
├── LICENSE                   # Open-source license
├── .gitignore                # Clean Node/Electron/Windows ignore rules
├── README.md                 # Colorful open-source quick start guide
├── ARCHITECTURE.md           # This visual technical guide
├── tests/                    # Automated Node unit tests (npm test)
│   ├── alerts.test.mjs       # Battery (every 1% drop), onboarding block & interval reminders
│   ├── physics-fsm.test.mjs  # Drag-to-tab snapping, sit timing stagger & shuffle bags
│   └── music-flight.test.mjs # Speed clamp (135 px/s max) & 3s idle roaming
└── src/
    ├── index.html            # Transparent overlay shell + importmap
    ├── styles.css            # Normal-weight bubbles, alerts, frosted ice-glass Settings UI
    ├── app.js                # Three.js scene, VRM loader, raycaster, 30 FPS main loop
    ├── fsm.js                # 11-state Finite State Machine
    ├── physics.js            # Gravity, window edges, occlusion, drag-to-tab snapping
    ├── animator.js           # Procedural VRM poses, blinking, lookAt, aerial flight pose
    ├── assets/
    │   └── monika.vrm        # 3D VRM character model
    ├── effects/
    │   ├── music-mode.js     # Neon butterfly wings, sparkles, headphones & floating notes
    │   └── music-follow.js   # Slow cursor follow (135 px/s max) + 3s idle roaming
    ├── messages/
    │   ├── drag.js           # 50 messages while dragged
    │   ├── pain.js           # 50 messages on hard landing
    │   ├── sit.js            # 500 messages while seated
    │   └── kungfu.js         # 30 messages on 3x rapid body clicks
    ├── sit/
    │   ├── gestures.js       # 20 seated hand/arm gestures
    │   └── expressions.js    # 20 seated composite VRM expressions
    ├── services/
    │   └── alerts.js         # Battery (every 1% drop), weather & reminder scheduler
    ├── settings/
    │   └── store.js          # Reactive persistent settings store
    ├── ui/
    │   ├── onboarding.js     # One-time 3-step welcome wizard
    │   ├── particles.js      # Popup-only Canvas 2D shatter/assemble transitions
    │   ├── settings-panel.js # 2-tab Setting | Reminder popup (quick presets, Reset & Quit)
    │   └── notifications.js  # Top-of-head alert bubble + Web Audio chime
    ├── utils/
    │   └── shuffle-bag.js    # Fisher-Yates zero-repeat random bag
    └── vendor/
        └── three/
            ├── loaders/
            │   └── GLTFLoader.js           # Vendored Three.js GLTF/VRM loader
            └── utils/
                └── BufferGeometryUtils.js  # Vendored geometry helper
```
