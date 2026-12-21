// @ts-check
/** Pure domain helpers. No clocks, random sources, storage or runtime imports. */
/** @typedef {Record<string, any>} RecordData */
export const TEMP_RESOURCES = Object.freeze(['metal', 'wood', 'crystal']);
export const TOWER_KINDS = Object.freeze(['arrow', 'frost', 'cannon', 'repair', 'amp', 'sorcery']);

/** @param {string} error @param {string} message */
export function reject(error, message) { return { ok: false, error, message }; }
/** @param {any} value */
export function isRecord(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
/** @param {any} value */
export function validId(value) {
  return (typeof value === 'string' && value.length > 0) || (typeof value === 'number' && Number.isSafeInteger(value));
}
/** @param {RecordData} run */
export function towers(run) { return Array.isArray(run?.towers) ? run.towers : []; }
/** @param {RecordData} run */
export function slots(run) {
  const value = run?.slots ?? run?.towerSlots ?? run?.map?.towerSlots ?? run?.map?.slots;
  return Array.isArray(value) ? value : [];
}
/** @param {RecordData} run */
export function modules(run) { return Array.isArray(run?.modules) ? run.modules : []; }
/** @param {RecordData} run */
export function ledger(run) { return Array.isArray(run?.costLedger) ? run.costLedger : []; }
/** Canonical wallet: temporary; aliases are mutated in place, never copied.
 * @param {RecordData} run @returns {RecordData | undefined} */
export function wallet(run) {
  const value = run?.temporary ?? run?.materials ?? run?.tempMaterials ?? run?.temp;
  return isRecord(value) ? value : undefined;
}
/** @param {RecordData} run */
export function heroAbsent(run) {
  return run.heroPresent === false || run.heroAway === true || run.hero?.present === false
    || run.hero?.away === true || run.hero?.state === 'exploring';
}
/** @param {RecordData} run */
export function autoPhase(run) { return run?.phase === 'autoWave' || run?.phase === 'auto'; }
/** Defense owns permission checks, not phaseEpoch, pause handling or phase transitions.
 * @param {RecordData} run @param {boolean} [automatic] */
export function commandPermission(run, automatic = false) {
  if (!isRecord(run)) return reject('INVALID_RUN', '缺少本趟状态');
  if (run.terminalLocked || run.finished) return reject('RUN_FINISHED', '本趟已结束');
  for (const key of ['towers', 'modules', 'costLedger']) {
    if (run[key] != null && (!Array.isArray(run[key]) || run[key].some(item => !isRecord(item))))
      return reject('INVALID_RUN', '防线集合不合法');
  }
  if (automatic) {
    if (!autoPhase(run) || !heroAbsent(run)) return reject('AUTO_NOT_ACTIVE', '仅英雄离场后的自动防线可自动升级');
    return { ok: true };
  }
  if (run.layoutFrozen || heroAbsent(run) || autoPhase(run)) return reject('LAYOUT_FROZEN', '英雄离场期间禁止手控防线');
  if (!['prepare', 'defense', 'choice', 'extractDefense'].includes(run.phase)) return reject('INVALID_PHASE', '当前阶段不能操作防线');
  return { ok: true };
}
/** Independent permissions override the legacy sequential research level when
 * present. Missing flags fail closed; the numeric contract stays compatible.
 * @param {RecordData} run @param {string} key @param {number} threshold */
export function autoAllowed(run, key, threshold) {
  const permissions = run?.stats?.autoPermissions;
  if (permissions != null) return isRecord(permissions) && permissions[key] === true;
  const level = run?.stats?.autoLevel ?? 0;
  return Number.isInteger(level) && level >= threshold && level <= 4;
}
/** Only temporary materials are valid construction costs. Unknown/rare keys reject.
 * @param {any} input @returns {RecordData | null} */
export function temporaryCost(input) {
  if (!isRecord(input)) return null;
  const result = {};
  for (const key of Object.keys(input)) {
    if (!TEMP_RESOURCES.includes(key) || !Number.isSafeInteger(input[key]) || input[key] < 0) return null;
    if (input[key]) result[key] = input[key];
  }
  return result;
}
/** @param {any} input */
export function positiveCost(input) {
  const cost = temporaryCost(input);
  return cost !== null && Object.values(cost).some(amount => amount > 0);
}
/** @param {RecordData} run @param {RecordData} cost */
export function paymentCheck(run, cost) {
  const money = wallet(run);
  if (!money) return reject('INVALID_WALLET', '缺少局内临时材料');
  for (const key of TEMP_RESOURCES) {
    const balance = money[key] ?? 0;
    if (!Number.isSafeInteger(balance) || balance < 0) return reject('INVALID_WALLET', '局内材料余额不合法');
    if (balance < (cost[key] ?? 0)) return reject('INSUFFICIENT_MATERIALS', '局内材料不足');
  }
  return { ok: true };
}
/** Call only after validation; no mutation occurs on rejected commands.
 * @param {RecordData} run @param {RecordData} cost */
export function pay(run, cost) {
  const money = wallet(run);
  for (const key of TEMP_RESOURCES) if (cost[key]) money[key] = (money[key] ?? 0) - cost[key];
}
export function validateBuildPoint(run, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, error: 'INVALID_COORDS', message: '落点坐标不合法' };
  const snapX = Math.round(x / 20) * 20;
  const snapY = Math.round(y / 20) * 20;
  // 开放战场：全场自由落点，只保留画布内边界，不再按旧三条建设区矩形拦截。
  if (snapX < 40 || snapX > 1880 || snapY < 60 || snapY > 1020) {
    return { ok: false, error: 'OUT_OF_BUILD_ZONE', message: '该位置不在可建造范围内' };
  }
  // 开放战场：静态岩体不可压占（保留 24px 摆放余量）。
  for (const obs of run.obstacles || []) {
    if (Math.hypot(snapX - obs.x, snapY - obs.y) < (obs.radius || 64) + 24) {
      return { ok: false, error: 'BLOCKED_BY_OBSTACLE', message: '不能压占静态岩体' };
    }
  }
  if (run.core && Math.hypot(snapX - run.core.x, snapY - run.core.y) < 110) {
    return { ok: false, error: 'BLOCKED_BY_CORE', message: '不能压占法核区域' };
  }
  for (const c of run.collectors || []) {
    if (Math.hypot(snapX - c.x, snapY - c.y) < 76) {
      return { ok: false, error: 'BLOCKED_BY_COLLECTOR', message: '不能压占采集器' };
    }
  }
  for (const t of towers(run)) {
    if (Math.hypot(snapX - t.x, snapY - t.y) < 72) {
      return { ok: false, error: 'SLOT_OCCUPIED', message: '与已有防御塔位置重叠' };
    }
  }
  return { ok: true, x: snapX, y: snapY };
}
/** @param {RecordData} run @param {any} slotId @param {number} [x] @param {number} [y] */
export function emptySlot(run, slotId, x, y) {
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const checked = validateBuildPoint(run, x, y);
    if (!checked.ok) return { ...reject(checked.error, checked.message), slot: undefined };
    const matched = slots(run).find(item => item && Math.hypot(item.x - checked.x, item.y - checked.y) <= 45);
    if (matched) {
      if (towers(run).some(tower => tower.slotId === matched.id))
        return { ...reject('SLOT_OCCUPIED', '塔位已有防线'), slot: undefined };
      return { ok: true, slot: matched };
    }
    const zoneId = run.zonesEnabled ? (run.buildZones || []).find(z => checked.x >= z.xMin && checked.x <= z.xMax)?.zoneId : null;
    const dynamicId = validId(slotId) ? slotId : `zone:${checked.x}:${checked.y}`;
    if (towers(run).some(tower => tower.slotId === dynamicId))
      return { ...reject('SLOT_OCCUPIED', '该位置已有防线'), slot: undefined };
    const virtualSlot = { id: dynamicId, x: checked.x, y: checked.y, zoneId, dynamic: true };
    return { ok: true, slot: virtualSlot };
  }
  if (!validId(slotId)) return { ...reject('INVALID_SLOT', '塔位标识不合法'), slot: undefined };
  const slot = slots(run).find(item => item?.id === slotId);
  if (!slot) return { ...reject('INVALID_SLOT', '塔位不存在'), slot: undefined };
  if (towers(run).some(tower => tower.slotId === slotId) || slot.towerId != null || slot.tower != null)
    return { ...reject('SLOT_OCCUPIED', '塔位已有防线'), slot: undefined };
  if (!Number.isFinite(slot.x) || !Number.isFinite(slot.y))
    return { ...reject('INVALID_SLOT', '塔位缺少有效坐标'), slot: undefined };
  return { ok: true, slot };
}
/** Sequence is committed only on success, never reuses a historical ledger ID.
 * @param {RecordData} run @param {any} slotId */
export function nextTowerId(run, slotId) {
  let seq = Number.isSafeInteger(run.defenseSeq) && run.defenseSeq >= 0 ? run.defenseSeq : 0;
  let id;
  do {
    if (seq >= Number.MAX_SAFE_INTEGER) return null;
    seq += 1; id = `tower:${String(slotId)}:${seq}`;
  } while (towers(run).some(item => item.id === id) || ledger(run).some(item => item.id === id || item.towerId === id));
  return { id, seq };
}
/** A module's permanent cost has a separate row; temporary upgrades merge by tower ID.
 * @param {RecordData} run @param {string} towerId @param {RecordData} cost */
export function recordTemporaryCost(run, towerId, cost) {
  if (!run.costLedger) run.costLedger = [];
  const existing = run.costLedger.find(row => row.id === towerId && row.costType !== 'module');
  if (existing) {
    for (const key of TEMP_RESOURCES) if (cost[key]) existing.cost[key] = (existing.cost[key] ?? 0) + cost[key];
  } else run.costLedger.push({ id: towerId, towerId, cost: { ...cost }, refunded: {}, deployed: true, costType: 'temporary' });
}
/** @param {RecordData} run @param {RecordData} tower @param {RecordData} [additionalCost] */
export function recordCheck(run, tower, additionalCost = {}) {
  if (!validId(tower.id)) return reject('INVALID_TOWER', '塔位标识不合法');
  if (run.costLedger != null && !Array.isArray(run.costLedger)) return reject('INVALID_LEDGER', '造价账册不合法');
  const rows = ledger(run).filter(item => item?.id === tower.id || item?.towerId === tower.id);
  const temporary = rows.filter(item => item.costType !== 'module');
  if (temporary.length > 1 || temporary.some(item => item.id !== tower.id))
    return reject('INVALID_LEDGER', '临材造价账册重复或标识不一致');
  for (const row of rows) {
    if (!temporaryCost(row.cost) || (row.refunded != null && !temporaryCost(row.refunded)))
      return reject('INVALID_LEDGER', '造价或已返金额不合法');
    for (const key of TEMP_RESOURCES) {
      if ((row.refunded?.[key] ?? 0) > (row.cost[key] ?? 0)) return reject('INVALID_LEDGER', '已返金额超过造价');
      if (row.costType !== 'module' && !Number.isSafeInteger((row.cost[key] ?? 0) + (additionalCost[key] ?? 0)))
        return reject('INVALID_LEDGER', '累计造价超出安全整数范围');
    }
  }
  return { ok: true };
}
