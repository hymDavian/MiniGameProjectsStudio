/**
 * 契约支线：模板池 + 反重复切片（E5）。
 * 目标侧重改决策：清剿 / 猎精英 / 毁图腾。
 */

export const TEMPLATES = {
  field_purge: {
    id: 'field_purge',
    title: '契约·清扫',
    chapters: [1, 2, 3, 4],
    objectives: ['kill_count'],
    complications: ['none', 'timer', 'reinforcement'],
    turnIn: 'auto',
    cooldownSec: 90,
    reward: { score: 28, gold: 18, lootChance: 0.35 },
  },
  elite_contract: {
    id: 'elite_contract',
    title: '契约·猎魔',
    chapters: [1, 2, 3, 4],
    objectives: ['kill_elite'],
    complications: ['none', 'timer'],
    turnIn: 'board',
    cooldownSec: 110,
    reward: { score: 42, gold: 26, lootChance: 0.55 },
  },
  totem_break: {
    id: 'totem_break',
    title: '契约·破印',
    chapters: [1, 2, 3, 4],
    objectives: ['destroy_totem'],
    complications: ['none', 'reinforcement', 'fog'],
    turnIn: 'auto',
    cooldownSec: 100,
    reward: { score: 36, gold: 22, lootChance: 0.45 },
  },
  fog_lantern: {
    id: 'fog_lantern',
    title: '契约·雾灯',
    chapters: [2],
    objectives: ['kill_count'],
    complications: ['fog', 'timer'],
    turnIn: 'auto',
    cooldownSec: 100,
    reward: { score: 34, gold: 20, lootChance: 0.4 },
  },
  flood_rats: {
    id: 'flood_rats',
    title: '契约·鼠潮',
    chapters: [3],
    objectives: ['kill_count'],
    complications: ['reinforcement', 'timer'],
    turnIn: 'auto',
    cooldownSec: 95,
    reward: { score: 34, gold: 20, lootChance: 0.4 },
  },
  blood_sigil: {
    id: 'blood_sigil',
    title: '契约·血印',
    chapters: [4],
    objectives: ['destroy_totem'],
    complications: ['reinforcement', 'none'],
    turnIn: 'board',
    cooldownSec: 120,
    reward: { score: 48, gold: 30, lootChance: 0.5 },
  },
};

const OBJ_LABEL = {
  kill_count: '清剿魔物',
  kill_elite: '猎杀精英',
  destroy_totem: '摧毁图腾',
};

const COMP_LABEL = {
  none: null,
  timer: '限时',
  reinforcement: '增援',
  fog: '浓雾',
};

export function objectiveLabel(obj) {
  return OBJ_LABEL[obj] || obj;
}

export function complicationLabel(c) {
  return COMP_LABEL[c] || null;
}

function pickWeighted(rows, rnd) {
  const total = rows.reduce((s, r) => s + Math.max(0, r.w), 0);
  if (total <= 0) return rows[0];
  let r = rnd() * total;
  for (const row of rows) {
    r -= Math.max(0, row.w);
    if (r <= 0) return row;
  }
  return rows[rows.length - 1];
}

function historyPenalty(history, key, value) {
  const recent = (history || []).slice(-4);
  let pen = 1;
  const same = recent.filter((h) => h[key] === value).length;
  if (same >= 2) pen = 0;
  else if (same === 1) pen = 0.25;
  return pen;
}

/** 从开放侧袋挑锚点 */
export function pickAnchor(state, MapBp, rnd) {
  const bp = state.mapBlueprint;
  if (!bp) return null;
  const open = new Set(MapBp.openRegionsFor(state.flags || {}, bp));
  const pockets = (bp.sidePockets || []).filter((p) => open.has(p.region));
  const camps = (state.camps || []).filter((c) => open.has(c.regionId));
  const pool = [];
  for (const p of pockets) {
    const pt = (p.spawnPoints && p.spawnPoints[0]) || { x: p.x, z: p.z };
    pool.push({
      x: pt.x, z: pt.z,
      regionId: p.region,
      pocketId: p.id,
      kind: 'pocket',
    });
  }
  for (const c of camps) {
    pool.push({
      x: c.x, z: c.z,
      regionId: c.regionId,
      pocketId: c.pocketId,
      kind: 'camp',
      campId: c.id,
    });
  }
  if (!pool.length) {
    const r0 = bp.regions?.[0]?.spawnHint;
    if (r0) return { x: r0.x + 3, z: r0.z + 2, regionId: bp.regions[0].id, kind: 'spawn' };
    return null;
  }
  return pool[Math.floor(rnd() * pool.length)];
}

export function generateOffer(state, MapBp, rnd, history = [], opts = {}) {
  const ch = typeof state.chapter === 'number' ? state.chapter : 1;
  const suppress = opts.suppressTemplates instanceof Set
    ? opts.suppressTemplates
    : (opts.suppressTemplates ? new Set(opts.suppressTemplates) : null);
  const templates = Object.values(TEMPLATES).filter((t) => {
    if (!t.chapters.includes(ch)) return false;
    if (suppress && suppress.has(t.id)) return false;
    return true;
  });
  if (!templates.length) return null;
  const weighted = templates.map((t) => ({
    t,
    w: 1 * historyPenalty(history, 'templateId', t.id),
  })).filter((x) => x.w > 0);
  const chosen = pickWeighted(weighted.length ? weighted : templates.map((t) => ({ t, w: 1 })), rnd).t;
  const objPool = chosen.objectives.map((o) => ({
    o,
    w: 1 * historyPenalty(history, 'objective', o),
  })).filter((x) => x.w > 0);
  const objective = pickWeighted(objPool.length ? objPool : chosen.objectives.map((o) => ({ o, w: 1 })), rnd).o;
  let comps = [...chosen.complications];
  // 地狱：并发症更偏硬核
  if (state.difficulty === 'hell') {
    comps = comps.filter((c) => c !== 'none');
    if (!comps.length) comps = ['timer', 'reinforcement'];
  } else if (state.difficulty === 'nightmare' && rnd() < 0.55) {
    comps = comps.filter((c) => c !== 'none');
    if (!comps.length) comps = chosen.complications;
  }
  const complication = comps[Math.floor(rnd() * comps.length)] || 'none';
  const anchor = pickAnchor(state, MapBp, rnd);
  if (!anchor) return null;
  if (historyPenalty(history, 'regionId', anchor.regionId) === 0 && rnd() < 0.7) {
    // 再抽一次地点
    const alt = pickAnchor(state, MapBp, rnd);
    if (alt) Object.assign(anchor, alt);
  }
  const need = objective === 'kill_elite' ? 1
    : objective === 'destroy_totem' ? 1
      : Math.min(5, 3 + Math.floor(rnd() * 3) + (state.difficulty === 'hell' ? 1 : 0));
  const timerSec = complication === 'timer' ? (55 + Math.floor(rnd() * 25)) : 0;
  const id = `ctr_${state.serial || 0}_${Math.floor(rnd() * 1e6)}`;
  const bp = state.mapBlueprint || null;
  return {
    id,
    templateId: chosen.id,
    title: chosen.title,
    objective,
    objectiveText: objectiveLabel(objective),
    complication,
    complicationText: complicationLabel(complication),
    turnIn: chosen.turnIn || 'auto',
    regionId: anchor.regionId,
    regionName: regionTitle(anchor.regionId, bp),
    pocketId: anchor.pocketId || null,
    campId: anchor.campId || null,
    x: anchor.x,
    z: anchor.z,
    need,
    progress: 0,
    timerSec,
    reward: { ...chosen.reward },
    cooldownSec: chosen.cooldownSec || 90,
    status: 'offer',
  };
}

/** 区域展示名：优先蓝图 title，其次静态表；永不直接露出 R0_village 一类 id */
export const REGION_TITLES = {
  R0_village: '暮村',
  R1_millshore: '磨坊岸',
  R1b_cove: '湾礁架',
  R2_ford: '渡口东岸',
  R3_northpath: '北径崖路',
  R0_camp: '前线营帐',
  R1_ridge: '雾岭山脊',
  R2_ravine: '断桥深谷',
  R3_portal: '法阵门户',
  R0_minetown: '锈水矿镇',
  R1_shaft: '竖井下盘',
  R2_underriver: '抽水河床',
  R3_overseer: '监工厅廊',
  R0_outer: '血门外廊',
  R1_inner: '双翼内殿',
  R2_sanctum: '猩红祭道',
};

export function regionTitle(regionId, blueprint = null) {
  if (!regionId) return '';
  const fromBp = (blueprint?.regions || []).find((r) => r.id === regionId)?.title;
  if (fromBp) return fromBp;
  if (REGION_TITLES[regionId]) return REGION_TITLES[regionId];
  // 未知 id：不把内部代号甩给玩家
  return '附近';
}

export function offerBlurb(offer, blueprint = null) {
  if (!offer) return '';
  const place = offer.regionName
    || regionTitle(offer.regionId, blueprint);
  const where = place ? `· ${place}` : '';
  const comp = offer.complicationText ? ` · ${offer.complicationText}` : '';
  if (offer.objective === 'kill_count') {
    return `${offer.title}${where}：击杀 ${offer.need} 只侧翼魔物${comp}`;
  }
  if (offer.objective === 'kill_elite') {
    return `${offer.title}${where}：击杀 1 名精英词缀怪${comp}`;
  }
  if (offer.objective === 'destroy_totem') {
    return `${offer.title}${where}：摧毁血契图腾${comp}`;
  }
  return `${offer.title}${where}${comp}`;
}

export function diversityOk(history, offers) {
  // 验收辅助：连续生成应在目标/地点/并发症上有变化
  const dims = new Set();
  for (const o of offers || []) {
    dims.add(`o:${o.objective}`);
    dims.add(`r:${o.regionId}`);
    dims.add(`c:${o.complication}`);
  }
  return dims.size >= 2;
}
