// 战斗特效贴图：public/images/vfx 下的透明底单帧，缺图时调用方保留程序化兜底。
import { manifestPathToUrl } from '../ui/publicAsset.js';

const VFX_ART = {
    guard: 'public/images/vfx/fx_skill_shield_wall.webp',
    heal: 'public/images/vfx/fx_skill_group_heal.webp',
    volley: 'public/images/vfx/fx_skill_multi_shot.webp',
    spring: 'public/images/vfx/fx_skill_purifying_spring.webp',
    quake: 'public/images/vfx/fx_skill_earthbreaker.webp',
    trap: 'public/images/vfx/fx_skill_plague_field.webp',
    flame: 'public/images/vfx/fx_skill_flame_burst.webp',
    charge: 'public/images/vfx/fx_skill_hammer_smash.webp',
    sweep: 'public/images/vfx/fx_skill_war_chant.webp',
    fang_attack: 'public/images/vfx/fx_neutral_fang_attack.webp',
    fang_hit: 'public/images/vfx/fx_neutral_fang_hit.webp',
    fang_king_attack: 'public/images/vfx/fx_neutral_fang_king_attack.webp',
    fang_king_hit: 'public/images/vfx/fx_neutral_fang_king_hit.webp',
    bone_attack: 'public/images/vfx/fx_neutral_bone_attack.webp',
    bone_hit: 'public/images/vfx/fx_neutral_bone_hit.webp',
    bone_knight_attack: 'public/images/vfx/fx_neutral_bone_knight_attack.webp',
    bone_knight_hit: 'public/images/vfx/fx_neutral_bone_knight_hit.webp',
    rock_attack: 'public/images/vfx/fx_neutral_rock_attack.webp',
    rock_hit: 'public/images/vfx/fx_neutral_rock_hit.webp',
    rock_king_attack: 'public/images/vfx/fx_neutral_rock_king_attack.webp',
    rock_king_hit: 'public/images/vfx/fx_neutral_rock_king_hit.webp',
    bog_attack: 'public/images/vfx/fx_neutral_bog_attack.webp',
    bog_hit: 'public/images/vfx/fx_neutral_bog_hit.webp',
    bog_mother_attack: 'public/images/vfx/fx_neutral_bog_mother_attack.webp',
    bog_mother_hit: 'public/images/vfx/fx_neutral_bog_mother_hit.webp',
    wind_attack: 'public/images/vfx/fx_neutral_wind_attack.webp',
    wind_hit: 'public/images/vfx/fx_neutral_wind_hit.webp',
    wind_roc_attack: 'public/images/vfx/fx_neutral_wind_roc_attack.webp',
    wind_roc_hit: 'public/images/vfx/fx_neutral_wind_roc_hit.webp',
};

const images = {};
let started = false;

export function ensureCombatVfx() {
    if (started || typeof document === 'undefined' || typeof Image === 'undefined') return;
    started = true;
    Object.keys(VFX_ART).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0 && image.naturalHeight > 0) images[key] = image; } catch (_) { /* 缺图时保留程序化特效 */ } };
        image.onerror = () => { };
        image.src = manifestPathToUrl(VFX_ART[key], { cacheBust: true });
    });
}

export function combatVfx(key) {
    return key ? images[key] || null : null;
}
