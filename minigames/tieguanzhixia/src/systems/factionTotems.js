import { TOTEM_RULES } from '../config/factions/wildClan/mechanics.js';
import { campaignCanWalk } from '../world/campaignNavigation.js';
import { payPlayerResources, playerAffordable, playerShortageText } from './vaultCore.js';
import { aiAffordable, aiPayResources } from './reserveCore.js';
import { healableUnits } from './battleRules.js';

function isWildClanPlayer(world) {
    return world && world.faction && world.faction.id === 'wild-clan';
}

function walkableSpot(world, x, y, unit) {
    if (campaignCanWalk(world, x, y, unit)) return { x, y };
    for (let r = 40; r <= 280; r += 40) {
        for (let i = 0; i < 12; i++) {
            const a = i / 12 * Math.PI * 2;
            const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
            if (campaignCanWalk(world, px, py, unit)) return { x: px, y: py };
        }
    }
    return { x, y };
}

export function countPlayerTotems(world) {
    return (world.totems || []).filter(t => t.alive && t.team === 'player' && t.hp > 0).length;
}

function shamanTotemsFor(world, shamanId) {
    return (world.totems || []).filter(t => t.alive && t.team === 'player' && t.sourceId === shamanId).length;
}

function shamanIdle(world, unit) {
    return unit.state !== 'attack' && unit.hurtTime <= 0;
}

export function spawnTotem(world, x, y, opts = {}) {
    if (!world) return null;
    const rules = TOTEM_RULES;
    const spot = walkableSpot(world, x, y, null);
    const totem = {
        id: 'totem:' + (++world.serial),
        x: spot.x,
        y: spot.y,
        team: opts.team || 'player',
        alive: true,
        hp: opts.hp || rules.hp,
        maxHp: opts.hp || rules.hp,
        radius: opts.radius || rules.radius,
        healRadius: opts.healRadius || rules.healRadius,
        healAmount: opts.healAmount || rules.healAmount,
        healInterval: opts.healInterval || rules.healInterval,
        pulse: rules.healInterval,
        sourceId: opts.sourceId || '',
    };
    if (!world.totems) world.totems = [];
    world.totems.push(totem);
    return totem;
}

/** UI / 英雄脚下插图腾（消耗材料 + 全场冷却 + 数量上限）。 */
export function placeTotemAtHero(world) {
    if (!isWildClanPlayer(world)) return '当前阵营无法布设图腾。';
    const hero = world.hero;
    if (!hero || hero.down) return '英雄无法布设图腾。';
    const rules = TOTEM_RULES;
    const cd = Number(world.totemPlaceCooldown) || 0;
    if (cd > 0) return '图腾冷却中（' + Math.ceil(cd) + ' 秒）。';
    if (countPlayerTotems(world) >= rules.maxActive) return '场上图腾已达上限（' + rules.maxActive + '）。';
    const cost = rules.manualCost || { gold: 15, wood: 25 };
    if (!playerAffordable(world, cost)) return '插图腾缺材料：' + playerShortageText(world, cost);
    if (!campaignCanWalk(world, hero.x, hero.y, hero)) return '脚下地形无法插图腾。';
    payPlayerResources(world, cost);
    spawnTotem(world, hero.x, hero.y - 8, { sourceId: 'hero:' + (hero.id || 'player') });
    world.totemPlaceCooldown = rules.placeCooldown || 12;
    if (world.hooks && world.hooks.effect) world.hooks.effect('heal', hero, 0.45, 0, { radius: 40 });
    return '已在脚下插下治疗图腾。';
}

/** 萨满脱战自动插图腾（口径对齐工程师布雷）。 */
export function stepShamanTotemWork(world, dt) {
    if (!world || !(dt > 0) || !isWildClanPlayer(world)) return { placed: 0 };
    const rules = TOTEM_RULES;
    const auto = rules.shamanAuto || {};
    let placed = 0;
    for (const unit of world.allies || []) {
        if (!unit.alive || unit.kind !== 'shaman') continue;
        const layRule = unit.totemLayer;
        if (!layRule || !shamanIdle(world, unit)) {
            unit.totemLayTimer = 0;
            continue;
        }
        if (countPlayerTotems(world) >= rules.maxActive) continue;
        if (shamanTotemsFor(world, unit.id) >= (layRule.maxActive || rules.maxPerShaman)) continue;
        unit.totemLayCooldown = Math.max(0, (unit.totemLayCooldown || 0) - dt);
        if (unit.totemLayCooldown > 0) continue;
        if (!campaignCanWalk(world, unit.x, unit.y, unit)) continue;
        const cost = layRule.cost || auto.cost || rules.manualCost;
        if (!aiAffordable(world, cost)) continue;
        unit.totemLayTimer = (unit.totemLayTimer || 0) + dt;
        const need = layRule.laySeconds || auto.laySeconds || 2.6;
        if (unit.totemLayTimer < need) continue;
        if (!aiPayResources(world, cost)) continue;
        unit.totemLayTimer = 0;
        unit.totemLayCooldown = layRule.interval || auto.interval || 14;
        spawnTotem(world, unit.x, unit.y, { sourceId: unit.id });
        placed++;
    }
    return { placed };
}

function tickTotemSiege(world, dt) {
    const list = world.totems;
    if (!Array.isArray(list) || !list.length) return;
    for (const enemy of world.enemies || []) {
        if (!enemy.alive || enemy.neutral) continue;
        let nearest = null;
        let bestD = Infinity;
        for (const totem of list) {
            if (!totem.alive || totem.hp <= 0) continue;
            const d = Math.hypot(totem.x - enemy.x, totem.y - enemy.y);
            if (d < bestD) { bestD = d; nearest = totem; }
        }
        if (!nearest) continue;
        const reach = (enemy.attackRange || enemy.radius || 40) + (nearest.radius || 20) + 8;
        if (bestD > reach) continue;
        enemy.totemAttackCd = Math.max(0, (enemy.totemAttackCd || 0) - dt);
        if (enemy.totemAttackCd > 0) continue;
        const dmg = enemy.attackDamage || enemy.attackPower || enemy.attack || 14;
        damageTotem(world, nearest.id, dmg);
        enemy.totemAttackCd = enemy.attackInterval || enemy.interval || 1.1;
    }
}

/** 氏族图腾：范围治疗友军；敌军近身可拆。 */
export function tickTotems(world, dt) {
    if (!world || !(dt > 0)) return;
    world.totemPlaceCooldown = Math.max(0, (Number(world.totemPlaceCooldown) || 0) - dt);
    const list = world.totems;
    if (!Array.isArray(list) || !list.length) {
        tickTotemSiege(world, dt);
        return;
    }
    for (const totem of list) {
        if (!totem.alive || totem.hp <= 0) continue;
        totem.pulse = Math.max(0, (totem.pulse || 0) - dt);
        const radius = Number(totem.healRadius) || 170;
        const amount = Number(totem.healAmount) || 10;
        const interval = Number(totem.healInterval) || 1.8;
        if (totem.pulse > 0) continue;
        totem.pulse = interval;
        if (totem.team !== 'player') continue;
        for (const ally of healableUnits(world, { workers: false })) {
            if (!ally || !ally.alive) continue;
            const hp = ally.health !== undefined ? ally.health : ally.hp;
            const max = ally.maxHealth || ally.maxHp || hp;
            if (hp >= max) continue;
            if (Math.hypot(ally.x - totem.x, ally.y - totem.y) > radius) continue;
            const healMul = Number(ally.healReduce) > 0 ? Number(ally.healReduce) : 1;
            const healed = amount * healMul;
            if (ally.health !== undefined) ally.health = Math.min(max, hp + healed);
            else ally.hp = Math.min(max, hp + healed);
        }
    }
    world.totems = list.filter(t => t.alive && t.hp > 0);
    tickTotemSiege(world, dt);
}

export function damageTotem(world, totemId, amount) {
    const totem = (world.totems || []).find(item => item.id === totemId);
    if (!totem || !totem.alive) return false;
    totem.hp = Math.max(0, totem.hp - Math.max(0, amount));
    if (totem.hp <= 0) totem.alive = false;
    return true;
}