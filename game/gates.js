/* Painterly Khmer Golden Sky Gates, guiding wind-silk chevrons, and Free Flight
   Mountain Spirit Rings built to match the cel-shaded aesthetic of Khnorng Phsar. */
import * as T from 'three';
import { V, PI, sin, cos, ease, clamp, height, route } from '../src/path.js';

function createGateShaders(u) {
  const ringMat = (isNext) =>
    new T.ShaderMaterial({
      uniforms: {
        clock: u.clock,
        sun: u.sun,
        tone: { value: new T.Color(isNext ? 0xffdf78 : 0xe9ae48) },
        glow: { value: isNext ? 1.0 : 0.35 },
        fade: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vNorm;
        varying vec3 vWorld;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 sun;
        uniform vec3 tone;
        uniform float glow, fade;
        varying vec3 vNorm;
        varying vec3 vWorld;
        void main(){
          vec3 N = normalize(vNorm);
          vec3 Vd = normalize(cameraPosition - vWorld);
          float l = dot(N, sun) * 0.5 + 0.5;
          float cel = mix(0.62, 1.15, smoothstep(0.32, 0.62, l));
          float rim = pow(1.0 - max(0.0, dot(N, Vd)), 2.2);
          vec3 col = tone * cel + vec3(1.0, 0.92, 0.64) * (rim * (0.55 + 0.55 * glow) + glow * 0.24);
          gl_FragColor = vec4(col, fade);
        }`,
      transparent: true,
      side: T.DoubleSide,
    });

  const outlineMat = new T.MeshBasicMaterial({
    color: 0x1b0e2d,
    side: T.BackSide,
    transparent: true,
    opacity: 0.92,
  });

  const portalMat = () =>
    new T.ShaderMaterial({
      uniforms: {
        clock: u.clock,
        tint: { value: new T.Color(0xffd46e) },
        alpha: { value: 0.22 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main(){
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float clock, alpha;
        uniform vec3 tint;
        varying vec2 vUv;
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if(r > 1.0) discard;
          float a = atan(p.y, p.x);
          float edge = smoothstep(0.56, 0.98, r);
          float lotus = 0.5 + 0.5 * sin(a * 8.0 - clock * 2.6);
          float shimmer = (edge * (0.55 + 0.45 * lotus) + (1.0 - r) * 0.14) * alpha;
          gl_FragColor = vec4(tint, clamp(shimmer, 0.0, 0.72));
        }`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    });

  return { ringMat, outlineMat, portalMat };
}

function buildRingObject(radius, shaders) {
  const root = new T.Group();
  const mat = shaders.ringMat(false);
  const pMat = shaders.portalMat();

  // Main golden lotus gate ring
  const torusGeo = new T.TorusGeometry(radius, 0.14, 10, 36);
  const ring = new T.Mesh(torusGeo, mat);
  root.add(ring);

  // Painterly dark indigo ink silhouette outline
  const outGeo = new T.TorusGeometry(radius, 0.185, 8, 36);
  const outline = new T.Mesh(outGeo, shaders.outlineMat.clone());
  root.add(outline);

  // Ornate Angkor diamond crown finials rotating around the outer rim
  const crown = new T.Group();
  const finialGeo = new T.OctahedronGeometry(0.24, 0);
  finialGeo.scale(0.65, 1.45, 0.55);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const f = new T.Mesh(finialGeo, mat);
    f.position.set(cos(a) * (radius + 0.28), sin(a) * (radius + 0.28), 0);
    f.rotation.z = a - PI / 2;
    crown.add(f);
  }
  root.add(crown);

  // Luminous translucent inner lotus membrane
  const portal = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 2), pMat);
  root.add(portal);

  // Expanding golden shockwave ring on pass
  const burstMat = new T.MeshBasicMaterial({
    color: 0xffe68a,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const burst = new T.Mesh(new T.RingGeometry(radius * 0.88, radius * 1.08, 36), burstMat);
  burst.visible = false;
  root.add(burst);

  return { root, crown, portal, burst, mat, pMat, burstMat, outMat: outline.material };
}

export function createGateField(stage, u, gates) {
  const shaders = createGateShaders(u);
  const container = new T.Group();
  stage.add(container);

  const items = gates.map((g) => {
    const obj = buildRingObject(g.radius, shaders);
    obj.root.position.copy(g.center);
    // Align ring's +Z axis with gate flight direction
    const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), g.dir.clone().normalize());
    obj.root.quaternion.copy(q);
    container.add(obj.root);
    return { gate: g, ...obj };
  });

  // Floating golden wind-silk chevron markers guiding the eye to the next 2 gates
  const guideGroup = new T.Group();
  stage.add(guideGroup);
  const guideMat = new T.MeshBasicMaterial({
    color: 0xffe28a,
    transparent: true,
    opacity: 0.72,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const dotGeo = new T.OctahedronGeometry(0.19, 0);
  const guideDots = Array.from({ length: 16 }, () => {
    const m = new T.Mesh(dotGeo, guideMat);
    guideGroup.add(m);
    return m;
  });

  const colNext = new T.Color(0xffe787);
  const colAhead = new T.Color(0xe6a642);
  const colPass = new T.Color(0x5ff0b8);
  const colMiss = new T.Color(0x6d5f86);

  function setVisible(vis) {
    container.visible = vis;
    guideGroup.visible = vis;
  }

  function sync(flight, elapsed) {
    const nextIdx = flight.n;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const g = it.gate;
      const isNext = i === nextIdx && !flight.complete;
      const ahead = i - nextIdx;

      // Only render nearby/relevant gates cleanly
      if (ahead < -2 || ahead > 7) {
        it.root.visible = false;
        continue;
      }
      it.root.visible = true;

      it.crown.rotation.z = elapsed * (isNext ? 0.95 : 0.42) + i * 0.6;
      const pulse = isNext ? 1 + 0.055 * sin(elapsed * 5.2) : 1;
      it.root.scale.setScalar(pulse);

      if (g.state === 1) {
        const age = elapsed - g.hitAt;
        it.mat.uniforms.tone.value.copy(colPass);
        it.mat.uniforms.glow.value = clamp(1.3 - age * 0.9, 0.25, 1.3);
        it.mat.uniforms.fade.value = clamp(1 - age * 0.65, 0.15, 1);
        it.outMat.opacity = clamp(0.9 - age * 0.7, 0.1, 0.9);
        it.pMat.uniforms.alpha.value = 0;
        if (age < 0.75) {
          const w = ease(0, 0.75, age);
          it.burst.visible = true;
          it.burst.scale.setScalar(1 + w * 1.45);
          it.burstMat.opacity = (1 - w) * 0.88;
        } else {
          it.burst.visible = false;
        }
      } else if (g.state === -1) {
        const age = elapsed - g.hitAt;
        it.mat.uniforms.tone.value.copy(colMiss);
        it.mat.uniforms.glow.value = 0.05;
        it.mat.uniforms.fade.value = clamp(0.65 - age * 0.4, 0.18, 0.65);
        it.outMat.opacity = 0.25;
        it.pMat.uniforms.alpha.value = 0;
        it.burst.visible = false;
      } else {
        it.mat.uniforms.tone.value.copy(isNext ? colNext : colAhead);
        it.mat.uniforms.glow.value = isNext ? 1.15 : clamp(0.55 - ahead * 0.08, 0.14, 0.55);
        it.mat.uniforms.fade.value = isNext ? 1.0 : clamp(0.92 - ahead * 0.09, 0.35, 0.92);
        it.outMat.opacity = isNext ? 0.95 : 0.72;
        it.pMat.uniforms.tint.value.copy(isNext ? colNext : colAhead);
        it.pMat.uniforms.alpha.value = isNext ? 0.34 + 0.1 * sin(elapsed * 5.2) : 0.1;
        it.burst.visible = false;
      }
    }

    // Update golden guiding trail from Hanuman -> next gate -> gate after next
    const g0 = gates[nextIdx];
    if (!g0 || flight.complete || flight.t < 1.7) {
      guideGroup.visible = false;
      return;
    }
    guideGroup.visible = true;
    const g1 = gates[nextIdx + 1];
    const startP = flight.world.clone().addScaledVector(flight.track.dir, 4.5);
    for (let i = 0; i < guideDots.length; i++) {
      const m = guideDots[i];
      const frac = ((i / guideDots.length) + (elapsed * 0.55) % 1) % 1;
      if (g1 && i >= 10) {
        const u2 = ((i - 10) / 6 + (elapsed * 0.4) % 1) % 1;
        m.position.copy(g0.center).lerp(g1.center, u2);
        m.scale.setScalar(0.62 * sin(u2 * PI));
      } else {
        const u1 = ((i / 10) + (elapsed * 0.65) % 1) % 1;
        m.position.copy(startP).lerp(g0.center, u1);
        m.position.y += sin(u1 * PI) * 0.7;
        m.scale.setScalar((0.8 + 0.3 * sin(elapsed * 6 + i)) * sin(u1 * PI));
      }
      m.rotation.y = elapsed * 2.5 + i;
      m.rotation.x = elapsed * 1.7;
    }
  }

  function dispose() {
    stage.remove(container);
    stage.remove(guideGroup);
  }

  return { container, setVisible, sync, dispose };
}

/* Scenic Mountain Spirit Rings scattered across Khnorng Phsar for Free Flight! */
export function createFreeRings(stage, u) {
  const shaders = createGateShaders(u);
  const group = new T.Group();
  stage.add(group);

  // Curated scenic ridge/valley locations across the 3 km painted world
  const spots = [
    [0, 120, 26], [-85, 220, 32], [95, 270, 28], [-150, 410, 40], [160, 440, 34],
    [0, 560, 28], [-220, 620, 45], [210, 660, 36], [-60, 780, 26], [130, 860, 38],
    [-280, 320, 48], [290, 310, 42], [-340, 520, 52], [320, 540, 48], [-180, 880, 42],
    [220, 140, 38], [-210, 90, 36], [40, 360, 22],
  ];

  const rings = spots.map(([dx, s, alt], idx) => {
    const x = route(s) + dx;
    const y = height(x, s) + alt;
    const obj = buildRingObject(4.4, shaders);
    obj.root.position.set(x, y, -s);
    obj.root.rotation.y = (idx * 0.73) % PI;
    obj.mat.uniforms.tone.value.setHex(0xffdf78);
    obj.mat.uniforms.glow.value = 0.85;
    obj.pMat.uniforms.alpha.value = 0.24;
    group.add(obj.root);
    return {
      ...obj,
      center: V(x, y, -s),
      radius: 4.9,
      collected: false,
      hitAt: -Infinity,
    };
  });

  function setVisible(vis) {
    group.visible = vis;
  }

  function reset() {
    for (const r of rings) {
      r.collected = false;
      r.hitAt = -Infinity;
      r.mat.uniforms.tone.value.setHex(0xffdf78);
      r.mat.uniforms.glow.value = 0.85;
      r.mat.uniforms.fade.value = 1;
      r.pMat.uniforms.alpha.value = 0.24;
      r.burst.visible = false;
    }
  }

  function update(flight, elapsed, onCollect) {
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      r.crown.rotation.z = elapsed * 0.75 + i;
      if (!r.collected && flight.world.distanceTo(r.center) < r.radius) {
        r.collected = true;
        r.hitAt = elapsed;
        r.mat.uniforms.tone.value.setHex(0x63f2be);
        r.pMat.uniforms.alpha.value = 0;
        if (onCollect) onCollect(i);
      }
      if (r.collected) {
        const age = elapsed - r.hitAt;
        if (age < 0.85) {
          const w = ease(0, 0.85, age);
          r.burst.visible = true;
          r.burst.scale.setScalar(1 + w * 1.6);
          r.burstMat.opacity = (1 - w) * 0.9;
        } else {
          r.burst.visible = false;
        }
        // Respawn ring after 16s so Free Flight stays lively forever
        if (age > 16) {
          r.collected = false;
          r.mat.uniforms.tone.value.setHex(0xffdf78);
          r.pMat.uniforms.alpha.value = 0.24;
        }
      }
    }
  }

  return { group, rings, setVisible, reset, update };
}
