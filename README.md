# ហនុមាន · Hanuman at Khnorng Phsar (`khnorng-agy`)

A playable Three.js 3D aerial flight game and interactive 3D film set over Cambodia's painted **Khnorng Phsar** mountain ridges, scored with an original **Vanthan (ASEAN Music Showcase 2021)**-inspired Cambodian fusion soundtrack (*Boung Soung Above Khnorng Phsar*).

## Play the Game

- **Direct / GitHub Pages:** Open [`index.html`](index.html) (or enable GitHub Pages on the `main` branch root `/` to play directly in any browser with zero setup!).
- **Local Server:**
  ```bash
  npm run serve
  # then open http://localhost:8080/
  ```

### Game Modes
1. **Play Gate Flight:** Soar through **22 Golden Khmer Sky Gates** from the start rock to the far summit. Chain gates for up to a **×5 combo multiplier**, fly through the center for **Perfect (+75)** bonuses, and trigger a **Barrel-Roll Spin Boost (`Space` / `Shift`)** through rings for **+100 Spin Trick** bonuses and a 3-Star rating (12 / 17 / 22 gates). Personal bests are saved automatically.
2. **Free Flight:** Explore the full **3 km painted Khnorng Phsar** mountain world at your own pace, chasing 18 glowing **Mountain Spirit Rings** with a looping Vanthan soundtrack.
3. **3D Film Mode:** Watch the original 30-second choreographed flight in real-time WebGL with interactive orbit/zoom controls and the Vanthan score.

### Controls

| Control | Action |
| --- | --- |
| `WASD` or Arrow Keys | Steer left / right / climb / dive |
| Drag Pointer or Touch | Smooth directional steering |
| `Space` / `Shift` / `E` / Right-Click / Double-Tap | Barrel-Roll Spin Boost |
| `I` | Toggle Normal / Inverted vertical steering |
| `M` | Mute / unmute music & Khmer SFX |
| `P` or `Escape` | Pause / resume |
| `R` | Instant restart |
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
