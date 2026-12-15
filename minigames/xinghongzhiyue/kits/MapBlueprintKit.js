/**
 * MapBlueprint helpers: regions, barriers, stage-open validation, entity build.
 */
import * as Terrain from './TerrainKit.js';

/** 正式章默认平面拉宽系数（高度不跟乘）。W1：相对 E1 的 1.75 再 ×2 → 3.5 */
export const MAP_EXPAND_S = 3.5;

function sc(n, S, o) {
  return o + (Number(n) - o) * S;
}

function scaleXZ(obj, S, ox, oz) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj };
  if (obj.x != null) out.x = sc(obj.x, S, ox);
  if (obj.z != null) out.z = sc(obj.z, S, oz);
  if (obj.homeX != null) out.homeX = sc(obj.homeX, S, ox);
  if (obj.homeZ != null) out.homeZ = sc(obj.homeZ, S, oz);
  return out;
}

function scaleRect(rect, S, ox, oz) {
  if (!rect) return rect;
  return {
    x0: sc(rect.x0, S, ox),
    z0: sc(rect.z0, S, oz),
    x1: sc(rect.x1, S, ox),
    z1: sc(rect.z1, S, oz),
  };
}

/** 对正式章蓝图做平面等比放大；幂等（已缩放则直接返回） */
export function scaleBlueprint(bp, S = MAP_EXPAND_S, origin = null) {
  if (!bp) return bp;
  const factor = bp.expandS != null ? bp.expandS : S;
  if (!factor || factor === 1) return bp;
  if (bp._scaledS === factor) return bp;
  const ox = origin?.x ?? bp.origin?.x ?? 0;
  const oz = origin?.z ?? bp.origin?.z ?? 0;
  const size = bp.size || { W: 48, H: 36 };
  const scaled = {
    ...bp,
    _scaledS: factor,
    expandS: factor,
    origin: { x: ox, z: oz },
    size: {
      W: Math.max(16, Math.round(sc(size.W, factor, ox))),
      H: Math.max(16, Math.round(sc(size.H, factor, oz))),
    },
    regions: (bp.regions || []).map((r) => ({
      ...r,
      spawnHint: r.spawnHint ? scaleXZ(r.spawnHint, factor, ox, oz) : r.spawnHint,
      poly: (r.poly || []).map(([x, z]) => [sc(x, factor, ox), sc(z, factor, oz)]),
    })),
    barriers: (bp.barriers || []).map((b) => ({
      ...b,
      anchor: b.anchor ? scaleXZ(b.anchor, factor, ox, oz) : b.anchor,
      rect: b.rect ? scaleRect(b.rect, factor, ox, oz) : b.rect,
      passage: b.passage ? scaleRect(b.passage, factor, ox, oz) : b.passage,
      thickenZ: b.thickenZ != null ? Math.max(1, Math.round(b.thickenZ * Math.min(2, factor))) : b.thickenZ,
      thickenX: b.thickenX != null ? Math.max(1, Math.round(b.thickenX * Math.min(2, factor))) : b.thickenX,
      endWings: b.endWings
        ? {
          ...b.endWings,
          depth: Math.max(1, Math.round((b.endWings.depth || 1) * Math.min(2, factor))),
          width: Math.max(1, Math.round((b.endWings.width || 1) * Math.min(2, factor))),
        }
        : b.endWings,
    })),
    stages: (bp.stages || []).map((st) => ({
      ...st,
      goals: (st.goals || []).map((g) => scaleXZ(g, factor, ox, oz)),
    })),
    sideContent: (bp.sideContent || []).map((s) => scaleXZ(s, factor, ox, oz)),
    sidePockets: (bp.sidePockets || []).map((p) => ({
      ...scaleXZ(p, factor, ox, oz),
      spawnPoints: (p.spawnPoints || []).map((pt) => scaleXZ(pt, factor, ox, oz)),
    })),
    springHints: (bp.springHints || []).map((s) => scaleXZ(s, factor, ox, oz)),
    cliffBands: (bp.cliffBands || []).map((c) => ({
      ...c,
      polyline: (c.polyline || []).map(([x, z]) => [sc(x, factor, ox), sc(z, factor, oz)]),
      safePoint: c.safePoint ? scaleXZ(c.safePoint, factor, ox, oz) : c.safePoint,
    })),
    entities: bp.entities ? {
      interactives: (bp.entities.interactives || []).map((it) => scaleXZ(it, factor, ox, oz)),
      pickups: (bp.entities.pickups || []).map((p) => scaleXZ(p, factor, ox, oz)),
      props: (bp.entities.props || []).map((p) => scaleXZ(p, factor, ox, oz)),
      enemies: (bp.entities.enemies || []).map((e) => ({
        ...scaleXZ(e, factor, ox, oz),
        extra: e.extra ? scaleXZ(e.extra, factor, ox, oz) : e.extra,
      })),
    } : bp.entities,
  };
  return scaled;
}

export function pointInPoly(x, z, poly) {
  if (!poly?.length) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = ((zi > z) !== (zj > z))
      && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function regionAt(x, z, blueprint) {
  for (const r of blueprint?.regions || []) {
    if (pointInPoly(x, z, r.poly)) return r.id;
  }
  return null;
}

/** 已解锁屏障的门洞/桥面：即使落在两块区域多边形缝隙里也算开放 */
function inUnlockedPassage(x, z, flags, blueprint) {
  for (const b of blueprint?.barriers || []) {
    if (!b.unlockFlag || !flags[b.unlockFlag]) continue;
    const pass = b.passage || b.rect;
    if (!pass) continue;
    // 略放大，覆盖桥面两侧站位与多边形接缝
    if (x >= pass.x0 - 0.75 && x <= pass.x1 + 0.75
      && z >= pass.z0 - 0.75 && z <= pass.z1 + 0.75) {
      return true;
    }
  }
  return false;
}

/** 当前旗帜下是否已整章区域全开（通关刷本 / 章末） */
export function allRegionsOpen(flags = {}, blueprint) {
  if (!blueprint?.regions?.length) return true;
  if (flags.instanceCleared) return true;
  const open = openRegionsFor(flags, blueprint);
  return open.length >= blueprint.regions.length;
}

/** 逻辑隔离：坐标是否落在当前阶段已开放区域并集内 */
export function isOpenAt(x, z, flags = {}, blueprint) {
  if (!blueprint?.regions?.length) return true;
  // 通关章全开：不再用多边形缝做软隔离
  if (allRegionsOpen(flags, blueprint)) return true;
  const open = new Set(openRegionsFor(flags, blueprint));
  const rid = regionAt(x, z, blueprint);
  if (rid) return open.has(rid);
  // 吊桥/雾门解锁后门洞常落在两区多边形夹缝，必须放行，否则空气墙把人从桥上弹回
  if (inUnlockedPassage(x, z, flags, blueprint)) return true;
  // 区域外荒野：贴着开放区边缘仍算可走（防多边形锯齿误伤）
  for (const r of blueprint.regions) {
    if (!open.has(r.id)) continue;
    if (distToPoly(x, z, r.poly) <= 1.35) return true;
  }
  return false;
}

function distToPoly(x, z, poly) {
  if (pointInPoly(x, z, poly)) return 0;
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, z1] = poly[j];
    const [x2, z2] = poly[i];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len2 = dx * dx + dz * dz || 1e-9;
    let t = ((x - x1) * dx + (z - z1) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx;
    const pz = z1 + t * dz;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

/** 空气墙推回点：沿闯入方向退一小段，落回已开放区 */
export function softWallPushback(x, z, flags = {}, blueprint, lastOpen = null) {
  const spawn = openSpawnHint(flags, blueprint);
  const anchor = (lastOpen && isOpenAt(lastOpen.x, lastOpen.z, flags, blueprint))
    ? lastOpen
    : spawn;
  if (!anchor) return { x, z };
  const dx = anchor.x - x;
  const dz = anchor.z - z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) return { x: anchor.x, z: anchor.z };
  // 往后走 1.6～2.8 格；若仍在禁区则直接回到锚点
  const step = Math.min(2.8, Math.max(1.6, d * 0.55));
  let tx = x + (dx / d) * step;
  let tz = z + (dz / d) * step;
  if (!isOpenAt(tx, tz, flags, blueprint)) {
    tx = anchor.x;
    tz = anchor.z;
  }
  return { x: tx, z: tz };
}

export function openSpawnHint(flags = {}, blueprint) {
  const open = openRegionsFor(flags, blueprint);
  for (const id of open) {
    const r = (blueprint?.regions || []).find((x) => x.id === id);
    if (r?.spawnHint) return { x: r.spawnHint.x, z: r.spawnHint.z };
  }
  return null;
}

/** Cumulative open regions from stage unlock chain (barrier unlock flags). */
export function openRegionsFor(flags = {}, blueprint) {
  const regions = blueprint?.regions || [];
  const stages = blueprint?.stages || [];
  if (!stages.length) {
    return regions[0] ? [regions[0].id] : [];
  }
  if (flags.instanceCleared) return regions.map((r) => r.id);
  const allFlag = blueprint.allOpenFlag
    || (blueprint.id === 'formal_ch1' ? 'ch1Done'
      : blueprint.id === 'formal_ch2' ? 'ch2Done'
        : blueprint.id === 'formal_ch3' ? 'ch3Done'
          : blueprint.id === 'formal_ch4' ? 'ch4Done' : null);
  if (allFlag && flags[allFlag]) return regions.map((r) => r.id);
  // 击杀章末头目也可视为全开（兼容旧测试）
  if (blueprint.id === 'formal_ch1' && flags.boss1) return regions.map((r) => r.id);
  if (blueprint.id === 'formal_ch2' && flags.boss2) return regions.map((r) => r.id);
  if (blueprint.id === 'formal_ch3' && flags.boss3) return regions.map((r) => r.id);
  if (blueprint.id === 'formal_ch4' && flags.boss4) return regions.map((r) => r.id);

  let open = [...(stages[0].openRegions || [])];
  for (let i = 0; i < stages.length - 1; i++) {
    const st = stages[i];
    const barrier = (blueprint.barriers || []).find((b) => b.id === st.unlockOnClear);
    if (!barrier || !flags[barrier.unlockFlag]) break;
    open = [...(stages[i + 1].openRegions || open)];
  }
  return open;
}

function barrierCells(b) {
  if (b.cells?.length) return b.cells;
  if (!b.rect) return [];
  const out = [];
  const x0 = Math.floor(b.rect.x0);
  const z0 = Math.floor(b.rect.z0);
  const x1 = Math.ceil(b.rect.x1);
  const z1 = Math.ceil(b.rect.z1);
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) out.push({ x, z });
  }
  return out;
}

function stampCliffCell(terrain, x, z, elevMin = 1.05) {
  const { W, H, type, elev, height } = terrain;
  if (x < 0 || z < 0 || x >= W || z >= H) return;
  const i = z * W + x;
  if (type[i] === Terrain.TILE.WATER) return;
  type[i] = Terrain.TILE.BLOCK;
  elev[i] = Math.max(elev[i], elevMin);
  if (height) height[i] = Math.max(height[i] || 0, 3);
}

function stampFloodCell(terrain, x, z) {
  const { W, H, type, elev, height } = terrain;
  if (x < 0 || z < 0 || x >= W || z >= H) return;
  const i = z * W + x;
  type[i] = Terrain.TILE.WATER;
  elev[i] = 0.02;
  if (height) height[i] = 0;
}

function inPassage(b, x, z) {
  const p = b.passage;
  if (!p) return false;
  return x >= Math.floor(p.x0) && x <= Math.ceil(p.x1)
    && z >= Math.floor(p.z0) && z <= Math.ceil(p.z1);
}

/** 门墙左右端头向村内回弯，堵住贴边绕坡 */
function stampEndWings(terrain, b, elevMin) {
  const wings = b.endWings;
  const rect = b.rect;
  if (!wings || !rect) return;
  const depth = Math.max(1, wings.depth | 0);
  const width = Math.max(1, wings.width | 0);
  const rx0 = Math.floor(rect.x0);
  const rx1 = Math.ceil(rect.x1);
  const z1 = Math.floor(rect.z0) - 1;
  const z0 = Math.floor(rect.z0) - depth;
  for (let z = z0; z <= z1; z++) {
    for (let x = rx0; x < rx0 + width; x++) stampCliffCell(terrain, x, z, elevMin);
    for (let x = rx1 - width + 1; x <= rx1; x++) stampCliffCell(terrain, x, z, elevMin);
  }
}

/** Stamp BLOCK cliffs on barriers. Unlocked + passage：保留侧墙，门洞留给 clearBarrier。 */
export function applyBarriers(terrain, blueprint, flags = {}) {
  if (!terrain?.type || !blueprint?.barriers) return terrain;
  for (const b of blueprint.barriers) {
    if (b.kind === 'river') continue;
    const unlocked = !!flags[b.unlockFlag];
    // 无 passage 的隔断：解锁后整段不盖（由 clearBarrier 全开）
    if (unlocked && !b.passage) continue;
    // 淹水隔断：锁定时铺 WATER，解锁后门洞由 clearBarrier 抽干
    if (b.kind === 'flood') {
      if (unlocked) continue;
      for (const { x, z } of barrierCells(b)) stampFloodCell(terrain, x, z);
      continue;
    }
    const elevMin = (b.kind === 'rockfall' || b.kind === 'fog_wall' || b.kind === 'elevator') ? 1.15 : 1.05;
    // thickenDir: 只向外加厚，避免把门前互动区也封死
    const thickZ = b.thickenZ != null ? b.thickenZ : (b.kind === 'gate' || b.kind === 'seal' || b.kind === 'cage' ? 1 : 0);
    const thickX = b.thickenX != null ? b.thickenX : 0;
    for (const { x, z } of barrierCells(b)) {
      if (unlocked && inPassage(b, x, z)) continue;
      stampCliffCell(terrain, x, z, elevMin);
      if (thickZ !== 0) stampCliffCell(terrain, x, z + thickZ, elevMin - 0.05);
      if (thickX !== 0) stampCliffCell(terrain, x + thickX, z, elevMin - 0.05);
      if (b.kind === 'rockfall' || b.kind === 'bridge') {
        // 只向未开放侧（+Z 北）加厚，避免把南侧互动站位封死
        stampCliffCell(terrain, x, z + 1, elevMin - 0.08);
      }
      if (b.kind === 'fog_wall' || b.kind === 'elevator') {
        stampCliffCell(terrain, x - 1, z, elevMin - 0.08);
        stampCliffCell(terrain, x + 1, z, elevMin - 0.08);
      }
    }
    // 端头回弯始终保留（开门也不拆），防止左右贴边绕出
    if (b.endWings) stampEndWings(terrain, b, elevMin);
  }
  return terrain;
}

/** Clear barrier passage (or full strip) after unlock. */
export function clearBarrier(terrain, blueprint, barrierId) {
  const b = blueprint?.barriers?.find((x) => x.id === barrierId);
  if (!b || !terrain?.type) return;
  const { W, H, type, elev, height } = terrain;
  const cells = b.passage
    ? barrierCells({ rect: b.passage })
    : barrierCells(b);
  const clearCell = (x, z) => {
    if (x < 0 || z < 0 || x >= W || z >= H) return;
    const i = z * W + x;
    // 淹水解锁必须抽干；其它隔断不改无关河面
    if (type[i] === Terrain.TILE.WATER && b.kind !== 'flood') return;
    type[i] = Terrain.TILE.LAND;
    elev[i] = 0.14;
    if (height) height[i] = 1;
    clearCliffFallAt(terrain, x, z);
  };
  for (const { x, z } of cells) {
    clearCell(x, z);
    // 清掉 passage 外围一圈（含 thicken / 悬崖 3×3 误封的门前）
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) clearCell(x + dx, z + dz);
    }
  }
  // 按接近方向再清 2～3 格，保证解锁后仍能走进门洞
  const pass = b.passage || b.rect;
  if (pass) {
    const x0 = Math.floor(pass.x0);
    const x1 = Math.ceil(pass.x1);
    const z0 = Math.floor(pass.z0);
    const z1 = Math.ceil(pass.z1);
    const approach = b.approach || 'south';
    if (approach === 'west') {
      for (let z = z0; z <= z1; z++) for (let d = 1; d <= 3; d++) clearCell(x0 - d, z);
    } else if (approach === 'north') {
      for (let x = x0; x <= x1; x++) for (let d = 1; d <= 3; d++) clearCell(x, z1 + d);
    } else if (approach === 'east') {
      for (let z = z0; z <= z1; z++) for (let d = 1; d <= 3; d++) clearCell(x1 + d, z);
    } else {
      for (let x = x0; x <= x1; x++) for (let d = 1; d <= 3; d++) clearCell(x, z0 - d);
    }
  }
}

function clearCliffFallAt(terrain, x, z) {
  const falls = terrain?.cliffFallCells;
  if (!falls?.size) return;
  falls.delete(`${Math.floor(x)},${Math.floor(z)}`);
}

function stampApproachLand(terrain, x, z) {
  const { W, H, type, elev, height } = terrain;
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  if (ix < 0 || iz < 0 || ix >= W || iz >= H) return;
  const i = iz * W + ix;
  if (type[i] === Terrain.TILE.WATER) return;
  type[i] = Terrain.TILE.LAND;
  elev[i] = 0.14;
  if (height) height[i] = 1;
  clearCliffFallAt(terrain, ix, iz);
}

/** 在门/落石/雾墙内侧铺可走接近区，保证能站到互动距离内 */
export function carveApproachPads(terrain, blueprint, flags = {}) {
  if (!terrain?.type || !blueprint?.barriers) return;
  const kinds = new Set(['gate', 'rockfall', 'fog_wall', 'bridge', 'seal', 'elevator', 'flood', 'cage']);
  for (const b of blueprint.barriers) {
    if (!kinds.has(b.kind)) continue;
    // 注意：解锁后仍要铺接近带。rebuild 时 cliff/thicken 会重新封门前，
    // clearBarrier 只清 passage 本体；若此处因 unlockFlag 跳过，雾墙西侧等入口会堵死。
    const pass = b.passage || b.rect;
    if (!pass) continue;
    const approach = b.approach || 'south';
    // 缩放后 rect 常为小数；TypedArray 不能用浮点下标，必须取整铺格
    const x0 = Math.floor(pass.x0);
    const x1 = Math.ceil(pass.x1);
    const z0 = Math.floor(pass.z0);
    const z1 = Math.ceil(pass.z1);
    // 落石会额外 stamp z±1，南侧接近带要更深，否则站不到互动半径
    const southDepth = b.kind === 'rockfall' ? 4 : 2;
    const northDepth = b.kind === 'rockfall' ? 3 : 2;
    if (approach === 'west') {
      for (let z = z0; z <= z1; z++) {
        for (let d = 1; d <= 3; d++) stampApproachLand(terrain, x0 - d, z);
      }
    } else if (approach === 'north') {
      for (let x = x0; x <= x1; x++) {
        for (let d = 1; d <= northDepth; d++) stampApproachLand(terrain, x, z1 + d);
      }
    } else {
      // 门：村在南（更小 z）；落石：南侧为已开放区
      for (let x = x0; x <= x1; x++) {
        for (let d = 1; d <= southDepth; d++) stampApproachLand(terrain, x, z0 - d);
      }
    }
  }
}

export function carveFormalRiver(terrain, blueprint) {
  if (!terrain?.type || !blueprint) return;
  const { W, H, type, elev, height } = terrain;
  const river = (blueprint.barriers || []).find((b) => b.kind === 'river');
  const ax = river?.anchor?.x ?? 28;
  terrain.riverAx = ax;
  // 河宽不跟 expandS 线性翻倍；W1 地图更大时略加宽到可辨、可泊船
  const half = 2.2;
  const x0 = Math.max(0, Math.floor(ax - half));
  const x1 = Math.min(W - 1, Math.ceil(ax + half));
  // 河道南北贯通整图，禁止绕北/绕南徒步过河（必须坐船）
  for (let z = 0; z < H; z++) {
    for (let x = x0; x <= x1; x++) {
      const i = z * W + x;
      type[i] = Terrain.TILE.WATER;
      elev[i] = 0.02;
      if (height) height[i] = 0;
    }
  }
  // 东岸渡口落脚点（不跨河，只清河东浅滩）
  const ford = (blueprint.regions || []).find((r) => r.id === 'R2_ford')?.spawnHint
    || { x: ax + 8, z: 16 };
  const fordZ0 = Math.max(0, Math.floor(ford.z - 3));
  const fordZ1 = Math.min(H - 1, Math.ceil(ford.z + 3));
  const fordX0 = Math.min(W - 1, x1 + 1);
  const fordX1 = Math.min(W - 1, Math.ceil(ford.x + 2));
  for (let z = fordZ0; z <= fordZ1; z++) {
    for (let x = fordX0; x <= fordX1; x++) {
      const i = z * W + x;
      if (type[i] === Terrain.TILE.WATER) continue;
      type[i] = Terrain.TILE.LAND;
      elev[i] = 0.08;
      if (height) height[i] = 1;
    }
  }
}

/** 悬崖折线 → 高墙 BLOCK + 外侧坠落传送带 */
export function applyCliffBands(terrain, blueprint) {
  if (!terrain?.type || !blueprint?.cliffBands?.length) return terrain;
  const { W, H, type, elev, height } = terrain;
  const fallCells = terrain.cliffFallCells || (terrain.cliffFallCells = new Set());
  for (const band of blueprint.cliffBands) {
    const poly = band.polyline || [];
    if (poly.length < 2) continue;
    const drop = band.drop != null ? band.drop : 10;
    const elevMin = 0.85 + Math.min(1.4, drop * 0.04);
    for (let i = 0; i < poly.length - 1; i++) {
      const [x0, z0] = poly[i];
      const [x1, z1] = poly[i + 1];
      const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = x0 + (x1 - x0) * t;
        const cz = z0 + (z1 - z0) * t;
        const ix = Math.round(cx);
        const iz = Math.round(cz);
        if (band.block !== false) {
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              stampCliffCell(terrain, ix + dx, iz + dz, elevMin);
            }
          }
        }
        if (band.fallTeleport !== false) {
          // 朝折线法线外侧铺一圈坠落带（仅用于真正外缘；横贯主路的折线应设 fallTeleport:false）
          const nx = -(z1 - z0);
          const nz = (x1 - x0);
          const len = Math.hypot(nx, nz) || 1;
          const fx = Math.round(cx + (nx / len) * 2.2);
          const fz = Math.round(cz + (nz / len) * 2.2);
          if (fx >= 0 && fz >= 0 && fx < W && fz < H) {
            // 跳过已是可走高地的格，避免平地误触坠崖
            const fi = fz * W + fx;
            const elevHere = elev[fi];
            if (type[fi] === Terrain.TILE.LAND && elevHere >= 0.1) continue;
            fallCells.add(`${fx},${fz}`);
            if (type[fi] !== Terrain.TILE.WATER) {
              elev[fi] = Math.min(elev[fi], 0.04);
              if (height) height[fi] = 0;
            }
          }
        }
      }
    }
  }
  return terrain;
}

/** 是否踩在悬崖坠落带上 */
export function inCliffFallCell(terrain, x, z) {
  if (!terrain?.cliffFallCells?.size) return false;
  return terrain.cliffFallCells.has(`${Math.floor(x)},${Math.floor(z)}`);
}

export function flattenRegionPads(terrain, blueprint, elevTarget = 0.14) {
  if (!terrain?.elev || !blueprint?.regions) return;
  const { W, H, elev } = terrain;
  for (const r of blueprint.regions) {
    const xs = r.poly.map((p) => p[0]);
    const zs = r.poly.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs)));
    const x1 = Math.min(W - 1, Math.ceil(Math.max(...xs)));
    const z0 = Math.max(0, Math.floor(Math.min(...zs)));
    const z1 = Math.min(H - 1, Math.ceil(Math.max(...zs)));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (!pointInPoly(x + 0.5, z + 0.5, r.poly)) continue;
        const i = z * W + x;
        elev[i] = elev[i] * 0.35 + elevTarget * 0.65;
      }
    }
  }
}

/** W1：沿区域出生点 / 屏障锚点洒路引装饰（仅视觉，不挡路） */
function seedPathDecorProps(blueprint) {
  const out = [];
  let n = 0;
  const push = (kitId, x, z, tag) => {
    if (x == null || z == null || !Number.isFinite(x) || !Number.isFinite(z)) return;
    out.push({
      id: `pathdecor_${tag}_${n++}`,
      type: 'building_vis',
      kitId,
      visualOnly: true,
      x,
      z,
    });
  };
  for (const r of blueprint?.regions || []) {
    const sh = r.spawnHint;
    if (!sh) continue;
    push('decor_lantern', sh.x + 1.4, sh.z - 0.9, r.id);
    push('decor_crates', sh.x - 1.6, sh.z + 1.1, r.id);
  }
  for (const b of blueprint?.barriers || []) {
    const a = b.anchor;
    if (!a) continue;
    // 门前略偏，避免压在 passage 正中
    const approach = b.approach || 'south';
    if (approach === 'west') push('decor_ruin', a.x - 2.2, a.z + 1.5, b.id);
    else if (approach === 'north') push('decor_tent', a.x + 1.8, a.z + 2.4, b.id);
    else push('decor_hay', a.x - 2.0, a.z - 2.2, b.id);
  }
  return out;
}

export function buildChapterMap(blueprint, helpers = {}) {
  const { makeEnemy } = helpers;
  const interactives = [];
  const pickups = [];
  const enemies = [];
  const props = [];
  const ent = blueprint.entities || {};
  for (const it of ent.interactives || []) interactives.push({ ...it });
  for (const p of ent.pickups || []) pickups.push({ ...p });
  for (const p of ent.props || []) props.push({ ...p });
  for (const p of seedPathDecorProps(blueprint)) props.push(p);
  for (const e of ent.enemies || []) {
    if (!makeEnemy) continue;
    const extra = { ...(e.extra || {}) };
    if (e.gnoll) extra.gnoll = true;
    if (e.ambush) extra.ambush = true;
    if (e.dormantUntilOpen) extra.dormantUntilOpen = true;
    if (e.specId) extra.specId = e.specId;
    enemies.push(makeEnemy(e.id, e.x, e.z, e.tier || 1, !!e.boss, extra));
  }
  return { interactives, pickups, enemies, props, blueprint };
}

/** Dev helper: goals must lie in open region union for current flags. */
export function validateGoalsInOpenRegions(blueprint, flags, goals = []) {
  const open = openRegionsFor(flags, blueprint);
  const polys = (blueprint.regions || []).filter((r) => open.includes(r.id));
  const bad = [];
  for (const g of goals) {
    const ok = polys.some((r) => pointInPoly(g.x, g.z, r.poly));
    if (!ok) bad.push(g);
  }
  return { ok: bad.length === 0, bad, open };
}

export function currentStageIndex(blueprint, flags) {
  const stages = blueprint?.stages || [];
  for (let i = stages.length - 1; i >= 0; i--) {
    const st = stages[i];
    const done = (st.goals || []).every((g) => flags[g.flag]);
    if (!done) return i;
  }
  return stages.length - 1;
}