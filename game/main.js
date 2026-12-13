/* Hanuman at Khnorng Phsar — Endless Open-World 3D Aerial Exploration
   No forced end-game! Explore the entire 3.3 km painted Cambodian mountain world:
     1) Play & Explore (Primary): Seamless 360° free flight with all 40 Golden Sky Rings,
        landmark warp, slow hover-glide, 360° orbit camera, and looping Vanthan score.
     2) Ridge Gate Run: Guided 22-gate run along the summit trail that celebrates your
        summit score with a non-blocking banner and transitions straight into Open World!
     3) 3D Film Mode: Original 30-second choreographed flight with full orbit camera. */
import * as T from 'three';
import { worldMaterials, world } from '../src/world.js';
import { shadeField, grove } from '../src/grove.js';
import { dancer } from '../src/dancer.js';
import { wind } from '../src/wind.js';
import { lens } from '../src/lens.js';
import { shadow } from '../src/contact.js';
import { V, pos, height, route, heading, clamp } from '../src/path.js';
import { setCamera } from '../src/camera.js';
import { Flight, GOAL, TOTAL, makeGates, stars } from './flight.js';
import { createGateField, createFreeRings } from './gates.js';
import { createChaseCamera } from './cam.js';
import { SoundEngine } from './audio.js';

const STORAGE_KEY = 'khnorng_agy_best_v2';
const el = (id) => document.getElementById(id);
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON_AUDIO = svg('<path d="M4 9h4l5-5v16l-5-5H4ZM16 8q4 4 0 8M19 5q7 7 0 14"/>');
const ICON_MUTE = svg('<path d="M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M16 15l6-6"/>');

const LANDMARKS = {
  start: { label: 'Start Rock', dx: 0, s: 0, alt: 0, az: heading(0), grounded: true },
  valley: { label: 'Valley Pass', dx: 0, s: 339, alt: 0, az: heading(339), grounded: true },
  summit: { label: 'Far Summit', dx: 0, s: 836, alt: 0, az: Math.PI, grounded: true },
  clouds: { label: 'High Clouds', dx: -40, s: 440, alt: 165, az: 0.2, grounded: false },
  west: { label: 'West Valley', dx: -320, s: 480, alt: 55, az: 0.85, grounded: false },
  east: { label: 'East Ridge', dx: 330, s: 460, alt: 52, az: -0.85, grounded: false },
  north: { label: 'North Peaks', dx: 0, s: -240, alt: 58, az: 0, grounded: false },
};

function compassLabel(az) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const norm = ((az % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return dirs[Math.round((norm / (Math.PI * 2)) * 8) % 8];
}

function zoneName(p) {
  const s = -p.z;
  const dx = p.x - route(s);
  const alt = p.y - height(p.x, s);
  if (alt > 120) return 'High Clouds';
  if (s < -40) return 'North Peaks';
  if (s > 760 && Math.abs(dx) < 110) return 'Far Summit';
  if (s < 90 && Math.abs(dx) < 90) return 'Start Rock';
  if (Math.abs(dx) < 85) return s > 250 && s < 470 ? 'Valley Pass' : 'Summit Trail';
  return dx < 0 ? 'West Valley' : 'East Ridge';
}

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
let mode = 'title'; // 'title' | 'explore' | 'gate' | 'film'
let paused = false;
let invertY = false;
let autoCruise = false;
let slowGlide = false;
let mouseSteerEnabled = true;
let flight = null;
let exploreScore = 0;
let exploreCombo = 1;
let lastRingTime = -99;
let rafId = 0;
let lastFrameMs = 0;
let calloutTimer = 0;
let resetBlurNext = true;
let best = loadBest();

// Live 360° orbit camera during Open Exploration (V pinned or right-drag temporary)
const liveOrbit = { enabled: false, yaw: 0, pitch: 0, zoom: 1 };
const rightOrbit = { active: false, id: null, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false };
const orbitDrag = { active: false, id: null, lastX: 0, lastY: 0 };

// Film mode state
let filmTime = 0;
let filmPlaying = true;
let filmOrbit = { yaw: 0, tilt: 0, zoom: 1, manual: false };

// Input state: keyboard priority, air hover mouse-aim, and floating touch thumbstick
const STEER_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);
const TURN_KEYS = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']);
const MOVE_Z_KEYS = new Set(['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown']);
const keys = new Set();
const mouseAim = { inside: false, rawX: 0, rawY: 0, targetX: 0, targetY: 0, x: 0, y: 0, active: false };
const touchStick = { active: false, id: null, originX: 0, originY: 0, x: 0, y: 0 };
let lastTapMs = 0;
let lastWheelGlideMs = 0;

function renderBestBadge() {
  const badge = el('bestBadge');
  if (!best) {
    badge.hidden = true;
    return;
  }
  const parts = [];
  if (best.rings) parts.push(`Explored: ${best.rings}/40 rings`);
  if (best.courseScore) {
    const s = '★'.repeat(best.courseStars || 0) + '☆'.repeat(3 - (best.courseStars || 0));
    parts.push(`Gate Run: ${best.courseScore.toLocaleString()} pts ${s}`);
  }
  if (!parts.length) {
    badge.hidden = true;
    return;
  }
  badge.textContent = parts.join('  ·  ');
  badge.hidden = false;
}

function syncMuteIcons() {
  const icon = sfx.muted ? ICON_MUTE : ICON_AUDIO;
  el('btnMute').innerHTML = icon;
  el('btnFilmMute').innerHTML = icon;
  el('btnMute').setAttribute('aria-label', sfx.muted ? 'Unmute' : 'Mute');
  el('btnFilmMute').setAttribute('aria-label', sfx.muted ? 'Unmute' : 'Mute');
}

function syncFlightModeButton() {
  const btn = el('btnFlightMode');
  const inExplore = mode === 'explore';
  btn.hidden = !inExplore;
  if (!inExplore) return;
  const airborne = flight?.locomotion === 'air';
  btn.textContent = airborne ? 'Land' : 'Fly';
  btn.classList.toggle('active', airborne);
  btn.title = airborne ? 'Drop to Land on Terrain (E)' : 'Take Off into Flight (E)';
}

function syncModeButtons() {
  const inExplore = mode === 'explore';
  const inFlight = mode === 'explore' || mode === 'gate';
  el('btnMouse').textContent = mouseSteerEnabled ? 'Mouse: On' : 'Mouse: Off';
  el('btnMouse').classList.toggle('active', mouseSteerEnabled);
  el('btnMouse').hidden = !inFlight;
  el('btnSlow').textContent = autoCruise ? 'Auto-Fly: On' : 'Auto-Fly: Off';
  el('btnSlow').classList.toggle('active', autoCruise);
  el('btnSlow').title = 'Toggle Auto-Fly Cruise / Hover-Stop (C)';
  el('btnCam').textContent = liveOrbit.enabled ? '360° Orbit' : 'Chase';
  el('btnCam').classList.toggle('active', liveOrbit.enabled);
  el('btnInvert').textContent = invertY ? 'Y: Inverted' : 'Y: Normal';
  el('btnInvert').classList.toggle('active', invertY);
  el('warpSelect').hidden = !inExplore;
  el('btnSlow').hidden = !inExplore;
  el('btnCam').hidden = !inExplore;
  syncFlightModeButton();
  el('courseWrap').hidden = inExplore;
  el('statMainLabel').textContent = inExplore ? 'RINGS' : 'SCORE';
  el('statSubLabel').textContent = inExplore ? 'ALTITUDE' : 'GATES';
  el('btnSwitchMode').textContent = inExplore ? 'Try Ridge Gate Run' : 'Switch to Open Explore';
}

function showCallout(text, tone = 'gold') {
  const box = el('callout');
  box.textContent = text;
  box.className = `show ${tone}`;
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => {
    box.classList.remove('show');
  }, 1250);
}

async function ensureEngine() {
  const q = detectQuality();
  if (engine && engine.quality === q) return engine;
  loading = true;
  el('status').textContent = 'Preparing Khnorng Phsar 3D world…';
  el('btnExplore').disabled = el('btnGateRun').disabled = el('btnFilm').disabled = true;

  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const canvas = el('view');
  const width = q >= 1 ? 1536 : q === 0 ? 1280 : 960;
  const h = Math.round((width * 9) / 16);

  if (engine?.renderer) engine.renderer.dispose();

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

  let gateField = null;
  const freeRings = createFreeRings(stage, u, makeGates());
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
  el('btnExplore').disabled = el('btnGateRun').disabled = el('btnFilm').disabled = false;
  window.ready = true;
  return engine;
}

function hasSteerKey() {
  for (const code of STEER_KEYS) {
    if (keys.has(code)) return true;
  }
  return false;
}

function hasTurnKey() {
  for (const code of TURN_KEYS) {
    if (keys.has(code)) return true;
  }
  return false;
}

function hasMoveZKey() {
  for (const code of MOVE_Z_KEYS) {
    if (keys.has(code)) return true;
  }
  return false;
}

function shapeAimAxis(v) {
  const dz = 0.09;
  const a = Math.abs(v);
  if (a <= dz) return 0;
  return Math.sign(v) * Math.pow((a - dz) / (1 - dz), 1.35);
}

function recomputeMouseAimFromRaw() {
  let tx = shapeAimAxis(mouseAim.rawX) * 0.92;
  let ty = shapeAimAxis(mouseAim.rawY) * 0.88;
  const mag = Math.hypot(tx, ty);
  if (mag > 1) {
    tx /= mag;
    ty /= mag;
  }
  mouseAim.targetX = tx;
  mouseAim.targetY = ty;
}

function isAimGuideVisible() {
  if (
    !mouseSteerEnabled ||
    !mouseAim.inside ||
    !mouseAim.active ||
    liveOrbit.enabled ||
    rightOrbit.active ||
    paused
  ) {
    return false;
  }
  if (mode === 'gate') {
    return !hasSteerKey();
  }
  if (mode === 'explore') {
    return flight?.locomotion === 'air' && (autoCruise || hasMoveZKey()) && !hasTurnKey();
  }
  return false;
}

function syncAimGuide() {
  const guide = el('aimGuide');
  const show = isAimGuideVisible();
  guide.hidden = !show;
  if (!show) return;
  const px = (mouseAim.rawX * 0.5 + 0.5) * 100;
  const py = (-mouseAim.rawY * 0.5 + 0.5) * 100;
  const pxStr = px.toFixed(2);
  const pyStr = py.toFixed(2);
  const dot = el('aimDot');
  dot.style.left = `${pxStr}%`;
  dot.style.top = `${pyStr}%`;
  const line = el('aimSvgLine');
  line.setAttribute('x2', pxStr);
  line.setAttribute('y2', pyStr);
}

function updateMouseAimSmoothing(dt) {
  if (!isAimGuideVisible()) {
    mouseAim.x = 0;
    mouseAim.y = 0;
    return;
  }
  const alpha = 1 - Math.exp(-14 * dt);
  mouseAim.x = mouseAim.targetX === 0 ? 0 : mouseAim.x + (mouseAim.targetX - mouseAim.x) * alpha;
  mouseAim.y = mouseAim.targetY === 0 ? 0 : mouseAim.y + (mouseAim.targetY - mouseAim.y) * alpha;
}

function clearMouseAim(keepInside = false) {
  if (!keepInside) mouseAim.inside = false;
  mouseAim.targetX = 0;
  mouseAim.targetY = 0;
  mouseAim.x = 0;
  mouseAim.y = 0;
  syncAimGuide();
}

function resetTouchStick() {
  touchStick.active = false;
  touchStick.id = null;
  touchStick.x = 0;
  touchStick.y = 0;
  el('touchStick').hidden = true;
  el('touchKnob').style.transform = 'translate(-50%, -50%)';
}

function resetPointerDrags() {
  orbitDrag.active = false;
  orbitDrag.id = null;
  if (rightOrbit.active) {
    rightOrbit.active = false;
    rightOrbit.id = null;
    rightOrbit.moved = false;
    if (!liveOrbit.enabled) {
      liveOrbit.yaw = 0;
      liveOrbit.pitch = 0;
      liveOrbit.zoom = 1;
    }
  }
  resetTouchStick();
}

function activeOrbit() {
  return mode === 'explore' && (liveOrbit.enabled || rightOrbit.active)
    ? { ...liveOrbit, enabled: true }
    : null;
}

function readInput() {
  if (mode === 'gate') {
    let kx = 0;
    let ky = 0;
    if (hasSteerKey()) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky -= 1;
    } else if (touchStick.active && !liveOrbit.enabled) {
      kx = touchStick.x;
      ky = touchStick.y;
    } else if (isAimGuideVisible()) {
      kx = mouseAim.x;
      ky = mouseAim.y;
    }
    kx = clamp(kx, -1, 1);
    ky = clamp(ky, -1, 1);
    if (invertY) ky = -ky;
    return { x: kx, y: ky, slow: slowGlide };
  }

  const airborne = flight?.locomotion === 'air';
  let moveX = 0;
  let moveZ = 0;
  let climb = 0;
  let pitchY = 0;
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

  if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;

  if (airborne) {
    if (keys.has('Space')) climb += 1;
    if (keys.has('KeyQ') || keys.has('ControlLeft') || keys.has('ControlRight')) climb -= 1;
  }

  if (!hasSteerKey() && touchStick.active && !liveOrbit.enabled) {
    moveX = touchStick.x;
    moveZ = touchStick.y;
  } else if (airborne && isAimGuideVisible()) {
    // Hover mouse-aim steers turn & pitch in air without ever forcing forward thrust when idle.
    moveX = mouseAim.x;
    pitchY = mouseAim.y;
  }

  moveX = clamp(moveX, -1, 1);
  moveZ = clamp(moveZ, -1, 1);
  climb = clamp(climb, -1, 1);
  pitchY = clamp(pitchY, -1, 1);
  if (invertY) pitchY = -pitchY;

  return {
    moveX,
    moveZ,
    climb,
    x: moveX,
    y: pitchY,
    sprint,
    cruise: autoCruise,
    slow: slowGlide,
  };
}

function triggerSpin() {
  if (!flight || paused || (mode !== 'explore' && mode !== 'gate')) return false;
  if (mode === 'explore' && flight.locomotion !== 'air') return false;
  const inp = readInput();
  const side = inp.x !== 0 ? Math.sign(inp.x) : 0;
  const ok = flight.spin(side);
  if (ok) sfx.playSpin();
  return ok;
}

function triggerJump() {
  if (!flight || paused || mode !== 'explore') return false;
  const prevLoco = flight.locomotion;
  const ok = flight.jump();
  if (ok && flight.locomotion !== prevLoco) {
    syncModeButtons();
    syncAimGuide();
    updateHud();
  }
  return ok;
}

function toggleFlightMode() {
  if (!flight || paused || mode !== 'explore') return null;
  const nextLoco = flight.toggleFlight();
  if (nextLoco === 'ground') {
    clearMouseAim(true);
  }
  syncModeButtons();
  syncAimGuide();
  updateHud();
  showCallout(nextLoco === 'air' ? 'TAKING OFF — HOVER & FLY!' : 'DROPPING TO LAND', 'gold');
  return nextLoco;
}

function toggleAutoCruise() {
  if (mode !== 'explore') return autoCruise;
  autoCruise = !autoCruise;
  if (isAimGuideVisible()) {
    recomputeMouseAimFromRaw();
  } else {
    clearMouseAim(true);
  }
  syncModeButtons();
  syncAimGuide();
  showCallout(autoCruise ? 'AUTO-FLY ON' : 'HOVER STOP MODE', 'gold');
  return autoCruise;
}

function showTitle() {
  cancelAnimationFrame(rafId);
  sfx.stopMusic();
  mode = 'title';
  paused = false;
  liveOrbit.enabled = false;
  resetPointerDrags();
  clearMouseAim();
  el('titleCard').hidden = false;
  el('view').hidden = true;
  el('gameHud').hidden = true;
  el('filmHud').hidden = true;
  el('pauseModal').hidden = true;
  el('courseBanner').hidden = true;
  syncModeButtons();
  renderBestBadge();
}

async function startFlight(openWorld = true) {
  if (loading) return;
  sfx.unlock();
  try {
    await ensureEngine();
  } catch (err) {
    console.error(err);
    loading = false;
    el('btnExplore').disabled = el('btnGateRun').disabled = el('btnFilm').disabled = false;
    el('status').textContent = 'WebGL 2 could not initialize on this device.';
    return;
  }

  mode = openWorld ? 'explore' : 'gate';
  paused = false;
  autoCruise = false;
  slowGlide = false;
  liveOrbit.enabled = false;
  liveOrbit.yaw = 0;
  liveOrbit.pitch = 0;
  liveOrbit.zoom = 1;
  resetPointerDrags();
  clearMouseAim();
  exploreScore = 0;
  exploreCombo = 1;
  lastRingTime = -99;
  flight = new Flight(openWorld);
  chaseCam.reset();
  resetBlurNext = true;

  if (openWorld) {
    if (engine.gateField) engine.gateField.setVisible(false);
    engine.freeRings.reset();
    engine.freeRings.setVisible(true);
  } else {
    engine.setGates(flight.gates);
    engine.gateField.setVisible(true);
    engine.freeRings.setVisible(false);
  }

  el('titleCard').hidden = true;
  el('view').hidden = false;
  el('gameHud').hidden = false;
  el('filmHud').hidden = true;
  el('pauseModal').hidden = true;
  el('courseBanner').hidden = true;
  el('edgeWarn').hidden = true;
  el('hudCombo').hidden = true;
  el('warpSelect').value = '';
  syncModeButtons();
  updateHud();
  syncAimGuide();

  // Loop Vanthan's Cambodian score smoothly so exploration music never cuts out!
  sfx.startMusic(true, openWorld ? 0 : 0.98);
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
  liveOrbit.enabled = false;
  resetPointerDrags();
  clearMouseAim();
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
  el('btnFilmToggle').textContent = 'Pause';
  syncModeButtons();

  sfx.startMusic(false, 0);
  lastFrameMs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(filmTick);
}

function transitionCourseToOpenWorld() {
  // Seamlessly celebrate summit completion AND unlock all 40 open-world rings with ZERO end-game lock!
  const starCount = stars(flight.collected);
  sfx.playFinish(starCount);

  const prev = best || {};
  const isNewBest = !prev.courseScore || flight.score > prev.courseScore;
  if (isNewBest) {
    best = { ...prev, courseScore: flight.score, courseStars: starCount, courseGates: flight.collected };
    saveBest(best);
  }

  mode = 'explore';
  if (engine.gateField) engine.gateField.setVisible(false);
  engine.freeRings.reset();
  engine.freeRings.setVisible(true);
  syncModeButtons();

  el('bannerStars').textContent = '★'.repeat(starCount) + '☆'.repeat(3 - starCount);
  el('bannerTitle').textContent =
    starCount === 3 ? 'Summit Master!' : starCount >= 1 ? 'Summit Reached!' : 'Ridge Completed!';
  el('bannerStats').textContent = `${flight.collected}/${TOTAL} gates · ${flight.score.toLocaleString()} pts${isNewBest ? ' (NEW BEST!)' : ''} · Open World Active — Keep Exploring!`;
  el('courseBanner').hidden = false;
}

function handleEvents() {
  while (flight.events.length) {
    const ev = flight.events.shift();
    if (ev.type === 'launch') {
      sfx.playLaunch();
      showCallout(mode === 'explore' ? 'TAKING OFF — HOVER & FLY!' : 'TAKEOFF!', 'gold');
    } else if (ev.type === 'land') {
      sfx.playLand();
    } else if (ev.type === 'jump') {
      sfx.playJump?.();
    } else if (ev.type === 'step') {
      sfx.playStep?.(ev.run);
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
    } else if (ev.type === 'course_complete') {
      transitionCourseToOpenWorld();
    }
  }
}

function updateGatePointer() {
  const ptr = el('gatePointer');
  if (!flight || !flight.flying || (mode !== 'gate' && mode !== 'explore')) {
    ptr.hidden = true;
    return;
  }

  let targetPos = null;
  if (mode === 'gate' && flight.next) {
    targetPos = flight.next.center;
  } else if (mode === 'explore' && engine?.freeRings && !liveOrbit.enabled && !rightOrbit.active) {
    const nr = engine.freeRings.nearestRing(flight.world);
    if (nr) targetPos = nr.center;
  }

  if (!targetPos) {
    ptr.hidden = true;
    return;
  }

  const dist = flight.world.distanceTo(targetPos);
  const ndc = targetPos.clone().project(engine.cam);
  const offCenter = Math.abs(ndc.x) > 0.44 || Math.abs(ndc.y) > 0.38 || ndc.z > 1;
  if (!offCenter || dist < 14) {
    ptr.hidden = true;
    return;
  }

  ptr.hidden = false;
  let sx = ndc.z > 1 ? -ndc.x : ndc.x;
  let sy = ndc.z > 1 ? -ndc.y : ndc.y;
  const len = Math.hypot(sx, sy) || 1;
  sx /= len;
  sy /= len;
  ptr.style.left = `${clamp(50 + sx * 39, 8, 92)}%`;
  ptr.style.top = `${clamp(50 - sy * 34, 16, 80)}%`;
  const angleDeg = (Math.atan2(sx, sy) * 180) / Math.PI;
  ptr.querySelector('.pointer-arrow').style.transform = `rotate(${angleDeg}deg)`;
  el('gateDist').textContent = `${Math.round(dist)}m`;
}

function updateHud() {
  if (!flight) return;
  const rawAgl = flight.world.y - height(flight.world.x, -flight.world.z) - 0.86;
  const agl = flight.grounded ? 0 : Math.max(0, Math.round(rawAgl));
  const headingAz = Math.atan2(flight.track.dir.x, -flight.track.dir.z);
  const state = flight.stateLabel || (flight.locomotion === 'ground' ? 'STANDING' : 'HOVERING');
  el('hudCompass').textContent = `${compassLabel(headingAz)} · ${mode === 'explore' ? state : 'GATE RUN'}`;
  el('hudZone').textContent = zoneName(flight.world);

  if (mode === 'gate') {
    el('hudScore').textContent = flight.score.toLocaleString();
    el('hudGates').textContent = `${flight.collected} / ${TOTAL}`;
    const cp = el('hudCombo');
    cp.hidden = flight.combo <= 1;
    cp.textContent = `×${flight.combo}`;
    el('courseFill').style.width = `${clamp((flight.t - 1.5) / 26.8, 0, 1) * 100}%`;
    el('telemetry').textContent = `${Math.round(flight.speed)} m/s · ${agl}m AGL`;
  } else {
    const discovered = engine?.freeRings?.discoveredCount || 0;
    const total = engine?.freeRings?.total || 40;
    el('hudScore').textContent = `${discovered} / ${total}`;
    el('hudGates').textContent = `${agl}m`;
    const cp = el('hudCombo');
    if (flight.elapsed - lastRingTime > 9) exploreCombo = 1;
    cp.hidden = exploreCombo <= 1;
    cp.textContent = `×${exploreCombo}`;
    el('edgeWarn').hidden = !flight.edge;
    const spd = flight.speed < 0.05 ? 0 : Math.round(flight.speed);
    el('telemetry').textContent = `${spd} m/s · ${(flight.distance / 1000).toFixed(2)} km`;
  }

  syncFlightModeButton();

  const r = flight.recharge;
  const bf = el('boostFill');
  const bk = el('boostKey');
  const btnAction = el('btnSpinTouch');
  if (mode === 'explore' && flight.locomotion === 'ground') {
    bf.style.width = '100%';
    bf.classList.remove('charging');
    bf.classList.add('ground');
    el('boostLabel').textContent = 'ON FOOT · PHYSICS MODE';
    if (bk) bk.textContent = 'WASD WALK · SPACE JUMP · E FLY';
    btnAction.textContent = 'JUMP';
    btnAction.classList.toggle('dim', false);
  } else {
    bf.style.width = `${r * 100}%`;
    bf.classList.toggle('charging', r < 1);
    bf.classList.remove('ground');
    el('boostLabel').textContent = r >= 1 ? 'SPIN BOOST READY' : 'RECHARGING SPIN…';
    if (bk) {
      bk.textContent =
        mode === 'explore' ? 'WASD MOVE · SPACE/Q ALT · E LAND' : 'CLICK / SPACE · STEER THROUGH GATES';
    }
    btnAction.textContent = 'SPIN BOOST';
    btnAction.classList.toggle('dim', r < 1 || !flight.flying);
  }
}

function renderGameFrame(dt) {
  const { u, stage, cast, cam, actor, shade, grass, gust, post, gateField, freeRings } = engine;
  u.clock.value = flight.elapsed;
  u.player.value.copy(flight.world);

  chaseCam.update(cam, flight, dt, activeOrbit());
  actor.update(flight.t, flight);
  shade(actor, flight.t, flight.free);
  grass(cam);
  gust(flight.t, flight.boost * 0.72 + (mode === 'gate' ? (flight.combo - 1) * 0.08 : (exploreCombo - 1) * 0.06));

  if (mode === 'gate' && gateField) {
    gateField.sync(flight, flight.elapsed);
  } else if (mode === 'explore') {
    freeRings.update(flight, flight.elapsed, ({ ring, firstTime, discoveredCount, total }) => {
      const trick = flight.rollTime < 0.85;
      if (flight.elapsed - lastRingTime < 9) exploreCombo = Math.min(5, exploreCombo + 1);
      else exploreCombo = 1;
      lastRingTime = flight.elapsed;
      const pts = (100 + (trick ? 100 : 0)) * exploreCombo;
      exploreScore += pts;
      flight.flash = 1;
      sfx.playGatePass(exploreCombo, firstTime, trick);
      const label = firstTime
        ? `${ring.zone.toUpperCase()} RING ${discoveredCount}/${total}${trick ? ' · SPIN!' : ''}`
        : `SKY RING +${pts}${trick ? ' · SPIN!' : ''}`;
      showCallout(label, firstTime || trick ? 'emerald' : 'gold');
      const prev = best || {};
      if (discoveredCount > (prev.rings || 0)) {
        best = { ...prev, rings: discoveredCount };
        saveBest(best);
      }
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
  if (mode !== 'explore' && mode !== 'gate') return;
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) * 0.001));
  lastFrameMs = now;

  if (!paused && flight) {
    updateMouseAimSmoothing(dt);
    const inp = readInput();
    flight.advance(dt, inp);
    handleEvents();
    renderGameFrame(dt);
    updateHud();
    updateGatePointer();
    syncAimGuide();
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
  if (mode !== 'explore' && mode !== 'gate') return;
  paused = p;
  el('pauseModal').hidden = !paused;
  if (paused) {
    resetPointerDrags();
    clearMouseAim();
    sfx.pauseMusic();
  } else {
    lastFrameMs = performance.now();
    resetBlurNext = true;
    syncAimGuide();
    sfx.resumeMusic();
  }
}

function warpTo(key) {
  const lm = LANDMARKS[key];
  if (!lm || !flight) return;
  const x = route(lm.s) + lm.dx;
  flight.teleport(x, lm.s, lm.alt, lm.az, !!lm.grounded);
  if (lm.grounded) clearMouseAim(true);
  chaseCam.reset();
  resetBlurNext = true;
  syncModeButtons();
  updateHud();
  syncAimGuide();
  sfx.playSpin();
  showCallout(`WARPED TO ${lm.label.toUpperCase()}`, 'gold');
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {}
}

// Wire UI buttons
el('btnExplore').onclick = () => startFlight(true);
el('btnGateRun').onclick = () => startFlight(false);
el('btnFilm').onclick = () => startFilmMode();
el('btnResume').onclick = () => setPaused(false);
el('btnPause').onclick = () => setPaused(!paused);
el('btnSwitchMode').onclick = () => startFlight(mode !== 'explore');
el('btnPauseHome').onclick = () => showTitle();
el('btnBannerReplay').onclick = () => startFlight(false);
el('btnBannerClose').onclick = () => {
  el('courseBanner').hidden = true;
};
el('btnFull').onclick = () => toggleFullscreen();
el('btnSpinTouch').onclick = () => {
  if (mode === 'explore' && flight?.locomotion === 'ground') triggerJump();
  else triggerSpin();
};
el('btnFlightMode').onclick = () => toggleFlightMode();

el('warpSelect').onchange = (e) => {
  if (e.target.value) {
    warpTo(e.target.value);
    e.target.value = '';
    e.target.blur();
  }
};
el('btnMouse').onclick = () => {
  mouseSteerEnabled = !mouseSteerEnabled;
  if (!mouseSteerEnabled) {
    clearMouseAim(true);
  } else if (isAimGuideVisible()) {
    recomputeMouseAimFromRaw();
    mouseAim.x = mouseAim.targetX === 0 ? 0 : mouseAim.targetX * 0.42;
    mouseAim.y = mouseAim.targetY === 0 ? 0 : mouseAim.targetY * 0.42;
  }
  syncModeButtons();
  syncAimGuide();
  showCallout(mouseSteerEnabled ? 'MOUSE AIM ON' : 'MOUSE AIM OFF', 'gold');
};
el('btnSlow').onclick = () => toggleAutoCruise();
el('btnCam').onclick = () => {
  liveOrbit.enabled = !liveOrbit.enabled;
  if (liveOrbit.enabled) {
    resetTouchStick();
    clearMouseAim(true);
  } else {
    liveOrbit.yaw = 0;
    liveOrbit.pitch = 0;
    liveOrbit.zoom = 1;
    if (isAimGuideVisible()) {
      recomputeMouseAimFromRaw();
    }
  }
  syncModeButtons();
  syncAimGuide();
  showCallout(liveOrbit.enabled ? '360° ORBIT — DRAG TO LOOK AROUND' : 'CHASE CAMERA', 'gold');
};
el('btnInvert').onclick = () => {
  invertY = !invertY;
  syncModeButtons();
};
el('btnMute').onclick = el('btnFilmMute').onclick = () => {
  sfx.toggleMute();
  syncMuteIcons();
};

// Film controls
el('btnFilmBack').onclick = () => showTitle();
el('btnFilmExplore').onclick = () => startFlight(true);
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
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
    if (document.activeElement?.tagName !== 'SELECT') keys.add(e.code);
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (document.activeElement?.tagName === 'SELECT') return;
  keys.add(e.code);

  if (mode === 'title') {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      startFlight(true);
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

  if (mode === 'gate' ? STEER_KEYS.has(e.code) : TURN_KEYS.has(e.code)) {
    mouseAim.active = false;
    mouseAim.targetX = 0;
    mouseAim.targetY = 0;
    mouseAim.x = 0;
    mouseAim.y = 0;
    syncAimGuide();
  } else if (mode === 'explore' && MOVE_Z_KEYS.has(e.code) && isAimGuideVisible()) {
    recomputeMouseAimFromRaw();
    syncAimGuide();
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'Space') {
    if (!e.repeat) {
      if (mode === 'gate') triggerSpin();
      else if (mode === 'explore' && flight?.locomotion === 'ground') triggerJump();
    }
  } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat) {
      if (mode === 'gate') {
        triggerSpin();
      } else if (mode === 'explore' && flight?.locomotion === 'air') {
        const moving = (flight.vel?.length() || flight.speed || 0) > 1.0 || hasMoveZKey() || autoCruise;
        if (moving) triggerSpin();
      }
    }
  } else if (e.code === 'KeyE') {
    if (!e.repeat) {
      if (mode === 'explore') toggleFlightMode();
      else if (mode === 'gate') triggerSpin();
    }
  } else if (e.code === 'KeyG') {
    if (!e.repeat) el('btnMouse').click();
  } else if (e.code === 'KeyC') {
    if (!e.repeat && mode === 'explore') el('btnSlow').click();
  } else if (e.code === 'KeyV') {
    if (!e.repeat && mode === 'explore') el('btnCam').click();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    setPaused(!paused);
  } else if (e.code === 'KeyR') {
    startFlight(mode === 'explore');
  } else if (e.code === 'KeyM') {
    sfx.toggleMute();
    syncMuteIcons();
  } else if (e.code === 'KeyI') {
    el('btnInvert').click();
  } else if (e.code === 'KeyF') {
    toggleFullscreen();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (!isAimGuideVisible()) {
    mouseAim.targetX = 0;
    mouseAim.targetY = 0;
    mouseAim.x = 0;
    mouseAim.y = 0;
  }
  syncAimGuide();
});

window.addEventListener('blur', () => {
  keys.clear();
  resetPointerDrags();
  clearMouseAim();
});

// Desktop air hover mouse-aim steering, right-drag 360° orbit, left-click jump/spin, and floating touch thumbstick
const canvasEl = el('view');
canvasEl.addEventListener('pointerdown', (e) => {
  sfx.unlock();

  if (mode === 'film') {
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    orbitDrag.active = true;
    orbitDrag.id = e.pointerId;
    orbitDrag.lastX = e.clientX;
    orbitDrag.lastY = e.clientY;
    return;
  }

  if (paused || (mode !== 'explore' && mode !== 'gate')) return;

  if (e.pointerType === 'touch') {
    if (mode === 'explore' && liveOrbit.enabled) {
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {}
      orbitDrag.active = true;
      orbitDrag.id = e.pointerId;
      orbitDrag.lastX = e.clientX;
      orbitDrag.lastY = e.clientY;
      return;
    }

    const now = performance.now();
    if (now - lastTapMs < 290) {
      if (mode === 'explore' && flight?.locomotion === 'ground') triggerJump();
      else triggerSpin();
    }
    lastTapMs = now;

    if (touchStick.active) return;
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    const rect = el('frame').getBoundingClientRect();
    touchStick.active = true;
    touchStick.id = e.pointerId;
    touchStick.originX = e.clientX;
    touchStick.originY = e.clientY;
    touchStick.x = 0;
    touchStick.y = 0;
    const stick = el('touchStick');
    stick.style.left = `${e.clientX - rect.left}px`;
    stick.style.top = `${e.clientY - rect.top}px`;
    el('touchKnob').style.transform = 'translate(-50%, -50%)';
    stick.hidden = false;
    clearMouseAim();
    return;
  }

  // Desktop right-click: temporary 360° orbit in explore mode (ground or air); gate mode triggers spin
  if (e.button === 2) {
    if (mode === 'gate') {
      triggerSpin();
      return;
    }
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    rightOrbit.active = true;
    rightOrbit.id = e.pointerId;
    rightOrbit.startX = e.clientX;
    rightOrbit.startY = e.clientY;
    rightOrbit.lastX = e.clientX;
    rightOrbit.lastY = e.clientY;
    rightOrbit.moved = false;
    clearMouseAim(true);
    return;
  }

  // Desktop left-click: drag pinned orbit if liveOrbit is enabled, Jump on ground, or Spin Boost in air
  if (e.button === 0) {
    if (mode === 'explore' && liveOrbit.enabled) {
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {}
      orbitDrag.active = true;
      orbitDrag.id = e.pointerId;
      orbitDrag.lastX = e.clientX;
      orbitDrag.lastY = e.clientY;
    } else if (mode === 'explore' && flight?.locomotion === 'ground') {
      triggerJump();
    } else {
      triggerSpin();
    }
  }
});

canvasEl.addEventListener('pointermove', (e) => {
  // 1. Film mode or pinned 360° orbit drag
  if (orbitDrag.active && e.pointerId === orbitDrag.id) {
    const dx = e.clientX - orbitDrag.lastX;
    const dy = e.clientY - orbitDrag.lastY;
    orbitDrag.lastX = e.clientX;
    orbitDrag.lastY = e.clientY;
    const span = Math.max(300, canvasEl.clientWidth);
    if (mode === 'film') {
      filmOrbit.yaw -= (dx * 5.2) / span;
      filmOrbit.tilt = clamp(filmOrbit.tilt + (dy * 3.2) / span, -1.45, 1.45);
      filmOrbit.manual = true;
    } else if (mode === 'explore' && liveOrbit.enabled) {
      liveOrbit.yaw -= (dx * 4.8) / span;
      liveOrbit.pitch = clamp(liveOrbit.pitch + (dy * 2.8) / span, -0.75, 1.15);
    }
    return;
  }

  // 2. Temporary right-click 360° orbit drag in explore mode (ground or air)
  if (rightOrbit.active && e.pointerId === rightOrbit.id) {
    const dx = e.clientX - rightOrbit.lastX;
    const dy = e.clientY - rightOrbit.lastY;
    rightOrbit.lastX = e.clientX;
    rightOrbit.lastY = e.clientY;
    if (Math.hypot(e.clientX - rightOrbit.startX, e.clientY - rightOrbit.startY) > 6) {
      rightOrbit.moved = true;
    }
    const span = Math.max(300, canvasEl.clientWidth);
    liveOrbit.yaw -= (dx * 4.8) / span;
    liveOrbit.pitch = clamp(liveOrbit.pitch + (dy * 2.8) / span, -0.75, 1.15);
    return;
  }

  // 3. Floating touch virtual thumbstick
  if (touchStick.active && e.pointerId === touchStick.id) {
    const maxR = 44;
    let dx = e.clientX - touchStick.originX;
    let dy = e.clientY - touchStick.originY;
    const rawDist = Math.hypot(dx, dy);
    const dead = 5;
    if (rawDist <= dead) {
      touchStick.x = 0;
      touchStick.y = 0;
    } else {
      const clampedDist = Math.min(rawDist, maxR);
      const ux = dx / rawDist;
      const uy = dy / rawDist;
      const scale = (clampedDist - dead) / (maxR - dead);
      touchStick.x = clamp(ux * scale, -1, 1);
      touchStick.y = clamp(-uy * scale, -1, 1);
      dx = ux * clampedDist;
      dy = uy * clampedDist;
    }
    el('touchKnob').style.transform = `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    return;
  }

  // 4. Desktop hover mouse-aim steering (active in Gate Run or airborne Open World; never walks/turns on ground)
  if (e.pointerType === 'touch') return;
  if (paused || (mode !== 'explore' && mode !== 'gate')) return;

  const rect = canvasEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
  const ny = clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);

  mouseAim.inside = true;
  mouseAim.rawX = nx;
  mouseAim.rawY = ny;

  const blockedByKeys = mode === 'gate' ? hasSteerKey() : hasTurnKey();
  if (blockedByKeys || (mode === 'explore' && flight?.locomotion !== 'air')) {
    mouseAim.active = false;
    mouseAim.targetX = 0;
    mouseAim.targetY = 0;
    mouseAim.x = 0;
    mouseAim.y = 0;
    syncAimGuide();
    return;
  }

  mouseAim.active = true;
  if (!isAimGuideVisible()) {
    mouseAim.targetX = 0;
    mouseAim.targetY = 0;
    mouseAim.x = 0;
    mouseAim.y = 0;
    syncAimGuide();
    return;
  }

  recomputeMouseAimFromRaw();
  mouseAim.x = mouseAim.targetX === 0 ? 0 : mouseAim.x + (mouseAim.targetX - mouseAim.x) * 0.42;
  mouseAim.y = mouseAim.targetY === 0 ? 0 : mouseAim.y + (mouseAim.targetY - mouseAim.y) * 0.42;
  syncAimGuide();
});

const endPointer = (e) => {
  if (orbitDrag.active && e.pointerId === orbitDrag.id) {
    orbitDrag.active = false;
    orbitDrag.id = null;
  }
  if (rightOrbit.active && e.pointerId === rightOrbit.id) {
    const wasMoved = rightOrbit.moved;
    rightOrbit.active = false;
    rightOrbit.id = null;
    rightOrbit.moved = false;
    if (!liveOrbit.enabled) {
      liveOrbit.yaw = 0;
      liveOrbit.pitch = 0;
      liveOrbit.zoom = 1;
    }
    if (
      e.type === 'pointerup' &&
      !wasMoved &&
      !liveOrbit.enabled &&
      !paused &&
      mode === 'explore' &&
      flight?.locomotion === 'air'
    ) {
      triggerSpin();
    }
    const rect = canvasEl.getBoundingClientRect();
    if (
      rect.width &&
      rect.height &&
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    ) {
      mouseAim.inside = true;
      mouseAim.rawX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      mouseAim.rawY = clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
      if (isAimGuideVisible()) {
        recomputeMouseAimFromRaw();
      }
    } else {
      clearMouseAim();
    }
    syncAimGuide();
  }
  if (touchStick.active && e.pointerId === touchStick.id) {
    resetTouchStick();
  }
  try {
    if (canvasEl.hasPointerCapture?.(e.pointerId)) {
      canvasEl.releasePointerCapture(e.pointerId);
    }
  } catch {}
};
canvasEl.addEventListener('pointerup', endPointer);
canvasEl.addEventListener('pointercancel', endPointer);
canvasEl.addEventListener('pointerleave', () => {
  if (!rightOrbit.active) {
    clearMouseAim();
  }
});
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
el('frame').addEventListener('contextmenu', (e) => {
  if (mode !== 'title') e.preventDefault();
});
canvasEl.addEventListener(
  'wheel',
  (e) => {
    if (mode === 'film') {
      e.preventDefault();
      filmOrbit.zoom = clamp(filmOrbit.zoom * Math.exp(0.001 * e.deltaY), 0.48, 2.6);
      filmOrbit.manual = true;
    } else if (mode === 'explore' && (liveOrbit.enabled || rightOrbit.active)) {
      e.preventDefault();
      liveOrbit.zoom = clamp(liveOrbit.zoom * Math.exp(0.001 * e.deltaY), 0.55, 2.6);
    } else if (mode === 'explore' && !paused) {
      e.preventDefault();
      if (Math.abs(e.deltaY) < 4) return;
      const wantSlow = e.deltaY > 0;
      const now = performance.now();
      if (wantSlow !== slowGlide && now - lastWheelGlideMs > 280) {
        lastWheelGlideMs = now;
        slowGlide = wantSlow;
        showCallout(slowGlide ? 'SLOW GLIDE' : 'NORMAL SPEED', 'gold');
      }
    }
  },
  { passive: false },
);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && (mode === 'explore' || mode === 'gate') && !paused) {
    setPaused(true);
  }
});

function normalizeStepInput(inp) {
  if (!inp || mode !== 'explore') return inp;
  const moveX = inp.moveX ?? inp.x ?? 0;
  const moveZ = inp.moveZ ?? 0;
  const climb = inp.climb ?? 0;
  return {
    ...inp,
    moveX,
    moveZ,
    climb,
    x: inp.x ?? moveX,
    y: inp.y ?? 0,
    sprint: !!inp.sprint,
    cruise: !!inp.cruise,
    slow: !!inp.slow,
  };
}

// Clean test hook for automated verification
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
  get rings() {
    return engine?.freeRings || null;
  },
  get mouseSteer() {
    return mouseSteerEnabled;
  },
  get aimActive() {
    return isAimGuideVisible();
  },
  get slowGlide() {
    return slowGlide;
  },
  get autoCruise() {
    return autoCruise;
  },
  get locomotion() {
    return flight?.locomotion || null;
  },
  get stateLabel() {
    return flight?.stateLabel || null;
  },
  get rightOrbit() {
    return rightOrbit.active;
  },
  readInput: () => readInput(),
  startExplore: () => startFlight(true),
  startGate: () => startFlight(false),
  startFilm: () => startFilmMode(),
  warp: (k) => warpTo(k),
  toggleOrbit: () => el('btnCam').click(),
  toggleAutoCruise: () => toggleAutoCruise(),
  jump: () => triggerJump(),
  takeOff: () => {
    if (!flight) return false;
    const ok = flight.takeOff();
    syncModeButtons();
    syncAimGuide();
    updateHud();
    return ok;
  },
  dropToGround: () => {
    if (!flight) return false;
    const ok = flight.dropToGround();
    clearMouseAim(true);
    syncModeButtons();
    syncAimGuide();
    updateHud();
    return ok;
  },
  toggleFlight: () => toggleFlightMode(),
  spin: () => triggerSpin(),
  stepTest(seconds, inp = null, doRender = true) {
    if (!flight || !engine) return;
    const step = 1 / 60;
    for (let t = 0; t < seconds; t += step) {
      updateMouseAimSmoothing(step);
      const curInp = inp ? normalizeStepInput(inp) : readInput();
      flight.advance(step, curInp);
      chaseCam.update(engine.cam, flight, step, activeOrbit());
      handleEvents();
    }
    if (doRender) {
      resetBlurNext = true;
      renderGameFrame(step);
      updateMouseAimSmoothing(step);
      const curInp = inp ? normalizeStepInput(inp) : readInput();
      flight.advance(step, curInp);
      handleEvents();
      renderGameFrame(step);
      updateHud();
      updateGatePointer();
      syncAimGuide();
    }
  },
};

syncMuteIcons();
syncModeButtons();
renderBestBadge();
