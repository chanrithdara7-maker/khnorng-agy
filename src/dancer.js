import * as T from 'three';
import {
  V,
  sin,
  cos,
  PI,
  rad,
  abs,
  clamp,
  mix,
  curve,
  band,
  ease,
  pos,
  travel,
  heading,
  max,
  min,
  height,
  route,
  startRock,
  endRock,
} from './path.js';
const startX = route(0);
const endX = route(836);
function groundSurface(x, s) {
  let h = height(x, s);
  const dStart = Math.hypot(x - startX, s);
  if (dStart < 4.5) h = max(h, mix(h, startRock, 1 - ease(1.8, 4.5, dStart)));
  const dEnd = Math.hypot(x - endX, s - 836);
  if (dEnd < 4.5) h = max(h, mix(h, endRock, 1 - ease(1.8, 4.5, dEnd)));
  return h;
}
import {
  material,
  stroke,
  group,
  bake,
  ivory,
  gold,
  lemon,
  red,
  scarlet,
  form,
  line,
  oval,
} from './craft.js';
import { hanumanMask } from './mask.js';
import * as suit from './costume.js';
import { ribbons } from './silk.js';
const down = V(0, -1, 0);
const qEuler = (x, y, z) =>
  new T.Quaternion().setFromEuler(new T.Euler(x * rad, y * rad, z * rad, 'YXZ'));
// Solve each joint in the space of its parent. The pole vector keeps the natural bend.
export function joint(a, b, c, l1, l2, target, pole) {
  let d = clamp(target.length(), abs(l1 - l2) + 0.007, l1 + l2 - 0.0004);
  let axis = target.clone().normalize();
  let proj = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  let bend = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
  let link = axis
    .clone()
    .multiplyScalar(proj)
    .addScaledVector(bend, Math.sqrt(max(0, l1 * l1 - proj * proj)));
  let next = axis.clone().multiplyScalar(d).sub(link);
  a.quaternion.setFromUnitVectors(down, link.normalize());
  let local = new T.Quaternion().setFromUnitVectors(down, next.normalize());
  b.quaternion.copy(a.quaternion).invert().multiply(local);
  c.quaternion.copy(local).invert();
}
const bodyKeys = [
  // t, pitch, heading adjustment, bank, torso bend, horizontal twist, head pitch, head yaw
  [0, 0, 0, 0, 4, -41, -4, -41],
  [0.72, 0, 0, 0, 4, -13, -5, -22],
  [1.13, 0, 0, 0, 10, 4, -1, 1],
  [1.43, 0, 0, 0, 42, 19, -28, -13],
  [1.56, 0, 0, 0, 29, 8, -30, -4],
  [1.89, 13, 0, -7, -9, 11, -16, -9],
  [2.25, 38, 1, -15, 8, -12, -20, 0],
  [2.63, 151, 4, -21, 26, -12, 8, 3],
  [3.14, 377, -4, -9, 24, -1, 12, 0],
  [3.68, 466, 0, 12, -4, 13, -28, -10],
  [4.38, 490, 5, 23, -3, 7, -38, -7],
  [5.12, 510, -3, -5, -9, -6, -42, -7],
  [6.08, 508, -2, -28, -6, -6, -50, 7],
  [6.91, 460, -5, -48, -2, -14, -63, 12],
  [7.53, 448, 1, -21, -6, 7, -64, -10],
  [8.18, 439, 3, 22, -1, 18, -68, -2],
  [8.79, 440, 3, 47, -4, 15, -61, 0],
  [9.56, 432, 1, 8, -5, -11, -59, 5],
  [10.2, 392, -6, -19, -8, -9, -32, -6],
  [10.94, 376, -5, -32, -6, -17, -27, -5],
  [11.87, 393, 13, 18, 12, 16, -36, 7],
  [12.48, 415, 21, 33, 7, 19, -42, 16],
  [13.51, 443, 13, 20, -5, 5, -58, 13],
  [14.32, 450, 0, -9, -9, -18, -71, 11],
  [14.95, 455, -8, -13, -3, -8, -68, -1],
  [15.52, 456, -3, -105, 6, -6, -38, -9],
  [16.14, 458, 0, -311, 2, 14, -56, -11],
  [16.75, 471, 5, -323, 0, 17, -63, -9],
  [17.53, 447, 4, -335, -1, 10, -64, 1],
  [18.14, 451, -5, -375, -7, -2, -64, -3],
  [18.84, 458, -7, -412, -4, -18, -63, 12],
  [19.57, 432, 0, -381, -2, -7, -59, 9],
  [20.22, 426, 6, -353, -7, 7, -54, 0],
  [21.34, 433, -6, -388, -2, -6, -54, -1],
  [22.03, 438, -9, -399, 8, -22, -46, 5],
  [22.79, 439, 0, -359, 1, 8, -65, -4],
  [23.69, 399, 11, -321, -8, 18, -40, -7],
  [24.46, 376, -5, -346, -7, -6, -22, 4],
  [24.99, 321, -6, -362, -16, -12, -14, 5],
  [25.39, 173, 2, -391, 23, -11, 12, 12],
  [25.91, 27, 6, -387, 19, -2, 10, 2],
  [26.38, 47, -6, -373, 6, -14, -31, 8],
  [27.12, 83, -12, -383, 0, -13, -37, 9],
  [27.71, 61, -2, -374, -5, 14, -33, -7],
  [28.08, 8, 0, -360, 8, 0, 7, 7],
  [28.27, 0, 0, -360, 31, -12, -5, 4],
  [28.39, 0, 0, -360, 53, -17, -19, -1],
  [28.65, 0, 0, -360, 39, -15, -22, -7],
  [29.34, 0, 0, -360, 6, 17, -9, 26],
  [30, 0, 0, -360, 4, 42, 0, 44],
];
const curves = bodyKeys[0]
  .slice(1)
  .map((_, i) =>
    bodyKeys.map((row, j) => [
      row[0],
      row[i + 1],
      j === bodyKeys.length - 1 ||
      (j > 0 &&
        j < bodyKeys.length - 1 &&
        (row[i + 1] - bodyKeys[j - 1][i + 1]) * (row[i + 1] - bodyKeys[j + 1][i + 1]) >= 0)
        ? 0
        : undefined,
    ]),
  );
// Shoulder-to-wrist vectors, hip-to-ankle vectors, hand curl, point of foot.
// Every pose is defined in the dancer's own space.
const poses = {
  watch: [
    [0.217, -0.343, -0.12, 0.24, -0.764, -0.135, -55, 0],
    [0.089, 0.191, 0.435, 0.26, -0.764, 0.105, -11, 0],
  ],
  rest: [
    [0.216, -0.486, 0.125, 0.24, -0.764, -0.135, -20, 0],
    [0.24, -0.45, 0.051, 0.26, -0.764, 0.105, -12, 0],
  ],
  load: [
    [0.302, -0.287, -0.36, 0.24, -0.38, -0.135, 33, 0],
    [0.325, -0.301, -0.262, 0.26, -0.38, 0.105, 26, 0],
  ],
  lift: [
    [0.23, 0.486, 0.254, 0.18, -0.804, -0.224, -65, 47],
    [0.299, -0.38, -0.32, 0.279, -0.421, 0.256, 24, 42],
  ],
  tuck: [
    [0.16, -0.422, 0.24, 0.27, -0.258, -0.284, -25, 36],
    [0.105, -0.339, 0.28, 0.238, -0.178, -0.242, -26, 47],
  ],
  open: [
    [0.567, -0.1, 0.08, 0.275, -0.784, -0.22, 0, 61],
    [0.55, 0.155, 0.124, 0.33, -0.495, -0.28, -12, 53],
  ],
  fall: [
    [0.53, -0.206, -0.11, 0.21, -0.803, -0.115, 22, 57],
    [0.52, 0.16, 0.115, 0.12, -0.68, -0.42, 7, 62],
  ],
  dive: [
    [0.28, -0.504, -0.142, 0.145, -0.77, -0.21, 16, 67],
    [0.24, 0.536, 0.123, 0.204, -0.819, -0.12, -17, 55],
  ],
  bankL: [
    [0.53, 0.185, 0.03, 0.162, -0.824, -0.091, -8, 59],
    [0.432, -0.339, -0.173, 0.26, -0.696, -0.342, 19, 65],
  ],
  bankR: [
    [0.453, -0.329, -0.168, 0.246, -0.695, -0.355, 17, 57],
    [0.514, 0.227, 0.049, 0.156, -0.818, -0.114, -11, 62],
  ],
  glide: [
    [0.564, 0.101, 0.09, 0.21, -0.794, -0.1, -13, 67],
    [0.584, -0.053, 0.055, 0.152, -0.796, -0.14, 2, 61],
  ],
  leap: [
    [0.347, -0.38, -0.253, 0.287, -0.388, 0.161, 17, 32],
    [0.14, 0.533, 0.234, 0.183, -0.824, -0.156, -49, 68],
  ],
  spin: [
    [0.236, -0.109, 0.369, 0.226, -0.697, -0.231, -27, 59],
    [0.165, 0.274, 0.327, 0.219, -0.314, -0.226, -13, 41],
  ],
  reach: [
    [0.49, -0.298, -0.08, 0.156, -0.77, -0.28, 23, 55],
    [0.317, 0.379, 0.211, 0.304, -0.574, -0.274, -59, 43],
  ],
  rise: [
    [0.163, 0.531, 0.206, 0.2, -0.775, -0.24, -64, 60],
    [0.413, -0.338, -0.223, 0.31, -0.256, 0.151, 9, 43],
  ],
  land: [
    [0.553, 0.063, -0.058, 0.27, -0.71, -0.201, -8, 24],
    [0.501, -0.234, 0.114, 0.225, -0.748, 0.119, -7, 9],
  ],
  touch: [
    [0.224, 0.214, 0.414, 0.243, -0.37, -0.184, -43, 0],
    [0.489, -0.144, -0.257, 0.286, -0.369, 0.206, 8, 0],
  ],
  finish: [
    [0.241, -0.416, -0.074, 0.243, -0.764, -0.184, 18, 0],
    [0.215, -0.317, -0.104, 0.286, -0.764, 0.206, -80, 0],
  ],
};
const sequence = [
  [0, 'watch'],
  [0.47, 'watch'],
  [1.04, 'rest'],
  [1.47, 'load'],
  [1.91, 'lift'],
  [2.21, 'lift'],
  [2.64, 'tuck'],
  [3.02, 'tuck'],
  [3.63, 'open'],
  [4.38, 'fall'],
  [5.42, 'dive'],
  [6.04, 'dive'],
  [6.91, 'bankL'],
  [7.49, 'glide'],
  [8.68, 'bankR'],
  [9.45, 'glide'],
  [10.28, 'leap'],
  [11.1, 'leap'],
  [12.1, 'open'],
  [12.72, 'reach'],
  [13.7, 'glide'],
  [14.47, 'bankR'],
  [14.98, 'open'],
  [15.63, 'spin'],
  [16.39, 'open'],
  [17.3, 'bankR'],
  [18.1, 'glide'],
  [18.98, 'bankL'],
  [19.63, 'glide'],
  [20.55, 'dive'],
  [21.59, 'bankL'],
  [22.45, 'open'],
  [23.36, 'bankR'],
  [24.26, 'rise'],
  [24.92, 'open'],
  [25.36, 'tuck'],
  [25.68, 'tuck'],
  [26.29, 'leap'],
  [27.15, 'open'],
  [27.91, 'land'],
  [28.35, 'touch'],
  [28.67, 'touch'],
  [29.39, 'rest'],
  [30, 'finish'],
];
function sample(t, i) {
  let j = 1;
  while (j < sequence.length - 1 && sequence[j][0] < t) j++;
  let [a, from] = sequence[j - 1],
    [b, to] = sequence[j];
  let w = ease(a, b, t);
  return poses[from][i].map((x, k) => mix(x, poses[to][i][k], w));
}
export function dancer(scene, u) {
  const surface = material(u),
    outline = stroke(u);
  const make = (parent, x, y, z, fn, s) => {
    let g = group(parent, x, y, z);
    fn(g, s);
    return bake(g, surface, outline);
  };
  const base = group(scene),
    hip = make(base, 0, 0, 0, suit.waist);
  const chest = make(base, 0, 0, 0, suit.body);
  const head = make(chest, 0, 0.782, 0.019, hanumanMask);
  const bones = [-1, 1].map((s) => {
    let upper = make(chest, s * 0.242, 0.462, 0, suit.sleeve);
    let elbow = make(upper, 0, -0.315, 0, suit.arm);
    let hand = make(elbow, 0, -0.284, 0, suit.hand, s);
    let thigh = make(base, s * 0.103, -0.018, 0, suit.thigh, s);
    let shin = make(thigh, 0, -0.427, 0, suit.shin);
    let foot = make(shin, 0, -0.423, 0, suit.foot, s);
    return { s, upper, elbow, hand, thigh, shin, foot };
  });
  const flow = ribbons(base, u, surface, outline);
  const qScript = new T.Quaternion();
  const qLive = new T.Quaternion();
  const qGround = new T.Quaternion();
  const qSpin = new T.Quaternion();
  const qYaw = new T.Quaternion();
  const qPitch = new T.Quaternion();
  const yAxis = V(0, 1, 0);
  const xAxis = V(1, 0, 0);
  const mixPose = (a, b, w) => a.map((v, k) => mix(v, b[k], w));

  function sampleFlightPose(t, i, flight, ctrl) {
    const basePose = sample(t, i);
    if (ctrl <= 0.001) return basePose;
    let target = poses.glide[i];
    if (flight.steerL < -0.05) target = mixPose(target, poses.bankL[i], clamp(-flight.steerL, 0, 1));
    else if (flight.steerL > 0.05) target = mixPose(target, poses.bankR[i], clamp(flight.steerL, 0, 1));
    if (flight.steerV > 0.05) target = mixPose(target, poses.rise[i], clamp(flight.steerV * 0.85, 0, 1));
    else if (flight.steerV < -0.05) target = mixPose(target, poses.dive[i], clamp(-flight.steerV * 0.85, 0, 1));
    if (flight.free) {
      const hb = clamp(flight.hoverBlend || 0, 0, 1);
      if (hb > 0.01) {
        const hoverPose = mixPose(poses.open[i], poses.land[i], 0.55);
        target = mixPose(target, hoverPose, hb * 0.88);
      }
    }
    const spinW = band(0.02, 0.14, 0.56, 0.78, flight.rollTime);
    if (spinW > 0.01) target = mixPose(target, poses.spin[i], spinW * 0.92);
    return mixPose(basePose, target, ctrl);
  }

  function update(t, flight = null) {
    const isFree = !!flight?.free;
    const sampleT = isFree ? min(t, 12.0) : t;
    const ctrl = flight
      ? isFree
        ? ease(1.75, 2.38, t)
        : band(1.72, 2.28, 27.15, 27.95, t)
      : 0;

    const wb = isFree ? clamp(flight.walkBlend || 0, 0, 1) : 0;
    const hb = isFree ? clamp(flight.hoverBlend || 0, 0, 1) : 0;
    const gs = isFree ? flight.groundSpeed || 0 : 0;
    const wc = isFree ? flight.walkCycle || 0 : 0;
    const sq = isFree ? flight.landSquash || 0 : 0;
    const grounded = isFree ? !!flight.grounded : false;
    const stride = grounded ? clamp(gs / 6.2, 0, 1) : 0;
    const runMix = clamp((gs - 5.5) / 5, 0, 1);

    if (flight) {
      base.position.copy(flight.world);
      if (isFree) {
        if (wb > 0.01) {
          const walkBob = grounded ? abs(sin(wc)) * 0.042 * clamp(gs / 6, 0, 1) : 0;
          const runDip = grounded ? runMix * 0.035 : 0;
          base.position.y += (walkBob - runDip - 0.16 * sq) * wb;
        }
        if (hb > 0.01 && wb < 0.99) {
          base.position.y += sin(t * 2.6) * 0.07 * hb * (1 - wb);
        }
      }
    } else {
      base.position.copy(pos(t));
    }

    let [pitch, h, roll, lean, twist, tilt, gaze] = curves.map((keys) => curve(sampleT, keys));
    const air = isFree ? ease(1.54, 1.98, t) : band(1.54, 1.98, 27.82, 28.28, t);
    let wave = sin(4 * t) * air;
    let glide = isFree
      ? ease(2.2, 2.8, t)
      : band(3.59, 4.17, 9.54, 10.5, t) + band(16.38, 17.31, 22.22, 23.47, t);
    if (flight) glide = mix(glide, 0.85, ctrl);
    pitch -= glide * (19 + sin(t * 4.8) * 3.5);
    tilt += glide * 10;
    let dir = heading(travel(sampleT));
    qScript.setFromEuler(new T.Euler(pitch * rad, PI - dir - h * rad, roll * rad, 'YXZ'));

    if (flight && ctrl > 0.001) {
      const fDir = flight.track.dir;
      const az = Math.atan2(fDir.x, -fDir.z);
      const elev = Math.asin(clamp(fDir.y, -0.82, 0.82));
      const rawGlidePitch = clamp(76 - elev * (180 / PI) * 0.72 - flight.steerV * 16, 26, 114) * rad;
      const glidePitch = isFree ? mix(rawGlidePitch, 14 * rad, hb) : rawGlidePitch;
      qYaw.setFromAxisAngle(yAxis, PI - az);
      qPitch.setFromAxisAngle(xAxis, glidePitch);
      qLive.copy(qYaw).multiply(qPitch);
      const bank = (flight.steerL * 0.74 * (isFree ? 1 - hb * 0.65 : 1)) + flight.rollAngle;
      qSpin.setFromAxisAngle(fDir, bank);
      qLive.premultiply(qSpin);

      if (isFree && wb > 0.001) {
        const groundPitch = (flight.slopeSlide ? -8 : clamp(gs / 10, 0, 1) * 5 + sq * 5) * rad;
        qGround.setFromEuler(new T.Euler(groundPitch, PI - flight.azimuth, 0, 'YXZ'));
        qLive.slerp(qGround, wb);
      }

      base.quaternion.copy(qScript).slerp(qLive, ctrl);

      let airLean = -4 - flight.steerV * 11;
      let airTwist = -flight.steerL * 16;
      let airTilt = -56 - flight.steerV * 12;
      let airGaze = -flight.steerL * 18;
      if (isFree) {
        airLean = mix(airLean, 5 - flight.steerV * 4, hb);
        airTwist = mix(airTwist, -flight.steerL * 10, hb);
        airTilt = mix(airTilt, -16 - flight.steerV * 8, hb);
        airGaze = mix(airGaze, -flight.steerL * 14, hb);
        if (wb > 0.001) {
          const gLean = flight.slopeSlide ? -6 : 4 + clamp(gs / 10, 0, 1) * 14 + sq * 20;
          const gTwist = grounded ? sin(wc) * 10 * stride : -flight.steerL * 8;
          const gTilt = flight.slopeSlide ? 8 : -(gLean - 2) - sq * 4;
          const gGaze = -flight.steerL * 14;
          airLean = mix(airLean, gLean, wb);
          airTwist = mix(airTwist, gTwist, wb);
          airTilt = mix(airTilt, gTilt, wb);
          airGaze = mix(airGaze, gGaze, wb);
        }
      }
      lean = mix(lean, airLean, ctrl);
      twist = mix(twist, airTwist, ctrl);
      tilt = mix(tilt, airTilt, ctrl);
      gaze = mix(gaze, airGaze, ctrl);
    } else {
      base.quaternion.copy(qScript);
    }

    const airSway = isFree ? mix(air, 0.16, wb) : air;
    const headSway = isFree ? mix(1, 0.22, wb) : 1;
    chest.rotation.set(lean * rad, twist * rad, (2.4 * sin(5.2 * t) * airSway + twist * 0.068) * rad, 'YXZ');
    head.rotation.set(tilt * rad, gaze * rad, rad * (3.8 * sin(3.45 * t) * headSway - twist * 0.08), 'YXZ');

    let press = 1 - air;
    const groundY = isFree && wb > 0.001 ? groundSurface(base.position.x, -base.position.z) : 0;
    const velFwd =
      isFree && wb > 0.001
        ? flight.vel.x * sin(flight.azimuth) - flight.vel.z * cos(flight.azimuth)
        : 0;
    const walkSign = velFwd < -0.25 ? -1 : 1;
    const walkMix = ease(0.03, 0.22, stride);
    const footGY = [groundY, groundY];
    if (isFree && wb > 0.001 && grounded) {
      const ca = cos(flight.azimuth);
      const sa = sin(flight.azimuth);
      for (let i = 0; i < 2; i++) {
        const s = bones[i].s;
        let ankleX, ankleZ;
        if (flight.slopeSlide) {
          ankleX = s * 0.21;
          ankleZ = i ? 0.16 : -0.14;
        } else {
          const legPhase = wc + i * PI;
          const swingZ = sin(legPhase) * (0.28 + 0.14 * runMix) * stride * walkSign;
          ankleX = s * mix(0.17, mix(0.165, 0.13, stride), walkMix);
          ankleZ = mix(i ? 0.05 : -0.05, swingZ, walkMix);
        }
        const localX = s * 0.103 + ankleX;
        const fx = base.position.x - ca * localX + sa * ankleZ;
        const fz = base.position.z - sa * localX - ca * ankleZ;
        footGY[i] = groundSurface(fx, -fz);
      }
      const hipDip = clamp(groundY - min(footGY[0], footGY[1]), 0, 0.20) * wb;
      base.position.y -= hipDip;
    }

    for (let i = 0; i < 2; i++) {
      let { s, upper, elbow, hand, thigh, shin, foot } = bones[i];
      let [x, y, z, lx, ly, lz, curl, point] = flight
        ? sampleFlightPose(sampleT, i, flight, ctrl)
        : sample(t, i);
      // Floor constraint during anticipation and impact
      let footContact = (sampleT < 15 ? startRock : endRock) - base.position.y + 0.094;
      let d = t > 1.54 && (isFree || t < 28.28) ? max(-0.691, footContact) : footContact;
      let lift = isFree ? ease(1.555, 1.82, t) : band(1.555, 1.82, 28.035, 28.265, t);
      let ax = sampleT < 15 ? (i ? 0.26 : 0.24) : i ? 0.286 : 0.243,
        az = sampleT < 15 ? (i ? 0.105 : -0.135) : i ? 0.206 : -0.184;
      let ankle = V(s * mix(ax, lx, lift), mix(d, ly, lift), mix(az, lz, lift));
      ankle.y += 0.021 * wave * s;
      let fold = (0.48 + s * 0.49 * cos(t * 3.25)) * glide * (isFree ? 1 - hb * 0.85 : 1);
      ankle.y += 0.292 * fold;
      ankle.x += s * 0.2 * fold;
      ankle.z += 0.026 * sin(4.62 * t + s) * air;

      let footPitch = point * lift;
      let footYaw = (31 * press + 10) * s;
      let footRoll = 6 * wave;

      if (!flight && i === 0 && t > 1.47 && t < 1.91) {
        let swing = ease(1.47, 1.91, t);
        let reach = sin(PI * swing);
        x -= 0.058 * reach;
        y -= 0.324 * reach;
        z += 0.418 * reach;
      }
      let wrist = V(s * (x + 0.009 * wave), y + sin(t * 4.86 + s) * air * 0.025, z - 0.017 * wave);

      if (isFree && wb > 0.001) {
        let gAnkle;
        let gWrist;
        let gFootPitch;
        let gFootYaw;
        let gCurl;

        if (grounded) {
          const gFootContact = clamp(footGY[i] - base.position.y + 0.094, -0.83, -0.26);
          if (flight.slopeSlide) {
            gAnkle = V(s * 0.21, clamp(gFootContact + 0.04, -0.80, -0.26), i ? 0.16 : -0.14);
            gWrist = V(s * 0.42, -0.18 + sin(t * 6 + i) * 0.04, 0.16);
            gFootPitch = 0;
            gFootYaw = 18 * s;
            gCurl = -15;
          } else {
            const standAnkle = V(s * 0.17, gFootContact, i ? 0.05 : -0.05);
            const standWrist = V(s * 0.23, -0.45 + sin(t * 2.2) * 0.012, 0.06);

            const legPhase = wc + i * PI;
            const swingZ = sin(legPhase) * (0.28 + 0.14 * runMix) * stride * walkSign;
            const liftY = max(0, cos(legPhase)) * (0.16 + 0.11 * runMix) * stride;
            const walkAnkle = V(
              s * mix(0.165, 0.13, stride),
              clamp(gFootContact + liftY, -0.83, -0.26),
              swingZ,
            );
            const armSwing = -sin(legPhase) * walkSign;
            const armZ = armSwing * (0.26 + 0.13 * stride) * stride;
            const armY = -0.44 + max(0, armSwing) * 0.15 * stride;
            const walkWrist = V(s * (0.24 + 0.04 * stride), armY, armZ + 0.06);

            gAnkle = standAnkle.lerp(walkAnkle, walkMix);
            gWrist = standWrist.lerp(walkWrist, walkMix);
            gFootPitch =
              walkMix *
              (16 * max(0, -sin(legPhase) * walkSign) -
                10 * max(0, sin(legPhase) * walkSign) * max(0, cos(legPhase))) *
              stride;
            gFootYaw = mix(16, 10, walkMix) * s;
            gCurl = mix(-14, -8, walkMix);
          }
        } else {
          // Jumping or falling under gravity
          const jumpRise = ease(-1.5, 2.5, flight.vel.y);
          const jp = mixPose(poses.land[i], poses.lift[i], jumpRise);
          gAnkle = V(s * jp[3], jp[4], jp[5]);
          gWrist = V(s * jp[0], jp[1], jp[2]);
          gFootPitch = jp[7];
          gFootYaw = 12 * s;
          gCurl = jp[6];
        }

        ankle.lerp(gAnkle, wb);
        wrist.lerp(gWrist, wb);
        footPitch = mix(footPitch, gFootPitch, wb);
        footYaw = mix(footYaw, gFootYaw, wb);
        footRoll = mix(footRoll, 0, wb);
        curl = mix(curl, gCurl, wb);
      }

      let pole = V(s * (0.31 + press * 0.47), 0.16, 1);
      joint(thigh, shin, foot, 0.427, 0.423, ankle, pole);
      foot.quaternion.multiply(qEuler(footPitch, footYaw, footRoll));

      const bend = flight
        ? 0
        : i === 0
          ? band(1.45, 1.59, 2.29, 2.46, t)
          : band(9.75, 9.99, 10.94, 11.48, t) +
            band(20.11, 20.34, 20.61, 20.86, t) +
            band(25.93, 26.14, 26.52, 26.83, t);
      const ext = wrist.length();
      if (bend > 0 && ext > 0.494) {
        let span = 0.085;
        let limited = 0.494 + span * (1 - Math.exp(-((ext - 0.494) / span)));
        wrist.multiplyScalar(mix(1, limited / ext, bend));
      }
      let elbowPole = V(s * 0.91, -0.38, -0.69);
      joint(upper, elbow, hand, 0.315, 0.284, wrist, elbowPole);
      let v = hand.position
        .clone()
        .applyQuaternion(elbow.quaternion)
        .applyQuaternion(upper.quaternion)
        .normalize();
      let rotation = new T.Quaternion().setFromUnitVectors(down, v);
      hand.quaternion.multiply(rotation).multiply(qEuler(curl * 0.43, s * 40, 3 * sin(t * 5) * s));
    }
    const silkAir = isFree ? mix(mix(air, 0.45, hb), 0.25 + clamp(gs / 10, 0, 0.65), wb) : air;
    flow(t, silkAir, pitch, roll);
    base.updateMatrixWorld(true);
  }
  return { base, head, bones, update };
}
