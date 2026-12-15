/** 教学进度属于角色存档。v1 兼容两段式教学；receiptVersion=1 记录领取/消费，不依赖材料背包实例。 */
export const TUTORIAL_STEPS = ['welcome', 'controls', 'move', 'attack', 'pickup', 'inspect',
    'affixes', 'equip', 'potion', 'socket1', 'socket2', 'runeword', 'furnace', 'cube', 'finish',
    'done', 'skipped'];

/** 首局基础课：只教移动、攻击、拾取、装备与药水。 */
export const TUTORIAL_BASICS_STEPS = ['move', 'attack', 'pickup', 'equip', 'potion'];
/** 营地进阶课：获得 2 枚符文并回营地后触发。 */
export const TUTORIAL_CRAFT_STEPS = ['socket1', 'socket2', 'runeword', 'furnace', 'cube', 'finish'];

const CRAFT_SET = new Set(TUTORIAL_CRAFT_STEPS);
// 旧版把欢迎/界面说明和词缀阅读串在首局里；迁移时直接落到真实操作步骤，避免旧档卡在已删除步骤。
const LEGACY_STEP_MAP = { welcome: 'move', controls: 'move', inspect: 'equip', affixes: 'equip' };
const ITEM_KEYS = ['sample', 'base', 'rune1', 'rune2', 'gem1', 'gem2', 'gem3'];

export function newTutorial() {
    return {
        version: 1, receiptVersion: 1, active: true, phase: 'basics', step: 'move', earned: false,
        basicsDone: false, craftDone: false, crafted: false, campLesson: false, seed: 83261,
        ids: {}, received: {}, consumed: {},
    };
}

export function sanitizeTutorial(raw) {
    if (!raw || raw.version !== 1) return null;
    let step = LEGACY_STEP_MAP[raw.step] || raw.step;
    if (!TUTORIAL_STEPS.includes(step)) step = raw.active === true ? 'move' : 'done';
    const ids = {};
    const received = {};
    const consumed = {};
    for (const key of ITEM_KEYS) {
        if (typeof raw.ids?.[key] === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(raw.ids[key])) ids[key] = raw.ids[key];
        if (raw.received?.[key] === true) received[key] = true;
        if (raw.consumed?.[key] === true) { received[key] = true; consumed[key] = true; }
    }
    // 旧档没有两段字段：按原步骤推断已学内容，绝不重放已完成教学。
    const hasPhaseFields = raw.basicsDone !== undefined || raw.craftDone !== undefined || raw.phase !== undefined;
    const legacyCraft = CRAFT_SET.has(step);
    const legacyComplete = step === 'done' || step === 'skipped';
    const basicsDone = hasPhaseFields
        ? raw.basicsDone === true
        : (legacyCraft || legacyComplete);
    const craftDone = hasPhaseFields
        ? raw.craftDone === true
        : legacyComplete;
    let phase = ['basics', 'craft', 'complete'].includes(raw.phase) ? raw.phase
        : legacyCraft ? 'craft' : legacyComplete ? 'complete' : 'basics';
    if (basicsDone && !craftDone && phase === 'basics') phase = 'complete';
    if (craftDone) phase = 'complete';
    return {
        version: 1, receiptVersion: 1, step,
        active: raw.active === true && step !== 'done' && step !== 'skipped',
        phase,
        basicsDone, craftDone,
        earned: raw.earned === true, crafted: raw.crafted === true,
        campLesson: raw.campLesson === true,
        seed: Number.isFinite(raw.seed) ? (raw.seed >>> 0) : 83261, ids, received, consumed,
    };
}