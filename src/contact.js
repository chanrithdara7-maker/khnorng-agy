import * as T from 'three';
import { V, sun, pos, travel, height, route, startRock, endRock, ease, max, mix, clamp } from './path.js';
const startX = route(0);
const endX = route(836);
export function shadow(u, size=320) {
  const scale = size / 6;
  let canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  let ctx = canvas.getContext('2d');
  let tex = new T.CanvasTexture(canvas);
  tex.flipY = false;
  u.shadows = { value: tex };
  let painted = true;
  return (actor, t, free = false) => {
    const { base, head, bones } = actor;
    u.heelL.value.set(0, -0.063, 0.06).applyMatrix4(bones[0].foot.matrixWorld);
    u.heelR.value.set(0, -0.063, 0.06).applyMatrix4(bones[1].foot.matrixWorld);
    let root = base.position;
    let bottom;
    if (!free && travel(t) < 1.2) {
      bottom = startRock;
    } else if (!free && travel(t) > 834) {
      bottom = endRock;
    } else {
      const s = -root.z;
      bottom = height(root.x, s);
      const dStart = Math.hypot(root.x - startX, s);
      if (dStart < 4.5) bottom = max(bottom, mix(bottom, startRock, 1 - ease(1.8, 4.5, dStart)));
      const dEnd = Math.hypot(root.x - endX, s - 836);
      if (dEnd < 4.5) bottom = max(bottom, mix(bottom, endRock, 1 - ease(1.8, 4.5, dEnd)));
    }
    let alpha = ease(5.5, 1.2, root.y - bottom);
    if(!painted && alpha<=.002)return;
    ctx.clearRect(0, 0, size, size);
    painted=alpha>.002;
    if (alpha > 0.002) {
      function projection(obj, v = V()) {
        let p = v.applyMatrix4(obj.matrixWorld);
        p.addScaledVector(sun, (bottom - p.y) * 1.32);
        return [size / 2 + scale * (p.x - root.x), size / 2 + scale * (p.z - root.z)];
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff';
      function link(a, b, r) {
        ctx.lineWidth = r * 2 * scale;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.stroke();
      }
      let origin = projection(base),
        neck = projection(head, V(0, -0.19, 0));
      link(origin, neck, 0.175);
      link(projection(head), projection(head, V(0, 0.033, 0.077)), 0.177);
      for (let { upper, elbow, hand, thigh, shin, foot } of bones) {
        link(neck, projection(upper), 0.091);
        link(projection(upper), projection(elbow), 0.079);
        link(projection(elbow), projection(hand, V(0, -0.097, 0)), 0.06);
        link(projection(thigh), projection(shin), 0.116);
        link(projection(shin), projection(foot), 0.063);
        link(projection(foot), projection(foot, V(0, -0.049, 0.165)), 0.056);
      }
    }
    tex.needsUpdate = true;
  };
}
