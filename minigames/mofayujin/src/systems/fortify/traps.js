// @ts-check
/** 陷阱纯逻辑：建造/拆除命令 + 触发结算。三类陷阱（伤害/减速/定身），有限耐久按怪物种类扣减，对空标记。 */
import { emit, reject } from '../shared/index.js';
import { damageEnemy, visual } from '../combat/entities.js';
import { commandPermission, temporaryCost, paymentCheck, pay, wallet, TEMP_RESOURCES } from '../defense/state.js';
import { GRID, cellToWorld, worldToCell, placementCheck, nudgePlan, nudgeEnemiesFromCell } from './grid.js';
import { fortifyConfig } from './flow.js';

export const TRAP_KINDS = Object.freeze(['damage', 'slow', 'root']);

function trapConfig(catalog, kind) {
    return catalog?.balance?.fortify?.traps || {};
}
function trapDef(catalog, kind) {
    return trapConfig(catalog)[kind] || {};
}
function trapLimit(catalog) {
    const value = Number(trapConfig(catalog).limit);
    return Number.isFinite(value) && value >= 0 ? value : 10;
}

function resolveCell(payload, cfg = GRID) {
    if (Number.isInteger(payload?.gx) && Number.isInteger(payload?.gy)) return { ok: true, gx: payload.gx, gy: payload.gy };
    if (Number.isFinite(payload?.x) && Number.isFinite(payload?.y)) {
        const c = worldToCell(payload.x, payload.y, cfg);
        if (c) return { ok: true, gx: c.gx, gy: c.gy };
    }
    return reject('INVALID_CELL', '陷阱落点坐标不合法');
}

/** @param {any} run @param {any} payload @param {any} catalog */
export function buildTrap(run, payload, catalog) {
    const permission = commandPermission(run);
    if (!permission.ok) return permission;
    const kind = payload?.kind;
    if (!TRAP_KINDS.includes(kind)) return reject('INVALID_TRAP_KIND', '陷阱类型不合法');
    const cell = resolveCell(payload);
    if (!cell.ok) return cell;
    const placement = placementCheck(run, cell.gx, cell.gy);
    if (!placement.ok) return placement;
    if (!Array.isArray(run.traps)) run.traps = [];
    if (run.traps.length >= trapLimit(catalog)) return reject('TRAP_LIMIT_REACHED', '本趟陷阱数量已达上限');
    const def = trapDef(catalog, kind);
    const cost = temporaryCost(def.cost);
    if (cost === null || !Object.values(cost).some(v => v > 0)) return reject('INVALID_TRAP_COST', '陷阱造价配置不合法');
    const payment = paymentCheck(run, cost);
    if (!payment.ok) return payment;
    const plan = nudgePlan(run, cell.gx, cell.gy);
    if (!plan.ok) return { ok: false, error: plan.error, message: plan.message };
    const maxHp = Number(def.hp) > 0 ? Number(def.hp) : 40;
    const center = cellToWorld(cell.gx, cell.gy);
    const seq = (Number(run.fortifySeq) || 0) + 1;
    run.fortifySeq = seq;
    const trap = {
        id: `trap:${kind}:${cell.gx}:${cell.gy}:${seq}`, kind,
        gx: cell.gx, gy: cell.gy, x: center.x, y: center.y,
        hp: maxHp, maxHp,
        cooldownUntil: 0, spent: false,
        antiAir: Boolean(def.antiAir), cost: { ...cost }
    };
    pay(run, cost);
    nudgeEnemiesFromCell(run, cell.gx, cell.gy);
    run.traps.push(trap);
    emit(run, 'TrapBuilt', { trapId: trap.id, kind, gx: cell.gx, gy: cell.gy });
    return { ok: true, trapId: trap.id };
}

/** 仅备战期可拆除，按剩余耐久比例返还造价。 */
export function removeTrap(run, payload, catalog) {
    const permission = commandPermission(run);
    if (!permission.ok) return permission;
    if (run.phase !== 'prepare') return reject('INVALID_PHASE', '仅备战期可拆除陷阱');
    const traps = Array.isArray(run.traps) ? run.traps : [];
    const trap = traps.find(t => t.id === payload?.trapId);
    if (!trap) return reject('TRAP_NOT_FOUND', '未找到目标陷阱');
    const ratio = Math.max(0, Math.min(1, (trap.hp || 0) / Math.max(1, trap.maxHp || 1)));
    const money = wallet(run);
    if (!money) return reject('INVALID_WALLET', '缺少局内临时材料');
    for (const key of TEMP_RESOURCES) {
        const amount = Math.floor((trap.cost?.[key] ?? 0) * ratio);
        if (!Number.isSafeInteger((money[key] ?? 0) + amount)) return reject('INVALID_WALLET', '拆陷阱返还超出材料范围');
    }
    for (const key of TEMP_RESOURCES) {
        const amount = Math.floor((trap.cost?.[key] ?? 0) * ratio);
        if (amount) money[key] = (money[key] ?? 0) + amount;
    }
    traps.splice(traps.indexOf(trap), 1);
    emit(run, 'TrapRemoved', { trapId: trap.id });
    return { ok: true, trapId: trap.id };
}

/** 怪物种类 → 耐久消耗档位（精英/Boss 消耗更高）。 */
function durabilityTier(enemy) {
    if (enemy?.boss) return 'boss';
    if (enemy?.elite) return 'elite';
    return 'normal';
}
function durabilityCost(def, enemy) {
    const table = def.durabilityCost || {};
    const value = Number(table[durabilityTier(enemy)]);
    return Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * 每个 tick 在敌人移动前结算陷阱触发。
 * 命中条件：敌人存活、非飞行或对空陷阱、进入半径、陷阱已就绪(冷却结束且未耗尽)。
 * 触发后按怪物种类扣耐久；伤害走无视护甲魔法伤害，减速/定身复用/新增字段。
 * @param {any} run @param {any} catalog @param {any} context
 */
export function stepTraps(run, catalog, context) {
    const traps = Array.isArray(run.traps) ? run.traps : [];
    if (!traps.length || !Array.isArray(run.enemies)) return;
    const cooldown = Number(trapConfig(catalog).cooldownTicks) > 0 ? Number(trapConfig(catalog).cooldownTicks) : 18;
    for (const trap of traps) {
        if (trap.spent || trap.hp <= 0) continue;
        if (run.tick < (trap.cooldownUntil || 0)) continue;
        const def = trapDef(catalog, trap.kind);
        const radius = Number(def.radius) > 0 ? Number(def.radius) : 60;
        let trigger = null;
        for (const enemy of run.enemies) {
            if (enemy.hp <= 0 || enemy.dying) continue;
            if (enemy.flying && !trap.antiAir) continue;
            const dx = enemy.x - trap.x, dy = enemy.y - trap.y;
            if (dx * dx + dy * dy <= radius * radius) { trigger = enemy; break; }
        }
        if (!trigger) continue;
        applyTrapEffect(run, catalog, context, trap, def, trigger, radius);
        trap.hp = Math.max(0, trap.hp - durabilityCost(def, trigger));
        trap.cooldownUntil = run.tick + cooldown;
        trap.hitTick = run.tick;
        emit(run, 'TrapTriggered', { trapId: trap.id, kind: trap.kind, enemyId: trigger.id });
        if (trap.hp <= 0) { trap.spent = true; emit(run, 'TrapSpent', { trapId: trap.id }); }
    }
    // 清理已耗尽陷阱，避免渲染/触发反复扫描
    for (let i = traps.length - 1; i >= 0; i -= 1) if (traps[i].spent) traps.splice(i, 1);
}

function applyTrapEffect(run, catalog, context, trap, def, trigger, radius) {
    if (trap.kind === 'damage') {
        const raw = Number(def.damage) > 0 ? Number(def.damage) : 120;
        for (const enemy of run.enemies) {
            if (enemy.hp <= 0 || enemy.dying) continue;
            if (enemy.flying && !trap.antiAir) continue;
            const dx = enemy.x - trap.x, dy = enemy.y - trap.y;
            if (dx * dx + dy * dy <= radius * radius) {
                damageEnemy(run, context, enemy, raw, 'magic', 1, trap.id); // 无视护甲
            }
        }
        if (visual) visual(run, context, 'trapDamage', trap, radius);
    } else if (trap.kind === 'slow') {
        const slow = Number(def.slow) > 0 ? Math.min(.9, Number(def.slow)) : .5;
        const dur = Number(def.durationTicks) > 0 ? Number(def.durationTicks) : 180;
        const scaled = trigger.elite ? dur / 2 : dur;
        for (const enemy of run.enemies) {
            if (enemy.hp <= 0 || enemy.dying) continue;
            if (enemy.flying && !trap.antiAir) continue;
            const dx = enemy.x - trap.x, dy = enemy.y - trap.y;
            if (dx * dx + dy * dy <= radius * radius) {
                enemy.slow = Math.max(enemy.slow || 0, slow);
                enemy.slowUntil = Math.max(enemy.slowUntil || 0, run.tick + scaled);
            }
        }
        if (visual) visual(run, context, 'trapSlow', trap, radius);
    } else if (trap.kind === 'root') {
        const dur = Number(def.durationTicks) > 0 ? Number(def.durationTicks) : 90;
        const eliteDur = Number(def.eliteDurationTicks) > 0 ? Number(def.eliteDurationTicks) : 45;
        const scaled = trigger.elite ? eliteDur : dur;
        for (const enemy of run.enemies) {
            if (enemy.hp <= 0 || enemy.dying) continue;
            if (enemy.flying && !trap.antiAir) continue;
            const dx = enemy.x - trap.x, dy = enemy.y - trap.y;
            if (dx * dx + dy * dy <= radius * radius) {
                enemy.rootUntil = Math.max(enemy.rootUntil || 0, run.tick + scaled);
            }
        }
        if (visual) visual(run, context, 'trapRoot', trap, radius);
    }
}
