// 实时战斗世界。坐标一律用 0..1 的归一化单位，渲染时再乘画布尺寸。
import { getArea, normalAreaOrder } from './areas.js';
import { saveJson, loadJson } from '../core/save.js';
import { resolveSpell } from './tags.js';
import { makeGear } from './gear.js';

export const PLAYER_MAX_HP = 120;
export const MANA_MAX = 100;
export const FOCUS_MAX = 60;
export const LEVEL = 1;
// 营地初始补给，后续靠区域掉落补充
export const START_MATERIALS = { iron: 3, steel: 2, frost: 0, mithril: 0, starfall: 0 };
// 人体压力上限 = 20 + 8 × 等级
export const PRESSURE_LIMIT = 20 + 8 * LEVEL;

function makeRecipe(parts) {
  return { parts: parts, spell: resolveSpell(parts) };
}

export function createInitialWorld() {
  const world = {
    mode: 'camp',
    map: MAP_POOL[0],
    walls: [],
    // 陷阱运行时由 loadMap 按当前地图重建
    traps: [],
    camera: { x: 0, y: 0, ready: false, limit: null },
    // 寻路流场摘要（只读，供调试与自测观察）
    navInfo: null,
    // 地形：已烧穿的落石墙、机关石门开关、深渊冷却、掉坑计数
    doorOpen: {},
    // 压板剩余开启时间（秒）
    plateHold: {},
    broken: {},
    brokenCount: 0,
    pitCd: 0,
    pitHits: 0,
    // 靠近落石时只提示一次，别每帧刷屏
    rockHint: false,
    // 落石开裂提示次数，避免刷屏
    rockCracks: 0,
    explore: {
      locked: false,
      roomId: null,
      roomName: '',
      roomNow: null,
      spawnRect: null,
      exitReady: false,
      rested: false,
      cleared: {},
      areas: {},
    },
    areaIndex: 0,
    area: getArea(0),
    materials: {
      iron: START_MATERIALS.iron,
      steel: START_MATERIALS.steel,
      frost: START_MATERIALS.frost,
      mithril: START_MATERIALS.mithril,
      starfall: START_MATERIALS.starfall,
    },
    unlocked: [0],
    chaptersDone: [],
    chapterCleared: 0,
    // 无尽裂缝：floor 是下次进去的层，best 是历史最高；inRift 表示当前区域来自裂缝
    rift: { floor: 1, best: 0, inRift: false, guardKilled: false, portal: null },
    stationNear: false,
    player: {
      x: 1.3,
      y: 1.62,
      r: 0.032,
      // 0 = 地面，1 = 高台；只有斜坡能上下
      level: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      mana: MANA_MAX,
      maxMana: MANA_MAX,
      focus: FOCUS_MAX,
      maxFocus: FOCUS_MAX,
      moveX: 0,
      moveY: 0,
      casting: false,
      castTimer: 0,
      castTotal: 0,
      castSpell: null,
      hurtFlash: 0,
      ward: 0,
      shell: 0,
      frenzy: 0,
      slowTimer: 0,
    },
    enemies: [],
    shots: [],
    bullets: [],
    bursts: [],
    statuses: [],
    gear: {
      staff: makeGear('iron'),
      armor: makeGear('iron'),
    },
    loadout: [
      makeRecipe({ ice: 0, fire: 2, bolt: 2, body: 0 }),
      makeRecipe({ ice: 2, fire: 1, bolt: 2, body: 0 }),
      makeRecipe({ ice: 3, fire: 1, bolt: 0, body: 0 }),
      makeRecipe({ ice: 0, fire: 0, bolt: 4, body: 0 }),
    ],
    slot: 0,
    editing: { parts: { ice: 0, fire: 2, bolt: 2, body: 0 }, order: ['fire', 'fire', 'bolt', 'bolt'], smart: true },
    drag: { active: false, from: null, to: null, x: 0, y: 0, timer: 0, duration: 0, entryCost: 0 },
    swapCd: 0,
    wave: 0,
    waveTotal: 0,
    phase: 'idle',
    logs: [],
    clock: 0,
    shake: 0,
    castCount: 0,
    swapCount: 0,
    hitCount: 0,
    overPressure: false,
    // 打击感：命中顿帧与伤害飘字
    hitStop: 0,
    floaters: [],
    floatersTotal: 0,
    // 地面区域（熔地/雷雨）与延迟命中（蓄电/冰壳）
    zones: [],
    pending: [],
    fxZones: 0,
    fxDelay: 0,
    lastSpell: null,
  };
  loadMap(world, mapForArea(world.areaIndex));
  // 出生点写在数据里，每张图的起点可以不一样
  if (world.map && world.map.start) {
    world.player.x = world.map.start.x;
    world.player.y = world.map.start.y;
  }
  applyProgress(world);
  return world;
}

export function currentSlot(world) {
  return world.loadout[world.slot] || world.loadout[0];
}

export function pressureTotal(world) {
  let sum = 0;
  for (const st of world.statuses) sum += st.pressure;
  return sum;
}

// 凝滞（置换）：最长 2.0 + 0.4 × 等级 秒，冷却 6 秒
export const SWAP_MAX_SECONDS = 2.0 + 0.4 * LEVEL;
export const SWAP_COOLDOWN = 6;
export const SWAP_ENTRY_COST = 6;

// ---------- 世界度量与地图（P0）----------
// 1 世界单位 = 272 设计像素（沿用旧竞技场高度，角色与弹道视觉大小不变）。
// P1 会把地图与相机拆到独立模块，并改为 public/data/map-*.json。
export const UNIT = 272;
export const MAP_W_PX = 1688;
export const MAP_H_PX = 780;
export const MAP_W = MAP_W_PX / UNIT;
export const MAP_H = MAP_H_PX / UNIT;
// 玩家 0.9 单位/秒 ≈ 245px/s；敌人整体抬一档，保持 1:3 左右
export const MOVE_SPEED = 0.9;
export const CAST_MOVE = 0.7;
export const ENEMY_SPEED_SCALE = 2.1;
// 相机
export const CAM_DEAD_X = 0.18;
export const CAM_DEAD_Y = 0.14;
export const CAM_LOOK_AHEAD_PX = 72;
export const CAM_DAMP = 8;

// 地图数据已搬到 public/data/map-*.json（见 src/game/mapData.js 与 loadMaps）。
// 代码里只留一张极简兜底图：只有数据文件全部载入失败时才会用到，保证还能进得去。
const FALLBACK_MAP = {
  id: '1-1',
  name: '塔基',
  bounds: { minX: 0.24, maxX: 4.4, minY: 0.24, maxY: 2.6 },
  corridors: [],
  rooms: [
    {
      id: 'hall',
      name: '塌陷厅',
      rect: { x: 0.3, y: 0.3, w: 4.1, h: 2.3 },
      encounter: true,
      spawn: { x: 0.6, y: 0.7, w: 3.4, h: 1.5 },
    },
  ],
  gate: null,
  exit: { x: 4.2, y: 1.45, r: 0.26 },
  walls: [
    { x: 0, y: 0, w: 4.7, h: 0.22 },
    { x: 0, y: 2.65, w: 4.7, h: 0.22 },
    { x: 0, y: 0, w: 0.22, h: 2.87 },
    { x: 4.48, y: 0, w: 0.22, h: 2.87 },
  ],
  spawn: { x: 0.6, y: 0.7, w: 3.4, h: 1.5 },
  start: { x: 0.7, y: 1.45 },
  station: { x: 0.7, y: 0.9 },
  decor: [],
};

// 区域序号 → 地图；载入成功后由 setMapPool 覆盖
let MAP_POOL = [FALLBACK_MAP];

export function setMapPool(list) {
  if (!Array.isArray(list) || !list.length) return false;
  MAP_POOL = list.slice();
  return true;
}

export function getMap() {
  return MAP_POOL[0];
}

// ---------- 多图：按「普通区域序号」对到地图数据 ----------
// BOSS 关直接回第一张图；地图还没摆完时取模兜底。
export function mapForArea(index) {
  if (typeof index !== 'number' || index < 0) return MAP_POOL[0];
  return MAP_POOL[normalAreaOrder(index) % MAP_POOL.length];
}

export function buildTraps(map) {
  const list = (map && map.traps) || [];
  return list.map(function (t, i) {
    // kind 由地图数据决定：fire 喷发柱、spike 地刺、saw 往复摆锯
    return {
      id: t.id,
      kind: t.kind || 'fire',
      x: t.x,
      y: t.y,
      // 摆锯的基准点与行程；x/y 会在每帧被覆盖成当前位置
      bx: t.x,
      by: t.y,
      axis: t.axis === 'y' ? 'y' : 'x',
      span: t.span || 0,
      r: t.r,
      damage: t.damage,
      warn: t.warn,
      active: t.active,
      period: t.period,
      t: (t.period * i) / Math.max(1, list.length),
      hit: false,
      cd: 0,
      tick: t.tick || 1,
    };
  });
}

// 切图：重建墙体、陷阱相位与一次性地形状态（破石、开关、压板）
export function loadMap(world, map) {
  if (!map) return;
  world.map = map;
  world.traps = buildTraps(map);
  world.doorOpen = {};
  world.plateHold = {};
  world.doorLatch = {};
  world.mechOn = {};
  world.mechTouch = {};
  world.broken = {};
  world.brokenCount = 0;
  world.rockHp = {};
  world.walls = [];
  rebuildWalls(world);
}

// ---------- 碰撞：圆对静态矩形墙，轴分离天然滑墙 ----------
function hitsRect(cx, cy, r, rect) {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export function circleHitsRect(cx, cy, r, rect) {
  return hitsRect(cx, cy, r, rect);
}

export function isBlocked(x, y, r, walls) {
  if (!walls) return false;
  for (let i = 0; i < walls.length; i += 1) {
    if (hitsRect(x, y, r, walls[i])) return true;
  }
  return false;
}

// 沿单轴小步推进，撞墙就停在上一个合法点：不会把角色弹到墙的另一面
const SKIN = 0.002;

function stepAxis(x, y, delta, axis, r, walls) {
  if (!delta) return axis === 'x' ? x : y;
  const rr = Math.max(0.001, r - SKIN);
  const maxStep = Math.max(rr * 0.5, 0.0012);
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / maxStep));
  const inc = delta / steps;
  let cur = axis === 'x' ? x : y;
  for (let i = 0; i < steps; i += 1) {
    const next = cur + inc;
    const tx = axis === 'x' ? next : x;
    const ty = axis === 'y' ? next : y;
    if (isBlocked(tx, ty, rr, walls)) break;
    cur = next;
  }
  return cur;
}

// pos 只读；返回解算后的坐标。两轴分开推进，天然贴墙滑行
export function moveCircle(pos, nx, ny, r, walls, bounds) {
  let x = nx;
  let y = ny;
  if (walls && walls.length) {
    x = stepAxis(pos.x, pos.y, nx - pos.x, 'x', r, walls);
    y = stepAxis(x, pos.y, ny - pos.y, 'y', r, walls);
  }
  if (bounds) {
    x = Math.max(bounds.minX + r, Math.min(bounds.maxX - r, x));
    y = Math.max(bounds.minY + r, Math.min(bounds.maxY - r, y));
  }
  return { x: x, y: y };
}

// 单位按位移量移动（敌人等非玩家实体走这里）
export function moveBody(world, body, dx, dy) {
  const map = world && world.map;
  if (!map || !map.walls) {
    body.x += dx;
    body.y += dy;
    return;
  }
  const r = Math.max(0.004, (body.r || 0.03) * 0.9);
  const walls = world.walls || map.walls;
  const moved = moveCircle(body, body.x + dx, body.y + dy, r, walls, map.bounds);
  // 敌人也不许直接跨上台面：它们没有 level 字段，一律按地面处理
  const plated = plateMove(world, body, moved.x, moved.y);
  body.x = plated.x;
  body.y = plated.y;
}

// 把已经嵌进墙里的单位推回最近的边（帧末兜底，只处理浅嵌，深嵌不动以免瞬移）
export function pushOutOfWalls(pos, r, walls) {
  if (!walls || !walls.length) return false;
  let moved = false;
  for (let i = 0; i < walls.length; i += 1) {
    const w = walls[i];
    if (!hitsRect(pos.x, pos.y, r, w)) continue;
    const dx1 = Math.abs(pos.x - (w.x - r - SKIN));
    const dx2 = Math.abs(pos.x - (w.x + w.w + r + SKIN));
    const dy1 = Math.abs(pos.y - (w.y - r - SKIN));
    const dy2 = Math.abs(pos.y - (w.y + w.h + r + SKIN));
    const m = Math.min(dx1, dx2, dy1, dy2);
    if (m > r * 1.8) continue;
    if (m === dx1) pos.x = w.x - r - SKIN;
    else if (m === dx2) pos.x = w.x + w.w + r + SKIN;
    else if (m === dy1) pos.y = w.y - r - SKIN;
    else pos.y = w.y + w.h + r + SKIN;
    moved = true;
  }
  return moved;
}

// ---------- 跟随相机 ----------
export function createCamera() {
  return { x: 0, y: 0, ready: false, limit: null };
}

export function setCameraLimit(world, rect) {
  if (!world.camera) world.camera = createCamera();
  world.camera.limit = rect || null;
}

// view: { width, height, deltaMs }，需在渲染前每帧调用（结果写回 world.camera）
export function updateCamera(world, view) {
  // 首帧画布可能还没有真实尺寸，view 里给到 undefined/0 会让相机算出 NaN，
  // 下游 createLinearGradient 收到非有限数就直接抛错，整帧黑掉。这里兜底成整屏尺寸。
  let vw = view ? view.width : 0;
  let vh = view ? view.height : 0;
  if (!(vw > 0) || !isFinite(vw)) vw = MAP_W_PX;
  if (!(vh > 0) || !isFinite(vh)) vh = MAP_H_PX;
  if (!world.camera) world.camera = createCamera();
  const cam = world.camera;
  const p = world.player;

  const lookX = (p.moveX || 0) * CAM_LOOK_AHEAD_PX;
  const lookY = (p.moveY || 0) * CAM_LOOK_AHEAD_PX * 0.6;
  const targetX = p.x * UNIT + lookX;
  const targetY = p.y * UNIT + lookY;

  const deadX = vw * CAM_DEAD_X;
  const deadY = vh * CAM_DEAD_Y;
  const screenX = targetX - cam.x;
  const screenY = targetY - cam.y;

  let tx = cam.x;
  let ty = cam.y;
  if (screenX < vw / 2 - deadX) tx += screenX - (vw / 2 - deadX);
  else if (screenX > vw / 2 + deadX) tx += screenX - (vw / 2 + deadX);
  if (screenY < vh / 2 - deadY) ty += screenY - (vh / 2 - deadY);
  else if (screenY > vh / 2 + deadY) ty += screenY - (vh / 2 + deadY);

  const dt = Math.max(0.001, (view.deltaMs || 16) / 1000);
  const k = cam.ready ? 1 - Math.exp(-CAM_DAMP * dt) : 1;
  let nx = cam.x + (tx - cam.x) * k;
  let ny = cam.y + (ty - cam.y) * k;

  const limit = cam.limit;
  const minX = limit ? limit.x * UNIT : 0;
  const minY = limit ? limit.y * UNIT : 0;
  const maxX = (limit ? (limit.x + limit.w) * UNIT : MAP_W_PX) - vw;
  const maxY = (limit ? (limit.y + limit.h) * UNIT : MAP_H_PX) - vh;
  nx = maxX <= minX ? minX : Math.max(minX, Math.min(maxX, nx));
  ny = maxY <= minY ? minY : Math.max(minY, Math.min(maxY, ny));

  if (!isFinite(nx)) nx = 0;
  if (!isFinite(ny)) ny = 0;
  cam.x = nx;
  cam.y = ny;
  cam.ready = true;
  return cam;
}

// ---------- 探索：房间、关卡门、出口 ----------
export function roomAt(map, x, y) {
  if (!map || !map.rooms) return null;
  for (let i = 0; i < map.rooms.length; i += 1) {
    const r = map.rooms[i].rect;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return map.rooms[i];
  }
  return null;
}

// 墙体合成：静态墙 + 没被烧穿的落石 + 关着的关卡门
export function rebuildWalls(world) {
  const map = world.map;
  if (!map || !map.walls) return;
  const walls = map.walls.slice();
  const broken = world.broken || {};
  for (const b of map.breakables || []) {
    if (!broken[b.id]) walls.push({ x: b.x, y: b.y, w: b.w, h: b.h });
  }
  if (world.explore && world.explore.locked && map.gate) walls.push(map.gate);
  const opened = world.doorOpen || {};
  for (const d of map.doors || []) {
    if (!opened[d.id]) walls.push({ x: d.x, y: d.y, w: d.w, h: d.h });
  }
  world.walls = walls;
}

// 关卡门落下时插进墙体，升起时抽走
export function setGateClosed(world, closed) {
  const map = world.map;
  if (!map || !map.walls || !world.explore) return;
  world.explore.locked = !!closed;
  rebuildWalls(world);
}

export function markRoomCleared(world, roomId) {
  if (!world.explore || !roomId) return;
  world.explore.cleared[roomId] = true;
  if (!world.explore.areas) world.explore.areas = {};
  world.explore.areas[world.areaIndex] = Object.assign({}, world.explore.cleared);
}

// ---------- 进度存档 ----------
const PROGRESS_KEY = 'progress';
const PROGRESS_VERSION = 2;

export function saveProgress(world) {
  if (!world) return;
  saveJson(PROGRESS_KEY, {
    version: PROGRESS_VERSION,
    unlocked: world.unlocked || [0],
    chaptersDone: world.chaptersDone || [],
    materials: world.materials || {},
    rift: { floor: (world.rift && world.rift.floor) || 1, best: (world.rift && world.rift.best) || 0 },
    areas: (world.explore && world.explore.areas) || {},
  });
}

export function applyProgress(world) {
  const data = loadJson(PROGRESS_KEY, null);
  if (!data || data.version !== PROGRESS_VERSION) return false;
  if (Array.isArray(data.unlocked) && data.unlocked.length) world.unlocked = data.unlocked.slice();
  if (Array.isArray(data.chaptersDone)) world.chaptersDone = data.chaptersDone.slice();
  if (data.materials) world.materials = Object.assign({}, world.materials, data.materials);
  if (data.rift) {
    world.rift.floor = Math.max(1, data.rift.floor || 1);
    world.rift.best = Math.max(0, data.rift.best || 0);
  }
  if (world.explore) {
    world.explore.areas = data.areas || {};
    world.explore.cleared = Object.assign({}, world.explore.areas[world.areaIndex] || {});
  }
  return true;
}

// ---------- 高台（P2）----------
// 判断点是否落在台面上
export function onPlat(map, x, y) {
  if (!map || !map.plats) return false;
  for (let i = 0; i < map.plats.length; i += 1) {
    const p = map.plats[i];
    if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return true;
  }
  return false;
}

export function rampAt(map, x, y) {
  if (!map || !map.ramps) return null;
  for (let i = 0; i < map.ramps.length; i += 1) {
    const r = map.ramps[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

// 斜坡上的进度：0 = 坡底，1 = 坡顶
export function rampProgress(ramp, x, y) {
  if (!ramp) return 0;
  if (ramp.axis === 'y') {
    const t = (y - ramp.y) / (ramp.h || 1);
    return ramp.topMin ? 1 - t : t;
  }
  const t = (x - ramp.x) / (ramp.w || 1);
  return ramp.topMin ? 1 - t : t;
}

// 地面单位不能直接跳上台阶：目标点落在台面上又不是斜坡，就沿轴退回
export function plateMove(world, body, nx, ny) {
  const map = world.map;
  if (!map || !map.plats || !map.plats.length) return { x: nx, y: ny };
  if ((body.level || 0) >= 1) return { x: nx, y: ny };
  const blocks = (x, y) => onPlat(map, x, y) && !rampAt(map, x, y);
  if (!blocks(nx, ny)) return { x: nx, y: ny };
  const x = blocks(nx, body.y) ? body.x : nx;
  const y = blocks(x, ny) ? body.y : ny;
  return { x: x, y: y };
}

// 按脚下位置刷新层级：在斜坡上按进度过半判定
export function updateBodyLevel(world, body) {
  const map = world.map;
  if (!map || !map.plats || !map.plats.length) {
    body.level = 0;
    return 0;
  }
  const ramp = rampAt(map, body.x, body.y);
  if (ramp) {
    body.level = rampProgress(ramp, body.x, body.y) > 0.5 ? 1 : 0;
    return body.level;
  }
  body.level = onPlat(map, body.x, body.y) ? 1 : 0;
  return body.level;
}

// 把台面与斜坡交给寻路当障碍：敌人不爬台，会绕开
// 斜坡窄，敌人挤上去反而会卡住，所以整块当墙更稳
export function platRects(map) {
  const out = [];
  if (!map) return out;
  for (const p of map.plats || []) out.push({ x: p.x, y: p.y, w: p.w, h: p.h });
  for (const r of map.ramps || []) out.push({ x: r.x, y: r.y, w: r.w, h: r.h });
  return out;
}

// ---------- 浅水（P2）----------
export const WATER_SCALE = 0.62;

export function waterAt(map, x, y) {
  if (!map || !map.water) return null;
  for (let i = 0; i < map.water.length; i += 1) {
    const w = map.water[i];
    if (x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) return w;
  }
  return null;
}

// 乘在速度上的地形系数
export function moveScale(world, x, y) {
  return waterAt(world.map, x, y) ? WATER_SCALE : 1;
}
