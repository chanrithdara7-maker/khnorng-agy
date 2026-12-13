import * as T from 'three';
import { material, stroke, group, bake } from './craft.js';
import { V, pos, heading, travel, PI, rad } from './path.js';
import { hanumanMask } from './mask.js';
import { dancer } from './dancer.js';
export function study(stage, u, type) {
  stage.background = new T.Color(0.071, 0.065, 0.225);
  if (type === 'mask') {
    let surface = material(u),
      outline = stroke(u);
    let head = group(stage);
    hanumanMask(head);
    bake(head, surface, outline);
    return (cam, t) => {
      cam.fov = 29;
      cam.position.copy(V(Math.sin(t), 0.05, Math.cos(t)));
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
    };
  }
  let actor = dancer(stage, u);
  return (cam, t) => {
    actor.update(t);
    if (type === 'live') return;
    let a = PI - heading(travel(t)) + Number(type) * rad;
    cam.fov = 41;
    cam.position.copy(V(Math.sin(a) * 3.1, 0.43, Math.cos(a) * 3.1)).add(pos(t));
    cam.lookAt(pos(t).add(V(0, 0.035, 0)));
    cam.updateProjectionMatrix();
  };
}
