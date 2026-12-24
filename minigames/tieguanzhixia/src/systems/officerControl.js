// 带队官共享控制（Phase 3A，设计 20）：计时、自动技能解析与“面向→接敌→出手”骨架。
// 随机战 stepRandomOfficer 与战役 campaignRoster.tickRoster 共用这里，避免复制整段主循环；
// 目标/锚点/攻击回调仍由模式传入（随机可打建筑、战役仅打敌兵，属既有模式规则）。
import { DEFAULT_FACTION_ID, resolveHero } from '../config/factions/registry.js';
import { moveCampaignUnit } from '../world/campaignNavigation.js';
import { tryOfficerAutoSkill } from './heroAutoSkills.js';

const finiteOr = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;

/** 技能冷却、坚壁阵持续时间与普攻冷却一起递减（战役用；随机 auto-skill 计时在 updateBattleHeroes）。 */
export function tickOfficerTimers(officer, dt) {
    if (!officer || !(dt > 0)) return;
    tickOfficerCooldown(officer, dt);
    tickOfficerSkillTimers(officer, dt);
}

/** 只递减普攻冷却（随机 stepRandomOfficer 用，避免与 updateBattleHeroes 双扣技能计时）。 */
export function tickOfficerCooldown(officer, dt) {
    if (!officer || !(dt > 0)) return;
    officer.cooldown = Math.max(0, finiteOr(officer.cooldown, 0) - dt);
}

/** 只递减技能/坚壁阵计时（随机 updateBattleHeroes 用）。 */
export function tickOfficerSkillTimers(officer, dt) {
    if (!officer || !(dt > 0)) return;
    officer.stanceRemaining = Math.max(0, finiteOr(officer.stanceRemaining, 0) - dt);
    officer.skillCooldown = Math.max(0, finiteOr(officer.skillCooldown, 0) - dt);
}

/** 用真实 standby 英雄（officer.heroId/id）解析 skill2 并调用共享自动技能实现；调用方负责日志播报。 */
export function castOfficerAutoSkill(world, officer, options = {}) {
    if (!world || !officer) return { ok: false };
    const fId = world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID;
    const hero = resolveHero(fId, officer.heroId || officer.id) || resolveHero(fId, '') || null;
    return tryOfficerAutoSkill(world, officer, hero, options);
}

/**
 * 共享“面向目标 → 移动到射程 → 冷却好了出手”骨架。
 * - reach：攻击判定距离；moveAbove：超过它才接近；stopAt：接近时停下的距离；attackRange：默认=reach。
 * - attackWhileMoving：战役口径允许同一 tick 先接近再按旧距离出手；随机口径移动即返回。
 * - attack(target) 由模式提供（随机含敌兵/建筑/路障；战役仅敌兵且走 hooks.damageEnemy）。
 * 不在这里扣冷却：调用方用 tickOfficerCooldown/tickOfficerTimers 统一计时；出手成功才重置 cooldown。
 * @returns {'march'|'idle'|'wait'|'attack'|''}
 */
export function stepOfficerAssault(world, officer, dt, target, options = {}) {
    if (!world || !officer || !officer.alive || officer.down || !(dt > 0)) return '';
    const ref = target && target.ref;
    if (!ref || !Number.isFinite(Number(ref.x)) || !Number.isFinite(Number(ref.y))) return '';
    const reach = finiteOr(options.reach, finiteOr(officer.range, 0));
    const moveAbove = finiteOr(options.moveAbove, reach);
    const attackRange = finiteOr(options.attackRange, reach);
    const stopAt = Math.max(0, finiteOr(options.stopAt, Math.max(0, reach - 1)));
    const gap = Math.hypot(ref.x - officer.x, ref.y - officer.y);
    const dx = ref.x - officer.x, dy = ref.y - officer.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.0001) officer.facing = { x: dx / len, y: dy / len };
    const inRange = gap <= attackRange;
    if (gap > moveAbove) {
        const speed = (finiteOr(officer.speed, 110)) * (Number(options.speedMul) > 0 ? Number(options.speedMul) : 1);
        const moved = moveCampaignUnit(world, officer, ref.x, ref.y, speed, dt, stopAt);
        officer.moving = moved > 0.2;
        officer.state = 'march';
        if (!options.attackWhileMoving || !inRange) return 'march';
    } else {
        officer.moving = false;
        officer.state = inRange ? 'attack' : 'idle';
    }
    if (!inRange) return 'idle';
    if ((finiteOr(officer.cooldown, 0)) > 0) return 'wait';
    const interval = Number(options.interval) > 0
        ? Number(options.interval)
        : (finiteOr(officer.attackInterval, finiteOr(officer.interval, 1.3)) || 1.3);
    const intervalMul = Number(options.intervalMul) > 0 ? Number(options.intervalMul) : 1;
    officer.cooldown = interval * intervalMul;
    if (typeof options.attack === 'function') options.attack(target);
    return 'attack';
}
