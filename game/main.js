/* Hanuman at Khnorng Phsar — Complete 3D Aerial Flight Game
   Modes:
     1) Gate Flight  — 22 Golden Khmer Sky Gates, Combo ×5, Barrel-Roll Spin Tricks, 3-Star Rating
     2) Free Flight  — Open 3 km painted Khnorng Phsar mountain range + 18 Mountain Spirit Rings
     3) 3D Film Mode — Original 30-second choreographed flight with orbit camera & Vanthan score */
import * as T from 'three';
import { worldMaterials, world } from '../src/world.js';
import { shadeField, grove } from '../src/grove.js';
import { dancer } from '../src/dancer.js';
import { wind } from '../src/wind.js';
import { lens } from '../src/lens.js';
import { shadow } from '../src/contact.js';
import { V, pos, height, clamp } from '../src/path.js';
import { setCamera } from '../src/camera.js';
import { Flight, GOAL, TOTAL, LIMITX, LIMITY, stars } from './flight.js';
import { createGateField, createFreeRings } from './gates.js';
import { createChaseCamera } from './cam.js';
import { SoundEngine } from './audio.js';

const STORAGE_KEY = 'khnorng_agy_best_v1';
const el = (id) => document.getElementById(id);
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON_AUDIO = svg('<path d="M4 9h4l5-5v16l-5-5H4ZM16 8q4 4 0 8M19 5q7 7 0 14"/>');
const ICON_MUTE = svg('<path d="M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M16 15l6-6"/>');

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}
function saveBest(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function detectQuality() {
  const sel = el('qualitySelect').value;
  if (sel !== 'auto') return Number(sel);
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || innerWidth < 820;
  if (mobile) return -1;
  const cores = navigator.hardwareConcurrency || 4;
  return cores >= 8 ? 1 : 0;
}

const sfx = new SoundEngine();
const chaseCam = createChaseCamera();

let engine = null;
let loading = false;
let mode = 'title'; // 'title' | 'gate' | 'free' | 'film'
let paused = false;
let invertY = false;
let flight = null;
let freeRingsCount = 0;
let rafId = 0;
let lastFrameMs = 0;
let calloutTimer = 0;
let best = loadBest();

// Film mode state
let filmTime = 0;
let filmPlaying = true;
let filmOrbit = { yaw: 0, tilt: 0, zoom: 1, manual: false };

// Input state (keyboard + pointer/touch drag)
const keys = new Set();
const pointer = { active: false, id: null, startX: 0, startY: 0, x: 0, y: 0, dragMode: false };
let lastTapMs = 0;

function renderBestBadge() {
  const badge = el('bestBadge');
  if (!best) {
    badge.hidden = true;
    return;
  }
  const starStr = '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars);
  badge.textContent = `Best: ${best.score.toLocaleString()} pts · ${best.gates}/${TOTAL} gates · ${starStr}`;
  badge.hidden = false;
}

function syncMuteIcons() {
  const icon = sfx.muted ? ICON_MUTE : ICON_AUDIO;
  el('btnMute').innerHTML = icon;
  el('btnFilmMute').innerHTML = icon;
  el('btnMute').setAttribute('aria-label', sfx.muted ? 'Unmute' : 'Mute');
  el('btnFilmMute').setAttribute('aria-label', sfx.muted ? 'Unmute' : 'Mute');
}

function showCallout(text, tone = 'gold') {
  const box = el('callout');
  box.textContent = text;
  box.className = `show ${tone}`;
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => {
    box.classList.remove('show');
  }, 1100);
}

async function ensureEngine() {
  const q = detectQuality();
  if (engine && engine.quality === q) return engine;
  loading = true;
  el('status').textContent = 'Preparing Khnorng Phsar 3D world…';
  el('btnPlay').disabled = el('btnFree').disabled = el('btnFilm').disabled = true;

  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const canvas = el('view');
  const width = q >= 1 ? 1536 : q === 0 ? 1280 : 960;
  const h = Math.round((width * 9) / 16);

  if (engine?.renderer) {
    engine.renderer.dispose();
  }

  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, h, false);

  const cam = new T.PerspectiveCamera(60, width / h, 0.06, 4000);
  const stage = new T.Scene();
  const cast = new T.Scene();
  const u = await worldMaterials();
  const bake = shadeField(u);
  world(stage, u, q, bake);
  const grass = await grove(stage, u, bake, q);
  const gust = wind(stage, u);
  const actor = dancer(cast, u);
  const shade = shadow(u, q < 0 ? 192 : 320);
  const post = lens(renderer, width, h, q);

  // Build initial gates container (replaced on each fresh Flight)
  let gateField = null;
  const freeRings = createFreeRings(stage, u);
  freeRings.setVisible(false);

  engine = {
    quality: q,
    renderer,
    cam,
    stage,
    cast,
    u,
    grass,
    gust,
    actor,
    shade,
    post,
    freeRings,
    get gateField() {
      return gateField;
    },
    setGates(gates) {
      if (gateField) gateField.dispose();
      gateField = createGateField(stage, u, gates);
    },
  };

  loading = false;
  el('status').textContent = '';
  el('btnPlay').disabled = el('btnFree').disabled = el('btnFilm').disabled = false;
  window.ready = true;
  return engine;
}

function readInput() {
  let kx = 0;
  let ky = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ky += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ky -= 1;

  if (pointer.active && pointer.dragMode) {
    kx = clamp(kx + pointer.x, -1, 1);
    ky = clamp(ky + pointer.y, -1, 1);
  }
  if (invertY) ky = -ky;
  return { x: kx, y: ky };
}

function triggerSpin() {
  if (!flight || paused || (mode !== 'gate' && mode !== 'free')) return false;
  const inp = readInput();
  const side = inp.x !== 0 ? Math.sign(inp.x) : 0;
  const ok = flight.spin(side);
  if (ok) sfx.playSpin();
  return ok;
}

function showTitle() {
  cancelAnimationFrame(rafId);
  sfx.stopMusic();
  mode = 'title';
  paused = false;
  el('titleCard').hidden = false;
  el('view').hidden = true;
  el('gameHud').hidden = true;
  el('filmHud').hidden = true;
  el('pauseModal').hidden = true;
  el('resultModal').hidden = true;
  renderBestBadge();
}

async function startFlight(free = false) {
  if (loading) return;
  sfx.unlock();
  try {
    await ensureEngine();
  } catch (err) {
    console.error(err);
    loading = false;
    el('btnPlay').disabled = el('btnFree').disabled = el('btnFilm').disabled = false;
    el('status').textContent = 'WebGL 2 could not initialize on this device.';
    return;
  }

  mode = free ? 'free' : 'gate';
  paused = false;
  freeRingsCount = 0;
  flight = new Flight(free);
  chaseCam.reset();

  if (!free) {
    engine.setGates(flight.gates);
    engine.gateField.setVisible(true);
    engine.freeRings.setVisible(false);
  } else {
    if (engine.gateField) engine.gateField.setVisible(false);
    engine.freeRings.reset();
    engine.freeRings.setVisible(true);
  }

  el('titleCard').hidden = true;
  el('view').hidden = false;
  el('gameHud').hidden = false;
  el('filmHud').hidden = true;
  el('pauseModal').hidden = true;
  el('resultModal').hidden = true;
  el('edgeWarn').hidden = true;
  el('courseWrap').hidden = free;
  el('statMainLabel').textContent = free ? 'RINGS' : 'SCORE';
  el('statSubLabel').textContent = free ? 'ALTITUDE' : 'GATES';
  el('hudCombo').hidden = true;

  // Start Vanthan Cambodian fusion soundtrack (loops smoothly in Free Flight!)
  sfx.startMusic(free, free ? 0 : 0.98);
  lastFrameMs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(gameTick);
}

async function startFilmMode() {
  if (loading) return;
  sfx.unlock();
  try {
    await ensureEngine();
  } catch (err) {
    console.error(err);
    el('status').textContent = 'WebGL 2 could not initialize on this device.';
    return;
  }
  mode = 'film';
  paused = false;
  flight = null;
  filmTime = 0;
  filmPlaying = true;
  filmOrbit = { yaw: 0, tilt: 0, zoom: 1, manual: false };

  if (engine.gateField) engine.gateField.setVisible(false);
  engine.freeRings.setVisible(false);

  el('titleCard').hidden = true;
  el('view').hidden = false;
  el('gameHud').hidden = true;
  el('filmHud').hidden = false;
  el('pauseModal').hidden = true;
  el('resultModal').hidden = true;
  el('btnFilmToggle').textContent = 'Pause';

  sfx.startMusic(false, 0);
  lastFrameMs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(filmTick);
}

function handleEvents() {
  while (flight.events.length) {
    const ev = flight.events.shift();
    if (ev.type === 'launch') {
      sfx.playLaunch();
      showCallout('TAKEOFF!', 'gold');
    } else if (ev.type === 'land') {
      sfx.playLand();
    } else if (ev.type === 'pass') {
      sfx.playGatePass(ev.combo, ev.center, ev.trick);
      const tag =
        ev.center && ev.trick
          ? `PERFECT SPIN! +${ev.points}`
          : ev.trick
            ? `SPIN TRICK! +${ev.points}`
            : ev.center
              ? `PERFECT! +${ev.points}`
              : `+${ev.points}`;
      showCallout(tag, ev.center || ev.trick ? 'emerald' : 'gold');
      const cp = el('hudCombo');
      cp.classList.add('pop');
      setTimeout(() => cp.classList.remove('pop'), 180);
    } else if (ev.type === 'miss') {
      sfx.playMiss();
      showCallout('MISSED GATE', 'muted');
    } else if (ev.type === 'finish') {
      showResults();
    }
  }
}

function showResults() {
  const starCount = stars(flight.collected);
  sfx.playFinish(starCount);

  const isNewBest = !best || flight.score > best.score;
  if (isNewBest) {
    best = { score: flight.score, gates: flight.collected, stars: starCount };
    saveBest(best);
  }

  el('resKicker').textContent = flight.collected >= GOAL ? 'SUMMIT TRIUMPH' : 'FLIGHT COMPLETE';
  el('resTitle').textContent =
    starCount === 3
      ? 'Master of Khnorng Phsar!'
      : starCount === 2
        ? 'Soaring Guardian!'
        : starCount === 1
          ? 'Ridge Cleared!'
          : 'Try Again!';
  el('resStars').innerHTML = [1, 2, 3]
    .map((n) => `<span class="star-icon ${n <= starCount ? 'lit' : ''}">★</span>`)
    .join('');
  el('resScore').textContent = flight.score.toLocaleString();
  el('resNewBest').hidden = !isNewBest;
  el('resGates').textContent = `${flight.collected} / ${TOTAL}`;
  el('resPerfect').textContent = String(flight.perfect);
  el('resTricks').textContent = String(flight.tricks);
  el('resChain').textContent = `${flight.longest}×`;
  el('resultModal').hidden = false;
}

function updateGatePointer() {
  const ptr = el('gatePointer');
  if (mode !== 'gate' || !flight || !flight.next || !flight.flying) {
    ptr.hidden = true;
    return;
  }
  const gPos = flight.next.center.clone();
  const dist = flight.world.distanceTo(gPos);
  const ndc = gPos.project(engine.cam);
  const offCenter = Math.abs(ndc.x) > 0.42 || Math.abs(ndc.y) > 0.36 || ndc.z > 1;
  if (!offCenter || dist < 12) {
    ptr.hidden = true;
    return;
  }
  ptr.hidden = false;
  let sx = ndc.z > 1 ? -ndc.x : ndc.x;
  let sy = ndc.z > 1 ? -ndc.y : ndc.y;
  const len = Math.hypot(sx, sy) || 1;
  sx /= len;
  sy /= len;
  const px = 50 + sx * 39;
  const py = 50 - sy * 34;
  ptr.style.left = `${clamp(px, 8, 92)}%`;
  ptr.style.top = `${clamp(py, 14, 82)}%`;
  const angleDeg = (Math.atan2(sx, sy) * 180) / Math.PI;
  ptr.querySelector('.pointer-arrow').style.transform = `rotate(${angleDeg}deg)`;
  el('gateDist').textContent = `${Math.round(dist)}m`;
}

function updateHud() {
  if (!flight) return;
  if (mode === 'gate') {
    el('hudScore').textContent = flight.score.toLocaleString();
    el('hudGates').textContent = `${flight.collected} / ${TOTAL}`;
    const cp = el('hudCombo');
    cp.hidden = flight.combo <= 1;
    cp.textContent = `×${flight.combo}`;
    el('courseFill').style.width = `${clamp((flight.t - 1.5) / 26.8, 0, 1) * 100}%`;
    el('telemetry').textContent = `${Math.round(flight.speed)} m/s`;
  } else {
    const agl = Math.max(0, Math.round(flight.world.y - height(flight.world.x, -flight.world.z)));
    el('hudScore').textContent = String(freeRingsCount);
    el('hudGates').textContent = `${agl}m`;
    el('edgeWarn').hidden = !flight.edge;
    el('telemetry').textContent = `${Math.round(flight.speed)} m/s · ${(flight.distance / 1000).toFixed(2)} km`;
  }

  const r = flight.recharge;
  const bf = el('boostFill');
  bf.style.width = `${r * 100}%`;
  bf.classList.toggle('charging', r < 1);
  el('boostLabel').textContent = r >= 1 ? 'SPIN BOOST READY' : 'RECHARGING SPIN…';
  el('btnSpinTouch').classList.toggle('dim', r < 1 || !flight.flying);
}

let resetBlurNext = true;

function renderGameFrame(dt) {
  const { u, stage, cast, cam, actor, shade, grass, gust, post, gateField, freeRings } = engine;
  u.clock.value = flight.elapsed;
  u.player.value.copy(flight.world);

  chaseCam.update(cam, flight, dt);
  actor.update(flight.t, flight);
  shade(actor, flight.t, flight.free);
  grass(cam);
  gust(flight.t, flight.boost * 0.72 + (flight.combo - 1) * 0.08);

  if (!flight.free && gateField) {
    gateField.sync(flight, flight.elapsed);
  } else if (flight.free) {
    freeRings.update(flight, flight.elapsed, () => {
      freeRingsCount++;
      flight.flash = 1;
      sfx.playGatePass((freeRingsCount % 5) + 1, true, false);
      showCallout(`SPIRIT RING #${freeRingsCount}!`, 'emerald');
    });
  }

  post(flight.t, stage, cast, cam, false, {
    speed: flight.speed,
    boost: flight.boost,
    flash: flight.flash,
    resetBlur: resetBlurNext,
  });
  resetBlurNext = false;
}

function gameTick(now) {
  if (mode !== 'gate' && mode !== 'free') return;
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) * 0.001));
  lastFrameMs = now;

  if (!paused && flight) {
    const inp = readInput();
    flight.advance(dt, inp);
    handleEvents();
    renderGameFrame(dt);
    updateHud();
    updateGatePointer();
  }

  rafId = requestAnimationFrame(gameTick);
}

function renderFilmFrame(t) {
  const { u, stage, cast, cam, actor, shade, grass, gust, post } = engine;
  u.clock.value = t;
  u.player.value.copy(pos(t));
  setCamera(cam, t);

  if (filmOrbit.manual) {
    const aim = pos(t);
    aim.y += 0.076;
    const rel = cam.position.clone().sub(aim);
    const a = Math.atan2(rel.x, rel.z) + filmOrbit.yaw;
    const e = clamp(Math.asin(rel.y / rel.length()) + filmOrbit.tilt, -1.39, 1.46);
    const d = rel.length() * filmOrbit.zoom;
    cam.position.copy(aim).addScaledVector(V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), d);
    cam.position.y = Math.max(height(cam.position.x, -cam.position.z) + 0.55, cam.position.y);
    cam.up.set(0, 1, 0);
    cam.lookAt(aim);
    cam.updateMatrixWorld(true);
  }

  actor.update(t, null);
  shade(actor, t, false);
  grass(cam);
  gust(t, 0);
  post(t, stage, cast, cam, !filmPlaying || filmOrbit.manual, null);

  el('filmScrub').value = String(t);
  el('filmTime').textContent = `0:${String(Math.floor(t)).padStart(2, '0')} / 0:30`;
}

function filmTick(now) {
  if (mode !== 'film') return;
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) * 0.001));
  lastFrameMs = now;
  if (filmPlaying) {
    if (!sfx.music.paused && !sfx.music.ended && Number.isFinite(sfx.music.currentTime)) {
      filmTime = sfx.music.currentTime;
    } else {
      filmTime += dt;
    }
    if (filmTime >= 29.99) {
      filmTime = 30;
      filmPlaying = false;
      sfx.pauseMusic();
      el('btnFilmToggle').textContent = 'Replay';
    }
  }
  renderFilmFrame(filmTime);
  rafId = requestAnimationFrame(filmTick);
}

function setPaused(p) {
  if (mode !== 'gate' && mode !== 'free') return;
  if (flight?.complete) return;
  paused = p;
  el('pauseModal').hidden = !paused;
  if (paused) sfx.pauseMusic();
  else {
    lastFrameMs = performance.now();
    sfx.resumeMusic();
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {}
}

// Wire UI buttons
el('btnPlay').onclick = () => startFlight(false);
el('btnFree').onclick = () => startFlight(true);
el('btnFilm').onclick = () => startFilmMode();
el('btnResume').onclick = () => setPaused(false);
el('btnPause').onclick = () => setPaused(!paused);
el('btnPauseRestart').onclick = () => startFlight(mode === 'free');
el('btnRestart').onclick = () => startFlight(mode === 'free');
el('btnPauseHome').onclick = () => showTitle();
el('btnAgain').onclick = () => startFlight(false);
el('btnResFree').onclick = () => startFlight(true);
el('btnResHome').onclick = () => showTitle();
el('btnFull').onclick = () => toggleFullscreen();
el('btnSpinTouch').onclick = () => triggerSpin();

el('btnInvert').onclick = () => {
  invertY = !invertY;
  el('btnInvert').textContent = invertY ? 'Y: Inverted' : 'Y: Normal';
};

el('btnMute').onclick = el('btnFilmMute').onclick = () => {
  sfx.toggleMute();
  syncMuteIcons();
};

// Film controls
el('btnFilmBack').onclick = () => showTitle();
el('btnFilmPlayGame').onclick = () => startFlight(false);
el('btnFilmReset').onclick = () => {
  filmOrbit = { yaw: 0, tilt: 0, zoom: 1, manual: false };
};
el('btnFilmToggle').onclick = () => {
  if (filmTime >= 29.95) {
    filmTime = 0;
    filmPlaying = true;
    sfx.startMusic(false, 0);
    el('btnFilmToggle').textContent = 'Pause';
    return;
  }
  filmPlaying = !filmPlaying;
  el('btnFilmToggle').textContent = filmPlaying ? 'Pause' : 'Play';
  if (filmPlaying) sfx.resumeMusic();
  else sfx.pauseMusic();
};
el('filmScrub').oninput = (e) => {
  filmTime = Number(e.target.value);
  try {
    sfx.music.currentTime = filmTime;
  } catch {}
  renderFilmFrame(filmTime);
};

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  keys.add(e.code);

  if (mode === 'title') {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      startFlight(false);
    }
    return;
  }

  if (mode === 'film') {
    if (e.code === 'Escape') showTitle();
    else if (e.code === 'Space') {
      e.preventDefault();
      el('btnFilmToggle').click();
    } else if (e.code === 'KeyM') {
      sfx.toggleMute();
      syncMuteIcons();
    } else if (e.code === 'KeyR') {
      filmOrbit = { yaw: 0, tilt: 0, zoom: 1, manual: false };
    }
    return;
  }

  // Gate / Free flight controls
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
    if (!e.repeat) triggerSpin();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (flight?.complete) showTitle();
    else setPaused(!paused);
  } else if (e.code === 'KeyR') {
    startFlight(mode === 'free');
  } else if (e.code === 'KeyM') {
    sfx.toggleMute();
    syncMuteIcons();
  } else if (e.code === 'KeyI') {
    el('btnInvert').click();
  } else if (e.code === 'KeyF') {
    toggleFullscreen();
  } else if (e.code === 'Enter' && flight?.complete) {
    startFlight(false);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Pointer / Touch drag steering (and orbit in 3D Film mode)
const canvasEl = el('view');
canvasEl.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (e.button === 2 && (mode === 'gate' || mode === 'free')) {
    triggerSpin();
    return;
  }
  canvasEl.setPointerCapture(e.pointerId);
  const now = performance.now();
  if ((mode === 'gate' || mode === 'free') && now - lastTapMs < 290) {
    triggerSpin();
  }
  lastTapMs = now;
  pointer.active = true;
  pointer.id = e.pointerId;
  pointer.startX = e.clientX;
  pointer.startY = e.clientY;
  pointer.x = 0;
  pointer.y = 0;
  pointer.dragMode = false;
});

canvasEl.addEventListener('pointermove', (e) => {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  const dx = e.clientX - pointer.startX;
  const dy = e.clientY - pointer.startY;
  if (mode === 'film') {
    pointer.startX = e.clientX;
    pointer.startY = e.clientY;
    filmOrbit.yaw -= (dx * 5.2) / Math.max(300, canvasEl.clientWidth);
    filmOrbit.tilt = clamp(filmOrbit.tilt + (dy * 3.2) / Math.max(300, canvasEl.clientWidth), -1.45, 1.45);
    filmOrbit.manual = true;
    return;
  }
  if (Math.hypot(dx, dy) > 6) pointer.dragMode = true;
  const span = Math.min(130, canvasEl.clientWidth * 0.22);
  pointer.x = clamp(dx / span, -1, 1);
  pointer.y = clamp(-dy / span, -1, 1);
});

const endPointer = (e) => {
  if (e.pointerId !== pointer.id) return;
  pointer.active = false;
  pointer.dragMode = false;
  pointer.x = 0;
  pointer.y = 0;
};
canvasEl.addEventListener('pointerup', endPointer);
canvasEl.addEventListener('pointercancel', endPointer);
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
canvasEl.addEventListener(
  'wheel',
  (e) => {
    if (mode === 'film') {
      e.preventDefault();
      filmOrbit.zoom = clamp(filmOrbit.zoom * Math.exp(0.001 * e.deltaY), 0.48, 2.6);
      filmOrbit.manual = true;
    }
  },
  { passive: false },
);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && (mode === 'gate' || mode === 'free') && !paused && !flight?.complete) {
    setPaused(true);
  }
});

// Expose clean diagnostics hook for automated Playwright gameplay verification
window.__game = {
  get mode() {
    return mode;
  },
  get ready() {
    return !!engine;
  },
  get flight() {
    return flight;
  },
  startGate: () => startFlight(false),
  startFree: () => startFlight(true),
  startFilm: () => startFilmMode(),
  spin: () => triggerSpin(),
  stepTest(seconds, inp = { x: 0, y: 0 }, doRender = true) {
    if (!flight || !engine) return;
    const step = 1 / 60;
    for (let t = 0; t < seconds && !flight.complete; t += step) {
      flight.advance(step, inp);
      chaseCam.update(engine.cam, flight, step);
      handleEvents();
    }
    if (doRender) {
      resetBlurNext = true;
      renderGameFrame(step);
      flight.advance(step, inp);
      handleEvents();
      renderGameFrame(step);
      updateHud();
      updateGatePointer();
    }
  },
};

syncMuteIcons();
renderBestBadge();
