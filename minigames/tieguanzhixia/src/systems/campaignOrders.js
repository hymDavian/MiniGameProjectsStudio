// 目标指挥只影响机动部队；守备与城主生产不被玩家接管。
import { pointGuardPostByRole, FOG_RULES } from '../config/campaign.js';
import { supportAdjustedStation, scoutPatrolStation } from './formationAi.js';
import { campaignLineOfSight } from '../world/campaignSight.js';
const names = { keep: '王城', mine: '银脉矿点', outpost: '敌军前哨', nest: '敌方主寨', lumberCamp: '河湾林场', pass: '商路关隘' };
export function campaignTargetVisible(world, target) {
    if (!target || !world.fog) return false;
    if (target.team === 'player' || target.kind === 'mine' || world.level.fog !== 'dense') return true;
    const fog = world.fog;
    const x = Math.floor(target.x / fog.cell), y = Math.floor(target.y / fog.cell);
    return x >= 0 && y >= 0 && x < fog.cols && y < fog.rows && fog.state[y * fog.cols + x] > 0;
}
// R5-6 情报边界：敌军只有落在“当前看得见”的迷雾格里才算被看见；普通关与夜袭关同一套规则，
// 不再按关卡另开例外。看不见的敌军不报数量、不报行军速度，也不当成已知敌情。
// 当前位置是不是高地：逐个比对地形区，不新建闭包。
function onHighGround(world, x, y) {
    const zones = (world.terrain && world.terrain.high) || [];
    for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (z && Math.abs(x - z.x) <= z.w / 2 && Math.abs(y - z.y) <= z.h / 2) return true;
    }
    return false;
}
function sourceSees(world, fog, sx, sy, tx, ty, baseRadiusCells, bonus) {
    // 半径沿用旧 48px 口径；高地加成也按同一口径叠加，再乘边长得到像素可达距离。
    const reach = (baseRadiusCells + (onHighGround(world, sx, sy) ? bonus : 0)) * (fog.baseCell || fog.cell);
    if (Math.hypot(sx - tx, sy - ty) > reach) return false;
    return campaignLineOfSight(world, sx, sy, tx, ty);
}
export function campaignEnemyVisible(world, target) {
    if (!world || !world.fog || !target) return false;
    const fog = world.fog;
    const x = Math.floor(target.x / fog.cell), y = Math.floor(target.y / fog.cell);
    if (!(x >= 0 && y >= 0 && x < fog.cols && y < fog.rows && fog.state[y * fog.cols + x] === 2)) return false;
    const tx = target.x, ty = target.y;
    if (!world.hero.down && sourceSees(world, fog, world.hero.x, world.hero.y, tx, ty, fog.heroRadius, FOG_RULES.highHeroBonus)) return true;
    // 侦察眼在此前只把迷雾格点亮成可见，但可见性判定仍只认英雄/友军/建筑的常规视野半径；
    // 这里把侦察眼也算作英雄周围的临时视野源，否则远处敌人依然不会被判为可见。
    if (world.scoutEye && world.scoutEye.remaining > 0 && world.hero) {
        const eyeRadius = Math.ceil((world.scoutEye.radius || 900) / (fog.baseCell || fog.cell));
        if (sourceSees(world, fog, world.hero.x, world.hero.y, tx, ty, eyeRadius, 0)) return true;
    }
    const allies = world.allies || [];
    for (let i = 0; i < allies.length; i++) {
        const a = allies[i];
        if (a.alive && a.hp > 0 && sourceSees(world, fog, a.x, a.y, tx, ty, fog.allyRadius, FOG_RULES.highAllyBonus)) return true;
    }
    const structures = world.structures || [];
    for (let i = 0; i < structures.length; i++) {
        const a = structures[i];
        if (a.alive && a.team === 'player' && sourceSees(world, fog, a.x, a.y, tx, ty, fog.baseRadius, FOG_RULES.highBaseBonus)) return true;
    }
    return false;
}
// 本关胜利目标不等于部队当前攻击点：默认先选仍存活的前哨，不直接跳主寨。
export function defaultCampaignCommandTarget(world) {
    if (world.objective.type === 'capture') return 'mine';
    if (world.objective.type === 'fortify') return 'pass';
    if (world.objective.type === 'multihold') return 'mine';
    if (world.objective.type === 'ambush') return 'outpost';
    if (world.objective.type === 'survive') return 'keep';
    const outpost = world.structures.find(item => item.kind === 'outpost' && item.alive && item.team === 'enemy');
    if (outpost) return 'outpost';
    return world.structures.some(item => item.kind === 'nest' && item.alive && item.team === 'enemy') ? 'nest' : 'keep';
}

// 跟随是护卫接敌，不是全图自动推图；英雄离开接敌范围就停止协攻并回到身边。
export function getFollowAttackTarget(world) {
    if (!world || world.mode !== 'campaign' || !world.command || world.command.type !== 'follow' || world.hero.down || world.ai.defend) return null;
    let best = null, nearest = Infinity;
    for (const target of world.structures) {
        if (!target.alive || target.team !== 'enemy' || (target.kind !== 'outpost' && target.kind !== 'nest') || !campaignTargetVisible(world, target)) continue;
        const distance = Math.hypot(target.x - world.hero.x, target.y - world.hero.y);
        if (distance <= (target.radius || 100) + 180 && distance < nearest) { best = target; nearest = distance; }
    }
    return best;
}

export function getCampaignTargets(world) {
    if (!world || world.mode !== 'campaign') return [];
    return ['keep', 'mine', 'outpost', 'nest'].map(id => {
        const target = world.structures.find(item => item.kind === id);
        return { id, name: names[id], visible: campaignTargetVisible(world, target), alive: Boolean(target && target.alive), team: target ? target.team : 'neutral' };
    });
}
export function canCampaignCommand(world, type, targetId) {
    if (!world || world.mode !== 'campaign' || world.outcome) return { ok: false, message: '当前不在进行中的战役里。' };
    if (type === 'follow' || type === 'regroup') return { ok: true, message: '' };
    if (type !== 'attack' && type !== 'defend') return { ok: false, message: '请选择跟随、进攻/占领、驻守或集合。' };
    const target = world.structures.find(item => item.kind === targetId);
    if (!target || !target.alive) return { ok: false, message: '该目标已摧毁，请选择新的目标。' };
    if (!campaignTargetVisible(world, target)) return { ok: false, message: '目标尚未侦察：先用英雄或跟随部队探索，再下达点位命令。' };
    if (type === 'attack' && target.team === 'player' && target.kind !== 'mine') return { ok: false, message: '己方王城不能进攻，可以下令驻守或集合。' };
    if (type === 'defend' && target.team === 'enemy') return { ok: false, message: '敌方建筑不能驻守，请先下达进攻命令。' };
    if (type === 'defend' && target.kind === 'mine' && target.team !== 'player') return { ok: false, message: '先下令占领矿点，再驻守。' };
    return { ok: true, message: '' };
}
export function setCampaignCommand(world, type, targetId) {
    const allowed = canCampaignCommand(world, type, targetId);
    if (!allowed.ok) return allowed.message;
    const id = type === 'regroup' ? 'keep' : type === 'follow' ? '' : targetId;
    const label = type === 'follow' ? '跟随英雄' : type === 'regroup' ? '集合回城' : type === 'defend' ? '驻守' + names[id] : id === 'mine' ? '占领/增援银脉矿点' : '进攻' + names[id];
    world.command = { type, targetId: id, label, revision: (world.command ? world.command.revision : 0) + 1 };
    world.stats.commandChanges++;
    world.allies.forEach(unit => { if (unit.role === 'mobile') { unit.navigationRoute = null; unit.state = 'march'; } });
    world.feedback = label + '：只调动机动部队，守备留守王城；改守备额度可调整出动人数。';
    return '';
}

export function campaignOrderAnchor(world, unit) {
    const keep = world.structures.find(item => item.kind === 'keep');
    const command = world.command;
    // R5-3 分点守备：分点驻军只站自己的分点——玩家给机动部队下的命令也不动它们，
    // 只有玩家点「回归机动部队」才会改回机动；分点丢了就先回王城。
    const post = pointGuardPostByRole(unit.role);
    if (post) return world.structures.find(item => item.kind === post.kind && item.alive) || keep;
    if (unit.role === 'guard' || world.ai.defend) {
        if (world.trial && command.type === 'follow' && unit.kind !== 'worker') return world.hero.down ? keep : world.hero;
        return keep;
    }
    if (command.type === 'follow') return world.hero.down ? keep : world.hero;
    return world.structures.find(item => item.kind === command.targetId) || keep;
}

function campaignStationBase(world, unit, anchor) {
    if (!anchor) return { x: unit.x, y: unit.y };
    const index = Number(unit.id.split(':')[1]) || 0;
    const angle = (index % 12) / 12 * Math.PI * 2;
    if (anchor.kind === 'keep') return { x: anchor.x + 245 + Math.cos(angle) * 95, y: anchor.y + 140 + Math.sin(angle) * 75 };
    if (anchor === world.hero) return { x: anchor.x + Math.cos(angle) * 100, y: anchor.y + Math.sin(angle) * 85 };
    if (anchor.kind === 'mine') {
        const arc = Math.PI * 0.12 + (index % 12) / 11 * Math.PI * 0.76;
        return { x: anchor.x + Math.cos(arc) * 145, y: anchor.y + Math.sin(arc) * 125 };
    }
    return { x: anchor.x + Math.cos(angle) * ((anchor.radius || 100) + 70), y: anchor.y + Math.sin(angle) * ((anchor.radius || 100) + 70) };
}

export function campaignStation(world, unit) {
    const anchor = campaignOrderAnchor(world, unit);
    const base = campaignStationBase(world, unit, anchor);
    return scoutPatrolStation(world, unit, supportAdjustedStation(world, anchor, base, unit));
}
