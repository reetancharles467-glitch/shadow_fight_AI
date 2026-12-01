# SHADOW FIGHTER AI

> **"No Controller. No Keyboard. Become The Controller."**

A production-quality, cyberpunk browser-based fighting game controlled **100% by your real-time body movements** using a standard webcam, **MediaPipe Pose**, and **TensorFlow.js**. Runs entirely client-side with zero backend, zero build tools, and instant **GitHub Pages** deployment.

---

## 1. Project Overview

**SHADOW FIGHTER AI** transforms any laptop or desktop webcam into a full-body martial arts motion controller. Players enter a neon cyber-arena, calibrate their full-body stance, and battle a multi-tier AI opponent using real punches, blocks, jumps, leans, squats, and aerial overdrive specials.

Designed for **low-end 4GB RAM laptops, integrated GPUs, and budget webcams**, the engine incorporates adaptive frame skipping, EMA landmark smoothing, pre-allocated particle object pools, lazy-loaded CDN libraries, and configurable graphics/FPS presets.

---

## 2. Technology Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Structure** | HTML5 | Semantic multi-screen UI, accessible landmarks, Canvas & Video elements |
| **Styling** | CSS3 | Cyberpunk neon design system, responsive grids, High Contrast & Large Text accessibility |
| **Logic & Engine** | Vanilla JavaScript (ES Modules) | Game loop, fighter physics, AI state machine, Web Audio API synthesizer |
| **Computer Vision** | MediaPipe Pose (`@mediapipe/pose`) | 33-point real-time human skeletal landmark tracking |
| **Tensor Scoring** | TensorFlow.js (`@tensorflow/tfjs`) | Normalized biomechanical motion-energy & feature tensor scoring inside `tf.tidy()` |
| **Analytics Charts** | Chart.js (`chart.js`) | Lazy-loaded match accuracy, reaction time, and action distribution charts |
| **Audio** | Web Audio API | Zero-asset procedural combat sound effects and dynamic cyberpunk synth bassline |

---

## 3. Features

### Full-Body Webcam Combat Controls
| Body Movement | Combat Action | Mechanics |
| :--- | :--- | :--- |
| **Right Punch** | Heavy Strike | High-speed wrist extension & forward thrust attack |
| **Left Punch** | Quick Jab | Fast strike to build neural combos |
| **Fast Upward Punch** | **Uppercut** | Rising strike with cyan-purple arc & bonus damage |
| **Both Hands Up** | Cyber Block | Raises energy shield to reduce incoming melee damage |
| **Block → Punch (< 1s)** | **Counter Attack** | Lightning-fast shield-breaking punish strike |
| **Jump** | Aerial Dodge | Invulnerability window to evade strikes |
| **Jump + Kick Motion** | **Flying Kick** | Mid-air kinetic kick with high forward reach |
| **Lean Left / Right** | Evasive Dodge | Lateral slip to dodge enemy attacks |
| **Left Punch → Right Punch → Jump** | **Special Combo** | 3-step combo finisher burst |
| **Squat** | Power Charge | Rapidly fills Special Energy gauge with neon aura |
| **Jump + Punch** | **Overdrive Special** | High-damage unblockable aerial burst (requires >= 50% Energy) |
| **Hands Together at Chest (2s) → Push Forward** | **Shadow Cannon (Ultimate)** | Charges a growing blue-purple energy sphere and fires a massive plasma beam with camera shake, dynamic lighting, screen distortion, explosion, and 12s cooldown |

### Intelligent 4-Tier AI Opponent
- **Easy — Neon Initiate:** Slow reaction windows (560–840 ms), telegraphed attacks, minimal blocking.
- **Medium — Cyber Ronin:** Balanced defense, 2-hit combo chains, and basic counterattacks.
- **Hard — Phantom Enforcer:** Fast reactions, 3-hit combos, frequent dodges, and recovery punishes.
- **Nightmare — Omega Shadow:** Adaptive behavior reader, 4-hit combos, aggressive counterattacks, and Special bursts.

### Performance, Accessibility & UX
- **7 Complete Screens:** Main Menu, Full-Body Calibration, Gameplay Arena, Pause Modal, Match Result, Statistics Dashboard, Settings.
- **Granular Settings:** Graphics (`Low`/`Medium`/`High`), FPS Limit (`30`/`60`/`Unlimited`), Camera Quality (`360p`–`1080p`), Effects (`On`/`Off`), Particles (`Low`/`Medium`/`High`), Pose Smoothing, Mirror Camera, PiP Monitor, SFX & Music Volume, UI Scale.
- **Accessibility:** Full keyboard navigation across all menus, `Escape` pause/back, High Contrast mode, Large Text option, and ARIA live announcements.
- **Resilient Error Handling:** Friendly diagnostics for missing webcam, denied permissions, busy camera, insecure context, poor lighting, low tracking confidence, and slow-device throttling.
- **Score & Telemetry:** Tracks Wins, Losses, Win Rate, Combo Count, Strike Accuracy, Reaction Time (ms), Best Score, and Session Statistics.

---

## 4. How It Works

1. **Lazy Asset Loading (`js/core/resourceLoader.js`):** The Main Menu loads immediately with zero heavy ML downloads. When you enter Calibration, MediaPipe Pose and TensorFlow.js are lazy-loaded and cached in memory; Chart.js is only loaded when opening Statistics.
2. **Webcam & Lighting Diagnostics (`js/vision/webcamManager.js`):** Captures video at the chosen preset (`360p`–`1080p`) with automatic fallback if a camera rejects constraints, and samples frame luminance on a `32x24` offscreen buffer.
3. **Full-Body Calibration (`js/vision/poseTracker.js`):** Verifies that nose, shoulders, wrists, hips, knees, and ankles are inside the frame with >= 60% average confidence, then locks your neutral standing baseline (`hipY`, `shoulderY`, `centerX`, `torsoHeight`).
4. **Scale-Invariant Gesture Engine (`js/vision/gestureEngine.js`):** Normalizes wrist speeds, elbow/knee angles, hip vertical displacement, and torso tilt by torso height—making detection reliable regardless of player height or distance from the camera.
5. **Zero-GC Combat Loop (`js/game/gameEngine.js` & `js/game/particlePool.js`):** Renders articulated neon shadow fighters and pre-allocated particle/shockwave pools at your target FPS cap while tracking hits, combos, and reaction time.

---

## 5. GitHub Pages Deployment Steps

No build step, no `npm install`, and no backend server are required:

1. Create a new repository on GitHub (e.g., `shadow-fighter-ai`).
2. Upload all files and folders (`index.html`, `css/`, `js/`, `docs/`, `README.md`, `.gitignore`) to the repository's `main` branch.
3. Open **Settings → Pages** in your GitHub repository.
4. Under **Build and deployment → Source**, select **Deploy from a branch**.
5. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
6. Wait ~30–60 seconds and open your live `https://<username>.github.io/<repo>/` URL (HTTPS enables webcam permissions automatically).

---

## 6. Browser Requirements

- **Supported Browsers:** Google Chrome 90+, Microsoft Edge 90+, Mozilla Firefox 90+, Safari 15.4+ (macOS/iOS).
- **Hardware:** Any built-in or USB webcam (`360p` or higher); runs smoothly on 4GB RAM laptops with `Low` or `Medium` graphics presets.
- **Security Context:** Webcam access requires **HTTPS** (provided automatically by GitHub Pages) or `localhost`.
- **Network:** Internet connection required on first load to fetch MediaPipe Pose, TensorFlow.js, and Chart.js from jsDelivr CDN (cached by the browser thereafter).

---

## 7. Future Improvements

- **Local WebRTC Multiplayer:** Peer-to-peer 1v1 shadow combat between two players across browsers.
- **Custom Combo Training Dojo:** Guided slow-motion tutorials for chaining dodges into specials.
- **PWA Offline Mode:** Service Worker precaching of MediaPipe WASM/model binaries for offline play.
- **Multiple Cyber Arenas & Skins:** Unlockable neon fighter armor styles and stage themes tied to Nightmare rank milestones.

---

## License & Security Note

All processing executes 100% locally inside your browser. **Zero video frames, pose coordinates, or personal data ever leave your device.** No API keys or secrets are stored in this repository.
