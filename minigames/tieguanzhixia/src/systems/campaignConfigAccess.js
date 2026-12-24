// 战役阵营配置读取与纯几何/数组工具（第一批拆分，纯函数、无闭包耦合）。
// 只依赖阵营注册表与战役规则常量，不读 world 内部运行态；战役主文件按需 import。
import { DEFAULT_FACTION_ID, getFaction } from '../config/factions/registry.js';
import { DEVELOP_PLANS } from '../config/campaign.js';

export function factionIdOf(world) {
    return world && world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID;
}
export function factionConfigOf(world) {
    if (world && world.faction && world.faction.config) return world.faction.config;
    const def = getFaction(factionIdOf(world));
    return def ? def.config : {};
}
export function techLinesFor(world) {
    const tech = factionConfigOf(world).tech || {};
    return Array.isArray(tech.lines) ? tech.lines : [];
}
export function techNodesFor(world) {
    const list = [];
    techLinesFor(world).forEach(line => (line.nodes || []).forEach(node => list.push(Object.assign({ line: line.name, lineId: line.id }, node))));
    return list;
}
export function techNodeFor(world, id) {
    return techNodesFor(world).find(node => node.id === id) || null;
}
export function keepUpgradesFor(world) {
    const tech = factionConfigOf(world).tech || {};
    return Array.isArray(tech.keepUpgrades) ? tech.keepUpgrades : [];
}
export function settlementBuildingsFor(world) {
    const buildings = factionConfigOf(world).buildings || {};
    return buildings.settlement && typeof buildings.settlement === 'object' ? buildings.settlement : {};
}
export function settlementKindsFor(world) {
    const buildings = settlementBuildingsFor(world);
    return Object.keys(buildings).map(id => buildings[id].kind).filter((kind, index, all) => typeof kind === 'string' && kind && all.indexOf(kind) === index);
}
export function settlementRingRadiiFor(world) {
    const buildings = factionConfigOf(world).buildings || {};
    return buildings.ringRadii || { inner: 215, mid: 325, outer: 430 };
}
export function developPlansFor(world) {
    const plans = factionConfigOf(world).developPlans;
    return Array.isArray(plans) && plans.length ? plans : DEVELOP_PLANS;
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// 原地压缩存活单位：不每帧新建数组，减少垃圾回收。
export function compactAlive(list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) { const item = list[i]; if (item.alive) list[n++] = item; }
    list.length = n;
    return list;
}
