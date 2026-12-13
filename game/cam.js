/* Responsive 3rd-person chase camera for Hanuman Ground Adventure, Hover-Flight, & Gate Run.
   Blends gracefully out of the iconic opening summit-rock framing and back
   into the landing pose, with dynamic boost FOV, banking roll, and terrain safety. */
import { V, rad, clamp, mix, ease, band, max } from '../src/path.js';
import { cameraPose } from '../src/camera.js';
import { surfaceHeight } from './flight.js';

const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
const worldUp = V(0, 1, 0);

export function createChaseCamera() {
  const curPos = V();
  const curLook = V();
  let curFov = 46;
  let curRoll = 0;
  let initialized = false;

  function reset() {
    initialized = false;
  }

  function update(cam, flight, dt, orbit = null) {
    const t = flight.t;
    const isFree = flight.free;
    const isGround = isFree && flight.locomotion === 'ground';
    const hb = isFree ? clamp(flight.hoverBlend || 0, 0, 1) : 0;
    const portraitBoost = clamp((1.15 - (cam.aspect || 1.777)) / 0.7, 0, 1);
    const blend = isFree
      ? ease(1.68, 2.38, t)
      : band(1.65, 2.32, 27.35, 28.22, t);

    const script = cameraPose(isFree ? Math.min(t, 2.4) : t);

    const fDir = flight.track.dir;
    const fRight = flight.track.r;
    const fUp = flight.track.u;

    let chasePos;
    let chaseLook;
    let goalRoll;
    let targetFov;

    if (orbit?.enabled && isFree && t > 2.2) {
      // 360° Orbit Photo/Explore Camera around Hanuman (standing, walking, hovering, or soaring!)
      const baseD = isGround ? 4.6 : mix(6.2, 5.2, hb);
      const d = baseD * clamp(orbit.zoom || 1, 0.55, 2.6) * (1 + portraitBoost * 0.25);
      const a = (isGround ? flight.azimuth : Math.atan2(fDir.x, -fDir.z)) + (orbit.yaw || 0);
      const e = clamp((isGround ? 0.22 : 0.24) + (orbit.pitch || 0), -0.85, 1.25);
      chasePos = flight.world
        .clone()
        .add(V(-Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d));
      chaseLook = flight.world.clone().add(V(0, isGround ? 0.25 : 0.35, 0));
      goalRoll = 0;
      targetFov = (isGround ? 56 : mix(64, 58, hb)) + portraitBoost * 12;
    } else if (isGround) {
      // Crisp 3rd-person adventure framing on foot
      const gDir = V(Math.sin(flight.azimuth), 0, -Math.cos(flight.azimuth));
      const gRight = V(Math.cos(flight.azimuth), 0, Math.sin(flight.azimuth));
      const dist = 4.2 + portraitBoost * 1.4;
      const lift = 1.28;
      const lookAhead = 5.5;
      const sideShift = flight.steerL * 0.22;

      chasePos = flight.world
        .clone()
        .addScaledVector(gDir, -dist)
        .addScaledVector(worldUp, lift)
        .addScaledVector(gRight, sideShift);

      chaseLook = flight.world
        .clone()
        .addScaledVector(gDir, lookAhead)
        .addScaledVector(worldUp, 0.42);

      goalRoll = 0;
      targetFov = 56 + clamp((flight.groundSpeed || 0) / 10.5, 0, 1) * 3.5 + portraitBoost * 12;
    } else {
      const dist = isFree
        ? mix(6.2, 4.9, hb) + flight.boost * 1.15 + portraitBoost * 2.1
        : 5.65 + flight.boost * 1.15 + portraitBoost * 2.1;
      const lift = isFree
        ? mix(1.48 - flight.steerV * 0.34, 1.32, hb)
        : 1.48 - flight.steerV * 0.34;
      const sideShift = flight.steerL * 0.65 * (isFree ? 1 - hb * 0.5 : 1);
      const lookAhead = isFree ? mix(9.5, 6.5, hb) : 9.5;

      chasePos = flight.world
        .clone()
        .addScaledVector(fDir, -dist)
        .addScaledVector(fUp, lift)
        .addScaledVector(fRight, sideShift);

      chaseLook = flight.world
        .clone()
        .addScaledVector(fDir, lookAhead)
        .addScaledVector(fUp, 0.45);

      if (!isFree && flight.next && flight.flying) {
        const toGate = flight.next.center.clone().sub(flight.world);
        const gd = toGate.length();
        if (gd > 4 && gd < 110) {
          chaseLook.lerp(flight.next.center, 0.22 * clamp(1 - gd / 115, 0, 1));
        }
      }
      goalRoll = mix(script.roll, -flight.steerL * 7.5 * rad * (isFree ? 1 - hb * 0.7 : 1), blend);
      targetFov =
        mix(
          script.fov,
          (isFree ? mix(64, 58, hb) : 62) + flight.boost * 10.5 + (!isFree ? (flight.combo - 1) * 1.4 : 0),
          blend,
        ) +
        portraitBoost * 14;
    }

    const groundY = surfaceHeight(chasePos.x, -chasePos.z);
    chasePos.y = max(chasePos.y, groundY + (isGround ? 1.05 : 1.25));

    const goalPos = script.camPos.clone().lerp(chasePos, blend);
    const goalLook = script.focus.clone().lerp(chaseLook, blend);
    const goalFov = isFree && blend >= 0.999 ? targetFov : mix(script.fov + portraitBoost * 14, targetFov, blend);

    if (!initialized) {
      curPos.copy(goalPos);
      curLook.copy(goalLook);
      curFov = goalFov;
      curRoll = goalRoll;
      initialized = true;
    } else {
      const kPos = orbit?.enabled ? 18 : isGround ? 11.5 : isFree ? 9.5 : 13.5;
      const kLook = 16.0;
      curPos.set(
        damp(curPos.x, goalPos.x, kPos, dt),
        damp(curPos.y, goalPos.y, kPos, dt),
        damp(curPos.z, goalPos.z, kPos, dt),
      );
      curPos.y = max(curPos.y, surfaceHeight(curPos.x, -curPos.z) + (isGround ? 0.95 : 1.15));
      curLook.set(
        damp(curLook.x, goalLook.x, kLook, dt),
        damp(curLook.y, goalLook.y, kLook, dt),
        damp(curLook.z, goalLook.z, kLook, dt),
      );
      curFov = damp(curFov, goalFov, 7.5, dt);
      curRoll = damp(curRoll, goalRoll, 9.0, dt);
    }

    cam.position.copy(curPos);
    cam.up.set(0, 1, 0);
    cam.lookAt(curLook);
    cam.rotateZ(curRoll);
    cam.fov = curFov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }

  return { reset, update };
}

