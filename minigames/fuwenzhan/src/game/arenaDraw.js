// 实时战斗渲染。世界坐标 0..1，映射到竞技场矩形。
// 视觉：赛璐璐二次元 + 冷暖对冲（详见 docs/visual-style.md）
import { AFFIXES } from './affixes.js';
import { publicAsset } from '../ui/publicAsset.js';
import { preloadArt, fxImage, getSequence, drawSequenceFrame, unitImage, terrainImage, terrainVersion } from './artAssets.js';
import { UNIT, MAP_W_PX, MAP_H_PX, updateCamera } from './world.js';

const TAU = Math.PI * 2;

export const COLORS = {
  ink: '#060A18',
  bgTop: '#1B2450',
  bgBottom: '#080C1E',
  floor: '#232E58',
  floorLine: '#3B4A80',
  player: '#4FD8FF',
  playerDark: '#1E5E92',
  playerHi: '#D8F6FF',
  warm: '#FF5C4D',
  warmDeep: '#5E1A18',
  warmHi: '#FFC48A',
  ranged: '#B06BE0',
  rangedDeep: '#3A1E52',
  gold: '#FFCF6B',
  ice: '#8ED8FF',
  bolt: '#FFE066',
  fire: '#FF9A45',
  summon: '#66E7C2',
};

// 相机矩形：x/y 为负的相机偏移，w/h 取 1 单位，使 map() 的坐标与尺寸都是等比的
function cameraRect(world, view) {
  updateCamera(world, view);
  const cam = world.camera;
  return { x: -cam.x, y: -cam.y, w: UNIT, h: UNIT };
}

function map(rect, x, y) {
  return { x: rect.x + x * rect.w, y: rect.y + y * rect.h };
}

// ---- 环境层（B 皮肤 · 动画分镜）----
// 无文字遗迹石台底图；缺图时退回纯色渐变，不阻塞战斗
const BACKDROP_PATH = 'generated/3ef42a91-39c4-411c-b1c0-845ab2ecb0aa/00.webp';
let backdropImg = null;
let backdropReady = false;
const groundCache = { key: '', canvas: null };

function ensureBackdrop() {
  if (backdropImg || typeof Image === 'undefined') return;
  const img = new Image();
  img.onload = function () {
    backdropReady = !!(img.width && img.height);
    groundCache.key = '';
    // 环境图后到的话，地图静态层要重烤一次
    if (typeof mapCache !== 'undefined' && mapCache) mapCache.key = '';
  };
  img.onerror = function () { backdropReady = false; };
  img.src = publicAsset(BACKDROP_PATH);
  backdropImg = img;
}

function paintGround(g, rect, W, H) {
  g.clearRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, rect.y, 0, H);
  bg.addColorStop(0, COLORS.bgTop);
  bg.addColorStop(1, COLORS.bgBottom);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  if (backdropReady && backdropImg) {
    const iw = backdropImg.width;
    const ih = backdropImg.height;
    const s = Math.max(W / iw, H / ih);
    const dw = iw * s;
    const dh = ih * s;
    g.drawImage(backdropImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    g.fillStyle = 'rgba(4,7,18,0.4)';
    g.fillRect(0, 0, W, H);
  }

  // 石台：三阶冷色与墨色缝线
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h * 0.54;
  const rx = rect.w * 0.47;
  const ry = rect.h * 0.49;
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  const floorG = g.createLinearGradient(0, cy - ry, 0, cy + ry);
  floorG.addColorStop(0, '#2B3A6E');
  floorG.addColorStop(0.52, COLORS.floor);
  floorG.addColorStop(1, '#131A38');
  g.fillStyle = floorG;
  g.fill();
  g.strokeStyle = COLORS.ink;
  g.lineWidth = 5;
  g.stroke();
  g.clip();

  // 砖缝：同心椭圆加放射线
  g.strokeStyle = 'rgba(59,74,128,0.5)';
  g.lineWidth = 1.5;
  for (let i = 1; i <= 5; i += 1) {
    const k = i / 6;
    g.beginPath();
    g.ellipse(cx, cy, rx * k, ry * k, 0, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * TAU;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * rx * 0.16, cy + Math.sin(a) * ry * 0.16);
    g.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    g.stroke();
  }

  // 中央法阵
  g.strokeStyle = 'rgba(120,200,255,0.28)';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(cx, cy, rx * 0.42, ry * 0.42, 0, 0, TAU);
  g.stroke();
  g.strokeStyle = 'rgba(255,207,107,0.16)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(cx, cy, rx * 0.3, ry * 0.3, 0, 0, TAU);
  g.stroke();
  g.restore();

  // 四周暗角：前景更亮、边缘更暗
  const vg = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.2, cx, cy, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,4,12,0.66)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
}

function drawDust(ctx, W, H, world) {
  ctx.save();
  for (let i = 0; i < 22; i += 1) {
    const seed = i * 12.9898;
    const baseX = Math.sin(seed) * 0.5 + 0.5;
    const baseY = Math.cos(seed * 1.7) * 0.5 + 0.5;
    const x = (baseX * W + world.clock * (5 + (i % 5) * 3)) % W;
    const y = baseY * H + Math.sin(world.clock * 0.6 + i) * 7;
    const a = 0.1 + 0.2 * (0.5 + 0.5 * Math.sin(world.clock * 1.5 + i));
    ctx.beginPath();
    ctx.arc(x, y, 1 + (i % 3) * 0.6, 0, TAU);
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,196,138,' + a + ')' : 'rgba(150,210,255,' + a + ')';
    ctx.fill();
  }
  ctx.restore();
}

// 地图静态层：整张 1688×780 烘焙一次，之后每帧只贴可见区域
const mapCache = { key: '', canvas: null };

function ensureMapCanvas(world) {
  const map = world.map;
  // 落石烧穿后要重烤静态层，把已破的块从图上拿掉
  const key = (map ? map.id : 'none') + ':' + (world.brokenCount || 0) + ':t' + terrainVersion();
  if (mapCache.key === key && mapCache.canvas) return mapCache.canvas;
  ensureBackdrop();
  const cv = document.createElement('canvas');
  cv.width = MAP_W_PX;
  cv.height = MAP_H_PX;
  paintMap(cv.getContext('2d'), map, world);
  mapCache.canvas = cv;
  mapCache.key = key;
  return cv;
}

// 地砖与墙体贴图：按固定间距平铺，再压一层同色渐变保持明暗层次
function fillFloorTexture(g, x, y, w, h, seed) {
  const img = terrainImage('floor_a');
  if (!img) return;
  const tile = 256;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.globalAlpha = 0.6;
  const ox = x - (((seed || 0) * 73) % tile);
  const oy = y - (((seed || 0) * 151) % tile);
  for (let ty = oy; ty < y + h; ty += tile) {
    for (let tx = ox; tx < x + w; tx += tile) {
      g.drawImage(img, tx, ty, tile, tile);
    }
  }
  g.globalAlpha = 1;
  const fg = g.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, 'rgba(44,59,112,0.34)');
  fg.addColorStop(0.55, 'rgba(35,46,88,0.16)');
  fg.addColorStop(1, 'rgba(20,28,62,0.48)');
  g.fillStyle = fg;
  g.fillRect(x, y, w, h);
  g.restore();
}

function fillWallTexture(g, x, y, w, h) {
  const img = terrainImage('wall_top');
  if (!img) return;
  const tile = 192;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.globalAlpha = 0.72;
  for (let ty = y; ty < y + h; ty += tile) {
    for (let tx = x; tx < x + w; tx += tile) {
      g.drawImage(img, tx, ty, tile, tile);
    }
  }
  g.globalAlpha = 1;
  g.restore();
}

function paintMap(g, map, world) {
  const W = MAP_W_PX;
  const H = MAP_H_PX;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, COLORS.bgTop);
  bg.addColorStop(1, COLORS.bgBottom);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  if (backdropReady && backdropImg) {
    const s = Math.max(W / backdropImg.width, H / backdropImg.height);
    const dw = backdropImg.width * s;
    const dh = backdropImg.height * s;
    g.drawImage(backdropImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    g.fillStyle = 'rgba(6,10,24,0.55)';
    g.fillRect(0, 0, W, H);
  }
  const floors = [];
  if (map) {
    for (const c of map.corridors || []) floors.push(c);
    for (const r of map.rooms || []) floors.push(r);
  }
  for (const f of floors) {
    // 房间用 rect 包一层（房间还带名字与遭遇配置），走廊直接是矩形
    const r2 = f.rect || f;
    const x = r2.x * UNIT;
    const y = r2.y * UNIT;
    const w = r2.w * UNIT;
    const h = r2.h * UNIT;
    const fg = g.createLinearGradient(0, y, 0, y + h);
    fg.addColorStop(0, '#2C3B70');
    fg.addColorStop(0.55, COLORS.floor);
    fg.addColorStop(1, '#141C3E');
    g.fillStyle = fg;
    g.fillRect(x, y, w, h);
    // 地砖贴图：用房间坐标取偏移，避免每间房纹路完全对齐
    fillFloorTexture(g, x, y, w, h, Math.round(x * 0.37 + y * 0.71));
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 4;
    g.strokeRect(x, y, w, h);
    g.strokeStyle = 'rgba(59,74,128,0.45)';
    g.lineWidth = 1.5;
    for (let gx = x + 48; gx < x + w; gx += 96) {
      g.beginPath(); g.moveTo(gx, y); g.lineTo(gx, y + h); g.stroke();
    }
    for (let gy = y + 48; gy < y + h; gy += 96) {
      g.beginPath(); g.moveTo(x, gy); g.lineTo(x + w, gy); g.stroke();
    }
  }
  if (map) {
    for (const wl of map.walls) {
      const x = wl.x * UNIT;
      const y = wl.y * UNIT;
      const w = wl.w * UNIT;
      const h = wl.h * UNIT;
      g.fillStyle = '#1A2246';
      g.fillRect(x, y, w, h);
      fillWallTexture(g, x, y, w, h);
      g.fillStyle = 'rgba(120,160,235,0.16)';
      g.fillRect(x, y, w, Math.min(6, h * 0.25));
      g.strokeStyle = COLORS.ink;
      g.lineWidth = 4;
      g.strokeRect(x, y, w, h);
    }
    for (const d of map.decor || []) {
      const x = d.x * UNIT;
      const y = d.y * UNIT;
      const r = (d.r || 0.08) * UNIT;
      if (d.tone === 'moss') g.fillStyle = 'rgba(52,96,86,0.5)';
      else if (d.tone === 'crack') g.fillStyle = 'rgba(12,18,40,0.55)';
      else if (d.tone === 'rune') g.fillStyle = 'rgba(255,207,107,0.14)';
      else g.fillStyle = 'rgba(40,54,96,0.6)';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      if (d.tone === 'rune') {
        const rune = terrainImage('rune_tile');
        if (rune) {
          const s = r * 2.3;
          g.globalAlpha = 0.9;
          g.drawImage(rune, x - s / 2, y - s / 2, s, s);
          g.globalAlpha = 1;
        }
        g.strokeStyle = 'rgba(120,200,255,0.25)';
        g.lineWidth = 2;
        g.stroke();
      }
    }
  }
  if (map) {
    // 深渊：先挖掉地面，再压内影 + 石砌坑沿，让人一眼看出这里会掉下去
    for (const pit of map.pits || []) {
      const cx = pit.x * UNIT;
      const cy = pit.y * UNIT;
      const r = pit.r * UNIT;
      // 坑沿外圈：地面裂开的石缘，上亮下暗制造厚度
      const rim = g.createLinearGradient(0, cy - r, 0, cy + r);
      rim.addColorStop(0, 'rgba(150,170,205,0.55)');
      rim.addColorStop(0.5, 'rgba(70,84,118,0.4)');
      rim.addColorStop(1, 'rgba(24,30,52,0.5)');
      g.beginPath();
      g.arc(cx, cy, r * 1.12, 0, TAU);
      g.fillStyle = rim;
      g.fill();
      // 内壁：从坑沿向内急暗，制造深度
      const wall = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.12);
      wall.addColorStop(0, '#020409');
      wall.addColorStop(0.62, '#050915');
      wall.addColorStop(0.9, '#0C1326');
      wall.addColorStop(1, '#1B2544');
      g.beginPath();
      g.arc(cx, cy, r * 1.12, 0, TAU);
      g.fillStyle = wall;
      g.fill();
      // 放射状裂纹：从坑沿往内延伸的短刻痕
      g.strokeStyle = 'rgba(8,12,24,0.55)';
      g.lineWidth = Math.max(1.5, r * 0.06);
      for (let i = 0; i < 9; i += 1) {
        const ang = (i / 9) * TAU + 0.3;
        g.beginPath();
        g.moveTo(cx + Math.cos(ang) * r * 1.1, cy + Math.sin(ang) * r * 1.1);
        g.lineTo(cx + Math.cos(ang) * r * 0.72, cy + Math.sin(ang) * r * 0.72);
        g.stroke();
      }
      // 坑口高光弧：上沿受光，强化"洞口"感
      g.beginPath();
      g.arc(cx, cy - r * 0.06, r * 0.96, Math.PI * 1.05, Math.PI * 1.95);
      g.strokeStyle = 'rgba(140,180,245,0.4)';
      g.lineWidth = 2.5;
      g.stroke();
      // 坑沿描边
      g.beginPath();
      g.arc(cx, cy, r * 1.12, 0, TAU);
      g.strokeStyle = 'rgba(120,160,235,0.3)';
      g.lineWidth = 2;
      g.stroke();
    }
    // 落石：没烧穿的才画；裂痕随掉血加深
    const broken = (world && world.broken) || {};
    for (const b of map.breakables || []) {
      if (broken[b.id]) continue;
      const x = b.x * UNIT;
      const y = b.y * UNIT;
      const w = b.w * UNIT;
      const h = b.h * UNIT;
      const hpMax = b.maxHp || 26;
      const hpNow = (world && world.rockHp && world.rockHp[b.id] !== undefined) ? world.rockHp[b.id] : hpMax;
      const hurt = 1 - Math.max(0, Math.min(1, hpNow / hpMax));
      g.fillStyle = '#6C6555';
      g.fillRect(x, y, w, h);
      const rock = terrainImage('rubble');
      if (rock) {
        const sc = Math.min((w - 4) / rock.width, (h - 4) / rock.height);
        const rw = rock.width * sc;
        const rh = rock.height * sc;
        g.globalAlpha = 0.92;
        g.drawImage(rock, x + (w - rw) / 2, y + h - rh, rw, rh);
        g.globalAlpha = 1;
      }
      // 顶面受光 + 焦痕：血量越低，暖光越亮、裂得越开
      g.fillStyle = 'rgba(255,196,138,' + (0.22 + hurt * 0.4) + ')';
      g.fillRect(x, y, w, Math.min(10, h * 0.34));
      g.fillStyle = 'rgba(24,28,48,0.35)';
      g.fillRect(x, y + h - Math.min(8, h * 0.22), w, Math.min(8, h * 0.22));
      g.strokeStyle = COLORS.ink;
      g.lineWidth = 3;
      g.strokeRect(x, y, w, h);
      g.strokeStyle = 'rgba(18,22,40,0.8)';
      g.lineWidth = 2;
      for (let i = 1; i <= 4; i += 1) {
        const gy = y + (h * i) / 5;
        g.beginPath();
        g.moveTo(x + 4, gy);
        g.lineTo(x + w - 4, gy + (i % 2 ? 4 : -4));
        g.stroke();
      }
      // 断面小尖角，看起来像塌下来的碎石堆
      g.fillStyle = '#7E7663';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w * 0.4, y - 6);
      g.lineTo(x + w * 0.7, y + 2);
      g.lineTo(x + w, y - 3);
      g.lineTo(x + w, y);
      g.closePath();
      g.fill();
    }
  }
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,4,12,0.55)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
}

function drawGround(ctx, rect, W, H, world) {
  const cam = world.camera || { x: 0, y: 0 };
  const cv = ensureMapCanvas(world);
  const sx = Math.max(0, Math.min(cv.width - 1, cam.x));
  const sy = Math.max(0, Math.min(cv.height - 1, cam.y));
  const sw = Math.max(1, Math.min(cv.width - sx, W));
  const sh = Math.max(1, Math.min(cv.height - sy, H));
  ctx.drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
  drawDust(ctx, W, H, world);
}

function drawEnemy(ctx, rect, e, clock) {
  const p = map(rect, e.x, e.y);
  const r = e.r * Math.min(rect.w, rect.h) * 1.15;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + r * 0.94, r * 1.02, r * 0.3, 0, 0, TAU);
  ctx.fillStyle = 'rgba(3,6,16,0.46)';
  ctx.fill();
  ctx.restore();
  if (!drawEnemySprite(ctx, rect, e, clock)) {
    drawEnemyBody(ctx, rect, e, clock);
  }
  // 块状轮廓光：平涂造型也能读出体积
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, Math.PI * 1.05, Math.PI * 1.55);
  ctx.strokeStyle = e.bossKind ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawEnemyBody(ctx, rect, e, clock) {
  const p = map(rect, e.x, e.y);
  const r = e.r * Math.min(rect.w, rect.h) * 1.15;
  const hit = e.flash;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(clock * 3 + e.id) * 0.06 * (1 + e.wobble));

  if (e.bossKind) {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const k = i % 2 ? 0.76 : 1;
      const px = Math.cos(a) * r * k;
      const py = Math.sin(a) * r * k;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hit > 0.3 ? '#FFFFFF' : (e.bossKind === 'core' ? COLORS.fire : COLORS.warm);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.2, 0, TAU);
    ctx.strokeStyle = 'rgba(255,196,138,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (e.charge > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.3 + e.charge), 0, TAU);
      ctx.strokeStyle = 'rgba(255,92,77,0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (e.guard) {
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hit > 0.3 ? '#FFF6DE' : COLORS.gold;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.4, 0, TAU);
    ctx.strokeStyle = 'rgba(255,207,107,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, TAU);
    ctx.fillStyle = '#1A1206';
    ctx.fill();
  } else if (e.type === 'melee') {
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hit > 0.3 ? COLORS.warmHi : COLORS.warm;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.1);
    ctx.lineTo(0, -r * 0.62);
    ctx.lineTo(r * 0.34, -r * 0.1);
    ctx.closePath();
    ctx.fillStyle = hit > 0.3 ? '#FFFFFF' : COLORS.warmHi;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = hit > 0.3 ? '#F0D4FF' : COLORS.ranged;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, TAU);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  if (e.slow > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, TAU);
    ctx.strokeStyle = 'rgba(140,210,255,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (e.root > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.35, 0, TAU);
    ctx.strokeStyle = 'rgba(200,230,255,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  const bw = r * 2.1;
  const by = p.y - r - 10;
  ctx.fillStyle = 'rgba(8,10,22,0.75)';
  ctx.fillRect(p.x - bw / 2, by, bw, 4);
  ctx.fillStyle = '#ff5f7e';
  ctx.fillRect(p.x - bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 4);

  // 词缀标记：四种颜色的小方块排在血条上方
  if (e.affix && e.affix.length) {
    for (let i = 0; i < e.affix.length; i += 1) {
      let color = '#C3CEE8';
      for (const a of AFFIXES) {
        if (a.id === e.affix[i]) color = a.color;
      }
      ctx.fillStyle = color;
      ctx.fillRect(p.x - 5 + i * 8, by - 7, 5, 3);
    }
  }
}

// 玩家地面光环：护盾、压力、施法进度与狂怒，无论立绘是否就绪都绘制
function drawPlayerRings(ctx, pt, r, p, world) {
  if (p.ward > 0) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 1.5, 0, TAU);
    ctx.fillStyle = 'rgba(123,240,210,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(123,240,210,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (p.shell > 0) {
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU - Math.PI / 2 + world.clock * 0.6;
      const px = pt.x + Math.cos(a) * r * 1.55;
      const py = pt.y + Math.sin(a) * r * 1.55;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,215,160,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  let pressureLoad = 0;
  for (const st of world.statuses) pressureLoad += st.pressure;
  if (pressureLoad > 22) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 1.5 + Math.sin(world.clock * 6) * 2, 0, TAU);
    ctx.strokeStyle = 'rgba(255,196,138,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (p.casting && p.castTotal > 0) {
    const ratio = 1 - p.castTimer / p.castTotal;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 1.7, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
    ctx.strokeStyle = '#8ee6ff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (p.frenzy > 0) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 1.35 + Math.sin(world.clock * 8) * 2, 0, TAU);
    ctx.strokeStyle = 'rgba(255,140,90,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

// 玩家整身立绘：呼吸缩放、施法前倾、受击叠白与杖头蓄光；缺图时上层回退几何绘制
function drawPlayerSprite(ctx, img, pt, r, p, world) {
  // 主角立绘放大：从 3.3 提到 4.2，介于普通敌(3.4)与 BOSS(4.4)之间，
  // 配合更大的 r 系数(1.3 vs 1.15)，主角比小怪高约 40%，与营地精细立绘观感一致。
  const h = r * 4.2;
  const w = h * (img.width / img.height);
  const breathe = Math.sin(world.clock * 2.2 + (p.id || 0) * 0.7);
  ctx.save();
  ctx.translate(pt.x, pt.y + r * 0.16);
  ctx.rotate(breathe * 0.012 - (p.casting ? 0.05 : 0));
  ctx.scale(1 - breathe * 0.006, 1 + breathe * 0.006);
  const dx = -w / 2;
  const dy = -h * 0.96;
  ctx.drawImage(img, dx, dy, w, h);
  if (p.hurtFlash > 0.2) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45;
    ctx.drawImage(img, dx, dy, w, h);
    ctx.restore();
  }
  ctx.restore();
  if (p.casting && p.castTotal > 0) {
    const glow = fxImage('glow_core');
    if (glow) {
      const ratio = Math.max(0, Math.min(1, 1 - p.castTimer / p.castTotal));
      const gr = r * (0.7 + ratio * 0.9);
      const gx = pt.x + w * 0.3;
      const gy = pt.y - h * 0.58;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + ratio * 0.5;
      ctx.drawImage(glow, gx - gr, gy - gr, gr * 2, gr * 2);
      ctx.restore();
    }
  }
}

function drawPlayer(ctx, rect, p, world) {
  const pt = map(rect, p.x, p.y);
  const r = p.r * Math.min(rect.w, rect.h) * 1.3;
  // 落地阴影：两层，外圈软、内圈硬
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + r * 1.02, r * 1.18, r * 0.34, 0, 0, TAU);
  ctx.fillStyle = 'rgba(3,6,16,0.5)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + r * 0.98, r * 0.72, r * 0.2, 0, 0, TAU);
  ctx.fillStyle = 'rgba(2,4,10,0.42)';
  ctx.fill();
  ctx.restore();
  const bodyImg = unitImage('player_idle');
  drawPlayerRings(ctx, pt, r, p, world);
  if (bodyImg) {
    drawPlayerSprite(ctx, bodyImg, pt, r, p, world);
  } else {
    drawPlayerCape(ctx, pt, r, world);
    drawPlayerBody(ctx, rect, p, world);
    // 边缘光：左上来的月白高光
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, Math.PI * 0.92, Math.PI * 1.62);
    ctx.strokeStyle = 'rgba(216,246,255,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}

function drawPlayerCape(ctx, pt, r, world) {
  const sway = Math.sin(world.clock * 3) * r * 0.07;
  ctx.save();
  ctx.translate(pt.x, pt.y + r * 0.06);
  ctx.beginPath();
  ctx.moveTo(-r * 0.96, -r * 0.22);
  ctx.lineTo(r * 0.96, -r * 0.22);
  ctx.lineTo(r * 0.6 + sway, r * 1.02);
  ctx.lineTo(0, r * 0.82);
  ctx.lineTo(-r * 0.6 + sway, r * 1.02);
  ctx.closePath();
  ctx.fillStyle = COLORS.playerDark;
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, -r * 0.15);
  ctx.lineTo(r * 0.08 + sway * 0.4, r * 0.86);
  ctx.strokeStyle = 'rgba(216,246,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// 几何回退：立绘不可用时用同心圆代表玩家，地面光环由 drawPlayerRings 统一绘制
function drawPlayerBody(ctx, rect, p, world) {
  const pt = map(rect, p.x, p.y);
  const r = p.r * Math.min(rect.w, rect.h) * 1.3;
  let pressureLoad = 0;
  for (const st of world.statuses) pressureLoad += st.pressure;
  const hot = pressureLoad > 22;
  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = p.hurtFlash > 0.2 ? COLORS.warm : COLORS.player;
  ctx.fill();
  ctx.strokeStyle = hot ? COLORS.warmHi : COLORS.ink;
  ctx.lineWidth = hot ? 4 : 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-r * 0.3, -r * 0.32, r * 0.3, 0, TAU);
  ctx.fillStyle = COLORS.playerHi;
  ctx.fill();
  ctx.restore();
}

// ---- 美术贴图层（B 批）：特效贴图与敌人序列帧，未就绪时上层回退程序化绘制 ----
// 预加载在创建绘制器时触发，避免在模块求值阶段发起网络请求

// 按元素颜色选特效贴图：冰系用冰晶、雷系用冲击环、其余用光核
function fxTintKey(color) {
  const c = String(color || '').toUpperCase();
  if (c.indexOf('8ED8FF') >= 0) return 'ice';
  if (c.indexOf('FFE066') >= 0 || c.indexOf('FFCF6B') >= 0) return 'shock_ring';
  return 'glow_core';
}

function drawBurstTextures(ctx, rect, b) {
  const k = 1 - b.life / b.maxLife;
  const bp = map(rect, b.x, b.y);
  const br = b.radius * Math.min(rect.w, rect.h);
  const tint = fxTintKey(b.color);
  const glow = fxImage(tint) || fxImage('glow_core');
  const ring = fxImage('shock_ring');
  if (!glow && !ring) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glow) {
    const gr = br * (1.1 + k * 1.2);
    ctx.globalAlpha = Math.max(0, 0.5 * (1 - k));
    ctx.drawImage(glow, bp.x - gr, bp.y - gr, gr * 2, gr * 2);
  }
  if (ring && tint !== 'ice') {
    const rr = br * (0.55 + k * 1.55);
    ctx.globalAlpha = Math.max(0, 0.8 * (1 - k));
    ctx.drawImage(ring, bp.x - rr, bp.y - rr, rr * 2, rr * 2);
  }
  if (tint === 'ice') {
    const shard = fxImage('ice');
    if (shard) {
      const sr = br * (1.4 + k * 1.1);
      const sw = sr * (shard.width / shard.height);
      ctx.globalAlpha = Math.max(0, 0.75 * (1 - k));
      ctx.drawImage(shard, bp.x - sw / 2, bp.y - sr * 0.82, sw, sr * 1.5);
    }
  }
  ctx.restore();
}

function drawZoneTexture(ctx, rect, z) {
  const tint = fxTintKey(z.color);
  const tex = tint === 'glow_core' ? 'flame' : tint;
  const img = fxImage(tex) || fxImage('flame');
  if (!img) return;
  const zp = map(rect, z.x, z.y);
  const zr = z.r * Math.min(rect.w, rect.h);
  const k = Math.max(0, z.life / z.maxLife);
  const h = zr * 1.9;
  const w = h * (img.width / img.height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.22 + 0.28 * k;
  ctx.drawImage(img, zp.x - w / 2, zp.y - h * 0.55, w, h);
  ctx.restore();
}

// 通用单位立绘：呼吸浮动、轻微摇摆、受击叠白
function drawUnitSprite(ctx, img, rect, e, clock, heightFactor) {
  const p = map(rect, e.x, e.y);
  const r = e.r * Math.min(rect.w, rect.h) * 1.15;
  const h = r * heightFactor;
  const w = h * (img.width / img.height);
  const bob = Math.sin(clock * 2.3 + e.id * 1.3) * 0.02;
  ctx.save();
  ctx.translate(p.x, p.y + r * 0.14);
  ctx.rotate(Math.sin(clock * 1.5 + e.id) * 0.02);
  const dx = -w / 2;
  const dy = -h * 0.94 + r * bob;
  ctx.drawImage(img, dx, dy, w, h);
  if (e.flash > 0.2) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45;
    ctx.drawImage(img, dx, dy, w, h);
    ctx.restore();
  }
  ctx.restore();
}

// 敌人立绘：Boss 与远程用单帧立绘，近战用序列帧；均未就绪时返回 false 交给几何绘制
function drawEnemySprite(ctx, rect, e, clock) {
  if (e.bossKind) {
    const bossImg = unitImage('boss_idle');
    if (!bossImg) return false;
    drawUnitSprite(ctx, bossImg, rect, e, clock, 4.4);
    if (e.charge > 0) {
      const bp = map(rect, e.x, e.y);
      const br = e.r * Math.min(rect.w, rect.h) * 1.15;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br * (1.3 + e.charge), 0, TAU);
      ctx.strokeStyle = 'rgba(255,92,77,0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    return true;
  }
  if (e.type === 'ranged') {
    const img = unitImage('ranged_idle');
    if (!img) return false;
    drawUnitSprite(ctx, img, rect, e, clock, 3.4);
    return true;
  }
  if (e.type !== 'melee') return false;
  const idle = getSequence('melee_idle');
  if (!idle) return false;
  const p = map(rect, e.x, e.y);
  const r = e.r * Math.min(rect.w, rect.h) * 1.15;
  const swing = getSequence('melee_swing');
  const swinging = !!(swing && typeof e.cool === 'number' && e.cool > 0 && e.cool < 0.45);
  const id = swinging ? 'melee_swing' : 'melee_idle';
  const anim = swinging ? swing : idle;
  const elapsed = swinging
    ? Math.max(0, (0.45 - e.cool) * 1000)
    : ((clock * 1000 + e.id * 137) % 1000);
  const h = r * 3.6;
  const w = h * (anim.manifest.frameSize.width / anim.manifest.frameSize.height);
  const x = p.x - w / 2;
  const y = p.y - h * 0.8;
  if (!drawSequenceFrame(ctx, id, elapsed, { x: x, y: y, width: w, height: h })) return false;
  if (e.flash > 0.2) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45;
    drawSequenceFrame(ctx, id, elapsed, { x: x, y: y, width: w, height: h });
    ctx.restore();
  }
  return true;
}

export function createArenaDrawer() {
  preloadArt();
  return function drawArena(ctx, world, view) {
    const W = view.width;
    const H = view.height;
    if (!W || !H) return;
    const rect = cameraRect(world, view);
    world.arenaRect = { x: 0, y: 0, w: W, h: H };
    world.unitPx = UNIT;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = COLORS.bgBottom;
    ctx.fillRect(0, 0, W, H);
    drawGround(ctx, rect, W, H, world);

    const shake = world.shake > 0 ? Math.sin(world.clock * 40) * world.shake * 3 : 0;
    ctx.save();
    ctx.translate(shake, shake * 0.5);

    // 地面区域（熔地/雷雨）：贴地一层暖色盘，随剩余时间变淡
    for (const z of (world.zones || [])) {
      drawZoneTexture(ctx, rect, z);
      const zp = map(rect, z.x, z.y);
      const zr = z.r * Math.min(rect.w, rect.h);
      const k = Math.max(0, z.life / z.maxLife);
      ctx.beginPath();
      ctx.arc(zp.x, zp.y, zr, 0, TAU);
      ctx.fillStyle = 'rgba(255,154,69,' + (0.1 + 0.16 * k) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,196,138,' + (0.15 + 0.5 * k) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const b of world.bursts) {
      drawBurstTextures(ctx, rect, b);
      const k = 1 - b.life / b.maxLife;
      const bp = map(rect, b.x, b.y);
      const br = b.radius * Math.min(rect.w, rect.h);
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br * (0.4 + k * 1.2), 0, TAU);
      ctx.strokeStyle = b.color || '#ffd7a0';
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(bp.x, bp.y, 1, bp.x, bp.y, br * (0.4 + k));
      g.addColorStop(0, 'rgba(255,255,255,' + (0.5 * (1 - k)) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br * (0.4 + k), 0, TAU);
      ctx.fill();
    }

    for (const b of world.bullets) {
      const bp = map(rect, b.x, b.y);
      const br = b.r * Math.min(rect.w, rect.h) * 1.6;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br * 1.7, 0, TAU);
      ctx.fillStyle = 'rgba(255,92,77,0.2)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br, 0, TAU);
      ctx.fillStyle = COLORS.warm;
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bp.x - br * 0.26, bp.y - br * 0.3, br * 0.3, 0, TAU);
      ctx.fillStyle = 'rgba(255,196,138,0.92)';
      ctx.fill();
    }

    for (const s of world.shots) {
      const sp = map(rect, s.x, s.y);
      const sr = (s.r || 0.02) * Math.min(rect.w, rect.h) * 1.6;
      const color = s.kind === 'summon'
        ? COLORS.summon
        : (s.spell && s.spell.dom === 'ice' ? COLORS.ice : s.spell && s.spell.dom === 'bolt' ? COLORS.bolt : COLORS.fire);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sr, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sr * 1.9, 0, TAU);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const station = (world.map && world.map.station) || (world.area && world.area.station);
    if (station) {
      const sp = map(rect, station.x, station.y);
      const near = world.stationNear;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 16, 0, TAU);
      ctx.strokeStyle = near ? 'rgba(140,230,255,0.95)' : 'rgba(120,180,235,0.5)';
      ctx.lineWidth = near ? 3 : 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 5, 0, TAU);
      ctx.fillStyle = near ? COLORS.player : 'rgba(140,200,255,0.6)';
      ctx.fill();
    }

    // 裂缝小路：守卫倒下后出现的绿色光门
    if (world.rift && world.rift.portal) {
      const gate = world.rift.portal;
      const gp = map(rect, gate.x, gate.y);
      const pulse = 0.5 + Math.sin(world.clock * 5) * 0.5;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 14 + pulse * 6, 0, TAU);
      ctx.strokeStyle = 'rgba(140,255,220,0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 16 + pulse * 10, 0, TAU);
      ctx.strokeStyle = 'rgba(90,220,190,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 9, 0, TAU);
      ctx.fillStyle = 'rgba(120,240,200,0.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 4 + pulse * 2, 0, TAU);
      ctx.fillStyle = '#B8FFEA';
      ctx.fill();
    }

    // 探索：关卡门与出口
    if (world.explore && world.map) {
      const unit = Math.min(rect.w, rect.h);
      if (world.explore.locked && world.map.gate) {
        const g = world.map.gate;
        const a = map(rect, g.x, g.y);
        const gw = Math.max(6, g.w * unit);
        const gh = Math.max(6, g.h * unit);
        ctx.fillStyle = 'rgba(30,36,48,0.95)';
        ctx.fillRect(a.x, a.y, gw, gh);
        ctx.strokeStyle = 'rgba(240,224,180,0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(a.x, a.y, gw, gh);
        ctx.beginPath();
        for (let i = 1; i < 4; i += 1) {
          const gy = a.y + (gh * i) / 4;
          ctx.moveTo(a.x + 3, gy);
          ctx.lineTo(a.x + gw - 3, gy);
        }
        ctx.stroke();
      }
      if (world.explore.exitReady && world.map.exit) {
        const ex = world.map.exit;
        const ep = map(rect, ex.x, ex.y);
        const er = Math.max(16, ex.r * unit);
        const pulse = 0.5 + Math.sin(world.clock * 4) * 0.5;
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, er * (0.72 + pulse * 0.1), 0, TAU);
        ctx.strokeStyle = 'rgba(255,214,140,0.9)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, er, 0, TAU);
        ctx.strokeStyle = 'rgba(180,230,255,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
        const glow = ctx.createRadialGradient(ep.x, ep.y, 2, ep.x, ep.y, er);
        glow.addColorStop(0, 'rgba(255,236,190,' + (0.32 + pulse * 0.2) + ')');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, er, 0, TAU);
        ctx.fill();
      }
    }

    // 机关：拉杆、石门、暗室宝箱
    if (world.map && ((world.map.mechanisms && world.map.mechanisms.length) || (world.map.chests && world.map.chests.length))) {
      const unit = Math.min(rect.w, rect.h);
      for (const d of world.map.doors || []) {
        const a = map(rect, d.x, d.y);
        const b = map(rect, d.x + d.w, d.y + d.h);
        const wpx = Math.max(3, b.x - a.x);
        const hpx = Math.max(3, b.y - a.y);
        const opened = world.doorOpen && world.doorOpen[d.id];
        const doorImg = terrainImage('door');
        if (opened) {
          if (doorImg) {
            ctx.save();
            ctx.globalAlpha = 0.32;
            ctx.drawImage(doorImg, a.x, a.y, wpx, hpx);
            ctx.restore();
          }
          ctx.strokeStyle = 'rgba(210,222,240,0.45)';
          ctx.lineWidth = 2;
          ctx.strokeRect(a.x, a.y, wpx, hpx);
        } else {
          if (doorImg) {
            ctx.drawImage(doorImg, a.x, a.y, wpx, hpx);
          } else {
            ctx.fillStyle = 'rgba(78,86,104,0.96)';
            ctx.fillRect(a.x, a.y, wpx, hpx);
          }
          ctx.strokeStyle = 'rgba(240,224,180,0.8)';
          ctx.lineWidth = 2;
          ctx.strokeRect(a.x, a.y, wpx, hpx);
          ctx.beginPath();
          ctx.moveTo(a.x + wpx / 2, a.y + 2);
          ctx.lineTo(a.x + wpx / 2, a.y + hpx - 2);
          ctx.stroke();
        }
      }
      // 电弧栅栏：铜柱 + 通电时的电弧
      for (const ar of world.map.arcs || []) {
        const t = (world.clock + (world.map.arcs.indexOf(ar) + 1) * 1.13) % ar.period;
        const on = t >= ar.warn && t < ar.warn + ar.active;
        const a = map(rect, ar.x, ar.y);
        const b = map(rect, ar.x + ar.w, ar.y + ar.h);
        const midY = a.y + (b.y - a.y) / 2;
        ctx.fillStyle = 'rgba(64,58,48,0.95)';
        ctx.fillRect(a.x - 4, a.y - 10, 6, (b.y - a.y) + 20);
        ctx.fillRect(b.x - 2, a.y - 10, 6, (b.y - a.y) + 20);
        if (on) {
          ctx.beginPath();
          const steps = 6;
          for (let i = 0; i <= steps; i += 1) {
            const x = a.x + ((b.x - a.x) * i) / steps;
            const y = midY + (i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 10);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = 'rgba(200,240,255,0.4)';
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(160,230,255,0.95)';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(120,170,190,0.32)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(a.x + 4, midY);
          ctx.lineTo(b.x - 4, midY);
          ctx.stroke();
        }
      }
      // 机关：拉杆与压板
      for (const m of world.map.mechanisms || []) {
        const c = map(rect, m.x, m.y);
        const rr = Math.max(7, m.r * unit);
        const near = world.player && Math.hypot(world.player.x - m.x, world.player.y - m.y) < m.r + 0.12;
        if (m.kind === 'plate') {
          const held = !!(world.plateHold && world.plateHold[m.id] > 0);
          const latched = !!(world.doorLatch && world.doorLatch[m.door]);
          const pr = held ? rr * 0.82 : rr;
          ctx.fillStyle = held ? 'rgba(70,64,56,0.96)' : 'rgba(98,92,82,0.92)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, pr, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = held || latched ? 'rgba(255,214,140,0.95)' : 'rgba(164,152,134,0.85)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(40,36,30,0.55)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, pr * 0.55, 0, TAU);
          ctx.stroke();
          if (held) {
            const k = Math.max(0, Math.min(1, world.plateHold[m.id] / (m.hold || 5)));
            ctx.strokeStyle = 'rgba(255,226,150,0.8)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(c.x, c.y, rr * 1.35, -Math.PI / 2, -Math.PI / 2 + TAU * k);
            ctx.stroke();
          }
          continue;
        }
        // 钥匙：悬浮的钥匙形，拿过后不再画
        if (m.kind === 'key') {
          const got = !!(world.mechOn && world.mechOn[m.id]);
          if (!got) {
            const bob = Math.sin(world.clock * 3) * rr * 0.18;
            ctx.save();
            ctx.translate(c.x, c.y + bob);
            ctx.fillStyle = 'rgba(255,214,120,0.95)';
            ctx.beginPath();
            ctx.arc(-rr * 0.25, 0, rr * 0.42, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = 'rgba(120,84,26,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,226,150,0.95)';
            ctx.fillRect(rr * 0.1, -rr * 0.16, rr * 0.95, rr * 0.32);
            ctx.fillRect(rr * 0.72, rr * 0.04, rr * 0.22, rr * 0.34);
            ctx.restore();
            const pulse = 0.35 + 0.3 * Math.sin(world.clock * 4);
            ctx.strokeStyle = 'rgba(255,226,150,' + pulse.toFixed(2) + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(c.x, c.y, rr * 1.5, 0, TAU);
            ctx.stroke();
          }
          continue;
        }
        const leverImg = terrainImage('lever');
        if (leverImg) {
          const lw = rr * 2.2;
          const lh = lw * (leverImg.height / leverImg.width);
          ctx.drawImage(leverImg, c.x - lw / 2, c.y - lh * 0.72, lw, lh);
        } else {
          ctx.fillStyle = 'rgba(48,42,36,0.9)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr, 0, TAU);
          ctx.fill();
        }
        ctx.strokeStyle = near ? 'rgba(255,214,140,0.95)' : 'rgba(150,128,96,0.85)';
        ctx.lineWidth = near ? 3 : 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr, 0, TAU);
        ctx.stroke();
        const tilt = world.doorOpen && world.doorOpen[m.door] ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + tilt * rr * 0.5, c.y - rr * 0.85);
        ctx.strokeStyle = near ? 'rgba(255,236,190,0.95)' : 'rgba(206,190,160,0.8)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(c.x + tilt * rr * 0.5, c.y - rr * 0.85, rr * 0.24, 0, TAU);
        ctx.fillStyle = near ? '#FFE066' : 'rgba(220,200,150,0.75)';
        ctx.fill();
      }
      for (const ch of world.map.chests || []) {
        if (world['loot_' + ch.id]) continue;
        const c = map(rect, ch.x, ch.y);
        const rr = Math.max(8, ch.r * unit);
        const chestImg = terrainImage('chest');
        if (chestImg) {
          const cw = rr * 2.2;
          const chh = cw * (chestImg.height / chestImg.width);
          ctx.drawImage(chestImg, c.x - cw / 2, c.y - chh * 0.55, cw, chh);
        } else {
          ctx.fillStyle = 'rgba(124,86,46,0.96)';
          ctx.fillRect(c.x - rr, c.y - rr * 0.7, rr * 2, rr * 1.4);
          ctx.strokeStyle = 'rgba(38,28,18,0.9)';
          ctx.lineWidth = 2;
          ctx.strokeRect(c.x - rr, c.y - rr * 0.7, rr * 2, rr * 1.4);
          ctx.fillStyle = 'rgba(255,214,140,0.95)';
          ctx.fillRect(c.x - rr * 0.18, c.y - rr * 0.7, rr * 0.36, rr * 1.4);
        }
        const pulse = 0.4 + 0.3 * Math.sin(world.clock * 3);
        ctx.strokeStyle = 'rgba(255,226,150,' + pulse.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr * 1.5, 0, TAU);
        ctx.stroke();
      }
    }

    // 火柱陷阱：出口圆盘 + 预警圈 + 喷发火焰
    if (world.traps && world.traps.length) {
      const unit = Math.min(rect.w, rect.h);
      for (const tr of world.traps) {
        const c = map(rect, tr.x, tr.y);
        const rr = Math.max(6, tr.r * unit);
        // 摆锯：轨道 + 旋转锯片
        if (tr.kind === 'saw') {
          const half = (tr.span || 0) * 0.5;
          const a = map(rect, tr.bx - (tr.axis === 'y' ? 0 : half), tr.by - (tr.axis === 'y' ? half : 0));
          const b = map(rect, tr.bx + (tr.axis === 'y' ? 0 : half), tr.by + (tr.axis === 'y' ? half : 0));
          ctx.strokeStyle = 'rgba(128,110,88,0.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(world.clock * 8);
          ctx.beginPath();
          for (let i = 0; i < 8; i += 1) {
            const ang = (i / 8) * TAU;
            ctx.lineTo(Math.cos(ang) * rr * 1.3, Math.sin(ang) * rr * 1.3);
            ctx.lineTo(Math.cos(ang + TAU / 16) * rr * 0.82, Math.sin(ang + TAU / 16) * rr * 0.82);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(198,206,220,0.9)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(54,60,74,0.85)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, rr * 0.34, 0, TAU);
          ctx.fillStyle = 'rgba(96,74,62,0.95)';
          ctx.fill();
          ctx.restore();
          if (tr.cd > 0) {
            ctx.strokeStyle = 'rgba(255,140,110,0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(c.x, c.y, rr * 1.55, 0, TAU);
            ctx.stroke();
          }
          continue;
        }
        // 地刺：嵌在地面的铁盘，弹出时才画尖刺
        if (tr.kind === 'spike') {
          const out = tr.t >= tr.warn && tr.t < tr.warn + tr.active;
          ctx.fillStyle = 'rgba(30,32,40,0.85)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = out ? 'rgba(232,238,250,0.9)' : 'rgba(120,126,142,0.85)';
          ctx.lineWidth = 2;
          ctx.stroke();
          if (out) {
            const spikeImg = terrainImage('spikes');
            if (spikeImg) {
              const sw = rr * 2.6;
              const sh = sw * (spikeImg.height / spikeImg.width);
              ctx.drawImage(spikeImg, c.x - sw / 2, c.y - sh * 0.82, sw, sh);
            } else {
              ctx.fillStyle = 'rgba(226,232,246,0.95)';
              for (let i = 0; i < 4; i += 1) {
                const ang = (i / 4) * TAU + Math.PI / 4;
                const bx0 = c.x + Math.cos(ang) * rr * 0.45;
                const by0 = c.y + Math.sin(ang) * rr * 0.45;
                const tx = c.x + Math.cos(ang) * rr * 0.95;
                const ty = c.y + Math.sin(ang) * rr * 0.95;
                const px = Math.cos(ang + Math.PI / 2) * rr * 0.22;
                const py = Math.sin(ang + Math.PI / 2) * rr * 0.22;
                ctx.beginPath();
                ctx.moveTo(bx0 + px, by0 + py);
                ctx.lineTo(bx0 - px, by0 - py);
                ctx.lineTo(tx, ty);
                ctx.closePath();
                ctx.fill();
              }
            }
          } else if (tr.t < tr.warn) {
            const k = tr.warn > 0 ? tr.t / tr.warn : 0;
            ctx.beginPath();
            ctx.arc(c.x, c.y, rr * (1.25 - 0.2 * k), 0, TAU);
            ctx.strokeStyle = 'rgba(206,222,255,' + (0.25 + 0.5 * k) + ')';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          continue;
        }
        // 毒雾：几层飘动的浊绿色雾团
        if (tr.kind === 'mist') {
          for (let i = 0; i < 3; i += 1) {
            const ph = world.clock * (0.35 + i * 0.12) + i * 2.1;
            const ox = Math.cos(ph) * rr * 0.35;
            const oy = Math.sin(ph * 0.8) * rr * 0.28;
            const rad = rr * (0.95 - i * 0.16);
            const g = ctx.createRadialGradient(c.x + ox, c.y + oy, rad * 0.15, c.x + ox, c.y + oy, rad);
            g.addColorStop(0, 'rgba(150,196,120,0.5)');
            g.addColorStop(0.6, 'rgba(96,148,86,0.34)');
            g.addColorStop(1, 'rgba(48,82,52,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(c.x + ox, c.y + oy, rad, 0, TAU);
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(120,180,110,0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr, 0, TAU);
          ctx.stroke();
          continue;
        }
        // 霜雾：冷蓝雾面 + 绕圈结霜颗粒
        if (tr.kind === 'frost') {
          const fg = ctx.createRadialGradient(c.x, c.y, rr * 0.2, c.x, c.y, rr);
          fg.addColorStop(0, 'rgba(196,238,255,0.4)');
          fg.addColorStop(1, 'rgba(120,196,232,0.12)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(196,238,255,0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(232,250,255,0.75)';
          for (let i = 0; i < 6; i += 1) {
            const ang = (i / 6) * TAU + world.clock * 0.3;
            const dr = rr * (0.35 + (i % 3) * 0.2);
            ctx.beginPath();
            ctx.arc(c.x + Math.cos(ang) * dr, c.y + Math.sin(ang) * dr, 2, 0, TAU);
            ctx.fill();
          }
          continue;
        }
        const burning = tr.t >= tr.warn && tr.t < tr.warn + tr.active;
        const warning = tr.t < tr.warn;
        if (burning) {
          const g = ctx.createRadialGradient(c.x, c.y, rr * 0.1, c.x, c.y, rr * 1.5);
          g.addColorStop(0, 'rgba(255,236,180,0.95)');
          g.addColorStop(0.45, 'rgba(255,140,60,0.7)');
          g.addColorStop(1, 'rgba(120,30,10,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr * 1.5, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,214,140,0.9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr, 0, TAU);
          ctx.stroke();
        } else {
          const ventImg = terrainImage('vent');
          if (ventImg) {
            const vw = rr * 1.7;
            const vh = vw * (ventImg.height / ventImg.width);
            ctx.drawImage(ventImg, c.x - vw / 2, c.y - vh * 0.5, vw, vh);
          } else {
            ctx.fillStyle = 'rgba(36,30,26,0.85)';
            ctx.beginPath();
            ctx.arc(c.x, c.y, rr * 0.55, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = 'rgba(120,96,70,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          if (warning) {
            const k = tr.warn > 0 ? tr.t / tr.warn : 0;
            ctx.beginPath();
            ctx.arc(c.x, c.y, rr * (1.35 - 0.3 * k), 0, TAU);
            ctx.strokeStyle = 'rgba(255,170,90,' + (0.25 + 0.55 * k) + ')';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      }
    }

    // 浅水：冷色水面 + 慢波纹
    if (world.map && world.map.water && world.map.water.length) {
      for (const wt of world.map.water) {
        const a = map(rect, wt.x, wt.y);
        const b = map(rect, wt.x + wt.w, wt.y + wt.h);
        const wpx = Math.max(2, b.x - a.x);
        const hpx = Math.max(2, b.y - a.y);
        const grad = ctx.createLinearGradient(a.x, a.y, a.x, a.y + hpx);
        grad.addColorStop(0, 'rgba(74,132,168,0.62)');
        grad.addColorStop(1, 'rgba(40,88,124,0.74)');
        ctx.fillStyle = grad;
        ctx.fillRect(a.x, a.y, wpx, hpx);
        ctx.strokeStyle = 'rgba(180,226,244,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(a.x, a.y, wpx, hpx);
        ctx.strokeStyle = 'rgba(206,240,255,0.3)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 3; i += 1) {
          const k = (world.clock * 0.22 + i / 3) % 1;
          const ry = a.y + hpx * (0.22 + i * 0.28);
          ctx.globalAlpha = 0.55 * (1 - k);
          if (ctx.ellipse) {
            ctx.beginPath();
            ctx.ellipse(a.x + wpx * 0.5, ry, wpx * (0.16 + k * 0.3), hpx * (0.05 + k * 0.09), 0, 0, TAU);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(a.x + wpx * 0.5, ry, wpx * (0.1 + k * 0.16), 0, TAU);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    // 高台：台面 + 侧面阴影 + 顶边亮线，斜坡画成梯形
    if (world.map && world.map.plats && world.map.plats.length) {
      const unit = Math.min(rect.w, rect.h);
      for (const pl of world.map.plats) {
        const a = map(rect, pl.x, pl.y);
        const b = map(rect, pl.x + pl.w, pl.y + pl.h);
        const wpx = Math.max(2, b.x - a.x);
        const hpx = Math.max(2, b.y - a.y);
        const face = Math.max(8, 0.055 * unit);
        const top = ctx.createLinearGradient(a.x, a.y, a.x, a.y + hpx);
        top.addColorStop(0, 'rgba(126,132,150,0.94)');
        top.addColorStop(1, 'rgba(96,102,124,0.94)');
        ctx.fillStyle = top;
        ctx.fillRect(a.x, a.y, wpx, hpx);
        ctx.fillStyle = 'rgba(44,50,66,0.95)';
        ctx.fillRect(a.x, a.y + hpx - 1, wpx, face);
        ctx.fillStyle = 'rgba(226,232,244,0.5)';
        ctx.fillRect(a.x, a.y, wpx, 2);
        ctx.strokeStyle = 'rgba(24,28,38,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(a.x, a.y, wpx, hpx + face);
      }
      for (const rp of world.map.ramps || []) {
        const a = map(rect, rp.x, rp.y);
        const b = map(rect, rp.x + rp.w, rp.y + rp.h);
        ctx.beginPath();
        if (rp.axis === 'y') {
          ctx.moveTo(a.x + 6, a.y);
          ctx.lineTo(b.x - 6, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(a.x, b.y);
        } else {
          ctx.moveTo(a.x, a.y + 6);
          ctx.lineTo(b.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(a.x, b.y - 6);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(118,124,146,0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(30,34,46,0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    for (const e of world.enemies) drawEnemy(ctx, rect, e, world.clock);
    drawPlayer(ctx, rect, world.player, world);

    // 伤害飘字：命中越重字越大、颜色越暖
    if (world.floaters && world.floaters.length) {
      ctx.textAlign = 'center';
      for (const fl of world.floaters) {
        const fp = map(rect, fl.x, fl.y);
        const k = 1 - fl.life / fl.maxLife;
        ctx.globalAlpha = fl.life < 0.22 ? Math.max(0, fl.life / 0.22) : 1;
        ctx.font = 'bold ' + (fl.color === '#FFC48A' ? 17 : 13) + 'px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fp.x, fp.y - k * 16);
      }
      ctx.globalAlpha = 1;
    }

    if (world.drag.active) {
      ctx.fillStyle = 'rgba(10,20,50,0.35)';
      ctx.fillRect(0, 0, W, H);
      // 可拖对象描边：己方造物青蓝、敌方弹幕珊瑚红
      for (const s of world.shots) {
        const sp = map(rect, s.x, s.y);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 14, 0, TAU);
        ctx.strokeStyle = 'rgba(120,230,255,0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      for (const b of world.bullets) {
        const bp = map(rect, b.x, b.y);
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 13, 0, TAU);
        ctx.strokeStyle = 'rgba(255,120,110,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const from = world.drag.from;
      if (from) {
        const obj = from.kind === 'player'
          ? { x: world.player.x, y: world.player.y }
          : (world.shots.find(function (s) { return s.id === from.id; }) || null);
        if (obj) {
          const a = map(rect, obj.x, obj.y);
          const b = map(rect, world.drag.x, world.drag.y);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = 'rgba(140,220,255,0.9)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, 16, 0, TAU);
          ctx.strokeStyle = 'rgba(140,220,255,0.8)';
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(160,220,255,0.95)';
      ctx.font = 'bold 14px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('凝滞中 · 拖一个对象到另一个上', W / 2, 46);
      const left = world.drag.duration > 0 ? Math.max(0, world.drag.timer / world.drag.duration) : 0;
      const barW = W * 0.44;
      const barX = (W - barW) / 2;
      const barY = 54;
      ctx.fillStyle = 'rgba(160,220,255,0.22)';
      ctx.fillRect(barX, barY, barW, 4);
      ctx.fillStyle = left < 0.3 ? '#FFC48A' : '#8ee6ff';
      ctx.fillRect(barX, barY, barW * left, 4);
    }

    ctx.restore();
  };
}
