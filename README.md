# ហនុមាន · Hanuman at Khnorng Phsar (`khnorng-agy`)

A playable Three.js 3D aerial flight game and interactive 3D film set over Cambodia's painted **Khnorng Phsar** mountain ridges, scored with an original **Vanthan (ASEAN Music Showcase 2021)**-inspired Cambodian fusion soundtrack (*Boung Soung Above Khnorng Phsar*).

## Play the Game

- **Direct / GitHub Pages:** Open [`index.html`](index.html) (or enable GitHub Pages on the `main` branch root `/` to play directly in any browser with zero setup!).
- **Local Server:**
  ```bash
  npm run serve
  # then open http://localhost:8080/
  ```

### Game Modes (Zero End-Game Lock!)
1. **Play & Explore (Primary Open World):** Launch off the summit rock straight into **endless 360° open-world flight** across the entire 3.3 km painted Khnorng Phsar environment. Discover **40 Golden Angkor Sky Rings** (22 ridge trail gates + 18 outer mountain spirit rings), steer effortlessly with **Hover Mouse Aim** (simply move your mouse across the sky with a subtle center deadzone reticle — or use `WASD` / Arrow Keys / floating touch thumbstick), shift into **Slow Glide (`C` / `Q` / Scroll Down)** to float gently over mossy rocks and grass, hold **Right-Click + Drag** (or toggle pinned **360° Orbit Camera (`V`)**) to admire the sunset mountains from any angle, and use the **Warp** menu to jump to any peak (`Start Rock`, `Valley Pass`, `Far Summit`, `High Clouds`, `West Valley`, `East Ridge`, `North Peaks`).
2. **Ridge Gate Run:** Guided 22-gate run along the summit trail with up to a **×5 combo**, Perfect Center (`+75`) & Barrel-Roll Spin Trick (`+100`) bonuses. Reaching the Far Summit celebrates your score with a non-blocking banner and **seamlessly keeps you flying into Open World Exploration**!
3. **3D Film Mode:** Watch the original 30-second choreographed flight in real-time WebGL with interactive drag-to-orbit & scroll-to-zoom controls and the Vanthan score.

### Controls

| Control | Action |
| --- | --- |
| Move Mouse (Hover Aim) | Steer smoothly across the sky with a visual center deadzone reticle (no hold needed; toggle anytime with `G` or the `Mouse: On` HUD button) |
| `WASD` or Arrow Keys | Steer left / right / climb / dive in 360° (takes clean priority over hover mouse steering whenever pressed) |
| Left-Click / `Space` / `Shift` / `E` / Double-Tap | Barrel-Roll Spin Boost (or left-drag to orbit when pinned 360° Orbit Camera is active) |
| Right-Click + Drag | Temporary 360° Orbit Look-Around in Open World (release to return smoothly to Chase; short right-click or Gate Run right-click triggers Spin Boost) |
| `V` | Toggle pinned Chase Camera / 360° Orbit Look-Around |
| Scroll Wheel | Zoom in Orbit / 3D Film mode, or shift between Cruise (scroll up) and Slow Glide (scroll down) in Explore mode |
| `C` or `Q` | Toggle Slow Glide / Cruise speed |
| `G` | Toggle Hover Mouse Aim (`Mouse: On` / `Mouse: Off`) |
| Touch Screens | Drag anywhere for a floating visual thumbstick + `SPIN BOOST` button (or double-tap to spin) |
| `Warp` dropdown | Instant jump to any Khnorng Phsar landmark |
| `I` | Toggle Normal / Inverted vertical steering |
| `M` | Mute / unmute Vanthan soundtrack & Khmer SFX |
| `P` or `Escape` | Pause / menu |
| `R` | Restart current mode |
| `F` | Toggle fullscreen |

## Vanthan-Inspired Cambodian Fusion Score

The soundtrack ([`vanthan_music/score_vanthan.py`](vanthan_music/score_vanthan.py)) was inspired by **Vanthan**'s live **ASEAN Music Showcase 2021** performance (*Boung Soung*, *Yulsop Yulsong*, *Walk With Me*) and synthesized at 48 kHz stereo using physical waveguide, modal, and formant DSP:
- **Chapei Dang Veng** (Karplus-Strong plucked lute with Khmer pitch slides)
- **Khim** (paired-course hammered dulcimer arpeggios & alternating tremolos)
- **Roneat Ek** (octave-doubled bamboo xylophone & Pinpeat rolls)
- **Khloy** (breathy bamboo flute with pitch scoops & vibrato) & **Tro Sau** (bowed Khmer fiddle)
- **Kong Vong Thom** bronze gongs, open/closed **Chhing** finger cymbals, **Skor Thom** & **Samphor** drums, plus modern sub-bass glides & live-band acoustic chords
- Real-time Web Audio API Khmer SFX ([`game/audio.js`](game/audio.js)) for ascending D-pentatonic gate chimes, spin whooshes, and finish fanfare

## Development & Verification

```bash
npm ci
npm test           # Runs motion-check.js + flight-test.js (22/22 gate & free-flight physics checks)
npm run build      # Rebuilds standalone index.html & dist/Hanuman-Game.html
npm run build:film # Rebuilds standalone 3D viewer dist/Hanuman.html
npm run score      # Re-synthesizes vanthan_music/score_vanthan.wav & stems
```

## Project Layout

- `game/` — Flight physics (`flight.js`), 3D Khmer sky gates (`gates.js`), chase camera (`cam.js`), Web Audio Khmer SFX (`audio.js`), game loop (`main.js`), UI (`index.html`, `game.css`)
- `src/` — Painted Khnorng Phsar Three.js world, Hanuman mask/costume/IK dancer, silk ribbons, grass grove, wind/birds, and post-processing lens shader
- `vanthan_music/` — Reproducible Vanthan-inspired Cambodian fusion soundtrack synthesizer & notes
- `tools/` — Game bundler (`build-game.js`), film bundler (`build.js`), physics tests (`flight-test.js`, `motion-check.js`), and Playwright visual smoke test (`test-game.py`)
- `licenses/` — Open-source licenses (Moul Khmer OFL, Three.js MIT)
