// 敌方技能/持续状态（减速、DoT、祝福计时）与通用伤害入口（第二批拆分）。
// 战役与随机战场共用；highGround 由调用方传入（地形判定仍在主文件），避免本模块反向依赖战役主文件。
import { officerOf } from './officerUnit.js';
import { friendlyUnits } from './battleRules.js';
import { applyDamageToHero, heroStanceAllyMul } from './heroCombat.js';
import { tickBlessTimers } from './unitAbilities.js';
import { revealWoodlandUnit } from './factionStealth.js';
import { STEALTH_RULES } from '../config/factions/wildwood/mechanics.js';
import { allyHeavyDamageTakenMul } from './factionSpecialization.js';
import { unitFormationBehavior } from './formationAi.js';

/** 给单位补齐慢速/持续伤害/治疗减免字段（老存档、lead 生成 officer 等缺字段时也能安全读写）。 */
export function ensureCombatStatusFields(unit) {
    if (!unit || typeof unit !== 'object') return unit;
    if (unit.slowTimer === undefined) unit.slowTimer = 0;
    if (unit.slowMul === undefined) unit.slowMul = 1;
    if (unit.dotTimer === undefined) unit.dotTimer = 0;
    if (unit.dotRate === undefined) unit.dotRate = 0;
    if (unit.dotAccum === undefined) unit.dotAccum = 0;
    if (unit.dotSource === undefined) unit.dotSource = '';
    if (unit.slowSource === undefined) unit.slowSource = '';
    if (unit.healReduce === undefined) unit.healReduce = 1;
    return unit;
}

/** 非英雄友军/带队官受伤（不乘 terrain scale；调用方按来源先算好）。英雄另走 hooks.damageHero。 */
export function damageCampaignAlly(world, unit, amount, highGround) {
    if (!unit || !(amount > 0) || unit.kind === 'worker' || unit.alive === false || !(unit.hp > 0)) return 0;
    const officer = officerOf(world);
    const officerStance = officer && unit === officer && officer.stanceRemaining > 0 ? Math.max(0.1, 1 - (officer.stanceReduce || 0)) : 1;
    const highBonus = highGround && world.bonus.cliffRelic && !highGround(world, unit.x, unit.y) ? 1.1 : 1;
    const holdCut = unitFormationBehavior(unit).behavior === 'hold-line'
        ? Math.max(0.4, 1 - (Number(world.bonus && world.bonus.holdLineTakenCut) || 0))
        : 1;
    const damage = amount * (unit.auraTaken || 1) * heroStanceAllyMul(world, unit) * officerStance * highBonus
        * allyHeavyDamageTakenMul(world, unit) * holdCut;
    unit.hp -= damage;
    revealWoodlandUnit(world, unit, STEALTH_RULES.revealOnHitSeconds);
    unit.hurtTime = 0.3;
    return damage;
}

function usesEnemyHealth(target) {
    return Boolean(target && Number.isFinite(target.health) && !Number.isFinite(target.hp));
}

/** 地面区/DoT 的统一伤害入口：英雄走 damageHero（修 0HP 不倒地），友军/带队官走模式各自的 damageAlly。 */
export function damageCombatTarget(world, target, amount) {
    if (!target || !(amount > 0)) return;
    if (target === world.hero) {
        if (world.hooks && typeof world.hooks.damageHero === 'function') world.hooks.damageHero(amount);
        else applyDamageToHero(world, amount, world.combatConfig || {});
        return;
    }
    if (target.kind === 'worker' || target.alive === false) return;
    // 敌兵/中立用 health，不能走 damageAlly 去写 hp。
    if (usesEnemyHealth(target)) {
        if (world.hooks && typeof world.hooks.damageEnemy === 'function') {
            world.hooks.damageEnemy(target, amount, 'status-hit');
            return;
        }
        target.health = Math.max(0, target.health - amount);
        if (target.health <= 0) target.alive = false;
        return;
    }
    if (world.hooks && typeof world.hooks.damageAlly === 'function') {
        world.hooks.damageAlly(target, amount);
        return;
    }
    if (typeof target.hp === 'number') target.hp = Math.max(0, target.hp - amount);
}

/** 可被敌方技能/地面区命中的己方战斗目标：英雄 + 非工人友军（含雇佣兵）+ 带队官；工人/倒地排除。 */
export function zoneTargets(world) {
    return friendlyUnits(world, { workers: false, mercs: true, hero: true, officer: true });
}

export function applyEnemySkillStatus(world, target, skill, source) {
    if (!target || !skill) return;
    const isHero = target === world.hero;
    if (!isHero) {
        const vitals = usesEnemyHealth(target) ? target.health : target.hp;
        if (target.kind === 'worker' || target.alive === false || target.down || !(vitals > 0)) return;
        ensureCombatStatusFields(target);
    }
    // 减益来源只用于 HUD 说明（“中毒 · 沼泽喷吐者”），不参与数值；缺失时回退为敌方技能。
    const sourceName = source && (source.name || source.kindName || source.factionName) || '';
    if (skill.type === 'dot') {
        target.dotTimer = Math.max(0, Number(skill.duration) || 0);
        target.dotRate = Math.max(0, Number(skill.rate) || 0);
        target.dotSource = sourceName;
        // 保留已累计的不足 1 秒余量：毒被续上时不会因重置而少结算一次整秒伤害。
        target.healReduce = Number(skill.healReduce) > 0 ? Number(skill.healReduce) : 1;
    } else if (skill.type === 'slow') {
        target.slowTimer = Math.max(0, Number(skill.duration) || 0);
        target.slowMul = Math.min(Number(target.slowMul) || 1, 1 - (Number(skill.amount) || 0.4));
        target.slowSource = sourceName;
    }
}

// DoT 伤害每满 1 秒结算一次：每秒 4 点就显示一次“-4”，而不是每帧 0.067 点被向上取整成满屏“-1”。
// 持续伤害的总量不变（尾段不足 1 秒也结算）；减速仍按每步计时。
function tickDotDamage(world, target, step) {
    const left = Number(target.dotTimer) || 0;
    if (!(left > 0)) return;
    const used = Math.min(step, left);
    target.dotTimer = Math.max(0, left - used);
    const rate = Number(target.dotRate) || 0;
    let accum = (Number(target.dotAccum) || 0) + used;
    const whole = Math.floor(accum + 1e-9);
    accum -= whole;
    target.dotAccum = accum;
    if (whole > 0 && rate > 0) damageCombatTarget(world, target, rate * whole);
    if (target.dotTimer <= 1e-9) {
        if (accum > 1e-9 && rate > 0) damageCombatTarget(world, target, rate * accum);
        target.dotTimer = 0;
        target.dotRate = 0;
        target.dotAccum = 0;
        target.dotSource = '';
        target.healReduce = 1;
    }
}

export function tickCombatStatusEffects(world, step) {
    if (!world || !(step > 0)) return;
    const hero = world.hero;
    if (hero && !hero.down && (Number(hero.dotTimer) || 0) > 0) {
        tickDotDamage(world, hero, step);
    }
    // 用共享 friendlyUnits 去重：英雄、officer、非工人友军（含雇佣兵）都只结算一次；worker/倒地不结算。
    // officer 只从权威别名加入，即使 allies 里混入旧 officer 对象也不会重复结算。
    for (const unit of friendlyUnits(world, { workers: false })) {
        tickUnitStatus(world, unit, step);
    }
    // 随机战三方互殴时，敌兵也可能吃到敌方技能 DoT/减速；战役仍只结算己方，避免改基线。
    if (world.mode === 'random') {
        for (const enemy of world.enemies || []) {
            if (!enemy) continue;
            if ((Number(enemy.dotTimer) || 0) > 0 || (Number(enemy.slowTimer) || 0) > 0) {
                tickUnitStatus(world, enemy, step);
            }
        }
    }
    tickBlessTimers(world, step);
}

function tickUnitStatus(world, unit, step) {
    if (!unit || unit === world.hero || unit.kind === 'worker') return;
    const vitals = usesEnemyHealth(unit) ? Number(unit.health) : Number(unit.hp);
    if (unit.alive === false || unit.down || !(vitals > 0)) return;
    ensureCombatStatusFields(unit);
    if ((Number(unit.slowTimer) || 0) > 0) {
        unit.slowTimer = Math.max(0, unit.slowTimer - step);
        if (unit.slowTimer <= 0) { unit.slowMul = 1; unit.slowSource = ''; }
    }
    if ((Number(unit.dotTimer) || 0) > 0) {
        tickDotDamage(world, unit, step);
    }
}
