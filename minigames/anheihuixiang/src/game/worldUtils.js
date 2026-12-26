/**
 * 世界系统纯函数/纯常量集合。
 *
 * 这里只放不依赖 WorldSystem 运行态（this.world / this.profile / run）、
 * 不反向引用 world.js 的纯工具与几何/ID 辅助；保持无循环依赖。
 * 主文件仍经本地导入复用，对外运行时解构路径不变。
 */

import { ELEMENTS } from './data/core.js';

/** 死亡局时长格式化：分:秒，非数值/负数按 0 处理。 */
export function formatDeathDuration(sec) {
    const n = Math.max(0, Math.round(Number(sec) || 0));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

/** 死亡动作内部代码 → 可读标签；未登记代码不在玩家文案中出现（快照仍保留原值）。 */
const DEATH_ACTION_LABELS = {
    mirror: '镜像反击',
    death_nova: '死亡新星',
    explosion: '爆炸',
    dash: '冲锋',
    boss_magic: '首领秘法',
    zone: '危险区域',
    telegraph: '预警攻击',
};

/** 死亡原因文案：来源 · 动作类型 · 元素；缺字段安全降级。 */
export function describeDeathCause(cause) {
    const c = cause || {};
    const source = String(c.source || '');
    const element = String(c.element || 'physical');
    const action = String(c.action || '');
    const elName = ELEMENTS[element]?.name || '';
    let actionLabel = DEATH_ACTION_LABELS[action] || '';
    if (!actionLabel && action.startsWith('trap:')) actionLabel = '陷阱';
    const parts = [];
    if (source) parts.push(source);
    if (actionLabel) parts.push(actionLabel);
    if (elName && element !== 'physical') parts.push(elName);
    return parts.join(' · ');
}

/** 角色槽：基础槽位与系统允许的最大槽位。 */
export const BASE_SLOT_COUNT = 3;
export const MAX_SLOT_COUNT = 6;

/** 存档存储键：当前角色槽（legacy 单槽）与账号级多角色槽。 */
export const SAVE_KEY = 'darkEchoProfile';
export const SAVE_SLOTS_KEY = 'darkEchoProfiles';

/** 角色槽扩充对应的付费商品编码 / 权益令牌。 */
export const CHARACTER_SLOT_CODE = 'character_slot';
export const CHARACTER_SLOT_TOKEN = 'character_slot_token';

/** 空角色槽数组：槽位条目为 null 或已清洗的角色档案。 */
export function emptySlots() {
    return new Array(MAX_SLOT_COUNT).fill(null);
}

/** 排行榜只保存展示状态，不进入角色存档。 */
export function emptyLeaderboardState() {
    return {
        supported: null,
        loading: false,
        loadedAt: 0,
        error: '',
        myScores: {},
        opening: '',
        submitting: false,
        lastSubmit: null,
        lastOpen: null,
    };
}

/** 向量归一化；零向量返回零向量，避免除零。 */
export function norm(x, y) {
    const d = Math.hypot(x, y);
    if (d < 0.0001) return { x: 0, y: 0 };
    return { x: x / d, y: y / d };
}

/** 两点欧氏距离。 */
export function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 角度差（绝对值，弧度，落 [0, PI]）。 */
export function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
}

/** 最短弧带符号差值：返回 target - current，落在 [-PI, PI]，便于按角速度平滑转向。 */
export function signedAngleDiff(target, current) {
    let d = target - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}

/** 把 current 朝 target 以 maxStep（弧度）匀速逼近，返回新角度。 */
export function turnAngleToward(current, target, maxStep) {
    const d = signedAngleDiff(target, current);
    if (Math.abs(d) <= maxStep) return target;
    return current + Math.sign(d) * maxStep;
}

/** 生成带前缀的短随机 ID。 */
export function uid(prefix) {
    return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 100000).toString(36)}`;
}

/** 只有真正值得打断视线的物品才使用醒目的大提示。 */
export function isValuableItem(item) {
    return !!item && (
        item.rarity === 'unique'
        || item.rarity === 'set'
        || !!item.runeword
        || (item.kind === 'rune' && Number(item.tier) + 1 >= 15)
        || (item.kind === 'gem' && Number(item.tier) >= 3)
        || item.kind === 'shard'
    );
}
