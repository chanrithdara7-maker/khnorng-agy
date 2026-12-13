import * as T from 'three';
import {
  V,
  PI,
  rad,
  sin,
  cos,
  ease,
  band,
  abs,
  mix,
  rng,
  noise,
  height,
  route,
  trees,
  centerline,
  heading,
  clamp,
  max,
  min,
} from './path.js';
import { mesh, shader, geo } from './world.js';
import leafURL from '../assets/trees.png';
// Baked light occlusion for the ground plane and the blades above it.
export function shadeField(u) {
  const W = 1024,
    H = 2048,
    values = new Uint8Array(W * H).fill(255);
  const shade = new T.DataTexture(values, W, H, T.RedFormat);
  shade.minFilter = T.LinearMipMapLinearFilter;
  shade.magFilter = T.LinearFilter;
  shade.generateMipmaps = true;
  shade.needsUpdate = true;
  u.shadeMap = { value: shade };
  return (x, s, rx, ry, d) => {
    if (abs(x) > 249 || s < -90 || s > 918) return;
    let i = (x + 256) * 2,
      j = (s + 96) * 2;
    let w = max(1, rx * 2),
      h = max(1, ry * 2);
    for (let y = max(0, Math.floor(j - h)); y <= min(H - 1, j + h); y++)
      for (let z = max(0, Math.floor(i - w)); z <= min(W - 1, i + w); z++) {
        let k = y * W + z;
        let r = ((z - i) / w) ** 2 + ((y - j) / h) ** 2;
        if (r < 1) values[k] = Math.min(values[k], 255 * (1 - d * ease(1, 0.08, r)));
      }
  };
}
export async function grove(scene, u, bake, quality) {
  const rand = rng(7200);
  let atlas = await new T.TextureLoader().loadAsync(leafURL);
  u.leaves = { value: atlas };
  const mat = shader(
    u,
    `
 attribute vec4 spec;
 varying vec2 tex;
 varying vec3 mult;
 void main(){
   vec3 right=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
   vec3 up=normalize(mix(vec3(0.,1.,0.),vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),.52));
   float k=spec.z;
   float phase=clock*1.68+.173*position.z+position.x*.352;
   float lean=uv.y*uv.y*(.012*sin(phase)+.008*sin(2.5*phase));
   vec3 corner=(uv.x-.5+lean)*spec.x*right;
   vec3 rise=uv.y*spec.y*up;
   wp=position+corner+rise;
   tex=(vec2(mod(k,4.),1.-floor(k*.25))+.008+.984*uv)*vec2(.25,.5);
   float sunBack=pow(max(dot(normalize(position-cameraPosition),sun),0.),5.);
   mult=vec3(1.04,.91,1.02)*(.69+.56*spec.w)+vec3(.29,.09,-.16)*sunBack;
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`,
    `
 uniform sampler2D leaves;
 varying vec2 tex;
 varying vec3 mult;
 void main(){
   vec4 leaf=texture2D(leaves,tex);
   if(leaf.a<.375)discard;
   vec3 c=leaf.rgb/max(leaf.a,.6)*mult;
   gl_FragColor=vec4(atmosphere(c,wp),1.);
 }`,
    { side: T.DoubleSide },
  );
  let p = [],
    uv = [],
    indices = [],
    spec = [];
  function tree(x, s, scale, width, type, lux) {
    let h = height(x, s) - scale * 0.075;
    let idx = p.length / 3;
    for (let i = 0; i < 4; i++) {
      p.push(x, h, -s);
      uv.push(i === 1 || i === 2 ? 1 : 0, i < 2 ? 0 : 1);
      spec.push(width, scale, type, lux);
    }
    indices.push(idx, idx + 1, idx + 2, idx + 2, idx + 3, idx);
    let bush = type > 5;
    bake(x - width * 0.16, s - scale * 0.33, width * 0.67, scale * 0.8, bush ? 0.63 : 0.78);
    if (!bush) bake(x, s, 0.35 * width, scale * 0.31, 0.62);
  }
  function emit() {
    if (!indices.length) return;
    let g = geo({ position: [p, 3], spec: [spec, 4], uv: [uv, 2] }, indices);
    g.computeBoundingSphere();
    g.boundingSphere.radius += 20;
    let m = mesh(scene, g, mat);
    m.renderOrder = 4;
    p = [];
    uv = [];
    indices = [];
    spec = [];
  }
  for (let j = -4; j < 14; j++)
    for (let k = -6; k < 6; k++) {
      let batch = (abs(k + 0.5) > 3 ? 112 : 270) * (quality < -1 ? .13 : quality < 0 ? .52 : 1);
      for (let i = 0; i < batch; i++) {
        let x = (k + rand()) * 74,
          s = (j + rand()) * 92;
        let d = abs(x - route(s));
        if (d < 8 || trees(x, s) < rand() * 0.94) continue;
        let h = (0.54 + rand() * 0.93) * (8 + 0.011 * d);
        let crown = rand() > 0.32;
        let light = clamp(0.46 + noise(x * 0.028, s * 0.027) * 0.39 + rand() * 0.36 - 0.15);
        tree(
          x,
          s,
          h,
          h * (0.69 + rand() * 0.64),
          crown ? 6 + Math.floor(rand() * 2) : Math.floor(rand() * 6),
          light,
        );
      }
      emit();
    }
  // Solitary trees and low, patchy brush along the summit.
  for (let i = 0; i < (quality < -1 ? 400 : 1600); i++) {
    let s = rand() * 1010 - 70,
      x = route(s) + (rand() < 0.5 ? -1 : 1) * (4.8 + rand() ** 1.7 * 74);
    if (trees(x, s) > 0.75) continue;
    let bush = rand() < 0.81 || abs(x - route(s)) < 7;
    let h = bush ? 0.48 + rand() ** 2 * 2.18 : 2.53 + rand() ** 1.7 * 6.4;
    tree(
      x,
      s,
      h,
      h * (0.64 + rand() * 0.73),
      bush ? 6 + Math.floor(rand() * 2) : Math.floor(rand() * 6),
      0.32 + rand() * 0.68,
    );
  }
  for (let [s, d, h] of [
    [112, 8, 14],
    [122, -7, 10],
    [133, 6, 8],
    [147, -9, 13],
    [149, 7, 10],
    [164, -8, 8],
    [198, 8, 11],
    [227, -7, 5],
    [492, 7, 12],
    [495, -8, 7],
    [511, -6, 8],
    [537, 9, 9],
    [558, -7, 14],
    [570, 7, 9],
    [586, -7, 6],
    [609, 7, 10],
    [642, -10, 9],
    [679, 12, 7],
    [761, -13, 6],
    [802, 12, 4],
  ]) {
    tree(route(s) + d, s, h, h * 0.87, Math.floor(rand() * 6), 0.48 + rand() * 0.32);
  }
  emit();
  return meadow(scene, u, quality);
}
function meadow(scene, u, quality) {
  let rand = rng(7931),
    chunks = [];
  const mat = shader(
    u,
    `
 attribute vec4 blade;
 varying vec3 colorV;
 void main(){
  float wave=sin(clock*2.07+position.x*.45+position.z*.37)+.52*sin(position.x*.78-position.z*1.54+clock*3.4);
  vec3 q=position-player;
  float gust=exp(-dot(q.xz,q.xz)*.36)*smoothstep(-5.,-.26,q.y);
  wp=position;
  wp.xz+=blade.x*(vec2(.096*wave,.039*wave)+gust*.42*q.xz);
  float v=blade.y;
  float sunward=pow(max(dot(normalize(position-cameraPosition),sun),0.),5.);
  vec3 dark=mix(vec3(.034,.153,.213),vec3(.12,.334,.178),v);
  vec3 tip=mix(vec3(.345,.62,.278),vec3(.958,.746,.23),v);
  tip+=vec3(.202,.085,.111)*blade.w;
  tip+=vec3(.133,.047,.041)*sunward;
  float shade=texture2D(shadeMap,vec2((position.x+256.)/512.,(-position.z+96.)/1024.)).r;
  colorV=mix(dark,tip,.146+.94*blade.x)*mix(.44,1.12,blade.z)*(.53+.47*shade);
  colorV*=contact(wp);
  if(blade.w>1.)colorV=mix(vec3(.53,.155,.184),vec3(1.,.85,.49),blade.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`,
    `
 varying vec3 colorV;
 void main(){gl_FragColor=vec4(atmosphere(colorV,wp),1.);}
 `,
    { side: T.DoubleSide },
  );
  for (let j = -1; j <= 36; j++) {
    let p = [],
      b = [];
    let dense = j < 2 || j >= 33 || (j >= 4 && j < 12) || (j >= 19 && j < 28);
    let reps = (dense ? 6100 : 1100) * (quality < -1 ? .054 : quality < 0 ? .235 : quality === 0 ? .45 : 1);
    for (let i = 0; i < reps; i++) {
      let s = (j + rand()) * 24,
        side = rand() < 0.5 ? -1 : 1,
        x = route(s) + side * (rand() ** 1.6 * 22);
      let d = abs(x - centerline(s)) * cos(heading(s));
      if (d < 0.28 + rand() * 0.19 || trees(x, s) > 0.7) continue;
      let y = height(x, s) - 0.1;
      let val = clamp(
        0.49 + noise(x * 0.078, s * 0.09) * 0.46 + noise(x * 0.35, s * 0.298) * 0.24 + rand() * 0.21,
      );
      let shade = clamp(0.64 + noise(x * 0.058, s * 0.048) * 0.54 + noise(0.28 * x, s * 0.37) * 0.19);
      let len = (0.16 + 0.47 * rand()) * (0.75 + 0.55 * val) * (0.44 + 0.56 * ease(0.18, 0.94, d));
      let gold = rand(),
        wind = 0.38 * noise(x * 0.12, s * 0.38),
        flower = rand() < 0.021;
      for (let k = 0; k < (quality < -1 ? 2 : 4); k++) {
        let t = rand() * PI,
          w = (0.011 + rand() * 0.037)*(quality < -1 ? 2.1 : quality < 0 ? 1.38 : 1),
          wx = cos(t) * w,
          wz = sin(t) * w;
        let dx = (rand() - 0.5) * 0.32,
          dz = (rand() - 0.5) * 0.32;
        let h = len * (0.81 + 0.43 * rand()),
          blossom = flower && k === 0;
        if (blossom) h *= 1.61;
        let bendX = h * (wind + dx * 2.12 + 0.26),
          bendZ = h * (dz * 2.56 + 0.07);
        p.push(
          x + dx - wx,
          y,
          -s + dz - wz,
          x + dx + wx,
          y,
          -s + dz + wz,
          x + dx + bendX,
          y + h,
          -s + dz + bendZ,
        );
        b.push(0, val, shade, gold, 0, val, shade, gold, 1, val, shade, gold);
        if (blossom) {
          let X = x + dx + bendX,
            Y = y + h,
            Z = -s + dz + bendZ;
          p.push(
            X - 0.018,
            Y - 0.096,
            Z + 0.012,
            X + 0.017,
            Y - 0.094,
            Z - 0.014,
            X + 0.077,
            Y + 0.074,
            Z + 0.017,
          );
          b.push(0.94, val, shade, 1.2, 0.94, val, shade, 1.2, 1, val, shade, 1.2);
        }
      }
    }
    let g = geo({ position: [p, 3], blade: [b, 4] });
    g.computeBoundingSphere();
    let tile = mesh(scene, g, mat);
    tile.renderOrder = 3;
    chunks.push([tile, g.boundingSphere.center]);
  }
  return (cam) => {
    for (let [m, p] of chunks) m.visible = p.distanceToSquared(cam.position) < (quality < -1 ? 62 : quality < 0 ? 95 : 135) ** 2;
  };
}
