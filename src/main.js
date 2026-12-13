import { player } from './player.js';
import { wind } from './wind.js';
import { lens } from './lens.js';
import { shadow } from './contact.js';
import { shadeField, grove } from './grove.js';
import { dancer } from './dancer.js';
import { study } from './study.js';
import * as T from 'three';
import { worldMaterials, world } from './world.js';
import { V, pos, height as ground, clamp } from './path.js';
import { setCamera } from './camera.js';
async function load() {
  const cfg = new URLSearchParams(location.search);
  const width = +(cfg.get('w') || (innerWidth < 900 ? 960 : 1536)),
    height = (width * 9) / 16,
    quality = +(cfg.get('q') ?? 1);
  const canvas = document.querySelector('canvas');
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: cfg.has('study'),
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height, false);
  const cam = new T.PerspectiveCamera(60, width / height, 0.06, 4000),
    stage = new T.Scene();
  const u = await worldMaterials();
  let focus, grass, gust;
  if (cfg.has('study')) focus = study(stage, u, cfg.get('study'));
  else {
    let bake = shadeField(u);
    world(stage, u, quality, bake);
    grass = await grove(stage, u, bake, quality);
    gust = wind(stage, u);
  }
  const cast = new T.Scene();
  let actor = focus ? null : dancer(cast, u),
    shade = shadow(u);
  const render = lens(renderer, width, height, quality);
  function frame(t, orbit, still = false) {
    u.clock.value = t;
    u.player.value.copy(pos(t));
    setCamera(cam, t);
    if (orbit?.manual) {
      const aim = pos(t);
      aim.y += 0.076;
      const rel = cam.position.clone().sub(aim);
      const a = Math.atan2(rel.x, rel.z) + orbit.yaw;
      const e = clamp(Math.asin(rel.y / rel.length()) + orbit.tilt, -1.39, 1.46);
      const d = rel.length() * orbit.zoom;
      cam.position
        .copy(aim)
        .addScaledVector(V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), d);
      let floor = Math.max(ground(cam.position.x, -cam.position.z) + 0.51, ground(aim.x, -aim.z) + 0.11);
      if (t < 1.8 || t > 28.1) floor = Math.max(floor, ground(aim.x, -aim.z) + 1.09);
      cam.position.y = Math.max(floor, cam.position.y);
      cam.up.set(0, 1, 0);
      cam.lookAt(aim);
      cam.updateMatrixWorld(true);
    }
    if (focus) focus(cam, t);
    else {
      actor.update(t);
      shade(actor, t);
      grass(cam);
      gust(t);
    }
    if (focus) renderer.render(stage, cam);
    else render(t, stage, cast, cam, still || !!orbit?.manual);
  }
  window.draw = frame;
  window.stats = () => ({ ...renderer.info.render });
  window.ready = true;
  return frame;
}
const params = new URLSearchParams(location.search);
if (params.has('offline') || params.has('study')) {
  document.getElementById('titleCard').hidden = true;
  document.getElementById('view').hidden = false;
  load().catch((e) => console.error(e.stack));
} else player(load, window.filmURL);
