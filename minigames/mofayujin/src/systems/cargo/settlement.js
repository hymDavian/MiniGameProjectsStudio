// @ts-check
import { packCargo } from './packing.js';
import { protectionFor, salvageFor } from './recovery.js';
import { MATERIAL_KEYS, compareId, copy, floorRate, freeze, materials, quantity } from './values.js';

/** @param {string} reason */
function normalizeReason(reason) {
  const normalized = String(reason).toLowerCase();
  if (normalized === 'extract' || normalized === 'success') return 'extract';
  if (normalized === 'failure' || normalized === 'fail' || normalized === 'defeat') return 'failure';
  if (normalized === 'abort' || normalized === 'quit' || normalized === 'abandon' || normalized === 'interrupt') return normalized;
  throw new Error('CARGO_INVALID_SETTLEMENT_REASON');
}

/** @param {any} run @param {any} profile */
function failureCargo(run, profile) {
  const cargo = run.cargo ?? {}, protection = protectionFor(run, profile);
  const original = materials(cargo.materials), kept = materials(), lost = materials();
  for (const key of MATERIAL_KEYS) {
    kept[key] = floorRate(original[key], protection.protection);
    lost[key] = original[key] - kept[key];
  }
  return {
    materials: kept, treasures: [], blueprints: [], shards: 0, tokens: [], returnedModules: [],
    lost: {
      materials: lost, treasures: cargo.treasures ?? [], blueprints: cargo.blueprints ?? [],
      shards: quantity(cargo.shards), tokens: cargo.tokens ?? [],
      modules: (run.modules ?? []).slice().sort((a, b) => compareId(a.id, b.id)),
    },
    protection: protection.protection, protectionBreakdown: protection.components,
    firstLoss: protection.firstLoss, insuranceUsed: protection.insurance,
    salvage: materials(), salvageRate: 0, salvageLedger: [],
  };
}

/** @param {any} run */
function successCargo(run) {
  const packed = packCargo(run), recovery = salvageFor(run);
  // An invalid departure (mandatory modules > capacity) must not silently erase owned modules.
  if (!packed.valid) throw new Error('CARGO_MODULES_EXCEED_CAPACITY');
  const returned = materials(packed.materials);
  for (const key of MATERIAL_KEYS) {
    returned[key] += recovery.salvage[key];
    if (!Number.isSafeInteger(returned[key])) throw new Error('CARGO_MATERIAL_OVERFLOW');
  }
  return {
    materials: returned, treasures: packed.treasures, blueprints: packed.blueprints,
    shards: packed.shards, tokens: packed.tokens, returnedModules: packed.modules,
    lost: {
      ...packed.leftovers,
      modules: (run.modules ?? []).filter(module => module.state !== 'carried')
        .slice().sort((a, b) => compareId(a.id, b.id)),
    },
    protection: 0, firstLoss: false, insuranceUsed: false,
    ...recovery,
    packedMaterials: packed.materials, pack: packed,
  };
}

/** Create the immutable settlement delta, never mutate profile or cargo.
 * Run writes are settlementQuote/result, reason, dirty, terminalLocked, phase and phaseEpoch.
 * quote.materials ALREADY includes salvage; salvage is a display/audit breakdown.
 * First successful invocation wins, including its reason. Every subsequent call
 * returns the exact same object without re-incrementing phaseEpoch.
 * Invalid input throws a stable CARGO_* error before applying the terminal lock.
 * @param {any} run
 * @param {any} profile Read-only fallback; the departure profileSnapshot wins.
 * @param {string} [reason='extract'] extract/success, failure/fail/defeat, abort/quit/abandon/interrupt
 */
export function quoteSettlement(run, profile, reason = 'extract') {
  if (run.terminalLocked) {
    if (!run.settlementQuote) throw new Error('CARGO_TERMINAL_QUOTE_MISSING');
    return run.settlementQuote;
  }
  const runId = run.runId ?? run.id;
  if (runId === undefined || runId === null || String(runId).length === 0) throw new Error('CARGO_RUN_ID_REQUIRED');
  const normalized = normalizeReason(reason);
  const result = normalized === 'extract' ? successCargo(run) : failureCargo(run, profile);
  const epoch = quantity(run.phaseEpoch) + 1;
  if (!Number.isSafeInteger(epoch)) throw new Error('CARGO_PHASE_EPOCH_OVERFLOW');
  const injury = run.injury ?? run.hero?.injury ?? run.expedition?.injury;
  const quote = freeze(copy({
    id: `settlement:${String(runId)}`, runId,
    reason: normalized, ...result,
    depth: quantity(run.depth, 1), seed: run.seed ?? run.startSnapshot?.seed ?? null,
    seen: run.seen ?? { affixes: [], relics: [] },
    affixes: (run.affixes ?? []).slice().sort((a, b) => compareId(a?.id ?? a, b?.id ?? b)),
    ...(injury ? { injury } : {}),
  }));
  run.settlementQuote = quote;
  run.result = quote;
  run.reason = normalized;
  run.dirty = quantity(run.dirty) + 1;
  run.terminalLocked = true;
  run.phase = 'settling';
  run.phaseEpoch = epoch;
  return quote;
}
