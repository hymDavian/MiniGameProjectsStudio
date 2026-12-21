// @ts-check
import { changePhase, emit } from '../shared/index.js';
import { stepCombat, waveIsClear } from '../combat/index.js';
import { stepHarvest } from '../harvest/index.js';
import { planAuto } from '../defense/index.js';
import { offerRelics } from '../rogue/index.js';
import { startPlannedWave, estimateStability, waveCount } from '../wave/index.js';
import { quoteSettlement } from '../cargo/index.js';
import { refreshRunStats, syncZoneStates } from './state.js';
import { enterChoice } from './lifecycle.js';

export { createRun } from './state.js';
export { syncZoneStates } from './state.js';
export { commandRun } from './commands.js';
export { tutorialStep } from './tutorial.js';
export { beginAutoWave, restoreDefense, beginExtractionDefense } from './lifecycle.js';
export { estimateStability } from '../wave/index.js';
export { quoteSettlement } from '../cargo/index.js';

function pendingRelic(run, catalog) {
    const pending = run.rogueEvents?.pendingRareRelic;
    if (!pending || !run.wave.completed || run.waveIndex < pending.waveIndex) return false;
    run.rogueEvents.queuedRelicOffer = { rarity: pending.rarity || 'rare', returnTo: 'resumeDefense' };
    const result = offerRelics(run, catalog);
    if (!result.ok) { run.ruleError = result.reason || result.error; return false; }
    delete run.rogueEvents.pendingRareRelic;
    changePhase(run, 'relicChoice'); return true;
}
function finishFailure(run) {
    run.reason = 'failure'; run.failed = true;
    run.result = quoteSettlement(run, run.profileSnapshot, 'failure');
    emit(run, 'RunEnded', { reason: 'failure', depth: run.depth });
}
function isFailed(run) {
    if (run.core.hp <= 0) return true;
    // R1分区后：仅在非分区旧模式且所有采集器毁坏时判定采集器全灭失败；法核归零始终失败。
    if (!run.zonesEnabled && run.collectors.every(site => site.hp <= 0)) return true;
    return false;
}
/** Advance at most `ticks` integer 60Hz steps. Decisions and all phase changes stop the batch.
 * @param {any} run @param {number} ticks @param {any} catalog
 * @returns {{ticks:number,phase:string,changed:boolean}} */
export function stepRun(run, ticks, catalog) {
    if (!Number.isSafeInteger(ticks) || ticks < 0) throw new Error('INVALID_TICK_COUNT');
    const initialPhase = run.phase;
    if (run.terminalLocked || !['defense', 'autoWave', 'extractDefense'].includes(run.phase)) return { ticks: 0, phase: run.phase, changed: false };
    let advanced = 0;
    for (; advanced < ticks;) {
        if (isFailed(run)) { finishFailure(run); break; }
        run.tick += 1; advanced += 1;
        if (run.phase === 'autoWave') planAuto(run, catalog);
        const combat = stepCombat(run, catalog);
        if (run.modifiersDirty) refreshRunStats(run, catalog);
        if (combat.failed || isFailed(run)) { finishFailure(run); break; } // Failure wins over harvesting/extraction in the same tick.
        if (run.phase === 'autoWave') {
            if (combat.clear) {
                changePhase(run, 'autoWaveDone');
                emit(run, 'AutoWaveCompleted', { token: run.activeAutoToken, waveId: run.wave.id });
                break;
            }
        } else if (run.phase === 'extractDefense') {
            // R0撤离防守：按规则tick推进12秒(720 ticks)，最后一帧先判失败再判成功。
            run.extractDefense.remainingTicks = Math.max(0, (run.extractDefense.remainingTicks || 0) - 1);
            if (run.extractDefense.remainingTicks <= 0) {
                quoteSettlement(run, run.profileSnapshot, 'extract');
                emit(run, 'ExtractionSucceeded', { depth: run.depth });
                break;
            }
        } else {
            if (pendingRelic(run, catalog)) break;
            const overcap = run.harvestPolicy === 'overcap' || run.autoPolicy.harvest === 'overcap';
            stepHarvest(run, catalog, overcap ? estimateStability(run, catalog).score : 0);
            // R1: 采集器耐久归零/封存后回写分区状态，毁坏区按已结束作业处理
            syncZoneStates(run);
            // R0: 普通收工只在所有当前作业已处理且本轮已承诺敌人/队列清空时才打开安全决策窗口。
            const allHandled = run.zonesEnabled
                ? (run.zones || []).some(z => z.active || z.sealed || z.destroyed) && !(run.zones || []).some(z => z.active) && run.collectors.every(site => !site.active || site.closed || site.hp <= 0)
                : run.collectors.every(site => site.closed || site.hp <= 0);
            if (allHandled && waveIsClear(run)) { enterChoice(run); break; }
            // Fixed interval: clearing rapidly buys harvest time. Residual queues are
            // preserved when another wave is scheduled, never erased to fake a clear.
            if (run.tick >= run.nextWaveTick && run.batchWaveIndex < waveCount(run, catalog)) startPlannedWave(run, catalog);
        }
        run.dirty += 1;
        if (run.phase !== initialPhase || run.terminalLocked) break;
    }
    return { ticks: advanced, phase: run.phase, changed: run.phase !== initialPhase };
}
