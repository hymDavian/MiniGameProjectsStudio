/**
 * IconKit —— 道具 / 装备槽图标：**先用程序化画的图兜底，真美术到位后热替换**。
 *
 * 规则和 AssetRegistry 一致：
 *   · `data/assets.json` 里 `icon.item.<key>` / `icon.slot.<slot>` 若 state!=todo → 直接用那张图
 *   · 否则用 canvas 现画一张 64×64（体素扁平风，跟游戏调色一致），走 dataURL
 * 所以素材没做之前，背包/商店/铁匠不再是一格字；做完在物编把 state 改 done 即可换上。
 *
 * `iconKeyForItem` / `tintForItem` 是纯函数，node 自测可直接断言。
 */
import { iconUrl } from './AssetRegistry.js';

export const ICON_SIZE = 64;

/** 游戏调色（与 style.css / 体素模型保持同一套） */
const C = {
  ink: '#0b100c',
  steelHi: '#e2ebec', steel: '#b4c1c3', steelDk: '#79878a',
  goldHi: '#f7d78d', gold: '#e0b25c', goldDk: '#9a6d24',
  woodHi: '#9c6d43', wood: '#744a2b', woodDk: '#472b18',
  leather: '#7d4b2e', leatherDk: '#4d2b16',
  glass: 'rgba(208,234,238,0.40)', glassRim: '#89b3bd',
  blood: '#bb3c3c', cyan: '#4fb4c8', green: '#63b871', violet: '#8f66c8',
  parch: '#e9dcbc', parchDk: '#bdaa80',
  flame: '#ee8f3a', flameHi: '#ffd768',
};

/* ---------------- 纯映射：道具 → 图标 key / 主色 ---------------- */

const ID_KEY = {
  potion: 'potion_heal',
  haste_potion: 'potion_haste',
  ward_potion: 'potion_ward',
  camp_torch: 'torch',
  iron_ore: 'ore',
  mystic_gem: 'gem',
  speed_rune: 'rune',
  str_book: 'book',
  agi_book: 'book',
  int_book: 'book',
};

const BOOK_TINT = { str_book: C.blood, agi_book: C.green, int_book: C.cyan };
/** 护甲按材质换主色：重甲=钢、中甲=皮革、轻甲=布 */
const ARMOR_TINT = { heavy: '#8f9b9d', medium: '#7d4b2e', unarmored: '#5d6b52' };

/** 归一化成 14 种可绘制形状之一 */
export function iconKeyForItem(item) {
  if (!item) return 'unknown';
  if (item.iconKey) return item.iconKey;
  const id = item.id || '';
  if (ID_KEY[id]) return ID_KEY[id];
  if (item.slot) return item.slot;
  if (item.mat) return 'ore';
  if (item.consumable) return 'potion_heal';
  return 'unknown';
}

export function tintForItem(item) {
  if (!item) return null;
  if (BOOK_TINT[item.id]) return BOOK_TINT[item.id];
  if (item.slot === 'armor') return ARMOR_TINT[item.statMods?.armor] || C.steel;
  return null;
}

/** 简易明暗：把 #rrggbb 提亮/压暗 k 倍（k>1 亮，k<1 暗） */
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  const r = cl((n >> 16) & 255), g = cl((n >> 8) & 255), b = cl(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/* ---------------- canvas 工具 ---------------- */

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function fillStroke(ctx, fill, stroke = C.ink, lw = 2.4) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/* ---------------- 14 种形状 ---------------- */

function drawWeapon(ctx) {
  // 剑身（加宽一点，24px 下也能看出是把剑）
  poly(ctx, [[32, 4], [41, 21], [39, 40], [25, 40], [23, 21]]);
  const g = ctx.createLinearGradient(22, 5, 42, 40);
  g.addColorStop(0, C.steelHi);
  g.addColorStop(0.55, C.steel);
  g.addColorStop(1, C.steelDk);
  fillStroke(ctx, g);
  // 中脊
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.lineTo(32, 38);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#ffffff88';
  ctx.stroke();
  // 护手
  rr(ctx, 15, 40, 34, 7, 3.5);
  fillStroke(ctx, C.gold, C.ink, 2);
  // 握把
  rr(ctx, 28, 47, 8, 11, 2.5);
  fillStroke(ctx, C.leather, C.ink, 2);
  // 柄头
  circle(ctx, 32, 60, 4);
  fillStroke(ctx, C.gold, C.ink, 2);
}

function drawShield(ctx) {
  poly(ctx, [[13, 11], [51, 11], [51, 33], [32, 55], [13, 33]]);
  const g = ctx.createLinearGradient(16, 12, 48, 52);
  g.addColorStop(0, C.woodHi);
  g.addColorStop(1, C.woodDk);
  fillStroke(ctx, g);
  // 板缝
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#00000044';
  [24, 32, 40].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 13);
    ctx.lineTo(x, 44 - Math.abs(32 - x) * 1.4);
    ctx.stroke();
  });
  // 金边
  poly(ctx, [[17, 15], [47, 15], [47, 32], [32, 50], [17, 32]]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.goldDk;
  ctx.stroke();
  // 盾心
  circle(ctx, 32, 29, 6.2);
  fillStroke(ctx, C.gold, C.ink, 1.8);
  circle(ctx, 32, 29, 2.2);
  ctx.fillStyle = C.ink;
  ctx.fill();
}

function drawArmor(ctx, tone = C.steel) {
  // 躯干
  poly(ctx, [[19, 13], [45, 13], [47, 27], [41, 30], [41, 51], [23, 51], [23, 30], [17, 27]]);
  const g = ctx.createLinearGradient(18, 14, 46, 50);
  g.addColorStop(0, shade(tone, 1.22));
  g.addColorStop(0.55, tone);
  g.addColorStop(1, shade(tone, 0.7));
  fillStroke(ctx, g);
  // 肩甲
  rr(ctx, 12, 15, 10, 12, 3);
  fillStroke(ctx, C.leather, C.ink, 2);
  rr(ctx, 42, 15, 10, 12, 3);
  fillStroke(ctx, C.leather, C.ink, 2);
  // 领口
  poly(ctx, [[27, 13], [37, 13], [32, 21]]);
  fillStroke(ctx, '#2a352c', C.ink, 1.6);
  // 甲片线 + 铆钉
  ctx.strokeStyle = '#00000055';
  ctx.lineWidth = 1.4;
  [26, 34, 42].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(40, y);
    ctx.stroke();
  });
  ctx.fillStyle = C.gold;
  [[25, 18], [39, 18]].forEach(([x, y]) => {
    circle(ctx, x, y, 1.9);
    ctx.fill();
  });
}

function drawBoots(ctx) {
  const boot = (x) => {
    // 靴筒
    rr(ctx, x, 14, 15, 27, 3);
    fillStroke(ctx, C.leather, C.ink, 2.2);
    // 鞋面
    poly(ctx, [[x - 5, 41], [x + 15, 41], [x + 17, 48], [x + 13, 51], [x - 5, 51], [x - 7, 47]]);
    fillStroke(ctx, C.leatherDk, C.ink, 2.2);
    // 靴带
    ctx.strokeStyle = C.goldDk;
    ctx.lineWidth = 2;
    [22, 30].forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(x + 1, y);
      ctx.lineTo(x + 14, y);
      ctx.stroke();
    });
  };
  boot(8);
  boot(37);
}

function drawRing(ctx) {
  circle(ctx, 32, 36, 13.5);
  ctx.lineWidth = 7;
  ctx.strokeStyle = C.gold;
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = C.ink;
  circle(ctx, 32, 36, 17);
  ctx.stroke();
  circle(ctx, 32, 36, 10);
  ctx.stroke();
  // 宝石
  poly(ctx, [[32, 9], [41, 19], [32, 27], [23, 19]]);
  fillStroke(ctx, C.blood, C.ink, 2);
  ctx.beginPath();
  ctx.moveTo(28, 17);
  ctx.lineTo(33, 13);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#ffffff99';
  ctx.stroke();
}

function drawRelic(ctx) {
  const hex = (r, inset = 0) => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      pts.push([32 + Math.cos(a) * (r - inset), 33 + Math.sin(a) * (r - inset)]);
    }
    return pts;
  };
  poly(ctx, hex(23));
  const g = ctx.createLinearGradient(14, 12, 50, 54);
  g.addColorStop(0, '#3a2f24');
  g.addColorStop(1, '#191410');
  fillStroke(ctx, g);
  poly(ctx, hex(23, 6));
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = C.gold;
  ctx.stroke();
  // 血滴符文
  ctx.beginPath();
  ctx.moveTo(32, 20);
  ctx.bezierCurveTo(40, 28, 40, 34, 32, 40);
  ctx.bezierCurveTo(24, 34, 24, 28, 32, 20);
  fillStroke(ctx, C.blood, C.ink, 1.8);
}

function drawPotion(ctx, color, extra) {
  // 瓶塞
  rr(ctx, 27, 6, 10, 6, 2);
  fillStroke(ctx, C.wood, C.ink, 2);
  // 瓶颈
  rr(ctx, 28.5, 11, 7, 10, 2);
  fillStroke(ctx, C.glass, C.glassRim, 1.8);
  // 瓶身
  circle(ctx, 32, 36, 15);
  fillStroke(ctx, C.glass, C.glassRim, 2.2);
  // 药液（下半圆）
  ctx.save();
  circle(ctx, 32, 36, 13.4);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(17, 35, 30, 20);
  ctx.restore();
  // 高光
  ctx.beginPath();
  ctx.arc(32, 36, 9, Math.PI * 1.05, Math.PI * 1.45);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#ffffffaa';
  ctx.stroke();
  if (extra === 'haste') {
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 2;
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(48, 28 + s * 6);
      ctx.lineTo(56, 28 + s * 6);
      ctx.stroke();
    });
  }
  if (extra === 'ward') {
    poly(ctx, [[32, 28], [38, 31], [38, 37], [32, 41], [26, 37], [26, 31]]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#eaf6ff';
    ctx.stroke();
  }
}

function drawTorch(ctx) {
  // 木柄
  poly(ctx, [[27, 59], [35, 59], [39, 30], [31, 29]]);
  fillStroke(ctx, C.wood, C.ink, 2.2);
  // 缠布
  rr(ctx, 29, 33, 10, 7, 2);
  fillStroke(ctx, C.leather, C.ink, 1.8);
  // 火焰
  ctx.beginPath();
  ctx.moveTo(33, 27);
  ctx.bezierCurveTo(45, 20, 38, 10, 34, 4);
  ctx.bezierCurveTo(31, 13, 21, 19, 25, 27);
  ctx.closePath();
  fillStroke(ctx, C.flame, C.ink, 2);
  ctx.beginPath();
  ctx.moveTo(33, 24);
  ctx.bezierCurveTo(38, 20, 35, 14, 33, 10);
  ctx.bezierCurveTo(31, 16, 27, 19, 29, 24);
  ctx.closePath();
  ctx.fillStyle = C.flameHi;
  ctx.fill();
}

function drawOre(ctx) {
  poly(ctx, [[11, 44], [17, 24], [30, 17], [45, 21], [53, 35], [47, 50], [22, 53]]);
  const g = ctx.createLinearGradient(14, 18, 50, 52);
  g.addColorStop(0, '#9aa3a0');
  g.addColorStop(1, '#5d6863');
  fillStroke(ctx, g);
  // 断面
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#00000055';
  ctx.beginPath();
  ctx.moveTo(24, 20);
  ctx.lineTo(30, 36);
  ctx.lineTo(46, 40);
  ctx.stroke();
  // 矿点
  [[27, 30], [38, 27], [34, 45]].forEach(([x, y]) => {
    poly(ctx, [[x, y - 4], [x + 4, y], [x, y + 4], [x - 4, y]]);
    ctx.fillStyle = C.goldHi;
    ctx.fill();
  });
}

function drawGem(ctx) {
  poly(ctx, [[32, 6], [49, 25], [32, 57], [15, 25]]);
  const g = ctx.createLinearGradient(16, 8, 46, 54);
  g.addColorStop(0, '#b98de8');
  g.addColorStop(1, '#5a3d8c');
  fillStroke(ctx, g);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#ffffff77';
  ctx.beginPath();
  ctx.moveTo(15, 25);
  ctx.lineTo(49, 25);
  ctx.moveTo(32, 6);
  ctx.lineTo(25, 25);
  ctx.moveTo(32, 6);
  ctx.lineTo(39, 25);
  ctx.moveTo(25, 25);
  ctx.lineTo(32, 57);
  ctx.stroke();
}

function drawRune(ctx) {
  // 符纸
  poly(ctx, [[16, 8], [48, 8], [48, 50], [16, 50]]);
  fillStroke(ctx, C.parch, C.parchDk, 2.2);
  // 朱砂笔画
  ctx.strokeStyle = '#b8342f';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(32, 14);
  ctx.lineTo(32, 42);
  ctx.moveTo(22, 22);
  ctx.lineTo(42, 22);
  ctx.moveTo(24, 34);
  ctx.lineTo(40, 34);
  ctx.stroke();
  // 印
  rr(ctx, 33, 38, 11, 9, 2);
  ctx.fillStyle = '#b8342f';
  ctx.fill();
  // 下摆撕裂感
  poly(ctx, [[16, 50], [48, 50], [44, 56], [36, 52], [28, 57], [20, 52]]);
  ctx.fillStyle = C.parchDk;
  ctx.fill();
}

function drawBook(ctx, tint) {
  // 封面
  rr(ctx, 13, 10, 38, 44, 4);
  fillStroke(ctx, tint, C.ink, 2.4);
  // 书脊
  rr(ctx, 13, 10, 8, 44, 3);
  fillStroke(ctx, '#00000055', C.ink, 1.8);
  // 书页
  rr(ctx, 21, 15, 27, 34, 2);
  fillStroke(ctx, C.parch, C.parchDk, 1.6);
  ctx.strokeStyle = '#00000033';
  ctx.lineWidth = 1.2;
  [23, 28, 33, 38].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(45, y);
    ctx.stroke();
  });
  // 金属角
  [[13, 10], [43, 10], [13, 46], [43, 46]].forEach(([x, y]) => {
    rr(ctx, x, y, 8, 8, 2);
    ctx.fillStyle = C.gold;
    ctx.fill();
  });
}

function drawUnknown(ctx) {
  rr(ctx, 14, 14, 36, 36, 6);
  fillStroke(ctx, '#1d2a20', '#3d5142', 2);
  ctx.fillStyle = '#7f8f80';
  ctx.font = '700 24px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 32, 33);
}

/* ---------------- 缓存 + 对外 API ---------------- */

let _ctx = null;
const _cache = new Map();

function getCtx() {
  if (typeof document === 'undefined') return null;
  if (!_ctx) {
    const cv = document.createElement('canvas');
    cv.width = ICON_SIZE;
    cv.height = ICON_SIZE;
    _ctx = cv.getContext('2d');
  }
  return _ctx;
}

/** 画一张并返回 dataURL；node 环境返回 null（自测只断言映射） */
export function drawIcon(key, tint) {
  const ctx = getCtx();
  if (!ctx) return null;
  const cacheKey = `${key}|${tint || ''}`;
  if (_cache.has(cacheKey)) return _cache.get(cacheKey);
  ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
  ctx.lineCap = 'round';
  switch (key) {
    case 'weapon': drawWeapon(ctx); break;
    case 'shield': drawShield(ctx); break;
    case 'armor': drawArmor(ctx, tint || C.steel); break;
    case 'boots': drawBoots(ctx); break;
    case 'ring': drawRing(ctx); break;
    case 'relic': drawRelic(ctx); break;
    case 'potion_heal': drawPotion(ctx, C.blood); break;
    case 'potion_haste': drawPotion(ctx, C.green, 'haste'); break;
    case 'potion_ward': drawPotion(ctx, C.cyan, 'ward'); break;
    case 'torch': drawTorch(ctx); break;
    case 'ore': drawOre(ctx); break;
    case 'gem': drawGem(ctx); break;
    case 'rune': drawRune(ctx); break;
    case 'book': drawBook(ctx, tint || C.blood); break;
    default: drawUnknown(ctx);
  }
  const url = ctx.canvas.toDataURL('image/png');
  _cache.set(cacheKey, url);
  return url;
}

/** 装备槽图标（空槽也画，用低透明度当剪影） */
export function slotIcon(slot) {
  const real = iconUrl('slot', slot);
  if (real) return real;
  return drawIcon(slot);
}

/** 道具图标：item 可以是 items.json 里的对象，也可以只有 id */
export function itemIcon(item) {
  const key = iconKeyForItem(item);
  const real = iconUrl('item', key);
  if (real) return real;
  return drawIcon(key, tintForItem(item));
}

/** 立绘/头像兜底：3D 体素小人已有，这里只给「没有头像时」的色块 */
export function avatarFallback(name = '?', hue = 0) {
  const ctx = getCtx();
  if (!ctx) return null;
  const key = `avatar|${name}|${hue}`;
  if (_cache.has(key)) return _cache.get(key);
  ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
  circle(ctx, 32, 32, 30);
  ctx.fillStyle = `hsl(${hue} 28% 22%)`;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(224,178,92,0.5)';
  ctx.stroke();
  ctx.fillStyle = '#e9dcbc';
  ctx.font = '700 26px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(name).slice(0, 1), 32, 34);
  const url = ctx.canvas.toDataURL('image/png');
  _cache.set(key, url);
  return url;
}