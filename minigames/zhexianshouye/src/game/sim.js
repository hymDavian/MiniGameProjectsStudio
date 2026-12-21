import {
  AGGRO,
  BACK,
  BITE_RANGE,
  DESIGN_W,
  DAWN_FOOD,
  DAWN_GOLD,
  DAWN_WOOD,
  FOOD_COST,
  FOOD_PER_KILLS,
  FRONT,
  GATE,
  chapterOf,
  ENEMIES,
  HEROES,
  HERO_ELEMENT,
  MONSTER_DEFENSE,
  MAX_LEVEL,
  MEDIC_SPEED,
  DEFENSE_Y,
  HERO_SPACE,
  MELEE_DEPTH,
  REPAIR_WOOD,
  SPAWN_Y,
  TECH,
  TOWN,
  WORK_SLOTS,
  WORKS,
} from './config.js';
import { markEnemy } from './account.js';
import {
  critOf,
  enemyBlueprint,
  endlessHpMul,
  gateCap,
  killGold,
  levelDamage,
  levelHp,
  nightScript,
  openingBag,
  recoverSeconds,
  repairAmount,
  shortText,
  sightOf,
  stageById,
  workCost,
  workStats,
  heroKit,
  pay,
} from './stats.js';
import { applyCard, refreshRoguePanel, rollOptions } from './rogue.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function moveToward(unit, x, y, speed, dt) {
  const dx = x - unit.x;
  const dy = y - unit.y;
  const gap = Math.hypot(dx, dy);
  if (gap < 1) {
    unit.x = x;
    unit.y = y;
    return;
  }
  const sp = speed * (unit.spdMul || 1);
  const step = Math.min(gap, sp * dt);
  unit.x = clamp(unit.x + (dx / gap) * step, 24, DESIGN_W - 24);
  unit.y = clamp(unit.y + (dy / gap) * step, 96, GATE.y + 6);
}

function separateHeroes(state) {
  const live = state.heroes.filter((hero) => hero.status === 'ready' || hero.status === 'down');
  for (let pass = 0; pass < 10; pass += 1) {
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) {
        const a = live[i];
        const b = live[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let gap = Math.hypot(dx, dy);
        if (gap >= HERO_SPACE + 0.8) continue;
        if (gap < 0.001) {
          const angle = ((i + 1) * 2.399 + j) % (Math.PI * 2);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          gap = 1;
        }
        const nx = dx / gap;
        const ny = dy / gap;
        const aMoves = a.status === 'ready';
        const bMoves = b.status === 'ready';
        if (!aMoves && !bMoves) continue;
        const push = (HERO_SPACE + 0.8 - gap) / (aMoves && bMoves ? 2 : 1);
        if (aMoves) {
          a.x = clamp(a.x - nx * push, 24, DESIGN_W - 24);
          a.y = clamp(a.y - ny * push, 96, GATE.y + 6);
        }
        if (bMoves) {
          b.x = clamp(b.x + nx * push, 24, DESIGN_W - 24);
          b.y = clamp(b.y + ny * push, 96, GATE.y + 6);
        }
      }
    }
  }
}

function centered(count) {
  if (count <= 1) return [1];
  if (count === 2) return [0, 2];
  return [0, 1, 2];
}

function assignPosts(ids) {
  const slots = Array(6).fill(null);
  const melee = ids.filter((id) => HEROES[id].tag === 'melee');
  const rest = ids.filter((id) => HEROES[id].tag !== 'melee');
  melee.slice(0, 3).forEach((id, index) => {
    slots[centered(Math.min(3, melee.length))[index]] = id;
  });
  const backIds = rest.concat(melee.slice(3));
  const backAt = centered(Math.min(3, backIds.length)).map((index) => index + 3);
  const freeFront = [0, 1, 2].filter((index) => !slots[index]);
  backIds.forEach((id, index) => {
    if (index < backAt.length) slots[backAt[index]] = id;
    else slots[freeFront[index - backAt.length]] = id;
  });
  return slots;
}

function postPoint(slot) {
  return slot < 3 ? FRONT[slot] : BACK[slot - 3];
}

/** 天亮上沿的点将位，横轴和夜里的阵地一致。单人站在正中。 */
export function lineupMarks(ids) {
  const slots = assignPosts(ids);
  return slots.map((id, slot) => {
    const post = postPoint(slot);
    return {
      id: id || '',
      slot,
      index: id ? ids.indexOf(id) : -1,
      x: post.x,
      y: slot < 3 ? TOWN.heroY + 36 : TOWN.heroY,
    };
  });
}

function float(state, x, y, text, color = '#fff6d8') {
  state.floats.push({ x, y, text, color, life: 1, vy: -24 });
  if (state.floats.length > 40) state.floats.splice(0, state.floats.length - 40);
}

function tip(state, id, x, y, text) {
  if (state.seen.includes(id)) return;
  state.seen.push(id);
  float(state, x, y, text, '#d6ecff');
}

function cue(state, name) {
  if (!state.cues) state.cues = [];
  state.cues.push(name);
}

function makeHero(state, id) {
  const spec = HEROES[id];
  const kit = state.kits[id];
  const level = state.levels[id] || 1;
  const maxHp = levelHp(kit, level);
  return {
    id,
    hp: maxHp,
    maxHp,
    damage: levelDamage(kit, level),
    range: kit.range,
    star: kit.star,
    cd: 0.25,
    healCd: id === 'priest' || id === 'chemist' ? 0.8 : 0,
    stun: 0,
    x: GATE.x,
    y: GATE.y,
    postX: GATE.x,
    postY: GATE.y,
    slot: 0,
    status: 'ready',
    recover: 0,
    guard: 0,
    guardMul: 1,
    focus: 0,
    grudge: 0,
    shots: 0,
    primed: id === 'assassin' && kit.branch === 'a',
    wasAway: false,
    crit: kit.crit || 0,
    resist: kit.resist || 0,
    intervalMul: kit.intervalMul || 1,
    branch: kit.branch || 'a',
    power: kit.power || {},
  };
}

function refreshHero(state, hero) {
  const kit = state.kits[hero.id];
  const level = state.levels[hero.id] || 1;
  hero.damage = levelDamage(kit, level);
  hero.maxHp = levelHp(kit, level);
  hero.range = kit.range;
  hero.star = kit.star;
  hero.crit = kit.crit || 0;
  hero.resist = kit.resist || 0;
  hero.intervalMul = kit.intervalMul || 1;
  hero.branch = kit.branch || 'a';
  hero.power = kit.power || {};
  if (hero.rogueMod) refreshRoguePanel(state, hero);
}

export function refreshKits(state) {
  if (!state?.account) return;
  for (const id of state.account.owned) state.kits[id] = heroKit(state.account, id);
  for (const hero of state.heroes) {
    const before = hero.maxHp;
    refreshHero(state, hero);
    if (hero.status === 'ready' && before > 0) {
      hero.hp = Math.max(1, Math.round(hero.hp * hero.maxHp / before));
    }
  }
}

export function syncRoster(state) {
  const slots = assignPosts(state.deploy);
  const next = [];
  slots.forEach((id, slot) => {
    if (!id) return;
    if (!state.fought.includes(id)) state.fought.push(id);
    let hero = state.heroes.find((item) => item.id === id);
    if (!hero) hero = makeHero(state, id);
    else refreshHero(state, hero);
    const post = postPoint(slot);
    hero.postX = post.x;
    hero.postY = post.y;
    hero.slot = slot;
    next.push(hero);
  });
  state.heroes = next;
}

export function createBattle(options) {
  const account = options.account;
  const stage = stageById(options.stageId || '1-1');
  const daily = options.daily || '';
  let nightCount = stage.nightCount;
  if (daily === 'short') nightCount = Math.max(3, nightCount - 1);
  if (options.endless) nightCount = Infinity;
  const bag = openingBag(account);
  const crit = critOf(account);
  const kits = {};
  const levels = {};
  for (const id of account.owned) {
    kits[id] = heroKit(account, id);
    levels[id] = 1;
  }
  const gateMax = gateCap(account, false);
  const state = {
    account,
    seen: account.seen,
    rng: options.rng || mulberry32(options.seed ?? 1),
    stage,
    stageId: stage.id,
    hard: !!options.hard,
    endless: !!options.endless,
    daily: daily,
    nightCount,
    relief: !!options.relief,
    intervalScale: daily === 'fast' ? 0.8 : 1,
    dailyThick: daily === 'thick',
    thick: !!chapterOf(stage.chapter).thick,
    sight: sightOf(account, stage.chapter),
    recoverTime: recoverSeconds(account, stage.chapter),
    repairHp: repairAmount(account),
    killGold: killGold(account),
    crit: crit.chance,
    critMul: crit.mul,
    phase: 'dawn',
    result: '',
    nightIndex: 0,
    cleared: 0,
    nightTime: 0,
    time: 0,
    wood: bag.wood,
    food: bag.food,
    gold: bag.gold,
    gate: gateMax,
    gateMax,
    deploy: account.deployed.slice(0, 6),
    fought: account.deployed.slice(0, 6),
    levels,
    kits,
    heroes: [],
    buildings: [null, null, null],
    tech: { repair: true, barricade: true, reinforce: false, arrow: false, oil: false, chapel: false, farm: false, frost: false, spear: false, drum: false },
    smash: chapterOf(stage.chapter).smash || 1,
    repaired: false,
    enemies: [],
    queue: [],
    medic: null,
    nextId: 1,
    kills: 0,
    kingKills: 0,
    rescues: 0,
    revivesUsed: 0,
    floats: [],
    fx: [],
    projectiles: [],
    rogue: {},
    rogueOffers: null,
    roguePicked: 0,
    roguePick2: false,
    rogueAds: { reroll: 0, pick2: 0 },
    cues: [],
    settled: false,
    rewards: null,
  };
  syncRoster(state);
  return state;
}

export function feedHero(state, id) {
  if (state.phase !== 'dawn') return { ok: false };
  if (!state.kits[id]) return { ok: false };
  const level = state.levels[id] || 1;
  if (level >= MAX_LEVEL) return { ok: false, msg: '已经 5 级' };
  if (state.food < FOOD_COST) return { ok: false, msg: `还差 ${FOOD_COST - state.food} 粮` };
  state.food -= FOOD_COST;
  state.levels[id] = level + 1;
  const hero = state.heroes.find((item) => item.id === id);
  if (hero) {
    refreshHero(state, hero);
    hero.hp = hero.maxHp;
  }
  const mark = lineupMarks(state.deploy).find((item) => item.id === id);
  const x = mark ? mark.x : GATE.x;
  const y = mark ? mark.y : TOWN.heroY;
  float(state, x, y - 18, '+1');
  tip(state, 'feed', x, y - 36, '生命和攻击一起涨');
  return {
    ok: true,
    damage: levelDamage(state.kits[id], state.levels[id]),
    maxHp: levelHp(state.kits[id], state.levels[id]),
  };
}

export function repairGate(state) {
  if (state.phase !== 'dawn') return { ok: false };
  if (state.repaired) return { ok: false, msg: '今天已经修过' };
  if (state.gate >= state.gateMax - 0.01) return { ok: false };
  if (state.wood < REPAIR_WOOD) return { ok: false, msg: `还差 ${REPAIR_WOOD - state.wood} 木` };
  const before = Math.ceil(state.gate);
  state.wood -= REPAIR_WOOD;
  state.gate = Math.min(state.gateMax, state.gate + state.repairHp);
  state.repaired = true;
  cue(state, 'hammer');
  return { ok: true, msg: `${before} → ${Math.ceil(state.gate)}` };
}

function workOpen(state, kind) {
  if (kind === 'barricade') return true;
  if (kind === 'arrow') return !!state.tech.arrow;
  if (kind === 'oil') return !!state.tech.oil;
  if (kind === 'frost') return !!state.tech.frost;
  if (kind === 'spear') return !!state.tech.spear;
  if (kind === 'drum') return !!state.tech.drum;
  return false;
}

function makeWork(kind, level, cost) {
  const stats = workStats(kind, level);
  return {
    kind,
    level,
    hp: stats.hp || 0,
    maxHp: stats.hp || 0,
    damage: stats.damage || 0,
    interval: stats.interval || 1,
    range: stats.range || 0,
    radius: stats.radius || 0,
    slow: stats.slow || 0,
    haste: stats.haste || 0,
    cd: 0.4,
    broken: false,
    spentWood: cost.wood || 0,
    spentGold: cost.gold || 0,
  };
}

export function placeWork(state, slot, kind) {
  if (state.phase !== 'dawn') return { ok: false };
  if (!WORKS[kind] || state.buildings[slot]) return { ok: false };
  if (!workOpen(state, kind)) return { ok: false, msg: '还没解锁' };
  const cost = workCost(kind, 1);
  const miss = shortText(state, cost);
  if (miss) return { ok: false, msg: miss };
  pay(state, cost);
  state.buildings[slot] = makeWork(kind, 1, cost);
  tip(state, 'build', WORK_SLOTS[slot].x, TOWN.workY - 28, '它守这一侧');
  return { ok: true };
}

export function upgradeWork(state, slot) {
  if (state.phase !== 'dawn') return { ok: false };
  const work = state.buildings[slot];
  if (!work) return { ok: false };
  if (work.level >= 3) return { ok: false, msg: '已经 3 级' };
  const cost = workCost(work.kind, work.level + 1);
  const miss = shortText(state, cost);
  if (miss) return { ok: false, msg: miss };
  pay(state, cost);
  work.level += 1;
  work.spentWood += cost.wood || 0;
  work.spentGold += cost.gold || 0;
  const stats = workStats(work.kind, work.level);
  if (stats.hp) {
    work.maxHp = stats.hp;
    work.hp = stats.hp;
    work.broken = false;
  }
  work.damage = stats.damage || 0;
  work.interval = stats.interval || work.interval;
  work.range = stats.range || 0;
  work.radius = stats.radius || 0;
  work.slow = stats.slow || 0;
  work.haste = stats.haste || 0;
  return { ok: true };
}

export function replaceWork(state, slot, kind) {
  if (state.phase !== 'dawn') return { ok: false };
  const work = state.buildings[slot];
  if (!work || work.kind === kind) return { ok: false };
  if (!workOpen(state, kind)) return { ok: false, msg: '还没解锁' };
  const refundWood = Math.floor((work.spentWood || 0) / 2);
  const refundGold = Math.floor((work.spentGold || 0) / 2);
  const cost = workCost(kind, 1);
  const pocket = {
    wood: state.wood + refundWood,
    food: state.food,
    gold: state.gold + refundGold,
  };
  const miss = shortText(pocket, cost);
  if (miss) return { ok: false, msg: miss };
  state.wood += refundWood;
  state.gold += refundGold;
  pay(state, cost);
  state.buildings[slot] = makeWork(kind, 1, cost);
  return { ok: true };
}

export function buyTech(state, id) {
  if (state.phase !== 'dawn') return { ok: false };
  const node = TECH.find((item) => item.id === id);
  if (!node || node.start || state.tech[id]) return { ok: false, msg: '已经解锁' };
  if (node.need && !state.tech[node.need]) return { ok: false, msg: '还没解锁' };
  const miss = shortText(state, node.cost || {});
  if (miss) return { ok: false, msg: miss };
  if (node.cost) pay(state, node.cost);
  state.tech[id] = true;
  if (id === 'reinforce') {
    state.gateMax += 40;
    state.gate += 40;
  }
  return { ok: true };
}

export function startNight(state) {
  if (state.phase !== 'dawn' || !state.heroes.length) return false;
  state.floats = [];
  state.projectiles = [];
  state.phase = 'night';
  state.nightTime = 0;
  state.revivesUsed = 0;
  state.queue = nightScript(state.stage, state.nightIndex, {
    deployed: state.deploy.length,
    relief: state.relief,
    endless: state.endless,
    intervalScale: state.intervalScale,
    nightCount: state.nightCount,
  }).map((item) => ({
    ...item,
    x: 36 + state.rng() * (DESIGN_W - 72),
  }));
  for (const hero of state.heroes) {
    hero.status = 'ready';
    hero.x = GATE.x + (hero.slot - 2.5) * 18;
    hero.y = GATE.y - 8;
    hero.cd = 0.2;
    hero.focus = 0;
    hero.grudge = 0;
    hero.guard = 0;
  }
  separateHeroes(state);
  state.medic = null;
  refreshKits(state);
  for (const hero of state.heroes) {
    hero.primed = hero.id === 'assassin' && hero.branch === 'a';
    hero.shots = 0;
    hero.wasAway = false;
  }
  tip(state, 'night', GATE.x, GATE.y - 46, '他们从城里出来');
  cue(state, 'night');
  return true;
}

export function sortieTarget(state) {
  if (!state || state.phase !== 'night' || state.revivesUsed >= 1 || state.gate <= 0) return null;
  if (state.medic && state.medic.phase === 'return') {
    return state.heroes.find((hero) => hero.id === state.medic.targetId) || null;
  }
  return state.heroes.find((hero) => hero.status === 'recover') || null;
}

export function instantSortie(state) {
  const hero = sortieTarget(state);
  if (!hero) return false;
  hero.status = 'ready';
  hero.hp = Math.max(1, Math.round(hero.maxHp * 0.5));
  hero.x = GATE.x;
  hero.y = GATE.y - 8;
  hero.cd = 0.15;
  hero.recover = 0;
  hero.focus = 0;
  hero.grudge = 0;
  state.medic = null;
  state.revivesUsed += 1;
  separateHeroes(state);
  float(state, hero.x, hero.y - 20, '出击');
  return true;
}

function isThick(enemy) {
  const s = ENEMIES[enemy.kind];
  return !!(s && (s.boss || ['giant', 'tauren', 'abom', 'treant', 'king'].includes(enemy.kind)));
}

function damageEnemy(state, enemy, amount, direct, hero) {
  if (!enemy || enemy.hp <= 0) return 0;
  let dmg = amount;
  const chance = (state.crit || 0) + (direct && hero ? hero.crit || 0 : 0);
  if (direct && chance > 0 && state.rng() < chance) dmg *= state.critMul || 1.5;
  const el = hero ? HERO_ELEMENT[hero.id] : 'none';
  if (el && el !== 'none') {
    const defense = MONSTER_DEFENSE[enemy.kind];
    if (defense) {
      if (defense.resist && defense.resist[el]) dmg *= defense.resist[el];
      if (defense.weak && defense.weak[el]) dmg *= defense.weak[el];
    }
  }
  dmg = Math.max(1, Math.round(dmg));
  enemy.hp -= dmg;
  if (enemy.hp <= 0) onKill(state, enemy);
  return dmg;
}

function onKill(state, enemy) {
  const spec = ENEMIES[enemy.kind] || {};
  if (spec.revive && !enemy.revived) {
    enemy.revived = true;
    enemy.hp = Math.max(1, Math.round(enemy.maxHp * 0.4));
    float(state, enemy.x, enemy.y - 26, '再起', '#d6ecff');
    return;
  }
  if (enemy.rewarded) return;
  enemy.rewarded = true;
  enemy.hp = 0;
  impactFx(state, enemy.x, enemy.y, '#e1a0a0');
  for (const h of state.heroes) {
    if (h.grudge === enemy.id) h.grudge = 0;
    if (h.focus === enemy.id) h.focus = 0;
  }
  state.kills += 1;
  state.gold += state.killGold;
  float(state, enemy.x, enemy.y - 26, `+${state.killGold} 金`, '#f0c36a');
  if (state.kills % FOOD_PER_KILLS === 0) {
    state.food += 1;
    float(state, enemy.x, enemy.y - 42, '+1 粮', '#d5ecb4');
  }
  if (spec.boss || enemy.kind === 'king') state.kingKills += 1;
  for (const h of state.heroes) {
    if (h.status !== 'ready' || !h.boom) continue;
    if (dist(h, enemy) > 90) continue;
    for (const other of state.enemies) {
      if (other === enemy || other.hp <= 0 || dist(other, enemy) > 56) continue;
      damageEnemy(state, other, Math.max(1, Math.round(h.damage * h.boom)), false, h);
    }
    impactFx(state, enemy.x, enemy.y, '#f0c36a');
  }
  if (spec.boom) {
    for (const hero of state.heroes) {
      if (hero.status !== 'ready' || dist(hero, enemy) > (spec.boomRadius || 50)) continue;
      hurtHero(state, hero, spec.boom);
    }
    float(state, enemy.x, enemy.y - 40, '爆开', '#f0a060');
  }
  if (spec.split) {
    for (let i = 0; i < (spec.splitCount || 2); i += 1) {
      spawnEnemy(state, {
        kind: spec.split,
        x: clamp(enemy.x + (i === 0 ? -16 : 16), 24, DESIGN_W - 24),
      });
      const child = state.enemies[state.enemies.length - 1];
      if (child) child.y = enemy.y;
    }
    float(state, enemy.x, enemy.y - 40, '裂开', '#d5ecb4');
  }
  cue(state, 'die');
  markEnemy(state.account, enemy.kind);
}

function defenseLine(state) {
  const front = FRONT[0].y;
  return front - (front - DEFENSE_Y) * (state.sight || 1);
}

function inDefense(state, unit) {
  return !!unit && unit.y >= defenseLine(state) && unit.y <= GATE.y + 8;
}

function validTarget(state, hero, enemy) {
  if (!enemy || enemy.hp <= 0) return false;
  return inDefense(state, enemy);
}

function canStrike(state, hero, target) {
  const spec = HEROES[hero.id];
  if (spec.tag === 'melee' || hero.id === 'banner') return dist(hero, target) <= hero.range + 2;
  const rangedTarget = !!ENEMIES[target.kind]?.ranged;
  return dist(hero, target) <= hero.range && (inDefense(state, target) || rangedTarget);
}

function findEnemy(state, id) {
  return state.enemies.find((enemy) => enemy.id === id && enemy.hp > 0);
}

function pickTarget(state, hero) {
  const tag = HEROES[hero.id].tag;
  if (hero.grudge) {
    const g = findEnemy(state, hero.grudge);
    if (g && tag === 'melee') {
      hero.focus = g.id;
      return g;
    }
    hero.grudge = 0;
  }
  if (hero.focus) {
    const kept = findEnemy(state, hero.focus);
    if (kept && (tag === 'melee' || inDefense(state, kept) || ENEMIES[kept.kind]?.ranged)) return kept;
    hero.focus = 0;
  }
  let best = null;
  let bestD = Infinity;
  let front = false;
  for (const wantRanged of [true, false]) {
    for (const enemy of state.enemies) {
      const rangedTarget = !!ENEMIES[enemy.kind]?.ranged;
      if (rangedTarget !== wantRanged) continue;
      const ok = validTarget(state, hero, enemy)
        || (rangedTarget && tag !== 'melee');
      if (!ok) continue;
      const isFront = enemy.y <= hero.postY + 18;
      const gap = dist(hero, enemy);
      if ((isFront && !front) || (isFront === front && gap < bestD)) {
        best = enemy;
        bestD = gap;
        front = isFront;
      }
    }
    if (best) break;
  }
  if (best) hero.focus = best.id;
  return best;
}

function hasteFor(state, hero) {
  if (hero.id === 'banner' || !inDefense(state, hero)) return 1;
  let mul = 1;
  const slot = WORK_SLOTS.findIndex((item) => hero.x >= item.x0 && hero.x < item.x1);
  const drum = slot >= 0 ? state.buildings[slot] : null;
  if (drum && drum.kind === 'drum' && !drum.broken && drum.haste) mul *= 1 - drum.haste;
  for (const banner of state.heroes) {
    if (banner.id !== 'banner' || banner.status !== 'ready') continue;
    let next = 0.9;
    const auraMul = 1 + (banner.aura || 0);
    if (banner.branch === 'b') next = 1;
    else if (banner.branch === 'a') next *= 1 - (banner.power?.haste || 0) * auraMul;
    mul = Math.min(mul, next);
  }
  return mul;
}

function bannerCover(state, hero) {
  if (!inDefense(state, hero)) return 0;
  let cut = 0;
  for (const banner of state.heroes) {
    if (banner.id !== 'banner' || banner.branch !== 'b' || banner.status !== 'ready') continue;
    cut = Math.max(cut, (banner.power?.cover || 0) * (1 + (banner.aura || 0)));
  }
  return cut;
}

function hurtHero(state, hero, amount, source) {
  if (!hero || hero.status !== 'ready') return;
  if (hero.dodge && state.rng() < hero.dodge) {
    float(state, hero.x, hero.y - 16, '闪避', '#d6ecff');
    return;
  }
  if (source && source.hp > 0) {
    const sourceRanged = !!ENEMIES[source.kind]?.ranged;
    if (sourceRanged || !hero.focus) hero.grudge = source.id;
  }
  let dmg = amount;
  if (hero.guard > 0) dmg *= hero.guardMul || 0.8;
  const cover = bannerCover(state, hero);
  if (cover) dmg *= 1 - cover;
  if (hero.resist) dmg *= 1 - hero.resist;
  // 带分担的护卫替相邻同伴承担一部分伤害
  const guard = state.heroes.find((g) => g !== hero && g.status === 'ready' && g.share && dist(g, hero) < 52);
  if (guard) {
    const passed = Math.round(dmg * guard.share);
    if (passed > 0) {
      guard.hp -= passed;
      dmg -= passed;
      if (guard.hp <= 0) {
        guard.hp = 0;
        guard.status = 'down';
        guard.focus = 0;
        guard.grudge = 0;
      }
    }
  }
  dmg = Math.max(1, Math.round(dmg));
  hero.hp -= dmg;
  float(state, hero.x, hero.y - 16, `-${dmg}`, '#ffb4b4');
  cue(state, 'bite');
  if (hero.counter && hero.hp > 0) {
    let tgt = null;
    let best = 64;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const d = dist(hero, e);
      if (d < best) { best = d; tgt = e; }
    }
    if (tgt) damageEnemy(state, tgt, Math.max(1, Math.round(hero.damage * hero.counter)), false, hero);
  }
  if (hero.hp <= 0) {
    hero.hp = 0;
    hero.status = 'down';
    hero.focus = 0;
    hero.grudge = 0;
    float(state, hero.x, hero.y - 32, '倒下');
    tip(state, 'down', hero.x, hero.y - 48, '城卫会扶回去');
  }
}

function pierce(state, hero, enemy, dealt) {
  const extra = hero.pierce || 0;
  const want = 1 + extra;
  const along = state.enemies
    .filter((other) => other !== enemy && other.hp > 0)
    .map((other) => {
      const gap = dist(hero, other) - dist(hero, enemy);
      const side = Math.abs((other.x - enemy.x) * (enemy.y - hero.y) - (other.y - enemy.y) * (enemy.x - hero.x)) / Math.max(1, dist(hero, enemy));
      return { other, gap, side };
    })
    .filter((o) => o.gap >= 8 && o.gap <= 90 && o.side <= 28)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, want);
  for (const { other } of along) {
    const dmg = damageEnemy(state, other, Math.max(1, Math.round(dealt * (hero.power?.ratio || 0.5))), false);
    float(state, other.x, other.y - 12, other.hp <= 0 ? '击退' : `-${dmg}`);
  }
}

const PROJECTILE_SPEED = { arrow: 560, bolt: 460, orb: 340, acid: 280, heal: 380, spear: 420 };

function spawnProjectile(state, opts) {
  const target = opts.target;
  if (!target) return;
  const fromX = opts.fromX;
  const fromY = opts.fromY;
  const d = Math.hypot(target.x - fromX, target.y - fromY) || 1;
  const speed = PROJECTILE_SPEED[opts.kind] || 420;
  state.projectiles.push({
    id: state.nextId++,
    side: opts.side || 'hero',
    kind: opts.kind,
    x: fromX, y: fromY, fromX, fromY,
    tx: target.x, ty: target.y,
    target, targetId: target.id,
    speed, dur: Math.max(0.08, d / speed), t: 0,
    hero: opts.hero || null,
    amount: opts.amount || 0,
    element: opts.element || 'none',
    branch: opts.branch,
    power: opts.power,
    shots: opts.shots,
    primed: opts.primed,
    payload: opts.payload || {},
    hit: false,
  });
}

function impactFx(state, x, y, color) {
  state.fx.push({ x, y, tx: x, ty: y, life: 0.22, kind: 'impact', color });
}

function updateProjectiles(state, dt) {
  for (const p of state.projectiles) {
    const tgt = p.target;
    const alive = tgt && tgt.hp > 0 && tgt.status !== 'down';
    if (alive) { p.tx = tgt.x; p.ty = tgt.y; }
    p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    p.x = p.fromX + (p.tx - p.fromX) * k;
    p.y = p.fromY + (p.ty - p.fromY) * k;
    if (p.t >= p.dur) {
      if (alive) resolveProjectile(state, p);
      p.hit = true;
    }
  }
  compact(state.projectiles, (p) => !p.hit);
}

function resolveProjectile(state, p) {
  const tgt = p.target;
  if (p.side === 'enemy') {
    hurtHero(state, tgt, p.amount, p.hero);
    return;
  }
  if (p.kind === 'heal') {
    tgt.hp = Math.min(tgt.maxHp, tgt.hp + p.amount);
    float(state, tgt.x, tgt.y - 16, `+${p.amount}`, '#9be7b8');
    impactFx(state, tgt.x, tgt.y, '#9be7b8');
    if (p.payload.self && p.hero) {
      p.hero.hp = Math.min(p.hero.maxHp, p.hero.hp + p.payload.self);
      float(state, p.hero.x, p.hero.y - 16, `+${p.payload.self}`, '#9be7b8');
    }
    cue(state, 'heal');
    return;
  }
  if (p.side === 'work') {
    const dealt = damageEnemy(state, tgt, p.amount, true);
    float(state, tgt.x, tgt.y - 12, tgt.hp <= 0 ? '击退' : `-${dealt}`, '#f0e2b0');
    if (p.payload.frost && tgt.hp > 0) {
      tgt.slow = p.payload.frost.slow;
      tgt.slowMul = p.payload.frost.slowMul;
    }
    impactFx(state, tgt.x, tgt.y, '#bfe7ff');
    return;
  }
  resolveHeroHit(state, p.hero, tgt, p.amount);
}

function strike(state, hero, enemy) {
  const spec = HEROES[hero.id];
  let amount = hero.damage;
  if (hero.id === 'assassin' && hero.branch === 'a' && hero.primed) {
    amount *= 1 + (hero.power?.bonus || 0);
    hero.primed = false;
  }
  hero.shots += 1;
  if (hero.id === 'archer' && hero.branch === 'a' && hero.shots % 3 === 0) {
    amount = Math.round(amount * (1 + (hero.power?.bonus || 0)));
  }
  const rangedKind = hero.id === 'archer' || hero.id === 'bird' ? 'arrow'
    : hero.id === 'crossbow' ? 'bolt'
      : hero.id === 'warlock' ? 'orb'
        : (hero.id === 'chemist' && hero.branch === 'b') ? 'orb' : null;
  if (rangedKind) {
    spawnProjectile(state, {
      side: 'hero', kind: rangedKind,
      fromX: hero.x, fromY: hero.y, target: enemy, hero,
      amount, element: HERO_ELEMENT[hero.id],
      branch: hero.branch, power: hero.power, shots: hero.shots, primed: hero.primed,
    });
    const extra = hero.multi || 0;
    if (extra > 0) {
      const others = state.enemies.filter((o) => o !== enemy && o.hp > 0)
        .sort((a, b) => dist(hero, a) - dist(hero, b)).slice(0, extra);
      for (const other of others) {
        spawnProjectile(state, {
          side: 'hero', kind: rangedKind,
          fromX: hero.x, fromY: hero.y, target: other, hero,
          amount: Math.max(1, Math.round(amount * 0.7)), element: HERO_ELEMENT[hero.id],
          branch: hero.branch, power: hero.power,
        });
      }
    }
  } else {
    resolveHeroHit(state, hero, enemy, amount);
  }
  let cd = spec.interval * hasteFor(state, hero) * (hero.intervalMul || 1);
  hero.cd = cd;
}

function resolveHeroHit(state, hero, enemy, amount) {
  if (hero.thick && isThick(enemy)) amount = Math.round(amount * (1 + hero.thick));
  const splashMul = 1 + (hero.splashPct || 0);
  const dealt = damageEnemy(state, enemy, amount, true, hero);
  const killed = enemy.hp <= 0;
  float(state, enemy.x, enemy.y - 12, killed ? '击退' : `-${dealt}`);
  const el = HERO_ELEMENT[hero.id];
  const hitColor = el === 'arcane' ? '#f0a8c4' : el === 'arrow' ? '#cfe8ff' : '#f0d7a4';
  impactFx(state, enemy.x, enemy.y, hitColor);
  const isRanged = ['archer', 'bird', 'crossbow', 'warlock'].includes(hero.id) || (hero.id === 'chemist' && hero.branch === 'b');
  if (!isRanged) {
    state.fx.push({ x: hero.x, y: hero.y, tx: enemy.x, ty: enemy.y, life: 0.16, kind: 'slash' });
  }
  cue(state, hero.id === 'archer' || hero.id === 'crossbow' || hero.id === 'bird' ? 'arrow' : hero.id === 'warlock' ? 'oil' : 'hit');
  if (hero.id === 'knight' && hero.branch === 'a') {
    hero.guard = hero.power?.guard || 1.6;
    hero.guardMul = 1 - (hero.power?.reduce || 0.16);
  }
  if ((hero.id === 'knight' || hero.id === 'lion') && hero.branch === 'b') {
    const other = state.enemies.find((item) => item !== enemy && item.hp > 0 && dist(item, enemy) <= (hero.power?.radius || 40) * splashMul);
    if (other) damageEnemy(state, other, Math.max(1, Math.round(dealt * (hero.power?.ratio || 0.45))), false);
  }
  if (hero.id === 'lion' && hero.branch === 'a') {
    const thick = ENEMIES[enemy.kind];
    if (thick && (thick.boss || enemy.kind === 'giant' || enemy.kind === 'tauren' || enemy.kind === 'abom' || enemy.kind === 'treant')) {
      const extra = Math.max(1, Math.round(dealt * (hero.power?.bonus || 0.25)));
      damageEnemy(state, enemy, extra, false);
    }
  }
  if ((hero.id === 'archer' || hero.id === 'bird') && hero.branch === 'b') pierce(state, hero, enemy, dealt);
  if ((hero.id === 'spear' && hero.branch === 'b' || hero.id === 'hound' && hero.branch === 'b') && enemy.hp > 0) {
    enemy.stun = Math.max(enemy.stun || 0, (hero.power?.stun || 0.25) + (hero.stunAdd || 0));
  }
  if (hero.id === 'chemist' && hero.branch === 'b') {
    const splash = hero.power?.splash || 6;
    const radius = (hero.power?.radius || 48) * splashMul;
    for (const other of state.enemies) {
      if (other === enemy || other.hp <= 0 || dist(other, enemy) > radius) continue;
      damageEnemy(state, other, splash, false);
    }
  }
  if (hero.id === 'crossbow' && hero.branch === 'b') {
    const radius = (hero.power?.radius || 32) * splashMul;
    const splash = Math.max(1, Math.round(dealt * (hero.power?.ratio || 0.35)));
    for (const other of state.enemies) {
      if (other !== enemy && other.hp > 0 && dist(other, enemy) <= radius) damageEnemy(state, other, splash, false);
    }
  }
  if (hero.id === 'warlock') {
    const splash = hero.branch === 'a' ? (hero.power?.splash || 8) : 7;
    const radius = (hero.branch === 'b' ? (hero.power?.radius || 84) : 80) * splashMul;
    for (const other of state.enemies) {
      if (other === enemy || other.hp <= 0 || dist(other, enemy) > radius) continue;
      const dmg = damageEnemy(state, other, splash, false);
      float(state, other.x, other.y - 10, other.hp <= 0 ? '击退' : `-${dmg}`, '#f0a8c4');
    }
  }
  if (hero.id === 'assassin' && hero.branch === 'b' && killed) hero.cd *= hero.power?.cd || 0.7;
}

function woundedAlly(state, hero) {
  let best = null;
  let ratio = 1;
  for (const ally of state.heroes) {
    if (ally === hero || ally.status !== 'ready' || ally.hp >= ally.maxHp) continue;
    if (!inDefense(state, ally)) continue;
    const next = ally.hp / ally.maxHp;
    if (next < ratio) {
      ratio = next;
      best = ally;
    }
  }
  return best;
}

function healPriest(state, hero) {
  hero.healCd = hero.id === 'chemist' ? 1.35 : 1.2;
  let best = null;
  let ratio = 1;
  for (const ally of state.heroes) {
    if (ally === hero || ally.status !== 'ready' || ally.hp >= ally.maxHp) continue;
    if (!inDefense(state, ally)) continue;
    if (dist(hero, ally) > hero.range) continue;
    const next = ally.hp / ally.maxHp;
    if (next < ratio) {
      ratio = next;
      best = ally;
    }
  }
  if (!best) return;
  const healMul = 1 + (hero.healPct || 0);
  const amount = Math.round((hero.branch === 'a' ? Math.round(hero.power?.heal || 16) : 14) * healMul);
  const self = hero.branch === 'b' ? Math.round(hero.power?.self || 4) : 0;
  spawnProjectile(state, {
    side: 'hero', kind: 'heal',
    fromX: hero.x, fromY: hero.y, target: best, hero,
    amount, element: 'none', payload: { self },
  });
}

function actHero(state, hero, dt) {
  if (hero.status !== 'ready') return;
  if (hero.stun > 0) {
    hero.stun -= dt;
    return;
  }
  if (hero.guard > 0) hero.guard -= dt;
  hero.cd = Math.max(0, hero.cd - dt);
  if (hero.id === 'priest' || hero.id === 'chemist') hero.healCd = Math.max(0, hero.healCd - dt);
  const spec = HEROES[hero.id];
  const tag = spec.tag;
  const target = pickTarget(state, hero);
  const healer = hero.id === 'priest' || (hero.id === 'chemist' && hero.branch === 'a');
  const frontLine = FRONT[0].y + 20;
  if (tag === 'melee') {
    if (!target) {
      moveToward(hero, hero.postX, hero.postY, spec.speed, dt);
    } else if (dist(hero, target) > hero.range + 2) {
      const chaseFreely = !!ENEMIES[target.kind]?.ranged || !inDefense(state, target);
      const depth = MELEE_DEPTH * state.sight + (chaseFreely ? 40 : 0);
      const yLimit = hero.postY - depth;
      moveToward(hero, target.x, Math.max(target.y, yLimit), spec.speed, dt);
    }
  } else if (hero.id === 'banner') {
    moveToward(hero, hero.postX, hero.postY, spec.speed * 0.85, dt);
  } else if (healer) {
    const hurt = woundedAlly(state, hero);
    if (hurt && dist(hero, hurt) > hero.range - 10) {
      moveToward(hero, hurt.x, hurt.y, spec.speed, dt);
    } else if (!hurt) {
      moveToward(hero, hero.postX, hero.postY, spec.speed * 0.85, dt);
    }
  } else if (!target) {
    moveToward(hero, hero.postX, hero.postY, spec.speed * 0.85, dt);
  } else if (spec.kite && dist(hero, target) < spec.kite && hero.y < hero.postY - 2) {
    moveToward(hero, hero.postX, hero.postY, spec.speed, dt);
  } else if (dist(hero, target) > hero.range) {
    moveToward(hero, target.x, Math.max(target.y, frontLine), spec.speed, dt);
  }
  const away = dist(hero, { x: hero.postX, y: hero.postY });
  if (away < 14 && hero.wasAway) {
    hero.primed = true;
    hero.wasAway = false;
  } else if (away > 28) hero.wasAway = true;
  if ((hero.id === 'priest' || (hero.id === 'chemist' && hero.branch === 'a')) && hero.healCd <= 0) healPriest(state, hero);
  if (target && target.hp > 0 && hero.cd <= 0 && canStrike(state, hero, target)) strike(state, hero, target);
}

function nearestHero(state, enemy) {
  let best = null;
  let gap = AGGRO;
  for (const hero of state.heroes) {
    if (hero.status !== 'ready') continue;
    const next = dist(enemy, hero);
    if (next < gap) {
      gap = next;
      best = hero;
    }
  }
  return best;
}

function barricadeFor(state, enemy) {
  if (ENEMIES[enemy.kind]?.fly) return null;
  for (let i = 0; i < state.buildings.length; i += 1) {
    const work = state.buildings[i];
    if (!work || work.kind !== 'barricade' || work.broken || work.hp <= 0) continue;
    const slot = WORK_SLOTS[i];
    if (enemy.x >= slot.x0 && enemy.x < slot.x1) return { work, y: slot.y };
  }
  return null;
}

function enemySpeed(enemy) {
  return enemy.speed * (enemy.slow > 0 ? (enemy.slowMul || 0.55) : 1);
}

function moveDown(enemy, dt) {
  const speed = enemySpeed(enemy);
  if (enemy.y < 548) {
    const drift = Math.sign(GATE.x - enemy.x) * Math.min(Math.abs(GATE.x - enemy.x), speed * dt * 0.12);
    enemy.x = clamp(enemy.x + drift, 24, DESIGN_W - 24);
    enemy.y += speed * dt;
  } else {
    moveToward(enemy, GATE.x, GATE.y, enemySpeed(enemy), dt);
  }
}

function actEnemy(state, enemy, dt) {
  if (enemy.hp <= 0) return;
  if (enemy.slow > 0) enemy.slow -= dt;
  if (enemy.stun > 0) {
    enemy.stun -= dt;
    return;
  }
  const spec = ENEMIES[enemy.kind] || {};
  if (spec.heal) {
    enemy.healCd = (enemy.healCd || 0) - dt;
    if (enemy.healCd <= 0) {
      enemy.healCd = spec.healEvery || 2.2;
      for (const other of state.enemies) {
        if (other === enemy || other.hp <= 0 || other.hp >= other.maxHp) continue;
        if (dist(other, enemy) > 90) continue;
        other.hp = Math.min(other.maxHp, other.hp + spec.heal);
        float(state, other.x, other.y - 16, `+${spec.heal}`, '#9be7b8');
      }
    }
  }
  const smash = (state.smash || 1) * (spec.smash || 1);
  const hero = nearestHero(state, enemy);
  if (hero) {
    if (spec.ranged) {
      const range = spec.rangedRange || 92;
      const d = dist(enemy, hero);
      if (d > range) moveToward(enemy, hero.x, hero.y, enemySpeed(enemy), dt);
      else if (d < range - 16) moveToward(enemy, hero.x, hero.y, -enemySpeed(enemy) * 0.7, dt);
      enemy.cd -= dt;
      if (d <= range && enemy.cd <= 0) {
        spawnProjectile(state, {
          side: 'enemy', kind: 'acid',
          fromX: enemy.x, fromY: enemy.y, target: hero, hero: enemy,
          amount: enemy.bite, element: 'none',
        });
        enemy.cd = enemy.interval;
      }
      return;
    }
    if (dist(enemy, hero) > BITE_RANGE) moveToward(enemy, hero.x, hero.y, enemySpeed(enemy), dt);
    enemy.cd -= dt;
    if (dist(enemy, hero) <= BITE_RANGE && enemy.cd <= 0) {
      hurtHero(state, hero, enemy.bite, enemy);
      if (spec.web) hero.stun = Math.max(hero.stun || 0, spec.web);
      enemy.cd = enemy.interval;
    }
    return;
  }
  const block = barricadeFor(state, enemy);
  if (block && enemy.y >= block.y - 36) {
    block.work.hp -= enemy.chew * smash * dt;
    if (block.work.hp <= 0) {
      block.work.hp = 0;
      block.work.broken = true;
    }
    return;
  }
  if (dist(enemy, GATE) > GATE.reach) {
    moveDown(enemy, dt);
    return;
  }
  state.gate -= enemy.chew * smash * dt;
}

function actWorks(state, dt) {
  state.buildings.forEach((work, index) => {
    if (!work || work.broken || work.kind === 'barricade') return;
    work.cd -= dt;
    if (work.cd > 0) return;
    const slot = WORK_SLOTS[index];
    if (work.kind === 'drum') {
      work.cd = work.interval;
      float(state, slot.x, slot.y - 18, '鼓', '#f0c36a');
      cue(state, 'lamp');
      return;
    }
    const foes = state.enemies.filter((enemy) => enemy.hp > 0 && enemy.x >= slot.x0 && enemy.x < slot.x1 && enemy.y < slot.y + 24);
    if (!foes.length) return;
    let target = null;
    let best = work.range || (work.kind === 'arrow' || work.kind === 'spear' || work.kind === 'frost' ? work.range : 240);
    for (const enemy of foes) {
      const gap = dist(enemy, slot);
      if (gap < best) {
        best = gap;
        target = enemy;
      }
    }
    if (!target) return;
    if (work.kind === 'arrow' || work.kind === 'spear' || work.kind === 'frost') {
      const kind = work.kind === 'spear' ? 'bolt' : 'arrow';
      const frost = work.kind === 'frost' ? { slow: 1.4, slowMul: work.slow || 0.55 } : null;
      spawnProjectile(state, {
        side: 'work', kind,
        fromX: slot.x, fromY: slot.y - 10, target, hero: null,
        amount: work.damage, element: 'arrow', payload: { frost },
      });
      cue(state, 'arrow');
    } else {
      state.fx.push({ x: target.x, y: target.y, tx: target.x, ty: target.y - 20, life: 0.18, kind: 'oil' });
      cue(state, 'oil');
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || dist(enemy, target) > work.radius) continue;
        const dealt = damageEnemy(state, enemy, work.damage, true);
        float(state, enemy.x, enemy.y - 12, enemy.hp <= 0 ? '击退' : `-${dealt}`, '#f0a060');
      }
    }
    work.cd = work.interval;
  });
}

function actMedic(state, dt) {
  const waiting = state.heroes.filter((hero) => hero.status === 'down');
  if (!state.medic) {
    if (!waiting.length) return;
    waiting.sort((a, b) => dist(a, GATE) - dist(b, GATE));
    state.medic = { x: GATE.x, y: GATE.y - 18, targetId: waiting[0].id, phase: 'go' };
    return;
  }
  const target = state.heroes.find((hero) => hero.id === state.medic.targetId);
  if (!target) {
    state.medic = null;
    return;
  }
  if (state.medic.phase === 'go') {
    if (target.status !== 'down') {
      state.medic = null;
      return;
    }
    moveToward(state.medic, target.x, target.y, MEDIC_SPEED, dt);
    if (dist(state.medic, target) < 18) {
      target.status = 'carried';
      state.rescues += 1;
      state.medic.phase = 'return';
    }
    return;
  }
  moveToward(state.medic, GATE.x, GATE.y, MEDIC_SPEED, dt);
  target.x = state.medic.x;
  target.y = state.medic.y;
  if (dist(state.medic, GATE) < 20) {
    target.status = 'recover';
    target.recover = state.recoverTime;
    target.x = GATE.x;
    target.y = GATE.y;
    state.medic = null;
  }
}

function actRecover(state, dt) {
  for (const hero of state.heroes) {
    if (hero.status !== 'recover') continue;
    hero.recover -= dt;
    if (hero.recover <= 0) {
      hero.status = 'ready';
      hero.hp = Math.max(1, Math.round(hero.maxHp * 0.5));
      hero.x = GATE.x;
      hero.y = GATE.y - 8;
      hero.cd = 0.2;
      hero.focus = 0;
      hero.grudge = 0;
    }
  }
  separateHeroes(state);
}

function spawnEnemy(state, item) {
  const stats = enemyBlueprint(item.kind, state.stage, {
    hard: state.hard,
    endless: state.endless,
    endlessMul: state.endless ? endlessHpMul(state.nightIndex) : 1,
    thick: state.thick,
    dailyThick: state.dailyThick,
    intervalScale: state.intervalScale,
  });
  state.enemies.push({
    id: state.nextId++,
    kind: item.kind,
    hp: stats.hp,
    maxHp: stats.hp,
    bite: stats.bite,
    chew: stats.chew,
    speed: stats.speed,
    interval: stats.interval,
    x: item.x,
    y: SPAWN_Y,
    cd: 0.35,
    stun: 0,
    rewarded: false,
  });
}

function finishNight(state) {
  state.cleared += 1;
  state.nightIndex += 1;
  state.enemies = [];
  state.queue = [];
  state.medic = null;
  for (const hero of state.heroes) {
    hero.hp = hero.maxHp;
    hero.status = 'ready';
    hero.guard = 0;
    hero.focus = 0;
    hero.grudge = 0;
    hero.cd = 0.2;
    hero.recover = 0;
  }
  state.repaired = false;
  state.revivesUsed = 0;
  state.floats = [];
  state.fx = [];
  state.projectiles = [];
  if (state.endless || state.nightIndex < state.nightCount) {
    const dawnWood = DAWN_WOOD + (state.account.wallDawn || 0);
    const dawnFood = DAWN_FOOD + (state.tech.farm ? 1 : 0) + (state.account.wallFood || 0);
    state.wood += dawnWood;
    state.food += dawnFood;
    state.gold += DAWN_GOLD;
    state.rogueOffers = rollOptions(state, state.rng);
    state.roguePicked = 0;
    state.roguePick2 = false;
    state.phase = 'dawn';
    float(state, GATE.x, TOWN.gateY - 16, `+${dawnWood}木 +${dawnFood}粮 +${DAWN_GOLD}金`, '#f0d7b0');
    cue(state, 'dawn');
    return;
  }
  state.result = 'win';
  state.phase = 'result';
  cue(state, 'win');
}

function lose(state) {
  state.gate = 0;
  state.result = 'lose';
  state.phase = 'result';
  state.queue = [];
  state.medic = null;
  cue(state, 'lose');
}

function compact(list, keep) {
  let write = 0;
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (!keep(item)) continue;
    list[write] = item;
    write += 1;
  }
  list.length = write;
}

export function step(state, dt) {
  if (!state) return;
  for (const spark of state.floats) {
    spark.life -= dt;
    spark.y += spark.vy * dt;
  }
  compact(state.floats, (spark) => spark.life > 0);
  for (const spark of state.fx) spark.life -= dt;
  compact(state.fx, (spark) => spark.life > 0);
  if (state.phase !== 'night') return;

  state.time += dt;
  state.nightTime += dt;
  while (state.queue.length > 0 && state.queue[0].at <= state.nightTime) {
    const next = state.queue.shift();
    if (!next.x) next.x = 36 + state.rng() * (DESIGN_W - 72);
    spawnEnemy(state, next);
  }
  actMedic(state, dt);
  actRecover(state, dt);
  for (const hero of state.heroes) actHero(state, hero, dt);
  separateHeroes(state);
  actWorks(state, dt);
  if (state.tech.chapel && state.gate > 0 && state.gate < state.gateMax) {
    state.gate = Math.min(state.gateMax, state.gate + dt);
  }
  for (const enemy of state.enemies) actEnemy(state, enemy, dt);
  updateProjectiles(state, dt);
  compact(state.enemies, (enemy) => enemy.hp > 0);

  if (state.gate <= 0) {
    lose(state);
    return;
  }
  const alive = state.enemies.some((enemy) => enemy.hp > 0);
  if (!alive && state.queue.length === 0 && state.nightTime > 0.35) finishNight(state);
}

export function heroDamageNow(state, id) {
  if (!state.kits[id]) return 0;
  return levelDamage(state.kits[id], state.levels[id] || 1);
}

export function heroHpNow(state, id) {
  if (!state.kits[id]) return 0;
  return levelHp(state.kits[id], state.levels[id] || 1);
}

export function roguePick(state, card) {
  if (!state.rogueOffers || !state.rogueOffers.length) return { ok: false };
  const found = state.rogueOffers.find((c) => c.heroId === card.heroId && c.index === card.index);
  if (!found) return { ok: false };
  applyCard(state, card.heroId, card);
  state.rogueOffers = state.rogueOffers.filter((c) => !(c.heroId === card.heroId && c.index === card.index));
  state.roguePicked = (state.roguePicked || 0) + 1;
  const limit = state.roguePick2 ? 2 : 1;
  if (state.roguePicked >= limit) state.rogueOffers = null;
  return { ok: true, picked: state.roguePicked, capped: state.rogueOffers === null };
}

export function rogueReroll(state) {
  state.rogueOffers = rollOptions(state, state.rng);
  return { ok: true };
}
