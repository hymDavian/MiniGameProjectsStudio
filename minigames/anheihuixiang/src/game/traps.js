/**
 * 暗黑回响 · 地牢机关系统（P0 地面陷阱 + P1 定向/灾害/奖励机关）
 *
 * 职责：机关实例结构、投放规则、状态机推进与可见性判定。
 * 不直接扣血/掉宝：伤害结算由 world 层调用 damagePlayer / damageMonster，
 * 击杀仍统一走 killMonster。机关只在当次地牢内存在，不进存档。
 *
 * 状态机：idle → telegraph → active → cooldown → idle
 * 同一 active 窗口对同一单位只结算一次（hitSet）。
 */

import {
    TILE, MAP_W, MAP_H,
    isWalkable, tileCenter, worldToTile, hasLineOfSight, reachableRooms, randomFloorInRoom,
} from './dungeon.js';

/* ------------------------------------------------------------------ */
/* 数值模板（对齐现有怪物伤害曲线；随 depth 缩放，不做独立爆伤曲线）     */
/* ------------------------------------------------------------------ */

/** 机关基础参数：telegraphMs / activeMs / cooldownMs / radius / 单次伤害相对同层普攻系数。 */
const TRAP_TEMPLATES = Object.freeze({
    spike_trap: {
        kind: 'spike_trap',
        label: '尖刺板',
        element: 'physical',
        category: 'ground',
        radius: 30,
        telegraphMs: 500,
        activeMs: 450,
        cooldownMs: 8000,
        // 踩发：踏入即触发，不周期循环；active 结束后回到较长冷却。
        repeat: false,
        // 单次伤害 ≈ 同层普通怪普攻 60%~90%。
        playerDamageRatio: 0.75,
        // 机关对怪伤害档位低于对玩家（60%~80%）。
        monsterDamageRatio: 0.7,
        stunMs: 350,
        fxTelegraph: 'lava',
        fxActive: 'thorns',
        sfxTelegraph: 'charge',
        sfxActive: 'slam',
        color: '#c8b89a',
    },
    fire_patch: {
        kind: 'fire_patch',
        label: '余烬火区',
        element: 'fire',
        category: 'ground',
        radius: 34,
        telegraphMs: 700,
        activeMs: 1200,
        cooldownMs: 7000,
        repeat: true,
        // DoT：active 窗口内每秒结算一次，单跳低于一次普攻。
        playerDamageRatio: 0.22,
        monsterDamageRatio: 0.16,
        dot: true,
        slow: 0.25,
        fxTelegraph: 'lava',
        fxActive: 'holy_fire',
        sfxTelegraph: 'fire',
        sfxActive: 'fire',
        color: '#ff7a3c',
    },
    // ---- P1 定向发射类 ----
    arrow_trap: {
        kind: 'arrow_trap',
        label: '壁弩',
        element: 'physical',
        category: 'directed',
        radius: 26,
        telegraphMs: 650,
        activeMs: 200,
        cooldownMs: 6500,
        repeat: true,
        playerDamageRatio: 0.85,
        monsterDamageRatio: 0.7,
        // 定向投射物：active 瞬间朝朝向射出一支可闪避/格挡的箭矢。
        projectile: true,
        projSpeed: 260,
        projRange: 360,
        fxTelegraph: 'charge',
        fxActive: 'thorns',
        sfxTelegraph: 'charge',
        sfxActive: 'slam',
        color: '#d8c9a0',
    },
    flame_jet: {
        kind: 'flame_jet',
        label: '火舌喷口',
        element: 'fire',
        category: 'directed',
        radius: 44,
        telegraphMs: 700,
        activeMs: 900,
        cooldownMs: 7500,
        repeat: true,
        playerDamageRatio: 0.4,
        monsterDamageRatio: 0.3,
        dot: true,
        cone: { angle: Math.PI / 3, range: 130 },
        fxTelegraph: 'lava',
        fxActive: 'holy_fire',
        sfxTelegraph: 'fire',
        sfxActive: 'fire',
        color: '#ff8a4c',
    },
    // ---- P1 环境灾害类 ----
    falling_rock: {
        kind: 'falling_rock',
        label: '落石',
        element: 'physical',
        category: 'hazard',
        radius: 34,
        telegraphMs: 800,
        activeMs: 350,
        cooldownMs: 9000,
        repeat: true,
        playerDamageRatio: 0.8,
        monsterDamageRatio: 0.65,
        // 范围砸地：落点在机关半径内随机小幅偏移，避开圈外即可。
        fxTelegraph: 'lava',
        fxActive: 'slam',
        sfxTelegraph: 'charge',
        sfxActive: 'slam',
        color: '#9a8f7d',
    },
    // ---- P1 奖励机关（纯正向，不造成伤害） ----
    healing_spring: {
        kind: 'healing_spring',
        label: '治愈泉眼',
        element: 'holy',
        category: 'reward',
        radius: 36,
        telegraphMs: 0,
        activeMs: 0,
        cooldownMs: 0,
        repeat: true,
        reward: true,
        healRatioPerSec: 0.05,
        fxActive: 'heal',
        sfxActive: 'potion',
        color: '#66e07a',
    },
    // ---- P2 剩余地面 / 云团 / 法阵 ----
    poison_pool: {
        kind: 'poison_pool',
        label: '毒沼',
        element: 'poison',
        category: 'ground',
        radius: 34,
        telegraphMs: 600,
        activeMs: 1600,
        cooldownMs: 8000,
        repeat: true,
        playerDamageRatio: 0.2,
        monsterDamageRatio: 0.15,
        dot: true,
        slow: 0.2,
        fxTelegraph: 'lava',
        fxActive: 'bloodlust',
        sfxTelegraph: 'fire',
        sfxActive: 'fire',
        color: '#5c8f3e',
    },
    ice_slick: {
        kind: 'ice_slick',
        label: '湿滑地面',
        element: 'cold',
        category: 'ground',
        radius: 32,
        telegraphMs: 500,
        activeMs: 1800,
        cooldownMs: 9000,
        repeat: true,
        // 纯减速：无直接伤害。
        playerDamageRatio: 0,
        monsterDamageRatio: 0,
        slow: 0.35,
        noDamage: true,
        fxTelegraph: 'blizzard_ground',
        fxActive: 'blizzard_ground',
        sfxTelegraph: 'frost',
        sfxActive: 'frost',
        color: '#bfe3f0',
    },
    spore_puff: {
        kind: 'spore_puff',
        label: '孢子云',
        element: 'poison',
        category: 'hazard',
        radius: 38,
        telegraphMs: 700,
        activeMs: 2000,
        cooldownMs: 9000,
        repeat: true,
        playerDamageRatio: 0.18,
        monsterDamageRatio: 0.14,
        dot: true,
        fxTelegraph: 'blizzard_ground',
        fxActive: 'bloodlust',
        sfxTelegraph: 'fire',
        sfxActive: 'fire',
        color: '#8fae5a',
    },
    shock_ward: {
        kind: 'shock_ward',
        label: '惊魂法阵',
        element: 'light',
        category: 'hazard',
        radius: 32,
        telegraphMs: 650,
        activeMs: 500,
        cooldownMs: 8500,
        repeat: true,
        playerDamageRatio: 0.35,
        monsterDamageRatio: 0.25,
        // 短控：阵内麻痹一瞬，计入现有受控时长。
        stunMs: 450,
        fxTelegraph: 'charge',
        fxActive: 'stun_ring',
        sfxTelegraph: 'charge',
        sfxActive: 'shout',
        color: '#ffe36e',
    },
});

/** 新手层（1~2 层）密度与伤害下调；教学期不投放。 */
function depthDensity(depth) {
    if (depth <= 2) return { perRoom: 0.55, maxTraps: 3, damageScale: 0.7 };
    if (depth <= 4) return { perRoom: 0.8, maxTraps: 5, damageScale: 0.9 };
    return { perRoom: 1.0, maxTraps: 7, damageScale: 1.0 };
}

/** 机关基础普攻参照：与 createMonster 的 damage 公式同口径取一个保守中位值。 */
function baseMonsterAttack(depth) {
    const level = Math.min(99, depth * 4);
    // 模板普攻基准约 8，level 成长 0.075，全局乘 0.8；取中位 8 作为锚点。
    return Math.max(4, Math.round(8 * (1 + level * 0.075) * 0.8));
}

/* ------------------------------------------------------------------ */
/* 投放规则                                                             */
/* ------------------------------------------------------------------ */

/**
 * 在地牢生成完成后投放机关。
 * @param {object} run 世界 run（含 map / player / depth / rng）
 * @param {object} opts { tutorialActive: boolean, lowPower: boolean, interactables: array }
 * @returns {Array} 机关实例数组（写入 run.traps）
 */
export function spawnTraps(run, opts = {}) {
    const map = run.map;
    if (!map || !map.tiles) return [];
    // 教学引导期不投放主动机关。
    if (opts.tutorialActive) return [];
    // 低性能档：降级为不投放机关，优先保证帧率与少一条更新链。
    if (opts.lowPower) return [];

    const depth = run.depth || 1;
    const density = depthDensity(depth);
    const base = baseMonsterAttack(depth);
    const rng = run.rng;
    if (!rng) return [];

    const start = map.start;
    const boss = map.boss;
    const exit = map.exit;
    const blocked = new Set();
    const mark = (x, y, pad = TILE) => {
        const tx = Math.floor(x / TILE);
        const ty = Math.floor(y / TILE);
        for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) blocked.add(`${tx + ox},${ty + oy}`);
        }
        void pad;
    };
    mark(start.x, start.y);
    mark(boss.x, boss.y);
    if (exit) mark(exit.x, exit.y);

    // 任务交互物（火盆/祭坛/宝箱/图腾/遗物）格子避让。
    for (const entry of opts.interactables || []) {
        if (entry && Number.isFinite(entry.x) && Number.isFinite(entry.y)) mark(entry.x, entry.y);
    }

    const rooms = map.rooms || [];
    const candidateRooms = rooms.filter((room) => room !== map.startRoom && room !== map.bossRoom && !room.secret);

    const traps = [];
    const idSeq = { value: 0 };

    const pointBlocked = (x, y) => {
        const t = worldToTile(x, y);
        if (blocked.has(`${t.x},${t.y}`)) return true;
        // 出生 / Boss / 出口贴身半径内不放。
        if (Math.hypot(x - start.x, y - start.y) < 110) return true;
        if (Math.hypot(x - boss.x, y - boss.y) < 110) return true;
        if (exit && Math.hypot(x - exit.x, y - exit.y) < 90) return true;
        return false;
    };

    // 奖励机关（治愈泉眼）：每局最多 1 个，放在远离 Boss 的可走房间，纯正向。
    let springPlaced = false;
    for (const room of candidateRooms) {
        if (springPlaced || traps.length >= density.maxTraps) break;
        if (!rng.chance(0.5)) continue;
        const p = randomFloorInRoom(rng, room);
        if (!isWalkable(map, p.x, p.y, 12)) continue;
        if (pointBlocked(p.x, p.y)) continue;
        const template = TRAP_TEMPLATES.healing_spring;
        traps.push(makeTrap({
            id: `t${++idSeq.value}`, kind: 'healing_spring', template,
            x: p.x, y: p.y, playerDamage: 0, depth, room, lowPower: !!opts.lowPower,
        }));
        springPlaced = true;
    }

    for (const room of candidateRooms) {
        if (traps.length >= density.maxTraps) break;
        // 每房间按概率投放；小房间少放。
        const roomArea = room.w * room.h;
        const chance = density.perRoom * (roomArea > 90 ? 1 : 0.6);
        if (!rng.chance(chance)) continue;

        // 房间内机关数量上限：大房间最多 2，普通 1。
        const roomCap = roomArea > 100 ? 2 : 1;
        let roomCount = 0;
        const attempts = 10;
        for (let a = 0; a < attempts && roomCount < roomCap && traps.length < density.maxTraps; a++) {
            const p = randomFloorInRoom(rng, room);
            if (!isWalkable(map, p.x, p.y, 12)) continue;
            if (pointBlocked(p.x, p.y)) continue;
            // 机关之间保持间距，避免叠成一片无法绕行。
            const tooClose = traps.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < TILE * 1.4);
            if (tooClose) continue;

            // 类别分布：大房间更可能出定向/灾害，小房间以地面陷阱为主。
            const roll = rng.next();
            let category = 'ground';
            if (roomArea > 100 && roll > 0.62) category = 'directed';
            else if (roomArea > 100 && roll > 0.42) category = 'hazard';
            const kind = pickTrapKind(rng, map.theme?.key, depth, category);
            const template = TRAP_TEMPLATES[kind];
            const playerDamage = Math.max(1, Math.round(base * template.playerDamageRatio * density.damageScale));
            const dir = category === 'directed' ? pickDirection(map, p, room) : null;
            const trap = makeTrap({
                id: `t${++idSeq.value}`,
                kind,
                template,
                x: p.x,
                y: p.y,
                playerDamage,
                depth,
                room,
                lowPower: !!opts.lowPower,
                dir,
            });
            traps.push(trap);
            roomCount++;
        }
    }

    // 奖励房环护：在宝箱类交互物周围布一圈守卫机关，走近/开启后解除。
    placeGuardianTraps(run, traps, { map, start, boss, exit, pointBlocked, density, depth, base }, opts, idSeq);

    // 连通性校验：机关不封路（判定上不阻挡通行，这里仅做房间可达性兜底，
    // 若投放后出生点不可达房间数异常则整批移除）。
    const reachable = reachableRooms(map, start.x, start.y);
    const expected = reachableRooms(map, start.x, start.y).length;
    void expected;
    if (reachable.length < Math.max(1, rooms.length - 2)) {
        return [];
    }
    return traps;
}

/** 宝箱类交互物的 kind 集合（环护目标）。 */
const CHEST_KINDS = new Set(['hidden_chest', 'cursed_chest', 'chest']);

/**
 * 在宝箱周围布守卫机关：地面陷阱 + 灾害各一，环护半径一圈。
 * 守卫机关与普通机关共用伤害/状态机；走近宝箱或开启后由 updateTrap 解除。
 */
function placeGuardianTraps(run, traps, ctx, opts, idSeq) {
    const { map, start, boss, exit, density, depth, base } = ctx;
    const rng = run.rng;
    const chests = (opts.interactables || []).filter((e) => e
        && CHEST_KINDS.has(e.kind)
        && Number.isFinite(e.x) && Number.isFinite(e.y));
    if (!chests.length) return;

    const ringRadius = TILE * 1.5;
    let guardianTotal = 0;
    const guardCap = 4;

    // 守卫允许贴近目标宝箱（不受通用交互物 3×3 避让块约束），但仍避开出生/Boss/出口贴身圈。
    const guardianBlocked = (x, y, chest) => {
        if (Math.hypot(x - start.x, y - start.y) < 110) return true;
        if (Math.hypot(x - boss.x, y - boss.y) < 110) return true;
        if (exit && Math.hypot(x - exit.x, y - exit.y) < 90) return true;
        // 不压在其他交互物上（目标宝箱除外）。
        const other = (opts.interactables || []).find((e) => e
            && e.uid !== chest.uid && Number.isFinite(e.x) && Number.isFinite(e.y)
            && Math.hypot(e.x - x, e.y - y) < TILE);
        return !!other;
    };

    for (const chest of chests) {
        if (guardianTotal >= guardCap) break;
        const room = map.rooms.find((r) => (
            chest.x >= r.x * TILE && chest.x < (r.x + r.w) * TILE
            && chest.y >= r.y * TILE && chest.y < (r.y + r.h) * TILE
        ));
        const slots = ['ground', rng.chance(0.5) ? 'hazard' : 'directed'];
        let slotCount = 0;
        for (const category of slots) {
            if (guardianTotal >= guardCap || slotCount >= 2) break;
            // 环上试几个角度，取第一个可行走且不避让关键格的点。
            const angles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5, Math.PI * 0.25, Math.PI * 0.75];
            let placed = false;
            for (const angleBase of angles) {
                const angle = angleBase + rng.range(-0.3, 0.3);
                const gx = chest.x + Math.cos(angle) * ringRadius;
                const gy = chest.y + Math.sin(angle) * ringRadius;
                if (!isWalkable(map, gx, gy, 12)) continue;
                if (guardianBlocked(gx, gy, chest)) continue;
                // 不贴宝箱自身半径内，也不与既有机关叠在一起。
                if (Math.hypot(gx - chest.x, gy - chest.y) < TILE) continue;
                if (traps.some((t) => Math.hypot(t.x - gx, t.y - gy) < TILE * 1.2)) continue;

                const kind = pickTrapKind(rng, map.theme?.key, depth, category);
                const template = TRAP_TEMPLATES[kind];
                if (!template) continue;
                const playerDamage = Math.max(1, Math.round(base * template.playerDamageRatio * density.damageScale * 0.85));
                const dir = category === 'directed'
                    ? pickDirection(map, { x: gx, y: gy }, room)
                    : null;
                const trap = makeTrap({
                    id: `t${++idSeq.value}`,
                    kind,
                    template,
                    x: gx,
                    y: gy,
                    playerDamage,
                    depth,
                    room,
                    lowPower: !!opts.lowPower,
                    dir,
                    guardian: true,
                    guardOf: chest.uid,
                });
                traps.push(trap);
                guardianTotal++;
                slotCount++;
                placed = true;
                break;
            }
            void placed;
        }
    }
}

function pickTrapKind(rng, themeKey, depth, category) {
    // 按主题权重与类别分组挑选；奖励机关由投放逻辑单独安排。
    const tables = {
        ground: {
            crypt: ['spike_trap', 'spike_trap', 'fire_patch', 'ice_slick'],
            ember: ['fire_patch', 'fire_patch', 'spike_trap', 'poison_pool'],
            abyss: ['spike_trap', 'fire_patch', 'poison_pool', 'ice_slick'],
        },
        directed: {
            crypt: ['arrow_trap', 'arrow_trap', 'flame_jet'],
            ember: ['flame_jet', 'flame_jet', 'arrow_trap'],
            abyss: ['arrow_trap', 'flame_jet'],
        },
        hazard: {
            crypt: ['falling_rock', 'shock_ward'],
            ember: ['falling_rock', 'spore_puff'],
            abyss: ['spore_puff', 'shock_ward', 'falling_rock'],
        },
    };
    const table = tables[category]?.[themeKey] || tables[category]?.crypt || ['spike_trap'];
    void depth;
    return rng.pick(table);
}

/** 给定向机关选一个朝向：优先指向房间中心可走方向，否则朝玩家出生侧。 */
function pickDirection(map, trap, room) {
    const cx = room ? room.cx * TILE : trap.x;
    const cy = room ? room.cy * TILE : trap.y;
    let dx = cx - trap.x;
    let dy = cy - trap.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) { dx = 1; dy = 0; }
    else { dx /= len; dy /= len; }
    // 朝房间中心射线 2 格内必须可行走，否则回退水平方向。
    const probe = worldToTile(trap.x + dx * TILE, trap.y + dy * TILE);
    if (!isWalkable(map, probe.x * TILE, probe.y * TILE, 10)) { dx = 1; dy = 0; }
    return { dx, dy };
}

function makeTrap({ id, kind, template, x, y, playerDamage, depth, room, lowPower, dir, guardian, guardOf }) {
    const trap = {
        id,
        kind,
        category: template.category || 'ground',
        reward: !!template.reward,
        theme: template.element,
        label: template.label,
        element: template.element,
        x,
        y,
        tx: worldToTile(x, y).x,
        ty: worldToTile(x, y).y,
        radius: template.radius,
        state: template.reward ? 'active' : 'idle',
        phase: 0,
        telegraphMs: template.telegraphMs,
        activeMs: template.activeMs,
        cooldownMs: template.cooldownMs,
        cooldownUntil: 0,
        playerDamage: template.noDamage ? 0 : playerDamage,
        monsterDamage: template.reward || template.noDamage
            ? 0
            : Math.max(1, Math.round(playerDamage * template.monsterDamageRatio)),
        noDamage: !!template.noDamage,
        dot: !!template.dot,
        slow: template.slow || 0,
        repeat: template.repeat,
        stunMs: template.stunMs || 0,
        projectile: !!template.projectile,
        cone: template.cone || null,
        projSpeed: template.projSpeed || 0,
        projRange: template.projRange || 0,
        healRatioPerSec: template.healRatioPerSec || 0,
        room,
        alive: true,
        lowPower,
        color: template.color,
        fxTelegraph: template.fxTelegraph,
        fxActive: template.fxActive,
        sfxTelegraph: template.sfxTelegraph,
        sfxActive: template.sfxActive,
        // 状态机计时（毫秒，世界时钟口径）。
        stateUntil: 0,
        // 同一 active 窗口已结算过的单位（按 id）。
        hitSet: new Set(),
        // DoT 结算节流。
        dotTickUntil: 0,
        // 表现层锚点：预警/激活 fx 由 world 层写入 effects，这里只记录可见性。
        visible: false,
        depth,
        // 环护宝箱的守卫机关：宝箱开启/走近后解除。
        guardian: !!guardian,
        guardOf: guardOf || null,
        disarmed: false,
    };
    if (dir) { trap.dirX = dir.dx; trap.dirY = dir.dy; }
    return trap;
}

/* ------------------------------------------------------------------ */
/* 状态机推进                                                           */
/* ------------------------------------------------------------------ */

/**
 * 推进机关状态机。返回本帧发生的事件，供 world 层接线结算：
 *  - { event: 'telegraph', trap }
 *  - { event: 'enterActive', trap }
 *  - { event: 'exitActive', trap }
 *  - { event: 'cooldown', trap }
 *  - { event: 'rearm', trap }
 *
 * @param {object} trap 机关实例
 * @param {number} now 世界时钟（ms）
 * @param {number} dtMs 本帧间隔（ms）
 * @param {object} ctx { player, monsters, map, forceArm?: boolean }
 * @returns {Array} 本帧事件
 */
export function updateTrap(trap, now, dtMs, ctx) {
    const events = [];
    if (!trap.alive) return events;
    ctx = ctx || {};

    // 奖励机关常驻生效，不参与预警/冷却节奏；可见性仍受迷雾约束。
    if (trap.reward) {
        trap.visible = ctx.forceVisible || trapIsVisible(trap, ctx.map, ctx.player);
        return events;
    }

    // 环护宝箱的守卫机关：宝箱已开启/不可用则永久解除；玩家走近宝箱则本帧待命。
    if (trap.guardian) {
        const chest = (ctx.interactables || []).find((e) => e.uid === trap.guardOf);
        if (!chest || chest.committed || chest.state === 'done' || chest.available === false) {
            trap.disarmed = true;
        }
        if (trap.disarmed) {
            trap.state = 'idle';
            trap.cooldownUntil = 0;
            trap.visible = ctx.forceVisible || trapIsVisible(trap, ctx.map, ctx.player);
            return events;
        }
        const nearChest = ctx.player
            && Math.hypot(ctx.player.x - chest.x, ctx.player.y - chest.y) <= (chest.radius || 20) + TILE * 0.6;
        if (nearChest) {
            trap.state = 'idle';
            trap.cooldownUntil = 0;
            trap.visible = ctx.forceVisible || trapIsVisible(trap, ctx.map, ctx.player);
            return events;
        }
    }

    // 可见性：未探索 / 视野外的机关不显示预警，避免隔墙剧透。
    if (ctx.forceVisible) trap.visible = true;
    else trap.visible = trapIsVisible(trap, ctx.map, ctx.player);

    // 玩家不在机关所在房间（也没踩进半径）时冻结状态机：不预警、不激活、不推进冷却。
    const inReach = trapInReach(trap, ctx.player, ctx.map, ctx.forceArm);
    trap.inReach = inReach;
    if (!inReach) return events;

    switch (trap.state) {
        case 'idle': {
            if (!trap.repeat) {
                // 踩发型：进入半径即触发 telegraph。
                if (trap.visible && unitInRadius(trap, ctx.player)) {
                    events.push(startTelegraph(trap, now));
                }
                break;
            }
            // 周期型：冷却结束后自动进入 telegraph（视野内才走节奏，视野外也保持时钟同步，
            // 但预警 fx 只在可见时播）。
            if (now >= trap.cooldownUntil || ctx.forceArm) {
                events.push(startTelegraph(trap, now));
            }
            break;
        }
        case 'telegraph': {
            if (now >= trap.stateUntil) {
                trap.state = 'active';
                trap.stateUntil = now + trap.activeMs;
                trap.hitSet = new Set();
                trap.dotTickUntil = 0;
                events.push({ event: 'enterActive', trap });
            }
            break;
        }
        case 'active': {
            if (now >= trap.stateUntil) {
                trap.state = 'cooldown';
                trap.cooldownUntil = now + trap.cooldownMs;
                events.push({ event: 'exitActive', trap });
                events.push({ event: 'cooldown', trap });
            }
            break;
        }
        case 'cooldown': {
            if (now >= trap.cooldownUntil) {
                trap.state = 'idle';
                events.push({ event: 'rearm', trap });
            }
            break;
        }
        default:
            trap.state = 'idle';
    }
    void dtMs;
    return events;
}

function startTelegraph(trap, now) {
    trap.state = 'telegraph';
    trap.stateUntil = now + trap.telegraphMs;
    trap.hitSet = new Set();
    return { event: 'telegraph', trap };
}

/** 单位是否在机关半径内（按单位半径折算）。 */
export function unitInRadius(trap, unit) {
    if (!unit || unit.dead) return false;
    const r = trap.radius + (unit.radius || 12) * 0.6;
    return Math.hypot(unit.x - trap.x, unit.y - trap.y) <= r;
}

/** 取某个世界坐标所在的房间（矩形判定）；走廊/无归属区域返回 undefined。 */
function roomAtPoint(map, x, y) {
    if (!map || !Array.isArray(map.rooms)) return undefined;
    const t = worldToTile(x, y);
    return map.rooms.find((r) => t.x >= r.x && t.x < r.x + r.w && t.y >= r.y && t.y < r.y + r.h);
}

/**
 * 玩家是否在该机关的有效触发范围：
 *  - 踩进机关半径（贴身）必然触发；
 *  - 或玩家与机关在同一房间；
 *  - 调试强制（forceArm）直接放行；
 *  - 机关无房间归属、或玩家在走廊等无归属区域时，不做房间锁定。
 * 玩家不在场时，未到过的房间内机关保持冻结，不预警、不激活、不结算怪物。
 */
function trapInReach(trap, player, map, forceArm) {
    if (forceArm) return true;
    if (!player || player.dead) return false;
    if (unitInRadius(trap, player)) return true;
    const trapRoom = trap.room;
    if (!trapRoom) return true;
    const playerRoom = roomAtPoint(map, player.x, player.y);
    if (!playerRoom) return true;
    return trapRoom === playerRoom;
}

/** 机关当前是否在玩家可见范围内（视野格 + LOS）。 */
function trapIsVisible(trap, map, player) {
    if (!map || !player) return false;
    const t = worldToTile(trap.x, trap.y);
    if (t.x < 0 || t.y < 0 || t.x >= MAP_W || t.y >= MAP_H) return false;
    const idx = t.y * MAP_W + t.x;
    // 已探索过的机关静态外观可保留；预警只在 visible 范围内放出。
    if (map.visible && map.visible[idx] === 1) return true;
    if (!hasLineOfSight(map, player.x, player.y, trap.x, trap.y)) return false;
    const dx = t.x - worldToTile(player.x, player.y).x;
    const dy = t.y - worldToTile(player.x, player.y).y;
    return dx * dx + dy * dy <= 100;
}

/** 供测试/外部直接覆写可见性（默认走地图视野判定）。 */
export function setTrapVisible(trap, visible) {
    trap.visible = !!visible;
}

/** 测试用：构造一份最小祝福运行时快照（可直接挂 queries）。 */
export function testBlessingRuntime(queries = {}) {
    return {
        revision: 1,
        instances: [],
        stats: { shrines: 0, rerolls: 0, adRerolls: 0, extraEmber: 0, extraAd: 0 },
        snapshot: {
            revision: 1,
            queries, conditional: [], flags: {},
            procs: { onKill: [], onHurt: [], onTick: [], onCast: [] },
        },
    };
}

/** 供测试/外部直接强制进入预警态。 */
export function armTrap(trap, now) {
    trap.state = 'telegraph';
    trap.stateUntil = now + trap.telegraphMs;
    trap.hitSet = new Set();
}

/**
 * 本帧 active 窗口内需要结算的目标。
 * 踩发型只在 active 瞬间结算一次；周期火区按 DoT 节流。
 * 定向/灾害机关走各自判定（扇形/落点/投射物），这里只处理地面范围。
 * 返回 { players: [unit], monsters: [unit] }，去重由 hitSet 控制。
 */
export function activeTargets(trap, ctx, now) {
    const out = { players: [], monsters: [] };
    if (trap.state !== 'active' || trap.reward) return out;
    // 定向投射物由 world 层在 enterActive 时发一支弹道，不走范围结算。
    if (trap.projectile) return out;
    // 玩家不在场（不同房间且未贴身）：本帧不对玩家/怪物结算，避免未到房间的机关白打怪物。
    if (!trapInReach(trap, ctx.player, ctx.map, false)) return out;

    const hitPlayer = trap.hitSet.has('player');
    const inPlayer = trap.cone ? inCone(trap, ctx.player) : unitInRadius(trap, ctx.player);
    if (inPlayer) {
        if (trap.noDamage) {
            // 纯减速地面（冰面）：不进入伤害结算，仅由 world 层挂减速。
            out.players.push(ctx.player);
        } else if (trap.dot) {
            // DoT：每 500ms 一跳。
            if (now >= trap.dotTickUntil) {
                trap.dotTickUntil = now + 500;
                out.players.push(ctx.player);
            }
        } else if (!hitPlayer) {
            trap.hitSet.add('player');
            out.players.push(ctx.player);
        }
    }

    for (const m of ctx.monsters || []) {
        if (m.dead) continue;
        const inM = trap.cone ? inCone(trap, m) : unitInRadius(trap, m);
        if (!inM) continue;
        const key = m.id;
        if (trap.noDamage) {
            out.monsters.push(m);
        } else if (trap.dot) {
            if (now >= trap.dotTickUntil) out.monsters.push(m);
        } else if (!trap.hitSet.has(key)) {
            trap.hitSet.add(key);
            out.monsters.push(m);
        }
    }
    return out;
}

/** 单位是否落在机关朝向扇形内（含距离与夹角判定）。 */
export function inCone(trap, unit) {
    if (!unit || unit.dead) return false;
    const dx = unit.x - trap.x;
    const dy = unit.y - trap.y;
    const dist = Math.hypot(dx, dy);
    const range = trap.cone?.range || trap.radius;
    if (dist > range + (unit.radius || 12) * 0.6) return false;
    const len = Math.hypot(trap.dirX || 1, trap.dirY || 0) || 1;
    const nx = trap.dirX / len;
    const ny = trap.dirY / len;
    if (dist < 1) return true;
    const dot = (dx / dist) * nx + (dy / dist) * ny;
    const half = (trap.cone?.angle || Math.PI / 3) / 2;
    return dot >= Math.cos(half);
}

/** 落石落点偏移：在机关半径内取一个相对机关中心的落点（world 层据此放预警/砸地）。 */
export function rockLanding(trap, rng) {
    const a = rng ? rng.next() * Math.PI * 2 : 0;
    const r = trap.radius * (rng ? 0.35 + rng.next() * 0.4 : 0.5);
    return { x: trap.x + Math.cos(a) * r, y: trap.y + Math.sin(a) * r };
}

/** 机关对怪物的伤害减免：Boss / 精英额外减免且不吃硬控。 */
export function monsterTrapMult(m) {
    if (!m) return 1;
    if (m.isBoss) return 0.45;
    if (m.isChampion) return 0.6;
    if (m.isElite) return 0.7;
    return 1;
}

/** Boss / 精英不吃机关硬直（返回 true 表示免控）。 */
export function monsterImmuneToTrapControl(m) {
    return !!(m && (m.isBoss || m.isChampion || m.isElite));
}

export { TRAP_TEMPLATES, baseMonsterAttack };
