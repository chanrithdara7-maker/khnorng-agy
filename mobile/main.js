/* Hanuman at Khnorng Phsar — Mobile-First 3D Walk & Aerial Flight Edition
   Dynamic Portrait + Landscape viewport resolution (zero stretching),
   multi-touch dual-thumb physics cockpit (stop-when-idle left thumbstick for
   walk/run & hover-flight, context-smart JUMP/SPIN button, FLY/LAND toggle,
   airborne ▲/▼ altitude hold controls, right-side 360° sky orbit drag,
   optional DeviceOrientation tilt steering, haptic feedback), and slide-up
   Khnorng Phsar landmarks drawer sharing the core 3D engine & Vanthan score. */
import * as T from 'three';
import { worldMaterials, world } from '../src/world.js';
import { shadeField, grove } from '../src/grove.js';
import { dancer } from '../src/dancer.js';
import { wind } from '../src/wind.js';
import { lens } from '../src/lens.js';
import { shadow } from '../src/contact.js';
import { V, pos, height, route, heading, clamp } from '../src/path.js';
import { setCamera } from '../src/camera.js';
import { Flight, TOTAL, makeGates, stars } from '../game/flight.js';
import { createGateField, createFreeRings } from '../game/gates.js';
import { createChaseCamera } from '../game/cam.js';
import { SoundEngine } from '../game/audio.js';

const STORAGE_KEY = 'khnorng_agy_best_v2';
const JOY_MAX_R = 46;
const JOY_DEADZONE = 0.1;
const JOY_POWER = 1.3;
const SPIN_CIRCUMFERENCE = 2 * Math.PI * 37;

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
  const sel = el('qualitySelect')?.value || 'auto';
  if (sel !== 'auto') return Number(sel);
  const touchOrSmall =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    Math.min(window.innerWidth || 390, window.innerHeight || 844) < 820;
  return touchOrSmall ? -1 : 0;
}

function computeCanvasSize(q) {
  const canvas = el('view');
  const frame = el('frame');
  const cw = canvas?.clientWidth || frame?.clientWidth || window.innerWidth || 390;
  const ch = canvas?.clientHeight || frame?.clientHeight || window.innerHeight || 844;
  const maxEdge = q >= 1 ? 1280 : q === 0 ? 1024 : 768;
  const scale = Math.min(window.devicePixelRatio || 1, maxEdge / Math.max(cw, ch, 1));
  const w = Math.max(320, Math.round(cw * scale));
  const h = Math.max(320, Math.round(ch * scale));
  return { w, h, aspect: w / h };
}

const sfx = new SoundEngine();
const chaseCam = createChaseCamera();

let engine = null;
let curCanvasSize = computeCanvasSize(detectQuality());
let loading = false;
let mode = 'title'; // 'title' | 'explore' | 'gate' | 'film'
let paused = false;
let invertY = false;
let slowGlide = false;
let autoCruise = false;
let hapticsEnabled = true;
let flight = null;
let lastLocomotion = '';
let exploreScore = 0;
let exploreCombo = 1;
let lastRingTime = -99;
let rafId = 0;
let lastFrameMs = 0;
let calloutTimer = 0;
let resizeTimer = 0;
let resetBlurNext = true;
let best = loadBest();

// Airborne altitude hold button state (multi-touch independent from left stick)
const climbHold = { up: false, down: false, upId: null, downId: null };

// 360° Orbit camera state (locked via #btnOrbit OR temporary via right-side sky drag)
const liveOrbit = { enabled: false, yaw: 0, pitch: 0, zoom: 1 };
const skyOrbit = { active: false, id: null, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false };
let lastSkyTapMs = 0;
let lastSkyTapX = 0;
let lastSkyTapY = 0;

// Film mode state + multi-touch orbit/pinch map
let filmTime = 0;
let filmPlaying = true;
let filmOrbit = { yaw: 0, tilt: 0, zoom: 1, manual: false };
const filmPointers = new Map();
let filmPinchDist = 0;

// Left thumbstick state (dynamic under thumb on left 58% of screen, resting bottom-left)
const joy = {
  active: false,
  id: null,
  originX: 0,
  originY: 0,
  targetX: 0,
  targetY: 0,
  x: 0,
  y: 0,
};

// Optional Tilt / Gyro steering state
const tilt = {
  enabled: false,
  calibrated: false,
  seenEvent: false,
  listenerBound: false,
  probeTimer: 0,
  baseRoll: 0,
  basePitch: 0,
  x: 0,
  y: 0,
};

// Keyboard support for tablets with keyboards & desktop testing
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
const keys = new Set();

function haptic(pattern) {
  if (!hapticsEnabled) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}

function hasSteerKey() {
  for (const code of STEER_KEYS) {
    if (keys.has(code)) return true;
  }
  return false;
}

function resetClimbHold() {
  climbHold.up = false;
  climbHold.down = false;
  climbHold.upId = null;
  climbHold.downId = null;
  const upBtn = el('btnClimbUp');
  const downBtn = el('btnClimbDown');
  if (upBtn) {
    upBtn.classList.remove('active');
    upBtn.setAttribute('aria-pressed', 'false');
  }
  if (downBtn) {
    downBtn.classList.remove('active');
    downBtn.setAttribute('aria-pressed', 'false');
  }
}

function renderBestBadge() {
  const badge = el('bestBadge');
  if (!best) {
    badge.hidden = true;
    return;
  }
  const parts = [];
  if (best.rings) parts.push(`${best.rings}/40 Sky Rings`);
  if (best.courseScore) {
    const s = '★'.repeat(best.courseStars || 0) + '☆'.repeat(3 - (best.courseStars || 0));
    parts.push(`Gate Run ${best.courseScore.toLocaleString()} ${s}`);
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

function syncSettingsUI() {
  const tiltBtn = el('btnTilt');
  tiltBtn.classList.toggle('active', tilt.enabled);
  tiltBtn.setAttribute('aria-pressed', String(tilt.enabled));
  tiltBtn.querySelector('.setting-state').textContent = tilt.enabled ? 'On' : 'Off';

  const invBtn = el('btnInvert');
  invBtn.classList.toggle('active', invertY);
  invBtn.setAttribute('aria-pressed', String(invertY));
  invBtn.querySelector('.setting-state').textContent = invertY ? 'Inverted' : 'Normal';

  const hapBtn = el('btnHaptics');
  hapBtn.classList.toggle('active', hapticsEnabled);
  hapBtn.setAttribute('aria-pressed', String(hapticsEnabled));
  hapBtn.querySelector('.setting-state').textContent = hapticsEnabled ? 'On' : 'Off';

  const cruiseBtn = el('btnAutoCruise');
  cruiseBtn.classList.toggle('active', autoCruise);
  cruiseBtn.setAttribute('aria-pressed', String(autoCruise));
  cruiseBtn.querySelector('.setting-state').textContent = autoCruise ? 'Auto-Fly' : 'Hover';

  el('pauseQualitySelect').value = el('qualitySelect').value;
}

function syncModeButtons() {
  const inExplore = mode === 'explore';
  const isGround = inExplore && (!flight || flight.locomotion === 'ground');
  const isAir = inExplore && flight?.locomotion === 'air';
  lastLocomotion = flight?.locomotion || '';

  el('actionPills').hidden = !inExplore;

  const btnGlide = el('btnGlide');
  btnGlide.hidden = !inExplore;
  btnGlide.classList.toggle('emerald-active', slowGlide);
  btnGlide.setAttribute('aria-pressed', String(slowGlide));
  btnGlide.querySelector('.pill-txt').textContent = slowGlide ? 'Slow' : 'Glide';

  const btnOrbit = el('btnOrbit');
  btnOrbit.hidden = !inExplore;
  btnOrbit.classList.toggle('active', liveOrbit.enabled);
  btnOrbit.setAttribute('aria-pressed', String(liveOrbit.enabled));

  const btnFlight = el('btnFlightMode');
  btnFlight.hidden = !inExplore;
  btnFlight.classList.toggle('emerald-active', isAir);
  btnFlight.setAttribute('aria-pressed', String(isAir));
  btnFlight.querySelector('.pill-txt').textContent = isAir ? 'LAND' : 'FLY';
  el('iconFly').toggleAttribute('hidden', isAir);
  el('iconLand').toggleAttribute('hidden', !isAir);

  const altBox = el('altControls');
  altBox.hidden = !isAir;
  if (!isAir) resetClimbHold();

  const btnSpin = el('btnSpin');
  el('iconJump').toggleAttribute('hidden', !isGround);
  el('iconSpin').toggleAttribute('hidden', isGround);
  el('spinLabel').textContent = isGround ? 'JUMP' : 'SPIN';
  btnSpin.setAttribute('aria-label', isGround ? 'Jump' : 'Spin Boost');
  btnSpin.classList.toggle('jump-mode', isGround);

  el('courseWrap').hidden = inExplore;
  el('hudMainLabel').textContent = inExplore ? 'RINGS' : 'SCORE';
  el('hudSubLabel').textContent = inExplore ? 'ALT' : 'GATES';
  el('btnSwitchMode').textContent = inExplore ? 'Ridge Gate Run' : 'Open World';

  el('btnSheetExplore').classList.toggle('active', mode === 'explore');
  el('btnSheetGate').classList.toggle('active', mode === 'gate');
  el('btnSheetFilm').classList.toggle('active', mode === 'film');

  syncSpinRing();
}

function syncSpinRing() {
  const isGround = mode === 'explore' && (!flight || flight.locomotion === 'ground');
  const btn = el('btnSpin');
  if (isGround) {
    const canAct = !flight || !!flight.grounded || !!flight.canDoubleJump;
    el('spinRingFill').style.strokeDashoffset = canAct ? '0' : SPIN_CIRCUMFERENCE.toFixed(2);
    btn.classList.toggle('charging', !canAct);
    return;
  }
  const r = flight ? clamp(flight.recharge, 0, 1) : 1;
  const ready = r >= 1 && !!flight?.flying;
  el('spinRingFill').style.strokeDashoffset = (SPIN_CIRCUMFERENCE * (1 - r)).toFixed(2);
  btn.classList.toggle('charging', !ready);
}

function showCallout(text, tone = 'gold') {
  const box = el('callout');
  box.textContent = text;
  box.className = `show ${tone}`;
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => {
    box.classList.remove('show');
  }, 1300);
}

function resizeCanvas(force = false) {
  const q = engine ? engine.quality : detectQuality();
  const next = computeCanvasSize(q);
  if (!engine) {
    curCanvasSize = next;
    return;
  }
  if (!force && next.w === curCanvasSize.w && next.h === curCanvasSize.h) return;
  curCanvasSize = next;
  engine.renderer.setSize(next.w, next.h, false);
  engine.cam.aspect = next.w / next.h;
  engine.cam.updateProjectionMatrix();
  engine.post.resize?.(next.w, next.h);
  resetBlurNext = true;

  if (mode === 'film' && !filmPlaying) {
    renderFilmFrame(filmTime);
  } else if ((mode === 'explore' || mode === 'gate') && paused && flight) {
    renderGameFrame(1 / 60);
  }
}

function scheduleResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => resizeCanvas(false), 65);
}

async function ensureEngine() {
  const q = detectQuality();
  if (engine && engine.quality === q) {
    resizeCanvas(false);
    return engine;
  }
  loading = true;
  el('status').textContent = 'Preparing Khnorng Phsar 3D world…';
  el('btnExplore').disabled = el('btnGateRun').disabled = el('btnFilm').disabled = true;

  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const canvas = el('view');
  const size = computeCanvasSize(q);
  curCanvasSize = size;

  if (engine) {
    engine.post?.dispose?.();
    engine.renderer?.dispose?.();
  }

  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(size.w, size.h, false);

  const cam = new T.PerspectiveCamera(60, size.w / size.h, 0.06, 4000);
  const stage = new T.Scene();
  const cast = new T.Scene();
  const u = await worldMaterials();
  const bake = shadeField(u);
  world(stage, u, q, bake);
  const grass = await grove(stage, u, bake, q);
  const gust = wind(stage, u);
  const actor = dancer(cast, u);
  const shade = shadow(u, q < 0 ? 192 : 320);
  const post = lens(renderer, size.w, size.h, q);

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

function resetJoystick() {
  joy.active = false;
  joy.id = null;
  joy.targetX = 0;
  joy.targetY = 0;
  joy.x = 0;
  joy.y = 0;
  const base = el('joyBase');
  base.classList.remove('active');
  base.style.left = '';
  base.style.top = '';
  el('joyKnob').style.transform = 'translate(-50%, -50%)';
}

function resetPointerDrags() {
  resetJoystick();
  resetClimbHold();
  if (skyOrbit.active) {
    skyOrbit.active = false;
    skyOrbit.id = null;
    skyOrbit.moved = false;
    if (!liveOrbit.enabled) {
      liveOrbit.yaw = 0;
      liveOrbit.pitch = 0;
      liveOrbit.zoom = 1;
    }
  }
  filmPointers.clear();
  filmPinchDist = 0;
}

function updateJoySmoothing(dt) {
  if (!joy.active) {
    joy.x = 0;
    joy.y = 0;
    return;
  }
  const alpha = 1 - Math.exp(-18 * dt);
  joy.x = joy.targetX === 0 ? 0 : joy.x + (joy.targetX - joy.x) * alpha;
  joy.y = joy.targetY === 0 ? 0 : joy.y + (joy.targetY - joy.y) * alpha;
}

function activeOrbit() {
  return mode === 'explore' && (liveOrbit.enabled || skyOrbit.active)
    ? { ...liveOrbit, enabled: true }
    : null;
}

function readInput() {
  // Ridge Gate Run keeps exact cross-track (x, y) steering unchanged
  if (mode === 'gate') {
    let kx = 0;
    let ky = 0;
    if (hasSteerKey()) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky -= 1;
    } else if (joy.active) {
      kx = joy.x + (tilt.enabled ? tilt.x * 0.25 : 0);
      ky = joy.y + (tilt.enabled ? tilt.y * 0.25 : 0);
    } else if (tilt.enabled) {
      kx = tilt.x;
      ky = tilt.y;
    }
    kx = clamp(kx, -1, 1);
    ky = clamp(ky, -1, 1);
    if (invertY) ky = -ky;
    return { x: kx, y: ky, slow: slowGlide };
  }

  // Open World Physics: Stop-when-idle on ground & mid-air hover-stop
  const isGround = !flight || flight.locomotion === 'ground';
  let moveX = 0;
  let moveZ = 0;
  let climb = 0;
  let pitchY = 0;
  let sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

  if (hasSteerKey()) {
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
  } else if (joy.active) {
    moveX = joy.x + (tilt.enabled ? tilt.x * 0.25 : 0);
    moveZ = joy.y;
    if (isGround && joy.y > 0.78) sprint = true;
  } else if (tilt.enabled) {
    moveX = tilt.x;
    if (isGround) moveZ = tilt.y;
    else if (autoCruise) pitchY = invertY ? -tilt.y : tilt.y;
  }

  if (!isGround) {
    if (climbHold.up || keys.has('Space')) climb += 1;
    if (climbHold.down || keys.has('KeyQ') || keys.has('ControlLeft') || keys.has('ControlRight')) climb -= 1;
    if (climb !== 0) pitchY = climb * 0.35;
  }

  moveX = clamp(moveX, -1, 1);
  moveZ = clamp(moveZ, -1, 1);
  climb = clamp(climb, -1, 1);
  pitchY = clamp(pitchY, -1, 1);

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
  const inp = readInput();
  const side = inp.x !== 0 ? Math.sign(inp.x) : 0;
  const ok = flight.spin(side);
  if (ok) {
    sfx.playSpin();
    haptic(18);
    syncSpinRing();
  }
  return ok;
}

function triggerJump() {
  if (!flight || paused || mode !== 'explore') return false;
  const ok = flight.jump?.() || false;
  if (ok) {
    handleEvents();
    syncModeButtons();
    updateHud();
  }
  return ok;
}

function doTakeOff() {
  if (!flight || paused || mode !== 'explore') return false;
  const ok = flight.takeOff?.() || false;
  if (ok) {
    handleEvents();
    syncModeButtons();
    updateHud();
  }
  return ok;
}

function doDropToGround() {
  if (!flight || paused || mode !== 'explore') return false;
  resetClimbHold();
  const ok = flight.dropToGround?.() || false;
  if (ok) {
    haptic(12);
    handleEvents();
    syncModeButtons();
    updateHud();
    showCallout('DROPPING TO LAND', 'emerald');
  }
  return ok;
}

function toggleFlightMode() {
  if (!flight || paused || mode !== 'explore') return null;
  const loc = flight.toggleFlight?.() ?? flight.locomotion;
  if (loc === 'ground') {
    resetClimbHold();
    haptic(12);
    handleEvents();
    showCallout('DROPPING TO LAND', 'emerald');
  } else {
    handleEvents();
  }
  syncModeButtons();
  updateHud();
  return loc;
}

function triggerPrimaryAction() {
  if (!flight || paused || (mode !== 'explore' && mode !== 'gate')) return false;
  if (mode === 'explore' && flight.locomotion === 'ground') {
    return triggerJump();
  }
  return triggerSpin();
}

function toggleGlide() {
  if (mode !== 'explore') return;
  slowGlide = !slowGlide;
  haptic(8);
  syncModeButtons();
  showCallout(slowGlide ? 'SLOW GLIDE · PRECISION' : 'FULL SPEED', slowGlide ? 'emerald' : 'gold');
}

function toggleAutoCruise() {
  autoCruise = !autoCruise;
  haptic(8);
  syncSettingsUI();
  showCallout(autoCruise ? 'AUTO-FLY CRUISE ON' : 'HOVER-STOP MODE', autoCruise ? 'emerald' : 'gold');
}

function toggleOrbit() {
  if (mode !== 'explore') return;
  liveOrbit.enabled = !liveOrbit.enabled;
  if (liveOrbit.enabled) {
    if (Math.abs(liveOrbit.yaw) < 0.05 && Math.abs(liveOrbit.pitch) < 0.05) {
      liveOrbit.yaw = 0.48;
      liveOrbit.pitch = 0.06;
    }
  } else {
    liveOrbit.yaw = 0;
    liveOrbit.pitch = 0;
    liveOrbit.zoom = 1;
  }
  haptic(8);
  syncModeButtons();
  showCallout(liveOrbit.enabled ? '360° ORBIT LOCKED' : 'CHASE CAMERA', 'gold');
}

function openWarpSheet() {
  if (mode !== 'explore' && mode !== 'gate') return;
  resetPointerDrags();
  syncModeButtons();
  el('warpSheet').hidden = false;
  el('btnMap').classList.add('active');
}

function closeWarpSheet() {
  el('warpSheet').hidden = true;
  el('btnMap').classList.remove('active');
}

function onDeviceOrientation(e) {
  if (!tilt.enabled) return;
  if (e.beta == null || e.gamma == null) return;
  tilt.seenEvent = true;
  clearTimeout(tilt.probeTimer);

  const orientAngle =
    (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number'
      ? screen.orientation.angle
      : typeof window.orientation === 'number'
        ? window.orientation
        : 0) % 360;

  let roll = e.gamma;
  let pitch = e.beta;
  if (orientAngle === 90) {
    roll = e.beta;
    pitch = -e.gamma;
  } else if (orientAngle === 270 || orientAngle === -90) {
    roll = -e.beta;
    pitch = e.gamma;
  } else if (orientAngle === 180) {
    roll = -e.gamma;
    pitch = -e.beta;
  }

  if (!tilt.calibrated) {
    tilt.baseRoll = roll;
    tilt.basePitch = pitch;
    tilt.calibrated = true;
  }

  const shapeTilt = (deg) => {
    const dead = 3.5;
    const span = 24;
    const a = Math.abs(deg);
    if (a <= dead) return 0;
    return Math.sign(deg) * clamp((a - dead) / span, 0, 1);
  };

  const tx = shapeTilt(roll - tilt.baseRoll);
  const ty = shapeTilt(tilt.basePitch - pitch);
  tilt.x = tilt.x * 0.72 + tx * 0.28;
  tilt.y = tilt.y * 0.72 + ty * 0.28;
}

async function toggleTiltSteering() {
  if (tilt.enabled) {
    tilt.enabled = false;
    tilt.calibrated = false;
    tilt.x = 0;
    tilt.y = 0;
    clearTimeout(tilt.probeTimer);
    syncSettingsUI();
    showCallout('TILT STEERING OFF', 'muted');
    return;
  }

  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    showCallout('Tilt sensor unavailable on this device', 'muted');
    return;
  }

  if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const perm = await window.DeviceOrientationEvent.requestPermission();
      if (perm !== 'granted') {
        showCallout('Tilt sensor unavailable on this device', 'muted');
        return;
      }
    } catch {
      showCallout('Tilt sensor unavailable on this device', 'muted');
      return;
    }
  }

  if (!tilt.listenerBound) {
    window.addEventListener('deviceorientation', onDeviceOrientation);
    tilt.listenerBound = true;
  }
  tilt.enabled = true;
  tilt.calibrated = false;
  tilt.seenEvent = false;
  tilt.x = 0;
  tilt.y = 0;
  syncSettingsUI();
  showCallout('TILT CALIBRATED — TILT TO FLY', 'emerald');

  clearTimeout(tilt.probeTimer);
  tilt.probeTimer = setTimeout(() => {
    if (tilt.enabled && !tilt.seenEvent) {
      tilt.enabled = false;
      tilt.x = 0;
      tilt.y = 0;
      syncSettingsUI();
      showCallout('Tilt sensor unavailable on this device', 'muted');
    }
  }, 1200);
}

function showTitle() {
  cancelAnimationFrame(rafId);
  sfx.stopMusic();
  mode = 'title';
  paused = false;
  liveOrbit.enabled = false;
  resetPointerDrags();
  closeWarpSheet();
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
  const q = detectQuality();
  if (!engine || engine.quality !== q) {
    try {
      await ensureEngine();
    } catch (err) {
      console.error(err);
      loading = false;
      el('btnExplore').disabled = el('btnGateRun').disabled = el('btnFilm').disabled = false;
      el('status').textContent = 'WebGL 2 could not initialize on this device.';
      return;
    }
  }

  mode = openWorld ? 'explore' : 'gate';
  paused = false;
  slowGlide = false;
  autoCruise = false;
  liveOrbit.enabled = false;
  liveOrbit.yaw = 0;
  liveOrbit.pitch = 0;
  liveOrbit.zoom = 1;
  resetPointerDrags();
  closeWarpSheet();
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
  resizeCanvas(false);
  syncModeButtons();
  syncSettingsUI();
  updateHud();

  sfx.startMusic(true, openWorld ? 0 : 0.98);
  lastFrameMs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(gameTick);
}

async function startFilmMode() {
  if (loading) return;
  sfx.unlock();
  const q = detectQuality();
  if (!engine || engine.quality !== q) {
    try {
      await ensureEngine();
    } catch (err) {
      console.error(err);
      loading = false;
      el('btnExplore').disabled = el('btnGateRun').disabled = el('btnFilm').disabled = false;
      el('status').textContent = 'WebGL 2 could not initialize on this device.';
      return;
    }
  }

  mode = 'film';
  paused = false;
  liveOrbit.enabled = false;
  resetPointerDrags();
  closeWarpSheet();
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
  resizeCanvas(false);
  syncModeButtons();

  sfx.startMusic(false, 0);
  lastFrameMs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(filmTick);
}

function transitionCourseToOpenWorld() {
  const starCount = stars(flight.collected);
  sfx.playFinish(starCount);
  haptic([24, 36, 24, 36, 48]);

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
  el('bannerStats').textContent = `${flight.collected}/${TOTAL} gates · ${flight.score.toLocaleString()} pts${isNewBest ? ' · NEW BEST' : ''} · Open World Active!`;
  el('courseBanner').hidden = false;
}

function handleEvents() {
  while (flight.events.length) {
    const ev = flight.events.shift();
    if (ev.type === 'launch') {
      sfx.playLaunch();
      haptic(22);
      showCallout(mode === 'explore' ? 'TAKING OFF — HOVER & FLY!' : 'TAKEOFF!', 'gold');
    } else if (ev.type === 'land') {
      sfx.playLand();
      haptic(18);
    } else if (ev.type === 'jump') {
      sfx.playJump?.();
      haptic(10);
    } else if (ev.type === 'step') {
      sfx.playStep?.(ev.run);
    } else if (ev.type === 'pass') {
      sfx.playGatePass(ev.combo, ev.center, ev.trick);
      haptic(ev.center || ev.trick ? [14, 22, 22] : 14);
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
  } else if (mode === 'explore' && engine?.freeRings && !liveOrbit.enabled && !skyOrbit.active) {
    const nr = engine.freeRings.nearestRing(flight.world);
    if (nr) targetPos = nr.center;
  }

  if (!targetPos) {
    ptr.hidden = true;
    return;
  }

  const dist = flight.world.distanceTo(targetPos);
  const ndc = targetPos.clone().project(engine.cam);
  const offCenter = Math.abs(ndc.x) > 0.48 || Math.abs(ndc.y) > 0.42 || ndc.z > 1;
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
  ptr.style.left = `${clamp(50 + sx * 38, 10, 90)}%`;
  ptr.style.top = `${clamp(50 - sy * 32, 16, 72)}%`;
  const angleDeg = (Math.atan2(sx, sy) * 180) / Math.PI;
  ptr.querySelector('.pointer-arrow').style.transform = `rotate(${angleDeg}deg)`;
  el('gateDist').textContent = `${Math.round(dist)}m`;
}

function updateHud() {
  if (!flight) return;
  if (flight.locomotion !== lastLocomotion) {
    syncModeButtons();
  }
  const agl = flight.grounded
    ? 0
    : Math.max(0, Math.round(flight.world.y - height(flight.world.x, -flight.world.z)));
  const st = flight.stateLabel || (flight.locomotion === 'ground' ? 'STANDING' : 'FLYING');
  const isAir = mode === 'gate' || flight.locomotion === 'air';

  el('hudZone').textContent = zoneName(flight.world);
  const stateEl = el('hudState');
  stateEl.textContent = st;
  stateEl.classList.toggle('air', isAir);
  stateEl.classList.toggle('slide', st === 'SLIDING');
  el('hudStateDot').classList.toggle('air', isAir);
  el('hudSpeed').textContent = `${Math.round(flight.speed)} m/s`;

  if (mode === 'gate') {
    el('hudMainVal').textContent = flight.score.toLocaleString();
    el('hudSubVal').textContent = `${flight.collected}/${TOTAL}`;
    const cp = el('hudCombo');
    cp.hidden = flight.combo <= 1;
    cp.textContent = `×${flight.combo}`;
    el('courseFill').style.width = `${clamp((flight.t - 1.5) / 26.8, 0, 1) * 100}%`;
    el('edgeWarn').hidden = true;
  } else {
    const discovered = engine?.freeRings?.discoveredCount || 0;
    const total = engine?.freeRings?.total || 40;
    el('hudMainVal').textContent = `${discovered}/${total}`;
    el('hudSubVal').textContent = `${agl}m`;
    const cp = el('hudCombo');
    if (flight.elapsed - lastRingTime > 9) exploreCombo = 1;
    cp.hidden = exploreCombo <= 1;
    cp.textContent = `×${exploreCombo}`;
    el('edgeWarn').hidden = !flight.edge;
  }

  syncSpinRing();
}

function renderGameFrame(dt) {
  const { u, stage, cast, cam, actor, shade, grass, gust, post, gateField, freeRings } = engine;
  u.clock.value = flight.elapsed;
  u.player.value.copy(flight.world);

  chaseCam.update(cam, flight, dt, activeOrbit());
  actor.update(flight.t, flight);
  shade(actor, flight.t, flight.free);
  grass(cam);
  gust(
    flight.t,
    flight.boost * 0.72 + (mode === 'gate' ? (flight.combo - 1) * 0.08 : (exploreCombo - 1) * 0.06),
  );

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
      haptic(firstTime || trick ? [14, 24, 22] : 14);
      const label = firstTime
        ? `${ring.zone.toUpperCase()} ${discoveredCount}/${total}${trick ? ' · SPIN!' : ''}`
        : `SKY RING +${pts}${trick ? ' · SPIN!' : ''}`;
      showCallout(label, firstTime || trick ? 'emerald' : 'gold');
      const cp = el('hudCombo');
      cp.classList.add('pop');
      setTimeout(() => cp.classList.remove('pop'), 180);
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
    updateJoySmoothing(dt);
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

  // Subtle portrait FOV adaptation in Film mode so Hanuman & peaks breathe cleanly
  const portraitBoost = clamp((1.15 - (cam.aspect || 1.777)) / 0.7, 0, 1);
  if (portraitBoost > 0) {
    cam.fov = Math.min(82, cam.fov + portraitBoost * 12);
    cam.updateProjectionMatrix();
  }

  if (filmOrbit.manual) {
    const aim = pos(t);
    aim.y += 0.076;
    const rel = cam.position.clone().sub(aim);
    const a = Math.atan2(rel.x, rel.z) + filmOrbit.yaw;
    const e = clamp(Math.asin(clamp(rel.y / Math.max(0.001, rel.length()), -1, 1)) + filmOrbit.tilt, -1.39, 1.46);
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
  if (paused) closeWarpSheet();
  el('pauseModal').hidden = !paused;
  el('btnPause').classList.toggle('active', paused);
  syncSettingsUI();
  if (paused) {
    resetPointerDrags();
    sfx.pauseMusic();
  } else {
    lastFrameMs = performance.now();
    resetBlurNext = true;
    sfx.resumeMusic();
  }
}

function warpTo(key) {
  const lm = LANDMARKS[key];
  if (!lm || !flight) return false;
  if (mode === 'gate') {
    mode = 'explore';
    if (engine.gateField) engine.gateField.setVisible(false);
    engine.freeRings.reset();
    engine.freeRings.setVisible(true);
  }
  const x = route(lm.s) + lm.dx;
  flight.teleport(x, lm.s, lm.alt, lm.az, !!lm.grounded);
  resetClimbHold();
  chaseCam.reset();
  resetBlurNext = true;
  closeWarpSheet();
  sfx.playSpin();
  haptic([12, 18, 28]);
  syncModeButtons();
  showCallout(`WARPED TO ${lm.label.toUpperCase()}`, lm.grounded ? 'gold' : 'emerald');
  updateHud();
  return true;
}

// Wire Title & HUD UI Buttons
el('btnExplore').onclick = () => startFlight(true);
el('btnGateRun').onclick = () => startFlight(false);
el('btnFilm').onclick = () => startFilmMode();

el('btnMap').onclick = () => {
  if (el('warpSheet').hidden) openWarpSheet();
  else closeWarpSheet();
};
el('btnSheetClose').onclick = () => closeWarpSheet();
el('warpBackdrop').onclick = () => closeWarpSheet();
el('btnSheetExplore').onclick = () => startFlight(true);
el('btnSheetGate').onclick = () => startFlight(false);
el('btnSheetFilm').onclick = () => startFilmMode();
el('btnSheetTitle').onclick = () => showTitle();

document.querySelectorAll('[data-warp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    warpTo(btn.dataset.warp);
  });
});

el('btnGlide').onclick = () => toggleGlide();
el('btnOrbit').onclick = () => toggleOrbit();
el('btnFlightMode').onclick = () => {
  sfx.unlock();
  toggleFlightMode();
};

// Multi-touch Airborne Altitude Hold Buttons (▲ Ascend / ▼ Descend & Land)
function bindClimbHold(btn, key) {
  const idKey = `${key}Id`;
  const release = (e) => {
    if (e && climbHold[idKey] !== null && e.pointerId !== climbHold[idKey]) return;
    climbHold[key] = false;
    climbHold[idKey] = null;
    btn.classList.remove('active');
    btn.setAttribute('aria-pressed', 'false');
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sfx.unlock();
    if (paused || mode !== 'explore' || flight?.locomotion !== 'air') return;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {}
    climbHold[key] = true;
    climbHold[idKey] = e.pointerId;
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    haptic(6);
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}

bindClimbHold(el('btnClimbUp'), 'up');
bindClimbHold(el('btnClimbDown'), 'down');

// Zero-latency Context-Smart JUMP / SPIN button (instant on pointerdown + deduped click)
let spinPointerMs = 0;
el('btnSpin').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sfx.unlock();
  spinPointerMs = performance.now();
  triggerPrimaryAction();
});
el('btnSpin').addEventListener('click', () => {
  if (performance.now() - spinPointerMs < 450) return;
  sfx.unlock();
  triggerPrimaryAction();
});

el('btnMute').onclick = el('btnFilmMute').onclick = () => {
  sfx.toggleMute();
  syncMuteIcons();
};
el('btnPause').onclick = () => setPaused(!paused);
el('btnResume').onclick = () => setPaused(false);
el('btnSwitchMode').onclick = () => startFlight(mode !== 'explore');
el('btnPauseHome').onclick = () => showTitle();

el('btnTilt').onclick = () => toggleTiltSteering();
el('btnInvert').onclick = () => {
  invertY = !invertY;
  haptic(8);
  syncSettingsUI();
  showCallout(invertY ? 'PITCH INVERTED' : 'PITCH NORMAL', 'gold');
};
el('btnHaptics').onclick = () => {
  hapticsEnabled = !hapticsEnabled;
  if (hapticsEnabled) haptic(12);
  syncSettingsUI();
};
el('btnAutoCruise').onclick = () => toggleAutoCruise();

el('qualitySelect').onchange = () => {
  el('pauseQualitySelect').value = el('qualitySelect').value;
};
el('pauseQualitySelect').onchange = async () => {
  el('qualitySelect').value = el('pauseQualitySelect').value;
  if (engine && (mode === 'explore' || mode === 'gate')) {
    const q = detectQuality();
    if (engine.quality !== q) {
      engine.quality = q;
      resizeCanvas(true);
      showCallout(q > 0 ? 'HIGH RESOLUTION' : q === 0 ? 'BALANCED RESOLUTION' : 'FAST MOBILE MODE', 'gold');
    }
  }
};

el('btnBannerReplay').onclick = () => startFlight(false);
el('btnBannerClose').onclick = () => {
  el('courseBanner').hidden = true;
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

// Multi-Touch Canvas Input: Left 58% Floating Thumbstick + Right 42% Sky 360° Drag + Film Pinch-Zoom
const canvasEl = el('view');

function getPinchDistance() {
  const pts = Array.from(filmPointers.values());
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

canvasEl.addEventListener('pointerdown', (e) => {
  sfx.unlock();

  if (mode === 'film') {
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    filmPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (filmPointers.size === 2) {
      filmPinchDist = getPinchDistance();
    }
    return;
  }

  if (paused || !el('warpSheet').hidden || (mode !== 'explore' && mode !== 'gate')) return;
  if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;

  const rect = canvasEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const localX = e.clientX - rect.left;
  const localY = e.clientY - rect.top;

  const isRightMouse = e.pointerType === 'mouse' && e.button === 2;
  const inLeftZone = !isRightMouse && localX <= rect.width * 0.58;

  if (inLeftZone && !joy.active) {
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    joy.active = true;
    joy.id = e.pointerId;
    joy.originX = e.clientX;
    joy.originY = e.clientY;
    joy.targetX = 0;
    joy.targetY = 0;
    joy.x = 0;
    joy.y = 0;

    const padX = 64;
    const padTop = 86;
    const padBottom = 64;
    const cx = clamp(localX, padX, Math.max(padX, rect.width - padX));
    const cy = clamp(localY, padTop, Math.max(padTop, rect.height - padBottom));
    const base = el('joyBase');
    base.classList.add('active');
    base.style.left = `${cx.toFixed(1)}px`;
    base.style.top = `${cy.toFixed(1)}px`;
    el('joyKnob').style.transform = 'translate(-50%, -50%)';
    return;
  }

  // Right 42% of canvas (or second thumb while steering): 360° sky orbit drag + double-tap Jump/Spin
  if (!skyOrbit.active) {
    if (!isRightMouse) {
      const now = performance.now();
      if (now - lastSkyTapMs < 320 && Math.hypot(e.clientX - lastSkyTapX, e.clientY - lastSkyTapY) < 64) {
        lastSkyTapMs = 0;
        triggerPrimaryAction();
      } else {
        lastSkyTapMs = now;
        lastSkyTapX = e.clientX;
        lastSkyTapY = e.clientY;
      }
    }
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    skyOrbit.active = true;
    skyOrbit.id = e.pointerId;
    skyOrbit.startX = skyOrbit.lastX = e.clientX;
    skyOrbit.startY = skyOrbit.lastY = e.clientY;
    skyOrbit.moved = false;
  }
});

canvasEl.addEventListener('pointermove', (e) => {
  if (mode === 'film') {
    const prev = filmPointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (filmPointers.size >= 2) {
      const dist = getPinchDistance();
      if (filmPinchDist > 12 && dist > 12) {
        filmOrbit.zoom = clamp(filmOrbit.zoom * (filmPinchDist / dist), 0.48, 2.6);
        filmOrbit.manual = true;
      }
      filmPinchDist = dist;
    } else {
      const span = Math.max(280, Math.min(canvasEl.clientWidth || 390, canvasEl.clientHeight || 390));
      filmOrbit.yaw -= (dx * 4.5) / span;
      filmOrbit.tilt = clamp(filmOrbit.tilt + (dy * 3.0) / span, -1.45, 1.45);
      filmOrbit.manual = true;
    }
    return;
  }

  // 1. Left Thumbstick Steering (10% deadzone + 1.3 power curve + 46px radius)
  if (joy.active && e.pointerId === joy.id) {
    const dx = e.clientX - joy.originX;
    const dy = e.clientY - joy.originY;
    const rawDist = Math.hypot(dx, dy);
    const norm = clamp(rawDist / JOY_MAX_R, 0, 1);

    if (norm <= JOY_DEADZONE || rawDist < 0.001) {
      joy.targetX = 0;
      joy.targetY = 0;
      joy.x = 0;
      joy.y = 0;
    } else {
      const curved = Math.pow((norm - JOY_DEADZONE) / (1 - JOY_DEADZONE), JOY_POWER);
      const ux = dx / rawDist;
      const uy = dy / rawDist;
      joy.targetX = clamp(ux * curved, -1, 1);
      joy.targetY = clamp(-uy * curved, -1, 1);
      joy.x = joy.x + (joy.targetX - joy.x) * 0.72;
      joy.y = joy.y + (joy.targetY - joy.y) * 0.72;
    }

    const visDist = Math.min(rawDist, JOY_MAX_R);
    const kx = rawDist > 0.001 ? (dx / rawDist) * visDist : 0;
    const ky = rawDist > 0.001 ? (dy / rawDist) * visDist : 0;
    el('joyKnob').style.transform = `translate(-50%, -50%) translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
    return;
  }

  // 2. Right-Side Sky Drag 360° Orbit (works in both ground and air modes)
  if (skyOrbit.active && e.pointerId === skyOrbit.id) {
    const dx = e.clientX - skyOrbit.lastX;
    const dy = e.clientY - skyOrbit.lastY;
    skyOrbit.lastX = e.clientX;
    skyOrbit.lastY = e.clientY;
    if (Math.hypot(e.clientX - skyOrbit.startX, e.clientY - skyOrbit.startY) > 10) {
      skyOrbit.moved = true;
      lastSkyTapMs = 0;
    }
    if (mode === 'explore') {
      const span = Math.max(280, Math.min(canvasEl.clientWidth || 390, canvasEl.clientHeight || 390));
      liveOrbit.yaw -= (dx * 4.2) / span;
      liveOrbit.pitch = clamp(liveOrbit.pitch + (dy * 2.6) / span, -0.75, 1.15);
    }
  }
});

const endPointer = (e) => {
  if (filmPointers.has(e.pointerId)) {
    filmPointers.delete(e.pointerId);
    filmPinchDist = filmPointers.size >= 2 ? getPinchDistance() : 0;
  }
  if (joy.active && e.pointerId === joy.id) {
    resetJoystick();
  }
  if (skyOrbit.active && e.pointerId === skyOrbit.id) {
    skyOrbit.active = false;
    skyOrbit.id = null;
    skyOrbit.moved = false;
    if (!liveOrbit.enabled) {
      liveOrbit.yaw = 0;
      liveOrbit.pitch = 0;
      liveOrbit.zoom = 1;
    }
  }
  try {
    if (canvasEl.hasPointerCapture?.(e.pointerId)) {
      canvasEl.releasePointerCapture(e.pointerId);
    }
  } catch {}
};

canvasEl.addEventListener('pointerup', endPointer);
canvasEl.addEventListener('pointercancel', endPointer);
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
    } else if (mode === 'explore' && (liveOrbit.enabled || skyOrbit.active)) {
      e.preventDefault();
      liveOrbit.zoom = clamp(liveOrbit.zoom * Math.exp(0.001 * e.deltaY), 0.55, 2.6);
    }
  },
  { passive: false },
);

// Keyboard support (tablets with keyboards & desktop testing)
window.addEventListener('keydown', (e) => {
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
    keys.add(e.code);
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

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'Space') {
    if (mode === 'gate') {
      if (!e.repeat) triggerSpin();
    } else if (!e.repeat && flight?.locomotion === 'ground') {
      triggerJump();
    }
  } else if (e.code === 'KeyE') {
    if (!e.repeat && mode === 'explore') toggleFlightMode();
  } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat && mode === 'explore' && flight?.locomotion === 'air') triggerSpin();
  } else if (e.code === 'KeyC') {
    if (!e.repeat && mode === 'explore') toggleGlide();
  } else if (e.code === 'KeyV') {
    if (!e.repeat && mode === 'explore') toggleOrbit();
  } else if (e.code === 'KeyM') {
    sfx.toggleMute();
    syncMuteIcons();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!el('warpSheet').hidden) closeWarpSheet();
    else setPaused(!paused);
  } else if (e.code === 'KeyI') {
    el('btnInvert').click();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  resetPointerDrags();
});

window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', () => {
  tilt.calibrated = false;
  scheduleResize();
});
window.visualViewport?.addEventListener('resize', scheduleResize);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && (mode === 'explore' || mode === 'gate') && !paused) {
    setPaused(true);
  }
});

// Automated Mobile Verification Hook
window.__mobileGame = {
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
  get slowGlide() {
    return slowGlide;
  },
  get autoCruise() {
    return autoCruise;
  },
  get orbitEnabled() {
    return liveOrbit.enabled;
  },
  get tiltEnabled() {
    return tilt.enabled;
  },
  get locomotion() {
    return flight?.locomotion || null;
  },
  get stateLabel() {
    return flight?.stateLabel || '';
  },
  get canvasSize() {
    return {
      w: curCanvasSize.w,
      h: curCanvasSize.h,
      aspect: curCanvasSize.w / Math.max(1, curCanvasSize.h),
    };
  },
  get joy() {
    return { active: joy.active, x: joy.x, y: joy.y };
  },
  startExplore: () => startFlight(true),
  startGate: () => startFlight(false),
  startFilm: () => startFilmMode(),
  warp: (k) => warpTo(k),
  spin: () => triggerSpin(),
  jump: () => triggerJump(),
  takeOff: () => doTakeOff(),
  dropToGround: () => doDropToGround(),
  toggleFlight: () => toggleFlightMode(),
  toggleGlide: () => toggleGlide(),
  toggleAutoCruise: () => toggleAutoCruise(),
  toggleOrbit: () => toggleOrbit(),
  openWarpSheet: () => openWarpSheet(),
  closeWarpSheet: () => closeWarpSheet(),
  readInput: () => readInput(),
  stepTest(seconds, inp = null, doRender = true) {
    if (!flight || !engine) return;
    const step = 1 / 60;
    for (let t = 0; t < seconds; t += step) {
      updateJoySmoothing(step);
      const curInp = inp ?? readInput();
      flight.advance(step, curInp);
      chaseCam.update(engine.cam, flight, step, activeOrbit());
      handleEvents();
    }
    if (flight.locomotion !== lastLocomotion) {
      syncModeButtons();
    }
    if (doRender) {
      resetBlurNext = true;
      renderGameFrame(step);
      updateJoySmoothing(step);
      const curInp = inp ?? readInput();
      flight.advance(step, curInp);
      handleEvents();
      renderGameFrame(step);
      updateHud();
      updateGatePointer();
    }
  },
};

syncMuteIcons();
syncModeButtons();
syncSettingsUI();
syncSpinRing();
renderBestBadge();
