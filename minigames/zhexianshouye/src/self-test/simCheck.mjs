import { CHAPTERS, DEFENSE_Y, ENEMIES, HEROES, HERO_IDS, HERO_SPACE, RECRUIT_AD_MAX, RECRUIT_COST, RECRUIT_TEN_COST, STAGES, STAMINA_MAX, TECH, WORKS } from '../game/config.js';
import {
  createAccount,
  paidRecruit,
  paidRecruitTen,
  videoRecruit,
  normalizeAccount,
  raiseStar,
  reliefFor,
  setSkillBranch,
  settleBattle,
  spendStamina,
  stallRefresh,
  stallShard,
  sweepStage,
  toggleDeploy,
  upgradeMastery,
  upgradeSkill,
  upgradeWall,
  upgradeWallWood,
  upgradeWallDawn,
  upgradeWallFood,
} from '../game/account.js';
import { grant } from '../game/rewards.js';
import {
  createBattle,
  feedHero,
  instantSortie,
  placeWork,
  repairGate,
  roguePick,
  startNight,
  step,
} from '../game/sim.js';
import { rollOptions } from '../game/rogue.js';
import { gearStatText, levelDamage, levelHp, masteryMul, heroKit, nightScript, nextStageAfter, recoverSeconds, trainNeed, unlockedFeature, wallCap } from '../game/stats.js';
import { refreshKits } from '../game/sim.js';

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const now = Date.parse('2026-12-19T04:00:00Z');
const account = createAccount(now);
assert(account.owned.join() === 'knight,archer,priest', '新档拥有三人');
assert(account.deployed.join() === 'knight,archer,priest', '默认上场三人');
assert(masteryMul(30) > 1.89 && masteryMul(30) < 1.91, '30 级修为大约 +90%');

const bare = heroKit(account, 'knight');
assert(levelDamage(bare, 1) === 12, '骑士 1 级攻击 12');
assert(levelDamage(bare, 2) === 14, '骑士 2 级攻击 14');
assert(levelDamage(bare, 3) === 16, '骑士 3 级攻击 16');
assert(levelDamage(bare, 4) === 18, '骑士 4 级攻击 18');
assert(levelDamage(bare, 5) === 20, '骑士 5 级攻击 20');
assert(levelHp(bare, 1) === 80, '骑士 1 级生命 80');
assert(levelHp(bare, 2) === 93, '骑士 2 级生命 93');
assert(levelHp(bare, 5) === 131, '骑士 5 级生命 131');

// 输出型弓手攻高成长、血薄成长；辅助祭司攻低，成长方向与定位匹配
const archer = heroKit(account, 'archer');
assert(levelDamage(archer, 5) / archer.unit > levelDamage(bare, 5) / bare.unit, '弓手攻击成长倍数高于骑士');
assert(levelHp(archer, 5) < levelHp(bare, 5), '弓手 5 级生命低于骑士');
const priest = heroKit(account, 'priest');
assert(priest.atkGrowth < bare.atkGrowth, '祭司攻击成长低于骑士');

account.deployed = ['knight'];
const battle = createBattle({ account, stageId: '1-1', seed: 3 });
assert(battle.wood === 8 && battle.food === 6 && battle.gold === 20, '开局资源');
assert(battle.heroes.length === 1 && battle.heroes[0].postX === 195, '单人站在前排中间');
assert(feedHero(battle, 'knight').ok === true, '粮够就能培养');
assert(battle.food === 4 && battle.levels.knight === 2, '培养扣 2 粮并升到 2 级');
assert(battle.heroes[0].damage === 14, '场上伤害跟着升');
assert(feedHero(battle, 'knight').ok === true, '同一天可以继续培养');
battle.food = 0;
assert(feedHero(battle, 'knight').ok === false, '粮不够不能培养');
assert(startNight(battle) === true, '可以入夜');
assert(battle.queue.filter((item) => item.kind === 'beast').length === 6, '第一夜 6 只野兽');

const leash = createBattle({ account, stageId: '1-1', seed: 1 });
startNight(leash);
leash.queue = [{ kind: 'beast', at: 999, x: 195 }];
leash.enemies = [];
const knight = leash.heroes[0];
knight.x = knight.postX;
knight.y = knight.postY;
leash.enemies.push({
  id: 99, kind: 'beast', hp: 24, maxHp: 24, bite: 6, chew: 6, speed: 34,
  interval: 0.8, x: knight.postX, y: 120, cd: 1, stun: 0, rewarded: false,
});
for (let i = 0; i < 40; i += 1) step(leash, 0.05);
assert(knight.y > knight.postY - 100, '不追出桩前方那段距离');
assert(knight.focus === 0, '防线外的怪先不管');

const grudge = createBattle({ account, stageId: '1-1', seed: 1 });
startNight(grudge);
grudge.queue = [];
const gKnight = grudge.heroes[0];
gKnight.x = gKnight.postX;
gKnight.y = gKnight.postY;
grudge.enemies.push({
  id: 77, kind: 'spitter', hp: 40, maxHp: 40, bite: 5, chew: 5, speed: 0,
  interval: 1.5, x: gKnight.postX, y: 400, cd: 0, stun: 0, rewarded: false,
  ranged: true, rangedRange: 92,
});
for (let t = 0; t < 2; t += 0.05) step(grudge, 0.05);
assert(gKnight.focus === 77 || gKnight.grudge === 77, '被远程怪攻击后骑士锁定攻击者');
assert(gKnight.y < gKnight.postY - 24, '骑士追出桩前靠近攻击者');

const roamAcc = createAccount(now);
roamAcc.deployed = ['archer'];
const roam = createBattle({ account: roamAcc, stageId: '1-1', seed: 1 });
startNight(roam);
roam.queue = [];
const rArcher = roam.heroes[0];
rArcher.x = rArcher.postX;
rArcher.y = rArcher.postY;
roam.enemies.push({
  id: 81, kind: 'spitter', hp: 40, maxHp: 40, bite: 5, chew: 5, speed: 26,
  interval: 1.5, x: rArcher.postX, y: 300, cd: 1, stun: 0, rewarded: false,
  ranged: true, rangedRange: 92,
});
roam.enemies.push({
  id: 82, kind: 'giant', hp: 300, maxHp: 300, bite: 10, chew: 10, speed: 22,
  interval: 1.0, x: 120, y: 360, cd: 1, stun: 0, rewarded: false,
});
for (let t = 0; t < 2; t += 0.05) step(roam, 0.05);
const roamSpitter = roam.enemies.find((e) => e.kind === 'spitter');
assert(rArcher.focus === 81, '后排弓手把外线喷兽当目标并前压靠近');
assert(roamSpitter && roamSpitter.hp < 40, '弓手进入射程后点掉喷兽');
assert(Array.isArray(roam.projectiles), '局内维护投射物队列');

const rogueAcc = createAccount(now);
const rogue = createBattle({ account: rogueAcc, stageId: '1-1', seed: 5 });
rogue.rogueOffers = rollOptions(rogue, rogue.rng);
assert(rogue.rogueOffers.length === 4, '抽 4 张强化候选');
const roguePickCard = rogue.rogueOffers[0];
const rogueHero = rogue.heroes.find((h) => h.id === roguePickCard.heroId);
const dmgBefore = rogueHero.damage;
roguePick(rogue, roguePickCard);
assert(rogue.rogueOffers === null, '默认上限 1，选满后遮罩立即关闭');
assert(rogue.roguePicked === 1, '记录已选 1 张');
const rogueHeroAfter = rogue.heroes.find((h) => h.id === roguePickCard.heroId);
assert(rogueHeroAfter.damage >= dmgBefore, '选牌后面板不低于原值');
assert(Array.isArray(rogue.rogue[roguePickCard.heroId]), '记录已得强化牌');

// 看广告解锁第二张：可选 2 张，选满才关闭遮罩
rogue.rogueOffers = rollOptions(rogue, rogue.rng);
rogue.roguePick2 = true;
rogue.roguePicked = 0;
roguePick(rogue, rogue.rogueOffers[0]);
assert(rogue.rogueOffers.length === 3, '解锁二选后第一张不关闭遮罩');
roguePick(rogue, rogue.rogueOffers[0]);
assert(rogue.rogueOffers === null, '选满 2 张后遮罩关闭');
assert(rogue.roguePicked === 2, '记录已选 2 张');

function foe(id, x, y, hp = 80) {
  return {
    id, kind: 'beast', hp, maxHp: hp, bite: 6, chew: 6, speed: 0,
    interval: 0.8, x, y, cd: 9, stun: 0, rewarded: false,
  };
}

function hold(state, hero) {
  hero.x = hero.postX;
  hero.y = hero.postY;
  hero.cd = 0;
}

const lineShot = createAccount(now);
lineShot.deployed = ['archer'];
const shot = createBattle({ account: lineShot, stageId: '1-1', seed: 1 });
startNight(shot);
shot.queue = [];
shot.enemies = [foe(7, 36, DEFENSE_Y + 8)];
hold(shot, shot.heroes[0]);
const shotGap = Math.hypot(shot.heroes[0].x - 36, shot.heroes[0].y - (DEFENSE_Y + 8));
assert(shotGap > HEROES.archer.range, '这只怪超出弓手自己的射程');
step(shot, 0.05);
const gapAfter = Math.hypot(shot.heroes[0].x - 36, shot.heroes[0].y - (DEFENSE_Y + 8));
assert(gapAfter < shotGap, '怪超出射程时弓手主动上前靠近');
for (let t = 0; t < 2.5; t += 0.05) step(shot, 0.05);
assert(shot.enemies[0].hp < 80, '进入射程后弓手开火');

const outside = createBattle({ account: lineShot, stageId: '1-1', seed: 1 });
startNight(outside);
outside.queue = [];
outside.enemies = [foe(8, 195, DEFENSE_Y - 6)];
hold(outside, outside.heroes[0]);
step(outside, 0.05);
assert(outside.enemies[0].hp === 80 && outside.heroes[0].focus === 0, '还没过线的怪远程也不打');

const care = createAccount(now);
care.owned.push('spear', 'assassin', 'banner');
care.deployed = ['knight', 'spear', 'assassin', 'priest', 'archer', 'banner'];
const aid = createBattle({ account: care, stageId: '1-1', seed: 1 });
startNight(aid);
aid.queue = [];
aid.enemies = [];
const watched = aid.heroes.find((hero) => hero.id === 'assassin');
const healer = aid.heroes.find((hero) => hero.id === 'priest');
const flag = aid.heroes.find((hero) => hero.id === 'banner');
for (const hero of aid.heroes) hold(aid, hero);
const apart = Math.hypot(watched.x - healer.x, watched.y - healer.y);
assert(apart > 140, '祭司和刺客站位超出旧的附近距离');
watched.hp = 12;
healer.healCd = 0;
for (let t = 0; t < 3; t += 0.05) step(aid, 0.05);
assert(watched.hp > 12, '祭司走近伤员进入治疗距离后再回血');

const drum = createBattle({ account: care, stageId: '1-1', seed: 1 });
startNight(drum);
drum.queue = [];
for (const hero of drum.heroes) hold(drum, hero);
const front = drum.heroes.find((hero) => hero.id === 'knight');
const drumFlag = drum.heroes.find((hero) => hero.id === 'banner');
drum.enemies = [foe(9, front.x, front.y - 20, 200)];
assert(Math.hypot(front.x - drumFlag.x, front.y - drumFlag.y) > 140, '旗手和骑士站位超出旧的光环');
step(drum, 0.05);
assert(front.cd > 0 && front.cd < HEROES.knight.interval * 0.9, '旗手加速覆盖防线内的队友');

function play(state, seconds) {
  let time = 0;
  while (time < seconds && state.phase === 'night') {
    step(state, 0.05);
    time += 0.05;
  }
  return time;
}

for (let seed = 1; seed <= 6; seed += 1) {
  const night = createBattle({ account, stageId: '1-1', seed });
  startNight(night);
  const spent = play(night, 90);
  assert(night.phase === 'dawn', `种子 ${seed} 只上骑士应守住第 1 夜，实际 ${night.phase} 城门 ${night.gate.toFixed(1)} 用时 ${spent.toFixed(1)}`);
  assert(night.gate > 0, '城门还在');
}
const night = createBattle({ account, stageId: '1-1', seed: 7 });
startNight(night);
play(night, 90);
assert(night.phase === 'dawn', '种子 7 守住第 1 夜');
assert(night.wood === 12 && night.food >= 6 && night.gold > 20, '守住一夜会运回物资');

const medic = createBattle({ account, stageId: '1-1', seed: 1 });
startNight(medic);
medic.queue = [{ kind: 'beast', at: 999, x: 200 }];
medic.enemies = [];
medic.heroes[0].status = 'down';
medic.heroes[0].hp = 0;
medic.heroes[0].x = 195;
medic.heroes[0].y = 470;
play(medic, 6);
assert(medic.heroes[0].status === 'recover', '城卫把人扶回城门');
assert(medic.rescues === 1, '扶回记一次');
assert(instantSortie(medic) === true, '恢复中可以立刻出击');
assert(medic.heroes[0].status === 'ready' && medic.heroes[0].hp === 40, '一半血从城门出来');
assert(instantSortie(medic) === false, '一夜只能一次');

const broke = createBattle({ account, stageId: '1-1', seed: 1 });
broke.phase = 'night';
broke.nightTime = 1;
broke.gate = 3;
broke.heroes[0].status = 'down';
broke.heroes[0].hp = 0;
broke.heroes[0].x = 40;
broke.heroes[0].y = 200;
broke.queue = [{ kind: 'beast', at: 999, x: 40 }];
broke.enemies.push({
  id: 1, kind: 'beast', hp: 10, maxHp: 10, bite: 6, chew: 6, speed: 0,
  interval: 1, x: 195, y: 620, cd: 1, stun: 0, rewarded: false,
});
step(broke, 1);
assert(broke.phase === 'result' && broke.result === 'lose' && broke.gate === 0, '城门被啃光就结束');
assert(grant({ placement: 'revive', result: { ok: true }, battle: broke, account }) === false, '破门后不能出击');

const block = createBattle({ account, stageId: '1-1', seed: 1 });
assert(placeWork(block, 0, 'barricade').ok === true, '可以放拒马');
startNight(block);
block.queue = [{ kind: 'beast', at: 999, x: 40 }];
block.enemies = [];
block.heroes[0].status = 'down';
block.heroes[0].hp = 0;
block.enemies.push({
  id: 2, kind: 'beast', hp: 24, maxHp: 24, bite: 6, chew: 6, speed: 34,
  interval: 0.8, x: 60, y: 500, cd: 1, stun: 0, rewarded: false,
});
play(block, 3);
assert(block.buildings[0].hp < 40, '走到左侧的敌人先拆拒马');
assert(block.gate === block.gateMax, '拒马还在时不啃城门');

const repair = createBattle({ account, stageId: '1-1', seed: 1 });
repair.gate = 80;
assert(repairGate(repair).ok === true, '可以修门');
assert(repair.gate === 110 || repair.gate === repair.gateMax, '修门加血');
assert(repair.wood === 4, '修门花 4 木');

const old = normalizeAccount({ bank: 15, bestWave: 2 }, now);
assert(old.bank === 15 && old.owned.includes('knight'), '旧档只保留币和夜数');
assert(old.train.knight.level === 0 && old.skill.knight.branch === 'a' && old.skill.knight.a === 1, '旧档补上培养和分支');
const geared = normalizeAccount({
  owned: ['knight'],
  gear: { bag: [{ id: 3, slot: 'blade', rarity: 'green', plus: 2 }], worn: {} },
}, now);
assert(geared.gear.bag[0].key === 'iron_sword' && geared.gear.bag[0].plus === 2, '旧装备按部位补默认模板');
assert(trainNeed(0) === 20 && trainNeed(19) === 172, '培养升级经验');
const roster = ['knight'];
assert(toggleDeploy(roster, 'knight') === 'last' && roster.join() === 'knight', '只剩一人不能下场');
const branchHero = createAccount(now);
assert(setSkillBranch(branchHero, 'knight', 'b').ok === true, '可以改分支');
assert(heroKit(branchHero, 'knight').branch === 'b', '分支写进战斗数值');
branchHero.shards.knight = 1;
branchHero.bank = 40;
assert(upgradeSkill(branchHero, 'knight').ok === true && branchHero.skill.knight.b === 2, '当前分支可以升级');
const spearSave = createAccount(now);
spearSave.owned.push('spear');
assert(heroKit(spearSave, 'spear').range === 48 + 8, '枪兵甲分支加距离');
setSkillBranch(spearSave, 'spear', 'b');
assert(heroKit(spearSave, 'spear').range === 48, '改到乙分支后距离回到基础');
const locked = createAccount(now);
const early = createBattle({ account: locked, stageId: '1-1', seed: 1 });
early.result = 'lose';
early.phase = 'result';
early.cleared = 0;
early.deploy = ['knight'];
early.fought = ['knight'];
const lost = settleBattle(locked, early, () => 0, now);
assert(lost.train[0].exp === 4, '失败也给培养经验');
assert(lost.drops.length === 0, '还没通过 1-1 不掉装备');
const dawn = createBattle({ account: spearSave, stageId: '1-1', seed: 1 });
spearSave.deployed = ['spear'];
dawn.deploy = ['spear'];
refreshKits(dawn);
assert(dawn.kits.spear.branch === 'b', '天亮改分支后刷新数值');

assert(HERO_IDS.length === 12 && CHAPTERS.length === 6 && STAGES.length === 30, '名册 12 人，六章共 30 关');
assert(Object.keys(ENEMIES).length >= 16 && Object.keys(WORKS).length === 6 && TECH.length === 10, '新怪物、工事和科技都写进配置');
account.bank = 0;
assert(paidRecruit(account, () => 0.3).ok === false, '夜巡币不够不能花钱招募');
assert(videoRecruit(account, () => 0.3).ok === true && account.owned.includes('assassin'), '夜巡币不够时广告招募能得到未拥有的英雄');
assert(account.deployed.join() === 'knight', '抽到的人不会自动上场');
account.bank = RECRUIT_COST;
assert(videoRecruit(account, () => 0.1).ok === false, '夜巡币够时不能改看广告招募');
const paid = paidRecruit(account, () => 0.1);
assert(paid.ok === true && account.bank === 0, '花钱招募扣 100 夜巡币');
account.bank = 0;
account.day.ads.recruit = RECRUIT_AD_MAX;
assert(videoRecruit(account, () => 0.2).ok === false, '广告招募每天最多 10 次');
account.day.ads.recruit = 1;
account.deployed = ['knight', 'archer', 'priest'];
account.bank = RECRUIT_TEN_COST;
const ten = paidRecruitTen(account, () => 0.4);
assert(ten.ok === true && ten.pulls.length === 10 && account.bank === 0, '十连招募扣 1000 夜巡币并抽出 10 次');
assert(paidRecruitTen(account, () => 0.4).ok === false, '夜巡币不够不能十连');

account.bank = 0;
assert(upgradeMastery(account).ok === false, '没有币不能升修为');
account.bank = 40;
assert(upgradeMastery(account).ok === true, '修为 0 到 1 花 40 币');
assert(upgradeWall(account).ok === false, '币花光了不能升耐久');
account.bank = 35;
assert(upgradeWall(account).ok === true && account.wallHp === 1, '耐久升级');
assert(wallCap(createAccount(now)) === 10, '新档耐久上限 10');
const wallSave = createAccount(now);
wallSave.wallHp = 10;
wallSave.bank = 9999;
assert(upgradeWall(wallSave).ok === false && wallSave.wallHp === 10, '没过关不能超过当前耐久上限');
wallSave.stages['1-1'] = { normal: 1, hard: 0, firstN: true, paidN: 1, paidH: 0 };
assert(wallCap(wallSave) === 13, '通过 1-1 后耐久上限到 13');
assert(upgradeWall(wallSave).ok === true && wallSave.wallHp === 11, '上限打开后能继续升耐久');
const muni = createAccount(now);
muni.bank = 99999;
for (let i = 0; i < 10; i += 1) assert(upgradeWallWood(muni).ok === true, '开局木材可以升到 10 级');
assert(muni.wallWood === 10 && upgradeWallWood(muni).ok === false, '开局木材最高 10 级');
for (let i = 0; i < 6; i += 1) assert(upgradeWallDawn(muni).ok === true, '天亮收木可以升到 6 级');
assert(muni.wallDawn === 6 && upgradeWallDawn(muni).ok === false, '天亮收木最高 6 级');
for (let i = 0; i < 6; i += 1) assert(upgradeWallFood(muni).ok === true, '天亮收粮可以升到 6 级');
assert(muni.wallFood === 6 && upgradeWallFood(muni).ok === false, '天亮收粮最高 6 级');
assert(nextStageAfter('1-1')?.id === '1-2' && nextStageAfter('6-5') === null, '最新关三星后能指向下一关');
const stallSave = createAccount(now);
stallSave.stages['1-5'] = { normal: 1, hard: 0, firstN: true, paidN: 1, paidH: 0 };
stallSave.bank = 2000;
assert(stallSave.day.stall.shards.length === 3, '货摊每天摆出 3 格碎片');
const shardOffer = stallSave.day.stall.shards[0];
const shardBefore = stallSave.shards[shardOffer.id] || 0;
assert(stallShard(stallSave, 0).ok === true && stallSave.shards[shardOffer.id] === shardBefore + shardOffer.n, '货摊能买随机英雄碎片');
assert(stallShard(stallSave, 0).ok === false, '同一格碎片卖完不能再买');
stallSave.day.stall.gear = true;
assert(stallRefresh(stallSave, () => 0.2).ok === true && stallSave.day.stall.gear === false, '刷新后装备格重新可买');
assert(stallSave.day.stall.shards.every((offer) => !offer.bought), '刷新后碎片格重新上架');
assert(grant({ placement: 'stallRefresh', result: { ok: false }, account: stallSave }) === false, '广告没看完不能刷新货摊');

const clear = createBattle({ account, stageId: '1-1', seed: 1 });
clear.result = 'win';
clear.phase = 'result';
clear.cleared = 3;
clear.kills = 10;
clear.kingKills = 0;
clear.gate = 80;
clear.gateMax = 100;
clear.rescues = 0;
clear.deploy = ['knight'];
const rewards = settleBattle(account, clear, () => 0, now);
assert(rewards.stars[0] && rewards.stars[1] && rewards.stars[2], '满血无扶回是三星');
assert(rewards.first === true, '第一次通关');
assert(account.stages['1-1'].normal === 3, '星星记在账号上');
assert(rewards.train[0]?.id === 'knight' && rewards.train[0].exp === 20, '1-1 胜利给骑士 20 培养经验');
assert(account.train.knight.level === 1 && account.train.knight.exp === 0, '20 经验刚好升到培养 1 级');
assert(rewards.drops.length >= 1, '通过 1-1 后结算会掉装备');
assert(gearStatText({ slot: 'blade', rarity: 'green', plus: 1 }) === '伤害 +10%', '精良武器强化后伤害 +10%');
assert(gearStatText({ slot: 'armor', rarity: 'legend', plus: 0 }) === '血量 +18% · 受伤 -6%', '传说护甲写出额外减伤');
assert(gearStatText({ slot: 'trinket', rarity: 'white', plus: 0 }) === '出手间隔 -5%', '普通饰品缩短出手间隔');
assert(sweepStage(account, '1-1', () => 0, now).ok === true, '三星后能扫荡');
assert(account.stamina === STAMINA_MAX - 1, '扫荡花 1 点夜巡令');

account.streak = { id: '1-2', hard: false, fail: 2 };
assert(reliefFor(account, '1-2', false) === true, '连败两场后下一场减怪');
assert(reliefFor(account, '1-2', true) === false, '换难度减免消失');

const shardHero = createAccount(now);
shardHero.shards.knight = 2;
assert(raiseStar(shardHero, 'knight').ok === true && shardHero.stars.knight === 1, '碎片够就能升星');

assert(spendStamina(account, now) === true, '还能再花夜巡令');
account.stamina = 0;
account.staminaAt = now;
assert(spendStamina(account, now) === false, '没有夜巡令不能出征');

const late = createAccount(now);
late.stages['5-5'] = { normal: 3, hard: 0, firstN: true, paidN: 3, paidH: 0 };
assert(unlockedFeature(late, 'endless') === false, '只过 5-5 还不开无尽');
late.stages['6-5'] = { normal: 1, hard: 0, firstN: true, paidN: 1, paidH: 0 };
assert(unlockedFeature(late, 'endless') === true, '通过 6-5 后打开无尽');
const press = STAGES.find((stage) => stage.id === '5-1');
const pressNight = nightScript(press, 0, { deployed: 3, relief: false, endless: false, intervalScale: 1 });
assert(pressNight.some((item) => item.kind === 'hound'), '第 5 章第一夜会叠上炎犬');
const lastPress = nightScript(press, press.nightCount - 1, { deployed: 3, relief: false, endless: false, intervalScale: 1 });
assert(lastPress.some((item) => item.kind === 'treant'), '第 5 章末夜首领是古树');
const deadNight = STAGES.find((stage) => stage.id === '6-5');
const lastDead = nightScript(deadNight, deadNight.nightCount - 1, { deployed: 3, relief: false, endless: false, intervalScale: 1 });
assert(lastDead.some((item) => item.kind === 'abom'), '第 6 章末夜首领是憎恶');
const packed = createBattle({ account: care, stageId: '1-1', seed: 1 });
startNight(packed);
packed.queue = [];
packed.enemies = [];
for (const hero of packed.heroes) {
  hero.x = 195;
  hero.y = 500;
}
step(packed, 0.05);
for (let i = 0; i < packed.heroes.length; i += 1) {
  for (let j = i + 1; j < packed.heroes.length; j += 1) {
    const gap = Math.hypot(packed.heroes[i].x - packed.heroes[j].x, packed.heroes[i].y - packed.heroes[j].y);
    assert(gap + 0.01 >= HERO_SPACE, '夜里英雄不会叠在一起');
  }
}
assert(recoverSeconds(late, 6) === recoverSeconds(late, 1) + 3, '亡夜扶回后多躺 3 秒');
const frostRun = createBattle({ account: late, stageId: '1-1', seed: 1 });
frostRun.tech.arrow = true;
frostRun.tech.oil = true;
frostRun.wood = 20;
frostRun.gold = 20;
assert(placeWork(frostRun, 0, 'frost').ok === false, '没开霜塔科技不能放霜塔');
frostRun.tech.frost = true;
assert(placeWork(frostRun, 0, 'frost').ok === true, '开了霜塔就能放到工事位');

console.log('sim check ok', { gate: night.gate.toFixed(1), kills: night.kills, beast: ENEMIES.beast.hp, knight: HEROES.knight.damage });
