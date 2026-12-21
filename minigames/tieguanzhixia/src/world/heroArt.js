// 英雄美术：public/images/heroes 下的透明底静态单图（Q版二头身，面朝右）。
// 三个英雄原型各一张；图片还没加载完或没有登记的原型仍走原来的程序化造型。
import { manifestPathToUrl } from '../ui/publicAsset.js';

// height 是世界高度（英雄节点按 0.78 缩放，带队官按原尺寸），foot 是脚底相对锚点的下移量。
const HERO_ART = {
    guard: { path: 'public/images/heroes/hero_guard.webp', height: 68, foot: 6 },
    ranger: { path: 'public/images/heroes/hero_ranger.webp', height: 66, foot: 5 },
    mage: { path: 'public/images/heroes/hero_mage.webp', height: 66, foot: 5 },
};

const images = {};
let started = false;

export function ensureHeroArt() {
    if (started || typeof document === 'undefined' || typeof Image === 'undefined') return;
    started = true;
    Object.keys(HERO_ART).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0 && image.naturalHeight > 0) images[key] = image; } catch (_) { /* 图不可用时保留程序化造型 */ } };
        image.onerror = () => { };
        image.src = manifestPathToUrl(HERO_ART[key].path, { cacheBust: true });
    });
}

// 英雄与带队官共用一张：带队官的 id 就是待命英雄的原型 id。
export function heroArtKey(hero) {
    const id = hero && hero.id ? String(hero.id) : 'guard';
    return images[id] ? id : '';
}

export function heroSprite(key) {
    const entry = key ? HERO_ART[key] : null;
    const image = key ? images[key] : null;
    if (!entry || !image) return null;
    const h = entry.height;
    return { image, w: h * (image.naturalWidth / image.naturalHeight), h, foot: entry.foot };
}
