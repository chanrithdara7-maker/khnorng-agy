import * as T from 'three';
import { dancer } from '../src/dancer.js';
import { V, sun, pos, height, endRock, startRock } from '../src/path.js';
import { setCamera } from '../src/camera.js';
globalThis.Path2D = class {};
globalThis.document = {
  createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }),
};
const u = { sun: { value: sun } };
const actor = dancer(new T.Scene(), u);
const cam = new T.PerspectiveCamera(60, 16 / 9, 0.06, 4000);
let maxX = 0,
  maxY = 0,
  minAir = 999,
  minCam = 999,
  counts = 0,
  prev,
  ang = [];
let clips = [],
  air = [],
  feet = [],
  local = [],
  lastLocal;
const bones = [actor.head, ...actor.bones.flatMap((b) => Object.values(b).filter((o) => o.isObject3D))];
for (let i = 0; i <= 1800; i++) {
  let t = i / 60;
  actor.update(t);
  setCamera(cam, t);
  let screen = (p) => p.clone().project(cam);
  let pts = bones.map((o) => o.getWorldPosition(V()));
  let qs = bones.map((o) => o.getWorldQuaternion(new T.Quaternion()));
  let wp = pos(t);
  let surface = t < 1.56 ? startRock : t > 28.3 ? endRock : height(wp.x, -wp.z);
  let floor = (p) => p.y - height(p.x, -p.z);
  let heels = actor.bones.map((b) => V(0, -0.077, 0.065).applyMatrix4(b.foot.matrixWorld));
  let toes = actor.bones.map((b) => V(0, -0.06, 0.187).applyMatrix4(b.foot.matrixWorld));
  let hands = actor.bones.map((b) => V(0, -0.16, 0.0).applyMatrix4(b.hand.matrixWorld));
  let crown = V(0, 0.218, 0).applyMatrix4(actor.head.matrixWorld);
  let points = pts.concat(heels, toes, hands, crown);
  let bonePos = points.map((p) => actor.base.worldToLocal(p.clone()));
  if (lastLocal) local.push(bonePos.map((p, k) => [p.distanceTo(lastLocal[k]), t, k]));
  lastLocal = bonePos;
  let frame = points.map(screen);
  let mx = Math.max(...frame.map((v) => Math.abs(v.x))),
    my = Math.max(...frame.map((v) => Math.abs(v.y)));
  maxX = Math.max(mx, maxX);
  maxY = Math.max(my, maxY);
  if (!Number.isFinite(mx + my)) throw new Error('NaN at ' + i);
  if (Math.max(mx, my) > 0.995) clips.push([i, t, mx, my]);

  let clear = Math.min(...points.map(floor));
  if (t > 1.7 && t < 28.17) {
    minAir = Math.min(clear, minAir);
    air.push([clear, t]);
  }
  if (t < 1.55 || t > 28.34) feet.push([Math.max(...heels.map((v) => Math.abs(v.y - surface))), t]);
  minCam = Math.min(minCam, floor(cam.position));
  if (prev) ang.push(qs.map((q, k) => [(q.angleTo(prev[k]) * 180) / Math.PI, t, k]));

  prev = qs;
  counts++;
}
console.log({ counts, maxX, maxY, minAir, minCam, clips: clips.length });
console.log('closest airborne path', air.sort((a, b) => a[0] - b[0]).slice(0, 5));
console.log('largest foot height on rock', feet.sort((a, b) => b[0] - a[0]).slice(0, 5));
console.log(
  'largest joint changes per frame',
  ang
    .flat()
    .sort((a, b) => b[0] - a[0])
    .slice(0, 10),
);
for (let i = 0; i < 30; i++) {
  let s = ang
    .slice(i * 60, i * 60 + 60)
    .flat()
    .sort((a, b) => b[0] - a[0])[0];

  let d = local
    .slice(i * 60, i * 60 + 60)
    .flat()
    .sort((a, b) => b[0] - a[0])[0];
  if (s[0] > 12 || d[0] > 0.095)
    console.log(
      i,
      s[0].toFixed(1),
      s[1].toFixed(2),
      s[2],
      'displacement',
      d[0].toFixed(3),
      d[1].toFixed(2),
      d[2],
    );
}
if (clips.length || minAir < 0 || minCam < 0 || feet[0][0] > 0.01 || ang.flat().some((a) => a[0] > 32))
  process.exitCode = 1;
