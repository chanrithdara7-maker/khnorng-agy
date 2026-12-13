import * as T from 'three';
import {
  V,
  PI,
  rng,
  sun,
  cos,
  sin,
  abs,
  min,
  max,
  exp,
  mix,
  bell,
  pow,
  clamp,
  ease,
  band,
  noise,
  ridge,
  route,
  heading,
  top,
  height,
  normal,
  trees,
  centerline,
  startRock,
  endRock,
} from './path.js';
import skyURL from '../assets/sky.jpg';
import brushURL from '../assets/brush.jpg';
import mistURL from '../assets/mist.jpg';

export const common = `
uniform float clock;
uniform vec3 sun,player;
uniform vec3 heelL,heelR;
uniform sampler2D brush;
uniform sampler2D shadeMap,shadows;
varying vec3 wp;
float sat(float a){return clamp(a,0.,1.);}
float sq(float x){return x*x;}
vec3 atmosphere(vec3 col,vec3 wp){
  vec3 dv=wp-cameraPosition;
  float dist=length(dv);
  vec3 view=dv/dist;
  float lit=max(0.,dot(view,sun));
  float sunward=pow(lit,6.);
  float haze=smoothstep(14.,210.,dist);
  float aerial=pow(1.-exp(-dist*.00265),.98);
  vec3 smog=mix(vec3(.32,.41,.72),vec3(.93,.55,.59),sunward);
  float warm=pow(lit,24.);
  smog=mix(smog,vec3(1.,.75,.5),warm*.73);
  float sea=1.-smoothstep(-62.,101.,wp.y);
  col=mix(col,vec3(.25,.28,.6),.16*haze);
  col=mix(col,smog,min(.96,aerial*.95+sea*.19*haze));
  col+=vec3(1.,.32,.13)*warm*.24*haze;
  vec3 distant=mix(vec3(.67,.56,.79),vec3(1.,.65,.63),sunward);
  return mix(col,distant,smoothstep(560.,2180.,dist)*.91);
}
float contact(vec3 p){
 vec3 q=player-p;
 vec3 f1=p-heelL,f2=p-heelR;
 float heels=exp(-min(dot(f1,f1),dot(f2,f2))*64.);
 float v=texture2D(shadows,.5-q.xz/6.).a;
 return (1.-.4*exp(-dot(q.xz,q.xz)*1.65-max(0.,q.y-1.04)*.8))*(1.-.75*heels)*(1.-.57*v*smoothstep(4.1,1.1,q.y));
}
`;
export function mesh(parent, geo, mat) {
  let obj = new T.Mesh(geo, mat);
  parent.add(obj);
  return obj;
}
export function shader(uniforms, v, f, opt = {}) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: common + v,
    fragmentShader: common + f,
    ...opt,
  });
}
export function geo(attrs, index) {
  let g = new T.BufferGeometry();
  for (let [k, [array, n]] of Object.entries(attrs))
    g.setAttribute(k, new T.Float32BufferAttribute(array, n));
  if (index) g.setIndex(index);
  return g;
}
export async function worldMaterials() {
  let loader = new T.TextureLoader(),
    [sky, brush, mist] = await Promise.all([skyURL, brushURL, mistURL].map((u) => loader.loadAsync(u)));
  sky.wrapS = brush.wrapS = brush.wrapT = T.RepeatWrapping;
  brush.anisotropy = 4;
  let uniforms = {
    clock: { value: 0 },
    player: { value: V() },
    heelL: { value: V() },
    heelR: { value: V() },
    sun: { value: sun },
    skyMap: { value: sky },
    brush: { value: brush },
    mistMap: { value: mist },
  };
  return uniforms;
}
export function world(scene, u, quality, bake) {
  let sky = mesh(
    scene,
    new T.SphereGeometry(2500, 48, 26),
    shader(
      u,
      `
 void main(){
  wp=position;
  vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
  gl_Position=p.xyww;
 }`,
      `
 uniform sampler2D skyMap;
 void main(){
 vec3 d=normalize(wp);
 vec2 uv=vec2(atan(d.x,-d.z)*.15915494+.5,(asin(d.y)+.19634954)/1.76714587);
 vec3 c=texture2D(skyMap,uv).rgb;
 float l=length(d-sun);
 float disk=1.-smoothstep(.026,.0275,l);
 c+=vec3(1.,.38,.095)*.12*exp(-l*2.6);
 c+=vec3(1.,.64,.3)*.57*exp(-l*14.);
 c+=vec3(.86,.68,.29)*.41*exp(-l*35.);
 c=mix(c,vec3(1.,1.,.955),disk);
 gl_FragColor=vec4(c,1.);
 }`,
      { side: T.BackSide, depthWrite: false },
    ),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 99;
  terrain(scene, u, quality);
  rocks(scene, u, bake, quality);
  fog(scene, u, quality);
}
const landscapeVertex = `
 attribute vec3 field;
 varying vec3 vf,vn;
 void main(){
  wp=position;vf=field;vn=normal;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`;
const landscapeFrag = `
 varying vec3 vf,vn;
 void main(){
 vec2 p=wp.xz;
 vec3 n=normalize(vn);
 vec3 view=normalize(cameraPosition-wp);
 float distanceCam=distance(wp,cameraPosition);
 vec3 a=texture2D(brush,p/122.).rgb-.5;
 vec3 b=texture2D(brush,p/21.+a.rr*.009).rgb-.5;
 vec3 c=texture2D(brush,p/6.4).rgb-.5;
 float track=1.-smoothstep(.28,.56,abs(vf.x+.29*b.g+.26*c.r+.1*c.b));
 track*=smoothstep(-220.,-100.,-wp.z)*smoothstep(1150.,972.,-wp.z);
 float woods=clamp(vf.y+1.46*a.g+.6*b.r,0.,1.);
 float slope=smoothstep(.79,.45,n.y);
 float variation=a.r+b.r*.52+a.g*.47;
 float shade=clamp(dot(n,sun)*1.3+variation*.2+.63*vf.z+.035,.0,1.);
 shade=shade*.71+.29*floor(shade*4.+.25)*.25;
 vec3 dark=mix(vec3(.053,.115,.245),vec3(.066,.31,.34),.58+.88*variation);
 vec3 light=mix(vec3(.37,.64,.26),vec3(.992,.79,.32),sat(.43+1.5*variation+.42*b.g));
 vec3 grass=mix(dark,light,shade);
 grass+=vec3(.12,.1,.026)*(a.g+1.5*b.g+1.36*b.b+1.79*c.b+c.g);
 vec3 forest=mix(vec3(.033,.065,.18),vec3(.095,.365,.31),shade+.27*a.g);
 forest+=vec3(.51,.54,.35)*(b.g*.19+a.g*.23+b.b*.27+c.b*.23);
 float glade=smoothstep(.14,.35,b.g+a.g*.46+.81*b.b+.65*c.r);
 forest+=vec3(.33,.27,.073)*glade*shade;
 vec3 rock=mix(vec3(.115,.096,.2),vec3(.54,.43,.46),shade);
 rock+=vec3(.43,.39,.42)*(a.g+b.g+c.r*.7+c.b*.57);
 vec3 col=mix(mix(grass,rock,slope),forest,woods*.97);
 vec3 trail=mix(vec3(.35,.235,.27),vec3(.99,.69,.4),shade)+vec3(.5)*(b.g+c.r+c.b*.6);
 col=mix(col,trail,track*.86);
 float coverage=texture2D(shadeMap,vec2((wp.x+256.)/512.,(-wp.z+96.)/1024.)).r;
 col*=mix(vec3(.29,.37,.63),vec3(1.),coverage)*contact(wp);
 gl_FragColor=vec4(atmosphere(col,wp),1.);
 }`;
function terrain(scene, u, quality) {
  let mat = shader(u, landscapeVertex, landscapeFrag);
  let xs = [0],
    ss = [];
  const res = quality < -1 ? 4.8 : quality < 0 ? 2.26 : quality === 0 ? 1.5 : 1;
  for (let k = -1; k <= 1; k += 2) {
    for (let i = 0; i < 2860;) {
      i +=
        i < 28
          ? 0.8 * res
          : i < 89
            ? 2 * res
            : i < 238
              ? 5 * res
              : i < 460
                ? 8 * res
                : i < 940
                  ? 14 * res
                  : 26 * res;
      xs.push(k * i);
    }
  }
  xs.sort((a, b) => a - b);
  for (let s = -2200; s < 3170;) {
    ss.push(s);
    let d = max(s - 860, -30 - s);
    s += d < 0 ? 1 * res : d < 145 ? 4 * res : d < 400 ? 7 * res : d < 1000 ? 15 * res : 31 * res;
  }
  let cols = xs.length,
    rows = ss.length;
  let positions = new Float32Array(3 * rows * cols),
    fields = new Float32Array(positions.length);
  for (let j = 0; j < ss.length; j++) {
    let s = ss[j],
      r = route(s),
      l = centerline(s),
      scale = cos(heading(s));
    let shift = 1 - ease(54, 300, max(s - 880, -s - 80));
    for (let i = 0; i < xs.length; i++) {
      let k = 3 * (j * cols + i);
      let x = xs[i] + r * (1 - ease(70, 410, abs(xs[i]))) * shift;
      let y = height(x, s);
      positions[k] = x;
      positions[k + 1] = y;
      positions[k + 2] = -s;
      fields[k] = (x - l) * scale * max(1, abs(x - l) * 0.012);
      fields[k + 1] = trees(x, s) + 0.3 * ease(28, 112, abs(xs[i]));
      fields[k + 2] = clamp(
        0.65 + noise(x * 0.009 + 19, s * 0.009) * 0.62 + noise(0.023 * x, 0.023 * s) * 0.16,
      );
    }
  }
  // Normals shared across tile boundaries.
  let norms = new Float32Array(positions.length);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let k = 3 * (j * cols + i),
        left = k - (i ? 3 : 0),
        right = k + (i < cols - 1 ? 3 : 0),
        a = k - (j ? 3 * cols : 0),
        b = k + (j < rows - 1 ? 3 * cols : 0);
      let dx = positions[right] - positions[left],
        dy = positions[right + 1] - positions[left + 1];
      let nx = dy * (positions[b + 2] - positions[a + 2]);
      let ny = -dx * (positions[b + 2] - positions[a + 2]);
      let nz = dx * (positions[b + 1] - positions[a + 1]) - dy * (positions[b] - positions[a]);
      let inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      norms[k] = nx * inv;
      norms[k + 1] = ny * inv;
      norms[k + 2] = nz * inv;
    }
  for (let j = 0; j < rows - 1; j += 48)
    for (let i = 0; i < cols - 1; i += 48) {
      let h = min(49, rows - j),
        w = min(49, cols - i);
      let pick = (src) => {
        let ret = new Float32Array(h * w * 3);
        for (let y = 0; y < h; y++) {
          let k = 3 * ((y + j) * cols + i);
          ret.set(src.subarray(k, k + w * 3), y * w * 3);
        }
        return [ret, 3];
      };
      let idx = [];
      for (let y = 0; y < h - 1; y++)
        for (let x = 0; x < w - 1; x++) {
          let a = x + y * w;
          idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
        }
      let tile = mesh(
        scene,
        geo({ position: pick(positions), field: pick(fields), normal: pick(norms) }, idx),
        mat,
      );
      tile.renderOrder = 0;
    }
}
function rocks(scene, u, bake, quality) {
  let rand = rng(204),
    p = [],
    n = [],
    c = [];
  let mat = shader(
    u,
    `
 attribute vec3 color;
 varying vec3 vc,vn;
 void main(){wp=position;vc=color;vn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}
 `,
    `
 varying vec3 vc,vn;
 void main(){
 vec3 b=texture2D(brush,wp.xz*.28+wp.y*.31).rgb-.5;
 vec3 grain=texture2D(brush,wp.xz*.78+wp.y*.71).rgb-.5;
 vec3 a=texture2D(brush,wp.xz*.065+wp.y*.16).rgb-.5;
 float key=clamp(.44+dot(vn,sun)*.78+.24*a.g,0.,1.);
 float moss=smoothstep(.79,1.12,vn.y+.72*a.r+.35*b.g);
 vec3 dark=mix(vec3(.056,.063,.161),vec3(.055,.206,.21),moss);
 vec3 light=mix(vec3(.62,.45,.41),vec3(.93,.69,.31),moss);
 vec3 col=mix(dark,light,key)+vc*.07;
 col+=vec3(.32,.34,.39)*(a.g+b.r*.37+b.g*.68+b.b*.43);
 col+=vec3(.114,.093,.08)*grain.b;
 float veins=abs(sin((wp.x*.77+wp.z*.81+wp.y*2.+.33*a.g+.14*b.r)*11.));
 col-=.067*(1.-smoothstep(.015,.123,veins));
 col*=contact(wp);
 gl_FragColor=vec4(atmosphere(col,wp),1.);
 }`,
    { side: T.DoubleSide },
  );
  function rock(x, y, z, rx, ry, rz, count = 7) {
    bake(x - rx * 0.19, -z - 0.43 * rz, rx * 1.62, rz * 1.6, 0.84);
    let levels = [
        [0.63, 0],
        [0.94, -0.22],
        [1, -0.54],
        [0.86, -1.8],
      ],
      last = [];
    function tri(a, b, d) {
      let normal = b.clone().sub(a).cross(d.clone().sub(a)).normalize(),
        v = rand() - 0.4;
      for (let t of [a, b, d]) {
        p.push(...t);
        n.push(...normal);
        c.push(v, v, v);
      }
    }
    let off = rand() * PI;
    let shape = Array.from({ length: count }, (_, i) => [
      (i / count) * PI * 2 + off + (rand() - 0.5) * 0.22,
      0.83 + rand() * 0.34,
    ]);
    for (let j = 0; j < 4; j++) {
      let curr = [],
        [r, f] = levels[j];
      for (let [a, b] of shape) {
        let t = r * b * (1 + rand() * 0.19);
        curr.push(V(x + rx * t * cos(a), y + ry * f * (0.73 + rand() * 0.47), z + rz * t * sin(a)));
      }
      curr.forEach((pt, i) => {
        let k = (i + 1) % count;
        if (j === 0) tri(V(x, y, z), curr[k], pt);
        else {
          tri(last[i], last[k], pt);
          tri(pt, last[k], curr[k]);
        }
      });
      last = curr;
    }
  }
  for (let i of [0, 836]) {
    let x = route(i),
      y = i === 0 ? startRock : endRock;
    rock(x, y, -i, 1.91, 1.81, 1.66, 11);
    for (let j = 0; j < 16; j++) {
      let a = rand() * PI * 2,
        r = 1.7 + rand() * 2.8,
        d = rand() * 0.6 + 0.22;
      let xx = x + r * cos(a),
        s = i + r * sin(a);
      rock(xx, height(xx, s) + d * 0.6, -s, d * 1.34, d * 1.21, d);
    }
  }
  for (let j = 0; j < (quality < -1 ? 70 : quality < 0 ? 370 : 900); j++) {
    let s = rand() * 1010 - 68,
      d = (rand() < 0.5 ? -1 : 1) * (4 + rand() ** 2 * 120);
    let x = route(s) + d,
      sc = 0.17 + pow(rand(), 3) * min(abs(d) * 0.29, 6.8);
    rock(x, height(x, s) + sc * 0.51, -s, sc * 1.36, sc * 1.59, sc);
  }
  mesh(scene, geo({ position: [p, 3], normal: [n, 3], color: [c, 3] }), mat);
}
function fog(scene, u, quality) {
  let rand = rng(541),
    g = new T.PlaneGeometry(1, 1);
  let mat = shader(
    u,
    `
 varying vec2 coord;
 varying float opacity;
 void main(){
  coord=uv;
  vec3 center=modelMatrix[3].xyz;
  center.x+=sin(center.z*.014+clock*.083)*5.;
  float w=length(modelMatrix[0].xyz),h=length(modelMatrix[1].xyz);
  vec3 right=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 toCam=normalize(cameraPosition-center);
  wp=center+right*position.x*w+normalize(mix(vec3(0.,1.,0.),up,.7))*position.y*h*(1.+abs(toCam.y)*2.88);
  opacity=clamp(length(cameraPosition-center)/w*2.4,0.,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`,
    `
 varying vec2 coord;
 varying float opacity;
 uniform sampler2D mistMap;
 void main(){
 vec3 look=normalize(wp-cameraPosition);
 float S=pow(max(dot(look,sun),0.),4.);
 float b=texture2D(mistMap,coord).r;
 vec3 deep=mix(vec3(.49,.54,.82),vec3(.91,.56,.69),S);
 vec3 light=mix(vec3(.9,.83,.99),vec3(1.,.88,.63),S);
 vec3 col=mix(deep,light,smoothstep(.11,.85,coord.y)*.96);
 gl_FragColor=vec4(col,b*.54*opacity);
 }`,
    { depthWrite: false, transparent: true, side: T.DoubleSide, forceSinglePass: true },
  );
  for (let i = 0; i < (quality < -1 ? 37 : quality < 0 ? 165 : 390); i++) {
    let s = rand() * 2250 - 575;
    let x = (rand() < 0.5 ? -1 : 1) * (125 + pow(rand(), 1.45) * 755) + route(s);
    let y = 22 + noise(x * 0.001, s * 0.003) * 46 + rand() * 20;
    let m = mesh(scene, g, mat);
    m.position.set(x, y, -s);
    let w = 130 + rand() * 330;
    m.scale.set(w, w * (0.08 + rand() * 0.2), 1);
  }
  for (let i = 0; i < (quality < -1 ? 14 : quality < 0 ? 32 : 55); i++) {
    let s = rand() * 880;
    let x = route(s) + (rand() < 0.5 ? -1 : 1) * (24 + rand() * 87);
    let h = height(x, s);
    let m = mesh(scene, g, mat);
    m.position.set(x, h + rand() * 17 + 4, -s);
    m.scale.set(43 + rand() * 172, 4 + rand() * 13, 1);
  }
}
