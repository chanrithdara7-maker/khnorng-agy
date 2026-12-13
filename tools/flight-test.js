/* Deterministic physics verification for endless open-world exploration & seamless Ridge Gate Run -> Open World transition */
import assert from 'node:assert/strict';
import { Flight, GOAL, TOTAL, stars } from '../game/flight.js';
import { height, route } from '../src/path.js';

// 1) Ridge Gate Run clears all 22 gates AND seamlessly transitions to Open World (never hard-stops!)
const f = new Flight(false);
let transitioned = false;
for (let step = 0; step < 60 * 55; step++) {
  const g = !f.free ? f.next : null;
  const input = g ? { targetX: g.x, targetY: g.y } : { x: 0.35, y: 0.15 };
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
assert.equal(f.collected, TOTAL, `Expected clearing all ${TOTAL} gates (got ${f.collected})`);
assert.equal(stars(f.collected), 3, 'Clearing all 22 gates must earn 3 stars');
console.log(
  `PASS seamless gate->explore: ${f.collected}/${TOTAL} gates, score=${f.score}, free=${f.free}, totalDist=${f.distance.toFixed(1)}m`,
);

// 2) Endless Open-World Exploration: slow glide, landmark warp, 3.3 km terrain clearance
const exp = new Flight(true);
let minClearance = Infinity;
for (let i = 0; i < 60 * 40; i++) {
  const slow = i > 60 * 15 && i < 60 * 22;
  if (i === 60 * 25) exp.teleport(route(440) - 240, 440, 60, 0.5);
  exp.advance(1 / 60, { x: i % 400 < 200 ? 0.55 : -0.45, y: i % 240 < 120 ? -0.25 : 0.35, slow });
  if (exp.t > 2.5) {
    const c = exp.world.y - height(exp.world.x, -exp.world.z);
    if (c < minClearance) minClearance = c;
  }
}
assert.equal(exp.complete, false, 'Open-world exploration must never end');
assert.ok(exp.distance > 750, `Expected wide exploration travel (got ${exp.distance.toFixed(1)}m)`);
assert.ok(minClearance > 1.8, `Must stay cleanly above terrain (min ${minClearance.toFixed(2)}m)`);
console.log(
  `PASS open-world explore: distance=${exp.distance.toFixed(1)}m, minClearance=${minClearance.toFixed(2)}m, bestHeight=${exp.bestHeight.toFixed(1)}m`,
);
