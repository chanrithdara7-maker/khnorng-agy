import * as T from 'three';
import { mesh, shader, geo } from './world.js';
import {
  V,
  PI,
  sin,
  cos,
  rad,
  rng,
  min,
  max,
  abs,
  clamp,
  mix,
  band,
  travel,
  ease,
  pos,
  route,
  heading,
  startRock,
  endRock,
} from './path.js';
// Slivers of reflected light and streaks shed at takeoff and touchdown.
export function wind(stage, u) {
  let rand = rng(7401);
  const vert = `
  attribute vec4 seed;
  varying vec2 coord;
  varying vec4 tint;
  void main(){
    vec3 origin=position;
    float t=clock-seed.w;
    float age=t/(.53+.66*seed.z);
    float dist=length(cameraPosition-position);
    float w=seed.z;
    float len=(.02+.14*w);
    vec3 delta=vec3(seed.x,2.8*w+.53,seed.y);
    wp=origin+delta*t;
    wp.y-=2.5*t*t;
    vec3 v=delta-vec3(0.,5.*t,0.);
    vec3 perp=normalize(cross(v,normalize(wp-cameraPosition)));
    wp+=(uv.x-.5)*perp*(.014+w*.023)+(uv.y-.58)*v*len*.43;
    tint=vec4(1.,.4+.45*w,.085+.36*w,step(.0,age)*(1.-smoothstep(.37,1.,age)));
    coord=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`;
  const frag = `
  varying vec2 coord;
  varying vec4 tint;
  void main(){
    vec2 p=abs(2.*coord-1.);
    float mask=1.-smoothstep(.18,1.,p.x+p.y*.74);
    gl_FragColor=vec4(tint.rgb,tint.a*mask);
  }`;
  let mat = shader(u, vert, frag, {
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    forceSinglePass: true,
  });
  let p = [],
    spec = [],
    uv = [],
    idx = [];
  function quad(x, y, z, a, b, c, d) {
    let n = p.length / 3;
    for (let i = 0; i < 4; i++) {
      p.push(x, y, z);
      spec.push(a, b, c, d);
      uv.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  for (let [s, h, t] of [
    [0, startRock, 1.563],
    [836, endRock, 28.27],
  ])
    for (let i = 0; i < 153; i++) {
      let a = 2 * PI * rand(),
        r = 0.04 + rand() * 0.46,
        v = 0.94 + rand() * 4.9;
      quad(
        route(s) + cos(a) * r,
        h + 0.019,
        -s + sin(a) * r,
        v * cos(a),
        v * sin(a),
        rand(),
        t + rand() * 0.127,
      );
    }
  let burst = mesh(stage, geo({ position: [p, 3], seed: [spec, 4], uv: [uv, 2] }, idx), mat);
  burst.renderOrder = 6;
  // Distant swifts, in two loose groups crossing the camera path.
  let birdP = [],
    birdId = [],
    birdIx = [];
  for (let [s, y, count, offset, side] of [
    [350, 123, 11, 11.52, 1],
    [770, 149, 16, 24.33, -1],
    [161, 88, 13, 3.85, 1],
  ]) {
    for (let i = 0; i < count; i++) {
      let x = route(s) + (rand() - 0.5) * 23,
        dy = rand() * 7.6,
        dz = (rand() - 0.5) * 25;
      let n = birdP.length / 3;
      let r = 0.53 + rand() * 0.85;
      let j = rand() * 6.28;
      for (let [ax, az] of [
        [0, 0.29],
        [0.34, 0.16],
        [0.79, -0.21],
        [0.36, -0.024],
        [0, -0.09],
        [-0.34, 0.16],
        [-0.79, -0.21],
        [-0.36, -0.024],
        [0.14, -0.34],
        [-0.14, -0.34],
      ]) {
        birdP.push(x, y + dy, -s + dz);
        birdId.push(ax * r, az * r, j, side * offset);
      }
      for (let k of [0, 1, 3, 0, 3, 4, 1, 2, 3, 0, 5, 7, 0, 7, 4, 5, 6, 7, 0, 8, 4, 0, 4, 9])
        birdIx.push(n + k);
    }
  }
  let birds = mesh(
    stage,
    geo({ position: [birdP, 3], f: [birdId, 4] }, birdIx),
    shader(
      u,
      `
  attribute vec4 f;
  varying float opacity;
  void main(){
   float t=clock-abs(f.w);
   float s=sign(f.w);
   float phase=clock*9.7+f.z;
   float glide=smoothstep(.43,.61,sin(f.z+clock*2.2));
   float flap=mix(.14,cos(phase)*.78,glide);
   wp=position+vec3(s*(t*12.+f.y*.92+f.x*.46),.6*sin(t*3.+f.z)+t*1.7+abs(f.x)*flap,-.71*f.x+f.y*.38-t*7.);
   float d=distance(wp,cameraPosition);
   opacity=smoothstep(2.,.88,abs(t))*smoothstep(5.,21.,d)*smoothstep(240.,95.,d);
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,
      `
   varying float opacity;
   void main(){gl_FragColor=vec4(.12,.076,.208,opacity*.91);}
  `,
      { side: T.DoubleSide, transparent: true, forceSinglePass: true, depthWrite: false },
    ),
  );
  birds.frustumCulled = false;
  // Fine, camera-facing speed strokes, with different lifetimes and radius.
  p = [];
  uv = [];
  idx = [];
  spec = [];
  for (let i = 0; i < 155; i++) quad(0, 0, 0, rand() * 2 * PI, rand(), rand(), rand());
  let lines = mesh(
    stage,
    geo({ position: [p, 3], seed: [spec, 4], uv: [uv, 2] }, idx),
    shader(
      u,
      `
  attribute vec4 seed;
  uniform float rush;
  varying vec2 coord;
  varying vec4 tint;
  void main(){
   float t=fract(clock*(1.82+seed.z*1.6)+seed.w);
   float a=seed.x+cos(seed.z*6.+clock*.98)*.09;
   float rad=.36+seed.y*.49+t*.79;
   vec2 dir=vec2(cos(a),sin(a));
   vec2 norm=vec2(dir.y,-dir.x);
   vec2 p=dir*(rad+(uv.y-.5)*(.28+.35*seed.z))+norm*(uv.x-.5)*(.0018+.0025*seed.y);
   p*=vec2(.997,1.24);
   coord=uv;
   tint=vec4(1.,.69+seed.w*.31,.58+seed.w*.42,rush*sin(3.14159*t)*(.17+.33*seed.y));
   gl_Position=vec4(p,.0,1.);
  }`,
      frag,
      {
        transparent: true,
        side: T.DoubleSide,
        forceSinglePass: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      },
    ),
  );
  u.rush = { value: 0 };
  lines.renderOrder = 8;
  lines.frustumCulled = false;
  return (t, extraRush=0) => {
    burst.visible = (t > 1.56 && t < 2.81) || (t > 28.26 && t < 29.59);
    birds.visible = (t > 1.8 && t < 5.9) || (t > 9.5 && t < 13.54) || (t > 22.32 && t < 26.38);
    u.rush.value =
      band(1.56, 1.72, 1.96, 2.39, t) * 0.9 +
      band(3.48, 4.93, 7.01, 8.72, t) * 0.81 +
      band(9.01, 9.98, 10.4, 11.42, t) * 0.47 +
      band(16.4, 17.63, 19.86, 21.8, t) * 0.65 +
      band(23.83, 24.16, 24.61, 25.03, t) * 0.51 +
      band(26.72, 27.42, 27.8, 28.27, t) * 0.44;
    u.rush.value+=extraRush;
    lines.visible = u.rush.value > 0.015;
  };
}
