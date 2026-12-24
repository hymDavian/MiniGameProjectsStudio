// 英雄有效配置推导（第四批拆分）：纯注册表 + 加成计算，战役与随机战场共用，不读 world 运行态。
import { DEFAULT_FACTION_ID, resolveHero, heroIdsOf } from '../config/factions/registry.js';
import { ultimateTier, ULTIMATE_TIER_STEP_MUL } from '../config/shared/combat.js';

export function heroEffectiveConfig(config, heroId, bonus, factionId) {
    // factionId 不传时按默认阵营（兼容旧调用/演练入口）；战役/随机对战/名册重建都会传入当前阵营。
    const fId = factionId || DEFAULT_FACTION_ID;
    const hero = resolveHero(fId, heroId) || resolveHero(fId, heroIdsOf(fId)[0]);
    if (!hero) throw new Error('阵营「' + fId + '」没有可用的英雄配置（heroes）');
    const b = bonus || {};
    const c = Object.assign({}, config);
    c.heroId = hero.id;
    c.heroName = hero.name;
    c.heroSkill = Object.assign({ name: hero.skillName }, hero.skill);
    c.heroSkill2 = hero.skill2 ? Object.assign({ name: hero.skill2Name || hero.skill2.name }, hero.skill2) : null;
    c.heroSkill3 = hero.skill3 ? Object.assign({ name: hero.skill3Name || hero.skill3.name }, hero.skill3) : null;
    c.skill2Mul = 1 + (b.skill2Mul || 0) + ((hero.skill2Mul || 1) - 1);
    // 大招独立加成键：优先读 b.skill3Mul；旧天赋只填 skill2Mul 时仍沿用（精研同时强化副技能与大招）。
    // 强化阶位单独叠一项加成；tier=1 时该项为 0，不改动既有基线倍率。
    const bSkill3 = b.skill3Mul != null ? b.skill3Mul : b.skill2Mul;
    c.skill3Tier = ultimateTier(hero, b);
    c.skill3Mul = 1 + (bSkill3 || 0) + ((hero.skill3Mul || 1) - 1) + (c.skill3Tier - 1) * ULTIMATE_TIER_STEP_MUL;
    c.skillCooldowns = [
        config.skillCooldowns[0],
        hero.skill2 && hero.skill2.cooldown ? hero.skill2.cooldown : config.skillCooldowns[1],
        hero.skill3 && hero.skill3.cooldown ? hero.skill3.cooldown : (config.skillCooldowns[2] || 24),
    ];
    c.heroAttackType = hero.attackType || 'normal';
    c.heroArmorType = hero.armorType || 'light';
    c.heroRole = hero.role || 'frontline';
    c.heroHealth = config.heroHealth * hero.hpMul * (1 + (b.heroHealthMul || 0));
    c.heroSpeed = config.heroSpeed * hero.speedMul;
    c.heroAttack = config.heroAttack * hero.attackMul * (1 + (b.heroAttackMul || 0));
    c.heroAttackRange = config.heroAttackRange * hero.rangeMul;
    c.heroAttackInterval = config.heroAttackInterval * (1 - Math.min(0.5, b.heroAttackSpeed || 0));
    c.shieldDamage = config.shieldDamage * hero.skillMul * (1 + (b.heroSkillMul || 0));
    c.heroRespawnSeconds = config.heroRespawnSeconds * (1 - Math.min(0.6, b.respawnCut || 0));
    c.shieldStun = config.shieldStun * (1 + (b.shieldStunMul || 0));
    return c;
}
