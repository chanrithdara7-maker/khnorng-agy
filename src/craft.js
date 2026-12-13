// Geometry and surface library for the dancer. Local +Z points forward.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, PI, cos, sin, clamp, mix, rng } from './path.js';
import { shader, mesh } from './world.js';
export const ivory = 0xfff7df,
  pearl = 0xfffdf5,
  ink = 0x201536,
  black = 0x160f28,
  green = 0x008563,
  jade = 0x005754,
  scarlet = 0xf3233d,
  red = 0xb20a30,
  rose = 0xff5242,
  lapis = 0x272057,
  skin = 0xc8764c,
  skin2 = 0xe79154;
export const gold = 0xffbc37,
  lemon = 0xffeb8d,
  bronze = 0xcb6321,
  whitegold = 0xffecbf;
function textiles() {
  let canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  let ctx = canvas.getContext('2d');
  let rand = rng(126);
  const path = (d, fill, stroke, w = 3) => {
    let p = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = w;
      ctx.stroke(p);
    }
  };
  function petal(x, y, r, angle, c1, c2) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(r / 100, r / 100);
    path('M0 0 Q-41 -30 0 -100 Q41 -30 0 0', c1, c2, 4);
    path('M0 -7 Q-15 -24 0 -72 Q15 -24 0 -7', c2);
    ctx.restore();
  }
  const dot = (x, y, r, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * PI);
    ctx.fill();
  };
  const gold = '#e09c35',
    sand = '#f6d881',
    wine = '#98203d',
    tea = '#805335',
    copper = '#bb6424',
    silk = '#fff7dd',
    jade = '#075859';
  function tile(i, color, fn) {
    ctx.save();
    ctx.translate((i % 4) * 512, Math.floor(i / 4) * 512);
    ctx.beginPath();
    ctx.rect(0, 0, 512, 512);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 512);
    fn();
    ctx.restore();
  }
  tile(0, silk, () => {});
  // Gold tendrils on white dance silk
  tile(1, '#fffbed', () => {
    for (let y = -1; y < 5; y++)
      for (let x = -1; x < 5; x++) {
        ctx.save();
        ctx.translate((x + 0.5 * (y & 1)) * 128, y * 128);
        ctx.rotate(y % 2 === 0 ? 0.15 : -0.3);
        let s = 'M-54 83 C-40 41 35 41 35 -14 C35 -54 -21 -60 -21 -23 C-21 1 14 5 10 -18 Q6 -28 -5 -22';
        path(s, null, tea, 10);
        path(s, null, sand, 6);
        petal(-29, 49, 48, -0.66, gold, copper);
        dot(-3, -21, 8, gold);
        dot(-3, -21, 3, silk);
        path('M-49 63 Q-8 39 24 38 Q-8 55 -49 63', gold);
        ctx.restore();
      }
  });
  // Gilded woven band
  tile(2, gold, () => {
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 4; i++) {
        let x = i * 128,
          y = j * 256;
        path('M' + x + ' ' + y + 'l64 128 -64 128 -64 -128z', copper, tea, 10);
        path('M' + x + ' ' + (y + 18) + 'l49 110 -49 110 -49 -110z', sand);
        path('M' + x + ' ' + (y + 41) + 'l33 87 -33 87 -33 -87z', wine);
        dot(x, y + 128, 19, gold);
        dot(x, y + 128, 11, silk);
        petal(x + 64, y + 26, 76, PI, silk, copper);
        petal(x + 64, y + 230, 76, 0, silk, copper);
      }
  });
  // Mitred brocade in crimson
  tile(3, wine, () => {
    for (let i = -1; i <= 4; i++)
      for (let j = -1; j <= 4; j++) {
        let x = i * 128 + 64 * (j & 1),
          y = j * 128;
        path('M' + x + ' ' + y + 'l64 128 -64 128 -64 -128z', '#ca1337', gold, 7);
        for (let k = 0; k < 8; k++) petal(x, y, k % 2 ? 48 : 70, (k * PI) / 4, sand, gold);
        dot(x, y, 15, tea);
        dot(x, y, 9, silk);
      }
  });
  // Cloisonne on white
  tile(4, silk, () => {
    for (let i = -1; i <= 4; i++)
      for (let j = -1; j <= 4; j++) {
        let x = i * 128,
          y = j * 128;
        path('M' + x + ' ' + y + 'l64 64 -64 64 -64 -64z', '#f5cf74', copper, 4);
        petal(x, y + 114, 100, 0, silk, gold);
        petal(x + 64, y + 45, 84, 0, wine, gold);
        dot(x, y + 64, 9, copper);
      }
  });
  tile(5, jade, () => {
    for (let j = -1; j <= 2; j++)
      for (let i = -1; i <= 4; i++) {
        let x = i * 128,
          y = j * 256;
        petal(x, y + 244, 235, 0, gold, copper);
        petal(x, y + 185, 127, 0, sand, jade);
        dot(x, y + 225, 14, silk);
      }
  });
  const texture = new T.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
export function group(parent, x = 0, y = 0, z = 0) {
  let g = new T.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
// The flight game is viewed from several metres away. Use fewer subdivisions
// on the beads and embroidery without removing the articulated body.
let detail = 2;
export function geometryDetail(n) {detail=n;}
const data = new Map();
function unitSphere(high) {
  let id = detail * 2 + (high ? 1 : 0);
  if (!data.has(id)) data.set(id, new T.SphereGeometry(1,high ? [10,18,32][detail] : [6,9,14][detail], high ? [8,12,20][detail] : [4,6,10][detail]));
  return data.get(id).clone();
}
export function piece(parent, geometry, tint = ivory, opts = {}) {
  let n = geometry.attributes.position.count;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  if (!geometry.attributes.uv)
    geometry.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(2 * n), 2));
  let metallic = opts.metal ?? ([gold, lemon, bronze, whitegold].includes(tint) ? 1 : 0);
  let tone = [(tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255, metallic];
  let emboss = [opts.print || 0, opts.u || 1, opts.v || 1, opts.line ?? 0];
  let colors = new Float32Array(n * 4),
    cloth = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    colors.set(tone, i * 4);
    cloth.set(emboss, i * 4);
  }
  geometry.setAttribute('tone', new T.BufferAttribute(colors, 4));
  geometry.setAttribute('cloth', new T.BufferAttribute(cloth, 4));
  let m = new T.Mesh(geometry, dummy);
  parent.add(m);
  return m;
}
const dummy = new T.MeshBasicMaterial();
export function oval(p, col, x, y, z, w, h, d, opt = {}) {
  let g = unitSphere(opt.fine);
  g.scale(w, h, d);
  let m = piece(p, g, col, opt);
  m.position.set(x, y, z);
  return m;
}
export function line(p, col, points, r = 0.004, opt = {}) {
  let path = new T.CatmullRomCurve3(points.map((t) => (Array.isArray(t) ? V(...t) : t)));
  let geo = new T.TubeGeometry(
    path,
    detail===2 ? (opt.steps || Math.max(8, points.length * 3)) : Math.max(4,points.length*(1+detail)),
    r,
    detail===2 ? (opt.segs || 6) : 3+detail,
    opt.closed || false,
  );
  return piece(p, geo, col, opt);
}
export function bandRing(p, col, x, y, z, rx, rz, r, opt = {}) {
  let geo = new T.TorusGeometry(rx,r,[4,6,8][detail], opt.fine ? [15,28,48][detail] : [10,16,24][detail]);
  geo.rotateX(PI * 0.5);
  geo.scale(1, 1, rz / rx);
  let m = piece(p, geo, col, opt);
  m.position.set(x, y, z);
  return m;
}
// ascending [y, xRadius, zRadius, zShift, xShift] rows
export function form(p, col, rows, opt = {}) {
  let pos = [],
    uv = [],
    ix = [],
    s = Math.min(opt.segs || 24,[9,16,Infinity][detail]);
  let total = rows[rows.length - 1][0] - rows[0][0];
  for (let j = 0; j < rows.length; j++) {
    let [y, x, z = x, off = 0, sx = 0] = rows[j];
    for (let i = 0; i <= s; i++) {
      let a = (i / s) * 2 * PI - PI;
      pos.push(sx + sin(a) * x, y, off + cos(a) * z);
      uv.push(i / s, (y - rows[0][0]) / total);
      let k = j * (s + 1) + i;
      if (j && i) ix.push(k - s - 2, k - s - 1, k, k - s - 2, k, k - 1);
    }
  }
  let g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  let normals = g.attributes.normal;
  for (let j = 0; j < rows.length; j++) {
    let first = j * (s + 1),
      last = first + s,
      n = V()
        .fromBufferAttribute(normals, first)
        .add(V().fromBufferAttribute(normals, last))
        .normalize();
    normals.setXYZ(first, ...n);
    normals.setXYZ(last, ...n);
  }
  return piece(p, g, col, opt);
}
export function disc(p, col, x, y, z, r, thick = 0.014, opt = {}) {
  let d = new T.CylinderGeometry(r, r, thick, Math.min(opt.sides || 20,[8,12,Infinity][detail]), 1);
  d.rotateX(PI * 0.5);
  let m = piece(p, d, col, opt);
  m.position.set(x, y, z);
  return m;
}
export function drop(p, col, x, y, z, w, h, d, angle = 0, opt = {}) {
  let g = form(
    p,
    col,
    [
      [0, 0.02 * w, 0.02 * d],
      [0.12 * h, 0.76 * w, 0.76 * d],
      [0.3 * h, w, d],
      [0.53 * h, 0.74 * w, 0.78 * d],
      [0.8 * h, 0.36 * w, 0.44 * d],
      [h, 0.024 * w, 0.05 * d],
    ],
    { segs: [4,6,9][detail], ...opt },
  );
  g.position.set(x, y, z);
  g.rotation.z = angle;
  return g;
}
export function jewel(p, x, y, z, r) {
  let g = group(p, x, y, z);
  disc(g, bronze, 0, 0, -0.008, r, 0.024, { sides: 12 });
  disc(g, gold, 0, 0, 0, r * 0.92, 0.014, { sides: 12 });
  for (let k = 0; k < 12; k++) {
    let a = (k * PI) / 6;
    drop(
      g,
      k % 2 ? gold : lemon,
      0.21 * r * sin(a),
      0.21 * r * cos(a),
      0.011,
      0.185 * r,
      r * (k % 2 ? 0.64 : 0.96),
      r * 0.105,
      -a,
    );
  }
  disc(g, bronze, 0, 0, 0.016, 0.465 * r, 0.018, { sides: 12 });
  disc(g, lemon, 0, 0, 0.023, 0.402 * r, 0.016, { sides: 12 });
  oval(g, red, 0, 0, 0.032, 0.306 * r, 0.306 * r, 0.12 * r, { metal: 0.65 });
  oval(g, whitegold, -r * 0.095, 0.117 * r, 0.035 + 0.095 * r, 0.061 * r, 0.061 * r, 0.021 * r);
  return g;
}
export function material(u) {
  return shader(
    { ...u, clothMap: { value: textiles() } },
    `
 attribute vec4 tone,cloth;
 varying vec3 vn;
 varying vec4 colorV,pattern;
 varying vec2 coords;
 void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;vn=mat3(modelMatrix)*normal;
  coords=uv;colorV=tone;pattern=cloth;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`,
    `
 uniform sampler2D clothMap;
 varying vec3 vn;
 varying vec4 colorV,pattern;
 varying vec2 coords;
 void main(){
  vec3 n=normalize(vn),eye=normalize(cameraPosition-wp);
  vec3 color=colorV.rgb;
  float metal=colorV.a;
  vec2 tx=coords*pattern.yz;
  vec2 tile=vec2(mod(pattern.x,4.),floor(pattern.x*.25));
  vec2 p=(vec2(tile.x,3.-tile.y)+fract(tx)*.99+.005)*.25;
  vec3 printCol=textureGrad(clothMap,p,dFdx(tx)*.25,dFdy(tx)*.25).rgb;
  if(pattern.x>.5){color*=printCol;metal=max(metal,smoothstep(.14,.51,printCol.r-printCol.b)*.72);}
  vec3 L=normalize(sun+vec3(-.1,.46,.0));
  float diffuse=dot(n,L)*.45+.42*n.y+.17*max(dot(n,eye),0.)+.22;
  float key=smoothstep(.17,.26,diffuse)*.36+smoothstep(-.45,.87,diffuse)*.41+smoothstep(.66,.71,diffuse)*.23;
  float edge=1.-abs(dot(n,eye));
  float rim=pow(edge,2.2)*smoothstep(-.35,.38,dot(n,sun));
  vec3 shade=color*vec3(.50,.48,.68)+vec3(.071,.058,.175)*(1.-metal);
  vec3 lit=color*vec3(1.10,1.005,.89)+vec3(.03,.013,.012);
  vec3 c=mix(shade,lit,key);
  c+=vec3(.098,.195,.28)*smoothstep(.58,.95,edge)*smoothstep(-.54,.32,-n.y);
  c+=vec3(1.,.54,.11)*(smoothstep(.30,.48,rim)*.42+rim*.42);
  float spec=dot(normalize(L+eye),n);
  float glint=pow(max(0.,spec),18.)+.54*smoothstep(.95,.98,spec);
  float refl=smoothstep(.74,.85,dot(normalize(vec3(.22,.88,-.19)+eye),n));
  c+=vec3(.94,.82,.49)*(glint*.79+.34*refl)*metal;
  c=mix(c,vec3(.115,.055,.2),.51*smoothstep(.78,.97,edge)*(1.-rim));
  if(length(color)<.29)c=color*1.03;
  gl_FragColor=vec4(c,1.);
 }`,
  );
}
export function stroke(u) {
  return shader(
    u,
    `
 attribute vec4 cloth;
 void main(){
  vec3 p=position+normal*cloth.a;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
    `void main(){gl_FragColor=vec4(.09,.039,.16,1.);}`,
    { side: T.BackSide },
  );
}
// Batch the sculpted pieces by bone, preserving the articulation points.
export function bake(g, surface, outline) {
  g.updateWorldMatrix(true, true);
  let inv = g.matrixWorld.clone().invert(),
    geoms = [],
    shells = [];
  g.traverse((obj) => {
    if (!obj.isMesh || obj.material !== dummy) return;
    let a = obj.geometry;
    if(detail===0) {
      a.computeBoundingBox();
      const size=a.boundingBox.getSize(V());
      if(Math.max(size.x,size.y,size.z)<.042 && a.attributes.cloth.getW(0) <= 0.00001) return;
    }
    if (!a.index) {
      let indices = Array.from({ length: a.attributes.position.count }, (_, i) => i);
      a.setIndex(indices);
    }
    a.applyMatrix4(inv.clone().multiply(obj.matrixWorld));
    geoms.push(a);
    if (a.attributes.cloth.getW(0) > 0.00001) shells.push(a);
  });
  g.clear();
  if (geoms.length) mesh(g, mergeGeometries(geoms), surface);
  if (shells.length) mesh(g, mergeGeometries(shells), outline);
  return g;
}
