/**
 * World Enrichment W0 — stream cells, pins, and live budgets.
 * Terrain stays whole-map; camps/AI hydrate only near the party (+ pins).
 */

/** 世界单位 cell 边长；地图×2 后仍用绝对尺度，激活环约一屏多 */
export const CELL = 32;
export const ACTIVE_R = 1;
export const WARM_R = 2;
/** Run streaming maintenance every N ticks (still forced on chapter start). */
export const TICK_PERIOD = 5;

export const BUDGET = {
  // W3 聚落加密后略抬：硬顶仍约束瞬时战压
  enemySoft: 24,
  enemyHard: 32,
  interactiveSoft: 24,
  interactiveHard: 36,
  buildingSoft: 18,
  buildingHard: 28,
};

export function cellKey(x, z, cell = CELL) {
  return `${Math.floor(Number(x) / cell)},${Math.floor(Number(z) / cell)}`;
}

export function parseCellKey(key) {
  const [cx, cz] = String(key).split(',').map(Number);
  return { cx, cz };
}

export function chebyshevCell(a, b) {
  return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cz - b.cz));
}

export function cellsInRadius(cx, cz, r) {
  const out = [];
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      out.push(`${cx + dx},${cz + dz}`);
    }
  }
  return out;
}

export function budgetFor(state) {
  // pace-balance P2: revisit farm density needs higher soft/hard caps
  const mul = state?.instanceCleared ? 1.35 : 1;
  return {
    enemySoft: Math.round(BUDGET.enemySoft * mul),
    enemyHard: Math.round(BUDGET.enemyHard * mul),
    interactiveSoft: Math.round(BUDGET.interactiveSoft * mul),
    interactiveHard: Math.round(BUDGET.interactiveHard * mul),
    buildingSoft: Math.round(BUDGET.buildingSoft * mul),
    buildingHard: Math.round(BUDGET.buildingHard * mul),
  };
}

export function countLiveEnemies(state) {
  return (state.enemies || []).filter((e) => e && e.alive && !e.visualTest).length;
}

export function leaderXZ(state) {
  const heroes = Object.values(state.heroes || {}).filter((h) => h?.joined && h.alive);
  const sel = state.heroes?.[state.selected];
  const h = (sel?.joined && sel.alive ? sel : null) || heroes[0];
  if (h) return { x: h.x, z: h.z };
  const hint = state.mapBlueprint?.regions?.[0]?.spawnHint;
  return hint ? { x: hint.x, z: hint.z } : { x: 8, z: 18 };
}

/** Quest / contract / boss / 出生枢纽 — 必须常驻的 cell（勿钉全图机关） */
export function collectPinKeys(state, cell = CELL) {
  const keys = new Set();
  const add = (x, z) => {
    if (x == null || z == null || !Number.isFinite(x) || !Number.isFinite(z)) return;
    keys.add(cellKey(x, z, cell));
  };
  const m = state.quest?.marker;
  if (m) add(m.x, m.z);
  const sm = state.sideMarker;
  if (sm) add(sm.x, sm.z);
  const active = state.contracts?.active;
  if (active && active.status !== 'done') add(active.x, active.z);
  // 主线头目：靠 quest.marker pin，避免开章就把北径侧袋整片注水
  for (const e of state.enemies || []) {
    if (!e?.alive) continue;
    if (e.challengeBoss) add(e.x, e.z);
  }
  // 仅契约板常驻 pin；种族枢纽交令靠 sideMarker，勿 pin 以免分章铺满时激活环盖满主路
  for (const it of state.interactives || []) {
    if (!it) continue;
    if (it.type === 'contract_board') add(it.x, it.z);
  }
  if (state.instanceCleared) {
    const gate = (state.interactives || []).find((i) => i.type === 'challenge_gate');
    if (gate) add(gate.x, gate.z);
  } else {
    const ch = state.chapter;
    const unlock = ch === 1 ? 'boss1' : ch === 2 ? 'boss2' : ch === 3 ? 'boss3' : ch === 4 ? 'boss4' : null;
    if (unlock && state.flags?.[unlock]) {
      const gate = (state.interactives || []).find((i) => i.type === 'challenge_gate');
      if (gate) add(gate.x, gate.z);
    }
  }
  return keys;
}

export function gatherRingKeys(state, radius, pinKeys, cell = CELL) {
  const lead = leaderXZ(state);
  const { cx, cz } = parseCellKey(cellKey(lead.x, lead.z, cell));
  const keys = new Set(cellsInRadius(cx, cz, radius));
  for (const pk of pinKeys || []) {
    const p = parseCellKey(pk);
    for (const k of cellsInRadius(p.cx, p.cz, ACTIVE_R)) keys.add(k);
  }
  return keys;
}

export function inKeySet(keys, x, z, cell = CELL) {
  return !!keys?.has?.(cellKey(x, z, cell));
}

export function snapshotStream(state) {
  const s = state.stream || {};
  return {
    cellSize: s.cellSize || CELL,
    activeKeys: [...(s.activeKeys || [])],
    warmKeys: [...(s.warmKeys || [])],
    pinKeys: [...(s.pinKeys || [])],
    enemyLive: countLiveEnemies(state),
    budget: budgetFor(state),
  };
}
