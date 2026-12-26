import { HUNT_RULES } from '../config/factions/wildClan/mechanics.js';
import { stockOf } from './economyCore.js';

function isWildClanPlayer(world) {
    const fid = world && world.faction && world.faction.id;
    return fid === 'wild-clan';
}

/** 氏族猎食：击杀回血（英雄）与额外口粮。仅玩家选用荒野氏族时生效。 */
export function applyHuntOnKill(world, enemy, source) {
    if (!world || !enemy || !isWildClanPlayer(world)) return;
    const rules = HUNT_RULES;
    const stock = stockOf(world);
    if (!stock) return;
    const food = enemy.neutral ? (rules.foodPerNeutral || 0) : (rules.foodPerKill || 0);
    if (food > 0) {
        const bonus = Math.min(rules.maxFoodPerKill || 99, food);
        stock.food = (Number(stock.food) || 0) + bonus;
        const e = world.economy;
        if (e) e.deliveredFood = (Number(e.deliveredFood) || 0) + bonus;
    }
    const ratio = Number(rules.heroHealRatio) || 0;
    if (!(ratio > 0)) return;
    const hero = world.hero;
    if (!hero || hero.down) return;
    const src = source || hero;
    const isHeroKill = src === hero || (src && src.id === hero.id);
    if (!isHeroKill && Math.hypot((src.x || 0) - hero.x, (src.y || 0) - hero.y) > 220) return;
    const max = hero.maxHealth || hero.health || 1;
    const heal = Math.max(1, Math.round(max * ratio));
    hero.health = Math.min(max, (hero.health || 0) + heal);
}