/* The flight & physics locomotion model is independent from rendering. All clocks use seconds.
   The gate route follows a local right / up frame along the sculpted ridge.
   Open-world mode simulates real ground locomotion (stand, walk, run, jump, gravity fall,
   steep-slope slide) and 3D flight with aerodynamic drag and full mid-air hover-stop. */
import {
  V,
  PI,
  clamp,
  mix,
  max,
  min,
  cos,
  sin,
  abs,
  ease,
  band,
  pos,
  height,
  travel,
  heading,
  route,
  startRock,
  endRock,
} from '../src/path.js';

const up = V(0, 1, 0);
const damp = (x, goal, k, dt) => mix(x, goal, 1 - Math.exp(-k * dt));
const startX = route(0);
const endX = route(836);

export const HIP_HEIGHT = 0.86;
export const GRAVITY = 22.0;

export function surfaceHeight(x, s) {
  let h = height(x, s);
  const dStart = Math.hypot(x - startX, s);
  if (dStart < 4.5) {
    const w = 1 - ease(1.8, 4.5, dStart);
    h = max(h, mix(h, startRock, w));
  }
  const dEnd = Math.hypot(x - endX, s - 836);
  if (dEnd < 4.5) {
    const w = 1 - ease(1.8, 4.5, dEnd);
    h = max(h, mix(h, endRock, w));
  }
  return h;
}

export function terrainNormal(x, s, eps = 0.45) {
  return V(
    surfaceHeight(x - eps, s) - surfaceHeight(x + eps, s),
    2 * eps,
    surfaceHeight(x, s + eps) - surfaceHeight(x, s - eps),
  ).normalize();
}

export const GOAL = 12;
export const layout = [
  // parameter, cross-track position, altitude, radius (metres)
  [2.98, 0, 0, 3.6], [4.07, -3.6, 1.25, 3.35], [5.13, -3.3, -2.55, 3.1],
  [6.16, 2.54, -1.45, 2.99], [7.34, 2.7, 1.72, 2.8], [8.47, -2.58, 0.74, 2.86],
  [9.66, -0.77, 2.84, 2.85], [10.78, 3.68, 1.22, 2.79], [11.97, 3.75, -2.23, 2.79],
  [13.1, -1.4, -2.22, 2.7], [14.28, -4.26, 1.63, 2.7], [15.41, 0.3, 3.06, 2.65],
  [16.56, 3.12, -0.68, 2.64], [17.77, -2.45, 0.82, 2.59], [18.94, -1.9, 3.03, 2.6],
  [20.13, 2.3, 0.36, 2.57], [21.29, 1.82, 2.79, 2.56], [22.46, -3.68, 0.08, 2.56],
  [23.61, -1.97, -2.77, 2.51], [24.72, 3.79, -0.14, 2.52], [25.87, 1.62, 2.94, 2.46],
  [26.96, -2.73, -0.62, 2.7],
];
export const TOTAL = layout.length;
export const LIMITX = 6.4,
  LIMITY = 4.8;
const offset = (t) => band(1.63, 2.55, 27.02, 28.12, t);
function guide(t) {
  let p = pos(t);
  // Extra clearance accounts for the radius of the gates on the valley passes.
  p.y += offset(t) * (1 + 3.05 * band(5.33, 6.85, 9.75, 11.26, t) + 3.03 * band(15.92, 17, 21.12, 22.42, t));
  return p;
}
export function basis(t) {
  const center = guide(t);
  const dir = guide(min(28.24, t + 0.2)).sub(guide(max(1.46, t - 0.2)));
  if (dir.lengthSq() < 0.0001 || t < 1.67 || t > 28.12) {
    let h = heading(travel(t));
    dir.set(sin(h), 0, -cos(h));
  }
  dir.normalize();
  const r = dir.clone().cross(up).normalize();
  const u = r.clone().cross(dir).normalize();
  return { center, dir, r, u };
}
function shifted(b, x, y, t) {
  let p = b.center.clone().addScaledVector(b.r, x).addScaledVector(b.u, y);
  if (t > 1.93 && t < 27.95) p.y = max(p.y, height(p.x, -p.z) + 1.26);
  return p;
}
export function makeGates() {
  return layout.map(([t, x, y, radius], index) => {
    const b = basis(t);
    let center = shifted(b, x, y, t);
    return { t, x, y, radius, index, center, dir: b.dir, r: b.r, u: b.u, state: 0, hitAt: -Infinity };
  });
}
export function stars(count) {
  return count >= TOTAL ? 3 : count >= 17 ? 2 : count >= GOAL ? 1 : 0;
}

function makeTrack(center, azimuth, pitch) {
  const cp = cos(pitch);
  const dir = V(sin(azimuth) * cp, sin(pitch), -cos(azimuth) * cp).normalize();
  const r = dir.clone().cross(up);
  if (r.lengthSq() < 1e-6) r.set(cos(azimuth), 0, sin(azimuth));
  r.normalize();
  const u = r.clone().cross(dir).normalize();
  return { center: center.clone(), dir, r, u };
}

export class Flight {
  constructor(free = false) {
    this.free = free;
    this.gates = makeGates();
    this.n = 0;
    this.collected = 0;
    this.chain = 0;
    this.longest = 0;
    this.perfect = 0;
    this.tricks = 0;
    this.score = 0;
    this.x = this.y = this.vx = this.vy = 0;
    this.elapsed = 0;
    this.t = free ? 2.6 : 0.98;
    this.airtime = 0;
    this.rollTime = 9;
    this.rollSide = 1;
    this.rollAngle = 0;
    this.rollCount = 0;
    this.flash = 0;
    this.boost = 0;
    this.complete = false;
    this.speed = 0;
    this.distance = 0;
    this.events = [];
    this.azimuth = heading(0);
    this.pitch = 0;
    this.turn = 0;
    this.edge = false;
    this.bestHeight = 0;
    this.steerL = 0;
    this.steerV = 0;
    this.freeSpeed = free ? 0 : 26;

    // Physics locomotion state
    this.vel = V(0, 0, 0);
    this.locomotion = free ? 'ground' : 'air';
    this.grounded = !!free;
    this.canDoubleJump = true;
    this.groundSpeed = 0;
    this.walkCycle = 0;
    this.stepPhaseAcc = 0;
    this.walkBlend = free ? 1 : 0;
    this.hoverBlend = 0;
    this.landSquash = 0;
    this.slopeSlide = false;
    this.stateLabel = free ? 'STANDING' : 'FLYING';

    if (free) {
      this.world = V(startX, surfaceHeight(startX, 0) + HIP_HEIGHT, 0);
      this.track = makeTrack(this.world, this.azimuth, 0);
    } else {
      this.world = pos(this.t);
      this.track = basis(this.t);
    }
  }
  get next() {
    return this.gates[this.n];
  }
  get combo() {
    return min(5, 1 + Math.floor(max(0, this.chain - 1) / 3));
  }
  get recharge() {
    return clamp(this.rollTime / 1.25);
  }
  get flying() {
    return this.free ? this.locomotion === 'air' && !this.complete : this.t > 1.875 && this.t < 27.19 && !this.complete;
  }
  jump() {
    if (!this.free || this.complete) return false;
    if (this.locomotion === 'ground' && this.grounded) {
      this.vel.y = 10.6;
      this.grounded = false;
      this.canDoubleJump = true;
      this.landSquash = 0;
      this.slopeSlide = false;
      this.speed = this.vel.length();
      this.stateLabel = 'JUMPING';
      this.events.push({ type: 'jump' });
      return true;
    }
    if (this.locomotion === 'ground' && !this.grounded && this.canDoubleJump) {
      this.canDoubleJump = false;
      return this.takeOff();
    }
    return false;
  }
  takeOff() {
    if (this.complete) return false;
    this.free = true;
    this.locomotion = 'air';
    this.grounded = false;
    this.slopeSlide = false;
    this.vel.y = max(this.vel.y, 9.0);
    this.pitch = clamp(this.pitch, 0.08, 0.35);
    this.t = max(this.t, 2.6);
    this.speed = this.vel.length();
    this.freeSpeed = this.speed;
    this.stateLabel = 'FLYING';
    this.events.push({ type: 'launch' });
    return true;
  }
  dropToGround() {
    if (this.complete) return false;
    this.locomotion = 'ground';
    this.grounded = false;
    this.canDoubleJump = true;
    this.slopeSlide = false;
    const hSpd = Math.hypot(this.vel.x, this.vel.z);
    if (hSpd > 14) {
      const scale = 14 / hSpd;
      this.vel.x *= scale;
      this.vel.z *= scale;
    }
    this.vel.y = min(this.vel.y, 0);
    this.groundSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.speed = this.vel.length();
    this.stateLabel = 'FALLING';
    return true;
  }
  toggleFlight() {
    if (this.locomotion === 'ground') this.takeOff();
    else this.dropToGround();
    return this.locomotion;
  }
  spin(side) {
    if (!this.flying || this.recharge < 1) return false;
    this.rollTime = 0;
    this.rollSide = side === 0 ? -this.rollSide : Math.sign(side);
    this.boost = 1;
    this.rollCount++;
    if (this.free && this.locomotion === 'air') {
      this.vel.addScaledVector(this.track.dir, 14);
      this.speed = this.vel.length();
      this.freeSpeed = this.speed;
    }
    this.events.push({ type: 'spin' });
    return true;
  }
  advance(dt, input = {}) {
    // Substep so that one slow display refresh can never skip the scoring plane or terrain collision.
    let remaining = dt;
    while (remaining > 1e-7 && !this.complete) {
      const h = min(remaining, 1 / 100);
      this.step(h, input || {});
      remaining -= h;
    }
  }
  step(dt, input = {}) {
    let last = this.world.clone();
    this.elapsed += dt;
    this.rollTime += dt;
    this.rollAngle = this.rollSide * ease(0.02, 0.77, this.rollTime) * PI * 2;
    this.boost = 1 - ease(0.16, 0.96, this.rollTime);
    this.flash = max(0, this.flash - dt * 1.85);
    const kx = clamp(input.x || 0, -1, 1),
      ky = clamp(input.y || 0, -1, 1);
    let pre = this.t;
    if (this.free && this.t >= 2.46) {
      this.roam(dt, input);
    } else {
      let rate = mix(1.09, 0.58, ease(1.52, 2.36, this.t)) + 0.43 * ease(27, 28.27, this.t);
      if (!this.free) rate *= 1 + 0.265 * this.boost + 0.027 * (this.combo - 1);
      this.t = min(this.free ? 2.46 : 30, this.t + dt * rate);
      const t = this.t;
      let weight = offset(t);
      const horizontal = typeof input.targetX === 'number' ? clamp((input.targetX - this.x) * 0.66, -1, 1) : kx;
      const vertical = typeof input.targetY === 'number' ? clamp((input.targetY - this.y) * 0.68, -1, 1) : ky;
      this.vx = damp(this.vx, horizontal * 7.88, abs(horizontal) > 0.03 ? 10 : 16, dt);
      this.vy = damp(this.vy, vertical * 6.49, abs(vertical) > 0.03 ? 10 : 16, dt);
      this.x = clamp(this.x + this.vx * dt * weight, -LIMITX, LIMITX);
      this.y = clamp(this.y + this.vy * dt * weight, -LIMITY, LIMITY);
      this.steerL = damp(this.steerL, (this.vx / 7.88) * weight, 9, dt);
      this.steerV = damp(this.steerV, (this.vy / 6.49) * weight, 8, dt);
      this.track = basis(t);
      this.world = shifted(this.track, this.x * weight, this.y * weight, t);
      if (this.free && t === 2.46) {
        this.azimuth = Math.atan2(this.track.dir.x, -this.track.dir.z);
        this.pitch = Math.asin(this.track.dir.y);
        this.freeSpeed = 24;
      }
      if (!this.free && this.next && t >= this.next.t) {
        const gate = this.next;
        const f = clamp((gate.t - pre) / (t - pre));
        // Compare the player's interpolated centre with the actual 3D gate.
        const delta = last.clone().lerp(this.world, f).sub(gate.center);
        const error = Math.hypot(delta.dot(gate.r), delta.dot(gate.u));
        this.resolve(gate, error);
      }
      if (!this.free && t >= 28.35) {
        this.courseDone = true;
        this.events.push({ type: 'course_complete', won: this.collected >= GOAL });
        this.enterFreeExplore();
        return;
      }
    }
    const d = last.distanceTo(this.world);
    this.distance += d;
    if (this.free && this.t >= 2.46) {
      this.speed = this.vel.length();
    } else {
      this.speed = damp(this.speed, d / dt, 5, dt);
    }
    if (this.free) {
      if (this.locomotion === 'air' || !this.grounded) this.airtime += dt;
    } else {
      if (this.t > 1.59) this.airtime += dt;
    }
    if (pre < 1.55 && this.t >= 1.55) this.events.push({ type: 'launch' });
    if (!this.free && pre < 28.265 && this.t >= 28.265) this.events.push({ type: 'land' });
  }
  enterFreeExplore() {
    // Seamlessly switch into endless 360° open-world flight with zero end-game stop!
    this.free = true;
    this.complete = false;
    this.locomotion = 'air';
    this.grounded = false;
    this.canDoubleJump = true;
    this.slopeSlide = false;
    this.walkBlend = 0;
    this.hoverBlend = 0;
    this.t = max(this.t, 2.6);
    const dir = this.track.dir.clone().normalize();
    this.azimuth = Math.atan2(dir.x, -dir.z);
    this.pitch = max(0.18, Math.asin(clamp(dir.y, -0.6, 0.6)));
    const launchSpeed = max(18, this.speed);
    this.freeSpeed = launchSpeed;
    this.world = this.world.clone();
    this.world.y = max(this.world.y, surfaceHeight(this.world.x, -this.world.z) + 6.5);
    this.track = makeTrack(this.world, this.azimuth, this.pitch);
    this.vel.copy(this.track.dir).multiplyScalar(launchSpeed);
    this.speed = launchSpeed;
    this.stateLabel = 'FLYING';
  }
  teleport(x, s, alt = 0, azimuth = 0, grounded = false) {
    this.free = true;
    this.complete = false;
    this.t = max(this.t, 2.6);
    this.azimuth = azimuth;
    this.pitch = 0;
    this.turn = 0;
    this.steerL = 0;
    this.steerV = 0;
    this.slopeSlide = false;
    this.landSquash = 0;
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.groundSpeed = 0;
    this.freeSpeed = 0;
    const gY = surfaceHeight(x, s);
    if (grounded || alt <= 1.2) {
      this.world = V(x, gY + HIP_HEIGHT, -s);
      this.locomotion = 'ground';
      this.grounded = true;
      this.canDoubleJump = true;
      this.walkBlend = 1;
      this.hoverBlend = 0;
      this.stateLabel = 'STANDING';
    } else {
      this.world = V(x, gY + alt, -s);
      this.locomotion = 'air';
      this.grounded = false;
      this.canDoubleJump = true;
      this.walkBlend = 0;
      this.hoverBlend = 1;
      this.stateLabel = 'HOVERING';
    }
    this.track = makeTrack(this.world, azimuth, 0);
  }
  resolve(gate, error) {
    gate.hitAt = this.elapsed;
    this.n++;
    if (error > gate.radius) {
      this.chain = 0;
      gate.state = -1;
      this.events.push({ type: 'miss', gate, error });
      return;
    }
    gate.state = 1;
    this.chain++;
    this.longest = max(this.chain, this.longest);
    this.collected++;
    const center = error < gate.radius * 0.44;
    const trick = this.rollTime < 0.85;
    if (trick) this.tricks++;
    if (center) this.perfect++;
    this.flash = 1;
    const points = (100 + (center ? 75 : 0) + (trick ? 100 : 0)) * this.combo;
    this.score += points;
    this.events.push({ type: 'pass', gate, center, trick, points, combo: this.combo, error });
  }
  roam(dt, input = {}) {
    // Open-world physics simulation across the 3.3-kilometre Khnorng Phsar world
    this.t += dt * 0.78;

    const moveX = clamp(typeof input.moveX === 'number' ? input.moveX : (input.x || 0), -1, 1);
    const moveZ = clamp(typeof input.moveZ === 'number' ? input.moveZ : 0, -1, 1);
    const climb = clamp(typeof input.climb === 'number' ? input.climb : 0, -1, 1);
    const pitchInput = clamp(typeof input.y === 'number' ? input.y : 0, -1, 1);
    const sprint = !!input.sprint;
    const cruise = !!input.cruise;
    const slow = !!input.slow;

    this.landSquash = max(0, this.landSquash - dt * 3.8);
    const p = this.world.clone();

    if (this.locomotion === 'ground') {
      // Case A: Ground Walk / Run / Stand / Jump / Gravity Fall / Steep Slope Slide
      const turnRate = this.grounded ? 2.45 : 1.5;
      this.turn = damp(this.turn, moveX * turnRate, 10, dt);
      this.azimuth += this.turn * dt;
      const fwd = V(sin(this.azimuth), 0, -cos(this.azimuth));
      const N = terrainNormal(p.x, -p.z);
      const steep = N.y < 0.68;

      if (this.grounded) {
        const maxGroundSpeed = slow ? 3.8 : sprint ? 10.5 : 5.6;
        const fwdSlope = fwd.clone().addScaledVector(N, -fwd.dot(N));
        if (fwdSlope.lengthSq() > 1e-6) fwdSlope.normalize();
        else fwdSlope.copy(fwd);
        const slopeFactor = clamp(1 - fwdSlope.y * 0.45, 0.58, 1.18);
        const dirScale = moveZ < 0 ? 0.62 : 1;
        const desVx = fwd.x * moveZ * dirScale * maxGroundSpeed * slopeFactor;
        const desVz = fwd.z * moveZ * dirScale * maxGroundSpeed * slopeFactor;

        if (abs(moveZ) > 0.02) {
          const accel = steep ? 4 : 14;
          this.vel.x = damp(this.vel.x, desVx, accel, dt);
          this.vel.z = damp(this.vel.z, desVz, accel, dt);
        } else if (!steep) {
          this.vel.x = damp(this.vel.x, 0, 13, dt);
          this.vel.z = damp(this.vel.z, 0, 13, dt);
          if (Math.hypot(this.vel.x, this.vel.z) < 0.12) {
            this.vel.x = 0;
            this.vel.z = 0;
          }
        }

        if (steep) {
          this.slopeSlide = true;
          const slideScale = GRAVITY * (1 - N.y) * 1.15 * dt;
          this.vel.x += N.x * slideScale;
          this.vel.z += N.z * slideScale;
          const drag = Math.exp(-1.2 * dt);
          this.vel.x *= drag;
          this.vel.z *= drag;
          const hSpd = Math.hypot(this.vel.x, this.vel.z);
          if (hSpd > 16) {
            this.vel.x *= 16 / hSpd;
            this.vel.z *= 16 / hSpd;
          }
        } else {
          this.slopeSlide = false;
        }

        p.x += this.vel.x * dt;
        p.z += this.vel.z * dt;
        const newGY = surfaceHeight(p.x, -p.z);
        if (p.y - (newGY + HIP_HEIGHT) > 0.55) {
          // Stepped off a cliff ledge — transition smoothly into gravity fall
          this.grounded = false;
          this.vel.y = 0;
          this.slopeSlide = false;
        } else {
          p.y = newGY + HIP_HEIGHT;
          this.vel.y = 0;
        }

        this.groundSpeed = Math.hypot(this.vel.x, this.vel.z);
        if (this.grounded && this.groundSpeed > 0.35 && !this.slopeSlide) {
          const stepDelta = this.groundSpeed * dt * 1.65;
          this.walkCycle += stepDelta;
          this.stepPhaseAcc += stepDelta;
          if (this.stepPhaseAcc >= PI) {
            this.stepPhaseAcc -= PI;
            this.events.push({ type: 'step', run: this.groundSpeed > 7.2 });
          }
        }
      } else {
        // Jumping or falling under real gravity
        this.slopeSlide = false;
        this.vel.y = max(-36, this.vel.y - GRAVITY * dt);
        if (abs(moveZ) > 0.02) {
          const airDir = moveZ < 0 ? 0.62 : 1;
          this.vel.x = damp(this.vel.x, fwd.x * moveZ * airDir * 6.0, 3.5, dt);
          this.vel.z = damp(this.vel.z, fwd.z * moveZ * airDir * 6.0, 3.5, dt);
        } else {
          const airDrag = Math.exp(-0.35 * dt);
          this.vel.x *= airDrag;
          this.vel.z *= airDrag;
        }
        p.addScaledVector(this.vel, dt);
        const newGY = surfaceHeight(p.x, -p.z);
        if (p.y <= newGY + HIP_HEIGHT && this.vel.y <= 0) {
          const impact = -this.vel.y;
          p.y = newGY + HIP_HEIGHT;
          this.vel.y = 0;
          this.grounded = true;
          this.canDoubleJump = true;
          this.landSquash = clamp(impact / 13, 0.18, 1.0);
          this.events.push({ type: 'land', impact });
        }
        this.groundSpeed = Math.hypot(this.vel.x, this.vel.z);
      }

      // Outer 3.3 km world boundary pushback
      const radius = Math.hypot(p.x, p.z + 412);
      this.edge = radius > 1620;
      if (this.edge) {
        const inv = 1 / (radius || 1);
        const nx = -p.x * inv;
        const nz = -(p.z + 412) * inv;
        const push = 16 * ease(1620, 1740, radius);
        this.vel.x += nx * push * dt;
        this.vel.z += nz * push * dt;
        if (radius > 1750) {
          p.x = -nx * 1750;
          p.z = -412 - nz * 1750;
          if (this.grounded) p.y = surfaceHeight(p.x, -p.z) + HIP_HEIGHT;
        }
      }

      this.walkBlend = damp(this.walkBlend, 1, 10, dt);
      this.hoverBlend = damp(this.hoverBlend, 0, 10, dt);
      this.pitch = damp(this.pitch, 0, 8, dt);
      this.steerL = damp(this.steerL, clamp(this.turn / 2.2, -1, 1), 8, dt);
      this.steerV = damp(this.steerV, clamp(this.vel.y / 12, -1, 1), 8, dt);
      this.freeSpeed = this.vel.length();
      this.stateLabel = this.grounded
        ? this.slopeSlide
          ? 'SLIDING'
          : this.groundSpeed > 7.0
            ? 'RUNNING'
            : this.groundSpeed > 0.25
              ? 'WALKING'
              : 'STANDING'
        : this.vel.y > 0.6
          ? 'JUMPING'
          : 'FALLING';
    } else {
      // Case B: Physics 3D Flight & Mid-Air Hover-Stop
      this.slopeSlide = false;
      this.turn = damp(this.turn, moveX * (slow ? 1.15 : 1.55), 5.6, dt);
      this.azimuth += this.turn * dt;

      const fwdCmd = cruise ? max(moveZ, 1) : moveZ;
      if (abs(fwdCmd) > 0.05 || this.boost > 0.1) {
        this.pitch = damp(this.pitch, pitchInput * 0.78, 4.5, dt);
      } else if (abs(climb) <= 0.05) {
        this.pitch = damp(this.pitch, 0, 4.5, dt);
      } else {
        this.pitch = damp(this.pitch, climb * 0.15, 4.5, dt);
      }

      const maxAir = (slow ? 12 : sprint ? 34 : 26) + this.boost * 18;
      const cp = cos(this.pitch);
      const f = V(sin(this.azimuth) * cp, sin(this.pitch), -cos(this.azimuth) * cp);
      const fwdFlat = V(sin(this.azimuth), 0, -cos(this.azimuth));
      const targetVel = V(0, 0, 0);

      if (fwdCmd > 0.02) {
        targetVel.addScaledVector(f, fwdCmd * maxAir);
      } else if (fwdCmd < -0.02) {
        targetVel.addScaledVector(fwdFlat, fwdCmd * 11);
      }
      targetVel.y += climb * (slow ? 8 : 13.5);
      if (this.boost > 0.05 && abs(fwdCmd) <= 0.02) {
        targetVel.addScaledVector(f, this.boost * 20);
      }

      const activelyMoving = abs(fwdCmd) > 0.02 || abs(climb) > 0.02 || this.boost > 0.05;
      const kDrag = activelyMoving ? 3.2 : 4.2;
      this.vel.x = damp(this.vel.x, targetVel.x, kDrag, dt);
      this.vel.y = damp(this.vel.y, targetVel.y, kDrag, dt);
      this.vel.z = damp(this.vel.z, targetVel.z, kDrag, dt);
      if (!activelyMoving && this.vel.lengthSq() < 0.008) {
        this.vel.set(0, 0, 0);
      }

      // Outer 3.3 km world boundary gentle wind push
      const radius = Math.hypot(p.x, p.z + 412);
      this.edge = radius > 1620;
      let inward = 0;
      if (this.edge) {
        const inv = 1 / (radius || 1);
        const nx = -p.x * inv;
        const nz = -(p.z + 412) * inv;
        const edgeStrength = ease(1620, 1780, radius);
        this.vel.x += nx * 24 * edgeStrength * dt;
        this.vel.z += nz * 24 * edgeStrength * dt;
        if (abs(fwdCmd) > 0.05) {
          const toCenter = Math.atan2(-p.x, p.z + 412);
          const diff = toCenter - this.azimuth;
          const delta = Math.atan2(sin(diff), cos(diff));
          inward = clamp(delta * 2.2, -2.4, 2.4) * edgeStrength;
          this.azimuth += inward * dt;
        }
        if (radius > 1780) {
          p.x = -nx * 1780;
          p.z = -412 - nz * 1780;
        }
      }

      p.addScaledVector(this.vel, dt);
      const gY = surfaceHeight(p.x, -p.z);
      const maxY = gY + 520;
      if (p.y > maxY) {
        p.y = maxY;
        this.vel.y = min(0, this.vel.y);
      }

      // Ground contact & automatic landing from flight
      let landedNow = false;
      if (p.y <= gY + HIP_HEIGHT + 0.14) {
        if (this.vel.y <= 0.4 && climb <= 0.1) {
          if (climb < -0.1 || this.vel.y < -0.5 || (!cruise && this.vel.length() < 9)) {
            const impact = max(4, -this.vel.y);
            p.y = gY + HIP_HEIGHT;
            this.vel.y = 0;
            this.vel.x *= 0.45;
            this.vel.z *= 0.45;
            this.locomotion = 'ground';
            this.grounded = true;
            this.canDoubleJump = true;
            this.landSquash = 0.55;
            this.groundSpeed = Math.hypot(this.vel.x, this.vel.z);
            this.stateLabel = this.groundSpeed > 0.25 ? 'WALKING' : 'STANDING';
            this.events.push({ type: 'land', impact: max(6, impact) });
            landedNow = true;
          } else {
            p.y = gY + HIP_HEIGHT + 0.25;
            this.vel.y = max(0, this.vel.y);
          }
        } else {
          p.y = max(p.y, gY + HIP_HEIGHT);
        }
      }

      if (!landedNow) {
        const airSpd = this.vel.length();
        this.freeSpeed = airSpd;
        this.groundSpeed = Math.hypot(this.vel.x, this.vel.z);
        this.walkBlend = damp(this.walkBlend, 0, 9, dt);
        const isHovering = airSpd < 4.5 && this.boost < 0.1;
        this.hoverBlend = damp(this.hoverBlend, isHovering ? 1 : clamp(1 - (airSpd - 3) / 9, 0, 1), 6.5, dt);
        this.bestHeight = max(this.bestHeight, p.y - gY);
        this.steerL = damp(this.steerL, clamp((this.turn + inward) / 1.55, -1, 1), 6.5, dt);
        this.steerV = damp(this.steerV, clamp(this.vel.y / 14 + pitchInput * 0.35, -1, 1), 6.2, dt);
        this.stateLabel = airSpd < 0.45 ? 'HOVERING' : 'FLYING';
      }
    }

    this.world = p;
    this.speed = this.vel.length();
    this.track = makeTrack(p, this.azimuth, this.pitch);
  }
}

