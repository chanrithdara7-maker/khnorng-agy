// Dimensions in metres. s increases toward the far end of the ridge (-Z).
import * as T from 'three';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const { PI, abs, sin, cos, pow, max, min, exp, sqrt, atan2 } = Math,
  rad = PI / 180;
export function clamp(x, a = 0, b = 1) {
  return max(a, min(b, x));
}
export function mix(a, b, t) {
  return a + (b - a) * t;
}
export function ease(a, b, x) {
  let t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function bell(x) {
  return exp(-x * x);
}
export function band(a, b, c, d, x) {
  return ease(a, b, x) * ease(d, c, x);
}
export function rng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = rng(4308),
  data = Float32Array.from({ length: 65536 }, () => rand() * 2 - 1);
export function noise(x, y) {
  let i = Math.floor(x),
    j = Math.floor(y),
    u = ease(0, 1, x - i),
    v = ease(0, 1, y - j);
  let a = i & 255,
    b = (i + 1) & 255,
    c = (j & 255) * 256,
    d = ((j + 1) & 255) * 256;
  return mix(mix(data[c + a], data[c + b], u), mix(data[d + a], data[d + b], u), v);
}
// Cubic Hermite interpolation. Tangents in units/sec.
export function curve(t, pts) {
  if (t <= pts[0][0]) return pts[0][1];
  let i = 0;
  while (i < pts.length - 1 && pts[i + 1][0] < t) i++;
  if (i === pts.length - 1) return pts[i][1];
  let a = pts[i],
    b = pts[i + 1],
    p = pts[max(0, i - 1)],
    q = pts[min(i + 2, pts.length - 1)];
  let dt = b[0] - a[0],
    w = (t - a[0]) / dt,
    z = 1 - w;
  return (
    mix(a[1], b[1], w * w * (3 - 2 * w)) +
    dt *
      w *
      z *
      (z * (a[2] ?? (b[1] - p[1]) / (b[0] - p[0])) - w * (b[2] ?? (q[1] - a[1]) / (q[0] - a[0])))
  );
}
export const sun = V(0.365, 0.228, -1).normalize();
export function route(s) {
  return 35 * sin(s * 0.015) + 18 * sin(s * 0.024 - 0.18) + 10 * sin(0.048 * s + 1.2) - 6.097;
}
export const heading = (s) => atan2(route(s + 1) - route(s - 1), 2);
export const centerline = (s) =>
  route(s) + 2.65 * sin(s * 0.109 + 0.38) + 1.41 * sin(s * 0.205 - 0.3) + 0.49 * sin(0.45 * s);
const profile = [
  [-230, 83],
  [-133, 142],
  [-80, 144],
  [-33, 173],
  [0, 184, 0],
  [5, 183],
  [15, 175],
  [55, 122],
  [92, 66],
  [120, 37],
  [143, 29.5],
  [160, 30],
  [184, 35.5],
  [204, 43],
  [229, 48],
  [258, 60],
  [280, 49],
  [305, 25],
  [339, 18],
  [406, 25],
  [463, 56],
  [509, 64],
  [544, 56],
  [563, 51],
  [610, 71],
  [652, 88],
  [709, 65],
  [755, 95],
  [793, 109],
  [830, 121.7],
  [836, 122, 0],
  [845, 121],
  [877, 101],
  [936, 71],
  [1035, 98],
  [1150, 112],
  [1282, 25],
];
export const top = (s) => curve(s, profile);
export function ridge(s) {
  return (
    route(s) +
    26 * sin(s * 0.023 + 0.3) * band(12, 65, 107, 142, s) +
    57 * sin(0.026 * s - 1) * band(253, 314, 423, 486, s) +
    19 * sin(s * 0.018) * band(639, 685, 770, 811, s)
  );
}
export function height(x, s) {
  let dx = x - route(s),
    d = x - ridge(s),
    ad = abs(d),
    q = ease(2, 54, ad),
    w = 1.2 + 0.32 * sin(s * 0.049) + 0.18 * sin(s * 0.091);
  let lumps =
    (noise(x * 0.016, s * 0.015) * 19 +
      noise(x * 0.044, s * 0.043) * 5.4 +
      noise(x * 0.11, s * 0.13) * 1.95) *
    q;
  let h =
    top(s) -
    ((sqrt(d * d + 128) - 11.3137) * (0.61 + 0.12 * sin(s * 0.025) + 0.12 * cos(x * 0.024))) / w +
    lumps;
  h +=
    noise(x * 0.27, s * 0.29) * 0.31 * ease(1, 6, ad) +
    noise(x * 0.81, s * 0.7) * 0.079 * ease(0.7, 4, ad);
  // broken shoulders and wooded passes either side of the trail
  h += (36 * bell((s - 108) / 43) + 13 * bell((s - 174) / 25)) * bell((dx - 33) / 18) * ease(3, 23, dx);
  h += (41 * bell((s - 126) / 51) + 20 * bell((s - 206) / 26)) * bell((dx + 35) / 16) * ease(3, 25, -dx);
  h += (21 * bell((s - 515) / 30) + 27 * bell((s - 589) / 20)) * bell((dx - 29) / 15) * ease(4, 22, dx);
  h += 30 * bell((s - 556) / 27) * bell((dx + 28) / 12) * ease(5, 20, -dx);
  let far = ease(98, 305, ad);
  if (far > 0) {
    let f =
      (noise(x * 0.00163 + 21, s * 0.0021) +
        0.53 * noise(0.004 * x, 0.004 * s) +
        0.23 * noise(x * 0.0101, s * 0.011)) *
        134 +
      10 * noise(0.036 * x, 0.031 * s) +
      3.8 * noise(0.075 * x, 0.08 * s);
    f += -21 + 99 * ease(270, 910, ad) + 75 * ease(300, 1100, Math.abs(s - 420));
    h = mix(h, f, far);
  }
  return h;
}
export function normal(x, s, d = 0.38) {
  return V(height(x - d, s) - height(x + d, s), 2 * d, height(x, s + d) - height(x, s - d)).normalize();
}
export function trees(x, s) {
  let d = abs(x - ridge(s));
  let th = 43 + noise(x * 0.026, s * 0.026) * 14 + noise(x * 0.069, s * 0.069) * 5 + 16 * sin(0.039 * s);
  th -= 37 * band(60, 89, 125, 162, s) + 27 * band(454, 489, 562, 600, s);
  return ease(th - 9, th + 8, d) * ease(5.4, 14, abs(x - route(s)));
}
const marks = [
  [1.56, 0, 0],
  [2, 3.8, 15],
  [2.65, 16],
  [3.6, 35],
  [4.9, 66],
  [6.7, 123],
  [7.4, 152],
  [9, 221],
  [9.8, 252],
  [10.6, 283],
  [12.5, 338],
  [14.2, 386],
  [15, 409],
  [16.7, 466],
  [18.7, 538],
  [20.4, 612],
  [21.5, 652],
  [22.7, 695],
  [24.5, 751],
  [26, 790],
  [27.4, 823],
  [28, 834],
  [28.33, 836, 0],
];
export const travel = (t) => curve(t, marks);
export const startRock = 185.02,
  endRock = 122.72;
const flight = [
  [0, 185.88, 0],
  [0.75, 185.92, 0],
  [1.19, 185.8],
  [1.45, 185.52, 0],
  [1.56, 185.77, 6],
  [1.78, 188.57, 10],
  [2.32, 191.4, 0],
  [2.8, 190.1],
  [3.8, 175, -27],
  [5, 126, -53],
  [6.18, 63, -46],
  [6.85, 38, -16],
  [7.45, 31.7, 0],
  [8.6, 45],
  [9.5, 57, 14],
  [9.92, 66, 28],
  [10.5, 86, 33],
  [11.5, 112],
  [12.84, 126, 0],
  [13.7, 120],
  [15.3, 95],
  [16.7, 80, -12],
  [17.6, 67, -2],
  [18.7, 63],
  [19.4, 55],
  [20.4, 77],
  [21.5, 94],
  [22.7, 105],
  [23.2, 116],
  [24.75, 161],
  [25.37, 165, 0],
  [26.5, 154, -17],
  [27.65, 132, -20],
  [28.04, 125.9, -12],
  [28.26, 123.48, -7],
  [28.37, 123.18, 0],
  [28.62, 123.32, 0],
  [29.43, 123.58, 0],
  [30, 123.59, 0],
];
export function pos(t) {
  let s = travel(t),
    x = route(s),
    y = curve(t, flight);
  let w = band(6.58, 7.2, 9.32, 9.96, t),
    v = band(16.96, 17.69, 20.02, 21.05, t);
  y = mix(y, top(s) + 2.46 + 0.81 * cos(5.4 * t) + 0.5 * sin(3 * t), w);
  y = mix(y, top(s) + 2.21 + 0.65 * sin(t * 5.58) + 0.27 * sin(9 * t), v);
  return V(x, y, -s);
}
