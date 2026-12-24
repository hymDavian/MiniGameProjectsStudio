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
    ally_crossbow: { path: 'public/images/units/unit_ally_crossbow.webp', height: 36, foot: 3 },
    neutral_fang_scout: { path: 'public/images/units/unit_neutral_fang_scout.webp', height: 36, foot: 4 },
    neutral_fang_slinger: { path: 'public/images/units/unit_neutral_fang_slinger.webp', height: 34, foot: 4 },
    neutral_fang_alpha: { path: 'public/images/units/unit_neutral_fang_alpha.webp', height: 40, foot: 5 },
    neutral_fang_shaman: { path: 'public/images/units/unit_neutral_fang_shaman.webp', height: 36, foot: 4 },
    neutral_fang_king: { path: 'public/images/units/unit_neutral_fang_king.webp', height: 44, foot: 5 },
    neutral_bone_grunt: { path: 'public/images/units/unit_neutral_bone_grunt.webp', height: 36, foot: 4 },
    neutral_bone_bowman: { path: 'public/images/units/unit_neutral_bone_bowman.webp', height: 34, foot: 4 },
    neutral_bone_guard: { path: 'public/images/units/unit_neutral_bone_guard.webp', height: 40, foot: 5 },
    neutral_bone_priest: { path: 'public/images/units/unit_neutral_bone_priest.webp', height: 36, foot: 4 },
    neutral_bone_knight: { path: 'public/images/units/unit_neutral_bone_knight.webp', height: 42, foot: 5 },
    neutral_rock_lizard: { path: 'public/images/units/unit_neutral_rock_lizard.webp', height: 36, foot: 4 },
    neutral_rock_caster: { path: 'public/images/units/unit_neutral_rock_caster.webp', height: 36, foot: 4 },
    neutral_rock_priest: { path: 'public/images/units/unit_neutral_rock_priest.webp', height: 36, foot: 4 },
    neutral_rock_behemoth: { path: 'public/images/units/unit_neutral_rock_behemoth.webp', height: 42, foot: 5 },
    neutral_rock_king: { path: 'public/images/units/unit_neutral_rock_king.webp', height: 46, foot: 6 },
    neutral_bog_thrall: { path: 'public/images/units/unit_neutral_bog_thrall.webp', height: 36, foot: 4 },
    neutral_bog_spitter: { path: 'public/images/units/unit_neutral_bog_spitter.webp', height: 34, foot: 4 },
    neutral_bog_toad: { path: 'public/images/units/unit_neutral_bog_toad.webp', height: 30, foot: 3 },
    neutral_bog_seer: { path: 'public/images/units/unit_neutral_bog_seer.webp', height: 36, foot: 4 },
    neutral_bog_mother: { path: 'public/images/units/unit_neutral_bog_mother.webp', height: 42, foot: 5 },
    neutral_wind_dart: { path: 'public/images/units/unit_neutral_wind_dart.webp', height: 30, foot: 3 },
    neutral_wind_hawk: { path: 'public/images/units/unit_neutral_wind_hawk.webp', height: 34, foot: 4 },
    neutral_wind_thrower: { path: 'public/images/units/unit_neutral_wind_thrower.webp', height: 36, foot: 4 },
    neutral_wind_roc: { path: 'public/images/units/unit_neutral_wind_roc.webp', height: 40, foot: 5 },
    neutral_wind_priest: { path: 'public/images/units/unit_neutral_wind_priest.webp', height: 36, foot: 4 },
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
// 雇佣兵复用现成兵种图（暂无独立贴图，缺口登记在更新计划第 4 节）。
export const UNIT_ART_ALIAS = { bandit: 'shield', boar: 'rider' };

// 现有我方小兵贴图/骨骼属于铁冠人类。新族兵种 id 可与人族重名，所以带 factionId 调用时
// 只有铁冠才映射到现有资源；其他族返回不存在的美术键，绘制端自然回退程序化造型，不静默贴人族图。
const ALLY_ART_OWNER = 'iron-crown';
export function allyArtKey(unit, factionId) {
    const raw = unit && unit.kind ? unit.kind : 'archer';
    const faction = factionId || (unit && unit.factionId) || '';
    if (faction && faction !== ALLY_ART_OWNER) return 'ally_' + faction + '_' + raw;
    const kind = UNIT_ART_ALIAS[raw] || raw;
    return 'ally_' + kind;
}

// 敌方小兵：同样按表取键，缺图时退回程序化造型；中立野怪按 neutralKey 取专属图。
export function foeArtKey(enemy) {
    if (enemy && enemy.neutralKey) {
        return 'neutral_' + enemy.neutralKey;
    }
    const kind = (enemy && enemy.kind) || 'grunt';
    return 'foe_' + kind;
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
