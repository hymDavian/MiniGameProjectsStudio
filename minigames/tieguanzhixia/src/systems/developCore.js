// 发展共享内核（Phase 3B，设计 21）：科技线排序与在建工程队列推进。
// 发展效果表、均衡策略选择、建造位/工事/主城升级/分基地等模式规则仍由战役/随机各自提供。
import { DEFAULT_FACTION_ID, techLinesOf } from '../config/factions/registry.js';

// 没有阵营自定义 planLines 时的纲领顺序兜底（与战役既有 PLAN_LINES 一致）。
const PLAN_LINES = {
    military: ['arms', 'defense', 'economy'],
    economy: ['economy', 'arms', 'defense'],
    defense: ['defense', 'arms', 'economy'],
};

function factionIdOf(world) {
    return world && world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID;
}

/**
 * 返回本族科技线对象数组（已按纲领排序）。
 * - 非 balanced：按 faction.config.tech.planLines[plan]（缺省 PLAN_LINES）排序，并把未点名的本族线补在后面。
 * - balanced：按 balance 显式选择模式策略——'remaining' 未计划节点最多的线优先（战役）；
 *   'done' 已计划节点最少的线优先（随机）。两者都用稳定排序，平手按本族科技线顺序。
 * - planned(nodeId) 由调用方决定“已完成/已预留”的口径（战役 done∪reserved，随机仅 done）。
 */
export function orderTechLines(world, plan, { planned = () => false, balance = 'remaining' } = {}) {
    // 带 gateKeep 的科技线只在主城达到对应等级后才进入排序：V0.5 基线（主城 1—2 级）科技队列完全不变。
    const keepLevel = Math.max(1, (world && world.develop && world.develop.keepLevel) || 1);
    const lines = (techLinesOf(factionIdOf(world)) || []).filter(line => !line.gateKeep || keepLevel >= line.gateKeep);
    const isPlanned = typeof planned === 'function' ? planned : () => false;
    if (!plan || plan === 'balanced') {
        const list = lines.slice();
        const used = line => (line.nodes || []).filter(node => isPlanned(node.id)).length;
        const left = line => (line.nodes || []).filter(node => !isPlanned(node.id)).length;
        if (balance === 'done') list.sort((a, b) => used(a) - used(b));
        else list.sort((a, b) => left(b) - left(a));
        return list;
    }
    const cfg = world && world.faction && world.faction.config;
    const configured = cfg && cfg.tech && cfg.tech.planLines && Array.isArray(cfg.tech.planLines[plan])
        ? cfg.tech.planLines[plan]
        : (PLAN_LINES[plan] || PLAN_LINES.military);
    const order = configured.filter(id => lines.some(line => line.id === id));
    lines.forEach(line => { if (order.indexOf(line.id) === -1) order.push(line.id); });
    return order.map(id => lines.find(line => line.id === id)).filter(Boolean);
}

/**
 * 推进在建工程并返回完工项（已从 projects 中移除）。
 * - order:'queue'（战役）：按原队列顺序返回完工项。
 * - order:'reverse'（随机）：自尾向头移除并返回，保持旧实现的结算顺序。
 * 只负责计时/出队；完工效果与提示由调用方 complete 回调处理。
 */
export function advanceDevelopProjects(projects, dt, { order = 'queue', eps = 1e-9 } = {}) {
    if (!Array.isArray(projects) || !projects.length || !(dt > 0)) return [];
    for (const project of projects) {
        project.remaining = Math.max(0, (Number(project.remaining) || 0) - dt);
    }
    const finished = [];
    for (let i = projects.length - 1; i >= 0; i--) {
        if ((Number(projects[i].remaining) || 0) > eps) continue;
        const project = projects.splice(i, 1)[0];
        if (order === 'reverse') finished.push(project);
        else finished.unshift(project);
    }
    return finished;
}
