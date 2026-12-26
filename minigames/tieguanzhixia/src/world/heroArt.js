// 英雄美术：public/images/heroes 下的透明底静态单图（Q版二头身，面朝右）。
// 三个英雄原型各一张；图片还没加载完或没有登记的原型仍走原来的程序化造型。
import { manifestPathToUrl } from '../ui/publicAsset.js';

// height 是世界高度（英雄节点按 0.78 缩放，带队官按原尺寸），foot 是脚底相对锚点的下移量。
const HERO_ART = {
    guard: { path: 'public/images/heroes/hero_guard.webp', height: 68, foot: 6 },
    ranger: { path: 'public/images/heroes/hero_ranger.webp', height: 66, foot: 5 },
    mage: { path: 'public/images/heroes/hero_mage.webp', height: 66, foot: 5 },
    cleric: { path: 'public/images/heroes/hero_iron-crown_cleric.webp', height: 70, foot: 6 },
    lancer: { path: 'public/images/heroes/hero_iron-crown_lancer.webp', height: 74, foot: 6 },
    gunner: { path: 'public/images/heroes/hero_iron-crown_gunner.webp', height: 70, foot: 6 },
    commander: { path: 'public/images/heroes/hero_iron-crown_commander.webp', height: 72, foot: 6 },
    'wild-clan:blood-chief': { path: 'public/images/heroes/hero_wild-clan_blood-chief.webp', height: 72, foot: 6 },
    'wild-clan:wolf-mother': { path: 'public/images/heroes/hero_wild-clan_wolf-mother.webp', height: 70, foot: 5 },
    'wild-clan:prophet-shaman': { path: 'public/images/heroes/hero_wild-clan_prophet-shaman.webp', height: 70, foot: 5 },
    'wild-clan:beastlord': { path: 'public/images/heroes/hero_wild-clan_beastlord.webp', height: 78, foot: 6 },
    'bone-legion:bone-lord': { path: 'public/images/heroes/hero_bone-legion_bone-lord.webp', height: 72, foot: 6 },
    'bone-legion:lich': { path: 'public/images/heroes/hero_bone-legion_lich.webp', height: 70, foot: 5 },
    'bone-legion:banshee-queen': { path: 'public/images/heroes/hero_bone-legion_banshee-queen.webp', height: 72, foot: 5 },
    'bone-legion:death-prince': { path: 'public/images/heroes/hero_bone-legion_death-prince.webp', height: 76, foot: 6 },
    'wildwood:wood-warden': { path: 'public/images/heroes/hero_wildwood_wood-warden.webp', height: 72, foot: 6 },
    'wildwood:wind-runner': { path: 'public/images/heroes/hero_wildwood_wind-runner.webp', height: 70, foot: 5 },
    'wildwood:arch-druid': { path: 'public/images/heroes/hero_wildwood_arch-druid.webp', height: 70, foot: 5 },
    'wildwood:ancient-one': { path: 'public/images/heroes/hero_wildwood_ancient-one.webp', height: 80, foot: 6 },
    'magma-empire:forge-prince': { path: 'public/images/heroes/hero_magma-empire_forge-prince.webp', height: 72, foot: 6 },
    'magma-empire:musket-captain': { path: 'public/images/heroes/hero_magma-empire_musket-captain.webp', height: 70, foot: 5 },
    'magma-empire:flame-priest': { path: 'public/images/heroes/hero_magma-empire_flame-priest.webp', height: 70, foot: 5 },
    'magma-empire:siege-lord': { path: 'public/images/heroes/hero_magma-empire_siege-lord.webp', height: 78, foot: 6 },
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

// 现有静态图与分件骨骼只属于铁冠人类；英雄 id 跨阵营可重名，所以外观按 factionId 判定归属：
// 新族英雄即使 id 与铁冠相同，也不静默套用铁冠贴图/骨骼，而是走程序化造型。
// 未带 factionId 的旧调用（如演练入口）保持原行为，兼容单族版本。
const HERO_ART_OWNER = 'iron-crown';
export function heroUsesIronCrownArt(hero) {
    const factionId = hero && hero.factionId ? String(hero.factionId) : '';
    return !factionId || factionId === HERO_ART_OWNER;
}

// 英雄与带队官共用一张：带队官的 id 就是待命英雄的原型 id。
// 铁冠用英雄 id；其他族用 faction:id，避免同名英雄误用人族立绘。
export function heroArtKey(hero) {
    const id = hero && hero.id ? String(hero.id) : '';
    if (!id) return '';
    if (!heroUsesIronCrownArt(hero)) {
        const factionId = hero && hero.factionId ? String(hero.factionId) : '';
        const key = factionId + ':' + id;
        return images[key] ? key : '';
    }
    return images[id] ? id : '';
}

// 分件骨骼键：铁冠开局三人沿用 hero_<id>，扩编英雄用 hero_iron-crown_<id>，
// 其他族用 hero_<faction>_<id>。清单里没有对应装配时，绘制端继续贴静态单图。
export function heroRigKey(hero) {
    const id = hero && hero.id ? String(hero.id) : '';
    if (!id) return '';
    const factionId = hero && hero.factionId ? String(hero.factionId) : '';
    if (factionId && factionId !== HERO_ART_OWNER) return 'hero_' + factionId + '_' + id;
    if (id === 'guard' || id === 'ranger' || id === 'mage') return 'hero_' + id;
    return 'hero_iron-crown_' + id;
}

export function heroSprite(key) {
    const entry = key ? HERO_ART[key] : null;
    const image = key ? images[key] : null;
    if (!entry || !image) return null;
    const h = entry.height;
    return { image, w: h * (image.naturalWidth / image.naturalHeight), h, foot: entry.foot };
}
