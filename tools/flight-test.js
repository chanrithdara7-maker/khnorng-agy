/* Deterministic physics verification for:
   - Seamless 22/22 Ridge Gate Run -> Open World transition
   - Open-world start grounded & stopped at 0 m/s on Start Rock
   - Walking, running, footstep events, and Coulomb friction stop when input released
   - Real gravity jumping, landing, double-jump takeoff, and steep cliff sliding
   - 3D flight, spin boost, mid-air aerodynamic hover-stop, and gravity drop-to-land */
import assert from 'node:assert/strict';
import {
  Flight,
  GOAL,
  TOTAL,
  HIP_HEIGHT,
  GRAVITY,
  surfaceHeight,
  terrainNormal,
  stars,
} from '../game/flight.js';
import { height, route, startRock, endRock } from '../src/path.js';

// 0) Surface height & terrain normal verification
assert.equal(HIP_HEIGHT, 0.86, 'HIP_HEIGHT must be 0.86m');
assert.equal(GRAVITY, 22.0, 'GRAVITY must be 22.0 m/s^2');
assert.ok(
  Math.abs(surfaceHeight(route(0), 0) - startRock) < 1e-4,
  `Start Rock surfaceHeight should match startRock (${startRock})`,
);
assert.ok(
  Math.abs(surfaceHeight(route(836), 836) - endRock) < 1e-4,
  `End Rock surfaceHeight should match endRock (${endRock})`,
);
const nStart = terrainNormal(route(0), 0);
assert.ok(Math.abs(nStart.length() - 1) < 1e-5 && nStart.y > 0.99, 'Start Rock normal must be unit upward vector');
// Verify Start Rock trail exit ramp has no artificial steep slide ring (>0.68 everywhere across ±30 deg exit sector)
let minRockRampNy = 1;
let minCenterNy = 1;
const startAz = Math.atan2(route(1) - route(-1), 2);
for (let r = 0.5; r <= 5.0; r += 0.25) {
  for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) {
    const a = startAz + da;
    const nr = terrainNormal(route(0) + Math.sin(a) * r, Math.cos(a) * r);
    if (nr.y < minRockRampNy) minRockRampNy = nr.y;
    if (da === 0 && nr.y < minCenterNy) minCenterNy = nr.y;
  }
}
assert.ok(
  minRockRampNy > 0.70 && minCenterNy > 0.82,
  `Start Rock trail exit ramp must stay walkable (sector min Ny=${minRockRampNy.toFixed(3)}, center min Ny=${minCenterNy.toFixed(3)})`,
);
console.log(
  `PASS surface & normal: startRock=${surfaceHeight(route(0), 0).toFixed(2)}m, endRock=${surfaceHeight(route(836), 836).toFixed(2)}m, rampNy=${minRockRampNy.toFixed(3)}/${minCenterNy.toFixed(3)}`,
);

// 1) Ridge Gate Run clears all 22 gates AND seamlessly transitions to Open World (never hard-stops!)
const f = new Flight(false);
let transitioned = false;
for (let step = 0; step < 60 * 55; step++) {
  const g = !f.free ? f.next : null;
  const input = g ? { targetX: g.x, targetY: g.y } : { moveX: 0.35, moveZ: 1, y: 0.15 };
  if (g && f.flying && f.recharge >= 1 && g.t - f.t < 0.35 && g.t - f.t > 0.08) {
    f.spin(1);
  }
  f.advance(1 / 60, input);
  while (f.events.length) {
    const ev = f.events.shift();
    if (ev.type === 'course_complete') transitioned = true;
  }
}
assert.equal(transitioned, true, 'Gate Run must fire course_complete at summit');
assert.equal(f.free, true, 'Gate Run must seamlessly switch into open-world exploration');
assert.equal(f.complete, false, 'Game must never hard-lock on an end-game stop');
assert.equal(f.locomotion, 'air', 'Gate Run summit transition must continue airborne');
assert.equal(f.collected, TOTAL, `Expected clearing all ${TOTAL} gates (got ${f.collected})`);
assert.equal(stars(f.collected), 3, 'Clearing all 22 gates must earn 3 stars');
console.log(
  `PASS seamless gate->explore: ${f.collected}/${TOTAL} gates, score=${f.score}, free=${f.free}, totalDist=${f.distance.toFixed(1)}m`,
);

// 2) Open World starts grounded on Start Rock at exact 0 m/s and stays stopped with zero input
const exp = new Flight(true);
assert.equal(exp.locomotion, 'ground', 'Open World must start in ground locomotion');
assert.equal(exp.grounded, true, 'Open World must start grounded on Start Rock');
assert.equal(exp.flying, false, 'flying getter must be false while grounded');
assert.equal(exp.speed, 0, 'Initial speed must be exact 0 m/s');
assert.equal(exp.stateLabel, 'STANDING', 'Initial stateLabel must be STANDING');
assert.ok(
  Math.abs(exp.world.y - (startRock + HIP_HEIGHT)) < 1e-4,
  `Expected hip height on Start Rock (${startRock + HIP_HEIGHT}), got ${exp.world.y}`,
);
const startPos = exp.world.clone();
for (let i = 0; i < 60 * 2; i++) {
  exp.advance(1 / 60, { moveX: 0, moveZ: 0, climb: 0 });
}
assert.equal(exp.speed, 0, `Must remain exact 0 m/s with zero input (got ${exp.speed})`);
assert.ok(exp.world.distanceTo(startPos) < 0.01, `Must not drift when idle (moved ${exp.world.distanceTo(startPos)}m)`);
assert.equal(exp.stateLabel, 'STANDING', 'Must remain STANDING while idle');
console.log(`PASS idle stand: pos=(${exp.world.x.toFixed(2)}, ${exp.world.y.toFixed(2)}, ${exp.world.z.toFixed(2)}), speed=${exp.speed}`);

// 3) Walking, Running, Footstep Events, and Crisp Stop when input released
let walkSteps = 0;
let runSteps = 0;
for (let i = 0; i < 60 * 1.8; i++) {
  exp.advance(1 / 60, { moveZ: 1 });
  while (exp.events.length) {
    const ev = exp.events.shift();
    if (ev.type === 'step') walkSteps++;
  }
}
assert.ok(exp.distance > 8, `Expected walking > 8m in 1.8s (got ${exp.distance.toFixed(2)}m)`);
assert.ok(exp.walkCycle > 2, `Expected walkCycle > 2 (got ${exp.walkCycle.toFixed(2)})`);
assert.equal(exp.grounded, true, 'Must stay grounded while walking on ridge');
assert.equal(exp.stateLabel, 'WALKING', `Expected WALKING stateLabel (got ${exp.stateLabel})`);
assert.ok(walkSteps >= 2, `Expected footstep events during walk (got ${walkSteps})`);

// Sprint forward
for (let i = 0; i < 60 * 0.7; i++) {
  exp.advance(1 / 60, { moveZ: 1, sprint: true });
  while (exp.events.length) {
    const ev = exp.events.shift();
    if (ev.type === 'step' && ev.run) runSteps++;
  }
}
assert.ok(exp.groundSpeed > 7.5, `Expected sprint speed > 7.5 m/s (got ${exp.groundSpeed.toFixed(2)})`);
assert.equal(exp.stateLabel, 'RUNNING', `Expected RUNNING stateLabel (got ${exp.stateLabel})`);
assert.ok(runSteps >= 1, `Expected running step events (got ${runSteps})`);

// Release input -> must stop completely back to 0 m/s & STANDING within 1s
for (let i = 0; i < 60 * 1.0; i++) {
  exp.advance(1 / 60, { moveX: 0, moveZ: 0 });
}
assert.equal(exp.speed, 0, `Expected full stop (speed === 0) after 1s idle (got ${exp.speed})`);
assert.equal(exp.stateLabel, 'STANDING', `Expected STANDING after stopping (got ${exp.stateLabel})`);
console.log(`PASS walk/run/stop: dist=${exp.distance.toFixed(1)}m, walkCycle=${exp.walkCycle.toFixed(1)}, walkSteps=${walkSteps}, runSteps=${runSteps}`);

// 4) Physics Jump & Real Gravity Landing + Double-Jump Takeoff
const jumpBaseY = exp.world.y;
const didJump = exp.jump();
assert.equal(didJump, true, 'jump() must succeed when grounded');
assert.ok(exp.vel.y > 8, `jump() must impart upward velocity > 8 m/s (got ${exp.vel.y})`);
assert.equal(exp.grounded, false, 'grounded must be false immediately after jump');
let sawJumpEv = false;
let sawLandEv = false;
let peakJumpY = jumpBaseY;
for (let i = 0; i < 60 * 1.6; i++) {
  exp.advance(1 / 60, {});
  if (exp.world.y > peakJumpY) peakJumpY = exp.world.y;
  while (exp.events.length) {
    const ev = exp.events.shift();
    if (ev.type === 'jump') sawJumpEv = true;
    if (ev.type === 'land') sawLandEv = true;
  }
}
assert.equal(sawJumpEv, true, 'jump() must emit jump event');
assert.ok(peakJumpY - jumpBaseY > 1.8, `Jump apex must exceed 1.8m (got ${(peakJumpY - jumpBaseY).toFixed(2)}m)`);
assert.equal(exp.grounded, true, 'Gravity must bring Hanuman cleanly back to grounded === true');
assert.equal(sawLandEv, true, 'Gravity landing must emit land event');
console.log(`PASS jump & gravity land: apex=+${(peakJumpY - jumpBaseY).toFixed(2)}m, grounded=${exp.grounded}`);

// Double-jump mid-air takeoff
assert.equal(exp.jump(), true, 'First jump must succeed');
for (let i = 0; i < 12; i++) exp.advance(1 / 60, {});
assert.equal(exp.grounded, false, 'Still airborne before double-jump');
exp.events.length = 0;
assert.equal(exp.jump(), true, 'Second jump mid-air must trigger takeoff');
assert.equal(exp.locomotion, 'air', 'Double-jump must switch locomotion to air');
assert.equal(exp.flying, true, 'flying getter must be true after double-jump takeoff');
assert.ok(exp.events.some((e) => e.type === 'launch'), 'Double-jump takeoff must emit launch event');
exp.events.length = 0;
console.log('PASS double-jump takeoff: locomotion=air, flying=true');

// 5) Steep cliff sliding physics
const steepS = 28;
const steepX = route(steepS);
exp.teleport(steepX, steepS, 0, 0, true);
const slideStartY = exp.world.y;
let sawSlide = false;
for (let i = 0; i < 60 * 1.0; i++) {
  exp.advance(1 / 60, {});
  if (exp.slopeSlide && exp.stateLabel === 'SLIDING') sawSlide = true;
}
assert.equal(sawSlide, true, 'Steep slope (>47 deg) must trigger slopeSlide & SLIDING stateLabel');
assert.ok(exp.world.y < slideStartY - 1.5, `Must slide downhill on steep cliff (dy=${(exp.world.y - slideStartY).toFixed(2)}m)`);
console.log(`PASS steep slope slide: dy=${(exp.world.y - slideStartY).toFixed(2)}m, stateLabel=${exp.stateLabel}`);

// 6) Airborne flight, Spin Boost, Mid-Air Hover-Stop, Altitude Control, and Gravity dropToGround()
exp.teleport(route(0), 0, 0, 0, true);
assert.equal(exp.takeOff(), true, 'takeOff() must enter air mode');
assert.equal(exp.locomotion, 'air', 'locomotion must be air after takeOff()');
// Fly forward with gentle climb
for (let i = 0; i < 60 * 2.0; i++) {
  exp.advance(1 / 60, { moveZ: 1, y: 0.18, climb: 0.4 });
}
assert.equal(exp.locomotion, 'air', 'Must stay airborne while flying forward');
assert.ok(exp.speed > 18, `Expected flight speed > 18 m/s (got ${exp.speed.toFixed(2)})`);
assert.equal(exp.stateLabel, 'FLYING', `Expected FLYING stateLabel (got ${exp.stateLabel})`);

// Spin boost in air
const preSpinSpeed = exp.speed;
assert.equal(exp.spin(1), true, 'spin() must succeed when flying and charged');
assert.ok(exp.speed > preSpinSpeed + 4, 'spin() must impart forward burst impulse in open-world air mode');

// Release all input -> smooth aerodynamic mid-air hover-stop
for (let i = 0; i < 60 * 2.2; i++) {
  exp.advance(1 / 60, { moveX: 0, moveZ: 0, climb: 0 });
}
assert.equal(exp.locomotion, 'air', 'Must remain airborne during mid-air hover-stop');
assert.ok(exp.speed < 0.1, `Expected hover-stop speed < 0.1 m/s (got ${exp.speed.toFixed(3)})`);
assert.equal(exp.stateLabel, 'HOVERING', `Expected HOVERING stateLabel (got ${exp.stateLabel})`);
assert.ok(exp.hoverBlend > 0.9, `Expected hoverBlend > 0.9 when hovering still (got ${exp.hoverBlend.toFixed(2)})`);
console.log(`PASS flight & hover-stop: hoverSpeed=${exp.speed.toFixed(4)} m/s, hoverBlend=${exp.hoverBlend.toFixed(2)}, state=${exp.stateLabel}`);

// Landmark airborne warp -> starts hovering at 0 m/s -> dropToGround() falls under real gravity & lands!
exp.teleport(route(440) - 240, 440, 45, 0.5, false);
assert.equal(exp.locomotion, 'air', 'Airborne warp must place Hanuman in air mode');
assert.equal(exp.speed, 0, 'Airborne warp must start hovering cleanly at 0 m/s');
assert.equal(exp.stateLabel, 'HOVERING', 'Airborne warp must start in HOVERING state');

assert.equal(exp.dropToGround(), true, 'dropToGround() must return true');
assert.equal(exp.locomotion, 'ground', 'dropToGround() must switch locomotion to ground');
assert.equal(exp.grounded, false, 'dropToGround() from 45m must start airborne falling');
exp.events.length = 0;
let dropLanded = false;
for (let i = 0; i < 60 * 4.5; i++) {
  exp.advance(1 / 60, {});
  while (exp.events.length) {
    const ev = exp.events.shift();
    if (ev.type === 'land') dropLanded = true;
  }
}
assert.equal(exp.grounded, true, 'Real gravity must land Hanuman back onto terrain after dropToGround()');
assert.equal(dropLanded, true, 'dropToGround() landing must emit land event');
const groundErr = Math.abs(exp.world.y - (surfaceHeight(exp.world.x, -exp.world.z) + HIP_HEIGHT));
assert.ok(groundErr < 0.05, `Must rest cleanly on terrain surface (err=${groundErr.toFixed(4)}m)`);

// Automatic landing by descending into terrain in air mode (climb: -1)
exp.teleport(route(330), 330, 6, 0, false);
exp.events.length = 0;
let autoLanded = false;
for (let i = 0; i < 60 * 1.5; i++) {
  exp.advance(1 / 60, { climb: -1 });
  while (exp.events.length) {
    const ev = exp.events.shift();
    if (ev.type === 'land') autoLanded = true;
  }
}
assert.equal(exp.locomotion, 'ground', 'Descending into terrain must auto-land into ground mode');
assert.equal(exp.grounded, true, 'Auto-land must set grounded === true');
assert.equal(autoLanded, true, 'Auto-land must emit land event');
assert.equal(exp.complete, false, 'Open-world exploration must never end');
console.log(
  `PASS drop & auto-land: groundErr=${groundErr.toFixed(4)}m, bestHeight=${exp.bestHeight.toFixed(1)}m, complete=${exp.complete}`,
);

