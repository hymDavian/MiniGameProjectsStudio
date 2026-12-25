/**
 * 暗黑回响 · Three.js 3D 渲染
 *
 * 参考王者荣耀的固定朝向倾斜俯视镜头：镜头始终从南侧上方看向北侧，
 * 不随角色朝向旋转，只平滑跟随角色；角色位于画面偏下位置。
 *
 * 玩法层仍然是 2D 世界坐标（像素）。这里统一按 1 格 = 1 个 3D 单位映射：
 *   three.x = world.x / TILE
 *   three.z = world.y / TILE
 */

import { TILE, MAP_W, MAP_H } from './dungeon.js';
import { CAMP_TILE, CAMP_W, CAMP_H, CAMP_THEME, createCampMap } from './camp.js';
import {
    floorTextureIndex, mergeWallRuns, groundBlendForTile, landscapePackForTheme, shoreBandForTile,
    decorKindForTile, CANOPY_PROP,
} from './dungeonLandscape.js';
import {
    OCCLUSION_PLAYER_HEIGHT, applyCrownOpacity, crownsOccludePlayer, hasTallDecorNear, isTallDecorKind,
    occlusionTargetOpacity, stepOcclusionOpacity,
} from './occlusionFade.js';
import { publicAsset } from '../ui/publicAsset.js';
import { getClass } from './data/classes.js';
import { portalColorFor } from './echoHandbook.js';
import { artImage, artUrl, itemArtKey, preloadArt, fxImage, fxFrames } from './artAssets.js';
import { loadHeroModel, createHeroModelInstance, loadWerewolfModel } from './heroModels.js';
import { attachWeaponToInstance, MONSTER_WEAPON } from './weaponAttach.js';
import { loadWolfModel, createWolfModelInstance } from './wolfModels.js';
import { loadBearModel, createBearModelInstance } from './bearModels.js';
import {
    MONSTER_MODEL_CONFIG, loadMonsterModel, createMonsterModelInstance, monsterModelKey,
    monsterModelScale,
} from './monsterModels.js';
import { ModelLabController } from './modelLab/labController.js';

// 与英雄/幽狼模型共用 index.html 先加载的同一份本地 Three.js 实例。
const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');

const U = 1 / TILE;
const WALL_H = 2.35;
const FLOOR_H = 0.4;

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function hash2(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function cssColor(value, fallback = '#ffffff') {
    try {
        return new THREE.Color(value || fallback);
    } catch (e) {
        return new THREE.Color(fallback);
    }
}

/** 每帧复用同一个零色，避免为每个怪物材质分配新 Color。 */
const ZERO_COLOR = new THREE.Color(0x000000);
/** 冰缓减速时叠加到模型 emissive 的冷蓝色（寒霜置蓝），低强度不破坏原配色。 */
const COLD_TINT_EMISSIVE = new THREE.Color(0x2f6fb8).multiplyScalar(0.16);

/** 触摸设备降低像素比与抗锯齿，优先保证帧时间和触控响应。 */
function prefersCoarsePointer() {
    try {
        return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(pointer: coarse)').matches;
    } catch (e) {
        return false;
    }
}

function makeGlowTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** 火焰贴图：白热内芯 + 橙红外焰，供 Sprite 着色后组成火焰环。 */
function makeFlameTexture() {
    const w = 64;
    const h = 96;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const drawTongue = (cx, baseY, width, height, alpha) => {
        ctx.beginPath();
        ctx.moveTo(cx, baseY);
        ctx.bezierCurveTo(cx - width * 0.56, baseY - height * 0.18, cx - width * 0.44, baseY - height * 0.58, cx + width * 0.06, baseY - height * 0.94);
        ctx.bezierCurveTo(cx + width * 0.5, baseY - height * 0.56, cx + width * 0.62, baseY - height * 0.2, cx, baseY);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, baseY, 0, baseY - height);
        g.addColorStop(0, `rgba(255,255,255,${alpha})`);
        g.addColorStop(0.34, `rgba(255,242,196,${alpha * 0.96})`);
        g.addColorStop(0.68, `rgba(255,166,64,${alpha * 0.6})`);
        g.addColorStop(1, 'rgba(255,58,0,0)');
        ctx.fillStyle = g;
        ctx.fill();
    };
    drawTongue(32, 92, 54, 90, 0.96);
    drawTongue(20, 92, 30, 58, 0.58);
    drawTongue(44, 92, 26, 50, 0.52);
    const core = ctx.createRadialGradient(32, 78, 2, 32, 78, 22);
    core.addColorStop(0, 'rgba(255,255,255,0.98)');
    core.addColorStop(0.55, 'rgba(255,226,150,0.5)');
    core.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(32, 78, 22, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** 旋涡贴图：多条螺旋光臂，用于回旋斩、霜环和熔火的旋转底盘。 */
function makeVortexTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    for (let arm = 0; arm < 5; arm++) {
        const start = (arm / 5) * Math.PI * 2;
        ctx.beginPath();
        for (let i = 0; i <= 34; i++) {
            const k = i / 34;
            const angle = start + k * Math.PI * 2.15;
            const r = 10 + k * 112;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(255,255,255,${0.66 * (1 - arm * 0.08)})`;
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.stroke();
    }
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createRadialGradient(cx, cy, size * 0.18, cx, cy, size * 0.5);
    fade.addColorStop(0, 'rgba(255,255,255,0.95)');
    fade.addColorStop(0.7, 'rgba(255,255,255,0.55)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** 圣光护罩贴图：六边能量网格 + 横向光环，贴到球体上形成可见壁垒。 */
function makeShieldTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const r = 17;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.lineWidth = 1.6;
    for (let row = -1; row < 12; row++) {
        for (let col = -1; col < 11; col++) {
            const cx = col * dx + (row % 2 ? dx * 0.5 : 0);
            const cy = row * dy * 0.5;
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
                const x = cx + Math.cos(a) * r;
                const y = cy + Math.sin(a) * r;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.strokeStyle = 'rgba(255,255,255,0.42)';
            ctx.stroke();
        }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
        const y = size * (0.16 + i * 0.17);
        const band = ctx.createLinearGradient(0, y - 7, 0, y + 7);
        band.addColorStop(0, 'rgba(255,255,255,0)');
        band.addColorStop(0.5, 'rgba(255,248,214,0.3)');
        band.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = band;
        ctx.fillRect(0, y - 7, size, 14);
    }
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, 0, size);
    fade.addColorStop(0, 'rgba(255,255,255,0.35)');
    fade.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    fade.addColorStop(1, 'rgba(255,255,255,0.5)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
}

function makeStoneTexture(kind, base, accent) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    if (kind === 'floor') {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, size - 2, size - 2);
        ctx.globalAlpha = 0.5;
        for (let i = 0; i < 26; i++) {
            const x = hash2(i, 3) * size;
            const y = hash2(i, 7) * size;
            ctx.fillStyle = hash2(i, 11) > 0.5 ? accent : '#000000';
            ctx.fillRect(x, y, 1 + hash2(i, 13) * 4, 1 + hash2(i, 17) * 4);
        }
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(20 + hash2(1, 2) * 40, 10);
        ctx.lineTo(34 + hash2(2, 4) * 40, 72);
        ctx.lineTo(28 + hash2(3, 6) * 50, 118);
        ctx.stroke();
    } else {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        for (let row = 0; row < 4; row++) {
            const y = row * 32;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(size, y);
            ctx.stroke();
            const offset = row % 2 ? 0 : 32;
            for (let col = 0; col < 3; col++) {
                const x = offset + col * 44;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x, y + 32);
                ctx.stroke();
            }
        }
        ctx.globalAlpha = 0.3;
        for (let i = 0; i < 18; i++) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(hash2(i, 21) * size, hash2(i, 23) * size, 2 + hash2(i, 25) * 7, 2 + hash2(i, 27) * 5);
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function makeFlowTexture(kind, base, accent) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 0.56;
    ctx.strokeStyle = accent;
    ctx.lineWidth = kind === 'lava' ? 5 : 3;
    for (let i = -size; i < size * 2; i += kind === 'lava' ? 24 : 18) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.bezierCurveTo(i + 28, 36, i - 18, 78, i + 24, size);
        ctx.stroke();
    }
    ctx.globalAlpha = 0.34;
    for (let i = 0; i < 30; i++) {
        ctx.fillStyle = accent;
        ctx.fillRect(hash2(i, 71) * size, hash2(i, 73) * size, 1 + hash2(i, 79) * 5, 1 + hash2(i, 83) * 3);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.4, 1.4);
    return tex;
}

function clamp01(value) {
    return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0, edge1, value) {
    const t = clamp01((value - edge0) / (edge1 - edge0 || 1));
    return t * t * (3 - 2 * t);
}

function parseRgb(hex, fallback) {
    const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!match) return parseRgb(fallback || '#ffffff', '#ffffff');
    const value = parseInt(match[1], 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixRgb(a, b, t) {
    const k = clamp01(t);
    return [
        Math.round(a[0] + (b[0] - a[0]) * k),
        Math.round(a[1] + (b[1] - a[1]) * k),
        Math.round(a[2] + (b[2] - a[2]) * k),
    ];
}

/**
 * 浅水岸线贴图（透明通道）。
 *
 * 只生成“单边”和“单角”两张基础形状：
 * - 岸边强度沿贴图顶部（北侧）最高，向深水一侧渐变消失；
 * - 横向波纹使用整数周期，相邻格拼接时不会出现接缝；
 * - 运行时通过旋转和镜像覆盖东/南/西、四个斜角及两种波纹样式，
 *   因此不需要为每个方向单独出图。
 */
function makeShoreEdgeTexture(glowColor, style = 0) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    const data = image.data;
    const glow = parseRgb(glowColor, '#83c7bb');
    const body = mixRgb([156, 226, 216], glow, 0.26);
    const foam = [238, 255, 250];
    const phase = style * 2.17 + 0.6;
    const twoPi = Math.PI * 2;
    for (let y = 0; y < size; y++) {
        const v = y / (size - 1);
        for (let x = 0; x < size; x++) {
            const u = x / (size - 1);
            // 岸线本身带轻微起伏；所有项都是整数周期，保证左右两侧无缝。
            const ragged = Math.sin(u * twoPi * 2 + phase) * 0.038
                + Math.sin(u * twoPi * 5 + phase * 2.3) * 0.02
                + Math.sin(u * twoPi * 9 + phase * 0.7) * 0.009;
            const t = v - ragged;
            let alpha = smoothstep(0.72, 0.06, t) * 0.62;
            const foamBand = Math.exp(-Math.pow((t - 0.1) / 0.045, 2));
            alpha += foamBand * 0.4;
            const ripple = 0.5 + 0.5 * Math.sin(u * twoPi * 7 + t * 20 + phase * 3.1);
            alpha += ripple * 0.12 * smoothstep(0.64, 0.16, t);
            alpha = clamp01(alpha) * 0.92;
            if (t > 0.78) alpha = 0;
            const foamWeight = clamp01(foamBand * 0.9 + ripple * 0.12 * smoothstep(0.62, 0.2, t));
            const rgb = mixRgb(body, foam, foamWeight);
            const offset = (y * size + x) * 4;
            data[offset] = rgb[0];
            data[offset + 1] = rgb[1];
            data[offset + 2] = rgb[2];
            data[offset + 3] = Math.round(alpha * 255);
        }
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
}

function makeShoreCornerTexture(glowColor, style = 0) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    const data = image.data;
    const glow = parseRgb(glowColor, '#83c7bb');
    const body = mixRgb([156, 226, 216], glow, 0.26);
    const foam = [238, 255, 250];
    const phase = style * 1.73 + 0.9;
    for (let y = 0; y < size; y++) {
        const v = y / (size - 1);
        for (let x = 0; x < size; x++) {
            const u = x / (size - 1);
            const angle = Math.atan2(v, u);
            const ragged = Math.sin(angle * 5 + phase) * 0.028 + Math.sin(angle * 8 + phase * 2.1) * 0.018;
            const radius = Math.sqrt(u * u + v * v) - ragged;
            let alpha = smoothstep(0.74, 0.2, radius) * 0.6;
            const foamBand = Math.exp(-Math.pow((radius - 0.26) / 0.055, 2));
            alpha += foamBand * 0.34;
            alpha = clamp01(alpha) * 0.92;
            if (radius > 0.82) alpha = 0;
            const rgb = mixRgb(body, foam, clamp01(foamBand * 0.85));
            const offset = (y * size + x) * 4;
            data[offset] = rgb[0];
            data[offset + 1] = rgb[1];
            data[offset + 2] = rgb[2];
            data[offset + 3] = Math.round(alpha * 255);
        }
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
}

function landAtTile(map, tx, ty) {
    if (!map || tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    return map.tiles[ty * MAP_W + tx] === 1;
}

function loadTextureIntoMaterial(material, path, fallback) {
    material.map = fallback;
    material.needsUpdate = true;
    if (!path) return;
    try {
        const loader = new THREE.TextureLoader();
        loader.load(publicAsset(path), (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.repeat.set(1, 1);
            material.map = texture;
            if (material.userData?.revealOnLoad) material.opacity = 1;
            material.needsUpdate = true;
        }, undefined, () => {
            // 保留确定性的程序化石纹回退，不阻塞首帧。
        });
    } catch {
        // 旧 WebView 的纹理加载失败时使用 fallback。
    }
}

function loadGrassAtlasIntoMaterial(material, path) {
    if (!path) return;
    try {
        const loader = new THREE.TextureLoader();
        loader.load(publicAsset(path), (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            // UV 已按图集格位裁好，贴图本身不重复；夹紧边缘避免跨格采样。
            texture.wrapS = THREE.ClampToEdgeWrapping;
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.repeat.set(1, 1);
            material.map = texture;
            if (material.userData?.revealOnLoad) material.opacity = 1;
            material.needsUpdate = true;
        }, undefined, () => {
            // 读取失败时保持草皮层透明，由主题底图兜底。
        });
    } catch {
        // 旧 WebView 纹理加载失败时保持透明兜底。
    }
}

function disposeGroup(group) {
    if (!group) return;
    if (group.parent) group.parent.remove(group);
    group.traverse((child) => {
        if (child.isMesh || child.isSprite || child.isPoints) {
            if (child.geometry && !child.geometry.userData?.shared) child.geometry.dispose();
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of mats) {
                if (!mat) continue;
                if (!mat.userData?.shared) {
                    if (mat.map && !mat.userData?.sharedMap && !mat.map.userData?.shared) mat.map.dispose();
                    mat.dispose();
                }
            }
        }
    });
}

function setSharedGeometry(geometry) {
    geometry.userData.shared = true;
    return geometry;
}

/* ------------------------------------------------------------------ */
/* 3D 渲染主体                                                         */
/* ------------------------------------------------------------------ */

export class ThreeWorldRenderer {
    constructor(canvas, overlay) {
        this.canvas = canvas;
        this.overlay = overlay;
        this.overlayCtx = overlay.getContext('2d');
        this.width = 0;
        this.height = 0;
        this.dpr = 1;
        // 手机/平板：关闭 MSAA 并把 DPR 限制在 1.5，显著降低持续 GPU 填充与发热。
        this.lowPower = prefersCoarsePointer();
        this.maxDpr = this.lowPower ? 1.5 : 2;
        this.colorCache = new Map();
        this.scratchSet = new Set();
        this.time = 0;
        this.viewNow = 0;
        this.menuTime = 0;
        this.runKey = '';
        this.currentRun = null;
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        this.contextLost = false;
        this.camReady = false;
        this.camAnchor = new THREE.Vector3();
        this.tmpVec = new THREE.Vector3();
        this.tmpVec2 = new THREE.Vector3();
        this.tmpQuat = new THREE.Quaternion();
        this.upVec = new THREE.Vector3(0, 1, 0);
        this.raycaster = new THREE.Raycaster();
        this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
        this.itemTextures = new Map();
        this.fxTexCache = new Map();
        this.artTexCache = new Map();
        this.canopyTexCache = new Map();
        this.canopyImgCache = new Map();
        this.glowTexture = makeGlowTexture();
        this.glowTexture.userData.shared = true;
        this.flameTexture = makeFlameTexture();
        this.flameTexture.userData.shared = true;
        this.vortexTexture = makeVortexTexture();
        this.vortexTexture.userData.shared = true;
        this.shieldTexture = makeShieldTexture();
        this.shieldTexture.userData.shared = true;
        this.monsters = new Map();
        this.allies = new Map();
        this.castPhantoms = new Map();
        this.projectiles = new Map();
        this.items = new Map();
        this.effects = new Map();
        this.telegraphs = new Map();
        this.shrines = new Map();
        this.eventObjects = new Map();
        this.questObjects = new Map();
        this.traps = new Map();
        this.flames = [];
        this.torchList = [];
        this.hero = null;
        this.heroParts = null;
        this.exitPortal = null;
        this.landscapePack = null;
        this.floorAccentMesh = null;
        this.floorAccentTiles = [];
        this.wallRuns = [];
        this.wallRunMesh = null;
        this.wallDetails = [];
        this.blockedMesh = null;
        this.blockedTiles = [];
        this.blockedMaterial = null;
        this.naturalLandscape = null;
        this.naturalDecor = [];
        this.envMotes = [];
        this.swayNodes = [];
        this.groundFog = [];
        this.occluderDecor = [];
        this.decorBatches = [];
        this.naturalLandTiles = [];
        this.naturalPathTiles = [];
        this.naturalShoreTiles = [];
        this.naturalWaterTiles = [];
        this.naturalShallowTiles = [];
        this.naturalShallowCornerTiles = [];

        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: !this.lowPower,
            alpha: false,
            powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(1);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.setClearColor(0x05060a, 1);

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x05060a);
        this.scene.fog = new THREE.Fog(0x07080d, 13, 32);
        this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 180);

        this.worldGroup = new THREE.Group();
        this.mapGroup = new THREE.Group();
        this.entityGroup = new THREE.Group();
        this.fxGroup = new THREE.Group();
        this.scene.add(this.worldGroup);
        this.worldGroup.add(this.mapGroup, this.entityGroup, this.fxGroup);

        this.hemi = new THREE.HemisphereLight(0xbfd0f5, 0x2a2230, 1.05);
        this.ambient = new THREE.AmbientLight(0x5a6488, 0.72);
        this.moon = new THREE.DirectionalLight(0xcdd8ff, 0.85);
        this.moon.position.set(-6, 16, 9);
        this.playerLight = new THREE.PointLight(0xffc078, 2.3, 14, 2);
        this.playerLight.position.set(0, 2.2, 0);
        this.torchLights = [
            new THREE.PointLight(0xffa050, 2.0, 10, 2),
            new THREE.PointLight(0xff7a3a, 1.6, 9, 2),
            new THREE.PointLight(0xff8a42, 1.2, 8, 2),
        ];
        this.scene.add(this.hemi, this.ambient, this.moon, this.playerLight, ...this.torchLights);

        this.shared = {
            glow: null,
            ring: setSharedGeometry(new THREE.RingGeometry(0.78, 1, 40)),
            disc: setSharedGeometry(new THREE.CircleGeometry(1, 40)),
            slash: setSharedGeometry(new THREE.RingGeometry(0.62, 1, 18, 1, -0.8, 1.6)),
            cone: setSharedGeometry(new THREE.CircleGeometry(1, 24, -(32 * Math.PI / 180), 2 * (32 * Math.PI / 180))),
            beam: setSharedGeometry(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true)),
            pillar: setSharedGeometry(new THREE.CylinderGeometry(1, 1, 1, 18, 1, true)),
            torus: setSharedGeometry(new THREE.TorusGeometry(1, 0.055, 8, 40)),
            sphere: setSharedGeometry(new THREE.SphereGeometry(1, 14, 10)),
            dome: setSharedGeometry(new THREE.SphereGeometry(1, 24, 16)),
            cap: setSharedGeometry(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
            shard: setSharedGeometry(new THREE.ConeGeometry(1, 1, 5)),
            arc: setSharedGeometry(new THREE.RingGeometry(0.56, 1, 24, 1, 0, 1.2)),
            box: setSharedGeometry(new THREE.BoxGeometry(1, 1, 1)),
            // 装饰合批用单位几何：半径/高度/偏移全部写进实例矩阵，避免逐网格分配 GPU 几何。
            cyl8: setSharedGeometry(new THREE.CylinderGeometry(1, 1, 1, 8)),
            cyl5: setSharedGeometry(new THREE.CylinderGeometry(1, 1, 1, 5)),
            cyl6: setSharedGeometry(new THREE.CylinderGeometry(1, 1, 1, 6)),
            ico: setSharedGeometry(new THREE.IcosahedronGeometry(1, 1)),
            dodeca: setSharedGeometry(new THREE.DodecahedronGeometry(1, 0)),
        };
        this.setupMenu();

        // S04 独立营地场景：与地牢/菜单完全分离，不共享 MAP_W/MAP_H 假设。
        this.campScene = null;
        this.campCamera = null;
        this.campGroup = null;
        this.campHero = null;
        this.campHeroParts = null;
        this.campHeroKey = '';
        this.campPropsKey = '';
        this.campAnchor = new THREE.Vector3();
        this.campReady = false;
        this.campTime = 0;
        this.campFlames = [];
        this.campGateRing = null;
        this.campForgeGlow = null;
        this.campEmbers = null;
        this.hasRenderedCamp = false;
        this.activeCamera = this.camera;
        this.campToken = 0;

        // 模型工坊（Lab）：独立场景的开发精修查看器，与地牢 / 营地隔离。
        this.lab = null;
        this.hasRenderedLab = false;

        this.onContextLost = (event) => {
            event.preventDefault();
            this.contextLost = true;
            this.lastRenderedRun = null;
            this.lastReadyRenderedRun = null;
            this.hasRenderedMenu = false;
            this.hasRenderedCamp = false;
            this.campReady = false;
        };
        this.onContextRestored = () => {
            this.contextLost = false;
            this.renderer.setSize(this.width, this.height, false);
        };
        canvas.addEventListener('webglcontextlost', this.onContextLost, false);
        canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
    }

    /* -------------------------------------------------------------- */
    /* 尺寸 / 坐标                                                     */
    /* -------------------------------------------------------------- */

    resize(width, height) {
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        this.width = Math.max(1, Math.floor(width));
        this.height = Math.max(1, Math.floor(height));
        this.dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr || 2);
        this.renderer.setPixelRatio(this.dpr);
        this.renderer.setSize(this.width, this.height, false);
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.overlay.width = Math.round(this.width * this.dpr);
        this.overlay.height = Math.round(this.height * this.dpr);
        this.overlay.style.width = '100%';
        this.overlay.style.height = '100%';
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        if (this.menuCamera) {
            this.menuCamera.aspect = this.width / this.height;
            this.menuCamera.updateProjectionMatrix();
        }
        if (this.campCamera) {
            this.campCamera.aspect = this.width / this.height;
            this.campCamera.updateProjectionMatrix();
        }
        if (this.lab?.camera) {
            this.lab.resize(this.width, this.height);
        }
    }

    /** 屏幕坐标 → 世界像素坐标（用于鼠标瞄准与触摸点击）。 */
    screenToWorld(clientX, clientY) {
        if (!this.canvas) return null;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
        const camera = this.activeCamera || this.camera;
        this.raycaster.setFromCamera({ x: nx, y: ny }, camera);
        const point = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.groundPlane, point)) {
            const scale = camera === this.campCamera ? CAMP_TILE : TILE;
            return { x: point.x * scale, y: point.z * scale };
        }
        return null;
    }

    project(x, y, height = 0) {
        const v = this.tmpVec.set(x * U, height, y * U).project(this.camera);
        return {
            x: (v.x * 0.5 + 0.5) * this.width,
            y: (-v.y * 0.5 + 0.5) * this.height,
            z: v.z,
            visible: v.z > -1 && v.z < 1,
        };
    }

    /** 按颜色字符串复用 Color；调用方只 copy/set，不直接修改返回值。 */
    colorFor(value, fallback = '#ffffff') {
        const key = value || fallback;
        let color = this.colorCache.get(key);
        if (!color) {
            color = cssColor(key, fallback);
            this.colorCache.set(key, color);
        }
        return color;
    }

    /** 单主循环内复用的 seen 集合，避免每帧为各同步函数分配新 Set。 */
    scratchSeen() {
        this.scratchSet.clear();
        return this.scratchSet;
    }

    /** 世界坐标是否落在当前相机可见范围（含边缘缓冲），用于跳过屏幕外模型动画与挂载。 */
    isWorldPointInView(x, y, height = 1.0, margin = 0.2) {
        if (!this.camera) return true;
        const v = this.tmpVec.set(x * U, height, y * U).project(this.camera);
        if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || v.z < -1 || v.z > 1) return false;
        return v.x >= -1 - margin && v.x <= 1 + margin && v.y >= -1 - margin && v.y <= 1 + margin;
    }

    campProject(x, y, height = 0) {
        if (!this.campCamera) return { x: 0, y: 0, z: -2, visible: false };
        const scale = 1 / CAMP_TILE;
        const v = this.tmpVec.set(x * scale, height, y * scale).project(this.campCamera);
        return {
            x: (v.x * 0.5 + 0.5) * this.width,
            y: (-v.y * 0.5 + 0.5) * this.height,
            z: v.z,
            visible: v.z > -1 && v.z < 1,
        };
    }

    /* -------------------------------------------------------------- */
    /* 主渲染                                                          */
    /* -------------------------------------------------------------- */

    render(world, deltaMs, view) {
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        this.hasRenderedCamp = false;
        if (this.contextLost || this.renderer.getContext().isContextLost()) return false;
        const dt = Math.min(deltaMs || 16, 60);
        this.time += dt;
        // 玩法时钟在 world.view.time（world.js 4197 同步系统时钟）；world 顶层无 time 字段。
        // 状态到期判定（冰缓/棘缚/禁滞）必须用它，否则 now 恒为 0，状态表现永不解除。
        this.viewNow = world?.view?.time ?? world?.time ?? 0;
        if (view) {
            if (view.width !== this.width || view.height !== this.height) {
                this.resize(view.width, view.height);
            }
            this.topInset = view.topInsetPx || 0;
        }
        if (this.canvas.width <= 0 || this.canvas.height <= 0 || this.width <= 0 || this.height <= 0) return false;
        this.ctxWidth = this.width;
        const area = world?.area || '';
        const run = world?.run || null;

        // S04：营地是独立场景，不偷用 world.run 的地牢地图/相机/放弃判定。
        if (area === 'camp') {
            // 挂起远征的地牢场景保持缓存；返回同一 run 时不重建地图/英雄。
            if (!run && this.currentRun) this.clearDungeonScene();
            this.currentRun = run || null;
            this.lastReadyRenderedRun = null;
            this.activeCamera = this.campCamera;
            this.syncCamp(world);
            this.updateCamp(world, dt);
            this.campCamera.updateMatrixWorld();
            this.renderer.render(this.campScene, this.campCamera);
            this.drawCampOverlay(world);
            if (this.contextLost || this.renderer.getContext().isContextLost()) return false;
            if (this.canvas.width <= 0 || this.canvas.height <= 0) return false;
            if (world?.area !== 'camp') return false;
            this.campReady = true;
            this.hasRenderedCamp = true;
            return true;
        }

        // 模型工坊：独立 Lab 场景，不挂 run / 不刷怪；动画时钟由控制器自管。
        if (area === 'lab') {
            if (!this.lab) this.lab = new ModelLabController(this.canvas);
            this.lab.ensureScene();
            this.lab.resize(this.width, this.height);
            this.lab.update(dt);
            this.activeCamera = this.lab.camera;
            this.renderer.render(this.lab.scene, this.lab.camera);
            if (this.contextLost || this.renderer.getContext().isContextLost()) return false;
            if (this.canvas.width <= 0 || this.canvas.height <= 0) return false;
            if (world?.area !== 'lab') return false;
            this.hasRenderedLab = true;
            // Lab 无独立首帧事实，复用菜单帧标记让启动等待器兑现。
            this.hasRenderedMenu = true;
            return true;
        }

        this.campReady = false;
        let parts = null;
        let modelSettled = false;
        if (run) {
            this.activeCamera = this.camera;
            this.syncRun(world);
            this.updateWorld(world, dt);
            this.updateCamera(world, dt);
            this.camera.updateMatrixWorld();
            parts = this.heroParts;
            modelSettled = parts?.modelSettled === true;
            this.renderer.render(this.scene, this.camera);
            this.drawOverlay(world);
        } else {
            this.currentRun = null;
            this.activeCamera = this.menuCamera;
            this.updateMenu(dt);
            this.menuCamera.updateMatrixWorld();
            this.renderer.render(this.menuScene, this.menuCamera);
            this.clearOverlay();
        }
        if (this.contextLost || this.renderer.getContext().isContextLost()) return false;
        if (this.canvas.width <= 0 || this.canvas.height <= 0) return false;
        if (run) {
            if (world.run !== run || this.currentRun !== run) return false;
            this.lastRenderedRun = run;
            // 只记录本帧实际画出的已挂载 GLB / 明确回退，不能把旧剪影帧与新 settled 状态拼接。
            if (modelSettled && this.heroParts === parts) this.lastReadyRenderedRun = run;
        } else {
            if (world?.run) return false;
            this.hasRenderedMenu = true;
        }
        return true;
    }

    syncRun(world) {
        const run = world.run;
        const key = `${run.startTime | 0}:${run.depth}:${run.seed}`;
        if (key === this.runKey && this.currentRun === run) return;
        this.runKey = key;
        this.currentRun = run;
        this.clearEntities();
        this.buildMap(run);
        this.buildHero(world);
        this.camReady = false;
        const theme = run.map.theme;
        this.scene.fog.color.copy(cssColor(theme.fog, '#05060a'));
        this.scene.fog.near = 18;
        this.scene.fog.far = 42;
        this.scene.background.copy(cssColor(theme.fog, '#05060a'));
    }

    /* -------------------------------------------------------------- */
    /* 地牢场景                                                        */
    /* -------------------------------------------------------------- */

    buildMap(run) {
        disposeGroup(this.mapGroup);
        this.mapGroup = new THREE.Group();
        this.worldGroup.add(this.mapGroup);
        this.flames = [];
        this.torchList = [];

        const map = run.map;
        const theme = map.theme;
        const landscapePack = map.landscapePack || landscapePackForTheme(theme);
        this.landscapePack = landscapePack;
        const floorA = cssColor(theme.floorA, '#24272e');
        const floorB = cssColor(theme.floorB, '#2e333c');
        const wallColor = cssColor(theme.wallTop, '#444a55');
        const wallSide = cssColor(theme.wallSide, '#1b1e25');

        const floors = [];
        const walls = [];
        for (let ty = 0; ty < MAP_H; ty++) {
            for (let tx = 0; tx < MAP_W; tx++) {
                const idx = ty * MAP_W + tx;
                if (map.tiles[idx] === 1) {
                    floors.push({ tx, ty, idx });
                } else {
                    const nearFloor = (tx > 0 && map.tiles[idx - 1] === 1)
                        || (tx < MAP_W - 1 && map.tiles[idx + 1] === 1)
                        || (ty > 0 && map.tiles[idx - MAP_W] === 1)
                        || (ty < MAP_H - 1 && map.tiles[idx + MAP_W] === 1);
                    if (nearFloor) walls.push({ tx, ty, idx });
                }
            }
        }
        this.floorTiles = floors;
        this.wallTiles = walls;

        // 纹理保持中性灰，实际色彩由 per-instance 主题色相乘，避免双重压暗。
        const floorTex = makeStoneTexture('floor', '#b8b8b8', '#6e6e78');
        const wallTex = makeStoneTexture('wall', '#a6a6b0', '#565660');
        const floorMat = new THREE.MeshLambertMaterial({
            map: floorTex,
            color: 0xffffff,
            emissive: floorB.clone().multiplyScalar(0.26),
        });
        const floorAccentMat = new THREE.MeshLambertMaterial({
            map: floorTex,
            color: 0xffffff,
            emissive: floorB.clone().multiplyScalar(0.32),
        });
        const wallMat = new THREE.MeshLambertMaterial({
            map: wallTex,
            color: 0xffffff,
            emissive: wallSide.clone().multiplyScalar(0.22),
        });
        const wallRunMat = wallMat.clone();
        loadTextureIntoMaterial(floorMat, landscapePack.groundTextures[0]?.path, floorTex);
        loadTextureIntoMaterial(floorAccentMat, landscapePack.groundTextures[1]?.path, floorTex);
        loadTextureIntoMaterial(wallMat, landscapePack.wallTextures?.[0]?.path, wallTex);
        loadTextureIntoMaterial(wallRunMat, landscapePack.wallTextures?.[1]?.path, wallTex);

        const floorGeo = new THREE.BoxGeometry(0.96, FLOOR_H, 0.96);
        const wallGeo = new THREE.BoxGeometry(0.98, WALL_H, 0.98);
        this.floorMesh = new THREE.InstancedMesh(floorGeo, floorMat, floors.length);
        this.floorAccentTiles = floors.filter(({ tx, ty }) => floorTextureIndex(map, tx, ty, landscapePack, hash2) === 1);
        this.floorAccentMesh = new THREE.InstancedMesh(floorGeo, floorAccentMat, this.floorAccentTiles.length);
        this.wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, walls.length);
        this.wallRuns = mergeWallRuns(walls, map);
        this.wallRunMesh = new THREE.InstancedMesh(wallGeo, wallRunMat, this.wallRuns.length);
        // 保留 wallMesh 作为兼容字段与回退，实际展示使用合并后的长墙段。
        this.wallMesh.visible = false;
        this.floorMesh.frustumCulled = false;
        this.floorAccentMesh.frustumCulled = false;
        this.wallMesh.frustumCulled = false;
        this.wallRunMesh.frustumCulled = false;
        this.floorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.floorAccentMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.wallMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.wallRunMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        this.floorColors = floors.map(({ tx, ty }) => {
            const n = hash2(tx, ty);
            return (n > 0.5 ? floorA : floorB).clone().multiplyScalar(1.28 + n * 0.22);
        });
        this.wallColors = walls.map(({ tx, ty }) => {
            const n = hash2(tx + 11, ty + 7);
            return wallColor.clone().lerp(wallSide, 0.24 + n * 0.26).multiplyScalar(1.18);
        });
        this.wallRunColors = this.wallRuns.map((segment) => {
            const n = hash2(segment.tx + 31, segment.ty + 19);
            return wallColor.clone().lerp(wallSide, 0.16 + n * 0.3).multiplyScalar(1.2);
        });

        this.blockedTiles = [];
        for (let ty = 0; ty < MAP_H; ty++) {
            for (let tx = 0; tx < MAP_W; tx++) {
                const idx = ty * MAP_W + tx;
                if (map.tiles[idx] !== 1) this.blockedTiles.push({ tx, ty, idx });
            }
        }
        const blockedTexture = makeFlowTexture(
            landscapePack.blockedRenderer.kind,
            landscapePack.blockedRenderer.baseColor,
            landscapePack.blockedRenderer.glowColor,
        );
        this.blockedMaterial = new THREE.MeshLambertMaterial({
            map: blockedTexture,
            color: 0xffffff,
            transparent: true,
            opacity: landscapePack.blockedRenderer.opacity,
            emissive: cssColor(landscapePack.blockedRenderer.glowColor).multiplyScalar(0.18),
            depthWrite: false,
        });
        const blockedGeo = new THREE.BoxGeometry(0.98, 0.05, 0.98);
        this.blockedMesh = new THREE.InstancedMesh(blockedGeo, this.blockedMaterial, this.blockedTiles.length);
        this.blockedMesh.frustumCulled = false;
        this.blockedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        // 长墙的模型清单落到可见几何：短段保留砖墙，长段增加墙柱，超长段增加拱顶压条。
        this.wallDetails = [];
        const detailMat = wallRunMat.clone();
        for (const segment of this.wallRuns) {
            if (segment.model === 'run') continue;
            const detail = new THREE.Group();
            const postGeometry = this.shared.box;
            const postCount = segment.model === 'arch' ? 2 : Math.max(2, Math.ceil(segment.length / 4));
            for (let i = 0; i < postCount; i++) {
                const post = new THREE.Mesh(postGeometry, detailMat.clone());
                const t = postCount === 1 ? 0.5 : i / (postCount - 1);
                if (segment.horizontal) {
                    post.position.set((t - 0.5) * Math.max(0, segment.length - 0.18), WALL_H * 0.52, 0);
                } else {
                    post.position.set(0, WALL_H * 0.52, (t - 0.5) * Math.max(0, segment.length - 0.18));
                }
                post.scale.set(segment.horizontal ? 0.14 : 0.18, WALL_H * 1.08, segment.horizontal ? 0.18 : 0.14);
                detail.add(post);
            }
            if (segment.model === 'arch') {
                const cap = new THREE.Mesh(postGeometry, detailMat.clone());
                cap.position.y = WALL_H * 1.04;
                cap.scale.set(segment.horizontal ? Math.max(0.8, segment.length - 0.18) : 0.18, 0.16,
                    segment.horizontal ? 0.18 : Math.max(0.8, segment.length - 0.18));
                detail.add(cap);
            }
            detail.position.set(
                segment.tx + 0.5 + (segment.horizontal ? (segment.length - 1) / 2 : 0),
                0,
                segment.ty + 0.5 + (!segment.horizontal ? (segment.length - 1) / 2 : 0),
            );
            detail.userData.cells = segment.cells;
            detail.visible = false;
            this.mapGroup.add(detail);
            this.wallDetails.push(detail);
        }

        this.mapGroup.add(this.blockedMesh, this.floorMesh, this.floorAccentMesh, this.wallMesh, this.wallRunMesh);
        this.lastVisToken = '';
        this.updateTiles(true);
        this.buildNaturalLandscape(run, landscapePack);

        // 火把 / 火焰：每个风景包拥有自己的模型清单，位置仍来自地图生成器。
        for (let i = 0; i < (map.torches || []).length; i++) {
            const t = map.torches[i];
            const torchModels = landscapePack.torchModels || [{ key: 'forest_firefly', model: 'firefly', metal: '#496c58', flame: '#b5e8d5' }];
            const spec = torchModels[i % torchModels.length];
            const g = new THREE.Group();
            const metalMat = new THREE.MeshLambertMaterial({ color: cssColor(spec.metal, '#3a2a1a') });
            const flameMat = new THREE.MeshBasicMaterial({
                color: cssColor(spec.flame || theme.torch, '#ffc06a'),
                transparent: true,
                opacity: 0.92,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            let flame;
            if (spec.model === 'brazier') {
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 0.12, 10), metalMat);
                bowl.position.y = 0.38;
                const foot = new THREE.Mesh(this.shared.box, metalMat);
                foot.scale.set(0.08, 0.42, 0.08);
                foot.position.y = 0.17;
                const rim = new THREE.Mesh(this.shared.torus, metalMat);
                rim.rotation.x = Math.PI / 2;
                rim.scale.setScalar(0.2);
                rim.position.y = 0.45;
                flame = new THREE.Mesh(this.shared.sphere, flameMat);
                flame.scale.set(0.18, 0.28, 0.18);
                flame.position.y = 0.61;
                g.add(foot, bowl, rim, flame);
            } else if (spec.model === 'lantern') {
                const stem = new THREE.Mesh(this.shared.box, metalMat);
                stem.scale.set(0.07, 0.5, 0.07);
                stem.position.y = 0.25;
                const cage = new THREE.Mesh(this.shared.torus, metalMat);
                cage.rotation.x = Math.PI / 2;
                cage.scale.setScalar(0.2);
                cage.position.y = 0.66;
                const core = new THREE.Mesh(this.shared.sphere, flameMat);
                core.scale.set(0.12, 0.18, 0.12);
                core.position.y = 0.66;
                flame = core;
                g.add(stem, cage, core);
            } else {
                const bracket = new THREE.Mesh(this.shared.box, metalMat);
                bracket.scale.set(0.18, 0.07, 0.07);
                bracket.position.set(0, 0.5, -0.08);
                const shaft = new THREE.Mesh(this.shared.box, metalMat);
                shaft.scale.set(0.07, 0.32, 0.07);
                shaft.position.y = 0.65;
                flame = new THREE.Mesh(this.shared.sphere, flameMat);
                flame.scale.set(0.14, 0.24, 0.14);
                flame.position.y = 0.98;
                g.add(bracket, shaft, flame);
            }
            g.position.set(t.x * U, 0, t.y * U);
            g.userData = { phase: t.phase || 0, flame, baseScale: 1, model: spec.key };
            this.mapGroup.add(g);
            this.flames.push(g);
            this.torchList.push({ x: t.x, y: t.y, phase: t.phase || 0, seen: false, model: spec.key });
        }

        // 出口传送门
        const portalMat = new THREE.MeshBasicMaterial({
            color: 0x46e08a,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        const portal = new THREE.Group();
        const ring = new THREE.Mesh(this.shared.torus, portalMat);
        ring.rotation.x = Math.PI / 2;
        ring.scale.setScalar(0.9);
        const discMat = portalMat.clone();
        const disc = new THREE.Mesh(this.shared.disc, discMat);
        disc.rotation.x = -Math.PI / 2;
        disc.scale.setScalar(0.8);
        portal.add(ring, disc);
        portal.position.set(map.exit.x * U, 0.08, map.exit.y * U);
        portal.visible = false;
        this.mapGroup.add(portal);
        // 回响手册的传送门颜色：纯展示，不改变出口规则。
        this.exitPortal = { group: portal, ring, mat: portalMat, discMat, colorKey: '#46e08a' };
    }

    buildNaturalLandscape(run, pack) {
        const map = run.map;
        const palette = pack.palette || {};
        const tint = pack.tint || {};
        const water = pack.blockedRenderer || {};
        const themeKey = pack.key || 'theme';
        const fallbackGrass = makeStoneTexture(`${themeKey}-grass`, palette.landAlt || '#5f7d4b', palette.land || '#3e5a39');
        const fallbackDirt = makeStoneTexture(`${themeKey}-dirt`, palette.dirt || '#8a6a45', palette.land || '#5d442e');
        const fallbackEdge = makeStoneTexture(`${themeKey}-edge`, palette.shore || '#a89d70', palette.dirt || '#5d6d49');
        const mat = (fallback, color, transparent = false, opacity = 1) => new THREE.MeshLambertMaterial({
            map: fallback, color, transparent, opacity, depthWrite: !transparent,
        });
        // 分层顺序：泥土/苔地底层 → 主题草皮四角连接层（abyss 关闭）→ 树木/装饰。
        // 地表与岸线色调由主题 tint 乘色区分，不再三套主题共用白色材质。
        const landMaterial = mat(fallbackDirt, cssColor(tint.land, '#ffffff'));
        const variationMaterial = mat(fallbackGrass, cssColor(tint.variation, '#ffffff'), true, 0.82);
        const pathMaterial = mat(fallbackDirt, cssColor(tint.path, '#ffffff'), true, 0.92);
        const shoreMaterial = mat(fallbackEdge, cssColor(tint.shore, '#ffffff'), true, 0.42);
        // 深水颜色直接取主题的 waterDeep，只做整体压暗，不再统一 lerp 向深蓝。
        const deepColor = cssColor(water.waterDeep || water.baseColor, '#1c4f58').multiplyScalar(0.62);
        const waterMaterial = new THREE.MeshBasicMaterial({
            color: deepColor,
            depthWrite: true,
            fog: true,
        });
        // 浅水只生成单边和单角两张透明纹理，靠旋转 + 镜像覆盖全部朝向；岸线泡沫色由主题指定。
        const shoreFoam = water.shoreFoam || water.glowColor;
        const shallowTint = cssColor(water.waterShallow || '#ffffff', '#ffffff');
        const shoreEdgeMaterial = new THREE.MeshBasicMaterial({
            map: makeShoreEdgeTexture(shoreFoam, 0),
            color: shallowTint,
            transparent: true,
            opacity: 1,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: true,
        });
        const shoreCornerMaterial = shoreEdgeMaterial.clone();
        shoreCornerMaterial.map = makeShoreCornerTexture(shoreFoam, 1);
        shoreCornerMaterial.needsUpdate = true;
        loadTextureIntoMaterial(landMaterial, pack.groundTextures[2]?.path, fallbackDirt);
        loadTextureIntoMaterial(variationMaterial, pack.groundTextures[1]?.path, fallbackGrass);
        loadTextureIntoMaterial(pathMaterial, pack.groundTextures[2]?.path, fallbackDirt);
        loadTextureIntoMaterial(shoreMaterial, pack.edgeTextures[0]?.path, fallbackEdge);

        const landTiles = [];
        const pathTiles = [];
        const shoreTiles = [];
        const waterTiles = [];
        const shallowEdgeTiles = [];
        const shallowCornerTiles = [];
        for (let ty = 0; ty < MAP_H; ty++) {
            for (let tx = 0; tx < MAP_W; tx++) {
                const idx = ty * MAP_W + tx;
                if (map.tiles[idx] === 1) {
                    const blend = groundBlendForTile(map, tx, ty, hash2);
                    const tile = { tx, ty, idx, blend };
                    landTiles.push(tile);
                    if (blend.dirt > 0.28) pathTiles.push(tile);
                    if (shoreBandForTile(map, tx, ty) > 0) shoreTiles.push(tile);
                } else {
                    const tile = { tx, ty, idx };
                    waterTiles.push(tile);
                    // 只有贴着陆地的水格才会有浅水；不再随机点缀，避免整格色块。
                    const north = landAtTile(map, tx, ty - 1);
                    const east = landAtTile(map, tx + 1, ty);
                    const south = landAtTile(map, tx, ty + 1);
                    const west = landAtTile(map, tx - 1, ty);
                    const northWest = landAtTile(map, tx - 1, ty - 1);
                    const northEast = landAtTile(map, tx + 1, ty - 1);
                    const southEast = landAtTile(map, tx + 1, ty + 1);
                    const southWest = landAtTile(map, tx - 1, ty + 1);
                    if (!north && !east && !south && !west
                        && !northWest && !northEast && !southEast && !southWest) continue;
                    // 同一张岸边贴图只改旋转就能覆盖四条边与四个角。
                    // 不能在相邻水格之间随机镜像，否则周期波纹会在格边界断开。
                    if (north) shallowEdgeTiles.push({ ...tile, rotY: 0 });
                    if (east) shallowEdgeTiles.push({ ...tile, rotY: -Math.PI / 2 });
                    if (south) shallowEdgeTiles.push({ ...tile, rotY: Math.PI });
                    if (west) shallowEdgeTiles.push({ ...tile, rotY: Math.PI / 2 });
                    if (northWest) shallowCornerTiles.push({ ...tile, rotY: 0 });
                    if (northEast) shallowCornerTiles.push({ ...tile, rotY: -Math.PI / 2 });
                    if (southEast) shallowCornerTiles.push({ ...tile, rotY: Math.PI });
                    if (southWest) shallowCornerTiles.push({ ...tile, rotY: Math.PI / 2 });
                }
            }
        }
        // 使用略微重叠的连续平面，不用带侧面的盒子；这样不会在地块边缘产生白色/红色棋盘线。
        const makeTerrainGeo = (size = 1.055) => {
            const geometry = new THREE.PlaneGeometry(size, size, 1, 1);
            geometry.rotateX(-Math.PI / 2);
            return geometry;
        };
        const landGeo = makeTerrainGeo(1.055);
        const overlayGeo = makeTerrainGeo(1.062);
        const waterGeo = makeTerrainGeo(1.07);
        // 浅水必须与格子严格对齐，才能让左右相邻的透明纹理连续拼接。
        const shoreGeo = makeTerrainGeo(1);
        const makeInstances = (geo, material, tiles, y) => {
            if (!tiles.length) return null;
            const mesh = new THREE.InstancedMesh(geo, material, tiles.length);
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.userData.tiles = tiles;
            mesh.userData.baseY = y;
            return mesh;
        };
        const group = new THREE.Group();
        group.name = 'natural-landscape';

        // 房间内部随机布置 1–3 片草地斑块；房间外的连通道路保持整段草地。
        // 斑块只影响视觉层，不修改 map.tiles 和任何碰撞判断。
        const grassPatchMask = new Uint8Array(MAP_W * MAP_H);
        const inRoom = (tx, ty) => map.rooms.some((room) =>
            tx >= room.x + 1 && tx < room.x + room.w - 1
            && ty >= room.y + 1 && ty < room.y + room.h - 1);
        for (let roomIndex = 0; roomIndex < map.rooms.length; roomIndex++) {
            const room = map.rooms[roomIndex];
            const patchCount = 1 + Math.floor(hash2(room.x + 43 + roomIndex * 7, room.y + 71) * 3);
            for (let patch = 0; patch < patchCount; patch++) {
                const seed = hash2(room.x * 13 + patch * 31 + 5, room.y * 17 + patch * 19 + 9);
                const seed2 = hash2(room.x * 23 + patch * 11 + 13, room.y * 29 + patch * 37 + 3);
                const cx = room.x + 1 + Math.floor(seed * Math.max(1, room.w - 2));
                const cy = room.y + 1 + Math.floor(seed2 * Math.max(1, room.h - 2));
                // 放大斑块覆盖率；同房间的多个斑块允许自然重叠，形成连续草地。
                const radiusX = 1.9 + hash2(room.x + patch * 47, room.y + 61) * 2.2;
                const radiusY = 1.7 + hash2(room.x + patch * 53, room.y + 67) * 1.9;
                const minX = Math.max(room.x + 2, Math.floor(cx - radiusX - 1));
                const maxX = Math.min(room.x + room.w - 3, Math.ceil(cx + radiusX + 1));
                const minY = Math.max(room.y + 2, Math.floor(cy - radiusY - 1));
                const maxY = Math.min(room.y + room.h - 3, Math.ceil(cy + radiusY + 1));
                if (minX > maxX || minY > maxY) continue;
                for (let ty = minY; ty <= maxY; ty++) {
                    for (let tx = minX; tx <= maxX; tx++) {
                        if (map.tiles[ty * MAP_W + tx] !== 1) continue;
                        const dx = (tx - cx) / radiusX;
                        const dy = (ty - cy) / radiusY;
                        if (dx * dx + dy * dy <= 1) grassPatchMask[ty * MAP_W + tx] = 1;
                    }
                }
            }
        }
        this.grassPatchMask = grassPatchMask;
        const isInnerRoomTile = (tx, ty) => map.rooms.some((room) =>
            tx >= room.x + 2 && tx < room.x + room.w - 2
            && ty >= room.y + 2 && ty < room.y + room.h - 2);
        const isGrassTile = (tx, ty) => {
            if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
            if (map.tiles[ty * MAP_W + tx] !== 1) return false;
            // 水岸、房间外缘和地图边界保留泥土陆地，不让绿色草皮贴到外轮廓。
            if (shoreBandForTile(map, tx, ty) > 0) return false;
            return isInnerRoomTile(tx, ty)
                ? grassPatchMask[ty * MAP_W + tx] === 1
                : !inRoom(tx, ty);
        };
        // 参考 WC3：先生成顶点草场，再按 BL/BR/TL/TR 四角索引选过渡块。
        // 顶点由周围四格的多数投票决定，边缘自然落到 grass_01–14，而不是整片 mask=15。
        let grassMeshes = [];
        if (pack.grass?.enabled !== false) {
        const grassVertex = new Uint8Array((MAP_W + 1) * (MAP_H + 1));
        for (let vy = 0; vy <= MAP_H; vy++) {
            for (let vx = 0; vx <= MAP_W; vx++) {
                let count = 0;
                if (isGrassTile(vx, vy)) count++;
                if (isGrassTile(vx - 1, vy)) count++;
                if (isGrassTile(vx, vy - 1)) count++;
                if (isGrassTile(vx - 1, vy - 1)) count++;
                grassVertex[vy * (MAP_W + 1) + vx] = count >= 2 ? 1 : 0;
            }
        }
        const grassCorner = (tx, ty) => grassVertex[ty * (MAP_W + 1) + tx] === 1;
        const grassTiles = Array.from({ length: 32 }, () => []);
        for (const tile of landTiles) {
            const { tx, ty } = tile;
            if (!isGrassTile(tx, ty)) continue;
            const mask = (grassCorner(tx, ty + 1) ? 1 : 0)
                | (grassCorner(tx + 1, ty + 1) ? 2 : 0)
                | (grassCorner(tx, ty) ? 4 : 0)
                | (grassCorner(tx + 1, ty) ? 8 : 0);
            // mask=0 是纯泥土底，不叠加 grass_00；否则会把整格重新染成绿色矩形。
            if (mask === 0) continue;
            const grassIndex = mask === 15
                ? 16 + Math.floor(hash2(tx * 13 + 7, ty * 17 + 11) * 16)
                : mask;
            grassTiles[grassIndex].push(tile);
        }
        const grassAtlasPath = pack.grassAtlasPath || pack.grass?.atlasPath || '';
        if (grassAtlasPath) {
            // 单张 8×4 主题 atlas：共享一个材质，逐格克隆几何把 UV 裁进对应格位（32 格 × 256px）。
            const GRASS_COLS = 8, GRASS_ROWS = 4;
            const atlasMaterial = new THREE.MeshLambertMaterial({
                color: cssColor(pack.grass?.tint || '#ffffff', '#ffffff'),
                transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
            });
            atlasMaterial.userData.revealOnLoad = true;
            loadGrassAtlasIntoMaterial(atlasMaterial, grassAtlasPath);
            grassMeshes = grassTiles.map((tiles, index) => {
                if (!tiles.length) return null;
                const cellGeo = overlayGeo.clone();
                const uv = cellGeo.attributes.uv;
                const col = index % GRASS_COLS;
                const row = Math.floor(index / GRASS_COLS);
                const u0 = col / GRASS_COLS;
                const v0 = 1 - (row + 1) / GRASS_ROWS;
                for (let i = 0; i < uv.count; i++) {
                    uv.setXY(i, u0 + uv.getX(i) / GRASS_COLS, v0 + uv.getY(i) / GRASS_ROWS);
                }
                uv.needsUpdate = true;
                const mesh = makeInstances(cellGeo, atlasMaterial, tiles, 0.016);
                if (mesh) mesh.userData.grassIndex = index;
                return mesh;
            });
        } else {
            grassMeshes = grassTiles.map((tiles, index) => {
                if (!tiles.length) return null;
                const material = new THREE.MeshLambertMaterial({
                    color: cssColor(pack.grass?.tint || '#ffffff', '#ffffff'),
                    transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
                });
                material.userData.revealOnLoad = true;
                loadTextureIntoMaterial(material, pack.grassTilePaths?.[index], makeStoneTexture(`theme-grass-${index}`, '#5f7d4b', '#3e5a39'));
                const mesh = makeInstances(overlayGeo, material, tiles, 0.016);
                if (mesh) mesh.userData.grassIndex = index;
                return mesh;
            });
        }
        }
        this.naturalLandscape = {
            group,
            landMesh: makeInstances(landGeo, landMaterial, landTiles, -0.04),
            variationMesh: null,
            pathMesh: null,
            shoreMesh: null,
            waterMesh: makeInstances(waterGeo, waterMaterial, waterTiles, -0.12),
            shallowEdgeMesh: makeInstances(shoreGeo, shoreEdgeMaterial, shallowEdgeTiles, -0.094),
            shallowCornerMesh: makeInstances(shoreGeo, shoreCornerMaterial, shallowCornerTiles, -0.093),
            grassMeshes,
        };
        for (const mesh of Object.values(this.naturalLandscape)) {
            if (mesh?.isInstancedMesh) group.add(mesh);
            if (Array.isArray(mesh)) mesh.filter(Boolean).forEach((item) => group.add(item));
        }
        this.naturalLandTiles = landTiles;
        this.naturalPathTiles = pathTiles;
        this.naturalShoreTiles = shoreTiles;
        this.naturalWaterTiles = waterTiles;
        this.naturalShallowTiles = shallowEdgeTiles;
        this.naturalShallowCornerTiles = shallowCornerTiles;

        // 隐去旧的方块墙体/逐格阻挡面，保留它们作为兼容回退但不让其参与画面。
        [this.floorMesh, this.floorAccentMesh, this.wallMesh, this.wallRunMesh, this.blockedMesh]
            .forEach((mesh) => { if (mesh) mesh.visible = false; });
        (this.wallDetails || []).forEach((detail) => { detail.visible = false; });
        (this.flames || []).forEach((flame) => { flame.visible = false; });
        this.naturalDecor = [];
        this.envMotes = [];
        this.swayNodes = [];
        this.groundFog = [];
        this.occluderDecor = [];
        this.decorBatches = [];
        const leafColor = cssColor(palette.leaf, '#477247');
        const leafAltColor = cssColor(palette.leafAlt, '#6f9a4e');
        const barkColor = cssColor(palette.bark, '#765334');
        const rockColor = cssColor(palette.rock, '#68736c');
        const glowColor = cssColor(palette.glow || water.glowColor, '#b5e8d5');
        const particleColor = cssColor(palette.particle || palette.glow, '#d9ffb0');
        const leafTint = cssColor(tint.leaf, '#ffffff');
        const barkMaterial = new THREE.MeshLambertMaterial({ color: barkColor.clone().multiply(cssColor(tint.bark, '#ffffff')) });
        const leafEmissive = Number.isFinite(Number(palette.leafEmissive)) ? Math.max(0, Number(palette.leafEmissive)) : 0.16;
        const leafMaterial = new THREE.MeshLambertMaterial({ color: leafColor.clone().multiply(leafTint), emissive: leafColor.clone().multiplyScalar(leafEmissive) });
        const leafAltMaterial = new THREE.MeshLambertMaterial({ color: leafAltColor.clone().multiply(leafTint), emissive: leafAltColor.clone().multiplyScalar(leafEmissive) });
        const rockMaterial = new THREE.MeshLambertMaterial({ color: rockColor.clone().multiply(cssColor(tint.rock, '#ffffff')) });
        loadTextureIntoMaterial(barkMaterial, pack.propTextures?.[0]?.path, makeStoneTexture(`${themeKey}-bark`, palette.bark || '#765334', palette.dirt || '#3d2a1d'));
        loadTextureIntoMaterial(leafMaterial, pack.propTextures?.[1]?.path, makeStoneTexture(`${themeKey}-leaf`, palette.leaf || '#477247', palette.leafAlt || '#2c4c2d'));
        loadTextureIntoMaterial(leafAltMaterial, pack.propTextures?.[1]?.path, makeStoneTexture(`${themeKey}-leaf-alt`, palette.leafAlt || '#6f9a4e', palette.leaf || '#2c4c2d'));
        const makeTrunk = (h, rTop, rBot) => {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 8), barkMaterial.clone());
            return trunk;
        };
        const makeCrown = (radius, material) => new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), (material || leafMaterial).clone());
        const makeGlowSprite = (color, scale, opacity) => {
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                map: this.glowTexture, color, transparent: true, opacity,
                blending: THREE.AdditiveBlending, depthWrite: false,
            }));
            glow.scale.setScalar(scale);
            return glow;
        };

        // 树冠 billboard 变体分组与画幅。素材已裁到 alpha bbox（主体贴画布边），
        // ratio=宽/高；type: tree=整树含干；crown=冠团叠在几何干上；fern=贴地丛。
        const CANOPY_LAYOUT = {
            canopy_1: { ratio: 0.719, type: 'tree' },
            canopy_2: { ratio: 1.101, type: 'crown' },
            canopy_3: { ratio: 0.922, type: 'tree' },
            canopy_4: { ratio: 0.842, type: 'tree' },
            canopy_5: { ratio: 0.845, type: 'crown' },
            canopy_6: { ratio: 1.086, type: 'fern' },
        };
        const TREE_CANOPY = ['canopy_1', 'canopy_3'];
        const CROWN_CANOPY = ['canopy_2', 'canopy_5'];
        const FERN_CANOPY = ['canopy_6'];
        // 树型 billboard 素材是写实插画风（带中心发光与洋红杂边），与低多边形几何场景违和，
        // 暂回退几何树；蕨丛风格融入场景予以保留。待补块面俯视风树素材后再开启。
        const TREE_BILLBOARD_ENABLED = false;
        const pickCanopyKey = (keys, tx, ty, salt) => {
            const n = hash2(tx * 13 + salt, ty * 17 + salt * 31);
            return keys[Math.floor(n * keys.length) % keys.length];
        };
        const makeCanopySprite = (key, height, tintColor) => {
            const ratio = CANOPY_LAYOUT[key]?.ratio || 1;
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: null, color: tintColor, transparent: true, depthWrite: false,
            }));
            sprite.scale.set(ratio * height, height, 1);
            sprite.userData.canopyKey = key;
            return sprite;
        };
        // 环境光点登记：记录基础位置/透明度/相位，供 updateEnvMotes 做漂浮 + 呼吸明暗。
        const registerMote = (sprite, tx, ty, salt, ampY, drift) => {
            sprite.userData.basePos = sprite.position.clone();
            sprite.userData.baseOpacity = sprite.material.opacity;
            sprite.userData.phase = hash2(tx * 7 + salt, ty * 13 + salt) * Math.PI * 2;
            sprite.userData.freq = 0.0011 + hash2(tx * 17 + salt, ty * 5 + salt) * 0.0011;
            sprite.userData.ampY = ampY;
            sprite.userData.drift = drift;
            this.envMotes.push(sprite);
        };
        // 植被风摆登记：记录基准旋转与相位，供 updateSway 做小幅冠层/蕨丛摆动（树干不摆）。
        const registerSway = (node, tx, ty, salt, amp) => {
            node.userData.baseRot = node.rotation.clone();
            node.userData.phase = hash2(tx * 11 + salt, ty * 19 + salt) * Math.PI * 2;
            node.userData.freq = 0.0008 + hash2(tx * 23 + salt, ty * 7 + salt) * 0.0008;
            node.userData.amp = amp;
            this.swayNodes.push(node);
        };
        // 月影林泽的水岸月莲：窄裂缝圆叶（24 段）+ 浅色叶心 + 微光花苞，每片叶随机朝向。
        // 旧版是 12 边形大缺口单色圆片且全图同向，成排出现时像重复的“人头侧影/张开的嘴”。
        const lilyPadMat = new THREE.MeshLambertMaterial({
            color: leafColor.clone().lerp(glowColor, 0.12),
            emissive: leafColor.clone().lerp(glowColor, 0.2).multiplyScalar(0.22),
            side: THREE.DoubleSide,
        });
        const lilyHeartMat = new THREE.MeshLambertMaterial({
            color: leafColor.clone().lerp(glowColor, 0.42),
            emissive: glowColor.clone().multiplyScalar(0.14),
            side: THREE.DoubleSide,
        });
        const lilyBudMat = new THREE.MeshBasicMaterial({ color: glowColor.clone().lerp(cssColor('#ffffff'), 0.5) });
        const lilyVeinMat = new THREE.MeshBasicMaterial({ color: leafColor.clone().multiplyScalar(0.68), side: THREE.DoubleSide });
        const lilyPadGeo = new THREE.CircleGeometry(0.25, 24, 0.1, Math.PI * 2 - 0.2);
        const lilyHeartGeo = new THREE.CircleGeometry(0.155, 20, 0.16, Math.PI * 2 - 0.32);
        const lilyVeinGeo = new THREE.PlaneGeometry(0.01, 0.085);
        // 蘑菇材质整张地图共享（同主题同色），不再逐朵新建。
        const shroomStemMat = new THREE.MeshLambertMaterial({ color: cssColor(palette.foam || '#d8e0ff') });
        const shroomCapMat = new THREE.MeshLambertMaterial({ color: glowColor.clone(), emissive: glowColor.clone().multiplyScalar(0.55) });

        // 静态可合批装饰：按「部件 + 几何 + 材质」分组收集实例，循环结束后一次性建 InstancedMesh。
        // 每个实例记录地块索引、局部偏移/旋转/缩放，基矩阵用于迷雾可见性恢复。
        const batches = new Map();
        const batchDummy = this.batchDummy || (this.batchDummy = new THREE.Object3D());
        const pushBatch = (key, geo, material, tile, tx, ty, pos, rot, scale) => {
            let b = batches.get(key);
            if (!b) { b = { geo, material, parts: [] }; batches.set(key, b); }
            b.parts.push({ tile, tx, ty, pos, rot, scale });
        };

        // 高大树冠 2 格内不重复生成，避免多棵枫树/乔木连成遮挡墙。
        const tallPlaced = new Set();
        for (const tile of landTiles) {
            const onShore = shoreBandForTile(map, tile.tx, tile.ty) > 0;
            const kind = decorKindForTile(map, tile.tx, tile.ty, hash2, pack);
            if (!kind) continue;
            if (!onShore && tile.blend.dirt > 0.58) continue;
            if (isTallDecorKind(kind)) {
                if (hasTallDecorNear(tallPlaced, tile.tx, tile.ty)) continue;
                tallPlaced.add(`${tile.tx},${tile.ty}`);
            }
            const tx = tile.tx;
            const ty = tile.ty;
            const scale = 0.88 + hash2(tx + 83, ty + 97) * 0.5;
            const s = scale;
            let crownMeshes = null;
            if (kind === 'tree') {
                // 以成熟树为主体；树冠抬高并略收窄，减少固定镜头下的遮挡面积。
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const useBillboard = !this.lowPower && TREE_BILLBOARD_ENABLED && hash2(tx + 5, ty + 9) < 0.55;
                if (useBillboard) {
                    // 整树 billboard：图已含树干；几何树作为贴图未就绪时的兜底。
                    const key = pickCanopyKey(TREE_CANOPY, tx, ty, 1);
                    const H = 2.3 * s;
                    const sprite = makeCanopySprite(key, H, leafTint);
                    sprite.position.y = H / 2;
                    registerSway(sprite, tx, ty, 1, 0.02);
                    const fallback = new THREE.Group();
                    const fTrunk = makeTrunk(1.7, 0.13, 0.21);
                    fTrunk.position.y = 0.85;
                    const fCrown = makeCrown(0.58, leafMaterial);
                    fCrown.position.set(0, 2.0, 0);
                    const fCrown2 = makeCrown(0.58, leafMaterial);
                    fCrown2.position.set(0.31, 1.7, 0.09);
                    fCrown2.scale.setScalar(0.74);
                    fallback.add(fTrunk, fCrown, fCrown2);
                    sprite.userData.fallback = fallback;
                    item.add(fallback, sprite);
                    item.scale.setScalar(s);
                    group.add(item);
                    this.naturalDecor.push(item);
                    const crowns = [{ x: tx + 0.5, y: 1.6 * s, z: ty + 0.5, r: 0.62 * s }];
                    item.userData.occluder = { crowns, crownMeshes: [sprite], opacity: 1, hidden: false };
                    item.userData.canopySprites = [sprite];
                    this.occluderDecor.push(item);
                } else {
                    const trunk = makeTrunk(1.7, 0.13, 0.21);
                    trunk.position.y = 0.85;
                    const crown = makeCrown(0.58, leafMaterial);
                    crown.position.set(0, 2.0, 0);
                    const crown2 = makeCrown(0.58, leafMaterial);
                    crown2.position.set(0.31, 1.7, 0.09);
                    crown2.scale.setScalar(0.74);
                    crownMeshes = [crown, crown2];
                    registerSway(crown, tx, ty, 1, 0.035);
                    registerSway(crown2, tx, ty, 2, 0.045);
                    item.add(trunk, crown, crown2);
                    item.scale.setScalar(s);
                    group.add(item);
                    this.naturalDecor.push(item);
                    const crowns = crownMeshes.map((crown) => {
                        const radius = Number(crown.geometry?.parameters?.radius) || 0.5;
                        const cs = crown.scale;
                        return {
                            x: tx + 0.5 + crown.position.x * s,
                            y: crown.position.y * s,
                            z: ty + 0.5 + crown.position.z * s,
                            r: radius * Math.max(cs.x, cs.y, cs.z) * s,
                        };
                    });
                    item.userData.occluder = { crowns, crownMeshes, opacity: 1, hidden: false };
                    this.occluderDecor.push(item);
                }
            } else if (kind === 'maple') {
                // 枫树冠抬高到 2.08 并整体收窄约 12%，避免大树冠压到主角头顶形成遮挡墙。
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const useBillboard = !this.lowPower && TREE_BILLBOARD_ENABLED && hash2(tx + 11, ty + 3) < 0.5;
                if (useBillboard) {
                    // 冠团 billboard：保留几何树干，冠球替换为贴图 Sprite。
                    const key = pickCanopyKey(CROWN_CANOPY, tx, ty, 2);
                    const trunk = makeTrunk(1.72, 0.11, 0.2);
                    trunk.position.y = 0.86;
                    const H = 1.35 * s;
                    const sprite = makeCanopySprite(key, H, leafTint);
                    sprite.position.set(0, 1.95 * s, 0);
                    registerSway(sprite, tx, ty, 3, 0.02);
                    const fallback = new THREE.Group();
                    const fCrown = makeCrown(0.72, leafAltMaterial);
                    fCrown.position.set(0, 2.08, 0);
                    fCrown.scale.set(1.02, 0.74, 0.94);
                    fallback.add(fCrown);
                    sprite.userData.fallback = fallback;
                    item.add(trunk, fallback, sprite);
                    item.scale.setScalar(s);
                    group.add(item);
                    this.naturalDecor.push(item);
                    const crowns = [{ x: tx + 0.5, y: 1.95 * s, z: ty + 0.5, r: 0.7 * s }];
                    item.userData.occluder = { crowns, crownMeshes: [sprite], opacity: 1, hidden: false };
                    item.userData.canopySprites = [sprite];
                    this.occluderDecor.push(item);
                } else {
                    const trunk = makeTrunk(1.72, 0.11, 0.2);
                    trunk.position.y = 0.86;
                    const crown = makeCrown(0.72, leafAltMaterial);
                    crown.position.set(0, 2.08, 0);
                    crown.scale.set(1.02, 0.74, 0.94);
                    const crown2 = makeCrown(0.44, leafMaterial);
                    crown2.position.set(-0.32, 1.76, 0.1);
                    const crown3 = makeCrown(0.37, leafAltMaterial);
                    crown3.position.set(0.3, 1.9, -0.16);
                    crownMeshes = [crown, crown2, crown3];
                    registerSway(crown, tx, ty, 3, 0.03);
                    registerSway(crown2, tx, ty, 4, 0.04);
                    registerSway(crown3, tx, ty, 5, 0.04);
                    item.add(trunk, crown, crown2, crown3);
                    item.scale.setScalar(s);
                    group.add(item);
                    this.naturalDecor.push(item);
                    const crowns = crownMeshes.map((crown) => {
                        const radius = Number(crown.geometry?.parameters?.radius) || 0.5;
                        const cs = crown.scale;
                        return {
                            x: tx + 0.5 + crown.position.x * s,
                            y: crown.position.y * s,
                            z: ty + 0.5 + crown.position.z * s,
                            r: radius * Math.max(cs.x, cs.y, cs.z) * s,
                        };
                    });
                    item.userData.occluder = { crowns, crownMeshes, opacity: 1, hidden: false };
                    this.occluderDecor.push(item);
                }
            } else if (kind === 'dead_tree') {
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const useBillboard = !this.lowPower && TREE_BILLBOARD_ENABLED && hash2(tx + 17, ty + 23) < 0.5;
                if (useBillboard) {
                    const H = 2.1 * s;
                    const sprite = makeCanopySprite('canopy_4', H, leafTint);
                    sprite.position.y = H / 2;
                    const fallback = new THREE.Group();
                    const fTrunk = makeTrunk(1.9, 0.08, 0.2);
                    fTrunk.position.y = 0.95;
                    const fBranch = makeTrunk(0.95, 0.05, 0.11);
                    fBranch.position.set(0.28, 1.55, 0);
                    fBranch.rotation.z = -0.85;
                    const fBranch2 = makeTrunk(0.8, 0.04, 0.09);
                    fBranch2.position.set(-0.24, 1.4, 0.06);
                    fBranch2.rotation.z = 0.78;
                    fBranch2.rotation.x = 0.3;
                    fallback.add(fTrunk, fBranch, fBranch2);
                    sprite.userData.fallback = fallback;
                    item.add(fallback, sprite);
                    item.userData.canopySprites = [sprite];
                } else {
                    const trunk = makeTrunk(1.9, 0.08, 0.2);
                    trunk.position.y = 0.95;
                    const branch = makeTrunk(0.95, 0.05, 0.11);
                    branch.position.set(0.28, 1.55, 0);
                    branch.rotation.z = -0.85;
                    const branch2 = makeTrunk(0.8, 0.04, 0.09);
                    branch2.position.set(-0.24, 1.4, 0.06);
                    branch2.rotation.z = 0.78;
                    branch2.rotation.x = 0.3;
                    item.add(trunk, branch, branch2);
                }
                item.scale.setScalar(s);
                group.add(item);
                this.naturalDecor.push(item);
            } else if (kind === 'bush') {
                const useFern = !this.lowPower && hash2(tx + 29, ty + 31) < 0.35;
                if (useFern) {
                    const item = new THREE.Group();
                    item.position.set(tx + 0.5, 0, ty + 0.5);
                    item.userData.tile = tile.idx;
                    const H = 0.7 * s;
                    const sprite = makeCanopySprite('canopy_6', H, leafTint);
                    sprite.position.y = H / 2;
                    registerSway(sprite, tx, ty, 6, 0.05);
                    item.add(sprite);
                    item.userData.canopySprites = [sprite];
                    item.scale.setScalar(s);
                    group.add(item);
                    this.naturalDecor.push(item);
                } else {
                    pushBatch('bushA', this.shared.ico, leafMaterial, tile.idx, tx, ty, [0, 0.32, 0], [0, 0, 0], [0.35 * s, 0.35 * s, 0.35 * s]);
                    pushBatch('bushB', this.shared.ico, leafAltMaterial, tile.idx, tx, ty, [0.25, 0.24, 0.06], [0, 0, 0], [0.35 * 0.72 * s, 0.35 * 0.72 * s, 0.35 * 0.72 * s]);
                }
            } else if (kind === 'rock') {
                pushBatch('rock', this.shared.dodeca, rockMaterial, tile.idx, tx, ty, [0, 0.22, 0], [0, 0, 0],
                    [0.27 * 1.25 * s, 0.27 * 0.72 * s, 0.27 * 0.9 * s]);
            } else if (kind === 'log') {
                const rotY = hash2(tx + 7, ty + 13) * Math.PI;
                pushBatch('log', this.shared.cyl8, barkMaterial, tile.idx, tx, ty, [0, 0.15, 0], [0, rotY, Math.PI / 2], [0.15 * s, 1.0 * s, 0.15 * s]);
            } else if (kind === 'reed') {
                for (let i = 0; i < 4; i++) {
                    const h = 0.55 + hash2(tx + i * 13, ty + i * 7) * 0.35;
                    pushBatch('reed', this.shared.cyl5, leafAltMaterial, tile.idx, tx, ty,
                        [-0.18 + i * 0.12, h / 2, (i % 2) * 0.1 - 0.05],
                        [0, 0, (i - 1.5) * 0.08],
                        [0.025 * s, h * s, 0.025 * s]);
                }
            } else if (kind === 'mushroom') {
                pushBatch('shroomStem', this.shared.cyl6, shroomStemMat, tile.idx, tx, ty, [0, 0.1, 0], [0, 0, 0], [0.05 * s, 0.2 * s, 0.05 * s]);
                pushBatch('shroomCap', this.shared.cap, shroomCapMat, tile.idx, tx, ty, [0, 0.2, 0], [0, 0, 0], [0.14 * s, 0.14 * 0.72 * s, 0.14 * s]);
                pushBatch('shroomCap2', this.shared.cap, shroomCapMat, tile.idx, tx, ty, [0.17, 0.14, 0.08], [0, 0, 0], [0.14 * 0.62 * s, 0.14 * 0.62 * s, 0.14 * 0.62 * s]);
            } else if (kind === 'lily') {
                const spin = hash2(tx * 3 + 11, ty * 5 + 23) * Math.PI * 2;
                const lilyScale = 0.88 + hash2(tx + 41, ty + 17) * 0.26;
                const cx = -0.04;
                const cz = 0.04;
                pushBatch('lilyPad', lilyPadGeo, lilyPadMat, tile.idx, tx, ty, [cx, 0.035, cz], [-Math.PI / 2, 0, spin], [lilyScale, lilyScale, lilyScale]);
                pushBatch('lilyHeart', lilyHeartGeo, lilyHeartMat, tile.idx, tx, ty, [cx, 0.042, cz], [-Math.PI / 2, 0, spin], [lilyScale, lilyScale, lilyScale]);
                for (let k = 0; k < 6; k++) {
                    const phi = spin + k * (Math.PI / 3);
                    pushBatch('lilyVein', lilyVeinGeo, lilyVeinMat, tile.idx, tx, ty,
                        [cx + Math.cos(phi) * 0.195, 0.039, cz + Math.sin(phi) * 0.195],
                        [-Math.PI / 2, 0, -phi - Math.PI / 2],
                        [lilyScale, lilyScale, lilyScale]);
                }
                pushBatch('lilyBud', this.shared.sphere, lilyBudMat, tile.idx, tx, ty, [cx, 0.07, cz], [0, 0, 0], [0.07 * lilyScale, 0.05 * lilyScale, 0.07 * lilyScale]);
                const angle2 = spin + 1.7;
                pushBatch('lilyPad2', lilyPadGeo, lilyPadMat, tile.idx, tx, ty,
                    [Math.cos(angle2) * 0.33 + cx, 0.033, Math.sin(angle2) * 0.33 + cz],
                    [-Math.PI / 2, 0, spin + 2.1],
                    [0.58 * lilyScale, 0.58 * lilyScale, 0.58 * lilyScale]);
                // 花苞微光为精灵（Sprite 无法实例化），保留独立节点挂在本地块。
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const budGlow = makeGlowSprite(glowColor, 0.3, 0.34);
                budGlow.position.set(cx, 0.085, cz);
                item.add(budGlow);
                item.scale.setScalar(lilyScale);
                group.add(item);
                this.naturalDecor.push(item);
            } else if (kind === 'ember_mote') {
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const moteColor = cssColor(palette.particle || '#d9a06a', '#d9a06a');
                const mote2Color = moteColor.clone().lerp(cssColor(palette.glow || '#bfae86', '#bfae86'), 0.45);
                const mote = makeGlowSprite(moteColor, 0.16, 0.55);
                mote.position.set(0.16, 0.45, 0.1);
                const mote2 = makeGlowSprite(mote2Color, 0.1, 0.42);
                mote2.position.set(-0.2, 0.62, -0.12);
                registerMote(mote, tx, ty, 1, 0.06, 0.04);
                registerMote(mote2, tx, ty, 2, 0.08, 0.05);
                item.add(mote, mote2);
                item.scale.setScalar(s);
                group.add(item);
                this.naturalDecor.push(item);
            } else if (kind === 'wisp') {
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const wisp = makeGlowSprite(particleColor, 0.28, 0.72);
                wisp.position.set(0.1, 0.75, 0);
                const core = makeGlowSprite(cssColor('#ffffff'), 0.11, 0.85);
                core.position.set(0.1, 0.75, 0);
                registerMote(wisp, tx, ty, 3, 0.12, 0.06);
                registerMote(core, tx, ty, 3, 0.12, 0.06);
                item.add(wisp, core);
                item.scale.setScalar(s);
                group.add(item);
                this.naturalDecor.push(item);
            } else if (kind === 'firefly') {
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const glow = makeGlowSprite(particleColor, 0.18, 0.65);
                glow.position.set(0.16, 0.45, 0.1);
                registerMote(glow, tx, ty, 5, 0.08, 0.05);
                item.add(glow);
                item.scale.setScalar(s);
                group.add(item);
                this.naturalDecor.push(item);
            } else {
                // 未知模型：保留一个柔和光点，避免出现空装饰。
                const item = new THREE.Group();
                item.position.set(tx + 0.5, 0, ty + 0.5);
                item.userData.tile = tile.idx;
                const glow = makeGlowSprite(glowColor, 0.18, 0.6);
                glow.position.set(0.16, 0.45, 0.1);
                item.add(glow);
                item.scale.setScalar(s);
                group.add(item);
                this.naturalDecor.push(item);
            }
        }
        // 合批实例：每种部件一张 InstancedMesh，整图一次性上传矩阵。
        this.decorBatches = [];
        for (const b of batches.values()) {
            if (!b.parts.length) continue;
            const mesh = new THREE.InstancedMesh(b.geo, b.material, b.parts.length);
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
            const bases = [];
            const tiles = [];
            for (let i = 0; i < b.parts.length; i++) {
                const p = b.parts[i];
                batchDummy.position.set(p.tx + 0.5 + p.pos[0], p.pos[1], p.ty + 0.5 + p.pos[2]);
                batchDummy.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
                batchDummy.scale.set(p.scale[0], p.scale[1], p.scale[2]);
                batchDummy.updateMatrix();
                mesh.setMatrixAt(i, batchDummy.matrix);
                bases.push(batchDummy.matrix.clone());
                tiles.push(p.tile);
            }
            mesh.instanceMatrix.needsUpdate = true;
            mesh.userData.batch = { tiles, bases };
            group.add(mesh);
            this.decorBatches.push(mesh);
        }
        // E4 地面雾团：贴地压扁柔盘分远近两层，NormalBlending 低透明度弥漫，缓慢水平漂移 + 呼吸明暗。
        if (!this.lowPower) {
            const fogBase = cssColor(map.theme?.fog, '#05060a');
            const fogCount = Math.max(4, Math.floor(MAP_W * MAP_H / 44));
            for (let layer = 0; layer < 2; layer++) {
                const near = layer === 0;
                const fogColor = near
                    ? fogBase.clone().lerp(cssColor('#ffffff'), 0.10)
                    : fogBase.clone().multiplyScalar(0.85);
                for (let i = 0; i < fogCount; i++) {
                    const rx = hash2(i * 13 + layer, 7);
                    const rz = hash2(i * 17, layer * 11 + 3);
                    const baseOp = near ? 0.05 + hash2(i, layer) * 0.03 : 0.07 + hash2(i + 5, layer) * 0.04;
                    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                        map: this.glowTexture, color: fogColor.clone(), transparent: true,
                        opacity: baseOp, blending: THREE.NormalBlending, depthWrite: false, fog: true,
                    }));
                    const sc = near ? 2.4 + hash2(i * 3, layer) * 1.2 : 1.4 + hash2(i, layer * 7) * 0.8;
                    sp.scale.set(sc, sc * 0.62, 1);
                    sp.position.set(0.5 + rx * (MAP_W - 1), near ? 0.16 : 0.22, 0.5 + rz * (MAP_H - 1));
                    sp.userData.basePos = sp.position.clone();
                    sp.userData.baseOpacity = baseOp;
                    sp.userData.phase = hash2(i * 7 + layer, i * 13) * Math.PI * 2;
                    sp.userData.freq = 0.0006 + hash2(i * 11, layer * 5) * 0.0006;
                    sp.userData.drift = near ? 0.35 : 0.22;
                    this.groundFog.push(sp);
                    group.add(sp);
                }
            }
        }
        this.mapGroup.add(group);
        this.updateNaturalLandscape(run);
    }

    updateNaturalLandscape(run) {
        const natural = this.naturalLandscape;
        if (!natural) return;
        const map = run.map;
        const dummy = this.naturalDummy || (this.naturalDummy = new THREE.Object3D());
        const color = this.naturalColor || (this.naturalColor = new THREE.Color());
        const update = (mesh, tiles, colorOf) => {
            if (!mesh) return;
            for (let i = 0; i < tiles.length; i++) {
                const tile = tiles[i];
                const lit = !!map.lit && map.lit[tile.idx] === 1;
                const explored = map.explored[tile.idx] === 1;
                const visible = map.visible[tile.idx] === 1;
                const hidden = !lit && !explored;
                dummy.position.set(tile.tx + 0.5, hidden ? -20 : mesh.userData.baseY, tile.ty + 0.5);
                // 浅水岸线复用同一张贴图：rotY 决定朝向，相邻格保持同一相位以连续拼接。
                dummy.rotation.set(0, tile.rotY || 0, 0);
                dummy.scale.set(tile.flipX ? -1 : 1, 1, 1);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                color.copy(colorOf(tile, visible, explored, lit));
                mesh.setColorAt(i, color);
            }
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        };
        const landColor = (tile, visible, explored, lit) => {
            const shade = visible ? 1 : explored ? 0.52 : lit ? 0.7 : 0.3;
            return color.setRGB(shade, shade, shade);
        };
        const overlayColor = (tile, visible, explored, lit) => color.setRGB(visible ? 1 : explored ? 0.55 : lit ? 0.72 : 0.3, visible ? 1 : explored ? 0.55 : lit ? 0.72 : 0.3, visible ? 1 : explored ? 0.55 : lit ? 0.72 : 0.3);
        update(natural.landMesh, this.naturalLandTiles, landColor);
        update(natural.variationMesh, this.naturalLandTiles, (tile, visible, explored, lit) => overlayColor(tile, visible, explored, lit));
        update(natural.pathMesh, this.naturalPathTiles, (tile, visible, explored, lit) => overlayColor(tile, visible, explored, lit));
        update(natural.shoreMesh, this.naturalShoreTiles, (tile, visible, explored, lit) => overlayColor(tile, visible, explored, lit));
        update(natural.waterMesh, this.naturalWaterTiles, (tile, visible, explored, lit) => {
            // 纯色深水只用灰阶明暗表达迷雾，不再乘任何蓝色纹理色。
            const shade = visible ? 1 : explored ? 0.5 : lit ? 0.68 : 0.26;
            return color.setRGB(shade, shade, shade);
        });
        const shallowTint = (tile, visible, explored, lit) => {
            const shade = visible ? 1 : explored ? 0.58 : lit ? 0.74 : 0.3;
            return color.setRGB(shade * 0.9, shade, shade * 0.98);
        };
        update(natural.shallowEdgeMesh, this.naturalShallowTiles, shallowTint);
        update(natural.shallowCornerMesh, this.naturalShallowCornerTiles, shallowTint);
        for (const mesh of natural.grassMeshes || []) {
            if (!mesh) continue;
            update(mesh, mesh.userData.tiles || [], (tile, visible, explored, lit) => {
                const shade = visible ? 1 : explored ? 0.5 : lit ? 0.7 : 0.25;
                return color.setRGB(shade, shade, shade);
            });
        }
        for (const item of this.naturalDecor) {
            const idx = item.userData.tile;
            item.visible = !!(map.visible[idx] === 1 || (map.lit && map.lit[idx] === 1) || map.explored[idx] === 1);
            const sprites = item.userData.canopySprites;
            if (sprites) {
                for (const sprite of sprites) {
                    this.applyCanopyMap(sprite);
                    // 贴图就绪后隐藏几何兜底；未就绪/失败则保留兜底树。
                    if (sprite.material.map && sprite.userData.fallback) {
                        sprite.userData.fallback.visible = false;
                    }
                }
            }
        }
        // 合批装饰：按地块迷雾恢复/隐藏实例（隐藏实例沉到地表下，避免参与视锥与绘制）。
        const batchDummy = this.batchDummy || (this.batchDummy = new THREE.Object3D());
        for (const mesh of this.decorBatches || []) {
            const data = mesh.userData.batch;
            if (!data) continue;
            for (let i = 0; i < data.tiles.length; i++) {
                const idx = data.tiles[i];
                const visible = map.visible[idx] === 1 || (map.lit && map.lit[idx] === 1) || map.explored[idx] === 1;
                if (visible) {
                    mesh.setMatrixAt(i, data.bases[i]);
                } else {
                    batchDummy.position.set(-50, -20, -50);
                    batchDummy.rotation.set(0, 0, 0);
                    batchDummy.scale.setScalar(0.001);
                    batchDummy.updateMatrix();
                    mesh.setMatrixAt(i, batchDummy.matrix);
                }
            }
            mesh.instanceMatrix.needsUpdate = true;
        }
    }

    updateTiles(force) {
        if (!this.floorMesh || !this.wallMesh) return;
        const run = this.currentRun;
        if (!run) return;
        const map = run.map;
        const token = `${Math.floor(this.time / 150)}:${Math.floor(run.player.x / 32)}:${Math.floor(run.player.y / 32)}`;
        if (!force && token === this.lastVisToken) return;
        this.lastVisToken = token;
        const dummy = this.tmpDummy || (this.tmpDummy = new THREE.Object3D());
        const color = this.tmpColor || (this.tmpColor = new THREE.Color());

        // 自然地形已启用时，旧的方块地面/墙/水面全部隐藏，跳过整批无用的矩阵与颜色上传。
        if (!this.naturalLandscape && this.blockedMesh && this.blockedMesh.visible) {
            for (let i = 0; i < this.blockedTiles.length; i++) {
                const tile = this.blockedTiles[i];
                const lit = !!map.lit && map.lit[tile.idx] === 1;
                const explored = map.explored[tile.idx] === 1;
                const visible = map.visible[tile.idx] === 1;
                const hidden = !lit && !explored;
                dummy.position.set(tile.tx + 0.5, hidden ? -20 : -0.22, tile.ty + 0.5);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                this.blockedMesh.setMatrixAt(i, dummy.matrix);
                color.set(visible ? 0xffffff : explored || lit ? 0x8aa0b8 : 0x3f4960);
                this.blockedMesh.setColorAt(i, color);
            }
            this.blockedMesh.instanceMatrix.needsUpdate = true;
            if (this.blockedMesh.instanceColor) this.blockedMesh.instanceColor.needsUpdate = true;
        }

        if (!this.naturalLandscape) {
        for (let i = 0; i < this.floorTiles.length; i++) {
            const tile = this.floorTiles[i];
            const explored = map.explored[tile.idx] === 1;
            const lit = !!map.lit && map.lit[tile.idx] === 1;
            const visible = map.visible[tile.idx] === 1;
            const hidden = !explored && !lit;
            dummy.position.set(tile.tx + 0.5, hidden ? -20 : -FLOOR_H / 2, tile.ty + 0.5);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            this.floorMesh.setMatrixAt(i, dummy.matrix);
            color.copy(this.floorColors[i]);
            if (hidden) color.setRGB(0, 0, 0);
            else if (visible) color.multiplyScalar(1);
            else if (explored) color.multiplyScalar(0.45);
            else color.multiplyScalar(0.68);
            this.floorMesh.setColorAt(i, color);
        }
        for (let i = 0; i < this.floorAccentTiles.length; i++) {
            const tile = this.floorAccentTiles[i];
            const explored = map.explored[tile.idx] === 1;
            const lit = !!map.lit && map.lit[tile.idx] === 1;
            const hidden = !explored && !lit;
            dummy.position.set(tile.tx + 0.5, hidden ? -20 : -0.025, tile.ty + 0.5);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 0.12, 1);
            dummy.updateMatrix();
            this.floorAccentMesh.setMatrixAt(i, dummy.matrix);
            color.set(hidden ? 0x000000 : map.visible[tile.idx] === 1 ? 0xffffff : 0x6f7890);
            this.floorAccentMesh.setColorAt(i, color);
        }
        if (this.floorAccentMesh) {
            this.floorAccentMesh.instanceMatrix.needsUpdate = true;
            if (this.floorAccentMesh.instanceColor) this.floorAccentMesh.instanceColor.needsUpdate = true;
        }
        for (let i = 0; i < this.wallTiles.length; i++) {
            const tile = this.wallTiles[i];
            const explored = map.explored[tile.idx] === 1;
            const lit = !!map.lit && map.lit[tile.idx] === 1;
            const visible = map.visible[tile.idx] === 1;
            const hidden = !explored && !lit;
            dummy.position.set(tile.tx + 0.5, hidden ? -20 : WALL_H / 2, tile.ty + 0.5);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            this.wallMesh.setMatrixAt(i, dummy.matrix);
            color.copy(this.wallColors[i]);
            if (hidden) color.setRGB(0, 0, 0);
            else if (visible) color.multiplyScalar(1);
            else if (explored) color.multiplyScalar(0.42);
            else color.multiplyScalar(0.62);
            this.wallMesh.setColorAt(i, color);
        }
        for (let i = 0; i < this.wallRuns.length; i++) {
            const segment = this.wallRuns[i];
            const visible = segment.cells.some(([tx, ty]) => {
                const idx = ty * MAP_W + tx;
                return map.visible[idx] === 1 || (map.lit && map.lit[idx] === 1) || map.explored[idx] === 1;
            });
            dummy.position.set(
                segment.tx + 0.5 + (segment.horizontal ? (segment.length - 1) / 2 : 0),
                visible ? WALL_H / 2 : -20,
                segment.ty + 0.5 + (!segment.horizontal ? (segment.length - 1) / 2 : 0),
            );
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(segment.horizontal ? segment.length : 1, 1, segment.horizontal ? 1 : segment.length);
            dummy.updateMatrix();
            this.wallRunMesh.setMatrixAt(i, dummy.matrix);
            color.copy(this.wallRunColors[i]);
            if (!visible) color.setRGB(0, 0, 0);
            else if (!segment.cells.some(([tx, ty]) => map.visible[ty * MAP_W + tx] === 1)) color.multiplyScalar(0.52);
            this.wallRunMesh.setColorAt(i, color);
        }
        for (const detail of this.wallDetails || []) {
            detail.visible = detail.userData.cells.some(([tx, ty]) => {
                const idx = ty * MAP_W + tx;
                return map.visible[idx] === 1 || (map.lit && map.lit[idx] === 1) || map.explored[idx] === 1;
            });
        }
        this.floorMesh.instanceMatrix.needsUpdate = true;
        this.wallMesh.instanceMatrix.needsUpdate = true;
        if (this.wallRunMesh) {
            this.wallRunMesh.instanceMatrix.needsUpdate = true;
            if (this.wallRunMesh.instanceColor) this.wallRunMesh.instanceColor.needsUpdate = true;
        }
        if (this.floorMesh.instanceColor) this.floorMesh.instanceColor.needsUpdate = true;
        if (this.wallMesh.instanceColor) this.wallMesh.instanceColor.needsUpdate = true;
        }
        if (this.naturalLandscape) {
            // 自然地形实例量很大，雾效明暗与可见性按隔次刷新；位置仍每次更新。
            this.naturalTick = (this.naturalTick || 0) + 1;
            if (force || this.naturalTick % 2 === 1) this.updateNaturalLandscape(run);
            (this.wallDetails || []).forEach((detail) => { detail.visible = false; });
        }
    }

    /* -------------------------------------------------------------- */
    /* 英雄                                                            */
    /* -------------------------------------------------------------- */

    buildHero(world) {
        const run = world.run;
        this.lastReadyRenderedRun = null;
        const cls = getClass(world.profile?.classId || 'sorceress');
        const color = cssColor(cls.color, '#7b8fd8');
        const accent = cssColor(cls.accent, '#f2d45c');
        const group = new THREE.Group();
        const primitiveGroup = new THREE.Group();
        const modelSlot = new THREE.Group();
        group.add(primitiveGroup, modelSlot);

        const clothMat = new THREE.MeshLambertMaterial({ color: color.clone().multiplyScalar(0.92) });
        const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a171f });
        const skinMat = new THREE.MeshLambertMaterial({ color: 0xd8c4a4 });
        const accentMat = new THREE.MeshLambertMaterial({
            color: accent,
            emissive: accent.clone().multiplyScalar(0.35),
        });

        const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.46, 1.02, 10), clothMat);
        robe.position.y = 0.7;
        const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.38, 10), darkMat);
        chest.position.y = 1.2;
        const belt = new THREE.Mesh(this.shared.box, accentMat);
        belt.scale.set(0.44, 0.06, 0.44);
        belt.position.y = 1.0;
        const head = new THREE.Mesh(this.shared.sphere, skinMat);
        head.scale.setScalar(0.19);
        head.position.y = 1.56;
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.42, 9), darkMat);
        hood.position.y = 1.66;
        const legL = new THREE.Mesh(this.shared.box, darkMat);
        legL.scale.set(0.12, 0.42, 0.13);
        legL.position.set(-0.13, 0.21, 0);
        const legR = legL.clone();
        legR.position.x = 0.13;
        const shoulderL = new THREE.Mesh(this.shared.sphere, accentMat);
        shoulderL.scale.set(0.13, 0.09, 0.13);
        shoulderL.position.set(-0.28, 1.34, 0);
        const shoulderR = shoulderL.clone();
        shoulderR.position.x = 0.28;
        const armL = new THREE.Mesh(this.shared.box, clothMat);
        armL.scale.set(0.09, 0.34, 0.09);
        armL.position.set(-0.32, 1.12, 0.02);
        const armR = armL.clone();
        armR.position.x = 0.32;

        primitiveGroup.add(robe, chest, belt, head, hood, legL, legR, shoulderL, shoulderR, armL, armR);

        const weapon = new THREE.Group();
        if (cls.id === 'sorceress' || cls.id === 'druid') {
            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.3, 6), darkMat);
            shaft.position.y = 0.65;
            const orb = new THREE.Mesh(this.shared.sphere, accentMat);
            orb.scale.setScalar(0.11);
            orb.position.y = 1.34;
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                map: this.glowTexture,
                color: accent,
                transparent: true,
                opacity: 0.75,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }));
            glow.scale.setScalar(0.7);
            glow.position.y = 1.34;
            weapon.add(shaft, orb, glow);
            weapon.position.set(0.36, 0.42, 0.05);
        } else if (cls.id === 'paladin') {
            const blade = new THREE.Mesh(this.shared.box, new THREE.MeshLambertMaterial({ color: 0xd8d8e0 }));
            blade.scale.set(0.07, 0.9, 0.11);
            blade.position.y = 0.75;
            const guard = new THREE.Mesh(this.shared.box, accentMat);
            guard.scale.set(0.3, 0.06, 0.1);
            guard.position.y = 0.35;
            weapon.add(blade, guard);
            weapon.position.set(0.36, 0.4, 0.05);
        } else {
            const blade = new THREE.Mesh(this.shared.box, new THREE.MeshLambertMaterial({ color: 0xd8d8e0 }));
            blade.scale.set(0.1, 1.0, 0.06);
            blade.position.y = 0.82;
            const guard = new THREE.Mesh(this.shared.box, accentMat);
            guard.scale.set(0.28, 0.06, 0.1);
            guard.position.y = 0.34;
            weapon.add(blade, guard);
            weapon.position.set(0.36, 0.36, 0.05);
        }
        primitiveGroup.add(weapon);

        const shadow = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
            color: 0x000000,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
        }));
        shadow.rotation.x = -Math.PI / 2;
        shadow.scale.setScalar(0.52);
        shadow.position.y = 0.02;
        group.add(shadow);

        const ringMat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        const aura = new THREE.Mesh(this.shared.torus, ringMat);
        aura.rotation.x = Math.PI / 2;
        aura.scale.setScalar(0.52);
        aura.position.y = 0.06;
        group.add(aura);

        const buffGlow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: this.glowTexture,
            color: 0xffe9a8,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        }));
        buffGlow.scale.set(1.8, 2.6, 1);
        buffGlow.position.y = 0.9;
        group.add(buffGlow);

        // 圣骑士圣火：脚下光环由一圈独立火焰组成，随圣火半径呼吸扩散。
        const auraFlames = new THREE.Group();
        group.add(auraFlames);
        const auraFlameList = this.spawnFlameRing(auraFlames, color, 20, 0.9, 0.62);
        const auraDisc = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        }));
        auraDisc.rotation.x = -Math.PI / 2;
        auraDisc.position.y = 0.03;
        group.add(auraDisc);

        // 圣辉壁垒：可见的金色能量罩，只在对应增益生效时显示。
        const shieldGroup = new THREE.Group();
        const shieldDome = new THREE.Mesh(this.shared.dome, new THREE.MeshBasicMaterial({
            map: this.shieldTexture,
            color: 0xffe9a8,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        }));
        shieldDome.scale.set(1.12, 1.3, 1.12);
        shieldDome.position.y = 1.02;
        const shieldRingA = new THREE.Mesh(this.shared.torus, new THREE.MeshBasicMaterial({
            color: 0xffe9a8,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        }));
        shieldRingA.rotation.x = Math.PI / 2;
        shieldRingA.scale.setScalar(1.18);
        shieldRingA.position.y = 0.2;
        const shieldRingB = shieldRingA.clone();
        shieldRingB.material = shieldRingA.material.clone();
        shieldRingB.position.y = 1.85;
        shieldRingB.scale.setScalar(0.92);
        shieldGroup.add(shieldDome, shieldRingA, shieldRingB);
        shieldGroup.visible = false;
        group.add(shieldGroup);

        // 饮血：红色血气描边与地面血环。
        const bloodGroup = new THREE.Group();
        const bloodShell = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({
            color: 0xff2f1e,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.FrontSide,
        }));
        bloodShell.scale.set(1.04, 1.38, 1.04);
        bloodShell.position.y = 1.0;
        // 背侧加一层红光，形成角色轮廓描边而不是一整颗实心红球。
        const bloodRim = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({
            color: 0xff5a3a,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.BackSide,
        }));
        bloodRim.scale.set(1.12, 1.46, 1.12);
        bloodRim.position.y = 1.0;
        const bloodRing = new THREE.Mesh(this.shared.torus, new THREE.MeshBasicMaterial({
            color: 0xff3524,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        }));
        bloodRing.rotation.x = Math.PI / 2;
        bloodRing.scale.setScalar(0.86);
        bloodRing.position.y = 0.07;
        const bloodWaist = new THREE.Mesh(this.shared.torus, new THREE.MeshBasicMaterial({
            color: 0xff5a3a,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        }));
        bloodWaist.rotation.x = Math.PI / 2;
        bloodWaist.scale.setScalar(0.55);
        bloodWaist.position.y = 0.98;
        const bloodDrops = [];
        for (let i = 0; i < 14; i++) {
            const drop = this.makeFxSprite(this.glowTexture, i % 3 ? '#ff4430' : '#ff9a7a', 0);
            drop.userData.angle = (i / 14) * Math.PI * 2;
            drop.userData.phase = i * 1.31;
            drop.scale.set(0.2, 0.38, 1);
            bloodGroup.add(drop);
            bloodDrops.push(drop);
        }
        bloodGroup.add(bloodShell, bloodRim, bloodRing, bloodWaist);
        bloodGroup.visible = false;
        group.add(bloodGroup);

        const p = world.run.player;
        group.position.set(p.x * U, 0, p.y * U);
        this.entityGroup.add(group);
        this.hero = group;
        this.heroToken = (this.heroToken || 0) + 1;
        const token = this.heroToken;
        const parts = {
            robe, legL, legR, armL, armR, weapon, aura, buffGlow,
            auraFlames, auraFlameList, auraDisc,
            shieldGroup, shieldDome, shieldRingA, shieldRingB,
            bloodGroup, bloodShell, bloodRim, bloodRing, bloodWaist, bloodDrops,
            primitiveGroup, modelSlot, modelController: null, modelInstance: null,
            wolfInstance: null, currentForm: 'hero',
            modelSettled: false, modelFallback: false,
            lastX: p.x, lastY: p.y, moving: 0,
            lastAttackCd: Number(p.attackCd) || 0,
            lastSkillCds: Object.assign({}, p.skillCd || {}),
        };
        this.heroParts = parts;
        // 生产 GLB 异步替换程序化剪影；失败时保留剪影，玩法不受影响。
        const isCurrent = () => world.run === run && this.currentRun === run
            && this.hero === group && this.heroParts === parts && this.heroToken === token;
        const settleFallback = (error) => {
            if (!isCurrent()) return;
            parts.primitiveGroup.visible = true;
            parts.modelFallback = true;
            parts.modelSettled = true;
            if (error) console.warn('[hero3d] 英雄模型失败，保留程序化回退', error);
        };
        loadHeroModel(cls.id).then((loaded) => {
            if (!isCurrent()) return;
            if (!loaded) {
                settleFallback();
                return;
            }
            try {
                const instance = createHeroModelInstance(loaded);
                if (!instance?.root?.isObject3D) throw new Error('英雄模型实例缺少有效根节点');
                parts.modelSlot.add(instance.root);
                parts.modelController = instance.controller;
                parts.modelInstance = instance;
                parts.primitiveGroup.visible = false;
                parts.modelSettled = true;
            } catch (error) {
                settleFallback(error);
            }
        }, settleFallback);
        // 德鲁伊额外预载狼人变身模型；解除/未加载时保留人形态，不阻塞玩法。
        if (cls.id === 'druid') {
            loadWerewolfModel().then((loaded) => {
                if (!isCurrent() || !loaded) return;
                try {
                    const wolf = createHeroModelInstance(loaded);
                    if (!wolf?.root?.isObject3D) throw new Error('狼人实例缺少有效根节点');
                    // 加载完成时若变身已生效，直接对齐当前形态，避免首帧狼人残留隐藏。
                    const transformed = Array.isArray(p.buffs) && p.buffs.some((b) => b.id === 'werewolf_form');
                    parts.modelSlot.add(wolf.root);
                    parts.wolfInstance = wolf;
                    if (transformed) {
                        parts.currentForm = 'wolf';
                        wolf.root.visible = true;
                        if (parts.modelInstance) parts.modelInstance.root.visible = false;
                        parts.modelController = wolf.controller;
                    } else {
                        wolf.root.visible = false;
                    }
                } catch (error) {
                    console.warn('[hero3d] 狼人实例化失败，保留人形态', error);
                }
            });
        }
    }

    updateHero(world, dt) {
        if (!this.hero) return;
        const run = world.run;
        const p = run.player;
        // 球状闪现期间玩家本体模型隐藏，只保留闪电球特效（见 updateOrbFlashFx）。
        const orb = Array.isArray(p.channels) ? p.channels.find((c) => c.kind === 'orb_flash') : null;
        this.hero.visible = !orb;
        const targetX = p.x * U;
        const targetZ = p.y * U;
        const dx = targetX - this.hero.position.x;
        const dz = targetZ - this.hero.position.z;
        const dist = Math.hypot(dx, dz);
        this.hero.position.x += dx * Math.min(1, dt * 0.02);
        this.hero.position.z += dz * Math.min(1, dt * 0.02);
        this.heroParts.moving += (Math.min(1, dist * 7) - this.heroParts.moving) * Math.min(1, dt * 0.02);

        const dir = p.facing || { x: 1, y: 0 };
        if (dir.x || dir.y) {
            this.hero.rotation.y = Math.atan2(dir.x, dir.y);
        }
        const moved = Math.hypot(
            p.x - (this.heroParts.lastX ?? p.x),
            p.y - (this.heroParts.lastY ?? p.y),
        ) > 0.35;
        this.heroParts.lastX = p.x;
        this.heroParts.lastY = p.y;

        // 狼人变身：按 werewolf_form 增益在人形态/狼人实例之间切换可见性与控制器。
        const heroParts = this.heroParts;
        const transformed = Array.isArray(p.buffs) && p.buffs.some((b) => b.id === 'werewolf_form');
        const form = transformed ? 'wolf' : 'hero';
        if (heroParts.wolfInstance && heroParts.currentForm !== form) {
            heroParts.currentForm = form;
            if (heroParts.modelInstance) heroParts.modelInstance.root.visible = !transformed;
            heroParts.wolfInstance.root.visible = transformed;
            heroParts.modelController = transformed
                ? heroParts.wolfInstance.controller
                : (heroParts.modelInstance?.controller || null);
        }

        const controller = this.heroParts.modelController;
        if (controller) {
            controller.setLocomotion(moved ? 'walk' : 'idle');
            const now = Number(world.view?.time) || 0;
            const attackCd = Number(p.attackCd) || 0;
            if (attackCd > (this.heroParts.lastAttackCd || 0) + 1 && attackCd > now - 260) {
                controller.playOneShot('attack');
            }
            this.heroParts.lastAttackCd = attackCd;

            const skillCds = p.skillCd || {};
            if (!this.heroParts.lastSkillCds) {
                this.heroParts.lastSkillCds = Object.assign({}, skillCds);
            }
            for (const key of Object.keys(skillCds)) {
                const value = Number(skillCds[key]) || 0;
                if (value === this.heroParts.lastSkillCds[key]) continue;
                this.heroParts.lastSkillCds[key] = value;
                if (value > now - 260) {
                    controller.playOneShot('cast');
                    break;
                }
            }
            this.hero.position.y = 0;
            controller.update(dt / 1000);
        } else {
            const walk = this.heroParts.moving;
            const bob = Math.sin(this.time * 0.014) * 0.055 * walk;
            this.hero.position.y = bob;
            this.heroParts.legL.rotation.x = Math.sin(this.time * 0.014) * 0.55 * walk;
            this.heroParts.legR.rotation.x = -Math.sin(this.time * 0.014) * 0.55 * walk;
            this.heroParts.armL.rotation.x = -Math.sin(this.time * 0.014) * 0.4 * walk;
            this.heroParts.armR.rotation.x = Math.sin(this.time * 0.014) * 0.34 * walk;
        }
        const cls = getClass(world.profile?.classId || 'sorceress');
        const accent = cssColor(cls.accent, '#f2d45c');
        // 元素光环分支下，周身光圈由特效层（圣冰/圣电/圣火光圈）独立表现，隐藏实体常驻的旧圣火圈，避免多叠一圈火。
        const elementalAuraBranch = (world.profile?.skills?.aura || 0) > 0 && world.profile?.skillBranches?.aura === 'elemental_aura';
        const auraOn = !!run.stats?.aura && !elementalAuraBranch;
        const auraColor = cssColor(run.stats?.aura?.color, '#f2d45c');
        // 圣火半径与玩法结算保持一致：有效光环等级决定从 1.5 格扩散到 3 倍普攻距离。
        const auraSkill = cls.skills.find((s) => s.id === 'aura');
        let holyRadius = 96 * U;
        if (auraSkill?.holyFire) {
            const rank = Math.max(0, world.profile?.skills?.aura || 0);
            const effective = Math.max(1, rank + (run.stats?.skillBonus || 0));
            const maxRadius = cls.basic.range * auraSkill.holyFire.maxBasicRangeMultiplier;
            const growth = Math.max(0, Math.min(1, (effective - 1) / Math.max(1, auraSkill.maxRank - 1)));
            holyRadius = Math.min(maxRadius, auraSkill.holyFire.radius + (maxRadius - auraSkill.holyFire.radius) * growth) * U;
        }
        const breathe = 1 + Math.sin(this.time * 0.0022) * 0.05 + Math.sin(this.time * 0.0061) * 0.018;
        const flameRadius = holyRadius * breathe;
        this.heroParts.aura.visible = auraOn;
        this.heroParts.auraFlames.visible = auraOn;
        this.heroParts.auraDisc.visible = auraOn;
        if (auraOn) {
            this.heroParts.aura.material.color.copy(auraColor);
            this.heroParts.aura.material.opacity = 0.38 + Math.sin(this.time * 0.004) * 0.1;
            this.heroParts.aura.scale.setScalar(Math.max(0.3, flameRadius * 0.99));
            this.heroParts.aura.rotation.z = this.time * 0.0012;
            this.heroParts.auraDisc.material.color.copy(auraColor);
            this.heroParts.auraDisc.scale.setScalar(Math.max(0.3, flameRadius * 1.05));
            this.heroParts.auraDisc.material.opacity = 0.055 + Math.sin(this.time * 0.0035) * 0.025;
            this.heroParts.auraFlames.rotation.y = this.time * 0.00035;
            for (const flame of this.heroParts.auraFlameList) {
                const phase = flame.userData.phase;
                const flick = 0.76 + 0.2 * Math.sin(this.time * 0.012 + phase) + 0.08 * Math.sin(this.time * 0.027 + phase * 1.7);
                const angle = flame.userData.angle;
                const r = flameRadius * (0.98 + 0.025 * Math.sin(this.time * 0.006 + phase));
                flame.position.set(Math.cos(angle) * r, 0.1 + 0.05 * flick, Math.sin(angle) * r);
                const base = flame.userData.baseScale;
                flame.scale.set(base * 0.58 * flick, base * 1.2 * flick, 1);
                flame.material.color.copy(auraColor);
                flame.material.opacity = 0.5 + 0.32 * flick;
            }
        }

        const buffs = p.buffs || [];
        const shieldBuff = buffs.find((b) => b.id === 'holy_shield');
        const bloodBuff = buffs.find((b) => b.id === 'bloodlust');
        this.heroParts.shieldGroup.visible = !!shieldBuff;
        if (shieldBuff) {
            const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.006);
            const dome = this.heroParts.shieldDome;
            dome.material.opacity = 0.16 + 0.1 * pulse;
            dome.rotation.y = this.time * 0.00045;
            dome.scale.set(1.12 + pulse * 0.035, 1.3 + pulse * 0.04, 1.12 + pulse * 0.035);
            this.heroParts.shieldRingA.rotation.z = this.time * 0.0021;
            this.heroParts.shieldRingB.rotation.z = -this.time * 0.0027;
            this.heroParts.shieldRingA.material.opacity = 0.45 + pulse * 0.3;
            this.heroParts.shieldRingB.material.opacity = 0.35 + pulse * 0.25;
        }
        this.heroParts.bloodGroup.visible = !!bloodBuff;
        if (bloodBuff) {
            const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.009);
            this.heroParts.bloodShell.material.opacity = 0.04 + pulse * 0.03;
            this.heroParts.bloodRim.material.opacity = 0.18 + pulse * 0.12;
            const shell = 1 + pulse * 0.025;
            this.heroParts.bloodShell.scale.set(1.04 * shell, 1.38 * shell, 1.04 * shell);
            this.heroParts.bloodRim.scale.set(1.12 * shell, 1.46 * shell, 1.12 * shell);
            this.heroParts.bloodRing.rotation.z = this.time * 0.003;
            this.heroParts.bloodRing.material.opacity = 0.45 + pulse * 0.3;
            this.heroParts.bloodRing.scale.setScalar(0.86 + pulse * 0.06);
            this.heroParts.bloodWaist.rotation.z = -this.time * 0.0028;
            this.heroParts.bloodWaist.material.opacity = 0.4 + pulse * 0.3;
            this.heroParts.bloodWaist.scale.setScalar(0.52 + pulse * 0.06);
            for (const drop of this.heroParts.bloodDrops) {
                const phase = ((this.time * 0.00055 + drop.userData.phase) % 1 + 1) % 1;
                const angle = drop.userData.angle + this.time * 0.0018;
                const r = 0.46 + phase * 0.22;
                drop.position.set(Math.cos(angle) * r, 0.2 + phase * 1.75, Math.sin(angle) * r);
                drop.material.opacity = Math.sin(phase * Math.PI) * 0.85;
                drop.scale.set(0.16 + phase * 0.08, 0.32 + phase * 0.16, 1);
            }
        }
        const grayblood = run?.player?.deathSave?.active === true;
        this.heroParts.buffGlow.material.opacity = grayblood
            ? 0.24 + Math.sin(this.time * 0.012) * 0.08
            : buffs.length ? 0.13 + Math.sin(this.time * 0.006) * 0.05 : 0;
        if (grayblood) {
            this.heroParts.buffGlow.material.color.copy(this.colorFor('#a83228'));
        } else if (shieldBuff) {
            this.heroParts.buffGlow.material.color.copy(this.colorFor('#ffe9a8'));
        } else if (bloodBuff) {
            this.heroParts.buffGlow.material.color.copy(this.colorFor('#ff4b3c'));
        } else if (buffs.length && buffs[0].color) {
            this.heroParts.buffGlow.material.color.copy(this.colorFor(buffs[0].color));
        }
        this.heroParts.buffGlow.position.y = 0.9;
    }

    /* -------------------------------------------------------------- */
    /* 实体同步                                                        */
    /* -------------------------------------------------------------- */

    updateWorld(world, dt) {
        const run = world.run;
        this.currentRun = run;
        this.updateTiles(false);
        const animationDt = world.ui?.openPanel || world.screen !== 'playing' ? 0 : dt;
        this.updateHero(world, animationDt);

        const p = run.player;
        this.playerLight.position.set(p.x * U, 2.0, p.y * U);
        this.playerLight.intensity = 1.35 + Math.sin(this.time * 0.006) * 0.12;
        if (this.blockedMaterial?.map) {
            this.blockedMaterial.map.offset.x = (this.time * 0.000018) % 1;
            this.blockedMaterial.map.offset.y = (this.time * 0.000011) % 1;
        }
        const torchColor = this.landscapePack?.torchModels?.[0]?.flame || run.map.theme.torch;
        const torchTint = this.colorFor(torchColor, '#ffab5a');
        this.torchLights.forEach((light) => light.color.copy(torchTint));

        // 最近三处已探索火把提供局部暖光：线性维护 Top-3 最小距离，免每帧排序与临时数组。
        const nearest = [null, null, null];
        const nearestD = [Infinity, Infinity, Infinity];
        for (const t of this.torchList) {
            const tx = Math.floor(t.x / TILE);
            const ty = Math.floor(t.y / TILE);
            const explored = run.map.explored[ty * MAP_W + tx] === 1;
            if (!explored) continue;
            const d = (t.x - p.x) * (t.x - p.x) + (t.y - p.y) * (t.y - p.y);
            if (d >= nearestD[2]) continue;
            let k = 2;
            while (k > 0 && d < nearestD[k - 1]) {
                nearest[k] = nearest[k - 1];
                nearestD[k] = nearestD[k - 1];
                k--;
            }
            nearest[k] = t;
            nearestD[k] = d;
        }
        const flicker = 1 + Math.sin(this.time * 0.012) * 0.12;
        const intensities = [1.85, 1.4, 1.0];
        for (let i = 0; i < this.torchLights.length; i++) {
            const pick = nearest[i];
            const light = this.torchLights[i];
            if (pick) {
                light.position.set(pick.x * U, 1.0, pick.y * U);
                light.intensity = this.naturalLandscape ? 0 : intensities[i] * flicker;
            } else {
                light.intensity = 0;
            }
        }

        for (const torch of this.flames) {
            const tx = Math.floor(torch.position.x / U / TILE);
            const ty = Math.floor(torch.position.z / U / TILE);
            const explored = run.map.explored[ty * MAP_W + tx] === 1;
            const lit = !!run.map.lit && run.map.lit[ty * MAP_W + tx] === 1;
            torch.visible = !this.naturalLandscape && (explored || lit);
            const flame = torch.userData.flame;
            const f = 0.85 + 0.25 * Math.sin(this.time * 0.016 + torch.userData.phase) + 0.12 * Math.sin(this.time * 0.05 + torch.userData.phase * 2);
            flame.scale.set(0.13 * f, 0.22 * f, 0.13 * f);
            torch.rotation.y = this.time * 0.0005;
        }

        this.syncMonsters(run, animationDt, this.viewNow);
        this.syncAllies(run, animationDt);
        this.syncCastPhantoms(run, animationDt, world);
        this.syncProjectiles(run);
        this.syncGroundItems(run);
        this.syncBlessingShrines(run);
        this.syncTrapProps(run);
        this.syncEventObjects(run);
        this.syncQuestInteractables(run);
        this.syncEffects(run);
        this.syncTelegraphs(run);
        this.updateEnvMotes();
        this.updateSway();
        this.updateGroundFog();
        this.updateWhirlFx(world);
        this.updateOrbFlashFx(world);

        if (this.exitPortal) {
            this.exitPortal.group.visible = !!run.exitActive;
            this.exitPortal.ring.rotation.z = this.time * 0.0015;
            this.exitPortal.group.position.y = 0.1 + Math.sin(this.time * 0.004) * 0.05;
            const portalColor = portalColorFor(world.profile);
            if (this.exitPortal.colorKey !== portalColor) {
                this.exitPortal.colorKey = portalColor;
                const tint = cssColor(portalColor, '#46e08a');
                this.exitPortal.mat.color.copy(tint);
                this.exitPortal.discMat.color.copy(tint);
            }
        }
    }

    clearEntities() {
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        const drop = (map, group) => {
            for (const entry of map.values()) {
                entry.modelInstance?.dispose();
                disposeGroup(entry.group || entry);
            }
            map.clear();
            if (group) disposeGroup(group);
        };
        drop(this.monsters);
        drop(this.allies);
        drop(this.castPhantoms);
        this.canvas.dataset.wolfModels = '0';
        this.canvas.dataset.monsterModels = '0';
        drop(this.projectiles);
        drop(this.items);
        drop(this.effects);
        drop(this.telegraphs);
        drop(this.shrines);
        drop(this.eventObjects);
        drop(this.questObjects);
        if (this.hero) disposeGroup(this.hero);
        this.hero = null;
        this.heroParts = null;
        if (this.entityGroup?.parent) this.entityGroup.parent.remove(this.entityGroup);
        if (this.fxGroup?.parent) this.fxGroup.parent.remove(this.fxGroup);
        this.whirlFx = null;
        this.whirlFxParts = null;
        this.orbFlashFx = null;
        this.orbFlashParts = null;
        this.orbFlashLinks = null;
        this.entityGroup = new THREE.Group();
        this.fxGroup = new THREE.Group();
        this.worldGroup.add(this.entityGroup, this.fxGroup);
        this.exitPortal = null;
        this.naturalLandscape = null;
        this.naturalDecor = [];
        this.envMotes = [];
        this.swayNodes = [];
        this.groundFog = [];
        this.occluderDecor = [];
        this.decorBatches = [];
    }

    /** 棘缚的持续表现：亮绿色螺旋丝线缠住怪物身体，与定身状态同步显示。 */
    /** 死亡/回菜单后释放地牢 GPU 场景；挂起远征时不会调用。 */
    clearDungeonScene() {
        this.clearEntities();
        disposeGroup(this.mapGroup);
        this.mapGroup = new THREE.Group();
        this.worldGroup.add(this.mapGroup);
        this.runKey = '';
        this.currentRun = null;
        this.camReady = false;
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
    }

    ensureRootFx(entry, m) {
        if (entry.rootFx) return entry.rootFx;
        const scale = Math.max(0.72, Math.min(2.3, (m.radius || 14) / 14));
        const bodyRadius = 0.8 * scale;
        const height = 2.0 * scale;
        const group = new THREE.Group();
        const vines = [];
        for (let i = 0; i < 4; i++) {
            const vine = this.makeVineMesh(bodyRadius, height, 1.55 + (i % 2) * 0.3, 0.045 * scale, i * 1.57);
            vine.userData.phase = i * 1.57;
            group.add(vine);
            vines.push(vine);
        }
        const spikes = [];
        for (let i = 0; i < 6; i++) {
            const spike = new THREE.Mesh(this.shared.shard, this.makeFxMaterial(i % 2 ? '#c8ff9a' : '#7fe06e', 0.9));
            const angle = (i / 6) * Math.PI * 2;
            spike.position.set(Math.cos(angle) * bodyRadius * 0.95, 0.35, Math.sin(angle) * bodyRadius * 0.95);
            spike.scale.set(0.1 * scale, 0.7 * scale, 0.1 * scale);
            spike.rotation.z = Math.sin(angle) * 0.35;
            spike.rotation.x = Math.cos(angle) * 0.35;
            group.add(spike);
            spikes.push(spike);
        }
        const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial('#b6ff8a', 0.9));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        ring.scale.setScalar(bodyRadius * 1.35);
        const glowDisc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial('#7fe06e', 0.26));
        glowDisc.rotation.x = -Math.PI / 2;
        glowDisc.position.y = 0.055;
        glowDisc.scale.setScalar(bodyRadius * 1.7);
        const motes = [];
        for (let i = 0; i < 6; i++) {
            const mote = this.makeFxSprite(this.glowTexture, '#c8ff9a', 0.8);
            mote.userData.angle = (i / 6) * Math.PI * 2;
            mote.userData.phase = i * 1.1;
            mote.scale.set(0.09, 0.18, 1);
            group.add(mote);
            motes.push(mote);
        }
        group.add(ring, glowDisc);
        group.visible = false;
        entry.group.add(group);
        entry.rootFx = { group, vines, spikes, ring, glowDisc, motes, bodyRadius, height };
        return entry.rootFx;
    }

    /**
     * 身上附着 fx：燃烧火苗绕身附着（持续燃烧）；冰缓冰晶、禁滞电弧为居中爆点，单精灵贴在躯干中心，
     * 不绕身环绕 / 缠绕。各组精灵按状态分别可见，逐帧在 syncMonsters 里更新呼吸与漂浮。
     */
    ensureBodyFx(entry, m) {
        if (entry.bodyFx) return entry.bodyFx;
        const scale = Math.max(0.72, Math.min(2.3, (m.radius || 14) / 14));
        const group = new THREE.Group();
        const flames = [];
        for (let i = 0; i < 3; i++) {
            const f = this.makeFxSprite(this.flameTexture, i % 2 ? '#ffb050' : '#ff7a30', 0.8);
            f.userData.fxKey = 'attach_fire';
            f.userData.frameOff = i;
            f.userData.angle = (i / 3) * Math.PI * 2 + 0.5;
            f.userData.phase = i * 1.31;
            f.userData.radius = 0.34 * scale;
            f.userData.y = 0.85 * scale + (i % 2) * 0.25 * scale;
            f.userData.baseScale = 0.34 * scale;
            f.scale.set(f.userData.baseScale * 0.6, f.userData.baseScale * 1.25, 1);
            group.add(f);
            flames.push(f);
        }
        // 冰缓：素材为居中冰晶环 / 冰刺爆点，单精灵贴在躯干中心，不绕身环绕。
        const chills = [];
        {
            const c = this.makeFxSprite(this.glowTexture, '#9fd8ff', 0.6);
            c.material.depthTest = false;   // 爆点盖在模型上层，不被身体遮挡
            c.renderOrder = 10;
            c.userData.fxKey = 'attach_cold';
            c.userData.frameOff = 0;
            c.userData.phase = 0.9;
            c.userData.y = 0.82 * scale;
            c.userData.baseScale = 0.86 * scale;
            c.scale.setScalar(c.userData.baseScale);
            group.add(c);
            chills.push(c);
        }
        // 闪电：素材为居中电弧裂纹爆点，单精灵贴在躯干中心，不绕身缠绕。
        const sparks = [];
        {
            const s = this.makeFxSprite(this.glowTexture, '#ffe066', 0.8);
            s.material.depthTest = false;   // 电弧覆盖在模型上层，不被身体挡住
            s.renderOrder = 10;
            s.userData.fxKey = 'attach_lightning';
            s.userData.frameOff = 0;
            s.userData.phase = 1.7;
            s.userData.y = 0.85 * scale;
            s.userData.baseScale = 0.8 * scale;
            s.scale.setScalar(s.userData.baseScale);
            group.add(s);
            sparks.push(s);
        }
        group.visible = false;
        entry.group.add(group);
        entry.bodyFx = { group, flames, chills, sparks, scale };
        return entry.bodyFx;
    }

    /**
     * 档位标识特效（阶段 2）：精英 / 冠军 / Boss 挂地面旋转光纹 + 周身 mote；Boss 额外绕身火焰环；
     * 背面放大壳 + 加法描边色做低成本轮廓光（免后处理）。lowPower 档关闭壳 / mote / 火焰环 / 残像 / 词缀形态 / 雾气，退回单环。
     * 壳与光纹挂在顶层 group，不进 body 子组，避免生产 GLB 隐藏身体时被一并移除。
     */
    ensureRankFx(entry, m) {
        if (entry.rankFx) return entry.rankFx;
        const scale = Math.max(0.72, Math.min(2.3, (m.radius || 14) / 14));
        const group = new THREE.Group();
        // 背面壳：BackSide 只渲染放大壳内表面，加法混合透出边缘轮廓光。
        const shell = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.26,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.BackSide,
        }));
        shell.scale.set(0.95 * scale, 1.2 * scale, 0.95 * scale);
        shell.position.y = 0.85 * scale;
        // 地面旋转光纹底盘。
        const disc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial('#ffffff', 0.18));
        disc.rotation.x = -Math.PI / 2;
        disc.position.y = 0.04;
        disc.scale.setScalar(0.85 * scale);
        // 周身环绕 mote（低模机不生成）。
        const motes = [];
        const moteCount = this.lowPower ? 0 : 5;
        for (let i = 0; i < moteCount; i++) {
            const mote = this.makeFxSprite(this.glowTexture, '#ffffff', 0.7);
            const angle = (i / moteCount) * Math.PI * 2;
            mote.userData.angle = angle;
            mote.userData.phase = i * 1.31;
            mote.userData.radius = 0.62 * scale;
            mote.position.set(Math.cos(angle) * 0.62 * scale, 0.9 * scale, Math.sin(angle) * 0.62 * scale);
            mote.scale.set(0.1, 0.16, 1);
            group.add(mote);
            motes.push(mote);
        }
        // Boss 绕身火焰环（低模机不生成）。
        const flames = this.lowPower
            ? []
            : this.spawnFlameRing(group, '#ffffff', 10, 0.7 * scale, 0.3 * scale, 0.12 * scale);

        // 冠军虚影残像：身后延迟偏移的半透 glow 团（低模机不生成）。
        const afterimages = [];
        if (m.isChampion && !this.lowPower) {
            for (let i = 0; i < 2; i++) {
                const ghost = this.makeFxSprite(this.glowTexture, '#6f8cff', 0.22);
                ghost.userData.phase = i * 1.9;
                ghost.userData.depth = (i + 1) * 0.22 * scale;
                ghost.scale.set(0.7 * scale, 0.9 * scale, 1);
                group.add(ghost);
                afterimages.push(ghost);
            }
        }

        // 精英词缀差异化周身形态：按主词缀 key 选几何 / 纹理与行为（低模机不生成）。
        const affixBits = [];
        if (m.isElite && !this.lowPower) {
            const affix = (m.eliteMods && m.eliteMods[0]) || null;
            const kind = this.affixRankKind(affix?.key);
            const n = kind === 'shard' ? 4 : kind === 'ghost' ? 2 : 3;
            for (let i = 0; i < n; i++) {
                const angle = (i / n) * Math.PI * 2;
                const phase = i * 1.31;
                let bit;
                if (kind === 'shard') {
                    bit = new THREE.Mesh(this.shared.shard, this.makeFxMaterial(affix?.color || '#c9c4b4', 0.55));
                    bit.scale.set(0.12 * scale, 0.55 * scale, 0.12 * scale);
                    bit.position.set(Math.cos(angle) * 0.66 * scale, 0.3 * scale, Math.sin(angle) * 0.66 * scale);
                    bit.rotation.z = Math.sin(angle) * 0.3;
                } else if (kind === 'flame') {
                    bit = this.makeFlameSprite(affix?.color || '#ff7a3c', 0.7, phase);
                    bit.scale.set(0.2 * scale, 0.4 * scale, 1);
                } else {
                    bit = this.makeFxSprite(this.glowTexture, affix?.color || '#ffffff', 0.6);
                    const s = kind === 'ghost' ? 0.5 * scale : 0.13 * scale;
                    bit.scale.set(s, kind === 'ghost' ? s * 1.2 : s * 1.4, 1);
                }
                bit.userData.kind = kind;
                bit.userData.angle = angle;
                bit.userData.phase = phase;
                bit.userData.radius = (kind === 'ghost' ? 0.3 : 0.6) * scale;
                bit.userData.baseScale = bit.scale.x;
                group.add(bit);
                affixBits.push(bit);
            }
        }

        // Boss 雾气：身侧低透明雾团 + 地面雾盘（低模机不生成）。
        const mists = [];
        let mistDisc = null;
        if (m.isBoss && !this.lowPower) {
            mistDisc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial('#ffffff', 0.1));
            mistDisc.rotation.x = -Math.PI / 2;
            mistDisc.position.y = 0.03;
            mistDisc.scale.setScalar(1.25 * scale);
            group.add(mistDisc);
            for (let i = 0; i < 3; i++) {
                const mist = this.makeFxSprite(this.glowTexture, '#ffffff', 0.12);
                const angle = (i / 3) * Math.PI * 2;
                mist.userData.angle = angle;
                mist.userData.phase = i * 2.1;
                mist.userData.radius = 0.85 * scale;
                mist.scale.set(0.8 * scale, 0.5 * scale, 1);
                group.add(mist);
                mists.push(mist);
            }
        }

        group.add(shell, disc);
        group.visible = false;
        entry.group.add(group);
        entry.rankFx = { group, shell, disc, motes, flames, afterimages, affixBits, mists, mistDisc, scale };
        return entry.rankFx;
    }

    /** 精英词缀主词缀 → 周身形态类别；未知词缀回退普通 glow mote。 */
    affixRankKind(key) {
        switch (key) {
            case 'berserk': return 'flame';
            case 'sturdy': return 'shard';
            case 'cold_enchanted': return 'ice';
            case 'fire_enchanted': return 'flame';
            case 'light_enchanted': return 'spark';
            case 'vampiric': return 'blood';
            case 'spectral': return 'ghost';
            case 'summoner': return 'spore';
            default: return 'mote';
        }
    }

    /** 逐帧更新档位标识：按 Boss / 精英 / 冠军取色，做呼吸脉冲、光纹旋转与 mote / 火焰环绕。 */
    updateRankFx(entry, m, now) {
        const isBoss = !!m.isBoss;
        const elite = !!m.isElite;
        const champ = !!m.isChampion;
        const show = isBoss || elite || champ;
        if (!show) return;
        const fx = this.ensureRankFx(entry, m);
        fx.group.visible = true;
        const t = this.time;
        const baseColor = isBoss
            ? '#f2d45c'
            : champ
                ? '#6f8cff'
                : (m.eliteAura || m.accent || '#e0a83f');
        const color = this.colorFor(baseColor);
        // 描边壳（低端机关闭）。
        fx.shell.visible = !this.lowPower;
        if (fx.shell.visible) {
            fx.shell.material.color.copy(color);
            fx.shell.material.opacity = 0.24 + 0.06 * Math.sin(t * 0.006);
            const s = 1 + 0.03 * Math.sin(t * 0.006);
            fx.shell.scale.set(0.95 * fx.scale * s, 1.2 * fx.scale * s, 0.95 * fx.scale * s);
        }
        // 地面光纹旋转。
        fx.disc.material.color.copy(color);
        fx.disc.rotation.z = t * 0.0015;
        fx.disc.material.opacity = isBoss ? 0.22 : 0.16;
        // 周身 mote 环绕漂浮。
        for (const mote of fx.motes) {
            mote.material.color.copy(color);
            const ph = mote.userData.phase;
            const a = mote.userData.angle + t * 0.0012;
            mote.position.set(
                Math.cos(a) * mote.userData.radius,
                0.85 * fx.scale + Math.sin(t * 0.004 + ph) * 0.12 * fx.scale,
                Math.sin(a) * mote.userData.radius,
            );
            const b = 0.8 + 0.25 * Math.sin(t * 0.008 + ph);
            mote.scale.set(0.1 * b, 0.16 * b, 1);
            mote.material.opacity = 0.55 + 0.2 * Math.sin(t * 0.009 + ph);
        }
        // Boss 火焰环呼吸。
        for (const f of fx.flames) {
            f.material.color.copy(color);
            const ph = f.userData.phase;
            const b = 0.85 + 0.2 * Math.sin(t * 0.008 + ph);
            f.scale.set(f.userData.baseScale * 0.6 * b, f.userData.baseScale * 1.18 * b, 1);
            f.material.opacity = 0.6 + 0.15 * Math.sin(t * 0.011 + ph);
        }
        // 冠军虚影残像：沿朝向身后延迟偏移，相位闪烁淡出。
        const dir = m.facingDir || { x: 1, y: 0 };
        for (const ghost of fx.afterimages) {
            const ph = ghost.userData.phase;
            const fade = 0.14 + 0.1 * Math.abs(Math.sin(t * 0.005 + ph));
            ghost.material.opacity = fade;
            ghost.position.set(
                -dir.x * ghost.userData.depth + Math.sin(t * 0.003 + ph) * 0.05,
                0.7 * fx.scale + Math.sin(t * 0.004 + ph) * 0.08 * fx.scale,
                -dir.y * ghost.userData.depth,
            );
            const b = 0.9 + 0.12 * Math.sin(t * 0.006 + ph);
            ghost.scale.set(ghost.userData.baseScale * b, ghost.userData.baseScale * 1.2 * b, 1);
        }
        // 精英词缀周身形态：按类别更新环绕 / 漂浮 / 明暗。
        for (const bit of fx.affixBits) {
            const kind = bit.userData.kind;
            this.applyFlamePuffMap(bit);
            const ph = bit.userData.phase;
            const a = bit.userData.angle + t * (kind === 'spark' ? 0.002 : 0.001);
            const r = bit.userData.radius;
            if (kind === 'shard') {
                bit.position.set(Math.cos(a) * r, 0.3 * fx.scale, Math.sin(a) * r);
                bit.rotation.y = a;
                continue;
            }
            let y = 0.85 * fx.scale;
            let sx = bit.userData.baseScale;
            let sy = bit.userData.baseScale * 1.4;
            let opacity = 0.55;
            if (kind === 'flame') {
                y = 0.75 * fx.scale + Math.sin(t * 0.004 + ph) * 0.1 * fx.scale;
                const b = 0.85 + 0.2 * Math.sin(t * 0.008 + ph);
                sx = bit.userData.baseScale * b; sy = bit.userData.baseScale * 1.18 * b;
                opacity = 0.6 + 0.15 * Math.sin(t * 0.011 + ph);
            } else if (kind === 'ice') {
                y = 0.95 * fx.scale + Math.sin(t * 0.003 + ph) * 0.06 * fx.scale;
                opacity = 0.4 + 0.1 * Math.sin(t * 0.005 + ph);
            } else if (kind === 'spark') {
                opacity = 0.35 + 0.55 * Math.abs(Math.sin(t * 0.016 + ph));
                sx = sy = bit.userData.baseScale * (0.8 + 0.4 * Math.abs(Math.sin(t * 0.016 + ph)));
            } else if (kind === 'blood') {
                y = 0.7 * fx.scale + Math.sin(t * 0.003 + ph) * 0.08 * fx.scale;
                opacity = 0.45 + 0.15 * Math.sin(t * 0.007 + ph);
            } else if (kind === 'ghost') {
                y = 0.8 * fx.scale + Math.sin(t * 0.0035 + ph) * 0.12 * fx.scale;
                const b = 0.9 + 0.15 * Math.sin(t * 0.006 + ph);
                sx = bit.userData.baseScale * b; sy = bit.userData.baseScale * 1.2 * b;
                opacity = 0.2 + 0.08 * Math.sin(t * 0.005 + ph);
            } else if (kind === 'spore') {
                const rise = ((t * 0.0004 + ph * 0.3) % 1);
                y = 0.3 + rise * 1.1 * fx.scale;
                opacity = Math.sin(rise * Math.PI) * 0.6;
            }
            bit.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
            bit.scale.set(sx, sy, 1);
            bit.material.opacity = opacity;
        }
        // Boss 雾气：雾盘呼吸 + 雾团慢速绕身漂浮。
        if (fx.mistDisc) {
            fx.mistDisc.material.color.copy(color);
            fx.mistDisc.material.opacity = 0.08 + 0.03 * Math.sin(t * 0.002);
        }
        for (const mist of fx.mists) {
            mist.material.color.copy(color);
            const ph = mist.userData.phase;
            const a = mist.userData.angle + t * 0.0006;
            mist.position.set(
                Math.cos(a) * mist.userData.radius,
                0.35 * fx.scale + Math.sin(t * 0.0025 + ph) * 0.15 * fx.scale,
                Math.sin(a) * mist.userData.radius,
            );
            const b = 1 + 0.12 * Math.sin(t * 0.003 + ph);
            mist.scale.set(0.8 * fx.scale * b, 0.5 * fx.scale * b, 1);
            mist.material.opacity = 0.1 + 0.04 * Math.sin(t * 0.003 + ph);
        }
    }

    /** 逐帧更新身上附着 fx：按燃烧/冰缓/禁滞切换可见性，并做呼吸漂浮。 */
    updateBodyFx(entry, m, now) {
        const fx = this.ensureBodyFx(entry, m);
        const onFire = !!m.burn;
        const chilled = (m.slowUntil || 0) > now;
        const stunned = (m.disableUntil || 0) > now;
        fx.group.visible = onFire || chilled || stunned;
        const t = this.time;
        fx.flames.forEach((f) => {
            f.visible = onFire;
            if (!onFire) return;
            this.applyBodyFxFrame(f, f.userData.fxKey, Math.floor(t / 220 + f.userData.frameOff));
            const ph = f.userData.phase;
            const a = f.userData.angle + t * 0.001;
            f.position.set(
                Math.cos(a) * f.userData.radius,
                f.userData.y + Math.sin(t * 0.004 + ph) * 0.06 * fx.scale,
                Math.sin(a) * f.userData.radius,
            );
            const breathe = 0.85 + 0.25 * Math.sin(t * 0.009 + ph);
            f.scale.set(f.userData.baseScale * 0.6 * breathe, f.userData.baseScale * 1.25 * breathe, 1);
            f.material.opacity = 0.7 + 0.15 * Math.sin(t * 0.012 + ph);
        });
        fx.chills.forEach((c) => {
            c.visible = chilled;
            if (!chilled) return;
            this.applyBodyFxFrame(c, c.userData.fxKey, Math.floor(t / 240 + c.userData.frameOff));
            const ph = c.userData.phase;
            // 居中贴躯干，只做轻微上下浮动与呼吸缩放，不绕身环绕。
            c.position.set(0, c.userData.y + Math.sin(t * 0.003 + ph) * 0.05 * fx.scale, 0);
            const breathe = 0.9 + 0.12 * Math.sin(t * 0.007 + ph);
            c.scale.setScalar(c.userData.baseScale * breathe);
            c.material.opacity = 0.5 + 0.12 * Math.sin(t * 0.007 + ph);
        });
        fx.sparks.forEach((s) => {
            s.visible = stunned;
            if (!stunned) return;
            this.applyBodyFxFrame(s, s.userData.fxKey, Math.floor(t / 160 + s.userData.frameOff));
            const ph = s.userData.phase;
            // 居中电弧爆点，按帧快闪明暗，不绕身缠绕。
            s.position.set(0, s.userData.y + Math.sin(t * 0.006 + ph) * 0.04 * fx.scale, 0);
            const flicker = 0.85 + 0.15 * Math.abs(Math.sin(t * 0.014 + ph));
            s.scale.setScalar(s.userData.baseScale * flicker);
            s.material.opacity = 0.55 + 0.35 * Math.abs(Math.sin(t * 0.014 + ph));
        });
    }

    syncMonsters(run, dt, now = 0) {
        const seen = this.scratchSeen();
        for (const m of run.monsters) {
            if (m.dead) continue;
            seen.add(m.id);
            const visible = this.tileVisible(run, m.x, m.y);
            const onScreen = visible && this.isWorldPointInView(m.x, m.y, 1.0, 0.2);
            let entry = this.monsters.get(m.id);
            // 迷雾外或屏幕外的怪物不先创建低模/克隆 GLB，也不跑 Mixer；
            // 已存在的实例缓存下来，回到可见范围后继续复用，模型外观不变。
            if (!onScreen) {
                if (entry) {
                    entry.group.visible = false;
                    entry.lastX = m.x;
                    entry.lastY = m.y;
                    entry.lastAttackSeq = m.attackSeq || 0;
                }
                continue;
            }
            if (!entry) {
                const fallback = this.buildMonster(m);
                const group = new THREE.Group();
                const modelSlot = new THREE.Group();
                group.add(fallback, modelSlot);
                entry = {
                    group, fallback, modelSlot,
                    modelInstance: null,
                    materials: fallback.userData.flashMaterials || [],
                    ring: fallback.userData.ring || null,
                    lastAttackSeq: m.attackSeq || 0,
                    lastX: m.x,
                    lastY: m.y,
                    flashActive: false,
                };
                this.entityGroup.add(group);
                this.monsters.set(m.id, entry);
            }
            const g = entry.group;
            // 只给真正进入屏幕的怪物挂载生产模型并推进动画。
            this.ensureMonsterModel(run, m, entry);
            const moved = Math.hypot(m.x - (entry.lastX ?? m.x), m.y - (entry.lastY ?? m.y)) > 0.3;
            entry.lastX = m.x;
            entry.lastY = m.y;
            const spectral = m.key === 'wraith' || m.key === 'echo_shadow';
            const bob = entry.modelInstance
                ? (spectral ? 0.14 + Math.sin(this.time * 0.005 + m.x * 0.02) * 0.05 : 0)
                : Math.sin(this.time * 0.004 + m.x * 0.02) * 0.04;
            g.position.set(m.x * U, bob, m.y * U);
            // 只在当前视角内渲染；屏幕外与迷雾外的怪物均不绘制。
            g.visible = true;
            // 低模回退沿用原左右翻面；生产模型按完整朝向转身，校准后本地正面为 +Z。
            entry.fallback.rotation.y = m.facing && m.facing < 0 ? Math.PI : 0;
            const dir = m.facingDir || { x: m.facing < 0 ? -1 : 1, y: 0 };
            if (dir.x || dir.y) entry.modelSlot.rotation.y = Math.atan2(dir.x, dir.y);
            const instance = entry.modelInstance;
            if (instance) {
                // 进入屏幕后立刻按真实移动状态切换 walk/idle，避免看起来像平移。
                instance.controller.setLocomotion(moved ? 'walk' : 'idle');
                if ((m.attackSeq || 0) > (entry.lastAttackSeq || 0)) instance.controller.playOneShot('attack');
                instance.update(dt / 1000);
                entry.lastAttackSeq = m.attackSeq || 0;
            } else {
                entry.lastAttackSeq = m.attackSeq || 0;
            }
            // 受击闪白只在命中期间写材质；结束帧恢复一次，不再每帧复制基础自发光。
            const flash = m.hitFlash > 0 ? Math.min(1, m.hitFlash / 90) : 0;
            const chilled = (m.slowUntil || 0) > (now || 0);
            if (flash > 0) {
                for (const mat of entry.materials) {
                    if (mat.emissive) mat.emissive.setRGB(flash, flash, flash);
                }
                entry.flashActive = true;
            } else {
                // 冰缓期间在基础自发光上叠一层冷蓝寒霜光；解除后恢复基础自发光。
                for (const mat of entry.materials) {
                    if (!mat.emissive) continue;
                    const base = mat.userData?.baseEmissive || ZERO_COLOR;
                    if (chilled) mat.emissive.copy(base).add(COLD_TINT_EMISSIVE);
                    else mat.emissive.copy(base);
                }
                entry.flashActive = false;
            }
            if (entry.ring) {
                entry.ring.rotation.z = this.time * 0.0012;
                entry.ring.visible = true;
                // 脚底环只保留精英/Boss 光环与默认底盘；燃烧/冰缓/禁滞改由身上附着 fx 表达（见 bodyFx）。
                if (m.isBoss) {
                    entry.ring.material.color.setHex(m.key === 'echo_shadow' ? 0x83c7bb
                        : m.key === 'warden' ? 0x7cc8ff : 0xf2d45c);
                    entry.ring.material.opacity = m.key === 'echo_shadow' ? 0.68 : 0.55;
                } else if (m.isElite || m.isChampion) {
                    entry.ring.material.color.copy(this.colorFor(m.eliteAura || m.accent || '#e0a83f'));
                    entry.ring.material.opacity = 0.42;
                } else {
                    entry.ring.material.color.setHex(0x6e2b26);
                    entry.ring.material.opacity = 0.2;
                }
            }
            const rooted = (m.rootUntil || 0) > (now || 0);
            let rootFx = entry.rootFx;
            if (rooted && !rootFx) rootFx = this.ensureRootFx(entry, m);
            if (rootFx) rootFx.group.visible = rooted;
            this.updateBodyFx(entry, m, now);
            this.updateRankFx(entry, m, now);
            this.updateBadges(entry, m, now);
            if (rooted && rootFx) {
                const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.012);
                rootFx.group.rotation.y = this.time * 0.0008;
                for (let i = 0; i < rootFx.vines.length; i++) {
                    const vine = rootFx.vines[i];
                    vine.rotation.y = this.time * 0.0016 * (i % 2 ? -1 : 1);
                    const s = 1 + 0.05 * Math.sin(this.time * 0.009 + vine.userData.phase);
                    vine.scale.set(s, 1, s);
                    vine.material.opacity = 0.62 + pulse * 0.3;
                }
                rootFx.ring.rotation.z = this.time * 0.002;
                rootFx.ring.material.opacity = 0.45 + pulse * 0.4;
                rootFx.glowDisc.material.opacity = 0.14 + pulse * 0.14;
                for (const mote of rootFx.motes) {
                    const phase = ((this.time * 0.0008 + mote.userData.phase) % 1 + 1) % 1;
                    const angle = mote.userData.angle + this.time * 0.002;
                    const r = rootFx.bodyRadius * (1.0 + phase * 0.35);
                    mote.position.set(Math.cos(angle) * r, 0.15 + phase * rootFx.height, Math.sin(angle) * r);
                    mote.material.opacity = Math.sin(phase * Math.PI) * 0.75;
                }
            }
        }
        let loadedModels = 0;
        for (const [id, entry] of this.monsters) {
            if (entry.modelInstance) loadedModels++;
            if (!seen.has(id)) {
                entry.modelInstance?.dispose();
                disposeGroup(entry.group);
                this.monsters.delete(id);
            }
        }
        const loadedCount = String(loadedModels);
        if (this.canvas.dataset.monsterModels !== loadedCount) this.canvas.dataset.monsterModels = loadedCount;
    }

    ensureMonsterModel(run, m, entry) {
        if (!entry || entry.modelInstance || entry.modelPending) return;
        const modelKey = monsterModelKey(m);
        if (!modelKey || !MONSTER_MODEL_CONFIG[modelKey]?.path) return;
        entry.modelPending = true;
        loadMonsterModel(modelKey).then((loaded) => {
            entry.modelPending = false;
            if (!loaded || this.currentRun !== run || this.monsters.get(m.id) !== entry) return;
            if (entry.modelInstance) return;
            try {
                const instance = createMonsterModelInstance(loaded, {
                    tint: m.color,
                    ghost: m.key === 'wraith' || m.key === 'echo_shadow',
                    scale: monsterModelScale(m),
                });
                if (!instance?.root?.isObject3D) throw new Error('怪物模型实例缺少有效根节点');
                entry.modelSlot.add(instance.root);
                entry.modelInstance = instance;
                const monsterWeapon = MONSTER_WEAPON[m.key];
                if (monsterWeapon) attachWeaponToInstance(instance, monsterWeapon);
                if (entry.fallback.userData.body) entry.fallback.userData.body.visible = false;
                entry.materials = (entry.fallback.userData.flashMaterials || []).concat(instance.materials);
            } catch (error) {
                console.warn('[monster3d] 怪物实例化失败，保留程序化回退', m.key, error);
            }
        }).catch(() => {
            entry.modelPending = false;
        });
    }

    releaseMonsterModel(entry) {
        if (!entry?.modelInstance) return;
        const instance = entry.modelInstance;
        entry.modelInstance = null;
        entry.modelSlot.remove(instance.root);
        instance.dispose();
        disposeGroup(instance.root);
        entry.materials = entry.fallback.userData.flashMaterials || [];
        if (entry.fallback.userData.body) entry.fallback.userData.body.visible = true;
    }

    buildMonster(m) {
        const group = new THREE.Group();
        const color = cssColor(m.color, '#8a8f9c');
        const accent = cssColor(m.accent || '#d6a04a', '#d6a04a');
        const baseScale = Math.max(0.72, Math.min(2.35, (m.radius || 14) / 14));
        const eyeMat = new THREE.MeshBasicMaterial({ color: accent });
        const bodyMat = new THREE.MeshLambertMaterial({ color });
        const accentMat = new THREE.MeshLambertMaterial({
            color: accent,
            emissive: accent.clone().multiplyScalar(0.22),
        });
        const boneMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c0 });
        const darkMat = new THREE.MeshLambertMaterial({ color: 0x1b1a20 });
        const mats = [bodyMat, accentMat];
        let ring = null;

        const add = (mesh) => {
            group.add(mesh);
            return mesh;
        };

        const shadow = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
            color: 0x000000,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
        }));
        shadow.rotation.x = -Math.PI / 2;
        shadow.scale.setScalar(0.62);
        shadow.position.y = 0.025;
        group.add(shadow);

        if (m.key === 'skeleton' || m.key === 'bone_archer') {
            const spine = add(new THREE.Mesh(this.shared.box, boneMat));
            spine.scale.set(0.2, 0.95, 0.18);
            spine.position.y = 0.85;
            const skull = add(new THREE.Mesh(this.shared.sphere, boneMat));
            skull.scale.setScalar(0.22);
            skull.position.y = 1.5;
            const eye1 = add(new THREE.Mesh(this.shared.sphere, eyeMat));
            eye1.scale.setScalar(0.045);
            eye1.position.set(-0.08, 1.53, 0.19);
            const eye2 = eye1.clone();
            eye2.position.x = 0.08;
            group.add(eye2);
            const arm = add(new THREE.Mesh(this.shared.box, boneMat));
            arm.scale.set(0.08, 0.5, 0.08);
            arm.position.set(0.25, 1.05, 0);
            arm.rotation.z = -0.35;
            const legL = add(new THREE.Mesh(this.shared.box, boneMat));
            legL.scale.set(0.09, 0.5, 0.09);
            legL.position.set(-0.11, 0.25, 0);
            const legR = legL.clone();
            legR.position.x = 0.11;
            group.add(legR);
            if (m.key === 'bone_archer') {
                const bow = add(new THREE.Mesh(this.shared.torus, accentMat));
                bow.scale.setScalar(0.32);
                bow.rotation.y = Math.PI / 2;
                bow.position.set(0.38, 1.05, 0);
            } else {
                const blade = add(new THREE.Mesh(this.shared.box, darkMat));
                blade.scale.set(0.05, 0.7, 0.05);
                blade.position.set(0.34, 0.85, 0.1);
                blade.rotation.z = -0.5;
            }
        } else if (m.key === 'wraith') {
            const body = add(new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 9, 1, true), new THREE.MeshLambertMaterial({
                color,
                transparent: true,
                opacity: 0.62,
                emissive: color.clone().multiplyScalar(0.3),
                side: THREE.DoubleSide,
                depthWrite: false,
            })));
            body.position.y = 0.8;
            const eye1 = add(new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({ color: 0xdff4ff })));
            eye1.scale.setScalar(0.05);
            eye1.position.set(-0.1, 1.2, 0.24);
            const eye2 = eye1.clone();
            eye2.position.x = 0.1;
            group.add(eye2);
            group.userData.float = true;
        } else if (m.key === 'spider') {
            const body = add(new THREE.Mesh(this.shared.sphere, bodyMat));
            body.scale.set(0.42, 0.28, 0.5);
            body.position.y = 0.3;
            for (let i = 0; i < 8; i++) {
                const leg = add(new THREE.Mesh(this.shared.box, bodyMat));
                leg.scale.set(0.05, 0.06, 0.55);
                const side = i < 4 ? -1 : 1;
                const k = i % 4;
                leg.position.set(side * 0.32, 0.22, -0.25 + k * 0.17);
                leg.rotation.z = side * (0.45 + k * 0.08);
                leg.rotation.y = side * (0.5 - k * 0.28);
            }
            const eye1 = add(new THREE.Mesh(this.shared.sphere, eyeMat));
            eye1.scale.setScalar(0.06);
            eye1.position.set(-0.12, 0.38, 0.42);
            const eye2 = eye1.clone();
            eye2.position.x = 0.12;
            group.add(eye2);
        } else if (m.key === 'hellhound') {
            const body = add(new THREE.Mesh(this.shared.sphere, bodyMat));
            body.scale.set(0.62, 0.42, 0.95);
            body.position.y = 0.55;
            const head = add(new THREE.Mesh(this.shared.sphere, bodyMat));
            head.scale.setScalar(0.34);
            head.position.set(0, 0.8, 0.8);
            const eye1 = add(new THREE.Mesh(this.shared.sphere, eyeMat));
            eye1.scale.setScalar(0.05);
            eye1.position.set(-0.12, 0.87, 1.06);
            const eye2 = eye1.clone();
            eye2.position.x = 0.12;
            group.add(eye2);
            for (let i = 0; i < 4; i++) {
                const leg = add(new THREE.Mesh(this.shared.box, darkMat));
                leg.scale.set(0.09, 0.5, 0.09);
                leg.position.set(i < 2 ? -0.28 : 0.28, 0.25, i % 2 ? 0.55 : -0.55);
            }
        } else if (m.key === 'echo_shadow') {
            // 终章 Boss 的专属程序化回退：半透明残影斗篷、漂浮幽光与三重背后残像。
            const shroudMat = new THREE.MeshLambertMaterial({
                color,
                transparent: true,
                opacity: 0.7,
                emissive: color.clone().multiplyScalar(0.4),
                side: THREE.DoubleSide,
                depthWrite: false,
            });
            const shroud = add(new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.0, 10, 1, true), shroudMat));
            shroud.position.y = 1.1;
            const hood = add(new THREE.Mesh(this.shared.sphere, shroudMat));
            hood.scale.set(0.34, 0.4, 0.34);
            hood.position.y = 2.05;
            const eye1 = add(new THREE.Mesh(this.shared.sphere, eyeMat));
            eye1.scale.setScalar(0.055);
            eye1.position.set(-0.14, 2.04, 0.3);
            const eye2 = eye1.clone();
            eye2.position.x = 0.14;
            group.add(eye2);
            for (let i = 0; i < 3; i++) {
                const shard = add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.9, 5), shroudMat));
                shard.position.set((i - 1) * 0.28, 0.55 + i * 0.14, -0.3 - i * 0.16);
                shard.rotation.x = -0.35;
                shard.rotation.z = (i - 1) * 0.18;
            }
            const crown = add(new THREE.Mesh(this.shared.torus, accentMat));
            crown.scale.setScalar(0.42);
            crown.rotation.x = Math.PI / 2;
            crown.position.y = 2.42;
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0x83c7bb,
                transparent: true,
                opacity: 0.5,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            ring = new THREE.Mesh(this.shared.torus, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.scale.setScalar(1.2);
            ring.position.y = 0.08;
            group.add(ring);
            group.userData.float = true;
        } else if (m.key === 'brute' || m.isBoss) {
            const body = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 1.0, 4, 10), bodyMat));
            body.position.y = 1.0;
            const head = add(new THREE.Mesh(this.shared.sphere, bodyMat));
            head.scale.setScalar(0.42);
            head.position.y = 1.95;
            const hornL = add(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 6), accentMat));
            hornL.position.set(-0.28, 2.32, 0);
            hornL.rotation.z = 0.4;
            const hornR = hornL.clone();
            hornR.position.x = 0.28;
            hornR.rotation.z = -0.4;
            group.add(hornR);
            const eye1 = add(new THREE.Mesh(this.shared.sphere, eyeMat));
            eye1.scale.setScalar(0.07);
            eye1.position.set(-0.16, 2.02, 0.36);
            const eye2 = eye1.clone();
            eye2.position.x = 0.16;
            group.add(eye2);
            const armL = add(new THREE.Mesh(this.shared.box, bodyMat));
            armL.scale.set(0.2, 0.85, 0.2);
            armL.position.set(-0.66, 1.2, 0);
            armL.rotation.z = 0.25;
            const armR = armL.clone();
            armR.position.x = 0.66;
            armR.rotation.z = -0.25;
            group.add(armR);
            if (m.isBoss) {
                const crown = add(new THREE.Mesh(this.shared.torus, accentMat));
                crown.scale.setScalar(0.4);
                crown.rotation.x = Math.PI / 2;
                crown.position.y = 2.34;
                const ringMat = new THREE.MeshBasicMaterial({
                    color: 0xf2d45c,
                    transparent: true,
                    opacity: 0.45,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                ring = new THREE.Mesh(this.shared.torus, ringMat);
                ring.rotation.x = Math.PI / 2;
                ring.scale.setScalar(1.15);
                ring.position.y = 0.08;
                group.add(ring);
            }
        } else {
            const robe = add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 1.0, 9), bodyMat));
            robe.position.y = 0.6;
            const head = add(new THREE.Mesh(this.shared.sphere, new THREE.MeshLambertMaterial({ color: 0xd8c4a4 })));
            head.scale.setScalar(0.2);
            head.position.y = 1.35;
            const eye1 = add(new THREE.Mesh(this.shared.sphere, eyeMat));
            eye1.scale.setScalar(0.04);
            eye1.position.set(-0.07, 1.38, 0.18);
            const eye2 = eye1.clone();
            eye2.position.x = 0.07;
            group.add(eye2);
            if (m.key === 'shaman' || m.key === 'cultist') {
                const staff = add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 5), darkMat));
                staff.position.set(0.38, 0.55, 0);
                const orb = add(new THREE.Mesh(this.shared.sphere, accentMat));
                orb.scale.setScalar(0.1);
                orb.position.set(0.38, 1.16, 0);
            } else if (m.key === 'archer') {
                const bow = add(new THREE.Mesh(this.shared.torus, accentMat));
                bow.scale.setScalar(0.3);
                bow.rotation.y = Math.PI / 2;
                bow.position.set(0.36, 0.95, 0);
            } else {
                const blade = add(new THREE.Mesh(this.shared.box, new THREE.MeshLambertMaterial({ color: 0xd0d0d0 })));
                blade.scale.set(0.06, 0.65, 0.06);
                blade.position.set(0.34, 0.85, 0.08);
                blade.rotation.z = -0.4;
            }
        }

        if (!ring && (m.isElite || m.isChampion)) {
            const ringMat = new THREE.MeshBasicMaterial({
                color: cssColor(m.eliteAura || m.accent || '#e0a83f'),
                transparent: true,
                opacity: 0.38,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            ring = new THREE.Mesh(this.shared.torus, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.scale.setScalar(0.7);
            ring.position.y = 0.06;
            group.add(ring);
        }
        if (!ring) {
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0x6e2b26,
                transparent: true,
                opacity: 0.2,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            ring = new THREE.Mesh(this.shared.torus, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.scale.setScalar(0.48);
            ring.position.y = 0.05;
            group.add(ring);
        }
        group.userData.ring = ring;
        // 把程序化身体集中到独立子组：生产 GLB 挂载后只隐藏身体，保留阴影与精英/Boss 光环。
        const shadowRef = group.children.find((child) => child.isMesh && child.geometry === this.shared.disc);
        const body = new THREE.Group();
        for (const child of [...group.children]) {
            if (child === ring || child === shadowRef) continue;
            body.add(child);
        }
        group.add(body);
        group.userData.body = body;
        const flashMaterials = [];
        group.traverse((child) => {
            if (!child.isMesh || !child.material) return;
            const list = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of list) {
                if (!mat.emissive) continue;
                if (!mat.userData.baseEmissive) mat.userData.baseEmissive = mat.emissive.clone();
                if (!flashMaterials.includes(mat)) flashMaterials.push(mat);
            }
        });
        group.userData.flashMaterials = flashMaterials;
        group.scale.setScalar(baseScale);
        return group;
    }

    syncAllies(run, dt) {
        const seen = this.scratchSeen();
        for (const a of run.allies) {
            seen.add(a.id);
            let entry = this.allies.get(a.id);
            if (!entry) {
                const fallback = this.buildAlly(a);
                const group = new THREE.Group();
                group.add(fallback);
                entry = { group, fallback, modelInstance: null, lastAttackSeq: a.attackSeq || 0 };
                this.entityGroup.add(group);
                this.allies.set(a.id, entry);
                if (a.type === 'wolf' || a.type === 'bear') {
                    const current = entry;
                    const loader = a.type === 'bear' ? loadBearModel : loadWolfModel;
                    const factory = a.type === 'bear' ? createBearModelInstance : createWolfModelInstance;
                    loader().then((gltf) => {
                        if (!gltf || this.currentRun !== run || this.allies.get(a.id) !== current) return;
                        try {
                            const instance = factory(gltf);
                            current.group.add(instance.root);
                            current.modelInstance = instance;
                            current.fallback.visible = false;
                        } catch (error) {
                            console.warn(`[ally3d] ${a.type} 实例化失败，保留回退`, error);
                        }
                    });
                }
            }
            const g = entry.group;
            const phase = this.time * 0.018 + (a.formationSlot || 0) * 1.7;
            const walking = a.moving === true;
            const groundedAlly = a.type === 'wolf' || a.type === 'bear';
            g.position.set(a.x * U, groundedAlly
                ? (entry.modelInstance ? 0 : walking ? Math.abs(Math.sin(phase)) * 0.035 : 0)
                : Math.sin(this.time * 0.006 + a.x * 0.03) * 0.04, a.y * U);
            const dir = a.facingDir;
            // 狼头朝本地 +Z；逻辑 y 映射世界 z，不能再只做左右翻面。
            g.rotation.y = dir && (dir.x || dir.y) ? Math.atan2(dir.x, dir.y)
                : (a.facing < 0 ? -Math.PI / 2 : Math.PI / 2);
            const instance = entry.modelInstance;
            if (instance) {
                instance.controller.setLocomotion(walking ? 'walk' : 'idle');
                if ((a.attackSeq || 0) > entry.lastAttackSeq) instance.controller.playOneShot('attack');
                entry.lastAttackSeq = a.attackSeq || 0;
                instance.update(dt / 1000);
            } else {
                const legs = entry.fallback.userData.legs || [];
                for (let i = 0; i < legs.length; i++) {
                    legs[i].rotation.x = walking ? Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : 0;
                }
            }
        }
        for (const [id, entry] of this.allies) {
            if (!seen.has(id)) {
                entry.modelInstance?.dispose();
                disposeGroup(entry.group);
                this.allies.delete(id);
            }
        }
        const loadedCount = String(Array.from(this.allies.values()).filter((entry) => !!entry.modelInstance).length);
        if (this.canvas.dataset.wolfModels !== loadedCount) this.canvas.dataset.wolfModels = loadedCount;
    }

    /** 野性狂暴施法幻影：狼人模型在身前浮现，半透明橙红、随时间放大后淡出。 */
    syncCastPhantoms(run, dt, world) {
        const phantoms = Array.isArray(run.castPhantoms) ? run.castPhantoms : [];
        const seen = new Set();
        const now = world?.view?.time ?? world?.time ?? 0;
        const ORANGE = new THREE.Color('#ff7a3c');
        const clamp01 = (v) => Math.min(1, Math.max(0, v));
        const disposePhantom = (entry) => {
            const inst = entry.modelInstance;
            if (inst) {
                inst.mixer?.uncacheRoot(inst.model);
                const skeletons = new Set();
                inst.model.traverse((n) => { if (n.isSkinnedMesh) skeletons.add(n.skeleton); });
                skeletons.forEach((s) => s.dispose());
            }
            entry.materials?.forEach((m) => m.dispose());
            disposeGroup(entry.group);
        };
        for (const ph of phantoms) {
            seen.add(ph.id);
            const t = clamp01((now - ph.bornAt) / (ph.duration || 1200));
            let entry = this.castPhantoms.get(ph.id);
            if (t >= 1) {
                if (entry) { disposePhantom(entry); this.castPhantoms.delete(ph.id); }
                const idx = phantoms.indexOf(ph);
                if (idx >= 0) phantoms.splice(idx, 1);
                continue;
            }
            if (!entry) {
                const group = new THREE.Group();
                entry = { group, modelInstance: null, materials: [], baseScale: 1, pending: true };
                this.castPhantoms.set(ph.id, entry);
                this.fxGroup.add(group);
                loadWerewolfModel().then((loaded) => {
                    if (!loaded || this.currentRun !== run || this.castPhantoms.get(ph.id) !== entry) return;
                    try {
                        const inst = createHeroModelInstance(loaded);
                        inst.model.traverse((node) => {
                            if (!node.isMesh) return;
                            const mats = Array.isArray(node.material) ? node.material : [node.material];
                            const cloned = mats.map((m) => {
                                const c = m.clone();
                                // 幻影为纯橙红发光剪影：去掉贴图 albedo，避免深色贴图压住橙红色调。
                                c.map = null;
                                c.transparent = true;
                                // 半透明幻影若关闭深度写入，会被不透明地面/玩家按渲染顺序吞掉不可见；
                                // 保留深度写入并抬高渲染层级，确保形体在场景中稳定可见。
                                c.depthWrite = true;
                                c.renderOrder = 5;
                                c.emissiveIntensity = 1.2;
                                c.needsUpdate = true;
                                entry.materials.push(c);
                                return c;
                            });
                            node.material = Array.isArray(node.material) ? cloned : cloned[0];
                        });
                        entry.group.add(inst.root);
                        entry.modelInstance = inst;
                        entry.baseScale = inst.visual.scale.x || 1;
                        entry.pending = false;
                        // 幻影为站立剪影：停掉行走/攻击循环动作，冻结在初始静止姿态，不驱动 mixer。
                        inst.actions.forEach((a) => { a.stop(); a.setEffectiveWeight(0); });
                    } catch (error) {
                        console.warn('[phantom3d] 狼人幻影实例化失败', error);
                        entry.pending = false;
                    }
                });
            }
            const dir = ph.dir || { x: 1, y: 0 };
            const dirLen = Math.hypot(dir.x, dir.y) || 1;
            const fx = dir.x / dirLen, fy = dir.y / dirLen;
            entry.group.position.set(ph.x * U + fx * 0.7, 0.2, ph.y * U + fy * 0.7);
            entry.group.rotation.y = (dir.x || dir.y) ? Math.atan2(dir.x, dir.y) : 0;
            const inst = entry.modelInstance;
            if (inst) {
                const grow = 1.0 + (2.2 - 1.0) * (1 - Math.pow(1 - t, 3));
                inst.visual.scale.setScalar(entry.baseScale * grow);
                const fadeIn = Math.min(1, t / 0.2);
                const fadeOut = 1 - Math.max(0, (t - 0.6) / 0.4);
                const opacity = 0.85 * fadeIn * fadeOut;
                for (const m of entry.materials) {
                    m.opacity = opacity;
                    m.color.copy(ORANGE);
                    if (m.emissive) m.emissive.copy(ORANGE).multiplyScalar(1.3);
                }
            }
        }
        for (const [id, entry] of this.castPhantoms) {
            if (!seen.has(id)) {
                disposePhantom(entry);
                this.castPhantoms.delete(id);
            }
        }
    }

    buildAlly(a) {
        const group = new THREE.Group();
        if (a.type === 'wolf') {
            const body = new THREE.Mesh(this.shared.sphere, new THREE.MeshLambertMaterial({ color: 0x8fb87a }));
            body.scale.set(0.28, 0.22, 0.5);
            body.position.y = 0.38;
            const head = new THREE.Mesh(this.shared.sphere, new THREE.MeshLambertMaterial({ color: 0x8fb87a }));
            head.scale.setScalar(0.19);
            head.position.set(0, 0.48, 0.42);
            const earL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), new THREE.MeshLambertMaterial({ color: 0x6d9660 }));
            earL.position.set(-0.1, 0.62, 0.38);
            const earR = earL.clone();
            earR.position.x = 0.1;
            const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 5), new THREE.MeshLambertMaterial({ color: 0x6d9660 }));
            tail.rotation.x = -0.9;
            tail.position.set(0, 0.42, -0.45);
            group.add(body, head, earL, earR, tail);
            group.userData.legs = [];
            for (let i = 0; i < 4; i++) {
                const leg = new THREE.Mesh(this.shared.box, new THREE.MeshLambertMaterial({ color: 0x6d9660 }));
                leg.scale.set(0.07, 0.3, 0.07);
                leg.position.set(i % 2 ? 0.13 : -0.13, 0.15, i < 2 ? 0.28 : -0.28);
                group.add(leg);
                group.userData.legs.push(leg);
            }
        } else if (a.type === 'holy_hammer') {
            // 圣光守卫：悬浮的小金白圣光锤，尺寸收敛、不贴玩家，配一圈淡金光晕。
            const goldMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.95 });
            const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.95 });
            const handle = new THREE.Mesh(this.shared.box, goldMat);
            handle.scale.set(0.045, 0.3, 0.045);
            handle.position.y = 0.66;
            const head = new THREE.Mesh(this.shared.box, headMat);
            head.scale.set(0.22, 0.12, 0.12);
            head.position.y = 0.82;
            const orb = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0.85 }));
            orb.scale.setScalar(0.08);
            orb.position.y = 0.5;
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                map: this.glowTexture,
                color: 0xffe9a8,
                transparent: true,
                opacity: 0.5,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }));
            glow.scale.setScalar(0.7);
            glow.position.y = 0.72;
            group.add(handle, head, orb, glow);
            group.userData.legs = [];
        } else {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 7), new THREE.MeshLambertMaterial({ color: 0x6b4a2a }));
            trunk.position.y = 0.55;
            const crown = new THREE.Mesh(this.shared.sphere, new THREE.MeshLambertMaterial({
                color: 0x7fe06e,
                emissive: 0x1e4a14,
                transparent: true,
                opacity: 0.9,
            }));
            crown.scale.setScalar(0.36);
            crown.position.y = 1.3;
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                map: this.glowTexture,
                color: 0x7fe06e,
                transparent: true,
                opacity: 0.6,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }));
            glow.scale.setScalar(1.2);
            glow.position.y = 1.25;
            group.add(trunk, crown, glow);
        }
        return group;
    }

    syncProjectiles(run) {
        const seen = this.scratchSeen();
        for (const p of run.projectiles) {
            seen.add(p.id);
            let entry = this.projectiles.get(p.id);
            if (!entry) {
                const material = new THREE.MeshBasicMaterial({
                    color: cssColor(p.color, '#fff8e8'),
                    transparent: true,
                    opacity: 0.95,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                });
                const core = new THREE.Mesh(this.shared.sphere, material);
                const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                    map: this.glowTexture,
                    color: cssColor(p.color, '#ffffff'),
                    transparent: true,
                    opacity: 0.75,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                }));
                const group = new THREE.Group();
                group.add(core, glow);
                // 火球使用独立火焰贴图与拖尾，避免只像一个发光小球。
                let flame = null;
                const trail = [];
                if (p.sourceSkill === 'fireball') {
                    flame = this.makeFlameSprite(p.color || '#ff8a3c', 0.9, 0);
                    group.add(flame);
                    for (let i = 0; i < 5; i++) {
                        const wisp = this.makeFlameSprite(p.color || '#ff8a3c', 0.5, i);
                        group.add(wisp);
                        trail.push(wisp);
                    }
                }
                this.entityGroup.add(group);
                entry = { group, core, glow, material, flame, trail };
                this.projectiles.set(p.id, entry);
            }
            const radius = Math.max(0.08, (p.radius || 6) * U * 1.25);
            entry.group.position.set(p.x * U, 0.58 + Math.sin(this.time * 0.02 + p.x * 0.01) * 0.05, p.y * U);
            entry.core.scale.setScalar(radius);
            entry.glow.scale.setScalar(radius * 5.2);
            entry.material.color.copy(this.colorFor(p.color, '#fff8e8'));
            entry.glow.material.color.copy(this.colorFor(p.color, '#ffffff'));
            const life = p.maxTtl ? Math.max(0, Math.min(1, p.ttl / p.maxTtl)) : 1;
            entry.material.opacity = 0.55 + life * 0.45;
            if (entry.flame) {
                this.applyFlamePuffMap(entry.flame);
                const flick = 0.86 + 0.14 * Math.sin(this.time * 0.02 + p.x * 0.05);
                entry.flame.scale.set(radius * 3.4 * flick, radius * 5.6 * flick, 1);
                entry.flame.material.opacity = (0.55 + life * 0.35) * flick;
                entry.flame.material.rotation = this.time * 0.006;
                entry.flame.position.y = 0.06 + Math.sin(this.time * 0.018) * 0.04;
            }
            if (entry.trail.length) {
                const speed = Math.hypot(p.vx, p.vy) || 1;
                const nx = p.vx / speed;
                const ny = p.vy / speed;
                for (let i = 0; i < entry.trail.length; i++) {
                    const wisp = entry.trail[i];
                    this.applyFlamePuffMap(wisp);
                    const d = 0.16 + i * 0.19 + Math.sin(this.time * 0.02 + i) * 0.03;
                    wisp.position.set(-nx * d, -0.08 - i * 0.035, -ny * d);
                    const shrink = 1 - i * 0.14;
                    const flick = 0.8 + 0.2 * Math.sin(this.time * 0.03 + i * 1.9 + p.x * 0.02);
                    wisp.scale.set(radius * 2.1 * shrink * flick, radius * 3.4 * shrink * flick, 1);
                    wisp.material.opacity = (0.42 - i * 0.06) * life * flick;
                    wisp.material.rotation = -this.time * 0.004 + i * 0.4;
                }
            }
        }
        for (const [id, entry] of this.projectiles) {
            if (!seen.has(id)) {
                disposeGroup(entry.group);
                this.projectiles.delete(id);
            }
        }
    }

    ensureItemTexture(key) {
        let entry = this.itemTextures.get(key);
        if (entry) return entry;
        entry = { tex: null, loading: true };
        this.itemTextures.set(key, entry);
        const img = artImage(key);
        const apply = (image) => {
            try {
                const tex = new THREE.CanvasTexture(image);
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.needsUpdate = true;
                tex.userData.shared = true;
                entry.tex = tex;
            } catch (e) {
                entry.tex = null;
            }
        };
        if (img) {
            apply(img);
        } else {
            preloadArt([key]);
            const loader = new Image();
            loader.decoding = 'async';
            loader.onload = () => apply(loader);
            loader.onerror = () => { entry.loading = false; };
            loader.src = artUrl(key);
        }
        return entry;
    }

    syncGroundItems(run) {
        const seen = this.scratchSeen();
        for (const gItem of run.groundItems) {
            seen.add(gItem.id);
            let entry = this.items.get(gItem.id);
            const artKey = itemArtKey(gItem.item) || '';
            if (!entry) {
                const group = new THREE.Group();
                const color = cssColor(gItem.color || '#f5f0e6', '#f5f0e6');
                const glowMat = new THREE.SpriteMaterial({
                    map: this.glowTexture,
                    color,
                    transparent: true,
                    opacity: 0.65,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                });
                const glow = new THREE.Sprite(glowMat);
                glow.scale.setScalar(1.15);
                const iconMat = new THREE.SpriteMaterial({
                    color: 0xffffff,
                    transparent: true,
                    depthWrite: false,
                });
                const icon = new THREE.Sprite(iconMat);
                icon.scale.setScalar(0.72);
                icon.position.y = 0.62;
                const ringMat = new THREE.MeshBasicMaterial({
                    color,
                    transparent: true,
                    opacity: 0.5,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                const ring = new THREE.Mesh(this.shared.ring, ringMat);
                ring.rotation.x = -Math.PI / 2;
                ring.scale.setScalar(0.3);
                ring.position.y = 0.04;
                group.add(glow, icon, ring);
                this.entityGroup.add(group);
                entry = { group, icon, ring, artKey: '', texReady: false };
                this.items.set(gItem.id, entry);
            }
            const group = entry.group;
            group.position.set(gItem.x * U, 0.12 + Math.sin(this.time * 0.006 + gItem.x * 0.02) * 0.07, gItem.y * U);
            entry.ring.scale.setScalar(0.26 + Math.sin(this.time * 0.006 + gItem.x * 0.03) * 0.03);
            entry.icon.position.y = 0.6 + Math.sin(this.time * 0.005 + gItem.y * 0.02) * 0.06;
            entry.group.rotation.y = this.time * 0.0014;
            if (artKey && entry.artKey !== artKey) {
                entry.artKey = artKey;
                const texEntry = this.ensureItemTexture(artKey);
                if (texEntry.tex) {
                    entry.icon.material.map = texEntry.tex;
                    entry.icon.material.needsUpdate = true;
                    entry.texReady = true;
                }
            } else if (entry.artKey && !entry.texReady) {
                const texEntry = this.ensureItemTexture(entry.artKey);
                if (texEntry.tex) {
                    entry.icon.material.map = texEntry.tex;
                    entry.icon.material.needsUpdate = true;
                    entry.texReady = true;
                }
            }
            if (!entry.icon.material.map) {
                entry.icon.material.map = this.glowTexture;
                entry.icon.material.needsUpdate = true;
                entry.icon.scale.setScalar(0.34);
            } else {
                entry.icon.scale.setScalar(0.78);
            }
        }
        for (const [id, entry] of this.items) {
            if (!seen.has(id)) {
                disposeGroup(entry.group);
                this.items.delete(id);
            }
        }
    }

    /**
     * 祝福神殿：使用程序化几何组合，不新增批量美术。
     * 金色光柱 + 地面光环 + 三枚浮游烬片；已交互后降为暗淡残迹。
     */
    syncBlessingShrines(run) {
        const seen = this.scratchSeen();
        let count = 0;
        for (const target of run.interactables || []) {
            if (target.kind !== 'blessing_shrine') continue;
            if (count >= 8) break;
            count++;
            seen.add(target.uid);
            let entry = this.shrines.get(target.uid);
            if (!entry) {
                const group = new THREE.Group();
                const color = cssColor('#f2d45c', '#f2d45c');
                const beamMat = new THREE.MeshBasicMaterial({
                    color, transparent: true, opacity: 0.16,
                    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                });
                const beam = new THREE.Mesh(this.shared.pillar, beamMat);
                beam.scale.set(0.42, 2.4, 0.42);
                beam.position.y = 1.2;
                const ringMat = new THREE.MeshBasicMaterial({
                    color, transparent: true, opacity: 0.62,
                    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                });
                const ring = new THREE.Mesh(this.shared.ring, ringMat);
                ring.rotation.x = -Math.PI / 2;
                ring.scale.setScalar(0.46);
                ring.position.y = 0.035;
                const upperMat = ringMat.clone();
                upperMat.opacity = 0.32;
                const upper = new THREE.Mesh(this.shared.torus, upperMat);
                upper.rotation.x = -Math.PI / 2;
                upper.scale.setScalar(0.42);
                upper.position.y = 1.72;
                const glowMat = new THREE.SpriteMaterial({
                    map: this.glowTexture, color, transparent: true, opacity: 0.5,
                    blending: THREE.AdditiveBlending, depthWrite: false,
                });
                const glow = new THREE.Sprite(glowMat);
                glow.scale.setScalar(1.7);
                glow.position.y = 0.95;
                const shards = [];
                for (let i = 0; i < 3; i++) {
                    const shardMat = new THREE.MeshBasicMaterial({
                        color, transparent: true, opacity: 0.72,
                        blending: THREE.AdditiveBlending, depthWrite: false,
                    });
                    const shard = new THREE.Mesh(this.shared.shard, shardMat);
                    const angle = (i / 3) * Math.PI * 2;
                    shard.position.set(Math.cos(angle) * 0.58, 1.05 + i * 0.18, Math.sin(angle) * 0.58);
                    shard.scale.set(0.1, 0.26, 0.1);
                    shards.push(shard);
                }
                group.add(beam, ring, upper, glow, ...shards);
                this.entityGroup.add(group);
                entry = { group, beam, ring, upper, glow, shards };
                this.shrines.set(target.uid, entry);
            }
            const tx = Math.floor(target.x / TILE);
            const ty = Math.floor(target.y / TILE);
            const explored = run.map.explored[ty * MAP_W + tx] === 1
                || run.map.visible[ty * MAP_W + tx] === 1;
            const active = target.state === 'idle' && target.available !== false;
            entry.group.visible = explored;
            entry.group.position.set(target.x * U, 0, target.y * U);
            entry.ring.rotation.z = this.time * 0.0009;
            entry.upper.rotation.z = -this.time * 0.0013;
            entry.group.rotation.y = this.time * 0.0004;
            const pulse = 0.5 + Math.sin(this.time * 0.004 + target.x * 0.01) * 0.5;
            entry.beam.material.opacity = active ? 0.12 + pulse * 0.08 : 0.03;
            entry.ring.material.opacity = active ? 0.42 + pulse * 0.24 : 0.12;
            entry.upper.material.opacity = active ? 0.22 + pulse * 0.16 : 0.06;
            entry.glow.material.opacity = active ? 0.34 + pulse * 0.2 : 0.1;
            entry.glow.scale.setScalar(1.55 + pulse * 0.25);
            for (let i = 0; i < entry.shards.length; i++) {
                const shard = entry.shards[i];
                shard.material.opacity = active ? 0.55 + pulse * 0.25 : 0.12;
                shard.position.y = 0.9 + i * 0.18 + Math.sin(this.time * 0.003 + i * 2.1) * 0.12;
                shard.rotation.y = this.time * 0.001 + i;
            }
        }
        for (const [uid, entry] of this.shrines) {
            if (!seen.has(uid)) {
                disposeGroup(entry.group);
                this.shrines.delete(uid);
            }
        }
    }

    /**
     * 地牢机关静态外观：地面圆盘 + 低伏尖刺/暗火纹路，不新增贴图。
     * 预警/激活闪烁由 fx 层（syncEffects）叠加；这里只负责常驻几何与状态明暗。
     */
    syncTrapProps(run) {
        const seen = this.scratchSeen();
        let count = 0;
        for (const trap of run.traps || []) {
            if (!trap.alive) continue;
            if (count >= 16) break;
            count++;
            seen.add(trap.id);
            let entry = this.traps.get(trap.id);
            if (!entry) {
                const group = new THREE.Group();
                const color = cssColor(trap.color || '#c8b89a', '#c8b89a');
                const discMat = new THREE.MeshBasicMaterial({
                    color, transparent: true, opacity: 0.22,
                    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                });
                const disc = new THREE.Mesh(this.shared.ring, discMat);
                disc.rotation.x = -Math.PI / 2;
                disc.scale.setScalar(trap.radius / TILE);
                disc.position.y = 0.03;
                group.add(disc);
                const spikes = [];
                const bubbles = [];
                let inner = null;
                let barrel = null;
                // 低配只留地面圆盘和预警明暗，尖刺、浮泡等装饰不建。
                if (trap.lowPower) {
                    /* 判定与预警仍由圆盘状态表现。 */
                } else if (trap.kind === 'spike_trap') {
                    const spikeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
                    for (let i = 0; i < 5; i++) {
                        const angle = (i / 5) * Math.PI * 2;
                        const spike = new THREE.Mesh(this.shared.shard, spikeMat);
                        spike.position.set(Math.cos(angle) * 0.22, 0.08, Math.sin(angle) * 0.22);
                        spike.scale.set(0.06, 0.16, 0.06);
                        spikes.push(spike);
                        group.add(spike);
                    }
                } else if (trap.kind === 'arrow_trap' || trap.kind === 'flame_jet') {
                    // 定向机关：贴墙小筒口，朝向随 dirX/dirY 旋转。
                    const barrelMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false });
                    barrel = new THREE.Mesh(this.shared.shard, barrelMat);
                    barrel.scale.set(0.12, 0.22, 0.12);
                    barrel.position.y = 0.16;
                    group.add(barrel);
                    inner = new THREE.Mesh(this.shared.torus, new THREE.MeshBasicMaterial({
                        color, transparent: true, opacity: 0.3,
                        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                    }));
                    inner.rotation.x = -Math.PI / 2;
                    inner.scale.setScalar(0.28);
                    inner.position.y = 0.05;
                    group.add(inner);
                } else if (trap.kind === 'poison_pool' || trap.kind === 'ice_slick' || trap.kind === 'spore_puff') {
                    // 地面持续区：低贴地圆环 + 内部浮泡（球体），颜色随元素区分。
                    const floorMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
                    inner = new THREE.Mesh(this.shared.ring, floorMat);
                    inner.rotation.x = -Math.PI / 2;
                    inner.scale.setScalar(0.3);
                    inner.position.y = 0.04;
                    group.add(inner);
                    const bubbleMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false });
                    for (let i = 0; i < 4; i++) {
                        const angle = (i / 4) * Math.PI * 2 + 0.4;
                        const bubble = new THREE.Mesh(this.shared.sphere, bubbleMat);
                        bubble.position.set(Math.cos(angle) * 0.16, 0.1, Math.sin(angle) * 0.16);
                        bubble.scale.setScalar(0.06);
                        bubbles.push(bubble);
                        group.add(bubble);
                    }
                } else if (trap.kind === 'shock_ward') {
                    // 法阵：双层环 + 中央符石（shard），短控提示。
                    const wardMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35,
                        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
                    inner = new THREE.Mesh(this.shared.torus, wardMat);
                    inner.rotation.x = -Math.PI / 2;
                    inner.scale.setScalar(0.3);
                    inner.position.y = 0.05;
                    group.add(inner);
                    const coreMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false });
                    barrel = new THREE.Mesh(this.shared.shard, coreMat);
                    barrel.scale.set(0.08, 0.18, 0.08);
                    barrel.position.y = 0.14;
                    group.add(barrel);
                } else {
                    const innerMat = new THREE.MeshBasicMaterial({
                        color, transparent: true, opacity: 0.3,
                        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                    });
                    inner = new THREE.Mesh(this.shared.torus, innerMat);
                    inner.rotation.x = -Math.PI / 2;
                    inner.scale.setScalar(0.3);
                    inner.position.y = 0.05;
                    group.add(inner);
                }
                entry = { group, disc, inner, spikes, bubbles, barrel };
                this.traps.set(trap.id, entry);
                this.entityGroup.add(group);
            }
            const tx = Math.floor(trap.x / TILE);
            const ty = Math.floor(trap.y / TILE);
            const explored = run.map.explored[ty * MAP_W + tx] === 1
                || run.map.visible[ty * MAP_W + tx] === 1;
            entry.group.visible = explored;
            entry.group.position.set(trap.x * U, 0, trap.y * U);
            const pulse = trap.lowPower
                ? (trap.state === 'active' ? 0.8 : trap.state === 'telegraph' ? 0.55 : 0.22)
                : trap.reward
                    ? 0.4 + Math.sin(this.time * 0.004 + trap.x * 0.01) * 0.18
                    : trap.state === 'active'
                        ? 0.75 + Math.sin(this.time * 0.03) * 0.2
                        : trap.state === 'telegraph'
                            ? 0.4 + Math.sin(this.time * 0.02) * 0.18
                            : 0.18;
            entry.disc.material.opacity = pulse;
            if (entry.inner) entry.inner.material.opacity = pulse * 0.8;
            for (const spike of entry.spikes) spike.material.opacity = pulse * 1.1;
            for (const bubble of entry.bubbles) bubble.material.opacity = pulse * 0.6;
            if (entry.barrel) {
                entry.barrel.material.opacity = 0.35 + pulse * 0.6;
                const facing = Math.atan2(trap.dirY || 0, trap.dirX || 1);
                entry.barrel.rotation.y = -facing;
            }
        }
        for (const [id, entry] of this.traps) {
            if (!seen.has(id)) {
                disposeGroup(entry.group);
                this.traps.delete(id);
            }
        }
    }

    /** 事件厅配色：宝箱/商人/二选一各有自己的光，不增加渲染分支。 */
    eventColor(run, target) {
        const event = run?.event;
        if (!event) return '#f2c55c';
        if (event.id === 'choice_room') {
            return String(target.stepKey || '').endsWith(':ambition') ? '#7fa8ff' : '#ff9a5c';
        }
        if (event.id === 'cursed_chest') return '#b26cff';
        if (event.id === 'mystery_merchant') return '#7ff4e0';
        return '#f2c55c';
    }

    /** 随机事件房：实体与交互对象同源，结算后保留熄灭的遗迹并停止提示。 */
    syncEventObjects(run) {
        const seen = this.scratchSeen();
        let count = 0;
        for (const target of run.interactables || []) {
            if (target.kind !== 'random_event') continue;
            if (count >= 8) break;
            count++;
            seen.add(target.uid);
            let entry = this.eventObjects.get(target.uid);
            if (!entry) {
                const color = cssColor(this.eventColor(run, target), '#f2c55c');
                const group = new THREE.Group();
                const bodyMat = new THREE.MeshStandardMaterial({
                    color, emissive: color, emissiveIntensity: 0.45, roughness: 0.55, metalness: 0.25,
                });
                const body = new THREE.Mesh(this.shared.box, bodyMat);
                body.scale.set(0.82, 0.62, 0.72);
                body.position.y = 0.34;
                body.rotation.y = 0.34;
                const lid = new THREE.Mesh(this.shared.box, bodyMat.clone());
                lid.scale.set(0.98, 0.16, 0.86);
                lid.position.y = 0.72;
                lid.rotation.y = 0.34;
                const ringMat = new THREE.MeshBasicMaterial({
                    color, transparent: true, opacity: 0.55,
                    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                });
                const ring = new THREE.Mesh(this.shared.ring, ringMat);
                ring.rotation.x = -Math.PI / 2;
                ring.scale.setScalar(0.66);
                ring.position.y = 0.03;
                const beamMat = new THREE.MeshBasicMaterial({
                    color, transparent: true, opacity: 0.12,
                    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                });
                const beam = new THREE.Mesh(this.shared.pillar, beamMat);
                beam.scale.set(0.3, 1.8, 0.3);
                beam.position.y = 0.9;
                const glowMat = new THREE.SpriteMaterial({
                    map: this.glowTexture, color, transparent: true, opacity: 0.4,
                    blending: THREE.AdditiveBlending, depthWrite: false,
                });
                const glow = new THREE.Sprite(glowMat);
                glow.scale.setScalar(1.35);
                glow.position.y = 0.8;
                group.add(body, lid, ring, beam, glow);
                this.entityGroup.add(group);
                entry = { group, body, lid, ring, beam, glow };
                this.eventObjects.set(target.uid, entry);
            }
            const tx = Math.floor(target.x / TILE);
            const ty = Math.floor(target.y / TILE);
            const explored = run.map.explored[ty * MAP_W + tx] === 1
                || run.map.visible[ty * MAP_W + tx] === 1;
            const active = target.state === 'idle' && target.available !== false;
            entry.group.visible = explored;
            entry.group.position.set(target.x * U, 0, target.y * U);
            entry.group.rotation.y = active ? this.time * 0.0004 : 0;
            const pulse = 0.5 + Math.sin(this.time * 0.0038 + target.x * 0.01) * 0.5;
            entry.ring.rotation.z = this.time * 0.0011;
            entry.ring.material.opacity = active ? 0.34 + pulse * 0.22 : 0.08;
            entry.beam.material.opacity = active ? 0.08 + pulse * 0.06 : 0.02;
            entry.glow.material.opacity = active ? 0.28 + pulse * 0.16 : 0.06;
            entry.glow.scale.setScalar(1.25 + pulse * 0.18);
            entry.body.position.y = active ? 0.34 + pulse * 0.04 : 0.28;
            entry.lid.position.y = active ? 0.72 + pulse * 0.04 : 0.6;
            entry.body.material.emissiveIntensity = active ? 0.35 + pulse * 0.2 : 0.08;
            entry.lid.material.emissiveIntensity = active ? 0.35 + pulse * 0.2 : 0.08;
        }
        for (const [uid, entry] of this.eventObjects) {
            if (!seen.has(uid)) {
                disposeGroup(entry.group);
                this.eventObjects.delete(uid);
            }
        }
    }

    questObjectAccent(kind) {
        const map = {
            brazier: '#ffb45c',
            side_brazier: '#ffb45c',
            corrupted_root: '#7fe0a8',
            soul_lantern: '#8ad8ff',
            echo_fragment: '#83c7bb',
            seal_anchor: '#ffd27a',
            rift_spire: '#7ff4e0',
            lost_altar: '#c9a7ff',
            ritual_altar: '#c9a7ff',
            corrupted_totem: '#9ef0c4',
            hidden_chest: '#f2c55c',
            cursed_chest: '#b26cff',
            caravan_crate: '#d8b45f',
        };
        return map[kind] || '#f2d45c';
    }

    /** 主线/支线任务交互物：火盆、残片等；与祝福神殿、随机事件房分开同步。 */
    buildQuestObjectGroup(kind) {
        const color = cssColor(this.questObjectAccent(kind), '#f2d45c');
        const metalMat = new THREE.MeshLambertMaterial({ color: '#4a4036' });
        const glowMat = new THREE.SpriteMaterial({
            map: this.glowTexture, color, transparent: true, opacity: 0.5,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const ringMat = new THREE.MeshBasicMaterial({
            color, transparent: true, opacity: 0.55,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        });
        const beamMat = new THREE.MeshBasicMaterial({
            color, transparent: true, opacity: 0.14,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        });
        const group = new THREE.Group();
        const ring = new THREE.Mesh(this.shared.ring, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.scale.setScalar(0.5);
        ring.position.y = 0.035;
        const beam = new THREE.Mesh(this.shared.pillar, beamMat);
        beam.scale.set(0.34, 1.9, 0.34);
        beam.position.y = 0.95;
        const glow = new THREE.Sprite(glowMat);
        glow.scale.setScalar(1.55);
        glow.position.y = 0.95;
        const bodyParts = [];
        if (kind === 'brazier' || kind === 'side_brazier') {
            const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.14, 10), metalMat);
            bowl.position.y = 0.38;
            const foot = new THREE.Mesh(this.shared.box, metalMat);
            foot.scale.set(0.1, 0.4, 0.1);
            foot.position.y = 0.16;
            const flameMat = new THREE.MeshBasicMaterial({
                color, transparent: true, opacity: 0.9,
                blending: THREE.AdditiveBlending, depthWrite: false,
            });
            const flame = new THREE.Mesh(this.shared.sphere, flameMat);
            flame.scale.set(0.2, 0.3, 0.2);
            flame.position.y = 0.62;
            bodyParts.push(foot, bowl, flame);
        } else if (kind === 'echo_fragment') {
            const shardMat = new THREE.MeshStandardMaterial({
                color, emissive: color, emissiveIntensity: 0.65, roughness: 0.35, metalness: 0.2,
            });
            const shard = new THREE.Mesh(this.shared.shard, shardMat);
            shard.scale.set(0.18, 0.65, 0.14);
            shard.position.y = 0.42;
            shard.rotation.y = 0.4;
            bodyParts.push(shard);
        } else if (kind === 'corrupted_root') {
            const root = new THREE.Mesh(this.shared.box, new THREE.MeshLambertMaterial({ color: '#2f4a3a' }));
            root.scale.set(0.16, 0.72, 0.16);
            root.position.y = 0.36;
            root.rotation.z = 0.2;
            const tendril = root.clone();
            tendril.rotation.z = -0.36;
            tendril.position.x = 0.16;
            bodyParts.push(root, tendril);
        } else if (kind === 'soul_lantern') {
            const stem = new THREE.Mesh(this.shared.box, metalMat);
            stem.scale.set(0.08, 0.52, 0.08);
            stem.position.y = 0.26;
            const cage = new THREE.Mesh(this.shared.torus, metalMat);
            cage.rotation.x = Math.PI / 2;
            cage.scale.setScalar(0.22);
            cage.position.y = 0.66;
            const core = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({
                color, transparent: true, opacity: 0.85,
                blending: THREE.AdditiveBlending, depthWrite: false,
            }));
            core.scale.set(0.14, 0.2, 0.14);
            core.position.y = 0.66;
            bodyParts.push(stem, cage, core);
        } else {
            const body = new THREE.Mesh(this.shared.box, new THREE.MeshStandardMaterial({
                color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5, metalness: 0.25,
            }));
            body.scale.set(0.62, 0.5, 0.62);
            body.position.y = 0.3;
            bodyParts.push(body);
        }
        group.add(ring, beam, glow, ...bodyParts);
        return { group, ring, beam, glow, bodyParts };
    }

    syncQuestInteractables(run) {
        const seen = this.scratchSeen();
        const skip = new Set(['blessing_shrine', 'random_event']);
        let count = 0;
        for (const target of run.interactables || []) {
            if (skip.has(target.kind)) continue;
            if (target.role !== 'main' && target.role !== 'side') continue;
            if (count >= 24) break;
            count++;
            seen.add(target.uid);
            let entry = this.questObjects.get(target.uid);
            if (!entry) {
                entry = this.buildQuestObjectGroup(target.kind);
                this.entityGroup.add(entry.group);
                this.questObjects.set(target.uid, entry);
            }
            const tx = Math.floor(target.x / TILE);
            const ty = Math.floor(target.y / TILE);
            const explored = run.map.explored[ty * MAP_W + tx] === 1
                || run.map.visible[ty * MAP_W + tx] === 1;
            const active = target.state === 'idle' && target.available !== false;
            // 未探索格也显示主线仪式物光柱，便于发现引路火盆。
            entry.group.visible = explored || (target.role === 'main' && target.state !== 'done');
            entry.group.position.set(target.x * U, 0, target.y * U);
            entry.group.rotation.y = this.time * 0.00035;
            const pulse = 0.5 + Math.sin(this.time * 0.004 + target.x * 0.01) * 0.5;
            entry.ring.material.opacity = active ? 0.4 + pulse * 0.26 : 0.1;
            entry.beam.material.opacity = active ? 0.1 + pulse * 0.08 : 0.02;
            entry.glow.material.opacity = active ? 0.34 + pulse * 0.22 : 0.08;
            entry.glow.scale.setScalar(1.45 + pulse * 0.22);
            for (const part of entry.bodyParts) {
                if (part.material?.emissiveIntensity != null) {
                    part.material.emissiveIntensity = active ? 0.35 + pulse * 0.25 : 0.06;
                }
                if (part.material?.opacity != null && part.material.blending === THREE.AdditiveBlending) {
                    part.material.opacity = active ? 0.65 + pulse * 0.25 : 0.12;
                }
            }
        }
        for (const [uid, entry] of this.questObjects) {
            if (!seen.has(uid)) {
                disposeGroup(entry.group);
                this.questObjects.delete(uid);
            }
        }
    }

    /* -------------------------------------------------------------- */
    /* 技能特效                                                        */
    /* -------------------------------------------------------------- */

    makeFxSprite(texture, color, opacity = 0.8) {
        return new THREE.Sprite(new THREE.SpriteMaterial({
            map: texture,
            color: cssColor(color, '#ffffff'),
            transparent: true,
            opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        }));
    }

    /**
     * 按 effect 类型 + 元素色选 C 类 fx 贴图 key；与 2D renderer.js 的 fxKeyForEffect 同规则。
     * 无对应贴图返回空串，调用方保留程序化回退。
     */
    fxKeyForEffect(type, color) {
        const c = (color || '').toLowerCase();
        switch (type) {
            case 'slash': return 'slash';
            case 'claw': return 'claw';
            case 'crit': return 'crit_burst';
            case 'slam': return 'slam_shock';
            case 'death':
            case 'bossDeath': return 'kill_dissolve';
            case 'hurt_flash': return 'hurt_flash';
            case 'hit_shadow': return 'hit_shadow';
            case 'hit':
            case 'spark':
                if (c.includes('ff7a') || c.includes('ffb0') || c.includes('ff6b') || c.includes('ff4b')) return 'hit_fire';
                if (c.includes('7cc8') || c.includes('bfe') || c.includes('5b9b')) return 'hit_cold';
                if (c.includes('ffe3') || c.includes('ffd2') || c.includes('ffe0')) return 'hit_lightning';
                return 'hit_neutral';
            case 'blood': return 'blood_splash';
            case 'nova':
                if (c.includes('7cc8') || c.includes('83c7') || c.includes('bfe')) return 'shockwave_cold';
                if (c.includes('ff7a') || c.includes('ff6b') || c.includes('ffb0') || c.includes('ffcf')) return 'shockwave_fire';
                return 'shockwave_neutral';
            case 'frost_nova': return 'shockwave_cold';
            case 'magma_burst':
            case 'fireball_burst': return 'shockwave_fire';
            case 'lava': return 'lava_ground';
            case 'lightning': return 'lightning_beam';
            case 'summon': return c.includes('c9ff') ? 'summon_warden' : 'summon_wolves';
            case 'heal': return 'heal';
            case 'barrier': return c.includes('8a9bb8') ? 'shield_ash' : 'shield_gold';
            case 'block': return 'block';
            case 'stun': return 'stun_ring';
            case 'charge': return 'charge_trail';
            case 'shout': return 'shout_wave';
            case 'whirl': return 'whirlwind_blade';
            case 'portal': return 'portal_beam';
            case 'grayblood': return 'grayblood';
            /* E 类 · particle 素材空白位叠加（程序几何保留回退） */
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

    /** 贴图的世界尺寸（直径）与挂高。素材均为正面视角椭圆环，统一用面向相机的 Sprite，与 2D 屏幕平面绘制观感一致，不做水平贴地透视压扁。 */
    fxLayoutForEffect(type, radius) {
        const r = Math.max(0.12, radius);
        switch (type) {
            case 'nova':
            case 'frost_nova':
            case 'magma_burst':
            case 'fireball_burst':
            case 'lava':
            case 'summon':
            case 'shout':
            case 'whirl':
                return { size: r * 2.1, y: 0.55 };
            case 'portal':
                return { size: r * 1.7, y: 1.25 };
            case 'barrier':
                return { size: r * 2.0, y: 0.75 };
            case 'hit':
            case 'spark':
            case 'claw':
                return { size: r * 1.7, y: 0.7 };
            case 'crit':
                return { size: r * 2.0, y: 0.7 };
            case 'slam':
                return { size: r * 2.1, y: 0.5 };
            case 'death':
            case 'bossDeath':
                return { size: r * 1.9, y: 0.7 };
            case 'slash':
                return { size: r * 2.4, y: 0.72 };
            case 'blood':
                return { size: r * 1.8, y: 0.5 };
            case 'lightning':
                return { size: r * 1.7, y: 0.9 };
            case 'heal':
                return { size: r * 1.6, y: 0.8 };
            case 'block':
                return { size: r * 1.25, y: 0.8 };
            case 'stun':
                return { size: r * 1.4, y: 1.1 };
            case 'charge':
                return { size: r * 1.8, y: 0.6 };
            case 'grayblood':
                return { size: r * 1.9, y: 0.8 };
            case 'pillar':
            case 'levelup':
                return { size: r * 2.2, y: 1.2 };
            case 'blink':
                return { size: r * 2.0, y: 0.5 };
            default:
                return { size: r * 2.0, y: 0.7 };
        }
    }

    /** 取 fx 序列帧纹理（CanvasTexture 缓存）；图片未就绪返回 null，调用方保留程序化回退。 */
    ensureFxFrameTexture(key, frameIndex) {
        const frames = fxFrames(key);
        if (!frames.length) return null;
        const idx = ((frameIndex % frames.length) + frames.length) % frames.length;
        const cacheKey = `${key}:${idx}`;
        const cached = this.fxTexCache.get(cacheKey);
        if (cached) return cached;
        const img = fxImage(key, idx);
        if (!img || !img.complete || img.naturalWidth <= 0) return null;
        const tex = new THREE.CanvasTexture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.userData.shared = true;
        tex.needsUpdate = true;
        this.fxTexCache.set(cacheKey, tex);
        return tex;
    }

    /** 取 ART 图标（状态角标等）的 CanvasTexture 缓存；未就绪返回 null，下一帧再补。 */
    ensureArtTexture(key) {
        const cached = this.artTexCache.get(key);
        if (cached) return cached;
        const img = artImage(key);
        if (!img || !img.complete || img.naturalWidth <= 0) return null;
        const tex = new THREE.CanvasTexture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.userData.shared = true;
        tex.needsUpdate = true;
        this.artTexCache.set(key, tex);
        return tex;
    }

    /**
     * 树冠 billboard 图集懒加载。未就绪返回 null，调用方保留几何回退，下一帧再补贴。
     * 图登记在 dungeonLandscape.js CANOPY_PROP（key → public/terrain/prop/canopy-*.webp）。
     */
    ensureCanopyTexture(key) {
        const cached = this.canopyTexCache.get(key);
        if (cached) return cached;
        const entry = CANOPY_PROP.find((c) => c.key === key);
        if (!entry) return null;
        let img = this.canopyImgCache.get(key);
        if (!img) {
            img = new Image();
            img.src = publicAsset(entry.path);
            this.canopyImgCache.set(key, img);
            return null;
        }
        if (!img.complete || img.naturalWidth <= 0) return null;
        // 经 2D Canvas 中转再建 CanvasTexture：与已验证的程序纹理（glowTexture）同链路，
        // 避免 HTMLImageElement 直传 WebGL 时 alpha 通道被当作不透明、透明区黑底显成黑块。
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        this.canopyTexCache.set(key, tex);
        return tex;
    }

    /** 补贴树冠 billboard 贴图；已就绪则跳过。 */
    applyCanopyMap(sprite) {
        if (!sprite || !sprite.userData.canopyKey || sprite.material.map) return;
        const tex = this.ensureCanopyTexture(sprite.userData.canopyKey);
        if (tex) {
            sprite.material.map = tex;
            sprite.material.needsUpdate = true;
        }
    }

    /**
     * 环境光点动态化：萤火虫 / 余烬 / 魂火做小幅上下漂浮、水平漂移与呼吸明暗。
     * 纯程序变换，不新增节点；lowPower 档关闭，保持静态。
     */
    updateEnvMotes() {
        if (this.lowPower || !this.envMotes || !this.envMotes.length) return;
        const t = this.time;
        for (const m of this.envMotes) {
            const u = m.userData;
            if (!u.basePos) continue;
            const ph = u.phase;
            m.position.y = u.basePos.y + Math.sin(t * u.freq + ph) * u.ampY;
            m.position.x = u.basePos.x + Math.cos(t * u.freq * 0.7 + ph) * u.drift;
            m.position.z = u.basePos.z + Math.sin(t * u.freq * 0.6 + ph) * u.drift;
            const breath = 0.72 + 0.28 * Math.sin(t * u.freq * 1.7 + ph);
            m.material.opacity = u.baseOpacity * breath;
        }
    }

    /**
     * 植被微风摇摆：独立树的冠团与蕨丛 Sprite 做小幅绕轴摆动，树干保持不动。
     * 仅摆冠层不挪根部，幅度极小，不改变遮挡判定；lowPower 档关闭，保持静态。
     */
    updateSway() {
        if (this.lowPower || !this.swayNodes || !this.swayNodes.length) return;
        const t = this.time;
        for (const n of this.swayNodes) {
            const u = n.userData;
            if (!u.baseRot) continue;
            const ph = u.phase;
            n.rotation.z = u.baseRot.z + Math.sin(t * u.freq + ph) * u.amp;
            n.rotation.x = u.baseRot.x + Math.cos(t * u.freq * 0.8 + ph) * u.amp * 0.7;
        }
    }

    /**
     * 地面雾团：贴地柔盘缓慢水平漂移 + 呼吸明暗。NormalBlending 弥合地面，不发光；
     * lowPower 档关闭，保持静态。远景剪影层待 C5 素材就绪后替换。
     */
    updateGroundFog() {
        if (this.lowPower || !this.groundFog || !this.groundFog.length) return;
        const t = this.time;
        for (const f of this.groundFog) {
            const u = f.userData;
            if (!u.basePos) continue;
            const ph = u.phase;
            f.position.x = u.basePos.x + Math.cos(t * u.freq + ph) * u.drift;
            f.position.z = u.basePos.z + Math.sin(t * u.freq * 0.8 + ph) * u.drift;
            f.material.opacity = u.baseOpacity * (0.7 + 0.3 * Math.sin(t * u.freq * 1.6 + ph));
        }
    }

    /** 怪物头顶状态角标：火 / 闪电 / 冰缓三枚，按当前状态水平排列。 */
    ensureBadges(entry) {
        if (entry.badges) return entry.badges;
        const group = new THREE.Group();
        group.position.y = 1.85;
        const defs = [
            ['fire', 'status_fire_burn'],
            ['lightning', 'status_lightning_stun'],
            ['cold', 'status_cold_slow'],
        ];
        const items = {};
        for (const [slot, artKey] of defs) {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                map: null,
                transparent: true,
                depthWrite: false,
                blending: THREE.NormalBlending,
            }));
            sp.userData.artKey = artKey;
            sp.scale.setScalar(0.24);
            sp.visible = false;
            group.add(sp);
            items[slot] = sp;
        }
        entry.group.add(group);
        entry.badges = { group, items };
        return entry.badges;
    }

    updateBadges(entry, m, now) {
        const badges = this.ensureBadges(entry);
        const active = [];
        if (m.burn) active.push(['fire', badges.items.fire]);
        if ((m.disableUntil || 0) > (now || 0)) active.push(['lightning', badges.items.lightning]);
        if ((m.slowUntil || 0) > (now || 0)) active.push(['cold', badges.items.cold]);
        badges.group.visible = active.length > 0;
        const spacing = 0.27;
        active.forEach(([slot, sp], i) => {
            const tex = this.ensureArtTexture(sp.userData.artKey);
            if (tex && sp.material.map !== tex) {
                sp.material.map = tex;
                sp.material.needsUpdate = true;
            }
            sp.visible = true;
            sp.position.set((i - (active.length - 1) / 2) * spacing, 0, 0);
        });
        for (const slot of Object.keys(badges.items)) {
            if (!active.some(([k]) => k === slot)) badges.items[slot].visible = false;
        }
    }

    /** 把身上附着精灵的贴图切到真实 fx 帧；未就绪时保留程序化底图，不阻塞首帧。 */
    applyBodyFxFrame(sprite, fxKey, frameIndex) {
        const tex = this.ensureFxFrameTexture(fxKey, frameIndex);
        if (!tex) return;
        const mat = sprite.material;
        if (mat.map !== tex) {
            mat.map = tex;
            mat.color.setHex(0xffffff);
            mat.needsUpdate = true;
        }
    }

    /** 生成一圈独立火焰 Sprite，调用方负责逐帧更新缩放与透明度。 */
    /** 火焰精灵：先绑程序 flameTexture 回退，标记待换 fx_flame_puff 帧；贴图就绪后由 applyFlamePuffMap 覆盖。 */
    makeFlameSprite(color, opacity, phase = 0) {
        const sprite = this.makeFxSprite(this.flameTexture, color, opacity);
        sprite.userData.flamePuff = true;
        sprite.userData.puffFrame = (((phase % 3) + 3) % 3) | 0;
        return sprite;
    }

    /** 火焰精灵补贴 fx_flame_puff 帧；未就绪保留程序火焰纹理。 */
    applyFlamePuffMap(sprite) {
        if (!sprite || !sprite.userData.flamePuff) return;
        const tex = this.ensureFxFrameTexture('fx_flame_puff', sprite.userData.puffFrame || 0);
        if (tex && sprite.material.map !== tex) {
            sprite.material.map = tex;
            sprite.material.needsUpdate = true;
        }
    }

    /** 电弧星芒精灵补贴 fx_star_spark 帧；未就绪保留 glow 柔光点回退。 */
    applySparkStarMap(sprite) {
        if (!sprite || !sprite.userData.sparkStar) return;
        const frame = Math.floor(sprite.userData.phase || 0) % 2;
        const tex = this.ensureFxFrameTexture('fx_star_spark', frame);
        if (tex && sprite.material.map !== tex) {
            sprite.material.map = tex;
            sprite.material.needsUpdate = true;
        }
    }

    /** 起手喷发柱精灵补贴 fx_muzzle_jet；未就绪保留 glow 柔光点回退。 */
    applyMuzzleJetMap(sprite) {
        if (!sprite || !sprite.userData.muzzleJet) return;
        const tex = this.ensureFxFrameTexture('fx_muzzle_jet', 0);
        if (tex && sprite.material.map !== tex) {
            sprite.material.map = tex;
            sprite.material.needsUpdate = true;
        }
    }

    spawnFlameRing(parent, color, count, radius, size, y = 0.12) {
        const flames = [];
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const flame = this.makeFlameSprite(color, 0.72, i * 1.73);
            flame.userData.angle = angle;
            flame.userData.phase = i * 1.73;
            flame.userData.baseScale = size * (0.72 + (i % 4) * 0.1);
            flame.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
            flame.scale.set(flame.userData.baseScale * 0.58, flame.userData.baseScale * 1.18, 1);
            parent.add(flame);
            flames.push(flame);
        }
        return flames;
    }

    /** 螺旋藤蔓：围绕目标身体的亮绿色丝线，用于棘缚的持续束缚表现。 */
    makeVineMesh(radius, height, turns, thickness, phase) {
        const points = [];
        const segments = 40;
        for (let i = 0; i <= segments; i++) {
            const k = i / segments;
            const angle = phase + k * Math.PI * 2 * turns;
            const r = radius * (0.86 + 0.14 * Math.sin(angle * 2.4 + phase));
            points.push(new THREE.Vector3(Math.cos(angle) * r, 0.08 + k * height, Math.sin(angle) * r));
        }
        const curve = new THREE.CatmullRomCurve3(points);
        const geometry = new THREE.TubeGeometry(curve, 40, thickness, 5, false);
        return new THREE.Mesh(geometry, this.makeFxMaterial('#a8ff8a', 0.9));
    }

    /** 在两点之间放一根薄圆柱，用于折线闪电。 */
    addBeamSegment(group, material, ax, ay, az, bx, by, bz, thickness) {
        const from = new THREE.Vector3(ax, ay, az);
        const to = new THREE.Vector3(bx, by, bz);
        const dir = to.clone().sub(from);
        const len = Math.max(0.01, dir.length());
        const mesh = new THREE.Mesh(this.shared.beam, material);
        mesh.position.copy(from).addScaledVector(dir, 0.5);
        mesh.quaternion.setFromUnitVectors(this.upVec, dir.normalize());
        mesh.scale.set(thickness, len, thickness);
        group.add(mesh);
        return mesh;
    }

    makeFxMaterial(color, opacity = 0.8) {
        return new THREE.MeshBasicMaterial({
            color: cssColor(color, '#ffffff'),
            transparent: true,
            opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
    }

    createEffect(e) {
        const group = new THREE.Group();
        const color = e.color || '#ffffff';
        const mat = this.makeFxMaterial(color, 0.8);
        const radius = (e.radius || 40) * U;
        const type = e.type;
        group.position.set(e.x * U, 0.06, e.y * U);
        let kind = 'ring';
        let mesh = null;
        let parts = null;
        // 纯屏幕层特效：不创建 3D 几何粒子，表层贴图精灵由末尾通用叠加层挂载，overlay 回退路径保留。
        if (type === 'blade_strike') {
            kind = 'none';
        }

        if (type === 'lightning') {
            kind = 'lightning';
            const x2 = ((e.x2 ?? e.x) - e.x) * U;
            const y2 = ((e.y2 ?? e.y) - e.y) * U;
            const from = new THREE.Vector3(0, 1.35, 0);
            const to = new THREE.Vector3(x2, 0.88, y2);
            const flatLen = Math.max(0.01, Math.hypot(x2, y2));
            const perp = new THREE.Vector3(-y2 / flatLen, 0, x2 / flatLen);
            const mats = [];
            const strands = 3;
            for (let s = 0; s < strands; s++) {
                const strandMat = this.makeFxMaterial(s === 0 ? '#ffffff' : color, s === 0 ? 0.95 : 0.7);
                mats.push(strandMat);
                const steps = 8;
                const jitter = flatLen * (s === 0 ? 0.045 : 0.075);
                let prev = from.clone();
                for (let i = 1; i <= steps; i++) {
                    const k = i / steps;
                    const point = from.clone().lerp(to, k);
                    const envelope = Math.sin(Math.PI * k);
                    point.addScaledVector(perp, (Math.random() - 0.5) * jitter * envelope);
                    point.y += (Math.random() - 0.5) * jitter * 0.5 * envelope;
                    this.addBeamSegment(group, strandMat, prev.x, prev.y, prev.z, point.x, point.y, point.z, s === 0 ? 0.065 : 0.11);
                    prev = point;
                }
                this.addBeamSegment(group, strandMat, prev.x, prev.y, prev.z, to.x, to.y, to.z, s === 0 ? 0.06 : 0.1);
                if (s === 1) {
                    // 一条分叉，让雷链更像自然闪电而不是直线光柱。
                    const branchStart = from.clone().lerp(to, 0.48);
                    const branchEnd = branchStart.clone()
                        .addScaledVector(perp, (Math.random() > 0.5 ? 1 : -1) * flatLen * 0.22)
                        .add(new THREE.Vector3(0, 0.18, 0));
                    this.addBeamSegment(group, strandMat, branchStart.x, branchStart.y, branchStart.z, branchEnd.x, branchEnd.y, branchEnd.z, 0.055);
                }
            }
            // 沿闪电路径补辉光与光点，让细长折线在大场景里也清楚可见。
            for (const k of [0.28, 0.58, 0.82]) {
                const pathGlow = this.makeFxSprite(this.glowTexture, color, 0.7);
                pathGlow.position.copy(from.clone().lerp(to, k));
                pathGlow.position.y += 0.12;
                pathGlow.scale.setScalar(k > 0.7 ? 0.85 : 0.55);
                group.add(pathGlow);
                mats.push(pathGlow.material);
            }
            for (let i = 0; i < 10; i++) {
                const k = (i + 0.5) / 10;
                const bead = this.makeFxSprite(this.glowTexture, i % 3 ? color : '#ffffff', 0.9);
                const point = from.clone().lerp(to, k);
                point.addScaledVector(perp, (Math.random() - 0.5) * flatLen * 0.16 * Math.sin(Math.PI * k));
                point.y += (Math.random() - 0.5) * 0.24;
                bead.position.copy(point);
                bead.scale.setScalar(0.28);
                group.add(bead);
                mats.push(bead.material);
            }
            const impact = this.makeFxSprite(this.glowTexture, color, 0.95);
            impact.position.copy(to);
            impact.scale.setScalar(1.15);
            const originGlow = this.makeFxSprite(this.glowTexture, color, 0.7);
            originGlow.position.copy(from);
            originGlow.scale.setScalar(0.65);
            const impactRing = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.8));
            impactRing.rotation.x = -Math.PI / 2;
            impactRing.position.set(to.x, 0.1, to.z);
            impactRing.scale.setScalar(0.55);
            group.add(impact, originGlow, impactRing);
            mats.push(impactRing.material);
            mat.dispose();
            return { group, mat: mats[0], mesh: null, kind, type, radius, born: this.time, color, mats, impact, parts: null };
        } else if (type === 'charge') {
            kind = 'beam';
            mesh = new THREE.Mesh(this.shared.beam, mat);
            const x2 = ((e.x2 ?? e.x) - e.x) * U;
            const y2 = ((e.y2 ?? e.y) - e.y) * U;
            const from = new THREE.Vector3(0, 0.5, 0);
            const to = new THREE.Vector3(x2, 0.5, y2);
            const dir = to.clone().sub(from);
            const len = Math.max(0.01, dir.length());
            mesh.position.copy(from).addScaledVector(dir, 0.5);
            mesh.quaternion.setFromUnitVectors(this.upVec, dir.normalize());
            mesh.scale.set(0.12, len, 0.12);
            group.add(mesh);
        } else if (type === 'pillar') {
            kind = 'pillar';
            mesh = new THREE.Mesh(this.shared.pillar, mat);
            mesh.scale.set(radius, 3.2, radius);
            mesh.position.y = 1.6;
            group.add(mesh);
        } else if (type === 'lava') {
            kind = 'disc';
            mesh = new THREE.Mesh(this.shared.disc, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.scale.setScalar(radius);
            group.add(mesh);
        } else if (type === 'portal') {
            kind = 'portal';
            for (let i = 0; i < 2; i++) {
                const ring = new THREE.Mesh(this.shared.torus, this.makeFxMaterial(color, 0.8));
                ring.rotation.x = Math.PI / 2;
                ring.scale.setScalar(Math.max(0.2, radius * (0.6 + i * 0.25)));
                ring.position.y = 0.1 + i * 0.12;
                group.add(ring);
            }
        } else if (type === 'fireball_burst') {
            kind = 'fire_burst';
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.95));
            ring.rotation.x = -Math.PI / 2;
            ring.scale.setScalar(Math.max(0.12, radius * 0.35));
            const disc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial('#ff5a22', 0.6));
            disc.rotation.x = -Math.PI / 2;
            disc.scale.setScalar(Math.max(0.15, radius * 0.9));
            const flash = new THREE.Mesh(this.shared.sphere, this.makeFxMaterial('#fff6d2', 0.95));
            flash.position.y = Math.max(0.2, radius * 0.32);
            flash.scale.setScalar(Math.max(0.16, radius * 0.34));
            const flames = this.spawnFlameRing(group, color, 16, Math.max(0.3, radius * 0.5), Math.max(0.25, radius * 0.9), 0.12);
            const embers = [];
            for (let i = 0; i < 12; i++) {
                const ember = this.makeFxSprite(this.glowTexture, i % 3 ? '#ffb85a' : '#fff0c0', 0.9);
                ember.userData.angle = Math.random() * Math.PI * 2;
                ember.userData.dist = radius * (0.35 + Math.random() * 0.9);
                ember.userData.rise = 0.3 + Math.random() * 0.8;
                ember.scale.set(0.09, 0.16, 1);
                group.add(ember);
                embers.push(ember);
            }
            group.add(ring, disc, flash);
            parts = { ring, disc, flash, flames, embers };
        } else if (type === 'frost_nova') {
            kind = 'frost_burst';
            const spin = new THREE.Group();
            spin.rotation.x = -Math.PI / 2;
            const disc = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
                map: this.vortexTexture,
                color: '#bfeaff',
                transparent: true,
                opacity: 0.6,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            }));
            spin.add(disc);
            const ring1 = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.95));
            const ring2 = new THREE.Mesh(this.shared.ring, this.makeFxMaterial('#eaf9ff', 0.6));
            ring1.rotation.x = -Math.PI / 2;
            ring2.rotation.x = -Math.PI / 2;
            const shards = [];
            for (let i = 0; i < 12; i++) {
                const shard = new THREE.Mesh(this.shared.shard, this.makeFxMaterial(i % 2 ? '#dff4ff' : color, 0.92));
                const angle = (i / 12) * Math.PI * 2;
                shard.userData.angle = angle;
                shard.scale.set(0.07, 0.55 + (i % 3) * 0.12, 0.07);
                shard.rotation.z = Math.sin(angle) * 0.35;
                shard.rotation.x = Math.cos(angle) * 0.35;
                group.add(shard);
                shards.push(shard);
            }
            group.add(spin, ring1, ring2);
            parts = { spin, disc, ring1, ring2, shards };
        } else if (type === 'blizzard_ground') {
            kind = 'blizzard_ground';
            // 地面冰霜底盘：半透明淡蓝白 additive 铺在目标区域。
            const disc = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
                color: '#8fcff0', transparent: true, opacity: 0.1,
                blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
            }));
            disc.rotation.x = -Math.PI / 2;
            disc.scale.setScalar(Math.max(0.2, radius));
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial('#bfeaff', 0.3));
            ring.rotation.x = -Math.PI / 2;
            // 放射碎裂冰裂纹：细 box 从中心向外，长度随生长阶段外扩。
            const cracks = [];
            const crackCount = 9;
            for (let i = 0; i < crackCount; i++) {
                const a = (i / crackCount) * Math.PI * 2 + (i % 3) * 0.12;
                const crack = new THREE.Mesh(this.shared.box, this.makeFxMaterial('#dff2ff', 0.4));
                crack.userData.angle = a;
                crack.userData.len = radius * (0.55 + (i % 3) * 0.16);
                crack.scale.set(0.035, 0.02, crack.userData.len);
                crack.rotation.y = -a;
                crack.position.y = 0.04;
                group.add(crack);
                cracks.push(crack);
            }
            group.add(disc, ring);
            parts = { disc, ring, cracks };
        } else if (type === 'ice_shard') {
            kind = 'ice_shard';
            // 单片坠落冰片：锥冰棱 + 落地雪雾点；垂直下坠动画在 syncEffects 里驱动。
            const shard = new THREE.Mesh(this.shared.shard, this.makeFxMaterial('#7cc8ff', 0.55));
            const s = Math.max(0.06, radius * 0.5);
            shard.scale.set(s * 0.55, s * 2.6, s * 0.55);
            shard.userData.seed = e.seed || 0;
            const puff = new THREE.Mesh(this.shared.sphere, this.makeFxMaterial('#9fd8ff', 0.6));
            puff.scale.setScalar(0.05);
            group.add(shard, puff);
            parts = { shard, puff };
        } else if (type === 'magma_burst') {
            kind = 'magma_burst';
            const disc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial('#5a1c0a', 0.55));
            disc.rotation.x = -Math.PI / 2;
            disc.scale.setScalar(Math.max(0.2, radius * 1.05));
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.95));
            ring.rotation.x = -Math.PI / 2;
            const pillar = new THREE.Mesh(this.shared.pillar, this.makeFxMaterial('#ff7a3c', 0.5));
            pillar.position.y = 1.4;
            const flames = this.spawnFlameRing(group, color, 20, Math.max(0.3, radius * 0.48), Math.max(0.3, radius * 1.05), 0.12);
            const column = [];
            for (let i = 0; i < 8; i++) {
                const flame = this.makeFlameSprite(i % 2 ? '#ffb050' : color, 0.8, i * 1.73);
                flame.userData.angle = Math.random() * Math.PI * 2;
                flame.userData.offset = Math.random();
                flame.userData.phase = Math.random() * 6.28;
                group.add(flame);
                column.push(flame);
            }
            const embers = [];
            for (let i = 0; i < 14; i++) {
                const ember = this.makeFxSprite(this.glowTexture, '#ffcf7a', 0.9);
                ember.userData.angle = Math.random() * Math.PI * 2;
                ember.userData.dist = radius * (0.3 + Math.random());
                ember.userData.rise = 0.6 + Math.random() * 1.1;
                ember.scale.set(0.1, 0.18, 1);
                group.add(ember);
                embers.push(ember);
            }
            group.add(disc, ring, pillar);
            parts = { disc, ring, pillar, flames, column, embers };
        } else if (type === 'thorns') {
            kind = 'thorn_burst';
            const glowDisc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial(color, 0.25));
            glowDisc.rotation.x = -Math.PI / 2;
            glowDisc.scale.setScalar(Math.max(0.25, radius));
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial('#c8ff9a', 0.9));
            ring.rotation.x = -Math.PI / 2;
            const spikes = [];
            for (let i = 0; i < 12; i++) {
                const spike = new THREE.Mesh(this.shared.shard, this.makeFxMaterial(i % 2 ? '#c8ff9a' : color, 0.95));
                const angle = (i / 12) * Math.PI * 2 + (i % 3) * 0.2;
                spike.userData.angle = angle;
                spike.userData.baseScale = 0.7 + (i % 4) * 0.16;
                spike.scale.set(0.12, 0.8 * spike.userData.baseScale, 0.12);
                spike.rotation.z = Math.sin(angle) * 0.4;
                spike.rotation.x = Math.cos(angle) * 0.4;
                group.add(spike);
                spikes.push(spike);
            }
            const vines = [];
            for (let i = 0; i < 4; i++) {
                const vine = this.makeVineMesh(Math.max(0.25, radius * 0.55), 1.3, 1.3, 0.045, i * 1.57);
                vine.userData.phase = i * 1.57;
                group.add(vine);
                vines.push(vine);
            }
            group.add(glowDisc, ring);
            parts = { glowDisc, ring, spikes, vines };
        } else if (type === 'holy_fire') {
            kind = 'flame_ring';
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.85));
            ring.rotation.x = -Math.PI / 2;
            const disc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial(color, 0.18));
            disc.rotation.x = -Math.PI / 2;
            const flames = this.spawnFlameRing(group, color, 24, Math.max(0.3, radius * 0.62), Math.max(0.28, radius * 0.52), 0.12);
            group.add(ring, disc);
            parts = { ring, disc, flames };
        } else if (type === 'aura_cold') {
            kind = 'aura_cold';
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.8));
            ring.rotation.x = -Math.PI / 2;
            const disc = new THREE.Mesh(this.shared.disc, this.makeFxMaterial(color, 0.22));
            disc.rotation.x = -Math.PI / 2;
            // 飘舞雪花：绕圈分布的小亮点，sync 里缓慢环行并上下浮动。
            const flakes = [];
            const flakeCount = 12;
            for (let i = 0; i < flakeCount; i++) {
                const f = new THREE.Mesh(this.shared.sphere, this.makeFxMaterial('#eaf9ff', 0.85));
                const a = (i / flakeCount) * Math.PI * 2;
                f.userData.angle = a;
                f.userData.phase = i * 1.31;
                const rr = radius * (0.55 + (i % 3) * 0.16);
                f.position.set(Math.cos(a) * rr, 0.3, Math.sin(a) * rr);
                f.scale.setScalar(0.12);
                group.add(f);
                flakes.push(f);
            }
            group.add(ring, disc);
            parts = { ring, disc, flakes };
        } else if (type === 'aura_light') {
            kind = 'aura_light';
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial(color, 0.6));
            ring.rotation.x = -Math.PI / 2;
            // 断续折线：8 段细 beam 围成八边形，sync 里分段明灭模拟电流绕行。
            const arcs = [];
            const segCount = 8;
            for (let i = 0; i < segCount; i++) {
                const a0 = (i / segCount) * Math.PI * 2;
                const a1 = ((i + 1) / segCount) * Math.PI * 2;
                const rr = radius * 0.8;
                const segMat = this.makeFxMaterial('#fff3a8', 0.9);
                const seg = this.addBeamSegment(group, segMat,
                    Math.cos(a0) * rr, 0.25, Math.sin(a0) * rr,
                    Math.cos(a1) * rr, 0.25, Math.sin(a1) * rr, 0.05);
                seg.userData.phase = i;
                arcs.push(seg);
            }
            // 电火花：绕圈分布的星芒精灵，sync 里按相位随机明灭并补贴 fx_star_spark 贴图。
            const sparks = [];
            for (let i = 0; i < 6; i++) {
                const s = this.makeFxSprite(this.glowTexture, '#ffffff', 0.9);
                s.userData.angle = (i / 6) * Math.PI * 2;
                s.userData.phase = i * 2.1;
                s.userData.sparkStar = true;
                s.scale.setScalar(0.1);
                group.add(s);
                sparks.push(s);
            }
            group.add(ring);
            parts = { ring, arcs, sparks };
        } else if (type === 'barrier') {
            kind = 'barrier';
            const base = Math.max(1.15, radius * 1.75);
            const dome = new THREE.Mesh(this.shared.dome, new THREE.MeshBasicMaterial({
                map: this.shieldTexture,
                color: '#ffe9a8',
                transparent: true,
                opacity: 0.65,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            }));
            dome.scale.set(base * 0.7, base * 0.86, base * 0.7);
            dome.position.y = base * 0.64;
            const ringA = new THREE.Mesh(this.shared.torus, this.makeFxMaterial('#fff6cc', 0.9));
            ringA.rotation.x = Math.PI / 2;
            ringA.position.y = 0.18;
            ringA.scale.setScalar(base * 0.85);
            const ringB = ringA.clone();
            ringB.material = ringA.material.clone();
            ringB.position.y = base * 1.25;
            ringB.scale.setScalar(base * 0.62);
            const flash = new THREE.Mesh(this.shared.sphere, this.makeFxMaterial('#fffbe8', 0.8));
            flash.position.y = base * 0.7;
            flash.scale.setScalar(base * 0.3);
            group.add(dome, ringA, ringB, flash);
            parts = { dome, ringA, ringB, flash, base };
        } else if (type === 'bloodlust') {
            kind = 'blood_burst';
            const ring = new THREE.Mesh(this.shared.ring, this.makeFxMaterial('#ff3524', 0.9));
            ring.rotation.x = -Math.PI / 2;
            const shell = new THREE.Mesh(this.shared.sphere, this.makeFxMaterial('#ff2f1e', 0.45));
            shell.scale.set(0.9, 1.3, 0.9);
            shell.position.y = 1.0;
            const drops = [];
            for (let i = 0; i < 16; i++) {
                const drop = this.makeFxSprite(this.glowTexture, i % 3 ? '#ff3524' : '#ff7a5a', 0.85);
                drop.userData.angle = Math.random() * Math.PI * 2;
                drop.userData.dist = 0.45 + Math.random() * 0.5;
                drop.userData.rise = 0.6 + Math.random() * 1.2;
                drop.scale.set(0.1, 0.24, 1);
                group.add(drop);
                drops.push(drop);
            }
            group.add(ring, shell);
            parts = { ring, shell, drops };
        } else if (type === 'whirl') {
            kind = 'whirl_storm';
            const spin = new THREE.Group();
            spin.rotation.x = -Math.PI / 2;
            const disc = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
                map: this.vortexTexture,
                color: '#ff6b4a',
                transparent: true,
                opacity: 0.6,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            }));
            spin.add(disc);
            group.add(spin);
            parts = { spin, disc };
        } else if (type === 'slash') {
            // 刀光改用美术贴图精灵（fxSprite）表现，不再生成程序化环形面片。
            kind = 'slash';
        } else if (type === 'axe_sweep') {
            // 狂战斧横扫：一道斧风沿朝向向前飞过，刀光从小到大留下整条路径，末端展开到分裂范围。
            kind = 'axe_sweep';
            const length = (e.length || radius / U) * U;
            const holder = new THREE.Group();
            holder.rotation.y = -(e.angle || 0);
            // 末端斧面：锥形几何顶点在起点，朝前方展开到分裂范围；推进过半后才显现。
            const fanArc = Math.max(0.2, Math.min(Math.PI * 2, e.arc || 1.1));
            const fan = new THREE.Mesh(new THREE.CircleGeometry(1, 40, -fanArc / 2, fanArc), this.makeFxMaterial(color, 0.22));
            fan.rotation.x = -Math.PI / 2;
            fan.visible = false;
            fan.scale.setScalar(0.2);
            holder.add(fan);
            // 单道主刀光：沿玩家正对方向向前飞过。
            const head = this.makeFxSprite(null, color, 0.95);
            head.material.depthTest = false;
            head.renderOrder = 11;
            head.position.set(0, 0.72, 0);
            head.visible = false;
            holder.add(head);
            group.add(holder);
            parts = { holder, fan, head, length };
        } else if (type === 'inferno_cone') {
            // 地狱火锥形伤害区域：顶点在玩家，朝朝向展开，射程/半角与伤害判定一致。
            kind = 'inferno_cone';
            const half = e.coneHalf || (32 * Math.PI / 180);
            const holder = new THREE.Group();
            holder.rotation.y = -(e.angle || 0);
            mesh = new THREE.Mesh(this.shared.cone, mat);
            mat.opacity = 0.26;
            mesh.rotation.x = -Math.PI / 2;
            mesh.scale.setScalar(Math.max(0.2, radius));
            holder.add(mesh);
            // 扇形内火焰：沿张角射线分层，从玩家脚下向射程前缘循环涌出。
            const flames = [];
            const rays = 5;
            const per = 4;
            const count = rays * per;
            for (let i = 0; i < count; i++) {
                const ri = i % rays;
                const pi = Math.floor(i / rays);
                const a = -half + (2 * half) * (rays === 1 ? 0.5 : ri / (rays - 1));
                const phase = (((i / count) + pi * 0.31) % 1 + 1) % 1;
                const flameColor = i % 3 === 0 ? '#fff0c0' : (i % 3 === 1 ? '#ffb050' : color);
                const f = this.makeFlameSprite(flameColor, 0.8, i * 1.73);
                f.userData.angle = a;
                f.userData.phase = phase;
                f.userData.baseScale = Math.max(0.18, radius * 0.12 * (0.8 + 0.3 * (ri % 2)));
                holder.add(f);
                flames.push(f);
            }
            group.add(holder);
            parts = { holder, mesh, flames };
        } else {
            mesh = new THREE.Mesh(this.shared.ring, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.scale.setScalar(Math.max(0.1, radius));
            group.add(mesh);
            if (type === 'hit' || type === 'spark' || type === 'claw') {
                kind = 'burst';
                for (let i = 0; i < 6; i++) {
                    const dot = new THREE.Mesh(this.shared.sphere, this.makeFxMaterial(color, 0.9));
                    const a = (i / 6) * Math.PI * 2;
                    dot.scale.setScalar(Math.max(0.03, radius * 0.12));
                    dot.position.set(Math.cos(a) * radius * 0.3, 0.16 + Math.sin(a * 3) * 0.08, Math.sin(a) * radius * 0.3);
                    group.add(dot);
                }
            }
        }
        // C 类真实贴图叠加层：程序化底光保留，贴图就绪后叠在上面；未就绪时回退现状。
        let fxSprite = null;
        const fxKey = this.fxKeyForEffect(type, color);
        if (fxKey) {
            const layout = this.fxLayoutForEffect(type, radius);
            // 刀光 / 元素贴图按特效色染色（灰白底贴图乘色贴合元素配色）；其余贴图保留原色。
            const tintTypes = ['slash', 'holy_fire', 'blizzard_ground', 'aura_cold', 'aura', 'inferno_cone', 'aura_light', 'bloodlust', 'blink', 'levelup', 'pillar', 'blade_strike', 'thorns'];
            const spriteColor = tintTypes.includes(type) ? color : '#ffffff';
            fxSprite = this.makeFxSprite(null, spriteColor, 0.9);
            fxSprite.material.depthTest = false;   // 不被地面 / 模型遮挡，完整显示在镜头前
            fxSprite.renderOrder = 10;
            fxSprite.userData.fxKey = fxKey;
            fxSprite.userData.size = layout.size;
            fxSprite.userData.angle = e.angle || 0;
            fxSprite.position.y = layout.y;
            fxSprite.scale.setScalar(layout.size);
            fxSprite.visible = false;
            group.add(fxSprite);
        }
        // 起手喷发柱：pillar / levelup 起手阶段叠加 fx_muzzle_jet 精灵，未就绪保留 glow 回退。
        let muzzle = null;
        if (type === 'pillar' || type === 'levelup') {
            muzzle = this.makeFxSprite(this.glowTexture, color, 0.9);
            muzzle.userData.muzzleJet = true;
            muzzle.material.depthTest = false;
            muzzle.renderOrder = 11;
            muzzle.position.y = 0.7;
            muzzle.scale.set(radius * 1.1, radius * 1.5, 1);
            muzzle.visible = false;
            group.add(muzzle);
            parts = parts || {};
            parts.muzzle = muzzle;
        }
        this.fxGroup.add(group);
        const mainMat = parts?.ring?.material || parts?.ringA?.material || parts?.ring1?.material || mat;
        if (mainMat !== mat) mat.dispose();
        return { group, mat: mainMat, mesh, kind, type, radius, born: this.time, color, parts, mats: null, impact: null, fxSprite, fxKey, muzzle, coneHalf: e.coneHalf || 0, ttlMs: e.maxTtl || 600 };
    }

    syncEffects(run) {
        const seen = this.scratchSeen();
        for (const e of run.effects) {
            seen.add(e.id);
            let entry = this.effects.get(e.id);
            if (!entry) {
                entry = this.createEffect(e);
                this.effects.set(e.id, entry);
            }
            const t = Math.max(0, Math.min(1, e.maxTtl ? e.ttl / e.maxTtl : 1));
            const fade = Math.min(1, t * 1.5);
            entry.mat.opacity = fade * 0.82;
            entry.group.position.set(e.x * U, 0.06, e.y * U);
            if (entry.kind === 'pillar') {
                entry.mesh.scale.set(entry.radius, 3.2 * (1.1 - t * 0.2), entry.radius);
            } else if (entry.kind === 'disc') {
                const s = entry.radius * (1.15 - t * 0.45);
                entry.mesh.scale.setScalar(s);
            } else if (entry.kind === 'portal') {
                for (let i = 0; i < entry.group.children.length; i++) {
                    const ring = entry.group.children[i];
                    ring.rotation.z = this.time * 0.002 + i * 1.3;
                    ring.scale.setScalar(Math.max(0.15, entry.radius * (0.55 + (1 - t) * 0.8) * (1 + i * 0.25)));
                }
            } else if (entry.kind === 'beam') {
                entry.mat.opacity = t;
            } else if (entry.kind === 'axe_sweep') {
                const { holder, fan, head, length } = entry.parts;
                holder.rotation.y = -(e.angle || 0);
                // 进度按渲染时钟自推进（避免世界层 ttl 快照链路影响动画），0→1 向前飞过。
                const p = Math.min(1, Math.max(0, (this.time - entry.born) / (entry.ttlMs || 600)));
                // 末端斧面：推进过半后展开到分裂范围。
                const fp = Math.min(1, Math.max(0, (p - 0.55) / 0.45));
                fan.visible = fp > 0.02;
                fan.scale.setScalar(Math.max(0.2, entry.radius * fp));
                fan.material.opacity = fade * 0.3 * fp;
                // 单道主刀光：沿正对方向向前，尺寸随推进放大。
                const sweepRot = -(e.angle || 0) - Math.PI / 2;
                const frameCount = fxFrames('slash').length || 1;
                const htex = this.ensureFxFrameTexture('slash', Math.floor((1 - p) * frameCount) % frameCount);
                if (htex && head.material.map !== htex) { head.material.map = htex; head.material.needsUpdate = true; }
                head.visible = !!htex;
                head.position.x = length * p;
                const hs = entry.radius * (0.7 + 1.3 * p);
                head.scale.set(hs, hs, 1);
                head.material.opacity = fade * 0.95;
                head.material.rotation = sweepRot;
            } else if (entry.kind === 'inferno_cone') {
                entry.parts.holder.rotation.y = -(e.angle || 0);
                entry.parts.mesh.scale.setScalar(Math.max(0.2, entry.radius));
                entry.mat.opacity = fade * 0.26;
                for (const f of entry.parts.flames) {
                    // 相位 0→1：从顶点向射程前缘涌出，到前缘淡出；约 0.4s 一波。
                    const p = ((this.time * 0.0025 + f.userData.phase) % 1 + 1) % 1;
                    const r = entry.radius * (0.12 + 0.88 * p);
                    const a = f.userData.angle;
                    f.position.set(
                        Math.cos(a) * r,
                        0.26 + p * 0.68 + 0.06 * Math.sin(this.time * 0.02 + f.userData.phase * 6),
                        Math.sin(a) * r,
                    );
                    const flick = 0.8 + 0.2 * Math.sin(this.time * 0.02 + f.userData.phase * 7);
                    const s = f.userData.baseScale * (0.7 + p * 0.7) * flick;
                    f.scale.set(s, s * 1.5, 1);
                    f.material.opacity = fade * Math.sin(p * Math.PI) * 0.85;
                }
            } else if (entry.kind === 'lightning') {
                // 闪电是一次瞬时放电：前段保持明亮，后段快速衰减，避免像持续光柱一样久留。
                const decay = Math.min(1, t * 2.6);
                const flick = 0.62 + 0.38 * Math.sin(this.time * 0.08);
                for (let i = 0; i < entry.mats.length; i++) {
                    const pulse = 0.55 + 0.45 * Math.sin(this.time * 0.09 + i * 2.1);
                    entry.mats[i].opacity = Math.max(0, decay * pulse);
                }
                if (entry.impact) {
                    entry.impact.material.opacity = decay * flick;
                    entry.impact.scale.setScalar(0.45 + decay * 0.4);
                }
            } else if (entry.kind === 'fire_burst') {
                const p = 1 - t;
                const grow = Math.min(1, p * 2.3);
                const parts = entry.parts;
                parts.ring.scale.setScalar(Math.max(0.12, entry.radius * (0.3 + grow * 1.05)));
                parts.ring.material.opacity = t * 0.8;
                parts.disc.scale.setScalar(Math.max(0.15, entry.radius * (0.85 + grow * 0.35)));
                parts.disc.material.opacity = t * 0.45;
                parts.flash.scale.setScalar(Math.max(0.12, entry.radius * (0.3 + grow * 0.15)));
                parts.flash.material.opacity = t * t * 0.9;
                const ringR = entry.radius * (0.35 + grow * 0.72);
                for (let i = 0; i < parts.flames.length; i++) {
                    const flame = parts.flames[i];
                    const phase = flame.userData.phase;
                    const flick = 0.8 + 0.2 * Math.sin(this.time * 0.02 + phase);
                    const angle = flame.userData.angle + grow * 0.55;
                    flame.position.set(Math.cos(angle) * ringR, 0.12 + grow * 0.45 + 0.05 * flick, Math.sin(angle) * ringR);
                    flame.scale.set(flame.userData.baseScale * 0.6 * flick, flame.userData.baseScale * 1.25 * flick, 1);
                    flame.material.opacity = t * (0.55 + 0.3 * flick);
                }
                for (const ember of parts.embers) {
                    const r = ember.userData.dist * (0.5 + grow * 1.15);
                    ember.position.set(Math.cos(ember.userData.angle) * r, 0.1 + grow * ember.userData.rise, Math.sin(ember.userData.angle) * r);
                    ember.material.opacity = t * 0.9;
                }
            } else if (entry.kind === 'frost_burst') {
                const p = 1 - t;
                const grow = Math.min(1, p * 2.2);
                const parts = entry.parts;
                parts.spin.scale.setScalar(Math.max(0.2, entry.radius * (0.55 + grow * 0.5)));
                parts.disc.rotation.z = this.time * 0.0024;
                parts.disc.material.opacity = t * 0.5;
                parts.ring1.scale.setScalar(Math.max(0.15, entry.radius * (0.2 + grow * 1.15)));
                parts.ring1.material.opacity = t * 0.85;
                parts.ring2.scale.setScalar(Math.max(0.12, entry.radius * (0.1 + grow * 0.85)));
                parts.ring2.material.opacity = t * 0.5;
                for (let i = 0; i < parts.shards.length; i++) {
                    const shard = parts.shards[i];
                    const r = entry.radius * (0.35 + grow * 0.88);
                    shard.position.set(Math.cos(shard.userData.angle) * r, 0.12 + grow * 0.85, Math.sin(shard.userData.angle) * r);
                    const h = (0.55 + (i % 3) * 0.12) * (1 - grow * 0.45);
                    shard.scale.set(0.07, h, 0.07);
                    shard.material.opacity = t * 0.9;
                }
            } else if (entry.kind === 'blizzard_ground') {
                const p = 1 - t;
                const grow = Math.min(1, p * 2);
                const parts = entry.parts;
                const breathe = 1 + Math.sin(this.time * 0.004 + entry.radius) * 0.04;
                parts.disc.scale.setScalar(Math.max(0.2, entry.radius * breathe));
                parts.disc.material.opacity = t * 0.1;
                parts.ring.scale.setScalar(Math.max(0.15, entry.radius * (0.7 + grow * 0.35)));
                parts.ring.material.opacity = t * 0.3;
                for (const crack of parts.cracks) {
                    const len = crack.userData.len * (0.4 + grow * 0.6);
                    crack.scale.set(0.03, 0.02, len);
                    crack.position.x = Math.cos(crack.userData.angle) * len * 0.5;
                    crack.position.z = Math.sin(crack.userData.angle) * len * 0.5;
                    crack.material.opacity = t * 0.4;
                }
            } else if (entry.kind === 'ice_shard') {
                const parts = entry.parts;
                const fall = Math.min(1, (1 - t) * 1.25);
                const high = 3.8;
                parts.shard.position.y = high * (1 - fall) + 0.1;
                parts.shard.rotation.y = parts.shard.userData.seed;
                parts.shard.rotation.x = 0.25;
                parts.shard.material.opacity = Math.min(1, t * 2.2) * 0.55;
                // 落地雪雾：砸到地面后短暂扩散闪白。
                const land = Math.max(0, (fall - 0.72) / 0.28);
                parts.puff.scale.setScalar(0.05 + land * 0.22);
                parts.puff.material.opacity = land * t * 0.6;
            } else if (entry.kind === 'magma_burst') {
                const p = 1 - t;
                const grow = Math.min(1, p * 2.2);
                const parts = entry.parts;
                parts.disc.scale.setScalar(Math.max(0.2, entry.radius * (1.0 + grow * 0.16)));
                parts.disc.material.opacity = t * 0.4;
                parts.ring.scale.setScalar(Math.max(0.15, entry.radius * (0.25 + grow * 1.2)));
                parts.ring.material.opacity = t * 0.9;
                parts.pillar.scale.set(entry.radius * 0.38 * (1 - grow * 0.45), 2.8 * (0.75 + grow * 0.35), entry.radius * 0.38 * (1 - grow * 0.45));
                parts.pillar.material.opacity = t * 0.5;
                const ringR = entry.radius * (0.35 + grow * 0.6);
                for (const flame of parts.flames) {
                    const flick = 0.8 + 0.2 * Math.sin(this.time * 0.018 + flame.userData.phase);
                    const angle = flame.userData.angle + grow * 0.4;
                    flame.position.set(Math.cos(angle) * ringR, 0.12 + grow * 0.55 + 0.05 * flick, Math.sin(angle) * ringR);
                    flame.scale.set(flame.userData.baseScale * 0.62 * flick, flame.userData.baseScale * 1.3 * flick, 1);
                    flame.material.opacity = t * (0.55 + 0.3 * flick);
                }
                for (const flame of parts.column) {
                    const phase = ((grow * 1.5 + flame.userData.offset) % 1 + 1) % 1;
                    const angle = flame.userData.angle + this.time * 0.001;
                    const r = entry.radius * 0.2 * (0.4 + flame.userData.offset);
                    flame.position.set(Math.cos(angle) * r, 0.18 + phase * 2.3, Math.sin(angle) * r);
                    const flick = 0.8 + 0.2 * Math.sin(this.time * 0.02 + flame.userData.phase);
                    flame.scale.set(0.38 * flick, 0.8 * flick, 1);
                    flame.material.opacity = t * Math.sin(phase * Math.PI) * 0.85;
                }
                for (const ember of parts.embers) {
                    const r = ember.userData.dist * (0.5 + grow * 1.1);
                    ember.position.set(Math.cos(ember.userData.angle) * r, 0.1 + grow * ember.userData.rise, Math.sin(ember.userData.angle) * r);
                    ember.material.opacity = t * 0.85;
                }
            } else if (entry.kind === 'thorn_burst') {
                const p = 1 - t;
                const grow = Math.min(1, p * 2.4);
                const parts = entry.parts;
                parts.glowDisc.scale.setScalar(Math.max(0.25, entry.radius * (0.9 + grow * 0.25)));
                parts.glowDisc.material.opacity = t * 0.2;
                parts.ring.scale.setScalar(Math.max(0.15, entry.radius * (0.3 + grow * 1.0)));
                parts.ring.material.opacity = t * 0.8;
                for (let i = 0; i < parts.spikes.length; i++) {
                    const spike = parts.spikes[i];
                    const r = entry.radius * (0.32 + grow * 0.62);
                    spike.position.set(Math.cos(spike.userData.angle) * r, 0.08, Math.sin(spike.userData.angle) * r);
                    spike.scale.set(0.12, spike.userData.baseScale * (0.35 + grow * 0.9), 0.12);
                    spike.material.opacity = t * 0.95;
                }
                for (let i = 0; i < parts.vines.length; i++) {
                    const vine = parts.vines[i];
                    vine.rotation.y = this.time * 0.0016 * (i % 2 ? -1 : 1);
                    vine.scale.setScalar(0.82 + grow * 0.28);
                    vine.material.opacity = t * 0.85;
                }
            } else if (entry.kind === 'flame_ring') {
                const p = 1 - t;
                const grow = Math.min(1, p * 2.0);
                const parts = entry.parts;
                const r = entry.radius * (0.62 + grow * 0.42);
                parts.ring.scale.setScalar(Math.max(0.15, r));
                parts.ring.material.opacity = t * 0.62;
                parts.disc.scale.setScalar(Math.max(0.15, r));
                parts.disc.material.opacity = t * 0.14;
                for (const flame of parts.flames) {
                    const phase = flame.userData.phase;
                    const flick = 0.76 + 0.2 * Math.sin(this.time * 0.014 + phase) + 0.08 * Math.sin(this.time * 0.031 + phase * 1.4);
                    const angle = flame.userData.angle + grow * 0.16;
                    const fr = r * (0.99 + 0.025 * Math.sin(this.time * 0.008 + phase));
                    flame.position.set(Math.cos(angle) * fr, 0.1 + grow * 0.3 + 0.05 * flick, Math.sin(angle) * fr);
                    flame.scale.set(flame.userData.baseScale * 0.6 * flick, flame.userData.baseScale * 1.28 * flick, 1);
                    flame.material.opacity = t * (0.58 + 0.32 * flick);
                }
            } else if (entry.kind === 'aura_cold') {
                const parts = entry.parts;
                parts.ring.scale.setScalar(Math.max(0.15, entry.radius));
                parts.ring.material.opacity = t * 0.7;
                parts.disc.scale.setScalar(Math.max(0.15, entry.radius));
                parts.disc.material.opacity = t * 0.22;
                for (const f of parts.flakes) {
                    const a = f.userData.angle + this.time * 0.0012;
                    const rr = entry.radius * (0.55 + Math.sin(f.userData.phase) * 0.16);
                    f.position.set(Math.cos(a) * rr, 0.3 + Math.sin(this.time * 0.003 + f.userData.phase) * 0.18, Math.sin(a) * rr);
                    f.material.opacity = t * (0.6 + 0.3 * Math.sin(this.time * 0.004 + f.userData.phase));
                }
            } else if (entry.kind === 'aura_light') {
                const parts = entry.parts;
                parts.ring.scale.setScalar(Math.max(0.15, entry.radius));
                parts.ring.material.opacity = t * 0.4;
                // 折线分段按相位交替明灭，模拟电流沿环绕行。
                for (const seg of parts.arcs) {
                    const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.012 - seg.userData.phase * 1.1);
                    seg.material.opacity = t * (0.35 + 0.55 * pulse);
                }
                const spin = this.time * 0.002;
                for (const s of parts.sparks) {
                    const a = s.userData.angle + spin;
                    const rr = entry.radius * 0.8;
                    s.position.set(Math.cos(a) * rr, 0.3, Math.sin(a) * rr);
                    const flash = Math.max(0, Math.sin(this.time * 0.01 + s.userData.phase));
                    s.material.opacity = t * flash;
                    s.scale.setScalar(0.08 + flash * 0.07);
                    this.applySparkStarMap(s);
                }
            } else if (entry.kind === 'barrier') {
                const p = 1 - t;
                const parts = entry.parts;
                const sf = 0.62 + p * 0.46;
                parts.dome.scale.set(parts.base * 0.7 * sf, parts.base * 0.86 * sf, parts.base * 0.7 * sf);
                parts.dome.rotation.y = this.time * 0.0012;
                parts.dome.material.opacity = t * 0.52;
                parts.ringA.rotation.z = this.time * 0.003;
                parts.ringA.scale.setScalar(parts.base * 0.85 * sf);
                parts.ringA.material.opacity = t * 0.85;
                parts.ringB.rotation.z = -this.time * 0.0037;
                parts.ringB.scale.setScalar(parts.base * 0.62 * sf);
                parts.ringB.material.opacity = t * 0.6;
                parts.flash.scale.setScalar(parts.base * (0.3 + p * 0.18));
                parts.flash.material.opacity = t * t * 0.75;
            } else if (entry.kind === 'blood_burst') {
                const p = 1 - t;
                const parts = entry.parts;
                parts.ring.scale.setScalar(Math.max(0.15, entry.radius * (0.3 + p * 1.05)));
                parts.ring.material.opacity = t * 0.82;
                parts.shell.scale.set(1.0 + p * 0.3, 1.4 + p * 0.3, 1.0 + p * 0.3);
                parts.shell.material.opacity = t * 0.3;
                for (const drop of parts.drops) {
                    const r = drop.userData.dist * (0.55 + p * 0.9);
                    drop.position.set(Math.cos(drop.userData.angle) * r, 0.15 + p * drop.userData.rise, Math.sin(drop.userData.angle) * r);
                    drop.material.opacity = t * 0.8;
                }
            } else if (entry.kind === 'whirl_storm') {
                const p = 1 - t;
                const parts = entry.parts;
                parts.spin.scale.setScalar(Math.max(0.3, entry.radius * (0.72 + p * 0.42)));
                parts.disc.rotation.z = this.time * 0.02;
                parts.disc.material.opacity = t * 0.8;
            } else if (entry.kind === 'burst') {
                entry.mesh.scale.setScalar(Math.max(0.12, entry.radius * (1.15 - t * 0.6)));
                for (let i = 1; i < entry.group.children.length; i++) {
                    const dot = entry.group.children[i];
                    const a = ((i - 1) / 6) * Math.PI * 2;
                    const r = entry.radius * (0.3 + (1 - t) * 1.1);
                    dot.position.set(Math.cos(a) * r, 0.16 + (1 - t) * 0.5, Math.sin(a) * r);
                    dot.material.opacity = t;
                }
            } else if (entry.mesh) {
                const s = entry.radius * (1.1 - t * 0.35);
                entry.mesh.scale.setScalar(Math.max(0.12, s));
                entry.mesh.rotation.z = this.time * 0.0016;
            }
            if (entry.fxSprite) {
                const sp = entry.fxSprite;
                const frameCount = fxFrames(entry.fxKey).length || 1;
                const frameIdx = Math.floor((1 - t) * frameCount);
                const tex = this.ensureFxFrameTexture(entry.fxKey, frameIdx);
                if (tex && sp.material.map !== tex) {
                    sp.material.map = tex;
                    sp.material.needsUpdate = true;
                }
                sp.visible = !!tex;
                sp.material.opacity = t * 0.9;
                const s = sp.userData.size * (0.92 + (1 - t) * 0.12);
                sp.scale.set(s, s, 1);
                if (entry.type === 'whirl') {
                    sp.material.rotation = this.time * 0.012;
                } else if (entry.type === 'slash' || entry.type === 'claw') {
                    // Sprite 只绕屏幕法线旋转；固定俯视镜头下，世界 x 轴对应屏幕右方，
                    // 世界 y（three.z）向下对应屏幕上方，因此屏幕角 = 世界角 - 90°。
                    sp.material.rotation = -(sp.userData.angle || 0) - Math.PI / 2;
                }
            }
            // 火焰精灵补贴 fx_flame_puff 帧（未就绪保留程序火焰纹理回退）
            if (entry.parts) {
                for (const key of ['flames', 'column']) {
                    const list = entry.parts[key];
                    if (Array.isArray(list)) for (const f of list) this.applyFlamePuffMap(f);
                }
                // 起手喷发柱：pillar / levelup 起手阶段显现，随时间衰减淡出。
                if (entry.parts.muzzle) {
                    const mz = entry.parts.muzzle;
                    this.applyMuzzleJetMap(mz);
                    const p = 1 - t;
                    mz.visible = p < 0.45;
                    if (mz.visible) {
                        const k = p / 0.45;
                        mz.material.opacity = t * (1 - k) * 0.9;
                        const s = entry.radius * (0.8 + k * 0.5);
                        mz.scale.set(s, s * 1.35, 1);
                    }
                }
            }
        }
        for (const [id, entry] of this.effects) {
            if (!seen.has(id)) {
                disposeGroup(entry.group);
                this.effects.delete(id);
            }
        }
    }

    ensureWhirlFx() {
        if (this.whirlFx && this.whirlFx.parent === this.fxGroup) return this.whirlFx;
        const group = new THREE.Group();
        const spin = new THREE.Group();
        spin.rotation.x = -Math.PI / 2;
        const disc = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
            map: this.vortexTexture,
            color: 0xd41414,
            transparent: true,
            opacity: 0.72,
            blending: THREE.NormalBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        }));
        spin.add(disc);
        group.add(spin);
        group.visible = false;
        this.fxGroup.add(group);
        this.whirlFx = group;
        this.whirlFxParts = { spin, disc };
        return group;
    }

    updateWhirlFx(world) {
        const p = world.run?.player;
        if (!p?.whirlwind && !this.whirlFx) return;
        const group = this.ensureWhirlFx();
        const active = !!p?.whirlwind;
        group.visible = active;
        if (!active) return;
        const radius = Math.max(0.5, (p.whirlwind.radius || 92) * U);
        const spinSpeed = this.time * 0.014;
        group.position.set(p.x * U, 0.045, p.y * U);
        const parts = this.whirlFxParts;
        parts.spin.scale.setScalar(radius);
        parts.disc.rotation.z = spinSpeed * 0.55;
        parts.disc.material.opacity = 0.78 + 0.16 * Math.sin(this.time * 0.02);
    }

    /** 球状闪现持续特效：跟随的发光闪电球 + 轨迹折线 + 球与命中怪之间的闪电连线。 */
    ensureOrbFlashFx() {
        if (this.orbFlashFx && this.orbFlashFx.parent === this.fxGroup) return this.orbFlashFx;
        const group = new THREE.Group();
        const ball = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({
            color: 0xfff2a8,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        }));
        ball.position.y = 0.62;
        group.add(ball);
        const trailGeo = new THREE.BufferGeometry();
        const trailMat = new THREE.LineBasicMaterial({
            color: 0xffe36e,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const trailLine = new THREE.Line(trailGeo, trailMat);
        group.add(trailLine);
        group.visible = false;
        this.fxGroup.add(group);
        this.orbFlashFx = group;
        this.orbFlashParts = { ball, trailLine, trailMat };
        this.orbFlashLinks = [];
        return group;
    }

    ensureOrbLink(index) {
        let link = this.orbFlashLinks[index];
        if (!link) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
            const mat = new THREE.LineBasicMaterial({
                color: 0xfff2a8,
                transparent: true,
                opacity: 0.9,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            link = new THREE.Line(geo, mat);
            this.orbFlashFx.add(link);
            this.orbFlashLinks[index] = link;
        }
        return link;
    }

    updateOrbFlashFx(world) {
        const p = world.run?.player;
        const orb = Array.isArray(p?.channels) ? p.channels.find((c) => c.kind === 'orb_flash') : null;
        if (!this.orbFlashFx && !orb) return;
        const group = this.ensureOrbFlashFx();
        const active = !!orb;
        group.visible = active;
        if (!active) {
            for (const link of this.orbFlashLinks) link.visible = false;
            return;
        }
        const parts = this.orbFlashParts;
        parts.ball.position.set(p.x * U, 0.62, p.y * U);
        parts.ball.scale.setScalar(0.5 + 0.08 * Math.sin(this.time * 0.03));
        parts.ball.material.opacity = 0.78 + 0.18 * Math.sin(this.time * 0.06);

        // 轨迹折线：沿 channel.trail 把经过的路径连成一条闪电线。
        const trail = orb.trail || [];
        if (trail.length < 2) {
            parts.trailLine.visible = false;
        } else {
            parts.trailLine.visible = true;
            const pts = trail.map((t) => new THREE.Vector3(t.x * U, 0.32, t.y * U));
            parts.trailLine.geometry.setFromPoints(pts);
            parts.trailMat.opacity = 0.55 + 0.25 * Math.sin(this.time * 0.05);
        }

        // 连线：球 → 每个命中怪；命中怪之间链式相连。
        const hits = orb.hits || [];
        const ballPt = { x: p.x, y: p.y };
        let linkIdx = 0;
        const setLink = (a, b) => {
            const link = this.ensureOrbLink(linkIdx++);
            link.visible = true;
            const pos = link.geometry.attributes.position;
            pos.setXYZ(0, a.x * U, 0.4, a.y * U);
            pos.setXYZ(1, b.x * U, 0.4, b.y * U);
            pos.needsUpdate = true;
        };
        for (const h of hits) setLink(ballPt, h);
        for (let i = 1; i < hits.length; i++) setLink(hits[i - 1], hits[i]);
        for (let i = linkIdx; i < this.orbFlashLinks.length; i++) this.orbFlashLinks[i].visible = false;
    }

    syncTelegraphs(run) {
        const seen = this.scratchSeen();
        for (const t of run.telegraphs) {
            const id = `${Math.round(t.x)}:${Math.round(t.y)}:${Math.round(t.radius)}:${Math.round(t.until)}`;
            seen.add(id);
            let entry = this.telegraphs.get(id);
            if (!entry) {
                const mat = new THREE.MeshBasicMaterial({
                    color: cssColor(t.color, '#ff5a4b'),
                    transparent: true,
                    opacity: 0.35,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(this.shared.ring, mat);
                mesh.rotation.x = -Math.PI / 2;
                mesh.scale.setScalar(Math.max(0.2, (t.radius || 60) * U));
                mesh.position.set(t.x * U, 0.05, t.y * U);
                this.fxGroup.add(mesh);
                entry = { group: mesh, mat };
                this.telegraphs.set(id, entry);
            }
            entry.mat.opacity = 0.28 + Math.abs(Math.sin(this.time * 0.012)) * 0.3;
        }
        for (const [id, entry] of this.telegraphs) {
            if (!seen.has(id)) {
                disposeGroup(entry.group);
                this.telegraphs.delete(id);
            }
        }
    }

    /* -------------------------------------------------------------- */
    /* 相机                                                            */
    /* -------------------------------------------------------------- */

    updateCamera(world, dt) {
        const run = world.run;
        const p = run.player;
        const tx = p.x * U;
        const tz = p.y * U;
        if (!this.camReady) {
            this.camAnchor.set(tx, 0, tz);
            this.camReady = true;
        } else {
            const k = Math.min(1, dt * 0.009);
            this.camAnchor.x += (tx - this.camAnchor.x) * k;
            this.camAnchor.z += (tz - this.camAnchor.z) * k;
        }
        const mapW = MAP_W;
        const mapH = MAP_H;
        this.camAnchor.x = Math.max(2.2, Math.min(mapW - 2.2, this.camAnchor.x));
        this.camAnchor.z = Math.max(2.2, Math.min(mapH - 2.2, this.camAnchor.z));

        const shake = world.view?.shake || 0;
        const sx = shake ? Math.sin(this.time * 0.08) * shake * 0.006 : 0;
        const sy = shake ? Math.cos(this.time * 0.11) * shake * 0.006 : 0;
        const offset = { x: 0, y: 15.2, z: 10.8 };
        const lookAhead = 2.6;
        this.camera.position.set(
            this.camAnchor.x + offset.x + sx,
            offset.y + sy,
            this.camAnchor.z + offset.z,
        );
        this.tmpVec2.set(this.camAnchor.x, 0.6, this.camAnchor.z - lookAhead);
        this.camera.lookAt(this.tmpVec2);
        this.updateDecorOcclusion(run, dt);
    }

    /**
     * 树冠级遮挡淡出：固定相机下只筛玩家南侧走廊内的高大装饰，
     * 树冠球与「玩家胸口 → 相机」视线相交时淡到 28%（低配直接隐藏树冠）。
     * 不做射线检测、不新增 draw call，每帧只有个位数树冠进入判定。
     */
    updateDecorOcclusion(run, dtMs) {
        const list = this.occluderDecor;
        if (!list || !list.length) return;
        const p = run.player;
        const px = p.x * U;
        const pz = p.y * U;
        const player = this.occPlayerPoint || (this.occPlayerPoint = { x: 0, y: 0, z: 0 });
        const camera = this.occCameraPoint || (this.occCameraPoint = { x: 0, y: 0, z: 0 });
        player.x = px;
        player.y = OCCLUSION_PLAYER_HEIGHT;
        player.z = pz;
        camera.x = this.camera.position.x;
        camera.y = this.camera.position.y;
        camera.z = this.camera.position.z;
        const dtSeconds = Math.min(0.06, Math.max(0, Number(dtMs) || 0) / 1000);
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            const state = item.userData.occluder;
            if (!state) continue;
            if (!item.visible) continue;
            // 粗筛：只检查玩家周围可能进入画面轮廓的树，再交给轮廓多点判定。
            const dx = item.position.x - px;
            let occluding = false;
            if (dx >= -4 && dx <= 4) {
                const dz = item.position.z - pz;
                if (dz >= -1 && dz <= 4.5) occluding = crownsOccludePlayer(state.crowns, player, camera);
            }
            if (this.lowPower) {
                // 低配档：直接隐藏被遮挡的树冠，零透明混合开销。
                if (state.hidden !== occluding) {
                    state.hidden = occluding;
                    for (const mesh of state.crownMeshes) mesh.visible = !occluding;
                }
                continue;
            }
            const target = occlusionTargetOpacity(occluding);
            if (state.opacity === target) continue;
            const stepped = stepOcclusionOpacity(state.opacity, target, dtSeconds);
            const opacity = stepped.value;
            state.opacity = opacity;
            applyCrownOpacity(state.crownMeshes, opacity);
        }
    }

    /* -------------------------------------------------------------- */
    /* 覆盖层：迷雾 / 血条 / 飘字 / 瞄准                                */
    /* -------------------------------------------------------------- */

    clearOverlay() {
        const ctx = this.overlayCtx;
        if (!ctx) return;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, this.width, this.height);
    }

    drawOverlay(world) {
        const ctx = this.overlayCtx;
        if (!ctx) return;
        const w = this.width;
        const h = this.height;
        if (!w || !h) return;
        const run = world.run;
        const p = run.player;
        const theme = run.map.theme;
        const topInset = this.height < 520 ? Math.min(this.topInset || 0, 46) : (this.topInset || 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const pp = this.project(p.x, p.y, 0.4);
        const reveal = Number(run.stats?.revealRadius) || 8.5;
        const edge = this.project(p.x + reveal * TILE, p.y, 0.2);
        const radius = Math.max(180, Math.abs(edge.x - pp.x) * 1.45);

        // 暖光
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const warm = ctx.createRadialGradient(pp.x, pp.y, 8, pp.x, pp.y, radius * 0.72);
        warm.addColorStop(0, 'rgba(242,196,110,0.07)');
        warm.addColorStop(0.55, 'rgba(242,196,110,0.026)');
        warm.addColorStop(1, 'rgba(242,196,110,0)');
        ctx.fillStyle = warm;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();

        // 战争迷雾
        const fog = ctx.createRadialGradient(pp.x, pp.y, radius * 0.56, pp.x, pp.y, radius);
        fog.addColorStop(0, 'rgba(0,0,0,0)');
        fog.addColorStop(0.74, 'rgba(0,0,0,0.08)');
        fog.addColorStop(1, this.hexToRgba(theme.fog || '#05060a', 0.76));
        ctx.fillStyle = fog;
        ctx.fillRect(0, 0, w, h);

        this.drawRootedMonsters(ctx, run, world);
        this.drawWhirlStorm(ctx, run);
        this.drawWorldLightning(ctx, run);
        this.drawBlessedBladeFx(ctx, run);
        this.drawMonsterBars(ctx, run);
        this.drawAllyBars(ctx, run);
        this.drawPlayerDeathSaveBar(ctx, run, p);
        this.drawPlayerShieldBar(ctx, run, p);
        this.drawFloating(ctx, run);
        this.drawGroundLabels(ctx, run, p);
        this.drawSkillAim(ctx, run, world);
        this.drawBossBar(ctx, run, w, topInset);

        if (run.exitActive) {
            const ex = this.project(run.map.exit.x, run.map.exit.y, 0.8);
            if (ex.visible) {
                ctx.save();
                ctx.font = '11px "Noto Serif SC", Georgia, serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = 'rgba(70,224,138,0.9)';
                ctx.shadowColor = '#000';
                ctx.shadowBlur = 4;
                ctx.fillText('传送门', ex.x, ex.y - 26);
                ctx.restore();
            }
        }

        this.drawVignettes(ctx, w, h, world);
        if (world.screen === 'dead') {
            ctx.fillStyle = 'rgba(60,0,0,0.26)';
            ctx.fillRect(0, 0, w, h);
        }
        if (world.view.prompt) {
            this.drawPrompt(ctx, w, h, world.view.prompt, topInset);
        }
    }

    hexToRgba(hex, alpha) {
        const value = String(hex || '#000000').replace('#', '');
        const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
        const n = parseInt(full, 16);
        if (!isFinite(n)) return `rgba(0,0,0,${alpha})`;
        return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
    }

    tileVisible(run, x, y) {
        const tx = Math.floor(x / TILE);
        const ty = Math.floor(y / TILE);
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
        return run.map.visible[ty * MAP_W + tx] === 1;
    }

    tileExplored(run, x, y) {
        const tx = Math.floor(x / TILE);
        const ty = Math.floor(y / TILE);
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
        return run.map.explored[ty * MAP_W + tx] === 1;
    }

    /** 棘缚的屏幕层绿色丝线：绕怪物身体螺旋上升，确保被模型遮挡时仍可读。 */
    drawRootedMonsters(ctx, run, world) {
        const now = this.viewNow ?? world?.view?.time ?? world?.time ?? 0;
        for (const m of run.monsters) {
            if (m.dead || (m.rootUntil || 0) <= now) continue;
            if (!this.tileVisible(run, m.x, m.y)) continue;
            const foot = this.project(m.x, m.y, 0.08);
            const head = this.project(m.x, m.y, 1.75);
            if (!foot.visible && !head.visible) continue;
            const rx = Math.max(14, (m.radius || 14) * 1.35);
            const height = Math.max(26, foot.y - head.y);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glow = ctx.createRadialGradient(foot.x, foot.y, 2, foot.x, foot.y, rx * 1.3);
            glow.addColorStop(0, 'rgba(150,255,120,0.18)');
            glow.addColorStop(1, 'rgba(120,255,90,0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.ellipse(foot.x, foot.y, rx * 1.3, rx * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            for (let i = 0; i < 4; i++) {
                ctx.strokeStyle = `rgba(${i % 2 ? 190 : 140},255,${i % 2 ? 150 : 110},0.82)`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                for (let k = 0; k <= 26; k++) {
                    const q = k / 26;
                    const angle = this.time * 0.002 * (i % 2 ? -1 : 1) + i * 1.57 + q * Math.PI * 2.2;
                    const x = foot.x + Math.cos(angle) * rx;
                    const y = foot.y - q * height + Math.sin(angle) * rx * 0.16;
                    if (k === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            for (let i = 0; i < 6; i++) {
                const phase = ((this.time * 0.0009 + i * 0.17) % 1 + 1) % 1;
                const angle = (i / 6) * Math.PI * 2 + this.time * 0.003;
                ctx.fillStyle = `rgba(210,255,160,${Math.sin(phase * Math.PI) * 0.85})`;
                ctx.beginPath();
                ctx.arc(foot.x + Math.cos(angle) * rx * 0.9, foot.y - phase * height, 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    }

    /** 回旋斩的屏幕层红色风暴：即使 3D 刀光被角色遮挡，也能清楚看到旋转气流。 */
    drawWhirlStorm(ctx, run) {
        const p = run.player;
        const whirl = p?.whirlwind;
        if (!whirl) return;
        const base = this.project(p.x, p.y, 0.1);
        if (!base.visible) return;
        const edge = this.project(p.x + whirl.radius, p.y, 0.1);
        const rx = Math.max(22, Math.abs(edge.x - base.x));
        const ry = rx * 0.4;
        const time = this.time;
        ctx.save();
        const ground = ctx.createRadialGradient(base.x, base.y, 2, base.x, base.y, rx);
        ground.addColorStop(0, 'rgba(220,26,20,0.3)');
        ground.addColorStop(0.7, 'rgba(180,10,10,0.18)');
        ground.addColorStop(1, 'rgba(140,0,0,0)');
        ctx.fillStyle = ground;
        ctx.beginPath();
        ctx.ellipse(base.x, base.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        // 只保留柔和的地面红色光晕，不绘制任何椭圆线条或弧线。
        ctx.restore();
    }

    /** 闪电的屏幕层折线，补足 3D 细光柱在远处不易辨认的问题。 */
    drawWorldLightning(ctx, run) {
        for (const e of run.effects) {
            if (e.type !== 'lightning') continue;
            const life = e.maxTtl ? Math.max(0, Math.min(1, e.ttl / e.maxTtl)) : 1;
            if (life <= 0) continue;
            const a = this.project(e.x, e.y, 1.25);
            const b = this.project(e.x2 ?? e.x, e.y2 ?? e.y, 0.9);
            if (!a.visible && !b.visible) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = -dy / len;
            const ny = dx / len;
            const fade = Math.min(1, life * 2.8);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let s = 0; s < 3; s++) {
                const alpha = (s === 0 ? 0.95 : 0.55 - s * 0.12) * fade;
                ctx.strokeStyle = s === 0 ? `rgba(255,255,235,${alpha})` : `rgba(255,226,100,${alpha})`;
                ctx.lineWidth = s === 0 ? 3 : 6;
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                for (let i = 1; i < 8; i++) {
                    const k = i / 8;
                    const jitter = Math.sin(i * 9.1 + s * 2.7 + this.time * 0.04) * 10 * Math.sin(Math.PI * k);
                    ctx.lineTo(a.x + dx * k + nx * jitter, a.y + dy * k + ny * jitter);
                }
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            }
            const r = (10 + Math.sin(this.time * 0.03) * 2) * (0.6 + 0.4 * fade);
            ctx.strokeStyle = `rgba(255,240,160,${0.9 * fade})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    /** 祝福之剑：两把长剑依次快速插入目标模型体内，金白圣光特效。 */
    drawBlessedBladeFx(ctx, run) {
        for (const e of run.effects) {
            if (e.type !== 'blade_strike') continue;
            const life = e.maxTtl ? Math.max(0, Math.min(1, e.ttl / e.maxTtl)) : 1;
            if (life <= 0) continue;
            const s = this.project(e.x, e.y, 1.25);
            if (!s.visible) continue;
            const angle = e.angle || 0;
            // 两把剑依次落下：第一把前半段，第二把后半段。
            const phases = [
                { start: 1.0, end: 0.5, side: -1 },
                { start: 0.5, end: 0.0, side: 1 },
            ];
            for (const ph of phases) {
                const k = (ph.start - life) / (ph.start - ph.end);
                if (k < 0 || k > 1) continue;
                const stab = Math.min(1, k * 1.4); // 刺入进度 0→1
                const drop = (1 - stab) * 26;
                const bx = s.x + ph.side * 10;
                const by = s.y - 4 - drop;
                this.drawBlessedBlade(ctx, bx, by, angle, life, e.color || '#ffe9a8');
            }
        }
    }

    /** 单把祝福长剑：金白圣光，剑尖朝下刺入目标模型。 */
    drawBlessedBlade(ctx, x, y, angle, alpha, color) {
        const len = 42;
        const w = 5;
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.globalCompositeOperation = 'lighter';
        // 光晕
        const glow = ctx.createRadialGradient(0, -len / 2, 2, 0, -len / 2, len * 0.95);
        glow.addColorStop(0, 'rgba(255,236,170,0.35)');
        glow.addColorStop(1, 'rgba(255,236,170,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(-len, -len, len * 2, len * 2);
        // 剑尖（朝下）+ 剑身
        ctx.beginPath();
        ctx.moveTo(-w / 2, -len);
        ctx.lineTo(-w / 2, -8);
        ctx.lineTo(0, 0);
        ctx.lineTo(w / 2, -8);
        ctx.lineTo(w / 2, -len);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        // 剑身高光
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(-0.8, -len + 3, 1.6, len - 8);
        // 护手
        ctx.fillStyle = '#e8c96a';
        ctx.fillRect(-8, -len + 5, 16, 3);
        // 剑柄
        ctx.fillStyle = '#8a6a3a';
        ctx.fillRect(-w / 2, -len - 6, w, 7);
        ctx.restore();
    }

    drawPlayerDeathSaveBar(ctx, run, p) {
        if (!p || p.dead) return;
        const save = p.deathSave;
        const active = !!save?.active;
        const fadingUntil = Number(save?.fadeUntil || 0);
        const fading = !active && fadingUntil > 0 && this.time <= fadingUntil;
        if (!active && !fading) return;
        const s = this.project(p.x, p.y, 1.35);
        if (!s.visible) return;

        let alpha = 1;
        if (fading) alpha = Math.max(0, Math.min(1, (fadingUntil - this.time) / 1200));
        const bw = Math.max(34, Math.min(54, (p.radius || 14) * 2.1));
        const by = s.y - 12;
        const ratio = Math.max(0, Math.min(1, (p.hp || 0) / Math.max(1, p.maxHp || 1)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(s.x - bw / 2, by, bw, 5);
        if (active) {
            // 灰血阶段：灰色底条压住现有血量，红光呼吸闪烁；稳住后再切成红条并渐隐。
            const pulse = 0.42 + Math.sin(this.time * 0.012) * 0.18;
            ctx.fillStyle = '#5d6066';
            ctx.fillRect(s.x - bw / 2, by, bw, 5);
            ctx.fillStyle = `rgba(214, 56, 42, ${pulse})`;
            ctx.fillRect(s.x - bw / 2, by, bw * ratio, 5);
            ctx.font = '9px "Noto Serif SC", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.shadowColor = '#000';
            ctx.shadowBlur = 3;
            ctx.fillStyle = '#ffd9d0';
            ctx.fillText('濒死', s.x, by - 5);
        } else {
            ctx.fillStyle = '#b83a3a';
            ctx.fillRect(s.x - bw / 2, by, bw * ratio, 5);
        }
        ctx.restore();
    }

    /** 玩家头顶护盾进度条：填充比例 = min(护盾/生命上限,1)，超生命保持满格不超出外框；上方显示剩余护盾数值。 */
    drawPlayerShieldBar(ctx, run, p) {
        if (!p || p.dead) return;
        const shield = Math.max(0, p.blessingShield || 0);
        const now = this.viewNow || 0;
        if (shield <= 0 || now > (p.blessingShieldUntil || 0)) return;
        const maxLife = Math.max(1, run.stats?.maxLife || 1);
        const ratio = Math.max(0, Math.min(1, shield / maxLife));
        const s = this.project(p.x, p.y, 1.55);
        if (!s.visible) return;
        const bw = Math.max(56, (p.radius || 14) * 4);
        const bh = 4;
        const by = s.y - 26;
        ctx.save();
        // 外框底槽
        ctx.fillStyle = 'rgba(0,0,0,0.66)';
        ctx.fillRect(s.x - bw / 2, by, bw, bh);
        // 护盾填充（超过生命上限仍保持满格，不溢出外框）
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(s.x - bw / 2, by, bw * ratio, bh);
        // 剩余护盾数值
        ctx.font = '10px "Noto Serif SC", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000';
        ctx.shadowBlur = 3;
        ctx.fillStyle = '#f0f0f0';
        ctx.fillText(`护盾:${Math.round(shield)}`, s.x, by - 6);
        ctx.restore();
    }

    drawMonsterBars(ctx, run) {
        const p = run.player;
        for (const m of run.monsters) {
            if (m.dead) continue;
            // 血条与名字也只跟随当前视野；迷雾外怪物整体不显示。
            if (!this.tileVisible(run, m.x, m.y)) continue;
            if (Math.hypot(m.x - p.x, m.y - p.y) > 950) continue;
            const head = 1.15 + Math.min(2.6, (m.radius || 14) * U * 2.6);
            const s = this.project(m.x, m.y, head);
            if (!s.visible) continue;
            const bw = Math.max(26, Math.min(80, (m.radius || 14) * 1.9));
            if (!m.isBoss && (m.hp < m.maxHp || m.isElite || m.isChampion)) {
                ctx.save();
                ctx.globalAlpha = 1;
                const by = s.y - 6;
                ctx.fillStyle = 'rgba(0,0,0,0.7)';
                ctx.fillRect(s.x - bw / 2, by, bw, 4);
                ctx.fillStyle = m.isElite ? '#e0a83f' : (m.isChampion ? '#6f8cff' : '#b83a3a');
                ctx.fillRect(s.x - bw / 2, by, bw * Math.max(0, Math.min(1, m.hp / m.maxHp)), 4);
                ctx.restore();
            }
            if (m.isElite || m.isChampion) {
                ctx.save();
                ctx.font = '11px "Noto Serif SC", Georgia, serif';
                ctx.textAlign = 'center';
                ctx.shadowColor = '#000';
                ctx.shadowBlur = 4;
                ctx.fillStyle = m.isElite ? '#f2d45c' : '#8aa8ff';
                ctx.fillText(m.name, s.x, s.y - 12);
                if (m.eliteMods && m.eliteMods.length) {
                    ctx.font = '9px "Noto Serif SC", Georgia, serif';
                    ctx.fillStyle = this.hexToRgba(m.eliteAura || '#e0a83f', 0.9);
                    ctx.fillText(m.eliteMods.map((x) => x.name).join(' · '), s.x, s.y - 2);
                }
                ctx.restore();
            }
        }
    }

    /** 盟友头顶血条：巨熊/狼群等可受伤召唤物常驻显示当前血量，上方标注数值；无生命的精灵/古树不画。 */
    drawAllyBars(ctx, run) {
        const p = run.player;
        for (const a of run.allies) {
            if (a.dead) continue;
            if (!(a.maxHp > 0)) continue;
            if (!this.tileVisible(run, a.x, a.y)) continue;
            if (Math.hypot(a.x - p.x, a.y - p.y) > 950) continue;
            const head = 1.15 + Math.min(2.6, (a.radius || 12) * U * 2.6);
            const s = this.project(a.x, a.y, head);
            if (!s.visible) continue;
            const ratio = Math.max(0, Math.min(1, (a.hp || 0) / a.maxHp));
            const bw = Math.max(28, Math.min(72, (a.radius || 12) * 2.1));
            const color = a.type === 'bear' ? '#c98a5a' : '#7fe06e';
            const by = s.y - 6;
            ctx.save();
            ctx.globalAlpha = 1;
            // 底槽
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(s.x - bw / 2, by, bw, 5);
            ctx.fillStyle = color;
            ctx.fillRect(s.x - bw / 2, by, bw * ratio, 5);
            // 当前血量数值
            ctx.font = '10px "Noto Serif SC", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.shadowColor = '#000';
            ctx.shadowBlur = 3;
            ctx.fillStyle = '#f2ecd8';
            ctx.fillText(`${Math.ceil(a.hp)}/${a.maxHp}`, s.x, by - 6);
            ctx.restore();
        }
    }

    drawFloating(ctx, run) {
        for (const f of run.floating) {
            const s = this.project(f.x, f.y, 1.7);
            if (!s.visible) continue;
            const fx = s.x + (f.xOff || 0);
            const fy = s.y - (f.rise || 0) - (f.yOff || 0);
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, f.ttl / 400));
            const mastery = f.style === 'crit_mastery';
            ctx.font = `${mastery ? 'bold 20px' : f.crit ? 'bold 22px' : 'bold 15px'} "Noto Serif SC", Georgia, serif`;
            ctx.textAlign = 'center';
            if (mastery) {
                // 会心爆：金底发光 + 橙红字（字号收敛，略小于普通暴击，避免满屏刷屏）。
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

    drawGroundLabels(ctx, run, p) {
        for (const g of run.groundItems) {
            if (!this.tileExplored(run, g.x, g.y)) continue;
            const near = Math.hypot(g.x - p.x, g.y - p.y) < 180;
            if (!near) continue;
            const s = this.project(g.x, g.y, 1.35);
            if (!s.visible) continue;
            ctx.save();
            ctx.font = '12px "Noto Serif SC", Georgia, serif';
            ctx.textAlign = 'center';
            const text = g.item?.name || '物品';
            const tw = Math.min(190, ctx.measureText(text).width + 12);
            ctx.fillStyle = 'rgba(0,0,0,0.68)';
            ctx.fillRect(s.x - tw / 2, s.y - 14, tw, 18);
            ctx.fillStyle = g.color || '#f5f0e6';
            ctx.fillText(text, s.x, s.y);
            ctx.restore();
        }
    }

    drawSkillAim(ctx, run, world) {
        const aim = world.view?.skillAim;
        if (!aim || !aim.dir || !aim.point || !aim.directional) return;
        const dx = aim.dir.x;
        const dy = aim.dir.y;
        if (!dx && !dy) return;
        const p = run.player;
        const cls = getClass(world.profile?.classId);
        const color = aim.assisted ? '#ffe9a8' : cls?.color || '#f2d45c';
        const from = this.project(p.x, p.y, 0.12);
        const to = this.project(aim.point.x, aim.point.y, 0.12);
        if (!from.visible && !to.visible) return;
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.setLineDash([]);
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - Math.cos(angle - 0.42) * 16, to.y - Math.sin(angle - 0.42) * 16);
        ctx.lineTo(to.x - Math.cos(angle + 0.42) * 16, to.y - Math.sin(angle + 0.42) * 16);
        ctx.closePath();
        ctx.fill();
        if (aim.ground && aim.radius > 0) {
            // 从真实世界落点投影作用范围，不能用屏幕圆代替倾斜地面的范围。
            ctx.beginPath();
            for (let i = 0; i <= 40; i++) {
                const angle = i * Math.PI * 2 / 40;
                const point = this.project(aim.point.x + Math.cos(angle) * aim.radius,
                    aim.point.y + Math.sin(angle) * aim.radius, 0.12);
                if (i === 0) ctx.moveTo(point.x, point.y);
                else ctx.lineTo(point.x, point.y);
            }
            ctx.closePath();
            ctx.globalAlpha = 0.65;
            ctx.stroke();
            ctx.globalAlpha = 0.1;
            ctx.fill();
        }
        ctx.restore();
    }

    drawBossBar(ctx, run, w, topInset) {
        const boss = run.boss;
        if (!boss || boss.dead || !boss.aggroed) return;
        // 迷雾外不显示 Boss 顶部血条，避免隔着黑雾获知未看见的守门者。
        if (!this.tileVisible(run, boss.x, boss.y)) return;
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
        const pct = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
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

    drawVignettes(ctx, w, h, world) {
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
        const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.44, w / 2, h / 2, Math.max(w, h) * 0.86);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,0.4)');
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, w, h);
    }

    drawPrompt(ctx, w, h, text, topInset) {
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

    /* -------------------------------------------------------------- */
    /* 主菜单 3D 背景                                                  */
    /* -------------------------------------------------------------- */

    setupMenu() {
        this.menuScene = new THREE.Scene();
        this.menuScene.background = new THREE.Color(0x05060a);
        this.menuScene.fog = new THREE.Fog(0x05060a, 12, 34);
        this.menuCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 120);
        this.menuCamera.position.set(0, 8.4, 14);
        this.menuCamera.lookAt(0, 1.2, 0);

        const ambient = new THREE.AmbientLight(0x6b7390, 0.55);
        const hemi = new THREE.HemisphereLight(0x8fa2d8, 0x120c12, 0.5);
        const key = new THREE.PointLight(0xffa04a, 1.8, 26, 2);
        key.position.set(0, 6, 4);
        const rim = new THREE.PointLight(0x6a7cff, 0.9, 24, 2);
        rim.position.set(-8, 4, -6);
        this.menuScene.add(ambient, hemi, key, rim);

        const stone = new THREE.MeshLambertMaterial({ color: 0x2b2e38 });
        const dark = new THREE.MeshLambertMaterial({ color: 0x171920 });
        const floor = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11, 0.5, 48), stone);
        floor.position.y = -0.25;
        this.menuScene.add(floor);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.08, 8, 64), new THREE.MeshBasicMaterial({
            color: 0xc9a227,
            transparent: true,
            opacity: 0.28,
        }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.02;
        this.menuScene.add(ring);

        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.2;
            const h = 3.4 + (i % 3) * 0.8;
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, h, 8), i % 4 === 0 ? dark : stone);
            pillar.position.set(Math.cos(a) * 9.0, h / 2, Math.sin(a) * 9.0);
            pillar.rotation.y = -a;
            this.menuScene.add(pillar);
            if (i % 4 === 0) continue;
            const flame = new THREE.Mesh(this.shared.sphere, new THREE.MeshBasicMaterial({
                color: 0xffa04a,
                transparent: true,
                opacity: 0.9,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }));
            flame.scale.set(0.16, 0.28, 0.16);
            flame.position.set(Math.cos(a) * 8.4, 1.9, Math.sin(a) * 8.4);
            this.menuScene.add(flame);
        }

        const emberGeometry = new THREE.BufferGeometry();
        const count = 90;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const a = hash2(i, 41) * Math.PI * 2;
            const r = 1 + hash2(i, 43) * 10;
            positions[i * 3] = Math.cos(a) * r;
            positions[i * 3 + 1] = 0.4 + hash2(i, 47) * 8;
            positions[i * 3 + 2] = Math.sin(a) * r;
        }
        emberGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const emberMat = new THREE.PointsMaterial({
            map: this.glowTexture,
            color: 0xffb060,
            size: 0.14,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });
        this.menuEmbers = new THREE.Points(emberGeometry, emberMat);
        this.menuScene.add(this.menuEmbers);
    }

    updateMenu(dt) {
        this.menuTime += dt;
        const t = this.menuTime;
        const angle = 0.32 + Math.sin(t * 0.00012) * 0.5;
        this.menuCamera.position.set(Math.sin(angle) * 14.5, 8.2 + Math.sin(t * 0.00023) * 0.5, Math.cos(angle) * 14.5);
        this.menuCamera.lookAt(0, 1.3, 0);
        if (this.menuEmbers) {
            this.menuEmbers.rotation.y = t * 0.00005;
            this.menuEmbers.position.y = Math.sin(t * 0.0004) * 0.15;
        }
    }

    /* -------------------------------------------------------------- */
    /* 释放                                                            */
    /* -------------------------------------------------------------- */

    /* -------------------------------------------------------------- */
    /* 独立的可行走营地场景                                            */
    /* -------------------------------------------------------------- */

    ensureCampScene() {
        if (this.campScene) return;
        const CU = 1 / CAMP_TILE;
        const campMap = createCampMap();
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0b0a08);
        scene.fog = new THREE.Fog(0x0d0b09, 16, 46);
        this.campScene = scene;
        this.campCamera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
        this.campCamera.aspect = this.width / Math.max(1, this.height);
        this.campCamera.updateProjectionMatrix();

        const hemi = new THREE.HemisphereLight(0xcfd0c8, 0x2a2018, 0.95);
        const ambient = new THREE.AmbientLight(0x6a6250, 0.55);
        const key = new THREE.DirectionalLight(0xffd9a0, 0.75);
        key.position.set(-8, 16, 10);
        const rim = new THREE.DirectionalLight(0x7f9bd8, 0.35);
        rim.position.set(9, 10, -8);
        this.campFireLight = new THREE.PointLight(0xffa050, 2.4, 16, 2);
        this.campFireLight.position.set(11.5, 1.4, 8.5);
        scene.add(hemi, ambient, key, rim, this.campFireLight);

        const group = new THREE.Group();
        scene.add(group);
        this.campGroup = group;

        const floors = [];
        for (let ty = 1; ty < CAMP_H - 1; ty++) {
            for (let tx = 1; tx < CAMP_W - 1; tx++) floors.push({ tx, ty });
        }
        const floorTex = makeStoneTexture('floor', '#b6b0a2', '#6b6456');
        floorTex.repeat.set(1, 1);
        const floorMat = new THREE.MeshLambertMaterial({
            map: floorTex,
            color: 0xffffff,
            emissive: new THREE.Color(CAMP_THEME.floorB).multiplyScalar(0.16),
        });
        const floorGeo = new THREE.BoxGeometry(0.98, 0.22, 0.98);
        const floorMesh = new THREE.InstancedMesh(floorGeo, floorMat, floors.length);
        const dummy = new THREE.Object3D();
        const color = new THREE.Color();
        floors.forEach((tile, index) => {
            dummy.position.set((tile.tx + 0.5), 0, (tile.ty + 0.5));
            dummy.updateMatrix();
            floorMesh.setMatrixAt(index, dummy.matrix);
            const n = hash2(tile.tx, tile.ty);
            color.set(n > 0.55 ? CAMP_THEME.floorA : CAMP_THEME.floorB);
            if (n > 0.9) color.offsetHSL(0, 0.02, 0.03);
            floorMesh.setColorAt(index, color);
        });
        floorMesh.instanceMatrix.needsUpdate = true;
        if (floorMesh.instanceColor) floorMesh.instanceColor.needsUpdate = true;
        group.add(floorMesh);

        // 外围石墙：只做边界表现，碰撞仍由 camp.js 的固定格网格决定。
        const wallTex = makeStoneTexture('wall', '#9e9788', '#575044');
        const wallMat = new THREE.MeshLambertMaterial({ map: wallTex, color: 0xffffff });
        const wallGeo = new THREE.BoxGeometry(1, 1.5, 1);
        const wallRuns = [
            { x: CAMP_W / 2, z: 0.5, w: CAMP_W, d: 1 },
            { x: CAMP_W / 2, z: CAMP_H - 0.5, w: CAMP_W, d: 1 },
            { x: 0.5, z: CAMP_H / 2, w: 1, d: CAMP_H },
            { x: CAMP_W - 0.5, z: CAMP_H / 2, w: 1, d: CAMP_H },
        ];
        for (const run of wallRuns) {
            const wall = new THREE.Mesh(wallGeo, wallMat);
            wall.scale.set(run.w, 1, run.d);
            wall.position.set(run.x, 0.75, run.z);
            group.add(wall);
        }

        // 中央及四角的装饰柱，与 camp.js 的阻挡格一致。
        const pillarMat = new THREE.MeshLambertMaterial({ color: 0x6d6759 });
        for (const pillarSpot of campMap.pillars) {
            const px = pillarSpot.x * CU;
            const pz = pillarSpot.y * CU;
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.5, 8), pillarMat);
            pillar.position.set(px, 0.75, pz);
            group.add(pillar);
            const cap = new THREE.Mesh(this.shared.box, pillarMat);
            cap.scale.set(0.72, 0.14, 0.72);
            cap.position.set(px, 1.52, pz);
            group.add(cap);
        }

        const stoneMat = new THREE.MeshLambertMaterial({ color: 0x6b665a });
        const darkWood = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
        const goldMat = new THREE.MeshLambertMaterial({
            color: 0xc9a227,
            emissive: 0xc9a227,
        });
        goldMat.emissive.multiplyScalar(0.18);
        const glowMat = (hex, opacity = 0.55) => new THREE.MeshBasicMaterial({
            color: hex,
            transparent: true,
            opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });

        for (const station of campMap.stations) {
            const g = new THREE.Group();
            g.position.set(station.x * CU, 0, station.y * CU);
            group.add(g);
            const addBox = (w, h, d, x, y, z, material = stoneMat) => {
                const mesh = new THREE.Mesh(this.shared.box, material);
                mesh.scale.set(w, h, d);
                mesh.position.set(x, y, z);
                g.add(mesh);
                return mesh;
            };
            if (station.kind === 'campfire') {
                for (let i = 0; i < 5; i++) {
                    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 6), darkWood);
                    log.rotation.z = Math.PI / 2;
                    log.rotation.y = (i / 5) * Math.PI;
                    log.position.y = 0.12 + (i % 2) * 0.08;
                    g.add(log);
                }
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2;
                    const stone = new THREE.Mesh(this.shared.box, stoneMat);
                    stone.scale.set(0.28, 0.16, 0.2);
                    stone.position.set(Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.72);
                    stone.rotation.y = -a;
                    g.add(stone);
                }
                const flameGroup = new THREE.Group();
                flameGroup.position.y = 0.35;
                for (let i = 0; i < 6; i++) {
                    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                        map: this.flameTexture,
                        color: i < 3 ? 0xffd27a : 0xff7a32,
                        transparent: true,
                        opacity: 0.85,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false,
                    }));
                    const a = (i / 6) * Math.PI * 2;
                    sprite.position.set(Math.cos(a) * 0.24, 0.12 + (i % 3) * 0.1, Math.sin(a) * 0.24);
                    sprite.scale.set(0.5, 0.9, 1);
                    flameGroup.add(sprite);
                    this.campFlames.push({ sprite, base: sprite.scale.clone(), phase: i * 1.37 });
                }
                g.add(flameGroup);
                const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                    map: this.glowTexture,
                    color: 0xffa050,
                    transparent: true,
                    opacity: 0.5,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                }));
                glow.scale.setScalar(3.2);
                glow.position.y = 0.7;
                g.add(glow);
            } else if (station.kind === 'expedition_gate') {
                addBox(0.62, 3.2, 0.62, -1.55, 1.6, 0);
                addBox(0.62, 3.2, 0.62, 1.55, 1.6, 0);
                addBox(3.9, 0.5, 0.72, 0, 3.25, 0);
                addBox(3.4, 0.22, 1.6, 0, 0.1, 0.4);
                const ring = new THREE.Mesh(this.shared.torus, glowMat(0xd8b45f, 0.6));
                ring.scale.setScalar(1.05);
                ring.position.set(0, 1.75, 0.18);
                ring.rotation.x = 0;
                g.add(ring);
                this.campGateRing = ring;
                const veil = new THREE.Mesh(this.shared.disc, glowMat(0x8a6cff, 0.12));
                veil.scale.setScalar(0.95);
                veil.position.set(0, 1.75, 0.18);
                g.add(veil);
            } else if (station.kind === 'merchant') {
                addBox(2.0, 0.85, 0.78, 0, 0.42, 0, darkWood);
                addBox(2.2, 0.12, 1.0, 0, 0.92, 0, goldMat);
                addBox(0.16, 2.1, 0.16, -1.02, 1.05, -0.42, darkWood);
                addBox(0.16, 2.1, 0.16, 1.02, 1.05, -0.42, darkWood);
                addBox(2.5, 0.16, 1.5, 0, 2.18, -0.42, new THREE.MeshLambertMaterial({ color: 0x6b2f35 }));
                addBox(0.5, 0.4, 0.5, -0.55, 1.18, -0.1, new THREE.MeshLambertMaterial({ color: 0x8a6a45 }));
            } else if (station.kind === 'stash') {
                for (let i = 0; i < 3; i++) {
                    const x = (i - 1) * 0.72;
                    const y = 0.34 + (i === 1 ? 0.28 : 0);
                    addBox(0.62, 0.56, 0.5, x, y, i === 1 ? -0.32 : 0.08, darkWood);
                    addBox(0.66, 0.08, 0.54, x, y + 0.3, i === 1 ? -0.32 : 0.08, goldMat);
                }
            } else if (station.kind === 'forge') {
                addBox(1.15, 1.25, 0.95, 0, 0.62, 0, stoneMat);
                addBox(0.42, 0.9, 0.42, 0.38, 1.62, -0.2, stoneMat);
                addBox(0.9, 0.18, 0.55, 0, 0.12, 0.85, darkWood);
                addBox(0.54, 0.3, 0.34, 0, 0.32, 0.85, new THREE.MeshLambertMaterial({ color: 0x9a9aa2 }));
                const glow = new THREE.Sprite(new THREE.SpriteMaterial({
                    map: this.glowTexture,
                    color: 0xff7a32,
                    transparent: true,
                    opacity: 0.55,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                }));
                glow.scale.setScalar(1.5);
                glow.position.set(0, 0.9, 0.5);
                g.add(glow);
                this.campForgeGlow = glow;
            } else if (station.kind === 'monument') {
                addBox(1.55, 0.3, 1.0, 0, 0.15, 0, stoneMat);
                const slab = addBox(1.1, 2.4, 0.32, 0, 1.45, 0, stoneMat);
                slab.rotation.x = -0.06;
                const rune = new THREE.Mesh(this.shared.box, glowMat(0x83c7bb, 0.7));
                rune.scale.set(0.32, 0.9, 0.06);
                rune.position.set(0, 1.55, 0.2);
                g.add(rune);
                this.campMonumentRune = rune;
            } else if (station.kind === 'ember_service') {
                addBox(1.0, 0.4, 1.0, 0, 0.2, 0, stoneMat);
                addBox(0.72, 0.95, 0.72, 0, 0.68, 0, darkWood);
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 0.28, 12), goldMat);
                bowl.position.set(0, 1.2, 0);
                g.add(bowl);
                const orb = new THREE.Mesh(this.shared.sphere, glowMat(0x8ad8ff, 0.85));
                orb.scale.setScalar(0.24);
                orb.position.set(0, 1.45, 0);
                g.add(orb);
                this.campEmberOrb = orb;
            }
            // 站点标识光点，帮助玩家在 3D 场景中找到交互目标。
            const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
                map: this.glowTexture,
                color: station.kind === 'campfire' ? 0xffb35c : 0xd8b45f,
                transparent: true,
                opacity: 0.24,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }));
            beacon.scale.setScalar(1.1);
            beacon.position.set(0, 2.6, 0);
            g.add(beacon);
            station.__campGroup = g;
        }

        // 营地余烬粒子
        const emberGeo = new THREE.BufferGeometry();
        const count = 64;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const a = hash2(i, 51) * Math.PI * 2;
            const r = 2 + hash2(i, 53) * 8;
            positions[i * 3] = 11.5 + Math.cos(a) * r;
            positions[i * 3 + 1] = 0.6 + hash2(i, 57) * 4.5;
            positions[i * 3 + 2] = 8.5 + Math.sin(a) * r * 0.7;
        }
        emberGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({
            map: this.glowTexture,
            color: 0xffb060,
            size: 0.12,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        }));
        group.add(embers);
        this.campEmbers = embers;
        this.campPropsKey = 'ready';
    }

    syncCamp(world) {
        this.ensureCampScene();
        this.syncCampHero(world);
    }

    syncCampHero(world) {
        const cls = getClass(world?.profile?.classId || 'sorceress');
        const key = cls.id;
        if (this.campHero && this.campHeroKey === key) return;
        if (this.campHero) {
            disposeGroup(this.campHero);
            this.campHero = null;
            this.campHeroParts = null;
        }
        this.campHeroKey = key;
        this.campHeroToken = (this.campHeroToken || 0) + 1;
        const token = this.campHeroToken;
        const color = cssColor(cls.color, '#7b8fd8');
        const accent = cssColor(cls.accent, '#f2d45c');
        const group = new THREE.Group();
        const primitive = new THREE.Group();
        const modelSlot = new THREE.Group();
        group.add(primitive, modelSlot);
        const clothMat = new THREE.MeshLambertMaterial({ color: color.clone().multiplyScalar(0.92) });
        const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a171f });
        const skinMat = new THREE.MeshLambertMaterial({ color: 0xd8c4a4 });
        const accentMat = new THREE.MeshLambertMaterial({ color: accent, emissive: accent.clone().multiplyScalar(0.3) });
        const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.46, 1.02, 10), clothMat);
        robe.position.y = 0.7;
        const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.38, 10), darkMat);
        chest.position.y = 1.2;
        const head = new THREE.Mesh(this.shared.sphere, skinMat);
        head.scale.setScalar(0.19);
        head.position.y = 1.56;
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.42, 9), darkMat);
        hood.position.y = 1.66;
        const legL = new THREE.Mesh(this.shared.box, darkMat);
        legL.scale.set(0.12, 0.42, 0.13);
        legL.position.set(-0.13, 0.21, 0);
        const legR = legL.clone();
        legR.position.x = 0.13;
        const armL = new THREE.Mesh(this.shared.box, clothMat);
        armL.scale.set(0.09, 0.34, 0.09);
        armL.position.set(-0.32, 1.12, 0.02);
        const armR = armL.clone();
        armR.position.x = 0.32;
        const shoulderL = new THREE.Mesh(this.shared.sphere, accentMat);
        shoulderL.scale.set(0.13, 0.09, 0.13);
        shoulderL.position.set(-0.28, 1.34, 0);
        const shoulderR = shoulderL.clone();
        shoulderR.position.x = 0.28;
        primitive.add(robe, chest, head, hood, legL, legR, armL, armR, shoulderL, shoulderR);
        const weapon = new THREE.Group();
        if (cls.id === 'sorceress' || cls.id === 'druid') {
            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.3, 6), darkMat);
            shaft.position.y = 0.65;
            const orb = new THREE.Mesh(this.shared.sphere, accentMat);
            orb.scale.setScalar(0.11);
            orb.position.y = 1.34;
            weapon.add(shaft, orb);
            weapon.position.set(0.36, 0.42, 0.05);
        } else {
            const blade = new THREE.Mesh(this.shared.box, new THREE.MeshLambertMaterial({ color: 0xd8d8e0 }));
            blade.scale.set(0.07, 0.95, 0.09);
            blade.position.y = 0.78;
            const guard = new THREE.Mesh(this.shared.box, accentMat);
            guard.scale.set(0.3, 0.06, 0.1);
            guard.position.y = 0.35;
            weapon.add(blade, guard);
            weapon.position.set(0.36, 0.38, 0.05);
        }
        primitive.add(weapon);
        const shadow = new THREE.Mesh(this.shared.disc, new THREE.MeshBasicMaterial({
            color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
        }));
        shadow.rotation.x = -Math.PI / 2;
        shadow.scale.setScalar(0.52);
        shadow.position.y = 0.02;
        group.add(shadow);
        const ring = new THREE.Mesh(this.shared.torus, new THREE.MeshBasicMaterial({
            color, transparent: true, opacity: 0.4,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        }));
        ring.rotation.x = Math.PI / 2;
        ring.scale.setScalar(0.52);
        ring.position.y = 0.06;
        group.add(ring);
        const player = world?.camp?.player;
        const CU = 1 / CAMP_TILE;
        if (player) group.position.set(player.x * CU, 0, player.y * CU);
        this.campGroup.add(group);
        this.campHero = group;
        const parts = {
            robe, legL, legR, armL, armR, weapon, ring, primitive, modelSlot,
            modelController: null, modelInstance: null, modelSettled: false, modelFallback: false,
            lastX: player?.x || 0, lastY: player?.y || 0, moving: 0, facing: 1,
        };
        this.campHeroParts = parts;
        const isCurrent = () => this.campHero === group && this.campHeroParts === parts
            && this.campHeroToken === token;
        loadHeroModel(cls.id).then((loaded) => {
            if (!isCurrent()) return;
            if (!loaded) {
                parts.modelFallback = true;
                parts.modelSettled = true;
                return;
            }
            try {
                const instance = createHeroModelInstance(loaded);
                if (!instance?.root?.isObject3D) throw new Error('营地英雄模型实例缺少根节点');
                parts.modelSlot.add(instance.root);
                parts.modelController = instance.controller;
                parts.modelInstance = instance;
                parts.primitive.visible = false;
                parts.modelSettled = true;
            } catch (error) {
                parts.primitive.visible = true;
                parts.modelFallback = true;
                parts.modelSettled = true;
                console.warn('[camp3d] 英雄模型回退', error);
            }
        }, () => {
            if (!isCurrent()) return;
            parts.primitive.visible = true;
            parts.modelFallback = true;
            parts.modelSettled = true;
        });
    }

    updateCamp(world, dt) {
        const camp = world?.camp;
        const CU = 1 / CAMP_TILE;
        this.campTime += dt;
        const t = this.campTime;
        if (camp?.player && this.campHero) {
            const p = camp.player;
            const targetX = p.x * CU;
            const targetZ = p.y * CU;
            const dx = targetX - this.campHero.position.x;
            const dz = targetZ - this.campHero.position.z;
            const distance = Math.hypot(dx, dz);
            this.campHero.position.x += dx * Math.min(1, dt * 0.02);
            this.campHero.position.z += dz * Math.min(1, dt * 0.02);
            const parts = this.campHeroParts;
            if (parts) {
                parts.moving += (Math.min(1, distance * 7) - parts.moving) * Math.min(1, dt * 0.02);
                const dir = p.facing || { x: 0, y: 1 };
                if (dir.x || dir.y) this.campHero.rotation.y = Math.atan2(dir.x, dir.y);
                const moved = Math.hypot(
                    p.x - (parts.lastX ?? p.x), p.y - (parts.lastY ?? p.y),
                ) > 0.25;
                parts.lastX = p.x;
                parts.lastY = p.y;
                if (parts.modelController) {
                    parts.modelController.setLocomotion(moved ? 'walk' : 'idle');
                    this.campHero.position.y = 0;
                    parts.modelController.update(dt / 1000);
                } else {
                    const walk = parts.moving;
                    this.campHero.position.y = Math.sin(t * 0.014) * 0.055 * walk;
                    parts.legL.rotation.x = Math.sin(t * 0.014) * 0.55 * walk;
                    parts.legR.rotation.x = -Math.sin(t * 0.014) * 0.55 * walk;
                    parts.armL.rotation.x = -Math.sin(t * 0.014) * 0.4 * walk;
                    parts.armR.rotation.x = Math.sin(t * 0.014) * 0.34 * walk;
                }
            }
        }
        for (const flame of this.campFlames) {
            const flick = 0.82 + 0.18 * Math.sin(t * 0.016 + flame.phase) + 0.08 * Math.sin(t * 0.041 + flame.phase * 1.7);
            flame.sprite.scale.set(flame.base.x * flick, flame.base.y * (0.85 + flick * 0.2), 1);
            flame.sprite.material.opacity = 0.65 + 0.3 * flick;
        }
        if (this.campFireLight) {
            this.campFireLight.intensity = 2.1 + Math.sin(t * 0.014) * 0.35 + Math.sin(t * 0.031) * 0.14;
        }
        if (this.campGateRing) {
            this.campGateRing.rotation.z = t * 0.0006;
            this.campGateRing.material.opacity = 0.42 + Math.sin(t * 0.003) * 0.18;
        }
        if (this.campForgeGlow) {
            this.campForgeGlow.material.opacity = 0.4 + Math.sin(t * 0.008) * 0.18;
        }
        if (this.campMonumentRune) {
            this.campMonumentRune.material.opacity = 0.45 + Math.sin(t * 0.004) * 0.25;
        }
        if (this.campEmberOrb) {
            this.campEmberOrb.position.y = 1.45 + Math.sin(t * 0.003) * 0.08;
        }
        if (this.campEmbers) {
            this.campEmbers.rotation.y = t * 0.00004;
            this.campEmbers.position.y = Math.sin(t * 0.0007) * 0.08;
        }

        const p = camp?.player;
        if (!p) return;
        const tx = p.x * CU;
        const tz = p.y * CU;
        if (!this.campCameraReady) {
            this.campAnchor.set(tx, 0, tz);
            this.campCameraReady = true;
        } else {
            const k = Math.min(1, dt * 0.009);
            this.campAnchor.x += (tx - this.campAnchor.x) * k;
            this.campAnchor.z += (tz - this.campAnchor.z) * k;
        }
        this.campAnchor.x = Math.max(2.0, Math.min(CAMP_W - 2.0, this.campAnchor.x));
        this.campAnchor.z = Math.max(2.0, Math.min(CAMP_H - 2.0, this.campAnchor.z));
        const offset = { x: 0, y: 13.2, z: 9.6 };
        this.campCamera.position.set(this.campAnchor.x, offset.y, this.campAnchor.z + offset.z);
        this.tmpVec2.set(this.campAnchor.x, 0.55, this.campAnchor.z - 2.2);
        this.campCamera.lookAt(this.tmpVec2);
    }

    drawCampOverlay(world) {
        const ctx = this.overlayCtx;
        if (!ctx) return;
        const w = this.width;
        const h = this.height;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const camp = world?.camp;
        if (!camp) return;
        const nearId = camp.nearStation || '';
        for (const station of camp.map?.stations || []) {
            const point = this.campProject(station.x, station.y, 2.1);
            if (!point.visible) continue;
            const active = station.id === nearId;
            ctx.save();
            ctx.font = `${active ? 'bold ' : ''}11px "Noto Serif SC", Georgia, serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillStyle = 'rgba(0,0,0,0.62)';
            const padding = 6;
            const width = ctx.measureText(station.label).width + padding * 2;
            ctx.fillRect(point.x - width / 2, point.y - 15, width, 17);
            ctx.strokeStyle = active ? 'rgba(242,212,92,0.9)' : 'rgba(201,162,39,0.34)';
            ctx.lineWidth = 1;
            ctx.strokeRect(point.x - width / 2, point.y - 15, width, 17);
            ctx.fillStyle = active ? '#ffe9a8' : '#d8d0b8';
            ctx.fillText(station.label, point.x, point.y - 3);
            ctx.restore();
        }
        // 轻微暗角，让 DOM HUD 与文字更清晰；营地不需要战争迷雾。
        const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
        vignette.addColorStop(0, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, 'rgba(0,0,0,0.5)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, w, h);
        if (world.view?.prompt) {
            const topInset = this.height < 520 ? Math.min(this.topInset || 0, 46) : (this.topInset || 0);
            this.drawPrompt(ctx, w, h, world.view.prompt, topInset);
        }
    }

    /** 模型工坊控制器：懒建并返回，供入口挂载面板与调用精修接口。 */
    getOrCreateLab() {
        if (!this.lab) this.lab = new ModelLabController(this.canvas);
        this.lab.ensureScene();
        return this.lab;
    }

    clearCampScene() {
        if (this.campHero) {
            this.campHeroParts?.modelInstance?.dispose?.();
            disposeGroup(this.campHero);
        }
        this.campHero = null;
        this.campHeroParts = null;
        this.campHeroKey = '';
        if (this.campScene) disposeGroup(this.campScene);
        this.campScene = null;
        this.campCamera = null;
        this.campGroup = null;
        this.campReady = false;
        this.hasRenderedCamp = false;
        this.campCameraReady = false;
        this.campFlames = [];
        this.campGateRing = null;
        this.campForgeGlow = null;
        this.campMonumentRune = null;
        this.campEmberOrb = null;
        this.campEmbers = null;
        this.campFireLight = null;
    }

    dispose() {
        this.currentRun = null;
        this.clearCampScene();
        this.lab?.dispose();
        this.lab = null;
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        if (this.canvas) {
            this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
            this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
        }
        this.clearEntities();
        disposeGroup(this.mapGroup);
        if (this.menuScene) disposeGroup(this.menuScene);
        for (const entry of this.itemTextures.values()) {
            if (entry.tex) entry.tex.dispose();
        }
        this.itemTextures.clear();
        if (this.glowTexture) this.glowTexture.dispose();
        try {
            this.renderer.dispose();
        } catch (e) {
            // context 已丢失时忽略
        }
    }
}
