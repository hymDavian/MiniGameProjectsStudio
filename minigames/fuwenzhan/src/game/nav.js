// 网格流场寻路（P2）
// 把地图光栅化成小格，从玩家所在格做一次广度优先，敌人只读相邻格里步数最少的方向。
// 一次算完全场共用，比每个敌人各跑一遍 A* 便宜得多；格子只有两千出头。
import { MAP_W, MAP_H } from './world.js';

export const NAV_CELL = 0.09;
const INF = 65535;
const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export function createNav() {
  const cols = Math.ceil(MAP_W / NAV_CELL);
  const rows = Math.ceil(MAP_H / NAV_CELL);
  const total = cols * rows;
  const blocked = new Uint8Array(total);
  const dist = new Uint16Array(total);
  for (let i = 0; i < total; i += 1) dist[i] = INF;
  return { cell: NAV_CELL, cols: cols, rows: rows, blocked: blocked, dist: dist, ready: false, tx: -1, ty: -1, stamp: 0 };
}

export function navBlocked(nav, col, row) {
  if (col < 0 || row < 0 || col >= nav.cols || row >= nav.rows) return true;
  return nav.blocked[row * nav.cols + col] === 1;
}

// pad 按追击单位半径膨胀障碍；不膨胀的话贴墙的格子会被判成可走，敌人会来回蹭
export function rebuildNav(nav, walls, pad) {
  const cell = nav.cell;
  const p = pad === undefined ? 0.05 : pad;
  const list = walls || [];
  let blockedCount = 0;
  for (let r = 0; r < nav.rows; r += 1) {
    const y0 = r * cell;
    for (let c = 0; c < nav.cols; c += 1) {
      const x0 = c * cell;
      let hit = 0;
      for (let i = 0; i < list.length; i += 1) {
        const w = list[i];
        if (x0 < w.x + w.w + p && x0 + cell > w.x - p && y0 < w.y + w.h + p && y0 + cell > w.y - p) {
          hit = 1;
          break;
        }
      }
      nav.blocked[r * nav.cols + c] = hit;
      blockedCount += hit;
    }
  }
  nav.blockedCount = blockedCount;
  nav.ready = true;
  nav.tx = -1;
  nav.ty = -1;
  nav.stamp = 0;
}

export function cellOf(nav, x, y) {
  let c = Math.floor(x / nav.cell);
  let r = Math.floor(y / nav.cell);
  if (c < 0) c = 0;
  if (r < 0) r = 0;
  if (c >= nav.cols) c = nav.cols - 1;
  if (r >= nav.rows) r = nav.rows - 1;
  return { col: c, row: r };
}

// 从目标格向外铺步数。目标站在墙里时就近找个可走格，避免整片流场失效
export function updateFlow(nav, x, y) {
  if (!nav.ready) return false;
  let start = cellOf(nav, x, y);
  let sc = start.col;
  let sr = start.row;
  if (navBlocked(nav, sc, sr)) {
    let found = false;
    let bestD = 99;
    for (let r = sr - 2; r <= sr + 2; r += 1) {
      for (let c = sc - 2; c <= sc + 2; c += 1) {
        if (navBlocked(nav, c, r)) continue;
        const d = Math.abs(c - sc) + Math.abs(r - sr);
        if (d < bestD) { bestD = d; sc = c; sr = r; found = true; }
      }
    }
    if (!found) return false;
  }
  const dist = nav.dist;
  for (let i = 0; i < dist.length; i += 1) dist[i] = INF;
  const cols = nav.cols;
  const queue = [];
  const startIdx = sr * cols + sc;
  dist[startIdx] = 0;
  queue.push(startIdx);
  let head = 0;
  while (head < queue.length) {
    const idx = queue[head];
    head += 1;
    const cx = idx % cols;
    const cy = (idx - cx) / cols;
    const nd = dist[idx] + 1;
    for (let k = 0; k < 8; k += 1) {
      const nx = cx + DIRS[k][0];
      const ny = cy + DIRS[k][1];
      if (navBlocked(nav, nx, ny)) continue;
      // 斜着走要求两个正交格都能过，不然会切墙角卡住
      if (k >= 4 && (navBlocked(nav, cx + DIRS[k][0], cy) || navBlocked(nav, cx, cy + DIRS[k][1]))) continue;
      const ni = ny * cols + nx;
      if (dist[ni] <= nd) continue;
      dist[ni] = nd;
      queue.push(ni);
    }
  }
  nav.tx = sc;
  nav.ty = sr;
  nav.stamp += 1;
  return true;
}

// 返回朝下一格中心的单位方向；已经在目标格或走不通时返回 null
export function navDirTo(nav, x, y) {
  if (!nav.ready || !nav.stamp) return null;
  const s = cellOf(nav, x, y);
  const cols = nav.cols;
  const here = nav.dist[s.row * cols + s.col];
  if (here === INF) return null;
  let bestD = here;
  let bx = 0;
  let by = 0;
  let found = false;
  for (let k = 0; k < 8; k += 1) {
    const nx = s.col + DIRS[k][0];
    const ny = s.row + DIRS[k][1];
    if (navBlocked(nav, nx, ny)) continue;
    const d = nav.dist[ny * cols + nx];
    if (d < bestD) { bestD = d; bx = DIRS[k][0]; by = DIRS[k][1]; found = true; }
  }
  if (!found) return null;
  const len = Math.sqrt(bx * bx + by * by) || 1;
  return { dx: bx / len, dy: by / len };
}

// 某点到当前目标的步数；不可达返回 -1
export function distAt(nav, x, y) {
  if (!nav.ready || !nav.stamp) return -1;
  const s = cellOf(nav, x, y);
  const d = nav.dist[s.row * nav.cols + s.col];
  return d === INF ? -1 : d;
}

// 两点之间有没有墙。都通就直接扑，省得贴着一格一格走
export function hasLine(world, ax, ay, bx, by) {
  const walls = (world && (world.walls || (world.map && world.map.walls)));
  if (!walls || !walls.length) return true;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  // 采样上限 40：地图最长 6 单位也不会退化成逐像素，0.15 步长仍比最薄的墙细
  let steps = Math.ceil(len / 0.045);
  if (steps < 4) steps = 4;
  if (steps > 40) steps = 40;
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = ax + dx * t;
    const y = ay + dy * t;
    for (let k = 0; k < walls.length; k += 1) {
      const w = walls[k];
      if (x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h) return false;
    }
  }
  return true;
}
