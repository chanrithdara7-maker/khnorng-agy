import { clamp } from './path.js';
import audioURL from '../assets/score.mp3';
const el = (id) => document.getElementById(id);
const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const play = svg(
  '<path d="M6 4.8Q6 3 7.7 4L20 11Q21.8 12 20 13L7.7 20Q6 21 6 19.2Z" stroke="none" fill="currentColor"/>',
);
const pause = svg('<path fill="currentColor" stroke="none" d="M5 4h5v16H5zM14 4h5v16h-5z"/>');
const audioIcon = svg('<path d="M4 9h4l5-5v16l-5-5H4ZM16 8q4 4 0 8M19 5q7 7 0 14"/>');
const silent = svg('<path d="M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M16 15l6-6"/>');
const replay = svg('<path d="M4.2 10a8 8 0 1 1 .5 6M4 4v6h6"/>');
const orbitInit = () => ({ yaw: 0, tilt: 0, zoom: 1, manual: false });
export function player(setup, filmURL) {
  const frame = el('frame'),
    cover = el('titleCard'),
    active = el('active'),
    video = el('film'),
    canvas = el('view'),
    scrub = el('scrub');
  const audio = new Audio(audioURL);
  audio.preload = 'auto';
  const startBtn = el('playFilm'),
    exploreBtn = el('explore'),
    modeBtn = el('mode'),
    saveBtn = el('save');
  let orbit = orbitInit(),
    init,
    render;
  let mode = 'cover',
    cur = 0,
    playing = false,
    muted = false,
    raf = 0,
    clock,
    hideTimer = 0,
    tipTimer = 0,
    redraw = 0;
  let loading = false,
    serial = 0,
    resume = false;
  let points = new Map(),
    moved = false;
  const media = () => (mode === 'film' ? video : audio);
  const info = (msg) => {
    el('notice').textContent = msg;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => {
      el('notice').textContent = '';
    }, 2900);
  };
  function wake() {
    frame.classList.remove('idle');
    active.classList.remove('hide');
    clearTimeout(hideTimer);
    if (playing)
      hideTimer = setTimeout(() => {
        active.classList.add('hide');
        frame.classList.add('idle');
      }, 2070);
  }
  function paintUI() {
    el('toggle').innerHTML = playing ? pause : cur >= 29.99 ? replay : play;
    el('toggle').setAttribute('aria-label', playing ? 'Pause' : cur >= 29.99 ? 'Replay' : 'Play');
    el('sound').innerHTML = muted ? silent : audioIcon;
    el('sound').setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    el('recenter').hidden = mode !== 'scene';
    el('tips').hidden = mode !== 'scene' || playing || orbit.manual;
    modeBtn.hidden = !filmURL;
    modeBtn.textContent = mode === 'scene' ? 'Watch film' : 'Explore in 3D';
    wake();
    stamp();
  }
  function stamp() {
    scrub.value = cur;
    scrub.style.setProperty('--progress', (cur / 30) * 100 + '%');
    el('timestamp').innerHTML = '0:' + String(Math.floor(cur)).padStart(2, '0') + ' <i>/</i> 0:30';
  }
  function request() {
    if (!redraw && mode === 'scene')
      redraw = requestAnimationFrame(() => {
        redraw = 0;
        if (mode === 'scene') render(cur, orbit, !playing);
      });
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
    video.pause();
    audio.pause();
    if (mode === 'scene') request();
    paintUI();
  }
  function home() {
    serial++;
    stop();
    mode = 'cover';
    cur = 0;
    points.clear();
    active.hidden = canvas.hidden = video.hidden = true;
    cover.hidden = false;
    orbit = orbitInit();
    el('status').textContent = '';
    startBtn.focus({ preventScroll: true });
  }
  function seek(t) {
    if (mode === 'cover') return;
    cur = clamp(t, 0, 30);
    const m = media();
    if (Number.isFinite(m.duration)) m.currentTime = Math.min(cur, m.duration);
    clock = performance.now() - cur * 1000;
    stamp();
    request();
  }
  function loop(now) {
    if (!playing) return;
    let m = media();
    if (!m.paused || m.ended) cur = m.currentTime;
    else cur = (now - clock) * 0.001;
    if (cur >= 29.998 || m.ended) {
      cur = 30;
      request();
      stop();
      return;
    }
    if (mode === 'scene') render(cur, orbit, !playing);
    stamp();
    raf = requestAnimationFrame(loop);
  }
  async function go() {
    if (playing) return;
    if (mode === 'cover') return openMode(filmURL ? 'film' : 'scene', true);
    if (cur >= 29.99) seek(0);
    let m = media();
    if (Math.abs(cur - m.currentTime) > 0.078) m.currentTime = cur;
    m.muted = muted;
    playing = true;
    paintUI();
    clock = performance.now() - cur * 1000;
    try {
      await m.play();
    } catch (err) {
      if (!playing) return;
      if (m === video) {
        stop();
        info('Video playback unavailable. Opening the 3D view.');
        return openMode('scene', false);
      }
      info('Audio unavailable. Playing silently.');
    }
    if (playing && m === media()) {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    }
  }
  function toggle() {
    if (playing) stop();
    else go();
  }
  function loadingUI(val) {
    loading = val;
    startBtn.disabled = exploreBtn.disabled = modeBtn.disabled = val;
    let msg = val ? 'Preparing the 3D scene…' : '';
    el('status').textContent = msg;
    el('notice').textContent = msg;
  }
  async function openMode(next, auto = false) {
    if (loading) return;
    stop();
    let id = ++serial;
    if (next === 'scene' && !render) {
      loadingUI(true);
      try {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        render = await (init ??= setup());
      } catch (err) {
        init = null;
        console.error(err);
        loadingUI(false);
        const msg = 'This device could not start WebGL 2. Please use the film version.';
        if (mode === 'cover') el('status').textContent = msg;
        else info(msg);
        return;
      }
      loadingUI(false);
      if (id !== serial) return;
    }
    if (next === 'film' && !video.getAttribute('src')) video.src = filmURL;
    mode = next;
    cover.hidden = true;
    active.hidden = false;
    canvas.hidden = mode !== 'scene';
    video.hidden = mode !== 'film';
    orbit = orbitInit();
    points.clear();
    seek(cur);
    paintUI();
    if (auto) go();
  }
  function switchMode() {
    if (mode === 'scene') openMode('film', true);
    else openMode('scene', false);
  }
  function reset() {
    orbit = orbitInit();
    request();
    paintUI();
  }
  function sound() {
    muted = !muted;
    video.muted = audio.muted = muted;
    paintUI();
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen();
      else if (mode === 'film' && video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else info('Fullscreen is unavailable in this browser.');
    } catch {
      info('Fullscreen is unavailable in this browser.');
    }
  }
  function save() {
    if (mode === 'cover') return;
    let output = canvas;
    if (mode === 'film') {
      if (!video.videoWidth) return;
      output = document.createElement('canvas');
      output.width = video.videoWidth;
      output.height = video.videoHeight;
      output.getContext('2d').drawImage(video, 0, 0);
    } else if (!playing) render(cur, orbit, !playing);
    const name = 'Hanuman-' + cur.toFixed(2) + 's.png';
    output.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 8000);
    }, 'image/png');
  }
  startBtn.onclick = () => openMode(filmURL ? 'film' : 'scene', true);
  exploreBtn.onclick = () => openMode('scene', false);
  el('toggle').onclick = toggle;
  video.onclick = toggle;
  el('back').onclick = home;
  el('recenter').onclick = reset;
  el('screen').onclick = fullscreen;
  el('sound').onclick = sound;
  modeBtn.onclick = switchMode;
  saveBtn.onclick = save;
  video.onended = audio.onended = () => {
    if (playing && media().ended) {
      cur = 30;
      stop();
      request();
    }
  };
  video.onloadedmetadata = () => {
    if (mode === 'film' && Math.abs(video.currentTime - cur) > 0.1) video.currentTime = cur;
  };
  scrub.onpointerdown = () => {
    resume = playing;
    stop();
  };
  scrub.oninput = () => {
    seek(Number(scrub.value));
    wake();
  };
  scrub.onchange = () => {
    if (resume) go();
    resume = false;
  };
  scrub.onpointerup = () => {
    if (resume) go();
    resume = false;
  };
  const dist = () => {
    let [a, b] = points.values();
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  function zoom(s) {
    orbit.zoom = clamp(orbit.zoom * s, 0.48, 2.6);
    orbit.manual = true;
    el('tips').hidden = true;
    request();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('drag');
    points.set(e.pointerId, [e.clientX, e.clientY]);
    moved = points.size > 1;
  };
  canvas.onpointermove = (e) => {
    let old = points.get(e.pointerId);
    if (!old) return;
    let dx = e.clientX - old[0],
      dy = e.clientY - old[1];
    if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    moved = true;
    let prev = points.size === 2 ? dist() : 1;
    points.set(e.pointerId, [e.clientX, e.clientY]);
    if (points.size === 2) zoom(prev / Math.max(8, dist()));
    else {
      orbit.yaw -= (dx * 6.3) / canvas.clientWidth;
      orbit.tilt = clamp(orbit.tilt + (dy * 3.7) / canvas.clientWidth, -1.59, 1.59);
      orbit.manual = true;
      el('tips').hidden = true;
      request();
    }
  };
  canvas.onpointerup = (e) => {
    points.delete(e.pointerId);
    canvas.classList.remove('drag');
    if (!points.size && !moved) toggle();
  };
  canvas.onpointercancel = (e) => {
    points.delete(e.pointerId);
    canvas.classList.remove('drag');
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(Math.exp(0.001 * e.deltaY));
    wake();
  };
  frame.onpointermove = wake;
  frame.onpointerdown = wake;
  frame.onfocusin = wake;
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (mode === 'cover') {
      if (e.code === 'Space') {
        e.preventDefault();
        go();
      }
      return;
    }
    let key = e.key.toLowerCase();
    if (key === 'escape') {
      home();
      return;
    }
    if (key === ' ' || key === 'k') {
      e.preventDefault();
      toggle();
    } else if (key === 'f') fullscreen();
    else if (key === 'm') sound();
    else if (key === 'r') reset();
    else if (key === 's') save();
    else if (key === 'arrowleft' || key === 'arrowright') {
      e.preventDefault();
      seek(cur + (key === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 5 : 1));
    } else if (key === 'home') {
      e.preventDefault();
      seek(0);
    } else if (key === 'end') {
      e.preventDefault();
      seek(30);
      stop();
    }
    wake();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) stop();
  });
}
