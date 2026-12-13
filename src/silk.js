import * as T from 'three';
import { V, PI, rad, sin, cos, ease, clamp, band, mix } from './path.js';
import { piece, ivory, gold, lemon, red, scarlet, group, oval } from './craft.js';
import { shader, mesh } from './world.js';
function tube(parent, material, outline) {
  let geo = new T.TubeGeometry(new T.LineCurve3(V(), V(0, 0, 1)), 50, 0.025, 9, false);
  let holder = piece(parent, geo, ivory, { line: 0.0035 });
  holder.material = material;
  holder.frustumCulled = false;
  let rim = mesh(parent, geo, outline);
  rim.frustumCulled = false;
  let { position, normal, tone } = geo.attributes;
  return (path) => {
    let frame = path.computeFrenetFrames(50, false);
    let points = path.getSpacedPoints(50);
    for (let i = 0; i <= 50; i++) {
      let u = i / 50;
      let cuff = [3, 4, 6, 7, 38, 39, 41, 42].includes(i);
      let pen = 1 - 0.58 * u;
      let r = (0.042 * pen + 0.004 * (1 - Math.pow(1 - u, 2))) * (cuff ? 1.13 : 1);
      r *= 1 - 0.98 * ease(0.956, 1, u);
      for (let j = 0; j <= 9; j++) {
        let a = (2 * PI * j) / 9,
          k = i * 10 + j;
        let n = frame.normals[i]
          .clone()
          .multiplyScalar(-cos(a))
          .addScaledVector(frame.binormals[i], sin(a));
        position.setXYZ(k, ...points[i].clone().addScaledVector(n, r));
        normal.setXYZ(k, ...n);
        if (cuff) tone.setXYZW(k, 1, 0.634, 0.094, 1);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
    tone.needsUpdate = true;
  };
}
function bandMesh(parent, material, u, print = 0) {
  let points = [],
    indices = [],
    uv = [];
  let n = 38;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= 4; j++) {
      let k = i * 5 + j;
      points.push(0, 0, 0);
      uv.push(j * 0.25, i / n);
      if (i && j) indices.push(k - 6, k - 5, k, k - 6, k, k - 1);
    }
  let g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  let m = piece(parent, g, 0xffffff, { print, u: 0.73, v: 2 });
  const { position, tone } = g.attributes;
  if (!print) {
    m.material = shader(
      u,
      `
  varying vec2 coord; varying vec3 n;
  void main(){
    coord=uv;wp=(modelMatrix*vec4(position,1.)).xyz;
    n=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,
      `
  varying vec2 coord;varying vec3 n;
  void main(){
   vec3 N=normalize(n);if(!gl_FrontFacing)N=-N;
   float l=dot(N,sun)*.52+.4+N.y*.25;
   float v=clamp(.52*l+.42*smoothstep(.33,.45,l)+coord.x*.22,.0,1.);
   vec3 c=mix(vec3(.5,.008,.165),vec3(1.,.17,.146),v);
   float d=abs(coord.x-.5);
   float stripe=max(smoothstep(.425,.458,d),smoothstep(.48,.51,coord.y)*smoothstep(.006,.002,abs(coord.y-.928)));
   vec3 g=mix(vec3(.92,.263,.061),vec3(1.,.91,.33),v);
   c=mix(c,g,stripe);
   gl_FragColor=vec4(c,1.);
  }`,
      { side: T.DoubleSide },
    );
  } else {
    m.material = material.clone();
    m.material.side = T.DoubleSide;
  }
  m.frustumCulled = false;
  return (fn) => {
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= 4; j++) {
        position.setXYZ(i * 5 + j, ...fn(i / n, j * 0.25 - 0.5));
      }
    position.needsUpdate = true;
    g.computeVertexNormals();
  };
}
export function ribbons(base, u, surface, outline) {
  const tail = tube(base, surface, outline);
  const ribbons = [bandMesh(base, surface, u), bandMesh(base, surface, u)];
  const panel = bandMesh(base, surface, u, 4);
  return (t, air, pitch, roll) => {
    let flutter = sin(4 * t + 0.56);
    let s = sin(t * 3.6 + 0.2);
    let curl = 0.29 * air;
    // The curled tip follows an arc on the lee side of each turn.
    let sign = 1 - 2 * ease(11.45, 12.88, t) + 2 * ease(16, 17.25, t) - 2 * ease(26.84, 28.3, t);
    let tailSide = -sign;
    let rest = [
      [0, 0, -0.119],
      [0, 0.052, -0.35],
      [0.14, 0.178, -0.55],
      [0.364, 0.405, -0.635],
      [0.48, 0.711, -0.64],
      [0.444, 0.87, -0.573],
      [0.328, 0.897, -0.551],
      [0.26, 0.833, -0.538],
      [0.292, 0.752, -0.546],
      [0.348, 0.752, -0.57],
    ];
    let fly = [
      [0, 0, -0.12],
      [0.018, -0.086, -0.341],
      [0.097, -0.283, -0.493],
      [0.301, -0.501, -0.569],
      [0.537, -0.707, -0.642],
      [0.765, -0.876, -0.54],
      [0.83, -1.016, -0.37],
      [0.74, -1.083, -0.273],
      [0.614, -1.142, -0.306],
      [0.595, -1.15, -0.386],
    ];
    let coords = rest.map((v, i) => {
      let a = i / 9,
        sw = t * 2.65 + 0.37 * sin(1.6 * t) - a * 3;
      return V(
        mix(v[0], fly[i][0], air) * tailSide + 0.16 * a * sin(sw),
        mix(v[1], fly[i][1], air) + 0.118 * a * cos(sw),
        mix(v[2], fly[i][2], air) + (0.04 + 0.16 * air) * a * sin(sw + 0.65),
      );
    });
    tail(new T.CatmullRomCurve3(coords));
    for (let i = 0; i < 2; i++) {
      let side = i ? 1 : -1;
      ribbons[i]((a, w) => {
        let p = a * (i ? 1.24 : 1.65);
        let phase = 6.68 * t - 7.1 * p + i * 2;
        let wind = sin(phase) * (0.08 + 0.077 * air);
        let x =
          side * (0.16 + 0.14 * a + 0.39 * a * air) + a * (0.096 * sin(phase * 0.56) + 0.19 * (1 - air));
        let y = -0.015 - mix(p * 0.38, p * 0.93, air) + a * wind;
        let z =
          -0.059 -
          mix(p * 0.62, p * 0.25, air) +
          a * (0.114 * cos(phase) + 0.072 * sin(3 * t - a * 6.6));
        let twist = 0.1 + sin(phase * 0.83) * (1.21 - 0.36 * a);
        let width = (i ? 0.099 : 0.129) * (1 - 0.19 * a);
        x += cos(twist) * w * width;
        z += sin(twist) * w * width;
        y -= w * w * ease(0.92, 1, a) * 0.24;
        return V(x, y, z);
      });
    }
    panel((a, w) => {
      let l = band(1.14, 1.46, 1.55, 1.95, t) + band(28, 28.36, 28.56, 29.4, t);
      return V(
        w * (0.159 - 0.04 * a) + a * 0.028 * sin(4 * t),
        -0.013 - a * (0.398 - 0.126 * l),
        0.15 + 0.081 * a + 0.163 * l * a + a * 0.03 * sin(7 * t - 4 * a) + 0.018 * cos(9 * w),
      );
    });
  };
}
