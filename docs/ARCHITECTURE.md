# Technical Architecture — SHADOW FIGHTER AI

## Directory Structure

```text
shadow-fighter-ai/
├── index.html                  # Semantic SPA shell with 7 screens + pause modal
├── README.md                   # Project overview & GitHub Pages deployment guide
├── .gitignore                  # Standard OS/IDE/temporary exclusions
├── docs/
│   └── ARCHITECTURE.md         # Internal design & computer-vision pipeline notes
├── css/
│   ├── main.css                # Design tokens, cyberpunk theme, accessibility modes
│   ├── screens.css             # Menu, Calibration, Result, Stats & Settings layouts
│   └── arena.css               # Combat HUD, health/energy bars, PiP sensor monitor
└── js/
    ├── main.js                 # Application controller & screen/calibration orchestration
    ├── core/
    │   ├── config.js           # Presets, AI difficulty profiles, landmark constants
    │   ├── storage.js          # Safe localStorage wrapper + ephemeral session stats
    │   ├── resourceLoader.js   # Promise-cached lazy CDN script loader
    │   └── audio.js            # Procedural Web Audio API SFX & synth music engine
    ├── vision/
    │   ├── webcamManager.js    # getUserMedia, device enumeration, luminance sampling
    │   ├── poseTracker.js      # MediaPipe Pose, EMA smoothing, adaptive frame skip
    │   └── gestureEngine.js    # Scale-invariant biomechanical + TF.js gesture classifier
    ├── game/
    │   ├── particlePool.js     # Pre-allocated object pool (particles, rings, texts)
    │   ├── fighter.js          # Fighter state machine & articulated cyber rendering
    │   ├── aiOpponent.js       # 4-tier AI decision & reactive defense engine
    │   └── gameEngine.js       # Fixed-cap loop, hit detection, reaction timer, HUD sync
    └── ui/
        ├── uiManager.js        # Screen router, focus management, HUD & toast updates
        ├── settingsUI.js       # Two-way settings & accessibility bindings
        └── statsUI.js          # KPI cards + lazy-loaded Chart.js visualizations
```

## Performance Optimizations for Low-End Hardware

1. **Adaptive Pose Frame Skipping:** `PoseTracker` measures rolling inference duration (`avgInferenceMs`). When inference exceeds 28 ms or 42 ms on older CPUs, `adaptiveSkip` automatically increases to process every 2nd or 3rd video frame while keeping the visual arena running smoothly.
2. **Zero-Allocation Particle Pool:** `ParticlePool` pre-allocates 260 particles, 24 shockwave rings, and 18 floating text slots at startup, preventing GC pauses during intense combos.
3. **TensorFlow.js Memory Hygiene:** Every tensor calculation in `GestureEngine` executes inside `tf.tidy()`, guaranteeing zero WebGL/CPU tensor leaks over long sessions.
4. **DPR Capping:** Canvas device pixel ratio is capped (`1.0` on Low, `1.25` on Medium, `2.0` on High) to prevent integrated GPUs from rendering excessive pixels on high-DPI laptop screens.
5. **Lazy Script Loading:** MediaPipe Pose, TensorFlow.js, and Chart.js are loaded on demand and memoized via `loadScriptOnce()`.

## Security & Privacy Guarantees

- **Zero Remote Telemetry:** Webcam video frames remain exclusively in local GPU/CPU memory inside the user's browser tab.
- **No `innerHTML` Injection:** All dynamic UI updates use `textContent` and `replaceChildren()`.
- **No Secrets:** Pure static front-end with zero credentials or API keys.
