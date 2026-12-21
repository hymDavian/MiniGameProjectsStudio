// 小兵美术：public/images/units 下的透明底静态单图。
// 已登记的兵种换成正式图，其余兵种继续用原来的程序化造型；未加载时自动退回程序化造型。
import { manifestPathToUrl } from '../ui/publicAsset.js';

// height 是“标准体型”下的世界高度（敌方单位随后再乘各自的半径缩放），foot 是脚底相对锚点的下移量。
const UNIT_ART = {
    ally_worker: { path: 'public/images/units/unit_ally_worker.webp', height: 32, foot: 3 },
    ally_shield: { path: 'public/images/units/unit_ally_shield.webp', height: 36, foot: 4 },
    ally_archer: { path: 'public/images/units/unit_ally_archer.webp', height: 36, foot: 3 },
    foe_grunt: { path: 'public/images/units/unit_foe_grunt.webp', height: 40, foot: 5 },
    foe_archer: { path: 'public/images/units/unit_foe_archer.webp', height: 40, foot: 5 },
    foe_brute: { path: 'public/images/units/unit_foe_brute.webp', height: 46, foot: 6 },
    ally_rider: { path: 'public/images/units/unit_ally_rider.webp', height: 46, foot: 4 },
    ally_wader: { path: 'public/images/units/unit_ally_wader.webp', height: 36, foot: 3 },
    ally_medic: { path: 'public/images/units/unit_ally_medic.webp', height: 36, foot: 3 },
    ally_flyer: { path: 'public/images/units/unit_ally_flyer.webp', height: 44, foot: 7 },
    foe_medic: { path: 'public/images/units/unit_foe_medic.webp', height: 40, foot: 5 },
    foe_flyer: { path: 'public/images/units/unit_foe_flyer.webp', height: 44, foot: 6 },
};

const images = {};
let started = false;

export function ensureUnitArt() {
    if (started || typeof document === 'undefined' || typeof Image === 'undefined') return;
    started = true;
    Object.keys(UNIT_ART).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0 && image.naturalHeight > 0) images[key] = image; } catch (_) { /* 图不可用时保留程序化造型 */ } };
        image.onerror = () => { };
        image.src = manifestPathToUrl(UNIT_ART[key].path, { cacheBust: true });
    });
}

// 我方小兵：表里有的兵种用正式图，图片还没加载完或没有登记的兵种仍走程序化造型（按弓手兜底）。
export function allyArtKey(unit) {
    const kind = unit && unit.kind ? unit.kind : 'archer';
    return images['ally_' + kind] ? 'ally_' + kind : '';
}

// 敌方小兵：同样按表取图，缺图时退回程序化造型。
export function foeArtKey(enemy) {
    const kind = (enemy && enemy.kind) || 'grunt';
    return images['foe_' + kind] ? 'foe_' + kind : '';
}

export function unitSprite(key) {
    const entry = key ? UNIT_ART[key] : null;
    const image = key ? images[key] : null;
    if (!entry || !image) return null;
    const h = entry.height;
    return { image, w: h * (image.naturalWidth / image.naturalHeight), h, foot: entry.foot };
}

export function unitArtReady() {
    return Object.keys(UNIT_ART).every(key => Boolean(images[key]));
}
