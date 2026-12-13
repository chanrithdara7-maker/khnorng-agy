/* Real-time Khmer game audio engine:
   - Streams/loops the Vanthan-inspired Cambodian fusion soundtrack (assets/score.mp3)
   - Synthesizes low-latency Web Audio API Khmer percussion & melodic SFX
     (Kong Vong bronze gate chimes, Khim sparkle, Roneat Ek trick flourish,
      Chhing + Samphor spin boost, Skor Thom launch/landing). */
import scoreURL from '../assets/score.mp3';

// D Khmer Pentatonic Minor ascending frequencies (D5, F5, G5, A5, C6, D6, F6, A6)
const KHMER_SCALE = [587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91, 1760.0];

export class SoundEngine {
  constructor() {
    this.muted = false;
    this.music = new Audio(scoreURL);
    this.music.preload = 'auto';
    this.music.volume = 0.78;
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(this.ctx.destination);
        // Reusable 1s filtered noise buffer for wind & Samphor/Chhing transients
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, len);
        const ch = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    this.music.muted = this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startMusic(loop = false, startAt = 0) {
    this.unlock();
    this.music.loop = loop;
    this.music.muted = this.muted;
    this.music.volume = 0.78;
    try {
      this.music.currentTime = startAt;
    } catch {}
    this.music.play().catch(() => {});
  }

  pauseMusic() {
    this.music.pause();
  }

  resumeMusic() {
    if (!this.muted) this.music.play().catch(() => {});
    else this.music.play().catch(() => {});
  }

  stopMusic() {
    this.music.pause();
    try {
      this.music.currentTime = 0;
    } catch {}
  }

  // Warm bossed bronze Kong Vong tone with slow beating overtone
  _gong(freq, time, dur = 0.75, gain = 0.22) {
    if (!this.ctx || !this.master) return;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    g.connect(this.master);

    for (const [ratio, amp] of [
      [1.0, 1.0],
      [1.004, 0.42],
      [2.006, 0.28],
    ]) {
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * ratio, time);
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(time);
      o.stop(time + dur + 0.02);
    }
  }

  // Shimmering paired-string Khim hammered dulcimer pluck
  _khim(freq, time, dur = 0.52, gain = 0.16) {
    if (!this.ctx || !this.master) return;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    g.connect(this.master);

    for (const det of [-4, 4]) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, time);
      o.detune.value = det;
      o.connect(g);
      o.start(time);
      o.stop(time + dur + 0.02);
    }
  }

  // Deep Skor Thom / Samphor skin drum strike
  _drum(fStart, fEnd, time, dur = 0.28, gain = 0.34) {
    if (!this.ctx || !this.master) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(fStart, time);
    o.frequency.exponentialRampToValueAtTime(fEnd, time + 0.08);
    g.gain.setValueAtTime(0.001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    o.connect(g).connect(this.master);
    o.start(time);
    o.stop(time + dur + 0.02);
  }

  // Filtered noise swoosh / Chhing sparkle
  _noise(freq, q, time, dur = 0.25, gain = 0.14) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq, time);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  playGatePass(combo = 1, perfect = false, trick = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const idx = Math.min(KHMER_SCALE.length - 1, Math.max(0, combo - 1));
    const root = KHMER_SCALE[idx];
    this._gong(root, now, 0.72, 0.22);
    this._khim(root, now + 0.01, 0.45, 0.14);
    if (perfect) {
      // Shimmering fifth & octave Khim sparkle for bullseye center pass!
      this._khim(root * 1.5, now + 0.045, 0.52, 0.14);
      this._khim(root * 2.0, now + 0.09, 0.58, 0.12);
    }
    if (trick) {
      // Joyful Roneat/Khim ascending flourish for spinning through a gate!
      const next1 = KHMER_SCALE[Math.min(KHMER_SCALE.length - 1, idx + 1)];
      const next2 = KHMER_SCALE[Math.min(KHMER_SCALE.length - 1, idx + 2)];
      this._khim(next1, now + 0.06, 0.35, 0.16);
      this._khim(next2, now + 0.12, 0.48, 0.18);
      this._noise(6200, 6, now + 0.02, 0.18, 0.09);
    }
  }

  playSpin() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Wind whoosh + crisp Samphor slap + open Chhing
    this._noise(680, 1.4, now, 0.34, 0.22);
    this._noise(5400, 8.0, now + 0.02, 0.20, 0.08);
    this._drum(220, 115, now, 0.16, 0.20);
  }

  playMiss() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Soft hollow bamboo thud (clear feedback, never jarring)
    this._drum(290, 175, now, 0.20, 0.16);
  }

  playLaunch() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._drum(125, 52, now, 0.45, 0.35);
    this._gong(293.66, now + 0.02, 1.1, 0.18);
  }

  playLand() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._drum(115, 48, now, 0.55, 0.38);
    this._gong(293.66, now, 1.3, 0.24);
  }

  playStep(run = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Soft organic muffled earth/grass footstep tap
    const jitter = 0.92 + Math.random() * 0.16;
    this._noise((run ? 520 : 380) * jitter, 1.8, now, run ? 0.085 : 0.07, run ? 0.095 : 0.06);
    this._drum((run ? 138 : 108) * jitter, 52, now, run ? 0.095 : 0.085, run ? 0.11 : 0.07);
  }

  playJump() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Light upward wind puff + bright Khmer Khim pluck
    this._noise(920, 1.6, now, 0.16, 0.11);
    this._drum(150, 240, now, 0.12, 0.12);
    this._khim(KHMER_SCALE[2], now + 0.015, 0.28, 0.11);
  }

  playFinish(starCount = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      starCount >= 3
        ? [587.33, 698.46, 880.0, 1046.5, 1174.66]
        : starCount === 2
          ? [587.33, 698.46, 880.0, 1174.66]
          : starCount === 1
            ? [587.33, 783.99, 880.0]
            : [587.33, 523.25, 440.0];
    notes.forEach((f, i) => {
      this._khim(f, now + i * 0.11, 0.85, 0.16);
      if (i === notes.length - 1) this._gong(f * 0.5, now + i * 0.11, 1.5, 0.24);
    });
  }
}
