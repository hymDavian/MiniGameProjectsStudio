// @ts-check
import { reject, emit, distance2 } from '../shared/index.js';
import { buildTower, upgradeTower, sellTower, deployModule } from '../defense/index.js';
import { paymentCheck, pay } from '../defense/state.js';
import { closeCollector, attachCollector } from '../harvest/index.js';
import { buildWall, removeWall, buildTrap, removeTrap } from '../fortify/index.js';
import { acceptRelic, rerollRelics, resolveIncident } from '../rogue/index.js';
import { planWave } from '../wave/index.js';
import { useHeroSkill, manualRepair } from '../combat/index.js';
import { continueBatch, enterDefense, enterChoice, afterRelic, beginExtractionDefense } from './lifecycle.js';
import { syncZoneStates } from './state.js';

function start(run, catalog) {
    if (run.phase !== 'prepare') return reject('INVALID_PHASE');
    if (run.firstWindowOnlyExtract && !run.towers.some(tower => tower.hp > 0)) return reject('TUTORIAL_BUILD_REQUIRED');
    return enterDefense(run, catalog);
}
function close(run, command, catalog) {
    if (run.phase !== 'defense' || !run.heroPresent) return reject('INVALID_PHASE', '当前阶段无法结束本批');
    if (run.firstWindowOnlyExtract && !run.collectors.some(site => site.progress >= .33)) return reject('TUTORIAL_HARVEST_REQUIRED', '首次远行需至少采集到 33% 进度才能结束本批');
    const result = closeCollector(run, command.collectorId, catalog);
    if (result.ok) {
        if (run.zonesEnabled && command.collectorId) {
            const zone = (run.zones || []).find(z => z.collectorId === command.collectorId);
            if (zone) { zone.active = false; zone.sealed = true; }
        } else if (run.zonesEnabled && Array.isArray(run.zones)) {
            for (const zone of run.zones) {
                const col = (run.collectors || []).find(c => c.id === zone.collectorId);
                if (!col || col.closed || col.hp <= 0) {
                    zone.active = false;
                    zone.sealed = true;
                }
            }
        }
        syncZoneStates(run);
        const allHandled = run.zonesEnabled
            ? !(run.zones || []).some(z => z.active) && run.collectors.every(site => !site.active || site.closed || site.hp <= 0)
            : run.collectors.every(site => site.closed || site.hp <= 0);
        const clear = !run.enemies.some(e => e.hp > 0 && !e.dying) && !(run.wave?.queue?.length);
        // R0: 普通收工只在当前作业已处理且本轮已承诺敌人/待生成队列清空后才打开安全决策窗口
        if (allHandled && clear) enterChoice(run);
    }
    return result;
}
function skill(run, catalog) {
    if (run.phase !== 'defense' || !run.heroPresent) return reject('HERO_ABSENT', '当前不在防守阶段或英雄离场中，无法释放技能');
    if (run.hero?.resting) return reject('HERO_RESTING', '英雄正在法核处休整恢复中，暂时无法释放技能');
    if (run.skillCooldown > 0) return reject('SKILL_COOLDOWN', '英雄技能冷却中，请稍候');
    if (!run.enemies.some(enemy => enemy.hp > 0)) return reject('NO_TARGET', '场上暂时没有可攻击的敌人');
    useHeroSkill(run, catalog); return { ok: true };
}
function repair(run, catalog) {
    if (run.phase !== 'defense' || !run.heroPresent) return reject('HERO_ABSENT', '当前阶段无法执行手修');
    if (run.repairUsed) return reject('REPAIR_USED', '本批免费手修次数已用完');
    if (![run.core, ...run.collectors, ...run.towers].some(target => target.hp > 0 && (target.hp < target.maxHp || target.corrosion > 0))) return reject('NO_REPAIR_TARGET', '当前法核、采集器和防御塔均满血，无需修理');
    manualRepair(run, catalog); run.repairUsed = true; return { ok: true };
}
function predict(run, catalog) {
    if (!['prepare', 'defense', 'choice'].includes(run.phase)) return reject('INVALID_PHASE');
    if (run.predictUsed) return reject('PREDICTION_USED');
    run.prediction = planWave(run, catalog); run.predictUsed = true;
    return { ok: true, prediction: run.prediction };
}
function chooseRelic(run, command, catalog) {
    if (run.phase !== 'relicChoice') return reject('INVALID_PHASE');
    const result = acceptRelic(run, command.id, Boolean(command.smelt), catalog);
    if (!result.ok) return result;
    return afterRelic(run, catalog, result.next);
}
function chooseIncident(run, command, catalog) {
    if (run.phase !== 'incident') return reject('INVALID_PHASE');
    const result = resolveIncident(run, command.index, catalog);
    if (!result.ok) return result;
    if (result.next === 'relic') { run.phase = 'relicChoice'; return result; }
    return enterDefense(run, catalog);
}
function unlockPlatform(run, command) {
    if (!run.zonesEnabled) return reject('ZONES_NOT_ENABLED', '当前点位未启用分区台架');
    if (!['prepare', 'defense', 'choice'].includes(run.phase)) return reject('INVALID_PHASE');
    if (run.layoutFrozen || !run.heroPresent) return reject('LAYOUT_FROZEN');
    const zone = (run.zones || []).find(z => z.id === command.zoneId);
    if (!zone) return reject('ZONE_NOT_FOUND', '未找到目标区域');
    if (zone.platformUnlocked) return reject('ALREADY_UNLOCKED', '该区域建设台架已开放');
    const cost = zone.unlockCost || {};
    for (const key of ['metal', 'wood', 'crystal']) {
        if ((run.temporary[key] || 0) < (cost[key] || 0)) {
            return reject('INSUFFICIENT_MATERIALS', '局内补给不足，无法修复台架');
        }
    }
    for (const key of ['metal', 'wood', 'crystal']) {
        if (cost[key]) run.temporary[key] -= cost[key];
    }
    zone.platformUnlocked = true;
    for (const slot of run.slots || []) {
        if (slot.zoneId === zone.id) {
            slot.locked = false;
            slot.enabled = true;
        }
    }
    emit(run, 'PlatformUnlocked', { zoneId: zone.id });
    return { ok: true, zoneId: zone.id };
}
function placeCollector(run, command, catalog) {
    if (!run.zonesEnabled) return reject('ZONES_NOT_ENABLED', '当前点位未启用后排采集槽位');
    if (!['prepare', 'choice', 'defense'].includes(run.phase)) return reject('INVALID_PHASE', '当前阶段不能放置采集器');
    if (run.layoutFrozen || !run.heroPresent) return reject('LAYOUT_FROZEN');
    const slot = (run.collectorSlots || []).find(s => s.id === command?.slotId);
    if (!slot) return reject('SLOT_NOT_FOUND', '未找到目标采集槽位');
    if (slot.occupied) return reject('SLOT_OCCUPIED', '该槽位已有采集器');
    const cost = catalog.balance.collectorPlacement?.[slot.kind] || {};
    const check = paymentCheck(run, cost);
    if (!check.ok) return check;
    const attached = attachCollector(run, slot, catalog);
    if (!attached.ok) return attached;
    pay(run, cost);
    emit(run, 'CollectorPlaced', { slotId: slot.id, collectorId: slot.collectorId, kind: slot.kind });
    return { ok: true, collectorId: slot.collectorId };
}
function selectZone(run, command, catalog) {
    if (!run.zonesEnabled) return reject('ZONES_NOT_ENABLED', '当前点位未启用分区开采');
    if (!['prepare', 'defense', 'choice'].includes(run.phase)) return reject('INVALID_PHASE');
    const zone = (run.zones || []).find(z => z.id === command.zoneId);
    if (!zone) return reject('ZONE_NOT_FOUND', '未找到目标资源区');
    const collector = (run.collectors || []).find(c => c.id === zone.collectorId);
    if (!collector) return reject('COLLECTOR_NOT_PLACED', '该槽位采集器尚未放置');
    if (collector.hp <= 0) return reject('COLLECTOR_DESTROYED', '该区采集器已毁坏');
    if (collector.closed || zone.sealed) return reject('ALREADY_CLOSED', '该区本批作业已封存');
    if (zone.active) return reject('ALREADY_ACTIVE', '该区已在作业中');
    const activeCount = (run.zones || []).filter(z => z.active).length;
    const maxActive = run.maxActiveZones || 1;
    if (activeCount >= maxActive) {
        if (command.confirmSwitch !== true) {
            return reject('ZONE_LIMIT_REACHED', '同时仅可开采 1 个区域；切换将封存当前区域已有收益');
        }
        // 封存当前已激活区
        for (const z of run.zones || []) {
            if (!z.active) continue;
            const prev = (run.collectors || []).find(c => c.id === z.collectorId);
            if (prev && !prev.closed && prev.hp > 0 && (run.phase === 'defense' || prev.progress > 0)) {
                closeCollector(run, prev.id, catalog);
            } else if (prev) {
                prev.active = false;
            }
            z.active = false;
            if (prev?.closed) z.sealed = true;
        }
    }
    zone.active = true;
    collector.active = true;
    emit(run, 'ZoneActivated', { zoneId: zone.id, collectorId: collector.id });
    return { ok: true, zoneId: zone.id };
}
function stationHero(run, command) {
    if (!run.heroPresent || !run.hero) return reject('HERO_ABSENT', '英雄当前离场探索中，无法驻守');
    if (run.hero.resting) return reject('HERO_RESTING', '英雄力竭休整中，需等待在法核恢复后才可重新调度');
    if (!['prepare', 'defense', 'choice', 'extractDefense'].includes(run.phase)) return reject('INVALID_PHASE');
    if (Number.isFinite(command?.x) && Number.isFinite(command?.y)) {
        const tx = Math.max(120, Math.min(1800, Math.round(command.x)));
        const ty = Math.max(180, Math.min(900, Math.round(command.y)));
        // 开放战场：驻守点全场自由放置，不再要求落在旧建设区矩形内。
        const zone = Array.isArray(run.buildZones)
            ? run.buildZones.find(z => tx >= z.xMin && tx <= z.xMax && ty >= z.yMin && ty <= z.yMax)
            : null;
        const blocked = (run.collectors || []).some(c => c.hp > 0 && distance2(c, { x: tx, y: ty }) <= 76 ** 2)
            || (run.towers || []).some(t => t.hp > 0 && distance2(t, { x: tx, y: ty }) <= 72 ** 2)
            || (run.obstacles || []).some(o => distance2(o, { x: tx, y: ty }) <= (Number(o.radius) + 24) ** 2)
            || distance2(run.core, { x: tx, y: ty }) <= 110 ** 2;
        if (blocked) return reject('INVALID_STATION_POINT', '驻守点与设施重叠，请选择空位');
        run.hero.anchorId = null;
        run.hero.zoneId = zone ? zone.zoneId : 'free';
        run.hero.homeX = tx;
        run.hero.homeY = ty;
        run.hero.targetX = tx;
        run.hero.targetY = ty;
        run.hero.patrolX = null;
        run.hero.patrolY = null;
        run.hero.patrolPauseTicks = 0;
        if (run.phase === 'prepare' || run.phase === 'choice') {
            run.hero.x = tx;
            run.hero.y = ty;
            run.hero.moving = false;
            run.hero.targetX = null;
            run.hero.targetY = null;
        } else {
            run.hero.moving = true;
        }
        emit(run, 'HeroStationed', { x: tx, y: ty, zoneId: run.hero.zoneId, moving: run.hero.moving });
        return { ok: true, x: tx, y: ty, zoneId: run.hero.zoneId };
    }
    if (!run.zonesEnabled || !Array.isArray(run.heroAnchors) || !run.heroAnchors.length) {
        return reject('ANCHORS_NOT_AVAILABLE', '当前点位未开放驻守锚点');
    }
    const anchor = run.heroAnchors.find(a => a.id === command?.anchorId || a.zoneId === command?.zoneId);
    if (!anchor) return reject('ANCHOR_NOT_FOUND', '未找到合法驻守点');
    if (run.hero.anchorId === anchor.id && !run.hero.moving) return reject('ALREADY_STATIONED', '英雄已驻守在此区域');
    run.hero.anchorId = anchor.id;
    run.hero.zoneId = anchor.zoneId;
    run.hero.homeX = anchor.x;
    run.hero.homeY = anchor.y;
    run.hero.targetX = anchor.x;
    run.hero.targetY = anchor.y;
    // 备战/安全窗口内立即到位；战斗/撤离中真实移动过去
    if (run.phase === 'prepare' || run.phase === 'choice') {
        run.hero.x = anchor.x;
        run.hero.y = anchor.y;
        run.hero.moving = false;
        run.hero.targetX = null;
        run.hero.targetY = null;
    } else {
        run.hero.moving = true;
    }
    emit(run, 'HeroStationed', { anchorId: anchor.id, zoneId: anchor.zoneId, moving: run.hero.moving });
    return { ok: true, anchorId: anchor.id };
}
function activateMapMechanic(run) {
    const m = run.mapMechanic;
    if (!m) return reject('MECHANIC_NOT_AVAILABLE', '当前点位没有可激活的环境机关');
    if (!['prepare', 'defense', 'choice', 'extractDefense'].includes(run.phase)) return reject('INVALID_PHASE');
    if (!run.heroPresent) return reject('HERO_ABSENT');
    if ((m.activeTicks || 0) > 0) return reject('MECHANIC_ALREADY_ACTIVE', m.name + '正在生效中');
    if ((m.cooldownTicks || 0) > 0) return reject('MECHANIC_COOLDOWN', m.name + '仍在冷却中');
    const cost = m.cost || {};
    for (const key of ['metal', 'wood', 'crystal']) {
        if ((run.temporary[key] || 0) < (cost[key] || 0)) {
            return reject('INSUFFICIENT_MATERIALS', '局内补给不足，无法激活' + m.name);
        }
    }
    for (const key of ['metal', 'wood', 'crystal']) {
        if (cost[key]) run.temporary[key] -= cost[key];
    }
    m.activeTicks = m.durationTicks || 1800;
    m.cooldownTicks = m.maxCooldownTicks || 4800;
    emit(run, 'MapMechanicActivated', { kind: m.kind, name: m.name });
    return { ok: true, kind: m.kind };
}
const actions = {
    build: (run, command, catalog) => buildTower(run, command, catalog),
    upgrade: (run, command, catalog) => upgradeTower(run, command, catalog),
    sell: (run, command, catalog) => sellTower(run, command, catalog),
    deploy: (run, command, catalog) => deployModule(run, command, catalog),
    buildWall: (run, command, catalog) => buildWall(run, command, catalog),
    removeWall: (run, command, catalog) => removeWall(run, command, catalog),
    buildTrap: (run, command, catalog) => buildTrap(run, command, catalog),
    removeTrap: (run, command, catalog) => removeTrap(run, command, catalog),
    unlockPlatform: (run, command) => unlockPlatform(run, command),
    selectZone: (run, command, catalog) => selectZone(run, command, catalog),
    placeCollector: (run, command, catalog) => placeCollector(run, command, catalog),
    stationHero: (run, command) => stationHero(run, command),
    activateMapMechanic: (run) => activateMapMechanic(run),
    start: (run, command, catalog) => start(run, catalog),
    close,
    continue: (run, command, catalog) => continueBatch(run, catalog),
    relic: chooseRelic,
    reroll: (run, command, catalog) => run.phase === 'relicChoice' ? rerollRelics(run, catalog) : reject('INVALID_PHASE'),
    incident: chooseIncident,
    skill: (run, command, catalog) => skill(run, catalog),
    repair: (run, command, catalog) => repair(run, catalog),
    predict: (run, command, catalog) => predict(run, catalog),
    extract: (run, command, catalog) => {
        if (!['prepare', 'defense', 'choice', 'nodeChoice', 'autoWaveDone'].includes(run.phase)) return reject('INVALID_PHASE');
        if (run.firstWindowOnlyExtract && run.phase === 'defense' && !run.collectors.some(site => site.progress >= .33)) {
            return reject('TUTORIAL_HARVEST_REQUIRED');
        }
        // R0: 撤离必须经过撤离防守阶段；倒计时存活前不允许直接入账，任何显式标记都不能绕过。
        return beginExtractionDefense(run, catalog);
    }
};
/** Execute one validated command. Optional epoch rejects double-clicks, including build/sell.
 * Rejected commands do not deduct resources or advance random counters.
 * @param {any} run @param {{type:string,epoch?:number,[key:string]:any}} command @param {any} catalog */
export function commandRun(run, command, catalog) {
    if (!run || !command || !catalog) return reject('INVALID_COMMAND');
    if (run.terminalLocked) return reject('RUN_FINISHED');
    const epoch = command.epoch ?? command.phaseEpoch;
    if (epoch !== undefined && epoch !== run.phaseEpoch) return reject('STALE_PHASE');
    const action = actions[command.type]; if (!action) return reject('UNKNOWN_COMMAND');
    const previousEpoch = run.phaseEpoch;
    const result = action(run, command, catalog);
    if (!result.ok) return { ...result, error: result.error || result.reason || 'COMMAND_REJECTED' };
    if (run.phaseEpoch === previousEpoch) run.phaseEpoch += 1;
    if (['build', 'deploy'].includes(command.type)) run.tutorialBuilt = true;
    run.dirty += 1; emit(run, 'CommandAccepted', { type: command.type, epoch: run.phaseEpoch });
    return { ...result, ok: true };
}
