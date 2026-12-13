/* Deterministic physics, scoring, spin-trick, and free-flight verification for game/flight.js */
import assert from 'node:assert/strict';
import { Flight, GOAL, TOTAL, stars } from '../game/flight.js';
import { height } from '../src/path.js';

// 1) Autopilot Gate Flight clears all 22 gates cleanly with spin tricks -> 3 stars!
const f = new Flight(false);
let spunCount = 0;
while (!f.complete && f.elapsed < 120) {
  const g = f.next;
  const input = g ? { targetX: g.x, targetY: g.y } : { targetX: 0, targetY: 0 };
  if (g && f.flying && f.recharge >= 1 && g.t - f.t < 0.35 && g.t - f.t > 0.08) {
    if (f.spin(1)) spunCount++;
  }
  f.advance(1 / 60, input);
}
assert.equal(f.complete, true, 'Gate flight must complete cleanly');
assert.equal(f.collected, TOTAL, `Autopilot should clear all ${TOTAL} gates (got ${f.collected})`);
assert.equal(stars(f.collected), 3, 'Clearing all gates must award 3 stars');
assert.ok(f.perfect >= 15, `Expected high center accuracy (got ${f.perfect})`);
assert.ok(f.tricks >= 3, `Expected spin tricks through gates (got ${f.tricks}, spins ${spunCount})`);
assert.ok(f.score > 10000, `Expected strong combo score (got ${f.score})`);
console.log(
  `PASS gate flight: ${f.collected}/${TOTAL} gates, ${f.perfect} perfect, ${f.tricks} tricks, combo max ${f.longest}x, score ${f.score}`,
);

// 2) Free Flight stays safely above Khnorng Phsar terrain & handles boundary wind gracefully
const free = new Flight(true);
let minClearance = Infinity;
for (let i = 0; i < 60 * 35; i++) {
  const steerX = i % 300 < 150 ? 0.65 : -0.4;
  const steerY = i % 240 < 120 ? -0.35 : 0.45;
  if (i === 240) free.spin(1);
  free.advance(1 / 60, { x: steerX, y: steerY });
  if (free.t > 2.5) {
    const clearance = free.world.y - height(free.world.x, -free.world.z);
    if (clearance < minClearance) minClearance = clearance;
  }
}
assert.ok(free.distance > 600, `Free flight should cover wide terrain (got ${free.distance.toFixed(1)}m)`);
assert.ok(minClearance > 2.0, `Free flight must maintain ground clearance (min ${minClearance.toFixed(2)}m)`);
console.log(
  `PASS free flight: distance=${free.distance.toFixed(1)}m, minClearance=${minClearance.toFixed(2)}m, bestHeight=${free.bestHeight.toFixed(1)}m`,
);
