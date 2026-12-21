// @ts-check
import { distance2, clamp, keyedRng } from '../shared/index.js';
import { damageEnemy, projectile, visual } from './entities.js';

/** 第二被动参数（条件触发型）。数值固定，等级成长仍走 damage/repair/hp 主属性。 */
const HERO_PASSIVES = Object.freeze({
  mage: { echoChance: 0.2, echoRadius: 80, echoRatio: 0.5 },
  second: { rescueRatio: 1.5, rescueHp: 0.3 },
  third: { markMul: 1.25 }
});
/** 猎手弱点标记：对精英或带护盾目标常驻增伤。 */
function isMarkedTarget(enemy) {
  return Boolean(enemy?.elite) || (enemy?.shield || 0) > 0;
}

function levelFor(tower, catalog) {
    return catalog.towers.find(definition => definition.id === tower.kind)?.levels[tower.level - 1];
}
function repairTargets(run) {
    const priority = run.heroPresent || (run.stats.autoLevel || 0) < 1 ? 'core' : run.autoPolicy.repairPriority;
    const groups = { core: [run.core], collectors: run.collectors, towers: run.towers };
    const order = priority === 'collectors' ? ['collectors', 'core', 'towers'] : priority === 'towers' ? ['towers', 'core', 'collectors'] : ['core', 'collectors', 'towers'];
    return order.flatMap(key => groups[key].slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || String(a.id || 'core').localeCompare(String(b.id || 'core'), 'en')));
}
export function applyRepair(run, amount, source, radius = Infinity) {
    const targets = repairTargets(run).filter(target => target.hp > 0 && (target.hp < target.maxHp || target.corrosion > 0) && distance2(source, target) <= radius ** 2);
    const target = targets[0]; if (!target) return null;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    target.corrosion = 0; target.hitTick = run.tick;
    return target;
}
function targetsFor(run, context, tower, level) {
    context.hash.queryRadius(tower.x, tower.y, tower.range, context.candidates);
    return context.candidates.filter(enemy => enemy.hp > 0 && !enemy.dying && (!enemy.flying || tower.flying) && distance2(enemy, tower) <= tower.range ** 2)
        .sort((a, b) => Number(b.thief) - Number(a.thief) || distance2(a, tower) - distance2(b, tower) || String(a.id).localeCompare(String(b.id), 'en'));
}
function attack(run, catalog, context, tower, level, target) {
    // R2: 局部驻守光环按英雄当前实际位置与驻守半径判断，不再全图无条件叠加
    const heroInRange = run.heroPresent && !run.hero?.moving && !run.hero?.resting && (
        !run.zonesEnabled || !Number.isFinite(run.hero?.x) ||
        distance2(run.hero, tower) <= (run.hero.stationRadius || 280) ** 2
    );
    const aura = heroInRange ? run.hero.aura || 0 : 0;
    const amplifiers = run.towers.filter(item => item.kind === 'amp' && item.hp > 0 && distance2(item, tower) <= (item.range || 360) ** 2);
    const amp = amplifiers.reduce((sum, item) => sum + (item.amp || 0), 0);
    const mechanic = run.mapMechanic;
    const forestPurify = mechanic?.kind === 'forest_purify' && (mechanic.activeTicks || 0) > 0;
    const libResonance = mechanic?.kind === 'library_resonance' && (mechanic.activeTicks || 0) > 0;
    const resonanceMul = (libResonance && (level.damageType === 'magic' || tower.kind === 'frost' || tower.kind === 'amp')) ? 1.25 : 1;
    const damage = tower.damage * (run.modifiers.towerDamage || 1) * (1 + aura + amp) * resonanceMul;
    const shots = tower.kind === 'arrow' ? Math.floor(run.modifiers.arrowShots || 1) + (tower.extraShots || 0) : 1;
    for (let shot = 0; shot < shots; shot += 1) {
        if (tower.kind === 'cannon') {
            const radius = (tower.radius || level.aoeRadius || 90) * (run.modifiers.aoeRadius || 1);
            const isBreaker = tower.specialization === 'armor_breaker';
            const isMortar = tower.specialization === 'shock_mortar';
            const pierce = isBreaker ? Math.min(1, (run.modifiers.pierce || 0) + 0.5) : (run.modifiers.pierce || 0);
            context.hash.queryRadius(target.x, target.y, radius, context.candidates);
            for (const enemy of context.candidates) {
                if (enemy.flying || distance2(enemy, target) > radius ** 2) continue;
                damageEnemy(run, context, enemy, damage, level.damageType, pierce, tower.id);
                if (isBreaker && enemy.hp > 0 && !enemy.armorShredded) {
                    enemy.armor = Math.max(0, (enemy.armor || 0) * 0.65);
                    enemy.armorShredded = true;
                }
                if (isMortar && enemy.hp > 0) {
                    enemy.slow = Math.max(enemy.slow || 0, 0.4);
                    enemy.slowUntil = Math.max(enemy.slowUntil || 0, run.tick + 90);
                }
            }
            visual(run, context, 'blast', target, radius);
        } else if (tower.kind === 'arrow' && tower.specialization === 'pierce_crossbow') {
            // R3 穿透弩专精：线列穿透伤害，最多命中沿线 3 个敌人
            const dx = target.x - tower.x, dy = target.y - tower.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len, uy = dy / len;
            context.hash.queryRadius(tower.x, tower.y, tower.range, context.candidates);
            const lineHits = context.candidates.filter(e => {
                if (e.hp <= 0 || e.dying || (e.flying && !tower.flying)) return false;
                const ex = e.x - tower.x, ey = e.y - tower.y;
                const proj = ex * ux + ey * uy;
                if (proj < 0 || proj > tower.range) return false;
                const perp = Math.abs(ex * uy - ey * ux);
                return perp <= 52;
            }).sort((a, b) => distance2(a, tower) - distance2(b, tower)).slice(0, 3);
            if (!lineHits.length) damageEnemy(run, context, target, damage, level.damageType, Math.min(1, (run.modifiers.pierce || 0) + 0.35), tower.id);
            else for (const enemy of lineHits) damageEnemy(run, context, enemy, damage, level.damageType, Math.min(1, (run.modifiers.pierce || 0) + 0.35), tower.id);
        } else if (tower.kind === 'frost' && tower.specialization === 'cold_wave') {
            // R3 寒潮专精：群体范围减速与魔法伤害
            const radius = tower.aoeRadius || 150;
            context.hash.queryRadius(target.x, target.y, radius, context.candidates);
            for (const enemy of context.candidates) {
                if (enemy.hp <= 0 || enemy.dying) continue;
                damageEnemy(run, context, enemy, damage, level.damageType, run.modifiers.pierce || 0, tower.id);
                if (enemy.hp > 0) {
                    enemy.slow = clamp(tower.slow || level.slow || .45, 0, .65);
                    enemy.slowUntil = run.tick + (level.slowDuration || 150);
                }
            }
            visual(run, context, 'frost', target, radius);
        } else {
            damageEnemy(run, context, target, damage, level.damageType, run.modifiers.pierce || 0, tower.id);
        }
    }
    if (tower.kind === 'frost' && tower.specialization !== 'cold_wave' && target.hp > 0) {
        // R3 冰封专精：单体高威胁强控（精英有抗性且设免疫窗口，不永久锁死）
        const isFreeze = tower.specialization === 'deep_freeze';
        const cap = isFreeze ? (target.elite ? 0.55 : 0.75) : 0.8;
        target.slow = clamp(tower.slow || level.slow || .35, 0, cap);
        const dur = isFreeze ? (target.elite ? 90 : 140) : (level.slowDuration || 120);
        target.slowUntil = run.tick + dur;
    }
    tower.attackTick = run.tick;
    const speedBoost = forestPurify ? 1.15 : 1;
    const heroSpeedBoost = (heroInRange && run.hero?.id === 'third') ? 1.12 : 1;
    tower.cooldown = Math.max(1, Math.round(tower.attackCooldown / ((run.modifiers.attackSpeed || 1) * speedBoost * heroSpeedBoost * (1 - (tower.corrosion || 0)))));
    projectile(run, context, tower, target);
}
export function stepTowers(run, catalog, context) {
    for (const tower of run.towers) {
        if (tower.hp <= 0) continue;
        const level = levelFor(tower, catalog); if (!level) continue;
        tower.cooldown = Math.max(0, tower.cooldown - 1);
        if (tower.kind === 'repair') {
            let amount = (tower.repair || 5) / 60 * (run.modifiers.repair || 1) * (run.heroPresent ? 1 : .5);
            if (tower.specialization === 'emergency_drone') {
                const injuredTarget = repairTargets(run).find(t => t.hp > 0 && t.hp < t.maxHp && distance2(tower, t) <= tower.range ** 2);
                if (injuredTarget && injuredTarget.hp / injuredTarget.maxHp < 0.5) amount *= 1.4;
            }
            const target = applyRepair(run, amount, tower, tower.range);
            if (target && run.tick % 30 === 0) { tower.attackTick = run.tick; visual(run, context, 'heal', target, 24); }
        } else if (level.damage > 0 && tower.cooldown === 0) {
            const target = targetsFor(run, context, tower, level)[0];
            if (target) attack(run, catalog, context, tower, level, target);
        }
    }
}
/** R4: 三名英雄驻守局部被动与遇敌主动攻击机制（法师控场电弧 / 铁匠战锤震击+维修 / 猎手连射）。 */
export function stepHeroStation(run, catalog, context) {
    if (!run.zonesEnabled || !run.heroPresent || !run.hero || run.hero.moving || run.hero.resting || !Number.isFinite(run.hero.x)) return;
    const hero = run.hero;
    const radius = hero.stationRadius || 280;
    const heroId = hero.id || 'mage';
    // 遇敌主动攻击（所有英雄通用）
    if ((hero.attackCooldown || 0) <= 0) {
        const atkRange = heroId === 'third' ? 260 : heroId === 'second' ? 160 : 220;
        context.hash.queryRadius(hero.x, hero.y, atkRange, context.candidates);
        const foe = context.candidates
            .filter(e => e.hp > 0 && !e.dying && distance2(e, hero) <= atkRange ** 2)
            .sort((a, b) => Number(b.thief) - Number(a.thief) || distance2(a, hero) - distance2(b, hero) || String(a.id).localeCompare(String(b.id), 'en'))[0];
        if (foe) {
            const thirdMark = heroId === 'third' && isMarkedTarget(foe) ? HERO_PASSIVES.third.markMul : 1;
            const dmg = (hero.damage || 22) * (heroId === 'third' ? 1.15 : heroId === 'second' ? 1.25 : 1.0) * thirdMark * (run.modifiers.skillDamage || 1);
            const dmgType = heroId === 'mage' ? 'magic' : 'physical';
            damageEnemy(run, context, foe, dmg, dmgType, heroId === 'third' ? 0.15 : 0, 'hero:' + heroId);
            if (heroId === 'mage') {
                // 法刃回响：概率对目标周围第二名敌人溅落魔法伤害（确定性 keyed rng）
                const passive = HERO_PASSIVES.mage;
                const roll = keyedRng(run.seed, 'mage-echo', run.depth || 1, run.waveIndex || 0, run.tick).next();
                if (roll < passive.echoChance) {
                    context.hash.queryRadius(foe.x, foe.y, passive.echoRadius, context.candidates);
                    const echo = context.candidates
                        .filter(e => e !== foe && e.hp > 0 && !e.dying && distance2(e, foe) <= passive.echoRadius ** 2)
                        .sort((a, b) => distance2(a, foe) - distance2(b, foe) || String(a.id).localeCompare(String(b.id), 'en'))[0];
                    if (echo) damageEnemy(run, context, echo, dmg * passive.echoRatio, 'magic', 0, 'hero:mage-echo');
                }
            }
            projectile(run, context, { kind: heroId === 'mage' ? 'frost' : heroId === 'second' ? 'cannon' : 'arrow', x: hero.x, y: hero.y - 36 }, foe);
            hero.attackCooldown = heroId === 'third' ? 38 : heroId === 'second' ? 52 : 45;
        }
    }
    if (heroId === 'second') {
        if (run.tick % 60 !== 0) return;
        const passive = HERO_PASSIVES.second;
        const baseAmount = Math.max(4, Math.round((hero.repair || 45) * 0.2));
        // 坚壁援护：圈内濒危（≤30%）目标优先抢修，维修量 ×1.5 并清除腐蚀
        const rescue = repairTargets(run)
            .filter(t => t.hp > 0 && distance2(hero, t) <= radius ** 2)
            .find(t => t.hp / t.maxHp <= passive.rescueHp);
        if (rescue) {
            const amount = Math.round(baseAmount * passive.rescueRatio);
            rescue.hp = Math.min(rescue.maxHp, rescue.hp + amount);
            rescue.corrosion = 0; rescue.hitTick = run.tick;
            visual(run, context, 'heal', rescue, 28);
        } else {
            const target = applyRepair(run, baseAmount, hero, radius);
            if (target) visual(run, context, 'heal', target, 28);
        }
    } else if (heroId === 'third') {
        if (run.tick % 60 !== 0) return;
        context.hash.queryRadius(hero.x, hero.y, radius, context.candidates);
        const target = context.candidates
            .filter(e => e.hp > 0 && !e.dying && distance2(e, hero) <= radius ** 2)
            .sort((a, b) => Number(b.thief) - Number(a.thief) || Number(b.elite) - Number(a.elite)
                || distance2(a, hero) - distance2(b, hero) || String(a.id).localeCompare(String(b.id), 'en'))[0];
        if (!target) return;
        if (target.hp > 0) {
            target.slow = Math.max(target.slow || 0, 0.2);
            target.slowUntil = Math.max(target.slowUntil || 0, run.tick + 60);
        }
        visual(run, context, 'hit', target, 24);
    } else {
        if (run.tick % 120 !== 0) return;
        context.hash.queryRadius(hero.x, hero.y, radius, context.candidates);
        const target = context.candidates
            .filter(e => e.hp > 0 && !e.dying && distance2(e, hero) <= radius ** 2)
            .sort((a, b) => distance2(a, hero) - distance2(b, hero) || String(a.id).localeCompare(String(b.id), 'en'))[0];
        if (!target) return;
        target.slow = Math.max(target.slow || 0, 0.25);
        target.slowUntil = Math.max(target.slowUntil || 0, run.tick + 90);
        visual(run, context, 'frost', target, 36);
    }
}
/** R2/R4: 英雄技能在当前驻守位置局部生效（法师控制 / 铁匠震击+维修 / 猎手优先齐射）。 */
export function castSkill(run, catalog, context, automatic = false) {
    const heroId = run.hero?.id || 'mage';
    const coefficient = automatic ? .4 : 1;
    const origin = (run.zonesEnabled && !automatic && Number.isFinite(run.hero?.x)) ? run.hero : run.core;
    const radius = (run.zonesEnabled && !automatic) ? (run.hero?.stationRadius || 320) : Infinity;
    if (heroId === 'second') {
        const damage = (run.hero.damage || 15) * (automatic ? 1 : 2.4) * coefficient * (run.modifiers.skillDamage || 1);
        for (const enemy of run.enemies) {
            if (enemy.hp <= 0) continue;
            if (radius < Infinity && distance2(origin, enemy) > radius ** 2) continue;
            damageEnemy(run, context, enemy, damage, 'physical');
            if (!automatic && enemy.hp > 0) {
                enemy.slow = Math.max(enemy.slow || 0, 0.65);
                enemy.slowUntil = Math.max(enemy.slowUntil || 0, run.tick + 120);
            }
        }
        if (!automatic) {
            const healAmount = (run.hero.repair || 45) * (run.modifiers.repair || 1);
            for (const target of [...run.towers, ...run.collectors, run.core]) {
                if (target.hp > 0 && (target.hp < target.maxHp || target.corrosion > 0) && (radius === Infinity || distance2(origin, target) <= radius ** 2)) {
                    target.hp = Math.min(target.maxHp, target.hp + healAmount);
                    target.corrosion = 0;
                    target.hitTick = run.tick;
                    visual(run, context, 'heal', target, 32);
                }
            }
        }
        visual(run, context, 'blast', origin, radius < Infinity ? radius : 220);
    } else if (heroId === 'third') {
        const damage = (run.hero.damage || 23) * (automatic ? 1 : 3.6) * coefficient * (run.modifiers.skillDamage || 1);
        const targets = run.enemies
            .filter(e => e.hp > 0 && !e.dying && (radius === Infinity || distance2(origin, e) <= radius ** 2))
            .sort((a, b) => Number(b.thief) - Number(a.thief) || Number(b.elite) - Number(a.elite)
                || distance2(a, origin) - distance2(b, origin) || b.maxHp - a.maxHp)
            .slice(0, automatic ? 3 : 5);
        for (const enemy of targets) {
            const markMul = isMarkedTarget(enemy) ? HERO_PASSIVES.third.markMul : 1;
            damageEnemy(run, context, enemy, damage * markMul, 'physical', 0.25);
            if (!automatic && enemy.hp > 0) {
                enemy.slow = Math.max(enemy.slow || 0, 0.55);
                enemy.slowUntil = Math.max(enemy.slowUntil || 0, run.tick + 180);
            }
            projectile(run, context, { kind: 'arrow', x: origin.x, y: origin.y }, enemy);
        }
        visual(run, context, 'skill', origin, radius < Infinity ? radius : 260);
    } else {
        const damage = (run.hero.damage || 30) * (automatic ? 1 : 3) * coefficient * (run.modifiers.skillDamage || 1);
        for (const enemy of run.enemies) {
            if (enemy.hp <= 0) continue;
            if (radius < Infinity && distance2(origin, enemy) > radius ** 2) continue;
            damageEnemy(run, context, enemy, damage, 'magic');
            if (run.zonesEnabled && !automatic && enemy.hp > 0) {
                enemy.slow = Math.max(enemy.slow || 0, 0.45);
                enemy.slowUntil = Math.max(enemy.slowUntil || 0, run.tick + 150);
            }
        }
        visual(run, context, 'skill', origin, radius < Infinity ? radius : 250);
    }
    run.skillCooldown = Math.round((run.hero.skillCooldown || 30) * 60 * (run.modifiers.skillCooldown || 1));
    if (automatic) run.autoSkillCooldown = 1800;
}
