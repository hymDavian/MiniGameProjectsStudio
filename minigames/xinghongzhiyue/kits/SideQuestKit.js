/**
 * World Enrichment W4 — A-layer mainline hooks + B-layer race quests.
 */

/** @typedef {'available'|'active'|'ready'|'done'|'declined'} SideStatus */

export const SIDE_QUESTS = {
  sq_ch1_lost_box: {
    id: 'sq_ch1_lost_box',
    layer: 'A',
    chapter: 1,
    faction: 'human',
    hubId: 'hub_hu_hall',
    title: '门前失踪',
    blurb: '议厅托你找回村外田袋孩子遗落的木匣。绕西侧袋，不挡开门。',
    objective: 'fetch_cache',
    cacheId: 'side_cache_box',
    cacheName: '孩子的木匣',
    pocketId: 'pk_village_field',
    // 蓝图未缩放坐标
    cacheAt: { x: 7.2, z: 7.6 },
    exposeNear: { x: 11.5, z: 10.2, r: 5.5 },
    exposeText: '议厅在找失踪的木匣…可去誓约议厅打听',
    reward: { gold: 18, score: 22, wood: 1 },
    contractBlock: ['pk_village_field'],
  },
  sq_ch1_torn_net: {
    id: 'sq_ch1_torn_net',
    layer: 'A',
    chapter: 1,
    faction: 'orc',
    hubId: 'hub_or_lodge',
    title: '渡口渔网',
    blurb: '兽族窝棚要你取回被豺狼撕烂的渔网 — 清掉渡口南袋聚落后拾取。',
    objective: 'clear_then_fetch',
    cacheId: 'side_cache_net',
    cacheName: '撕烂渔网',
    pocketId: 'pk_ford_south',
    cacheAt: { x: 40.5, z: 13.5 },
    exposeNear: { x: 37.5, z: 16.8, r: 6 },
    exposeText: '东岸兽族在找撕烂的渔网…可去战牙祭屋问问',
    reward: { gold: 24, score: 28 },
    contractBlock: ['pk_ford_south'],
    requireFlag: 'landedFord',
  },
  /** W5 · 第2章雾灯（与契约 fog_lantern 去重） */
  sq_ch2_fog_lamp: {
    id: 'sq_ch2_fog_lamp',
    layer: 'A',
    chapter: 2,
    faction: 'nightelf',
    hubId: 'hub_ch2_ne_hall',
    title: '雾灯护行',
    blurb: '暗夜议厅托你取回西谷遗落的雾灯芯 — 雾清前可接，绕西袋不挡主路。',
    objective: 'fetch_cache',
    cacheId: 'side_cache_fog_lamp',
    cacheName: '雾灯芯',
    pocketId: 'pk_camp_west',
    cacheAt: { x: 4.5, z: 19.5 },
    exposeNear: { x: 13.5, z: 17.5, r: 6 },
    exposeText: '雾门前有人在找熄灭的雾灯…可去月影议厅打听',
    reward: { gold: 22, score: 26, wood: 1 },
    contractBlock: ['pk_camp_west'],
    suppressContract: 'fog_lantern',
  },
  /** W5 · 第3章锈齿（支线齿轮，不卡 gotGear） */
  sq_ch3_rust_cog: {
    id: 'sq_ch3_rust_cog',
    layer: 'A',
    chapter: 3,
    faction: 'orc',
    hubId: 'hub_ch3_or_hall',
    title: '锈蚀齿轮',
    blurb: '矿镇议厅要你从工棚侧袋找回备用锈齿 — 不挡修闸主线。',
    objective: 'fetch_cache',
    cacheId: 'side_cache_rust_cog',
    cacheName: '锈蚀齿轮',
    pocketId: 'pk_mine_yard',
    cacheAt: { x: 12.2, z: 15.8 },
    exposeNear: { x: 9.2, z: 17.2, r: 5.5 },
    exposeText: '工头在找备用锈齿…可去战牙议厅问问',
    reward: { gold: 24, score: 28 },
    contractBlock: ['pk_mine_yard'],
  },
  /** W5 · 第4章叛逃名册 */
  sq_ch4_roster: {
    id: 'sq_ch4_roster',
    layer: 'A',
    chapter: 4,
    faction: 'human',
    hubId: 'hub_ch4_hu_sanctum',
    title: '叛逃名册',
    blurb: '侍僧圣所托你取回外廊西袋散落的名册残页。',
    objective: 'fetch_cache',
    cacheId: 'side_cache_roster',
    cacheName: '叛逃名册',
    pocketId: 'pk_outer_west',
    cacheAt: { x: 4.5, z: 19.5 },
    exposeNear: { x: 9.2, z: 17.2, r: 5.5 },
    exposeText: '圣所在找散落的名册…可去星辉圣所打听',
    reward: { gold: 28, score: 32 },
    contractBlock: ['pk_outer_west'],
  },
};

export function defsForChapter(chapter) {
  return Object.values(SIDE_QUESTS).filter((d) => d.chapter === chapter);
}

export function defById(id) {
  return SIDE_QUESTS[id] || null;
}

export function scalePoint(pt, expandS = 1) {
  if (!pt) return null;
  const S = expandS > 0 ? expandS : 1;
  return { x: pt.x * S, z: pt.z * S, r: pt.r != null ? pt.r * Math.min(1.25, S / 2) : undefined };
}

export function emptySideState() {
  return {
    entries: {}, // id -> { status, progress, need, acceptedAt }
    exposed: {}, // id -> true
    lastExposeTick: 0,
  };
}

export function ensureSideState(state) {
  if (!state.sideQuests) state.sideQuests = emptySideState();
  if (!state.sideQuests.entries) state.sideQuests.entries = {};
  if (!state.sideQuests.exposed) state.sideQuests.exposed = {};
  return state.sideQuests;
}

export function entryOf(state, id) {
  return ensureSideState(state).entries[id] || null;
}

export function isActive(state, id) {
  const st = entryOf(state, id)?.status;
  return st === 'active' || st === 'ready';
}

export function blockedPockets(state) {
  const out = new Set();
  const sq = ensureSideState(state);
  for (const [id, ent] of Object.entries(sq.entries || {})) {
    if (ent.status !== 'active' && ent.status !== 'ready') continue;
    const def = SIDE_QUESTS[id];
    for (const p of def?.contractBlock || []) out.add(p);
  }
  return out;
}

/** 进行中/可接支线压制的契约模板（同章去重） */
export function suppressedContractTemplates(state) {
  const out = new Set();
  const sq = ensureSideState(state);
  for (const def of defsForChapter(state.chapter)) {
    if (!def.suppressContract) continue;
    const ent = sq.entries[def.id];
    if (!ent) continue;
    if (ent.status === 'done' || ent.status === 'declined') continue;
    out.add(def.suppressContract);
  }
  return out;
}

function factionLabel(faction) {
  if (faction === 'human') return '人族';
  if (faction === 'orc') return '兽族';
  if (faction === 'nightelf') return '暗夜';
  if (faction === 'undead') return '不死';
  return '支线';
}

export function journalRows(state) {
  const ch = state.chapter;
  const rows = [];
  for (const def of defsForChapter(ch)) {
    const ent = entryOf(state, def.id);
    if (!ent) continue;
    if (ent.status === 'declined') continue;
    let text = def.title;
    if (ent.status === 'active') {
      text = `${def.title}（${ent.progress | 0}/${ent.need | 1}）· ${def.blurb}`;
    } else if (ent.status === 'ready') {
      text = `${def.title} · 可回枢纽交令`;
    } else if (ent.status === 'done') {
      text = `${def.title} · 已完成`;
    } else if (ent.status === 'available') {
      text = `${def.title} · 可接（${factionLabel(def.faction)}）`;
    }
    rows.push({
      id: def.id,
      key: def.id,
      section: 'side',
      text,
      status: ent.status === 'done' ? 'done' : (ent.status === 'active' || ent.status === 'ready' || ent.status === 'available' ? 'current' : 'todo'),
      marker: ent.status === 'active' || ent.status === 'ready' ? true : false,
    });
  }
  return rows;
}

export function activeMarker(state) {
  const ch = state.chapter;
  for (const def of defsForChapter(ch)) {
    const ent = entryOf(state, def.id);
    if (!ent || (ent.status !== 'active' && ent.status !== 'ready')) continue;
    if (ent.status === 'ready') {
      const hub = (state.interactives || []).find((i) => i.id === def.hubId);
      if (hub) return { x: hub.x, z: hub.z, label: def.title, side: true };
    }
    const cache = (state.interactives || []).find((i) => i.id === def.cacheId);
    if (cache && !cache.opened) return { x: cache.x, z: cache.z, label: def.title, side: true };
    const pocket = (state.mapBlueprint?.sidePockets || []).find((p) => p.id === def.pocketId);
    if (pocket) return { x: pocket.x, z: pocket.z, label: def.title, side: true };
  }
  return null;
}

export function hubQuestPayload(hub, state) {
  if (!hub) return null;
  const list = defsForChapter(state.chapter).filter((d) => d.hubId === hub.id);
  if (!list.length) return null;
  return list.map((def) => {
    const ent = entryOf(state, def.id);
    return {
      id: def.id,
      title: def.title,
      blurb: def.blurb,
      status: ent?.status || 'available',
      locked: !!(def.requireFlag && !state.flags?.[def.requireFlag]),
    };
  });
}
