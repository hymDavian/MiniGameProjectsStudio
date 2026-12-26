// V1.1 人族新兵种共享能力内核（长枪兵反骑、教士驱散/祝福、投石车溅射、工程师修建筑、斥候反隐接口）。
// 只依赖 battleRules / projectiles，不依赖任一模式的世界构造，战役与随机战共用同一套判定。
import { healableUnits } from './battleRules.js';
import { fireShot } from './projectiles.js';
import { scaledRepairRate } from './factionSpecialization.js';

/** 长枪兵反骑：仅对带 mounted 标记的骑乘目标生效；返回伤害倍率与减速规则。 */
export function antiMountedOf(source, target) {
    const rule = source && source.antiMounted;
    if (!rule || !target || !target.mounted) return { mul: 1, slowSeconds: 0, slowMul: 1 };
    return {
        mul: Number.isFinite(Number(rule.mul)) ? Number(rule.mul) : 1.5,
        slowSeconds: Number(rule.slowSeconds) || 0,
        slowMul: Number.isFinite(Number(rule.slowMul)) ? Number(rule.slowMul) : 1,
    };
}

/** 给被长枪命中的骑乘目标挂减速（取更强的那个，不叠加成负数）。 */
export function applyMountedSlow(target, rule) {
    if (!target || !rule || !(rule.slowSeconds > 0) || !(rule.slowMul < 1)) return;
    const left = Number(target.slowTimer) || 0;
    const cur = Number(target.slowMul) || 1;
    target.slowTimer = Math.max(left, rule.slowSeconds);
    target.slowMul = Math.min(cur, rule.slowMul);
}

/** 教士祝福/驱散：清理身边友军减益并按周期刷新加攻状态；返回本次受影响的队友数。 */
export function stepSupportAbilities(world, dt, { onEffect } = {}) {
    if (!world || !(dt > 0)) return 0;
    let affected = 0;
    for (const healer of world.allies || []) {
        const rule = healer && healer.alive && healer.support;
        if (!rule) continue;
        healer.supportTimer = Math.max(0, (Number(healer.supportTimer) || 0) - dt);
        if (healer.supportTimer > 0) continue;
        healer.supportTimer = Number(rule.interval) || 3.5;
        const radius = Number(rule.radius) || 190;
        const blessMul = Number(rule.blessAttackMul) || 0;
        const blessSeconds = Number(rule.blessSeconds) || 6;
        let touched = false;
        for (const ally of healableUnits(world, { workers: false })) {
            if (!ally || ally === healer) continue;
            const h = ally === world.hero ? ally.health : ally.hp;
            if (!(h > 0)) continue;
            const x = ally.x === undefined ? (healer.x || 0) : ally.x;
            const y = ally.y === undefined ? (healer.y || 0) : ally.y;
            if (Math.hypot(x - (healer.x || 0), y - (healer.y || 0)) > radius) continue;
            let changed = false;
            if (rule.dispel) {
                if ((Number(ally.slowTimer) || 0) > 0) { ally.slowTimer = 0; ally.slowMul = 1; changed = true; }
                if ((Number(ally.dotTimer) || 0) > 0) { ally.dotTimer = 0; ally.dotRate = 0; changed = true; }
                if ((Number(ally.stunRemaining) || 0) > 0) { ally.stunRemaining = 0; changed = true; }
                if ((Number(ally.healReduce) || 1) < 1) { ally.healReduce = 1; changed = true; }
            }
            if (blessMul > 0) {
                const current = Number(ally.blessAttackMul) || 0;
                if (blessMul > current) { ally.blessAttackMul = blessMul; changed = true; }
                ally.blessTimer = Math.max(Number(ally.blessTimer) || 0, blessSeconds);
            }
            if (changed) {
                touched = true;
                affected++;
                fireShot(world, healer, ally, { style: 'mote' });
                if (typeof onEffect === 'function') onEffect(ally);
            }
        }
        if (!touched) healer.supportTimer = 0.4;
    }
    return affected;
}

/** 推进单位身上的祝福计时；不走这里的旧单位字段始终为空，零基线影响。 */
export function tickBlessTimers(world, dt) {
    if (!world || !(dt > 0)) return;
    for (const unit of healableUnits(world)) {
        if (!(Number(unit.blessTimer) > 0)) continue;
        unit.blessTimer = Math.max(0, unit.blessTimer - dt);
        if (unit.blessTimer <= 0) {
            delete unit.blessAttackMul;
            delete unit.blessTimer;
        }
    }
}

/**
 * 投石车范围溅射：主目标由调用方先结算，这里只处理半径内的其它敌军与敌建筑。
 * @param {{hitEnemy:(enemy:object, damage:number)=>void, hitStructure?:(structure:object, damage:number)=>void}} handlers
 */
export function splashAround(world, source, primary, damage, handlers = {}) {
    const rule = source && source.splash;
    if (!rule || !primary || !(damage > 0)) return 0;
    const radius = Number(rule.radius) || 0;
    if (!(radius > 0)) return 0;
    const px = primary.x || 0, py = primary.y || 0;
    let hits = 0;
    const unitMul = Number(rule.unitMul);
    if (Number.isFinite(unitMul) && typeof handlers.hitEnemy === 'function') {
        for (const enemy of world.enemies || []) {
            if (!enemy || !enemy.alive || enemy === primary) continue;
            if (Math.hypot((enemy.x || 0) - px, (enemy.y || 0) - py) > radius) continue;
            handlers.hitEnemy(enemy, damage * unitMul);
            hits++;
        }
    }
    const structMul = Number(rule.structureMul);
    if (Number.isFinite(structMul) && typeof handlers.hitStructure === 'function') {
        for (const structure of world.structures || []) {
            if (!structure || !structure.alive || structure === primary || structure.team !== 'enemy') continue;
            if (Math.hypot((structure.x || 0) - px, (structure.y || 0) - py) > radius + (structure.radius || 0)) continue;
            handlers.hitStructure(structure, damage * structMul);
            hits++;
        }
    }
    return hits;
}

/** 工程师修理：靠近受损的己方建筑（含聚落）按比例回血。布雷/拆陷阱见 campaignFieldTraps.js。 */
export function stepEngineerRepair(world, dt, { onEffect } = {}) {
    if (!world || !(dt > 0)) return 0;
    let repaired = 0;
    for (const eng of world.allies || []) {
        const rule = eng && eng.alive && eng.repair;
        if (!rule) continue;
        const radius = Number(rule.radius) || 200;
        const rate = scaledRepairRate(world, Number(rule.hpMulPerSecond) || 0);
        if (!(rate > 0)) continue;
        const px = eng.x || 0, py = eng.y || 0;
        for (const structure of world.structures || []) {
            if (!structure || !structure.alive || structure.team !== 'player') continue;
            if (!(structure.hp < structure.maxHp)) continue;
            if (Math.hypot((structure.x || 0) - px, (structure.y || 0) - py) > radius + (structure.radius || 0)) continue;
            const before = structure.hp;
            structure.hp = Math.min(structure.maxHp, structure.hp + structure.maxHp * rate * dt);
            if (structure.hp > before) {
                repaired++;
                if (typeof onEffect === 'function') onEffect(structure, eng);
            }
        }
    }
    return repaired;
}

/**
 * 斥候反隐探测（预留）：当前战场无隐形单位对象，仅保留接口供后续林间异境等阵营接入。
 * 返回本 tick 探测到的隐形目标数（恒为 0）。
 */
export function stepStealthDetection(world, dt) {
    if (!world || !(dt > 0)) return 0;
    let seen = 0;
    for (const scout of world.allies || []) {
        if (!scout || !scout.alive || !scout.detectStealth) continue;
        const radius = (Number(scout.visionBonus) || 0) + 3;
        const px = scout.x || 0, py = scout.y || 0;
        const reach = radius * (world.fog && world.fog.cell ? world.fog.cell : 48);
        for (const enemy of world.enemies || []) {
            if (!enemy || !enemy.alive) continue;
            const hidden = enemy.stealthActive === true || (enemy.stealthCapable && enemy.stealthActive !== false && enemy.stealth);
            if (!hidden) continue;
            if (Math.hypot((enemy.x || 0) - px, (enemy.y || 0) - py) > reach) continue;
            enemy.stealthRevealed = true;
            enemy.stealthActive = false;
            seen++;
        }
    }
    return seen;
}

/** 火法：在目标脚下落下短程灼烧区（与英雄烈焰风暴同类演出，伤害按攻比例 tick）。 */
export function tryPyromancerBlaze(world, source, target, baseDamage, { onEffect, onDamageEnemy } = {}) {
    const rule = source && source.blaze;
    if (!rule || !target || target.health === undefined || !target.alive) return false;
    if ((Number(source.blazeCooldown) || 0) > 0) return false;
    if (!world) return false;
    if (!world.effects) world.effects = [];
    const radius = Number(rule.radius) || 72;
    const seconds = Number(rule.seconds) || 2.5;
    const interval = Number(rule.interval) || 0.55;
    const tickDamage = baseDamage * (Number(rule.damageMul) || 0.35);
    world.effects.push({
        id: 'blaze:' + (++world.serial),
        kind: 'ally-blaze',
        x: target.x, y: target.y, radius,
        life: seconds, timer: 0, interval, damage: tickDamage,
    });
    source.blazeCooldown = Number(rule.cooldown) || 2.4;
    if (typeof onEffect === 'function') onEffect(target, radius, seconds);
    return true;
}

/** 逐帧结算友军火区；只伤敌兵，由调用方传入伤害入口（战役 hooks / 随机战 hitEnemyUnit）。 */
export function tickAllyBlazeZones(world, dt, { damageEnemy } = {}) {
    if (!world || !(dt > 0) || typeof damageEnemy !== 'function') return 0;
    let hits = 0;
    const list = world.effects || [];
    for (let i = list.length - 1; i >= 0; i--) {
        const z = list[i];
        if (!z || z.kind !== 'ally-blaze') continue;
        z.life = Math.max(0, z.life - dt);
        if (z.life <= 0) { list.splice(i, 1); continue; }
        z.timer -= dt;
        let guard = 0;
        while (z.timer <= 0 && z.life > 0 && guard < 4) {
            guard++;
            z.timer += z.interval;
            for (const enemy of world.enemies || []) {
                if (!enemy || !enemy.alive) continue;
                if (Math.hypot((enemy.x || 0) - z.x, (enemy.y || 0) - z.y) > z.radius) continue;
                damageEnemy(enemy, z.damage);
                hits++;
            }
        }
    }
    return hits;
}

/** 术士腐咒：挂 DoT 与治疗减免（取更强 debuff，不叠成负治疗）。 */
export function applyWarlockCurse(target, baseDamage, rule) {
    if (!target || !rule || target.health === undefined) return false;
    const sec = Number(rule.dotSeconds) || 3;
    const rate = baseDamage * (Number(rule.dotRateMul) || 0.2);
    target.dotTimer = Math.max(Number(target.dotTimer) || 0, sec);
    target.dotRate = Math.max(Number(target.dotRate) || 0, rate);
    if (Number.isFinite(Number(rule.healReduce))) {
        target.healReduce = Math.min(Number(target.healReduce) || 1, Number(rule.healReduce));
    }
    return true;
}

/** 术士命中主目标后，小范围扩散腐咒到其它敌军。 */
export function warlockCurseSplash(world, source, primary, baseDamage, handlers = {}) {
    const rule = source && source.curse;
    if (!rule || !primary || primary.health === undefined) return 0;
    const radius = Number(rule.splashRadius) || 0;
    if (!(radius > 0)) return 0;
    const mul = Number(rule.splashMul) || 0.45;
    let n = 0;
    for (const enemy of world.enemies || []) {
        if (!enemy || !enemy.alive || enemy === primary) continue;
        if (Math.hypot((enemy.x || 0) - primary.x, (enemy.y || 0) - primary.y) > radius) continue;
        applyWarlockCurse(enemy, baseDamage * mul, rule);
        if (typeof handlers.onSplash === 'function') handlers.onSplash(enemy);
        n++;
    }
    return n;
}
