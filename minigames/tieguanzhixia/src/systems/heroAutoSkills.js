// 带队官（待命英雄）自动施放副技能的统一实现。
// 战役与随机战都只负责“找到目标/找到英雄”，技能种类、冷却门槛与效果在本模块集中维护；
// 新增可自动施放的副技能时只改这里（而不是再复制两份 if/else）。
import { DEFAULT_FACTION_ID, resolveHero } from '../config/factions/registry.js';
import { healableUnits } from './battleRules.js';

const AUTO_SKILL_HANDLERS = {
    'guarding-stance': {
        defaultCooldown: 16,
        cast({ world, officer, skill, foe, foeGap, options }) {
            const guardRange = Number(options.guardRange) > 0 ? Number(options.guardRange) : 110;
            if (!foe || foeGap > guardRange) return false;
            officer.stanceRemaining = Number(skill.seconds) || 3.5;
            officer.stanceRadius = Number(skill.radius) || 190;
            officer.stanceReduce = Number(skill.reduce) || 0.45;
            officer.stanceAllyReduce = Number(skill.allyReduce) || 0.2;
            return true;
        },
    },
    'rapid-volley': {
        defaultCooldown: 14,
        cast({ world, officer, skill, foe, foeGap }) {
            const range = Math.max(80, Number(skill.range) || 260);
            if (!foe || foeGap > range) return false;
            const damage = (officer.attackDamage || 16) * (Number(skill.damageMul) || 0.75) * Math.max(1, Math.round(Number(skill.shots) || 5));
            if (!world.hooks || typeof world.hooks.damageEnemy !== 'function') return false;
            world.hooks.damageEnemy(foe, damage, 'arrow-hit', officer);
            return true;
        },
    },
    'rejuvenation': {
        defaultCooldown: 18,
        cast({ world, officer, skill }) {
            const radius = Math.max(60, Number(skill.radius) || 210);
            const amount = Number(skill.amount) || 0.35;
            // 目标统一走共享 healableUnits：英雄、officer、所有存活友军（含工人/雇佣兵/AI 盟友）；倒地/满血/范围外跳过。
            // officer 自己也在候选里（只从权威别名加入，不在 allies 也不漏），不再手写 allies + officer + hero 拼接。
            const targets = [];
            for (const unit of healableUnits(world)) {
                const isHero = unit === world.hero;
                const current = isHero ? unit.health : unit.hp;
                const max = isHero ? unit.maxHealth : unit.maxHp;
                if (!(max > 0) || !(current > 0) || current >= max) continue;
                if (Math.hypot(unit.x - officer.x, unit.y - officer.y) > radius) continue;
                targets.push(unit);
            }
            if (!targets.length) return false;
            targets.forEach(unit => {
                const isHero = unit === world.hero;
                const healMul = Math.max(0, Math.min(1, Number(unit.healReduce) || 1));
                if (isHero) unit.health = Math.min(unit.maxHealth, unit.health + unit.maxHealth * amount * healMul);
                else unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * amount * healMul);
            });
            return true;
        },
    },
    'lancer-charge': {
        defaultCooldown: 22,
        cast({ world, officer, skill, foe, foeGap }) {
            const range = Math.max(80, Number(skill.distance) || 190);
            if (!foe || foeGap > range) return false;
            if (!world.hooks || typeof world.hooks.damageEnemy !== 'function') return false;
            world.hooks.damageEnemy(foe, (officer.attackDamage || 16) * (Number(skill.damageMul) || 1.4), 'shield-hit', officer);
            foe.stunRemaining = Math.max(foe.stunRemaining || 0, Number(skill.stun) || 0.8);
            return true;
        },
    },
};

/** 本族英雄的副技能 kind 是否支持带队官自动施放（供配置校验/调试使用）。 */
export function canAutoCast(skill) {
    return Boolean(skill && AUTO_SKILL_HANDLERS[skill.kind]);
}

/**
 * 尝试让带队官自动施放副技能；调用方负责递减冷却、提供当前目标。
 * 冷却在模块内再次校验：此前战役版只写 `officer.skillCooldown` 却从不读取，
 * 导致每个 tick 都能重复触发伤害/治疗/眩晕。
 * @returns {{ok: boolean, skill?: object, hero?: object}}
 */
export function tryOfficerAutoSkill(world, officer, hero, options = {}) {
    if (!world || !officer || officer.down || officer.hp <= 0) return { ok: false };
    if ((Number(officer.skillCooldown) || 0) > 0) return { ok: false };
    const heroDef = hero || resolveHero(world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID, officer.id)
        || resolveHero(world.faction && world.faction.id ? world.faction.id : DEFAULT_FACTION_ID, '');
    const skill = heroDef && heroDef.skill2;
    const handler = skill && AUTO_SKILL_HANDLERS[skill.kind];
    if (!handler) return { ok: false };
    const cast = handler.cast({ world, officer, skill, foe: options.foe || null, foeGap: Number.isFinite(options.foeGap) ? options.foeGap : Infinity, options });
    if (!cast) return { ok: false };
    officer.skillCooldown = Number(skill.cooldown) || handler.defaultCooldown || 16;
    return { ok: true, skill, hero: heroDef };
}
