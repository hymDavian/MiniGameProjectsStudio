import {
  ACHIEVEMENTS,
  BAG_MAX,
  CHAPTERS,
  CHEST_SHARDS,
  DAILY_SHARDS,
  DUP_SHARDS,
  RECRUIT_AD_MAX,
  RECRUIT_COST,
  RECRUIT_PITY,
  RECRUIT_TEN,
  RECRUIT_TEN_COST,
  STALL_REFRESH_MAX,
  STALL_SHARD_PRICE,
  UNLOCK_SHARDS,
  WALL_MAX,
  WALL_WOOD_MAX,
  WALL_DAWN_MAX,
  WALL_FOOD_MAX,
  GEAR_TEMPLATES,
  HERO_IDS,
  HEROES,
  SIGN_SHARDS,
  START_DEPLOYED,
  RARITY_BONUS,
  RARITY_SELL,
  SKILL_MAX,
  TRAIN_MAX,
  QUEST_NEED,
  QUEST_POOL,
  SIGN_REWARDS,
  STAMINA_MAX,
  STAMINA_MS,
  STAR_COST,
  STAR_REWARDS,
  STAGES,
  WORKS,
} from './config.js';
import {
  chapterStars,
  dayKey,
  endlessReward,
  enhanceOffer,
  enhanceSpent,
  failTip,
  gearLabel,
  hashString,
  heroKit,
  skillOffer,
  skillState,
  trainNeed,
  highestCleared,
  isStageOpen,
  masteryOffer,
  medicOffer,
  nightScript,
  patrolPerHour,
  payoutCoins,
  scriptedKills,
  stageById,
  starNotes,
  stipendAmount,
  sweepBonus,
  talentOffer,
  unlockedFeature,
  wallCap,
  wallCapNext,
  wallOffer,
} from './stats.js';

function blankStage() {
  return {
    normal: 0, hard: 0, firstN: false, paidN: 0, paidH: 0,
  };
}

function blankDay(account, key) {
  return {
    key,
    signed: false,
    signDoubled: false,
    quests: rollQuests(account, key),
    progress: { sortie: 0, kills: 0, grow: 0, clear: 0, patrol: 0, enhance: 0 },
    claimed: {},
    questBonus: false,
    stipend: false,
    stipendAd: false,
    ads: { stamina: 0, stipend: 0, recruit: 0, sign: 0, patrol: 0, stall: 0, stallRefresh: 0 },
    stall: { free: false, video: false, gear: false, refresh: 0, shards: rollStallShards(account) },
    dailyPlayed: false,
    dailyClaimed: false,
    freeRecruit: false,
  };
}

function rollQuests(account, key) {
  const pool = QUEST_POOL.filter((id) => {
    if (id === 'patrol' && !unlockedFeature(account, 'patrol')) return false;
    if (id === 'enhance' && !unlockedFeature(account, 'gear')) return false;
    return true;
  });
  const copy = pool.slice();
  const out = [];
  let h = hashString(key);
  while (out.length < 3 && copy.length) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    out.push(copy.splice(h % copy.length, 1)[0]);
  }
  return out;
}

function blankWorn() {
  return { blade: null, armor: null, trinket: null };
}

function blankTrain() {
  const train = {};
  const skill = {};
  for (const id of HERO_IDS) {
    train[id] = { level: 0, exp: 0 };
    skill[id] = { branch: 'a', a: 1, b: 1 };
  }
  return { train, skill };
}

export function createAccount(now = Date.now()) {
  const shards = {};
  const stars = {};
  const worn = {};
  const growth = blankTrain();
  for (const id of HERO_IDS) {
    shards[id] = 0;
    stars[id] = 0;
    worn[id] = blankWorn();
  }
  return {
    version: 1,
    owned: ['knight', 'archer', 'priest'],
    shards,
    stars,
    train: growth.train,
    skill: growth.skill,
    mastery: 0,
    deployed: START_DEPLOYED.slice(),
    wallHp: 0,
    medic: 0,
    wallWood: 0,
    wallDawn: 0,
    wallFood: 0,
    talents: { edge: 0, gate: 0, food: 0 },
    gear: { bag: [], worn },
    nextGearId: 1,
    bank: 0,
    teeth: 0,
    stamina: STAMINA_MAX,
    staminaAt: now,
    stages: {},
    chests: {},
    patrolAt: 0,
    signIndex: 0,
    day: blankDay({ owned: ['knight', 'archer', 'priest'], stages: {} }, dayKey(now)),
    codex: { enemies: [], heroes: ['knight', 'archer', 'priest'], claimedEnemies: [], claimedHeroes: [] },
    achievementsClaimed: [],
    seen: [],
    bestWave: 0,
    endlessBest: 0,
    freeReviveDay: '',
    streak: { id: '', hard: false, fail: 0 },
    pity: 0,
    battleSpeed: 1,
  };
}

export function normalizeAccount(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.owned)) {
    const fresh = createAccount(now);
    if (raw && typeof raw === 'object') {
      if (Number(raw.bank)) fresh.bank = Number(raw.bank);
      if (Number(raw.bestWave)) fresh.bestWave = Number(raw.bestWave);
      if (typeof raw.freeReviveDay === 'string') fresh.freeReviveDay = raw.freeReviveDay;
    }
    return fresh;
  }
  const account = createAccount(now);
  account.owned = raw.owned.filter((id) => HEROES[id]);
  if (!account.owned.includes('knight')) account.owned.unshift('knight');
  account.shards = { ...account.shards, ...(raw.shards || {}) };
  account.stars = { ...account.stars, ...(raw.stars || {}) };
  account.train = normalizeTrain(raw.train);
  account.skill = normalizeSkill(raw.skill);
  account.mastery = clampInt(raw.mastery, 0, 30);
  account.deployed = Array.isArray(raw.deployed)
    ? raw.deployed.filter((id) => account.owned.includes(id)).slice(0, 6)
    : START_DEPLOYED.filter((id) => account.owned.includes(id));
  if (!account.deployed.length) account.deployed = [account.owned[0] || 'knight'];
  account.wallHp = clampInt(raw.wallHp, 0, WALL_MAX);
  account.medic = clampInt(raw.medic, 0, 5);
  account.talents = {
    edge: clampInt(raw.talents?.edge, 0, 6),
    gate: clampInt(raw.talents?.gate, 0, 6),
    food: clampInt(raw.talents?.food, 0, 6),
  };
  account.gear = normalizeGear(raw.gear, account.owned);
  account.nextGearId = clampInt(raw.nextGearId, 1, 100000);
  account.bank = Math.max(0, Math.round(Number(raw.bank) || 0));
  account.teeth = Math.max(0, Math.round(Number(raw.teeth) || 0));
  account.stamina = clampInt(raw.stamina, 0, STAMINA_MAX);
  account.staminaAt = Number(raw.staminaAt) || now;
  account.wallWood = clampInt(raw.wallWood, 0, WALL_WOOD_MAX);
  account.wallDawn = clampInt(raw.wallDawn, 0, WALL_DAWN_MAX);
  account.wallFood = clampInt(raw.wallFood, 0, WALL_FOOD_MAX);
  account.stages = raw.stages && typeof raw.stages === 'object' ? raw.stages : {};
  account.chests = raw.chests && typeof raw.chests === 'object' ? raw.chests : {};
  account.patrolAt = Number(raw.patrolAt) || 0;
  account.signIndex = clampInt(raw.signIndex, 0, 6);
  account.day = raw.day && raw.day.key ? raw.day : blankDay(account, dayKey(now));
  ensureStall(account);
  account.codex = {
    enemies: raw.codex?.enemies || [],
    heroes: raw.codex?.heroes || account.owned.slice(),
    claimedEnemies: raw.codex?.claimedEnemies || [],
    claimedHeroes: raw.codex?.claimedHeroes || [],
  };
  account.achievementsClaimed = raw.achievementsClaimed || [];
  account.seen = raw.seen || [];
  account.bestWave = Math.max(0, Math.round(Number(raw.bestWave) || 0));
  account.endlessBest = Math.max(0, Math.round(Number(raw.endlessBest) || 0));
  account.freeReviveDay = typeof raw.freeReviveDay === 'string' ? raw.freeReviveDay : '';
  account.streak = raw.streak || { id: '', hard: false, fail: 0 };
  account.pity = clampInt(raw.pity, 0, RECRUIT_PITY);
  account.battleSpeed = [1, 2, 3].includes(Number(raw.battleSpeed)) ? Number(raw.battleSpeed) : 1;
  for (const id of account.owned) {
    if (!account.gear.worn[id]) account.gear.worn[id] = blankWorn();
    if (!account.codex.heroes.includes(id)) account.codex.heroes.push(id);
  }
  return account;
}

function normalizeItem(item) {
  if (!item || !GEAR_TEMPLATES[item.slot]) return null;
  const rarity = RARITY_BONUS[item.rarity] != null ? item.rarity : 'white';
  const list = GEAR_TEMPLATES[item.slot];
  const key = list.some((entry) => entry.id === item.key) ? item.key : list[0].id;
  return {
    id: Math.max(1, Math.round(Number(item.id) || 1)),
    slot: item.slot,
    rarity,
    plus: clampInt(item.plus, 0, 5),
    key,
  };
}

function normalizeGear(raw, owned) {
  const worn = {};
  for (const id of HERO_IDS) worn[id] = blankWorn();
  const bag = [];
  if (raw && Array.isArray(raw.bag)) {
    for (const item of raw.bag) {
      const next = normalizeItem(item);
      if (next) bag.push(next);
    }
  }
  if (raw && raw.worn) {
    for (const id of owned) {
      const slot = raw.worn[id] || {};
      worn[id] = {
        blade: normalizeItem(slot.blade),
        armor: normalizeItem(slot.armor),
        trinket: normalizeItem(slot.trinket),
      };
    }
  }
  return { bag: bag.slice(0, BAG_MAX), worn };
}

function normalizeTrain(raw) {
  const train = blankTrain().train;
  if (!raw || typeof raw !== 'object') return train;
  for (const id of HERO_IDS) {
    train[id] = {
      level: clampInt(raw[id]?.level, 0, TRAIN_MAX),
      exp: Math.max(0, Math.round(Number(raw[id]?.exp) || 0)),
    };
    if (train[id].level >= TRAIN_MAX) train[id].exp = 0;
  }
  return train;
}

function normalizeSkill(raw) {
  const skill = blankTrain().skill;
  if (!raw || typeof raw !== 'object') return skill;
  for (const id of HERO_IDS) {
    skill[id] = {
      branch: raw[id]?.branch === 'b' ? 'b' : 'a',
      a: clampInt(raw[id]?.a, 1, SKILL_MAX) || 1,
      b: clampInt(raw[id]?.b, 1, SKILL_MAX) || 1,
    };
  }
  return skill;
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value) || 0);
  return Math.max(min, Math.min(max, n));
}

export function tickAccount(account, now = Date.now()) {
  let dirty = false;
  const key = dayKey(now);
  if (account.day.key !== key) {
    account.day = blankDay(account, key);
    dirty = true;
  }
  if (ensureStall(account)) dirty = true;
  if (account.stamina >= STAMINA_MAX) {
    account.stamina = STAMINA_MAX;
    account.staminaAt = now;
  } else {
    const gained = Math.floor((now - account.staminaAt) / STAMINA_MS);
    if (gained > 0) {
      account.stamina = Math.min(STAMINA_MAX, account.stamina + gained);
      account.staminaAt += gained * STAMINA_MS;
      if (account.stamina >= STAMINA_MAX) account.staminaAt = now;
      dirty = true;
    }
  }
  if (unlockedFeature(account, 'patrol') && !account.patrolAt) {
    account.patrolAt = now;
    dirty = true;
  }
  return dirty;
}

export function spendStamina(account, now = Date.now()) {
  tickAccount(account, now);
  if (account.stamina <= 0) return false;
  if (account.stamina >= STAMINA_MAX) account.staminaAt = now;
  account.stamina -= 1;
  return true;
}

function addStamina(account, amount, now) {
  tickAccount(account, now);
  account.stamina += amount;
  const extra = Math.max(0, account.stamina - STAMINA_MAX);
  account.stamina = Math.min(STAMINA_MAX, account.stamina);
  if (extra) account.bank += extra * 20;
  if (account.stamina >= STAMINA_MAX) account.staminaAt = now;
  return extra;
}

export function bumpQuest(account, key, amount = 1) {
  if (!account.day?.quests?.includes(key)) return;
  account.day.progress[key] = (account.day.progress[key] || 0) + amount;
}

function stageRecord(account, id) {
  if (!account.stages[id]) account.stages[id] = blankStage();
  return account.stages[id];
}

export function reliefFor(account, id, hard) {
  const streak = account.streak;
  if (!streak || streak.id !== id || !!streak.hard !== !!hard) return false;
  return streak.fail >= 2;
}

export function noteAttempt(account, id, hard) {
  if (!account.streak || account.streak.id !== id || !!account.streak.hard !== !!hard) {
    account.streak = { id, hard: !!hard, fail: 0 };
  }
}

function noteOutcome(account, id, hard, win) {
  if (!account.streak || account.streak.id !== id || !!account.streak.hard !== !!hard) {
    account.streak = { id, hard: !!hard, fail: win ? 0 : 1 };
    return;
  }
  account.streak.fail = win ? 0 : account.streak.fail + 1;
}

function giveShard(account, id, n = 1) {
  account.shards[id] = (account.shards[id] || 0) + n;
}

function randomOwned(account, rng) {
  const pool = account.owned.length ? account.owned : ['knight'];
  return pool[Math.floor(rng() * pool.length)];
}

/** 碎片优先给尚未拥有的英雄，方便攒够直接解锁；未拥有池空了再退回已拥有。 */
function randomUnlockable(account, rng) {
  const fresh = HERO_IDS.filter((id) => !account.owned.includes(id) && HEROES[id]);
  if (fresh.length) return fresh[Math.floor(rng() * fresh.length)];
  return randomOwned(account, rng);
}

function qualityWeights(n, hard) {
  let row = [72, 24, 4, 0];
  if (n >= 16) row = [14, 34, 36, 16];
  else if (n >= 11) row = [28, 40, 26, 6];
  else if (n >= 6) row = [48, 36, 14, 2];
  if (hard) {
    row[0] = Math.max(8, row[0] - 8);
    row[2] += 4;
    row[3] += 4;
  }
  return row;
}

function rollRarity(rng, n, hard, minRarity) {
  const order = ['white', 'green', 'blue', 'legend'];
  const weights = qualityWeights(n, hard);
  let pick = rng() * weights.reduce((sum, value) => sum + value, 0);
  let rarity = 'white';
  for (let i = 0; i < order.length; i += 1) {
    pick -= weights[i];
    if (pick <= 0) {
      rarity = order[i];
      break;
    }
  }
  if (minRarity && order.indexOf(rarity) < order.indexOf(minRarity)) rarity = minRarity;
  return rarity;
}

function makeGear(account, rng, rarity) {
  const slots = ['blade', 'armor', 'trinket'];
  const slot = slots[Math.floor(rng() * slots.length)];
  const list = GEAR_TEMPLATES[slot];
  const key = list[Math.floor(rng() * list.length)].id;
  const item = { id: account.nextGearId, slot, rarity, plus: 0, key };
  account.nextGearId += 1;
  return item;
}

export function tryGear(account, rng, rarities) {
  const rarity = Array.isArray(rarities)
    ? rarities[Math.floor(rng() * rarities.length)]
    : (rarities || 'white');
  if (account.gear.bag.length >= BAG_MAX) return { ok: false, msg: '背包已满' };
  const item = makeGear(account, rng, rarity);
  account.gear.bag.push(item);
  return { ok: true, item, label: gearLabel(item) };
}

function dropChance(n, hard, win) {
  let chance = win
    ? Math.min(0.62, 0.28 + 0.015 * n)
    : Math.min(0.24, 0.08 + 0.008 * n);
  if (hard) chance = Math.min(0.7, chance + 0.08);
  return chance;
}

export function grantGearDrop(account, rng, opts) {
  if (!unlockedFeature(account, 'gear') && !opts.force) return null;
  if (!opts.sure && rng() > dropChance(opts.n, opts.hard, opts.win !== false)) return null;
  const rarity = rollRarity(rng, opts.n, opts.hard, opts.minRarity);
  const item = makeGear(account, rng, rarity);
  if (account.gear.bag.length >= BAG_MAX) {
    const coins = RARITY_SELL[rarity] || 12;
    account.bank += coins;
    return { sold: true, coins, label: `背包已满，折成 ${coins} 币`, item };
  }
  account.gear.bag.push(item);
  return { sold: false, item, label: gearLabel(item) };
}

export function grantTrain(account, ids, exp) {
  const rows = [];
  const gain = Math.max(0, Math.round(exp || 0));
  for (const id of ids || []) {
    if (!HEROES[id]) continue;
    if (!account.train[id]) account.train[id] = { level: 0, exp: 0 };
    const row = account.train[id];
    const beforeLevel = row.level;
    const beforeExp = row.exp;
    let up = 0;
    if (row.level < TRAIN_MAX && gain) {
      row.exp += gain;
      while (row.level < TRAIN_MAX && row.exp >= trainNeed(row.level)) {
        row.exp -= trainNeed(row.level);
        row.level += 1;
        up += 1;
      }
      if (row.level >= TRAIN_MAX) row.exp = 0;
    }
    rows.push({
      id, exp: row.level >= TRAIN_MAX && !up ? 0 : gain, level: row.level, up, beforeLevel, beforeExp,
    });
  }
  return rows;
}

function trainExpFor(battle, win) {
  const nights = battle.cleared || 0;
  if (battle.endless) return Math.min(20, nights) * 3;
  if (battle.daily) return win ? 16 + nights * 2 : 4 + nights * 2;
  const stage = stageById(battle.stageId);
  if (!win) return 4 + nights * 2;
  const base = 12 + stage.n * 2 + nights * 2;
  return battle.hard ? Math.round(base * 1.25) : base;
}

function foughtIds(battle) {
  const ids = battle.fought?.length ? battle.fought : battle.deploy;
  return [...new Set(ids || [])];
}

function applyPack(account, pack, rng, now) {
  const gained = [];
  if (pack.coins) {
    account.bank += pack.coins;
    gained.push(`${pack.coins} 夜巡币`);
  }
  if (pack.teeth) {
    account.teeth += pack.teeth;
    gained.push(`${pack.teeth} 兽牙`);
  }
  if (pack.stamina) {
    const extra = addStamina(account, pack.stamina, now);
    gained.push(extra ? `${pack.stamina} 夜巡令，溢出 ${extra * 20} 币` : `${pack.stamina} 夜巡令`);
  }
  if (pack.shard) {
    const id = pack.shardId || (pack.shard === 'recommend' ? null : randomUnlockable(account, rng));
    if (id) {
      giveShard(account, id, typeof pack.shard === 'number' ? pack.shard : 1);
      gained.push(`${HEROES[id].name}碎片`);
    }
  }
  return gained;
}

export function settleBattle(account, battle, rng = Math.random, now = Date.now()) {
  if (battle.settled) return battle.rewards;
  battle.settled = true;
  const stage = stageById(battle.stageId);
  const win = battle.result === 'win';
  const rewards = {
    coins: 0,
    teeth: 0,
    baseCoins: 0,
    baseTeeth: 0,
    starCoins: 0,
    shards: [],
    gear: '',
    drops: [],
    train: [],
    stars: [false, false, false],
    notes: starNotes(stage.chapter, battle.hard),
    doubled: false,
    tip: '',
    first: false,
    title: '',
  };

  if (battle.endless) {
    const pack = endlessReward(battle.cleared);
    rewards.baseCoins = pack.coins;
    rewards.baseTeeth = pack.teeth;
    rewards.coins = pack.coins;
    rewards.teeth = pack.teeth;
    rewards.title = `守住 ${battle.cleared} 夜`;
    account.bank += pack.coins;
    account.teeth += pack.teeth;
    if (battle.cleared > account.endlessBest) account.endlessBest = battle.cleared;
    if (battle.cleared > account.bestWave) account.bestWave = battle.cleared;
  } else if (battle.daily) {
    rewards.title = win ? '今日守住了' : '城门破了';
    if (win && !account.day.dailyClaimed) {
      account.day.dailyClaimed = true;
      const id = randomUnlockable(account, rng);
      giveShard(account, id, DAILY_SHARDS);
      account.bank += 60;
      rewards.coins = 60;
      rewards.baseCoins = 60;
      rewards.shards.push({ id, n: DAILY_SHARDS });
    }
    if (win) bumpQuest(account, 'clear', 1);
  } else {
    const full = win;
    const rec = stageRecord(account, stage.id);
    const firstClear = win && !battle.hard && !rec.firstN;
    const coins = payoutCoins({
      n: stage.n,
      nights: battle.cleared,
      kills: battle.kills,
      full,
      firstClear,
    });
    const teeth = battle.kingKills || 0;
    rewards.baseCoins = coins;
    rewards.baseTeeth = teeth;
    rewards.first = firstClear;
    if (firstClear) {
      rec.firstN = true;
      giveShard(account, stage.recommend, 1);
      rewards.shards.push({ id: stage.recommend, n: 1 });
    }
    if (win) {
      const ratio = battle.gate / Math.max(1, battle.gateMax);
      const need = battle.hard ? 0.4 : 0.5;
      rewards.stars = [true, ratio + 1e-6 >= need, battle.rescues <= starQuotaOf(stage.chapter)];
      const key = battle.hard ? 'hard' : 'normal';
      const paidKey = battle.hard ? 'paidH' : 'paidN';
      const gained = rewards.stars.filter(Boolean).length;
      if (gained > (rec[key] || 0)) rec[key] = gained;
      while ((rec[paidKey] || 0) < rec[key]) {
        const index = rec[paidKey];
        const pack = STAR_REWARDS[stage.chapter][index];
        if (pack.coins) rewards.starCoins += pack.coins;
        if (pack.teeth) {
          account.teeth += pack.teeth;
          rewards.teeth += pack.teeth;
        }
        if (pack.shard === 'recommend') {
          giveShard(account, stage.recommend, 1);
          rewards.shards.push({ id: stage.recommend, n: 1 });
        }
        rec[paidKey] = index + 1;
      }
    }
    rewards.coins = coins + rewards.starCoins;
    rewards.teeth += teeth;
    account.bank += rewards.coins;
    account.teeth += teeth;
    noteOutcome(account, stage.id, battle.hard, win);
    if (win) bumpQuest(account, 'clear', 1);
    if (!win) rewards.tip = failTip(account);
    rewards.title = win ? '守住了' : '城门破了';
    if (battle.cleared > account.bestWave) account.bestWave = battle.cleared;
  }

  const dropN = battle.endless ? Math.min(20, 5 + (battle.cleared || 0)) : stage.n;
  rewards.train = grantTrain(account, foughtIds(battle), trainExpFor(battle, win));
  const drop = grantGearDrop(account, rng, {
    n: dropN,
    hard: !!battle.hard,
    win: battle.endless ? true : win,
  });
  if (drop) rewards.drops.push(drop);
  if (!battle.endless && !battle.daily && win && rewards.first && stage.boss) {
    const extra = grantGearDrop(account, rng, { n: stage.n, hard: false, win: true, minRarity: 'green', force: true, sure: true });
    if (extra) rewards.drops.push(extra);
  }
  rewards.gear = rewards.drops.map((item) => item.label).join('、');
  if (rewards.drops.some((item) => item.sold)) {
    rewards.coins += rewards.drops.filter((item) => item.sold).reduce((sum, item) => sum + item.coins, 0);
  }

  bumpQuest(account, 'kills', battle.kills || 0);
  if (unlockedFeature(account, 'patrol') && !account.patrolAt) account.patrolAt = now;
  battle.rewards = rewards;
  return rewards;
}

function starQuotaOf(chapter) {
  if (chapter <= 1) return 1;
  if (chapter === 2) return 2;
  return 3;
}

export function doubleRewards(account, battle) {
  const rewards = battle?.rewards;
  if (!rewards || rewards.doubled) return false;
  if (battle.phase !== 'result') return false;
  rewards.doubled = true;
  account.bank += rewards.baseCoins;
  account.teeth += rewards.baseTeeth;
  rewards.coins += rewards.baseCoins;
  rewards.teeth += rewards.baseTeeth;
  return true;
}

export function sweepStage(account, stageId, rng = Math.random, now = Date.now()) {
  const stage = stageById(stageId);
  const rec = account.stages[stage.id];
  if (!rec || rec.normal < 3) return { ok: false, msg: '普通三星后才能扫荡' };
  if (!spendStamina(account, now)) return { ok: false, msg: '夜巡令不够' };
  const planned = scriptedKills(stage, account.deployed.length || 1);
  const coins = payoutCoins({
    n: stage.n,
    nights: stage.nightCount,
    kills: planned.kills,
    full: true,
    firstClear: false,
    sweepMul: sweepBonus(account),
  });
  const teeth = stage.boss ? 1 : 0;
  account.bank += coins;
  account.teeth += teeth;
  const winExp = 12 + stage.n * 2 + stage.nightCount * 2;
  const train = grantTrain(account, account.deployed, Math.round(winExp * 0.7));
  const drop = grantGearDrop(account, rng, { n: stage.n, hard: false, win: true });
  return {
    ok: true,
    coins: coins + (drop?.sold ? drop.coins : 0),
    teeth,
    train,
    drops: drop ? [drop] : [],
    doubled: false,
    baseCoins: coins,
    baseTeeth: teeth,
  };
}

export function doubleSweep(account, sweep) {
  if (!sweep || sweep.doubled) return false;
  sweep.doubled = true;
  account.bank += sweep.baseCoins;
  account.teeth += sweep.baseTeeth;
  sweep.coins += sweep.baseCoins;
  sweep.teeth += sweep.baseTeeth;
  return true;
}

export function toggleDeploy(list, id) {
  const index = list.indexOf(id);
  if (index >= 0) {
    if (list.length <= 1) return 'last';
    list.splice(index, 1);
    return 'off';
  }
  if (list.length >= 6) return 'full';
  list.push(id);
  return 'on';
}

export function replaceDeploy(list, slot, id) {
  if (slot < 0 || slot >= list.length) return false;
  const existing = list.indexOf(id);
  if (existing === slot) return false;
  if (existing >= 0) {
    const occupant = list[slot];
    list[slot] = id;
    list[existing] = occupant;
  } else {
    list[slot] = id;
  }
  return true;
}

export function upgradeMastery(account, shardId) {
  const offer = masteryOffer(account.mastery);
  if (!offer) return { ok: false, msg: '修为已满' };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  if (account.teeth < offer.teeth) return { ok: false, msg: `还差 ${offer.teeth - account.teeth} 兽牙` };
  if (offer.shard) {
    const need = offer.shard;
    const options = HERO_IDS.filter((id) => (account.shards[id] || 0) >= need);
    if (!options.length) return { ok: false, msg: `还差 ${need} 碎片` };
    if (!shardId) return { ok: false, needShard: true, options };
    if (!options.includes(shardId)) return { ok: false, msg: `还差 ${need} 碎片` };
    account.shards[shardId] -= need;
  }
  account.bank -= offer.coins;
  account.teeth -= offer.teeth;
  account.mastery += 1;
  bumpQuest(account, 'grow', 1);
  return { ok: true };
}

export function upgradeWall(account) {
  const cap = wallCap(account);
  if ((account.wallHp || 0) >= WALL_MAX) return { ok: false, msg: '耐久已满' };
  if ((account.wallHp || 0) >= cap) {
    const next = wallCapNext(account);
    return { ok: false, msg: next ? `通过 ${next.stage.id} 后上限到 ${next.cap}` : '耐久已满' };
  }
  const offer = wallOffer(account.wallHp, cap);
  if (!offer) return { ok: false, msg: '耐久已满' };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  account.bank -= offer.coins;
  account.wallHp += 1;
  return { ok: true, msg: '城门 +8' };
}

export function upgradeMedic(account) {
  const offer = medicOffer(account.medic);
  if (!offer) return { ok: false, msg: '城卫已满' };
  if (account.teeth < offer.teeth) return { ok: false, msg: '还差 1 兽牙' };
  account.teeth -= 1;
  account.medic += 1;
  return { ok: true };
}

/** 市政·木料库：每级 +1 开局木材，最高 +10。 */
export function upgradeWallWood(account) {
  const level = account.wallWood || 0;
  if (level >= WALL_WOOD_MAX) return { ok: false, msg: '木料库已满' };
  const offer = { coins: 35 * (level + 1) };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  account.bank -= offer.coins;
  account.wallWood = level + 1;
  return { ok: true, msg: `木料库升级，开局木材 +1（当前 +${account.wallWood}）` };
}

/** 市政·伐木场：每级 +1 天亮带回木材，最高 +6。 */
export function upgradeWallDawn(account) {
  const level = account.wallDawn || 0;
  if (level >= WALL_DAWN_MAX) return { ok: false, msg: '伐木场已满' };
  const offer = { coins: 35 * (level + 1) };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  account.bank -= offer.coins;
  account.wallDawn = level + 1;
  return { ok: true, msg: `伐木场升级，天亮收木 +1（当前 +${account.wallDawn}）` };
}

/** 市政·粮仓：每级 +1 天亮带回粮食，最高 +6。 */
export function upgradeWallFood(account) {
  const level = account.wallFood || 0;
  if (level >= WALL_FOOD_MAX) return { ok: false, msg: '粮仓已满' };
  const offer = { coins: 35 * (level + 1) };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  account.bank -= offer.coins;
  account.wallFood = level + 1;
  return { ok: true, msg: `粮仓升级，天亮收粮 +1（当前 +${account.wallFood}）` };
}

export function unlockTalent(account, line) {
  if (!unlockedFeature(account, 'talent')) return { ok: false, msg: '通过 2-1 后打开' };
  const current = account.talents[line] || 0;
  const offer = talentOffer(current);
  if (!offer) return { ok: false, msg: '这条已经点满' };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  if (account.teeth < offer.teeth) return { ok: false, msg: '还差 1 兽牙' };
  account.bank -= offer.coins;
  account.teeth -= offer.teeth;
  account.talents[line] = current + 1;
  return { ok: true };
}

export function raiseStar(account, id) {
  if (!account.owned.includes(id)) return { ok: false, msg: '还没有这位' };
  const star = account.stars[id] || 0;
  if (star >= 5) return { ok: false, msg: '已经 5 星' };
  const cost = STAR_COST[star];
  const have = account.shards[id] || 0;
  if (have < cost) return { ok: false, msg: `还差 ${cost - have} 碎片` };
  account.shards[id] = have - cost;
  account.stars[id] = star + 1;
  bumpQuest(account, 'grow', 1);
  return { ok: true };
}

export function claimChest(account, chapter, hard, stars, rng = Math.random) {
  const need = [6, 12, 15];
  if (!need.includes(stars)) return { ok: false };
  if (chapterStars(account, chapter, hard) < stars) return { ok: false, msg: '星还不够' };
  const key = `${chapter}-${hard ? 'h' : 'n'}-${stars}`;
  if (account.chests[key]) return { ok: false, msg: '领过了' };
  const chapterData = CHAPTERS[chapter - 1];
  account.chests[key] = true;
  const loot = [];
  if (!hard && stars === 6) {
    account.bank += 80;
    loot.push({ kind: 'coin', n: 80 });
  }
  if (!hard && stars === 12) {
    account.teeth += 1;
    const id = randomUnlockable(account, rng);
    giveShard(account, id, 1);
    loot.push({ kind: 'tooth', n: 1 }, { kind: 'shard', n: 1, id });
  }
  if (!hard && stars === 15) {
    giveShard(account, chapterData.recommend, CHEST_SHARDS);
    loot.push({ kind: 'shard', n: CHEST_SHARDS, id: chapterData.recommend });
  }
  if (hard && stars === 6) {
    account.teeth += 1;
    loot.push({ kind: 'tooth', n: 1 });
  }
  if (hard && stars === 12) {
    account.bank += 120;
    loot.push({ kind: 'coin', n: 120 });
  }
  if (hard && stars === 15) {
    const drop = tryGear(account, rng, ['blue']);
    if (!drop.ok) return { ok: true, msg: drop.msg, key, loot };
    loot.push({ kind: 'gear', n: 1, label: drop.label, key: drop.item.key, slot: drop.item.slot });
    return { ok: true, msg: drop.label, key, loot };
  }
  return { ok: true, key, loot };
}

export function claimCodex(account, kind, id) {
  if (!unlockedFeature(account, 'codex')) return { ok: false };
  if (kind === 'enemy') {
    if (!account.codex.enemies.includes(id) || account.codex.claimedEnemies.includes(id)) return { ok: false };
    account.codex.claimedEnemies.push(id);
  } else {
    if (!account.codex.heroes.includes(id) || account.codex.claimedHeroes.includes(id)) return { ok: false };
    account.codex.claimedHeroes.push(id);
  }
  account.bank += 10;
  return { ok: true };
}

export function claimQuest(account, id) {
  const need = QUEST_NEED[id] || 1;
  if (!account.day.quests.includes(id)) return { ok: false };
  if (account.day.claimed[id]) return { ok: false, msg: '领过了' };
  if ((account.day.progress[id] || 0) < need) return { ok: false, msg: '还没完成' };
  account.day.claimed[id] = true;
  account.bank += 30;
  const done = account.day.quests.every((quest) => account.day.claimed[quest]);
  if (done && !account.day.questBonus) {
    account.day.questBonus = true;
    account.teeth += 1;
    return { ok: true, msg: '30 夜巡币，三件齐了，兽牙 +1' };
  }
  return { ok: true, msg: '30 夜巡币' };
}

export function claimPatrol(account, now = Date.now()) {
  if (!unlockedFeature(account, 'patrol')) return { ok: false, msg: '通过 1-3 后开始巡逻' };
  if (!account.patrolAt) account.patrolAt = now;
  const hours = Math.min(8, Math.max(0, (now - account.patrolAt) / 3600000));
  const coins = Math.floor(hours * patrolPerHour(account, highestCleared(account)));
  if (coins <= 0) return { ok: false, msg: '还没积下来' };
  account.bank += coins;
  account.patrolAt = now;
  bumpQuest(account, 'patrol', 1);
  return { ok: true, coins };
}

export function grantCoins(account, amount) {
  account.bank += amount;
}

export function signIn(account, now = Date.now()) {
  if (account.day.signed) return { ok: false, msg: '今天领过了' };
  const pack = { ...SIGN_REWARDS[account.signIndex] };
  if (pack.shard) pack.shard = SIGN_SHARDS;
  const gained = applyPack(account, pack, Math.random, now);
  account.day.signed = true;
  account.day.signReward = pack;
  account.signIndex = (account.signIndex + 1) % SIGN_REWARDS.length;
  return { ok: true, msg: gained.join('、'), pack };
}

export function doubleSign(account, pack, now = Date.now()) {
  if (!account.day.signed || account.day.signDoubled || !pack) return false;
  account.day.signDoubled = true;
  account.day.ads.sign += 1;
  applyPack(account, pack, Math.random, now);
  return true;
}

export function claimStipend(account) {
  if (account.day.stipend) return { ok: false, msg: '今天领过了' };
  const amount = stipendAmount(account);
  account.bank += amount;
  account.day.stipend = true;
  return { ok: true, amount };
}

export function videoStipend(account) {
  if (!account.day.stipend || account.day.stipendAd) return false;
  if (account.day.ads.stipend >= 1) return false;
  const amount = stipendAmount(account);
  account.bank += amount;
  account.day.stipendAd = true;
  account.day.ads.stipend += 1;
  return amount;
}

export function videoStamina(account, now = Date.now()) {
  if (account.day.ads.stamina >= 3) return false;
  if (account.stamina >= STAMINA_MAX) return false;
  addStamina(account, 1, now);
  account.day.ads.stamina += 1;
  return true;
}

export function paidRecruit(account, rng = Math.random) {
  if ((account.bank || 0) < RECRUIT_COST) {
    return { ok: false, msg: `还差 ${RECRUIT_COST - (account.bank || 0)} 夜巡币` };
  }
  account.bank -= RECRUIT_COST;
  return { ok: true, ...pullHero(account, rng) };
}

export function paidRecruitTen(account, rng = Math.random) {
  if ((account.bank || 0) < RECRUIT_TEN_COST) {
    return { ok: false, msg: `还差 ${RECRUIT_TEN_COST - (account.bank || 0)} 夜巡币` };
  }
  account.bank -= RECRUIT_TEN_COST;
  const pulls = [];
  for (let i = 0; i < RECRUIT_TEN; i += 1) pulls.push(pullHero(account, rng));
  const news = pulls.filter((item) => item.ownedNew).length;
  const shards = pulls.reduce((sum, item) => sum + (item.shards || 0), 0);
  const msg = news
    ? `十连得到 ${news} 名新英雄${shards ? `，碎片 +${shards}` : ''}`
    : `十连完成，碎片 +${shards}`;
  return { ok: true, ten: true, pulls, msg };
}

export function videoRecruit(account, rng = Math.random) {
  if ((account.bank || 0) >= RECRUIT_COST) return { ok: false };
  if ((account.day.ads.recruit || 0) >= RECRUIT_AD_MAX) return { ok: false };
  account.day.ads.recruit = (account.day.ads.recruit || 0) + 1;
  return { ok: true, ...pullHero(account, rng) };
}

function pullHero(account, rng) {
  const fresh = HERO_IDS.filter((id) => !account.owned.includes(id));
  const pityNow = account.pity || 0;
  const pityHit = fresh.length > 0 && pityNow + 1 >= RECRUIT_PITY;
  const id = pityHit
    ? fresh[Math.floor(rng() * fresh.length)]
    : HERO_IDS[Math.floor(rng() * HERO_IDS.length)];
  if (account.owned.includes(id)) {
    giveShard(account, id, DUP_SHARDS);
    account.pity = pityNow + 1;
    return { id, ownedNew: false, shards: DUP_SHARDS, msg: `${HEROES[id].name}碎片 +${DUP_SHARDS}` };
  }
  ownHero(account, id);
  account.pity = 0;
  return { id, ownedNew: true, msg: `${HEROES[id].name}加入名册` };
}

export function unlockHero(account, id) {
  if (!HEROES[id]) return { ok: false, msg: '没有这位英雄' };
  if (account.owned.includes(id)) return { ok: false, msg: '已经拥有' };
  const have = account.shards[id] || 0;
  if (have < UNLOCK_SHARDS) return { ok: false, msg: `还差 ${UNLOCK_SHARDS - have} 碎片` };
  account.shards[id] = have - UNLOCK_SHARDS;
  ownHero(account, id);
  account.pity = 0;
  bumpQuest(account, 'grow', 1);
  return { ok: true, msg: `${HEROES[id].name}加入名册` };
}

function ownHero(account, id) {
  account.owned.push(id);
  if (!account.gear.worn[id]) account.gear.worn[id] = blankWorn();
  if (!account.codex.heroes.includes(id)) account.codex.heroes.push(id);
}

export function stallFree(account) {
  if (account.day.stall.free) return { ok: false, msg: '今天领过了' };
  account.day.stall.free = true;
  account.bank += 20;
  return { ok: true, msg: '20 夜巡币' };
}

export function stallVideo(account, rng = Math.random, now = Date.now()) {
  if (account.day.stall.video) return { ok: false };
  account.day.stall.video = true;
  account.day.ads.stall += 1;
  const tooth = hashString(dayKey(now)) % 2 === 0;
  if (tooth) {
    account.teeth += 1;
    return { ok: true, msg: '兽牙 +1' };
  }
  const id = randomUnlockable(account, rng);
  giveShard(account, id, 1);
  return { ok: true, msg: `${HEROES[id].name}碎片 +1` };
}

export function stallGear(account, rng = Math.random) {
  if (!unlockedFeature(account, 'stall')) return { ok: false };
  ensureStall(account, rng);
  if (account.day.stall.gear) return { ok: false, msg: '今天卖完了' };
  if (account.bank < 80) return { ok: false, msg: `还差 ${80 - account.bank} 夜巡币` };
  const drop = tryGear(account, rng, ['white', 'green']);
  if (!drop.ok) return drop;
  account.bank -= 80;
  account.day.stall.gear = true;
  return { ok: true, msg: drop.label };
}

export function stallShard(account, index, rng = Math.random) {
  if (!unlockedFeature(account, 'stall')) return { ok: false };
  ensureStall(account, rng);
  const offer = account.day.stall.shards[index];
  if (!offer) return { ok: false };
  if (offer.bought) return { ok: false, msg: '卖完了' };
  if (account.bank < offer.cost) return { ok: false, msg: `还差 ${offer.cost - account.bank} 夜巡币` };
  account.bank -= offer.cost;
  giveShard(account, offer.id, offer.n);
  offer.bought = true;
  return { ok: true, msg: `${HEROES[offer.id].name}碎片 +${offer.n}`, id: offer.id, n: offer.n };
}

export function stallRefresh(account, rng = Math.random) {
  if (!unlockedFeature(account, 'stall')) return { ok: false };
  ensureStall(account, rng);
  if ((account.day.ads.stallRefresh || 0) >= STALL_REFRESH_MAX) return { ok: false, msg: '今天刷新次数用完了' };
  account.day.ads.stallRefresh = (account.day.ads.stallRefresh || 0) + 1;
  account.day.stall.gear = false;
  account.day.stall.refresh = (account.day.stall.refresh || 0) + 1;
  account.day.stall.shards = rollStallShards(account, rng);
  return { ok: true, msg: '货摊已刷新' };
}

export function rollStallShards(account, rng = Math.random) {
  const owned = (account?.owned || []).filter((id) => HEROES[id]);
  const fresh = HERO_IDS.filter((id) => !account.owned.includes(id) && HEROES[id]);
  // 货架碎片优先摆未拥有英雄，方便定向攒解锁；未拥有抽完再轮到已拥有。
  const pool = [...fresh, ...(owned.length ? owned : ['knight'])];
  const counts = [2, 3, 4];
  const offers = [];
  for (let i = 0; i < 3; i += 1) {
    if (!pool.length) pool.push(...(owned.length ? owned : ['knight']));
    const id = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const n = counts[Math.floor(rng() * counts.length)];
    offers.push({ id, n, cost: STALL_SHARD_PRICE[n], bought: false });
  }
  return offers;
}

export function ensureStall(account, rng = Math.random) {
  if (!account?.day) return false;
  let dirty = false;
  if (!account.day.ads) {
    account.day.ads = { stamina: 0, stipend: 0, recruit: 0, sign: 0, patrol: 0, stall: 0, stallRefresh: 0 };
    dirty = true;
  }
  if (account.day.ads.stallRefresh == null) {
    account.day.ads.stallRefresh = 0;
    dirty = true;
  }
  if (!account.day.stall) {
    account.day.stall = { free: false, video: false, gear: false, refresh: 0, shards: [] };
    dirty = true;
  }
  const shards = account.day.stall.shards;
  if (!Array.isArray(shards) || shards.length !== 3) {
    account.day.stall.shards = rollStallShards(account, rng);
    dirty = true;
  } else {
    account.day.stall.shards = shards.map((offer) => {
      const id = HEROES[offer?.id] ? offer.id : (account.owned[0] || 'knight');
      const n = STALL_SHARD_PRICE[offer?.n] ? offer.n : 2;
      return { id, n, cost: STALL_SHARD_PRICE[n], bought: !!offer?.bought };
    });
  }
  return dirty;
}

export function setSkillBranch(account, id, branch) {
  if (!account.owned.includes(id)) return { ok: false, msg: '还没有这位' };
  if (!account.skill[id]) account.skill[id] = { branch: 'a', a: 1, b: 1 };
  account.skill[id].branch = branch === 'b' ? 'b' : 'a';
  return { ok: true };
}

export function upgradeSkill(account, id) {
  if (!account.owned.includes(id)) return { ok: false, msg: '还没有这位' };
  const state = skillState(account, id);
  const offer = skillOffer(state.level);
  if (!offer) return { ok: false, msg: '已经 5 级' };
  const have = account.shards[id] || 0;
  if (have < offer.shards) return { ok: false, msg: `还差 ${offer.shards - have} 碎片` };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  account.shards[id] = have - offer.shards;
  account.bank -= offer.coins;
  account.skill[id][state.branch] = state.level + 1;
  return { ok: true };
}

export function equipItem(account, heroId, itemId) {
  if (!unlockedFeature(account, 'gear')) return { ok: false, msg: '通过 1-1 后打开装备' };
  const index = account.gear.bag.findIndex((item) => item.id === itemId);
  if (index < 0) return { ok: false };
  const item = account.gear.bag[index];
  const worn = account.gear.worn[heroId] || blankWorn();
  account.gear.worn[heroId] = worn;
  const previous = worn[item.slot];
  worn[item.slot] = item;
  account.gear.bag.splice(index, 1);
  if (previous) account.gear.bag.push(previous);
  return { ok: true };
}

export function unequipItem(account, heroId, slot) {
  const worn = account.gear.worn[heroId];
  if (!worn || !worn[slot]) return { ok: false };
  if (account.gear.bag.length >= BAG_MAX) return { ok: false, msg: '背包已满' };
  account.gear.bag.push(worn[slot]);
  worn[slot] = null;
  return { ok: true };
}

export function enhanceItem(account, item) {
  const offer = enhanceOffer(item.plus || 0);
  if (!offer) return { ok: false, msg: '强化已满' };
  if (account.bank < offer.coins) return { ok: false, msg: `还差 ${offer.coins - account.bank} 夜巡币` };
  account.bank -= offer.coins;
  item.plus = (item.plus || 0) + 1;
  bumpQuest(account, 'enhance', 1);
  return { ok: true };
}

export function salvageItem(account, itemId) {
  const index = account.gear.bag.findIndex((item) => item.id === itemId);
  if (index < 0) return { ok: false };
  const item = account.gear.bag[index];
  const back = Math.floor(enhanceSpent(item.plus || 0) / 2);
  account.gear.bag.splice(index, 1);
  account.bank += back;
  return { ok: true, msg: back ? `返还 ${back} 夜巡币` : '拆掉了' };
}

export function claimAchievements(account) {
  const msgs = [];
  const ids = [];
  for (const ach of ACHIEVEMENTS) {
    if (account.achievementsClaimed.includes(ach.id)) continue;
    if (!ach.test(account)) continue;
    account.achievementsClaimed.push(ach.id);
    account.bank += 30;
    msgs.push(ach.name);
    ids.push(ach.id);
  }
  return { msgs, ids };
}

export function patrolPreview(account, now = Date.now()) {
  if (!account.patrolAt) return { hours: 0, coins: 0 };
  const hours = Math.min(8, Math.max(0, (now - account.patrolAt) / 3600000));
  const coins = Math.floor(hours * patrolPerHour(account, highestCleared(account)));
  return { hours, coins };
}

export function markEnemy(account, kind) {
  if (!account.codex.enemies.includes(kind)) account.codex.enemies.push(kind);
}

export function heroPowerLine(account, id) {
  const kit = heroKit(account, id);
  const spec = HEROES[id];
  return {
    hp: kit.maxHp,
    damage: Math.round(kit.unit) + (kit.flat || 0),
    star: kit.star,
    shards: account.shards[id] || 0,
    next: kit.star >= 5 ? 0 : STAR_COST[kit.star],
    role: spec.role,
    name: spec.name,
    train: kit.train,
    interval: spec.interval * (kit.intervalMul || 1),
    branch: kit.branch,
    skillLv: kit.skillLv,
  };
}

export function featureOn(account, feature) {
  return unlockedFeature(account, feature);
}

export function stageOpen(account, id) {
  return isStageOpen(account, id);
}

export function chestState(account, chapter, hard) {
  const have = chapterStars(account, chapter, hard);
  return [6, 12, 15].map((stars) => ({
    stars,
    have,
    ready: have >= stars,
    claimed: !!account.chests[`${chapter}-${hard ? 'h' : 'n'}-${stars}`],
  }));
}

export { STAGES, nightScript };
