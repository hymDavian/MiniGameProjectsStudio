// 地形美术资源：读取 public/images/terrain 下的平铺纹理，转成画布平铺块并缓存成画布图案。
// 纹理未加载或加载失败时，绘制方会退回原来的纯色，不影响可玩性。
import { manifestPathToUrl } from '../ui/publicAsset.js';

// 512 像素平铺块与纹理原尺寸一致：1:1 显示不糊，且同一块在战场上重复次数减半。
const TILE = 512;
const TEXTURES = {
    grass: 'public/images/terrain/terrain_grass.webp',
    water: 'public/images/terrain/terrain_water.webp',
    dirt: 'public/images/terrain/terrain_dirt.webp',
};
const tiles = {};
const patterns = typeof WeakMap === 'function' ? new WeakMap() : null;
let started = false;

function makeTile(image) {
    const canvas = document.createElement('canvas');
    canvas.width = TILE; canvas.height = TILE;
    const painter = canvas.getContext('2d');
    painter.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in painter) painter.imageSmoothingQuality = 'high';
    painter.drawImage(image, 0, 0, TILE, TILE);
    return canvas;
}

export function ensureTerrainArt() {
    if (started || typeof document === 'undefined') return;
    started = true;
    Object.keys(TEXTURES).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0) tiles[key] = makeTile(image); } catch (_) { /* 纹理不可用时保留纯色降级 */ } };
        image.onerror = () => { };
        // 换图后要拿到新文件：带上构建缓存标记，避免浏览器继续用旧平铺块。
        image.src = manifestPathToUrl(TEXTURES[key], { cacheBust: true });
    });
}

export function terrainPattern(ctx, key) {
    const tile = tiles[key];
    if (!tile || !patterns) return null;
    let cache = patterns.get(ctx);
    if (!cache) { cache = {}; patterns.set(ctx, cache); }
    if (!cache[key]) {
        try { cache[key] = ctx.createPattern(tile, 'repeat'); } catch (_) { cache[key] = null; }
    }
    return cache[key];
}

export function terrainArtReady() {
    return Object.keys(TEXTURES).every(key => Boolean(tiles[key]));
}
