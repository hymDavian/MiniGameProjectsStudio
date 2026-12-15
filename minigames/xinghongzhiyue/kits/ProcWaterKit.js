/**
 * Pixel water for Scarlet Oath — ported ideas from
 * winkidney/pixel-art-water-vfx-demo (MIT, Godot canvas_item water.gdshader).
 *
 * Landed subset (web / Three.js RTS, no seabed RT / no waterfall):
 * - Dual sine waves → floor(offset+0.5) whole-pixel refraction
 * - Depth tint from shore distance (bathymetry G/B analogue)
 * - Soft nested-sin caustics, faded near shore & in deep water
 * - Distance-band foam + weak backwash (not speckled noise)
 * - Night cool wash + sparse moon/lamp bands
 * - Foot-flip shore prop reflections (static)
 */

const TILE_WATER = 1;
const REFLECT_KINDS = new Set(['pine', 'broadleaf', 'dead', 'bush', 'rock_big', 'rock_small']);

export function createPixelWaterMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      // world pixels per unit — refraction snaps to this grid
      uPixel: { value: 8.0 },
      uOpacity: { value: 0.92 },
      uClarity: { value: 0.55 },
      uStrength: { value: 0.85 },
      uRefractionBase: { value: 0.35 },
      uWaterMix: { value: 0.28 },
      uDeepMix: { value: 0.42 },
      uCausticStrength: { value: 0.14 },
      uCausticDensity: { value: 0.14 },
      uFoamStrength: { value: 0.38 },
      uFoamDistance: { value: 1.6 },
      uFoamAmplitude: { value: 1.1 },
      uFoamWidth: { value: 1.0 },
      uBackwashDistance: { value: 3.5 },
      uBackwashStrength: { value: 0.1 },
      // 偏浅蓝清澈水（避免墨绿/青绿）
      uShallow: { value: new THREE.Color(0x7ec8e8) },
      uDeep: { value: new THREE.Color(0x2a6fa0) },
      uShallowNight: { value: new THREE.Color(0x3a6a9a) },
      uDeepNight: { value: new THREE.Color(0x152a48) },
      uSeabedA: { value: new THREE.Color(0x6a7a88) },
      uSeabedB: { value: new THREE.Color(0x4a6278) },
      uFoam: { value: new THREE.Color(0xe8f6ff) },
      uFoamNight: { value: new THREE.Color(0x8ab4d8) },
      uCaustic: { value: new THREE.Color(0xa8d8f0) },
      uCausticNight: { value: new THREE.Color(0x3a5a78) },
      uMoon: { value: new THREE.Color(0x6a90c0) },
      uLamp: { value: new THREE.Color(0xffc878) },
    },
    vertexShader: /* glsl */ `
      attribute float aShore;
      attribute float aDist;
      varying vec3 vWorld;
      varying float vShore;
      varying float vDist;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vShore = aShore;
        vDist = aDist;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNight;
      uniform float uPixel;
      uniform float uOpacity;
      uniform float uClarity;
      uniform float uStrength;
      uniform float uRefractionBase;
      uniform float uWaterMix;
      uniform float uDeepMix;
      uniform float uCausticStrength;
      uniform float uCausticDensity;
      uniform float uFoamStrength;
      uniform float uFoamDistance;
      uniform float uFoamAmplitude;
      uniform float uFoamWidth;
      uniform float uBackwashDistance;
      uniform float uBackwashStrength;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uShallowNight;
      uniform vec3 uDeepNight;
      uniform vec3 uSeabedA;
      uniform vec3 uSeabedB;
      uniform vec3 uFoam;
      uniform vec3 uFoamNight;
      uniform vec3 uCaustic;
      uniform vec3 uCausticNight;
      uniform vec3 uMoon;
      uniform vec3 uLamp;
      varying vec3 vWorld;
      varying float vShore;
      varying float vDist;

      float wave(vec2 p, float t, bool secondary) {
        float time1 = secondary ? t * 0.9 : t;
        float time2 = secondary ? t * 0.9 : t;
        return sin(p.x * 0.102 + p.y * 0.073 + time1 * 0.8)
          + 0.45 * sin(p.x * -0.067 + p.y * 0.134 - time2 * 1.1);
      }

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        float px = max(uPixel, 1.0);
        // logical pixel coords (Godot: floor(UV*resolution)+0.5)
        vec2 p = floor(vWorld.xz * px) + 0.5;
        float dist = max(vDist, 0.0);
        float depth = clamp(1.0 - vShore, 0.0, 1.0);
        float t = uTime;
        float night = clamp(uNight, 0.0, 1.0);

        // —— refraction: dual sine → whole-pixel offset ——
        vec2 displacement = vec2(
          wave(p, t, false),
          wave(p.yx + 67.0, t, true)
        );
        vec2 offset = floor(displacement * uStrength * (uRefractionBase + depth) + 0.5);
        vec2 bent = p + offset;

        // procedural seabed (no RT): large pixel rock/sand patches
        float bedN = hash21(floor(bent * 0.12));
        vec3 seabed = mix(uSeabedA, uSeabedB, bedN);
        seabed *= 0.85 + 0.15 * hash21(floor(bent * 0.35));

        // —— depth tint (clarity / water_mix / deep_mix) ——
        vec3 shallowC = mix(uShallow, uShallowNight, night);
        vec3 deepC = mix(uDeep, uDeepNight, night);
        vec3 tint = mix(shallowC, deepC, depth);
        float mixAmt = clamp((uWaterMix + depth * uDeepMix) * (1.15 - uClarity * 0.55), 0.0, 1.0);
        vec3 color = mix(seabed, tint, mixAmt);

        // —— caustics: nested sin lattice, fade near shore & deep ——
        vec2 q = p * uCausticDensity + vec2(t * 0.12, t * -0.08);
        float field = sin(q.x + sin(q.y * 0.9 + t * 0.21))
          * sin(q.y + sin(q.x * 0.8 - t * 0.18));
        float lattice = 1.0 - smoothstep(0.025, 0.105, abs(field));
        float broken = smoothstep(-0.6, 0.55, sin(q.x * 0.45 + q.y * 0.7 + t * 0.2));
        float caustic = lattice * broken * (1.0 - depth) * smoothstep(1.0, 6.0, dist);
        vec3 cauCol = mix(uCaustic, uCausticNight, night);
        color += cauCol * caustic * uCausticStrength;

        // —— foam: moving distance band + jagged break (not speckles) ——
        float tide = uFoamDistance + uFoamAmplitude * sin(t * 0.65 + p.x * 0.016);
        float jagged = 0.65 * sin(p.x * 0.21 + p.y * 0.25 + t * 0.4);
        float edge = 1.0 - smoothstep(0.35 * uFoamWidth, 1.1 * uFoamWidth, abs(dist - tide - jagged));
        float foamBreak = smoothstep(-0.5, 0.05, sin(p.x * 0.23 - p.y * 0.17 + t * 0.33));
        vec3 foamCol = mix(uFoam, uFoamNight, night);
        color = mix(color, foamCol, edge * foamBreak * uFoamStrength);
        float backwash = (1.0 - smoothstep(0.0, 0.7, abs(dist - tide - uBackwashDistance))) * uBackwashStrength;
        color += vec3(0.55, 0.78, 0.92) * backwash * (1.0 - night * 0.5);

        // —— night: cool wash + sparse moon / warm lamp bands ——
        if (night > 0.01) {
          color = mix(color, mix(color, uMoon, 0.35), night * 0.55);
          color *= mix(1.0, 0.72, night);
          float brokenL = 0.35 + 0.65 * smoothstep(-0.35, 0.65, sin(p.y * 0.35 + t * 1.5 + sin(p.x * 0.12)));
          // wide soft moon streak (few pixels wide, not dots)
          float moon = exp(-pow(abs((fract(p.x * 0.017) - 0.5) * 14.0 - sin(p.y * 0.07 + t * 0.65) * 1.2), 2.0));
          moon *= smoothstep(2.0, 8.0, dist);
          float lamp = exp(-pow(abs((fract(p.x * 0.031 + 0.2) - 0.5) * 18.0 - sin(p.y * 0.13 + t * 0.7) * 0.8), 2.0));
          lamp *= smoothstep(0.5, 3.0, dist) * (1.0 - smoothstep(5.0, 10.0, dist));
          color += night * brokenL * (uMoon * moon * 0.55 + uLamp * lamp * 0.5);
        }

        gl_FragColor = vec4(color, uOpacity);
      }
    `,
  });
}

export function updatePixelWater(material, timeSec, opts = null) {
  if (!material?.uniforms?.uTime) return;
  material.uniforms.uTime.value = timeSec;
  if (opts && material.uniforms.uNight) {
    if (opts.night != null || opts.moon != null) {
      material.uniforms.uNight.value = opts.night ? 1 : (opts.moon || 0);
    }
  }
}

function shoreDistanceField(terrain) {
  const W = terrain.W;
  const H = terrain.H;
  const type = terrain.type;
  const dist = new Float32Array(W * H);
  dist.fill(99);
  const q = [];
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      if (type[i] === TILE_WATER) continue;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
          const j = nz * W + nx;
          if (type[j] !== TILE_WATER) continue;
          if (dist[j] > 0) {
            dist[j] = 0;
            q.push(nx, nz);
          }
        }
      }
    }
  }
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      if (x > 0 && z > 0 && x < W - 1 && z < H - 1) continue;
      const i = z * W + x;
      if (type[i] !== TILE_WATER) continue;
      if (dist[i] > 0) {
        dist[i] = 0;
        q.push(x, z);
      }
    }
  }
  for (let qi = 0; qi < q.length; qi += 2) {
    const x = q[qi];
    const z = q[qi + 1];
    const d0 = dist[z * W + x];
    if (d0 >= 12) continue;
    const nbs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let k = 0; k < 4; k++) {
      const nx = x + nbs[k][0];
      const nz = z + nbs[k][1];
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx;
      if (type[j] !== TILE_WATER) continue;
      const nd = d0 + 1;
      if (nd < dist[j]) {
        dist[j] = nd;
        q.push(nx, nz);
      }
    }
  }
  return dist;
}

function nearWater(terrain, x, z, radius = 1.6) {
  const W = terrain.W;
  const H = terrain.H;
  const type = terrain.type;
  const x0 = Math.max(0, Math.floor(x - radius));
  const x1 = Math.min(W - 1, Math.ceil(x + radius));
  const z0 = Math.max(0, Math.floor(z - radius));
  const z1 = Math.min(H - 1, Math.ceil(z + radius));
  for (let zz = z0; zz <= z1; zz++) {
    for (let xx = x0; xx <= x1; xx++) {
      if (type[zz * W + xx] === TILE_WATER) return true;
    }
  }
  return false;
}

/**
 * Merged water quads.
 * aShore: 1 at land → 0 deep; aDist: cells from land (foam distance field).
 */
export function buildPixelWaterMesh(THREE, terrain, material) {
  const W = terrain.W;
  const H = terrain.H;
  const type = terrain.type;
  const distField = shoreDistanceField(terrain);

  const cells = [];
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      if (type[i] !== TILE_WATER) continue;
      const d = distField[i] >= 99 ? 8 : distField[i];
      const shore = Math.max(0, 1 - d / 5);
      // scale cell distance toward shader “logical pixels” (~like Godot G*64 soft)
      const distPx = d * 2.2;
      cells.push(x, z, shore, distPx);
    }
  }
  if (!cells.length) return null;

  const n = cells.length / 4;
  const pos = new Float32Array(n * 4 * 3);
  const shoreAttr = new Float32Array(n * 4);
  const distAttr = new Float32Array(n * 4);
  const idx = new Uint32Array(n * 6);
  const yLift = 0.055;
  const half = 0.505;

  for (let i = 0; i < n; i++) {
    const x = cells[i * 4];
    const z = cells[i * 4 + 1];
    const sh = cells[i * 4 + 2];
    const dp = cells[i * 4 + 3];
    const cx = x + 0.5;
    const cz = z + 0.5;
    let hy = yLift;
    if (terrain.height) hy = (terrain.height[z * W + x] || 0) + yLift;
    const base = i * 4;
    const corners = [
      [cx - half, hy, cz - half],
      [cx + half, hy, cz - half],
      [cx + half, hy, cz + half],
      [cx - half, hy, cz + half],
    ];
    for (let c = 0; c < 4; c++) {
      const p = corners[c];
      const oi = (base + c) * 3;
      pos[oi] = p[0];
      pos[oi + 1] = p[1];
      pos[oi + 2] = p[2];
      shoreAttr[base + c] = sh;
      distAttr[base + c] = dp;
    }
    const ii = i * 6;
    idx[ii] = base;
    idx[ii + 1] = base + 1;
    idx[ii + 2] = base + 2;
    idx[ii + 3] = base;
    idx[ii + 4] = base + 2;
    idx[ii + 5] = base + 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aShore', new THREE.BufferAttribute(shoreAttr, 1));
  geo.setAttribute('aDist', new THREE.BufferAttribute(distAttr, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));

  const mesh = new THREE.Mesh(geo, material || createPixelWaterMaterial(THREE));
  mesh.name = 'pixelWater';
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.renderOrder = 2;
  mesh.userData.isPixelWater = true;
  mesh.userData.waterCells = n;
  mesh.userData.waterY = yLift;
  return mesh;
}

export function buildWaterReflections(THREE, terrain, decorList, buildProp, opts = {}) {
  const maxN = opts.max || 28;
  const waterY = opts.waterY != null ? opts.waterY : 0.05;
  const root = new THREE.Group();
  root.name = 'waterReflections';
  root.userData.isWaterReflect = true;
  if (!terrain?.type || !decorList?.length || !buildProp) return root;

  const cands = [];
  for (const d of decorList) {
    const kind = d.kind || 'pine';
    if (!REFLECT_KINDS.has(kind)) continue;
    if (!nearWater(terrain, d.x, d.z, 1.8)) continue;
    cands.push(d);
  }
  cands.sort((a, b) => (b.scale || 1) - (a.scale || 1));
  const pick = cands.slice(0, maxN);

  for (const d of pick) {
    let prop;
    try {
      prop = buildProp(THREE, d.kind || 'pine', { scale: d.scale || 1, rot: d.rot || 0 });
    } catch {
      continue;
    }
    const s = d.scale || 1;
    prop.scale.set(s * 0.92, -s * 0.8, s * 0.92);
    prop.position.set(d.x, waterY - 0.02, d.z);
    if (d.rot) prop.rotation.y = d.rot;

    prop.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const next = mats.map((m) => {
        const c = m.clone();
        if (c.color) c.color.multiplyScalar(0.35).lerp(new THREE.Color(0x2a5a70), 0.45);
        c.transparent = true;
        c.opacity = Math.min(0.38, c.opacity != null ? c.opacity * 0.4 : 0.35);
        c.depthWrite = false;
        c.side = THREE.DoubleSide;
        return c;
      });
      o.material = Array.isArray(o.material) ? next : next[0];
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = 1;
    });
    root.add(prop);
  }
  root.userData.reflectCount = pick.length;
  return root;
}

export function bakePixelWaterAtlas() {
  return null;
}
