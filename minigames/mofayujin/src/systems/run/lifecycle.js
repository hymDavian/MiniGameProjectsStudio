// @ts-check
import { changePhase, emit, reject, clone } from '../shared/index.js';
import { resetHarvest, closeCollector } from '../harvest/index.js';
import { drawAffix, offerRelics, maybeIncident } from '../rogue/index.js';
import { startPlannedWave, hasAffix, estimateStability } from '../wave/index.js';
import { refreshRunStats } from './state.js';

export function enterDefense(run, catalog, resume = false) {
    refreshRunStats(run, catalog);
    if (!resume) {
        run.reverseThisBatch = hasAffix(run, 'tide') && run.rogueEvents?.affixDepth?.tide === run.depth;
        startPlannedWave(run, catalog);
    }
    changePhase(run, 'defense');
    emit(run, 'DefenseStarted', { depth: run.depth, waveIndex: run.waveIndex, resume });
    return { ok: true };
}
export function enterChoice(run) {
    changePhase(run, 'choice');
    run.tutorialHarvested = true;
    emit(run, 'ChoiceShown', { depth: run.depth, firstWindowOnlyExtract: run.firstWindowOnlyExtract });
}
/** Stage the full continuation on a copy, so a malformed pool cannot partially reset a batch. */
export function continueBatch(run, catalog) {
    if (run.phase !== 'choice') return reject('INVALID_PHASE');
    if (run.firstWindowOnlyExtract) return reject('TUTORIAL_EXTRACT_REQUIRED', '首次窗口必须撤离，不能跳过教学');
    const draft = clone(run);
    draft.depth += 1; draft.batchWaveIndex = 0; draft.repairUsed = false;
    draft.autoLastPlanTick = undefined;
    // Hidden event sites last this batch only; ordinary/relic sites keep damage.
    draft.collectors = draft.collectors.filter(site => !site.hidden);
    resetHarvest(draft, catalog);
    if (draft.zonesEnabled && Array.isArray(draft.zones)) {
        draft.zones.forEach((zone) => {
            const site = draft.collectors.find(c => c.id === zone.collectorId);
            const alive = Boolean(site && site.hp > 0);
            zone.sealed = false;
            zone.destroyed = false;
            zone.active = alive;
            if (site) site.active = alive;
        });
    }
    const affix = drawAffix(draft, catalog); if (!affix.ok) return { ...affix, error: affix.error || affix.reason };
    const offer = offerRelics(draft, catalog); if (!offer.ok) return { ...offer, error: offer.error || offer.reason };
    // Do not replace pooled combat entities: preserve their identity and residual damage.
    const preserve = { enemies: run.enemies, towers: run.towers, projectiles: run.projectiles, effects: run.effects };
    Object.assign(run, draft, preserve);
    refreshRunStats(run, catalog);
    changePhase(run, 'relicChoice');
    emit(run, 'Continued', { depth: run.depth, affix: affix.id });
    return { ok: true };
}
export function afterRelic(run, catalog, next) {
    refreshRunStats(run, catalog);
    if (next === 'resumeDefense') return enterDefense(run, catalog, true);
    if (next === 'defense') return enterDefense(run, catalog);
    const incident = maybeIncident(run, catalog);
    if (incident.ok && incident.next === 'incident') { changePhase(run, 'incident'); return { ok: true }; }
    if (!incident.ok && !incident.canSkip) return { ...incident, error: incident.reason };
    return enterDefense(run, catalog);
}
/** One expedition token starts exactly one additional wave, without resetting leftovers.
 * @param {any} run @param {string} token @param {number} budgetMultiplier @param {any} catalog */
export function beginAutoWave(run, token, budgetMultiplier = 1, catalog) {
    if (!catalog) return reject('CATALOG_REQUIRED');
    if (run.terminalLocked) return reject('RUN_FINISHED');
    if (typeof token !== 'string' || !token || token.length > 240) return reject('INVALID_TOKEN');
    if (run.autoTokens.includes(token)) return reject('TOKEN_ALREADY_USED');
    if (!['choice', 'map', 'room', 'nodeChoice', 'autoWaveDone'].includes(run.phase)) return reject('INVALID_PHASE');
    if (run.firstWindowOnlyExtract) return reject('TUTORIAL_EXTRACT_REQUIRED');
    if (!Number.isFinite(budgetMultiplier) || budgetMultiplier < 1 || budgetMultiplier > 10) return reject('INVALID_BUDGET_MULTIPLIER');
    if (run.heroPresent && estimateStability(run, catalog).score < 1.3) return reject('UNSTABLE_DEFENSE');
    startPlannedWave(run, catalog, budgetMultiplier);
    run.autoTokens.push(token); run.activeAutoToken = token;
    run.heroPresent = false; run.layoutFrozen = true; run.autoLastPlanTick = undefined;
    changePhase(run, 'autoWave');
    emit(run, 'AutoWaveStarted', { token, waveId: run.wave.id });
    return { ok: true };
}
export function beginExtractionDefense(run, catalog) {
    if (run.terminalLocked) return reject('RUN_FINISHED');
    if (run.phase === 'extractDefense') return reject('ALREADY_EXTRACTING');
    if (!['prepare', 'defense', 'choice', 'nodeChoice', 'autoWaveDone'].includes(run.phase)) return reject('INVALID_PHASE');
    // 封存当前所有未封存的激活采集器（0进度则0收益），冻结新增开采，取消未来未承诺的普通波计划
    if (run.phase === 'defense') {
        for (const site of run.collectors || []) {
            if (!site.closed && site.hp > 0 && (!run.zonesEnabled || site.active)) {
                closeCollector(run, site.id, catalog);
            }
        }
    }
    const durationTicks = Math.max(60, Math.round((catalog?.balance?.extractDefenseSeconds ?? 12) * 60));
    // 英雄离场探索后直接撤离：先把英雄收回法核锚点，再进入撤离防守，不能带着探索快照站位应战。
    if (run.hero && (!run.heroPresent || run.hero.away === true || run.hero.state === 'exploring')) {
        if (Array.isArray(run.heroAnchors) && run.heroAnchors.length) {
            const anchor = run.heroAnchors.find(a => a.id === run.hero.anchorId) || run.heroAnchors[0];
            run.hero.anchorId = anchor.id;
            run.hero.zoneId = anchor.zoneId;
            run.hero.x = anchor.x;
            run.hero.y = anchor.y;
            run.hero.moving = false;
            run.hero.targetX = null;
            run.hero.targetY = null;
        }
        run.hero.away = false;
        run.hero.state = undefined;
    }
    run.activeAutoToken = null;
    const currentEnemies = (run.enemies || []).filter(e => e.hp > 0 && !e.dying).length;
    const currentQueued = (run.wave?.queue || []).length;
    const alreadyThreatened = currentEnemies + currentQueued >= 4;
    // R0: 有限追击（若既有威胁已高则不额外叠满，追击预算起点为当前标准波的25%，在前半段完成生成）
    if (!alreadyThreatened && run.phase !== 'prepare') {
        const pursuit = startPlannedWave(run, catalog, 0.25, { maxSpawnTicks: Math.floor(durationTicks / 2), preserveQueue: true });
        if (pursuit) run.extractDefensePursuit = true;
    }
    run.extractDefense = {
        startedTick: run.tick,
        durationTicks,
        remainingTicks: durationTicks,
        pursuitSpawned: !alreadyThreatened && run.phase !== 'prepare'
    };
    run.heroPresent = true;
    run.layoutFrozen = false;
    changePhase(run, 'extractDefense');
    emit(run, 'ExtractionDefenseStarted', { depth: run.depth, durationTicks });
    return { ok: true };
}
export function restoreDefense(run) {
    if (run.terminalLocked) return reject('RUN_FINISHED');
    if (!['autoWaveDone', 'nodeChoice', 'choice'].includes(run.phase)) return reject('AUTO_WAVE_NOT_FINISHED');
    run.heroPresent = true; run.layoutFrozen = false;
    run.activeAutoToken = null;
    if (run.zonesEnabled && run.hero && Array.isArray(run.heroAnchors) && run.heroAnchors.length) {
        const anchor = run.heroAnchors.find(a => a.id === run.hero.anchorId) || run.heroAnchors[0];
        run.hero.anchorId = anchor.id;
        run.hero.zoneId = anchor.zoneId;
        run.hero.x = anchor.x;
        run.hero.y = anchor.y;
        run.hero.moving = false;
        run.hero.targetX = null;
        run.hero.targetY = null;
    }
    changePhase(run, 'choice'); run.dirty += 1;
    return { ok: true };
}
