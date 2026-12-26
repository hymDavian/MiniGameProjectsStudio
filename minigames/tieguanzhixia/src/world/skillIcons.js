// 技能图标：单张静态图标，按钮下的闪光与冷却反馈仍由程序实时计算。
import { publicAsset } from '../ui/publicAsset.js';

export const SKILL_ICON_PATHS = {
    shield: 'public/images/icons/skill_shield-2b0de8df8c.webp',
    recall: 'public/images/icons/skill_recall-19d9c8575b.webp',
    arrow: 'public/images/icons/skill_pierce-64b35b9080.webp',
    curse: 'public/images/icons/skill_curse-783573e0d0.webp',
    'guard-wall': 'public/images/icons/skill_guard-wall.webp',
    'guarding-stance': 'public/images/icons/skill_guard-wall.webp',
    'rapid-volley': 'public/images/icons/skill_rapid-volley.webp',
    'rejuvenation': 'public/images/icons/skill_rejuvenation.webp',
    'iron-quake': 'public/images/icons/skill_iron-quake.webp',
    'thorn-trap': 'public/images/icons/skill_thorn-bind.webp',
    'flame-storm': 'public/images/icons/skill_flame-storm.webp',
    'lancer-charge': 'public/images/icons/skill_lancer-charge.webp',
    'lancer-sweep': 'public/images/icons/skill_lancer-sweep.webp',
    totem: 'public/images/icons/skill_totem.webp',
    corpse: 'public/images/icons/skill_corpse.webp',
    stealth: 'public/images/icons/skill_stealth.webp',
    root: 'public/images/icons/skill_root.webp',
    'magma-breath': 'public/images/icons/skill_magma-breath.webp',
    'moon-well': 'public/images/icons/skill_moon-well.webp',
};

export function skillIconUrl(key) {
    const path = SKILL_ICON_PATHS[key];
    return path ? publicAsset(path) : '';
}
