/**
 * 数值梯度检查（不替代真人实测）：
 *  - 遍历 30 关，核对敌人血量/咬门伤害/数量区间无 NaN、无负值、无 0；
 *  - 对比裸队与满养成队的建议战力，输出梯度表供人工判断曲线；
 *  - 核对困难倍率、无尽血量增长、首通币产出区间；
 *  - 核对招募保底与碎片解锁闭环。
 * 运行：node src/self-test/balanceCheck.mjs
 */
import {
  ENEMIES,
  HEROES,
  HERO_IDS,
  MONSTER_DEFENSE,
  STAGES,
  UNLOCK_SHARDS,
  RECRUIT_PITY,
} from '../game/config.js';
import {
  createAccount,
  normalizeAccount,
  paidRecruit,
  unlockHero,
} from '../game/account.js';
import {
  enemyBlueprint,
  endlessHpMul,
  heroKit,
  nightScript,
  payoutCoins,
  stageById,
  suggestPower,
} from '../game/stats.js';

function assert(cond, message) {
  if (!cond) throw new Error(`[balance] ${message}`);
}
function finitePositive(value, label) {
  assert(Number.isFinite(value) && value > 0, `${label} 必须为正数，实际 ${value}`);
}

const now = Date.parse('2026-12-19T04:00:00Z');
const bare = createAccount(now);

/** 满养成对照组：修为 30、五星、培养 20、天赋满、传说 +5 三件套。 */
const built = createAccount(now);
built.mastery = 30;
built.talents = { edge: 6, gate: 6, food: 6 };
for (const id of HERO_IDS) {
  built.stars[id] = 5;
  built.train[id] = { level: 20, exp: 0 };
  built.gear.worn[id] = {
    blade: { id: 1, slot: 'blade', rarity: 'legend', plus: 5, key: 'iron_sword' },
    armor: { id: 2, slot: 'armor', rarity: 'legend', plus: 5, key: 'iron_plate' },
    trinket: { id: 3, slot: 'trinket', rarity: 'legend', plus: 5, key: 'swift_ring' },
  };
}

const rows = [];

for (const stage of STAGES) {
  const spawns = [];
  for (let i = 0; i < stage.nightCount; i += 1) {
    spawns.push(...nightScript(stage, i, { deployed: 3, relief: false, endless: false, intervalScale: 1, nightCount: stage.nightCount }));
  }
  assert(spawns.length > 0, `${stage.id} 没有敌人波次`);

  let minHp = Infinity;
  let maxHp = 0;
  let maxBite = 0;
  let bossHp = 0;
  const kinds = new Set();

  for (const spawn of spawns) {
    kinds.add(spawn.kind);
    const bp = enemyBlueprint(spawn.kind, stage, { hard: false });
    finitePositive(bp.hp, `${stage.id} ${spawn.kind} 血量`);
    finitePositive(bp.bite, `${stage.id} ${spawn.kind} 咬击`);
    finitePositive(bp.chew, `${stage.id} ${spawn.kind} 啃门`);
    minHp = Math.min(minHp, bp.hp);
    maxHp = Math.max(maxHp, bp.hp);
    maxBite = Math.max(maxBite, bp.bite);
    if (ENEMIES[spawn.kind]?.boss || spawn.kind === 'king') bossHp = Math.max(bossHp, bp.hp);
  }

  const coins = payoutCoins({ n: stage.n, nights: stage.nightCount, kills: spawns.length, full: true, firstClear: true });
  finitePositive(coins, `${stage.id} 首通币`);

  rows.push({
    关: stage.id,
    夜: stage.nightCount,
    敌种: kinds.size,
    怪血: `${minHp}-${maxHp}`,
    王血: bossHp || '-',
    裸队战力: suggestPower(bare),
    满队战力: suggestPower(built),
    首通币: coins,
  });

  if (bossHp > 0) assert(bossHp >= maxHp * 0.9, `${stage.id} 首领血量应不低于普通怪`);
}

// 元素偏好：每只怪物都有抗性/弱点配置；远程酸喷兽编入第 2 章波次。
for (const kind of Object.keys(ENEMIES)) {
  assert(MONSTER_DEFENSE[kind], `${kind} 缺元素偏好配置`);
}
const ch2 = stageById('2-1');
const ch2Script = nightScript(ch2, 0, { deployed: 3, relief: false, endless: false, intervalScale: 1 });
assert(ch2Script.some((s) => s.kind === 'spitter'), '第 2 章第一夜应出现远程酸喷兽');

// 困难倍率：同关同怪，血量应显著高于普通，咬击/啃门也更高。
const sample = stageById('3-3');
for (const kind of ['beast', 'giant', 'king']) {
  const normal = enemyBlueprint(kind, sample, { hard: false });
  const hard = enemyBlueprint(kind, sample, { hard: true });
  assert(hard.hp >= normal.hp * 1.5, `困难 ${kind} 血量倍率不足`);
  assert(hard.bite >= normal.bite * 1.2, `困难 ${kind} 伤害倍率不足`);
}

// 无尽血量增长：单调不减，第 15 夜倍率仍在可控区间。
let prevMul = 1;
for (let night = 1; night <= 15; night += 1) {
  const mul = endlessHpMul(night);
  assert(mul >= prevMul, `无尽第 ${night} 夜血量倍率倒退`);
  prevMul = mul;
}
assert(prevMul < 8, `无尽 15 夜血量倍率 ${prevMul} 过高`);

// 招募保底：新档灌币连抽，保底计数器不越界；碎片可解锁英雄。
const gacha = createAccount(now);
gacha.bank = 100000;
for (let i = 0; i < RECRUIT_PITY + 2 && gacha.owned.length < HERO_IDS.length; i += 1) {
  const before = gacha.owned.length;
  const res = paidRecruit(gacha, Math.random);
  if (!res.ok) break;
  if (gacha.owned.length > before) gacha.pity = 0;
}
assert(gacha.pity >= 0 && gacha.pity <= RECRUIT_PITY, '保底计数器越界');

// 连抽过程中保底计数不越界；出新手英雄后清零。
const pityCase = createAccount(now);
pityCase.bank = 100000;
for (let i = 0; i < RECRUIT_PITY + 2; i += 1) {
  const res = paidRecruit(pityCase, Math.random);
  if (!res.ok) break;
}
assert(pityCase.pity >= 0 && pityCase.pity <= RECRUIT_PITY, '保底计数器越界');

// 确定性验证：保底阈值时强制从未拥有池抽取，出新手英雄后计数清零。
const pityHit = createAccount(now);
pityHit.bank = 100000;
pityHit.pity = RECRUIT_PITY - 1;
const freshFirst = HERO_IDS.find((id) => !pityHit.owned.includes(id));
const hitRes = paidRecruit(pityHit, () => 0);
assert(hitRes.ok, '保底抽应可执行');
assert(pityHit.owned.includes(freshFirst), `保底应出未拥有 ${freshFirst}`);
assert(pityHit.pity === 0, '出新手英雄后保底计数清零');

const unlockable = HERO_IDS.find((id) => !gacha.owned.includes(id));
gacha.shards[unlockable] = UNLOCK_SHARDS;
const unlock = unlockHero(gacha, unlockable);
assert(unlock.ok, '碎片攒够应能解锁英雄');
assert(gacha.owned.includes(unlockable), '解锁后应进入名册');
const again = unlockHero(gacha, unlockable);
assert(!again.ok, '已拥有不能重复解锁');

// 旧档归一化补齐 pity 字段。
const legacy = normalizeAccount({ owned: ['knight', 'archer', 'priest'], bank: 0 }, now);
assert(legacy.pity === 0, '旧档 pity 应补齐为 0');

console.table(rows);
console.log(`\n无尽 15 夜血量倍率: ${endlessHpMul(15).toFixed(2)}`);
console.log(`裸队 ${rows[0]['裸队战力']} → 满队 ${rows[rows.length - 1]['满队战力']}；关卡数 ${STAGES.length}`);
console.log('balance check ok');
