// 战场地形绘制：只读 world.terrain 的矩形区域，用有机轮廓、平铺纹理与程序化水波
// 替换原来的纯色方块边框；不新增第二套地形数据，也不改变任何通行或碰撞判定。
import { terrainPattern } from './terrainArt.js';

const TAU = Math.PI * 2;

function hash01(n) {
    const x = Math.sin(n * 12.9898 + 3.17) * 43758.5453;
    return x - Math.floor(x);
}

export function withAlpha(color, alpha) {
    if (typeof color !== 'string' || color.charAt(0) !== '#') return color;
    const raw = color.slice(1);
    const full = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw;
    if (full.length !== 6) return color;
    const num = parseInt(full, 16);
    if (!isFinite(num)) return color;
    return 'rgba(' + ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255) + ',' + alpha + ')';
}

// 超椭圆轮廓加轻微起伏：方形度越低越圆润，起伏让边界像自然地貌而不是直角方块。
export function organicPath(ctx, x, y, w, h, opt) {
    const o = opt || {};
    const cx = x + w / 2, cy = y + h / 2;
    const a = Math.max(1, w / 2), b = Math.max(1, h / 2);
    const square = o.square || 5;
    const e = 2 / square;
    const wobble = o.wobble || 0;
    const seed = o.seed || 0;
    const steps = o.steps || 84;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
        const t = i / steps * TAU;
        const ct = Math.cos(t), st = Math.sin(t);
        const sx = (ct < 0 ? -1 : 1) * Math.pow(Math.abs(ct), e);
        const sy = (st < 0 ? -1 : 1) * Math.pow(Math.abs(st), e);
        const r = 1 + wobble * Math.sin(3 * t + seed) + wobble * 0.6 * Math.sin(5 * t + seed * 2.3);
        const px = cx + sx * a * r, py = cy + sy * b * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
}

// 先按有机轮廓裁剪，再铺平铺纹理；纹理缺失时用纯色降级。
function fillTexture(ctx, key, bounds, pathFn, fallbackColor, alpha) {
    const pattern = terrainPattern(ctx, key);
    ctx.save();
    pathFn();
    ctx.clip();
    if (pattern) {
        if (alpha !== undefined && alpha < 1) ctx.globalAlpha = alpha;
        ctx.fillStyle = pattern;
        ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    } else if (fallbackColor) {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    }
    ctx.restore();
    return Boolean(pattern);
}

function softStroke(ctx, pathFn, color, width) {
    ctx.save();
    pathFn();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2;
    ctx.stroke();
    ctx.restore();
}

// 沿水流方向漂移的短波纹：位置由序号决定，时间只推进相位，暂停时自然静止。
function flowStreaks(ctx, left, top, w, h, elapsed, opt) {
    const vertical = h >= w;
    const long = vertical ? h : w;
    const short = vertical ? w : h;
    const gap = opt.gap || 44;
    const cols = Math.max(1, Math.round(short / gap));
    const rows = Math.max(2, Math.round(long / (gap * 1.25)));
    const time = elapsed || 0;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = opt.width || 2;
    ctx.strokeStyle = opt.color;
    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            const n = c * 37.7 + r * 19.3 + (opt.seed || 0);
            const base = hash01(n);
            const speed = (opt.speed || 0.32) * (0.75 + hash01(n + 5) * 0.5);
            const along = ((base + time * speed) % 1 + 1) % 1;
            const fade = Math.min(1, along * 5, (1 - along) * 5);
            if (fade <= 0.02) continue;
            const across = (c + 0.5 + (hash01(n + 9) - 0.5) * 0.7) / cols;
            const len = (opt.dash || 24) * (0.6 + hash01(n + 13) * 0.9);
            const wob = Math.sin(along * 9.4 + base * 5 + time * 1.1) * (opt.amp || 3);
            ctx.globalAlpha = (opt.alpha || 0.3) * fade;
            ctx.beginPath();
            if (vertical) {
                const x = left + across * w + wob;
                const y0 = top + along * h;
                ctx.moveTo(x, y0);
                ctx.lineTo(x + Math.sin(y0 * 0.045 + n) * 2, y0 + len);
            } else {
                const y = top + across * h + wob;
                const x0 = left + along * w;
                ctx.moveTo(x0, y);
                ctx.lineTo(x0 + len, y + Math.sin(x0 * 0.045 + n) * 2);
            }
            ctx.stroke();
        }
    }
    ctx.restore();
}

function zoneBounds(zone) {
    return { left: zone.x - zone.w / 2, top: zone.y - zone.h / 2, w: zone.w, h: zone.h };
}

// 冷/暖分区：靠地图中线的一侧渐隐到草地，只保留远景色温变化，不再是一整块直角色块。
export function paintRegionOverlay(ctx, world, node, w, h, color) {
    const map = world && world.map;
    if (!map || !map.width) return;
    const cx = node.transform.x + w / 2;
    const rightSide = cx > map.width / 2;
    const g = ctx.createLinearGradient(0, 0, w, 0);
    if (rightSide) {
        g.addColorStop(0, withAlpha(color, 0));
        g.addColorStop(0.72, withAlpha(color, 0.7));
        g.addColorStop(1, withAlpha(color, 1));
    } else {
        g.addColorStop(0, withAlpha(color, 1));
        g.addColorStop(0.28, withAlpha(color, 0.7));
        g.addColorStop(1, withAlpha(color, 0));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
}

// 土路：主体用泥土纹理，两侧渐隐进草地，中间留车辙与碎石，不再是一条平直色带。
export function paintRoad(ctx, w, h, color, seed) {
    const wobble = 0.03 + (seed % 0.02);
    const outer = () => organicPath(ctx, 0, 0, w, h, { square: 4.2, wobble, seed, steps: 96 });
    const body = ctx.createLinearGradient(0, 0, 0, h);
    const base = typeof color === 'string' && color.charAt(0) === '#' ? color : '#bdaf89';
    body.addColorStop(0, withAlpha(base, 0));
    body.addColorStop(0.18, withAlpha(base, 0.55));
    body.addColorStop(0.5, withAlpha(base, 0.82));
    body.addColorStop(0.82, withAlpha(base, 0.55));
    body.addColorStop(1, withAlpha(base, 0));
    ctx.save();
    outer();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.restore();
    // 中间带铺纹理，边缘保持上面的渐隐
    const inset = Math.max(6, h * 0.2);
    const core = () => organicPath(ctx, -2, inset, w + 4, h - inset * 2, { square: 3.6, wobble, seed: seed + 1.7, steps: 96 });
    fillTexture(ctx, 'dirt', { x: -4, y: 0, w: w + 8, h: h }, core, null, 0.72);
    ctx.save();
    core();
    ctx.clip();
    // 车辙：两条沿路的长虚线
    ctx.strokeStyle = 'rgba(96,78,50,.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 20]);
    [0.33, 0.67].forEach(ratio => {
        ctx.beginPath();
        ctx.moveTo(0, h * ratio);
        for (let x = 0; x <= w; x += 40) ctx.lineTo(x, h * ratio + Math.sin(x * 0.012 + seed) * 3);
        ctx.stroke();
    });
    ctx.setLineDash([]);
    // 碎石点：确定性随机，逐帧不闪
    ctx.fillStyle = 'rgba(118,104,78,.32)';
    const count = Math.min(220, Math.round(w * (h - inset * 2) / 5200));
    for (let i = 0; i < count; i++) {
        const px = hash01(i * 3.1 + seed) * w;
        const py = inset + hash01(i * 7.3 + seed * 2) * (h - inset * 2);
        const r = 1.2 + hash01(i * 11.7 + seed) * 1.8;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.5, r, 0, 0, TAU);
        ctx.fill();
    }
    ctx.restore();
}

function paintHigh(ctx, zone, elapsed) {
    const b = zoneBounds(zone);
    const seed = (zone.x * 0.011 + zone.y * 0.019) % 6.283;
    // 台地投在草地上的软阴影
    ctx.save();
    organicPath(ctx, b.left - 6, b.top + 10, b.w + 12, b.h + 8, { square: 5, wobble: 0.03, seed });
    ctx.fillStyle = 'rgba(24,44,32,.16)';
    ctx.fill();
    ctx.restore();
    const plateau = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square: 5.2, wobble: 0.035, seed });
    fillTexture(ctx, 'dirt', { x: b.left - 4, y: b.top - 4, w: b.w + 8, h: b.h + 8 }, plateau, 'rgba(211,196,140,.5)', 1);
    ctx.save();
    plateau();
    ctx.clip();
    ctx.fillStyle = 'rgba(246,232,176,.20)';
    ctx.fillRect(b.left - 4, b.top - 4, b.w + 8, b.h + 8);
    // 台上受光面与台下暗部
    const light = ctx.createLinearGradient(0, b.top, 0, b.top + b.h);
    light.addColorStop(0, 'rgba(255,248,214,.30)');
    light.addColorStop(0.55, 'rgba(255,248,214,0)');
    light.addColorStop(1, 'rgba(52,66,48,.22)');
    ctx.fillStyle = light;
    ctx.fillRect(b.left - 4, b.top - 4, b.w + 8, b.h + 8);
    // 台面草簇与石点
    const count = Math.min(120, Math.round(b.w * b.h / 5200));
    for (let i = 0; i < count; i++) {
        const px = b.left + 12 + hash01(i * 2.7 + seed) * (b.w - 24);
        const py = b.top + 12 + hash01(i * 5.1 + seed * 3) * (b.h - 24);
        const r = 2 + hash01(i * 9.4 + seed) * 3.4;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(126,142,96,.42)' : 'rgba(150,138,104,.34)';
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.7, r, 0.4, 0, TAU);
        ctx.fill();
    }
    ctx.restore();
    // 台沿：上缘提亮、下缘压暗，代替原来的虚线方框
    const rim = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square: 5.2, wobble: 0.035, seed });
    softStroke(ctx, rim, 'rgba(60,74,54,.42)', 3);
    ctx.save();
    organicPath(ctx, b.left + 2, b.top + 2, b.w - 4, b.h - 4, { square: 5.2, wobble: 0.035, seed });
    ctx.strokeStyle = 'rgba(255,248,208,.34)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}

function paintCliff(ctx, zone) {
    const b = zoneBounds(zone);
    const thin = Math.min(b.w, b.h) <= 40;
    const seed = (zone.x * 0.017 + zone.y * 0.013) % 6.283;
    const square = thin ? 8 : 5;
    const band = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square, wobble: thin ? 0.14 : 0.06, seed, steps: 96 });
    ctx.save();
    band();
    ctx.fillStyle = '#3b4648';
    ctx.fill();
    ctx.clip();
    const pattern = terrainPattern(ctx, 'dirt');
    if (pattern) {
        ctx.globalAlpha = 0.34;
        ctx.fillStyle = pattern;
        ctx.fillRect(b.left - 6, b.top - 6, b.w + 12, b.h + 12);
        ctx.globalAlpha = 1;
    }
    // 岩层纹理：沿岩带走向的浅色裂纹与暗色凹槽
    const horizontal = b.w >= b.h;
    const long = horizontal ? b.w : b.h;
    const cracks = Math.max(3, Math.round(long / 38));
    ctx.lineCap = 'round';
    for (let i = 0; i < cracks; i++) {
        const at = (i + 0.5) / cracks + (hash01(i * 4.1 + seed) - 0.5) * 0.03;
        const dark = hash01(i * 8.3 + seed) > 0.45;
        ctx.strokeStyle = dark ? 'rgba(18,26,30,.5)' : 'rgba(150,146,128,.34)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (horizontal) {
            const x = b.left + at * b.w;
            ctx.moveTo(x, b.top + 2);
            ctx.lineTo(x + (hash01(i * 3.7) - 0.5) * 6, b.top + b.h - 2);
        } else {
            const y = b.top + at * b.h;
            ctx.moveTo(b.left + 2, y);
            ctx.lineTo(b.left + b.w - 2, y + (hash01(i * 3.7) - 0.5) * 6);
        }
        ctx.stroke();
    }
    ctx.restore();
    // 崖顶受光线与崖底投影
    ctx.save();
    band();
    ctx.lineWidth = 2;
    if (horizontal) {
        const g = ctx.createLinearGradient(0, b.top, 0, b.top + b.h);
        g.addColorStop(0, 'rgba(226,210,164,.46)');
        g.addColorStop(0.45, 'rgba(226,210,164,0)');
        g.addColorStop(1, 'rgba(10,18,22,.5)');
        ctx.strokeStyle = g;
    } else {
        const g = ctx.createLinearGradient(b.left, 0, b.left + b.w, 0);
        g.addColorStop(0, 'rgba(226,210,164,.46)');
        g.addColorStop(0.45, 'rgba(226,210,164,0)');
        g.addColorStop(1, 'rgba(10,18,22,.5)');
        ctx.strokeStyle = g;
    }
    ctx.stroke();
    ctx.restore();
    // 岩块缺口：沿岩带撒几块同色碎石，打散直边
    const chunks = Math.max(2, Math.round(long / 90));
    for (let i = 0; i < chunks; i++) {
        const at = hash01(i * 6.9 + seed) * long;
        const off = (hash01(i * 2.3 + seed) - 0.5) * Math.min(b.w, b.h) * 0.8;
        const cx = horizontal ? b.left + at : zone.x + off;
        const cy = horizontal ? zone.y + off : b.top + at;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, 7 + hash01(i * 5.5) * 6, 5 + hash01(i * 7.1) * 4, hash01(i * 1.7) * 1.6, 0, TAU);
        ctx.fillStyle = 'rgba(59,70,72,.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(180,168,136,.16)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
    }
}

function paintWater(ctx, zone, elapsed) {
    const b = zoneBounds(zone);
    const seed = (zone.x * 0.013 + zone.y * 0.017) % 6.283;
    // 湿岸：比水体略大一圈的浅色岸线，压掉水面硬边
    ctx.save();
    organicPath(ctx, b.left - 9, b.top - 5, b.w + 18, b.h + 10, { square: 4.2, wobble: 0.05, seed });
    ctx.fillStyle = 'rgba(196,190,142,.42)';
    ctx.fill();
    ctx.restore();
    const body = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square: 4.6, wobble: 0.055, seed });
    fillTexture(ctx, 'water', { x: b.left - 4, y: b.top - 4, w: b.w + 8, h: b.h + 8 }, body, 'rgba(52,110,138,.72)', 1);
    ctx.save();
    body();
    ctx.clip();
    // 水面体积：沿岸偏亮、河心偏深
    const vertical = b.h >= b.w;
    const depth = vertical ? ctx.createLinearGradient(b.left, 0, b.left + b.w, 0) : ctx.createLinearGradient(0, b.top, 0, b.top + b.h);
    depth.addColorStop(0, 'rgba(160,214,226,.20)');
    depth.addColorStop(0.5, 'rgba(20,74,104,.26)');
    depth.addColorStop(1, 'rgba(160,214,226,.20)');
    ctx.fillStyle = depth;
    ctx.fillRect(b.left - 4, b.top - 4, b.w + 8, b.h + 8);
    flowStreaks(ctx, b.left, b.top, b.w, b.h, elapsed, { gap: 40, dash: 26, amp: 3, alpha: 0.26, speed: 0.16, color: 'rgb(232,248,252)', seed });
    ctx.restore();
    softStroke(ctx, body, 'rgba(196,232,238,.34)', 2);
}

function paintFord(ctx, zone, elapsed) {
    const b = zoneBounds(zone);
    const seed = (zone.x * 0.021 + zone.y * 0.009) % 6.283;
    const body = () => organicPath(ctx, b.left - 5, b.top, b.w + 10, b.h, { square: 4.2, wobble: 0.05, seed });
    fillTexture(ctx, 'water', { x: b.left - 8, y: b.top - 4, w: b.w + 16, h: b.h + 8 }, body, 'rgba(150,196,186,.62)', 1);
    ctx.save();
    body();
    ctx.clip();
    ctx.fillStyle = 'rgba(186,222,208,.46)';
    ctx.fillRect(b.left - 8, b.top - 4, b.w + 16, b.h + 8);
    // 涉水卵石：一排排浅色石头，说明这里能蹚水
    const cols = Math.max(3, Math.round(b.w / 46));
    const rows = Math.max(2, Math.round(b.h / 40));
    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            const n = c * 13.1 + r * 7.7 + seed;
            if (hash01(n + 2) < 0.28) continue;
            const px = b.left + (c + 0.5 + (hash01(n) - 0.5) * 0.6) / cols * b.w;
            const py = b.top + (r + 0.5 + (hash01(n + 4) - 0.5) * 0.6) / rows * b.h;
            const rx = 7 + hash01(n + 6) * 6, ry = 4 + hash01(n + 8) * 3;
            ctx.beginPath();
            ctx.ellipse(px, py, rx, ry, hash01(n + 12) * 1.4, 0, TAU);
            ctx.fillStyle = 'rgba(168,178,164,.72)';
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(px - rx * 0.2, py - ry * 0.3, rx * 0.55, ry * 0.5, 0, 0, TAU);
            ctx.fillStyle = 'rgba(232,238,228,.5)';
            ctx.fill();
        }
    }
    flowStreaks(ctx, b.left, b.top, b.w, b.h, elapsed, { gap: 52, dash: 20, amp: 2.5, alpha: 0.2, speed: 0.2, color: 'rgb(240,252,246)', seed: seed + 9 });
    ctx.restore();
    softStroke(ctx, body, 'rgba(214,238,228,.4)', 2);
}

function paintMud(ctx, zone) {
    const b = zoneBounds(zone);
    const seed = (zone.x * 0.023 + zone.y * 0.015) % 6.283;
    const body = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square: 4, wobble: 0.075, seed });
    ctx.save();
    organicPath(ctx, b.left - 4, b.top + 4, b.w + 8, b.h + 6, { square: 4, wobble: 0.07, seed });
    ctx.fillStyle = 'rgba(52,44,28,.18)';
    ctx.fill();
    ctx.restore();
    fillTexture(ctx, 'dirt', { x: b.left - 4, y: b.top - 4, w: b.w + 8, h: b.h + 8 }, body, 'rgba(109,88,55,.62)', 1);
    ctx.save();
    body();
    ctx.clip();
    ctx.fillStyle = 'rgba(96,78,46,.52)';
    ctx.fillRect(b.left - 4, b.top - 4, b.w + 8, b.h + 8);
    // 湿泥洼：深色椭圆加一道反光，说明这里会拖慢脚步
    const cols = Math.max(2, Math.round(b.w / 62));
    const rows = Math.max(2, Math.round(b.h / 46));
    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            const n = c * 11.3 + r * 5.9 + seed;
            const px = b.left + (c + 0.5 + (hash01(n) - 0.5) * 0.5) / cols * b.w;
            const py = b.top + (r + 0.5 + (hash01(n + 3) - 0.5) * 0.5) / rows * b.h;
            const rx = 12 + hash01(n + 5) * 12, ry = 6 + hash01(n + 7) * 5;
            ctx.beginPath();
            ctx.ellipse(px, py, rx, ry, hash01(n + 9) * 0.9 - 0.4, 0, TAU);
            ctx.fillStyle = 'rgba(62,50,30,.5)';
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(px - rx * 0.25, py - ry * 0.32, rx * 0.42, ry * 0.34, 0, 0, TAU);
            ctx.fillStyle = 'rgba(196,182,132,.22)';
            ctx.fill();
        }
    }
    ctx.restore();
    softStroke(ctx, body, 'rgba(66,52,32,.4)', 2);
}

function paintRush(ctx, zone, elapsed) {
    const b = zoneBounds(zone);
    const seed = (zone.x * 0.019 + zone.y * 0.011) % 6.283;
    const body = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square: 4.4, wobble: 0.05, seed });
    fillTexture(ctx, 'water', { x: b.left - 4, y: b.top - 4, w: b.w + 8, h: b.h + 8 }, body, 'rgba(18,62,84,.86)', 1);
    ctx.save();
    body();
    ctx.clip();
    ctx.fillStyle = 'rgba(12,54,78,.62)';
    ctx.fillRect(b.left - 4, b.top - 4, b.w + 8, b.h + 8);
    // 急流白沫：更快、更密，表示谁都过不去
    flowStreaks(ctx, b.left, b.top, b.w, b.h, elapsed, { gap: 30, dash: 30, amp: 5, alpha: 0.62, speed: 0.5, color: 'rgb(236,250,252)', width: 2.4, seed });
    flowStreaks(ctx, b.left, b.top, b.w, b.h, elapsed, { gap: 36, dash: 16, amp: 3, alpha: 0.42, speed: 0.34, color: 'rgb(214,242,248)', width: 1.6, seed: seed + 17 });
    ctx.restore();
    softStroke(ctx, body, 'rgba(150,205,222,.4)', 2);
}

function paintRamp(ctx, zone) {
    const b = zoneBounds(zone);
    const seed = (zone.x * 0.029 + zone.y * 0.007) % 6.283;
    const body = () => organicPath(ctx, b.left, b.top, b.w, b.h, { square: 4.6, wobble: 0.05, seed });
    fillTexture(ctx, 'dirt', { x: b.left - 4, y: b.top - 4, w: b.w + 8, h: b.h + 8 }, body, 'rgba(226,208,158,.5)', 1);
    ctx.save();
    body();
    ctx.clip();
    ctx.fillStyle = 'rgba(232,214,166,.34)';
    ctx.fillRect(b.left - 4, b.top - 4, b.w + 8, b.h + 8);
    // 台阶：一阶一阶的浅色踏步线
    const steps = Math.max(3, Math.round(b.h / 26));
    ctx.lineCap = 'round';
    for (let i = 1; i < steps; i++) {
        const y = b.top + i / steps * b.h;
        ctx.strokeStyle = 'rgba(120,100,66,.34)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.left + 8, y);
        ctx.lineTo(b.left + b.w - 8, y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,246,214,.4)';
        ctx.beginPath();
        ctx.moveTo(b.left + 10, y - 2.5);
        ctx.lineTo(b.left + b.w - 10, y - 2.5);
        ctx.stroke();
    }
    ctx.restore();
    softStroke(ctx, body, 'rgba(226,208,158,.62)', 2);
}

// 木桥：横跨水面的桥板、纵梁与护栏都用程序化绘制，桥的尺寸仍取配置值。
function paintDeck(ctx, left, top, w, h, horizontal, seed) {
    if (w < 6 || h < 6) return;
    const deck = () => organicPath(ctx, left, top, w, h, { square: 7, wobble: 0.012, seed, steps: 96 });
    ctx.save();
    deck();
    ctx.clip();
    ctx.fillStyle = '#8a6642';
    ctx.fillRect(left - 2, top - 2, w + 4, h + 4);
    const pattern = terrainPattern(ctx, 'dirt');
    if (pattern) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = pattern;
        ctx.fillRect(left - 2, top - 2, w + 4, h + 4);
        ctx.globalAlpha = 1;
    }
    // 桥板缝
    ctx.strokeStyle = 'rgba(70,48,28,.5)';
    ctx.lineWidth = 2;
    if (horizontal) {
        for (let x = left + 14; x < left + w - 6; x += 24) {
            ctx.beginPath();
            ctx.moveTo(x, top + 3);
            ctx.lineTo(x, top + h - 3);
            ctx.stroke();
        }
    } else {
        for (let y = top + 14; y < top + h - 6; y += 24) {
            ctx.beginPath();
            ctx.moveTo(left + 3, y);
            ctx.lineTo(left + w - 3, y);
            ctx.stroke();
        }
    }
    // 明暗：受光面与背光面
    const shade = horizontal ? ctx.createLinearGradient(left, top, left, top + h) : ctx.createLinearGradient(left, top, left + w, top);
    shade.addColorStop(0, 'rgba(255,238,205,.26)');
    shade.addColorStop(0.45, 'rgba(255,238,205,0)');
    shade.addColorStop(1, 'rgba(42,28,16,.36)');
    ctx.fillStyle = shade;
    ctx.fillRect(left - 2, top - 2, w + 4, h + 4);
    // 两侧纵梁
    ctx.strokeStyle = 'rgba(58,38,22,.55)';
    ctx.lineWidth = 5;
    if (horizontal) {
        [0.16, 0.84].forEach(ratio => {
            ctx.beginPath();
            ctx.moveTo(left + 6, top + h * ratio);
            ctx.lineTo(left + w - 6, top + h * ratio);
            ctx.stroke();
        });
    } else {
        [0.16, 0.84].forEach(ratio => {
            ctx.beginPath();
            ctx.moveTo(left + w * ratio, top + 6);
            ctx.lineTo(left + w * ratio, top + h - 6);
            ctx.stroke();
        });
    }
    ctx.restore();
    softStroke(ctx, deck, 'rgba(52,36,22,.8)', 2);
    // 护栏：桥板上方的木桩与横杆
    const far = horizontal ? top : left;
    const long = horizontal ? w : h;
    ctx.save();
    ctx.fillStyle = '#6b4c30';
    ctx.strokeStyle = 'rgba(96,66,40,.95)';
    ctx.lineWidth = 4;
    const posts = Math.max(2, Math.round(long / 76));
    ctx.beginPath();
    for (let i = 0; i <= posts; i++) {
        const at = long * (i / posts);
        if (horizontal) {
            ctx.moveTo(left + at, far + 1);
            ctx.lineTo(left + at, far - 11);
        } else {
            ctx.moveTo(far + 1, top + at);
            ctx.lineTo(far - 11, top + at);
        }
    }
    ctx.stroke();
    ctx.restore();
}

function paintBridge(ctx, bridge, elapsed) {
    const b = zoneBounds(bridge);
    const horizontal = b.w >= b.h;
    const seed = (bridge.x * 0.003 + bridge.y * 0.005) % 6.283;
    // 桥身投到水面上的影子
    ctx.save();
    organicPath(ctx, b.left - 6, b.top + 6, b.w + 12, b.h + 8, { square: 7, wobble: 0.012, seed });
    ctx.fillStyle = 'rgba(12,34,46,.3)';
    ctx.fill();
    ctx.restore();
    if (!bridge.broken) {
        paintDeck(ctx, b.left, b.top, b.w, b.h, horizontal, seed);
        return;
    }
    // 断桥：两端残桥 + 中间断口，断口有木刺和水面阴影
    const keepA = 0.3, keepB = 0.26;
    if (horizontal) {
        paintDeck(ctx, b.left, b.top, b.w * keepA, b.h, true, seed);
        paintDeck(ctx, b.left + b.w * (1 - keepB), b.top, b.w * keepB, b.h, true, seed + 2);
        const gapLeft = b.left + b.w * keepA, gapRight = b.left + b.w * (1 - keepB);
        ctx.save();
        ctx.fillStyle = 'rgba(10,40,58,.5)';
        ctx.fillRect(gapLeft, b.top + 4, gapRight - gapLeft, b.h - 8);
        // 断口参差的木板
        ctx.fillStyle = '#7a5a39';
        const splinters = 7;
        for (let i = 0; i < splinters; i++) {
            const y = b.top + 6 + (b.h - 12) * (i / (splinters - 1));
            const len = 14 + hash01(i * 3.3 + seed) * 26;
            ctx.beginPath();
            ctx.moveTo(gapLeft, y - 4);
            ctx.lineTo(gapLeft + len, y + (hash01(i * 5.1) - 0.5) * 6);
            ctx.lineTo(gapLeft, y + 6);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(gapRight, y - 4);
            ctx.lineTo(gapRight - len * 0.8, y + (hash01(i * 7.7) - 0.5) * 6);
            ctx.lineTo(gapRight, y + 6);
            ctx.closePath();
            ctx.fill();
        }
        flowStreaks(ctx, gapLeft, b.top, gapRight - gapLeft, b.h, elapsed, { gap: 34, dash: 22, amp: 4, alpha: 0.4, speed: 0.45, color: 'rgb(236,250,252)', seed: seed + 5 });
        ctx.restore();
    } else {
        paintDeck(ctx, b.left, b.top, b.w, b.h * keepA, false, seed);
        paintDeck(ctx, b.left, b.top + b.h * (1 - keepB), b.w, b.h * keepB, false, seed + 2);
        const gapTop = b.top + b.h * keepA, gapBottom = b.top + b.h * (1 - keepB);
        ctx.save();
        ctx.fillStyle = 'rgba(10,40,58,.5)';
        ctx.fillRect(b.left + 4, gapTop, b.w - 8, gapBottom - gapTop);
        ctx.fillStyle = '#7a5a39';
        const splinters = 6;
        for (let i = 0; i < splinters; i++) {
            const x = b.left + 8 + (b.w - 16) * (i / (splinters - 1));
            const len = 12 + hash01(i * 3.9 + seed) * 22;
            ctx.beginPath();
            ctx.moveTo(x - 4, gapTop);
            ctx.lineTo(x + (hash01(i * 5.3) - 0.5) * 6, gapTop + len);
            ctx.lineTo(x + 6, gapTop);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(x - 4, gapBottom);
            ctx.lineTo(x + (hash01(i * 7.1) - 0.5) * 6, gapBottom - len * 0.8);
            ctx.lineTo(x + 6, gapBottom);
            ctx.closePath();
            ctx.fill();
        }
        flowStreaks(ctx, b.left, gapTop, b.w, gapBottom - gapTop, elapsed, { gap: 34, dash: 22, amp: 4, alpha: 0.4, speed: 0.45, color: 'rgb(236,250,252)', seed: seed + 5 });
        ctx.restore();
    }
}

// 统一入口：按 高地→悬崖→河水→浅滩→泥沼→急流→斜坡→木桥 的顺序绘制，全部只读 world.terrain。
export function paintCampaignTerrain(ctx, terrain, inView, elapsed) {
    if (!terrain) return;
    (terrain.high || []).forEach(zone => { if (inView(zone, 30)) paintHigh(ctx, zone, elapsed); });
    (terrain.cliff || []).forEach(zone => { if (inView(zone, 30)) paintCliff(ctx, zone); });
    (terrain.water || []).forEach(zone => { if (inView(zone, 30)) paintWater(ctx, zone, elapsed); });
    (terrain.ford || []).forEach(zone => { if (inView(zone, 30)) paintFord(ctx, zone, elapsed); });
    (terrain.mud || []).forEach(zone => { if (inView(zone, 30)) paintMud(ctx, zone); });
    (terrain.rush || []).forEach(zone => { if (inView(zone, 30)) paintRush(ctx, zone, elapsed); });
    (terrain.ramp || []).forEach(zone => { if (inView(zone, 30)) paintRamp(ctx, zone); });
    const bridge = terrain.bridge;
    if (bridge && inView(bridge, 30)) paintBridge(ctx, bridge, elapsed);
}
