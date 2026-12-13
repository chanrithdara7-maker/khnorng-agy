import * as T from 'three';
import {
  V,
  PI,
  ease,
  band,
  sin,
  cos,
  rad,
  max,
  min,
  clamp,
  mix,
  curve,
  pos,
  heading,
  travel,
  height,
} from './path.js';
// t, distance, orbit offset from direction of flight, angle above, roll, FOV, framing X/Y
const moves = [
  [0, 3.65, -89, 5, 0, 42, -0.117, 0.115],
  [0.7, 4.18, -51, 13, -2, 44, -0.12, 0.144],
  [1.47, 4.7, -13, 26, 0, 49, -0.06, 0.13],
  [1.95, 6.1, 6, 14, 7, 52, 0, 0.06],
  [2.65, 8, 18, 25, 11, 57, 0, 0.08],
  [3.4, 7.65, 32, 61, 21, 62, 0, 0],
  [4.42, 6.72, 13, 74, 6, 68, 0, 0],
  [5.41, 5.05, -13, 63, -11, 72, 0, 0.02],
  [6.46, 5.5, -9, 51, -21, 74, 0, 0.04],
  [7.15, 5.32, 4, 19, -13, 72, 0, 0.04],
  [7.9, 5.4, 19, 5, 2, 69, 0.016, 0.09],
  [8.6, 4.63, 6, 8, 14, 70, 0, 0.06],
  [9.55, 5, -8, 1, 5, 70, 0, 0.09],
  [10.42, 5.74, -17, -20, -10, 66, 0, 0.13],
  [11.6, 6.71, -47, -21, -14, 56, -0.01, 0.16],
  [12.63, 6.12, -88, -5, -6, 51, 0.1, 0.14],
  [13.6, 4.91, -150, 5, 4, 48, 0.04, 0.14],
  [14.42, 3.27, -186, 2, -6, 43, 0, 0.13],
  [15.16, 3.52, -207, 10, -13, 45, -0.05, 0.11],
  [16.28, 5.82, -299, 44, 16, 58, -0.02, 0.05],
  [17.2, 5.7, -358, 33, 15, 69, 0, 0.02],
  [17.98, 5.15, -380, 9, 4, 68, 0, 0.09],
  [19, 4.6, -362, 13, -17, 70, 0, 0.06],
  [19.93, 4.18, -352, 1, -3, 71, 0, 0.09],
  [20.74, 4.87, -331, -5, 6, 70, 0, 0.1],
  [21.62, 5.88, -348, -2, -13, 66, 0, 0.09],
  [22.75, 6.9, -366, 21, -12, 58, 0.04, 0.02],
  [23.82, 6.5, -379, 4, 21, 59, 0, 0.09],
  [24.66, 5.6, -379, -24, 16, 58, 0.044, 0.07],
  [25.54, 6.32, -408, -14, 6, 55, 0.05, 0.09],
  [26.5, 6.42, -402, 27, -6, 57, 0.04, 0.06],
  [27.5, 5.7, -379, 38, -8, 61, 0, 0.08],
  [28.29, 4.88, -360, 14, 0, 51, 0, 0.12],
  [28.68, 4.32, -342, 3, -2, 46, 0.04, 0.19],
  [30, 3.88, -274, 2, 0, 39, 0.114, 0.125],
];
const keys = moves[0]
  .slice(1)
  .map((_, i) => moves.map((a, j) => [a[0], a[i + 1], j === moves.length - 1 ? 0 : undefined]));
export function cameraPose(t) {
  let [distance, orbit, el, roll, fov, fx, fy] = keys.map((points) => curve(t, points));
  distance *=
    1 -
    0.24 * band(1.78, 2.53, 9.61, 11.84, t) -
    0.19 * band(16.16, 17.09, 22.63, 24.75, t) -
    0.102 * band(24.8, 25.41, 27.2, 28.0, t);
  el += band(6.83, 7.72, 9.21, 9.99, t) * 9 + band(17.1, 17.87, 20.05, 20.73, t) * 7;
  let focus = pos(t);
  let headingAngle = heading(travel(t - 0.065)) * 0.58 + heading(travel(t + 0.17)) * 0.42;
  let a = headingAngle + orbit * rad;
  let e = el * rad;
  let camPos = V(-sin(a) * cos(e), sin(e), cos(a) * cos(e))
    .multiplyScalar(distance)
    .add(focus);
  camPos.y = max(camPos.y, height(camPos.x, -camPos.z) + 0.75);
  focus.y += fy;
  camPos.y += fy;
  let right = V(cos(a), 0, sin(a));
  focus.addScaledVector(right, fx * distance * 0.79);
  return { camPos, focus, roll: roll * rad, fov };
}
export function setCamera(cam, t) {
  let { camPos, focus, roll, fov } = cameraPose(t);
  cam.position.copy(camPos);
  cam.up.set(0, 1, 0);
  cam.lookAt(focus);
  cam.rotateZ(roll);
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}
