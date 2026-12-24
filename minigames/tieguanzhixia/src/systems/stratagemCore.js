// 计策栏共享内核（15 号规划 §8.1）：共用国王令次数、冷却与状态；具体效果由调用方注入。
// 效果处理器负责各自扣一次国王令（复用 useKingOrder/rushDevelop 或 spendKingOrder），成功返回空串，失败返回原因。

import { stratagemById, STRATAGEM_ORDER_COST } from '../config/shared/stratagems.js';

export function stratagemState(world) {
    if (!world) return null;
    if (!world.stratagem || typeof world.stratagem !== 'object') {
        world.stratagem = { cooldowns: {}, last: '', used: 0 };
    }
    if (!world.stratagem.cooldowns || typeof world.stratagem.cooldowns !== 'object') world.stratagem.cooldowns = {};
    return world.stratagem;
}

/** 每帧推进计策冷却（只改局内 state，不写存档）。 */
export function tickStratagemCooldowns(world, dt) {
    const state = stratagemState(world);
    if (!state || !(dt > 0)) return;
    for (const id of Object.keys(state.cooldowns)) {
        const left = (Number(state.cooldowns[id]) || 0) - dt;
        if (left <= 0) delete state.cooldowns[id];
        else state.cooldowns[id] = left;
    }
}

/** 新计策统一扣一次国王令；返回空串表示扣成功。 */
export function spendKingOrder(world) {
    if (!world) return '当前不在对局中';
    if (world.outcome) return '这一局已经结束';
    if ((Number(world.kingOrders) || 0) < STRATAGEM_ORDER_COST) return '国王令已用完';
    world.kingOrders = (Number(world.kingOrders) || 0) - STRATAGEM_ORDER_COST;
    world.stats = world.stats || {};
    world.stats.orders = (world.stats.orders || 0) + 1;
    return '';
}

/** 能否施展：未知道具/未支持/国王令不足/冷却中都会给出明确原因。 */
export function stratagemReason(world, id, effects = {}) {
    const def = stratagemById(id);
    if (!def) return '没有这项计策';
    if (!world || world.outcome) return '这一局已经结束';
    if (typeof effects[id] !== 'function') return '当前模式不支持这项计策';
    if ((Number(world.kingOrders) || 0) < STRATAGEM_ORDER_COST) return '国王令已用完';
    const left = Number(stratagemState(world).cooldowns[id]) || 0;
    if (left > 0) return `${def.name}冷却中（还剩 ${Math.ceil(left)} 秒）`;
    return '';
}

/** 施展计策：成功才进入冷却并记账；失败不扣次数、不进冷却。 */
export function castStratagem(world, id, effects = {}) {
    const reason = stratagemReason(world, id, effects);
    if (reason) return reason;
    const error = effects[id](world);
    if (error) return error;
    const def = stratagemById(id);
    const state = stratagemState(world);
    state.cooldowns[id] = Number(def.cooldown) || 0;
    state.last = id;
    state.used = (Number(state.used) || 0) + 1;
    return '';
}

/** 计策台账：与战役 logEvent 同格式，真实记录已发生的事件。 */
export function noteStratagem(world, text, kind = 'order') {
    if (!world) return;
    world.feedback = text;
    if (!world.log) world.log = [];
    world.log.push({ t: Math.max(0, Math.round(world.elapsed || 0)), kind, text });
    if (world.log.length > 120) world.log.shift();
}

/**
 * 战役计策效果表：增援/插一票复用战役既有国王令实现；修补/照亮/火球走统一 spendKingOrder。
 * @param {{useKingOrder: Function, rushDevelop: Function, isVisible?: Function}} actions
 */
export function createCampaignStratagemEffects({ useKingOrder, rushDevelop, isVisible } = {}) {
    return {
        reinforce: world => useKingOrder ? useKingOrder(world) : '当前模式不支持增援',
        accelerate: world => rushDevelop ? rushDevelop(world) : '当前模式不支持督造',
        repair: world => {
            const keep = (world.structures || []).find(item => item.kind === 'keep' && item.alive);
            if (!keep) return '王城已不在，无法修补';
            if (keep.hp >= keep.maxHp) return '王城生命已满，不需要修补';
            const spent = spendKingOrder(world);
            if (spent) return spent;
            const healed = Math.min(keep.maxHp - keep.hp, keep.maxHp * 0.15);
            keep.hp += healed;
            noteStratagem(world, `王令修城：王城回复 ${Math.round(healed)} 点生命`);
            return '';
        },
        scout: world => {
            if (!world.hero || world.hero.down) return '英雄倒地中，无法侦察照亮';
            const spent = spendKingOrder(world);
            if (spent) return spent;
            world.scoutEye = { remaining: 30, radius: 900 };
            noteStratagem(world, '王令侦察照亮：30 秒内扩大视野');
            return '';
        },
        firestrike: world => {
            const hero = world.hero;
            if (!hero || hero.down) return '英雄倒地中，无法指引火球';
            const visible = (world.enemies || []).filter(enemy => enemy && enemy.alive
                && (!isVisible || isVisible(world, enemy))
                && Math.hypot(enemy.x - hero.x, enemy.y - hero.y) <= 420);
            if (!visible.length) return '英雄附近没有可见敌军，火球先留着';
            // 以敌军最密集处为落点（取与附近敌人距离和最小者）。
            let center = visible[0];
            let best = Infinity;
            for (const candidate of visible) {
                let sum = 0;
                for (const other of visible) if (Math.hypot(other.x - candidate.x, other.y - candidate.y) <= 140) sum += 1;
                if (sum > best) { best = sum; center = candidate; }
            }
            const spent = spendKingOrder(world);
            if (spent) return spent;
            const damage = Math.max(45, (Number(hero.attackDamage || hero.attack) || 40) * 2);
            let hits = 0;
            for (const enemy of visible) {
                if (Math.hypot(enemy.x - center.x, enemy.y - center.y) > 140) continue;
                if (world.hooks && typeof world.hooks.damageEnemy === 'function') {
                    world.hooks.damageEnemy(enemy, damage, 'ash-hit', hero);
                    hits++;
                }
            }
            if (world.hooks && typeof world.hooks.effect === 'function') {
                world.hooks.effect('flame-storm', center, 0.8, damage);
            }
            noteStratagem(world, `王令火球打击：命中 ${hits} 名敌军`);
            return '';
        },
    };
}
