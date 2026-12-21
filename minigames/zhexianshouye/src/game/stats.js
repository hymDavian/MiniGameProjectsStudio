import {
  CHAPTERS,
  ENEMIES,
  FOOD_COST,
  GATE_BASE,
  START_DEPLOYED,
  GEAR_TEMPLATES,
  HEROES,
  HERO_IDS,
  MAX_LEVEL,
  SKILL_COST,
  SKILL_MAX,
  SKILLS,
  TRAIN_MAX,
  WALL_CAP_PER_STAGE,
  WALL_MAX,
  WALL_START_CAP,
  NIGHTS,
  CHAPTER_EXTRA,
  CHAPTER_BOSS,
  RARITY_BONUS,
  RARITY_NAME,
  REPAIR_HP,
  REPAIR_WOOD,
  SLOT_NAME,
  STAMINA_MAX,
  STAGES,
  STAR_COST,
  START_FOOD,
  START_GOLD,
  START_WOOD,
  WORKS,
  chapterOf,
  stageById,
  stageByN,
} from './config.js';

const SKILL_ART = {
  lion_a: 'icons/cbzf/skills/skill-paladin-whirl',
  lion_b: 'icons/cbzf/skills/skill-paladin-rally',
  bird_a: 'icons/cbzf/skills/skill-ranger-focus',
  bird_b: 'icons/cbzf/skills/skill-ranger-volley',
  hound_a: 'icons/cbzf/skills/skill-chieftain-roar',
  hound_b: 'icons/cbzf/skills/skill-chieftain-cleave',
  chemist_a: 'icons/cbzf/skills/skill-seer-totem',
  chemist_b: 'icons/cbzf/skills/skill-seer-chain',
};

export function dayKey(now) {
  const date = new Date(now);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function hashString(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function masteryMul(level) {
  let bonus = 0;
  for (let i = 1; i <= level; i += 1) {
    if (i <= 10) bonus += 0.04;
    else if (i <= 20) bonus += 0.03;
    else bonus += 0.02;
  }
  return 1 + bonus;
}

/** 0 级升到 1 级按 1 计，避免第一级变成 0。 */
export function masteryOffer(level) {
  if (level >= 30) return null;
  const next = level + 1;
  if (next <= 10) return { coins: 40 * next, teeth: 0, shard: 0 };
  if (next <= 20) return { coins: 30 * Math.max(1, level), teeth: 1, shard: 0 };
  return { coins: 35 * Math.max(1, level), teeth: 0, shard: 2 };
}

export function wallCap(account) {
  return Math.min(WALL_MAX, WALL_START_CAP + highestCleared(account) * WALL_CAP_PER_STAGE);
}

export function wallCapNext(account) {
  const n = highestCleared(account);
  if (n >= STAGES.length) return null;
  const stage = stageByN(n + 1);
  if (!stage) return null;
  return {
    stage,
    cap: Math.min(WALL_MAX, WALL_START_CAP + (n + 1) * WALL_CAP_PER_STAGE),
  };
}

export function wallOffer(level, cap = WALL_MAX) {
  if (level >= cap) return null;
  return { coins: 35 * Math.max(1, level) };
}

export function medicOffer(level) {
  if (level >= 5) return null;
  return { teeth: 1 };
}

export function talentOffer(current) {
  if (current >= 6) return null;
  const step = current + 1;
  return { coins: 60 * step, teeth: step === 3 || step === 6 ? 1 : 0 };
}

export function enhanceOffer(plus) {
  if (plus >= 5) return null;
  return { coins: 30 * (plus + 1) };
}

export function enhanceSpent(plus) {
  let total = 0;
  for (let i = 0; i < plus; i += 1) total += 30 * (i + 1);
  return total;
}

export function gearPct(item) {
  if (!item) return 0;
  return (RARITY_BONUS[item.rarity] || 0) + (item.plus || 0) * 0.02;
}

export function gearTemplate(item) {
  const list = GEAR_TEMPLATES[item?.slot] || [];
  return list.find((entry) => entry.id === item?.key) || list[0] || { id: '', name: SLOT_NAME[item?.slot] || '装备' };
}

export function gearLabel(item) {
  if (!item) return '';
  const plus = item.plus ? `+${item.plus}` : '';
  return `${RARITY_NAME[item.rarity] || ''}${gearTemplate(item).name}${plus}`;
}

export function gearStatText(item) {
  if (!item) return '';
  const pct = Math.round(gearPct(item) * 100);
  const main = item.slot === 'blade' ? `伤害 +${pct}%`
    : item.slot === 'armor' ? `血量 +${pct}%`
      : `出手间隔 -${pct}%`;
  if (item.rarity !== 'legend') return main;
  const extra = item.slot === 'blade' ? '暴击率 +4%'
    : item.slot === 'armor' ? '受伤 -6%'
      : '出手间隔再 -4%';
  return `${main} · ${extra}`;
}

export function gearIcon(item) {
  const key = gearTemplate(item).id;
  return key ? `ui/gear/${key}` : `ui/gear_${item?.slot || 'blade'}`;
}

export function skillIcon(id, branch) {
  const key = `${id}_${branch === 'b' ? 'b' : 'a'}`;
  return SKILL_ART[key] || `ui/skill/${key}`;
}

export function trainNeed(level) {
  if (level >= TRAIN_MAX) return 0;
  return 20 + Math.max(0, level) * 8;
}

export function trainLevel(account, id) {
  return Math.max(0, Math.min(TRAIN_MAX, account.train?.[id]?.level || 0));
}

export function skillOffer(level) {
  if (level >= SKILL_MAX) return null;
  return SKILL_COST[level + 1] || null;
}

function lerp(a, b, level) {
  const t = (Math.max(1, Math.min(SKILL_MAX, level || 1)) - 1) / (SKILL_MAX - 1);
  return a + (b - a) * t;
}

export function skillState(account, id) {
  const raw = account.skill?.[id] || {};
  const branch = raw.branch === 'b' ? 'b' : 'a';
  const level = Math.max(1, Math.min(SKILL_MAX, raw[branch] || 1));
  return { branch, level, a: Math.max(1, Math.min(SKILL_MAX, raw.a || 1)), b: Math.max(1, Math.min(SKILL_MAX, raw.b || 1)) };
}

export function skillPower(id, branch, level) {
  const lv = Math.max(1, Math.min(SKILL_MAX, level || 1));
  if (id === 'knight' && branch === 'a') return { guard: lerp(1.6, 2.4, lv), reduce: lerp(0.16, 0.28, lv) };
  if (id === 'knight') return { radius: lerp(40, 56, lv), ratio: lerp(0.45, 0.7, lv) };
  if (id === 'archer' && branch === 'a') return { bonus: lerp(0.4, 0.7, lv) };
  if (id === 'archer') return { ratio: lerp(0.4, 0.7, lv) };
  if (id === 'spear' && branch === 'a') return { range: lerp(8, 16, lv) };
  if (id === 'spear') return { stun: lerp(0.25, 0.55, lv) };
  if (id === 'assassin' && branch === 'a') return { bonus: lerp(0.6, 1.1, lv) };
  if (id === 'assassin') return { cd: lerp(0.7, 0.45, lv) };
  if (id === 'crossbow' && branch === 'a') return { flat: lerp(3, 8, lv) };
  if (id === 'crossbow') return { radius: lerp(32, 52, lv), ratio: lerp(0.35, 0.6, lv) };
  if (id === 'priest' && branch === 'a') return { heal: lerp(16, 24, lv) };
  if (id === 'priest') return { self: lerp(4, 10, lv) };
  if (id === 'warlock' && branch === 'a') return { splash: lerp(8, 14, lv) };
  if (id === 'warlock') return { radius: lerp(84, 112, lv) };
  if (id === 'banner' && branch === 'a') return { haste: lerp(0.08, 0.16, lv) };
  if (id === 'banner') return { cover: lerp(0.08, 0.16, lv) };
  if (id === 'lion' && branch === 'a') return { bonus: lerp(0.25, 0.5, lv) };
  if (id === 'lion') return { radius: lerp(42, 58, lv), ratio: lerp(0.4, 0.65, lv) };
  if (id === 'bird' && branch === 'a') return { flat: lerp(2, 6, lv) };
  if (id === 'bird') return { ratio: lerp(0.35, 0.65, lv) };
  if (id === 'hound' && branch === 'a') return { resist: lerp(0.1, 0.2, lv) };
  if (id === 'hound') return { stun: lerp(0.2, 0.45, lv) };
  if (id === 'chemist' && branch === 'a') return { heal: lerp(12, 20, lv) };
  if (id === 'chemist') return { radius: lerp(48, 72, lv), splash: lerp(6, 11, lv) };
  return {};
}

export function skillText(id, branch, level) {
  const spec = SKILLS[id]?.[branch];
  if (!spec) return '';
  return spec.text(skillPower(id, branch, level));
}

export function talentRank(account, line) {
  return account.talents?.[line] || 0;
}

export function gateCap(account, reinforced = false) {
  let extra = (account.wallHp || 0) * 8;
  const gate = talentRank(account, 'gate');
  if (gate >= 1) extra += 8;
  if (gate >= 2) extra += 8;
  if (gate >= 4) extra += 12;
  if (reinforced) extra += 40;
  return GATE_BASE + extra;
}

export function recoverSeconds(account, chapterId) {
  let time = Math.max(5, 10 - (account.medic || 0));
  if (talentRank(account, 'gate') >= 5) time -= 0.5;
  const extra = chapterOf(chapterId || 1).recoverPlus || 0;
  time += extra;
  return Math.max(4.5, time);
}

export function repairAmount(account) {
  return REPAIR_HP + (talentRank(account, 'gate') >= 3 ? 10 : 0);
}

export function openingBag(account) {
  const gate = talentRank(account, 'gate');
  const food = talentRank(account, 'food');
  return {
    wood: START_WOOD + (account.wallWood || 0) + (gate >= 6 ? 4 : 0),
    food: START_FOOD + (food >= 1 ? 2 : 0),
    gold: START_GOLD + (food >= 3 ? 4 : 0),
  };
}

export function killGold(account) {
  return 1 + (talentRank(account, 'food') >= 2 ? 1 : 0);
}

export function stipendAmount(account) {
  return 40 + (talentRank(account, 'food') >= 6 ? 20 : 0);
}

export function patrolPerHour(account, clearedN) {
  const base = 8 + clearedN * 2;
  return talentRank(account, 'food') >= 4 ? base * 1.1 : base;
}

export function sweepBonus(account) {
  return talentRank(account, 'food') >= 5 ? 1.1 : 1;
}

export function critOf(account) {
  const edge = talentRank(account, 'edge');
  return {
    chance: edge >= 3 ? 0.03 : 0,
    mul: 1.5 + (edge >= 5 ? 0.1 : 0),
  };
}

export function damageTalent(account) {
  const edge = talentRank(account, 'edge');
  let bonus = 0;
  if (edge >= 1) bonus += 0.02;
  if (edge >= 2) bonus += 0.02;
  if (edge >= 4) bonus += 0.03;
  return 1 + bonus;
}

export function sightOf(account, chapterId) {
  const chapter = chapterOf(chapterId);
  const base = chapter.sight || 1;
  const extra = talentRank(account, 'edge') >= 6 ? 1.1 : 1;
  return base * extra;
}

/** 进局先乘修为、星级、培养和装备，局内喂粮再乘等级。 */
export function heroKit(account, id) {
  const spec = HEROES[id];
  const star = account.stars?.[id] || 0;
  const train = trainLevel(account, id);
  const mul = masteryMul(account.mastery || 0) * (1 + star * 0.05) * (1 + train * 0.02);
  const worn = account.gear?.worn?.[id] || {};
  const unit = spec.damage * mul * (1 + gearPct(worn.blade)) * damageTalent(account);
  const maxHp = Math.max(1, Math.round(spec.hp * mul * (1 + gearPct(worn.armor))));
  const skill = skillState(account, id);
  const power = skillPower(id, skill.branch, skill.level);
  const range = spec.range + (id === 'spear' && skill.branch === 'a' ? power.range : 0);
  const skillResist = id === 'hound' && skill.branch === 'a' ? (power.resist || 0) : 0;
  const intervalMul = Math.max(0.5, 1 - gearPct(worn.trinket));
  return {
    unit,
    maxHp,
    atkGrowth: growthOf(id).atk,
    hpGrowth: growthOf(id).hp,
    range,
    star,
    train,
    flat: (id === 'crossbow' || id === 'bird') && skill.branch === 'a' ? Math.round(power.flat) : 0,
    branch: skill.branch,
    skillLv: skill.level,
    power,
    crit: worn.blade?.rarity === 'legend' ? 0.04 : 0,
    resist: (worn.armor?.rarity === 'legend' ? 0.06 : 0) + skillResist,
    intervalMul: intervalMul * (worn.trinket?.rarity === 'legend' ? 0.96 : 1),
  };
}

/** 局内喂粮每级成长：atk 攻击成长、hp 生命成长（每级百分比），按定位差异化。 */
const LEVEL_GROWTH = {
  knight:    { atk: 0.16, hp: 0.16 },
  archer:    { atk: 0.20, hp: 0.09 },
  spear:     { atk: 0.18, hp: 0.12 },
  assassin:  { atk: 0.22, hp: 0.09 },
  crossbow:  { atk: 0.20, hp: 0.09 },
  priest:    { atk: 0.10, hp: 0.12 },
  warlock:   { atk: 0.18, hp: 0.09 },
  banner:    { atk: 0.10, hp: 0.12 },
  lion:      { atk: 0.15, hp: 0.16 },
  bird:      { atk: 0.20, hp: 0.08 },
  hound:     { atk: 0.15, hp: 0.15 },
  chemist:   { atk: 0.14, hp: 0.10 },
};
const growthOf = (id) => LEVEL_GROWTH[id] || { atk: 0.2, hp: 0.1 };

export function levelDamage(kit, level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level || 1));
  const atkGrowth = kit.atkGrowth ?? 0.2;
  return Math.round(kit.unit * (1 + (lv - 1) * atkGrowth)) + (kit.flat || 0);
}

export function levelHp(kit, level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level || 1));
  const hpGrowth = kit.hpGrowth ?? 0.1;
  return Math.max(1, Math.round(kit.maxHp * (1 + (lv - 1) * hpGrowth)));
}

export function stageHpMul(n) {
  const stage = Math.max(1, n);
  return 1
    + 0.07 * (stage - 1)
    + 0.08 * Math.max(0, stage - 5)
    + 0.05 * Math.max(0, stage - 10)
    + 0.06 * Math.max(0, stage - 15)
    + 0.05 * Math.max(0, stage - 20)
    + 0.04 * Math.max(0, stage - 25);
}

export function stageDmgMul(n) {
  const stage = Math.max(1, n);
  return 1 + 0.05 * (stage - 1) + 0.03 * Math.max(0, stage - 10);
}

export function stageCountMul(n) {
  return 1 + 0.05 * (Math.max(1, n) - 1);
}

export function suggestPower(account) {
  let total = (account.wallHp || 0) * 2;
  for (const id of account.deployed || START_DEPLOYED) {
    const kit = heroKit(account, id);
    const spec = HEROES[id];
    if (!spec) continue;
    const dps = (kit.unit + (kit.flat || 0)) / Math.max(0.2, spec.interval * (kit.intervalMul || 1));
    total += dps * 4 + kit.maxHp * 0.6;
  }
  return Math.round(total);
}

export function highestCleared(account) {
  let best = 0;
  for (const stage of STAGES) {
    if ((account.stages?.[stage.id]?.normal || 0) >= 1 && stage.n > best) best = stage.n;
  }
  return best;
}

export function isStageOpen(account, id) {
  const stage = stageById(id);
  if (stage.n === 1) return true;
  const prev = stageByN(stage.n - 1);
  return !!prev && (account.stages?.[prev.id]?.normal || 0) >= 1;
}

export function chapterStars(account, chapter, hard) {
  let total = 0;
  for (let i = 1; i <= 5; i += 1) {
    const rec = account.stages?.[`${chapter}-${i}`];
    total += rec ? (hard ? rec.hard : rec.normal) : 0;
  }
  return total;
}

export function starQuota(chapter) {
  if (chapter <= 1) return 1;
  if (chapter === 2) return 2;
  return 3;
}

export function starNotes(chapter, hard) {
  const ratio = hard ? '40%' : '50%';
  return [
    '守住这一关的全部夜',
    `收兵时城门血量仍达到上限的 ${ratio}`,
    `这一关里英雄被扶回不超过 ${starQuota(chapter)} 次`,
  ];
}

export function payoutCoins({
  n, nights, kills, full, firstClear, sweepMul = 1,
}) {
  const stageMul = 1 + 0.05 * (n - 1);
  const killPart = kills * 2;
  let coins = (8 + nights * 6 + killPart) * stageMul;
  if (full) coins *= 1.25;
  if (firstClear) coins *= 1.5;
  coins *= sweepMul;
  return Math.round(coins);
}

export function endlessReward(nights) {
  const n = Math.max(0, Math.min(20, nights));
  return { coins: n * 12, teeth: Math.floor(n / 4), scored: nights };
}

export function scaledCount(base, n, deployed, relief) {
  let count = Math.max(1, Math.round(base * stageCountMul(n)));
  const extra = Math.max(0, deployed - 3);
  if (extra) count = Math.max(1, Math.round(count * (1 + 0.2 * extra)));
  if (relief) count = Math.max(1, Math.round(count * 0.9));
  return count;
}

export function nightScript(stage, nightIndex, mods) {
  const endless = !!mods.endless;
  const plan = NIGHTS[endless ? Math.min(nightIndex, NIGHTS.length - 1) : nightIndex];
  if (!plan) return [];
  const nightCount = mods.nightCount || stage.nightCount;
  const n = endless ? 1 : stage.n;
  const intervalScale = mods.intervalScale || 1;
  const spawns = [];
  const pushWave = (wave, waveIndex) => {
    const count = scaledCount(wave.count, n, mods.deployed || 1, mods.relief);
    const every = wave.every * intervalScale;
    const offset = waveIndex * every * 0.37;
    for (let i = 0; i < count; i += 1) {
      spawns.push({ kind: wave.kind, at: 0.6 + offset + i * every });
    }
  };
  plan.waves.forEach(pushWave);
  const extraKind = !endless && chapterOf(stage.chapter).extra;
  const extra = extraKind ? (CHAPTER_EXTRA[extraKind] || [])[Math.min(nightIndex, 7)] : null;
  if (extra) extra.forEach((wave, waveIndex) => pushWave(wave, plan.waves.length + waveIndex));
  let kingAt = plan.kingAt ?? null;
  const last = !endless && nightIndex === nightCount - 1;
  if (kingAt == null && last && stage.boss) kingAt = 2.5;
  if (kingAt != null) {
    const boss = CHAPTER_BOSS[stage.chapter] || 'king';
    spawns.push({ kind: endless ? 'king' : boss, at: kingAt, king: true });
  }
  spawns.sort((a, b) => a.at - b.at);
  return spawns;
}

export function scriptedKills(stage, deployed) {
  let kills = 0;
  let kings = 0;
  for (let i = 0; i < stage.nightCount; i += 1) {
    const spawns = nightScript(stage, i, { deployed, relief: false, endless: false, intervalScale: 1 });
    kills += spawns.length;
    kings += spawns.filter((item) => ENEMIES[item.kind]?.boss || item.kind === 'king').length;
  }
  return { kills, kings };
}

export function enemyBlueprint(kind, stage, mods) {
  const base = ENEMIES[kind];
  const n = mods.endless ? 1 : stage.n;
  let hpMul = stageHpMul(n);
  let dmgMul = stageDmgMul(n);
  if (mods.hard) {
    hpMul *= 1.65;
    dmgMul *= 1.35;
  }
  if (stage.chapter === 2) {
    hpMul *= 1.12;
    dmgMul *= 1.06;
  }
  if (stage.chapter === 3) {
    hpMul *= 1.16;
    dmgMul *= 1.08;
  }
  if (stage.chapter === 5) {
    hpMul *= 1.18;
    dmgMul *= 1.1;
  }
  if (stage.chapter === 6) {
    hpMul *= 1.22;
    dmgMul *= 1.12;
  }
  if (mods.thick && (kind === 'beast' || kind === 'giant' || kind === 'tauren' || kind === 'abom' || kind === 'treant')) hpMul *= 1.22;
  if (mods.dailyThick) hpMul *= 1.3;
  if (mods.endlessMul) hpMul *= mods.endlessMul;
  const chapter = chapterOf(stage.chapter);
  let speed = base.speed;
  if (chapter.fast && kind === 'fast') speed *= 1.1;
  return {
    hp: Math.max(1, Math.round(base.hp * hpMul)),
    bite: Math.max(1, Math.round(base.bite * dmgMul)),
    chew: Math.max(1, Math.round(base.chew * dmgMul)),
    speed,
    interval: base.interval * (mods.intervalScale || 1),
  };
}

export function endlessHpMul(nightIndex) {
  if (nightIndex < 8) return 1;
  return 1.1 ** (nightIndex - 7);
}

export function workCost(kind, level) {
  const spec = WORKS[kind];
  if (level <= 1) return { ...spec.place };
  if (kind === 'barricade') return level === 2 ? { wood: 6 } : { wood: 8 };
  const mul = level === 2 ? 1 : 2;
  return {
    wood: (spec.place.wood || 0) * mul,
    gold: (spec.place.gold || 0) * mul,
  };
}

export function workStats(kind, level) {
  const spec = WORKS[kind];
  const lv = Math.max(1, Math.min(3, level));
  if (kind === 'barricade') return { hp: spec.hp[lv - 1] };
  if (kind === 'arrow' || kind === 'spear') return { damage: spec.damage[lv - 1], interval: spec.interval, range: spec.range };
  if (kind === 'frost') return { damage: spec.damage[lv - 1], interval: spec.interval, range: spec.range, slow: spec.slow };
  if (kind === 'drum') return { damage: 0, interval: spec.interval, range: spec.range, haste: spec.haste[lv - 1] };
  return { damage: spec.damage[lv - 1], interval: spec.interval, radius: spec.radius };
}

export function workBlurb(kind, level) {
  const stat = workStats(kind, level);
  if (kind === 'barricade') return `挡住这一侧。血量 ${stat.hp}`;
  if (kind === 'arrow') return `射这一侧最近的敌人。伤害 ${stat.damage}`;
  if (kind === 'spear') return `重矛打这一侧。伤害 ${stat.damage}`;
  if (kind === 'frost') return `打这一侧并减速。伤害 ${stat.damage}`;
  if (kind === 'drum') return `这一侧英雄出手加快 ${Math.round((stat.haste || 0) * 100)}%`;
  return `向前泼一滩。伤害 ${stat.damage}`;
}

export function canPay(pocket, cost) {
  if (!cost) return true;
  return (pocket.wood || 0) >= (cost.wood || 0)
    && (pocket.food || 0) >= (cost.food || 0)
    && (pocket.gold || 0) >= (cost.gold || 0);
}

export function shortText(pocket, cost) {
  const parts = [];
  if ((cost.wood || 0) > (pocket.wood || 0)) parts.push(`${cost.wood - pocket.wood} 木`);
  if ((cost.food || 0) > (pocket.food || 0)) parts.push(`${cost.food - pocket.food} 粮`);
  if ((cost.gold || 0) > (pocket.gold || 0)) parts.push(`${cost.gold - pocket.gold} 金`);
  return parts.length ? `还差 ${parts.join('、')}` : '';
}

export function costText(cost) {
  if (!cost) return '';
  const parts = [];
  if (cost.wood) parts.push(`${cost.wood} 木`);
  if (cost.food) parts.push(`${cost.food} 粮`);
  if (cost.gold) parts.push(`${cost.gold} 金`);
  if (cost.coins) parts.push(`${cost.coins} 币`);
  if (cost.teeth) parts.push(`${cost.teeth} 牙`);
  if (cost.shard) parts.push(`${cost.shard} 碎片`);
  return parts.join('+');
}

export function pay(pocket, cost) {
  pocket.wood = (pocket.wood || 0) - (cost.wood || 0);
  pocket.food = (pocket.food || 0) - (cost.food || 0);
  pocket.gold = (pocket.gold || 0) - (cost.gold || 0);
}

export function feedPreview(id, level) {
  const spec = HEROES[id];
  const from = Math.round(spec.damage * (1 + (level - 1) * 0.2));
  const to = Math.round(spec.damage * (1 + level * 0.2));
  return { from, to, cost: FOOD_COST };
}

export function nextOpenStage(account) {
  for (const stage of STAGES) {
    if (isStageOpen(account, stage.id) && (account.stages?.[stage.id]?.normal || 0) < 1) return stage;
  }
  return [...STAGES].reverse().find((stage) => isStageOpen(account, stage.id)) || STAGES[0];
}

export function nextStageAfter(stageId) {
  const index = STAGES.findIndex((stage) => stage.id === stageId);
  return index >= 0 ? STAGES[index + 1] || null : null;
}

export function dailyMod(key) {
  const mods = ['fast', 'thick', 'short'];
  return mods[hashString(key) % mods.length];
}

export function unlockedFeature(account, feature) {
  const n = highestCleared(account);
  if (feature === 'codex') return n >= 1;
  if (feature === 'patrol') return n >= 3;
  if (feature === 'sweep' || feature === 'daily3' || feature === 'stall') return n >= 5;
  if (feature === 'talent' || feature === 'daily') return n >= 6;
  if (feature === 'gear') return n >= 1;
  if (feature === 'hard') return n >= 10;
  if (feature === 'endless') return n >= 30;
  return false;
}

export function failTip(account) {
  if ((account.wallHp || 0) < wallCap(account)) return '耐久再升 1 级，城门 +8';
  if ((account.mastery || 0) < 30) return '修为再升 1 级，血和伤害更高';
  if (account.owned.length < HERO_IDS.length) return '招募里还能再抽到一位';
  if ((account.medic || 0) < 5) return '城卫再升 1 级，扶回更快';
  return '换一套上场的人再试';
}

export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function staminaWait(account, now) {
  if ((account.stamina || 0) >= STAMINA_MAX) return 0;
  const left = STAMINA_MS_SAFE(account, now);
  return left;
}

function STAMINA_MS_SAFE(account, now) {
  const step = 20 * 60 * 1000;
  const elapsed = Math.max(0, now - (account.staminaAt || now));
  return Math.max(0, step - (elapsed % step));
}

export { FOOD_COST, REPAIR_WOOD, MAX_LEVEL, CHAPTERS, HERO_IDS, stageById };
