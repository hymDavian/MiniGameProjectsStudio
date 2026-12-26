/**
 * 暗黑回响 · Canvas 2D 渲染
 * 暗黑地牢、2.5D 墙体、火把光照、角色与怪物剪影、技能特效、小地图。
 */

import { TILE, MAP_W, MAP_H } from './dungeon.js';
import { CAMP_TILE, CAMP_W, CAMP_H, CAMP_THEME } from './camp.js';
import { getClass } from './data/classes.js';
import { itemRarityColor } from './itemFactory.js';
import {
    artImage, fxImage, fxFrames, heroFigureKey, itemArtKey, spriteAnimationFor, spriteAnimationUrls,
} from './artAssets.js';
import { clamp } from './data/core.js';

let renderTime = 0;
let lastWorldTime = 0;
const spriteCache = new Map();
// 灰白底 fx 贴图按元素色预染的离屏 canvas 缓存（key: fxKey:frame:color）
const fxTintCache = new Map();
// 需按特效色乘色的贴图类型（与 3D renderer3d.js 的 tintTypes 对齐）
const TINT_FX_TYPES = new Set([
    'holy_fire', 'blizzard_ground', 'aura_cold', 'aura', 'inferno_cone',
    'aura_light', 'bloodlust', 'blink', 'levelup', 'pillar', 'blade_strike', 'thorns',
]);

function spriteAnimation(classId) {
    if (spriteCache.has(classId)) return spriteCache.get(classId);
    const entry = { ready: false, manifest: null, image: null };
    spriteCache.set(classId, entry);
    const meta = spriteAnimationFor(classId);
    if (!meta) return entry;
    const urls = spriteAnimationUrls(meta);
    fetch(urls.manifest, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((manifest) => {
            if (!manifest || !Array.isArray(manifest.frames) || !manifest.frames.length) return;
            entry.manifest = manifest;
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => { entry.image = img; entry.ready = true; };
            img.src = urls.sheet;
        })
        .catch(() => { /* 回退到静态形象 */ });
    return entry;
}

function hash2(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rgba(hex, alpha) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** 取按元素色预染的 fx 贴图离屏 canvas；原图未就绪返回 null。multiply 相乘保留 alpha。 */
function getTintedFxCanvas(fxKey, frameIdx, color) {
    const img = fxImage(fxKey, frameIdx);
    if (!img) return null;
    const ck = `${fxKey}:${frameIdx}:${color || '#ffffff'}`;
    const hit = fxTintCache.get(ck);
    if (hit) return hit;
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const c2 = cv.getContext('2d');
    c2.drawImage(img, 0, 0);
    c2.globalCompositeOperation = 'multiply';
    c2.fillStyle = color || '#ffffff';
    c2.fillRect(0, 0, cv.width, cv.height);
    c2.globalCompositeOperation = 'source-over';
    fxTintCache.set(ck, cv);
    return cv;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function drawGame(ctx, world, view) {
    renderTime += Math.min(view.deltaMs || 16, 60);
    lastWorldTime = world.view?.time || 0;
    const w = view.width;
    const h = view.height;
    if (!w || !h) return;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (world.area === 'camp' && world.camp) {
        drawCamp(ctx, world, w, h, view.topInsetPx || 0);
        ctx.restore();
        return;
    }
    if (!world.run) {
        drawMenuBackdrop(ctx, w, h, view.topInsetPx || 0);
        ctx.restore();
        return;
    }
    const run = world.run;
    const map = run.map;
    const player = run.player;
    const theme = map.theme;
    const camW = Math.max(w, 320);
    const camH = Math.max(h, 320);
    let camX = run.camera.x;
    let camY = run.camera.y;
    if (MAP_W * TILE > camW) camX = clamp(camX, camW / 2, MAP_W * TILE - camW / 2);
    else camX = (MAP_W * TILE) / 2;
    if (MAP_H * TILE > camH) camY = clamp(camY, camH / 2, MAP_H * TILE - camH / 2);
    else camY = (MAP_H * TILE) / 2;

    const shake = world.view.shake || 0;
    const sx = shake ? (Math.sin(renderTime * 0.08) * shake) : 0;
    const sy = shake ? (Math.cos(renderTime * 0.11) * shake) : 0;
    ctx.save();
    ctx.translate(w / 2 - camX + sx, h / 2 - camY + sy);

    const minTx = Math.max(0, Math.floor((camX - w / 2) / TILE) - 1);
    const maxTx = Math.min(MAP_W - 1, Math.ceil((camX + w / 2) / TILE) + 1);
    const minTy = Math.max(0, Math.floor((camY - h / 2) / TILE) - 1);
    const maxTy = Math.min(MAP_H - 1, Math.ceil((camY + h / 2) / TILE) + 1);

    drawFloors(ctx, map, theme, minTx, maxTx, minTy, maxTy);
    drawDecor(ctx, map, theme);
    drawWalls(ctx, map, theme, minTx, maxTx, minTy, maxTy);
    drawTorches(ctx, map, theme);
    drawGroundItems(ctx, run, player);
    drawBlessingShrines(ctx, run);
    drawTelegraphs(ctx, run);
    drawAllies(ctx, run);
    drawMonsters(ctx, run, player);
    drawPlayer(ctx, run, world);
    drawSkillAim(ctx, run, world);
    drawProjectiles(ctx, run);
    drawEffects(ctx, run);
    drawFloating(ctx, run);
    ctx.restore();

    const topInset = h < 520 ? Math.min(view.topInsetPx || 0, 46) : (view.topInsetPx || 0);
    drawFog(ctx, w, h, camX, camY, player, theme, run.stats.revealRadius);
    drawBossBar(ctx, run, w, topInset);
    drawMinimap(ctx, run, topInset, w, h);
    drawVignettes(ctx, w, h, world);
    if (world.screen === 'dead') {
        ctx.fillStyle = 'rgba(60,0,0,0.28)';
        ctx.fillRect(0, 0, w, h);
    }
    if (world.view.prompt) {
        drawPrompt(ctx, w, h, world.view.prompt, topInset);
    }
    ctx.restore();
}

/** Canvas 兜底：祝福神殿用金色光柱与光环表达，保证无 WebGL 时仍可发现。 */
function drawBlessingShrines(ctx, run) {
    const explored = run.map.explored || [];
    for (const target of run.interactables || []) {
        if (target.kind !== 'blessing_shrine') continue;
        const tx = Math.floor(target.x / TILE);
        const ty = Math.floor(target.y / TILE);
        if (explored[ty * MAP_W + tx] !== 1) continue;
        const active = target.state === 'idle' && target.available !== false;
        const pulse = 0.5 + Math.sin(renderTime * 0.004 + target.x * 0.01) * 0.5;
        ctx.save();
        ctx.translate(target.x, target.y);
        const glow = ctx.createRadialGradient(0, -18, 4, 0, -18, 58);
        glow.addColorStop(0, `rgba(242,212,92,${active ? 0.34 + pulse * 0.12 : 0.1})`);
        glow.addColorStop(1, 'rgba(242,212,92,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -18, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(242,212,92,${active ? 0.7 : 0.22})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 4, 26 + pulse * 3, 10 + pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = active ? 'rgba(242,212,92,0.75)' : 'rgba(140,125,85,0.45)';
        ctx.beginPath();
        ctx.moveTo(0, -58);
        ctx.lineTo(7, -34);
        ctx.lineTo(0, -10);
        ctx.lineTo(-7, -34);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = active ? 'rgba(255,233,168,0.9)' : 'rgba(150,135,95,0.4)';
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + renderTime * 0.001;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 20, -28 + Math.sin(renderTime * 0.003 + i) * 5, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}

/* ------------------------------------------------------------------ */
/* 背景                                                                */
/* ------------------------------------------------------------------ */

function drawMenuBackdrop(ctx, w, h, topInset) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#07080c');
    g.addColorStop(0.55, '#101017');
    g.addColorStop(1, '#1a0e12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 远景拱廊
    ctx.save();
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 7; i++) {
        const x = w * 0.08 + i * (w * 0.14);
        const baseY = h * 0.86;
        const height = h * (0.42 + (i % 3) * 0.06);
        ctx.fillStyle = i % 2 ? '#0c0d12' : '#111218';
        ctx.beginPath();
        ctx.moveTo(x - 50, baseY);
        ctx.lineTo(x - 50, baseY - height + 40);
        ctx.quadraticCurveTo(x, baseY - height - 40, x + 50, baseY - height + 40);
        ctx.lineTo(x + 50, baseY);
        ctx.closePath();
        ctx.fill();
        const light = ctx.createRadialGradient(x, baseY - height + 60, 4, x, baseY - height + 60, 90);
        light.addColorStop(0, 'rgba(255,150,60,0.14)');
        light.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = light;
        ctx.fillRect(x - 90, baseY - height, 180, height);
    }
    ctx.restore();
    // 漂浮余烬
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
        const seed = hash2(i, 7);
        const x = ((seed * w + renderTime * 0.012 * (0.4 + seed)) % w);
        const y = h - ((renderTime * 0.018 * (0.5 + seed) + seed * h) % (h + 80)) + 20;
        const a = 0.25 + 0.5 * Math.abs(Math.sin(renderTime * 0.002 + seed * 9));
        ctx.fillStyle = seed > 0.72 ? `rgba(255,120,60,${a})` : `rgba(200,160,90,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, 0.8 + seed * 1.8, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
    // 中央徽记
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.translate(w / 2, h * 0.46);
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) * 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * (Math.PI * 4 / 5);
        const x = Math.cos(a) * Math.min(w, h) * 0.17;
        const y = Math.sin(a) * Math.min(w, h) * 0.17;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    // 暗角
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.86)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
}

/* ------------------------------------------------------------------ */
/* 营地（Canvas 2D 回退）                                              */
/* ------------------------------------------------------------------ */

function drawCamp(ctx, world, w, h, topInset) {
    const camp = world.camp;
    const map = camp?.map;
    const player = camp?.player;
    const theme = CAMP_THEME;
    const campW = CAMP_W * CAMP_TILE;
    const campH = CAMP_H * CAMP_TILE;
    const camW = Math.max(w, 320);
    const camH = Math.max(h, 320);
    let camX = player ? player.x : campW / 2;
    let camY = player ? player.y : campH / 2;
    camX = campW > camW ? clamp(camX, camW / 2, campW - camW / 2) : campW / 2;
    camY = campH > camH ? clamp(camY, camH / 2, campH - camH / 2) : campH / 2;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b0a08');
    bg.addColorStop(1, '#15120d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 - camX, h / 2 - camY);
    // 地面
    for (let ty = 1; ty < CAMP_H - 1; ty++) {
        for (let tx = 1; tx < CAMP_W - 1; tx++) {
            const n = hash2(tx, ty);
            ctx.fillStyle = n > 0.55 ? theme.floorA : theme.floorB;
            ctx.fillRect(tx * CAMP_TILE, ty * CAMP_TILE, CAMP_TILE, CAMP_TILE);
            ctx.strokeStyle = 'rgba(0,0,0,0.18)';
            ctx.strokeRect(tx * CAMP_TILE + 0.5, ty * CAMP_TILE + 0.5, CAMP_TILE - 1, CAMP_TILE - 1);
        }
    }
    // 外围石墙
    ctx.fillStyle = theme.wallSide;
    ctx.fillRect(0, 0, campW, CAMP_TILE);
    ctx.fillRect(0, campH - CAMP_TILE, campW, CAMP_TILE);
    ctx.fillRect(0, 0, CAMP_TILE, campH);
    ctx.fillRect(campW - CAMP_TILE, 0, CAMP_TILE, campH);
    // 装饰柱
    for (const pillar of map?.pillars || []) {
        ctx.fillStyle = '#5b5548';
        ctx.beginPath();
        ctx.arc(pillar.x, pillar.y, 22, 0, Math.PI * 2);
        ctx.fill();
    }
    // 站点
    for (const station of map?.stations || []) {
        const active = camp.nearStation === station.id;
        ctx.save();
        ctx.translate(station.x, station.y);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 10, station.radius + 8, (station.radius + 8) * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, station.radius + 22);
        glow.addColorStop(0, station.id === 'campfire' ? 'rgba(255,179,92,0.28)' : 'rgba(216,180,95,0.18)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, station.radius + 22, 0, Math.PI * 2);
        ctx.fill();
        if (station.kind === 'campfire') {
            ctx.fillStyle = '#3a2a1a';
            ctx.fillRect(-28, 4, 56, 8);
            const flick = 0.8 + 0.2 * Math.sin(renderTime * 0.02);
            ctx.fillStyle = 'rgba(255,150,60,0.85)';
            ctx.beginPath();
            ctx.ellipse(0, -4, 10 * flick, 20 * flick, 0, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.fillStyle = active ? '#f2d45c' : '#8a8274';
            ctx.beginPath();
            ctx.arc(0, 0, station.kind === 'expedition_gate' ? 24 : 18, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.font = `${active ? 'bold ' : ''}12px "Noto Serif SC", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        const labelW = ctx.measureText(station.label).width + 10;
        ctx.fillRect(-labelW / 2, -56, labelW, 17);
        ctx.fillStyle = active ? '#ffe9a8' : '#d8d0b8';
        ctx.fillText(station.label, 0, -44);
        ctx.restore();
    }
    // 玩家
    if (player) {
        ctx.save();
        ctx.translate(player.x, player.y);
        const cls = getClass(world.profile?.classId || 'sorceress');
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        const glow = ctx.createRadialGradient(0, -8, 3, 0, -8, 64);
        glow.addColorStop(0, rgba(cls.color, 0.24));
        glow.addColorStop(1, rgba(cls.color, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -8, 64, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = cls.color;
        ctx.beginPath();
        ctx.moveTo(-11, -16);
        ctx.lineTo(11, -16);
        ctx.lineTo(14, 10);
        ctx.lineTo(0, 15);
        ctx.lineTo(-14, 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#d8c4a4';
        ctx.beginPath();
        ctx.arc(0, -22, 7, 0, Math.PI * 2);
        ctx.fill();
        const dir = player.facing || { x: 0, y: 1 };
        ctx.fillStyle = cls.accent;
        ctx.beginPath();
        ctx.moveTo(dir.x * 22, dir.y * 22);
        ctx.lineTo(dir.x * 10 - dir.y * 7, dir.y * 10 + dir.x * 7);
        ctx.lineTo(dir.x * 10 + dir.y * 7, dir.y * 10 - dir.x * 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
    ctx.restore();

    const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    if (world.view?.prompt) drawPrompt(ctx, w, h, world.view.prompt, topInset);
}

/* ------------------------------------------------------------------ */
/* 地牢                                                                */
/* ------------------------------------------------------------------ */

function explored(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    return map.explored[ty * MAP_W + tx] === 1;
}

function visible(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    return map.visible[ty * MAP_W + tx] === 1;
}

function lit(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    return !!map.lit && map.lit[ty * MAP_W + tx] === 1;
}

function drawFloors(ctx, map, theme, minTx, maxTx, minTy, maxTy) {
    for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
            if (map.tiles[ty * MAP_W + tx] !== 1) continue;
            const isExplored = explored(map, tx, ty);
            const isLit = lit(map, tx, ty);
            if (!isExplored && !isLit) continue;
            const vis = visible(map, tx, ty);
            const n = hash2(tx, ty);
            const x = tx * TILE;
            const y = ty * TILE;
            // 已探索但不在 LOS 内保留记忆亮度；仅被火把照到的地形用可辨认的环境光。
            ctx.globalAlpha = vis ? 1 : isExplored ? 0.55 : 0.68;
            ctx.fillStyle = n > 0.5 ? theme.floorA : theme.floorB;
            ctx.fillRect(x, y, TILE, TILE);
            if (n > 0.82) {
                ctx.fillStyle = rgba(theme.accent, vis ? 0.075 : 0.03);
                ctx.fillRect(x + 6, y + 8, TILE - 12, TILE - 16);
            }
            if (vis) {
                ctx.strokeStyle = rgba('#000000', 0.24);
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, y + TILE);
                ctx.lineTo(x + TILE, y + TILE);
                ctx.moveTo(x + TILE, y);
                ctx.lineTo(x + TILE, y + TILE);
                ctx.stroke();
                if (n > 0.72) {
                    ctx.strokeStyle = rgba(theme.wallTop, 0.5);
                    ctx.beginPath();
                    const cx = x + 10 + n * 30;
                    const cy = y + 12 + (1 - n) * 30;
                    ctx.moveTo(cx, cy);
                    ctx.lineTo(cx + 12, cy + 9);
                    ctx.lineTo(cx + 6, cy + 22);
                    ctx.stroke();
                }
                if (theme.key === 'ember' && n > 0.9) {
                    ctx.fillStyle = rgba(theme.particle || '#ffb45c', 0.16);
                    ctx.beginPath();
                    ctx.arc(x + 32, y + 32, 13, 0, Math.PI * 2);
                    ctx.fill();
                }
                if (theme.key === 'abyss' && n < 0.06) {
                    ctx.fillStyle = rgba(theme.particle || '#9ad0ff', 0.14);
                    ctx.beginPath();
                    ctx.arc(x + 24, y + 40, 22, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }
    ctx.globalAlpha = 1;
}

function drawDecor(ctx, map, theme) {
    for (const d of map.decor) {
        const tx = Math.floor(d.x / TILE);
        const ty = Math.floor(d.y / TILE);
        if (!explored(map, tx, ty) || !visible(map, tx, ty)) continue;
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        if (d.type === 'bones') {
            ctx.strokeStyle = 'rgba(200,195,175,0.5)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-9, -3);
            ctx.lineTo(8, 4);
            ctx.moveTo(-4, 8);
            ctx.lineTo(7, -7);
            ctx.stroke();
        } else if (d.type === 'rubble') {
            ctx.fillStyle = 'rgba(70,72,80,0.7)';
            for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.arc(-8 + i * 6, (i % 2) * 5 - 2, 2 + (i % 3), 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (d.type === 'blood') {
            ctx.fillStyle = rgba(theme.blood, 0.5);
            ctx.beginPath();
            ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(10, 5, 3, 0, Math.PI * 2);
            ctx.arc(-11, 4, 2, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.strokeStyle = 'rgba(0,0,0,0.35)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-14, 6);
            ctx.lineTo(0, -8);
            ctx.lineTo(9, 5);
            ctx.stroke();
        }
        ctx.restore();
    }
}

function drawWalls(ctx, map, theme, minTx, maxTx, minTy, maxTy) {
    for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
            if (map.tiles[ty * MAP_W + tx] === 1) continue;
            const isExplored = explored(map, tx, ty);
            const isLit = lit(map, tx, ty);
            if (!isExplored && !isLit) continue;
            const vis = visible(map, tx, ty);
            const n = hash2(tx + 11, ty + 7);
            const x = tx * TILE;
            const y = ty * TILE;
            ctx.globalAlpha = vis ? 1 : isExplored ? 0.5 : 0.58;
            ctx.fillStyle = theme.wallSide;
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = theme.wallTop;
            ctx.fillRect(x + 1, y - 14, TILE - 2, 20);
            ctx.fillStyle = rgba('#ffffff', vis ? 0.07 : 0.025);
            ctx.fillRect(x + 2, y - 13, TILE - 4, 5);
            ctx.strokeStyle = rgba('#ffffff', vis ? 0.07 : 0.02);
            ctx.strokeRect(x + 2.5, y - 12.5, TILE - 5, 17);
            if (n > 0.6) {
                ctx.strokeStyle = 'rgba(0,0,0,0.35)';
                ctx.beginPath();
                ctx.moveTo(x + 8 + n * 20, y - 8);
                ctx.lineTo(x + 8 + n * 20, y + 24);
                ctx.stroke();
            }
            if (n > 0.86) {
                ctx.fillStyle = rgba(theme.accent, 0.12);
                ctx.fillRect(x + 10, y + 10, 6, 4);
            }
        }
    }
    ctx.globalAlpha = 1;
}

function drawTorches(ctx, map, theme) {
    for (const t of map.torches) {
        const tx = Math.floor(t.x / TILE);
        const ty = Math.floor(t.y / TILE);
        if (!explored(map, tx, ty)) continue;
        const vis = visible(map, tx, ty);
        const flicker = 0.7 + 0.3 * Math.sin(renderTime * 0.008 + t.phase) + 0.08 * Math.sin(renderTime * 0.031 + t.phase * 2);
        const radius = vis ? 186 * flicker : 84;
        const glow = ctx.createRadialGradient(t.x, t.y, 2, t.x, t.y, radius);
        glow.addColorStop(0, rgba(theme.torch, vis ? 0.34 : 0.12));
        glow.addColorStop(0.4, rgba(theme.torch, vis ? 0.13 : 0.05));
        glow.addColorStop(1, rgba(theme.torch, 0));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(t.x, t.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // 火把本体
        ctx.fillStyle = '#3a2a1a';
        ctx.fillRect(t.x - 2, t.y - 12, 4, 16);
        ctx.fillStyle = rgba(theme.torch, 0.85);
        ctx.beginPath();
        ctx.ellipse(t.x, t.y - 15, 4.5 * flicker, 8 * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,240,200,0.9)';
        ctx.beginPath();
        ctx.ellipse(t.x, t.y - 15, 2 * flicker, 4 * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
    }
}

/* ------------------------------------------------------------------ */
/* 地面物品                                                            */
/* ------------------------------------------------------------------ */

function drawGroundItems(ctx, run, player) {
    for (const g of run.groundItems) {
        const tx = Math.floor(g.x / TILE);
        const ty = Math.floor(g.y / TILE);
        if (!explored(run.map, tx, ty)) continue;
        const near = Math.hypot(g.x - player.x, g.y - player.y) < 180;
        const pulse = 0.65 + 0.35 * Math.sin(renderTime * 0.006 + g.x * 0.02);
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
        glow.addColorStop(0, rgba(g.color || '#ffffff', near ? 0.32 * pulse : 0.15));
        glow.addColorStop(1, rgba(g.color || '#ffffff', 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        drawItemGlyph(ctx, g.item, g.color, 8 + (near ? 2 : 0));
        if (near) {
            ctx.font = '12px "Noto Serif SC", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(0,0,0,0.65)';
            const tw = Math.min(180, ctx.measureText(g.item.name).width + 10);
            ctx.fillRect(-tw / 2, -42, tw, 18);
            ctx.fillStyle = g.color || '#f5f0e6';
            ctx.fillText(g.item.name, 0, -29);
        }
        ctx.restore();
    }
}

function drawItemGlyph(ctx, item, color, size) {
    const art = artImage(itemArtKey(item));
    if (art) {
        const drawSize = Math.max(22, size * 2.8);
        ctx.save();
        ctx.globalAlpha = 0.96;
        ctx.drawImage(art, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
        return;
    }
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    if (item.kind === 'weapon') {
        ctx.beginPath();
        ctx.moveTo(-size * 0.6, size * 0.6);
        ctx.lineTo(size * 0.55, -size * 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(size * 0.2, -size * 0.8);
        ctx.lineTo(size * 0.7, -size * 0.3);
        ctx.stroke();
    } else if (item.kind === 'armor' || item.kind === 'helm') {
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.8);
        ctx.lineTo(size * 0.7, -size * 0.3);
        ctx.lineTo(size * 0.5, size * 0.6);
        ctx.lineTo(0, size * 0.85);
        ctx.lineTo(-size * 0.5, size * 0.6);
        ctx.lineTo(-size * 0.7, -size * 0.3);
        ctx.closePath();
        ctx.stroke();
    } else if (item.kind === 'shield') {
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.85);
        ctx.lineTo(size * 0.75, -size * 0.45);
        ctx.lineTo(size * 0.55, size * 0.55);
        ctx.lineTo(0, size * 0.9);
        ctx.lineTo(-size * 0.55, size * 0.55);
        ctx.lineTo(-size * 0.75, -size * 0.45);
        ctx.closePath();
        ctx.stroke();
    } else if (item.kind === 'rune') {
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.7, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.7, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.6);
        ctx.lineTo(0, size * 0.6);
        ctx.stroke();
    } else if (item.kind === 'gem') {
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.8, -size * 0.1);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.8, -size * 0.1);
        ctx.closePath();
        ctx.fill();
    } else if (item.kind === 'ring' || item.kind === 'amulet') {
        ctx.beginPath();
        ctx.arc(0, 2, size * 0.6, 0, Math.PI * 2);
        ctx.stroke();
    } else {
        ctx.fillRect(-size * 0.5, -size * 0.5, size, size);
    }
    ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 角色                                                                */
/* ------------------------------------------------------------------ */

function drawPlayer(ctx, run, world) {
    const p = run.player;
    const cls = getClass(world.profile.classId);
    // 球状闪现期间本体隐藏，只画闪电球 + 轨迹/命中怪连线（2D 降级路径）。
    const orb = Array.isArray(p.channels) ? p.channels.find((c) => c.kind === 'orb_flash') : null;
    if (orb) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const trail = orb.trail || [];
        if (trail.length >= 2) {
            ctx.strokeStyle = 'rgba(255,227,110,0.8)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            trail.forEach((t, i) => (i ? ctx.lineTo(t.x, t.y) : ctx.moveTo(t.x, t.y)));
            ctx.stroke();
        }
        const hits = orb.hits || [];
        ctx.strokeStyle = 'rgba(255,242,168,0.9)';
        ctx.lineWidth = 1.5;
        const link = (a, b) => {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        };
        for (const h of hits) link(p, h);
        for (let i = 1; i < hits.length; i++) link(hits[i - 1], hits[i]);
        const pulse = 0.5 + 0.08 * Math.sin(renderTime * 0.03);
        const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 22 * pulse);
        g.addColorStop(0, 'rgba(255,242,168,0.95)');
        g.addColorStop(0.5, 'rgba(255,227,110,0.4)');
        g.addColorStop(1, 'rgba(255,227,110,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
    }
    const bob = Math.sin(renderTime * 0.005) * 1.5;
    ctx.save();
    ctx.translate(p.x, p.y);
    // 角色自带微光，保证暗处可辨
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const heroGlow = ctx.createRadialGradient(0, -12, 3, 0, -12, 95);
    heroGlow.addColorStop(0, rgba(cls.color, 0.2));
    heroGlow.addColorStop(0.5, rgba(cls.color, 0.075));
    heroGlow.addColorStop(1, rgba(cls.color, 0));
    ctx.fillStyle = heroGlow;
    ctx.beginPath();
    ctx.arc(0, -12, 95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // 圣火：一圈会呼吸扩散的火焰，而不是单色描边圆。
    // 元素光环分支下由特效层光圈独立表现，隐藏常驻旧圣火圈，避免多叠一圈火。
    const elementalAuraBranch = (world.profile?.skills?.aura || 0) > 0 && world.profile?.skillBranches?.aura === 'elemental_aura';
    if (run.stats.aura && !elementalAuraBranch) {
        const aur = run.stats.aura;
        const auraSkill = cls.skills.find((s) => s.id === 'aura');
        let auraRadius = 96;
        if (auraSkill?.holyFire) {
            const rank = Math.max(1, (world.profile?.skills?.aura || 0) + (run.stats.skillBonus || 0));
            const maxRadius = cls.basic.range * auraSkill.holyFire.maxBasicRangeMultiplier;
            const growth = clamp((rank - 1) / Math.max(1, auraSkill.maxRank - 1), 0, 1);
            auraRadius = Math.min(maxRadius, auraSkill.holyFire.radius + (maxRadius - auraSkill.holyFire.radius) * growth);
        }
        const breathe = 1 + Math.sin(renderTime * 0.0022) * 0.05;
        const rx = auraRadius * breathe;
        const ry = rx * 0.4;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(aur.color, 0.42);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 8, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        const glow = ctx.createRadialGradient(0, 8, rx * 0.2, 0, 8, rx);
        glow.addColorStop(0, rgba(aur.color, 0.05));
        glow.addColorStop(1, rgba(aur.color, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(0, 8, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 20; i++) {
            const a = (i / 20) * Math.PI * 2 + renderTime * 0.00035;
            const flick = 0.75 + 0.25 * Math.sin(renderTime * 0.012 + i * 1.7);
            const x = Math.cos(a) * rx;
            const y = 8 + Math.sin(a) * ry;
            const h = 10 + flick * 9;
            ctx.fillStyle = rgba(aur.color, 0.5 * flick);
            ctx.beginPath();
            ctx.moveTo(x - 4, y + 2);
            ctx.quadraticCurveTo(x - 5, y - h * 0.55, x + 1, y - h);
            ctx.quadraticCurveTo(x + 5, y - h * 0.5, x + 4, y + 2);
            ctx.closePath();
            ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
    }
    // 增益光与专属护罩
    if (run.player.buffs.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (const b of run.player.buffs) {
            const a = 0.13 + 0.08 * Math.sin(renderTime * 0.009 + b.id.length);
            ctx.fillStyle = rgba(b.color || '#ffe9a8', a);
            ctx.beginPath();
            ctx.ellipse(0, 2, 22, 26, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        const shieldBuff = run.player.buffs.find((b) => b.id === 'holy_shield');
        if (shieldBuff) {
            const pulse = 0.5 + 0.5 * Math.sin(renderTime * 0.006);
            const dome = ctx.createRadialGradient(0, -2, 4, 0, -2, 34 + pulse * 2);
            dome.addColorStop(0, 'rgba(255,246,204,0.05)');
            dome.addColorStop(0.72, `rgba(255,233,168,${0.12 + pulse * 0.08})`);
            dome.addColorStop(1, 'rgba(255,233,168,0)');
            ctx.fillStyle = dome;
            ctx.beginPath();
            ctx.ellipse(0, 2, 34 + pulse * 2, 42 + pulse * 2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = rgba('#fff3c4', 0.55 + pulse * 0.25);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, 2, 33 + pulse * 2, 41 + pulse * 2, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(0, 8, 27 + pulse * 3, 10, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        const bloodBuff = run.player.buffs.find((b) => b.id === 'bloodlust');
        if (bloodBuff) {
            const pulse = 0.5 + 0.5 * Math.sin(renderTime * 0.009);
            ctx.strokeStyle = rgba('#ff3524', 0.35 + pulse * 0.3);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(0, 6, 26 + pulse * 3, 9 + pulse, 0, 0, Math.PI * 2);
            ctx.stroke();
            const blood = ctx.createRadialGradient(0, -4, 4, 0, -4, 34);
            blood.addColorStop(0, 'rgba(255,47,30,0.03)');
            blood.addColorStop(0.7, `rgba(255,47,30,${0.08 + pulse * 0.06})`);
            blood.addColorStop(1, 'rgba(255,47,30,0)');
            ctx.fillStyle = blood;
            ctx.beginPath();
            ctx.ellipse(0, -2, 28, 38, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
    }
    const dir = p.facing || { x: 1, y: 0 };
    const face = dir.x >= 0 ? 1 : -1;
    const hurt = p.hurt > 0 ? 0.55 + 0.45 * Math.sin(renderTime * 0.05) : 1;
    // 腿与靴
    ctx.fillStyle = '#2a2430';
    ctx.fillRect(-7, 8 + bob, 5, 9);
    ctx.fillRect(2, 8 + bob, 5, 9);
    ctx.fillStyle = '#18141c';
    ctx.fillRect(-8, 15 + bob, 6, 4);
    ctx.fillRect(2, 15 + bob, 6, 4);
    // 披风
    ctx.fillStyle = cls.color;
    ctx.globalAlpha = hurt;
    ctx.beginPath();
    ctx.moveTo(-11, -18);
    ctx.lineTo(11, -18);
    ctx.lineTo(14, 10 + bob);
    ctx.lineTo(0, 15 + bob);
    ctx.lineTo(-14, 10 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(cls.accent, 0.7);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(10,10,16,0.5)';
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.lineTo(8, -14);
    ctx.lineTo(10, 8 + bob);
    ctx.lineTo(0, 12 + bob);
    ctx.lineTo(-10, 8 + bob);
    ctx.closePath();
    ctx.fill();
    // 肩甲与手臂
    ctx.fillStyle = rgba(cls.accent, 0.9);
    ctx.beginPath();
    ctx.ellipse(-9, -14 + bob, 4, 3, -0.3, 0, Math.PI * 2);
    ctx.ellipse(9, -14 + bob, 4, 3, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8c4a4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, -11 + bob);
    ctx.lineTo(-12, 0 + bob);
    ctx.moveTo(9, -11 + bob);
    ctx.lineTo(12, 0 + bob);
    ctx.stroke();
    // 兜帽与头
    ctx.fillStyle = '#241e28';
    ctx.beginPath();
    ctx.moveTo(-8, -22 + bob);
    ctx.quadraticCurveTo(0, -35 + bob, 8, -22 + bob);
    ctx.lineTo(7, -17 + bob);
    ctx.lineTo(-7, -17 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d8c4a4';
    ctx.beginPath();
    ctx.arc(0, -23 + bob, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2018';
    ctx.beginPath();
    ctx.arc(0, -26 + bob, 7, Math.PI, Math.PI * 2);
    ctx.fill();
    // 腰带
    ctx.fillStyle = rgba(cls.accent, 0.75);
    ctx.fillRect(-8, 1 + bob, 16, 2);
    // 职业徽记
    ctx.fillStyle = cls.accent;
    ctx.font = 'bold 11px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(cls.glyph, 0, -7 + bob);
    // 武器
    ctx.strokeStyle = cls.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (cls.id === 'sorceress' || cls.id === 'druid') {
        ctx.moveTo(face * 10, -14);
        ctx.lineTo(face * 18, -46);
        ctx.stroke();
        ctx.fillStyle = rgba(cls.accent, 0.9);
        ctx.beginPath();
        ctx.arc(face * 18, -48, 4 + Math.sin(renderTime * 0.006) * 1, 0, Math.PI * 2);
        ctx.fill();
    } else if (cls.id === 'paladin') {
        ctx.moveTo(face * 11, -10);
        ctx.lineTo(face * 22, -32);
        ctx.stroke();
        ctx.fillStyle = cls.accent;
        ctx.beginPath();
        ctx.arc(face * 23, -34, 3, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.moveTo(face * 9, -12);
        ctx.lineTo(face * 20, -34);
        ctx.stroke();
        ctx.fillStyle = '#e9e2d2';
        ctx.beginPath();
        ctx.moveTo(face * 20, -34);
        ctx.lineTo(face * 25, -42);
        ctx.lineTo(face * 23, -33);
        ctx.closePath();
        ctx.fill();
    }
    // 正式角色形象：动作序列帧优先，其次静态立绘；都未就绪时保留程序化剪影作为回退。
    const anim = spriteAnimation(cls.id);
    if (anim.ready) {
        const m = anim.manifest;
        const frameIndex = Math.floor((renderTime / 1000) * m.fps) % m.frame_count;
        const frame = m.frames[frameIndex];
        const height = 96;
        const width = height * (frame.width / Math.max(1, frame.height));
        ctx.save();
        ctx.translate(0, 9);
        if (face < 0) ctx.scale(-1, 1);
        ctx.globalAlpha = hurt;
        ctx.drawImage(anim.image, frame.x, frame.y, frame.width, frame.height, -width / 2, -height, width, height);
        ctx.restore();
    } else {
        const figure = artImage(heroFigureKey(cls.id));
        if (figure) {
            const height = 92;
            const width = height * (figure.naturalWidth / Math.max(1, figure.naturalHeight));
            ctx.save();
            ctx.translate(0, 9);
            if (face < 0) ctx.scale(-1, 1);
            ctx.globalAlpha = hurt;
            ctx.drawImage(figure, -width / 2, -height, width, height);
            ctx.restore();
        }
    }
    // 狂战灰血：周身灰红血雾与心跳脉冲，表现只剩一口气；稳住后灰条变红并渐隐。
    const ds = p.deathSave;
    const grayActive = !!ds?.active;
    const grayFade = !grayActive && !!ds?.fadeUntil && renderTime < ds.fadeUntil;
    if (grayActive || grayFade) {
        let alpha = 1;
        if (grayFade) alpha = clamp((ds.fadeUntil - renderTime) / 1200, 0, 1);
        const pulse = 0.5 + 0.5 * Math.sin(renderTime * 0.012);
        const grayRatio = clamp(p.hp / Math.max(1, run.stats.maxLife), 0, 1);
        ctx.globalCompositeOperation = 'lighter';
        const mist = ctx.createRadialGradient(0, -6, 4, 0, -6, 34);
        mist.addColorStop(0, 'rgba(120,30,28,0.10)');
        mist.addColorStop(0.7, `rgba(90,24,22,${(0.16 + pulse * 0.10) * alpha})`);
        mist.addColorStop(1, 'rgba(60,16,16,0)');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.ellipse(0, -2, 26, 36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(grayActive ? '#c23a2e' : '#ff6b5a', (0.4 + pulse * 0.3) * alpha);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 4, 24 + pulse * 3, 9 + pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        // 头顶血条：灰血期灰条压在现有血量上并闪红光；稳住后随红血渐隐。
        const barW = 44;
        const barH = 5;
        const barY = -34;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(0,0,0,0.62)';
        ctx.fillRect(-barW / 2, barY, barW, barH);
        ctx.fillStyle = grayActive ? '#8f8f96' : '#c23a2e';
        ctx.fillRect(-barW / 2, barY, barW * grayRatio, barH);
        if (grayActive) {
            ctx.fillStyle = rgba('#ff3524', 0.35 + pulse * 0.35);
            ctx.fillRect(-barW / 2, barY - 2, barW, 1.5);
        }
        drawStatusBadge(ctx, 'status_gray_blood', 0, -48, 16);
        ctx.globalAlpha = 1;
    }
    // 护盾进度条：填充比例 min(护盾/生命上限,1)，超生命满格不溢出；上方显示剩余护盾数值。
    const shield = Math.max(0, p.blessingShield || 0);
    if (shield > 0) {
        const maxLife = Math.max(1, run.stats.maxLife || 1);
        const shieldRatio = clamp(shield / maxLife, 0, 1);
        const sw = 88;
        const sh = 4;
        const sy = -50;
        ctx.fillStyle = 'rgba(0,0,0,0.66)';
        ctx.fillRect(-sw / 2, sy, sw, sh);
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(-sw / 2, sy, sw * shieldRatio, sh);
        ctx.font = '10px "Noto Serif SC", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f0f0f0';
        ctx.fillText(`护盾:${Math.round(shield)}`, 0, sy - 6);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
}

function drawSkillAim(ctx, run, world) {
    const aim = world.view?.skillAim;
    if (!aim || !aim.dir || !aim.point || !aim.directional) return;
    const dx = aim.dir.x;
    const dy = aim.dir.y;
    if (!dx && !dy) return;
    const p = run.player;
    const cls = getClass(world.profile?.classId);
    const color = aim.assisted ? '#ffe9a8' : cls?.color || '#f2d45c';
    const ex = aim.point.x;
    const ey = aim.point.y;
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(p.x + dx * 22, p.y + dy * 22);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(angle - 0.42) * 16, ey - Math.sin(angle - 0.42) * 16);
    ctx.lineTo(ex - Math.cos(angle + 0.42) * 16, ey - Math.sin(angle + 0.42) * 16);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(ex, ey, aim.ground ? aim.radius : 9, 0, Math.PI * 2);
    ctx.stroke();
    if (aim.ground) {
        ctx.globalAlpha = 0.1;
        ctx.fill();
    }
    ctx.restore();
}

function drawMonsters(ctx, run, player) {
    for (const m of run.monsters) {
        if (m.dead) continue;
        const tx = Math.floor(m.x / TILE);
        const ty = Math.floor(m.y / TILE);
        if (!explored(run.map, tx, ty)) continue;
        if (Math.hypot(m.x - player.x, m.y - player.y) > 900) continue;
        ctx.save();
        ctx.translate(m.x, m.y);
        const bob = Math.sin(renderTime * 0.004 + m.x * 0.02) * (m.isBoss ? 2 : 1);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 7, m.radius * 0.95, m.radius * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        if (m.isElite || m.isChampion || m.isBoss) {
            ctx.globalCompositeOperation = 'lighter';
            const strokeColor = m.isBoss ? '#f2d45c' : m.isChampion ? '#6f8cff' : (m.eliteAura || '#e0a83f');
            ctx.strokeStyle = rgba(strokeColor, 0.4);
            ctx.lineWidth = m.isBoss ? 3 : 2;
            ctx.beginPath();
            ctx.ellipse(0, 7, m.radius + 8, (m.radius + 8) * 0.38, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
        }
        drawMonsterBody(ctx, m, bob);
        if (m.hitFlash > 0) {
            ctx.globalAlpha = Math.min(0.65, m.hitFlash / 90);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, -m.radius * 0.25, m.radius * 0.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }
        if (m.stunUntil > worldTime()) {
            ctx.fillStyle = '#ffe36e';
            for (let i = 0; i < 3; i++) {
                const a = renderTime * 0.004 + i * 2.1;
                ctx.beginPath();
                ctx.arc(Math.cos(a) * 10, -m.radius - 12 + Math.sin(a) * 3, 2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        if (m.rootUntil > worldTime()) {
            const pulse = 0.5 + 0.5 * Math.sin(renderTime * 0.012);
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = rgba('#7fe06e', 0.12 + pulse * 0.1);
            ctx.beginPath();
            ctx.ellipse(0, 6, m.radius * 1.05, m.radius * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            // 四条亮绿色螺旋丝线缠住怪物身体。
            for (let i = 0; i < 4; i++) {
                ctx.strokeStyle = rgba(i % 2 ? '#c8ff9a' : '#7fe06e', 0.55 + pulse * 0.3);
                ctx.lineWidth = 2;
                ctx.beginPath();
                const phase = renderTime * 0.0015 * (i % 2 ? -1 : 1) + i * 1.57;
                for (let k = 0; k <= 22; k++) {
                    const q = k / 22;
                    const angle = phase + q * Math.PI * 2.1;
                    const rr = m.radius * (0.5 + 0.14 * Math.sin(angle * 2.3));
                    const x = Math.cos(angle) * rr;
                    const y = -m.radius * 0.45 + q * m.radius * 1.85;
                    if (k === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + renderTime * 0.002;
                const rise = ((renderTime * 0.0006 + i * 0.17) % 1 + 1) % 1;
                ctx.fillStyle = rgba('#e2ffc0', Math.sin(rise * Math.PI) * 0.8);
                ctx.beginPath();
                ctx.arc(Math.cos(a) * m.radius * 0.62, -m.radius * 0.4 + rise * m.radius * 1.9, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        }
        if (m.slowUntil > worldTime()) {
            const frost = 0.5 + 0.5 * Math.sin(renderTime * 0.008);
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = rgba('#7cc8ff', 0.16 + frost * 0.06);
            ctx.beginPath();
            ctx.arc(0, -m.radius * 0.3, m.radius, 0, Math.PI * 2);
            ctx.fill();
            // 脚下冰霜环
            ctx.strokeStyle = rgba('#bfe6ff', 0.5 + frost * 0.25);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(0, 6, m.radius * 1.05, m.radius * 0.4, 0, 0, Math.PI * 2);
            ctx.stroke();
            // 周身浮起的霜粒
            for (let i = 0; i < 5; i++) {
                const a = (i / 5) * Math.PI * 2 + renderTime * 0.0016;
                const rise = ((renderTime * 0.0005 + i * 0.21) % 1 + 1) % 1;
                ctx.fillStyle = rgba('#dff2ff', Math.sin(rise * Math.PI) * 0.75);
                ctx.beginPath();
                ctx.arc(Math.cos(a) * m.radius * 0.7, -m.radius * 0.3 + rise * m.radius * 1.6, 1.6, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        }
        if (m.disableUntil > worldTime()) {
            // 闪电禁滞：金黄电弧缠绕上半身，麻痹火花四溅（只锁攻击，不锁移动）。
            const pulse = 0.5 + 0.5 * Math.sin(renderTime * 0.02);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba('#ffe066', 0.65 + pulse * 0.3);
            ctx.lineWidth = 1.6;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                const phase = renderTime * 0.006 + i * 2.1;
                let px = 0;
                let py = -m.radius * 1.1;
                ctx.moveTo(px, py);
                for (let k = 1; k <= 4; k++) {
                    px = Math.sin(phase + k * 1.7 + i) * m.radius * 0.5;
                    py = -m.radius * 1.1 + (k / 4) * m.radius * 1.5;
                    ctx.lineTo(px, py);
                }
                ctx.stroke();
            }
            for (let i = 0; i < 4; i++) {
                const a = renderTime * 0.004 + i * 1.57;
                ctx.fillStyle = rgba('#fff6c8', 0.5 + pulse * 0.5);
                ctx.beginPath();
                ctx.arc(Math.cos(a) * m.radius * 0.6, -m.radius * 0.4 + Math.sin(a) * m.radius * 0.6, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        }
        // 血条
        if (!m.isBoss && (m.hp < m.maxHp || m.isElite || m.isChampion)) {
            const bw = Math.max(26, m.radius * 2.2);
            const by = -m.radius * 2.2 - 12;
            ctx.fillStyle = 'rgba(0,0,0,0.65)';
            ctx.fillRect(-bw / 2, by, bw, 4);
            ctx.fillStyle = m.isElite ? '#e0a83f' : m.isChampion ? '#6f8cff' : '#b83a3a';
            ctx.fillRect(-bw / 2, by, bw * clamp(m.hp / m.maxHp, 0, 1), 4);
        }
        // 状态角标：火 → 电 → 冰，水平排列在头顶
        const badgeKeys = [];
        if (m.burn) badgeKeys.push('status_fire_burn');
        if ((m.disableUntil || 0) > worldTime()) badgeKeys.push('status_lightning_stun');
        if ((m.slowUntil || 0) > worldTime()) badgeKeys.push('status_cold_slow');
        badgeKeys.forEach((key, i) => drawStatusBadge(ctx, key, (i - (badgeKeys.length - 1) / 2) * 18, -m.radius * 2.2 - 24));
        // 名字
        if (m.isElite || m.isChampion) {
            ctx.font = '11px "Noto Serif SC", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = m.isElite ? '#f2d45c' : '#8aa8ff';
            ctx.fillText(m.name, 0, -m.radius * 2.2 - 16);
            if (m.eliteMods.length) {
                ctx.font = '9px "Noto Serif SC", Georgia, serif';
                ctx.fillStyle = rgba(m.eliteAura || '#e0a83f', 0.9);
                ctx.fillText(m.eliteMods.map((x) => x.name).join(' · '), 0, -m.radius * 2.2 - 4);
            }
        }
        // 附着状态贴图（循环帧，未就绪回退上方程序化表现）
        const attachKey = m.burn ? 'attach_fire'
            : ((m.disableUntil || 0) > worldTime() ? 'attach_lightning'
            : ((m.slowUntil || 0) > worldTime() ? 'attach_cold' : ''));
        if (attachKey) {
            const frames = fxFrames(attachKey);
            const frameIdx = Math.floor(renderTime / 120) % frames.length;
            const img = fxImage(attachKey, frameIdx);
            if (img) {
                // 火焰为持续附着火苗，尺寸偏小；冰缓 / 闪电为居中爆点，放大覆盖躯干。
                const attachScale = attachKey === 'attach_fire' ? 2.4 : 3.4;
                const sz = m.radius * attachScale;
                ctx.globalCompositeOperation = 'lighter';
                ctx.drawImage(img, -sz / 2, -m.radius - sz / 2, sz, sz);
                ctx.globalCompositeOperation = 'source-over';
            }
        }
        ctx.restore();
    }
}

function worldTime() {
    return lastWorldTime;
}

function drawStatusBadge(ctx, key, x, y, size = 14) {
    const img = artImage(key);
    if (!img) return;
    ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}

function drawMonsterBody(ctx, m, bob) {
    const c = m.color;
    const a = m.accent || '#d6a04a';
    const r = m.radius;
    ctx.save();
    if (m.key === 'skeleton' || m.key === 'bone_archer') {
        ctx.strokeStyle = '#d8d2c0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -r + bob);
        ctx.lineTo(0, r * 0.6);
        ctx.stroke();
        ctx.fillStyle = '#d8d2c0';
        ctx.beginPath();
        ctx.arc(0, -r - 2 + bob, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2a32';
        ctx.fillRect(-r * 0.25, -r - 5 + bob, 3, 2);
        ctx.fillRect(r * 0.05, -r - 5 + bob, 3, 2);
        ctx.strokeStyle = a;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.4);
        ctx.lineTo(r * 0.9, -r * 0.9);
        ctx.stroke();
    } else if (m.key === 'wraith') {
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-r, r);
        ctx.quadraticCurveTo(-r * 1.2, -r, 0, -r * 1.2);
        ctx.quadraticCurveTo(r * 1.2, -r, r, r);
        ctx.quadraticCurveTo(r * 0.4, r * 0.4, 0, r);
        ctx.quadraticCurveTo(-r * 0.4, r * 0.4, -r, r);
        ctx.fill();
        ctx.fillStyle = '#dff4ff';
        ctx.beginPath();
        ctx.arc(-r * 0.3, -r * 0.4, 2, 0, Math.PI * 2);
        ctx.arc(r * 0.3, -r * 0.4, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    } else if (m.key === 'spider') {
        ctx.strokeStyle = c;
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
            const ang = -0.9 + i * 0.6;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(ang) * r * 1.8, Math.sin(ang) * r * 1.1);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-Math.cos(ang) * r * 1.8, Math.sin(ang) * r * 1.1);
            ctx.stroke();
        }
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.8, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.arc(-3, -2, 2, 0, Math.PI * 2);
        ctx.arc(4, -2, 2, 0, Math.PI * 2);
        ctx.fill();
    } else if (m.key === 'hellhound') {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.2, r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 1.05, -r * 0.35, r * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.arc(r * 1.2, -r * 0.45, 2, 0, Math.PI * 2);
        ctx.fill();
    } else if (m.key === 'brute' || m.isBoss) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.1 + bob, r * 0.9, r * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.arc(-r * 0.3, -r * 0.55, 3, 0, Math.PI * 2);
        ctx.arc(r * 0.3, -r * 0.55, 3, 0, Math.PI * 2);
        ctx.fill();
        if (m.isBoss) {
            ctx.strokeStyle = '#f2d45c';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-r * 0.6, -r * 1.05);
            ctx.lineTo(-r * 0.4, -r * 1.45);
            ctx.lineTo(-r * 0.1, -r * 1.1);
            ctx.lineTo(r * 0.2, -r * 1.5);
            ctx.lineTo(r * 0.45, -r * 1.05);
            ctx.stroke();
            ctx.strokeStyle = a;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(r * 0.7, -r * 0.3);
            ctx.lineTo(r * 1.4, -r * 1.2);
            ctx.stroke();
        }
    } else {
        // 人形/恶魔通用
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-r * 0.7, r);
        ctx.lineTo(-r * 0.55, -r * 0.6 + bob);
        ctx.quadraticCurveTo(0, -r * 1.15 + bob, r * 0.55, -r * 0.6 + bob);
        ctx.lineTo(r * 0.7, r);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#d8c4a4';
        ctx.beginPath();
        ctx.arc(0, -r * 1.05 + bob, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 1.08 + bob, 1.7, 0, Math.PI * 2);
        ctx.arc(r * 0.16, -r * 1.08 + bob, 1.7, 0, Math.PI * 2);
        ctx.fill();
        if (m.key === 'shaman' || m.key === 'cultist') {
            ctx.strokeStyle = a;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(r * 0.6, -r * 0.2);
            ctx.lineTo(r * 1.05, -r * 1.05);
            ctx.stroke();
            ctx.fillStyle = rgba(a, 0.8);
            ctx.beginPath();
            ctx.arc(r * 1.08, -r * 1.08, 3, 0, Math.PI * 2);
            ctx.fill();
        } else if (m.key === 'archer') {
            ctx.strokeStyle = '#c9b48a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(r * 0.7, -r * 0.5, r * 0.55, -1.2, 1.2);
            ctx.stroke();
        } else {
            ctx.strokeStyle = '#d0d0d0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.2);
            ctx.lineTo(r * 0.9, -r * 0.9);
            ctx.stroke();
        }
    }
    ctx.restore();
}

function drawAllies(ctx, run) {
    for (const a of run.allies) {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        if (a.type === 'wolf') {
            ctx.fillStyle = '#8fb87a';
            ctx.beginPath();
            ctx.ellipse(0, -2, 14, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(a.facing * 11, -7, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#dfffc8';
            ctx.beginPath();
            ctx.arc(a.facing * 13, -9, 1.5, 0, Math.PI * 2);
            ctx.fill();
        } else if (a.type === 'holy_hammer') {
            // 圣光守卫：小金白悬浮锤，光晕与球体收敛。
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(0, -22, 1, 0, -22, 16);
            g.addColorStop(0, 'rgba(255,233,168,0.4)');
            g.addColorStop(1, 'rgba(255,233,168,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, -22, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#fff6d8';
            ctx.beginPath();
            ctx.arc(0, -24, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffe9a8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -19);
            ctx.lineTo(0, -8);
            ctx.moveTo(-5, -15);
            ctx.lineTo(5, -15);
            ctx.stroke();
        } else {
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(0, -12, 2, 0, -12, 30);
            g.addColorStop(0, 'rgba(160,255,140,0.4)');
            g.addColorStop(1, 'rgba(80,180,80,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, -12, 30, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#7fe06e';
            ctx.beginPath();
            ctx.arc(0, -16, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#c9ffb8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -8);
            ctx.lineTo(0, 8);
            ctx.moveTo(-6, -2);
            ctx.lineTo(6, -2);
            ctx.stroke();
        }
        // 盟友头顶血条：巨熊/狼群等可受伤召唤物常驻显示当前血量；无生命的精灵/古树跳过。
        if (!a.dead && a.maxHp > 0) {
            const ratio = clamp((a.hp || 0) / a.maxHp, 0, 1);
            const bw = Math.max(28, Math.min(72, (a.radius || 12) * 2.1));
            const by = -(a.radius || 12) * 2.2 - 12;
            const color = a.type === 'bear' ? '#c98a5a' : '#7fe06e';
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(-bw / 2, by, bw, 5);
            ctx.fillStyle = color;
            ctx.fillRect(-bw / 2, by, bw * ratio, 5);
            ctx.font = '10px "Noto Serif SC", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.shadowColor = '#000';
            ctx.shadowBlur = 3;
            ctx.fillStyle = '#f2ecd8';
            ctx.fillText(`${Math.ceil(a.hp)}/${a.maxHp}`, 0, by - 6);
            ctx.shadowBlur = 0;
        }
        ctx.restore();
    }
}

/* ------------------------------------------------------------------ */
/* 投射物 / 特效                                                       */
/* ------------------------------------------------------------------ */

function drawProjectiles(ctx, run) {
    for (const p of run.projectiles) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const len = 10 + Math.hypot(p.vx, p.vy) * 0.012;
        const ang = Math.atan2(p.vy, p.vx);
        const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius * 2.4);
        grad.addColorStop(0, rgba(p.color, 0.95));
        grad.addColorStop(0.4, rgba(p.color, 0.45));
        grad.addColorStop(1, rgba(p.color, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(p.color, 0.45);
        ctx.lineWidth = p.radius * 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len);
        ctx.stroke();
        ctx.fillStyle = '#fff8e8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.5, p.radius * 0.45), 0, Math.PI * 2);
        ctx.fill();
        if (p.owner === 'monster') {
            ctx.strokeStyle = 'rgba(255,80,60,0.4)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * 1.8, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

function fxKeyForEffect(e) {
    const c = (e.color || '').toLowerCase();
    switch (e.type) {
        case 'slash': return 'slash';
        case 'claw': return 'claw';
        case 'crit': return 'crit_burst';
        case 'slam': return 'slam_shock';
        case 'death': case 'bossDeath': return 'kill_dissolve';
        case 'hurt_flash': return 'hurt_flash';
        case 'hit_shadow': return 'hit_shadow';
        case 'hit':
            if (c.includes('ff7a') || c.includes('ffb0') || c.includes('ff6b') || c.includes('ff4b')) return 'hit_fire';
            if (c.includes('7cc8') || c.includes('bfe') || c.includes('5b9b')) return 'hit_cold';
            if (c.includes('ffe3') || c.includes('ffd2') || c.includes('ffe0')) return 'hit_lightning';
            return 'hit_neutral';
        case 'blood': return 'blood_splash';
        case 'frost_nova': return 'shockwave_cold';
        case 'nova':
            if (c.includes('7cc8') || c.includes('83c7') || c.includes('bfe')) return 'shockwave_cold';
            if (c.includes('ff7a') || c.includes('ff6b') || c.includes('ffb0') || c.includes('ffcf')) return 'shockwave_fire';
            return 'shockwave_neutral';
        case 'magma_burst': case 'fireball_burst': return 'shockwave_fire';
        case 'lava': return 'lava_ground';
        case 'heal': return 'heal';
        case 'stun': return 'stun_ring';
        case 'barrier': return c.includes('8a9bb8') ? 'shield_ash' : 'shield_gold';
        case 'block': return 'block';
        case 'charge': return 'charge_trail';
        case 'shout': return 'shout_wave';
        case 'whirl': return 'whirlwind_blade';
        case 'summon': return c.includes('c9ff') ? 'summon_warden' : 'summon_wolves';
        case 'lightning': return 'lightning_beam';
        case 'portal': return 'portal_beam';
        case 'grayblood': return 'grayblood';
        /* E 类 · particle 素材空白位叠加（未就绪回退程序绘制） */
        case 'holy_fire': return 'fx_floor_disc';
        case 'blizzard_ground': return 'fx_smoke_puff';
        case 'aura_cold': return 'fx_floor_disc';
        case 'aura': return 'fx_magic_circle';
        case 'inferno_cone': return 'fx_fire_burst';
        case 'aura_light': return 'fx_arc_burst';
        case 'bloodlust': return 'fx_smoke_puff';
        case 'blink': return 'fx_floor_ring';
        case 'levelup': return 'fx_trail_streak';
        case 'pillar': return 'fx_trail_streak';
        case 'blade_strike': return 'fx_slash_wide';
        case 'ice_shard': return 'fx_star_spark';
        case 'thorns': return 'fx_ring_thin';
        default: return '';
    }
}

function drawFxTexture(ctx, e, t, fxKey) {
    const frames = fxFrames(fxKey);
    if (!frames.length) return false;
    const frameIdx = Math.floor((1 - t) * frames.length) % frames.length;
    const tinted = TINT_FX_TYPES.has(e.type);
    const source = tinted ? getTintedFxCanvas(fxKey, frameIdx, e.color) : fxImage(fxKey, frameIdx);
    if (!source) return false;
    const size = (e.radius || 20) * 2;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.angle) ctx.rotate(e.angle);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(t, 0, 1);
    ctx.drawImage(source, -size / 2, -size / 2, size, size);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    return true;
}

/** pillar / levelup 起手阶段叠加 fx_muzzle_jet 喷发柱；非目标类型或未就绪直接返回。 */
function drawMuzzleJet(ctx, e, t) {
    if (e.type !== 'pillar' && e.type !== 'levelup') return;
    const p = 1 - t;
    if (p >= 0.45) return;
    const img = fxImage('fx_muzzle_jet', 0);
    if (!img) return;
    const k = p / 0.45;
    const size = (e.radius || 20) * (0.8 + k * 0.5) * 2;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(t * (1 - k), 0, 1);
    ctx.drawImage(img, -size / 2, -size * 0.67, size, size * 1.35);
    ctx.restore();
}

function drawEffects(ctx, run) {
    for (const e of run.effects) {
        const t = clamp(e.ttl / e.maxTtl, 0, 1);
        ctx.save();
        const fxKey = fxKeyForEffect(e);
        if (fxKey && drawFxTexture(ctx, e, t, fxKey)) {
            drawMuzzleJet(ctx, e, t);
            ctx.restore();
            continue;
        }
        if (e.type === 'axe_sweep') {
            // 狂战斧横扫：刀光沿朝向向前飞过，从小到大留下整条路径，末端展开到分裂范围。
            const p = 1 - t;
            const len = e.length || e.radius;
            const half = (e.arc || 1.2) / 2;
            const frames = fxFrames('slash');
            // 末端扇形范围轮廓：推进过半后展开到分裂范围。
            if (p > 0.55) {
                const fp = Math.min(1, (p - 0.55) / 0.45);
                ctx.globalCompositeOperation = 'lighter';
                ctx.beginPath();
                ctx.moveTo(e.x, e.y);
                ctx.arc(e.x, e.y, e.radius, e.angle - half, e.angle + half);
                ctx.closePath();
                ctx.fillStyle = rgba(e.color, t * 0.12 * fp);
                ctx.fill();
                ctx.globalCompositeOperation = 'source-over';
            }
            // 单道主刀光：沿正对方向向前，尺寸随推进放大。
            const img = fxImage('slash', Math.floor((1 - p) * frames.length) % frames.length);
            if (img) {
                const dx = Math.cos(e.angle) * len * p;
                const dy = Math.sin(e.angle) * len * p;
                const size = e.radius * (0.7 + 1.3 * p) * 2;
                ctx.save();
                ctx.translate(e.x + dx, e.y + dy);
                ctx.rotate(e.angle);
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = t * 0.95;
                ctx.drawImage(img, -size / 2, -size / 2, size, size);
                ctx.restore();
            }
        } else if (e.type === 'slash') {
            ctx.translate(e.x, e.y);
            ctx.strokeStyle = rgba(e.color, t * 0.85);
            ctx.lineWidth = 3 + t * 3;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius * 0.85, e.angle - 0.7, e.angle + 0.7);
            ctx.stroke();
        } else if (e.type === 'inferno_cone') {
            // 地狱火锥形伤害区域：顶点在玩家，朝朝向展开，射程与半角和伤害判定一致。
            const half = e.coneHalf || (32 * Math.PI / 180);
            const r = e.radius;
            ctx.translate(e.x, e.y);
            ctx.globalCompositeOperation = 'lighter';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, r, e.angle - half, e.angle + half);
            ctx.closePath();
            ctx.fillStyle = rgba(e.color, t * 0.22);
            ctx.fill();
            ctx.strokeStyle = rgba(e.color, t * 0.7);
            ctx.lineWidth = 2;
            ctx.stroke();
            // 扇形内涌出火焰：沿张角射线分层，从顶点向射程前缘循环翻涌、前缘淡出。
            const rays = 5;
            const per = 4;
            const fcount = rays * per;
            for (let i = 0; i < fcount; i++) {
                const ri = i % rays;
                const pi = Math.floor(i / rays);
                const rel = -half + (2 * half) * (rays === 1 ? 0.5 : ri / (rays - 1));
                const a = e.angle + rel;
                const phase = (((i / fcount) + pi * 0.31) % 1 + 1) % 1;
                const p = ((renderTime * 0.0025 + phase) % 1 + 1) % 1;
                const rr = r * (0.12 + 0.88 * p);
                const fx = Math.cos(a) * rr;
                const fy = Math.sin(a) * rr;
                const flick = 0.8 + 0.2 * Math.sin(renderTime * 0.02 + phase * 7);
                const fs = 3.0 * (0.7 + p * 0.7) * flick;
                const fc = i % 3 === 0 ? '#fff0c0' : (i % 3 === 1 ? '#ffb050' : e.color);
                ctx.fillStyle = rgba(fc, t * Math.sin(p * Math.PI) * 0.6 * flick);
                ctx.beginPath();
                ctx.arc(fx, fy, fs, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        } else if (e.type === 'charge_telegraph') {
            // 首领冲锋车道：前摇内沿锁定朝向展开窄锥形危险区，半径 = 突进距离。
            const half = e.coneHalf || (20 * Math.PI / 180);
            const r = e.radius;
            ctx.translate(e.x, e.y);
            ctx.globalCompositeOperation = 'lighter';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, r, e.angle - half, e.angle + half);
            ctx.closePath();
            ctx.fillStyle = rgba(e.color, t * 0.12);
            ctx.fill();
            ctx.setLineDash([8, 6]);
            ctx.strokeStyle = rgba(e.color, 0.35 + t * 0.45);
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalCompositeOperation = 'source-over';
        } else if (e.type === 'nova') {
            const radius = e.radius * (1.15 - t * 0.7);
            ctx.strokeStyle = rgba(e.color, t * 0.8);
            ctx.lineWidth = 4 * t + 1;
            ctx.beginPath();
            ctx.arc(e.x, e.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = rgba(e.color, t * 0.12);
            ctx.beginPath();
            ctx.arc(e.x, e.y, radius, 0, Math.PI * 2);
            ctx.fill();
        } else if (e.type === 'frost_nova') {
            const p = 1 - t;
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 2; i++) {
                const r = e.radius * (0.18 + p * (1.15 - i * 0.28));
                ctx.strokeStyle = rgba(i ? '#eaf9ff' : e.color, t * (0.78 - i * 0.26));
                ctx.lineWidth = 4 - i * 1.6;
                ctx.beginPath();
                ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
                ctx.stroke();
            }
            const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, e.radius * (0.5 + p * 0.5));
            g.addColorStop(0, rgba(e.color, t * 0.28));
            g.addColorStop(0.65, rgba(e.color, t * 0.12));
            g.addColorStop(1, rgba(e.color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius * (0.5 + p * 0.5), 0, Math.PI * 2);
            ctx.fill();
            for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2;
                const r0 = e.radius * (0.32 + p * 0.55);
                const r1 = r0 + 10 + p * 8;
                ctx.strokeStyle = rgba('#eaf9ff', t * 0.85);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0 * 0.6);
                ctx.lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1 * 0.6);
                ctx.stroke();
            }
        } else if (e.type === 'blizzard_ground') {
            // 地面碎裂冰花层：淡蓝冰霜盘 + 放射裂纹随时间外扩。
            const p = 1 - t;
            const grow = Math.min(1, p * 2);
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, e.radius);
            g.addColorStop(0, rgba(e.color, t * 0.14));
            g.addColorStop(0.7, rgba(e.color, t * 0.06));
            g.addColorStop(1, rgba(e.color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = rgba('#bfeaff', t * 0.28);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius * (0.7 + grow * 0.3), 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 9; i++) {
                const a = (i / 9) * Math.PI * 2 + (i % 3) * 0.12;
                const len = e.radius * (0.4 + grow * 0.6) * (0.55 + (i % 3) * 0.16);
                ctx.strokeStyle = rgba('#dff2ff', t * 0.38);
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(e.x + Math.cos(a) * len * 0.18, e.y + Math.sin(a) * len * 0.18);
                ctx.lineTo(e.x + Math.cos(a) * len, e.y + Math.sin(a) * len);
                ctx.stroke();
            }
            ctx.globalCompositeOperation = 'source-over';
        } else if (e.type === 'ice_shard') {
            // 单片坠落冰片：从屏幕上方落到落点，落地后炸开一小团雪雾。
            const fall = Math.min(1, (1 - t) * 1.25);
            const high = 64;
            const sy = e.y - high * (1 - fall);
            const seed = e.seed || 0;
            ctx.globalCompositeOperation = 'lighter';
            const tilt = Math.cos(seed) * 0.25;
            ctx.strokeStyle = rgba('#7cc8ff', Math.min(1, t * 2.2) * 0.55);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(e.x - Math.sin(tilt) * 3, sy - 13);
            ctx.lineTo(e.x + Math.sin(tilt) * 3, sy);
            ctx.lineTo(e.x, sy + 3);
            ctx.closePath();
            ctx.stroke();
            const land = Math.max(0, (fall - 0.72) / 0.28);
            if (land > 0) {
                ctx.fillStyle = rgba('#9fd8ff', land * t * 0.5);
                for (let k = 0; k < 5; k++) {
                    const a = (k / 5) * Math.PI * 2 + seed;
                    const rr = 3 + land * 9;
                    ctx.beginPath();
                    ctx.arc(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr * 0.6, 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.globalCompositeOperation = 'source-over';
        } else if (e.type === 'fireball_burst' || e.type === 'magma_burst') {
            const p = 1 - t;
            ctx.globalCompositeOperation = 'lighter';
            const rr = e.radius * (0.7 + p * 0.5);
            const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, rr);
            g.addColorStop(0, `rgba(255,246,210,${t * 0.9})`);
            g.addColorStop(0.35, rgba(e.color, t * 0.6));
            g.addColorStop(1, rgba(e.color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(e.x, e.y, rr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = rgba('#ffd08a', t * 0.75);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius * (0.3 + p * 1.05), 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 16; i++) {
                const a = (i / 16) * Math.PI * 2 + p * 0.4;
                const fr = e.radius * (0.35 + p * 0.7);
                const fx = e.x + Math.cos(a) * fr;
                const fy = e.y + Math.sin(a) * fr * 0.7;
                const flick = 0.75 + 0.25 * Math.sin(renderTime * 0.02 + i * 1.6);
                const h = 14 + e.radius * 0.2 * flick;
                ctx.fillStyle = rgba(i % 3 ? e.color : '#fff0c0', t * (0.45 + 0.35 * flick));
                ctx.beginPath();
                ctx.moveTo(fx - 5, fy + 3);
                ctx.quadraticCurveTo(fx - 6, fy - h * 0.5, fx + 1, fy - h);
                ctx.quadraticCurveTo(fx + 6, fy - h * 0.45, fx + 5, fy + 3);
                ctx.closePath();
                ctx.fill();
            }
            for (let i = 0; i < 10; i++) {
                const a = (i / 10) * Math.PI * 2 + e.x * 0.01;
                const er = e.radius * (0.4 + p * 1.2);
                ctx.fillStyle = rgba('#ffcf7a', t * 0.8);
                ctx.beginPath();
                ctx.arc(e.x + Math.cos(a) * er, e.y + Math.sin(a) * er * 0.7 - p * 18, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (e.type === 'holy_fire') {
            const p = 1 - t;
            const rx = e.radius * (0.62 + p * 0.42);
            const ry = rx * 0.4;
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(e.color, t * 0.6);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 22; i++) {
                const a = (i / 22) * Math.PI * 2 + p * 0.3;
                const fx = e.x + Math.cos(a) * rx;
                const fy = e.y + Math.sin(a) * ry;
                const flick = 0.75 + 0.25 * Math.sin(renderTime * 0.014 + i * 1.7);
                const h = 12 + flick * 10;
                ctx.fillStyle = rgba(e.color, t * (0.5 + 0.32 * flick));
                ctx.beginPath();
                ctx.moveTo(fx - 4, fy + 2);
                ctx.quadraticCurveTo(fx - 5, fy - h * 0.55, fx + 1, fy - h);
                ctx.quadraticCurveTo(fx + 5, fy - h * 0.5, fx + 4, fy + 2);
                ctx.closePath();
                ctx.fill();
            }
        } else if (e.type === 'aura_cold') {
            // 圣冰光环：蓝色底盘圈 + 绕圈飘舞的细小雪花。
            const rx = e.radius, ry = rx * 0.4;
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, rx);
            g.addColorStop(0, rgba(e.color, t * 0.16));
            g.addColorStop(1, rgba(e.color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = rgba(e.color, t * 0.7);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2 + renderTime * 0.0012;
                const rr = rx * (0.55 + Math.sin(i * 1.31) * 0.16);
                const fx = e.x + Math.cos(a) * rr;
                const fy = e.y + Math.sin(a) * rr * 0.4;
                const fl = 0.6 + 0.3 * Math.sin(renderTime * 0.004 + i * 1.31);
                ctx.fillStyle = rgba('#eaf9ff', t * fl);
                ctx.beginPath();
                ctx.arc(fx, fy, 3.4, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        } else if (e.type === 'aura_light') {
            // 圣电光环：八边形折线分段明灭 + 绕圈闪现的电火花。
            const rx = e.radius * 0.8, ry = rx * 0.4;
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(e.color, t * 0.4);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            const segCount = 8;
            for (let i = 0; i < segCount; i++) {
                const a0 = (i / segCount) * Math.PI * 2;
                const a1 = ((i + 1) / segCount) * Math.PI * 2;
                const pulse = 0.5 + 0.5 * Math.sin(renderTime * 0.012 - i * 1.1);
                ctx.strokeStyle = rgba('#fff3a8', t * (0.35 + 0.55 * pulse));
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(e.x + Math.cos(a0) * rx, e.y + Math.sin(a0) * ry);
                ctx.lineTo(e.x + Math.cos(a1) * rx, e.y + Math.sin(a1) * ry);
                ctx.stroke();
            }
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + renderTime * 0.002;
                const flash = Math.max(0, Math.sin(renderTime * 0.01 + i * 2.1));
                ctx.fillStyle = rgba('#ffffff', t * flash);
                ctx.beginPath();
                ctx.arc(e.x + Math.cos(a) * rx, e.y + Math.sin(a) * ry, 2.6 + flash * 2.4, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        } else if (e.type === 'barrier') {
            const p = 1 - t;
            const sf = 0.62 + p * 0.46;
            const rx = Math.max(30, e.radius * 1.75 * sf);
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(e.x, e.y - 8, 4, e.x, e.y - 8, rx);
            g.addColorStop(0, rgba('#fffbe8', t * 0.14));
            g.addColorStop(0.7, rgba('#ffe9a8', t * 0.2));
            g.addColorStop(1, rgba('#ffe9a8', 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y - 8, rx, rx * 1.15, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = rgba('#fff3c4', t * 0.75);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y - 8, rx, rx * 1.15, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(e.x, e.y + 2, rx * 0.9, rx * 0.28, 0, 0, Math.PI * 2);
            ctx.stroke();
        } else if (e.type === 'bloodlust') {
            const p = 1 - t;
            ctx.globalCompositeOperation = 'lighter';
            const r = e.radius * (0.35 + p * 1.0);
            ctx.strokeStyle = rgba('#ff3524', t * 0.8);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y, r, r * 0.4, 0, 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 14; i++) {
                const a = (i / 14) * Math.PI * 2;
                const dr = r * (0.5 + p * 0.6);
                ctx.fillStyle = rgba(i % 3 ? '#ff3524' : '#ff7a5a', t * 0.75);
                ctx.beginPath();
                ctx.arc(e.x + Math.cos(a) * dr, e.y + Math.sin(a) * dr * 0.5 - p * 22, 2.4, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (e.type === 'blade_strike') {
            const angle = e.angle || 0;
            const phases = [
                { start: 1.0, end: 0.5, side: -1 },
                { start: 0.5, end: 0.0, side: 1 },
            ];
            for (const ph of phases) {
                const k = (ph.start - t) / (ph.start - ph.end);
                if (k < 0 || k > 1) continue;
                const stab = Math.min(1, k * 1.4);
                const drop = (1 - stab) * 26;
                const bx = e.x + ph.side * 10;
                const by = e.y - 4 - drop;
                ctx.save();
                ctx.translate(bx, by);
                ctx.globalAlpha = Math.max(0, Math.min(1, t));
                ctx.globalCompositeOperation = 'lighter';
                const len = 42, bw = 5;
                ctx.beginPath();
                ctx.moveTo(-bw / 2, -len);
                ctx.lineTo(-bw / 2, -8);
                ctx.lineTo(0, 0);
                ctx.lineTo(bw / 2, -8);
                ctx.lineTo(bw / 2, -len);
                ctx.closePath();
                ctx.fillStyle = e.color || '#ffe9a8';
                ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,0.9)';
                ctx.fillRect(-0.8, -len + 3, 1.6, len - 8);
                ctx.fillStyle = '#e8c96a';
                ctx.fillRect(-8, -len + 5, 16, 3);
                ctx.restore();
            }
        } else if (e.type === 'lightning') {
            const x2 = e.x2 || e.x + 200;
            const y2 = e.y2 || e.y;
            ctx.strokeStyle = rgba(e.color, t);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            const steps = 7;
            for (let i = 1; i < steps; i++) {
                const k = i / steps;
                const nx = e.x + (x2 - e.x) * k + (Math.sin(i * 9 + renderTime * 0.02) * 12) * (1 - k);
                const ny = e.y + (y2 - e.y) * k + (Math.cos(i * 7 + renderTime * 0.02) * 12) * (1 - k);
                ctx.lineTo(nx, ny);
            }
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.8)';
            ctx.lineWidth = 1;
            ctx.stroke();
        } else if (e.type === 'lava') {
            ctx.globalCompositeOperation = 'lighter';
            const r = e.radius * (1.1 - t * 0.5);
            const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, r);
            g.addColorStop(0, rgba(e.color, t * 0.65));
            g.addColorStop(0.6, rgba(e.color, t * 0.3));
            g.addColorStop(1, rgba(e.color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
            ctx.fill();
        } else if (e.type === 'telegraph') {
            const pulse = 0.35 + 0.25 * Math.sin(renderTime * 0.02);
            ctx.strokeStyle = rgba(e.color, pulse + t * 0.3);
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = rgba(e.color, 0.08);
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
            ctx.fill();
        } else if (e.type === 'hit' || e.type === 'spark') {
            ctx.translate(e.x, e.y);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(e.color, t);
            ctx.lineWidth = 2;
            const n = e.type === 'hit' ? 6 : 4;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * Math.PI * 2 + e.x * 0.03;
                const r = e.radius * (1.2 - t * 0.7);
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
                ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
                ctx.stroke();
            }
        } else if (e.type === 'death' || e.type === 'bossDeath') {
            ctx.globalCompositeOperation = 'lighter';
            const r = e.radius * (1.2 - t * 0.8);
            ctx.fillStyle = rgba(e.color, t * 0.28);
            ctx.beginPath();
            ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
            ctx.fill();
            if (e.type === 'bossDeath') {
                for (let i = 0; i < 16; i++) {
                    const a = i * 0.7 + renderTime * 0.001;
                    ctx.fillStyle = rgba('#f2d45c', t * 0.7);
                    ctx.beginPath();
                    ctx.arc(e.x + Math.cos(a) * r * 0.8, e.y + Math.sin(a) * r * 0.8, 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        } else if (e.type === 'levelup') {
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba('#f2d45c', t * 0.8);
            ctx.lineWidth = 3;
            for (let i = 0; i < 3; i++) {
                const r = e.radius * (0.3 + i * 0.35) * (1.4 - t * 0.4);
                ctx.beginPath();
                ctx.ellipse(e.x, e.y, r, r * 0.35, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
            drawMuzzleJet(ctx, e, t);
        } else if (e.type === 'aura') {
            ctx.globalCompositeOperation = 'lighter';
            const r = e.radius * (1.4 - t * 0.4);
            ctx.strokeStyle = rgba(e.color, t * 0.55);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(e.x, e.y + 8, r, r * 0.36, 0, 0, Math.PI * 2);
            ctx.stroke();
        } else if (e.type === 'portal') {
            ctx.globalCompositeOperation = 'lighter';
            const r = e.radius * (0.6 + (1 - t) * 0.7);
            ctx.strokeStyle = rgba(e.color, t * 0.7);
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.arc(e.x, e.y, r + i * 6, renderTime * 0.003 + i, renderTime * 0.003 + i + 2.4);
                ctx.stroke();
            }
        } else if (e.type === 'summon') {
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(e.color, t * 0.7);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            for (let i = 0; i < 5; i++) {
                const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
                const x = e.x + Math.cos(a) * e.radius * 0.65;
                const y = e.y + Math.sin(a) * e.radius * 0.65;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.stroke();
        } else if (e.type === 'shout') {
            ctx.strokeStyle = rgba(e.color, t * 0.65);
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius * (1.2 - t * 0.2), 0, Math.PI * 2);
            ctx.stroke();
        } else if (e.type === 'whirl') {
            ctx.translate(e.x, e.y);
            ctx.strokeStyle = rgba(e.color, t * 0.7);
            ctx.lineWidth = 3;
            for (let i = 0; i < 3; i++) {
                const a0 = renderTime * 0.02 + i * 2.1;
                ctx.beginPath();
                ctx.arc(0, 0, e.radius * 0.7, a0, a0 + 1.2);
                ctx.stroke();
            }
        } else if (e.type === 'pillar') {
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createLinearGradient(e.x, e.y - 200, e.x, e.y);
            g.addColorStop(0, rgba(e.color, 0));
            g.addColorStop(0.6, rgba(e.color, t * 0.25));
            g.addColorStop(1, rgba(e.color, 0));
            ctx.fillStyle = g;
            ctx.fillRect(e.x - e.radius, e.y - 200, e.radius * 2, 200);
            drawMuzzleJet(ctx, e, t);
        } else if (e.type === 'blood') {
            ctx.fillStyle = rgba('#8a1a1a', t * 0.45);
            for (let i = 0; i < 5; i++) {
                const a = i * 1.7 + e.x;
                ctx.beginPath();
                ctx.arc(e.x + Math.cos(a) * 10 * (1 - t), e.y + Math.sin(a) * 8 * (1 - t), 2 + t * 2, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (e.type === 'heal') {
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba('#7fe06e', t * 0.8);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(e.x - 8, e.y);
            ctx.lineTo(e.x + 8, e.y);
            ctx.moveTo(e.x, e.y - 8);
            ctx.lineTo(e.x, e.y + 8);
            ctx.stroke();
        } else if (e.type === 'thorns') {
            ctx.strokeStyle = rgba(e.color, t * 0.8);
            ctx.lineWidth = 2;
            for (let i = 0; i < 10; i++) {
                const a = i * 0.63;
                const r = e.radius * (0.3 + (1 - t) * 0.6);
                ctx.beginPath();
                ctx.moveTo(e.x, e.y);
                ctx.quadraticCurveTo(e.x + Math.cos(a) * r * 0.5, e.y + Math.sin(a) * r * 0.5 - 10, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                ctx.stroke();
            }
        } else if (e.type === 'charge') {
            ctx.strokeStyle = rgba(e.color, t * 0.7);
            ctx.lineWidth = 4 * t + 1;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(e.x2 || e.x, e.y2 || e.y);
            ctx.stroke();
        } else if (e.type === 'stun' || e.type === 'block' || e.type === 'claw' || e.type === 'slam') {
            ctx.strokeStyle = rgba(e.color, t * 0.8);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius * (1.2 - t * 0.4), 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

function drawTelegraphs(ctx, run) {
    // 已在 effects 的 telegraph 中绘制；这里保留接口用于未来扩展
}

function drawFloating(ctx, run) {
    for (const f of run.floating) {
        const fx = f.x + (f.xOff || 0);
        const fy = f.y - (f.rise || 0) - (f.yOff || 0);
        ctx.save();
        ctx.globalAlpha = clamp(f.ttl / 400, 0, 1);
        const mastery = f.style === 'crit_mastery';
        ctx.font = `${mastery ? 'bold 20px' : f.crit ? 'bold 22px' : 'bold 15px'} "Noto Serif SC", Georgia, serif`;
        ctx.textAlign = 'center';
        if (mastery) {
            const tw = ctx.measureText(f.text).width;
            ctx.shadowColor = 'rgba(255,205,80,0.9)';
            ctx.shadowBlur = 10;
            ctx.fillStyle = 'rgba(210,150,30,0.88)';
            ctx.fillRect(fx - tw / 2 - 7, fy - 16, tw + 14, 21);
            ctx.shadowBlur = 0;
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(80,20,0,0.85)';
            ctx.strokeText(f.text, fx, fy);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, fx, fy);
        } else {
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(0,0,0,0.82)';
            ctx.strokeText(f.text, fx, fy);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, fx, fy);
        }
        ctx.restore();
    }
}

/* ------------------------------------------------------------------ */
/* 光照 / HUD                                                          */
/* ------------------------------------------------------------------ */

function drawFog(ctx, w, h, camX, camY, player, theme, revealRadius = 8.5) {
    const px = w / 2 + (player.x - camX);
    const py = h / 2 + (player.y - camY);
    // 狂战士的 8.5 格维持原有 440px 雾圈；其余职业与头盔照亮按多出的格子真实外扩。
    const extraTiles = Math.max(0, (Number(revealRadius) || 8.5) - 8.5);
    const radius = extraTiles > 0 ? 440 + extraTiles * TILE * 1.8 : 440;
    // 只放大外圈会让中间透明区仍然很小；额外照明同时扩展内部清晰区。
    const clearRadius = extraTiles > 0 ? radius * 0.82 : 440 * 0.34;
    const warmRadius = 210 + extraTiles * TILE * 0.55;
    // 玩家身周的暖光，避免暗处完全失去地形参照
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const warm = ctx.createRadialGradient(px, py, 10, px, py, warmRadius);
    warm.addColorStop(0, 'rgba(242,196,110,0.075)');
    warm.addColorStop(0.55, 'rgba(242,196,110,0.028)');
    warm.addColorStop(1, 'rgba(242,196,110,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(px - warmRadius, py - warmRadius, warmRadius * 2, warmRadius * 2);
    ctx.restore();
    const g = ctx.createRadialGradient(px, py, clearRadius, px, py, radius);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.08)');
    g.addColorStop(1, rgba(theme.fog || '#05060a', 0.78));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
}

function drawBossBar(ctx, run, w, topInset) {
    const boss = run.boss;
    if (!boss || boss.dead || !boss.aggroed) return;
    if (Math.hypot(boss.x - run.player.x, boss.y - run.player.y) > 980) return;
    const bw = Math.min(460, w - 48);
    const x = (w - bw) / 2;
    const y = topInset + 62;
    ctx.save();
    ctx.fillStyle = 'rgba(8,8,12,0.82)';
    ctx.fillRect(x - 2, y - 2, bw + 4, 34);
    ctx.strokeStyle = 'rgba(201,162,39,0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 2, y - 2, bw + 4, 34);
    ctx.fillStyle = 'rgba(60,10,10,0.8)';
    ctx.fillRect(x + 4, y + 18, bw - 8, 10);
    const pct = clamp(boss.hp / boss.maxHp, 0, 1);
    const g = ctx.createLinearGradient(x, 0, x + bw, 0);
    g.addColorStop(0, '#8a1a1a');
    g.addColorStop(0.5, '#d03a2a');
    g.addColorStop(1, '#ffb04a');
    ctx.fillStyle = g;
    ctx.fillRect(x + 4, y + 18, (bw - 8) * pct, 10);
    ctx.font = 'bold 13px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e6c8';
    ctx.fillText(boss.name, w / 2, y + 13);
    ctx.restore();
}

function drawMinimap(ctx, run, topInset, width, height) {
    if (width < 760 || height < 540) return;
    const size = 118;
    const x = 12;
    const y = topInset + 12;
    const map = run.map;
    const scale = size / MAP_W;
    ctx.save();
    ctx.fillStyle = 'rgba(6,7,10,0.72)';
    ctx.fillRect(x - 3, y - 3, size + 6, size + 6);
    ctx.strokeStyle = 'rgba(201,162,39,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 3, y - 3, size + 6, size + 6);
    for (let ty = 0; ty < MAP_H; ty++) {
        for (let tx = 0; tx < MAP_W; tx++) {
            if (map.explored[ty * MAP_W + tx] !== 1) continue;
            ctx.fillStyle = map.tiles[ty * MAP_W + tx] === 1 ? 'rgba(150,150,165,0.42)' : 'rgba(60,60,72,0.3)';
            ctx.fillRect(x + tx * scale, y + ty * scale, Math.max(1, scale), Math.max(1, scale));
        }
    }
    const px = x + (run.player.x / TILE) * scale;
    const py = y + (run.player.y / TILE) * scale;
    ctx.fillStyle = '#8ad8ff';
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (run.exitActive) {
        ctx.fillStyle = '#46e08a';
        ctx.beginPath();
        ctx.arc(x + (map.exit.x / TILE) * scale, y + (map.exit.y / TILE) * scale, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
    if (run.boss && !run.boss.dead) {
        ctx.fillStyle = '#ff5a4b';
        ctx.beginPath();
        ctx.arc(x + (run.boss.x / TILE) * scale, y + (run.boss.y / TILE) * scale, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.font = '10px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(220,210,190,0.75)';
    ctx.fillText(`第 ${run.depth} 层`, x + 2, y + size + 13);
    ctx.restore();
}

function drawVignettes(ctx, w, h, world) {
    if (world.view.damageFlash > 0) {
        const a = world.view.damageFlash;
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7);
        g.addColorStop(0, 'rgba(120,0,0,0)');
        g.addColorStop(1, `rgba(150,0,0,${a * 0.55})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
    }
    if (world.view.levelUpFlash > 0) {
        const a = world.view.levelUpFlash;
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.max(w, h) * 0.7);
        g.addColorStop(0, 'rgba(242,212,92,0)');
        g.addColorStop(1, `rgba(242,212,92,${a * 0.28})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
    }
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.82);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
}

function drawPrompt(ctx, w, h, text, topInset) {
    ctx.save();
    ctx.font = '13px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'center';
    const width = Math.min(w - 40, ctx.measureText(text).width + 28);
    const x = (w - width) / 2;
    const y = topInset + 62;
    ctx.fillStyle = 'rgba(8,8,12,0.78)';
    ctx.fillRect(x, y, width, 28);
    ctx.strokeStyle = 'rgba(201,162,39,0.4)';
    ctx.strokeRect(x, y, width, 28);
    ctx.fillStyle = '#f2e6c8';
    ctx.fillText(text, w / 2, y + 19);
    ctx.restore();
}
