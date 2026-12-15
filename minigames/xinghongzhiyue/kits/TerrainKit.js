/** 地形网格：fBm 高度场 / 斜坡衔接 / 水域 / 树林 / 阻挡 + 昼夜视野
 * 思路参考：Red Blob Games「terrain from noise」、PCG Book Ch.4（插值噪声避免白噪声尖刺）
 */
export const TILE = { LAND: 0, WATER: 1, FOREST: 2, BLOCK: 3 };

/** 地表 biome（贴图 splat / 装饰放置） */
export const BIOME = {
  GRASS: 0,
  DIRT: 1,
  SHORE: 2,
  MOSS: 3,
  PATH: 4,
  ROCK: 5,
  WATER: 6,
};

export const DAY_CYCLE = 2400;
export const VISION_DAY = 6.5;
export const VISION_NIGHT = 5.2;
/** 世界高度上限（米） */
export const HEIGHT_SCALE = 2.15;
export const TERRAIN_VERSION = 8;
export const CLIFF_THRESHOLD = 0.38;

function mulberry(seed) {
  let t = (seed >>> 0) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function idx(W, x, z) { return (z | 0) * W + (x | 0); }

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function smoothstep(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

/** 二维 value noise：粗格子随机值 + smoothstep 双线性插值 → 邻格自然成坡 */
function valueNoise2D(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = smoothstep(x - x0);
  const tz = smoothstep(z - z0);
  const v00 = mulberry(seed + x0 * 374761393 + z0 * 668265263);
  const v10 = mulberry(seed + (x0 + 1) * 374761393 + z0 * 668265263);
  const v01 = mulberry(seed + x0 * 374761393 + (z0 + 1) * 668265263);
  const v11 = mulberry(seed + (x0 + 1) * 374761393 + (z0 + 1) * 668265263);
  const a = v00 + (v10 - v00) * tx;
  const b = v01 + (v11 - v01) * tx;
  return a + (b - a) * tz;
}

/** fBm：多倍频叠加，低频定丘谷、高频加细节（Red Blob octaves） */
function fbm2D(x, z, seed, octaves = 4) {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2D(x * freq, z * freq, seed + o * 1013);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return norm > 0 ? sum / norm : 0;
}

export function dayPhase(dayTime) {
  const t = ((dayTime % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE;
  const n = t / DAY_CYCLE;
  if (n < 0.22) return 'night';
  if (n < 0.30) return 'dawn';
  if (n < 0.70) return 'day';
  if (n < 0.80) return 'dusk';
  return 'night';
}

export function visionRadius(dayTime) {
  const p = dayPhase(dayTime);
  if (p === 'day') return VISION_DAY;
  if (p === 'dawn' || p === 'dusk') return 5.6;
  return VISION_NIGHT;
}

export function dayFactor(dayTime) {
  const n = ((dayTime % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE / DAY_CYCLE;
  const ang = (n - 0.25) * Math.PI * 2;
  return Math.max(0, Math.sin(ang));
}

/** 一次邻域平滑，压掉残余尖刺、强化斜坡连续 */
function smoothElev(elev, W, H, passes = 1) {
  const tmp = new Float32Array(elev.length);
  for (let p = 0; p < passes; p++) {
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        let sum = 0;
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const nz = z + dz;
            if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
            sum += elev[idx(W, nx, nz)];
            n++;
          }
        }
        tmp[idx(W, x, z)] = sum / n;
      }
    }
    elev.set(tmp);
  }
}

function flattenDisk(elev, W, H, cx, cz, radius, target, blend = 0.85) {
  const r2 = radius * radius;
  for (let z = Math.floor(cz - radius); z <= Math.ceil(cz + radius); z++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      if (x < 0 || z < 0 || x >= W || z >= H) continue;
      const d2 = (x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2;
      if (d2 > r2) continue;
      const t = 1 - Math.sqrt(d2) / radius;
      const w = t * t * blend;
      const i = idx(W, x, z);
      elev[i] = elev[i] * (1 - w) + target * w;
    }
  }
}

/** 矩形铺平：建筑展示场 / 营地平台 */
export function flattenRect(elev, W, H, x0, z0, x1, z1, target = 0.12, blend = 0.95) {
  const xa = Math.max(0, Math.floor(Math.min(x0, x1)));
  const za = Math.max(0, Math.floor(Math.min(z0, z1)));
  const xb = Math.min(W - 1, Math.ceil(Math.max(x0, x1)));
  const zb = Math.min(H - 1, Math.ceil(Math.max(z0, z1)));
  for (let z = za; z <= zb; z++) {
    for (let x = xa; x <= xb; x++) {
      const i = idx(W, x, z);
      elev[i] = elev[i] * (1 - blend) + target * blend;
    }
  }
}

/**
 * 清空一块空地：铺平、填陆地、剔除树林/岩石。
 * @param {{x0:number,z0:number,x1:number,z1:number}} pad
 */
export function clearPad(terrain, pad, targetElev = 0.12) {
  if (!terrain?.elev || !pad) return;
  const { W, H, type, elev, height, trees, rocks } = terrain;
  const x0 = Math.max(0, Math.floor(pad.x0));
  const z0 = Math.max(0, Math.floor(pad.z0));
  const x1 = Math.min(W - 1, Math.ceil(pad.x1));
  const z1 = Math.min(H - 1, Math.ceil(pad.z1));
  flattenRect(elev, W, H, x0, z0, x1, z1, targetElev, 0.97);
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const i = idx(W, x, z);
      if (type[i] === TILE.WATER) continue;
      type[i] = TILE.LAND;
      elev[i] = targetElev;
      height[i] = Math.min(height[i], 1);
    }
  }
  if (Array.isArray(trees)) {
    for (let i = trees.length - 1; i >= 0; i--) {
      const t = trees[i];
      if (t.x >= x0 && t.x <= x1 + 1 && t.z >= z0 && t.z <= z1 + 1) trees.splice(i, 1);
    }
  }
  if (Array.isArray(rocks)) {
    for (let i = rocks.length - 1; i >= 0; i--) {
      const r = rocks[i];
      if (r.x >= x0 && r.x <= x1 + 1 && r.z >= z0 && r.z <= z1 + 1) rocks.splice(i, 1);
    }
  }
}

function chapterNoise(ch) {
  if (ch === 'lab') return 1;
  if (typeof ch === 'number') return ch;
  return 1;
}

export function createTerrain(W, H, chapter = 'lab', seed = 90210) {
  const lab = chapter === 'lab';
  const formal1 = chapter === 1;
  const formal2 = chapter === 2;
  const formal3 = chapter === 3;
  const formal4 = chapter === 4;
  const chN = chapterNoise(chapter);
  const type = new Uint8Array(W * H);
  const elev = new Float32Array(W * H);
  const height = new Uint8Array(W * H); // 兼容旧逻辑的粗量化层
  const trees = [];
  const rocks = [];

  // 1) fBm 基底：特征尺度约 10–14 格的缓丘
  const freq = 0.085;
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = idx(W, x, z);
      let e = fbm2D(x * freq + chN * 3.1, z * freq + chN * 1.7, seed, 4);
      // 压低谷、抬缓坡，减少「满地尖刺」感
      e = Math.pow(e, 1.35);
      // 东岸略抬，西岸村庄盆地略低
      const basin = Math.hypot(x - 9, z - 29) / 18;
      e *= 0.55 + 0.55 * clamp(basin, 0, 1);
      elev[i] = e * HEIGHT_SCALE;
      type[i] = TILE.LAND;
    }
  }

  // 蓝图基准 48×36；正式第1章地图可能已按 MAP_EXPAND_S 放大，河谷/平台按比例对齐
  const sx = W / 48;
  const sz = H / 36;
  // Lab / 旧布局河心；正式第1章留给 carveFormalRiver（锚点已缩放）
  const valleyX = formal1 ? 28 * sx : 28;

  // 2) 河谷：沿河心下切，形成可辨认的河床坡岸
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = idx(W, x, z);
      const d = Math.abs(x - valleyX);
      if (d < 5 * sx) {
        const bank = d / (5 * sx);
        elev[i] *= bank * bank;
        elev[i] = Math.min(elev[i], 0.12 + bank * 0.35);
      }
      // 旧线性峡谷下切已废弃；正式第 2 章用地图蓝图分区，不再挖横沟
    }
  }

  smoothElev(elev, W, H, 2);

  // 3) 村庄 / 前线营地平台（只铺平核心区，外围保留缓坡）
  flattenDisk(elev, W, H, 9 * sx, 30 * sz, 4.2 * sx, 0.12, 0.88);
  flattenDisk(elev, W, H, 12 * sx, 28 * sz, 2.4 * sx, 0.14, 0.7);
  if (lab) flattenRect(elev, W, H, 2, 1, 23, 14, 0.12, 0.92);
  if (formal1) {
    flattenDisk(elev, W, H, 12 * sx, 8 * sz, 5.5 * sx, 0.12, 0.9);
    flattenDisk(elev, W, H, 24 * sx, 16 * sz, 3.5 * sx, 0.12, 0.88);
    flattenDisk(elev, W, H, 36 * sx, 17 * sz, 4 * sx, 0.12, 0.86);
  }
  if (formal2 || formal3 || formal4) {
    flattenDisk(elev, W, H, 8, 18, 5.2, 0.12, 0.9);
    flattenDisk(elev, W, H, 24, 16, 4.2, 0.14, 0.86);
    flattenDisk(elev, W, H, 36, 16, 3.8, 0.12, 0.86);
    flattenDisk(elev, W, H, 38, 7, 3.5, 0.12, 0.88);
    if (formal4) {
      flattenDisk(elev, W, H, 24, 10, 3.2, 0.12, 0.86);
      flattenDisk(elev, W, H, 26, 24, 3.2, 0.12, 0.86);
      flattenDisk(elev, W, H, 40, 8, 3.6, 0.12, 0.88);
    }
  }

  // 4) 水域：河床最低带
  // 正式第1章河道由 carveFormalRiver 按缩放锚点铺设，此处不再硬编码 x=27–30（会与放大后的河/船坞错位成双河）
  // 正式第2–4章用蓝图隔断，不再铺旧河道
  if (lab) {
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        const i = idx(W, x, z);
        if (Math.abs(x - 28) <= 1.5 && z >= 6 && z <= 30) {
          type[i] = TILE.WATER;
          elev[i] = 0.02;
        }
      }
    }

    // 西岸浅滩：只铺河西落脚点，不横贯河心（避免切断航道）
    for (const fordZ of [12, 18, 24]) {
      for (let x = 25; x <= 26; x++) {
        const i = idx(W, x, fordZ);
        type[i] = TILE.LAND;
        elev[i] = 0.06;
      }
    }
  }

  // Lab 孤岛：河东水域环绕一块陆地
  if (lab) {
    const icx = 40;
    const icz = 16;
    const ir = 4.3;
    for (let z = 5; z <= 28; z++) {
      for (let x = 32; x < W; x++) {
        const i = idx(W, x, z);
        const d = Math.hypot(x + 0.5 - icx, z + 0.5 - icz);
        if (d > ir) {
          type[i] = TILE.WATER;
          elev[i] = 0.02;
        } else {
          type[i] = TILE.LAND;
          elev[i] = Math.max(elev[i], 0.28 + (1 - d / ir) * 0.45);
        }
      }
    }
    // 河心 → 孤岛环湖的通航水道（原先 x=30–31 陆地缝会把两侧水域掐断）
    carveBoatChannel(type, elev, W, H, icx, icz, ir);
  }

  // 东南缓丘（任务推进方向有层次，但不是乱方块）
  for (let k = 0; k < 3; k++) {
    const cx = 18 + k * 7 + mulberry(seed + 9000 + k) * 4;
    const cz = 10 + k * 5 + mulberry(seed + 9100 + k) * 4;
    const rad = 4 + mulberry(seed + 9200 + k) * 3;
    for (let z = Math.floor(cz - rad); z <= Math.ceil(cz + rad); z++) {
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        if (x < 0 || z < 0 || x >= W || z >= H) continue;
        if (type[idx(W, x, z)] === TILE.WATER) continue;
        const t = 1 - Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / rad;
        if (t <= 0) continue;
        const bump = t * t * (0.55 + 0.35 * k);
        const i = idx(W, x, z);
        elev[i] = Math.min(HEIGHT_SCALE, elev[i] + bump);
      }
    }
  }
  smoothElev(elev, W, H, 1);

  // 量化层（装饰/兼容）
  for (let i = 0; i < elev.length; i++) {
    height[i] = Math.min(3, Math.round((elev[i] / HEIGHT_SCALE) * 3));
  }

  // 树林：成片种在中高坡，避开村与河与建筑展示场
  for (let k = 0; k < 36; k++) {
    const x = Math.floor(1 + mulberry(seed + 1000 + k) * (W - 2));
    const z = Math.floor(1 + mulberry(seed + 2000 + k) * (H - 2));
    if (Math.hypot(x - 9 * sx, z - 30 * sz) < 6 * sx) continue;
    if (Math.abs(x - valleyX) <= 2.5 * sx) continue;
    if (lab && x >= 2 && x <= 23 && z >= 1 && z <= 14) continue;
    const i = idx(W, x, z);
    if (type[i] !== TILE.LAND) continue;
    if (elev[i] < 0.25) continue;
    type[i] = TILE.FOREST;
    trees.push({ x: x + 0.5, z: z + 0.5, y: elev[i], h: height[i] });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 1 || nz < 1 || nx >= W - 1 || nz >= H - 1) continue;
      const j = idx(W, nx, nz);
      if (type[j] === TILE.LAND && elev[j] > 0.2 && mulberry(seed + nx * 13 + nz * 17 + k) > 0.5) {
        type[j] = TILE.FOREST;
        trees.push({ x: nx + 0.45, z: nz + 0.55, y: elev[j], h: height[j] });
      }
    }
  }

  // 岩石：放在高坡局部，抬高形成可辨悬崖锚点
  for (let k = 0; k < 10; k++) {
    const x = Math.floor(4 + mulberry(seed + 5000 + k) * (W - 8));
    const z = Math.floor(4 + mulberry(seed + 6000 + k) * (H - 8));
    if (Math.hypot(x - 9, z - 30) < 7) continue;
    if (lab && x >= 2 && x <= 23 && z >= 1 && z <= 14) continue;
    const i = idx(W, x, z);
    if (type[i] === TILE.WATER) continue;
    if (elev[i] < 0.4) continue;
    type[i] = TILE.BLOCK;
    elev[i] = Math.min(HEIGHT_SCALE, elev[i] + 0.55 + mulberry(seed + 7000 + k) * 0.35);
    height[i] = Math.min(3, height[i] + 1);
    rocks.push({ x: x + 0.5, z: z + 0.5, y: elev[i], h: height[i] });
    // 邻格略抬，形成短崖壁
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 1 || nz < 1 || nx >= W - 1 || nz >= H - 1) continue;
      const j = idx(W, nx, nz);
      if (type[j] === TILE.WATER) continue;
      elev[j] = Math.min(HEIGHT_SCALE, elev[j] + 0.2);
    }
  }

  const terrain = { W, H, chapter, seed, v: TERRAIN_VERSION, type, elev, height, trees, rocks };
  finalizeTerrainSurface(terrain);
  return terrain;
}

function cellSlope(elev, W, H, x, z) {
  const e = elev[idx(W, x, z)];
  let maxD = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx;
    const nz = z + dz;
    if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
    maxD = Math.max(maxD, Math.abs(elev[idx(W, nx, nz)] - e));
  }
  return maxD;
}

function nearWater(type, W, H, x, z, r = 1) {
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      if (type[idx(W, nx, nz)] === TILE.WATER) return true;
    }
  }
  return false;
}

function inPad(chapter, x, z) {
  return chapter === 'lab' && x >= 2 && x <= 23 && z >= 1 && z <= 14;
}

/** 烘焙 biome / decor / cliffs（可在 clearPad、ensureAccess 后再次调用） */
export function finalizeTerrainSurface(terrain) {
  if (!terrain?.elev || !terrain?.type) return terrain;
  const { W, H, type, elev, chapter, seed } = terrain;
  const biome = new Uint8Array(W * H);
  const decor = [];
  const cliffs = [];
  const detail = []; // 草丛/碎石实例点

  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = idx(W, x, z);
      const t = type[i];
      const e = elev[i];
      const slope = cellSlope(elev, W, H, x, z);
      let b = BIOME.GRASS;
      if (t === TILE.WATER) b = BIOME.WATER;
      else if (nearWater(type, W, H, x, z, 1)) b = BIOME.SHORE;
      else if (t === TILE.FOREST) b = BIOME.MOSS;
      else if (t === TILE.BLOCK || slope > CLIFF_THRESHOLD * 0.85 || e > HEIGHT_SCALE * 0.72) b = BIOME.ROCK;
      else if (Math.hypot(x - 9, z - 30) < 5.2) b = BIOME.PATH;
      else if (inPad(chapter, x, z)) b = BIOME.GRASS;
      else if (e < 0.22 && slope < 0.18) b = BIOME.GRASS;
      else if (e > 0.45 || slope > 0.28) b = BIOME.DIRT;
      else b = BIOME.GRASS;
      biome[i] = b;
    }
  }
  terrain.biome = biome;

  // —— 悬崖边：邻格高差超阈值 ——
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      if (type[idx(W, x, z)] === TILE.WATER) continue;
      const e0 = elev[idx(W, x, z)];
      // +X 边
      if (x + 1 < W && type[idx(W, x + 1, z)] !== TILE.WATER) {
        const e1 = elev[idx(W, x + 1, z)];
        const d = e0 - e1;
        if (Math.abs(d) >= CLIFF_THRESHOLD) {
          const highIsLeft = d > 0;
          cliffs.push({
            x: x + 1,
            z: z + 0.5,
            axis: 'x',
            elevTop: Math.max(e0, e1),
            elevBase: Math.min(e0, e1),
            facing: highIsLeft ? 1 : -1,
          });
        }
      }
      // +Z 边
      if (z + 1 < H && type[idx(W, x, z + 1)] !== TILE.WATER) {
        const e1 = elev[idx(W, x, z + 1)];
        const d = e0 - e1;
        if (Math.abs(d) >= CLIFF_THRESHOLD) {
          const highIsSouth = d > 0;
          cliffs.push({
            x: x + 0.5,
            z: z + 1,
            axis: 'z',
            elevTop: Math.max(e0, e1),
            elevBase: Math.min(e0, e1),
            facing: highIsSouth ? 1 : -1,
          });
        }
      }
    }
  }
  terrain.cliffs = cliffs;

  // —— 装饰物：树变体 / 石 / 灌木 / 岩洞 ——
  const trees = terrain.trees || [];
  for (let i = 0; i < trees.length; i++) {
    const tr = trees[i];
    const r = mulberry(seed + 33000 + i * 17);
    const kind = r < 0.12 ? 'dead' : r < 0.55 ? 'pine' : 'broadleaf';
    decor.push({
      id: `tree_${i}`,
      kind,
      x: tr.x,
      z: tr.z,
      y: tr.y != null ? tr.y : elev[idx(W, Math.floor(tr.x), Math.floor(tr.z))],
      rot: mulberry(seed + 34000 + i) * Math.PI * 2,
      scale: 0.85 + mulberry(seed + 35000 + i) * 0.45,
      block: false,
    });
  }

  const rocks = terrain.rocks || [];
  for (let i = 0; i < rocks.length; i++) {
    const rk = rocks[i];
    decor.push({
      id: `rock_${i}`,
      kind: 'rock_big',
      x: rk.x,
      z: rk.z,
      y: rk.y != null ? rk.y : elev[idx(W, Math.floor(rk.x), Math.floor(rk.z))],
      rot: mulberry(seed + 36000 + i) * Math.PI * 2,
      scale: 0.9 + (rk.h || 1) * 0.15,
      block: true,
    });
  }

  // 额外散石 / 尖岩 / 灌木
  let decorN = 0;
  for (let k = 0; k < 55; k++) {
    const x = Math.floor(1 + mulberry(seed + 40000 + k) * (W - 2));
    const z = Math.floor(1 + mulberry(seed + 41000 + k) * (H - 2));
    if (Math.hypot(x - 9, z - 30) < 5.5) continue;
    if (inPad(chapter, x, z)) continue;
    const i = idx(W, x, z);
    if (type[i] === TILE.WATER) continue;
    const slope = cellSlope(elev, W, H, x, z);
    const r = mulberry(seed + 42000 + k);
    if (type[i] === TILE.FOREST && r < 0.55) {
      decor.push({
        id: `bush_${decorN++}`,
        kind: 'bush',
        x: x + 0.3 + mulberry(seed + k) * 0.4,
        z: z + 0.3 + mulberry(seed + k + 3) * 0.4,
        y: elev[i],
        rot: r * 6,
        scale: 0.7 + r * 0.5,
        block: false,
      });
    } else if (biome[i] === BIOME.ROCK || slope > 0.35) {
      const kind = r < 0.35 ? 'rock_spire' : 'rock_small';
      decor.push({
        id: `stone_${decorN++}`,
        kind,
        x: x + 0.5,
        z: z + 0.5,
        y: elev[i],
        rot: r * 6,
        scale: 0.75 + r * 0.5,
        block: kind === 'rock_spire',
      });
    } else if (biome[i] === BIOME.DIRT && r > 0.72) {
      decor.push({
        id: `stone_${decorN++}`,
        kind: 'rock_small',
        x: x + 0.5,
        z: z + 0.5,
        y: elev[i],
        rot: r * 6,
        scale: 0.6 + r * 0.35,
        block: false,
      });
    }
  }

  // 岩洞：高崖脚限量
  let caves = 0;
  for (let k = 0; k < cliffs.length && caves < 4; k++) {
    const c = cliffs[k];
    if (c.elevTop - c.elevBase < 0.55) continue;
    if (mulberry(seed + 50000 + k) < 0.35) continue;
    const cx = c.axis === 'x' ? c.x - c.facing * 0.55 : c.x;
    const cz = c.axis === 'z' ? c.z - c.facing * 0.55 : c.z;
    if (Math.hypot(cx - 9, cz - 30) < 8) continue;
    if (inPad(chapter, Math.floor(cx), Math.floor(cz))) continue;
    // cave opening faces downhill (low side)
    const faceRot = c.axis === 'x'
      ? (c.facing > 0 ? Math.PI : 0)
      : (c.facing > 0 ? Math.PI / 2 : -Math.PI / 2);
    decor.push({
      id: `cave_${caves++}`,
      kind: 'cave',
      x: cx,
      z: cz,
      y: c.elevBase,
      rot: faceRot,
      scale: 0.95 + mulberry(seed + 51000 + k) * 0.25,
      block: true,
    });
  }

  // 草丛 / 碎石实例
  for (let k = 0; k < 120; k++) {
    const x = 1 + mulberry(seed + 60000 + k) * (W - 2);
    const z = 1 + mulberry(seed + 61000 + k) * (H - 2);
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (inPad(chapter, ix, iz)) continue;
    if (Math.hypot(ix - 9, iz - 30) < 4) continue;
    const i = idx(W, ix, iz);
    if (type[i] === TILE.WATER || type[i] === TILE.BLOCK) continue;
    const b = biome[i];
    if (b === BIOME.GRASS || b === BIOME.MOSS) {
      detail.push({
        kind: 'grass',
        x,
        z,
        y: elev[i],
        rot: mulberry(seed + 62000 + k) * Math.PI * 2,
        scale: 0.7 + mulberry(seed + 63000 + k) * 0.7,
      });
    } else if (b === BIOME.DIRT || b === BIOME.SHORE || b === BIOME.ROCK) {
      if (mulberry(seed + 64000 + k) > 0.45) {
        detail.push({
          kind: 'pebble',
          x,
          z,
          y: elev[i],
          rot: mulberry(seed + 65000 + k) * Math.PI * 2,
          scale: 0.6 + mulberry(seed + 66000 + k) * 0.8,
        });
      }
    }
  }

  terrain.decor = decor;
  terrain.detail = detail;
  return terrain;
}

/** 河心到孤岛的连续水域走廊（可在 ensureAccess 之后再次调用） */
function carveBoatChannel(type, elev, W, H, icx = 40, icz = 16, ir = 4.3) {
  for (let x = 27; x <= 36; x++) {
    for (let z = 14; z <= 20; z++) {
      const d = Math.hypot(x + 0.5 - icx, z + 0.5 - icz);
      if (d <= ir + 0.05) continue; // 保留孤岛陆地
      const i = idx(W, x, z);
      type[i] = TILE.WATER;
      elev[i] = 0.02;
    }
  }
  // 船坞外侧泊位：保证下水点是水
  for (let z = 16; z <= 20; z++) {
    for (let x = 27; x <= 29; x++) {
      const i = idx(W, x, z);
      type[i] = TILE.WATER;
      elev[i] = 0.02;
    }
  }
}

export function ensureBoatChannel(terrain) {
  if (!terrain?.type) return;
  if (terrain.chapter === 'lab') {
    carveBoatChannel(terrain.type, terrain.elev, terrain.W, terrain.H);
  } else if (terrain.chapter === 1) {
    const { W, H, type, elev, height } = terrain;
    // 泊位贴缩放后的正式河西岸（默认锚点 28→28*W/48），勿再凿旧 x=25–30 假河
    const ax = Number.isFinite(terrain.riverAx)
      ? terrain.riverAx
      : Math.round(28 * (W / 48));
    const sx = W / 48;
    const sz = H / 36;
    const z0 = Math.max(0, Math.floor(14 * sz));
    const z1 = Math.min(H - 1, Math.ceil(20 * sz));
    const x0 = Math.max(0, Math.floor(ax - 3.2 * sx));
    const x1 = Math.min(W - 1, Math.ceil(ax + 1.6));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const i = z * W + x;
        type[i] = TILE.WATER;
        elev[i] = 0.02;
        if (height) height[i] = 0;
      }
    }
  } else return;
  if (terrain.height) {
    for (let i = 0; i < terrain.type.length; i++) {
      if (terrain.type[i] === TILE.WATER) terrain.height[i] = 0;
    }
  }
}

export function ensureAccess(terrain, points = [], radius = 2) {
  if (!terrain?.elev) return;
  const { W, H, type, elev, height } = terrain;
  for (const p of points) {
    if (!p) continue;
    flattenDisk(elev, W, H, p.x, p.z, radius + 0.5, 0.1, 0.9);
    const cx = Math.floor(p.x);
    const cz = Math.floor(p.z);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius) continue;
        const x = cx + dx;
        const z = cz + dz;
        if (x < 0 || z < 0 || x >= W || z >= H) continue;
        const i = idx(W, x, z);
        // 不把已有水域 / 阻挡填成陆地，否则船坞航道与关卡门会被垫平
        if (type[i] === TILE.WATER || type[i] === TILE.BLOCK) continue;
        type[i] = TILE.LAND;
        height[i] = Math.min(height[i], 1);
      }
    }
  }
}

export function stampProps(terrain, props = []) {
  if (!terrain?.elev) return;
  const { W, H, type, elev, height } = terrain;
  for (const p of props) {
    if (p.visualOnly || p.type === 'building_vis') continue;
    const x = Math.floor(p.x);
    const z = Math.floor(p.z);
    if (x < 0 || z < 0 || x >= W || z >= H) continue;
    const i = idx(W, x, z);
    type[i] = TILE.BLOCK;
    elev[i] = Math.max(elev[i], p.type === 'wall' ? 0.7 : 0.35);
    height[i] = Math.max(height[i], p.type === 'wall' ? 2 : 1);
    if (p.type === 'building' || p.type === 'tower') {
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const j = idx(W, nx, nz);
        if (type[j] !== TILE.WATER) type[j] = TILE.BLOCK;
      }
    }
  }
}

export function tileAt(terrain, x, z) {
  if (!terrain?.type) return TILE.LAND;
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  if (ix < 0 || iz < 0 || ix >= terrain.W || iz >= terrain.H) return TILE.BLOCK;
  return terrain.type[idx(terrain.W, ix, iz)] ?? TILE.LAND;
}

/** 单元格中心高度（世界 Y） */
export function cellElev(terrain, ix, iz) {
  if (!terrain?.elev) return 0;
  if (ix < 0 || iz < 0 || ix >= terrain.W || iz >= terrain.H) return 0;
  return terrain.elev[idx(terrain.W, ix, iz)] || 0;
}

/**
 * 网格角点高度：邻接单元格平均 → 地块之间自然斜坡衔接
 * 角点坐标范围 x∈[0,W], z∈[0,H]
 */
export function cornerElev(terrain, x, z) {
  if (!terrain?.elev) return 0;
  const { W, H, elev } = terrain;
  let sum = 0;
  let n = 0;
  for (const [cx, cz] of [[x - 1, z - 1], [x, z - 1], [x - 1, z], [x, z]]) {
    if (cx < 0 || cz < 0 || cx >= W || cz >= H) continue;
    sum += elev[idx(W, cx, cz)];
    n++;
  }
  return n ? sum / n : 0;
}

/** 单位脚下：双线性采样连续高度 */
export function heightAt(terrain, x, z) {
  if (!terrain?.elev) return 0;
  const { W, H } = terrain;
  const xc = clamp(x, 0, W - 1.001);
  const zc = clamp(z, 0, H - 1.001);
  const x0 = Math.floor(xc);
  const z0 = Math.floor(zc);
  const tx = xc - x0;
  const tz = zc - z0;
  const e00 = cellElev(terrain, x0, z0);
  const e10 = cellElev(terrain, Math.min(W - 1, x0 + 1), z0);
  const e01 = cellElev(terrain, x0, Math.min(H - 1, z0 + 1));
  const e11 = cellElev(terrain, Math.min(W - 1, x0 + 1), Math.min(H - 1, z0 + 1));
  return e00 * (1 - tx) * (1 - tz) + e10 * tx * (1 - tz) + e01 * (1 - tx) * tz + e11 * tx * tz;
}

export function isWalkable(terrain, x, z, unit = null) {
  const t = tileAt(terrain, x, z);
  // 小船等：只走水域
  if (unit?.waterOnly || unit?.vehicleType === 'boat') {
    return t === TILE.WATER;
  }
  if (t === TILE.WATER) return !!(unit && unit.amphibious);
  if (t === TILE.FOREST || t === TILE.BLOCK) return false;
  return true;
}

export function resolveMove(terrain, x, z, nx, nz, unit) {
  if (isWalkable(terrain, nx, nz, unit)) return { x: nx, z: nz };
  // 寻路主导绕行；此处仅作硬阻挡，不再轴向贴墙滑行
  return { x, z };
}

function cellWalkable(terrain, ix, iz, unit) {
  if (!terrain || ix < 0 || iz < 0 || ix >= terrain.W || iz >= terrain.H) return false;
  return isWalkable(terrain, ix + 0.5, iz + 0.5, unit);
}

/** 线段可视：采样检查是否可直达（用于路径拉直） */
export function hasLineOfSight(terrain, x0, z0, x1, z1, unit = null) {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  if (dist < 1e-4) return true;
  const steps = Math.max(2, Math.ceil(dist * 3));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(terrain, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, unit)) return false;
  }
  return true;
}

function smoothPath(terrain, pts, unit) {
  if (!pts || pts.length <= 2) return pts || [];
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1) {
      if (hasLineOfSight(terrain, pts[i].x, pts[i].z, pts[j].x, pts[j].z, unit)) break;
      j--;
    }
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/**
 * 网格寻路（四向 BFS + 视线拉直）：绕开森林/岩块/不可走水域。
 * 若目标不可达或落在阻挡上，走到离目标最近的可到达格（阻挡边缘）。
 * @returns {{x:number,z:number}[]}
 */
export function findPath(terrain, sx, sz, gx, gz, unit = null) {
  if (!terrain?.type) {
    return [{ x: gx, z: gz }];
  }
  const { W, H } = terrain;
  const six = clamp(Math.floor(sx), 0, W - 1);
  const siz = clamp(Math.floor(sz), 0, H - 1);
  const gix = clamp(Math.floor(gx), 0, W - 1);
  const giz = clamp(Math.floor(gz), 0, H - 1);

  let startIx = six;
  let startIz = siz;
  if (!cellWalkable(terrain, startIx, startIz, unit)) {
    let found = false;
    for (let r = 1; r <= 3 && !found; r++) {
      for (let dz = -r; dz <= r && !found; dz++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          const nx = six + dx;
          const nz = siz + dz;
          if (cellWalkable(terrain, nx, nz, unit)) {
            startIx = nx; startIz = nz; found = true;
          }
        }
      }
    }
    if (!found) return [{ x: sx, z: sz }];
  }

  const goalWalk = cellWalkable(terrain, gix, giz, unit);
  const startId = startIz * W + startIx;
  const goalId = giz * W + gix;
  const parent = new Int32Array(W * H);
  parent.fill(-1);
  const seen = new Uint8Array(W * H);
  const open = [startId];
  seen[startId] = 1;
  let bestId = startId;
  let bestGoalDist = Math.hypot((startIx + 0.5) - gx, (startIz + 0.5) - gz);
  let reachedGoal = false;
  const NEI4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  for (let qi = 0; qi < open.length; qi++) {
    const id = open[qi];
    const ix = id % W;
    const iz = (id / W) | 0;
    const dGoal = Math.hypot((ix + 0.5) - gx, (iz + 0.5) - gz);
    if (dGoal < bestGoalDist) {
      bestGoalDist = dGoal;
      bestId = id;
    }
    if (goalWalk && id === goalId) {
      reachedGoal = true;
      bestId = id;
      break;
    }
    for (const [dx, dz] of NEI4) {
      const nx = ix + dx;
      const nz = iz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const nid = nz * W + nx;
      if (seen[nid]) continue;
      if (!cellWalkable(terrain, nx, nz, unit)) continue;
      seen[nid] = 1;
      parent[nid] = id;
      open.push(nid);
    }
  }

  // 目标格不可走或不可达：在已探索可达集中取离目标最近者（阻挡边缘）
  if (!reachedGoal) {
    for (let i = 0; i < open.length; i++) {
      const id = open[i];
      const ix = id % W;
      const iz = (id / W) | 0;
      const dGoal = Math.hypot((ix + 0.5) - gx, (iz + 0.5) - gz);
      if (dGoal < bestGoalDist) {
        bestGoalDist = dGoal;
        bestId = id;
      }
    }
  }

  const cells = [];
  let cur = bestId;
  while (cur >= 0) {
    cells.push({ ix: cur % W, iz: (cur / W) | 0 });
    if (cur === startId) break;
    cur = parent[cur];
  }
  cells.reverse();
  if (!cells.length) return [{ x: sx, z: sz }];

  const pts = cells.map((c, i) => {
    if (i === cells.length - 1 && reachedGoal && goalWalk) {
      return {
        x: clamp(gx, c.ix + 0.15, c.ix + 0.85),
        z: clamp(gz, c.iz + 0.15, c.iz + 0.85),
      };
    }
    return { x: c.ix + 0.5, z: c.iz + 0.5 };
  });
  pts[0] = { x: sx, z: sz };
  return smoothPath(terrain, pts, unit);
}

export function serializeTerrain(terrain) {
  if (!terrain) return null;
  return {
    W: terrain.W,
    H: terrain.H,
    chapter: terrain.chapter,
    seed: terrain.seed,
    v: terrain.v || TERRAIN_VERSION,
    type: Array.from(terrain.type),
    elev: Array.from(terrain.elev || []),
    height: Array.from(terrain.height),
    trees: terrain.trees,
    rocks: terrain.rocks,
    biome: terrain.biome ? Array.from(terrain.biome) : null,
    decor: terrain.decor || [],
    cliffs: terrain.cliffs || [],
    detail: terrain.detail || [],
  };
}

export function deserializeTerrain(data) {
  if (!data) return null;
  const elev = data.elev?.length
    ? Float32Array.from(data.elev)
    : Float32Array.from((data.height || []).map((h) => (h || 0) * 0.45));
  const terrain = {
    W: data.W,
    H: data.H,
    chapter: data.chapter,
    seed: data.seed,
    v: data.v || 1,
    type: Uint8Array.from(data.type),
    elev,
    height: Uint8Array.from(data.height || []),
    trees: data.trees || [],
    rocks: data.rocks || [],
    biome: data.biome ? Uint8Array.from(data.biome) : null,
    decor: data.decor || [],
    cliffs: data.cliffs || [],
    detail: data.detail || [],
  };
  if (!terrain.biome || !terrain.decor?.length) finalizeTerrainSurface(terrain);
  return terrain;
}

export function lightingForDay(dayTime) {
  const f = dayFactor(dayTime);
  const phase = dayPhase(dayTime);
  const sunWarm = 0xffe2b0;
  const moonCool = 0xb8c8ff; // 月光冷银蓝
  const lerpHex = (a, b, t) => {
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return (r << 16) | (g << 8) | bl;
  };
  // 夜晚：地形可偏暗，但环境光足够托起角色/建筑色块（角色另有专属补光）
  const isNight = phase === 'night';
  const isTwilight = phase === 'dawn' || phase === 'dusk';
  const moon = isNight ? 1 : (isTwilight ? 0.55 : 0);
  const bright = Math.max(f, moon * 0.7);
  return {
    phase,
    factor: f,
    moon,
    sunColor: isNight ? moonCool : lerpHex(moonCool, sunWarm, f),
    sunIntensity: isNight ? 0.95 : (0.55 + f * 1.25),
    hemiSky: isNight ? 0x5a6c9a : lerpHex(0x243048, 0xd7ecff, f),
    hemiGround: isNight ? 0x1c2438 : lerpHex(0x0c1018, 0x4a3520, f),
    hemiIntensity: isNight ? 0.95 : (0.42 + f * 0.95),
    clear: isNight ? 0x141e32 : lerpHex(0x0a1018, 0x152018, Math.min(1, f + 0.15)),
    fogNear: isNight ? 26 : (18 + f * 16),
    fogFar: isNight ? 68 : (48 + f * 36),
    fillIntensity: isNight ? 0.7 : (0.18 + f * 0.4),
    fillColor: isNight ? 0x8a9ad0 : (isTwilight ? 0x6677aa : 0x88aacc),
    // 仅作用于单位层的角色补光强度
    entityBoost: isNight ? 1.05 : (isTwilight ? 0.35 : 0.12),
    entityBoostColor: isNight ? 0xe8eeff : 0xfff2dd,
    bright,
  };
}
