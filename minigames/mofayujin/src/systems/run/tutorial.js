// @ts-check
/**
 * 首局三步引导（只读派生，不发奖、不解锁、不改状态）。
 *
 * 规则口径见 docs/tower-defense-redesign.md R0：第一趟（firstWindowOnlyExtract）
 * 固定 建塔 → 采集守线 → 撤离 三步；第二趟起引导关闭。
 * 「回塔升级」是营地侧步骤，由主页视图按 progress.runs 派生，不在本模块。
 *
 * 首局已预置两座推荐箭塔，因此备战阶段直接进入「开始防守」引导；
 * 若玩家把塔全卖光，才回退到"先放一座防御塔"。
 */

/** 首局推荐落点（与 state.js 预置塔一致，仅用于教学高亮提示）。 */
export const STARTER_TOWER_SPOTS = [
    { x: 360, y: 380 },
    { x: 360, y: 700 }
];

/** @param {any} run @returns {{step:string,index:number,title:string,hint:string}|null} */
export function tutorialStep(run) {
    if (!run || !run.firstWindowOnlyExtract) return null;
    const phase = run.phase;
    if (phase === 'choice') {
        return { step: 'extract', index: 3, title: '本趟先撤离',
            hint: '带走已采货物回营地；升级戒指容量与塔基础后，再带着成长重新出发。' };
    }
    const hasTower = (run.towers || []).some(t => t.hp > 0 && !t.destroyed);
    if (!hasTower) {
        return { step: 'build', index: 1, title: '先放一座防御塔',
            hint: '按住底部箭塔图标拖到战场左侧空地，或点一块空地选择箭塔建造；没有防线不能开始防守。' };
    }
    if (phase === 'prepare') {
        return { step: 'start', index: 1, title: '防线已就位 · 开始防守',
            hint: '两座箭塔已布在左侧推荐位置；点底部「开始防守」迎敌，守住到采集收工。' };
    }
    if (phase === 'defense' || phase === 'extractDefense') {
        const active = (run.collectors || []).find(site => site.active && !site.closed && site.hp > 0);
        const pct = active ? Math.max(0, Math.min(1, active.progress || 0)) : 0;
        if (pct < 0.33) {
            return { step: 'harvest', index: 2, title: '守住防线 · 等采集到三成',
                hint: '敌人逼近法核或采集器就及时修塔、放技能；采集器攒到 33% 以上即可收工撤离。' };
        }
        return { step: 'harvest', index: 2, title: '清完残敌后收工',
            hint: '采集进度已够；清掉场上敌人与待生成队列，安全窗会弹出撤离选择。' };
    }
    return null;
}
