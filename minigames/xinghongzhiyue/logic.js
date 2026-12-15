// 猩红之约 — deterministic RTS-RPG campaign logic (browser + simulate)
import { getDb, items as DATA_ITEMS, abilities as DATA_ABILITIES, recipes as DATA_RECIPES, shop as DATA_SHOP, units as DATA_UNITS, enemies as DATA_ENEMIES } from './data/gameData.js';
import { BALANCE, xpToNextLevel, mainlineKillXp, campKillXp } from './data/balance.js';
import * as FX from './kits/EffectRuntime.js';
import * as Trig from './kits/TriggerEngine.js';
import * as Terrain from './kits/TerrainKit.js';
import * as Veh from './kits/VehicleKit.js';
import * as Cut from './kits/CutsceneKit.js';
import * as MapBp from './kits/MapBlueprintKit.js';
import * as Affix from './kits/AffixKit.js';
import * as Diff from './kits/DifficultyKit.js';
import * as Contract from './kits/ContractKit.js';
import * as Challenge from './kits/ChallengeBossKit.js';
import * as Ach from './kits/AchievementKit.js';
import * as Stream from './kits/StreamingKit.js';
import * as RaceHub from './kits/RaceHubKit.js';
import * as SideQuest from './kits/SideQuestKit.js';
import { FORMAL_CH1 } from './data/maps/formal_ch1.js';
import { FORMAL_CH2 } from './data/maps/formal_ch2.js';
import { FORMAL_CH3 } from './data/maps/formal_ch3.js';
import { FORMAL_CH4 } from './data/maps/formal_ch4.js';
import { makeBuildingGalleryProps, BUILDING_GALLERY } from './data/buildingSpecs.js';
export { Terrain, Veh, Cut, MapBp, Affix, Diff, Contract, Challenge, Ach, Stream, RaceHub, SideQuest, BALANCE };

export const meta = { minPlayers: 1, maxPlayers: 1, tickRate: 20, serverTick: true };

export const config = {
  W: 48, H: 36,
  moveSpeed: 0.28,
  attackRange: 1.45,
  pickupRadius: 1.1,
  // 与客户端互动提示半径一致：按钮出现即可互动（岸边上船也够得着）
  interactRadius: 2.5,
  heroRegen: 0.015,
  guardRadius: 7.5,
};

const SLOTS = ['weapon', 'shield', 'armor', 'boots', 'ring', 'relic'];
export const BAG_COLS = 6;
export const BAG_ROWS = 5;
export const BAG_CAPACITY = BAG_COLS * BAG_ROWS;

function fxHelpers(state) {
  return {
    joinedHeroes,
    findUnit,
    dealDamage,
    pushLog,
    event,
    emit: (s, type, payload) => Trig.emit(s, type, payload, fxHelpers(s)),
    bagAdd,
    bagTake,
    tryAutoEquip,
    syncQuest,
    startChapter,
    reviveHero,
    markCheckpoint,
    castAbility: (s, caster, abilityId) => FX.castAbility(s, caster, abilityId, fxHelpers(s), {}),
    applyBuff: (s, unit, buffId, opts) => FX.applyBuffTo(s, unit, buffId, opts),
    rand,
  };
}

export function emptyEquip() {
  return { weapon: null, shield: null, armor: null, boots: null, ring: null, relic: null };
}

/** 角色个人装备（背包仍全队共享） */
export function heroEquip(state, heroId) {
  const h = state.heroes?.[heroId || state.selected];
  if (!h) return emptyEquip();
  if (!h.equip) h.equip = emptyEquip();
  return h.equip;
}

function ensureHeroEquips(state) {
  for (const h of Object.values(state.heroes || {})) {
    if (!h.equip) h.equip = emptyEquip();
    if (h.stance !== 'guard' && h.stance !== 'follow') h.stance = 'follow';
    if (h.guardOx == null) h.guardOx = h.x;
    if (h.guardOz == null) h.guardOz = h.z;
  }
}

function tryAutoEquip(state, itemId, heroId) {
  const it = ITEMS[itemId];
  if (!it?.slot) { bagAdd(state.bag, itemId); return 'bag'; }
  const eq = heroEquip(state, heroId || state.selected);
  if (!eq[it.slot]) { eq[it.slot] = itemId; syncHeroMaxHp(state); return 'equip'; }
  bagAdd(state.bag, itemId);
  return 'bag';
}

function takeOwned(state, itemId) {
  if (bagTake(state.bag, itemId)) return true;
  const order = [state.selected, ...Object.keys(state.heroes || {}).filter((id) => id !== state.selected)];
  for (const id of order) {
    const eq = state.heroes[id]?.equip;
    if (!eq) continue;
    for (const slot of SLOTS) {
      if (eq[slot] === itemId) { eq[slot] = null; return true; }
    }
  }
  return false;
}

/** 物编数据视图（兼容旧客户端字段） */
export const ITEMS = Object.fromEntries(
  Object.keys(DATA_ITEMS).map((id) => [id, FX.itemAsLegacy(id)]),
);
export const SKILLS = Object.fromEntries(
  Object.keys(DATA_ABILITIES)
    .filter((id) => DATA_ABILITIES[id].kind === 'active' || !DATA_ABILITIES[id].kind)
    .map((id) => [id, FX.abilityAsLegacy(id)]),
);

/** 快捷栏排序：无限道具优先，再按常用度 */
export const CONSUMABLE_ORDER = ['camp_torch', 'potion', 'haste_potion', 'ward_potion', 'str_book', 'agi_book', 'int_book'];

export const RECIPES = DATA_RECIPES;
export const SHOP_GOODS = DATA_SHOP;
export const GAME_DATA = () => getDb();
export { DATA_UNITS as UNITS };

export function countOwned(state, itemId) {
  let n = state.bag?.[itemId] || 0;
  for (const h of Object.values(state.heroes || {})) {
    const eq = h?.equip;
    if (!eq) continue;
    for (const slot of SLOTS) {
      if (eq[slot] === itemId) n += 1;
    }
  }
  return n;
}

export function canCraftRecipe(state, recipeId) {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r) return false;
  return r.needs.every((need) => countOwned(state, need) > 0);
}

function rand(state) {
  let t = (state.seed = (state.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }

function makeHero(def) {
  return {
    ...def,
    kind: 'hero',
    alive: true,
    hp: def.maxHp,
    mana: def.maxMana,
    xp: 0,
    level: 1,
    skillPts: 0,
    attrPts: 0,
    skillLv: { 0: 1, 1: 0, 2: 0, 3: 0 },
    cds: { 0: 0, 1: 0, 2: 0, 3: 0 },
    atkTimer: 0,
    buffs: {},
    stunUntil: 0,
    targetId: null,
    // 非主控 AI：follow 跟随 / guard 守卫（以 guardOx/Oz 为原点警戒）
    stance: 'follow',
    guardOx: def.x,
    guardOz: def.z,
    // 主控：无摇杆/点地时以 autoOx/Oz 为原点自动警戒
    playerMove: false,
    explicitTarget: false,
    autoOx: def.x,
    autoOz: def.z,
    hold: true,
    equip: emptyEquip(),
    facing: 0,
    lastAim: 0,
  };
}

function baseHeroes() {
  const spawn = { lin: { x: 12, z: 8, joined: true }, kane: { x: 10, z: 18, joined: false }, orin: { x: 36, z: 10, joined: false } };
  const out = {};
  for (const id of ['lin', 'kane', 'orin']) {
    const u = DATA_UNITS[id];
    out[id] = makeHero({
      id: u.id, name: u.name, role: u.role, color: u.color,
      x: spawn[id].x, z: spawn[id].z,
      maxHp: u.maxHp, maxMana: u.maxMana, atk: u.atk, def: u.def, asp: u.asp,
      str: u.str, agi: u.agi, int: u.int, armor: u.armor,
      skills: [...(u.skills || [])], joined: spawn[id].joined,
    });
  }
  return out;
}

// 敌人数据全部来自 data/enemies.json（物编「敌人」页签）。下面的默认值仅在数据缺失时兜底。
const ENEMY_DB = DATA_ENEMIES || {};
const ENEMY_FORMS = ENEMY_DB.forms || {};
const ENEMY_NAMES = ENEMY_DB.names || {};
const CAMP_KINDS = ENEMY_DB.campKinds || {};
const CAMP_AFFIXES = ENEMY_DB.campAffixes || {};

const FORM_FALLBACK = {
  normal: {
    hp: { base: 28, perTier: 18 }, atk: { base: 5, perTier: 2 }, def: { dec: 1 },
    asp: 20, gold: { base: 8, perTier: 4 }, aggro: 8,
    armorByTier: { 1: 'unarmored', 2: 'medium', 3: 'heavy' }, armorFallback: 'heavy',
  },
  boss: {
    hp: { base: 140, perTier: 40 }, atk: { base: 14, perTier: 0 }, def: { base: 4 },
    asp: 18, gold: { base: 40, perTier: 0 }, aggro: 8, armor: 'heavy',
  },
};

function enemyNameFor(id, tier, boss) {
  if (boss) {
    return (ENEMY_NAMES.bossById && ENEMY_NAMES.bossById[id])
      || ENEMY_NAMES.boss || '血色头目';
  }
  const t = String(tier | 0);
  return (ENEMY_NAMES.tier && ENEMY_NAMES.tier[t]) || ENEMY_NAMES.tierFallback || '野怪';
}

function makeEnemy(id, x, z, tier = 1, boss = false, extra = null) {
  const f = (boss ? (ENEMY_FORMS.boss || FORM_FALLBACK.boss) : (ENEMY_FORMS.normal || FORM_FALLBACK.normal));
  const t = tier | 0;
  const hp = (f.hp?.base ?? 28) + t * (f.hp?.perTier ?? 18);
  const atk = (f.atk?.base ?? 5) + t * (f.atk?.perTier ?? 2);
  const def = boss ? (f.def?.base ?? 4) : Math.max(0, t - (f.def?.dec ?? 1));
  const armor = boss
    ? (f.armor || 'heavy')
    : ((f.armorByTier && f.armorByTier[String(t)]) || f.armorFallback || 'medium');
  const base = {
    id, kind: 'enemy', name: enemyNameFor(id, t, boss),
    x, z, hp, maxHp: hp, atk, def, asp: f.asp ?? 20, armor,
    gold: (f.gold?.base ?? 8) + t * (f.gold?.perTier ?? 4), xp: mainlineKillXp(t, boss), tier: t, boss, alive: true,
    phase: 1, threat: {}, focusId: null,
    atkTimer: 0, stunUntil: 0, slowUntil: 0, slowMul: 1, aggro: f.aggro ?? 8,
  };
  if (extra && typeof extra === 'object') Object.assign(base, extra);
  if (base.maxHp != null && extra?.hp == null) base.hp = base.maxHp;
  return base;
}

function campKindForPocket(pocket, state) {
  const r = rand(state);
  if (r < 0.45) return 'pack';
  if (r < 0.75) return 'cult';
  return 'elite';
}

function campTierForChapter(ch, kind) {
  const base = typeof ch === 'number' ? Math.min(3, ch) : 1;
  if (kind === 'elite') return Math.min(3, base + 1);
  if (kind === 'cult') return Math.min(3, base);
  return Math.max(1, base - (base > 1 ? 0 : 0));
}

function pickCampPoints(points, count, state) {
  const pool = [...(points || [])];
  const out = [];
  while (out.length < count && pool.length) {
    const i = Math.floor(rand(state) * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

function spawnCampRoster(state, camp) {
  const kind = camp.kind || 'pack';
  const tier = camp.tier || 1;
  const k = CAMP_KINDS[kind] || CAMP_KINDS.pack || {};
  const names = (k.names && k.names.length) ? k.names : ['游荡兽'];
  const count = k.count || 2;
  const nf = ENEMY_FORMS.normal || FORM_FALLBACK.normal;
  const rosterIds = [];
  // 横向偏移前先确认落点可走；不可走则收拢到营地中心附近
  const offsets = [];
  for (let i = 0; i < count; i++) {
    let ox = (i - (count - 1) / 2) * 1.15;
    let oz = (i % 2 === 0 ? 0.4 : -0.4);
    let x = camp.x + ox;
    let z = camp.z + oz;
    if (state.terrain && !Terrain.isWalkable(state.terrain, x, z)) {
      ox *= 0.35;
      oz *= 0.35;
      x = camp.x + ox;
      z = camp.z + oz;
      if (!Terrain.isWalkable(state.terrain, x, z)) {
        x = camp.x;
        z = camp.z;
        ox = 0;
        oz = 0;
      }
    }
    offsets.push({ x, z });
  }
  for (let i = 0; i < count; i++) {
    const id = `${camp.id}_u${i}_${state.serial + 1}`;
    const { x, z } = offsets[i];
    const elite = i === 0 && !!k.eliteHpMul;
    const hpMul = elite ? (k.eliteHpMul || k.hpMul || 1) : (k.hpMul || 1);
    const atkMul = elite ? (k.eliteAtkMul || k.atkMul || 1) : (k.atkMul || 1);
    let affix = null;
    if (elite && Array.isArray(k.eliteAffix) && k.eliteAffix.length) {
      affix = k.eliteAffix[rand(state) < 0.5 ? 0 : 1] || k.eliteAffix[0];
    } else if (!elite && i === 0 && k.firstAffix) {
      affix = k.firstAffix;
    }
    const e = makeEnemy(id, x, z, elite ? Math.min(3, tier + 1) : tier, false, {
      name: elite ? (names[2] || names[0]) : names[i % names.length],
      campId: camp.id,
      neutralCamp: true,
      homeX: x,
      homeZ: z,
      leash: k.leash ?? 3.2,
      aggro: k.aggro ?? 7.2,
      // 刷经验主力：高于同阶主线小怪（pace-balance 下调）
      xp: campKillXp(tier, elite),
      gold: (elite ? (k.goldElite ?? 14) : (k.goldBase ?? 8)) + tier * (k.goldPerTier ?? 3),
      maxHp: Math.round(((nf.hp?.base ?? 28) + tier * (nf.hp?.perTier ?? 18)) * hpMul),
      atk: Math.round(((nf.atk?.base ?? 5) + tier * (nf.atk?.perTier ?? 2)) * atkMul),
      campAffix: affix,
    });
    e.hp = e.maxHp;
    if (camp.farmRoam) {
      e.maxHp = Math.round(e.maxHp * 1.05);
      e.hp = e.maxHp;
      e.farmPack = true;
    }
    const ax = e.campAffix ? CAMP_AFFIXES[e.campAffix] : null;
    if (ax) {
      if (ax.aspMul) e.asp = Math.round((e.asp || 20) * ax.aspMul);
      if (ax.defAdd) e.def = (e.def || 0) + ax.defAdd;
      if (ax.dmgKind) { e.dmgKind = ax.dmgKind; }
      if (ax.atkMul) e.atk = Math.round(e.atk * ax.atkMul);
      if (ax.suffix) e.name += ax.suffix;
    }
    Diff.scaleEnemyStats(e, state.difficulty, state.chapter);
    snapToWalkable(state, e, 8);
    state.enemies.push(e);
    rosterIds.push(id);
  }
  camp.rosterIds = rosterIds;
  camp.alive = true;
  camp.respawnAt = 0;
}

function pocketQuota(pocket, farmMode) {
  if (farmMode) {
    if (pocket.farmQuota) return pocket.farmQuota;
    const base = pocket.campQuota || { min: 1, max: 2 };
    const mul = BALANCE.farm.farmQuotaMul || 2;
    return {
      min: Math.max(1, Math.round((base.min | 0) * mul)),
      max: Math.max(1, Math.round((base.max | 0) * mul)),
    };
  }
  return pocket.campQuota || { min: 1, max: 2 };
}

function springCooldownTicks() {
  return Math.round((BALANCE.spring.cooldownSec || 90) * meta.tickRate);
}

function springWantCount(state) {
  return state.instanceCleared
    ? (BALANCE.spring.revisitCount | 0) || 5
    : (BALANCE.spring.firstClearCount | 0) || 3;
}

function sampleSpringFillPoints(state, avoid, need) {
  const out = [];
  const minCamp = 5;
  const camps = state.camps || [];
  for (const region of state.mapBlueprint?.regions || []) {
    const poly = region.poly;
    if (!poly?.length) continue;
    let minX = 1e9; let maxX = -1e9; let minZ = 1e9; let maxZ = -1e9;
    for (const [x, z] of poly) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    const step = 6;
    for (let x = Math.ceil(minX); x <= maxX && out.length < need; x += step) {
      for (let z = Math.ceil(minZ); z <= maxZ && out.length < need; z += step) {
        const px = x + 0.35;
        const pz = z + 0.35;
        if (!MapBp.pointInPoly(px, pz, poly)) continue;
        if (state.terrain && !Terrain.isWalkable(state.terrain, px, pz)) continue;
        const tile = state.terrain ? Terrain.tileAt(state.terrain, px, pz) : null;
        if (tile === Terrain.TILE.WATER || tile === Terrain.TILE.BLOCK) continue;
        let tooClose = false;
        for (const a of avoid) {
          if (Math.hypot(a.x - px, a.z - pz) < 5) { tooClose = true; break; }
        }
        if (tooClose) continue;
        for (const c of camps) {
          if (Math.hypot(c.x - px, c.z - pz) < minCamp) { tooClose = true; break; }
        }
        if (tooClose) continue;
        out.push({ id: `sp_auto_${region.id}_${out.length}`, x: px, z: pz });
      }
    }
  }
  return out;
}

/** 恢复泉水：hints + 空旷补点；首通 3 / 回访 5 */
function seedHealingSprings(state) {
  state.springs = [];
  if (!isFormalChapter(state.chapter) || !state.mapBlueprint) return;
  state.interactives = (state.interactives || []).filter((i) => i.type !== 'heal_spring');
  const want = springWantCount(state);
  const hints = state.mapBlueprint.springHints || [];
  const chosen = [];
  for (const h of hints) {
    if (chosen.length >= want) break;
    if (h.requireFlag && !state.flags?.[h.requireFlag] && !state.instanceCleared) continue;
    chosen.push({ id: h.id || `sp_hint_${chosen.length}`, x: h.x, z: h.z });
  }
  if (chosen.length < want) {
    chosen.push(...sampleSpringFillPoints(state, chosen, want - chosen.length));
  }
  const cd = springCooldownTicks();
  const heal = BALANCE.spring.healRatio ?? 0.35;
  const mana = BALANCE.spring.manaRatio ?? 0.35;
  for (const pt of chosen.slice(0, want)) {
    const spring = {
      id: pt.id,
      x: pt.x,
      z: pt.z,
      readyAt: 0,
      cooldownTicks: cd,
      healRatio: heal,
      manaRatio: mana,
    };
    state.springs.push(spring);
    state.interactives.push({
      id: pt.id,
      type: 'heal_spring',
      name: '恢复之泉',
      x: pt.x,
      z: pt.z,
      springId: pt.id,
    });
  }
  if (state.springs.length) {
    pushLog(state, `恢复之泉现身 · ${state.springs.length} 处`);
  }
}

export function useSpring(state, springId) {
  const spring = (state.springs || []).find((s) => s.id === springId)
    || (state.springs || []).find((s) => s.id === state.interactives?.find((i) => i.id === springId)?.springId);
  const it = (state.interactives || []).find((i) => i.id === springId || i.springId === springId);
  const target = spring || (it ? {
    id: it.id,
    x: it.x,
    z: it.z,
    readyAt: it.readyAt | 0,
    cooldownTicks: it.cooldownTicks || springCooldownTicks(),
    healRatio: BALANCE.spring.healRatio ?? 0.35,
    manaRatio: BALANCE.spring.manaRatio ?? 0.35,
  } : null);
  if (!target) { deny(state, '泉水不存在'); return false; }
  const tick = state.tick | 0;
  if (tick < (target.readyAt | 0)) {
    const left = Math.ceil(((target.readyAt | 0) - tick) / meta.tickRate);
    deny(state, `泉水冷却中 · 剩余 ${left} 秒`);
    return false;
  }
  const healR = target.healRatio ?? 0.35;
  const manaR = target.manaRatio ?? 0.35;
  for (const h of joinedHeroes(state)) {
    if (!h.alive && !h.downed) continue;
    if (h.downed) reviveHero(state, h, healR, '恢复之泉');
    else {
      h.hp = Math.min(h.maxHp, (h.hp || 0) + Math.round(h.maxHp * healR));
      h.mana = Math.min(h.maxMana || 0, (h.mana || 0) + Math.round((h.maxMana || 0) * manaR));
    }
  }
  const readyAt = tick + (target.cooldownTicks || springCooldownTicks());
  if (spring) spring.readyAt = readyAt;
  if (it) it.readyAt = readyAt;
  pushLog(state, '队伍在恢复之泉中涤荡伤势（血蓝 +35%）');
  event(state, 'heal_spring', target.x, target.z, { springId: target.id, readyAt });
  return true;
}

export function springReadyIn(state, springOrId) {
  const s = typeof springOrId === 'object'
    ? springOrId
    : (state.springs || []).find((x) => x.id === springOrId);
  if (!s) return 0;
  return Math.max(0, Math.ceil(((s.readyAt | 0) - (state.tick | 0)) / meta.tickRate));
}

function expandSpawnPoints(points, want, pocket, state) {
  const out = [...(points || [])];
  let guard = 40;
  while (out.length < want && guard-- > 0) {
    const base = points[Math.floor(rand(state) * Math.max(1, points.length))] || { x: pocket.x, z: pocket.z };
    const ang = rand(state) * Math.PI * 2;
    const rad = 1.2 + rand(state) * 2.8;
    out.push({ x: base.x + Math.cos(ang) * rad, z: base.z + Math.sin(ang) * rad });
  }
  return out;
}

/** 在 region poly 内网格采样可走空点（远离已有营） */
function sampleRoamCandidates(state, {
  grid = 14,
  minDist = 8,
  skipRegionIds = null,
} = {}) {
  const skip = skipRegionIds instanceof Set ? skipRegionIds : new Set(skipRegionIds || []);
  const existing = state.camps || [];
  const candidates = [];
  for (const region of state.mapBlueprint?.regions || []) {
    if (skip.has(region.id)) continue;
    const poly = region.poly;
    if (!poly?.length) continue;
    let minX = 1e9; let maxX = -1e9; let minZ = 1e9; let maxZ = -1e9;
    for (const [x, z] of poly) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    for (let x = Math.ceil(minX); x <= maxX; x += grid) {
      for (let z = Math.ceil(minZ); z <= maxZ; z += grid) {
        const px = x + 0.5;
        const pz = z + 0.5;
        if (!MapBp.pointInPoly(px, pz, poly)) continue;
        if (state.terrain && !Terrain.isWalkable(state.terrain, px, pz)) continue;
        const tile = state.terrain ? Terrain.tileAt(state.terrain, px, pz) : null;
        if (tile === Terrain.TILE.WATER || tile === Terrain.TILE.BLOCK) continue;
        let nearCamp = false;
        for (const c of existing) {
          if (Math.hypot(c.x - px, c.z - pz) < minDist) { nearCamp = true; break; }
        }
        if (nearCamp) continue;
        candidates.push({ regionId: region.id, x: px, z: pz });
      }
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }
  return candidates;
}

function pushRoamCamp(state, pt, roamIdx, {
  idPrefix = 'farm_roam',
  pocketPrefix = 'farm',
  cdMul = 1,
  pauseR = 6.5,
} = {}) {
  const kind = 'pack';
  const camp = {
    id: `${idPrefix}_${pt.regionId}_${roamIdx}`,
    pocketId: `${pocketPrefix}_${pt.regionId}`,
    regionId: pt.regionId,
    kind,
    farmRoam: true,
    tier: campTierForChapter(state.chapter, kind),
    x: pt.x,
    z: pt.z,
    cell: Stream.cellKey(pt.x, pt.z),
    pauseR,
    cooldownMin: Math.round(45 * meta.tickRate * Diff.campCooldownMul(state.difficulty) * cdMul),
    cooldownMax: Math.round(90 * meta.tickRate * Diff.campCooldownMul(state.difficulty) * cdMul),
    rosterIds: [],
    alive: false,
    hydrated: false,
    respawnAt: 0,
  };
  state.camps.push(camp);
  return camp;
}

/** 首通离线补点：跳过开章区，避免 S1 被淹没；填西北/东南等扩区真空 */
function seedFirstPassRoamCamps(state, pocketCount = 0) {
  if (state.instanceCleared || !state.mapBlueprint) return;
  const startId = state.mapBlueprint.stages?.[0]?.openRegions?.[0];
  const skip = startId ? new Set([startId]) : new Set();
  const grid = BALANCE.farm.firstPassRoamGrid || 16;
  const minDist = BALANCE.farm.firstPassRoamMinCampDist || 10;
  const bonus = BALANCE.farm.firstPassRoamBonus | 0 || 12;
  const hardCap = (pocketCount || state.camps.length) + bonus;
  const candidates = sampleRoamCandidates(state, { grid, minDist, skipRegionIds: skip });
  let roamIdx = 0;
  for (const pt of candidates) {
    if (state.camps.length >= hardCap) break;
    pushRoamCamp(state, pt, roamIdx++, {
      idPrefix: 'ambient_roam',
      pocketPrefix: 'ambient',
      cdMul: 1,
      pauseR: 7,
    });
  }
}

/** 回访空域补点：region poly 内网格采样，远离已有营；总量受 revisitTargetMul 封顶 */
function seedFarmRoamCamps(state, pocketCountBeforeRoam = 0) {
  if (!state.instanceCleared || !state.mapBlueprint) return;
  const grid = BALANCE.farm.farmRoamGrid || 14;
  const minDist = BALANCE.farm.farmRoamMinCampDist || 8;
  const targetMul = BALANCE.farm.revisitTargetMul || 2.4;
  // 以「首通大致营数」估算：回访口袋已约 ×2，再补漫游到总量封顶
  const firstPassEstimate = Math.max(8, Math.round((pocketCountBeforeRoam || state.camps.length) / (BALANCE.farm.farmQuotaMul || 2)));
  const hardCap = Math.max(firstPassEstimate + 8, Math.round(firstPassEstimate * targetMul));
  const candidates = sampleRoamCandidates(state, { grid, minDist });
  let roamIdx = 0;
  const cdMul = BALANCE.farm.revisitCampCdMul || 0.85;
  for (const pt of candidates) {
    if (state.camps.length >= hardCap) break;
    pushRoamCamp(state, pt, roamIdx++, { cdMul });
  }
}

/** 正式章：侧袋中立群落 + 主线压力上调（群落先挂锚点，由流式 hydrate） */
function seedNeutralCamps(state) {
  state.camps = [];
  if (!isFormalChapter(state.chapter) || !state.mapBlueprint) return;
  const pressure = !state.instanceCleared;
  const farmMode = !!state.instanceCleared;
  if (pressure) {
    for (const e of state.enemies) {
      if (!e || e.visualTest || e.neutralCamp) continue;
      const gnoll = !!e.gnoll || String(e.id || '').startsWith('gn');
      let mulHp = e.boss ? 1.4 : 1.28;
      if (gnoll && !e.boss) mulHp *= (BALANCE.s1.gnollHpMul || 1);
      const mulAtk = e.boss ? 1.28 : 1.22;
      e.maxHp = Math.round((e.maxHp || e.hp) * mulHp);
      e.hp = e.maxHp;
      e.atk = Math.round((e.atk || 5) * mulAtk);
      e.aggro = (e.aggro || 8) + (e.boss ? 2 : 1.2);
      e.xp = Math.round((e.xp || 10) * (BALANCE.xp.pressureXpMul || 1.05));
    }
  } else {
    // 回访：不再削弱主线怪；略抬农场漫游强度在 hydrate 时处理
    for (const e of state.enemies) {
      if (!e || e.visualTest || e.neutralCamp || e.boss) continue;
      e.maxHp = Math.round((e.maxHp || e.hp) * 1.0);
      e.hp = e.maxHp;
      e.atk = Math.round((e.atk || 5) * 1.0);
    }
  }

  const pockets = state.mapBlueprint.sidePockets || [];
  const cdMul = farmMode ? (BALANCE.farm.revisitCampCdMul || 0.85) : 1;
  for (const pocket of pockets) {
    const quota = pocketQuota(pocket, farmMode);
    let points = (pocket.spawnPoints && pocket.spawnPoints.length)
      ? pocket.spawnPoints
      : [{ x: pocket.x, z: pocket.z }];
    const want = Math.max(quota.min | 0, Math.min(quota.max | 0, Math.max(points.length, quota.max | 0)));
    if (farmMode && points.length < want) {
      points = expandSpawnPoints(points, want, pocket, state);
    }
    const n = Math.min(points.length, Math.max(quota.min | 0,
      (quota.min | 0) + Math.floor(rand(state) * ((quota.max | 0) - (quota.min | 0) + 1))));
    const chosen = pickCampPoints(points, Math.min(want, Math.max(n, quota.min | 0)), state);
    let pi = 0;
    for (const pt of chosen) {
      const kind = campKindForPocket(pocket, state);
      const camp = {
        id: `${pocket.id}_${pi++}`,
        pocketId: pocket.id,
        regionId: pocket.region,
        kind,
        tier: campTierForChapter(state.chapter, kind),
        x: pt.x,
        z: pt.z,
        cell: Stream.cellKey(pt.x, pt.z),
        pauseR: 7.5,
        cooldownMin: Math.round(45 * meta.tickRate * Diff.campCooldownMul(state.difficulty) * cdMul),
        cooldownMax: Math.round(90 * meta.tickRate * Diff.campCooldownMul(state.difficulty) * cdMul),
        rosterIds: [],
        alive: false,
        hydrated: false,
        respawnAt: 0,
      };
      // 不立刻刷满图：由 tickStreaming hydrate 邻域
      state.camps.push(camp);
    }
  }
  const pocketCount = state.camps.length;
  if (farmMode) seedFarmRoamCamps(state, pocketCount);
  else seedFirstPassRoamCamps(state, pocketCount);
  initStreaming(state);
  tickStreaming(state, { force: true, skipQuestSync: true });
  const liveCamps = state.camps.filter((c) => c.hydrated).length;
  if (state.camps.length) {
    pushLog(state, farmMode
      ? `回访战场加密 · 锚点 ${state.camps.length} · 近处苏醒 ${liveCamps}`
      : `侧翼兽群潜伏 · 锚点 ${state.camps.length} · 近处苏醒 ${liveCamps}`);
  }
}

function initStreaming(state) {
  const bud = Stream.budgetFor(state);
  state.stream = {
    cellSize: Stream.CELL,
    activeKeys: [],
    warmKeys: [],
    pinKeys: [],
    enemySoft: bud.enemySoft,
    enemyHard: bud.enemyHard,
    lastTick: -999,
  };
}

function campInCombat(state, camp) {
  if (playerNearCamp(state, camp)) return true;
  for (const id of camp.rosterIds || []) {
    const e = state.enemies.find((x) => x.id === id);
    if (e?.alive && (e.focusId || e.targetId)) return true;
  }
  return false;
}

function foldCamp(state, camp) {
  if (!camp?.hydrated) return false;
  if (campInCombat(state, camp)) {
    camp.inCombat = true;
    return false;
  }
  camp.inCombat = false;
  state.enemies = (state.enemies || []).filter((e) => e.campId !== camp.id);
  camp.rosterIds = [];
  camp.hydrated = false;
  camp.alive = false;
  // 折叠后稍后再聚，避免瞬移贴脸
  if (!camp.respawnAt || camp.respawnAt < state.tick) {
    camp.respawnAt = state.tick + Math.round(8 * meta.tickRate);
  }
  return true;
}

function hydrateCamp(state, camp) {
  if (!camp || camp.hydrated) return;
  camp.hydrated = true;
  camp.cell = Stream.cellKey(camp.x, camp.z);
  if (camp.alive) return;
  if (camp.respawnAt && state.tick < camp.respawnAt) return;
  state.enemies = (state.enemies || []).filter((e) => !(e.campId === camp.id && !e.alive));
  spawnCampRoster(state, camp);
}

/** W0：按队长邻域 + 任务 pin 注水/折叠群落，并硬顶活跃敌人 */
function tickStreaming(state, opts = {}) {
  if (!isFormalChapter(state.chapter) || !state.camps?.length) return;
  if (!state.stream) initStreaming(state);
  const force = !!opts.force;
  if (!force && state.tick - (state.stream.lastTick || 0) < Stream.TICK_PERIOD) return;
  state.stream.lastTick = state.tick | 0;

  if (!opts.skipQuestSync) syncQuest(state);
  const pinKeys = Stream.collectPinKeys(state);
  const activeKeys = Stream.gatherRingKeys(state, Stream.ACTIVE_R, pinKeys);
  const warmKeys = Stream.gatherRingKeys(state, Stream.WARM_R, pinKeys);
  state.stream.pinKeys = [...pinKeys];
  state.stream.activeKeys = [...activeKeys];
  state.stream.warmKeys = [...warmKeys];
  const bud = Stream.budgetFor(state);
  state.stream.enemySoft = bud.enemySoft;
  state.stream.enemyHard = bud.enemyHard;

  const lead = Stream.leaderXZ(state);

  // 先折叠出环营，给队长邻域腾预算
  {
    const foldCandidates = [];
    for (const camp of state.camps) {
      camp.cell = camp.cell || Stream.cellKey(camp.x, camp.z);
      if (!camp.hydrated) continue;
      if (activeKeys.has(camp.cell) || pinKeys.has(camp.cell)) continue;
      if (campInCombat(state, camp)) continue;
      const d = Math.hypot(camp.x - lead.x, camp.z - lead.z);
      foldCandidates.push({ camp, d });
    }
    foldCandidates.sort((a, b) => b.d - a.d);
    for (const row of foldCandidates) foldCamp(state, row.camp);
  }

  // 注水：激活环 / pin；近处优先
  {
    const wantList = [];
    for (const camp of state.camps) {
      camp.cell = camp.cell || Stream.cellKey(camp.x, camp.z);
      if (!activeKeys.has(camp.cell) && !pinKeys.has(camp.cell)) continue;
      wantList.push({
        camp,
        pin: pinKeys.has(camp.cell),
        d: Math.hypot(camp.x - lead.x, camp.z - lead.z),
      });
    }
    wantList.sort((a, b) => (b.pin - a.pin) || (a.d - b.d));
    for (const row of wantList) hydrateCamp(state, row.camp);
  }

  // 硬顶：拆最远未交战（可拆激活环内）
  let guard = 12;
  while (Stream.countLiveEnemies(state) > bud.enemyHard && guard-- > 0) {
    let best = null;
    let bestD = -1;
    for (const camp of state.camps) {
      if (!camp.hydrated) continue;
      if (campInCombat(state, camp)) continue;
      if (pinKeys.has(camp.cell) && Stream.countLiveEnemies(state) <= bud.enemyHard + 4) continue;
      const d = Math.hypot(camp.x - lead.x, camp.z - lead.z);
      if (d > bestD) { bestD = d; best = camp; }
    }
    if (!best || !foldCamp(state, best)) break;
  }

  // 软顶：优先拆激活环内较远未交战营（W3 加密后同环可能超软顶）
  guard = 10;
  while (Stream.countLiveEnemies(state) > bud.enemySoft && guard-- > 0) {
    let best = null;
    let bestD = -1;
    for (const camp of state.camps) {
      if (!camp.hydrated) continue;
      if (campInCombat(state, camp)) continue;
      if (pinKeys.has(camp.cell)) continue;
      const d = Math.hypot(camp.x - lead.x, camp.z - lead.z);
      // 保留队长身边最近的一营
      if (d < 6) continue;
      if (d > bestD) { bestD = d; best = camp; }
    }
    if (!best || !foldCamp(state, best)) break;
  }

  // 建筑 props：暖环可见标记（供客户端裁剪）
  for (const p of state.props || []) {
    if (p.x == null) continue;
    p.streamWarm = warmKeys.has(Stream.cellKey(p.x, p.z));
    p.streamActive = activeKeys.has(Stream.cellKey(p.x, p.z));
  }
}

function campRosterAlive(state, camp) {
  return (camp.rosterIds || []).some((id) => {
    const e = state.enemies.find((x) => x.id === id);
    return e && e.alive;
  });
}

function playerNearCamp(state, camp) {
  const r = camp.pauseR || 7.5;
  return joinedHeroes(state).some((h) => dist(h, camp) < r);
}

function bossDomainActive(state) {
  const boss = state.enemies.find((e) => e.boss && e.alive);
  if (!boss) return false;
  return joinedHeroes(state).some((h) => dist(h, boss) < 14);
}

function tickNeutralCamps(state) {
  if (!state.camps?.length) return;
  if (state.result || Cut.active(state) || state.dialogue || state.cutscene) return;
  if (bossDomainActive(state)) return;
  for (const camp of state.camps) {
    // 流式未注水：不刷新、不占预算
    if (!camp.hydrated) continue;
    if (camp.alive) {
      if (!campRosterAlive(state, camp)) {
        camp.alive = false;
        camp.clearedOnce = true;
        markCampRevealed(state, camp);
        const span = camp.cooldownMax - camp.cooldownMin;
        camp.respawnAt = state.tick + camp.cooldownMin + Math.floor(rand(state) * Math.max(1, span));
        pushLog(state, '侧翼群落已清空…兽群将再度聚集');
        if (!state._metaProfile) state._metaProfile = {};
        state._metaProfile = Ach.bumpStat(state._metaProfile, 'campsCleared', 1);
        syncAchievements(state);
      } else {
        camp.inCombat = campInCombat(state, camp);
        if (camp.inCombat) markCampRevealed(state, camp);
      }
      continue;
    }
    if (playerNearCamp(state, camp)) {
      // 玩家在半径内：冻结冷却
      camp.respawnAt = Math.max(camp.respawnAt || 0, state.tick + 1);
      continue;
    }
    if (state.tick >= (camp.respawnAt || 0)) {
      // 清掉旧尸体记录后重生
      state.enemies = state.enemies.filter((e) => !(e.campId === camp.id && !e.alive));
      spawnCampRoster(state, camp);
      event(state, 'spawn', camp.x, camp.z, { camp: camp.id });
    }
  }
}

/** 第一章角落：四类动画视觉测试假人（高血低伤，仅观感） */
function makeAnimVisDummies() {
  // 村庄北侧：步行四类 + 狼骑近战/法师
  const pad = [
    { id: 'vis_melee', specId: 'vis_melee', name: '测·战士', x: 2.5, z: 33.5 },
    { id: 'vis_caster', specId: 'vis_caster', name: '测·法师', x: 5.8, z: 33.5 },
    { id: 'vis_quad', specId: 'vis_quad', name: '测·多足', x: 9.1, z: 33.5 },
    { id: 'vis_soft', specId: 'vis_soft', name: '测·软体', x: 12.4, z: 33.5 },
    { id: 'vis_wolf_melee', specId: 'vis_wolf_melee', name: '测·狼骑近战', x: 4.0, z: 31.2 },
    { id: 'vis_wolf_caster', specId: 'vis_wolf_caster', name: '测·狼骑法师', x: 8.5, z: 31.2 },
  ];
  return pad.map((d) => makeEnemy(d.id, d.x, d.z, 1, false, {
    name: d.name,
    specId: d.specId,
    maxHp: 2500,
    hp: 2500,
    atk: 1,
    def: 0,
    asp: 14,
    armor: 'unarmored',
    gold: 0,
    xp: 0,
    aggro: 14,
    visualTest: true,
  }));
}

function isLabChapter(ch) { return ch === 'lab'; }
function isFormalChapter1(ch) { return ch === 1; }
function isFormalChapter2(ch) { return ch === 2; }
function isFormalChapter3(ch) { return ch === 3; }
function isFormalChapter4(ch) { return ch === 4; }
function isFormalChapter(ch) {
  return isFormalChapter1(ch) || isFormalChapter2(ch)
    || isFormalChapter3(ch) || isFormalChapter4(ch);
}
const DEFAULT_MAP = { W: 48, H: 36 };

function formalBlueprint(ch) {
  let raw = null;
  if (isFormalChapter1(ch)) raw = FORMAL_CH1;
  else if (isFormalChapter2(ch)) raw = FORMAL_CH2;
  else if (isFormalChapter3(ch)) raw = FORMAL_CH3;
  else if (isFormalChapter4(ch)) raw = FORMAL_CH4;
  if (!raw) return null;
  return MapBp.scaleBlueprint(raw);
}

/** 按章节蓝图切换逻辑地图尺寸（Lab 保持默认） */
function applyMapSizeForChapter(ch) {
  if (isLabChapter(ch)) {
    config.W = DEFAULT_MAP.W;
    config.H = DEFAULT_MAP.H;
    return;
  }
  const bp = formalBlueprint(ch);
  config.W = bp?.size?.W || DEFAULT_MAP.W;
  config.H = bp?.size?.H || DEFAULT_MAP.H;
}

function chapterMap(ch) {
  const interactives = [];
  const pickups = [];
  const enemies = [];
  const props = [];
  let blueprint = null;
  // 必须用 expandS 缩放后的蓝图：地图尺寸、悬崖、群落锚点同一坐标系
  if (isFormalChapter(ch)) {
    const bp = formalBlueprint(ch);
    let built = MapBp.buildChapterMap(bp, { makeEnemy });
    // W2：种族枢纽（蓝图坐标 × expandS）
    built = RaceHub.injectChapterHubs(built, ch, bp._scaledS || MapBp.MAP_EXPAND_S);
    return { ...built, blueprint: bp };
  }
  if (isLabChapter(ch)) {
    interactives.push(
      { id: 'chest1', type: 'chest', x: 5, z: 24, opened: false, loot: ['potion', 'cloth_boots'] },
      { id: 'chest2', type: 'chest', x: 14, z: 20, opened: false, loot: ['wood_shield', 'agi_book'] },
      { id: 'priest', type: 'npc', x: 7, z: 30, name: '村庄牧师', talk: 'heal' },
      { id: 'tower', type: 'tower', x: 18, z: 26, repaired: false },
      { id: 'dock', type: 'dock', x: 25, z: 18, name: '河畔船坞', repaired: false },
      { id: 'forge', type: 'forge', x: 11, z: 29, name: '铁匠铺' },
      { id: 'shop', type: 'shop', x: 13, z: 31, name: '补给商' },
    );
    pickups.push(
      { id: 'p_iron', item: 'iron_ore', x: 22, z: 17 },
      { id: 'p_rune', item: 'speed_rune', x: 22, z: 22 },
    );
    enemies.push(
      // 建筑展示场占南岸 (2–23,1–14)，敌群略北移避开
      makeEnemy('e1', 12, 22, 1), makeEnemy('e2', 16, 20, 1), makeEnemy('e3', 6, 19, 1),
      makeEnemy('e4', 20, 17, 2), makeEnemy('e5', 3, 17, 2),
      makeEnemy('boss1', 24, 16, 2, true),
      makeEnemy('isle1', 39, 15, 2), makeEnemy('isle2', 41, 17, 2),
      makeEnemy('isle_boss', 40, 16, 3, true),
      ...makeAnimVisDummies(),
    );
    // 孤岛头目改名
    const ib = enemies.find((e) => e.id === 'isle_boss');
    if (ib) { ib.name = '孤岛守卫'; ib.gold = 28; ib.xp = 45; }
    props.push(
      { id: 'hut', type: 'building', kitId: 'hut', x: 9, z: 31 },
      { id: 'wall', type: 'wall', kitId: 'wall', x: 26, z: 20 },
      ...makeBuildingGalleryProps(),
    );
  }
  return { interactives, pickups, enemies, props, blueprint: null };
}

const QUEST_STEPS_LAB = [
    { key: 'gold', id: 'q_gold', text: '收集 40 金币（击杀/开箱）' },
    { key: 'kane', id: 'q_kane', text: '前往北方与神秘锤卫会合' },
    { key: 'boss1', id: 'q_boss1', text: '与凯恩一同击败血色头目' },
    { key: 'dock', id: 'q_dock', text: '修理河畔船坞，获得小船' },
    { key: 'gem', id: 'q_gem', text: '乘船前往孤岛，击败守卫取得神秘宝石' },
    { key: 'tower', id: 'q_tower', text: '靠近哨塔按 E 修复' },
    { key: 'advance', id: 'q_ch1done', text: '章节完成 — 准备进入前线' },
];

const QUEST_STEPS_FORMAL_1 = [
  { key: 'mayorTalk', id: 'q_mayor', text: '向村长打听暮村异变' },
  { key: 'gnollsCleared', id: 'q_gnolls', text: '清缴村口豺狼人（3）' },
  { key: 'gateKey', id: 'q_key', text: '取回被抢的北门钥匙' },
  { key: 'gateOpen', id: 'q_gate', text: '打开镇北木门' },
  { key: 'shoreCleared', id: 'q_shore', text: '肃清磨坊岸游荡兽群' },
  { key: 'dock', id: 'q_dock', text: '收集 6 木修船坞' },
  { key: 'landedFord', id: 'q_ford', text: '乘船抵达东岸渡口' },
  { key: 'kane', id: 'q_kane', text: '与锤卫凯恩会合' },
  { key: 'gotExplosives', id: 'q_boom', text: '取得渡口炸药箱' },
  { key: 'rockCleared', id: 'q_rock', text: '炸开北径落石堆' },
  { key: 'boss1', id: 'q_boss', text: '击败血色先锋' },
  { key: 'ch1Done', id: 'q_done', text: '拾取血契残页 — 章末结算' },
];

const QUEST_STEPS_FORMAL_2 = [
  { key: 'quartermasterTalk', id: 'q_qm', text: '向军需官报到' },
  { key: 'harassCleared', id: 'q_harass', text: '清缴西侧骚扰（3）' },
  { key: 'gotEmber', id: 'q_ember', text: '取得营火火种' },
  { key: 'fogCleared', id: 'q_fog', text: '点燃烽火驱散浓雾' },
  { key: 'craftsmanMet', id: 'q_craftman', text: '与桥工会合' },
  { key: 'bridgeFixed', id: 'q_bridge', text: '修复吊桥绞盘' },
  { key: 'runes3', id: 'q_runes', text: '收集 3 枚符文石' },
  { key: 'sealOpen', id: 'q_seal', text: '开启法阵门' },
  { key: 'orin', id: 'q_orin', text: '与法师奥林会合' },
  { key: 'survive', id: 'q_wave', text: '守住传送门 8 秒' },
  { key: 'boss2', id: 'q_boss2', text: '击败峡谷领主' },
  { key: 'ch2Done', id: 'q_done2', text: '夜戍落幕 — 章末结算' },
];

const QUEST_STEPS_FORMAL_3 = [
  { key: 'foremanTalk', id: 'q_foreman', text: '向矿镇工头打听竖井' },
  { key: 'rustCleared', id: 'q_rust', text: '清缴锈蚀鼠群（3）' },
  { key: 'gotGear', id: 'q_gear', text: '取得升降齿轮' },
  { key: 'elevatorOpen', id: 'q_elev', text: '修复竖井升降闸' },
  { key: 'sludgeCleared', id: 'q_sludge', text: '肃清矿道淤怪（3）' },
  { key: 'floodDrained', id: 'q_flood', text: '启动抽水泵排干淹水' },
  { key: 'minerMet', id: 'q_miner', text: '与被困矿工会合' },
  { key: 'cageKey', id: 'q_cagekey', text: '夺取牢门钥匙' },
  { key: 'cageOpen', id: 'q_cage', text: '打开人质牢门' },
  { key: 'hostageFreed', id: 'q_hostage', text: '确认人质获救' },
  { key: 'boss3', id: 'q_boss3', text: '击败矿脉监工' },
  { key: 'ch3Done', id: 'q_done3', text: '矿脉肃清 — 章末结算' },
];

const QUEST_STEPS_FORMAL_4 = [
  { key: 'acolyteTalk', id: 'q_acolyte', text: '向叛逃侍僧打听祭坛' },
  { key: 'outerCleared', id: 'q_outer', text: '清缴外廊守卫（3）' },
  { key: 'moatOpen', id: 'q_moat', text: '开启护城河水闸' },
  { key: 'leftMark', id: 'q_markL', text: '取得左翼印记' },
  { key: 'rightMark', id: 'q_markR', text: '取得右翼印记' },
  { key: 'sanctumOpen', id: 'q_sanctum', text: '以双印开启血门' },
  { key: 'boss4', id: 'q_boss4', text: '击败猩红祭主' },
  { key: 'ch4Done', id: 'q_done4', text: '祭坛崩落 — 战役终章结算' },
];

const QUEST_STEPS = {
  lab: QUEST_STEPS_LAB,
  1: QUEST_STEPS_FORMAL_1,
  2: QUEST_STEPS_FORMAL_2,
  3: QUEST_STEPS_FORMAL_3,
  4: QUEST_STEPS_FORMAL_4,
};

function flagDone(flags, key, ch) {
  const formal1Map = {
    mayorTalk: 'mayorTalk', gnollsCleared: 'gnollsCleared', gateKey: 'gateKey', gateOpen: 'gateOpen',
    shoreCleared: 'shoreCleared', dock: 'dockOk', landedFord: 'landedFord', kane: 'kaneJoined',
    gotExplosives: 'gotExplosives', rockCleared: 'rockCleared', boss1: 'boss1', ch1Done: 'ch1Done',
  };
  if (isFormalChapter1(ch) && formal1Map[key]) return !!flags[formal1Map[key]];
  const formal2Map = {
    quartermasterTalk: 'quartermasterTalk', harassCleared: 'harassCleared', gotEmber: 'gotEmber',
    fogCleared: 'fogCleared', craftsmanMet: 'craftsmanMet', bridgeFixed: 'bridgeFixed',
    runes3: 'runes3', sealOpen: 'sealOpen', orin: 'orinJoined', survive: 'survive',
    boss2: 'boss2', ch2Done: 'ch2Done',
  };
  if (isFormalChapter2(ch) && formal2Map[key]) return !!flags[formal2Map[key]];
  const formal3Map = {
    foremanTalk: 'foremanTalk', rustCleared: 'rustCleared', gotGear: 'gotGear',
    elevatorOpen: 'elevatorOpen', sludgeCleared: 'sludgeCleared', floodDrained: 'floodDrained',
    minerMet: 'minerMet', cageKey: 'cageKey', cageOpen: 'cageOpen',
    hostageFreed: 'hostageFreed', boss3: 'boss3', ch3Done: 'ch3Done',
  };
  if (isFormalChapter3(ch) && formal3Map[key]) return !!flags[formal3Map[key]];
  const formal4Map = {
    acolyteTalk: 'acolyteTalk', outerCleared: 'outerCleared', moatOpen: 'moatOpen',
    leftMark: 'leftMark', rightMark: 'rightMark', sanctumOpen: 'sanctumOpen',
    boss4: 'boss4', ch4Done: 'ch4Done',
  };
  if (isFormalChapter4(ch) && formal4Map[key]) return !!flags[formal4Map[key]];
  const map = {
    gold: 'goldOk', kane: 'kaneJoined', boss1: 'boss1', dock: 'dockOk', gem: 'islandGem',
    tower: 'tower', craft: 'crafted', orin: 'orinJoined', survive: 'survive', boss2: 'boss2',
  };
  if (key === 'advance') return !!flags.tower && !!flags.islandGem;
  if (key === 'win') return !!flags.boss2;
  if (key === 'ch1Done') return !!flags.ch1Done;
  if (key === 'ch2Done') return !!flags.ch2Done;
  if (key === 'ch3Done') return !!flags.ch3Done;
  if (key === 'ch4Done') return !!flags.ch4Done;
  return !!(flags[map[key]] || flags[key]);
}

function questFor(ch, flags) {
  const steps = QUEST_STEPS[ch] || QUEST_STEPS.lab;
  for (const s of steps) {
    if (!flagDone(flags, s.key, ch)) return { ...s };
  }
  return { ...(steps.at(-1) || { id: 'q_win', text: '完成', key: 'win' }) };
}

export function buildQuestLog(state) {
  const steps = QUEST_STEPS[state.chapter] || [];
  const cur = state.quest?.key;
  const main = steps.map((s) => ({
    id: s.id,
    key: s.key,
    section: 'main',
    text: s.text,
    status: flagDone(state.flags, s.key, state.chapter) ? 'done' : (s.key === cur ? 'current' : 'todo'),
  }));
  const rows = [...main];
  const active = state.contracts?.active;
  if (active && active.status !== 'done') {
    const left = Math.max(0, (active.need | 0) - (active.progress | 0));
    const timer = active.deadline && state.tick < active.deadline
      ? ` · 剩${Math.max(1, Math.ceil((active.deadline - state.tick) / meta.tickRate))}s`
      : '';
    rows.push({
      id: active.id,
      key: 'contract',
      section: 'contract',
      text: `${Contract.offerBlurb(active, state.mapBlueprint)}（${active.progress | 0}/${active.need}${timer}）`,
      status: active.status === 'ready' ? 'current' : 'current',
    });
  } else if (active?.status === 'done') {
    rows.push({
      id: active.id,
      key: 'contract',
      section: 'contract',
      text: `${active.title} · 已完成（回契约板交令）`,
      status: 'done',
    });
  }
  const cdef = Challenge.defForChapter(state.chapter);
  if (cdef && isFormalChapter(state.chapter)) {
    const unlocked = Challenge.isUnlocked(state, cdef);
    const fighting = state.enemies?.some((e) => e.alive && e.challengeBoss);
    const done = !!state.flags?.[cdef.doneFlag];
    rows.push({
      id: `challenge_${cdef.id}`,
      key: 'challenge',
      section: 'challenge',
      text: fighting
        ? `挑战进行中：${cdef.name}`
        : done
          ? `挑战·${cdef.name}（可再战）`
          : unlocked
            ? `挑战门已解封：${cdef.name}`
            : `挑战门封印中（先击败主线头目）`,
      status: fighting ? 'current' : done ? 'done' : unlocked ? 'todo' : 'todo',
    });
  }
  rows.push(...SideQuest.journalRows(state));
  return rows;
}

function ensureContracts(state) {
  if (!state.contracts) {
    state.contracts = {
      boardOffers: [],
      active: null,
      history: state._metaProfile?.recentSideHistory || [],
      boardCdUntil: 0,
      fogUntil: 0,
    };
  }
  return state.contracts;
}

function clearContractWorldProps(state) {
  state.interactives = (state.interactives || []).filter((i) => i.type !== 'contract_totem');
  state.enemies = (state.enemies || []).filter((e) => !e.contractSpawn);
}

function spawnContractContent(state, offer) {
  if (!offer) return;
  clearContractWorldProps(state);
  if (offer.objective === 'destroy_totem') {
    state.interactives.push({
      id: `totem_${offer.id}`,
      type: 'contract_totem',
      name: '血契图腾',
      x: offer.x,
      z: offer.z,
      contractId: offer.id,
      hp: 3,
    });
  }
  if (offer.objective === 'kill_count' || offer.objective === 'kill_elite') {
    const n = offer.objective === 'kill_elite' ? 1 : Math.min(offer.need | 0, 5);
    for (let i = 0; i < n; i++) {
      const elite = offer.objective === 'kill_elite';
      const id = `ctr_e_${offer.id}_${i}`;
      const ox = offer.x + (i - (n - 1) / 2) * 1.1;
      const oz = offer.z + (i % 2 ? 0.5 : -0.4);
      const tier = Math.min(3, 1 + (typeof state.chapter === 'number' ? state.chapter : 1));
      const e = makeEnemy(id, ox, oz, elite ? Math.min(3, tier + 1) : tier, false, {
        name: elite ? '契约精英' : '契约魔物',
        neutralCamp: true,
        contractSpawn: true,
        contractId: offer.id,
        campAffix: elite ? 'haste' : null,
        homeX: ox,
        homeZ: oz,
        leash: 6,
        xp: 16 + tier * 6,
        gold: 8 + tier * 2,
        maxHp: Math.round((30 + tier * 16) * (offer.objective === 'kill_elite' ? 1.6 : 1.15)),
        atk: Math.round((5 + tier * 2) * (offer.objective === 'kill_elite' ? 1.3 : 1.1)),
      });
      e.hp = e.maxHp;
      if (e.campAffix === 'haste') { e.asp = Math.round((e.asp || 20) * 1.25); e.name += '·迅'; }
      Diff.scaleEnemyStats(e, state.difficulty, state.chapter);
      state.enemies.push(e);
    }
  }
}

function refreshBoardOffers(state, force = false) {
  const c = ensureContracts(state);
  if (!isFormalChapter(state.chapter)) return;
  if (!force && state.tick < (c.boardCdUntil || 0) && c.boardOffers.length) return;
  const offers = [];
  const hist = [...(c.history || [])];
  const blocked = SideQuest.blockedPockets(state);
  const suppress = SideQuest.suppressedContractTemplates(state);
  for (let i = 0; i < 2; i++) {
    let offer = null;
    for (let tryN = 0; tryN < 8; tryN++) {
      const cand = Contract.generateOffer(state, MapBp, () => rand(state), hist, { suppressTemplates: suppress });
      if (!cand) break;
      // W4：与进行中种族/插入支线口袋去重
      if (cand.pocketId && blocked.has(cand.pocketId)) continue;
      if (offers.some((o) => o.objective === cand.objective && o.regionId === cand.regionId)) continue;
      if (offers.some((o) => o.pocketId && cand.pocketId && o.pocketId === cand.pocketId)) continue;
      offer = cand;
      break;
    }
    if (!offer) break;
    offers.push(offer);
    hist.push({
      templateId: offer.templateId,
      objective: offer.objective,
      regionId: offer.regionId,
      pocketId: offer.pocketId,
      complication: offer.complication,
    });
  }
  c.boardOffers = offers;
  c.boardCdUntil = state.tick + 40 * meta.tickRate;
}

function seedContractBoard(state) {
  if (!isFormalChapter(state.chapter)) {
    state.contracts = null;
    return;
  }
  const c = ensureContracts(state);
  c.active = null;
  clearContractWorldProps(state);
  const pos = oathstonePos(state);
  const existing = state.interactives.find((i) => i.type === 'contract_board');
  if (!existing) {
    state.interactives.push({
      id: 'contract_board',
      type: 'contract_board',
      name: '血契契约板',
      x: pos.x + 1.6,
      z: pos.z + 0.4,
    });
  } else {
    existing.x = pos.x + 1.6;
    existing.z = pos.z + 0.4;
  }
  refreshBoardOffers(state, true);
}

function acceptContract(state, offerId) {
  const c = ensureContracts(state);
  if (c.active && c.active.status !== 'done') {
    deny(state, '已有进行中的契约，先完成或放弃');
    return false;
  }
  const offer = (c.boardOffers || []).find((o) => o.id === offerId);
  if (!offer) {
    deny(state, '该契约已过期或已被接取，请刷新');
    return false;
  }
  c.active = {
    ...offer,
    status: 'active',
    progress: 0,
    acceptedAt: state.tick,
    deadline: offer.timerSec ? state.tick + offer.timerSec * meta.tickRate : 0,
  };
  c.boardOffers = (c.boardOffers || []).filter((o) => o.id !== offerId);
  c.history = [...(c.history || []), {
    templateId: offer.templateId,
    objective: offer.objective,
    regionId: offer.regionId,
    complication: offer.complication,
  }].slice(-8);
  if (state._metaProfile) state._metaProfile.recentSideHistory = c.history;
  spawnContractContent(state, c.active);
  if (c.active.complication === 'fog') {
    c.fogUntil = state.tick + 50 * meta.tickRate;
    pushLog(state, '浓雾压境 — 视野收窄');
  }
  pushLog(state, `接取 ${Contract.offerBlurb(c.active, state.mapBlueprint)}`);
  event(state, 'contract', c.active.x, c.active.z, { id: c.active.id, phase: 'accept' });
  syncQuest(state);
  return true;
}

function abandonContract(state) {
  const c = ensureContracts(state);
  if (!c.active) return false;
  clearContractWorldProps(state);
  pushLog(state, `放弃契约 · ${c.active.title}`);
  c.active = null;
  c.fogUntil = 0;
  syncQuest(state);
  return true;
}

function completeContractProgress(state) {
  const c = ensureContracts(state);
  const a = c.active;
  if (!a || a.status === 'done' || a.status === 'ready') return;
  if ((a.progress | 0) < (a.need | 0)) return;
  a.progress = a.need;
  if (a.turnIn === 'auto') {
    rewardContract(state);
  } else {
    a.status = 'ready';
    pushLog(state, `${a.title} 目标达成 — 回契约板交令`);
    event(state, 'contract', a.x, a.z, { id: a.id, phase: 'ready' });
  }
}

function rewardContract(state) {
  const c = ensureContracts(state);
  const a = c.active;
  if (!a) return;
  clearContractWorldProps(state);
  const mul = state.difficulty === 'hell' ? 1.35 : state.difficulty === 'nightmare' ? 1.15 : 1;
  state.score += Math.round((a.reward?.score || 20) * mul);
  state.gold += Math.round((a.reward?.gold || 10) * mul);
  pushLog(state, `契约完成 · ${a.title}（+金${Math.round((a.reward?.gold || 10) * mul)}）`);
  {
    const place = a.regionName || Contract.regionTitle(a.regionId, state.mapBlueprint);
    appendJournal(state, `完成契约：${a.title}${place ? `（${place}）` : ''}`, 'contract');
  }
  event(state, 'contract', a.x, a.z, { id: a.id, phase: 'done' });
  const lootChance = (a.reward?.lootChance || 0.3) + Diff.mfBias(state.difficulty);
  if (rand(state) < lootChance) {
    grantAffixedDrop(state, {
      elite: a.objective === 'kill_elite',
      ilvl: Diff.lootIlvl(state.difficulty, state.chapter, { elite: true }) - 2,
    });
  }
  if (!state._metaProfile) state._metaProfile = {};
  state._metaProfile = Ach.bumpStat(state._metaProfile, 'contractsDone', 1);
  syncAchievements(state);
  a.status = 'done';
  c.active = null;
  c.fogUntil = 0;
  c.boardCdUntil = Math.max(c.boardCdUntil || 0, state.tick + (a.cooldownSec || 90) * meta.tickRate);
  Trig.emit(state, 'goldChanged', { gold: state.gold }, fxHelpers(state));
  syncQuest(state);
  markCheckpoint(state);
}

function noteContractKill(state, enemy) {
  const c = state.contracts;
  const a = c?.active;
  if (!a || (a.status !== 'active' && a.status !== 'ready')) return;
  if (a.status === 'ready') return;
  let hit = false;
  if (a.objective === 'kill_count') {
    if (enemy.contractSpawn || enemy.neutralCamp || enemy.contractId === a.id) hit = true;
    else if (enemy.campId && a.campId && enemy.campId === a.campId) hit = true;
    else if (a.regionId && state.mapBlueprint) {
      // 侧翼击杀也算清扫
      if (enemy.neutralCamp) hit = true;
    }
  } else if (a.objective === 'kill_elite') {
    if (enemy.campAffix || (enemy.tier | 0) >= 3 || enemy.contractSpawn) hit = true;
  }
  if (!hit) return;
  a.progress = (a.progress | 0) + 1;
  completeContractProgress(state);
  syncQuest(state);
}

function tickContracts(state) {
  const c = state.contracts;
  if (!c?.active || c.active.status !== 'active') return;
  const a = c.active;
  if (a.deadline && state.tick >= a.deadline) {
    pushLog(state, `契约失败 · ${a.title}（超时）`);
    clearContractWorldProps(state);
    c.active = null;
    c.fogUntil = 0;
    syncQuest(state);
    return;
  }
  if (a.complication === 'reinforcement' && a.status === 'active'
    && state.tick > (a.acceptedAt || 0) + 12 * meta.tickRate
    && !(a._reinforced)) {
    a._reinforced = true;
    const id = `ctr_re_${a.id}`;
    const e = makeEnemy(id, a.x + 1.2, a.z - 0.8, 2, false, {
      name: '契约增援',
      neutralCamp: true,
      contractSpawn: true,
      contractId: a.id,
      homeX: a.x,
      homeZ: a.z,
      leash: 7,
      xp: 20,
      gold: 10,
      maxHp: 48,
      atk: 8,
    });
    e.hp = e.maxHp;
    Diff.scaleEnemyStats(e, state.difficulty, state.chapter);
    state.enemies.push(e);
    pushLog(state, '增援扑来！');
    event(state, 'spawn', a.x, a.z, { contract: a.id });
  }
}

/** 战役记事：写入 Meta，章内可读 */
function appendJournal(state, text, kind = 'log') {
  if (!text) return;
  if (!state._metaProfile) state._metaProfile = {};
  const list = state._metaProfile.journalLog || (state._metaProfile.journalLog = []);
  list.push({
    t: state.tick | 0,
    ch: state.chapter,
    difficulty: Diff.normalizeDifficulty(state.difficulty),
    kind,
    text,
  });
  if (list.length > 80) list.splice(0, list.length - 80);
  state._journalDirty = true;
}

/** 扫描成就；发奖、飘字队列、记事 */
function syncAchievements(state) {
  if (!state._metaProfile) state._metaProfile = {};
  const { profile, newly } = Ach.evaluateAchievements(state._metaProfile, state.tick | 0);
  if (profile._pendingGold) {
    state.gold = (state.gold | 0) + (profile._pendingGold | 0);
    delete profile._pendingGold;
  }
  state._metaProfile = profile;
  if (!newly.length) return newly;
  state._pendingAchievements = [...(state._pendingAchievements || []), ...newly];
  for (const def of newly) {
    pushLog(state, `功绩解锁 · ${def.title}`);
    appendJournal(state, `功绩：${def.title}`, 'achievement');
    const pos = oathstonePos(state);
    event(state, 'achievement', pos.x, pos.z, { id: def.id, title: def.title });
  }
  return newly;
}

function unlockLoreEntries(state) {
  const ch = state.chapter;
  const lore = Challenge.CHAPTER_LORE[ch];
  if (!lore) return;
  if (!state._metaProfile) state._metaProfile = {};
  const jf = state._metaProfile.journalFlags || (state._metaProfile.journalFlags = {});
  for (const row of lore) {
    const key = `lore_${ch}_${row.flag}`;
    if (jf[key]) continue;
    if (!state.flags?.[row.flag]) continue;
    jf[key] = true;
    appendJournal(state, row.text, 'lore');
  }
}

function seedChallengeGate(state) {
  if (!isFormalChapter(state.chapter)) return;
  const def = Challenge.defForChapter(state.chapter);
  if (!def) return;
  const anchor = Challenge.resolveAnchor(state, def, oathstonePos);
  let gate = state.interactives.find((i) => i.type === 'challenge_gate');
  if (!gate) {
    gate = {
      id: 'challenge_gate',
      type: 'challenge_gate',
      name: def.name,
      x: anchor.x,
      z: anchor.z,
      challengeId: def.id,
    };
    state.interactives.push(gate);
  } else {
    gate.x = anchor.x;
    gate.z = anchor.z;
    gate.challengeId = def.id;
    gate.name = def.name;
  }
  state._challengeDef = def;
  state._challengeCdUntil = state._challengeCdUntil || 0;
}

function clearChallengeAdds(state) {
  state.enemies = (state.enemies || []).filter((e) => !e.challengeAdd);
}

function spawnChallengeBoss(state) {
  const def = Challenge.defForChapter(state.chapter);
  if (!def) return false;
  if (!Challenge.isUnlocked(state, def)) {
    deny(state, '封印未解 — 先击败本章主线头目');
    return false;
  }
  if (state.tick < (state._challengeCdUntil || 0)) {
    deny(state, '挑战余波未散…稍后再启');
    return false;
  }
  if (state.enemies.some((e) => e.alive && e.challengeBoss)) {
    deny(state, '挑战已在进行');
    return false;
  }
  clearChallengeAdds(state);
  const gate = state.interactives.find((i) => i.type === 'challenge_gate');
  const x = gate?.x ?? 20;
  const z = gate?.z ?? 20;
  const baseHp = Math.round((180 + (state.chapter | 0) * 40) * def.hpMul);
  const baseAtk = Math.round((16 + (state.chapter | 0) * 2) * def.atkMul);
  const boss = makeEnemy(def.id, x, z, 3, true, {
    name: def.name,
    challengeBoss: true,
    challengeMech: def.mech,
    maxHp: baseHp,
    hp: baseHp,
    atk: baseAtk,
    def: 6,
    asp: 17,
    aggro: 12,
    xp: def.xp,
    gold: def.gold,
    armor: 'heavy',
    homeX: x,
    homeZ: z,
  });
  Diff.scaleEnemyStats(boss, state.difficulty, state.chapter);
  // 挑战须明显高于同章主线头目（含压力乘区后）
  boss.maxHp = Math.round(boss.maxHp * 1.35);
  boss.hp = boss.maxHp;
  boss.atk = Math.round((boss.atk || 10) * 1.12);
  state.enemies.push(boss);
  state._challengeCdUntil = state.tick + 20 * meta.tickRate;
  state.audioMood = 'boss';
  pushLog(state, `挑战开启 · ${def.name}`);
  appendJournal(state, `启封挑战：${def.name}`, 'challenge');
  event(state, 'challenge', x, z, { id: def.id, phase: 'start' });
  syncQuest(state);
  return true;
}

function onChallengeBossKill(state, enemy) {
  if (!enemy?.challengeBoss) return;
  const def = Challenge.defForChapter(state.chapter);
  const doneKey = def?.doneFlag || 'challengeDone';
  const first = !state.flags[doneKey];
  state.flags[doneKey] = true;
  clearChallengeAdds(state);
  state.audioMood = 'explore';
  state._challengeCdUntil = state.tick + 25 * meta.tickRate;
  pushLog(state, first ? `放逐了 ${enemy.name}（挑战首杀）` : `再次放逐 ${enemy.name}`);
  appendJournal(state, `放逐了 ${enemy.name}${first ? '（首杀）' : ''}`, 'challenge');
  state.score += first ? 90 : 45;
  state.gold += first ? 40 : 18;
  grantAffixedDrop(state, {
    boss: true,
    rarity: first ? 'legendary' : 'rare',
    ilvl: Diff.lootIlvl(state.difficulty, state.chapter, { boss: true }) + 4,
  });
  if (first && !state._metaProfile?.journalFlags?.[`seen_challenge_${state.chapter}`]) {
    if (!state._metaProfile) state._metaProfile = {};
    if (!state._metaProfile.journalFlags) state._metaProfile.journalFlags = {};
    state._metaProfile.journalFlags[`seen_challenge_${state.chapter}`] = true;
  }
  if (first) {
    if (!state._metaProfile) state._metaProfile = {};
    state._metaProfile = Ach.markFlagMap(state._metaProfile, 'challengesDone', state.chapter);
    syncAchievements(state);
  }
  event(state, 'challenge', enemy.x, enemy.z, { id: enemy.id, phase: 'kill', first });
  Trig.emit(state, 'goldChanged', { gold: state.gold }, fxHelpers(state));
  syncQuest(state);
  markCheckpoint(state);
}

function tickChallengeBoss(state, e) {
  if (!e?.challengeBoss || !e.alive) return;
  const mech = e.challengeMech;
  // 雾渊：周期性浓雾 + 核光标记
  if (mech === 'fog_core' && state.tick % (18 * meta.tickRate) < 2) {
    state.contracts = ensureContracts(state);
    state.contracts.fogUntil = Math.max(state.contracts.fogUntil || 0, state.tick + 8 * meta.tickRate);
    e.coreGlow = true;
    pushLog(state, '雾幕压境 — 盯住发光核心');
    event(state, 'skill', e.x, e.z, { skill: 'fog', hero: e.id });
  }
  // 锈蚀狱长：毒层 + 小怪
  if (mech === 'poison_adds' && e.phase >= 2 && state.tick % (14 * meta.tickRate) === 0) {
    for (const h of joinedHeroes(state)) {
      if (dist(h, e) < 9) {
        FX.applyBuffTo(state, h, 'buff_revive_fatigue', { duration: 60, level: 1, scaleWithLevel: true });
        dealDamage(state, h, Math.max(4, Math.round(e.atk * 0.25)), e, 'magic');
      }
    }
    if (!(e._addPulse) || state.tick > e._addPulse) {
      e._addPulse = state.tick + 20 * meta.tickRate;
      const add = makeEnemy(`ch_add_${state.serial}`, e.x + 1.4, e.z - 1.1, 2, false, {
        name: '牢笼锈卒',
        challengeAdd: true,
        maxHp: 40,
        atk: 7,
        xp: 12,
        gold: 4,
      });
      add.hp = add.maxHp;
      Diff.scaleEnemyStats(add, state.difficulty, state.chapter);
      state.enemies.push(add);
      pushLog(state, '牢笼涌出锈卒！');
    }
  }
  // 回响先锋：阶段 2 强制双精英；阶段技击退
  if (mech === 'knockback' && e.phase >= 2 && !e._echoAdds) {
    e._echoAdds = true;
    for (let i = 0; i < 2; i++) {
      const ang = (Math.PI * 2 * i) / 2 + 0.4;
      const add = makeEnemy(`ch_echo_${i}`, e.x + Math.cos(ang) * 2.4, e.z + Math.sin(ang) * 2.4, 3, false, {
        name: '回响精英',
        challengeAdd: true,
        campAffix: i === 0 ? 'haste' : 'stone',
        maxHp: 70,
        atk: 11,
        xp: 28,
        gold: 14,
      });
      add.hp = add.maxHp;
      Diff.scaleEnemyStats(add, state.difficulty, state.chapter);
      state.enemies.push(add);
    }
    pushLog(state, '双精英自镜影中踏出！');
  }
  if (mech === 'knockback' && e.phase === 3 && state.tick % 40 === 0) {
    for (const h of joinedHeroes(state)) {
      if (dist(h, e) > 3.2) continue;
      const ang = Math.atan2(h.z - e.z, h.x - e.x);
      h.x = clamp(h.x + Math.cos(ang) * 1.6, 0.5, config.W - 0.5);
      h.z = clamp(h.z + Math.sin(ang) * 1.6, 0.5, config.H - 0.5);
      h.y = Terrain.heightAt(state.terrain, h.x, h.z);
      dealDamage(state, h, Math.round(e.atk * 0.7), e, 'phys');
    }
    event(state, 'skill', e.x, e.z, { skill: 'knock', hero: e.id });
  }
  // 血嗣：拉扯到侧台
  if (mech === 'split_pull' && e.phase >= 2 && state.tick % (16 * meta.tickRate) === 0) {
    const heroes = joinedHeroes(state);
    const victim = heroes[Math.floor(rand(state) * heroes.length)];
    if (victim) {
      victim.x = clamp(e.x + (rand(state) < 0.5 ? 3.5 : -3.5), 0.5, config.W - 0.5);
      victim.z = clamp(e.z + 2.2, 0.5, config.H - 0.5);
      victim.y = Terrain.heightAt(state.terrain, victim.x, victim.z);
      clearNav(victim);
      pushLog(state, `${victim.name} 被撕到侧台！`);
      event(state, 'skill', victim.x, victim.z, { skill: 'pull', hero: e.id });
    }
    if (state.difficulty === 'hell') {
      for (const h of heroes) {
        dealDamage(state, h, 6, e, 'magic');
      }
      pushLog(state, '禁疗脉动扩散…');
    }
  }
}

function bagHas(bag, id) { return (bag[id] || 0) > 0; }
function bagAdd(bag, id, n = 1) { bag[id] = (bag[id] || 0) + n; }
function bagTake(bag, id, n = 1) {
  if ((bag[id] || 0) < n) return false;
  bag[id] -= n; if (bag[id] <= 0) delete bag[id]; return true;
}

export function gearStats(equip) {
  return FX.gearStatsFromEquip(equip);
}

export function unitPower(u, equip) {
  const g = u.kind === 'hero' ? gearStats(equip ?? u.equip ?? emptyEquip()) : { atk: 0, def: 0, spd: 0, eliteMul: 0, hp: 0, crit: 0, critMul: 0, lifesteal: 0 };
  const bm = FX.sumBuffMods(u);
  const pm = (u.kind === 'hero' && u._passiveMods) ? u._passiveMods : { atk: 0, def: 0, spd: 0, aspMul: 1 };
  const bl = (u.kind === 'hero' && u.raceBless) ? u.raceBless : null;
  return {
    atk: (u.atk || 0) + g.atk + bm.atk + (pm.atk || 0) + (bl?.atk || 0)
      + (u.agi || 0) * 0.35 + (u.str || 0) * 0.25 + (u.int || 0) * 0.2,
    def: (u.def || 0) + g.def + bm.def + (pm.def || 0) + (bl?.def || 0),
    spd: (u.kind === 'hero' ? config.moveSpeed : 0.12) + g.spd + bm.spd + (pm.spd || 0) + (bl?.spd || 0),
    asp: (u.asp || 18) * (bm.aspMul || 1) * (pm.aspMul || 1) * (bl?.aspMul || 1),
    armor: g.armor || u.armor || 'medium',
    magicDef: g.magicDef || 0,
    eliteMul: g.eliteMul || 0,
    crit: g.crit || 0,
    critMul: g.critMul || 0,
    lifesteal: g.lifesteal || 0,
  };
}

/**
 * 装备上的「+生命」词条要落到 maxHp 上。
 * 首次记下 _baseMaxHp，之后 maxHp = base + 装备生命，避免反复叠乘；
 * 满血的人换上新装仍是满血，残血的人只把上限抬起来。
 */
/**
 * 难度机制：灼烧跳伤（地狱）。每 tickEvery 帧按最大生命比例扣一次，层数线性放大。
 * 走 dealDamage 复用倒地/团灭判定，不另写一套死亡逻辑。
 */
function tickBurn(state) {
  const burn = Diff.mechanicsOf(state.difficulty).burnOnHit;
  if (!burn) return;
  const every = burn.tickEvery || 30;
  if ((state.tick | 0) % every !== 0) return;
  for (const h of joinedHeroes(state)) {
    const b = h.buffs?.burn;
    if (!b || !h.alive || h.downed) continue;
    const dmg = Math.max(1, Math.round((h.maxHp || 60) * (burn.dpsPct ?? 0.02) * (b.stacks || 1)));
    event(state, 'burn', h.x, h.z, { dmg, stacks: b.stacks });
    dealDamage(state, h, dmg, { id: 'burn', kind: 'hazard' }, 'fire');
  }
}

function syncHeroMaxHp(state) {
  for (const h of Object.values(state.heroes || {})) {
    if (!h || !Number.isFinite(h.maxHp)) continue;
    if (!Number.isFinite(h._baseMaxHp)) h._baseMaxHp = h.maxHp | 0;
    const bonus = Math.round(gearStats(h.equip || emptyEquip()).hp || 0);
    const next = h._baseMaxHp + bonus;
    if (next === (h.maxHp | 0)) continue;
    const wasFull = (h.hp | 0) >= (h.maxHp | 0);
    h.maxHp = next;
    h.hp = wasFull ? next : Math.min(h.hp | 0, next);
  }
}

function refreshHeroPassiveCache(state) {
  const pm = RaceHub.sumPassiveMods(state._metaProfile);
  for (const h of Object.values(state.heroes || {})) {
    if (h) h._passiveMods = pm;
  }
}

function clearChapterMerc(state) {
  if (state.heroes?.merc) {
    if (state.selected === 'merc') state.selected = 'lin';
    delete state.heroes.merc;
  }
}

function expireRaceBless(state) {
  for (const h of Object.values(state.heroes || {})) {
    if (!h?.raceBless) continue;
    if (h.raceBlessUntil != null && state.tick >= h.raceBlessUntil) {
      h.raceBless = null;
      h.raceBlessUntil = 0;
    }
  }
}

function syncRaceHubPanel(state) {
  if (state.panel !== 'race_hub' || !state._raceHubId) return;
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub) {
    state.panel = null;
    state.raceHub = null;
    state._raceHubId = null;
    return;
  }
  state.raceHub = RaceHub.panelPayload(hub, state);
  state.raceHub.sideQuests = SideQuest.hubQuestPayload(hub, state);
}

function openRaceHub(state, hub) {
  state._raceHubId = hub.id;
  state.panel = 'race_hub';
  state.dialogue = null;
  state.raceHub = RaceHub.panelPayload(hub, state);
  state.raceHub.sideQuests = SideQuest.hubQuestPayload(hub, state);
}

function raceShopTax(state) {
  const d = Diff.normalizeDifficulty(state.difficulty);
  if (d === 'hell') return 1.35;
  if (d === 'nightmare') return 1.2;
  return 1;
}

function applyRaceShopEffect(state, effect) {
  const hero = state.heroes[state.selected] || joinedHeroes(state)[0];
  if (effect === 'heal30' || effect === 'heal35' || effect === 'heal45') {
    const amt = effect === 'heal45' ? 45 : effect === 'heal35' ? 35 : 30;
    if (hero?.alive) hero.hp = Math.min(hero.maxHp, (hero.hp || 0) + amt);
    return;
  }
  if (effect === 'wood2') {
    state.wood = (state.wood | 0) + 2;
    return;
  }
  if (effect === 'torch') {
    bagAdd(state.bag, 'camp_torch');
    return;
  }
  if (effect === 'atkbuff' && hero) {
    const ticks = Math.max(40, Math.round((meta.tickRate || 20) * 45));
    hero.raceBless = { atk: 4, aspMul: 1, def: 0, spd: 0 };
    hero.raceBlessUntil = state.tick + ticks;
  }
}

function doRaceHire(state, hireId) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('hire')) {
    deny(state, '此处无法雇佣');
    return false;
  }
  const row = RaceHub.hireRowsFor(hub.kitId).find((r) => r.id === hireId);
  if (!row) { deny(state, '没有这名佣兵'); return false; }
  if (state.gold < row.cost) { deny(state, '金币不足'); return false; }
  const leader = state.heroes[state.selected] || joinedHeroes(state)[0];
  if (!leader) return false;
  clearChapterMerc(state);
  state.gold -= row.cost;
  const merc = makeHero({
    id: 'merc',
    name: row.name,
    role: row.role || 'str',
    color: row.color || '#f9a825',
    x: leader.x + 1.1,
    z: leader.z + 0.4,
    maxHp: row.maxHp,
    maxMana: 36,
    atk: row.atk,
    def: row.def,
    asp: row.asp,
    str: 8,
    agi: 8,
    int: 4,
    armor: 'medium',
    skills: [],
    joined: true,
  });
  merc.tempMerc = true;
  merc.hireId = row.id;
  merc.alive = true;
  merc.hp = merc.maxHp;
  merc.stance = 'follow';
  state.heroes.merc = merc;
  refreshHeroPassiveCache(state);
  pushLog(state, `雇佣 ${row.name}（本章临时助战）`);
  event(state, 'join', merc.x, merc.z, { who: 'merc', hireId: row.id });
  syncRaceHubPanel(state);
  return true;
}

function doRaceShopBuy(state, itemId) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('shop')) {
    deny(state, '此处无法购物');
    return false;
  }
  const row = RaceHub.shopRowsFor(hub.kitId).find((r) => r.id === itemId);
  if (!row) { deny(state, '没有这件货'); return false; }
  const cost = Math.ceil(row.cost * raceShopTax(state));
  if (state.gold < cost) { deny(state, '金币不足'); return false; }
  state.gold -= cost;
  applyRaceShopEffect(state, row.effect);
  pushLog(state, `购入 ${row.name}`);
  event(state, 'buy', hub.x, hub.z, { item: row.id, raceHub: true });
  syncRaceHubPanel(state);
  return true;
}

function doRaceBless(state) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('bless')) {
    deny(state, '此处无法祈福');
    return false;
  }
  const bless = RaceHub.blessFor(hub.kitId);
  if (!bless) { deny(state, '圣所暂无共鸣'); return false; }
  const cdKey = `bless_${hub.faction || hub.kitId}`;
  if (!state._raceBlessCd) state._raceBlessCd = {};
  if (state.tick < (state._raceBlessCd[cdKey] || 0)) {
    deny(state, '同族祝福仍在冷却…');
    return false;
  }
  const hero = state.heroes[state.selected] || joinedHeroes(state)[0];
  if (bless.heal && hero?.alive) {
    hero.hp = Math.min(hero.maxHp, (hero.hp || 0) + bless.heal);
  }
  if (bless.mana && hero?.alive) {
    hero.mana = Math.min(hero.maxMana, (hero.mana || 0) + bless.mana);
  }
  const hasCombat = (bless.def || bless.aspMul || bless.atk || bless.spd) && (bless.durationSec || 0) > 1;
  if (hasCombat) {
    const ticks = Math.max(40, Math.round((meta.tickRate || 20) * (bless.durationSec || 60)));
    const mods = {
      atk: bless.atk || 0,
      def: bless.def || 0,
      spd: bless.spd || 0,
      aspMul: bless.aspMul || 1,
    };
    for (const h of joinedHeroes(state)) {
      h.raceBless = { ...mods };
      h.raceBlessUntil = state.tick + ticks;
    }
  }
  state._raceBlessCd[cdKey] = state.tick + Math.round((meta.tickRate || 20) * 25);
  pushLog(state, `获得祝福：${bless.name}`);
  event(state, 'heal', hub.x, hub.z, { bless: bless.id });
  syncRaceHubPanel(state);
  return true;
}

function doRacePassive(state) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('passive')) {
    deny(state, '此处无法习练被动');
    return false;
  }
  const passive = RaceHub.passiveFor(hub.kitId, hub.passiveId);
  if (!passive) { deny(state, '没有可学的被动'); return false; }
  if (!state._metaProfile) state._metaProfile = {};
  const list = state._metaProfile.passives || (state._metaProfile.passives = []);
  const existing = list.find((p) => p.id === passive.id);
  if (existing && (existing.level | 0) >= (passive.maxLevel | 0)) {
    deny(state, `${passive.name} 已达上限`);
    return false;
  }
  if (!existing && list.length >= RaceHub.PASSIVE_SLOTS) {
    deny(state, `被动槽已满（${RaceHub.PASSIVE_SLOTS}）`);
    return false;
  }
  if (state.gold < passive.cost) { deny(state, '金币不足'); return false; }
  state.gold -= passive.cost;
  if (existing) existing.level = (existing.level | 0) + 1;
  else list.push({ id: passive.id, level: 1 });
  refreshHeroPassiveCache(state);
  pushLog(state, existing ? `${passive.name} 升至 ${existing.level} 级` : `学会被动：${passive.name}`);
  appendJournal(state, `种族被动 · ${passive.name}`, 'race');
  markCheckpoint(state);
  syncRaceHubPanel(state);
  return true;
}

function sideExpandS(state) {
  return state.mapBlueprint?._scaledS || MapBp.MAP_EXPAND_S || 1;
}

function seedSideQuests(state) {
  const sq = SideQuest.ensureSideState(state);
  sq.entries = sq.entries || {};
  for (const def of SideQuest.defsForChapter(state.chapter)) {
    if (sq.entries[def.id]) continue;
    sq.entries[def.id] = {
      status: 'available',
      progress: 0,
      need: 1,
      acceptedAt: 0,
    };
  }
  // 清理他章缓存交互
  state.interactives = (state.interactives || []).filter((i) => i.type !== 'side_cache');
  state.sideMarker = null;
}

function placeSideCache(state, def) {
  if (!def?.cacheId || !def.cacheAt) return;
  const existing = (state.interactives || []).find((i) => i.id === def.cacheId);
  if (existing) return;
  const S = sideExpandS(state);
  const at = SideQuest.scalePoint(def.cacheAt, S);
  state.interactives.push({
    id: def.cacheId,
    type: 'side_cache',
    name: def.cacheName || def.title || '支线遗物',
    sideQuestId: def.id,
    x: at.x,
    z: at.z,
    opened: false,
    lockedUntilCampClear: def.objective === 'clear_then_fetch',
    pocketId: def.pocketId || null,
  });
}

function acceptSideQuest(state, questId) {
  const def = SideQuest.defById(questId);
  if (!def || def.chapter !== state.chapter) {
    deny(state, '没有这条差事');
    return false;
  }
  if (def.requireFlag && !state.flags?.[def.requireFlag]) {
    deny(state, '时机未到，稍后再来');
    return false;
  }
  const sq = SideQuest.ensureSideState(state);
  const ent = sq.entries[def.id] || { status: 'available', progress: 0, need: 1 };
  if (ent.status === 'done') {
    deny(state, '这条差事已经做完了');
    return false;
  }
  if (ent.status === 'active' || ent.status === 'ready') {
    deny(state, '差事进行中');
    return false;
  }
  // 同时最多 2 条进行中
  const activeN = Object.values(sq.entries).filter((e) => e.status === 'active' || e.status === 'ready').length;
  if (activeN >= 2) {
    deny(state, '先完成手头的支线再说');
    return false;
  }
  ent.status = 'active';
  ent.progress = 0;
  ent.need = 1;
  ent.acceptedAt = state.tick | 0;
  sq.entries[def.id] = ent;
  if (def.objective === 'fetch_cache') placeSideCache(state, def);
  // clear_then_fetch：清营后再刷缓存
  pushLog(state, `接取支线：${def.title}`);
  appendJournal(state, `支线 · ${def.title}`, 'side');
  syncQuest(state);
  syncRaceHubPanel(state);
  return true;
}

function completeSideQuest(state, questId) {
  const def = SideQuest.defById(questId);
  const ent = SideQuest.entryOf(state, questId);
  if (!def || !ent || (ent.status !== 'ready' && ent.status !== 'active')) return false;
  ent.status = 'done';
  ent.progress = ent.need | 1;
  const rw = def.reward || {};
  if (rw.gold) state.gold = (state.gold | 0) + (rw.gold | 0);
  if (rw.wood) state.wood = (state.wood | 0) + (rw.wood | 0);
  if (rw.score) state.score = (state.score | 0) + (rw.score | 0);
  state.interactives = (state.interactives || []).filter((i) => i.id !== def.cacheId);
  pushLog(state, `完成支线：${def.title}`);
  appendJournal(state, `完成支线 · ${def.title}`, 'side');
  event(state, 'side_quest', Stream.leaderXZ(state).x, Stream.leaderXZ(state).z, { id: def.id });
  syncQuest(state);
  syncRaceHubPanel(state);
  markCheckpoint(state);
  return true;
}

function turnInSideQuest(state, questId) {
  const ent = SideQuest.entryOf(state, questId);
  if (!ent || ent.status !== 'ready') {
    deny(state, '还没有可交的差事');
    return false;
  }
  return completeSideQuest(state, questId);
}

function doRaceQuest(state, questId = null) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('quest')) {
    deny(state, '议厅暂无差事');
    return false;
  }
  const payload = SideQuest.hubQuestPayload(hub, state) || [];
  if (!payload.length) {
    pushLog(state, `${hub.name}：眼下没有族务。去契约板看看吧。`);
    return false;
  }
  // 优先交令
  const ready = payload.find((p) => p.status === 'ready' && (!questId || p.id === questId));
  if (ready) return turnInSideQuest(state, ready.id);
  const pick = payload.find((p) => p.id === questId)
    || payload.find((p) => p.status === 'available' && !p.locked)
    || payload.find((p) => p.status === 'available');
  if (!pick) {
    const busy = payload.find((p) => p.status === 'active');
    if (busy) deny(state, `${busy.title}仍在进行中`);
    else if (payload.every((p) => p.status === 'done')) deny(state, '本族差事都办完了');
    else deny(state, '时机未到');
    return false;
  }
  if (pick.locked) {
    deny(state, '时机未到，稍后再来');
    return false;
  }
  if (pick.status === 'done') {
    deny(state, '这条差事已经做完了');
    return false;
  }
  if (pick.status === 'active') {
    deny(state, '差事进行中，按日志标记前进');
    return false;
  }
  return acceptSideQuest(state, pick.id);
}

function tickSideQuests(state) {
  if (!isFormalChapter(state.chapter) || state.result || state.cutscene || state.dialogue) return;
  const sq = SideQuest.ensureSideState(state);
  for (const def of SideQuest.defsForChapter(state.chapter)) {
    const ent = sq.entries[def.id];
    if (!ent || ent.status !== 'active') continue;
    if (def.objective === 'clear_then_fetch') {
      const camps = (state.camps || []).filter((c) => c.pocketId === def.pocketId);
      const anyCleared = camps.some((c) => c.clearedOnce);
      if (anyCleared) {
        placeSideCache(state, def);
        const cache = (state.interactives || []).find((i) => i.id === def.cacheId);
        if (cache) cache.lockedUntilCampClear = false;
      }
    }
  }
  // 软曝光气泡
  const hero = state.heroes[state.selected] || joinedHeroes(state)[0];
  if (!hero?.alive) return;
  if (state.tick - (sq.lastExposeTick | 0) < 40) return;
  const S = sideExpandS(state);
  for (const def of SideQuest.defsForChapter(state.chapter)) {
    const ent = sq.entries[def.id];
    if (!ent || ent.status !== 'available') continue;
    if (sq.exposed[def.id]) continue;
    if (def.requireFlag && !state.flags?.[def.requireFlag]) continue;
    const near = SideQuest.scalePoint(def.exposeNear, S);
    if (!near || dist(hero, near) > (near.r || 5.5)) continue;
    sq.exposed[def.id] = true;
    sq.lastExposeTick = state.tick;
    state.bubbles = state.bubbles || [];
    state.bubbles.push({
      id: `b${++state.serial}`,
      who: def.hubId || def.id,
      x: near.x,
      z: near.z,
      text: def.exposeText || def.title,
      until: (state.tick || 0) + 100,
    });
    pushLog(state, def.exposeText || `支线线索：${def.title}`);
    break;
  }
}

function openSideCache(state, it) {
  if (!it || it.opened) return;
  if (it.lockedUntilCampClear) {
    const camps = (state.camps || []).filter((c) => c.pocketId === it.pocketId);
    if (camps.length && !camps.some((c) => c.clearedOnce)) {
      deny(state, '附近聚落未清，先赶走兽群');
      return;
    }
  }
  it.opened = true;
  const def = SideQuest.defById(it.sideQuestId);
  const ent = SideQuest.entryOf(state, it.sideQuestId);
  if (def && ent && ent.status === 'active') {
    ent.progress = 1;
    ent.status = 'ready';
    pushLog(state, `取得 ${it.name} — 回枢纽交令`);
    appendJournal(state, `取得 · ${it.name}`, 'side');
  } else {
    pushLog(state, `翻出 ${it.name}`);
  }
  event(state, 'chest', it.x, it.z, { side: true });
  syncQuest(state);
}

function nearestUnclearedCamp(state, from) {
  const origin = from || Stream.leaderXZ(state);
  let best = null;
  let bestD = 1e9;
  for (const camp of state.camps || []) {
    if (camp.clearedOnce && !camp.alive && state.tick < (camp.respawnAt || 0)) continue;
    const d = Math.hypot(camp.x - origin.x, camp.z - origin.z);
    if (d < bestD) { bestD = d; best = camp; }
  }
  return best;
}

function markCampRevealed(state, camp) {
  if (!camp) return;
  camp.revealed = true;
  if (!state.revealedCampIds) state.revealedCampIds = {};
  state.revealedCampIds[camp.id] = true;
}

function doRaceRumor(state) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('rumor')) {
    deny(state, '没有新传闻');
    return false;
  }
  const lines = [];
  const availSide = SideQuest.defsForChapter(state.chapter).find((d) => {
    const ent = SideQuest.entryOf(state, d.id);
    return ent?.status === 'available' && !(d.requireFlag && !state.flags?.[d.requireFlag]);
  });
  if (availSide) {
    const qHub = (state.interactives || []).find((i) => i.id === availSide.hubId);
    if (qHub) {
      lines.push(`${availSide.title}：去 ${qHub.name}（约 ${qHub.x.toFixed(0)},${qHub.z.toFixed(0)}）`);
    } else {
      lines.push(`听说「${availSide.title}」还有人在找帮手`);
    }
  }
  const board = (state.interactives || []).find((i) => i.type === 'contract_board');
  if (board && !state.contracts?.active) {
    lines.push(`誓石旁契约板还有空位（约 ${board.x.toFixed(0)},${board.z.toFixed(0)}）`);
  }
  const camp = nearestUnclearedCamp(state, hub);
  if (camp) {
    markCampRevealed(state, camp);
    lines.push(`最近聚落气息在（约 ${camp.x.toFixed(0)},${camp.z.toFixed(0)}）`);
  }
  if (!lines.length) {
    pushLog(state, '酒馆低语：今晚没什么新鲜事');
  } else {
    for (const line of lines) pushLog(state, `传闻：${line}`);
  }
  syncRaceHubPanel(state);
  return true;
}

function doRaceScout(state) {
  const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
  if (!hub || !(hub.services || []).includes('scout')) {
    deny(state, '哨塔无法侦察');
    return false;
  }
  if (!state._scoutCd) state._scoutCd = 0;
  if (state.tick < state._scoutCd) {
    deny(state, '瞭望仍在冷却…');
    return false;
  }
  const camp = nearestUnclearedCamp(state, hub);
  if (!camp) {
    deny(state, '视野内没有未清聚落');
    return false;
  }
  markCampRevealed(state, camp);
  const ticks = Math.round((meta.tickRate || 20) * 45);
  state.scoutMark = { x: camp.x, z: camp.z, campId: camp.id, until: state.tick + ticks };
  state._scoutCd = state.tick + Math.round((meta.tickRate || 20) * 20);
  // 轻量迷雾揭示
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const cx = Math.floor(camp.x) + dx;
      const cz = Math.floor(camp.z) + dz;
      const key = `${cx},${cz}`;
      if ((state.fog?.[key] || 0) < 1) {
        if (!state.fog) state.fog = {};
        state.fog[key] = 1;
      }
    }
  }
  pushLog(state, `哨塔标记了未清聚落（约 ${camp.x.toFixed(0)},${camp.z.toFixed(0)}）`);
  event(state, 'scout', camp.x, camp.z, { campId: camp.id });
  syncRaceHubPanel(state);
  return true;
}

/** W3：靠近契约板一次气泡引导 */
function tickGuideHints(state) {
  if (!isFormalChapter(state.chapter) || state.result || state.cutscene || state.dialogue) return;
  if (state.flags?._contractHintDone) return;
  const board = (state.interactives || []).find((i) => i.type === 'contract_board');
  const hero = state.heroes[state.selected] || joinedHeroes(state)[0];
  if (!board || !hero?.alive) return;
  if (dist(hero, board) > 6) return;
  state.flags._contractHintDone = true;
  state.bubbles = state.bubbles || [];
  state.bubbles.push({
    id: `b${++state.serial}`,
    who: 'contract_board',
    x: board.x,
    z: board.z,
    text: '誓石旁可接契约',
    until: (state.tick || 0) + 90,
  });
  pushLog(state, '提示：靠近誓石旁的契约板可接支线委托');
}

const ARMOR_MUL = {
  heavy: { phys: 0.72, magic: 1.25, pierce: 0.9 },
  medium: { phys: 0.9, magic: 1, pierce: 0.85 },
  unarmored: { phys: 1.18, magic: 0.78, pierce: 1.05 },
};

export function calcDamage(atk, def, kind = 'phys', armor = 'medium', magicDef = 0) {
  const mul = (ARMOR_MUL[armor] || ARMOR_MUL.medium)[kind] || 1;
  let resist = def;
  if (kind === 'magic') resist = def * 0.35 + magicDef;
  if (kind === 'pierce') resist = def * 0.45;
  return Math.max(1, Math.round(atk * mul * (100 / (100 + resist * 4))));
}

function pushLog(state, text) {
  state.log.push({ t: state.tick, text });
  if (state.log.length > 8) state.log.shift();
}

/** 业务拦截：写入日志，并挂顶部黄色提示（客户端读取后清除） */
function deny(state, text) {
  if (!text) return;
  pushLog(state, text);
  state._uiToast = { text: String(text), kind: 'deny', at: state.tick | 0 };
}

const FEEDBACK_ACTION_TYPES = new Set([
  'skill', 'learn', 'alloc_attr', 'use', 'equip', 'unequip', 'buy', 'sell', 'craft', 'recall', 'interact',
  'attack', 'stop', 'stance', 'select', 'accept_contract', 'refresh_contracts', 'abandon_contract',
  'turn_in_contract', 'race_hire', 'race_shop_buy', 'race_bless', 'race_passive', 'race_quest',
  'race_rumor', 'race_scout', 'race_open_forge', 'leave_chapter', 'advance', 'dialogue',
]);

function blockedActionReason(state, action) {
  if (!action || typeof action !== 'object') return '无效操作';
  if (!FEEDBACK_ACTION_TYPES.has(action.type)) return null;
  if (state.result) return '战役已结束';
  if (state.cutscene) return '过场演出中，请先继续或跳过';
  if (state.dialogue) return '请先完成当前对话选择';
  if (state.panel === 'forge') return '请先关闭铁匠面板';
  if (state.panel === 'shop') return '请先关闭商店面板';
  if (state.panel === 'contracts') return '请先关闭契约板';
  if (state.panel === 'race_hub') return '请先关闭议厅面板';
  return '当前无法执行此操作';
}

function event(state, kind, x, z, extra = {}) {
  // id 必须放在最后，防止 extra 里的 id（如 boatId 误写成 id）覆盖序号，导致客户端飘字每帧重放
  state.events.push({ kind, x, z, tick: state.tick, ...extra, id: ++state.serial });
  if (state.events.length > 48) state.events.shift();
}

function joinedHeroes(state) {
  return Object.values(state.heroes).filter((h) => h.joined && h.alive);
}

function allUnits(state) {
  return [...joinedHeroes(state), ...state.enemies.filter((e) => e.alive)];
}

function findUnit(state, id) {
  return state.heroes[id]
    || Veh.findVehicle(state, id)
    || state.enemies.find((e) => e.id === id)
    || null;
}

function vehHelpers() {
  return { pushLog, event };
}

function questPoint(state) {
  const key = state.quest?.key;
  const foe = state.enemies.filter((e) => e.alive).sort((a, b) => a.x - b.x)[0];
  const boss = state.enemies.find((e) => e.alive && e.boss);
  if (key === 'gold') {
    if (foe) return { x: foe.x, z: foe.z, label: '清怪凑金' };
    const chest = state.interactives.find((i) => i.type === 'chest' && !i.opened);
    return chest ? { x: chest.x, z: chest.z, label: '宝箱' } : { x: 8, z: 28, label: '村庄' };
  }
  if (key === 'kane') return { x: state.heroes.kane.x, z: state.heroes.kane.z, label: '会合凯恩' };
  if (key === 'boss1' || key === 'boss2') return boss ? { x: boss.x, z: boss.z, label: '头目' } : { x: 24, z: 12, label: '头目' };
  if (key === 'dock') {
    const d = state.interactives.find((i) => i.type === 'dock');
    return d ? { x: d.x, z: d.z, label: '修船坞' } : { x: 25, z: 18, label: '修船坞' };
  }
  if (key === 'gem') {
    const ib = state.enemies.find((e) => e.alive && e.id === 'isle_boss');
    if (ib) return { x: ib.x, z: ib.z, label: '孤岛守卫' };
    const boat = Veh.aliveVehicles(state)[0];
    if (boat) return { x: boat.x, z: boat.z, label: '乘船出海' };
    return { x: 40, z: 16, label: '孤岛' };
  }
  if (key === 'tower') {
    const t = state.interactives.find((i) => i.type === 'tower');
    return t ? { x: t.x, z: t.z, label: '修哨塔' } : null;
  }
  if (key === 'craft') {
    const f = state.interactives.find((i) => i.type === 'forge');
    return f ? { x: f.x, z: f.z, label: '铁匠' } : null;
  }
  if (key === 'orin') {
    const o = state.interactives.find((i) => i.talk === 'recruit_orin') || state.heroes.orin;
    return o ? { x: o.x, z: o.z, label: '找奥林' } : { x: 37, z: 8, label: '找奥林' };
  }
  if (key === 'survive') {
    const p = state.interactives.find((i) => i.type === 'portal');
    return p ? { x: p.x, z: p.z, label: '守传送门' } : { x: 38, z: 7, label: '守传送门' };
  }
  if (key === 'advance') return { x: 18, z: 26, label: '前往前线' };
  if (key === 'quartermasterTalk') {
    const q = state.interactives.find((i) => i.talk === 'quartermaster');
    return q ? { x: q.x, z: q.z, label: '军需官' } : { x: 10, z: 20, label: '军需官' };
  }
  if (key === 'harassCleared') {
    const h = state.enemies.find((e) => e.alive && e.id?.startsWith('har'));
    return h ? { x: h.x, z: h.z, label: '骚扰' } : { x: 6, z: 14, label: '西侧' };
  }
  if (key === 'gotEmber') {
    const c = state.interactives.find((i) => i.ember);
    return c ? { x: c.x, z: c.z, label: '火种' } : { x: 12, z: 16, label: '火种' };
  }
  if (key === 'fogCleared') {
    const b = state.interactives.find((i) => i.type === 'beacon');
    return b ? { x: b.x, z: b.z, label: '烽火' } : { x: 15, z: 17, label: '烽火' };
  }
  if (key === 'craftsmanMet') {
    const c = state.interactives.find((i) => i.talk === 'craftsman');
    return c ? { x: c.x, z: c.z, label: '桥工' } : { x: 22, z: 14, label: '桥工' };
  }
  if (key === 'bridgeFixed') {
    const w = state.interactives.find((i) => i.type === 'winch');
    return w ? { x: w.x, z: w.z, label: '绞盘' } : { x: 28.2, z: 16, label: '绞盘' };
  }
  if (key === 'runes3') {
    const r = state.pickups.find((p) => !p.taken && p.rune);
    return r ? { x: r.x, z: r.z, label: '符文' } : { x: 38, z: 18, label: '符文' };
  }
  if (key === 'sealOpen') {
    const s = state.interactives.find((i) => i.type === 'seal');
    return s ? { x: s.x, z: s.z, label: '法阵' } : { x: 38, z: 11, label: '法阵' };
  }
  if (key === 'ch2Done') {
    const b = state.enemies.find((e) => e.id === 'boss_canyon' && !e.alive) || boss;
    return b ? { x: b.x, z: b.z, label: '夜戍' } : { x: 40, z: 6, label: '传送门台' };
  }
  if (key === 'foremanTalk') {
    const n = state.interactives.find((i) => i.talk === 'foreman');
    return n ? { x: n.x, z: n.z, label: '工头' } : { x: 10, z: 20, label: '工头' };
  }
  if (key === 'rustCleared') {
    const e = state.enemies.find((x) => x.alive && String(x.id || '').startsWith('rust'));
    return e ? { x: e.x, z: e.z, label: '锈鼠' } : { x: 6, z: 14, label: '西坑' };
  }
  if (key === 'gotGear') {
    const c = state.interactives.find((i) => i.gear);
    return c ? { x: c.x, z: c.z, label: '齿轮' } : { x: 12, z: 16, label: '齿轮箱' };
  }
  if (key === 'elevatorOpen') {
    const e = state.interactives.find((i) => i.type === 'elevator');
    return e ? { x: e.x, z: e.z, label: '竖井闸' } : { x: 15.2, z: 17, label: '竖井闸' };
  }
  if (key === 'sludgeCleared') {
    const e = state.enemies.find((x) => x.alive && String(x.id || '').startsWith('sludge'));
    return e ? { x: e.x, z: e.z, label: '淤怪' } : { x: 24, z: 12, label: '矿道' };
  }
  if (key === 'floodDrained') {
    const p = state.interactives.find((i) => i.type === 'pump');
    return p ? { x: p.x, z: p.z, label: '水泵' } : { x: 28.2, z: 16, label: '水泵' };
  }
  if (key === 'minerMet') {
    const n = state.interactives.find((i) => i.talk === 'miner');
    return n ? { x: n.x, z: n.z, label: '矿工' } : { x: 36, z: 18, label: '矿工' };
  }
  if (key === 'cageKey') {
    const j = state.enemies.find((e) => e.alive && (e.id === 'jailer' || e.name === '狱卒'));
    return j ? { x: j.x, z: j.z, label: '狱卒' } : { x: 40, z: 14, label: '钥匙' };
  }
  if (key === 'cageOpen') {
    const c = state.interactives.find((i) => i.type === 'cage');
    return c ? { x: c.x, z: c.z, label: '牢门' } : { x: 38, z: 12.6, label: '牢门' };
  }
  if (key === 'hostageFreed') {
    const n = state.interactives.find((i) => i.talk === 'hostage');
    return n ? { x: n.x, z: n.z, label: '人质' } : { x: 37, z: 8, label: '人质' };
  }
  if (key === 'boss3' || key === 'ch3Done') {
    const b = state.enemies.find((e) => e.id === 'boss_overseer') || boss;
    return b ? { x: b.x, z: b.z, label: '监工' } : { x: 40, z: 6, label: '监工厅' };
  }
  if (key === 'acolyteTalk') {
    const n = state.interactives.find((i) => i.talk === 'acolyte');
    return n ? { x: n.x, z: n.z, label: '侍僧' } : { x: 10, z: 20, label: '侍僧' };
  }
  if (key === 'outerCleared') {
    const e = state.enemies.find((x) => x.alive && String(x.id || '').startsWith('out'));
    return e ? { x: e.x, z: e.z, label: '外廊' } : { x: 6, z: 14, label: '外廊' };
  }
  if (key === 'moatOpen') {
    const l = state.interactives.find((i) => i.type === 'lever');
    return l ? { x: l.x, z: l.z, label: '水闸' } : { x: 15.2, z: 17, label: '水闸' };
  }
  if (key === 'leftMark') {
    const m = state.interactives.find((i) => i.type === 'mark' && i.wing === 'left');
    return m ? { x: m.x, z: m.z, label: '左印' } : { x: 24, z: 10, label: '左印' };
  }
  if (key === 'rightMark') {
    const m = state.interactives.find((i) => i.type === 'mark' && i.wing === 'right');
    return m ? { x: m.x, z: m.z, label: '右印' } : { x: 26, z: 24, label: '右印' };
  }
  if (key === 'sanctumOpen') {
    const d = state.interactives.find((i) => i.type === 'blood_door');
    return d ? { x: d.x, z: d.z, label: '血门' } : { x: 32.2, z: 10, label: '血门' };
  }
  if (key === 'boss4' || key === 'ch4Done') {
    const b = state.enemies.find((e) => e.id === 'boss_altar') || boss;
    return b ? { x: b.x, z: b.z, label: '祭主' } : { x: 40, z: 6, label: '祭坛' };
  }
  if (key === 'mayorTalk') {
    const m = state.interactives.find((i) => i.talk === 'mayor');
    return m ? { x: m.x, z: m.z, label: '村长' } : { x: 10, z: 8, label: '村长' };
  }
  if (key === 'gnollsCleared' || key === 'gateKey') {
    const gn = state.enemies.find((e) => e.alive && e.id?.startsWith('gn'));
    return gn ? { x: gn.x, z: gn.z, label: '豺狼人' } : { x: 16, z: 9, label: '村口' };
  }
  if (key === 'gateOpen') {
    const g = state.interactives.find((i) => i.type === 'gate');
    return g ? { x: g.x, z: g.z, label: '镇门' } : { x: 12, z: 12, label: '镇门' };
  }
  if (key === 'shoreCleared') {
    const camp = (state.camps || []).find((c) => c.regionId === 'R1_millshore' || c.regionId === 'R1b_cove')
      || (state.enemies || []).find((e) => e.alive && e.neutralCamp);
    if (camp) return { x: camp.x, z: camp.z, label: '岸狼' };
    const mill = state.mapBlueprint?.regions?.find((r) => r.id === 'R1_millshore')?.spawnHint;
    return mill ? { x: mill.x, z: mill.z, label: '磨坊岸' } : { x: 18, z: 20, label: '磨坊岸' };
  }
  if (key === 'landedFord') {
    const boat = Veh.aliveVehicles(state)[0];
    if (boat) return { x: boat.x, z: boat.z, label: '渡河' };
    return { x: 36, z: 17, label: '东岸渡口' };
  }
  if (key === 'gotExplosives') {
    const c = state.interactives.find((i) => i.type === 'crate');
    return c ? { x: c.x, z: c.z, label: '炸药' } : { x: 38, z: 19, label: '炸药' };
  }
  if (key === 'rockCleared') {
    const r = state.interactives.find((i) => i.type === 'rockfall');
    return r ? { x: r.x, z: r.z, label: '落石' } : { x: 36, z: 23, label: '落石' };
  }
  if (key === 'ch1Done') {
    const b = state.enemies.find((e) => e.id === 'boss_vanguard' && !e.alive) || state.enemies.find((e) => e.boss);
    return b ? { x: b.x, z: b.z, label: '血契' } : { x: 36, z: 30, label: '北径' };
  }
  return null;
}

function syncQuest(state) {
  if (state.breakout) return;
  if (state.instanceCleared && isFormalChapter(state.chapter)) {
    state.quest = {
      id: 'q_farm',
      key: 'farm',
      text: '本章已平定 · 自由清剿，可随时撤离',
      marker: oathstonePos(state),
    };
    const farmRow = {
      id: 'q_farm',
      section: 'main',
      text: '本章已平定 · 残留战场',
      status: 'current',
    };
    state.questLog = [
      farmRow,
      ...buildQuestLog(state).filter((r) => r.section === 'contract' || r.section === 'side'),
    ];
    // 有进行中契约时，标记点指向契约目标
    const a = state.contracts?.active;
    if (a && a.status !== 'done') state.quest.marker = { x: a.x, z: a.z, label: a.title };
    state.sideMarker = SideQuest.activeMarker(state);
    return;
  }
  state.quest = questFor(state.chapter, state.flags);
  if (state.quest) state.quest.marker = questPoint(state);
  const a = state.contracts?.active;
  if (a && a.status === 'active' && state.quest) {
    state.quest.marker = { x: a.x, z: a.z, label: a.title };
  }
  const chBoss = state.enemies?.find((e) => e.alive && e.challengeBoss);
  if (chBoss && state.quest) {
    state.quest.marker = { x: chBoss.x, z: chBoss.z, label: chBoss.name };
  }
  // 支线用青色次级标记，不抢主线黄标
  state.sideMarker = SideQuest.activeMarker(state);
  unlockLoreEntries(state);
  state.questLog = buildQuestLog(state);
}

/** 建筑展示场预亮为「已探索」，主角站在场内时由视野刷成 2 */
function seedBuildingGalleryFog(state) {
  if (!isLabChapter(state.chapter) || !state.fog) return;
  const pad = BUILDING_GALLERY.pad;
  for (let z = pad.z0; z <= pad.z1; z++) {
    for (let x = pad.x0; x <= pad.x1; x++) {
      const key = `${x},${z}`;
      if ((state.fog[key] | 0) < 1) state.fog[key] = 1;
    }
  }
}

function revealFog(state) {
  if (!state.fog) state.fog = {};
  // 1=已探索未看见，2=当前视野内；黑夜缩小驱散半径
  for (const key of Object.keys(state.fog)) {
    if (state.fog[key] === 2) state.fog[key] = 1;
  }
  const r = Terrain.visionRadius(state.dayTime || 0);
  const r2 = r * r;
  for (const h of joinedHeroes(state)) {
    if (!h.alive) continue;
    const cx = Math.floor(h.x), cz = Math.floor(h.z);
    for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
      for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) {
        if (dx * dx + dz * dz > r2) continue;
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= config.W || z >= config.H) continue;
        state.fog[`${x},${z}`] = 2;
      }
    }
  }
  seedBuildingGalleryFog(state);
}

function rebuildTerrain(state, ch = state.chapter) {
  applyMapSizeForChapter(ch);
  const terrain = Terrain.createTerrain(config.W, config.H, ch, state.seed || 90210);
  if (isLabChapter(ch)) Terrain.clearPad(terrain, BUILDING_GALLERY.pad, 0.12);
  if (isFormalChapter(ch) && state.mapBlueprint) {
    MapBp.flattenRegionPads(terrain, state.mapBlueprint);
    if (isFormalChapter1(ch)) MapBp.carveFormalRiver(terrain, state.mapBlueprint);
  }
  Terrain.stampProps(terrain, state.props || []);
  const spawnPads = (state.mapBlueprint?.regions || [])
    .map((r) => r.spawnHint)
    .filter(Boolean);
  const pads = [
    ...(state.interactives || []),
    ...(state.pickups || []).filter((p) => !p.taken),
    ...joinedHeroes(state).map((h) => ({ x: h.x, z: h.z })),
    ...spawnPads,
    { x: 8, z: 28 }, { x: 9, z: 30 }, { x: 24, z: 12 }, { x: 34, z: 10 },
    { x: 25, z: 18 }, { x: 40, z: 16 },
    // 建筑展示场中心，方便走近查看
    { x: 12, z: 8 },
    { x: 8, z: 18 }, { x: 24, z: 16 }, { x: 36, z: 16 }, { x: 38, z: 7 },
  ];
  Terrain.ensureAccess(terrain, pads, 2);
  if (isLabChapter(ch)) Terrain.clearPad(terrain, BUILDING_GALLERY.pad, 0.12);
  // 船坞→孤岛航道：ensureAccess 之后再凿一次，防止垫平切断水域
  Terrain.ensureBoatChannel(terrain);
  // 装饰阻挡再盖回建筑本体（保证屋子不可穿）
  Terrain.stampProps(terrain, state.props || []);
  if (isFormalChapter(ch) && state.mapBlueprint) {
    MapBp.applyCliffBands(terrain, state.mapBlueprint);
    MapBp.applyBarriers(terrain, state.mapBlueprint, state.flags || {});
    MapBp.carveApproachPads(terrain, state.mapBlueprint, state.flags || {});
    const bp = state.mapBlueprint;
    const fl = state.flags || {};
    for (const b of bp.barriers || []) {
      if (fl[b.unlockFlag]) MapBp.clearBarrier(terrain, bp, b.id);
    }
  }
  // 垫平/航道改完后再烘焙 biome、装饰与悬崖
  Terrain.finalizeTerrainSurface(terrain);
  state.terrain = terrain;
  state.dayPhase = Terrain.dayPhase(state.dayTime || 0);
  state.visionR = Terrain.visionRadius(state.dayTime || 0);
  snapAllToWalkable(state);
}

function cloneHeroProfile(heroes) {
  const out = {};
  for (const [id, h] of Object.entries(heroes || {})) {
    if (!h || h.tempMerc || id === 'merc') continue;
    out[id] = {
      id: h.id,
      name: h.name,
      level: h.level | 0,
      xp: h.xp | 0,
      skillPts: h.skillPts | 0,
      attrPts: h.attrPts | 0,
      skills: clone(h.skills || []),
      skillLv: clone(h.skillLv || []),
      equip: clone(h.equip || emptyEquip()),
      str: h.str | 0,
      agi: h.agi | 0,
      int: h.int | 0,
      maxHp: h.maxHp | 0,
      maxMana: h.maxMana | 0,
      atk: h.atk | 0,
      def: h.def | 0,
      asp: h.asp | 0,
      role: h.role,
      stance: h.stance || 'follow',
    };
  }
  return out;
}

function applyHeroProfile(state, profileHeroes) {
  if (!profileHeroes) return;
  for (const [id, src] of Object.entries(profileHeroes)) {
    const h = state.heroes[id];
    if (!h || !src) continue;
    if (src.level != null) h.level = src.level | 0;
    if (src.xp != null) h.xp = src.xp | 0;
    if (src.skillPts != null) h.skillPts = src.skillPts | 0;
    if (src.attrPts != null) h.attrPts = src.attrPts | 0;
    if (src.skills) h.skills = clone(src.skills);
    if (src.skillLv) h.skillLv = clone(src.skillLv);
    if (src.equip) h.equip = clone(src.equip);
    if (src.str != null) h.str = src.str | 0;
    if (src.agi != null) h.agi = src.agi | 0;
    if (src.int != null) h.int = src.int | 0;
    if (src.maxHp != null) { h.maxHp = src.maxHp | 0; h.hp = Math.min(h.hp || h.maxHp, h.maxHp); }
    if (src.maxMana != null) { h.maxMana = src.maxMana | 0; h.mana = Math.min(h.mana || h.maxMana, h.maxMana); }
    if (src.atk != null) h.atk = src.atk | 0;
    if (src.def != null) h.def = src.def | 0;
    if (src.asp != null) h.asp = src.asp | 0;
    if (src.stance) h.stance = src.stance;
  }
  ensureHeroEquips(state);
}

function campaignFlagsFromState(state) {
  const f = state.flags || {};
  return {
    ch1Done: !!f.ch1Done,
    ch2Done: !!f.ch2Done,
    ch3Done: !!f.ch3Done,
    ch4Done: !!f.ch4Done,
    boss1: !!f.boss1 || !!f.ch1Done,
    boss2: !!f.boss2 || !!f.ch2Done,
    boss3: !!f.boss3 || !!f.ch3Done,
    boss4: !!f.boss4 || !!f.ch4Done,
  };
}

function chapterDoneKey(ch) {
  if (ch === 1) return 'ch1Done';
  if (ch === 2) return 'ch2Done';
  if (ch === 3) return 'ch3Done';
  if (ch === 4) return 'ch4Done';
  return null;
}

export function isChapterClearedInMeta(meta, ch) {
  const key = chapterDoneKey(ch);
  if (!key) return false;
  if (meta?.v >= 4) return !!meta.campaign?.[key];
  return !!meta?.flags?.[key];
}

/** 合并两份战役通关标记（迁移取并集） */
function mergeCampaign(a = {}, b = {}) {
  return {
    ch1Done: !!(a.ch1Done || b.ch1Done),
    ch2Done: !!(a.ch2Done || b.ch2Done),
    ch3Done: !!(a.ch3Done || b.ch3Done),
    ch4Done: !!(a.ch4Done || b.ch4Done),
    boss1: !!(a.boss1 || b.boss1 || a.ch1Done || b.ch1Done),
    boss2: !!(a.boss2 || b.boss2 || a.ch2Done || b.ch2Done),
    boss3: !!(a.boss3 || b.boss3 || a.ch3Done || b.ch3Done),
    boss4: !!(a.boss4 || b.boss4 || a.ch4Done || b.ch4Done),
  };
}

function stageFlagsForProgress(cp) {
  if (!cp?.flags || cp.chapter == null || cp.chapter === 'lab') return null;
  const doneKey = chapterDoneKey(cp.chapter);
  if (doneKey && cp.flags[doneKey]) return null;
  return clone(cp.flags);
}

/** 旧 v1–v3 分章 checkpoint → MetaSave v4 */
export function migrateToMeta(cp) {
  if (!cp) return null;
  if (cp.v >= 4 && cp.profile && cp.campaign) return cp;
  if (cp.v !== 1 && cp.v !== 2 && cp.v !== 3) return null;
  const campaign = mergeCampaign({}, cp.flags || {});
  const inProgress = stageFlagsForProgress(cp);
  return {
    v: 4,
    profile: {
      heroes: clone(cp.heroes || {}),
      bag: clone(cp.bag || {}),
      gold: cp.gold | 0,
      wood: cp.wood | 0,
      selected: cp.selected || 'lin',
      score: cp.score | 0,
      kills: cp.kills | 0,
      craftedCount: cp.craftedCount | 0,
      unlockedDifficulties: ['normal'],
      highestClear: {},
      achievements: {},
      badges: [],
      equippedBadge: null,
      bloodSeal: 0,
      journalFlags: {},
      settings: {},
      stats: {},
      ...Diff.ensureProfileDiff({}),
      ...Ach.ensureProfileAch({}),
    },
    campaign: {
      ...campaign,
      inProgress: inProgress
        ? {
          chapterId: cp.chapter,
          difficulty: 'normal',
          stageFlags: inProgress,
          fog: clone(cp.fog || {}),
          dayTime: cp.dayTime | 0,
          recallReady: cp.recallReady | 0,
        }
        : null,
    },
    // 大厅解锁 / 调试兼容镜像
    flags: campaign,
    chapter: cp.chapter,
    heroes: clone(cp.heroes || {}),
    bag: clone(cp.bag || {}),
    gold: cp.gold | 0,
    wood: cp.wood | 0,
    score: cp.score | 0,
    selected: cp.selected || 'lin',
    kills: cp.kills | 0,
    craftedCount: cp.craftedCount | 0,
  };
}

export function exportCheckpoint(state) {
  ensureHeroEquips(state);
  const campaign = mergeCampaign(
    state._metaCampaign || {},
    campaignFlagsFromState(state),
  );
  const doneKey = chapterDoneKey(state.chapter);
  const chapterCleared = !!(doneKey && campaign[doneKey]);
  const inProgress = (!isLabChapter(state.chapter) && !chapterCleared && !state.instanceCleared)
    ? {
      chapterId: state.chapter,
      difficulty: Diff.normalizeDifficulty(state.difficulty),
      stageFlags: clone(state.flags || {}),
      fog: clone(state.fog || {}),
      dayTime: state.dayTime | 0,
      recallReady: state.recallReady || 0,
    }
    : (chapterCleared ? null : (state._metaCampaign?.inProgress || null));
  const diffProfile = Diff.ensureProfileDiff(state._metaProfile || {});
  const achProfile = Ach.ensureProfileAch(state._metaProfile || {});
  const profileHeroes = cloneHeroProfile(state.heroes);
  const meta = {
    v: 4,
    profile: {
      heroes: profileHeroes,
      bag: clone(state.bag),
      gold: state.gold | 0,
      wood: state.wood | 0,
      selected: state.selected === 'merc' ? 'lin' : state.selected,
      score: state.score | 0,
      kills: state.kills | 0,
      craftedCount: state.craftedCount | 0,
      unlockedDifficulties: diffProfile.unlockedDifficulties,
      highestClear: diffProfile.highestClear,
      achievements: achProfile.achievements,
      badges: achProfile.badges,
      equippedBadge: achProfile.equippedBadge,
      bloodSeal: achProfile.bloodSeal | 0,
      stats: achProfile.stats,
      journalFlags: state._metaProfile?.journalFlags || {},
      journalLog: state._metaProfile?.journalLog || [],
      reviveCount: state._metaProfile?.reviveCount | 0,
      settings: state._metaProfile?.settings || {},
      passives: clone(state._metaProfile?.passives || []),
      recentSideHistory: clone(state._metaProfile?.recentSideHistory || []),
    },
    campaign: { ...campaign, inProgress },
    flags: campaign,
    difficulty: Diff.normalizeDifficulty(state.difficulty),
    chapter: state.chapter,
    heroes: clone(state.heroes),
    bag: clone(state.bag),
    gold: state.gold | 0,
    wood: state.wood | 0,
    score: state.score | 0,
    selected: state.selected,
    kills: state.kills | 0,
    craftedCount: state.craftedCount | 0,
    fog: clone(state.fog || {}),
    recallReady: state.recallReady || 0,
    dayTime: state.dayTime | 0,
  };
  state._metaCampaign = { ...campaign, inProgress };
  state._metaProfile = meta.profile;
  return meta;
}

/** 把 Meta 成长写进当前 state（不改章内 Stage） */
export function applyMetaProfile(state, meta) {
  const m = migrateToMeta(meta) || meta;
  if (!m?.profile && !m?.heroes) return state;
  const profile = m.profile || m;
  if (profile.heroes) {
    if (m.v >= 4) applyHeroProfile(state, cloneHeroProfile(profile.heroes));
    else {
      state.heroes = clone(profile.heroes);
      ensureHeroEquips(state);
    }
  }
  if (profile.bag) state.bag = clone(profile.bag);
  if (profile.gold != null) state.gold = profile.gold | 0;
  if (profile.wood != null) state.wood = profile.wood | 0;
  if (profile.selected && state.heroes[profile.selected]) state.selected = profile.selected;
  if (profile.score != null) state.score = Math.max(state.score | 0, profile.score | 0);
  if (profile.kills != null) state.kills = Math.max(state.kills | 0, profile.kills | 0);
  if (profile.craftedCount != null) state.craftedCount = Math.max(state.craftedCount | 0, profile.craftedCount | 0);
  const diffBits = Diff.ensureProfileDiff(profile);
  profile.unlockedDifficulties = diffBits.unlockedDifficulties;
  profile.highestClear = diffBits.highestClear;
  Object.assign(profile, Ach.ensureProfileAch(profile));
  if (!profile.journalLog) profile.journalLog = [];
  if (!profile.journalFlags) profile.journalFlags = {};
  if (profile.reviveCount == null) profile.reviveCount = 0;
  state._metaProfile = clone(profile);
  if (m.campaign) state._metaCampaign = clone(m.campaign);
  else if (m.flags) state._metaCampaign = mergeCampaign({}, m.flags);
  if (m.difficulty) state.difficulty = Diff.normalizeDifficulty(m.difficulty);
  return state;
}

/** 通关后写入 highestClear / 解锁更高难度 / 成就 */
function noteDifficultyClear(state, chapter) {
  if (!isFormalChapter(chapter)) return null;
  const d = Diff.normalizeDifficulty(state.difficulty);
  const base = state._metaProfile || {};
  const { profilePatch, newlyUnlocked, toast } = Diff.recordChapterClear(base, chapter, d);
  state._metaProfile = { ...base, ...profilePatch };
  if ((state._runRevives | 0) === 0) {
    state._metaProfile = Ach.markFlagMap(state._metaProfile, 'noReviveClears', chapter);
  }
  syncAchievements(state);
  if (toast) {
    state._diffUnlockToast = toast;
    pushLog(state, toast);
  }
  return { newlyUnlocked, toast };
}

/** 把已加入队友摆到主角身边（回访刷本勿留在章中途会合点） */
function placePartyAtLeader(state, leader, offsets) {
  if (!leader) return;
  let i = 0;
  for (const h of Object.values(state.heroes || {})) {
    if (!h || h === leader || !h.joined) continue;
    const off = offsets[i] || { x: 1.2 + i * 0.4, z: 0.4 };
    i += 1;
    h.x = leader.x + off.x;
    h.z = leader.z + off.z;
    h.tx = h.x;
    h.tz = h.z;
    h.autoOx = h.x;
    h.autoOz = h.z;
    h.playerMove = false;
    h.hold = true;
    h.targetId = null;
    h.explicitTarget = false;
    h.vehicleId = null;
    clearNav(h);
    h.alive = true;
    h.downed = false;
    h.hp = h.maxHp;
    h.y = Terrain.heightAt(state.terrain, h.x, h.z);
  }
}

/** 已通关章：全开区域、无强制主线 */
function applyClearedChapterInstance(state, ch) {
  state.instanceCleared = true;
  const f = state.flags || (state.flags = {});
  f.instanceCleared = true;
  const bp = formalBlueprint(ch) || state.mapBlueprint;
  for (const b of bp?.barriers || []) {
    if (b.unlockFlag) f[b.unlockFlag] = true;
  }
  const done = chapterDoneKey(ch);
  if (done) f[done] = true;
  // 全队可用（Meta 已有成员则保持；否则按章默认）
  if (state.heroes.kane) {
    state.heroes.kane.joined = true;
    state.heroes.kane.alive = true;
    state.heroes.kane.hp = state.heroes.kane.maxHp;
    f.kaneJoined = true;
  }
  if (state.heroes.orin && (ch >= 2 || state._metaCampaign?.ch2Done || state.heroes.orin.joined)) {
    state.heroes.orin.joined = true;
    state.heroes.orin.alive = true;
    state.heroes.orin.hp = state.heroes.orin.maxHp;
    f.orinJoined = true;
  }
  // 第1章首通把凯恩锚在东岸渡口；回访时必须跟主角同村出生，不能留在门外/对岸
  const leader = state.heroes[state.selected] || state.heroes.lin;
  placePartyAtLeader(state, leader, [
    { x: 1.4, z: 0.5 },
    { x: -1.1, z: 0.7 },
  ]);
  pushLog(state, '本章已平定 · 残留战场开放，可随时撤离');
}

export function oathstonePos(state) {
  const bp = state.mapBlueprint || formalBlueprint(state.chapter);
  const hint = bp?.regions?.[0]?.spawnHint;
  if (hint) return { x: hint.x, z: hint.z };
  if (isFormalChapter1(state.chapter)) return { x: 8, z: 2.4 };
  return { x: 8, z: 18 };
}

function clearGroundLoot(state) {
  // 轻度惩罚：未拾取地面物清除（交互箱/任务物保留）
  state.pickups = [];
}

function partyReviveAtOathstone(state) {
  const pos = oathstonePos(state);
  clearGroundLoot(state);
  let i = 0;
  for (const h of Object.values(state.heroes || {})) {
    if (!h?.joined) continue;
    const off = (i - 1) * 1.1;
    i += 1;
    reviveHero(state, h, 0.6, '猩红誓石');
    h.x = pos.x + off;
    h.z = pos.z;
    h.tx = h.x;
    h.tz = h.z;
    h.playerMove = false;
    h.hold = true;
    h.targetId = null;
    h.explicitTarget = false;
    clearNav(h);
    h.y = Terrain.heightAt(state.terrain, h.x, h.z);
    const stacks = Diff.fatigueStacks(state.difficulty);
    if (stacks > 0) {
      FX.applyBuffTo(state, h, 'buff_revive_fatigue', { level: stacks, scaleWithLevel: true });
    } else {
      FX.applyBuffTo(state, h, 'buff_revive_fatigue');
    }
  }
  state.wipeUntil = 0;
  state.result = null;
  state.phase = 'playing';
  state._softLastOpen = { x: pos.x, z: pos.z };
  revealFog(state);
  pushLog(state, '誓石共鸣…小队在血契之力下重生');
  if (!state._metaProfile) state._metaProfile = {};
  state._metaProfile.reviveCount = (state._metaProfile.reviveCount | 0) + 1;
  state._runRevives = (state._runRevives | 0) + 1;
  appendJournal(state, `誓石拉回了战死的灵魂。（第 ${state._metaProfile.reviveCount} 次）`, 'revive');
  if (!state._metaProfile.journalFlags) state._metaProfile.journalFlags = {};
  if (!state._metaProfile.journalFlags.seen_oathstone) {
    state._metaProfile.journalFlags.seen_oathstone = true;
    state.dialogue = {
      id: 'oathstone_intro',
      title: '猩红誓石',
      choices: [{ id: 'ok', label: '明白了' }],
    };
    // 用 log 兼说明；正式对话框由客户端弹出
    pushLog(state, '全灭不会失败：誓石会召回小队，但留下短暂残破。');
  }
  event(state, 'revive', pos.x, pos.z, { oathstone: true });
  markCheckpoint(state);
}

export function loadCheckpoint(ctx, players, cp) {
  const meta = migrateToMeta(cp) || (cp?.v >= 4 ? cp : null);
  const state = setup(ctx, players);
  state.dialogue = null;
  state.panel = null;
  if (!meta) return state;

  applyMetaProfile(state, meta);
  const progress = meta.campaign?.inProgress;
  const ch = progress?.chapterId ?? meta.chapter;
  if (ch == null) return state;
  const resumeDiff = Diff.normalizeDifficulty(progress?.difficulty || meta.difficulty || state.difficulty);

  // 已通关且无进行中 Stage：当作刷本实例开局
  if (isFormalChapter(ch) && isChapterClearedInMeta(meta, ch) && !progress) {
    startChapter(state, ch, {
      preserveProfile: true, cleared: true, meta, difficulty: resumeDiff,
    });
    const dName = Diff.DIFFICULTIES[resumeDiff]?.short || '初息';
    // 回访不再弹确认框（Q5），改成日志提示
    pushLog(state, `回访 · 第${ch}章（已平定 · ${dName}）`);
    state.dialogue = null;
    return state;
  }

  const map = chapterMap(ch);
  state.chapter = ch;
  state.difficulty = resumeDiff;
  state.interactives = map.interactives;
  state.pickups = map.pickups;
  state.enemies = map.enemies;
  state.props = map.props;
  state.mapBlueprint = map.blueprint || formalBlueprint(ch);
  if (progress?.stageFlags) state.flags = clone(progress.stageFlags);
  else if (cp?.v < 4 && cp.flags) state.flags = clone(cp.flags);
  else state.flags = clone(state.flags || {});
  // 战役通关标记始终并入（跨章解锁）
  Object.assign(state.flags, mergeCampaign(state.flags, meta.campaign || meta.flags || {}));
  applyMetaProfile(state, meta);
  if (cp?.v < 4 && cp.equip) {
    const hasAny = Object.values(state.heroes).some((h) => SLOTS.some((s) => h.equip?.[s]));
    if (!hasAny) {
      const t = state.heroes[cp.selected] || state.heroes.lin;
      if (t) t.equip = clone(cp.equip);
    }
  }
  state.fog = clone(progress?.fog || cp?.fog || {});
  state.recallReady = (progress?.recallReady ?? cp?.recallReady) | 0;
  state.dayTime = (progress?.dayTime ?? cp?.dayTime) | 0;
  state.waveTimer = 0;
  state.waveActive = false;
  state._advArm = 0;
  state.instanceCleared = false;
  rebuildTerrain(state, state.chapter);
  state.checkpoint = exportCheckpoint(state);
  syncQuest(state);
  revealFog(state);
  pushLog(state, `读取存档 · 第${state.chapter}章`);
  // 首屏体验（Q5）：读档不再弹「继续远征」确认框拦截，直接可动；提示走日志浮条
  state.dialogue = null;
  return state;
}

function markCheckpoint(state) {
  state.checkpoint = exportCheckpoint(state);
  state.checkpointDirty = true;
}

export function startChapter(state, ch, opts = {}) {
  const preserveProfile = !!opts.preserveProfile;
  if (opts.meta) applyMetaProfile(state, opts.meta);
  // 大厅未传 cleared 时，仍按战役通关标记进入刷本（无逻辑墙）
  let cleared = !!opts.cleared;
  if (!cleared && isFormalChapter(ch)) {
    cleared = isChapterClearedInMeta(opts.meta, ch)
      || isChapterClearedInMeta({ v: 4, campaign: state._metaCampaign || {} }, ch)
      || !!(chapterDoneKey(ch) && state.flags?.[chapterDoneKey(ch)]);
  }
  const wantDiff = Diff.normalizeDifficulty(opts.difficulty ?? state.difficulty ?? 'normal');
  if (isFormalChapter(ch) && !Diff.isDifficultyUnlocked(wantDiff, state._metaProfile)) {
    state.difficulty = 'normal';
  } else {
    state.difficulty = isLabChapter(ch) ? 'normal' : wantDiff;
  }
  // 开章前快照成长，避免章脚本重置装备后丢失
  const keptProfile = preserveProfile ? {
    heroes: cloneHeroProfile(state.heroes),
    bag: clone(state.bag || {}),
    gold: state.gold | 0,
    wood: state.wood | 0,
    selected: state.selected,
    score: state.score | 0,
    kills: state.kills | 0,
    craftedCount: state.craftedCount | 0,
  } : null;
  const keptCampaign = mergeCampaign(state._metaCampaign || {}, campaignFlagsFromState(state));

  state.chapter = ch;
  clearChapterMerc(state);
  state.panel = null;
  state.raceHub = null;
  state._raceHubId = null;
  state._raceBlessCd = {};
  state.scoutMark = null;
  state._scoutCd = 0;
  state.revealedCampIds = {};
  state.sideQuests = SideQuest.emptySideState();
  state.sideMarker = null;
  // 换章丢弃旧事件，避免客户端游标错乱 / 重放上一章特效
  state.events = [];
  applyMapSizeForChapter(ch);
  const map = chapterMap(ch);
  state.interactives = map.interactives;
  state.pickups = map.pickups;
  state.enemies = map.enemies;
  state.props = map.props;
  state.mapBlueprint = map.blueprint || formalBlueprint(ch);
  const r0 = state.mapBlueprint?.regions?.[0]?.spawnHint;
  const spawn = r0 || (isFormalChapter1(ch) ? { x: 8, z: 2.4 } : { x: 8, z: 18 });
  state.waveTimer = 0;
  state.waveActive = false;
  state._advArm = 0;
  state.fog = {};
  state.result = null;
  state.phase = 'playing';
  state.instanceCleared = false;
  state._pendingWin = null;
  state._runRevives = 0;
  state._pendingAchievements = [];
  if (state.dayTime == null) state.dayTime = Math.floor(Terrain.DAY_CYCLE * 0.48);
  if (isLabChapter(ch)) {
    state.flags = {
      goldOk: false, kaneJoined: false, boss1: false, dockOk: false, islandGem: false,
      tower: false, crafted: false, orinJoined: false, survive: false, boss2: false,
    };
    state.heroes.lin.x = 12; state.heroes.lin.z = 8; state.heroes.lin.joined = true; state.heroes.lin.alive = true; state.heroes.lin.hp = state.heroes.lin.maxHp;
    state.heroes.kane.x = 10; state.heroes.kane.z = 18;
    state.heroes.kane.joined = false; state.heroes.orin.joined = false;
    for (const h of Object.values(state.heroes)) { h.equip = emptyEquip(); h.vehicleId = null; }
    state.heroes.lin.equip.weapon = 'rusty_sword';
    state.selected = 'lin';
    state.vehicles = [];
    state.bag = { potion: 1, haste_potion: 1, camp_torch: 1 };
    state.gold = 0;
    state.wood = 0;
    state.recallReady = 0;
  } else if (isFormalChapter1(ch)) {
    state.flags = {
      mayorTalk: false, gnollsCleared: false, gateKey: false, gateOpen: false,
      shoreCleared: false, shoreKills: 0,
      dockOk: false, landedFord: false, kaneJoined: false, gotExplosives: false,
      rockCleared: false, boss1: false, ch1Done: false, dockAmbush: false,
      crafted: false, orinJoined: false, survive: false, boss2: false,
      ...keptCampaign,
      // 本局实例：首通时清掉本章通关，刷本模式稍后再写回
      ch1Done: cleared ? true : false,
      boss1: cleared ? false : false,
    };
    state.heroes.lin.x = spawn.x; state.heroes.lin.z = spawn.z;
    state.heroes.lin.joined = true; state.heroes.lin.alive = true; state.heroes.lin.hp = state.heroes.lin.maxHp;
    state.heroes.lin.playerMove = false;
    state.heroes.lin.hold = true;
    state.heroes.lin.explicitTarget = false;
    state.heroes.lin.targetId = null;
    state.heroes.lin.tx = spawn.x; state.heroes.lin.tz = spawn.z;
    state.heroes.lin.autoOx = spawn.x; state.heroes.lin.autoOz = spawn.z;
    clearNav(state.heroes.lin);
    const fordHint = state.mapBlueprint?.regions?.find((r) => r.id === 'R2_ford')?.spawnHint
      || { x: spawn.x * 4.5, z: spawn.z * 7 };
    state.heroes.kane.x = fordHint.x; state.heroes.kane.z = fordHint.z;
    state.heroes.kane.joined = false; state.heroes.orin.joined = false;
    if (!preserveProfile) {
      for (const h of Object.values(state.heroes)) { h.equip = emptyEquip(); h.vehicleId = null; }
      state.heroes.lin.equip.weapon = 'rusty_sword';
      state.bag = { potion: 1, camp_torch: 1 };
      state.gold = 0;
      state.wood = 0;
    } else {
      for (const h of Object.values(state.heroes)) h.vehicleId = null;
    }
    state.selected = 'lin';
    state.vehicles = [];
    state.recallReady = 0;
    state._softLastOpen = { x: spawn.x, z: spawn.z };
    state._softWallCd = 0;
  } else if (isFormalChapter2(ch)) {
    const keepBag = clone(state.bag || {});
    const keepGold = state.gold | 0;
    const keepWood = state.wood | 0;
    const keepKane = !!state.heroes.kane?.joined || preserveProfile;
    const keepCrafted = !!state.flags?.crafted;
    // 从第1章结算直达第2章时必须保留 ch1Done，否则战役大厅会再次锁住第2章
    const keepCh1Done = !!state.flags?.ch1Done || !!keptCampaign.ch1Done;
    const keepBoss1 = !!state.flags?.boss1 || keepCh1Done;
    state.flags = {
      quartermasterTalk: false, harassCleared: false, gotEmber: false, fogCleared: false,
      craftsmanMet: false, bridgeFixed: false, runes3: false, sealOpen: false,
      orinJoined: false, survive: false, boss2: false, ch2Done: cleared,
      crafted: keepCrafted, harassKills: 0, runeCount: 0,
      ch1Done: keepCh1Done, boss1: keepBoss1,
      ch3Done: !!keptCampaign.ch3Done, boss3: !!keptCampaign.boss3,
      ch4Done: !!keptCampaign.ch4Done, boss4: !!keptCampaign.boss4,
    };
    state.vehicles = [];
    for (const h of Object.values(state.heroes)) h.vehicleId = null;
    state.heroes.lin.x = spawn.x; state.heroes.lin.z = spawn.z;
    state.heroes.lin.joined = true; state.heroes.lin.alive = true;
    state.heroes.lin.hp = state.heroes.lin.maxHp;
    state.heroes.kane.joined = true;
    state.heroes.kane.alive = true;
    state.heroes.kane.hp = state.heroes.kane.maxHp;
    state.heroes.kane.x = spawn.x + 1.5; state.heroes.kane.z = spawn.z + 0.5;
    state.flags.kaneJoined = true;
    state.heroes.orin.joined = false;
    if (!preserveProfile && !state.heroes.lin.equip?.weapon) {
      for (const h of Object.values(state.heroes)) { if (!h.equip) h.equip = emptyEquip(); }
      state.heroes.lin.equip.weapon = 'rusty_sword';
    }
    state.selected = 'lin';
    if (!preserveProfile) {
      state.bag = Object.keys(keepBag).length ? keepBag : { potion: 2, camp_torch: 1 };
      state.gold = keepGold || (keepKane ? keepGold : 20);
      state.wood = keepWood || 4;
      if (!keepKane && state.gold < 20) state.gold = 20;
    }
    state.recallReady = 0;
    state.dayTime = Math.floor(Terrain.DAY_CYCLE * 0.82);
    state._softLastOpen = { x: spawn.x, z: spawn.z };
    state._softWallCd = 0;
    pushLog(state, '第二章 · 断桥夜戍');
    state.dialogue = null;
  } else if (isFormalChapter3(ch)) {
    const keepBag = clone(state.bag || {});
    const keepGold = state.gold | 0;
    const keepWood = state.wood | 0;
    const keepCrafted = !!state.flags?.crafted;
    const keepCh1Done = !!state.flags?.ch1Done || !!keptCampaign.ch1Done;
    const keepCh2Done = !!state.flags?.ch2Done || !!keptCampaign.ch2Done;
    const keepBoss1 = !!state.flags?.boss1 || keepCh1Done;
    const keepBoss2 = !!state.flags?.boss2 || keepCh2Done;
    state.flags = {
      foremanTalk: false, rustCleared: false, gotGear: false, elevatorOpen: false,
      sludgeCleared: false, floodDrained: false, minerMet: false, cageKey: false,
      cageOpen: false, hostageFreed: false, boss3: false, ch3Done: cleared,
      crafted: keepCrafted, rustKills: 0, sludgeKills: 0,
      ch1Done: keepCh1Done, boss1: keepBoss1, ch2Done: keepCh2Done, boss2: keepBoss2,
      ch4Done: !!keptCampaign.ch4Done, boss4: !!keptCampaign.boss4,
      kaneJoined: true, orinJoined: !!state.heroes.orin?.joined || preserveProfile,
    };
    state.vehicles = [];
    for (const h of Object.values(state.heroes)) h.vehicleId = null;
    state.heroes.lin.x = spawn.x; state.heroes.lin.z = spawn.z;
    state.heroes.lin.joined = true; state.heroes.lin.alive = true;
    state.heroes.lin.hp = state.heroes.lin.maxHp;
    state.heroes.kane.joined = true;
    state.heroes.kane.alive = true;
    state.heroes.kane.hp = state.heroes.kane.maxHp;
    state.heroes.kane.x = spawn.x + 1.5; state.heroes.kane.z = spawn.z + 0.5;
    if (state.heroes.orin?.joined) {
      state.heroes.orin.alive = true;
      state.heroes.orin.hp = state.heroes.orin.maxHp;
      state.heroes.orin.x = spawn.x - 0.8; state.heroes.orin.z = spawn.z + 0.8;
    }
    if (!preserveProfile && !state.heroes.lin.equip?.weapon) {
      for (const h of Object.values(state.heroes)) { if (!h.equip) h.equip = emptyEquip(); }
      state.heroes.lin.equip.weapon = 'rusty_sword';
    }
    state.selected = 'lin';
    if (!preserveProfile) {
      state.bag = Object.keys(keepBag).length ? keepBag : { potion: 2, camp_torch: 1 };
      state.gold = keepGold || 24;
      state.wood = keepWood || 2;
      if (state.gold < 16) state.gold = 16;
    }
    state.recallReady = 0;
    state.dayTime = Math.floor(Terrain.DAY_CYCLE * 0.55);
    state._softLastOpen = { x: spawn.x, z: spawn.z };
    state._softWallCd = 0;
    pushLog(state, '第三章 · 锈蚀矿脉');
    state.dialogue = null;
  } else if (isFormalChapter4(ch)) {
    const keepBag = clone(state.bag || {});
    const keepGold = state.gold | 0;
    const keepWood = state.wood | 0;
    const keepCrafted = !!state.flags?.crafted;
    const keepCh1Done = !!state.flags?.ch1Done || !!keptCampaign.ch1Done;
    const keepCh2Done = !!state.flags?.ch2Done || !!keptCampaign.ch2Done;
    const keepCh3Done = !!state.flags?.ch3Done || !!keptCampaign.ch3Done;
    state.flags = {
      acolyteTalk: false, outerCleared: false, moatOpen: false,
      leftMark: false, rightMark: false, sanctumOpen: false,
      pillarBroken: false, boss4: false, ch4Done: cleared,
      crafted: keepCrafted, outerKills: 0,
      ch1Done: keepCh1Done, boss1: keepCh1Done || !!state.flags?.boss1 || !!keptCampaign.boss1,
      ch2Done: keepCh2Done, boss2: keepCh2Done || !!state.flags?.boss2 || !!keptCampaign.boss2,
      ch3Done: keepCh3Done, boss3: keepCh3Done || !!state.flags?.boss3 || !!keptCampaign.boss3,
      kaneJoined: true, orinJoined: !!state.heroes.orin?.joined || preserveProfile,
    };
    state.vehicles = [];
    for (const h of Object.values(state.heroes)) h.vehicleId = null;
    state.heroes.lin.x = spawn.x; state.heroes.lin.z = spawn.z;
    state.heroes.lin.joined = true; state.heroes.lin.alive = true;
    state.heroes.lin.hp = state.heroes.lin.maxHp;
    state.heroes.kane.joined = true;
    state.heroes.kane.alive = true;
    state.heroes.kane.hp = state.heroes.kane.maxHp;
    state.heroes.kane.x = spawn.x + 1.5; state.heroes.kane.z = spawn.z + 0.5;
    if (state.heroes.orin?.joined) {
      state.heroes.orin.alive = true;
      state.heroes.orin.hp = state.heroes.orin.maxHp;
      state.heroes.orin.x = spawn.x - 0.8; state.heroes.orin.z = spawn.z + 0.8;
    }
    if (!preserveProfile && !state.heroes.lin.equip?.weapon) {
      for (const h of Object.values(state.heroes)) { if (!h.equip) h.equip = emptyEquip(); }
      state.heroes.lin.equip.weapon = 'rusty_sword';
    }
    state.selected = 'lin';
    if (!preserveProfile) {
      state.bag = Object.keys(keepBag).length ? keepBag : { potion: 3, camp_torch: 1 };
      state.gold = keepGold || 30;
      state.wood = keepWood || 2;
      if (state.gold < 20) state.gold = 20;
    }
    state.recallReady = 0;
    state.dayTime = Math.floor(Terrain.DAY_CYCLE * 0.72);
    state._softLastOpen = { x: spawn.x, z: spawn.z };
    state._softWallCd = 0;
    pushLog(state, '第四章 · 猩红祭坛');
    state.dialogue = null;
  }
  if (keptProfile) {
    applyHeroProfile(state, keptProfile.heroes);
    state.bag = clone(keptProfile.bag);
    state.gold = keptProfile.gold | 0;
    state.wood = keptProfile.wood | 0;
    state.score = Math.max(state.score | 0, keptProfile.score | 0);
    state.kills = Math.max(state.kills | 0, keptProfile.kills | 0);
    state.craftedCount = Math.max(state.craftedCount | 0, keptProfile.craftedCount | 0);
    if (keptProfile.selected && state.heroes[keptProfile.selected]?.joined) {
      state.selected = keptProfile.selected;
    }
  }
  state._metaCampaign = mergeCampaign(keptCampaign, campaignFlagsFromState(state));
  if (cleared && isFormalChapter(ch)) applyClearedChapterInstance(state, ch);
  rebuildTerrain(state, ch);
  seedNeutralCamps(state);
  seedHealingSprings(state);
  Diff.scaleEnemyList(state.enemies, state.difficulty, ch);
  if (isFormalChapter(ch) && state.difficulty !== 'normal') {
    const dName = Diff.DIFFICULTIES[state.difficulty]?.name || state.difficulty;
    pushLog(state, `难度 · ${dName}（区域等级 ${Diff.areaLevel(state.difficulty, ch)}）`);
  }
  seedContractBoard(state);
  seedChallengeGate(state);
  seedSideQuests(state);
  revealFog(state);
  seedBuildingGalleryFog(state);
  syncQuest(state);
  refreshHeroPassiveCache(state);
  if (isFormalChapter(ch)) tickStreaming(state, { force: true, skipQuestSync: true });
  markCheckpoint(state);
  event(state, 'chapter', 24, 18, { ch, difficulty: state.difficulty });
  // 章节开场演出挂起；正式游玩 enableCinematics 后播放
  if (cleared) {
    /* 刷本不重播开场 */
  } else if (isLabChapter(ch)) queueCut(state, 'ch1_intro');
  else if (isFormalChapter1(ch)) queueCut(state, 'formal_ch1_intro');
  else if (isFormalChapter2(ch)) queueCut(state, 'formal_ch2_intro');
  else if (isFormalChapter3(ch)) queueCut(state, 'formal_ch3_intro');
  else if (isFormalChapter4(ch)) queueCut(state, 'formal_ch4_intro');
  else queueCut(state, 'ch2_intro');
}

export function setup(ctx, players) {
  const id = players[0] ?? 'player-1';
  const heroes = baseHeroes();
  heroes.lin.equip.weapon = 'rusty_sword';
  const state = {
    selfId: id,
    players: { [id]: { id, connected: true, x: heroes.lin.x, z: heroes.lin.z } },
    heroes,
    selected: 'lin',
    enemies: [],
    interactives: [],
    pickups: [],
    props: [],
    bag: { potion: 1 },
    gold: 0,
    wood: 0,
    chapter: 'lab',
    difficulty: 'normal',
    flags: {},
    quest: null,
    dialogue: null,
    cutscene: null,
    cutAuto: false, // 对话自动翻页，默认关
    bubbles: [],
    _chatCd: {},
    _playCuts: false,
    _pendingCut: null,
    _cutQueue: [],
    panel: null,
    phase: 'playing',
    result: null,
    score: 0,
    best: 0,
    tick: ctx.tick || 0,
    startTick: ctx.tick || 0,
    serial: 0,
    seed: 90210,
    events: [],
    log: [],
    fx: [],
    waveTimer: 0,
    waveActive: false,
    craftedCount: 0,
    kills: 0,
    fog: {},
    questLog: [],
    recallReady: 0,
    dayTime: Math.floor(Terrain.DAY_CYCLE * 0.42),
    dayPhase: 'day',
    visionR: Terrain.VISION_DAY,
    terrain: null,
    vehicles: [],
    checkpoint: null,
    checkpointDirty: false,
  };
  startChapter(state, 'lab');
  Trig.initTriggers(state);
  Trig.emit(state, 'mapInit', {}, fxHelpers(state));
  pushLog(state, '训练场 · 系统回归 — 建筑、船坞、战斗全开放试用');
  return state;
}

export function validateAction(state, playerId, action) {
  if (!action || typeof action !== 'object' || !state.players[playerId]) return false;
  if (action.type === 'restart') return true;
  if (state.result) return false;
  // 撤离可在对话/过场外随时触发；面板打开时先允许离开
  if (action.type === 'leave_chapter') return true;
  if (state.cutscene) {
    return ['cutscene_next', 'cutscene_skip', 'cutscene_auto', 'tick'].includes(action.type);
  }
  if (state.dialogue) return action.type === 'dialogue' || action.type === 'tick';
  if (state.panel === 'forge') return ['craft', 'close_panel', 'tick', 'leave_chapter'].includes(action.type);
  if (state.panel === 'shop') return ['buy', 'sell', 'use', 'equip', 'unequip', 'close_panel', 'tick', 'leave_chapter'].includes(action.type);
  if (state.panel === 'contracts') {
    return ['accept_contract', 'refresh_contracts', 'abandon_contract', 'turn_in_contract', 'close_panel', 'tick', 'leave_chapter'].includes(action.type);
  }
  if (state.panel === 'race_hub') {
    return [
      'race_hire', 'race_shop_buy', 'race_bless', 'race_passive', 'race_quest', 'race_rumor', 'race_scout',
      'race_open_forge', 'craft', 'close_panel', 'tick', 'leave_chapter',
    ].includes(action.type);
  }
  // 出售只能在商店面板；背包内不可隔空卖
  const ok = [
    'move', 'select', 'attack', 'skill', 'interact', 'craft', 'buy', 'use', 'equip', 'unequip',
    'reroll',
    'advance', 'input', 'stop', 'learn', 'alloc_attr', 'recall', 'stance', 'tick', 'close_panel',
    'cutscene_next', 'cutscene_skip', 'cutscene_auto', 'leave_chapter',
    'accept_contract', 'refresh_contracts', 'abandon_contract', 'turn_in_contract',
    'race_hire', 'race_shop_buy', 'race_bless', 'race_passive', 'race_quest', 'race_rumor', 'race_scout', 'race_open_forge',
  ];
  return ok.includes(action.type);
}

function tryJoinKane(state) {
  if (state.flags.kaneJoined) return;
  const lin = state.heroes.lin;
  const formalMeet = isFormalChapter1(state.chapter)
    && state.flags.landedFord
    && dist(lin, state.heroes.kane) < 2.8;
  const labMeet = isLabChapter(state.chapter) && (dist(lin, state.heroes.kane) < 2.5 || state.gold >= 40);
  if (formalMeet || labMeet) {
    state.heroes.kane.joined = true;
    state.heroes.kane.alive = true;
    state.heroes.kane.hp = state.heroes.kane.maxHp;
    state.flags.kaneJoined = true;
    state.score += 30;
    pushLog(state, '凯恩加入队伍：「锤子比剑管用。」');
    event(state, 'join', state.heroes.kane.x, state.heroes.kane.z, { who: 'kane' });
    syncQuest(state);
    queueCut(state, 'kane_join');
  }
}

function finalizePendingWin(state) {
  const pend = state._pendingWin;
  if (!pend || state.result) return;
  state._pendingWin = null;
  if (isFormalChapter(state.chapter)) {
    noteDifficultyClear(state, state.chapter);
  }
  state.result = 'win';
  state.phase = 'win';
  event(state, 'win', pend.x, pend.z, {
    difficulty: Diff.normalizeDifficulty(state.difficulty),
    unlockToast: state._diffUnlockToast || null,
  });
  markCheckpoint(state);
}

function queueCut(state, scriptId, opts = {}) {
  if (!scriptId) return;
  const job = { id: scriptId, after: opts.after || null };
  if (state.cutscene) {
    state._cutQueue = state._cutQueue || [];
    if (!state._cutQueue.some((j) => (j.id || j) === scriptId)) state._cutQueue.push(job);
    return;
  }
  if (state._playCuts) Cut.begin(state, scriptId, { after: job.after });
  else state._pendingCut = job;
}

function beginQueuedCut(state, job) {
  if (!job) return false;
  if (typeof job === 'string') return Cut.begin(state, job, { force: true });
  return Cut.begin(state, job.id, { force: true, after: job.after || null });
}

/** 客户端开局后打开演出开关并播放挂起的开场 */
export function enableCinematics(state) {
  state._playCuts = true;
  if (state._pendingCut && !state.cutscene) {
    const job = state._pendingCut;
    state._pendingCut = null;
    beginQueuedCut(state, job);
  }
}

function tryJoinOrin(state) {
  if (state.flags.orinJoined || !isFormalChapter2(state.chapter)) return;
  if (!state.flags.sealOpen) return;
  const mark = state.interactives.find((i) => i.talk === 'recruit_orin');
  const ox = mark?.x ?? 37;
  const oz = mark?.z ?? 8;
  const near = joinedHeroes(state).some((h) => dist(h, { x: ox, z: oz }) < 2.4);
  if (!near) return;
  state.heroes.orin.joined = true;
  state.heroes.orin.alive = true;
  state.heroes.orin.hp = state.heroes.orin.maxHp;
  state.heroes.orin.x = ox; state.heroes.orin.z = oz;
  state.flags.orinJoined = true;
  state.score += 40;
  state.waveActive = true;
  state.waveTimer = 8 * meta.tickRate;
  pushLog(state, '奥林加入：「守住传送门！」');
  event(state, 'join', ox, oz, { who: 'orin' });
  syncQuest(state);
  queueCut(state, 'orin_join');
}

function registerDynItem(def) {
  if (!def?.id) return null;
  DATA_ITEMS[def.id] = def;
  ITEMS[def.id] = FX.itemAsLegacy(def.id);
  return def.id;
}

/** 对外注册装备定义：工具/物编/测试用（动态装备本来就走这里） */
export function registerItemDef(def) {
  return registerDynItem(def);
}

/**
 * 血印重抽：把一件带词条装备的第 index 条重摇一次。
 * 血印目前唯一的消耗口（Q1），所以拒绝原因要分得清，UI 才好提示：
 * no-affix / no-seal / roll-failed / no-state
 */
export function rerollAffix(state, itemId, index = 0) {
  if (!state) return { ok: false, reason: 'no-state' };
  const def = DATA_ITEMS[itemId];
  if (!def || !Array.isArray(def.affixes) || !def.affixes.length) {
    return { ok: false, reason: 'no-affix' };
  }
  const cost = BALANCE.meta?.rerollBloodSeal ?? 3;
  const prof = state._metaProfile || (state._metaProfile = {});
  const have = prof.bloodSeal | 0;
  if (have < cost) return { ok: false, reason: 'no-seal', cost, have };

  const idx = Math.max(0, Math.min(def.affixes.length - 1, index | 0));
  const base = DATA_ITEMS[def.baseId] || def;
  const rules = base.affixRules || null;
  const old = def.affixes[idx];

  // 最多摇 6 次，尽量换一条不同的词条；摇不出就用第一次的结果
  let picked = null;
  for (let i = 0; i < 6 && !picked; i += 1) {
    const rolled = Affix.rollAffixesForSlot(def.slot, def.rarity || 'common', def.ilvl || 8, () => rand(state), rules);
    const cand = rolled.find((a) => a.affixId !== old?.affixId);
    if (cand) picked = cand;
    else if (rolled.length && i === 5) picked = rolled[0];
  }
  if (!picked) return { ok: false, reason: 'roll-failed' };

  def.affixes = def.affixes.map((a, i) => (i === idx ? picked : a));
  def.statMods = Affix.applyAffixesToBaseline(base.statMods || {}, def.affixes);
  registerDynItem(def);
  prof.bloodSeal = have - cost;
  const hero = state.heroes[state.selected] || state.heroes.lin;
  event(state, 'reroll', hero?.x ?? 8, hero?.z ?? 20, { itemId, before: old?.text || '', after: picked.text });
  pushLog(state, `血印重抽：${def.name} → ${picked.text}（-${cost} 血印）`);
  markCheckpoint(state);
  return { ok: true, cost, before: old?.text || '', after: picked.text, affix: picked, left: prof.bloodSeal };
}

/** 群落/头目掉落：底材 + 词条动态装备 */
function grantAffixedDrop(state, opts = {}) {
  let baseId = opts.baseId && DATA_ITEMS[opts.baseId] ? opts.baseId : null;
  if (!baseId) {
    baseId = Affix.generateAffixedItem(() => rand(state), opts).baseId;
  }
  const base = DATA_ITEMS[baseId];
  if (!base) return null;
  const ch = typeof state.chapter === 'number' ? state.chapter : 1;
  const diff = Diff.normalizeDifficulty(state.difficulty);
  const rolled = Affix.generateAffixedItem(() => rand(state), {
    ...opts,
    baseId,
    affixRules: base.affixRules || opts.affixRules || null,
    mf: opts.mf ?? Diff.mfBias(diff),
    ilvl: opts.ilvl ?? Diff.lootIlvl(diff, ch, { boss: !!opts.boss, elite: !!opts.elite }),
  });
  const mods = Affix.applyAffixesToBaseline(base.statMods || {}, rolled.affixes);
  const uid = `ax_${state.serial + 1}_${Math.floor(rand(state) * 1e6)}`;
  const affixText = (rolled.affixes || []).map((a) => a.text).join(' · ');
  const def = {
    id: uid,
    name: `${rolled.labelPrefix}·${base.name}`,
    slot: base.slot || rolled.slot,
    category: 'equip',
    statMods: mods,
    onUseAbility: null,
    passiveAbilities: [],
    rarity: rolled.rarity,
    baseId: rolled.baseId,
    affixes: rolled.affixes,
    ilvl: rolled.ilvl,
    sellPrice: 12 + (rolled.affixes?.length || 0) * 8,
  };
  registerDynItem(def);
  const where = tryAutoEquip(state, uid, state.selected);
  pushLog(state, `获得 ${def.name}${affixText ? `（${affixText}）` : ''} · ${where === 'equip' ? '已装备' : '入包'}`);
  if (rolled.rarity === 'legendary') {
    if (!state._metaProfile) state._metaProfile = {};
    state._metaProfile = Ach.bumpStat(state._metaProfile, 'legendaryLooted', 1);
    syncAchievements(state);
  }
  return uid;
}

function noteShoreKill(state, enemy) {
  if (!isFormalChapter1(state.chapter) || state.instanceCleared) return;
  if (!state.flags?.gateOpen || state.flags.shoreCleared) return;
  if (enemy?.boss || enemy?.visualTest) return;
  const rid = MapBp.regionAt(enemy.x, enemy.z, state.mapBlueprint);
  const shoreRegion = rid === 'R1_millshore' || rid === 'R1b_cove';
  const dockAmbush = !!enemy.ambush || String(enemy.id || '').startsWith('dock');
  const cid = enemy.campId || '';
  const shoreCamp = !!enemy.neutralCamp && (
    cid.includes('pk_mill') || cid.includes('pk_cove') || cid.includes('farm_roam_R1')
  );
  if (!shoreRegion && !dockAmbush && !shoreCamp) return;
  state.flags.shoreKills = (state.flags.shoreKills | 0) + 1;
  const need = BALANCE.stage.s2ShoreKills | 0;
  if ((state.flags.shoreKills | 0) >= need) {
    state.flags.shoreCleared = true;
    pushLog(state, '磨坊岸兽群已肃清 — 可以去修船坞了');
    syncQuest(state);
  }
}

function awardKill(state, enemy) {
  state.kills += 1;
  state.gold += enemy.gold;
  let xpGain = enemy.xp | 0;
  // S1：开门前略抬 XP，避免出村前卡级焦虑；开门后走全局曲线
  if (isFormalChapter1(state.chapter) && !state.flags?.gateOpen && !state.instanceCleared) {
    xpGain = Math.round(xpGain * (BALANCE.xp.s1KillMul || 1.15));
  }
  state.score += xpGain;
  state.wood += enemy.boss ? 12 : 3;
  for (const h of joinedHeroes(state)) {
    h.xp += xpGain;
    while (h.xp >= xpToNextLevel(h.level)) {
      h.xp -= xpToNextLevel(h.level);
      h.level += 1;
      h.skillPts += BALANCE.levelUp.skillPts | 0;
      h.attrPts = (h.attrPts | 0) + (BALANCE.levelUp.attrPts | 0);
      h.maxHp += BALANCE.levelUp.maxHp | 0;
      h.hp = h.maxHp;
      h.atk += BALANCE.levelUp.atk | 0;
    }
  }
  noteShoreKill(state, enemy);
  // 中立群落：材料 + 词条装备掉落
  if (enemy.neutralCamp) {
    if (rand(state) < 0.45) bagAdd(state.bag, 'iron_ore', 1);
    if (rand(state) < 0.28) bagAdd(state.bag, 'potion', 1);
    if (enemy.campAffix && rand(state) < 0.22) {
      bagAdd(state.bag, 'speed_rune', 1);
      pushLog(state, '群落掉落符文碎片');
    }
    const elite = !!enemy.campAffix || (enemy.tier | 0) >= 3;
    const dropChance = elite ? 0.42 : 0.16;
    if (rand(state) < dropChance) {
      const id = grantAffixedDrop(state, { elite });
      if (id) event(state, 'loot', enemy.x, enemy.z, { item: id, affix: true });
    }
  } else if (enemy.boss && isFormalChapter(state.chapter) && rand(state) < 0.85) {
    grantAffixedDrop(state, { boss: true, rarity: 'rare' });
  }
  noteContractKill(state, enemy);
  if (enemy.challengeBoss) {
    onChallengeBossKill(state, enemy);
    return;
  }
  if (isFormalChapter1(state.chapter) && enemy.id?.startsWith('gn')) {
    state.flags.gnollKills = (state.flags.gnollKills || 0) + 1;
    if (state.flags.gnollKills >= 3) {
      state.flags.gnollsCleared = true;
      if (!state.flags.gateKey) {
        state.flags.gateKey = true;
        pushLog(state, '豺狼人丢下北门钥匙');
      }
    }
  }
  if (isFormalChapter2(state.chapter) && enemy.id?.startsWith('har')) {
    state.flags.harassKills = (state.flags.harassKills || 0) + 1;
    if (state.flags.harassKills >= 3) {
      state.flags.harassCleared = true;
      pushLog(state, '西侧骚扰已肃清');
    }
  }
  if (isFormalChapter3(state.chapter) && enemy.id?.startsWith('rust')) {
    state.flags.rustKills = (state.flags.rustKills || 0) + 1;
    if (state.flags.rustKills >= 3) {
      state.flags.rustCleared = true;
      pushLog(state, '锈蚀鼠群已肃清');
      syncQuest(state);
    }
  }
  if (isFormalChapter3(state.chapter) && enemy.id?.startsWith('sludge')) {
    state.flags.sludgeKills = (state.flags.sludgeKills || 0) + 1;
    if (state.flags.sludgeKills >= 3) {
      state.flags.sludgeCleared = true;
      pushLog(state, '矿道淤怪已肃清');
      syncQuest(state);
    }
  }
  if (isFormalChapter3(state.chapter) && enemy.id === 'jailer' && !state.flags.cageKey) {
    state.flags.cageKey = true;
    state.score += 20;
    pushLog(state, '狱卒掉落牢门钥匙');
    syncQuest(state);
    markCheckpoint(state);
  }
  if (enemy.id === 'boss_vanguard' && isFormalChapter1(state.chapter) && !state.flags.ch1Done) {
    state.flags.boss1 = true;
    state.flags.ch1Done = true;
    state.score += 120;
    pushLog(state, '血契残页在余烬中浮现 — 第一章落幕');
    // 先播落幕演出，再结算；立刻 result=win 会停掉 tick，演出卡在空白旁白框
    state._pendingWin = { x: enemy.x, z: enemy.z };
    if (state._playCuts) queueCut(state, 'ch1_win');
    else finalizePendingWin(state);
    markCheckpoint(state);
  }
  if ((enemy.id === 'boss_canyon' || enemy.id === 'boss2') && isFormalChapter2(state.chapter) && !state.flags.ch2Done) {
    state.flags.boss2 = true;
    state.flags.ch2Done = true;
    state.score += 140;
    pushLog(state, '峡谷领主倒下 — 断桥夜戍落幕');
    state._pendingWin = { x: enemy.x, z: enemy.z };
    if (state._playCuts) queueCut(state, 'ch2_win');
    else finalizePendingWin(state);
    markCheckpoint(state);
  }
  if ((enemy.id === 'boss_overseer' || enemy.id === 'boss3') && isFormalChapter3(state.chapter) && !state.flags.ch3Done) {
    state.flags.boss3 = true;
    state.flags.ch3Done = true;
    if (!state.flags.hostageFreed) state.flags.hostageFreed = true;
    state.score += 150;
    pushLog(state, '矿脉监工倒下 — 锈蚀矿脉落幕');
    state._pendingWin = { x: enemy.x, z: enemy.z };
    if (state._playCuts) queueCut(state, 'ch3_win');
    else finalizePendingWin(state);
    markCheckpoint(state);
  }
  if (isFormalChapter4(state.chapter) && enemy.id?.startsWith('out')) {
    state.flags.outerKills = (state.flags.outerKills || 0) + 1;
    if (state.flags.outerKills >= 3) {
      state.flags.outerCleared = true;
      pushLog(state, '外廊守卫已肃清');
      syncQuest(state);
    }
  }
  if ((enemy.id === 'boss_altar' || enemy.id === 'boss4') && isFormalChapter4(state.chapter) && !state.flags.ch4Done) {
    state.flags.boss4 = true;
    state.flags.ch4Done = true;
    state.score += 180;
    pushLog(state, '猩红祭主倒下 — 战役终章落幕');
    state._pendingWin = { x: enemy.x, z: enemy.z };
    if (state._playCuts) queueCut(state, 'ch4_win');
    else finalizePendingWin(state);
    markCheckpoint(state);
  }
  if (enemy.id === 'isle_boss' && !state.flags.islandGem) {
    bagAdd(state.bag, 'mystic_gem');
    state.flags.islandGem = true;
    state.score += 40;
    pushLog(state, '取得神秘宝石！孤岛任务完成');
    event(state, 'loot', enemy.x, enemy.z, { item: 'mystic_gem' });
    queueCut(state, 'island_gem');
  }
  if (enemy.id === 'boss1' && isLabChapter(state.chapter) && !state.flags._cutBoss1) {
    state.flags._cutBoss1 = true;
    queueCut(state, 'boss1_fall');
  }
  syncQuest(state);
  event(state, 'kill', enemy.x, enemy.z, { boss: !!enemy.boss });
  applyDeathMechanic(state, enemy);
  Trig.emit(state, 'unitDeath', {
    unitId: enemy.id, boss: !!enemy.boss, kind: 'enemy', unit: enemy, chapter: state.chapter,
  }, fxHelpers(state));
  Trig.emit(state, 'goldChanged', { gold: state.gold }, fxHelpers(state));
}

function reviveHero(state, hero, ratio, by) {
  if (!hero) return;
  hero.downed = false;
  hero.alive = true;
  hero.hp = Math.max(1, Math.round(hero.maxHp * ratio));
  hero.downUntil = 0;
  hero.targetId = null;
  state.wipeUntil = 0;
  pushLog(state, by ? `${by}救起了${hero.name}` : `${hero.name}重新站起`);
  event(state, 'revive', hero.x, hero.z, { who: hero.id });
}

/**
 * 难度机制：精英/头目倒下时的血雾爆裂（噩梦/地狱）。
 * 只打精英及以上，半径与伤害比例读 difficulty.mechanics.eliteBlast。
 */
function applyDeathMechanic(state, enemy) {
  const blast = Diff.mechanicsOf(state.difficulty).eliteBlast;
  if (!blast) return;
  const isElite = !!(enemy.boss || enemy.campAffix || (enemy.tier | 0) >= 2);
  if (!isElite) return;
  const radius = blast.radius || 2.4;
  let hit = 0;
  for (const h of joinedHeroes(state)) {
    if (!h.alive || h.downed) continue;
    const dist = Math.hypot((h.x || 0) - (enemy.x || 0), (h.z || 0) - (enemy.z || 0));
    if (dist > radius) continue;
    const dmg = Math.max(1, Math.round((h.maxHp || 60) * (blast.maxHpPct ?? 0.12)));
    dealDamage(state, h, dmg, enemy, 'fire');
    hit += 1;
  }
  if (hit) {
    pushLog(state, `${enemy.name || '精英'}崩解，血雾炸开`);
    event(state, 'blast', enemy.x, enemy.z, { radius, hit });
  }
}

function addThreat(enemy, hero, amount) {
  if (!enemy || enemy.kind !== 'enemy' || !hero || hero.kind !== 'hero') return;
  if (!enemy.threat) enemy.threat = {};
  const mul = hero.role === 'str' ? 1.45 : hero.role === 'int' ? 0.75 : 1;
  enemy.threat[hero.id] = (enemy.threat[hero.id] || 0) + amount * mul;
}

function dealDamage(state, target, amount, src, kind = 'phys') {
  if (!target || !target.alive || target.downed) return 0;
  const school = src?.dmgKind || kind || 'phys';
  const equip = target.kind === 'hero' ? (target.equip || emptyEquip()) : {};
  const pow = target.kind === 'vehicle'
    ? { atk: 0, def: target.def || 0, armor: target.armor || 'medium', magicDef: 0 }
    : unitPower(target, equip);
  // 视觉测试假人：压低玩家输出，方便长时间看动画
  let incoming = target.visualTest ? amount * 0.12 : amount;
  const srcPow = src?.kind === 'hero' ? unitPower(src, src.equip || emptyEquip()) : null;
  // 猎魔词条：对精英/头目/群落词缀怪增伤
  if (srcPow && (target.boss || target.campAffix || (target.tier | 0) >= 3)) {
    if (srcPow.eliteMul > 0) incoming *= 1 + srcPow.eliteMul;
  }
  // 普攻/技能命中：基础暴击（刺 20% / 法 12% / 其他 15%），装备的暴击率与暴伤直接叠上去
  const critChance = (school === 'pierce' ? 0.2 : school === 'magic' ? 0.12 : 0.15) + (srcPow?.crit || 0);
  const crit = rand(state) < critChance;
  if (crit) incoming *= 1.5 + (srcPow?.critMul || 0);
  const dmg = calcDamage(incoming, pow.def, school, pow.armor, pow.magicDef || 0);
  target.hp -= dmg;
  // 难度机制：被怪命中叠灼烧（地狱专属），层数与时长都在 difficulty.mechanics 里
  if (target.kind === 'hero' && src && src.kind === 'enemy' && dmg > 0) {
    const burn = Diff.mechanicsOf(state.difficulty).burnOnHit;
    if (burn) {
      if (!target.buffs) target.buffs = {};
      const cur = target.buffs.burn;
      const stacks = Math.min(burn.max || 3, (cur?.stacks || 0) + (burn.stacks || 1));
      target.buffs.burn = { id: 'burn', stacks, until: state.tick + (burn.duration || 150) };
    }
  }
  // 吸血：打出多少补多少，按比例且不超过自身上限
  if (srcPow && srcPow.lifesteal > 0 && src?.alive && dmg > 0) {
    const heal = Math.max(1, Math.round(dmg * srcPow.lifesteal));
    if ((src.hp | 0) < (src.maxHp | 0)) {
      src.hp = Math.min(src.maxHp, (src.hp | 0) + heal);
      event(state, 'heal', src.x, src.z, { amount: heal, src: src.id, tag: 'lifesteal' });
    }
  }
  addThreat(target, src, dmg);
  event(state, 'hit', target.x, target.z, { dmg, src: src?.id, school, crit: !!crit });
  if (target.hp <= 0) {
    target.hp = 0; target.alive = false;
    if (target.kind === 'enemy') awardKill(state, target);
    else if (target.kind === 'vehicle') {
      Veh.destroyVehicle(state, target, vehHelpers());
      if (!joinedHeroes(state).length) {
        if (isFormalChapter(state.chapter)) {
          pushLog(state, '全员落水…誓石正在召回灵魂');
          state.wipeUntil = state.tick + 1;
        } else {
          state.result = 'loss';
          state.phase = 'loss';
          pushLog(state, '全员落水，远征失败');
          event(state, 'loss', target.x, target.z);
        }
      }
    } else {
      target.downed = true;
      target.targetId = null;
      target.downUntil = state.tick + 25 * meta.tickRate;
      pushLog(state, `${target.name} 倒地！队友靠近或找牧师可救起`);
      if (!joinedHeroes(state).length) {
        if (isFormalChapter(state.chapter)) {
          state.wipeUntil = state.tick + 8 * meta.tickRate;
          pushLog(state, '全队倒地…誓石共鸣倒计时');
        } else {
          state.wipeUntil = state.tick + 15 * meta.tickRate;
          pushLog(state, '全队倒地，15 秒内回到牧师处，否则远征失败');
        }
      }
    }
  }
  return dmg;
}

/** 正式第1章：河心以东且非水域 → 视为已登东岸 */
function onFormalEastBank(state, x, z) {
  if (Terrain.tileAt(state.terrain, x, z) === Terrain.TILE.WATER) return false;
  const ford = state.mapBlueprint?.regions?.find((r) => r.id === 'R2_ford');
  if (ford && MapBp.pointInPoly(x, z, ford.poly)) return true;
  const cove = state.mapBlueprint?.regions?.find((r) => r.id === 'R1b_cove');
  if (cove && MapBp.pointInPoly(x, z, cove.poly)) return true;
  const riverAx = state.terrain?.riverAx
    ?? state.mapBlueprint?.barriers?.find((b) => b.kind === 'river')?.anchor?.x
    ?? 28;
  // 河心东侧陆地（含河岸缝，不依赖未缩放的 31.5 阈值）
  return x >= riverAx + 1.2;
}

function grantLandedFord(state, hero = null) {
  if (!isFormalChapter1(state.chapter) || state.flags.landedFord) return false;
  if (!state.flags.dockOk) return false;
  state.flags.landedFord = true;
  state.score += 30;
  if (hero) state._softLastOpen = { x: hero.x, z: hero.z };
  pushLog(state, '小队登上东岸渡口沙洲');
  syncQuest(state);
  markCheckpoint(state);
  return true;
}

function tickFormalFord(state) {
  if (!isFormalChapter1(state.chapter) || state.flags.landedFord) return;
  if (!state.flags.dockOk) return;
  for (const h of joinedHeroes(state)) {
    if (h.vehicleId) continue;
    if (!onFormalEastBank(state, h.x, h.z)) continue;
    grantLandedFord(state, h);
    break;
  }
}

/** 空气墙第二阀门：逻辑隔离未开放区；闯入则演出并推回 */
function triggerSoftWall(state, hero) {
  const flags = state.flags || {};
  const bp = state.mapBlueprint;
  const last = (state._softLastOpen && MapBp.isOpenAt(state._softLastOpen.x, state._softLastOpen.z, flags, bp))
    ? state._softLastOpen
    : (MapBp.openSpawnHint(flags, bp) || { x: hero.x, z: hero.z });
  // 闯入方向 → 身后（开放区内再走一小段）
  const dx = last.x - hero.x;
  const dz = last.z - hero.z;
  const d = Math.hypot(dx, dz) || 1;
  // 先逻辑夹回开放区，避免被物理门挡住走不回去
  hero.x = last.x;
  hero.z = last.z;
  let tx = last.x + (dx / d) * 1.5;
  let tz = last.z + (dz / d) * 1.5;
  if (!MapBp.isOpenAt(tx, tz, flags, bp) || !Terrain.isWalkable(state.terrain, tx, tz, hero)) {
    tx = last.x;
    tz = last.z;
  }
  state._softWallCd = (state.tick || 0) + 110;
  state._softLastOpen = { x: last.x, z: last.z };
  hero.targetId = null;
  hero.explicitTarget = false;
  hero.hold = false;
  hero.playerMove = true;
  hero.tx = tx;
  hero.tz = tz;
  clearNav(hero);
  hero.y = Terrain.heightAt(state.terrain, hero.x, hero.z);
  pushLog(state, '还有事要做不要到处乱跑');
  event(state, 'soft_wall', hero.x, hero.z, { toX: tx, toZ: tz });
  // 强制演出（不依赖 _playCuts），台词后往身后走一小段
  Cut.begin(state, 'soft_wall_nudge', { force: true, push: { x: tx, z: tz }, skipable: true });
}

function tickCliffFall(state) {
  if (!isFormalChapter(state.chapter) || !state.terrain?.cliffFallCells?.size) return;
  if (state.result || state.cutscene) return;
  if ((state.tick || 0) < (state._cliffFallCd || 0)) return;
  for (const h of Object.values(state.heroes || {})) {
    if (!h?.joined || !h.alive || h.vehicleId) continue;
    if (!MapBp.inCliffFallCell(state.terrain, h.x, h.z)) continue;
    const safe = state._softLastOpen
      || oathstonePos(state)
      || { x: h.x, z: h.z };
    h.x = safe.x;
    h.z = safe.z;
    h.tx = safe.x;
    h.tz = safe.z;
    h.playerMove = false;
    h.hold = true;
    h.targetId = null;
    clearNav(h);
    h.y = Terrain.heightAt(state.terrain, h.x, h.z);
    state._cliffFallCd = (state.tick || 0) + 40;
    pushLog(state, '失足坠崖…誓石余烬将你拽回安全处');
    event(state, 'revive', safe.x, safe.z, { cliffFall: true });
    if (isFormalChapter(state.chapter)) {
      if (!state._metaProfile) state._metaProfile = {};
      state._metaProfile = Ach.markFlagMap(state._metaProfile, 'cliffChapters', state.chapter);
      syncAchievements(state);
    }
    break;
  }
}

/** 已通关章 / 刷本实例：关闭区域逻辑墙 */
function softWallsDisabled(state) {
  if (state.instanceCleared || state.flags?.instanceCleared) return true;
  const done = chapterDoneKey(state.chapter);
  if (done && state.flags?.[done]) return true;
  if (isFormalChapter(state.chapter) && isChapterClearedInMeta({
    v: 4,
    campaign: state._metaCampaign || {},
  }, state.chapter)) return true;
  if (state.mapBlueprint && MapBp.allRegionsOpen(state.flags || {}, state.mapBlueprint)) return true;
  return false;
}

function tickRegionSoftWall(state) {
  if (!isFormalChapter(state.chapter) || !state.mapBlueprint) return;
  if (state.result) return;
  // 已通关章节不再推回（刷本 / 章末全开）
  if (softWallsDisabled(state)) return;
  const hero = state.heroes[state.selected];
  if (!hero?.alive || !hero.joined || hero.vehicleId) return;
  // 船上/水上不拦（渡河是阶段设计）
  if (Terrain.tileAt(state.terrain, hero.x, hero.z) === Terrain.TILE.WATER) return;

  // 乘船登东岸：先记账再判软墙，避免河岸缝把人弹回西岸、船留对岸
  if (isFormalChapter1(state.chapter) && onFormalEastBank(state, hero.x, hero.z)) {
    grantLandedFord(state, hero);
  }

  const flags = state.flags || {};
  const bp = state.mapBlueprint;
  if (MapBp.isOpenAt(hero.x, hero.z, flags, bp)) {
    state._softLastOpen = { x: hero.x, z: hero.z };
    return;
  }

  const last = state._softLastOpen;
  if ((state.tick || 0) < (state._softWallCd || 0)) {
    // CD 内硬夹回：逻辑隔离兜底
    const snap = (last && MapBp.isOpenAt(last.x, last.z, flags, bp))
      ? last
      : (MapBp.openSpawnHint(flags, bp) || { x: 12, z: 6 });
    hero.x = snap.x;
    hero.z = snap.z;
    hero.tx = snap.x;
    hero.tz = snap.z;
    hero.playerMove = false;
    hero.hold = true;
    clearNav(hero);
    hero.y = Terrain.heightAt(state.terrain, hero.x, hero.z);
    return;
  }
  triggerSoftWall(state, hero);
}

function tickRescue(state) {
  for (const h of Object.values(state.heroes)) {
    if (!h.joined || !h.downed) continue;
    const savior = joinedHeroes(state).find((a) => dist(a, h) < 1.8);
    if (savior) reviveHero(state, h, 0.4, savior.name);
  }
  if (joinedHeroes(state).length) state.wipeUntil = 0;
  else if (state.wipeUntil && state.tick >= state.wipeUntil) {
    if (isFormalChapter(state.chapter)) {
      partyReviveAtOathstone(state);
    } else {
      state.result = 'loss';
      state.phase = 'loss';
      event(state, 'loss', 8, 28);
      pushLog(state, '救援失败，远征中止');
    }
  }
}

function castSkill(state, hero, slot, opts = {}) {
  if (!hero?.joined || !hero.alive) {
    deny(state, '主控无法施法');
    return false;
  }
  const sid = hero.skills[slot];
  if (!sid) {
    deny(state, '该技能栏位为空');
    return false;
  }
  const sk = SKILLS[sid];
  const lv = hero.skillLv?.[slot] || 0;
  if (lv <= 0) {
    deny(state, '技能尚未习得，点左上角 + 升级');
    return false;
  }
  if (state.tick < (hero.cds?.[slot] || 0)) {
    const left = Math.ceil(((hero.cds?.[slot] || 0) - state.tick) / meta.tickRate);
    deny(state, `技能冷却中（${Math.max(1, left)}s）`);
    return false;
  }
  const manaNeed = sk?.mana || 0;
  if ((hero.mana || 0) < manaNeed) {
    deny(state, '法力不足');
    return false;
  }
  const aimOpts = {};
  if (Number.isFinite(opts.aim)) {
    hero.facing = opts.aim;
    hero.lastAim = opts.aim;
    aimOpts.aim = opts.aim;
  }
  if (Number.isFinite(opts.ax) && Number.isFinite(opts.az)) {
    aimOpts.ax = opts.ax;
    aimOpts.az = opts.az;
  }
  const ok = FX.castAbility(state, hero, sid, fxHelpers(state), { slot, ...aimOpts });
  if (!ok) deny(state, '技能释放失败');
  return ok;
}

function doInteract(state, preferId = null) {
  const hero = state.heroes[state.selected] || joinedHeroes(state)[0];
  if (!hero) return;
  // 按距离优先，避免门前误开铁匠/商店；可指定 preferId
  const near = state.interactives
    .filter((it) => {
      const r = it.type === 'heal_spring'
        ? Math.max(config.interactRadius, BALANCE.spring.promptRadius || 4.5)
        : config.interactRadius;
      return dist(hero, it) <= r + 0.05;
    })
    .sort((a, b) => {
      if (preferId) {
        if (a.id === preferId) return -1;
        if (b.id === preferId) return 1;
      }
      return dist(hero, a) - dist(hero, b);
    });
  for (const it of near) {
    if (it.type === 'chest' && !it.opened) {
      it.opened = true;
      const gained = [];
      for (const loot of it.loot || []) {
        const name = ITEMS[loot]?.name || loot;
        gained.push(name);
        if (ITEMS[loot]?.slot) tryAutoEquip(state, loot, hero.id);
        else bagAdd(state.bag, loot);
      }
      const woodGain = it.bonusWood | 0;
      if (woodGain) {
        state.wood += woodGain;
        gained.push(`木材×${woodGain}`);
      }
      const goldGain = 12 + (it.bonusGold | 0);
      state.gold += goldGain;
      gained.push(`金币×${goldGain}`);
      state.score += 15;
      const lootText = gained.length ? gained.join('、') : '空空如也';
      pushLog(state, `打开宝箱：获得 ${lootText}`);
      event(state, 'chest', it.x, it.z, { lootText, loot: [...(it.loot || [])], gold: goldGain, wood: woodGain });
      Trig.emit(state, 'goldChanged', { gold: state.gold }, fxHelpers(state));
      Trig.emit(state, 'interact', { interactiveId: it.id, type: it.type }, fxHelpers(state));
      syncQuest(state);
      return;
    }
    if (it.type === 'heal_spring') {
      useSpring(state, it.id);
      return;
    }
    if (it.type === 'npc' && it.talk === 'heal') {
      for (const h of Object.values(state.heroes)) {
        if (!h.joined) continue;
        if (!h.alive || h.downed) reviveHero(state, h, 1, '牧师');
        else h.hp = h.maxHp;
      }
      pushLog(state, '牧师为队伍疗伤并扶起倒地者');
      event(state, 'heal', it.x, it.z);
      return;
    }
    if (it.type === 'npc' && it.talk === 'recruit_orin') { tryJoinOrin(state); return; }
    if (it.type === 'npc' && it.talk === 'mayor') {
      if (!state.flags.mayorTalk) {
        state.flags.mayorTalk = true;
        pushLog(state, '村长：北门外的豺狼人抢了钥匙，先清掉它们！');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'npc' && it.talk === 'quartermaster') {
      if (!state.flags.quartermasterTalk) {
        state.flags.quartermasterTalk = true;
        pushLog(state, '军需官：西侧有骚扰，取火种点烽火，浓雾才会退！');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'npc' && it.talk === 'craftsman') {
      if (!state.flags.craftsmanMet) {
        state.flags.craftsmanMet = true;
        pushLog(state, '桥工：绞盘卡死了。过去帮我把吊桥重新绞起来！');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'npc' && it.talk === 'foreman') {
      if (!state.flags.foremanTalk) {
        state.flags.foremanTalk = true;
        pushLog(state, '工头：锈鼠叼走了齿轮。清掉它们，再修竖井闸！');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'npc' && it.talk === 'miner') {
      if (!state.flags.minerMet) {
        state.flags.minerMet = true;
        pushLog(state, '矿工：狱卒拿着牢门钥匙。救里面的人！');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'npc' && it.talk === 'hostage') {
      if (!state.flags.cageOpen) { deny(state, '牢门还锁着'); return; }
      if (!state.flags.hostageFreed) {
        state.flags.hostageFreed = true;
        state.score += 25;
        pushLog(state, '人质脱困：「监工就在前面！」');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'npc' && it.talk === 'acolyte') {
      if (!state.flags.acolyteTalk) {
        state.flags.acolyteTalk = true;
        pushLog(state, '侍僧：先清外廊，再扳水闸。双翼印记才能开血门。');
        syncQuest(state);
        markCheckpoint(state);
      }
      return;
    }
    if (it.type === 'lever') {
      if (state.flags.moatOpen) { deny(state, '水闸已经开启'); return; }
      if (!state.flags.acolyteTalk) { deny(state, '先与侍僧会合'); return; }
      if (!state.flags.outerCleared) { deny(state, '先肃清外廊守卫'); return; }
      state.flags.moatOpen = true;
      state.score += 30;
      pushLog(state, '水闸落下 — 护城河桥面接通！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'moat_open');
      return;
    }
    if (it.type === 'mark') {
      const left = it.wing === 'left';
      const flag = left ? 'leftMark' : 'rightMark';
      if (state.flags[flag]) { pushLog(state, left ? '左翼印记已取得' : '右翼印记已取得'); return; }
      state.flags[flag] = true;
      state.score += 20;
      pushLog(state, left ? '取得左翼印记' : '取得右翼印记');
      if (state.flags.leftMark && state.flags.rightMark) pushLog(state, '双印齐全 — 去开血门');
      syncQuest(state);
      markCheckpoint(state);
      return;
    }
    if (it.type === 'blood_door') {
      if (state.flags.sanctumOpen) { deny(state, '血门已经开启'); return; }
      if (!state.flags.leftMark || !state.flags.rightMark) {
        deny(state, '需要左、右翼两枚印记才能开启血门');
        return;
      }
      state.flags.sanctumOpen = true;
      state.score += 40;
      pushLog(state, '双印齐亮 — 血门裂开！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'sanctum_open');
      return;
    }
    if (it.type === 'pillar') {
      if (it.broken || state.flags.pillarBroken) { deny(state, '石柱已经崩裂'); return; }
      it.broken = true;
      state.flags.pillarBroken = true;
      state.score += 25;
      const altar = state.enemies.find((e) => e.id === 'boss_altar' && e.alive);
      if (altar) {
        altar.atk = Math.max(8, Math.round((altar.atk || 20) * 0.72));
        altar.maxHp = Math.max(80, Math.round((altar.maxHp || 200) * 0.85));
        altar.hp = Math.min(altar.hp, altar.maxHp);
        pushLog(state, '狂暴石柱崩裂 — 祭主威势减弱！');
      } else {
        pushLog(state, '狂暴石柱崩裂');
      }
      markCheckpoint(state);
      return;
    }
    if (it.type === 'crate' && it.ember) {
      if (state.flags.gotEmber) { deny(state, '火种已经取走'); return; }
      state.flags.gotEmber = true;
      state.score += 15;
      pushLog(state, '取得营火火种 — 去点烽火台');
      syncQuest(state);
      markCheckpoint(state);
      return;
    }
    if (it.type === 'crate' && it.gear) {
      if (state.flags.gotGear) { deny(state, '齿轮已经取走'); return; }
      if (!state.flags.rustCleared) { deny(state, '先肃清锈蚀鼠群'); return; }
      state.flags.gotGear = true;
      state.score += 15;
      pushLog(state, '取得升降齿轮 — 去修竖井闸');
      syncQuest(state);
      markCheckpoint(state);
      return;
    }
    if (it.type === 'elevator') {
      if (state.flags.elevatorOpen) { deny(state, '竖井闸已经打开'); return; }
      if (!state.flags.foremanTalk) { deny(state, '先与工头会合'); return; }
      if (!state.flags.gotGear) { deny(state, '需要齿轮才能修复升降闸'); return; }
      if (!state.flags.rustCleared) { deny(state, '先肃清锈蚀鼠群'); return; }
      state.flags.elevatorOpen = true;
      state.score += 30;
      pushLog(state, '齿轮咬合 — 竖井闸降下通道！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'elevator_open');
      return;
    }
    if (it.type === 'pump') {
      if (state.flags.floodDrained) { deny(state, '水泵仍在轰鸣'); return; }
      if (!state.flags.sludgeCleared) { deny(state, '先肃清矿道淤怪，再启泵'); return; }
      state.flags.floodDrained = true;
      state.score += 35;
      pushLog(state, '水泵狂转 — 淹水路段被抽干！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'flood_drain');
      return;
    }
    if (it.type === 'cage') {
      if (state.flags.cageOpen) { deny(state, '牢门已经打开'); return; }
      if (!state.flags.minerMet) { deny(state, '先与被困矿工会合'); return; }
      if (!state.flags.cageKey) { deny(state, '需要牢门钥匙'); return; }
      state.flags.cageOpen = true;
      state.flags.hostageFreed = true;
      state.score += 40;
      pushLog(state, '钥匙转动 — 人质牢门打开！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'cage_open');
      return;
    }
    if (it.type === 'beacon') {
      if (state.flags.fogCleared) { deny(state, '烽火仍在燃烧'); return; }
      if (!state.flags.gotEmber) { deny(state, '需要火种才能点燃烽火'); return; }
      if (!state.flags.harassCleared) { deny(state, '先肃清西侧骚扰，再点烽火'); return; }
      state.flags.fogCleared = true;
      state.score += 30;
      pushLog(state, '烽火冲天 — 浓雾墙散开！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'fog_clear');
      return;
    }
    if (it.type === 'winch') {
      if (state.flags.bridgeFixed) { deny(state, '吊桥已经修好'); return; }
      if (!state.flags.craftsmanMet) { deny(state, '先与桥工会合，再动手修桥'); return; }
      if (state.wood < 4) { deny(state, '需要 4 木材才能修好绞盘'); return; }
      state.wood -= 4;
      state.flags.bridgeFixed = true;
      state.score += 35;
      pushLog(state, '绞盘咬合 — 吊桥落下！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'bridge_fix');
      return;
    }
    if (it.type === 'seal') {
      if (state.flags.sealOpen) { deny(state, '法阵门已经开启'); return; }
      if (!state.flags.runes3) { deny(state, '需要 3 枚符文石才能开启法阵'); return; }
      state.flags.sealOpen = true;
      state.score += 35;
      pushLog(state, '符文共鸣 — 法阵门裂开！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'seal_open');
      return;
    }
    if (it.type === 'gate') {
      if (state.flags.gateOpen) { deny(state, '镇门已经敞开'); return; }
      // 清完豺狼即视为拿到钥匙（兼容漏拾取）
      if (!state.flags.gateKey && state.flags.gnollsCleared) state.flags.gateKey = true;
      if (!state.flags.gateKey) { deny(state, '门被锁死 — 先打败村口豺狼人取得钥匙'); return; }
      state.flags.gateOpen = true;
      state.score += 25;
      pushLog(state, '推开镇北木门，磨坊河岸在眼前展开');
      event(state, 'gate', it.x, it.z);
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'gate_open');
      return;
    }
    if (it.type === 'crate' && it.id === 'explosives') {
      if (state.flags.gotExplosives) { deny(state, '炸药已经取走'); return; }
      if (isFormalChapter1(state.chapter) && !state.flags.kaneJoined) {
        deny(state, '先与凯恩会合，才能搬动军用炸药');
        return;
      }
      state.flags.gotExplosives = true;
      state.score += 20;
      pushLog(state, '扛起炸药箱 — 北径落石堆在等着');
      syncQuest(state);
      markCheckpoint(state);
      return;
    }
    if (it.type === 'rockfall') {
      if (state.flags.rockCleared) { deny(state, '通道已被炸开'); return; }
      if (!state.flags.gotExplosives) { deny(state, '需要炸药才能炸开落石'); return; }
      state.flags.rockCleared = true;
      state.flags.gotExplosives = false;
      state.score += 35;
      pushLog(state, '引线点燃 — 北径在烟尘中敞开！');
      rebuildTerrain(state, state.chapter);
      revealFog(state);
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, 'rock_blast');
      const idxRF = state.interactives.findIndex((x) => x.id === 'rockfall');
      if (idxRF >= 0) state.interactives.splice(idxRF, 1);
      return;
    }
    if (it.type === 'dock' && !it.repaired) {
      if (isFormalChapter1(state.chapter) && !state.instanceCleared && !state.flags.shoreCleared) {
        const need = BALANCE.stage.s2ShoreKills | 0;
        const have = state.flags.shoreKills | 0;
        deny(state, `先肃清磨坊岸兽群（${have}/${need}）再修船坞`);
        return;
      }
      if (state.wood < 6) { deny(state, '需要 6 木材才能修船坞'); return; }
      state.wood -= 6;
      it.repaired = true;
      state.flags.dockOk = true;
      state.score += 35;
      Veh.spawnBoatNearDock(state, it, vehHelpers());
      pushLog(state, '船坞修复 · 靠近小船互动可上船；靠岸再互动可下船');
      event(state, 'dock', it.x, it.z);
      if (isFormalChapter1(state.chapter) && !state.flags.dockAmbush) {
        state.flags.dockAmbush = true;
        pushLog(state, '码头伏击！守住船坞');
      }
      syncQuest(state);
      markCheckpoint(state);
      queueCut(state, isFormalChapter1(state.chapter) ? 'formal_dock_ready' : 'dock_ready');
      return;
    }
    if (it.type === 'tower') {
      if (!isLabChapter(state.chapter)) { deny(state, '这处哨塔只是废墟'); return; }
      if (!it.repaired) {
        if (!state.flags.islandGem) { deny(state, '先完成孤岛宝石任务再修哨塔'); return; }
        if (state.wood < 8) { deny(state, '需要 8 木材才能修塔'); return; }
        state.wood -= 8; it.repaired = true; state.flags.tower = true; state.flags.deferCh2 = false; state.score += 50;
        pushLog(state, '哨塔修复完毕');
        event(state, 'tower', it.x, it.z);
        syncQuest(state);
        markCheckpoint(state);
        // 先播修塔演出，结束后再弹出进章选择
        queueCut(state, 'tower_done', {
          after: {
            type: 'dialogue',
            dialogue: {
              id: 'chapter_recap',
              title: '第一章完成',
              choices: [
                { id: 'to_ch2', label: '进入前线峡谷' },
                { id: 'stay', label: '稍后再进' },
              ],
            },
          },
        });
        return;
      }
      // 已修好且仍在训练场章：可再次打开进章选择
      if (isLabChapter(state.chapter) && state.flags.tower) {
        state.dialogue = {
          id: 'chapter_recap',
          title: '前往前线？',
          choices: [
            { id: 'to_ch2', label: '进入前线峡谷' },
            { id: 'stay', label: '再准备一下' },
          ],
        };
        return;
      }
    }
    if (it.type === 'forge') {
      state.panel = 'forge';
      state.dialogue = null;
      return;
    }
    if (it.type === 'shop') {
      state.panel = 'shop';
      state.dialogue = null;
      return;
    }
    if (it.type === 'race_hub') {
      openRaceHub(state, it);
      return;
    }
    if (it.type === 'side_cache') {
      openSideCache(state, it);
      return;
    }
    if (it.type === 'contract_board') {
      ensureContracts(state);
      if (!state.contracts.boardOffers?.length) refreshBoardOffers(state, true);
      state.panel = 'contracts';
      state.dialogue = null;
      return;
    }
    if (it.type === 'challenge_gate') {
      const def = Challenge.defForChapter(state.chapter);
      if (!Challenge.isUnlocked(state, def)) {
        deny(state, `封印：击败主线头目后可启封「${def?.name || '挑战'}」`);
        return;
      }
      spawnChallengeBoss(state);
      return;
    }
    if (it.type === 'contract_totem') {
      const a = state.contracts?.active;
      if (!a || a.id !== it.contractId) { deny(state, '这不是当前契约的目标'); return; }
      if (a.objective !== 'destroy_totem') return;
      it.hp = (it.hp | 0) - 1;
      event(state, 'hit', it.x, it.z, { totem: true });
      if (it.hp > 0) {
        pushLog(state, `图腾裂开…（剩 ${it.hp}）`);
        return;
      }
      state.interactives = state.interactives.filter((x) => x.id !== it.id);
      a.progress = (a.progress | 0) + 1;
      pushLog(state, '血契图腾崩碎');
      completeContractProgress(state);
      syncQuest(state);
      return;
    }
  }
  // 靠近小船：已在船上则下船，否则上船（半径与 interactRadius / 提示按钮一致）
  const boatR = Math.max(config.interactRadius, Veh.BOARD_RADIUS || 2.5);
  for (const boat of Veh.aliveVehicles(state)) {
    if (Math.hypot(hero.x - boat.x, hero.z - boat.z) > boatR + 0.05) continue;
    if (hero.vehicleId === boat.id) {
      const ok = Veh.disembarkVehicle(state, boat, hero, vehHelpers());
      if (ok && isFormalChapter1(state.chapter) && onFormalEastBank(state, hero.x, hero.z)) {
        grantLandedFord(state, hero);
      }
      return;
    }
    if (Veh.boardVehicle(state, boat, hero, vehHelpers())) {
      state.selected = hero.id;
      return;
    }
  }
  deny(state, '附近没有可互动目标');
}

function doCraft(state, recipeId) {
  const r = RECIPES.find((x) => x.id === recipeId); if (!r) return false;
  for (const need of r.needs) {
    if (countOwned(state, need) <= 0) { deny(state, `缺少材料：${ITEMS[need]?.name || need}`); return false; }
  }
  for (const need of r.needs) {
    if (!takeOwned(state, need)) { deny(state, `缺少材料：${ITEMS[need]?.name || need}`); return false; }
  }
  const out = ITEMS[r.out];
  if (out.slot) tryAutoEquip(state, out.id, state.selected);
  else bagAdd(state.bag, out.id);
  state.craftedCount += 1;
  state.flags.crafted = true;
  state.score += 35;
  pushLog(state, `合成成功：${out.name}`);
  event(state, 'craft', 24, 18, { item: out.id });
  syncQuest(state);
  return true;
}

function doBuy(state, choice) {
  const row = SHOP_GOODS.find((g) => g.id === choice);
  if (!row) { deny(state, '没有这件货'); return; }
  if (state.gold < row.cost) { deny(state, '金币不足'); return; }
  state.gold -= row.cost;
  if (row.equip && ITEMS[row.item].slot) tryAutoEquip(state, row.item, state.selected);
  else bagAdd(state.bag, row.item);
  pushLog(state, `购入 ${ITEMS[row.item].name}`);
}

function useItem(state, itemId) {
  const raw = DATA_ITEMS[itemId];
  const it = ITEMS[itemId];
  if (!it?.consumable && !raw?.consumable) {
    deny(state, '该物品无法使用');
    return false;
  }
  const infinite = !!(raw?.infinite || it?.infinite);
  if (!infinite && !bagTake(state.bag, itemId)) {
    deny(state, '背包中没有此物品');
    return false;
  }
  if (infinite && !(state.bag[itemId] > 0)) {
    deny(state, '背包中没有此物品');
    return false;
  }
  const hero = state.heroes[state.selected];
  if (!hero?.alive) {
    if (!infinite) bagAdd(state.bag, itemId);
    deny(state, '主控倒地，无法使用物品');
    return false;
  }
  const ok = FX.useItemAbility(state, hero, itemId, fxHelpers(state));
  if (ok) Trig.emit(state, 'itemUsed', { itemId, unitId: hero.id }, fxHelpers(state));
  else {
    if (!infinite) bagAdd(state.bag, itemId);
    deny(state, '物品使用失败');
  }
  return ok;
}

function doRecall(state) {
  if (state.tick < (state.recallReady || 0)) {
    const left = Math.ceil(((state.recallReady || 0) - state.tick) / meta.tickRate);
    deny(state, `召回冷却 ${left}s`);
    return false;
  }
  const camp = state.interactives.find((i) => i.type === 'forge') || { x: 8, z: 30 };
  let n = 0;
  for (const h of joinedHeroes(state)) {
    if (!h.alive) continue;
    const off = h.id === 'kane' ? 1.2 : h.id === 'orin' ? -1.2 : 0;
    h.x = camp.x + off;
    h.z = camp.z;
    h.tx = h.x;
    h.tz = h.z;
    h.targetId = null;
    h.hold = true;
    n += 1;
  }
  if (!n) {
    deny(state, '没有可召回的队员');
    return false;
  }
  state.recallReady = state.tick + 200;
  revealFog(state);
  pushLog(state, '队伍召回营地');
  event(state, 'recall', camp.x, camp.z);
  return true;
}

function learnSkill(state, slot, heroId) {
  const hero = state.heroes[heroId || state.selected];
  slot = slot | 0;
  if (!hero?.alive || (hero.skillPts | 0) <= 0) { deny(state, '没有技能点'); return false; }
  const sk = SKILLS[hero.skills[slot]];
  if (!sk) { deny(state, '该技能栏位为空'); return false; }
  const cur = hero.skillLv[slot] || 0;
  const max = sk.ult ? 1 : 3;
  if (sk.ult && hero.level < 4) { deny(state, '4 级后才能学习大招'); return false; }
  if (cur >= max) { deny(state, `${sk.name} 已满级`); return false; }
  hero.skillLv[slot] = cur + 1;
  hero.skillPts -= 1;
  pushLog(state, `${hero.name} 习得 ${sk.name} ${hero.skillLv[slot]} 级`);
  return true;
}

const ATTR_KEYS = ['str', 'agi', 'int'];
const ATTR_LABEL = { str: '力量', agi: '敏捷', int: '智力' };

function allocateAttr(state, attr, heroId) {
  const hero = state.heroes[heroId || state.selected];
  if (!hero?.alive) { deny(state, '角色无法加点'); return false; }
  if ((hero.attrPts | 0) <= 0) { deny(state, '没有属性点'); return false; }
  if (!ATTR_KEYS.includes(attr)) { deny(state, '无效属性'); return false; }
  hero.attrPts -= 1;
  hero[attr] = (hero[attr] | 0) + 1;
  if (attr === 'str') {
    hero.maxHp = (hero.maxHp | 0) + 5;
    hero.hp = Math.min(hero.maxHp, (hero.hp | 0) + 5);
  } else if (attr === 'agi') {
    hero.asp = (hero.asp | 0) + 1;
  } else if (attr === 'int') {
    hero.maxMana = (hero.maxMana | 0) + 5;
    hero.mana = Math.min(hero.maxMana, (hero.mana | 0) + 5);
  }
  pushLog(state, `${hero.name} ${ATTR_LABEL[attr]} +1（剩余属性点 ${hero.attrPts}）`);
  return true;
}

export function xpToNext(level) {
  return xpToNextLevel(level);
}

function sellItem(state, itemId) {
  if (state.panel !== 'shop') {
    deny(state, '请到商店出售物品');
    return false;
  }
  if (!bagTake(state.bag, itemId)) {
    deny(state, '背包中没有此物品');
    return false;
  }
  const gold = ITEMS[itemId]?.sellPrice ?? (ITEMS[itemId]?.consumable ? 8 : 18);
  state.gold += gold;
  pushLog(state, `卖出 ${ITEMS[itemId]?.name || itemId}，+${gold} 金`);
  if (!state._metaProfile) state._metaProfile = {};
  state._metaProfile = Ach.bumpStat(state._metaProfile, 'itemsSold', 1);
  syncAchievements(state);
  Trig.emit(state, 'goldChanged', { gold: state.gold }, fxHelpers(state));
  syncQuest(state);
  return true;
}

function unequipSlot(state, slot, heroId) {
  if (!SLOTS.includes(slot)) {
    deny(state, '无效装备槽');
    return false;
  }
  const hero = state.heroes[heroId || state.selected];
  if (!hero?.equip) {
    deny(state, '没有可卸下的装备');
    return false;
  }
  const id = hero.equip[slot];
  if (!id) {
    deny(state, '该槽位是空的');
    return false;
  }
  hero.equip[slot] = null;
  bagAdd(state.bag, id);
  syncHeroMaxHp(state);
  pushLog(state, `${hero.name} 卸下 ${ITEMS[id]?.name || id}`);
  return true;
}

function clearNav(u) {
  u.path = null;
  u.pathI = 0;
  u._navKey = null;
  u._navTick = 0;
}

/** 把卡在 BLOCK/水上的单位弹到附近可走格，避免开局卡墙原地踏步 */
function snapToWalkable(state, u, maxR = 6) {
  if (!u || !state.terrain) return;
  if (Terrain.isWalkable(state.terrain, u.x, u.z, u)) return;
  const cx = Math.floor(u.x);
  const cz = Math.floor(u.z);
  // 优先朝地图中心/营地家点内侧弹，避免落到悬崖外侧
  const preferX = u.homeX != null ? u.homeX : (config.W * 0.5);
  const preferZ = u.homeZ != null ? u.homeZ : (config.H * 0.5);
  let best = null;
  let bestScore = 1e9;
  for (let r = 1; r <= maxR; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx + 0.5;
        const z = cz + dz + 0.5;
        if (!Terrain.isWalkable(state.terrain, x, z, u)) continue;
        // 坠落带也不要
        if (MapBp.inCliffFallCell(state.terrain, x, z)) continue;
        const d = Math.hypot(x - u.x, z - u.z);
        const inward = Math.hypot(x - preferX, z - preferZ);
        const score = d * 1.2 + inward * 0.35 + r * 0.05;
        if (score < bestScore) { bestScore = score; best = { x, z }; }
      }
    }
    if (best && r >= 2) break;
  }
  if (!best) return;
  u.x = best.x;
  u.z = best.z;
  u.tx = best.x;
  u.tz = best.z;
  if (u.homeX != null) u.homeX = best.x;
  if (u.homeZ != null) u.homeZ = best.z;
  u.y = Terrain.heightAt(state.terrain, u.x, u.z);
  clearNav(u);
}

function snapAllToWalkable(state) {
  for (const h of Object.values(state.heroes || {})) {
    if (h.joined) snapToWalkable(state, h);
  }
  for (const e of state.enemies || []) {
    if (e.alive) snapToWalkable(state, e, e.neutralCamp ? 8 : 6);
  }
}

function navWaypoint(u, tx, tz, state) {
  const near = Math.hypot(tx - u.x, tz - u.z) < 0.12;
  if (near) {
    clearNav(u);
    return { x: u.x, z: u.z };
  }
  const gix = Math.floor(tx);
  const giz = Math.floor(tz);
  const key = `${gix},${giz},${u.waterOnly ? 1 : 0}`;
  const stale = !u.path || u._navKey !== key || (state.tick - (u._navTick || 0) > 18);
  if (stale) {
    u.path = Terrain.findPath(state.terrain, u.x, u.z, tx, tz, u);
    u.pathI = 0;
    u._navKey = key;
    u._navTick = state.tick;
  }
  const path = u.path;
  if (!path?.length) return { x: u.x, z: u.z };
  while (u.pathI < path.length - 1) {
    const p = path[u.pathI];
    if (Math.hypot(p.x - u.x, p.z - u.z) <= 0.42) u.pathI += 1;
    else break;
  }
  const wp = path[Math.min(u.pathI, path.length - 1)];
  return { x: wp.x, z: wp.z };
}

function moveUnit(u, tx, tz, spd, state) {
  if (state.tick < (u.stunUntil || 0)) return;
  const slow = state.tick < (u.slowUntil || 0) ? (u.slowMul || 1) : 1;
  const goal = navWaypoint(u, tx, tz, state);
  const dx = goal.x - u.x, dz = goal.z - u.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) {
    u.y = Terrain.heightAt(state.terrain, u.x, u.z);
    return;
  }
  const step = spd * slow;
  let nx = u.x, nz = u.z;
  if (d <= step) { nx = goal.x; nz = goal.z; }
  else { nx = u.x + (dx / d) * step; nz = u.z + (dz / d) * step; }
  nx = clamp(nx, 0.5, config.W - 0.5);
  nz = clamp(nz, 0.5, config.H - 0.5);
  const ox = u.x, oz = u.z;
  const resolved = Terrain.resolveMove(state.terrain, u.x, u.z, nx, nz, u);
  u.x = resolved.x;
  u.z = resolved.z;
  // 卡住（被挡或路径失效）→ 强制重寻
  if (Math.hypot(u.x - ox, u.z - oz) < step * 0.15 && d > step) {
    u._navKey = null;
    u.path = null;
  }
  u.y = Terrain.heightAt(state.terrain, u.x, u.z);
}

/** 单位软分离，避免追击/站桩叠成一团 */
function separateUnits(state) {
  const units = [
    ...joinedHeroes(state).filter((h) => !h.vehicleId),
    ...state.enemies.filter((e) => e.alive),
  ];
  const minD = 0.85;
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      let d = Math.hypot(dx, dz);
      if (d < 1e-4) {
        const ang = (i * 2.3 + j * 1.1);
        dx = Math.cos(ang);
        dz = Math.sin(ang);
        d = 1;
      }
      if (d >= minD) continue;
      const push = (minD - d) * 0.4;
      const nx = dx / d;
      const nz = dz / d;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
    }
  }
  for (const u of units) {
    u.x = clamp(u.x, 0.5, config.W - 0.5);
    u.z = clamp(u.z, 0.5, config.H - 0.5);
    if (!Terrain.isWalkable(state.terrain, u.x, u.z)) continue;
    u.y = Terrain.heightAt(state.terrain, u.x, u.z);
  }
}

export function applyAction(state, playerId, action, ctx) {
  if (playerId === null && action.type === 'membership') {
    const p = state.players[action.player]; if (p) p.connected = action.connected; return state;
  }
  if (playerId !== null) {
    if (!validateAction(state, playerId, action)) {
      const reason = blockedActionReason(state, action);
      if (reason) deny(state, reason);
      return state;
    }
    if (action.type === 'restart') {
      const best = Math.max(state.best, state.score);
      const s = setup(ctx, [playerId]); s.best = best; return s;
    }
    if (action.type === 'leave_chapter') {
      // 写回 Meta 成长后标记离开；客户端据此回 Lobby（不弹失败）
      clearChapterMerc(state);
      markCheckpoint(state);
      state.result = 'leave';
      state.phase = 'leave';
      state.dialogue = null;
      state.panel = null;
      state.raceHub = null;
      state._raceHubId = null;
      state.cutscene = null;
      pushLog(state, '结束本次出征，返回战役大厅');
      event(state, 'leave', oathstonePos(state).x, oathstonePos(state).z);
      return state;
    }
    if (action.type === 'close_panel') {
      state.panel = null;
      state.raceHub = null;
      state._raceHubId = null;
      return state;
    }
    if (action.type === 'race_hire') {
      doRaceHire(state, action.hireId || action.id);
      return state;
    }
    if (action.type === 'race_shop_buy') {
      doRaceShopBuy(state, action.itemId || action.id);
      return state;
    }
    if (action.type === 'race_bless') {
      doRaceBless(state);
      return state;
    }
    if (action.type === 'race_passive') {
      doRacePassive(state);
      return state;
    }
    if (action.type === 'race_quest') {
      doRaceQuest(state, action.questId || action.id || null);
      return state;
    }
    if (action.type === 'race_rumor') {
      doRaceRumor(state);
      return state;
    }
    if (action.type === 'race_scout') {
      doRaceScout(state);
      return state;
    }
    if (action.type === 'race_open_forge') {
      const hub = state.interactives?.find((i) => i.id === state._raceHubId && i.type === 'race_hub');
      if (hub && (hub.services || []).includes('forge')) {
        state.panel = 'forge';
        state.raceHub = null;
        state._raceHubId = null;
      } else {
        deny(state, '此处没有锻台');
      }
      return state;
    }
    if (action.type === 'accept_contract') {
      acceptContract(state, action.offerId);
      return state;
    }
    if (action.type === 'refresh_contracts') {
      const c = ensureContracts(state);
      if (state.tick < (c.boardCdUntil || 0)) {
        deny(state, '契约板仍在冷却…');
      } else {
        refreshBoardOffers(state, true);
        pushLog(state, '契约板刷新');
      }
      return state;
    }
    if (action.type === 'abandon_contract') {
      abandonContract(state);
      return state;
    }
    if (action.type === 'turn_in_contract') {
      const a = state.contracts?.active;
      if (a?.status === 'ready') rewardContract(state);
      else deny(state, '没有可交的契约');
      return state;
    }
    if (action.type === 'cutscene_next') {
      if (state.cutscene) Cut.advance(state);
      return state;
    }
    if (action.type === 'cutscene_skip') {
      Cut.skip(state);
      return state;
    }
    if (action.type === 'cutscene_auto') {
      state.cutAuto = action.on == null ? !state.cutAuto : !!action.on;
      return state;
    }
    if (action.type === 'dialogue') {
      const d = state.dialogue; state.dialogue = null;
      if (!d) return state;
      if (d.id === 'leave_confirm') {
        if (action.choice === 'leave_yes') {
          markCheckpoint(state);
          state.result = 'leave';
          state.phase = 'leave';
          state.panel = null;
          state.cutscene = null;
          pushLog(state, '结束本次出征，返回战役大厅');
          event(state, 'leave', oathstonePos(state).x, oathstonePos(state).z);
        }
        return state;
      }
      if (d.id === 'chapter_recap' && action.choice === 'to_ch2' && isLabChapter(state.chapter)) {
        startChapter(state, 2);
        state.score += 80;
        // startChapter 会挂上第二章开场对话
        return state;
      }
      if (d.id === 'chapter_recap' && (action.choice === 'stay' || action.choice === 'close')) {
        state.flags.deferCh2 = true; // 稍后再进：禁止软切章
        state._advArm = 0;
        pushLog(state, '稍后再进前线。靠近已修复哨塔可再次选择。');
      }
      return state;
    }
    if (action.type === 'select') {
      // 仅允许切换英雄主控（场景点选已禁用；小船仍可通过互动上船控制）
      const boat = Veh.findVehicle(state, action.unitId);
      if (boat?.alive) {
        if (state.selected !== boat.id) {
          state.selected = boat.id;
          boat.tx = boat.x; boat.tz = boat.z;
          pushLog(state, `主控切换为 ${boat.name}`);
          event(state, 'select', boat.x, boat.z, { who: boat.id });
        }
      } else {
        const pick = state.heroes[action.unitId];
        if (!pick) {
          deny(state, '找不到该单位');
        } else if (!pick.joined) {
          deny(state, `${pick.name || '该英雄'}尚未加入`);
        } else if (!pick.alive) {
          deny(state, `${pick.name || '该英雄'}已倒地，无法切换`);
        } else if (state.selected !== pick.id) {
          // 卸下主控的英雄保持其 stance；新主控停止 AI 目标并进入原地警戒
          state.selected = pick.id;
          pick.targetId = null;
          pick.explicitTarget = false;
          pick.playerMove = false;
          pick.tx = pick.x;
          pick.tz = pick.z;
          pick.hold = true;
          pick.autoOx = pick.x;
          pick.autoOz = pick.z;
          if (!pick.stance) pick.stance = 'follow';
          pushLog(state, `主控切换为 ${pick.name}`);
          event(state, 'select', pick.x, pick.z, { who: pick.id });
        }
      }
    }
    if (action.type === 'stance') {
      const h = state.heroes[action.heroId];
      const st = action.stance === 'guard' ? 'guard' : 'follow';
      if (!h?.joined) {
        deny(state, '该英雄尚未加入');
      } else if (!h.alive) {
        deny(state, `${h.name || '该英雄'}已倒地`);
      } else {
        h.stance = st;
        h.targetId = null;
        if (st === 'guard') {
          h.guardOx = h.x;
          h.guardOz = h.z;
          h.tx = h.x;
          h.tz = h.z;
          h.hold = true;
          pushLog(state, `${h.name} 开始守卫此地`);
        } else {
          h.hold = false;
          pushLog(state, `${h.name} 改为跟随`);
        }
        event(state, 'stance', h.x, h.z, { who: h.id, stance: st });
      }
    }
    if (action.type === 'stop') {
      const u = Veh.controlUnit(state);
      if (u?.alive) {
        u.targetId = null;
        u.explicitTarget = false;
        u.playerMove = false;
        u.hold = true;
        u.tx = u.x;
        u.tz = u.z;
        u.autoOx = u.x;
        u.autoOz = u.z;
        clearNav(u);
        pushLog(state, `${u.name} 停手待命`);
      } else {
        deny(state, '没有可停手的单位');
      }
    }
    if (action.type === 'input') {
      const u = Veh.controlUnit(state);
      if (u?.alive) {
        const dx = Number.isFinite(action.dx) ? action.dx : 0;
        const dz = Number.isFinite(action.dz) ? action.dz : (Number.isFinite(action.dy) ? action.dy : 0);
        const mag = Math.hypot(dx, dz);
        if (mag < 0.04) {
          u.tx = u.x;
          u.tz = u.z;
          clearNav(u);
          if (u.playerMove) {
            u.playerMove = false;
            u.autoOx = u.x;
            u.autoOz = u.z;
            u.hold = true;
          }
        } else {
          const lead = u.kind === 'vehicle' ? 1.35 : 1.1;
          u.tx = clamp(u.x + dx * lead, 0.5, config.W - 0.5);
          u.tz = clamp(u.z + dz * lead, 0.5, config.H - 0.5);
          u.facing = Math.atan2(dz, dx);
          u.lastAim = u.facing;
          u.targetId = null;
          u.explicitTarget = false;
          u.playerMove = true;
          u.hold = false;
        }
      }
    }
    if (action.type === 'move') {
      const u = Veh.controlUnit(state);
      if (u?.alive) {
        u.tx = clamp(+action.x || u.x, 0.5, config.W - 0.5);
        u.tz = clamp(+action.z || u.z, 0.5, config.H - 0.5);
        const mdx = u.tx - u.x;
        const mdz = u.tz - u.z;
        if (Math.hypot(mdx, mdz) > 0.05) {
          u.facing = Math.atan2(mdz, mdx);
          u.lastAim = u.facing;
        }
        u.targetId = null;
        u.explicitTarget = false;
        u.playerMove = true;
        u.hold = false;
      }
    }
    {
      const focus = Veh.controlUnit(state) || joinedHeroes(state)[0];
      const p = state.players[state.selfId];
      if (focus && p) { p.x = focus.x; p.z = focus.z; }
    }
    if (action.type === 'attack') {
      const h = state.heroes[state.selected];
      const t = findUnit(state, action.targetId);
      if (!h?.alive) {
        deny(state, '主控倒地，无法攻击');
      } else if (h.vehicleId) {
        deny(state, '船上无法锁定攻击，请先下船');
      } else if (!(t?.alive && (t.kind === 'enemy' || t.kind === 'vehicle'))) {
        deny(state, '没有可攻击的目标');
      } else {
        h.targetId = t.id;
        h.tx = t.x;
        h.tz = t.z;
        h.facing = Math.atan2(t.z - h.z, t.x - h.x);
        h.lastAim = h.facing;
        h.hold = false;
        h.playerMove = false;
        h.explicitTarget = true;
        // 出击原点不再锁定起跑点；追击结束后以当前位置为新警戒点
      }
    }
    if (action.type === 'skill') {
      const caster = state.heroes[state.selected]
        || state.heroes[Veh.findVehicle(state, state.selected)?.cargo?.[0]]
        || joinedHeroes(state)[0];
      const aim = Number.isFinite(action.aim) ? action.aim : undefined;
      const ax = Number.isFinite(action.ax) ? action.ax : undefined;
      const az = Number.isFinite(action.az) ? action.az : undefined;
      castSkill(state, caster, action.slot | 0, { aim, ax, az });
    }
    if (action.type === 'learn') learnSkill(state, action.slot | 0, action.heroId || null);
    if (action.type === 'alloc_attr') allocateAttr(state, action.attr, action.heroId || null);
    if (action.type === 'sell') sellItem(state, action.itemId);
    if (action.type === 'recall') doRecall(state);
    if (action.type === 'interact') doInteract(state, action.interactiveId || action.targetId || null);
    if (action.type === 'craft') doCraft(state, action.recipeId);
    if (action.type === 'buy') doBuy(state, action.choice || action.goodId);
    if (action.type === 'use') useItem(state, action.itemId);
    if (action.type === 'equip') {
      const item = ITEMS[action.itemId];
      if (!item?.slot) {
        deny(state, '该物品不可装备');
      } else {
        const slot = item.slot;
        const hero = state.heroes[action.heroId || state.selected];
        if (!hero?.joined) {
          deny(state, '没有可装备的英雄');
        } else if (!bagTake(state.bag, action.itemId)) {
          deny(state, '背包中没有此装备');
        } else {
          if (!hero.equip) hero.equip = emptyEquip();
          if (hero.equip[slot]) bagAdd(state.bag, hero.equip[slot]);
          hero.equip[slot] = action.itemId;
          syncHeroMaxHp(state);
          pushLog(state, `${hero.name} 装备 ${item.name}`);
        }
      }
    }
    if (action.type === 'unequip') unequipSlot(state, action.slot, action.heroId);
    if (action.type === 'reroll') rerollAffix(state, action.itemId, action.index | 0);
    if (action.type === 'advance') {
      if (isLabChapter(state.chapter) && state.flags.tower) {
        state.flags.deferCh2 = false;
        startChapter(state, 2);
        state.score += 80;
      } else if (isFormalChapter2(state.chapter) && state.flags.ch2Done) {
        finalizePendingWin(state);
        if (!state.result) {
          state.result = 'win'; state.phase = 'win'; state.score += 120;
          event(state, 'win', 38, 7);
        }
      }
    }
    return state;
  }

  if (action.type !== 'tick' || state.result) return state;
  state.tick = ctx.tick;
  state.dayTime = ((state.dayTime | 0) + 1) % Terrain.DAY_CYCLE;
  state.dayPhase = Terrain.dayPhase(state.dayTime);
  state.visionR = Terrain.visionRadius(state.dayTime);
  if (state.contracts?.fogUntil && state.tick < state.contracts.fogUntil) {
    state.visionR = Math.min(state.visionR, Math.max(6, Math.round(state.visionR * 0.62)));
  }

  // keep authoritative player pose for playtest/simulate
  {
    const focus = state.heroes[state.selected] || joinedHeroes(state)[0];
    const p = state.players[state.selfId];
    if (focus && p) { p.x = focus.x; p.z = focus.z; }
  }

  // expire buffs
  if ((state.tick | 0) % 15 === 0) syncHeroMaxHp(state);
  for (const h of joinedHeroes(state)) {
    for (const k of Object.keys(h.buffs || {})) {
      if (state.tick >= h.buffs[k].until) delete h.buffs[k];
    }
    h.mana = Math.min(h.maxMana, h.mana + 0.12);
    h.hp = Math.min(h.maxHp, h.hp + config.heroRegen);
  }
  expireRaceBless(state);
  tickBurn(state);
  tickBreakout(state);
  if (state.scoutMark && state.tick >= (state.scoutMark.until || 0)) state.scoutMark = null;
  tickGuideHints(state);
  tickSideQuests(state);

  tryJoinKane(state);
  tryJoinOrin(state);
  tickFormalFord(state);
  tickRescue(state);

  // 演出推进（自动超时翻页）；演出中敌我默认不自动战斗
  let inCut = Cut.active(state);
  if (inCut) {
    Cut.tick(state, fxHelpers(state));
    inCut = Cut.active(state);
  } else if (state._playCuts && state._cutQueue?.length) {
    beginQueuedCut(state, state._cutQueue.shift());
    inCut = Cut.active(state);
  } else if (state._pendingWin && !state._pendingCut) {
    // 落幕演出结束（或跳过）后再弹出结算
    finalizePendingWin(state);
  }

  // If main dies, auto-pass control to another living teammate
  {
    const cur = state.heroes[state.selected];
    if (!cur?.alive || !cur.joined) {
      const next = joinedHeroes(state)[0];
      if (next) {
        state.selected = next.id;
        pushLog(state, `主控移交：${next.name}`);
      }
    }
  }

  // pickups
  if (!inCut) {
    for (const p of state.pickups) {
      if (p.taken) continue;
      if (joinedHeroes(state).some((h) => dist(h, p) < config.pickupRadius)) {
        p.taken = true;
        const it = ITEMS[p.item];
        if (it?.slot) tryAutoEquip(state, p.item, state.selected);
        else bagAdd(state.bag, p.item);
        state.score += 10;
        pushLog(state, `拾取 ${it?.name || p.item}`);
        event(state, 'loot', p.x, p.z, { item: p.item });
        if (p.gateKey) {
          state.flags.gateKey = true;
          syncQuest(state);
        }
        if (p.rune && isFormalChapter2(state.chapter)) {
          state.flags.runeCount = (state.flags.runeCount || 0) + 1;
          if (state.flags.runeCount >= 3) {
            state.flags.runes3 = true;
            pushLog(state, '三枚符文石齐备 — 可开启法阵门');
          } else {
            pushLog(state, `符文石 ${state.flags.runeCount}/3`);
          }
          syncQuest(state);
        }
      }
    }
  }

  // 载具移动（船上英雄由 syncCargo 跟随）；演出中仅允许脚本 move
  for (const boat of Veh.aliveVehicles(state)) {
    if (!inCut && boat.tx != null) moveUnit(boat, boat.tx, boat.tz, config.moveSpeed * 1.15, state);
  }
  Veh.syncCargoPositions(state);

  // player-controlled hero + companion AI (follow & fight)
  const leader = Veh.controlUnit(state) || joinedHeroes(state)[0];
  const leaderHero = leader?.kind === 'vehicle'
    ? (state.heroes[leader.cargo?.[0]] || joinedHeroes(state)[0])
    : (state.heroes[state.selected] || joinedHeroes(state)[0]);

  if (!inCut) for (const h of joinedHeroes(state)) {
    if (h.vehicleId) continue; // 在船上，不单独走路
    const pow = unitPower(h, h.equip || emptyEquip());
    const isMain = leaderHero && h.id === leaderHero.id && !h.vehicleId;

    if (isMain) {
      // 点地/摇杆移动途中：只执行玩家路径；抵达后自动进入原地警戒
      if (h.playerMove) {
        const arrived = Math.hypot((h.tx ?? h.x) - h.x, (h.tz ?? h.z) - h.z) < 0.35;
        if (arrived) {
          h.playerMove = false;
          h.hold = true;
          h.autoOx = h.x;
          h.autoOz = h.z;
          h.tx = h.x;
          h.tz = h.z;
          clearNav(h);
        } else if (h.tx != null) {
          moveUnit(h, h.tx, h.tz, pow.spd, state);
          continue;
        }
      }

      if (h.autoOx == null) h.autoOx = h.x;
      if (h.autoOz == null) h.autoOz = h.z;

      // 手动点攻击：可追出警戒圈；目标死后就地警戒（主控不走回出击点）
      if (h.explicitTarget && h.targetId) {
        const t = findUnit(state, h.targetId);
        if (!t || !t.alive) {
          h.targetId = null;
          h.explicitTarget = false;
          h.autoOx = h.x;
          h.autoOz = h.z;
          h.hold = true;
          h.tx = h.x;
          h.tz = h.z;
          clearNav(h);
        } else {
          if (dist(h, t) <= config.attackRange) {
            h.tx = h.x; h.tz = h.z;
            clearNav(h);
            if (state.tick >= (h.atkTimer || 0)) {
              h.atkTimer = state.tick + Math.max(8, Math.round(60 / pow.asp));
              dealDamage(state, t, pow.atk, h, h.role === 'int' ? 'magic' : 'phys');
            }
          } else {
            h.tx = t.x; h.tz = t.z;
            moveUnit(h, h.tx, h.tz, pow.spd, state);
          }
          continue;
        }
      }

      // 默认：以停下位置为原点的警戒（进圈就打）；主控追击后不走回旧原点
      const gx = h.autoOx;
      const gz = h.autoOz;
      const guardR = config.guardRadius;
      let foe = null;
      let best = guardR;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const dOrigin = Math.hypot(e.x - gx, e.z - gz);
        if (dOrigin < best) { best = dOrigin; foe = e; }
      }
      if (foe) {
        h.targetId = foe.id;
        h.explicitTarget = false;
        if (dist(h, foe) <= config.attackRange) {
          h.tx = h.x; h.tz = h.z;
          clearNav(h);
          h._stuck = 0;
          if (state.tick >= (h.atkTimer || 0)) {
            h.atkTimer = state.tick + Math.max(8, Math.round(60 / pow.asp));
            dealDamage(state, foe, pow.atk, h, h.role === 'int' ? 'magic' : 'phys');
          }
        } else {
          const ox = h.x, oz = h.z;
          h.tx = foe.x; h.tz = foe.z;
          moveUnit(h, h.tx, h.tz, pow.spd, state);
          // 寻路卡住时停步，避免客户端走路循环（原地踏步）
          if (Math.hypot(h.x - ox, h.z - oz) < 0.01) {
            h._stuck = (h._stuck || 0) + 1;
            if (h._stuck > 8) {
              clearNav(h);
              h.tx = h.x; h.tz = h.z;
              h.targetId = null;
              h.autoOx = h.x;
              h.autoOz = h.z;
            }
          } else {
            h._stuck = 0;
          }
        }
      } else {
        h.targetId = null;
        h._stuck = 0;
        // 主控：脱战/无目标时把警戒原点挪到当前位置，不再走回出击前的点
        h.autoOx = h.x;
        h.autoOz = h.z;
        h.tx = h.x;
        h.tz = h.z;
        clearNav(h);
      }
      continue;
    }

    // Companion AI：跟随 / 守卫
    const stance = h.stance === 'guard' ? 'guard' : 'follow';
    if (stance === 'guard') {
      const gx = h.guardOx ?? h.x;
      const gz = h.guardOz ?? h.z;
      const guardR = config.guardRadius;
      let foe = null;
      let best = guardR;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const dOrigin = Math.hypot(e.x - gx, e.z - gz);
        if (dOrigin < best) { best = dOrigin; foe = e; }
      }
      if (foe) {
        h.targetId = foe.id;
        if (dist(h, foe) <= config.attackRange) {
          h.tx = h.x; h.tz = h.z;
          clearNav(h);
          if (state.tick >= (h.atkTimer || 0)) {
            h.atkTimer = state.tick + Math.max(8, Math.round(60 / pow.asp));
            dealDamage(state, foe, pow.atk, h, h.role === 'int' ? 'magic' : 'phys');
          }
          if ((h.skillLv?.[0] || 0) > 0 && state.tick >= (h.cds?.[0] || 0) && h.mana >= 18) {
            castSkill(state, h, 0);
          }
        } else {
          h.tx = foe.x; h.tz = foe.z;
          moveUnit(h, h.tx, h.tz, pow.spd * 1.05, state);
        }
      } else {
        // 警戒区内无敌：回到守卫原点
        h.targetId = null;
        if (dist(h, { x: gx, z: gz }) > 0.55) {
          h.tx = gx; h.tz = gz;
          moveUnit(h, gx, gz, pow.spd, state);
        } else {
          h.tx = h.x; h.tz = h.z;
          clearNav(h);
        }
      }
      continue;
    }

    // follow：靠近首领或自己的敌人就打，否则阵型跟随
    let foe = null, best = 8.5;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const dSelf = dist(h, e);
      const dLead = leader ? dist(leader, e) : 99;
      const d = Math.min(dSelf, dLead);
      if (d < best) { best = d; foe = e; }
    }
    if (foe) {
      h.targetId = foe.id;
      if (dist(h, foe) <= config.attackRange) {
        h.tx = h.x; h.tz = h.z;
        if (state.tick >= (h.atkTimer || 0)) {
          h.atkTimer = state.tick + Math.max(8, Math.round(60 / pow.asp));
          dealDamage(state, foe, pow.atk, h, h.role === 'int' ? 'magic' : 'phys');
        }
        if ((h.skillLv?.[0] || 0) > 0 && state.tick >= (h.cds?.[0] || 0) && h.mana >= 18) {
          castSkill(state, h, 0);
        }
      } else {
        h.tx = foe.x; h.tz = foe.z;
        moveUnit(h, h.tx, h.tz, pow.spd * 1.05, state);
      }
    } else if (leader) {
      h.targetId = null;
      const ox = h.id === 'kane' ? -1.35 : h.id === 'orin' ? 1.35 : 0;
      const oz = h.id === 'kane' ? 0.9 : h.id === 'orin' ? 0.75 : 1.1;
      const fx = clamp(leader.x + ox, 0.5, config.W - 0.5);
      const fz = clamp(leader.z + oz, 0.5, config.H - 0.5);
      if (dist(h, { x: fx, z: fz }) > 1.25) {
        h.tx = fx; h.tz = fz;
        moveUnit(h, fx, fz, pow.spd, state);
      } else {
        h.tx = h.x; h.tz = h.z;
        clearNav(h);
      }
    }
  }

  // 演出中仅执行脚本指定的移动（不自动开战）
  if (inCut) {
    for (const h of joinedHeroes(state)) {
      if (h.vehicleId) continue;
      if (h.playerMove && h.tx != null) {
        const pow = unitPower(h, h.equip || emptyEquip());
        moveUnit(h, h.tx, h.tz, pow.spd, state);
        if (Math.hypot((h.tx ?? h.x) - h.x, (h.tz ?? h.z) - h.z) < 0.35) {
          h.playerMove = false;
          h.hold = true;
        }
      }
    }
  } else {
    const focusUnit = Veh.controlUnit(state) || joinedHeroes(state)[0];
    Cut.tickChatter(state, focusUnit);
  }

  // 第二层阀门：逻辑隔离 + 空气墙推回（物理封墙仍由 terrain barrier 负责）
  if (!Cut.active(state) && !state.dialogue) {
    tickCliffFall(state);
    tickRegionSoftWall(state);
  }
  tickStreaming(state);
  tickNeutralCamps(state);
  tickContracts(state);

  // enemies AI — threat focus, boss phases（演出期间冻结，除非脚本 attack）
  if (!inCut) for (const e of state.enemies) {
    if (!e.alive) continue;
    // 正式章：未开放区域的敌人休眠（不进村、不拉仇恨、不播走路）
    if (e.dormantUntilOpen && state.mapBlueprint) {
      if (!MapBp.isOpenAt(e.x, e.z, state.flags || {}, state.mapBlueprint)) {
        e.focusId = null;
        clearNav(e);
        e.tx = e.x; e.tz = e.z;
        continue;
      }
      e.dormantUntilOpen = false;
    }
    if (e.boss) {
      const ratio = e.maxHp ? e.hp / e.maxHp : 1;
      const phase = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
      if ((e.phase || 1) !== phase) {
        e.phase = phase;
        pushLog(state, `${e.name} 进入第 ${phase} 阶段`);
        event(state, 'phase', e.x, e.z, { phase, boss: e.id });
        // 挑战 BOSS 用专属增援；主线头目保留旧召唤
        if (phase >= 2 && !e.challengeBoss) {
          const ang = rand(state) * Math.PI * 2;
          state.enemies.push(makeEnemy(`${e.id}-p${phase}`, e.x + Math.cos(ang) * 2.2, e.z + Math.sin(ang) * 2.2, 1, false));
        }
      }
      if (e.challengeBoss) tickChallengeBoss(state, e);
      else if (e.phase === 3 && state.tick % 50 === 0) {
        for (const h of joinedHeroes(state)) {
          if (dist(h, e) < 2.8) dealDamage(state, h, e.atk * 0.85, e, 'magic');
        }
        event(state, 'skill', e.x, e.z, { skill: 'nova', hero: e.id });
      }
    }
    if (e.threat) {
      for (const id of Object.keys(e.threat)) e.threat[id] *= 0.985;
    }
    const heroes = joinedHeroes(state);
    let nearest = null, nd = 1e9;
    let focus = null, bestThreat = 8;
    for (const h of heroes) {
      const d = dist(e, h);
      if (d < nd) { nd = d; nearest = h; }
      const th = e.threat?.[h.id] || 0;
      if (d <= e.aggro + 2 && th > bestThreat) { bestThreat = th; focus = h; }
    }
    // 有乘客的船也可被攻击
    let boatTarget = null;
    for (const boat of Veh.aliveVehicles(state)) {
      if (!(boat.cargo || []).length) continue;
      const d = dist(e, boat);
      if (d < nd) { nd = d; boatTarget = boat; nearest = boat; }
    }
    const target = focus || nearest;
    if (!target) {
      e.focusId = null;
      clearNav(e);
      continue;
    }
    const td = dist(e, target);
    const home = (e.homeX != null && e.homeZ != null) ? { x: e.homeX, z: e.homeZ } : null;
    const leash = e.leash > 0 ? e.leash : 0;
    // 拴绳：离巢过远则回家，防止村口怪追进南侧出生点
    if (home && leash && dist(e, home) > leash + 0.35) {
      e.focusId = null;
      const slowH = state.tick < (e.slowUntil || 0) ? (e.slowMul || 1) : 1;
      moveUnit(e, home.x, home.z, 0.09 * slowH, state);
      continue;
    }
    const inAggro = td < (e.aggro || 8) || !!focus || !!boatTarget;
    // 只有真正进战才挂 focus，避免远距离 focus 触发客户端走路
    e.focusId = inAggro ? target.id : null;
    if (!inAggro) {
      clearNav(e);
      if (home && dist(e, home) > 0.45) moveUnit(e, home.x, home.z, 0.08, state);
      else { e.tx = e.x; e.tz = e.z; }
      continue;
    }
    // 拴绳内才允许追击；目标在拴绳外则放弃
    if (home && leash && dist(target, home) > leash + 0.6 && !focus) {
      e.focusId = null;
      moveUnit(e, home.x, home.z, 0.09, state);
      continue;
    }
    const slow = state.tick < (e.slowUntil || 0) ? (e.slowMul || 1) : 1;
    const phaseSpd = e.phase === 3 ? 1.2 : e.phase === 2 ? 1.08 : 1;
    const spd = 0.09 * (e.boss ? 0.85 : 1) * slow * phaseSpd;
    const atkMul = e.phase === 3 ? 1.35 : e.phase === 2 ? 1.15 : 1;
    // 进战始终面向目标（站桩普攻也要转头，避免背对玩家砍）
    e.facing = Math.atan2(target.z - e.z, target.x - e.x);
    e.lastAim = e.facing;
    // 视觉测试假人也会追击（略慢），方便看走路；仍靠 soft-separate 防叠模
    const chaseSpd = e.visualTest ? spd * 0.75 : spd;
    if (td > config.attackRange) {
      const ox = e.x, oz = e.z;
      moveUnit(e, target.x, target.z, chaseSpd, state);
      // 正式章：追击不得闯入未开放区
      if (state.mapBlueprint && !MapBp.isOpenAt(e.x, e.z, state.flags || {}, state.mapBlueprint)) {
        e.x = ox; e.z = oz;
        clearNav(e);
        e.focusId = null;
        e.tx = e.x; e.tz = e.z;
      } else if (Math.hypot(e.x - ox, e.z - oz) < 0.01) {
        // 卡住：停步，避免原地踏步动画
        e._stuck = (e._stuck || 0) + 1;
        if (e._stuck > 6) {
          clearNav(e);
          e.tx = e.x; e.tz = e.z;
        }
      } else {
        e._stuck = 0;
      }
    } else {
      clearNav(e);
      e._stuck = 0;
      e.tx = e.x;
      e.tz = e.z;
      if (state.tick >= (e.atkTimer || 0) && state.tick >= (e.stunUntil || 0)) {
        e.atkTimer = state.tick + Math.max(10, Math.round(55 / (e.asp * (e.phase >= 2 ? 1.1 : 1))));
        dealDamage(state, target, e.atk * atkMul, e, e.phase === 3 ? 'magic' : 'phys');
      }
    }
  }

  separateUnits(state);

  // wave survival（第 2 章传送门台）
  if (state.waveActive) {
    state.waveTimer -= 1;
    if (state.tick % 40 === 0) {
      const ang = rand(state) * Math.PI * 2;
      const px = 38 + Math.cos(ang) * 3.5;
      const pz = 7 + Math.sin(ang) * 3.5;
      const we = makeEnemy('w' + state.serial, px, pz, 2);
      Diff.scaleEnemyStats(we, state.difficulty, state.chapter);
      state.enemies.push(we);
    }
    if (state.waveTimer <= 0) {
      state.waveActive = false;
      state.flags.survive = true;
      state.score += 60;
      pushLog(state, '传送门稳住了！');
      syncQuest(state);
    }
  }

  // 正式第 2 章：头目击杀走 pendingWin；仅 flag 压缩通关（自测）时直接结算
  // 已通关刷本实例不二次弹胜利结算
  if (!state.instanceCleared) {
    if (isFormalChapter2(state.chapter) && state.flags.boss2 && !state.result && !state._pendingWin && !state.cutscene) {
      state.flags.ch2Done = true;
      noteDifficultyClear(state, 2);
      state.result = 'win';
      state.phase = 'win';
      state.score += 120;
      event(state, 'win', 38, 7, { difficulty: state.difficulty });
      markCheckpoint(state);
    }
    if (isFormalChapter3(state.chapter) && state.flags.boss3 && !state.result && !state._pendingWin && !state.cutscene) {
      state.flags.ch3Done = true;
      state.flags.hostageFreed = true;
      noteDifficultyClear(state, 3);
      state.result = 'win';
      state.phase = 'win';
      state.score += 130;
      event(state, 'win', 40, 6, { difficulty: state.difficulty });
      markCheckpoint(state);
    }
    if (isFormalChapter4(state.chapter) && state.flags.boss4 && !state.result && !state._pendingWin && !state.cutscene) {
      state.flags.ch4Done = true;
      noteDifficultyClear(state, 4);
      state.result = 'win';
      state.phase = 'win';
      state.score += 150;
      event(state, 'win', 40, 6, {
        difficulty: state.difficulty,
        unlockToast: state._diffUnlockToast || null,
      });
      markCheckpoint(state);
    }
  }

  revealFog(state);
  syncQuest(state);
  return state;
}

export function isGameOver(state) {
  return { over: !!state.result, winners: state.result === 'win' ? [state.selfId] : [] };
}

export function viewFor(state) {
  return {
    ...state,
    terrain: Terrain.serializeTerrain(state.terrain),
    rules: config,
    tickRate: meta.tickRate,
    slots: SLOTS,
    items: ITEMS,
    recipes: RECIPES,
    dayPhase: Terrain.dayPhase(state.dayTime || 0),
    visionR: Terrain.visionRadius(state.dayTime || 0),
    streamView: state.stream ? Stream.snapshotStream(state) : null,
  };
}

export function pilot(state) {
  if (state.result) return { type: 'restart' };
  if (state.cutscene) return { type: 'cutscene_skip' };
  if (state.dialogue) {
    const c = state.dialogue.choices?.[0];
    return { type: 'dialogue', choice: c?.id || 'to_ch2' };
  }
  if (state.panel === 'forge') {
    const ready = RECIPES.find((r) => canCraftRecipe(state, r.id));
    if (ready) return { type: 'craft', recipeId: ready.id };
    return { type: 'close_panel' };
  }
  if (state.panel === 'shop') {
    if (state.gold >= 25) return { type: 'buy', choice: 'buy_potion' };
    return { type: 'close_panel' };
  }
  if (state.panel === 'race_hub' || state.panel === 'contracts') {
    return { type: 'close_panel' };
  }
  const heroes = joinedHeroes(state);
  const me = state.heroes[state.selected] || heroes[0];
  if (!me) return { type: 'tick' };

  // craft if possible
  for (const r of RECIPES) {
    const ok = r.needs.every((n) => countOwned(state, n) > 0);
    if (ok && !state.flags.crafted) {
      const forge = state.interactives.find((i) => i.type === 'forge');
      if (forge && dist(me, forge) < 2) return { type: 'craft', recipeId: r.id };
      if (forge) return { type: 'move', x: forge.x, z: forge.z };
    }
  }

  const q = state.quest?.key;
  let goal = null;
  if (q === 'gold' || q === 'kane' || q === 'boss1') {
    const boss = state.enemies.find((e) => e.alive && e.boss);
    const foe = boss || state.enemies.filter((e) => e.alive).sort((a, b) => dist(me, a) - dist(me, b))[0];
    if (foe) goal = foe;
    else if (!state.flags.kaneJoined) goal = state.heroes.kane;
  } else if (q === 'dock') {
    goal = state.interactives.find((i) => i.type === 'dock' && !i.repaired) || { x: 25, z: 18 };
  } else if (q === 'gem') {
    const ib = state.enemies.find((e) => e.alive && e.id === 'isle_boss');
    const boat = Veh.aliveVehicles(state)[0];
    if (ib && me.vehicleId) goal = ib;
    else if (ib && boat) goal = boat;
    else if (ib) goal = ib;
    else goal = boat || { x: 40, z: 16 };
  } else if (q === 'tower') {
    goal = state.interactives.find((i) => i.type === 'tower');
  } else if (q === 'craft') {
    const ore = state.pickups.find((p) => !p.taken && p.item === 'iron_ore');
    goal = ore || state.interactives.find((i) => i.type === 'forge') || state.interactives.find((i) => i.type === 'chest' && !i.opened);
  } else if (q === 'orin') {
    goal = { x: 30, z: 14 };
  } else if (q === 'survive') {
    goal = { x: 34, z: 10 };
  } else if (q === 'boss2') {
    goal = state.enemies.find((e) => e.alive && e.boss) || { x: 38, z: 8 };
  }

  // open nearby chest
  const chest = state.interactives.find((i) => i.type === 'chest' && !i.opened && dist(me, i) < 2);
  if (chest) return { type: 'interact' };

  // pickup nearby
  const loot = state.pickups.find((p) => !p.taken && dist(me, p) < 2);
  if (loot) return { type: 'move', x: loot.x, z: loot.z };

  // attack nearby enemy
  const foeNear = state.enemies.filter((e) => e.alive).sort((a, b) => dist(me, a) - dist(me, b))[0];
  if (foeNear && dist(me, foeNear) < 8) {
    if (dist(me, foeNear) <= config.attackRange + 0.2) {
      if (state.tick >= (me.cds[0] || 0) && me.mana >= 18) return { type: 'skill', slot: 0 };
      return { type: 'attack', targetId: foeNear.id };
    }
    return { type: 'move', x: foeNear.x, z: foeNear.z };
  }

  // 靠近船自动上下船
  const nearBoat = Veh.aliveVehicles(state).find((b) => Math.hypot(me.x - b.x, me.z - b.z) < 2.2);
  if (nearBoat && state.quest?.key === 'gem') {
    if (!me.vehicleId) return { type: 'interact' };
    const shore = Terrain.tileAt(state.terrain, me.x, me.z) === Terrain.TILE.WATER
      && Veh.findLandSpot(state.terrain, me.x, me.z, 3);
    if (me.vehicleId && shore && state.enemies.some((e) => e.alive && e.id.startsWith('isle') && dist(me, e) < 6)) {
      return { type: 'interact' };
    }
  }

  if (goal) {
    if (dist(me, goal) < config.interactRadius && (goal.type === 'tower' || goal.type === 'forge' || goal.type === 'npc' || goal.type === 'dock')) return { type: 'interact' };
    return { type: 'move', x: goal.x, z: goal.z };
  }
  return { type: 'move', x: me.x + 1, z: me.z - 1 };
}

export function referenceRoute() {
  const ctx = { tick: 0, now: 0 };
  let s = setup(ctx, ['player-1']);
  const route = [];
  for (let tick = 1; tick <= 8000 && !s.result; tick++) {
    ctx.tick = tick;
    const a = pilot(s);
    const last = route.at(-1);
    if (last && JSON.stringify(last.action) === JSON.stringify(a) && last.toTick === tick - 1) last.toTick = tick;
    else route.push({ fromTick: tick, toTick: tick, action: a });
    s = applyAction(s, s.selfId, a, ctx);
    s = applyAction(s, null, { type: 'tick' }, ctx);
  }
  return route.slice(0, 1000);
}

export function summarize(state) {
  const p = state.players[state.selfId];
  const focus = state.heroes[state.selected] || joinedHeroes(state)[0];
  return {
    phase: state.result ?? state.phase,
    score: state.score,
    chapter: state.chapter,
    gold: state.gold,
    quest: state.quest?.id,
    heroes: joinedHeroes(state).map((h) => h.id),
    kills: state.kills,
    tick: state.tick,
    selfId: state.selfId,
    x: focus?.x ?? p?.x ?? 0,
    z: focus?.z ?? p?.z ?? 0,
  };
}

/**
 * 激励视频奖励结算：只在结算页（state.result 存在）可领，每局一次。
 * 客户端拿到广告 ok 的回执后才调这里，所以"看没看"不在逻辑层判断。
 * kind: 'gold'（按击杀折算金币）/ 'bloodSeal'（血印）
 */
export function grantAdReward(state, kind = 'gold') {
  if (!state) return { ok: false, reason: 'no-state' };
  if (!state.result) return { ok: false, reason: 'not-settled' };
  if (state._adReward) return { ok: false, reason: 'claimed' };
  // 数值走 balance.ads（物编「数值」页可调，不用改代码）
  const cfg = BALANCE.ads || {};
  const kills = state.kills | 0;
  const amount = kind === 'bloodSeal'
    ? (cfg.bloodSealBase ?? 2) + (isFormalChapter(state.chapter) ? (cfg.bloodSealFormalBonus ?? 1) : 0)
    : Math.min(cfg.goldCap ?? 180, (cfg.goldBase ?? 20) + kills * (cfg.goldPerKill ?? 4));
  if (kind === 'bloodSeal') {
    if (!state._metaProfile) state._metaProfile = {};
    state._metaProfile.bloodSeal = (state._metaProfile.bloodSeal | 0) + amount;
  } else {
    state.gold = (state.gold | 0) + amount;
    if (state._metaProfile) state._metaProfile.gold = state.gold;
  }
  state._adReward = { kind, amount, at: state.tick | 0 };
  const focus = state.heroes[state.selected] || state.heroes.lin;
  event(state, 'adreward', focus?.x ?? 8, focus?.z ?? 20, { kind, amount });
  pushLog(state, kind === 'bloodSeal' ? `广告奖励：血印 +${amount}` : `广告奖励：金币 +${amount}`);
  return { ok: true, kind, amount };
}

/**
 * 结算评级（S/A/B/C）：把"这一局打得怎么样"压成一个可分享的分数。
 * 权重全在 balance.grade，物编「数值」页可调；这里只做算术。
 */
export function gradeRun(state) {
  if (!state) return { grade: 'C', score: 0, kills: 0, seconds: 0, deaths: 0, win: false, lines: [] };
  const cfg = BALANCE.grade || {};
  const sec = Math.max(0, Math.round((state.tick | 0) / 60));
  const kills = state.kills | 0;
  const win = state.result === 'win';
  const deaths = joinedHeroes(state).filter((h) => (h.hp | 0) <= 0).length;
  const raw = kills * (cfg.killWeight ?? 12)
    + (win ? (cfg.clearBonus ?? 500) : 0)
    - sec * (cfg.timePenalty ?? 0.6)
    - deaths * (cfg.deathPenalty ?? 120);
  const score = Math.max(0, Math.round(raw));
  const t = cfg.thresholds || {};
  const grade = score >= (t.S ?? 900) ? 'S' : score >= (t.A ?? 620) ? 'A' : score >= (t.B ?? 340) ? 'B' : 'C';
  const lines = [`击杀 ${kills}`, `用时 ${Math.floor(sec / 60)}分${sec % 60}秒`, win ? '目标达成' : '目标未达成'];
  if (state.breakout) lines.push(`突围第 ${state.breakout.wave | 0} 波`);
  if (deaths) lines.push(`阵亡 ${deaths}`);
  return { grade, score, kills, seconds: sec, deaths, win, lines };
}

/**
 * 突围模式：一张真实地图上无限波次，清空一波歇 2 秒再来更强的。
 * 只用现有战斗系统，不新增渲染；数值都从波次公式来，便于以后外置。
 */
export function startBreakout(state, opts = {}) {
  startChapter(state, 1, { difficulty: opts.difficulty || 'normal', preserveProfile: true });
  state.breakout = {
    wave: 0,
    pending: true,
    nextWaveAt: (state.tick | 0) + 60,
    best: (state._metaProfile?.breakoutBest | 0) || 0,
  };
  state.enemies = [];
  state.camps = [];
  state.quest = null;
  state.mode = 'breakout';
  // 突围不演剧情：进场就能打，避免第一分钟被旁白拦住
  state._playCuts = false;
  state.cutscene = null;
  state.dialogue = null;
  state._cutQueue = [];
  state._pendingCut = null;
  pushLog(state, '突围开始：清完一波，下一波更强');
  return state;
}

function spawnBreakoutWave(state) {
  const b = state.breakout;
  b.wave += 1;
  const w = b.wave | 0;
  const count = Math.min(8, 2 + Math.floor((w - 1) / 2));
  const tier = Math.min(6, 1 + Math.floor((w - 1) / 3));
  const hero = state.heroes[state.selected] || Object.values(state.heroes || {})[0];
  const cx = hero?.x ?? 8;
  const cz = hero?.z ?? 2.4;
  const ring = 3.4;
  for (let i = 0; i < count; i += 1) {
    const ang = (i / count) * Math.PI * 2 + w * 0.7;
    let x = cx + Math.cos(ang) * ring;
    let z = cz + Math.sin(ang) * ring;
    if (state.terrain && !Terrain.isWalkable(state.terrain, x, z)) { x = cx; z = cz; }
    const id = `bx${w}_${i}_${state.serial + 1}`;
    const e = makeEnemy(id, x, z, tier, w % 5 === 0 && i === 0);
    e.name = `突围·${e.name}`;
    state.enemies.push(e);
  }
  b.pending = false;
  state.quest = { id: 'q_breakout', key: 'breakout', text: `突围 · 第 ${w} 波`, marker: { x: cx, z: cz, label: '突围' } };
  state.questLog = [{ id: 'q_breakout', section: 'main', text: `第 ${w} 波 · ${count} 只来袭`, status: 'current' }];
  pushLog(state, `第 ${w} 波（${count} 只）来袭`);
  event(state, 'breakout_wave', cx, cz, { wave: w, count });
}

function tickBreakout(state) {
  const b = state.breakout;
  if (!b) return;
  if (state.result) {
    if (!b.recorded) {
      b.recorded = true;
      if (!state._metaProfile) state._metaProfile = {};
      state._metaProfile.breakoutBest = Math.max(state._metaProfile.breakoutBest | 0, b.wave | 0);
    }
    return;
  }
  const alive = (state.enemies || []).filter((e) => e.alive).length;
  if (alive > 0) return;
  if (!joinedHeroes(state).length) return;
  if (!b.pending) {
    b.pending = true;
    b.nextWaveAt = (state.tick | 0) + 120;
    pushLog(state, '本波清空 — 2 秒后下一波');
    return;
  }
  if ((state.tick | 0) < (b.nextWaveAt | 0)) return;
  spawnBreakoutWave(state);
}

/** 结算时把最高波写进 Meta（结算后 tick 不再推进，所以由客户端显式调用） */
export function recordBreakoutBest(state) {
  const b = state?.breakout;
  if (!b) return 0;
  if (!state._metaProfile) state._metaProfile = {};
  state._metaProfile.breakoutBest = Math.max(state._metaProfile.breakoutBest | 0, b.wave | 0);
  b.recorded = true;
  return state._metaProfile.breakoutBest;
}

export function runSelfTests() {
  const tests = [];
  const ctx = { tick: 1, now: 0 };
  let s = setup(ctx, ['player-1']);
  tests.push({ name: 'setup_lab_default', pass: s.chapter === 'lab' && s.heroes.lin.joined && !!s.quest, detail: `ch=${s.chapter}` });

  const dmg = calcDamage(20, 5);
  tests.push({ name: 'damage_formula', pass: dmg >= 3 && dmg < 20, detail: String(dmg) });

  s.heroes.lin.equip.weapon = 'rusty_sword'; s.bag.iron_ore = 1;
  const crafted = doCraft(s, 'r_steel');
  tests.push({ name: 'craft_steel_sword', pass: crafted && s.heroes.lin.equip.weapon === 'steel_sword' && s.flags.crafted, detail: s.heroes.lin.equip.weapon });

  s.gold = 40; tryJoinKane(s);
  tests.push({ name: 'recruit_kane', pass: s.heroes.kane.joined && s.flags.kaneJoined, detail: 'kane' });

  const before = s.enemies.find((e) => e.id === 'e1').hp;
  dealDamage(s, s.enemies.find((e) => e.id === 'e1'), 50, s.heroes.lin);
  tests.push({ name: 'combat_damage', pass: s.enemies.find((e) => e.id === 'e1').hp < before, detail: 'hit' });

  // progression to win via pilot compression: force flags
  s.flags = { goldOk: true, kaneJoined: true, boss1: true, dockOk: true, islandGem: true, tower: true, crafted: true, orinJoined: true, survive: true, boss2: true };
  s.chapter = 2;
  s = applyAction(s, null, { type: 'tick' }, { tick: 2 });
  tests.push({ name: 'win_on_final_flag', pass: s.result === 'win' && s.phase === 'win', detail: s.phase });

  // Lab：倒地非秒败；超时仍失败。正式章：誓石复活无失败
  let s2 = setup({ tick: 0 }, ['player-1']);
  const lin = s2.heroes.lin; lin.hp = 5;
  dealDamage(s2, lin, 999, { id: 'x', atk: 99 });
  tests.push({ name: 'down_not_instant_loss', pass: !s2.result && s2.heroes.lin.downed, detail: s2.phase });
  s2.wipeUntil = 1;
  s2 = applyAction(s2, null, { type: 'tick' }, { tick: 2 });
  let sOath = setup({ tick: 0 }, ['player-1']);
  startChapter(sOath, 1);
  sOath.dialogue = null; sOath.cutscene = null; sOath._pendingCut = null;
  dealDamage(sOath, sOath.heroes.lin, 999, { id: 'x', atk: 99 });
  sOath.wipeUntil = 1;
  sOath = applyAction(sOath, null, { type: 'tick' }, { tick: 3 });
  tests.push({
    name: 'loss_when_party_wiped',
    pass: s2.result === 'loss'
      && !sOath.result && !!sOath.heroes.lin.alive && !sOath.heroes.lin.downed,
    detail: `lab=${s2.phase}|oath=${sOath.heroes.lin.hp}`,
  });

  const gear = gearStats({ weapon: 'steel_sword', shield: 'magic_shield', armor: 'iron_armor', boots: 'wind_boots', ring: 'courage_ring', relic: 'blood_badge' });
  tests.push({ name: 'six_slot_gear', pass: gear.atk >= 20 && gear.def >= 20, detail: JSON.stringify(gear) });

  let s3 = setup({ tick: 0 }, ['player-1']);
  s3.dialogue = null; s3.cutscene = null; s3._pendingCut = null;
  s3.heroes.kane.joined = true; s3.heroes.kane.alive = true; s3.heroes.kane.hp = s3.heroes.kane.maxHp;
  s3.heroes.kane.x = 16; s3.heroes.kane.z = 22;
  s3.selected = 'lin';
  s3.heroes.lin.x = 20; s3.heroes.lin.z = 20;
  s3.enemies = [];
  for (let t = 1; t <= 50; t++) s3 = applyAction(s3, null, { type: 'tick' }, { tick: t });
  const followed = dist(s3.heroes.kane, s3.heroes.lin) < 4;
  tests.push({ name: 'companion_follow_leader', pass: followed, detail: `d=${dist(s3.heroes.kane, s3.heroes.lin).toFixed(2)}` });

  s3 = applyAction(s3, 'player-1', { type: 'select', unitId: 'kane' }, { tick: 41 });
  tests.push({ name: 'switch_main_control', pass: s3.selected === 'kane', detail: s3.selected });

  const fresh = setup({ tick: 0 }, ['player-1']);
  tests.push({ name: 'quest_marker', pass: Number.isFinite(fresh.quest?.marker?.x), detail: fresh.quest?.marker?.label || '' });

  fresh.heroes.lin.targetId = 'e1';
  const stopped = applyAction(fresh, 'player-1', { type: 'stop' }, { tick: 1 });
  tests.push({ name: 'stop_clears_attack', pass: !stopped.heroes.lin.targetId && stopped.heroes.lin.hold, detail: 'hold' });

  let s4 = setup({ tick: 0 }, ['player-1']);
  dealDamage(s4, s4.heroes.lin, 999, { id: 'x', atk: 99 });
  s4.heroes.kane.joined = true; s4.heroes.kane.alive = true; s4.heroes.kane.hp = 200;
  s4.heroes.kane.x = s4.heroes.lin.x; s4.heroes.kane.z = s4.heroes.lin.z;
  s4 = applyAction(s4, null, { type: 'tick' }, { tick: 3 });
  tests.push({ name: 'ally_revive', pass: s4.heroes.lin.alive && !s4.heroes.lin.downed, detail: String(s4.heroes.lin.hp) });

  let s5 = setup({ tick: 0 }, ['player-1']);
  s5.heroes.lin.skillPts = 2;
  s5 = applyAction(s5, 'player-1', { type: 'learn', slot: 1 }, { tick: 1 });
  const learnOk = s5.heroes.lin.skillLv[1] === 1 && s5.heroes.lin.skillPts === 1;
  s5.heroes.lin.attrPts = 3;
  const strBefore = s5.heroes.lin.str | 0;
  s5 = applyAction(s5, 'player-1', { type: 'alloc_attr', attr: 'str', heroId: 'lin' }, { tick: 1 });
  const attrOk = (s5.heroes.lin.str | 0) === strBefore + 1 && (s5.heroes.lin.attrPts | 0) === 2;
  const lv0 = s5.heroes.lin.level | 0;
  const ap0 = s5.heroes.lin.attrPts | 0;
  const needXp = Math.max(1, xpToNext(lv0) - (s5.heroes.lin.xp | 0));
  const hpBeforeLv = s5.heroes.lin.maxHp | 0;
  awardKill(s5, { gold: 0, xp: needXp, boss: false, id: 'dummy_lv', wood: 0 });
  const levelHpOk = (s5.heroes.lin.maxHp | 0) === hpBeforeLv + (BALANCE.levelUp.maxHp | 0);
  const levelAttrOk = (s5.heroes.lin.level | 0) === lv0 + 1 && (s5.heroes.lin.attrPts | 0) === ap0 + 3;
  tests.push({
    name: 'learn_skill',
    pass: learnOk && attrOk && levelAttrOk && levelHpOk && xpToNext(1) === (BALANCE.xp.perLevel | 0),
    detail: `learn=${learnOk},attr=${attrOk},lvAttr=${levelAttrOk},hp=${levelHpOk},xpNeed=${xpToNext(1)},lv=${s5.heroes.lin.level},ap=${s5.heroes.lin.attrPts}`,
  });
  s5.bag.potion = 2;
  const goldBlocked = s5.gold;
  s5 = applyAction(s5, 'player-1', { type: 'sell', itemId: 'potion' }, { tick: 2 });
  tests.push({ name: 'sell_blocked_outside_shop', pass: s5.gold === goldBlocked && (s5.bag.potion || 0) === 2, detail: String(s5.gold) });
  s5.panel = 'shop';
  const beforeGold = s5.gold;
  s5 = applyAction(s5, 'player-1', { type: 'sell', itemId: 'potion' }, { tick: 3 });
  tests.push({ name: 'sell_at_shop', pass: s5.gold > beforeGold && (s5.bag.potion || 0) === 1, detail: String(s5.gold) });
  s5.panel = null;
  s5.bag.leather = 1;
  s5 = applyAction(s5, 'player-1', { type: 'equip', itemId: 'leather' }, { tick: 4 });
  tests.push({ name: 'equip_from_bag', pass: s5.heroes.lin.equip.armor === 'leather' && !s5.bag.leather, detail: s5.heroes.lin.equip.armor || '' });

  let sEq = setup({ tick: 0 }, ['player-1']);
  sEq.heroes.kane.joined = true; sEq.heroes.kane.alive = true; sEq.heroes.kane.hp = sEq.heroes.kane.maxHp;
  sEq.bag.leather = 1;
  sEq.selected = 'kane';
  sEq = applyAction(sEq, 'player-1', { type: 'equip', itemId: 'leather' }, { tick: 1 });
  const perHero = sEq.heroes.kane.equip.armor === 'leather' && sEq.heroes.lin.equip.armor !== 'leather' && sEq.heroes.lin.equip.weapon === 'rusty_sword';
  tests.push({ name: 'per_hero_equip', pass: perHero, detail: `kane=${sEq.heroes.kane.equip.armor}|lin=${sEq.heroes.lin.equip.armor}` });

  const log = buildQuestLog(setup({ tick: 0 }, ['player-1']));
  tests.push({ name: 'quest_log_entries', pass: log.length >= 4 && log[0].status === 'current', detail: String(log.length) });

  let s6 = setup({ tick: 0 }, ['player-1']);
  s6.heroes.lin.x = 20; s6.heroes.lin.z = 20;
  s6.dialogue = null;
  s6 = applyAction(s6, 'player-1', { type: 'recall' }, { tick: 5 });
  const camp = s6.interactives.find((i) => i.type === 'forge');
  tests.push({ name: 'recall_to_camp', pass: Math.hypot(s6.heroes.lin.x - camp.x, s6.heroes.lin.z - camp.z) < 1.5, detail: `${s6.heroes.lin.x.toFixed(1)},${s6.heroes.lin.z.toFixed(1)}` });

  s6.bag.haste_potion = 1;
  s6 = applyAction(s6, 'player-1', { type: 'use', itemId: 'haste_potion' }, { tick: 6 });
  tests.push({ name: 'haste_buff', pass: !!s6.heroes.lin.buffs.haste && unitPower(s6.heroes.lin).spd > config.moveSpeed, detail: String(unitPower(s6.heroes.lin).spd) });

  const cp = exportCheckpoint(s6);
  const loaded = loadCheckpoint({ tick: 0 }, ['player-1'], cp);
  const v3mig = migrateToMeta({
    v: 3, chapter: 2, flags: { ch1Done: true, boss1: true, quartermasterTalk: true },
    heroes: clone(s6.heroes), bag: { potion: 2 }, gold: 33, wood: 4,
    score: 50, selected: 'lin', kills: 2, craftedCount: 0, fog: {}, recallReady: 0, dayTime: 10,
  });
  tests.push({
    name: 'checkpoint_roundtrip',
    pass: loaded.chapter === s6.chapter && loaded.gold === s6.gold && !!loaded.heroes.lin
      && cp.v === 4 && v3mig?.v === 4 && !!v3mig.campaign?.ch1Done && v3mig.profile?.gold === 33,
    detail: `ch=${loaded.chapter}|meta=${cp.v}|mig=${v3mig?.v}`,
  });

  let s7 = setup({ tick: 0 }, ['player-1']);
  s7.heroes.lin.equip.armor = 'iron_armor';
  const tank = s7.heroes.lin;
  tank.hp = tank.maxHp;
  dealDamage(s7, tank, 40, { id: 'mob', kind: 'enemy' }, 'phys');
  const physHit = tank.maxHp - tank.hp;
  tank.hp = tank.maxHp;
  dealDamage(s7, tank, 40, { id: 'mob', kind: 'enemy' }, 'magic');
  const magicHit = tank.maxHp - tank.hp;
  tests.push({ name: 'heavy_weak_to_magic', pass: magicHit > physHit && physHit > 0, detail: `${physHit}/${magicHit}` });

  let s8 = setup({ tick: 0 }, ['player-1']);
  const foe = s8.enemies.find((e) => e.id === 'e1');
  s8.heroes.kane.joined = true; s8.heroes.kane.alive = true; s8.heroes.kane.hp = 200;
  foe.x = 10; foe.z = 28; foe.hp = foe.maxHp;
  s8.heroes.lin.x = 12; s8.heroes.lin.z = 28;
  // 凯恩放在 +Z，便于断言 facing≠默认 0（否则同 z 朝 +X 会与默认值撞车）
  s8.heroes.kane.x = 10; s8.heroes.kane.z = 32;
  s8.dialogue = null;
  dealDamage(s8, foe, 20, s8.heroes.kane, 'phys');
  s8 = applyAction(s8, null, { type: 'tick' }, { tick: 9 });
  const foe2 = s8.enemies.find((e) => e.id === 'e1');
  const faceKane = foe2?.focusId === 'kane';
  // 站桩进战应朝向仇恨目标（atan2(dz,dx) 指向凯恩，而非默认 0 背对）
  const wantFace = Math.atan2(s8.heroes.kane.z - foe2.z, s8.heroes.kane.x - foe2.x);
  let faceDelta = Math.abs((foe2?.facing ?? 0) - wantFace);
  while (faceDelta > Math.PI) faceDelta = Math.abs(faceDelta - Math.PI * 2);
  const faceOk = faceKane && faceDelta < 0.35;
  tests.push({ name: 'threat_focus', pass: faceOk, detail: `focus=${foe2?.focusId}|face=${(foe2?.facing ?? 0).toFixed(2)}|want=${wantFace.toFixed(2)}` });

  let s9 = setup({ tick: 0 }, ['player-1']);
  const boss = s9.enemies.find((e) => e.boss);
  boss.hp = Math.floor(boss.maxHp * 0.5);
  s9.dialogue = null;
  s9 = applyAction(s9, null, { type: 'tick' }, { tick: 10 });
  tests.push({ name: 'boss_phase', pass: s9.enemies.find((e) => e.boss)?.phase === 2, detail: String(s9.enemies.find((e) => e.boss)?.phase) });

  let s10 = setup({ tick: 0 }, ['player-1']);
  s10.dialogue = null;
  const ox = s10.heroes.lin.x;
  const oz = s10.heroes.lin.z;
  s10 = applyAction(s10, 'player-1', { type: 'input', dx: 1, dz: 0 }, { tick: 1 });
  const aimed = Math.hypot(s10.heroes.lin.tx - ox, s10.heroes.lin.tz - oz);
  s10 = applyAction(s10, 'player-1', { type: 'input', dx: 0, dz: 0 }, { tick: 2 });
  const stoppedAt = Math.hypot(s10.heroes.lin.tx - s10.heroes.lin.x, s10.heroes.lin.tz - s10.heroes.lin.z);
  tests.push({ name: 'stick_release_stops', pass: aimed > 0.5 && stoppedAt < 0.05, detail: `aim=${aimed.toFixed(2)},stop=${stoppedAt.toFixed(2)}` });

  let s11 = setup({ tick: 0 }, ['player-1']);
  s11.dialogue = null;
  s11.heroes.lin.x = 11; s11.heroes.lin.z = 29;
  s11 = applyAction(s11, 'player-1', { type: 'interact' }, { tick: 1 });
  tests.push({ name: 'forge_panel_opens', pass: s11.panel === 'forge', detail: String(s11.panel) });
  s11 = applyAction(s11, 'player-1', { type: 'close_panel' }, { tick: 2 });
  s11.heroes.lin.x = 13; s11.heroes.lin.z = 31;
  s11 = applyAction(s11, 'player-1', { type: 'interact' }, { tick: 3 });
  const shopOpen = s11.panel === 'shop';
  s11.gold = 40;
  s11 = applyAction(s11, 'player-1', { type: 'buy', choice: 'buy_potion' }, { tick: 4 });
  tests.push({ name: 'shop_panel_buy', pass: shopOpen && (s11.bag.potion || 0) >= 2 && s11.panel === 'shop', detail: `potion=${s11.bag.potion}` });

  let sFx = setup({ tick: 0 }, ['player-1']);
  sFx.dialogue = null;
  const beforeBook = sFx.bag.int_book || 0;
  const bossUnit = sFx.enemies.find((e) => e.id === 'boss1');
  bossUnit.hp = 1;
  dealDamage(sFx, bossUnit, 999, sFx.heroes.lin, 'phys');
  tests.push({ name: 'trigger_boss1_drop', pass: !!sFx.flags.boss1 && (sFx.bag.int_book || 0) > beforeBook, detail: `book=${sFx.bag.int_book}` });

  sFx.gold = 40;
  Trig.emit(sFx, 'goldChanged', { gold: 40 }, fxHelpers(sFx));
  tests.push({ name: 'trigger_gold_flag', pass: !!sFx.flags.goldOk, detail: String(sFx.flags.goldOk) });

  let sT = setup({ tick: 0 }, ['player-1']);
  tests.push({ name: 'terrain_built', pass: !!sT.terrain && sT.terrain.type?.length === config.W * config.H && sT.terrain.elev?.length === config.W * config.H, detail: `cells=${sT.terrain?.type?.length}` });
  // 邻格高度差应平滑（斜坡衔接），而非白噪声尖刺
  {
    let jumps = 0;
    let samples = 0;
    let maxJump = 0;
    for (let z = 1; z < config.H - 1; z += 2) {
      for (let x = 1; x < config.W - 1; x += 2) {
        if (sT.terrain.type[z * config.W + x] === Terrain.TILE.WATER) continue;
        const e0 = sT.terrain.elev[z * config.W + x];
        const e1 = sT.terrain.elev[z * config.W + x + 1];
        const d = Math.abs(e0 - e1);
        maxJump = Math.max(maxJump, d);
        if (d > 0.55) jumps++;
        samples++;
      }
    }
    const c0 = Terrain.cornerElev(sT.terrain, 10, 20);
    const c1 = Terrain.cornerElev(sT.terrain, 11, 20);
    const cornerOk = Number.isFinite(c0) && Number.isFinite(c1) && Math.abs(c0 - c1) < 0.7;
    tests.push({
      name: 'terrain_slopes_smooth',
      pass: samples > 50 && jumps / samples < 0.08 && cornerOk,
      detail: `jumps=${jumps}/${samples},max=${maxJump.toFixed(2)},corner=${c0.toFixed(2)}→${c1.toFixed(2)}`,
    });
  }
  tests.push({ name: 'water_blocks_land', pass: !Terrain.isWalkable(sT.terrain, 28, 16), detail: `tile=${Terrain.tileAt(sT.terrain, 28, 16)}` });
  {
    const terr = sT.terrain;
    const W = terr.W;
    const start = { x: 28, z: 18 };
    const goalIsle = { x: 40, z: 16 };
    const q = [[start.x, start.z]];
    const seen = new Set([`${start.x},${start.z}`]);
    let canSail = false;
    while (q.length) {
      const [x, z] = q.shift();
      if (Math.hypot(x + 0.5 - goalIsle.x, z + 0.5 - goalIsle.z) <= 5.2) { canSail = true; break; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const nz = z + dz;
        const key = `${nx},${nz}`;
        if (seen.has(key) || nx < 0 || nz < 0 || nx >= W || nz >= terr.H) continue;
        if (terr.type[nz * W + nx] !== Terrain.TILE.WATER) continue;
        seen.add(key);
        q.push([nx, nz]);
      }
    }
    tests.push({ name: 'boat_channel_dock_to_island', pass: canSail && terr.type[18 * W + 28] === Terrain.TILE.WATER, detail: `sail=${canSail},cells=${seen.size}` });
  }
  const forestCell = (() => {
    for (let i = 0; i < sT.terrain.type.length; i++) if (sT.terrain.type[i] === Terrain.TILE.FOREST) return { x: i % config.W, z: Math.floor(i / config.W) };
    return null;
  })();
  tests.push({ name: 'forest_blocks', pass: !!forestCell && !Terrain.isWalkable(sT.terrain, forestCell.x + 0.5, forestCell.z + 0.5), detail: forestCell ? `${forestCell.x},${forestCell.z}` : 'none' });
  const ox2 = sT.heroes.lin.x, oz2 = sT.heroes.lin.z;
  sT.heroes.lin.x = 25; sT.heroes.lin.z = 16;
  clearNav(sT.heroes.lin);
  // 直冲水域：应停在最近可走岸边，绝不进水/不贴墙磨行进水
  for (let i = 0; i < 40; i++) moveUnit(sT.heroes.lin, 29, 16, 0.35, sT);
  const edgeOk = Terrain.tileAt(sT.terrain, sT.heroes.lin.x, sT.heroes.lin.z) !== Terrain.TILE.WATER
    && Terrain.isWalkable(sT.terrain, sT.heroes.lin.x, sT.heroes.lin.z);
  const pathToWater = Terrain.findPath(sT.terrain, 25, 16, 29, 16, sT.heroes.lin);
  const last = pathToWater[pathToWater.length - 1];
  const lastWalk = last && Terrain.isWalkable(sT.terrain, last.x, last.z);
  // 森林阻挡：路径节点不得踩进树林
  let forestPathOk = true;
  if (forestCell) {
    const fp = Terrain.findPath(sT.terrain, forestCell.x - 2.5, forestCell.z + 0.5, forestCell.x + 2.5, forestCell.z + 0.5, sT.heroes.lin);
    forestPathOk = fp.every((p) => Terrain.tileAt(sT.terrain, p.x, p.z) !== Terrain.TILE.FOREST);
  }
  tests.push({
    name: 'move_rejects_water',
    pass: edgeOk && lastWalk && forestPathOk && pathToWater.length >= 1,
    detail: `pos=${sT.heroes.lin.x.toFixed(2)},${sT.heroes.lin.z.toFixed(2)},edge=${!!lastWalk},forest=${forestPathOk}`,
  });
  sT.heroes.lin.x = ox2; sT.heroes.lin.z = oz2;
  clearNav(sT.heroes.lin);

  sT.dayTime = 0; // night
  revealFog(sT);
  const nightKeys = Object.keys(sT.fog).filter((k) => sT.fog[k] === 2).length;
  sT.dayTime = Math.floor(Terrain.DAY_CYCLE * 0.5); // day
  revealFog(sT);
  const dayKeys = Object.keys(sT.fog).filter((k) => sT.fog[k] === 2).length;
  tests.push({
    name: 'day_night_vision',
    pass: nightKeys < dayKeys
      && Terrain.dayPhase(0) === 'night'
      && Terrain.dayPhase(Terrain.DAY_CYCLE * 0.5) === 'day',
    detail: `night=${nightKeys},day=${dayKeys},${Terrain.dayPhase(0)}/${Terrain.dayPhase(Terrain.DAY_CYCLE * 0.5)}`,
  });

  let sBoat = setup({ tick: 0 }, ['player-1']);
  sBoat.dialogue = null;
  sBoat.wood = 10;
  const dock = sBoat.interactives.find((i) => i.type === 'dock');
  sBoat.heroes.lin.x = dock.x; sBoat.heroes.lin.z = dock.z;
  sBoat = applyAction(sBoat, 'player-1', { type: 'interact' }, { tick: 1 });
  const spawnEv = [...sBoat.events].reverse().find((e) => e.kind === 'boat_spawn');
  const boat = Veh.aliveVehicles(sBoat)[0];
  sBoat.heroes.lin.x = boat?.x || 0; sBoat.heroes.lin.z = boat?.z || 0;
  sBoat = applyAction(sBoat, 'player-1', { type: 'interact' }, { tick: 2 });
  tests.push({
    name: 'dock_boat_board',
    pass: !!sBoat.flags.dockOk && !!boat
      && !!spawnEv && Number.isFinite(Number(spawnEv.id)) && typeof spawnEv.boatId === 'string'
      && sBoat.heroes.lin.vehicleId === boat.id && (boat.cargo || []).includes('lin'),
    detail: `boats=${Veh.aliveVehicles(sBoat).length},id=${spawnEv?.id},ride=${sBoat.heroes.lin.vehicleId}`,
  });

  // 深水炸船 → 无近岸则死亡
  let sSink = setup({ tick: 0 }, ['player-1']);
  sSink.dialogue = null;
  const midBoat = Veh.makeBoat('testboat', 34, 24);
  sSink.vehicles = [midBoat];
  sSink.heroes.lin.x = midBoat.x; sSink.heroes.lin.z = midBoat.z;
  Veh.boardVehicle(sSink, midBoat, sSink.heroes.lin, { pushLog, event });
  dealDamage(sSink, midBoat, 999, { id: 'x', atk: 99 }, 'phys');
  tests.push({ name: 'boat_wreck_drown', pass: !sSink.heroes.lin.alive && !Veh.aliveVehicles(sSink).length, detail: `alive=${sSink.heroes.lin.alive}` });

  // 靠岸炸船 → 跳上陆地
  let sEject = setup({ tick: 0 }, ['player-1']);
  sEject.dialogue = null;
  const shoreBoat = Veh.makeBoat('shoreboat', 27.2, 18);
  sEject.vehicles = [shoreBoat];
  sEject.heroes.lin.x = shoreBoat.x; sEject.heroes.lin.z = shoreBoat.z;
  Veh.boardVehicle(sEject, shoreBoat, sEject.heroes.lin, { pushLog, event });
  dealDamage(sEject, shoreBoat, 999, { id: 'x', atk: 99 }, 'phys');
  const onLand = Terrain.tileAt(sEject.terrain, sEject.heroes.lin.x, sEject.heroes.lin.z) === Terrain.TILE.LAND;
  tests.push({ name: 'boat_wreck_eject', pass: sEject.heroes.lin.alive && onLand, detail: `pos=${sEject.heroes.lin.x.toFixed(1)},${sEject.heroes.lin.z.toFixed(1)} land=${onLand}` });

  let sIsle = setup({ tick: 0 }, ['player-1']);
  const isleBoss = sIsle.enemies.find((e) => e.id === 'isle_boss');
  isleBoss.hp = 1;
  dealDamage(sIsle, isleBoss, 999, sIsle.heroes.lin, 'phys');
  tests.push({ name: 'island_gem_drop', pass: !!sIsle.flags.islandGem && (sIsle.bag.mystic_gem || 0) > 0, detail: `gem=${sIsle.bag.mystic_gem}` });

  // 进章对话 + 月光可读 + 守卫策略（合并以控制自测数量 ≤50）
  let sStay = setup({ tick: 0 }, ['player-1']);
  sStay.flags.tower = true;
  sStay.flags.islandGem = true;
  sStay.dialogue = {
    id: 'chapter_recap',
    title: '第一章完成',
    choices: [{ id: 'to_ch2', label: '进入前线峡谷' }, { id: 'stay', label: '稍后再进' }],
  };
  sStay = applyAction(sStay, 'player-1', { type: 'dialogue', choice: 'stay' }, { tick: 1 });
  for (let i = 0; i < 100; i++) sStay = applyAction(sStay, null, { type: 'tick' }, { tick: i + 2 });
  const stayOk = sStay.chapter === 'lab' && !!sStay.flags.deferCh2;

  let sCh = setup({ tick: 0 }, ['player-1']);
  sCh.flags.tower = true;
  sCh.flags.islandGem = true;
  sCh.dialogue = {
    id: 'chapter_recap',
    title: '第一章完成',
    choices: [{ id: 'to_ch2', label: '进入前线峡谷' }, { id: 'stay', label: '稍后再进' }],
  };
  sCh = applyAction(sCh, 'player-1', { type: 'dialogue', choice: 'to_ch2' }, { tick: 1 });
  enableCinematics(sCh);
  const cutOk = sCh.cutscene?.id === 'formal_ch2_intro' || sCh.cutscene?.id === 'ch2_intro';
  for (let i = 0; i < 12; i++) sCh = applyAction(sCh, null, { type: 'tick' }, { tick: i + 2 });
  const frozen = !!sCh.cutscene; // 演出未结束前保持锁定
  const speakerRing = !sCh.cutscene?.speakerId || !!Cut.resolveSpeakerPos(sCh, sCh.cutscene.speakerId);
  sCh = applyAction(sCh, 'player-1', { type: 'cutscene_skip' }, { tick: 20 });

  let sBub = setup({ tick: 0 }, ['player-1']);
  sBub.cutscene = null; sBub._pendingCut = null; sBub._playCuts = true; sBub.dialogue = null;
  sBub.heroes.lin.x = 7.2; sBub.heroes.lin.z = 30.1;
  for (let i = 0; i < 6; i++) sBub = applyAction(sBub, null, { type: 'tick' }, { tick: i + 1 });
  const bubbleOk = (sBub.bubbles || []).some((b) => b.who === 'priest');

  // 正式章演出运镜坐标随 expandS 放大，对准缩放后的村庄出生点
  let sCam = setup({ tick: 0 }, ['player-1']);
  startChapter(sCam, 1);
  sCam.dialogue = null; sCam.cutscene = null;
  Cut.begin(sCam, 'formal_ch1_intro', { force: true });
  const pose0 = Cut.cameraPose(sCam);
  const camS = sCam.mapBlueprint?._scaledS || MapBp.MAP_EXPAND_S || 1.75;
  const camScaled = !!pose0
    && Math.abs(pose0.lookX - 8 * camS) < 0.35
    && Math.abs(pose0.lookZ - 2.4 * camS) < 0.35;

  const nightLit = Terrain.lightingForDay(0);
  tests.push({
    name: 'chapter_dialog_and_night',
    pass: sCh.chapter === 2 && stayOk && cutOk && frozen && speakerRing && bubbleOk && camScaled
      && nightLit.phase === 'night' && nightLit.sunIntensity >= 0.55,
    detail: `ch=${sCh.chapter},stay=${stayOk},cut=${cutOk},frz=${frozen},bub=${bubbleOk},cam=${camScaled},moon=${nightLit.sunIntensity}`,
  });

  let sG = setup({ tick: 0 }, ['player-1']);
  sG.dialogue = null;
  sG.heroes.kane.joined = true;
  sG.flags.kaneJoined = true;
  sG.heroes.kane.alive = true;
  sG.heroes.kane.hp = sG.heroes.kane.maxHp;
  sG.heroes.kane.x = 20; sG.heroes.kane.z = 20;
  sG.selected = 'lin';
  sG.heroes.lin.x = 8; sG.heroes.lin.z = 28;
  sG = applyAction(sG, 'player-1', { type: 'stance', heroId: 'kane', stance: 'guard' }, { tick: 1 });
  const originOk = sG.heroes.kane.stance === 'guard' && Math.abs(sG.heroes.kane.guardOx - 20) < 0.01;
  sG.enemies = [{ id: 'g1', kind: 'enemy', name: '狼', x: 22, z: 20, alive: true, hp: 40, maxHp: 40, atk: 1, def: 0, asp: 10, armor: 'unarmored', threat: {}, atkTimer: 0, stunUntil: 0, slowUntil: 0, slowMul: 1, aggro: 8, tier: 1, boss: false, gold: 1, xp: 1 }];
  for (let i = 0; i < 30; i++) sG = applyAction(sG, null, { type: 'tick' }, { tick: i + 2 });
  const engaged = sG.enemies[0].hp < 40 || sG.heroes.kane.targetId === 'g1' || Math.hypot(sG.heroes.kane.x - 22, sG.heroes.kane.z - 20) < 2.5;
  sG.enemies[0].x = 40; sG.enemies[0].z = 8; sG.enemies[0].alive = true; sG.heroes.kane.targetId = null;
  for (let i = 0; i < 80; i++) sG = applyAction(sG, null, { type: 'tick' }, { tick: i + 40 });
  const back = Math.hypot(sG.heroes.kane.x - 20, sG.heroes.kane.z - 20) < 1.2;

  // 主控待机自动警戒（无摇杆/点攻也应打进圈敌人）
  let sM = setup({ tick: 0 }, ['player-1']);
  sM.dialogue = null;
  sM.selected = 'lin';
  sM.heroes.lin.x = 18; sM.heroes.lin.z = 18;
  sM.heroes.lin.tx = 18; sM.heroes.lin.tz = 18;
  sM.heroes.lin.playerMove = false;
  sM.heroes.lin.hold = true;
  sM.heroes.lin.autoOx = 18; sM.heroes.lin.autoOz = 18;
  sM.heroes.lin.explicitTarget = false;
  sM.heroes.lin.targetId = null;
  sM.enemies = [{ id: 'm1', kind: 'enemy', name: '狼', x: 20, z: 18, alive: true, hp: 50, maxHp: 50, atk: 1, def: 0, asp: 10, armor: 'unarmored', threat: {}, atkTimer: 9999, stunUntil: 0, slowUntil: 0, slowMul: 1, aggro: 8, tier: 1, boss: false, gold: 1, xp: 1 }];
  for (let i = 0; i < 35; i++) sM = applyAction(sM, null, { type: 'tick' }, { tick: i + 1 });
  const mainAuto = sM.enemies[0].hp < 50 || sM.heroes.lin.targetId === 'm1';
  // 摇杆移动时应取消自动追击
  sM = applyAction(sM, 'player-1', { type: 'input', dx: 1, dz: 0 }, { tick: 40 });
  const movedClear = !!sM.heroes.lin.playerMove && !sM.heroes.lin.targetId;

  // 主控点攻追击后不走回出击点
  let sAtk = setup({ tick: 0 }, ['player-1']);
  sAtk.dialogue = null;
  sAtk.selected = 'lin';
  sAtk.heroes.lin.x = 16; sAtk.heroes.lin.z = 16;
  sAtk.heroes.lin.tx = 16; sAtk.heroes.lin.tz = 16;
  sAtk.heroes.lin.playerMove = false;
  sAtk.heroes.lin.hold = true;
  sAtk.heroes.lin.autoOx = 16; sAtk.heroes.lin.autoOz = 16;
  sAtk.enemies = [{
    id: 'chase1', kind: 'enemy', name: '狼', x: 22, z: 16, alive: true, hp: 8, maxHp: 8,
    atk: 1, def: 0, asp: 10, armor: 'unarmored', threat: {}, atkTimer: 9999,
    stunUntil: 0, slowUntil: 0, slowMul: 1, aggro: 8, tier: 1, boss: false, gold: 1, xp: 1,
  }];
  sAtk = applyAction(sAtk, 'player-1', { type: 'attack', targetId: 'chase1' }, { tick: 1 });
  for (let i = 0; i < 90; i++) sAtk = applyAction(sAtk, null, { type: 'tick' }, { tick: i + 2 });
  const foeDead = !sAtk.enemies[0].alive;
  const stayed = Math.hypot(sAtk.heroes.lin.x - 16, sAtk.heroes.lin.z - 16) > 1.2
    && Math.hypot(sAtk.heroes.lin.x - (sAtk.heroes.lin.autoOx || 0), sAtk.heroes.lin.z - (sAtk.heroes.lin.autoOz || 0)) < 0.8;
  const noReturn = foeDead && stayed && !sAtk.heroes.lin.explicitTarget;

  tests.push({
    name: 'companion_guard_stance',
    pass: originOk && engaged && back && mainAuto && movedClear && noReturn,
    detail: `origin=${originOk},eng=${engaged},back=${back},main=${mainAuto},stick=${movedClear},noRet=${noReturn},pos=${sG.heroes.kane.x.toFixed(1)}`,
  });

  let sF = setup({ tick: 0 }, ['player-1']);
  startChapter(sF, 1);
  const bp1 = sF.mapBlueprint;
  const gateB = bp1.barriers.find((b) => b.id === 'B_gate_town');
  const passX = Math.round((gateB.passage.x0 + gateB.passage.x1) / 2);
  const passZ = Math.round((gateB.passage.z0 + gateB.passage.z1) / 2);
  const flankX = Math.round(gateB.rect.x0 + 4);
  const eastX = Math.round(gateB.rect.x1 - 1);
  const westX = Math.max(0, Math.round(gateB.rect.x0));
  const gateCell = passZ * config.W + passX;
  const flankCell = passZ * config.W + flankX;
  const leftFlank = passZ * config.W + westX;
  const rightFlank = passZ * config.W + eastX;
  const gateBlocked = sF.terrain.type[gateCell] === Terrain.TILE.BLOCK;
  const flankBlocked = sF.terrain.type[flankCell] === Terrain.TILE.BLOCK
    && sF.terrain.type[leftFlank] === Terrain.TILE.BLOCK
    && sF.terrain.type[rightFlank] === Terrain.TILE.BLOCK;
  const approachWalk = Terrain.isWalkable(sF.terrain, gateB.anchor.x, gateB.passage.z0 - 6);
  const gateIt = sF.interactives.find((i) => i.type === 'gate');
  sF.heroes.lin.x = gateIt.x; sF.heroes.lin.z = gateIt.z;
  sF.flags.gnollsCleared = true; sF.flags.gateKey = true;
  sF.dialogue = null; sF.cutscene = null;
  doInteract(sF, 'gate_town');
  const openedByInteract = !!sF.flags.gateOpen;
  // 重新开一局测封墙/开门地形
  sF = setup({ tick: 0 }, ['player-1']);
  startChapter(sF, 1);
  const lockedOk = sF.terrain.type[gateCell] === Terrain.TILE.BLOCK && sF.terrain.type[flankCell] === Terrain.TILE.BLOCK;
  sF.flags.gateOpen = true;
  rebuildTerrain(sF, 1);
  const gateOpenWalk = sF.terrain.type[gateCell] !== Terrain.TILE.BLOCK;
  const flankStillWall = sF.terrain.type[flankCell] === Terrain.TILE.BLOCK;
  const open0 = MapBp.openRegionsFor({}, bp1);
  const open2 = MapBp.openRegionsFor({ gateOpen: true, landedFord: true }, bp1);
  const cp3 = exportCheckpoint(sF);
  // 河道南北贯通：沿河流锚点 x 条带不可徒步跨越
  const riverAx = Math.round(sF.mapBlueprint?.barriers?.find((b) => b.kind === 'river')?.anchor?.x ?? 28);
  let riverSealed = true;
  for (let z = 0; z < config.H; z++) {
    let rowWalk = true;
    for (let x = riverAx - 1; x <= riverAx + 1; x++) {
      if (!Terrain.isWalkable(sF.terrain, x + 0.5, z + 0.5)) { rowWalk = false; break; }
    }
    if (rowWalk) { riverSealed = false; break; }
  }
  // 开门后西岸应能徒步走到船坞（无旧 x≈28 假河挡路）
  const dockIt = sF.interactives.find((i) => i.type === 'dock');
  const villageHintPath = bp1.regions.find((r) => r.id === 'R0_village')?.spawnHint || { x: 14, z: 4 };
  const dockPath = dockIt
    ? Terrain.findPath(sF.terrain, villageHintPath.x, villageHintPath.z, dockIt.x, dockIt.z)
    : [];
  const dockEnd = dockPath[dockPath.length - 1];
  const dockReachable = !!dockIt && dockPath.length > 1
    && Math.hypot((dockEnd?.x ?? 0) - dockIt.x, (dockEnd?.z ?? 0) - dockIt.z) < 2.5
    && Terrain.isWalkable(sF.terrain, dockIt.x, dockIt.z)
    && Terrain.isWalkable(sF.terrain, 28.5, dockIt.z);
  // 炸药箱 → 落石堆：南侧接近带可走且在互动半径内（防缩放浮点接近垫失效）
  sF.flags.gotExplosives = true;
  rebuildTerrain(sF, 1);
  const crateIt = sF.interactives.find((i) => i.type === 'crate' || i.id === 'explosives');
  const rockIt = sF.interactives.find((i) => i.type === 'rockfall');
  const rockPath = (crateIt && rockIt)
    ? Terrain.findPath(sF.terrain, crateIt.x, crateIt.z, rockIt.x, rockIt.z)
    : [];
  const rockEnd = rockPath[rockPath.length - 1];
  const rockApproachOk = !!crateIt && !!rockIt && rockPath.length > 1
    && Math.hypot((rockEnd?.x ?? 0) - rockIt.x, (rockEnd?.z ?? 0) - rockIt.z) <= config.interactRadius
    && Terrain.isWalkable(sF.terrain, rockIt.x, rockIt.z);
  // 开门后镇北通路不应有隐形坠崖格（平地连触「失足坠崖」）
  const gatePass = bp1.barriers.find((b) => b.id === 'B_gate_town')?.passage;
  let gateNoFall = !!gatePass;
  if (gatePass) {
    const mx = Math.round((gatePass.x0 + gatePass.x1) / 2);
    for (let z = Math.floor(gatePass.z0); z <= Math.ceil(gatePass.z1) + 3; z++) {
      if (MapBp.inCliffFallCell(sF.terrain, mx + 0.5, z + 0.5)) { gateNoFall = false; break; }
    }
  }
  const campsOk = (sF.camps?.length || 0) >= 2
    && sF.enemies.some((e) => e.neutralCamp && e.alive);
  // 清光群落后进入冷却
  for (const e of sF.enemies) {
    if (e.neutralCamp) { e.alive = false; e.hp = 0; }
  }
  sF.dialogue = null; sF.cutscene = null;
  sF = applyAction(sF, null, { type: 'tick' }, { tick: (sF.tick || 0) + 1 });
  const campCd = (sF.camps || []).some((c) => !c.alive && c.respawnAt > sF.tick);
  // E3 词条掉落：底材 + 稀有词条 → 动态装备入栏/入包
  sF.heroes.lin.equip.weapon = null;
  const axId = grantAffixedDrop(sF, { elite: true, rarity: 'rare', ilvl: 12, baseId: 'rusty_sword' });
  const axDef = axId ? DATA_ITEMS[axId] : null;
  const axOwned = axId && (sF.heroes.lin.equip.weapon === axId || (sF.bag[axId] | 0) > 0);
  const axOk = !!axDef?.affixes?.length && axDef.affixes.length === 2 && axOwned
    && unitPower(sF.heroes.lin).atk > sF.heroes.lin.atk;
  // E4 难度：未解锁不可进噩梦；通关第4章解锁；同图怪更肉
  const lockedNm = !Diff.isDifficultyUnlocked('nightmare', {});
  let sNm = setup({ tick: 0 }, ['player-1']);
  sNm._metaProfile = { unlockedDifficulties: ['normal', 'nightmare'], highestClear: {} };
  startChapter(sNm, 1, { preserveProfile: true, difficulty: 'nightmare' });
  sNm.dialogue = null; sNm.cutscene = null;
  const nmBoss = sNm.enemies.find((e) => e.id === 'boss_vanguard');
  let sNorm = setup({ tick: 0 }, ['player-1']);
  startChapter(sNorm, 1, { preserveProfile: true, difficulty: 'normal' });
  const nBoss = sNorm.enemies.find((e) => e.id === 'boss_vanguard');
  const nmHarder = !!nmBoss && !!nBoss && nmBoss.maxHp > nBoss.maxHp * 1.5 && nmBoss.atk > nBoss.atk;
  let sUnlock = setup({ tick: 0 }, ['player-1']);
  sUnlock.difficulty = 'normal';
  sUnlock._metaProfile = { unlockedDifficulties: ['normal'], highestClear: {} };
  noteDifficultyClear(sUnlock, 4);
  const unlockNm = Diff.isDifficultyUnlocked('nightmare', sUnlock._metaProfile)
    && sUnlock._metaProfile.highestClear['4'] === 'normal'
    && !!sUnlock._diffUnlockToast;
  const diffOk = lockedNm && nmHarder && unlockNm && sNm.difficulty === 'nightmare';
  // E5 契约：誓石旁契约板 + 接取清剿/破印 + 反重复多样性
  const boardOk = !!sF.interactives.find((i) => i.type === 'contract_board')
    && (sF.contracts?.boardOffers?.length || 0) >= 1;
  const offer0 = sF.contracts.boardOffers[0];
  sF.dialogue = null; sF.cutscene = null; sF.panel = null;
  const accepted = acceptContract(sF, offer0.id);
  const progBefore = sF.contracts.active?.progress | 0;
  if (sF.contracts.active?.objective === 'destroy_totem') {
    const totem = sF.interactives.find((i) => i.type === 'contract_totem');
    if (totem) {
      sF.heroes.lin.x = totem.x; sF.heroes.lin.z = totem.z;
      doInteract(sF, totem.id);
      doInteract(sF, totem.id);
      doInteract(sF, totem.id);
    }
  } else {
    const spawned = sF.enemies.filter((e) => e.contractSpawn && e.alive);
    for (const e of spawned) {
      e.hp = 1;
      dealDamage(sF, e, 999, sF.heroes.lin, 'phys');
    }
  }
  const ctrDone = !sF.contracts.active
    || sF.contracts.active.status === 'ready'
    || (sF.contracts.active.progress | 0) > progBefore
    || (sF.score > (cp3.score | 0));
  const genHist = [];
  const gens = [];
  for (let i = 0; i < 5; i++) {
    const o = Contract.generateOffer(sF, MapBp, () => rand(sF), genHist);
    if (o) {
      gens.push(o);
      genHist.push({
        templateId: o.templateId, objective: o.objective,
        regionId: o.regionId, complication: o.complication,
      });
    }
  }
  const diverse = Contract.diversityOk(genHist, gens);
  const ctrOk = boardOk && accepted && ctrDone && diverse;
  // E6 挑战 BOSS：封印→主线后解锁→击杀不结算通关 + 记事
  let sChal = setup({ tick: 0 }, ['player-1']);
  startChapter(sChal, 1, { preserveProfile: true });
  sChal.dialogue = null; sChal.cutscene = null;
  const gateLocked = !!sChal.interactives.find((i) => i.type === 'challenge_gate')
    && !Challenge.isUnlocked(sChal, Challenge.defForChapter(1));
  sChal.flags.boss1 = true;
  const unlockedCh = Challenge.isUnlocked(sChal, Challenge.defForChapter(1));
  sChal._challengeCdUntil = 0;
  const spawnedCh = spawnChallengeBoss(sChal);
  const bossCh = sChal.enemies.find((e) => e.challengeBoss && e.alive);
  const hpBigger = !!bossCh && !!nBoss && bossCh.maxHp > nBoss.maxHp;
  if (bossCh) {
    bossCh.hp = 1;
    dealDamage(sChal, bossCh, 99999, sChal.heroes.lin, 'phys');
  }
  const chKill = !!sChal.flags.challenge1 && !sChal.result
    && (sChal._metaProfile?.journalLog || []).some((j) => j.kind === 'challenge');
  const challengeOk = gateLocked && unlockedCh && spawnedCh && hpBigger && chKill;
  // E7 成就：通关/挑战首杀解锁徽章；统计阈值发奖
  let sAch = setup({ tick: 0 }, ['player-1']);
  startChapter(sAch, 1, { preserveProfile: true });
  sAch.dialogue = null; sAch.cutscene = null;
  sAch._runRevives = 0;
  sAch.difficulty = 'normal';
  sAch._metaProfile = Ach.ensureProfileAch({ unlockedDifficulties: ['normal'], highestClear: {} });
  noteDifficultyClear(sAch, 1);
  const achClear = !!sAch._metaProfile.achievements?.clear_ch1?.unlockedAt
    && (sAch._metaProfile.badges || []).includes('badge_ch1')
    && !!sAch._metaProfile.achievements?.no_revive_1?.unlockedAt;
  sAch._metaProfile = Ach.markFlagMap(sAch._metaProfile, 'challengesDone', 1);
  syncAchievements(sAch);
  const achChal = !!sAch._metaProfile.achievements?.chal_ch1?.unlockedAt;
  sAch._metaProfile = Ach.bumpStat(sAch._metaProfile, 'contractsDone', 10);
  syncAchievements(sAch);
  const achCtr = !!sAch._metaProfile.achievements?.contract_10?.unlockedAt;
  const wall = Ach.wallRows(sAch._metaProfile);
  const hiddenOk = wall.some((r) => r.id === 'cliff_all' && !r.unlocked && r.title === '???');
  const achOk = achClear && achChal && achCtr && hiddenOk && wall.length >= 20;
  tests.push({
    name: 'formal_ch1_blueprint_and_gates',
    pass: sF.mapBlueprint?.id === 'formal_ch1'
      && sF.enemies.some((e) => e.id === 'boss_vanguard')
      && gateBlocked && flankBlocked && approachWalk && openedByInteract
      && lockedOk && gateOpenWalk && flankStillWall && riverSealed && dockReachable && rockApproachOk && gateNoFall
      && open0.includes('R0_village') && !open0.includes('R2_ford') && open2.includes('R2_ford')
      && cp3.v === 4 && cp3.chapter === 1 && !!cp3.profile
      && campsOk && campCd && axOk && diffOk && ctrOk && challengeOk && achOk,
    detail: `bp=${sF.mapBlueprint?.id},dock=${dockReachable},rock=${rockApproachOk},nofall=${gateNoFall},camps=${sF.camps?.length}|cd=${campCd},ax=${axOk},diff=${diffOk},ctr=${ctrOk},ch=${challengeOk},ach=${achOk}`,
  });

  // 空气墙：未开门时闯入磨坊河岸 → 演出台词并推回开放区
  let sAir = setup({ tick: 0 }, ['player-1']);
  startChapter(sAir, 1);
  sAir.cutscene = null; sAir._pendingCut = null; sAir._cutQueue = [];
  sAir.dialogue = null;
  sAir._playCuts = true;
  sAir._softWallCd = 0;
  const airBp = sAir.mapBlueprint;
  const millHint = airBp.regions.find((r) => r.id === 'R1_millshore')?.spawnHint || { x: 42, z: 28 };
  const villageHint = airBp.regions.find((r) => r.id === 'R0_village')?.spawnHint || { x: 14, z: 4 };
  sAir._softLastOpen = { x: villageHint.x, z: villageHint.z };
  sAir.heroes.lin.x = millHint.x; sAir.heroes.lin.z = millHint.z; // R1_millshore，S1 未开放
  sAir.heroes.lin.tx = millHint.x; sAir.heroes.lin.tz = millHint.z;
  sAir.heroes.lin.playerMove = false;
  sAir.selected = 'lin';
  const outsideBefore = !MapBp.isOpenAt(millHint.x, millHint.z, sAir.flags, airBp);
  sAir = applyAction(sAir, null, { type: 'tick' }, { tick: 1 });
  const softCut = sAir.cutscene?.id === 'soft_wall_nudge';
  const softLine = !!sAir.cutscene?.line && String(sAir.cutscene.line).includes('不要到处乱跑');
  for (let i = 0; i < 80; i++) {
    if (sAir.cutscene) sAir = applyAction(sAir, 'player-1', { type: 'cutscene_next' }, { tick: 2 + i });
    sAir = applyAction(sAir, null, { type: 'tick' }, { tick: 2 + i });
  }
  const backInOpen = MapBp.isOpenAt(sAir.heroes.lin.x, sAir.heroes.lin.z, sAir.flags, airBp);
  // 开门后同坐标不再触发空气墙
  let sAir2 = setup({ tick: 0 }, ['player-1']);
  startChapter(sAir2, 1);
  sAir2.cutscene = null; sAir2._pendingCut = null; sAir2._cutQueue = [];
  sAir2.dialogue = null;
  sAir2.flags.gateOpen = true;
  sAir2._softWallCd = 0;
  sAir2._softLastOpen = { x: villageHint.x, z: villageHint.z };
  sAir2.heroes.lin.x = millHint.x; sAir2.heroes.lin.z = millHint.z;
  sAir2.selected = 'lin';
  sAir2 = applyAction(sAir2, null, { type: 'tick' }, { tick: 1 });
  const unlockedNoSoft = sAir2.cutscene?.id !== 'soft_wall_nudge'
    && MapBp.isOpenAt(millHint.x, millHint.z, sAir2.flags, sAir2.mapBlueprint);
  // 乘船靠东岸下船：应记 landedFord，软墙不得把人弹回西岸
  let sFord = setup({ tick: 0 }, ['player-1']);
  startChapter(sFord, 1);
  sFord.cutscene = null; sFord._pendingCut = null; sFord._cutQueue = [];
  sFord.dialogue = null;
  sFord.flags.gateOpen = true;
  sFord.flags.dockOk = true;
  sFord._softWallCd = 0;
  sFord._softLastOpen = { x: villageHint.x, z: villageHint.z };
  const riverAxT = sFord.terrain.riverAx
    ?? sFord.mapBlueprint.barriers.find((b) => b.kind === 'river')?.anchor?.x
    ?? 49;
  const fordHint = sFord.mapBlueprint.regions.find((r) => r.id === 'R2_ford')?.spawnHint
    || { x: riverAxT + 6, z: 17 * (sFord.terrain.H / 36) };
  // 船停东岸水域，英雄下船落在河东陆地
  const eastWaterX = riverAxT + 0.2;
  const eastLandX = riverAxT + 2.2;
  sFord.vehicles = [{
    id: 'boat1', kind: 'boat', name: '小船', alive: true, waterOnly: true,
    x: eastWaterX, z: fordHint.z, hp: 40, maxHp: 40, cargo: ['lin'],
  }];
  sFord.heroes.lin.vehicleId = 'boat1';
  sFord.heroes.lin.x = eastWaterX;
  sFord.heroes.lin.z = fordHint.z;
  sFord.selected = 'lin';
  Veh.disembarkVehicle(sFord, sFord.vehicles[0], sFord.heroes.lin, { pushLog, event });
  if (onFormalEastBank(sFord, sFord.heroes.lin.x, sFord.heroes.lin.z)) {
    grantLandedFord(sFord, sFord.heroes.lin);
  }
  // 若下船点偏西，强制落到东岸陆地再测软墙
  if (!onFormalEastBank(sFord, sFord.heroes.lin.x, sFord.heroes.lin.z)) {
    sFord.heroes.lin.x = eastLandX;
    sFord.heroes.lin.z = fordHint.z;
    sFord.heroes.lin.vehicleId = null;
    grantLandedFord(sFord, sFord.heroes.lin);
  }
  const eastXBefore = sFord.heroes.lin.x;
  sFord = applyAction(sFord, null, { type: 'tick' }, { tick: 1 });
  const fordLanded = !!sFord.flags.landedFord
    && sFord.cutscene?.id !== 'soft_wall_nudge'
    && sFord.heroes.lin.x >= riverAxT
    && MapBp.isOpenAt(sFord.heroes.lin.x, sFord.heroes.lin.z, sFord.flags, sFord.mapBlueprint);
  // 已通关章刷本：即使站在原封闭区也不再触发逻辑墙
  let sClr = setup({ tick: 0 }, ['player-1']);
  startChapter(sClr, 1, {
    cleared: true,
    preserveProfile: true,
    meta: { v: 4, campaign: { ch1Done: true, boss1: true }, profile: { gold: 0, wood: 0, bag: {}, heroes: {} } },
  });
  sClr.cutscene = null; sClr._pendingCut = null; sClr._cutQueue = [];
  sClr.dialogue = null;
  sClr._softWallCd = 0;
  const villageSpawn = sClr.mapBlueprint.regions.find((r) => r.id === 'R0_village')?.spawnHint
    || { x: villageHint.x, z: villageHint.z };
  // 回访：凯恩应跟主角同村出生，而不是留在东岸渡口会合点
  const kaneWithLin = !!sClr.heroes.kane?.joined
    && Math.hypot(sClr.heroes.kane.x - sClr.heroes.lin.x, sClr.heroes.kane.z - sClr.heroes.lin.z) < 3.5
    && Math.hypot(sClr.heroes.kane.x - villageSpawn.x, sClr.heroes.kane.z - villageSpawn.z) < 6;
  const northHint = sClr.mapBlueprint.regions.find((r) => r.id === 'R3_northpath')?.spawnHint
    || { x: 63, z: 52 };
  sClr._softLastOpen = { x: villageHint.x, z: villageHint.z };
  sClr.heroes.lin.x = northHint.x; sClr.heroes.lin.z = northHint.z;
  sClr.heroes.lin.tx = northHint.x; sClr.heroes.lin.tz = northHint.z;
  sClr.selected = 'lin';
  const clrBefore = sClr.heroes.lin.x;
  sClr = applyAction(sClr, null, { type: 'tick' }, { tick: 1 });
  const clearedNoSoft = !!sClr.instanceCleared
    && sClr.cutscene?.id !== 'soft_wall_nudge'
    && Math.hypot(sClr.heroes.lin.x - clrBefore, sClr.heroes.lin.z - northHint.z) < 1.5
    && softWallsDisabled(sClr)
    && kaneWithLin;
  tests.push({
    name: 'formal_ch1_soft_wall',
    pass: outsideBefore && softCut && softLine && backInOpen && unlockedNoSoft && fordLanded && clearedNoSoft,
    detail: `out=${outsideBefore},cut=${softCut},line=${softLine},back=${backInOpen},unlock=${unlockedNoSoft},ford=${fordLanded},clr=${clearedNoSoft},kane=${kaneWithLin},ex=${eastXBefore.toFixed(1)}→${sFord.heroes.lin.x.toFixed(1)}`,
  });

  // 击杀先锋：先落幕演出（有台词），跳过后再结算，不立刻叠结算卡
  let sWin = setup({ tick: 0 }, ['player-1']);
  startChapter(sWin, 1);
  sWin.cutscene = null; sWin._pendingCut = null; sWin._cutQueue = [];
  sWin.dialogue = null;
  sWin._playCuts = true;
  sWin.flags.gateOpen = true;
  sWin.flags.landedFord = true;
  sWin.flags.rockCleared = true;
  const vg = sWin.enemies.find((e) => e.id === 'boss_vanguard');
  dealDamage(sWin, vg, 99999, sWin.heroes.lin, 'phys');
  const cutFirst = sWin.cutscene?.id === 'ch1_win';
  const lineOk = !!(sWin.cutscene?.line && String(sWin.cutscene.line).includes('血色先锋'));
  const notYetWin = !sWin.result && !!sWin._pendingWin;
  sWin = applyAction(sWin, 'player-1', { type: 'cutscene_skip' }, { tick: 1 });
  sWin = applyAction(sWin, null, { type: 'tick' }, { tick: 2 });
  const winAfter = sWin.result === 'win' && !sWin.cutscene && !sWin._pendingWin;
  tests.push({
    name: 'formal_ch1_win_after_cut',
    pass: cutFirst && lineOk && notYetWin && winAfter,
    detail: `cut=${cutFirst},line=${lineOk},defer=${notYetWin},win=${winAfter}`,
  });

  // 正式第 2 章：蓝图 / 雾墙 / 修桥 / 通关；从第1章直达时保留 ch1Done 与背包
  let sF2 = setup({ tick: 0 }, ['player-1']);
  sF2.flags.ch1Done = true;
  sF2.flags.boss1 = true;
  sF2.gold = 42;
  sF2.bag = { potion: 3, camp_torch: 1 };
  startChapter(sF2, 2);
  const keepFromCh1 = !!sF2.flags.ch1Done && !!sF2.checkpoint?.flags?.ch1Done
    && sF2.gold === 42 && (sF2.bag?.potion | 0) === 3;
  const bp2 = sF2.mapBlueprint;
  const fogPass = bp2.barriers.find((b) => b.id === 'B_fog')?.passage;
  const fogX = Math.round(((fogPass?.x0 || 17) + (fogPass?.x1 || 17)) / 2);
  const fogZ = Math.round(((fogPass?.z0 || 17) + (fogPass?.z1 || 17)) / 2);
  const fogCell = fogZ * config.W + fogX;
  const fogBlocked = sF2.terrain.type[fogCell] === Terrain.TILE.BLOCK;
  const openCamp = MapBp.openRegionsFor({}, bp2);
  const openRidge = MapBp.openRegionsFor({ fogCleared: true }, bp2);
  sF2.flags.gotEmber = true;
  sF2.flags.harassCleared = true;
  sF2.dialogue = null; sF2.cutscene = null; sF2._pendingCut = null; sF2._cutQueue = [];
  const beacon = sF2.interactives.find((i) => i.type === 'beacon');
  sF2.heroes.lin.x = beacon.x; sF2.heroes.lin.z = beacon.z;
  doInteract(sF2, 'beacon');
  const fogOpened = !!sF2.flags.fogCleared;
  rebuildTerrain(sF2, 2);
  const fogWalk = sF2.terrain.type[fogCell] !== Terrain.TILE.BLOCK;
  // 驱雾后须能从营地走到桥工（雾墙西侧接近带不得被悬崖 3×3 封死）
  const campHint = bp2.regions.find((r) => r.id === 'R0_camp')?.spawnHint || { x: 8, z: 18 };
  const craftsman = sF2.interactives.find((i) => i.talk === 'craftsman');
  const craftPath = craftsman
    ? Terrain.findPath(sF2.terrain, campHint.x, campHint.z, craftsman.x, craftsman.z)
    : [];
  const craftEnd = craftPath[craftPath.length - 1];
  const craftReachable = !!craftsman && craftPath.length > 1
    && Math.hypot((craftEnd?.x ?? 0) - craftsman.x, (craftEnd?.z ?? 0) - craftsman.z) < 2.5
    && Terrain.isWalkable(sF2.terrain, craftsman.x, craftsman.z)
    && MapBp.isOpenAt(craftsman.x, craftsman.z, sF2.flags, bp2);
  const fogApproachX = Math.floor(fogPass?.x0 ?? fogX) - 1;
  const fogApproachWalk = Terrain.isWalkable(sF2.terrain, fogApproachX + 0.5, fogZ + 0.5);
  sF2.flags.craftsmanMet = true;
  sF2.wood = 8;
  const winch = sF2.interactives.find((i) => i.type === 'winch');
  // 雾散后、修桥前：绞盘格与西侧接近垫必须可走，否则玩家过不去也点不到
  const winchWalk = Terrain.isWalkable(sF2.terrain, winch.x, winch.z)
    && Terrain.isWalkable(sF2.terrain, winch.x - 0.8, winch.z);
  const winchNotWater = Terrain.tileAt(sF2.terrain, winch.x, winch.z) !== Terrain.TILE.WATER;
  sF2.heroes.lin.x = winch.x; sF2.heroes.lin.z = winch.z;
  doInteract(sF2, 'winch');
  const bridgeOk = !!sF2.flags.bridgeFixed;
  const openRavine = MapBp.openRegionsFor({ fogCleared: true, bridgeFixed: true }, bp2);
  // 吊桥修好后桥面/东岸须对空气墙开放；修好前峡谷仍软墙封锁
  const bridgePass = bp2.barriers.find((b) => b.id === 'B_bridge')?.passage;
  const deckX = ((bridgePass?.x0 || 30) + (bridgePass?.x1 || 33)) / 2;
  const deckZ = ((bridgePass?.z0 || 15) + (bridgePass?.z1 || 17)) / 2;
  const eastHint = bp2.regions.find((r) => r.id === 'R2_ravine')?.spawnHint || { x: deckX + 4, z: deckZ };
  const bridgeDeckOpen = MapBp.isOpenAt(deckX, deckZ, { fogCleared: true, bridgeFixed: true }, bp2)
    && MapBp.isOpenAt(deckX + 1, deckZ, { fogCleared: true, bridgeFixed: true }, bp2)
    && MapBp.isOpenAt(eastHint.x, eastHint.z, { fogCleared: true, bridgeFixed: true }, bp2)
    && !MapBp.isOpenAt(eastHint.x, eastHint.z, { fogCleared: true }, bp2);
  sF2.flags.runes3 = true;
  const seal = sF2.interactives.find((i) => i.type === 'seal');
  sF2.heroes.lin.x = seal.x; sF2.heroes.lin.z = seal.z;
  doInteract(sF2, 'seal_door');
  const sealOk = !!sF2.flags.sealOpen;
  const openAllStages = MapBp.openRegionsFor({
    fogCleared: true, bridgeFixed: true, sealOpen: true,
  }, bp2);
  sF2._playCuts = true;
  sF2.cutscene = null; sF2._pendingCut = null; sF2._cutQueue = [];
  const lord = sF2.enemies.find((e) => e.id === 'boss_canyon');
  dealDamage(sF2, lord, 99999, sF2.heroes.lin, 'phys');
  const ch2Cut = sF2.cutscene?.id === 'ch2_win';
  const ch2Defer = !sF2.result && !!sF2._pendingWin && !!sF2.flags.ch2Done;
  sF2 = applyAction(sF2, 'player-1', { type: 'cutscene_skip' }, { tick: 1 });
  sF2 = applyAction(sF2, null, { type: 'tick' }, { tick: 2 });
  const ch2Win = sF2.result === 'win';
  // 正式第 3 章：竖井闸 / 淹水抽干 / 牢门 / 监工（并入本条，避免自测超过 50）
  let sF3 = setup({ tick: 0 }, ['player-1']);
  sF3.flags.ch1Done = true;
  sF3.flags.ch2Done = true;
  startChapter(sF3, 3);
  const keepFromCh2 = !!sF3.flags.ch2Done && !!sF3.checkpoint?.flags?.ch2Done;
  const bp3 = sF3.mapBlueprint;
  const elevPass = bp3.barriers.find((b) => b.id === 'B_elevator')?.passage;
  const elevX = Math.round(((elevPass?.x0 || 17) + (elevPass?.x1 || 17)) / 2);
  const elevZ = Math.round(((elevPass?.z0 || 17) + (elevPass?.z1 || 17)) / 2);
  const elevCell = elevZ * config.W + elevX;
  const elevBlocked = sF3.terrain.type[elevCell] === Terrain.TILE.BLOCK;
  const floodPass = bp3.barriers.find((b) => b.id === 'B_flood')?.passage;
  const floodX = Math.round(((floodPass?.x0 || 31) + (floodPass?.x1 || 31)) / 2);
  const floodZ = Math.round(((floodPass?.z0 || 16) + (floodPass?.z1 || 16)) / 2);
  const floodCell = floodZ * config.W + floodX;
  const floodWater0 = sF3.terrain.type[floodCell] === Terrain.TILE.WATER;
  sF3.flags.foremanTalk = true;
  sF3.flags.rustCleared = true;
  sF3.flags.gotGear = true;
  sF3.dialogue = null; sF3.cutscene = null; sF3._pendingCut = null; sF3._cutQueue = [];
  const elev = sF3.interactives.find((i) => i.type === 'elevator');
  sF3.heroes.lin.x = elev.x; sF3.heroes.lin.z = elev.z;
  doInteract(sF3, 'elevator');
  const elevOk = !!sF3.flags.elevatorOpen;
  rebuildTerrain(sF3, 3);
  const elevWalk = sF3.terrain.type[elevCell] !== Terrain.TILE.BLOCK;
  const floodWater = floodWater0 || sF3.terrain.type[floodCell] === Terrain.TILE.WATER;
  sF3.flags.sludgeCleared = true;
  const pump = sF3.interactives.find((i) => i.type === 'pump');
  const pumpWalk = Terrain.isWalkable(sF3.terrain, pump.x, pump.z);
  sF3.heroes.lin.x = pump.x; sF3.heroes.lin.z = pump.z;
  doInteract(sF3, 'pump');
  const floodOk = !!sF3.flags.floodDrained;
  rebuildTerrain(sF3, 3);
  const floodLand = sF3.terrain.type[floodCell] !== Terrain.TILE.WATER;
  sF3.flags.minerMet = true;
  sF3.flags.cageKey = true;
  const cage = sF3.interactives.find((i) => i.type === 'cage');
  sF3.heroes.lin.x = cage.x; sF3.heroes.lin.z = cage.z;
  doInteract(sF3, 'cage_door');
  const cageOk = !!sF3.flags.cageOpen && !!sF3.flags.hostageFreed;
  const openMine = MapBp.openRegionsFor({}, bp3);
  const openShaft = MapBp.openRegionsFor({ elevatorOpen: true }, bp3);
  const openUnder = MapBp.openRegionsFor({ elevatorOpen: true, floodDrained: true }, bp3);
  const openAll3 = MapBp.openRegionsFor({
    elevatorOpen: true, floodDrained: true, cageOpen: true,
  }, bp3);
  sF3._playCuts = true;
  sF3.cutscene = null; sF3._pendingCut = null; sF3._cutQueue = [];
  const overseer = sF3.enemies.find((e) => e.id === 'boss_overseer');
  dealDamage(sF3, overseer, 99999, sF3.heroes.lin, 'phys');
  const ch3Cut = sF3.cutscene?.id === 'ch3_win';
  const ch3Defer = !sF3.result && !!sF3._pendingWin && !!sF3.flags.ch3Done;
  sF3 = applyAction(sF3, 'player-1', { type: 'cutscene_skip' }, { tick: 1 });
  sF3 = applyAction(sF3, null, { type: 'tick' }, { tick: 2 });
  const ch3Win = sF3.result === 'win';
  const ch3Ok = sF3.mapBlueprint?.id === 'formal_ch3'
    && keepFromCh2
    && elevBlocked && elevOk && elevWalk && floodWater && pumpWalk && floodOk && floodLand && cageOk
    && openMine.includes('R0_minetown') && !openMine.includes('R1_shaft')
    && openShaft.includes('R1_shaft') && openUnder.includes('R2_underriver')
    && openAll3.includes('R3_overseer')
    && ch3Cut && ch3Defer && ch3Win;

  // 正式第 4 章：水闸 / 双印血门 / 祭主（并入本条）
  let sF4 = setup({ tick: 0 }, ['player-1']);
  sF4.flags.ch1Done = true;
  sF4.flags.ch2Done = true;
  sF4.flags.ch3Done = true;
  startChapter(sF4, 4);
  const keepFromCh3 = !!sF4.flags.ch3Done && !!sF4.checkpoint?.flags?.ch3Done;
  const bp4 = sF4.mapBlueprint;
  const moatPass = bp4.barriers.find((b) => b.id === 'B_moat_gate')?.passage;
  const moatX = Math.round(((moatPass?.x0 || 17) + (moatPass?.x1 || 17)) / 2);
  const moatZ = Math.round(((moatPass?.z0 || 17) + (moatPass?.z1 || 17)) / 2);
  const moatCell = moatZ * config.W + moatX;
  const moatWater = sF4.terrain.type[moatCell] === Terrain.TILE.WATER;
  sF4.flags.acolyteTalk = true;
  sF4.flags.outerCleared = true;
  sF4.dialogue = null; sF4.cutscene = null; sF4._pendingCut = null; sF4._cutQueue = [];
  const lever = sF4.interactives.find((i) => i.type === 'lever');
  sF4.heroes.lin.x = lever.x; sF4.heroes.lin.z = lever.z;
  doInteract(sF4, 'moat_lever');
  const moatOk = !!sF4.flags.moatOpen;
  rebuildTerrain(sF4, 4);
  const moatLand = sF4.terrain.type[moatCell] !== Terrain.TILE.WATER;
  const markL = sF4.interactives.find((i) => i.type === 'mark' && i.wing === 'left');
  const markR = sF4.interactives.find((i) => i.type === 'mark' && i.wing === 'right');
  sF4.heroes.lin.x = markL.x; sF4.heroes.lin.z = markL.z;
  doInteract(sF4, 'mark_left');
  sF4.heroes.lin.x = markR.x; sF4.heroes.lin.z = markR.z;
  doInteract(sF4, 'mark_right');
  const marksOk = !!sF4.flags.leftMark && !!sF4.flags.rightMark;
  const door = sF4.interactives.find((i) => i.type === 'blood_door');
  const doorWalk = Terrain.isWalkable(sF4.terrain, door.x, door.z);
  sF4.heroes.lin.x = door.x; sF4.heroes.lin.z = door.z;
  doInteract(sF4, 'blood_door');
  const doorOk = !!sF4.flags.sanctumOpen;
  const openOuter = MapBp.openRegionsFor({}, bp4);
  const openInner = MapBp.openRegionsFor({ moatOpen: true }, bp4);
  const openSanctum = MapBp.openRegionsFor({ moatOpen: true, sanctumOpen: true }, bp4);
  const pillar = sF4.interactives.find((i) => i.type === 'pillar');
  sF4.heroes.lin.x = pillar.x; sF4.heroes.lin.z = pillar.z;
  doInteract(sF4, 'pillar');
  const pillarOk = !!sF4.flags.pillarBroken;
  sF4._playCuts = true;
  sF4.cutscene = null; sF4._pendingCut = null; sF4._cutQueue = [];
  const altar = sF4.enemies.find((e) => e.id === 'boss_altar');
  dealDamage(sF4, altar, 99999, sF4.heroes.lin, 'phys');
  const ch4Cut = sF4.cutscene?.id === 'ch4_win';
  const ch4Defer = !sF4.result && !!sF4._pendingWin && !!sF4.flags.ch4Done;
  sF4 = applyAction(sF4, 'player-1', { type: 'cutscene_skip' }, { tick: 1 });
  sF4 = applyAction(sF4, null, { type: 'tick' }, { tick: 2 });
  const ch4Win = sF4.result === 'win';
  const ch4Ok = sF4.mapBlueprint?.id === 'formal_ch4'
    && keepFromCh3
    && moatWater && moatOk && moatLand && marksOk && doorWalk && doorOk && pillarOk
    && openOuter.includes('R0_outer') && !openOuter.includes('R1_inner')
    && openInner.includes('R1_inner') && openSanctum.includes('R2_sanctum')
    && ch4Cut && ch4Defer && ch4Win;

  tests.push({
    name: 'formal_ch2_blueprint_and_gates',
    pass: sF2.mapBlueprint?.id === 'formal_ch2'
      && keepFromCh1
      && fogBlocked && fogOpened && fogWalk && fogApproachWalk && craftReachable
      && winchWalk && winchNotWater && bridgeOk && bridgeDeckOpen && sealOk
      && openCamp.includes('R0_camp') && !openCamp.includes('R1_ridge')
      && openRidge.includes('R1_ridge') && openRavine.includes('R2_ravine')
      && openAllStages.includes('R3_portal')
      && ch2Cut && ch2Defer && ch2Win
      && ch3Ok && ch4Ok,
    detail: `bp=${sF2.mapBlueprint?.id},keep1=${keepFromCh1},fogAp=${fogApproachWalk},craft=${craftReachable},ch3=${ch3Ok},ch4=${ch4Ok},win=${ch2Win}`,
  });

  // 四章主线任务链：从上一点依次寻路到下一点（软墙采样）；第1章过河走船坞后跳东岸
  const questFlagName = (ch, key) => {
    const maps = {
      1: {
        mayorTalk: 'mayorTalk', gnollsCleared: 'gnollsCleared', gateKey: 'gateKey', gateOpen: 'gateOpen',
        shoreCleared: 'shoreCleared', dock: 'dockOk', landedFord: 'landedFord', kane: 'kaneJoined',
        gotExplosives: 'gotExplosives', rockCleared: 'rockCleared', boss1: 'boss1', ch1Done: 'ch1Done',
      },
      2: {
        quartermasterTalk: 'quartermasterTalk', harassCleared: 'harassCleared', gotEmber: 'gotEmber',
        fogCleared: 'fogCleared', craftsmanMet: 'craftsmanMet', bridgeFixed: 'bridgeFixed',
        runes3: 'runes3', sealOpen: 'sealOpen', orin: 'orinJoined', survive: 'survive',
        boss2: 'boss2', ch2Done: 'ch2Done',
      },
      3: {
        foremanTalk: 'foremanTalk', rustCleared: 'rustCleared', gotGear: 'gotGear',
        elevatorOpen: 'elevatorOpen', sludgeCleared: 'sludgeCleared', floodDrained: 'floodDrained',
        minerMet: 'minerMet', cageKey: 'cageKey', cageOpen: 'cageOpen',
        hostageFreed: 'hostageFreed', boss3: 'boss3', ch3Done: 'ch3Done',
      },
      4: {
        acolyteTalk: 'acolyteTalk', outerCleared: 'outerCleared', moatOpen: 'moatOpen',
        leftMark: 'leftMark', rightMark: 'rightMark', sanctumOpen: 'sanctumOpen',
        boss4: 'boss4', ch4Done: 'ch4Done',
      },
    };
    return maps[ch]?.[key] || key;
  };
  const nearestWalk = (terrain, x, z) => {
    if (Terrain.isWalkable(terrain, x, z)) return { x, z };
    for (let r = 1; r <= 3; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = Math.floor(x) + dx + 0.5;
          const nz = Math.floor(z) + dz + 0.5;
          if (Terrain.isWalkable(terrain, nx, nz)) return { x: nx, z: nz };
        }
      }
    }
    return null;
  };
  const auditChapterChain = (ch, prior = {}) => {
    const s = setup({ tick: 0 }, ['player-1']);
    Object.assign(s.flags, prior);
    startChapter(s, ch);
    s.dialogue = null;
    s.cutscene = null;
    s._playCuts = false;
    const bp = s.mapBlueprint;
    const spawn = bp.regions?.[0]?.spawnHint || { x: s.heroes.lin.x, z: s.heroes.lin.z };
    let cur = { x: spawn.x, z: spawn.z };
    const bad = [];
    for (const step of (QUEST_STEPS[ch] || [])) {
      syncQuest(s);
      if (s.quest?.key !== step.key) {
        bad.push(`ord:${step.key}/${s.quest?.key}`);
        break;
      }
      const raw = questPoint(s);
      if (!raw) {
        bad.push(`mk:${step.key}`);
        break;
      }
      if (step.key === 'landedFord') {
        const dock = s.interactives.find((i) => i.type === 'dock') || raw;
        const path = Terrain.findPath(s.terrain, cur.x, cur.z, dock.x, dock.z);
        const end = path[path.length - 1];
        if (Math.hypot(end.x - dock.x, end.z - dock.z) >= 2.8) bad.push(step.key);
        for (const pt of path) {
          if (!MapBp.isOpenAt(pt.x, pt.z, s.flags, bp)) {
            bad.push(`soft:${step.key}`);
            break;
          }
        }
        s.flags.landedFord = true;
        rebuildTerrain(s, ch);
        const ford = bp.regions.find((r) => r.id === 'R2_ford')?.spawnHint || raw;
        cur = { x: ford.x, z: ford.z };
        continue;
      }
      const goal = nearestWalk(s.terrain, raw.x, raw.z);
      if (!goal) {
        bad.push(`blk:${step.key}`);
        break;
      }
      const path = Terrain.findPath(s.terrain, cur.x, cur.z, goal.x, goal.z);
      const end = path[path.length - 1];
      if (Math.hypot(end.x - goal.x, end.z - goal.z) >= 2.8) bad.push(step.key);
      for (const pt of path) {
        if (!MapBp.isOpenAt(pt.x, pt.z, s.flags, bp)) {
          bad.push(`soft:${step.key}`);
          break;
        }
        if (MapBp.inCliffFallCell?.(s.terrain, pt.x, pt.z) || s.terrain.cliffFallCells?.has?.(`${Math.floor(pt.x)},${Math.floor(pt.z)}`)) {
          bad.push(`fall:${step.key}`);
          break;
        }
      }
      if (!MapBp.isOpenAt(goal.x, goal.z, s.flags, bp)
        && !MapBp.isOpenAt(raw.x, raw.z, s.flags, bp)) {
        bad.push(`open:${step.key}`);
      }
      const fname = questFlagName(ch, step.key);
      s.flags[fname] = true;
      // 不提前写下一任务旗标，否则 questFor 会跳步导致链审计假失败
      rebuildTerrain(s, ch);
      cur = { x: goal.x, z: goal.z };
    }
    return { ok: bad.length === 0, bad };
  };
  const c1 = auditChapterChain(1);
  const c2 = auditChapterChain(2, { ch1Done: true });
  const c3 = auditChapterChain(3, { ch1Done: true, ch2Done: true });
  const c4 = auditChapterChain(4, { ch1Done: true, ch2Done: true, ch3Done: true });

  // W0 流式 + W1 地图×2：开章预算、远营注水、expandS/主路长度
  const streamAudit = [];
  const pathLens = [];
  const mainPathLen = (bp) => {
    const pts = [];
    const sp = bp?.regions?.[0]?.spawnHint;
    if (sp) pts.push(sp);
    for (const st of bp?.stages || []) {
      for (const g of st.goals || []) {
        if (g?.x != null) pts.push(g);
      }
    }
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    return len;
  };
  for (const ch of [1, 2, 3, 4]) {
    const s = setup({ tick: 0 }, ['player-1']);
    if (ch >= 2) s.flags.ch1Done = true;
    if (ch >= 3) s.flags.ch2Done = true;
    if (ch >= 4) s.flags.ch3Done = true;
    startChapter(s, ch);
    s.dialogue = null;
    s.cutscene = null;
    const bud = Stream.budgetFor(s);
    const live0 = Stream.countLiveEnemies(s);
    const anchors = s.camps?.length || 0;
    const hydrated0 = (s.camps || []).filter((c) => c.hydrated).length;
    const far = (s.camps || []).find((c) => !c.hydrated);
    let farOk = true;
    if (far) {
      // 未注水营不得占有活口
      farOk = !(s.enemies || []).some((e) => e.campId === far.id && e.alive);
    }
    // 传送到最远锚点，强制流式注水
    let hydrateOk = true;
    if (far && s.heroes?.lin) {
      s.heroes.lin.x = far.x;
      s.heroes.lin.z = far.z;
      tickStreaming(s, { force: true, skipQuestSync: true });
      hydrateOk = !!far.hydrated && Stream.countLiveEnemies(s) <= bud.enemyHard;
    }
    const softOk = live0 <= bud.enemySoft;
    const hardOk = live0 <= bud.enemyHard;
    const spawn = s.mapBlueprint?.regions?.[0]?.spawnHint || { x: s.heroes.lin.x, z: s.heroes.lin.z };
    const maxCampD = (s.camps || []).reduce(
      (m, c) => Math.max(m, Math.hypot(c.x - spawn.x, c.z - spawn.z)),
      0,
    );
    // 仅当存在超出激活环尺度的远营时，才要求「部分未注水」
    const expectPartial = anchors > 1 && maxCampD > Stream.CELL * (Stream.ACTIVE_R + 0.35);
    const partial = !expectPartial || hydrated0 < anchors;
    const pl = mainPathLen(s.mapBlueprint);
    pathLens.push(pl);
    // W1：相对旧 1.75 尺度约 ×2 → 折线应明显加长；尺寸随 expandS=3.5
    const expandOk = s.mapBlueprint?._scaledS === MapBp.MAP_EXPAND_S
      && s.terrain.W >= 160 && s.terrain.H >= 120 && pl >= 150;
    if (!(softOk && hardOk && farOk && hydrateOk && partial && !!s.stream && expandOk)) {
      streamAudit.push(`ch${ch}:live${live0}/${bud.enemySoft},hyd${hydrated0}/${anchors},far=${farOk},hy=${hydrateOk},part=${partial},S=${s.mapBlueprint?._scaledS},path=${pl.toFixed?.(0) ?? pl}`);
    }
  }
  const streamOk = streamAudit.length === 0;

  // W2：第1章种族枢纽注入 + 雇佣/商店/祝福/被动
  let raceHubOk = true;
  const raceBits = [];
  {
    const sRh = setup({ tick: 0 }, ['player-1']);
    startChapter(sRh, 1);
    sRh.dialogue = null;
    sRh.cutscene = null;
    sRh.panel = null;
    const hubs = (sRh.interactives || []).filter((i) => i.type === 'race_hub');
    const needIds = ['hub_hu_barracks', 'hub_hu_farm', 'hub_hu_sanctum', 'hub_hu_forge', 'hub_or_lodge'];
    const missing = needIds.filter((id) => !hubs.some((h) => h.id === id));
    if (missing.length) {
      raceHubOk = false;
      raceBits.push(`miss=${missing.join(',')}`);
    }
    const barracks = hubs.find((h) => h.id === 'hub_hu_barracks');
    if (barracks && sRh.heroes?.lin) {
      sRh.heroes.lin.x = barracks.x;
      sRh.heroes.lin.z = barracks.z;
      sRh.gold = 200;
      doInteract(sRh, barracks.id);
      if (sRh.panel !== 'race_hub') {
        raceHubOk = false;
        raceBits.push(`panel=${sRh.panel}`);
      } else {
        applyAction(sRh, 'player-1', { type: 'race_hire', hireId: 'hu_militia' }, { tick: 1 });
        if (!sRh.heroes?.merc?.joined || sRh.heroes.merc.hireId !== 'hu_militia') {
          raceHubOk = false;
          raceBits.push('hire');
        }
        applyAction(sRh, 'player-1', { type: 'close_panel' }, { tick: 2 });
        const farm = hubs.find((h) => h.id === 'hub_hu_farm');
        if (farm) {
          sRh.heroes.lin.x = farm.x;
          sRh.heroes.lin.z = farm.z;
          doInteract(sRh, farm.id);
          const g0 = sRh.gold | 0;
          const hp0 = sRh.heroes.lin.hp;
          sRh.heroes.lin.hp = Math.max(1, hp0 - 40);
          applyAction(sRh, 'player-1', { type: 'race_shop_buy', itemId: 'race_rations' }, { tick: 3 });
          if ((sRh.gold | 0) >= g0 || sRh.heroes.lin.hp <= hp0 - 40) {
            raceHubOk = false;
            raceBits.push('shop');
          }
          applyAction(sRh, 'player-1', { type: 'close_panel' }, { tick: 4 });
        }
        const sanctum = hubs.find((h) => h.id === 'hub_hu_sanctum');
        if (sanctum) {
          sRh.heroes.lin.x = sanctum.x;
          sRh.heroes.lin.z = sanctum.z;
          doInteract(sRh, sanctum.id);
          applyAction(sRh, 'player-1', { type: 'race_bless' }, { tick: 5 });
          if (!sRh.heroes.lin.raceBless) {
            raceHubOk = false;
            raceBits.push('bless');
          }
          applyAction(sRh, 'player-1', { type: 'close_panel' }, { tick: 6 });
        }
        const forge = hubs.find((h) => h.id === 'hub_hu_forge');
        if (forge) {
          sRh.heroes.lin.x = forge.x;
          sRh.heroes.lin.z = forge.z;
          sRh.gold = Math.max(sRh.gold | 0, 80);
          doInteract(sRh, forge.id);
          applyAction(sRh, 'player-1', { type: 'race_passive' }, { tick: 7 });
          const hasPas = (sRh._metaProfile?.passives || []).some((p) => p.id === 'forge_focus');
          if (!hasPas || !sRh.heroes.lin._passiveMods?.atk) {
            raceHubOk = false;
            raceBits.push('passive');
          }
          applyAction(sRh, 'player-1', { type: 'close_panel' }, { tick: 8 });
        }
        // W3：哨塔侦察 + 契约板引导气泡 + 侧袋加密
        if ((sRh.camps?.length || 0) < 10) {
          raceHubOk = false;
          raceBits.push(`camps=${sRh.camps?.length || 0}`);
        }
        const tower = hubs.find((h) => h.id === 'hub_hu_tower');
        if (tower) {
          sRh.heroes.lin.x = tower.x;
          sRh.heroes.lin.z = tower.z;
          doInteract(sRh, tower.id);
          applyAction(sRh, 'player-1', { type: 'race_scout' }, { tick: 9 });
          if (!sRh.scoutMark?.campId) {
            raceHubOk = false;
            raceBits.push('scout');
          }
          applyAction(sRh, 'player-1', { type: 'close_panel' }, { tick: 10 });
        } else {
          raceHubOk = false;
          raceBits.push('no_tower');
        }
        const board = (sRh.interactives || []).find((i) => i.type === 'contract_board');
        if (board && sRh.heroes?.lin) {
          sRh.flags._contractHintDone = false;
          sRh.heroes.lin.x = board.x;
          sRh.heroes.lin.z = board.z;
          tickGuideHints(sRh);
          if (!sRh.flags._contractHintDone || !(sRh.bubbles || []).some((b) => b.who === 'contract_board')) {
            raceHubOk = false;
            raceBits.push('hint');
          }
        }
        // W4：门前失踪支线接取→拾取→交令 + 日志 side 区
        const hall = hubs.find((h) => h.id === 'hub_hu_hall');
        if (hall) {
          sRh.heroes.lin.x = hall.x;
          sRh.heroes.lin.z = hall.z;
          doInteract(sRh, hall.id);
          applyAction(sRh, 'player-1', { type: 'race_quest', questId: 'sq_ch1_lost_box' }, { tick: 11 });
          const ent = SideQuest.entryOf(sRh, 'sq_ch1_lost_box');
          if (ent?.status !== 'active') {
            raceHubOk = false;
            raceBits.push(`sq_acc=${ent?.status}`);
          } else {
            applyAction(sRh, 'player-1', { type: 'close_panel' }, { tick: 12 });
            const cache = (sRh.interactives || []).find((i) => i.id === 'side_cache_box');
            if (!cache) {
              raceHubOk = false;
              raceBits.push('sq_cache');
            } else {
              sRh.heroes.lin.x = cache.x;
              sRh.heroes.lin.z = cache.z;
              doInteract(sRh, cache.id);
              if (SideQuest.entryOf(sRh, 'sq_ch1_lost_box')?.status !== 'ready') {
                raceHubOk = false;
                raceBits.push('sq_ready');
              } else {
                sRh.heroes.lin.x = hall.x;
                sRh.heroes.lin.z = hall.z;
                doInteract(sRh, hall.id);
                const gBefore = sRh.gold | 0;
                applyAction(sRh, 'player-1', { type: 'race_quest', questId: 'sq_ch1_lost_box' }, { tick: 13 });
                const done = SideQuest.entryOf(sRh, 'sq_ch1_lost_box')?.status === 'done';
                const logSide = (buildQuestLog(sRh) || []).some((r) => r.section === 'side' && r.id === 'sq_ch1_lost_box');
                const blocked = SideQuest.blockedPockets(sRh);
                // 完成后口袋不再封锁
                if (!done || (sRh.gold | 0) <= gBefore || !logSide || blocked.has('pk_village_field')) {
                  raceHubOk = false;
                  raceBits.push(`sq_done=${done},sideLog=${logSide},gold=${(sRh.gold | 0) - gBefore}`);
                }
              }
            }
          }
        } else {
          raceHubOk = false;
          raceBits.push('no_hall');
        }
      }
    } else if (!missing.length) {
      raceHubOk = false;
      raceBits.push('no_barracks');
    }
  }

  // W5：ch2–4 枢纽注入 + 挑战口袋避让 + 各章 1 条支线接取
  const w5Need = {
    2: ['hub_ch2_hu_hall', 'hub_ch2_ne_hall', 'hub_ch2_ne_moonwell', 'hub_ch2_nu_lab'],
    3: ['hub_ch3_or_hall', 'hub_ch3_ud_crypt', 'hub_ch3_ud_temple', 'hub_ch3_or_barracks'],
    4: ['hub_ch4_hu_sanctum', 'hub_ch4_ne_moonwell', 'hub_ch4_ud_crypt', 'hub_ch4_nu_gate'],
  };
  const w5Side = {
    2: { questId: 'sq_ch2_fog_lamp', hubId: 'hub_ch2_ne_hall', cacheId: 'side_cache_fog_lamp' },
    3: { questId: 'sq_ch3_rust_cog', hubId: 'hub_ch3_or_hall', cacheId: 'side_cache_rust_cog' },
    4: { questId: 'sq_ch4_roster', hubId: 'hub_ch4_hu_sanctum', cacheId: 'side_cache_roster' },
  };
  for (const ch of [2, 3, 4]) {
    const sW = setup({ tick: 0 }, ['player-1']);
    startChapter(sW, ch);
    sW.dialogue = null;
    sW.cutscene = null;
    sW.panel = null;
    const hubs = (sW.interactives || []).filter((i) => i.type === 'race_hub');
    const need = w5Need[ch];
    const miss = need.filter((id) => !hubs.some((h) => h.id === id));
    if (miss.length) {
      raceHubOk = false;
      raceBits.push(`ch${ch}_miss=${miss.join(',')}`);
      continue;
    }
    const S = sW.mapBlueprint?._scaledS || MapBp.MAP_EXPAND_S;
    const conflict = hubs.some((h) => RaceHub.hubConflictsChallenge(h.x / S, h.z / S, ch));
    if (conflict) {
      raceHubOk = false;
      raceBits.push(`ch${ch}_chal`);
      continue;
    }
    const side = w5Side[ch];
    const hub = hubs.find((h) => h.id === side.hubId);
    if (!hub) {
      raceHubOk = false;
      raceBits.push(`ch${ch}_no_side_hub`);
      continue;
    }
    sW.heroes.lin.x = hub.x;
    sW.heroes.lin.z = hub.z;
    doInteract(sW, hub.id);
    applyAction(sW, 'player-1', { type: 'race_quest', questId: side.questId }, { tick: 20 + ch });
    const ent = SideQuest.entryOf(sW, side.questId);
    if (ent?.status !== 'active') {
      raceHubOk = false;
      raceBits.push(`ch${ch}_sq=${ent?.status}`);
      continue;
    }
    const cache = (sW.interactives || []).find((i) => i.id === side.cacheId);
    if (!cache) {
      raceHubOk = false;
      raceBits.push(`ch${ch}_cache`);
      continue;
    }
    applyAction(sW, 'player-1', { type: 'close_panel' }, { tick: 21 + ch });
    sW.heroes.lin.x = cache.x;
    sW.heroes.lin.z = cache.z;
    doInteract(sW, cache.id);
    if (SideQuest.entryOf(sW, side.questId)?.status !== 'ready') {
      raceHubOk = false;
      raceBits.push(`ch${ch}_ready`);
      continue;
    }
    sW.heroes.lin.x = hub.x;
    sW.heroes.lin.z = hub.z;
    doInteract(sW, hub.id);
    const g0 = sW.gold | 0;
    applyAction(sW, 'player-1', { type: 'race_quest', questId: side.questId }, { tick: 22 + ch });
    const done = SideQuest.entryOf(sW, side.questId)?.status === 'done';
    if (!done || (sW.gold | 0) <= g0) {
      raceHubOk = false;
      raceBits.push(`ch${ch}_done`);
      continue;
    }
    if (ch === 2) {
      const suppress = SideQuest.suppressedContractTemplates(sW);
      // 完成后应解除压制；接取期间应压制 fog_lantern — 再测一次进行中态
      const sFog = setup({ tick: 0 }, ['player-1']);
      startChapter(sFog, 2);
      sFog.dialogue = null;
      sFog.cutscene = null;
      const neHall = (sFog.interactives || []).find((i) => i.id === 'hub_ch2_ne_hall');
      if (neHall) {
        sFog.heroes.lin.x = neHall.x;
        sFog.heroes.lin.z = neHall.z;
        doInteract(sFog, neHall.id);
        applyAction(sFog, 'player-1', { type: 'race_quest', questId: 'sq_ch2_fog_lamp' }, { tick: 30 });
        const sup = SideQuest.suppressedContractTemplates(sFog);
        if (!sup.has('fog_lantern')) {
          raceHubOk = false;
          raceBits.push('ch2_suppress');
        }
      }
      if (suppress.has('fog_lantern')) {
        // done 后不应再压制
        raceHubOk = false;
        raceBits.push('ch2_suppress_stuck');
      }
    }
  }

  // 区域中文名：蓝图 title + 契约文案不得露出 R0_village 一类 id
  let regionNameOk = true;
  const regionBits = [];
  {
    const idLeak = /R\d+[a-z]?_[A-Za-z]/;
    for (const ch of [1, 2, 3, 4]) {
      const sRn = setup({ tick: 0 }, ['player-1']);
      if (ch >= 2) sRn.flags.ch1Done = true;
      if (ch >= 3) sRn.flags.ch2Done = true;
      if (ch >= 4) sRn.flags.ch3Done = true;
      startChapter(sRn, ch);
      sRn.dialogue = null;
      sRn.cutscene = null;
      for (const r of sRn.mapBlueprint?.regions || []) {
        if (!r.title || idLeak.test(r.title)) {
          regionNameOk = false;
          regionBits.push(`ch${ch}:${r.id}`);
        }
      }
      if (ch === 1) {
        for (let i = 0; i < 4; i++) {
          const o = Contract.generateOffer(sRn, MapBp, () => rand(sRn), []);
          if (!o) continue;
          const blurb = Contract.offerBlurb(o, sRn.mapBlueprint);
          if (!o.regionName || idLeak.test(o.regionName) || idLeak.test(blurb)) {
            regionNameOk = false;
            regionBits.push(`offer=${o.regionId}|${blurb}`);
            break;
          }
        }
      }
    }
  }

  // pace-balance：开局面板 / 回访加密 / 恢复泉水（并入本条，避免自测条数超 50）
  let sFresh = setup({ tick: 0 }, ['player-1']);
  startChapter(sFresh, 1);
  const openHpOk = (sFresh.heroes.lin.maxHp | 0) <= 180 && (sFresh.heroes.lin.atk | 0) <= 12;
  const firstCamps = sFresh.camps?.length | 0;
  const springN = (sFresh.springs || []).length;
  const springIt = (sFresh.interactives || []).find((i) => i.type === 'heal_spring');
  let springOk = springN >= 3 && !!springIt;
  if (springIt && sFresh.heroes?.lin) {
    sFresh.heroes.lin.x = springIt.x;
    sFresh.heroes.lin.z = springIt.z;
    sFresh.heroes.lin.hp = Math.max(1, Math.floor(sFresh.heroes.lin.maxHp * 0.4));
    sFresh.heroes.lin.mana = Math.max(0, Math.floor((sFresh.heroes.lin.maxMana || 0) * 0.4));
    const hp0 = sFresh.heroes.lin.hp;
    const ok1 = useSpring(sFresh, springIt.id);
    const healed = ok1 && sFresh.heroes.lin.hp > hp0;
    const denyCd = !useSpring(sFresh, springIt.id);
    springOk = springOk && healed && denyCd && springReadyIn(sFresh, springIt.id) > 0;
  }
  let sFarm = setup({ tick: 0 }, ['player-1']);
  startChapter(sFarm, 1, {
    cleared: true,
    preserveProfile: true,
    meta: { v: 4, campaign: { ch1Done: true, boss1: true }, profile: { gold: 0, wood: 0, bag: {}, heroes: {} } },
  });
  const farmCamps = sFarm.camps?.length | 0;
  const farmBudget = Stream.budgetFor(sFarm);
  // 离线区填充：西北/东南侧袋应落在对应扩区 poly 内
  const westPk = (sFresh.camps || []).some((c) => String(c.pocketId || c.id || '').includes('west'));
  const sePk = (sFresh.camps || []).some((c) => String(c.pocketId || c.id || '').includes('se_')
    || String(c.pocketId || c.id || '').includes('pk_se'));
  const cornerFillOk = firstCamps >= 24 && westPk && sePk;
  const farmOk = !!sFarm.instanceCleared
    && farmCamps >= Math.max(firstCamps + 4, Math.round(firstCamps * 1.35))
    && farmCamps <= Math.max(96, Math.round(firstCamps * 3.2))
    && farmBudget.enemySoft >= Math.round(24 * 1.35)
    && (sFarm.springs || []).length >= 5;
  const paceOk = openHpOk && springOk && farmOk && cornerFillOk && mainlineKillXp(1) === 10 && campKillXp(1, false) === 17;

  tests.push({
    name: 'formal_quest_chain_reach',
    pass: c1.ok && c2.ok && c3.ok && c4.ok && streamOk && raceHubOk && regionNameOk && paceOk,
    detail: `c1=${c1.ok}:${c1.bad.join('|') || '-'},c2=${c2.ok}:${c2.bad.join('|') || '-'},c3=${c3.ok}:${c3.bad.join('|') || '-'},c4=${c4.ok}:${c4.bad.join('|') || '-'},stream=${streamOk ? 'ok' : streamAudit.join(';')},paths=${pathLens.map((n) => n.toFixed?.(0) ?? n).join('/')},race=${raceHubOk ? 'ok' : raceBits.join('|')},zh=${regionNameOk ? 'ok' : regionBits.join('|')},pace=${paceOk}:sp${springN},camp${firstCamps}→${farmCamps},corner=${cornerFillOk}`,
  });

  // 激励视频奖励：未结算不给、结算后只发一次、金币与血印各自入账
  let sAd = setup({ tick: 0 }, ['player-1']);
  const adBefore = sAd.gold | 0;
  const adEarly = grantAdReward(sAd, 'gold');
  sAd.result = 'win';
  sAd.kills = 7;
  const adOk = grantAdReward(sAd, 'gold');
  const adAgain = grantAdReward(sAd, 'gold');
  const sAd2 = setup({ tick: 0 }, ['player-1']);
  sAd2.result = 'win';
  const sealAdOk = grantAdReward(sAd2, 'bloodSeal');
  tests.push({
    name: 'ad_reward_once',
    pass: adEarly.ok === false && adOk.ok === true && adAgain.ok === false
      && (sAd.gold | 0) === adBefore + 48 && sealAdOk.ok === true
      && (sAd2._metaProfile.bloodSeal | 0) === sealAdOk.amount,
    detail: `early=${adEarly.reason},gold=${adOk.amount},seal=${sealAdOk.amount}`,
  });

  // 血印重抽：够钱才重抽、钱要扣、第二次钱不够要拒绝，且词条文本必须真的变了
  let sRr = setup({ tick: 0 }, ['player-1']);
  sRr._metaProfile = { bloodSeal: 4 };
  registerItemDef({
    id: 'test_affix_blade',
    name: '测试·词条剑',
    slot: 'weapon',
    category: 'equip',
    statMods: { atk: 10 },
    rarity: 'rare',
    baseId: 'sword',
    ilvl: 10,
    affixes: [{ affixId: 'atk_flat', tier: 1, roll: 3, text: '攻击 +3', stat: 'atk' }],
  });
  const rr1 = rerollAffix(sRr, 'test_affix_blade', 0);
  const rr2 = rerollAffix(sRr, 'test_affix_blade', 0);
  const rr3 = rerollAffix(sRr, 'no_such_item', 0);
  tests.push({
    name: 'bloodseal_reroll',
    pass: rr1.ok === true && (sRr._metaProfile.bloodSeal | 0) === 1 && !!rr1.after
      && rr2.ok === false && rr2.reason === 'no-seal' && rr3.reason === 'no-affix',
    detail: `1st=${rr1.after || rr1.reason},left=${sRr._metaProfile.bloodSeal},2nd=${rr2.reason}`,
  });

  return tests;
}
