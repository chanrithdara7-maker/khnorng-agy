import * as T from 'three';
import { V, sun, band, clamp, curve, pos, sin, cos, ease } from './path.js';
import { setCamera } from './camera.js';
const passV = `
 varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const passF = `
 varying vec2 coord;
 uniform sampler2D baseMap,heroMap,depthMap;
 uniform float clock,speed,action,flare;
 uniform vec2 size,light;
 uniform mat4 reproject;
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float lum(vec3 c){return dot(c,vec3(.26,.62,.12));}
 float sat(float x){return clamp(x,0.,1.);}
 vec3 screenPrint(vec3 c,float v){
   vec2 p=coord*size/3.7;
   float tone=smoothstep(.13,.43,v)*(1.-smoothstep(.45,.77,v));
   vec2 q=mat2(.866,.5,-.5,.866)*p;
   float d=dot(fract(q)-.5,fract(q)-.5);
   float shade=(.5-smoothstep(.018,.175,d))*.045*tone;
   return c+vec3(-.88,-1.,-.27)*shade;
 }
 void main(){
   vec2 uv=coord;
   vec2 px=1./size;
   vec2 edge=(uv-.5)*2.;
   float radial=dot(edge,edge)*.62;
   float z=texture2D(depthMap,uv).r;
   vec4 old=reproject*vec4(2.*uv-1.,z*2.-1.,1.);
   vec2 vel=uv-(old.xy/old.w*.5+.5);
   float l=length(vel);
   vel*=min(1.,.056/max(.0001,l));
   float grain=hash(gl_FragCoord.xy+fract(clock*.731)*23.);
   vec3 bg=vec3(0.);
   float zoom=.004*speed;
   vec2 path=vel+zoom*edge*radial;
   for(int i=0;i<11;i++){
    float stepTime=(float(i)+.18+.64*grain)/11.-.5;
    bg+=texture2D(baseMap,uv+path*stepTime).rgb;
   }
   bg*=1./11.;
   vec2 fringing=edge*radial*(.52+1.82*speed)*px;
   bg.r=mix(bg.r,texture2D(baseMap,uv+fringing).r,.36);
   bg.b=mix(bg.b,texture2D(baseMap,uv-fringing).b,.32);
   // Bright skies bleed into the edges of the ridges.
   vec2 sunUv=(uv-light)*vec2(size.x/max(1.,size.y),1.);
   float d=length(sunUv);
   vec3 cloudlight=vec3(1.,.451,.122)*exp(-3.5*d);
   float vis=step(.99993,texture2D(depthMap,clamp(light,0.,1.)).r);
   float shine=flare*(.55+.45*vis);
   vec3 sunGlow=(cloudlight*.335+vec3(.16,.079,.073)*exp(-1.7*d))*shine;
   sunGlow+=shine*vec3(.28,.16,.079)*exp(-abs(sunUv.y)*190.-abs(sunUv.x)*6.2);
   vec2 axis=(light-.5)*vec2(size.x/max(1.,size.y),1.);
   float ghost=length(sunUv+axis*1.38);
   sunGlow+=vec3(.09,.072,.116)*shine*(exp(-ghost*15.)+.42*exp(-abs(ghost-.089)*116.));
   vec4 fg=texture2D(heroMap,uv);
   // Coverage is resolved by MSAA over transparent black.
   vec3 c=bg*(1.-fg.a)+fg.rgb;
   c+=sunGlow*(1.-.64*fg.a);
   float v=lum(c);
   c=mix(vec3(v),c,1.10);
   c=(c-.44)*1.065+.43;
   c+=vec3(.012,.017,.063)*(1.-smoothstep(.035,.46,v));
   c+=vec3(.035,.017,-.018)*smoothstep(.53,.92,v);
   c=screenPrint(c,v);
   c+=vec3(1.,.66,.24)*(.42*action)*(1.-.75*fg.a);
   c*=1.-radial*.154;
   c+=vec3(.043,.019,.08)*radial;
   c+=.024*(grain-.5);
   gl_FragColor=vec4(c,1.);
 }`;
export function lens(renderer, w, h, q) {
  const depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
  const world = new T.WebGLRenderTarget(w, h, { depthTexture, samples: q >= 2 ? 4 : 0 });
  const hero = new T.WebGLRenderTarget(w, h, { samples: q < 0 ? 2 : 4 });
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const stage = new T.Scene(),
    past = new T.PerspectiveCamera(50, w / Math.max(1, h), 0.06, 4000);
  const u = {
    baseMap: { value: world.texture },
    heroMap: { value: hero.texture },
    depthMap: { value: depthTexture },
    size: { value: new T.Vector2(w, h) },
    clock: { value: 0 },
    light: { value: new T.Vector2() },
    speed: { value: 0 },
    action: { value: 0 },
    flare: { value: 0 },
    reproject: { value: new T.Matrix4() },
  };
  const material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: passV,
    fragmentShader: passF,
    depthTest: false,
    depthWrite: false,
  });
  const quadGeo = new T.PlaneGeometry(2, 2);
  stage.add(new T.Mesh(quadGeo, material));
  renderer.setClearColor(0, 0);
  renderer.info.autoReset = false;
  const inv = new T.Matrix4();
  const prevVP = new T.Matrix4();
  let hasPrev = false;
  function render(t, scene, actors, camera, manual = false, game = null) {
    renderer.info.reset();
    renderer.setRenderTarget(world);
    renderer.render(scene, camera);
    renderer.setRenderTarget(hero);
    renderer.render(actors, camera);
    let speed = game ? game.speed : pos(t + 0.024).distanceTo(pos(t - 0.024)) / 0.048;
    let a = clamp((speed - 9) / 48);
    inv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    if (manual || game?.resetBlur) {
      u.reproject.value.identity();
      hasPrev = false;
    } else if (game) {
      if (hasPrev) u.reproject.value.copy(prevVP).multiply(inv);
      else u.reproject.value.identity();
      prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      hasPrev = true;
    } else {
      setCamera(past, t - (0.0065 + 0.0065 * a));
      u.reproject.value.multiplyMatrices(past.projectionMatrix, past.matrixWorldInverse).multiply(inv);
      hasPrev = false;
    }
    let point = sun.clone().multiplyScalar(100).add(camera.position).project(camera);
    u.light.value.set(0.5 + 0.5 * point.x, 0.5 + 0.5 * point.y);
    u.clock.value = t;
    u.flare.value = point.z > 1 ? 0 : ease(1.37, 0.8, Math.max(Math.abs(point.x), Math.abs(point.y)));
    u.speed.value = manual ? 0 : game ? a * 0.58 + game.boost * 0.42 : a;
    u.action.value = game
      ? clamp(game.flash * 0.42 + game.boost * 0.14, 0, 0.62)
      : band(1.525, 1.623, 1.654, 1.81, t) * 0.42 +
        band(28.21, 28.31, 28.337, 28.59, t) * 0.39 +
        band(24.14, 24.72, 24.89, 25.87, t) * 0.15;
    renderer.setRenderTarget(null);
    renderer.render(stage, cam);
  }
  render.resize = (nw, nh) => {
    const rw = Math.max(1, Math.round(nw));
    const rh = Math.max(1, Math.round(nh));
    world.setSize(rw, rh);
    hero.setSize(rw, rh);
    u.size.value.set(rw, rh);
    past.aspect = rw / rh;
    past.updateProjectionMatrix();
    hasPrev = false;
  };
  render.dispose = () => {
    world.dispose();
    hero.dispose();
    depthTexture.dispose();
    material.dispose();
    quadGeo.dispose();
  };
  return render;
}
