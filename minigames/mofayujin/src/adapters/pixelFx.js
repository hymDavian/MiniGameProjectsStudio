// @ts-check
/**
 * pixelfx 序列帧的播放层：全部是纯函数 + 一层图片缓存，不引入 pixelfx 运行时代码。
 *
 * - PIXEL_FX_SHEETS / PIXEL_FX_KINDS 由 tools/import-pixelfx.mjs 生成的静态数据提供；
 * - 帧网格是规则排列（columns 列），所以运行时不需要 fetch frames.json；
 * - 帧选择按「生命期比例 → 序列帧时间」映射，特效时长由规则层 age/ttl 决定，与倍速自动同步；
 * - burst 是渲染层派生的瞬时特效（击杀、建塔、波次、开箱），不入存档、不影响规则。
 */
import { PIXEL_FX_SHEETS, PIXEL_FX_KINDS } from './pixelFxCatalog.js';
import { publicAsset } from '../ui/publicAsset.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));

/** 游戏事件 kind → sheet key；未登记返回 ''。 */
export function pixelFxKey(kind) {
    if (typeof kind !== 'string') return '';
    return PIXEL_FX_KINDS[kind] || (PIXEL_FX_SHEETS[kind] ? kind : '');
}

/** sheet 是否存在。 */
export function pixelFxSheet(key) {
    return PIXEL_FX_SHEETS[key || ''] || null;
}

/**
 * 取 elapsedMs 对应的帧网格坐标；播完的一次性特效返回 null。
 * @returns {{index:number,sx:number,sy:number,w:number,h:number}|null}
 */
export function pixelFxFrame(sheet, elapsedMs) {
    if (!sheet || !(sheet.count > 0) || !(sheet.columns > 0)) return null;
    const ms = Math.max(0, Number(elapsedMs) || 0);
    let index = Math.floor(ms / Math.max(1, sheet.frameMs));
    if (sheet.loop) index = index % sheet.count;
    else if (index >= sheet.count) return null;
    return {
        index,
        sx: (index % sheet.columns) * sheet.w,
        sy: Math.floor(index / sheet.columns) * sheet.h,
        w: sheet.w, h: sheet.h,
    };
}

/** 按目标半径估算像素帧放大倍率，避免小火花被拉成一整屏。 */
export function pixelFxScale(sheet, radius = 60) {
    if (!sheet) return 1;
    return clamp(radius / Math.max(1, Math.max(sheet.w, sheet.h) * 0.42), 0.35, 2.8);
}

/** 帧在画布上的目标矩形；pivot 是特效原点在帧内的像素位置。 */
export function pixelFxRect(sheet, frame, x, y, scale = 1) {
    if (!sheet || !frame) return null;
    const s = clamp(scale, 0.1, 6);
    const pivot = sheet.pivot || [sheet.w / 2, sheet.h / 2];
    return {
        dx: x - pivot[0] * s, dy: y - pivot[1] * s,
        dw: frame.w * s, dh: frame.h * s,
    };
}

/** 序列帧图片懒加载缓存：未加载完成前返回 null，渲染器自然退回 Canvas 光环。 */
export class PixelFxImages {
    constructor({ resolveUrl = publicAsset, createImage } = {}) {
        this.resolveUrl = resolveUrl;
        this.createImage = createImage || (() => (typeof Image !== 'undefined' ? new Image() : null));
        this.cache = new Map();
    }
    get(key) {
        const sheet = pixelFxSheet(key);
        if (!sheet || !this.resolveUrl) return null;
        let img = this.cache.get(key);
        if (!img) {
            img = this.createImage();
            if (!img) return null;
            try { img.src = this.resolveUrl(sheet.path); } catch { return null; }
            this.cache.set(key, img);
        }
        return img.complete && img.naturalWidth > 0 ? img : null;
    }
    /** 开局预热常用帧，避免第一下打击只有光环。 */
    preload(keys = ['hit', 'blast', 'death', 'frost', 'skill', 'heal']) {
        for (const kind of keys) { const key = pixelFxKey(kind); if (key) this.get(key); }
    }
    dispose() { this.cache.clear(); }
}

/* ===== 渲染层派生的瞬时特效 ===== */

const BURST_RADIUS = Object.freeze({
    hit: 34, death: 96, kill: 96, blast: 120, crit: 130, build: 110, upgrade: 110,
    wall: 90, frost: 110, slow: 110, trapRoot: 110, skill: 160, heal: 90,
    coin: 70, reward: 70, chest: 170, level: 150, victory: 220, wave: 140, core_hit: 150,
});

/**
 * 造一个渲染层瞬时特效。seq 只用于生成 id，绝不读规则层随机数。
 * @returns {{id:string,kind:string,x:number,y:number,age:number,ttl:number,radius:number}}
 */
export function makeBurst(kind, x, y, { seq = 0, radius, ttl } = {}) {
    const k = typeof kind === 'string' ? kind : 'hit';
    return {
        id: `burst:${seq}`, kind: k,
        x: Number(x) || 0, y: Number(y) || 0,
        age: 0, ttl: Math.max(120, Number(ttl) || 620),
        radius: Math.max(10, Number(radius) || BURST_RADIUS[k] || 80),
    };
}

/** 推进所有瞬时特效，返回新数组（不改入参），并限制并发上限。 */
export function stepBursts(bursts, deltaMs, max = 24) {
    if (!Array.isArray(bursts) || !bursts.length) return [];
    const dt = Math.max(0, Number(deltaMs) || 0);
    const next = [];
    for (const burst of bursts) {
        const age = burst.age + dt;
        if (age < burst.ttl) next.push({ ...burst, age });
    }
    return next.length > max ? next.slice(next.length - max) : next;
}

/** 生命期 0~1；也用作序列帧的 elapsedMs 与透明度。 */
export function burstLife(burst) {
    return burst ? clamp(burst.age / Math.max(1, burst.ttl), 0, 1) : 1;
}

/** 一个 burst 的绘制参数（帧、矩形、透明度）；图片未就绪时 frame 为 null，由渲染器画 Canvas 兜底。 */
export function burstDraw(burst, sheet, image) {
    if (!burst || !sheet) return null;
    const life = burstLife(burst);
    const frame = pixelFxFrame(sheet, life * sheet.durationMs);
    if (!frame) return null;
    const scale = pixelFxScale(sheet, burst.radius * (0.85 + life * 0.35));
    const rect = pixelFxRect(sheet, frame, burst.x, burst.y, scale);
    return { frame, rect, life, image: image || null, alpha: 1 - life * life };
}
