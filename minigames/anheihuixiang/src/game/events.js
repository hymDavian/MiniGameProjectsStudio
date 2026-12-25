/**
 * 随机事件房：每层随机一处可选事件。
 *
 * 事件只复用现有交互对象、金币与装备掉落入口，不新增货币、不改主线/支线/
 * 祝福/存档结构；事件对象随 run 生成，失败不扣血、不额外惩罚，玩家可以
 * 直接绕开。层内状态不写角色档案，旧存档不受影响。
 */
import { createRng, hashString } from './rng.js';
import { diagnostics } from './stageDiagnostics.js';
import { clamp } from './data/core.js';
import { rollDropItem } from './itemFactory.js';
import { isWalkable, openPointInRoom, reachableRooms } from './dungeon.js';
import { addInteractable } from './quests.js';
import { QUEST_OBJECT_ROLES } from './data/quests.js';

/** 事件类型：名称、颜色与说明只用于本层表现，不写入存档。 */
export const EVENT_KINDS = Object.freeze([
    Object.freeze({
        id: 'gamble_altar',
        name: '赌装祭坛',
        color: '#f2c55c',
        hint: '献上一笔金币，祭坛回赠一件随机品阶的装备。',
    }),
    Object.freeze({
        id: 'cursed_chest',
        name: '诅咒宝箱',
        color: '#b26cff',
        hint: '开箱必得金币，并有概率翻出一件装备；诅咒不会额外伤害你。',
    }),
    Object.freeze({
        id: 'mystery_merchant',
        name: '神秘商人',
        color: '#7ff4e0',
        hint: '付金币直接换一件确定性装备，不满意可以绕开。',
    }),
    Object.freeze({
        id: 'choice_room',
        name: '二选一高风险房',
        color: '#ff9a5c',
        hint: '两处回响只能选一处：贪婪赌金币，野心赌装备，失败无额外惩罚。',
    }),
]);

const EVENT_BY_ID = new Map(EVENT_KINDS.map((entry) => [entry.id, entry]));

export function eventKindById(id) {
    return EVENT_BY_ID.get(id) || null;
}

/** 同一种子与层数得到同一类事件；调试夹具可强制类型。 */
export function pickEventKind(seed, depth, forced = '') {
    const forcedKind = EVENT_BY_ID.get(forced);
    if (forcedKind) return forcedKind;
    const rng = createRng(hashString(`event:${Number(seed) >>> 0}:${Math.round(Number(depth) || 1)}:v1`));
    const index = rng.int(0, EVENT_KINDS.length - 1);
    return EVENT_KINDS[index];
}

function spotIsFree(map, x, y, others, minGap = 96) {
    if (!isWalkable(map, x, y, 20)) return false;
    return others.every((entry) => Math.hypot(entry.x - x, entry.y - y) >= minGap);
}

/** 在目标点周围找一块可站立、且不与既有交互物挤在一起的空地。 */
function findSpot(map, baseX, baseY, others, rng) {
    const offsets = [[0, 0], [48, 0], [-48, 0], [0, 48], [0, -48], [72, 72], [-72, 72], [72, -72], [-72, -72]];
    for (const [dx, dy] of offsets) {
        const x = baseX + dx;
        const y = baseY + dy;
        if (spotIsFree(map, x, y, others)) return { x, y };
    }
    for (let i = 0; i < 12; i++) {
        const angle = rng.range(0, Math.PI * 2);
        // 限制在房间中心附近，避免落到不可达的隔间或墙外。
        const radius = rng.range(40, 72);
        const x = baseX + Math.cos(angle) * radius;
        const y = baseY + Math.sin(angle) * radius;
        if (spotIsFree(map, x, y, others)) return { x, y };
    }
    return null;
}

/**
 * 生成当前层唯一的事件房。返回事件定义；生成失败返回 null。
 * 只在地牢 run 上进行，不触碰角色存档。
 */
export function spawnFloorEvent(world, run) {
    if (!run || !run.map || !run.player) return null;
    const forced = world?.debugEventType || '';
    if (world && world.debugEventType) world.debugEventType = null;
    const def = pickEventKind(run.seed, run.depth, forced);
    const rng = createRng(hashString(`eventroom:${Number(run.seed) >>> 0}:${run.depth}:v1`));
    const map = run.map;
    const player = run.player;
    const rooms = reachableRooms(map, player.x, player.y)
        .filter((room) => room !== map.startRoom && room !== map.bossRoom && !room.secret);
    const pool = rooms.length ? rooms : reachableRooms(map, player.x, player.y);
    const room = pool.length ? pool[rng.int(0, pool.length - 1)] : map.startRoom;
    const base = openPointInRoom(map, room, 22) || { x: player.x, y: player.y };
    const others = (run.interactables || []).slice();
    const pair = def.id === 'choice_room';
    const spots = [];
    for (let i = 0; i < (pair ? 2 : 1); i++) {
        const shift = pair ? (i === 0 ? -58 : 58) : 0;
        const spot = findSpot(map, base.x + shift, base.y, others.concat(spots), rng);
        if (spot) spots.push(spot);
    }
    if (!spots.length) return null;

    const uids = [];
    spots.forEach((spot, index) => {
        const uid = `${run.runId}:event:${run.depth}:${index}`;
        const choice = pair ? (index === 0 ? 'greed' : 'ambition') : '';
        const added = addInteractable(run, {
            uid,
            kind: 'random_event',
            role: QUEST_OBJECT_ROLES.SERVICE,
            priority: 26,
            stepKey: `event:${def.id}${choice ? `:${choice}` : ''}`,
            x: spot.x,
            y: spot.y,
            radius: 22,
            state: 'idle',
            available: true,
            channelMs: 0,
        });
        if (added.ok) {
            uids.push(uid);
            world?.effect?.('spark', spot.x, spot.y, def.color, 0.7, 24);
        }
    });
    if (!uids.length) return null;

    run.event = {
        id: def.id,
        name: def.name,
        hint: def.hint,
        depth: run.depth,
        uids,
        resolved: false,
        outcome: '',
        goldGain: 0,
        itemName: '',
        choice: '',
    };
    return def;
}

function eventCost(defId, depth) {
    if (defId === 'gamble_altar') return 60 + depth * 10;
    if (defId === 'mystery_merchant') return 90 + depth * 15;
    return 0;
}

function rewardItem(run, rng, rarity, kind = 'normal') {
    const ilvl = clamp(run.depth * 5 + rng.int(1, 5), 1, 99);
    return rollDropItem(rng, {
        ilvl,
        rarity,
        mf: Math.max(0, Math.round(run.stats?.magicFind || 0)),
        tier: kind,
    });
}

function pickRarity(rng, table) {
    let roll = rng.next();
    for (const [rarity, chance] of table) {
        if (roll < chance) return rarity;
        roll -= chance;
    }
    return table[table.length - 1][0];
}

function disableSibling(run, target) {
    const event = run.event;
    if (!event || !Array.isArray(event.uids)) return;
    for (const uid of event.uids) {
        if (uid === target.uid) continue;
        const sibling = (run.interactables || []).find((entry) => entry.uid === uid);
        if (!sibling) continue;
        sibling.state = 'done';
        sibling.committed = true;
        sibling.available = false;
    }
}

/**
 * 结算一次事件交互。调用方已通过交互门禁（距离/视线/可用/未完成）。
 * 先消耗对象再发奖励，保证交互后不会残留提示；失败只影响本次收益。
 */
export function resolveEvent(world, run, target) {
    if (!run || !target || target.kind !== 'random_event') return { ok: false, reason: 'not_event' };
    if (target.state !== 'idle' || !target.available) return { ok: false, reason: 'already_done' };
    const profile = world?.world?.profile;
    if (!profile) return { ok: false, reason: 'no_profile' };
    const event = run.event;
    const def = eventKindById(event?.id) || EVENT_KINDS[0];
    const rng = run.rng || world.rng;
    const choice = target.stepKey === 'event:choice_room:greed' ? 'greed'
        : target.stepKey === 'event:choice_room:ambition' ? 'ambition' : '';
    const cost = eventCost(def.id, run.depth);
    // 金币不足时保留事件，玩家可以先去凑钱或直接绕开；不扣任何东西。
    if (cost > 0 && profile.gold < cost) {
        world.toast(`${def.name}需要 ${cost} 金币，你暂时付不起。`, 'warn');
        return { ok: false, reason: 'gold', cost };
    }

    target.state = 'done';
    target.committed = true;
    target.available = false;
    if (def.id === 'choice_room') disableSibling(run, target);

    let goldGain = 0;
    let item = null;
    let outcome = 'fail';
    let text = '';

    if (def.id === 'gamble_altar') {
        profile.gold -= cost;
        diagnostics?.gold('gamble_altar', profile.gold, -cost);
        const win = rng.chance(0.7);
        if (win) {
            const rarity = pickRarity(rng, [['unique', 0.05], ['set', 0.1], ['rare', 0.35], ['magic', 0.5]]);
            item = rewardItem(run, rng, rarity, 'elite');
            outcome = 'win';
            text = `赌装祭坛回应了你：${item.name}`;
        } else {
            text = `赌装祭坛沉寂了，${cost} 金币化作灰烬。`;
        }
    } else if (def.id === 'cursed_chest') {
        const goldBase = 80 + run.depth * 20;
        goldGain = Math.max(1, Math.round(goldBase * (1 + (run.stats?.goldFind || 0) / 100)));
        outcome = 'win';
        if (rng.chance(0.6)) {
            const rarity = rng.chance(0.3) ? 'rare' : 'magic';
            item = rewardItem(run, rng, rarity, 'normal');
        }
        text = item
            ? `诅咒宝箱：${goldGain} 金币与 ${item.name}`
            : `诅咒宝箱：${goldGain} 金币，诅咒只带走了贪念。`;
    } else if (def.id === 'mystery_merchant') {
        profile.gold -= cost;
        diagnostics?.gold('mystery_merchant', profile.gold, -cost);
        const rarity = rng.chance(0.35) ? 'rare' : 'magic';
        item = rewardItem(run, rng, rarity, 'normal');
        outcome = 'win';
        text = `神秘商人递来 ${item.name}`;
    } else if (def.id === 'choice_room') {
        if (choice === 'greed') {
            if (rng.chance(0.5)) {
                goldGain = Math.max(1, Math.round((180 + run.depth * 40) * (1 + (run.stats?.goldFind || 0) / 100)));
                outcome = 'win';
                text = `贪婪之选：${goldGain} 金币落袋。`;
            } else {
                text = '贪婪之选落空，祭坛只留下一声轻笑；没有额外惩罚。';
            }
        } else {
            if (rng.chance(0.55)) {
                const rarity = pickRarity(rng, [['unique', 0.07], ['set', 0.18], ['rare', 0.75]]);
                item = rewardItem(run, rng, rarity, 'elite');
                outcome = 'win';
                text = `野心之选：${item.name}`;
            } else {
                text = '野心之选落空，回响散去；没有额外惩罚。';
            }
        }
    }

    if (goldGain > 0) world.grantEventGold(run, goldGain, target.x, target.y);
    if (item) world.dropGroundItem(run, item, target.x, target.y);
    if (item) diagnostics?.item('event', run.depth, item, def.id);

    if (event) {
        event.resolved = true;
        event.outcome = outcome;
        event.goldGain = goldGain;
        event.itemName = item?.name || '';
        event.choice = choice;
    }
    world.effect?.(outcome === 'win' ? 'pillar' : 'spark', target.x, target.y,
        outcome === 'win' ? def.color : '#8a8f9a', outcome === 'win' ? 1.1 : 0.5, 36);
    world.toast(text, outcome === 'win' ? 'good' : 'info', outcome === 'win' && !!item);
    world.sfx?.play(outcome === 'win' ? (item ? 'rare' : 'coin') : 'error');
    world.queueSave?.();
    world.refreshUI?.();
    world.emitTest?.('event.resolved', {
        event: def.id,
        choice,
        outcome,
        goldGain,
        item: item?.name || '',
        rarity: item?.rarity || '',
        depth: run.depth,
    });
    return {
        ok: true,
        event: def.id,
        choice,
        outcome,
        goldGain,
        item: item?.name || '',
        rarity: item?.rarity || '',
        cost,
    };
}

/** 只读投影：自测与 UI 共用同一份事件真源。 */
export function eventSnapshot(run) {
    const event = run?.event || null;
    const objects = (run?.interactables || []).filter((entry) => entry.kind === 'random_event');
    const active = objects.filter((entry) => entry.state === 'idle' && entry.available === true);
    return {
        has: !!event,
        id: event?.id || '',
        name: event?.name || '',
        depth: event?.depth || 0,
        objects: objects.length,
        active: active.length,
        resolved: event?.resolved === true,
        outcome: event?.outcome || '',
        choice: event?.choice || '',
        goldGain: event?.goldGain || 0,
        itemName: event?.itemName || '',
        activeUids: active.map((entry) => entry.uid).join(','),
    };
}