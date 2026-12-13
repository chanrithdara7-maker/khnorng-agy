# ហនុមាន · Hanuman at Khnorng Phsar (`khnorng-agy`)

A playable Three.js 3D open-world exploration & aerial flight game and interactive 3D film set over Cambodia's painted **Khnorng Phsar** mountain ridges, scored with an original **Vanthan (ASEAN Music Showcase 2021)**-inspired Cambodian fusion soundtrack (*Boung Soung Above Khnorng Phsar*).

## Play the Game

- **Desktop / GitHub Pages:** Open [`index.html`](index.html) (or enable GitHub Pages on the `main` branch root `/` to play directly in any browser with zero setup!).
- **Mobile / Installable PWA:** Play directly on phones & tablets at [https://chanrithdara7-maker.github.io/khnorng-agy/mobile.html](https://chanrithdara7-maker.github.io/khnorng-agy/mobile.html) (or open [`mobile.html`](mobile.html) locally).
- **Local Server:**
  ```bash
  npm run serve
  # Desktop: http://localhost:8080/
  # Mobile:  http://localhost:8080/mobile.html
  ```

### Real Physics, Walking, Hover-Stop & Seamless Flight

Hanuman obeys real grounded & aerial physics across the entire 3.3 km painted Khnorng Phsar mountain range:
- **Stop When Idle (`0 m/s`):** Releasing movement controls brings Hanuman to a complete stop — **standing cleanly on his feet (`STANDING`)** on the ground or braking smoothly with aerodynamic drag into an upright heroic **mid-air hover (`HOVERING`)** in the sky. No unwanted auto-movement unless you explicitly toggle optional **Auto-Fly (`C`)**!
- **Bipedal Walking, Sprinting & Slope Physics:** Start grounded right on **Start Rock** and explore trails on foot with terrain-aligned IK footsteps, uphill/downhill slope speed scaling, dynamic ground shadows, footstep audio, and natural **gravity sliding** down steep cliffs (`> 47°`).
- **Gravity Jumping & Double-Jump Takeoff:** Jump across ridges and boulders under real gravity (`22 m/s²`) with landing squash and impact audio; press **Jump (`Space` / `JUMP`)** a second time mid-air — or tap **`E` / `Fly`** anytime — to launch seamlessly into 360° hover-flight.
- **Seamless Landing Anywhere:** Descend onto terrain (`Q` / `Ctrl` on desktop, `▼` on mobile) or tap **`E` / `Land`** to drop smoothly under gravity and touch down onto your feet on any peak, valley, or rock.

### Game Modes (Zero End-Game Lock!)
1. **Play & Explore (Primary Open World):** Start standing on Start Rock with full freedom to walk, run, jump, hover, and soar across the entire 3.3 km painted Khnorng Phsar environment. Discover **40 Golden Angkor Sky Rings** (22 ridge trail gates + 18 outer mountain spirit rings), look around freely with **Right-Click + Drag** or pinned **360° Orbit Camera (`V`)**, and use the **Warp** menu to jump directly to any peak (`Start Rock`, `Valley Pass`, and `Far Summit` place you grounded on foot; `High Clouds`, `West Valley`, `East Ridge`, and `North Peaks` place you hovering mid-air).
2. **Ridge Gate Run:** Guided 22-gate run along the summit trail with up to a **×5 combo**, Perfect Center (`+75`) & Barrel-Roll Spin Trick (`+100`) bonuses. Reaching the Far Summit celebrates your score with a non-blocking banner and **seamlessly keeps you flying into Open World Exploration** (where you can immediately hover-stop or land and walk)!
3. **3D Film Mode:** Watch the original 30-second choreographed flight in real-time WebGL with interactive drag-to-orbit & scroll-to-zoom controls and the Vanthan score.

### Desktop Controls

| Control | Action |
| --- | --- |
| `WASD` or Arrow Keys | Walk / turn on ground (`W`/`S` forward/back, `A`/`D` turn) or fly & steer in air — **release to stop cleanly (`STANDING` / `HOVERING`)** |
| `Space` | On ground: **Physics Jump** (press again mid-air for **Double-Jump Takeoff**). In air: hold to **Ascend** cleanly |
| `Q` or `Ctrl` | In air: hold to **Descend** smoothly — touching terrain lands Hanuman automatically onto his feet |
| `Shift` | On ground: **Sprint / Run**. In air: **Barrel-Roll Spin Boost** (and faster sprint-flight) |
| `E` or `Fly`/`Land` button | Instant **Take Off** into mid-air hover-flight, or **Drop to Land** smoothly under gravity |
| `C` or `Auto-Fly` button | Toggle optional **Auto-Fly** (`Auto-Fly: Off` by default so Hanuman stops when idle; `Auto-Fly: On` for classic continuous forward cruise) |
| Move Mouse (Hover Aim) | Steers turn & pitch smoothly while flying in the sky (toggle anytime with `G` or `Mouse: On/Off`; never forces movement while standing or hovering idle) |
| Left-Click | On ground: **Jump**. In air: **Barrel-Roll Spin Boost** (or left-drag to orbit when pinned 360° Orbit Camera is active) |
| Right-Click + Drag | Temporary **360° Orbit Look-Around** in both grounded & airborne Open World (release to return smoothly to Chase; Gate Run right-click triggers Spin Boost) |
| `V` | Toggle pinned Chase Camera / 360° Orbit Look-Around |
| Scroll Wheel | Zoom in Orbit / 3D Film mode, or shift between Slow Glide and Cruise speed in Explore mode |
| `G` | Toggle Hover Mouse Aim (`Mouse: On` / `Mouse: Off`) |
| `Warp` dropdown | Instant jump to any Khnorng Phsar landmark (grounded peaks & airborne overlooks) |
| `I` | Toggle Normal / Inverted vertical steering |
| `M` | Mute / unmute Vanthan soundtrack & Khmer SFX |
| `P` or `Escape` | Pause / menu |
| `R` | Restart current mode |
| `F` | Toggle fullscreen |

## Mobile Game Edition (`mobile.html` & Installable PWA)

Play the dedicated mobile-first 3D exploration & flight experience directly in Safari or Chrome at **[https://chanrithdara7-maker.github.io/khnorng-agy/mobile.html](https://chanrithdara7-maker.github.io/khnorng-agy/mobile.html)** (bundled as a standalone single-file HTML alongside the desktop edition).

- **Add-to-Home-Screen Fullscreen PWA:** Ships with [`manifest.webmanifest`](manifest.webmanifest), iOS/Android fullscreen web-app meta tags (`viewport-fit=cover`, safe-area inset HUD padding), and custom app icons (`icons/icon-192.png`, `icons/icon-512.png`, `icons/apple-touch-icon.png`) so you can install *Hanuman* to your Home Screen and launch fullscreen.
- **Dynamic Portrait + Landscape 3D Rendering:** Automatically resizes the WebGL canvas, camera aspect ratio, and aspect-aware sun/lens post-processing on every orientation change (`390×844` Portrait through `844×390` Landscape and tablets) with zero vertical stretching, portrait-adapted ground & flight chase framing, and mobile-tuned GPU quality presets.
- **Dual-Thumb Physics Cockpit:**
  - **Left-Thumb Floating Joystick (Walk, Run, Fly & Stop-When-Idle):** Dynamically centers under your left thumb anywhere on the left half of the screen. On the ground, push gently to **walk** or fully to **run** and steer; in the air, push to **fly**. **Lift your thumb at any time to stop smoothly at `0 m/s`** — standing idle on terrain or hovering still in mid-air!
  - **Context-Smart Golden Action Button (`JUMP` / `SPIN`):** Displays **`JUMP`** on foot (tap once to physics-jump; tap again mid-air for a double-jump takeoff into flight) and switches seamlessly to **`SPIN`** with a live SVG radial recharge ring when airborne or in Ridge Gate Run.
  - **One-Tap `FLY` / `LAND` Pill & Airborne Altitude Controls (`▲` / `▼`):** Tap **`FLY` / `LAND`** anytime to launch into hover-flight or drop under gravity onto terrain. While airborne, dedicated multi-touch **`▲` (Ascend)** and **`▼` (Descend to Land)** hold buttons appear so you can adjust altitude while steering with your left thumb.
  - **Right-Sky 360° Drag Orbit & Action Toggles:** Drag the right half of the sky to orbit 360° around Hanuman whether standing, walking, hovering, or flying; pair with compact **Glide / Cruise** and **360° Orbit** toggles, optional calibrated **Tilt / Gyro Steering**, and haptic feedback in the Settings sheet.
- **Slide-Up Landmarks & Modes Drawer:** Tap the top-right Landmarks icon to open a clean bottom sheet for instant warping to all 7 Khnorng Phsar peaks (`Start Rock`, `Valley Pass`, and `Far Summit` grounded on foot; `High Clouds`, `West Valley`, `East Ridge`, and `North Peaks` hovering in the sky) or switching between Open World, Ridge Gate Run, 3D Film, and Desktop Edition.

### Building & Testing Mobile

```bash
npm run build:mobile                       # Rebuilds standalone mobile.html & dist/Hanuman-Mobile.html
python3 tools/test-mobile.py mobile.html   # End-to-end Playwright WebGL test in Portrait (390×844) & Landscape (844×390)
```

## Vanthan-Inspired Cambodian Fusion Score

The soundtrack ([`vanthan_music/score_vanthan.py`](vanthan_music/score_vanthan.py)) was inspired by **Vanthan**'s live **ASEAN Music Showcase 2021** performance (*Boung Soung*, *Yulsop Yulsong*, *Walk With Me*) and synthesized at 48 kHz stereo using physical waveguide, modal, and formant DSP:
- **Chapei Dang Veng** (Karplus-Strong plucked lute with Khmer pitch slides)
- **Khim** (paired-course hammered dulcimer arpeggios & alternating tremolos)
- **Roneat Ek** (octave-doubled bamboo xylophone & Pinpeat rolls)
- **Khloy** (breathy bamboo flute with pitch scoops & vibrato) & **Tro Sau** (bowed Khmer fiddle)
- **Kong Vong Thom** bronze gongs, open/closed **Chhing** finger cymbals, **Skor Thom** & **Samphor** drums, plus modern sub-bass glides & live-band acoustic chords
- Real-time Web Audio API Khmer SFX ([`game/audio.js`](game/audio.js)) for soft ground footsteps, jump plucks, landing impacts, ascending D-pentatonic gate chimes, spin whooshes, and finish fanfare

## Development & Verification

```bash
npm ci
npm test                                   # Runs motion-check.js + flight-test.js (ground walking, gravity jump, hover-stop, drop-to-land & 22/22 gate checks)
npm run build                              # Rebuilds standalone index.html & dist/Hanuman-Game.html
npm run build:mobile                       # Rebuilds standalone mobile.html & dist/Hanuman-Mobile.html
npm run build:film                         # Rebuilds standalone 3D viewer dist/Hanuman.html
npm run build:all                          # Rebuilds desktop game, mobile PWA game, and 3D film bundles
npm run score                              # Re-synthesizes vanthan_music/score_vanthan.wav & stems
python3 tools/test-game.py index.html      # Desktop Playwright WebGL end-to-end smoke test (standing, walking, jumping, flight, hover-stop & gate run)
python3 tools/test-mobile.py mobile.html   # Mobile Portrait & Landscape Playwright WebGL end-to-end test
```

## Project Layout

- `game/` — Desktop game loop (`main.js`), real ground/air physics (`flight.js`), 3D Khmer sky gates (`gates.js`), ground/flight chase & orbit camera (`cam.js`), Web Audio Khmer SFX (`audio.js`), desktop UI (`index.html`, `game.css`)
- `mobile/` — Dedicated mobile-first PWA frontend (`index.html`, `mobile.css`, `main.js`) with dynamic Portrait/Landscape resizing, dual-thumb walk/fly joystick + context `JUMP`/`SPIN` button + `FLY`/`LAND` & airborne `▲`/`▼` altitude controls, right-sky 360° drag orbit, optional Tilt/Gyro steering, and slide-up Landmarks drawer
- `icons/` & `manifest.webmanifest` — Installable PWA manifest and app icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`)
- `src/` — Painted Khnorng Phsar Three.js world, Hanuman mask/costume/IK dancer (bipedal walk/run/jump/hover/flight), silk ribbons, grass grove, wind/birds, ground contact shadow, and aspect-aware post-processing lens shader
- `vanthan_music/` — Reproducible Vanthan-inspired Cambodian fusion soundtrack synthesizer & notes
- `tools/` — Game bundler (`build-game.js`), mobile bundler (`build-mobile.js`), film bundler (`build.js`), physics tests (`flight-test.js`, `motion-check.js`), and Playwright visual verification scripts (`test-game.py`, `test-mobile.py`)
- `licenses/` — Open-source licenses (Moul Khmer OFL, Three.js MIT)
