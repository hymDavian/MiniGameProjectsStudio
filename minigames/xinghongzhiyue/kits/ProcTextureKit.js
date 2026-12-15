/**
 * Procedural tiling textures + biome splat for Scarlet Oath heightfield.
 * Canvas noise only — no external image assets.
 */

export const BIOME = {
  GRASS: 0,
  DIRT: 1,
  SHORE: 2,
  MOSS: 3,
  PATH: 4,
  ROCK: 5,
  WATER: 6,
};

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, scale) {
  const sx = x * scale;
  const sy = y * scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const tx = sx - x0;
  const ty = sy - y0;
  const sx2 = tx * tx * (3 - 2 * tx);
  const sy2 = ty * ty * (3 - 2 * ty);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx2 + (c - a) * sy2 + (a - b - c + d) * sx2 * sy2;
}

function fbm(x, y, scale, oct = 4) {
  let a = 0.5;
  let f = scale;
  let s = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += valueNoise(x, y, f) * a;
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}

function makeNoisePixels(size, base, amp, scale, grain = 1) {
  const d = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x, y, scale / size, 4);
      const g = (hash2(x * 3, y * 7) - 0.5) * grain;
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, base[0] + (n - 0.5) * amp[0] + g * 18));
      d[i + 1] = Math.max(0, Math.min(255, base[1] + (n - 0.5) * amp[1] + g * 14));
      d[i + 2] = Math.max(0, Math.min(255, base[2] + (n - 0.5) * amp[2] + g * 10));
      d[i + 3] = 255;
    }
  }
  return d;
}

function pixelsToTexture(THREE, pixels, size, repeat = 8) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  c.getContext('2d').putImageData(new ImageData(pixels, size, size), 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

function samplePixels(pixels, size, u, v) {
  const x = ((u % 1) + 1) % 1;
  const y = ((v % 1) + 1) % 1;
  const px = Math.min(size - 1, (x * size) | 0);
  const py = Math.min(size - 1, (y * size) | 0);
  const i = (py * size + px) * 4;
  return [pixels[i], pixels[i + 1], pixels[i + 2]];
}

const DETAIL_SIZE = 128;
let detailPixels = null;

function ensureDetailPixels() {
  if (detailPixels) return detailPixels;
  const grass = makeNoisePixels(DETAIL_SIZE, [62, 118, 58], [40, 55, 30], 6, 1.2);
  // 细草点
  for (let i = 0; i < 900; i++) {
    const x = (hash2(i, 11) * DETAIL_SIZE) | 0;
    const y = (hash2(i, 29) * DETAIL_SIZE) | 0;
    const idx = (y * DETAIL_SIZE + x) * 4;
    grass[idx] = Math.min(255, grass[idx] + 10);
    grass[idx + 1] = Math.min(255, grass[idx + 1] + 25);
  }
  detailPixels = {
    size: DETAIL_SIZE,
    grass,
    dirt: makeNoisePixels(DETAIL_SIZE, [128, 92, 58], [50, 38, 28], 4.5, 1.4),
    shore: makeNoisePixels(DETAIL_SIZE, [186, 168, 118], [40, 32, 24], 5, 1.1),
    rock: makeNoisePixels(DETAIL_SIZE, [130, 132, 128], [42, 40, 38], 3.2, 1.6),
  };
  return detailPixels;
}

const texCache = { grass: null, dirt: null, shore: null, rock: null };

export function getDetailTextures(THREE) {
  if (texCache.grass) return texCache;
  const p = ensureDetailPixels();
  texCache.grass = pixelsToTexture(THREE, p.grass, p.size, 10);
  texCache.dirt = pixelsToTexture(THREE, p.dirt, p.size, 10);
  texCache.shore = pixelsToTexture(THREE, p.shore, p.size, 10);
  texCache.rock = pixelsToTexture(THREE, p.rock, p.size, 8);
  return texCache;
}

function splatWeights(biome, W, H, x, z) {
  const ix = Math.max(0, Math.min(W - 1, x | 0));
  const iz = Math.max(0, Math.min(H - 1, z | 0));
  const b = biome ? biome[iz * W + ix] : BIOME.GRASS;
  let g = 0; let di = 0; let sh = 0; let rk = 0;
  if (b === BIOME.WATER) { sh = 0.2; di = 0.15; }
  else if (b === BIOME.SHORE) { sh = 0.75; di = 0.2; g = 0.05; }
  else if (b === BIOME.DIRT) { di = 0.7; g = 0.2; rk = 0.1; }
  else if (b === BIOME.PATH) { di = 0.8; g = 0.12; sh = 0.08; }
  else if (b === BIOME.MOSS) { g = 0.7; di = 0.15; rk = 0.1; }
  else if (b === BIOME.ROCK) { rk = 0.65; di = 0.25; g = 0.1; }
  else { g = 0.78; di = 0.17; rk = 0.05; }
  return [g, di, sh, rk];
}

/**
 * Bake world albedo map from biome splat + detail noise (CPU, uses pixel buffers).
 */
export function bakeGroundAlbedoTexture(THREE, terrain, scale = 4) {
  const p = ensureDetailPixels();
  const W = terrain.W;
  const H = terrain.H;
  const biome = terrain.biome;
  const outW = W * scale;
  const outH = H * scale;
  const d = new Uint8ClampedArray(outW * outH * 4);
  const tile = 1.15;
  const sz = p.size;

  for (let py = 0; py < outH; py++) {
    for (let px = 0; px < outW; px++) {
      const wx = px / scale;
      const wz = py / scale;
      // soft splat
      let wr = 0; let wg = 0; let wb = 0; let wa = 0; let n = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const w = splatWeights(biome, W, H, (wx | 0) + dx, (wz | 0) + dz);
          const fall = dx === 0 && dz === 0 ? 2 : 1;
          wr += w[0] * fall; wg += w[1] * fall; wb += w[2] * fall; wa += w[3] * fall;
          n += fall;
        }
      }
      wr /= n; wg /= n; wb /= n; wa /= n;
      const sum = wr + wg + wb + wa + 1e-4;
      wr /= sum; wg /= sum; wb /= sum; wa /= sum;
      const u = wx * tile;
      const v = wz * tile;
      const g = samplePixels(p.grass, sz, u, v);
      const di = samplePixels(p.dirt, sz, u * 1.07, v * 1.07);
      const sh = samplePixels(p.shore, sz, u * 0.92, v * 0.92);
      const rk = samplePixels(p.rock, sz, u * 0.8, v * 0.8);
      const i = (py * outW + px) * 4;
      d[i] = (g[0] * wr + di[0] * wg + sh[0] * wb + rk[0] * wa) | 0;
      d[i + 1] = (g[1] * wr + di[1] * wg + sh[1] * wb + rk[1] * wa) | 0;
      d[i + 2] = (g[2] * wr + di[2] * wg + sh[2] * wb + rk[2] * wa) | 0;
      d[i + 3] = 255;
    }
  }

  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  c.getContext('2d').putImageData(new ImageData(d, outW, outH), 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

export function createSplatGroundMaterial(THREE, terrain) {
  const map = bakeGroundAlbedoTexture(THREE, terrain, 4);
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true,
  });
}

export function createCliffMaterial(THREE) {
  return new THREE.MeshStandardMaterial({
    color: 0x8a9194,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
}
