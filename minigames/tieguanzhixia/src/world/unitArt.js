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
    ally_spearman: { path: 'public/images/units/unit_ally_spearman.webp', height: 36, foot: 3 },
    ally_priest: { path: 'public/images/units/unit_ally_priest.webp', height: 36, foot: 3 },
    ally_catapult: { path: 'public/images/units/unit_ally_catapult.webp', height: 42, foot: 4 },
    ally_knight: { path: 'public/images/units/unit_ally_knight.webp', height: 46, foot: 4 },
    ally_militia: { path: 'public/images/units/unit_ally_militia.webp', height: 36, foot: 3 },
    ally_scout: { path: 'public/images/units/unit_ally_scout.webp', height: 36, foot: 3 },
    ally_ram: { path: 'public/images/units/unit_ally_ram.webp', height: 42, foot: 4 },
    ally_engineer: { path: 'public/images/units/unit_ally_engineer.webp', height: 36, foot: 3 },
    ally_pyromancer: { path: 'public/images/units/unit_ally_pyromancer.webp', height: 36, foot: 3 },
    ally_warlock: { path: 'public/images/units/unit_ally_warlock.webp', height: 36, foot: 3 },
    'ally_wild-clan_worker': { path: 'public/images/units/unit_ally_wild-clan_worker.webp', height: 32, foot: 3 },
    'ally_wild-clan_axeman': { path: 'public/images/units/unit_ally_wild-clan_axeman.webp', height: 36, foot: 3 },
    'ally_wild-clan_thrower': { path: 'public/images/units/unit_ally_wild-clan_thrower.webp', height: 36, foot: 3 },
    'ally_wild-clan_wolf-rider': { path: 'public/images/units/unit_ally_wild-clan_wolf-rider.webp', height: 46, foot: 4 },
    'ally_wild-clan_headhunter': { path: 'public/images/units/unit_ally_wild-clan_headhunter.webp', height: 36, foot: 3 },
    'ally_wild-clan_shaman': { path: 'public/images/units/unit_ally_wild-clan_shaman.webp', height: 36, foot: 3 },
    'ally_wild-clan_beast': { path: 'public/images/units/unit_ally_wild-clan_beast.webp', height: 50, foot: 6 },
    'ally_bone-legion_worker': { path: 'public/images/units/unit_ally_bone-legion_worker.webp', height: 32, foot: 3 },
    'ally_bone-legion_skeleton': { path: 'public/images/units/unit_ally_bone-legion_skeleton.webp', height: 36, foot: 3 },
    'ally_bone-legion_bone-archer': { path: 'public/images/units/unit_ally_bone-legion_bone-archer.webp', height: 36, foot: 3 },
    'ally_bone-legion_ghoul': { path: 'public/images/units/unit_ally_bone-legion_ghoul.webp', height: 36, foot: 3 },
    'ally_bone-legion_death-knight': { path: 'public/images/units/unit_ally_bone-legion_death-knight.webp', height: 46, foot: 4 },
    'ally_bone-legion_crypt-witch': { path: 'public/images/units/unit_ally_bone-legion_crypt-witch.webp', height: 36, foot: 3 },
    'ally_bone-legion_bone-golem': { path: 'public/images/units/unit_ally_bone-legion_bone-golem.webp', height: 50, foot: 6 },
    'ally_wildwood_worker': { path: 'public/images/units/unit_ally_wildwood_worker.webp', height: 32, foot: 3 },
    'ally_wildwood_thorn-guard': { path: 'public/images/units/unit_ally_wildwood_thorn-guard.webp', height: 36, foot: 3 },
    'ally_wildwood_stalker': { path: 'public/images/units/unit_ally_wildwood_stalker.webp', height: 36, foot: 3 },
    'ally_wildwood_treant': { path: 'public/images/units/unit_ally_wildwood_treant.webp', height: 48, foot: 5 },
    'ally_wildwood_hawk-rider': { path: 'public/images/units/unit_ally_wildwood_hawk-rider.webp', height: 46, foot: 7 },
    'ally_wildwood_druid': { path: 'public/images/units/unit_ally_wildwood_druid.webp', height: 36, foot: 3 },
    'ally_wildwood_ancient-guardian': { path: 'public/images/units/unit_ally_wildwood_ancient-guardian.webp', height: 52, foot: 6 },
    'ally_magma-empire_worker': { path: 'public/images/units/unit_ally_magma-empire_worker.webp', height: 32, foot: 3 },
    'ally_magma-empire_hammer-infantry': { path: 'public/images/units/unit_ally_magma-empire_hammer-infantry.webp', height: 36, foot: 3 },
    'ally_magma-empire_musketeer': { path: 'public/images/units/unit_ally_magma-empire_musketeer.webp', height: 36, foot: 3 },
    'ally_magma-empire_mortar': { path: 'public/images/units/unit_ally_magma-empire_mortar.webp', height: 42, foot: 4 },
    'ally_magma-empire_siege-tank': { path: 'public/images/units/unit_ally_magma-empire_siege-tank.webp', height: 46, foot: 4 },
    'ally_magma-empire_sapper': { path: 'public/images/units/unit_ally_magma-empire_sapper.webp', height: 36, foot: 3 },
    'ally_magma-empire_fire-bomber': { path: 'public/images/units/unit_ally_magma-empire_fire-bomber.webp', height: 36, foot: 3 },
    'ally_magma-empire_magma-beast': { path: 'public/images/units/unit_ally_magma-empire_magma-beast.webp', height: 50, foot: 6 },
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

// 铁冠兵种走 ally_<kind>；其他族走 ally_<faction>_<kind>。缺图或未加载时绘制端回退程序化造型，不静默贴人族图。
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
