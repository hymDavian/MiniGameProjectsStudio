// 技能图标：单张静态图标，按钮下的闪光与冷却反馈仍由程序实时计算。
import { publicAsset } from '../ui/publicAsset.js';

export const SKILL_ICON_PATHS = {
    shield: 'public/images/icons/skill_shield-2b0de8df8c.webp',
    dash: 'public/images/icons/skill_dash-f76098f538.webp',
    recall: 'public/images/icons/skill_recall-19d9c8575b.webp',
    arrow: 'public/images/icons/skill_pierce-64b35b9080.webp',
    curse: 'public/images/icons/skill_curse-783573e0d0.webp',
};

export function skillIconUrl(key) {
    const path = SKILL_ICON_PATHS[key];
    return path ? publicAsset(path) : '';
}
