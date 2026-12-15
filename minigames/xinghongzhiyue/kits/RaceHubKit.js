/**
 * World Enrichment W2 — race building hubs: hire / shop / bless / passive / quest stub.
 */

import { BUILDING_SPECS } from '../data/buildingSpecs.js';

/** kitId → 默认服务 */
export const KIT_SERVICES = {
  hu_barracks: ['hire'],
  hu_farm: ['shop'],
  hu_sanctum: ['bless'],
  hu_hall: ['quest'],
  hu_forge: ['passive', 'forge'],
  hu_tower: ['scout'],
  or_barracks: ['hire'],
  or_burrow: ['shop'],
  or_lodge: ['bless', 'passive'],
  or_hall: ['quest'],
  or_tower: ['scout'],
  ne_ancient: ['hire'],
  ne_moonwell: ['bless'],
  ne_tree: ['quest', 'passive'],
  ne_hall: ['quest'],
  ud_crypt: ['hire'],
  ud_grave: ['shop'],
  ud_zig: ['shop'],
  ud_temple: ['bless', 'passive'],
  ud_necro: ['quest'],
  nu_merc: ['hire'],
  nu_tavern: ['hire', 'rumor'],
  nu_market: ['shop'],
  nu_fountain_hp: ['bless'],
  nu_fountain_mp: ['bless'],
  nu_lab: ['passive'],
  nu_gate: ['gate'],
};

export const HIRE_OPTIONS = {
  hu_barracks: [
    { id: 'hu_militia', name: '誓约民兵', cost: 28, maxHp: 72, atk: 9, def: 3, asp: 18, role: 'str', color: '#c62828' },
    { id: 'hu_crossbow', name: '铜徽弩手', cost: 32, maxHp: 54, atk: 11, def: 1, asp: 22, role: 'agi', color: '#bf360c' },
  ],
  or_barracks: [
    { id: 'or_berserker', name: '战牙狂战士', cost: 34, maxHp: 68, atk: 13, def: 1, asp: 24, role: 'str', color: '#ef6c00' },
  ],
  ne_ancient: [
    { id: 'ne_archer', name: '月影弓手', cost: 36, maxHp: 52, atk: 12, def: 1, asp: 26, role: 'agi', color: '#66bb6a' },
    { id: 'ne_dryad', name: '树精侍卫', cost: 40, maxHp: 70, atk: 10, def: 3, asp: 16, role: 'int', color: '#43a047' },
  ],
  ud_crypt: [
    { id: 'ud_ghoul', name: '食尸鬼', cost: 30, maxHp: 64, atk: 11, def: 1, asp: 22, role: 'str', color: '#7e57c2' },
    { id: 'ud_skel', name: '骷髅矛手', cost: 34, maxHp: 48, atk: 12, def: 0, asp: 24, role: 'agi', color: '#9575cd' },
  ],
  nu_merc: [
    { id: 'nu_blade', name: '流浪剑客', cost: 45, maxHp: 80, atk: 12, def: 2, asp: 20, role: 'agi', color: '#f9a825' },
  ],
  nu_tavern: [
    { id: 'nu_hireling', name: '酒馆佣工', cost: 22, maxHp: 60, atk: 8, def: 2, asp: 19, role: 'str', color: '#a1887f' },
  ],
};

export const SHOP_STOCK = {
  hu_farm: [
    { id: 'race_rations', name: '干粮包', cost: 12, effect: 'heal30', desc: '立刻回复约 30 生命' },
    { id: 'race_brace', name: '加固木楔', cost: 10, effect: 'wood2', desc: '获得 2 木材' },
    { id: 'race_bandage', name: '人族绷带', cost: 16, effect: 'heal45', desc: '回复约 45 生命' },
  ],
  or_burrow: [
    { id: 'race_salve', name: '战牙药膏', cost: 14, effect: 'heal35', desc: '回复约 35 生命' },
    { id: 'race_javelin', name: '投矛捆', cost: 18, effect: 'atkbuff', desc: '短时攻击提升' },
  ],
  ud_grave: [
    { id: 'race_bone_dust', name: '骨粉药', cost: 15, effect: 'heal35', desc: '回复约 35 生命' },
    { id: 'race_frost_oil', name: '霜油', cost: 20, effect: 'atkbuff', desc: '短时攻击提升' },
  ],
  ud_zig: [
    { id: 'race_ash_charm', name: '灰烬符', cost: 18, effect: 'heal45', desc: '回复约 45 生命' },
    { id: 'race_torch', name: '墓火火把', cost: 8, effect: 'torch', desc: '获得营火火把×1' },
  ],
  nu_market: [
    { id: 'race_rations', name: '干粮包', cost: 14, effect: 'heal30', desc: '立刻回复约 30 生命' },
    { id: 'race_torch', name: '边市火把', cost: 8, effect: 'torch', desc: '获得营火火把×1' },
  ],
};

export const BLESSINGS = {
  hu_sanctum: { id: 'hu_ward', name: '星辉守护', def: 2, durationSec: 90, desc: '本章短时护甲提升' },
  or_lodge: { id: 'or_roar', name: '战吼', aspMul: 1.18, durationSec: 60, desc: '短时攻速提升' },
  ne_moonwell: { id: 'ne_tide', name: '银泉潮', heal: 40, durationSec: 1, desc: '立刻回复生命' },
  nu_fountain_hp: { id: 'nu_life', name: '生命泉浴', heal: 35, durationSec: 1, desc: '立刻回复生命' },
  nu_fountain_mp: { id: 'nu_mana', name: '魔力泉浴', mana: 40, durationSec: 1, desc: '立刻回复法力' },
  ud_temple: { id: 'ud_frost', name: '霜甲', def: 3, durationSec: 75, desc: '短时护甲提升' },
};

export const PASSIVES = {
  forge_focus: {
    id: 'forge_focus',
    name: '锻火专注',
    kitId: 'hu_forge',
    cost: 40,
    maxLevel: 2,
    desc: '技能与普攻伤害小幅提升',
    atk: 1.5,
  },
  blood_ember: {
    id: 'blood_ember',
    name: '血怒余烬',
    kitId: 'or_lodge',
    cost: 36,
    maxLevel: 2,
    desc: '攻速略升',
    aspMul: 1.06,
  },
  moon_step: {
    id: 'moon_step',
    name: '月影步伐',
    kitId: 'ne_tree',
    cost: 38,
    maxLevel: 2,
    desc: '移速略升',
    spd: 0.02,
  },
  frost_shell: {
    id: 'frost_shell',
    name: '寒骸韧性',
    kitId: 'ud_temple',
    cost: 38,
    maxLevel: 2,
    desc: '护甲略升',
    def: 1,
  },
  gadgeteer: {
    id: 'gadgeteer',
    name: '机巧小技',
    kitId: 'nu_lab',
    cost: 30,
    maxLevel: 2,
    desc: '互动更顺（攻速微升）',
    aspMul: 1.04,
  },
};

export const PASSIVE_SLOTS = 2;

export function servicesForKit(kitId) {
  return KIT_SERVICES[kitId] || [];
}

export function factionOfKit(kitId) {
  return BUILDING_SPECS[kitId]?.faction || 'neutral';
}

export function labelOfKit(kitId) {
  return BUILDING_SPECS[kitId]?.label || kitId;
}

export function makeHubInteractive(raw) {
  const kitId = raw.kitId;
  const services = raw.services || servicesForKit(kitId);
  return {
    id: raw.id || `hub_${kitId}`,
    type: 'race_hub',
    name: raw.name || labelOfKit(kitId),
    kitId,
    faction: raw.faction || factionOfKit(kitId),
    services: [...services],
    regionId: raw.regionId || null,
    x: raw.x,
    z: raw.z,
    stockSeed: raw.stockSeed || 0,
    passiveId: raw.passiveId || Object.values(PASSIVES).find((p) => p.kitId === kitId)?.id || null,
  };
}

export function makeHubProp(raw) {
  return {
    id: raw.propId || `prop_${raw.id || raw.kitId}`,
    type: 'building',
    kitId: raw.kitId,
    x: raw.x,
    z: raw.z,
  };
}

/** 挑战口袋中心（未缩放）。枢纽注入时需保持 ≥ CHALLENGE_HUB_MIN_DIST。 */
export const CHALLENGE_POCKET_XZ = {
  1: [{ id: 'pk_north_shelf', x: 40, z: 28 }],
  2: [{ id: 'pk_ridge_south', x: 22, z: 20 }],
  3: [{ id: 'pk_shaft_south', x: 22, z: 20 }],
  4: [{ id: 'pk_wing_north', x: 22, z: 10 }],
};

export const CHALLENGE_HUB_MIN_DIST = 4.5;

export function hubConflictsChallenge(x, z, chapter) {
  const pts = CHALLENGE_POCKET_XZ[chapter] || [];
  for (const p of pts) {
    if (Math.hypot(x - p.x, z - p.z) < CHALLENGE_HUB_MIN_DIST) return true;
  }
  return false;
}

/** 第1章枢纽落点（蓝图未缩放坐标）；远离 pk_north_shelf */
export const CH1_HUBS = [
  { id: 'hub_hu_hall', kitId: 'hu_hall', x: 9.2, z: 7.2, regionId: 'R0_village', services: ['quest'] },
  { id: 'hub_hu_barracks', kitId: 'hu_barracks', x: 11.5, z: 6.4, regionId: 'R0_village', services: ['hire'] },
  { id: 'hub_hu_farm', kitId: 'hu_farm', x: 13.6, z: 7.0, regionId: 'R0_village', services: ['shop'] },
  { id: 'hub_hu_sanctum', kitId: 'hu_sanctum', x: 7.2, z: 9.2, regionId: 'R0_village', services: ['bless'] },
  { id: 'hub_hu_forge', kitId: 'hu_forge', x: 10.4, z: 8.6, regionId: 'R0_village', services: ['passive', 'forge'], passiveId: 'forge_focus' },
  { id: 'hub_hu_tower', kitId: 'hu_tower', x: 12.8, z: 9.6, regionId: 'R0_village', services: ['scout'] },
  { id: 'hub_nu_tavern', kitId: 'nu_tavern', x: 22.5, z: 15.2, regionId: 'R1_millshore', services: ['hire', 'rumor'] },
  { id: 'hub_or_burrow', kitId: 'or_burrow', x: 37.2, z: 16.5, regionId: 'R2_ford', services: ['shop'] },
  { id: 'hub_or_lodge', kitId: 'or_lodge', x: 38.5, z: 18.2, regionId: 'R2_ford', services: ['bless', 'passive', 'quest'], passiveId: 'blood_ember' },
];

/** 第2章：人族前哨 + 暗夜月井（北脊，避开 pk_ridge_south） */
export const CH2_HUBS = [
  { id: 'hub_ch2_hu_hall', kitId: 'hu_hall', x: 9.2, z: 17.2, regionId: 'R0_camp', services: ['quest'] },
  { id: 'hub_ch2_hu_barracks', kitId: 'hu_barracks', x: 10.8, z: 16.4, regionId: 'R0_camp', services: ['hire'] },
  { id: 'hub_ch2_nu_market', kitId: 'nu_market', x: 11.6, z: 19.0, regionId: 'R0_camp', services: ['shop'] },
  { id: 'hub_ch2_nu_fountain_hp', kitId: 'nu_fountain_hp', x: 7.0, z: 16.5, regionId: 'R0_camp', services: ['bless'] },
  { id: 'hub_ch2_nu_tavern', kitId: 'nu_tavern', x: 13.5, z: 17.5, regionId: 'R0_camp', services: ['hire', 'rumor'] },
  { id: 'hub_ch2_ne_moonwell', kitId: 'ne_moonwell', x: 26.0, z: 13.5, regionId: 'R1_ridge', services: ['bless'] },
  { id: 'hub_ch2_ne_hall', kitId: 'ne_hall', x: 27.2, z: 14.8, regionId: 'R1_ridge', services: ['quest'] },
  { id: 'hub_ch2_ne_tree', kitId: 'ne_tree', x: 28.0, z: 12.8, regionId: 'R1_ridge', services: ['quest', 'passive'], passiveId: 'moon_step' },
  { id: 'hub_ch2_ne_ancient', kitId: 'ne_ancient', x: 25.0, z: 12.5, regionId: 'R1_ridge', services: ['hire'] },
  { id: 'hub_ch2_nu_lab', kitId: 'nu_lab', x: 36.5, z: 15.0, regionId: 'R2_ravine', services: ['passive'], passiveId: 'gadgeteer' },
  { id: 'hub_ch2_nu_gate', kitId: 'nu_gate', x: 38.5, z: 6.5, regionId: 'R3_portal', services: ['gate'] },
];

/** 第3章：兽族矿镇 + 亡灵矿道（避开 pk_shaft_south） */
export const CH3_HUBS = [
  { id: 'hub_ch3_or_hall', kitId: 'or_hall', x: 9.2, z: 17.2, regionId: 'R0_minetown', services: ['quest'] },
  { id: 'hub_ch3_or_barracks', kitId: 'or_barracks', x: 10.8, z: 16.4, regionId: 'R0_minetown', services: ['hire'] },
  { id: 'hub_ch3_or_burrow', kitId: 'or_burrow', x: 11.6, z: 19.0, regionId: 'R0_minetown', services: ['shop'] },
  { id: 'hub_ch3_or_lodge', kitId: 'or_lodge', x: 12.4, z: 17.5, regionId: 'R0_minetown', services: ['bless', 'passive'], passiveId: 'blood_ember' },
  { id: 'hub_ch3_nu_fountain_mp', kitId: 'nu_fountain_mp', x: 7.0, z: 16.5, regionId: 'R0_minetown', services: ['bless'] },
  { id: 'hub_ch3_ud_crypt', kitId: 'ud_crypt', x: 26.0, z: 13.5, regionId: 'R1_shaft', services: ['hire'] },
  { id: 'hub_ch3_ud_grave', kitId: 'ud_grave', x: 27.2, z: 14.8, regionId: 'R1_shaft', services: ['shop'] },
  { id: 'hub_ch3_ud_zig', kitId: 'ud_zig', x: 28.0, z: 12.8, regionId: 'R1_shaft', services: ['shop'] },
  { id: 'hub_ch3_ud_temple', kitId: 'ud_temple', x: 36.5, z: 15.0, regionId: 'R2_underriver', services: ['bless', 'passive'], passiveId: 'frost_shell' },
  { id: 'hub_ch3_nu_lab', kitId: 'nu_lab', x: 37.8, z: 16.5, regionId: 'R2_underriver', services: ['passive'], passiveId: 'gadgeteer' },
  { id: 'hub_ch3_nu_market', kitId: 'nu_market', x: 35.2, z: 17.2, regionId: 'R2_underriver', services: ['shop'] },
  { id: 'hub_ch3_ud_necro', kitId: 'ud_necro', x: 38.5, z: 6.5, regionId: 'R3_overseer', services: ['quest'] },
];

/** 第4章：人族圣所 + 翼廊混合（避开 pk_wing_north） */
export const CH4_HUBS = [
  { id: 'hub_ch4_hu_sanctum', kitId: 'hu_sanctum', x: 9.2, z: 17.2, regionId: 'R0_outer', services: ['bless', 'quest'] },
  { id: 'hub_ch4_hu_barracks', kitId: 'hu_barracks', x: 10.8, z: 16.4, regionId: 'R0_outer', services: ['hire'] },
  { id: 'hub_ch4_hu_hall', kitId: 'hu_hall', x: 11.6, z: 19.0, regionId: 'R0_outer', services: ['quest'] },
  { id: 'hub_ch4_nu_tavern', kitId: 'nu_tavern', x: 7.0, z: 16.5, regionId: 'R0_outer', services: ['hire', 'rumor'] },
  { id: 'hub_ch4_nu_merc', kitId: 'nu_merc', x: 12.4, z: 17.5, regionId: 'R0_outer', services: ['hire'] },
  { id: 'hub_ch4_ne_moonwell', kitId: 'ne_moonwell', x: 20.0, z: 20.0, regionId: 'R1_inner', services: ['bless'] },
  { id: 'hub_ch4_ne_tree', kitId: 'ne_tree', x: 19.0, z: 18.0, regionId: 'R1_inner', services: ['quest', 'passive'], passiveId: 'moon_step' },
  { id: 'hub_ch4_ud_crypt', kitId: 'ud_crypt', x: 30.0, z: 20.0, regionId: 'R1_inner', services: ['hire'] },
  { id: 'hub_ch4_ud_temple', kitId: 'ud_temple', x: 32.0, z: 18.5, regionId: 'R1_inner', services: ['bless', 'passive'], passiveId: 'frost_shell' },
  { id: 'hub_ch4_ud_necro', kitId: 'ud_necro', x: 33.5, z: 14.5, regionId: 'R1_inner', services: ['quest'] },
  { id: 'hub_ch4_nu_gate', kitId: 'nu_gate', x: 40.0, z: 7.5, regionId: 'R2_sanctum', services: ['gate'] },
  { id: 'hub_ch4_nu_lab', kitId: 'nu_lab', x: 38.5, z: 9.0, regionId: 'R2_sanctum', services: ['passive'], passiveId: 'gadgeteer' },
];

export const CHAPTER_HUBS = {
  1: CH1_HUBS,
  2: CH2_HUBS,
  3: CH3_HUBS,
  4: CH4_HUBS,
};

export function hubsForChapter(chapter) {
  return CHAPTER_HUBS[chapter] || [];
}

/** 小地图种族色 */
export const FACTION_MINIMAP = {
  human: '#c62828',
  orc: '#ef6c00',
  nightelf: '#66bb6a',
  undead: '#80cbc4',
  neutral: '#c9a45a',
};

export function injectChapterHubs(map, chapter, expandS = 1) {
  const list = hubsForChapter(chapter);
  if (!list.length || !map) return map;
  const S = expandS > 0 ? expandS : 1;
  const interactives = [...(map.interactives || [])];
  const props = [...(map.props || [])];
  for (const raw of list) {
    if (interactives.some((i) => i.id === raw.id)) continue;
    if (hubConflictsChallenge(raw.x, raw.z, chapter)) continue;
    const scaled = { ...raw, x: raw.x * S, z: raw.z * S };
    interactives.push(makeHubInteractive(scaled));
    props.push(makeHubProp(scaled));
  }
  return { ...map, interactives, props };
}

export function shopRowsFor(kitId) {
  return SHOP_STOCK[kitId] || SHOP_STOCK.nu_market || [];
}

export function hireRowsFor(kitId) {
  return HIRE_OPTIONS[kitId] || HIRE_OPTIONS.nu_tavern || [];
}

export function blessFor(kitId) {
  return BLESSINGS[kitId] || null;
}

export function passiveFor(kitId, passiveId) {
  if (passiveId && PASSIVES[passiveId]) return PASSIVES[passiveId];
  return Object.values(PASSIVES).find((p) => p.kitId === kitId) || null;
}

export function sumPassiveMods(profile) {
  const list = profile?.passives || [];
  const out = { atk: 0, def: 0, spd: 0, aspMul: 1 };
  for (const row of list) {
    const def = PASSIVES[row.id];
    if (!def) continue;
    const lv = Math.max(1, row.level | 0);
    if (def.atk) out.atk += def.atk * lv;
    if (def.def) out.def += def.def * lv;
    if (def.spd) out.spd += def.spd * lv;
    if (def.aspMul) out.aspMul *= (1 + (def.aspMul - 1) * lv);
  }
  return out;
}

export function panelPayload(hub, state) {
  const kitId = hub.kitId;
  return {
    hubId: hub.id,
    kitId,
    name: hub.name,
    faction: hub.faction,
    services: hub.services || [],
    hire: (hub.services || []).includes('hire') ? hireRowsFor(kitId) : [],
    shop: (hub.services || []).includes('shop') ? shopRowsFor(kitId) : [],
    bless: (hub.services || []).includes('bless') ? blessFor(kitId) : null,
    passive: (hub.services || []).includes('passive') ? passiveFor(kitId, hub.passiveId) : null,
    quest: (hub.services || []).includes('quest'),
    rumor: (hub.services || []).includes('rumor'),
    forge: (hub.services || []).includes('forge'),
    scout: (hub.services || []).includes('scout'),
    gold: state.gold | 0,
    mercId: state.heroes?.merc?.joined ? state.heroes.merc.hireId : null,
    passives: state._metaProfile?.passives || [],
    scoutMark: state.scoutMark || null,
    sideQuests: null, // filled by logic panel sync
  };
}
