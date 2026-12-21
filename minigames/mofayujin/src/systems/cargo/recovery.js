// @ts-check
import { MATERIAL_KEYS, compareId, copy, floorRate, materials, quantity, rate } from './values.js';

/** firstLoss=true means the protection was already consumed, not an active buff.
 * Snapshot takes precedence over the supplied current profile.
 * @param {any} run @param {any} profile
 */
export function protectionFor(run, profile) {
  const snapshot = run.profileSnapshot ?? profile ?? {};
  const progress = snapshot.progress ?? {};
  const firstLoss = !(progress.firstLoss === true || progress.firstLossUsed === true
    || progress.firstLossConsumed === true || progress.hasFailed === true
    || quantity(progress.failures) > 0 || quantity(progress.losses) > 0);
  const insurance = Boolean(run.insuranceCard || snapshot.insurance || snapshot.insuranceCard);
  const components = {
    firstLoss: firstLoss ? 0.20 : 0,
    // Home exposes the complete 20%→35% protection tier. The baseline 20%
    // is the first-loss entitlement above, not a second additive grant.
    technology: Math.max(0, rate(run.stats?.protection) - 0.20),
    relic: rate(run.modifiers?.protection),
    insurance: insurance ? 0.10 : 0,
  };
  const protection = Math.min(0.35, Math.round(Object.values(components).reduce((sum, part) => sum + part, 0) * 10000) / 10000);
  return { protection, firstLoss, insurance, components };
}

/** Returns already-refunded amounts plus at most floor(unrefunded cost * rate).
 * costLedger is authoritative: do NOT also sum modules or current defense cost.
 * A deployed row remains eligible after dismantling; refunded is cumulative.
 * Duplicate ledger IDs are an error, rather than an opportunity for double pay.
 * @param {any} run
 */
export function salvageFor(run) {
  const salvageRate = Math.min(1, Math.round((rate(run.stats?.salvage) + rate(run.modifiers?.salvage)) * 10000) / 10000);
  const salvage = materials();
  const ids = new Set();
  const ledger = /** @type {any[]} */ ([]);
  const rows = (run.costLedger ?? []).slice().sort((a, b) => compareId(a.id, b.id));
  for (const row of rows) {
    const id = String(row.id ?? '');
    if (!id || ids.has(id)) throw new Error('CARGO_INVALID_COST_LEDGER_ID');
    ids.add(id);
    if (row.deployed !== true) continue;
    const cost = materials(row.cost), refunded = materials(row.refunded), recovery = materials();
    for (const key of MATERIAL_KEYS) {
      recovery[key] = floorRate(Math.max(0, cost[key] - refunded[key]), salvageRate);
      salvage[key] += recovery[key];
      if (!Number.isSafeInteger(salvage[key])) throw new Error('CARGO_MATERIAL_OVERFLOW');
    }
    ledger.push({ id, cost, refunded, salvage: recovery });
  }
  return { salvage, salvageRate, salvageLedger: copy(ledger) };
}
