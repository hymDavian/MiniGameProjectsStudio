/**
 * 模型工坊（Lab）配置：可选模型 / 武器清单、相机与帧定位常量。
 *
 * 开发期作为武器挂点与动作帧精修工具；雕像模式（Statue）为本批不实现的演进方向。
 * 清单由现有模型 / 武器配置动态生成，新增模型或武器后自动出现在选择列表，无需手改这里。
 */
import { MONSTER_MODEL_CONFIG, monsterModelKey } from '../monsterModels.js';
import { HERO_MODEL_CONFIG } from '../heroModels.js';
import { WEAPON_CONFIG } from '../weaponAttach.js';
import { MONSTERS, BOSSES } from '../data/monsters.js';

/** 英雄职业展示名（与 classes.js 的 classId 对齐；缺失时回退 key）。 */
const HERO_LABELS = {
    sorceress: '法师 · 女巫',
    paladin: '圣骑',
    berserker: '狂战士',
    druid: '德鲁伊',
};

/**
 * 怪物选项：遍历怪物注册表（普通怪 + Boss），按 monsterModelKey 解析到可复用的模型键；
 * 无可复用模型（程序化回退占位）的怪物暂不列入手册，避免空模型条目。
 */
function buildMonsterOptions() {
    const list = [];
    const push = (def, isBoss) => {
        const modelKey = monsterModelKey({ key: def.key, isBoss });
        if (!modelKey || !MONSTER_MODEL_CONFIG[modelKey]?.path) return;
        list.push({
            kind: 'monster',
            key: def.key,
            label: (isBoss ? 'Boss · ' : '') + def.name,
            modelKey,
            tint: def.color,
            boss: isBoss,
        });
    };
    for (const m of MONSTERS) push(m, false);
    for (const b of BOSSES) push(b, true);
    return list;
}

/** 可选模型：英雄 + 可解析到复用模型的怪物（含 T10 新怪与新 Boss）。 */
export const MODEL_OPTIONS = (() => {
    const list = [];
    for (const [key, def] of Object.entries(HERO_MODEL_CONFIG || {})) {
        list.push({ kind: 'hero', key, label: HERO_LABELS[key] || key });
    }
    list.push(...buildMonsterOptions());
    return list;
})();

/** 可选武器：现有 WEAPON_CONFIG 全部条目（本批均为怪物手持件）。 */
export const WEAPON_OPTIONS = Object.entries(WEAPON_CONFIG || {}).map(([key, cfg]) => ({
    key,
    hand: cfg.hand || 'right',
    label: key,
}));

/** Lab 视角与帧定位参考常量。 */
export const LAB_DEFAULTS = Object.freeze({
    /** 相机环绕目标点（模型脚底对齐到 y=0 附近，抬高一点对准躯干）。 */
    target: { x: 0, y: 1.1, z: 0 },
    /** 初始环绕距离 / 俯仰角（弧度）/ 方位角（弧度）。 */
    distance: 3.4,
    minDistance: 1.2,
    maxDistance: 9,
    pitch: 0.18,
    azimuth: 0,
    /** 面板估算帧率（动作帧号换算用）；真实片段时长以 clip.duration 为准。 */
    frameRate: 30,
    /** 变换控件步长：位置 / 缩放细调，旋转按角度输入。 */
    positionStep: 0.001,
    rotationStepDeg: 1,
    scaleStep: 0.01,
});

/** 模式开关：lab=开发精修；statue=营地雕像 DIY（本批不实现）。 */
export const LAB_MODE = Object.freeze({
    mode: 'lab',
});
