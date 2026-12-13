/* Responsive 3rd-person chase camera for Hanuman Gate Flight & Free Flight.
   Blends gracefully out of the iconic opening summit-rock framing and back
   into the landing pose, with dynamic boost FOV, banking roll, and terrain safety. */
import { V, rad, clamp, mix, ease, band, height, max } from '../src/path.js';
import { cameraPose } from '../src/camera.js';

const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));

export function createChaseCamera() {
  const curPos = V();
  const curLook = V();
  let curFov = 46;
  let curRoll = 0;
  let initialized = false;

  function reset() {
    initialized = false;
  }

  function update(cam, flight, dt) {
    const t = flight.t;
    const isFree = flight.free;
    const blend = isFree
      ? ease(1.68, 2.38, t)
      : band(1.65, 2.32, 27.35, 28.22, t);

    const script = cameraPose(isFree ? Math.min(t, 2.4) : t);

    // Compute live chase target position behind Hanuman
    const fDir = flight.track.dir;
    const fRight = flight.track.r;
    const fUp = flight.track.u;

    const dist = 5.65 + flight.boost * 1.15 + (isFree ? 0.55 : 0);
    const lift = 1.48 - flight.steerV * 0.34;
    const sideShift = flight.steerL * 0.65;

    const chasePos = flight.world
      .clone()
      .addScaledVector(fDir, -dist)
      .addScaledVector(fUp, lift)
      .addScaledVector(fRight, sideShift);

    // Keep chase camera comfortably clear of Khnorng Phsar hills & outcrops
    const groundY = height(chasePos.x, -chasePos.z);
    chasePos.y = max(chasePos.y, groundY + 1.25);

    // Look slightly ahead of Hanuman — and subtly bias toward the next gate!
    const chaseLook = flight.world
      .clone()
      .addScaledVector(fDir, 9.5)
      .addScaledVector(fUp, 0.45);

    if (!isFree && flight.next && flight.flying) {
      const toGate = flight.next.center.clone().sub(flight.world);
      const gd = toGate.length();
      if (gd > 4 && gd < 110) {
        chaseLook.lerp(flight.next.center, 0.22 * clamp(1 - gd / 115, 0, 1));
      }
    }

    const goalPos = script.camPos.clone().lerp(chasePos, blend);
    const goalLook = script.focus.clone().lerp(chaseLook, blend);
    const goalFov = mix(
      script.fov,
      62 + flight.boost * 10.5 + (flight.combo - 1) * 1.4 + (isFree ? 2 : 0),
      blend,
    );
    const goalRoll = mix(script.roll, -flight.steerL * 7.5 * rad, blend);

    if (!initialized) {
      curPos.copy(goalPos);
      curLook.copy(goalLook);
      curFov = goalFov;
      curRoll = goalRoll;
      initialized = true;
    } else {
      const kPos = isFree ? 9.5 : 13.5;
      const kLook = 16.0;
      curPos.set(
        damp(curPos.x, goalPos.x, kPos, dt),
        damp(curPos.y, goalPos.y, kPos, dt),
        damp(curPos.z, goalPos.z, kPos, dt),
      );
      curPos.y = max(curPos.y, height(curPos.x, -curPos.z) + 1.15);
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
