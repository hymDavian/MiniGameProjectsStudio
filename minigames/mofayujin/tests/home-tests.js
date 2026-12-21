/** 浏览器可导入的纯规则测试；导入不执行，不接触存储、DOM、网络或真实时钟。
 * 手动入口：const {runHomeTests}=await import('/tests/home-tests.js'); runHomeTests();
 * 本轮按要求仅编写，未运行。
 */
import {
  BUILDINGS, TECHNOLOGIES, HEROES, MODULES, HOME_BALANCE,
  createProfile, validateProfile, deriveHome, deriveHero, deriveCodex, getHomeQuote, homeCommand,
  claimMilestoneShards, MILESTONE_SHARD_REWARDS,
  dailyGoalView, rollDailyGoals, normalizeDailyGoals, migrateLegacyProfile, DAILY_GOALS,
} from '../src/systems/home/index.js';

const clone = value => JSON.parse(JSON.stringify(value));
const assert = (condition, message = '断言不成立') => { if (!condition) throw new Error(message); };
const equal = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), message || `预期${JSON.stringify(expected)}，实际${JSON.stringify(actual)}`);
function deepFreeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
}
function funded() {
  const profile = createProfile();
  profile.materials = { metal: 5000, wood: 5000, herb: 5000, crystal: 5000 };
  profile.buildings = Object.fromEntries(BUILDINGS.map(item => [item.id, 3]));
  profile.progress.blueprints = ['书库遗志', 'forge', 'garden'];
  return profile;
}
function accepted(profile, command, now = command?.type === 'research' ? 1000 : 0) {
  const before = JSON.stringify(profile);
  const quote = getHomeQuote(profile, command, now);
  assert(quote.ok, `报价失败：${quote.error} ${quote.message}`);
  const result = homeCommand(deepFreeze(profile), command, now);
  assert(result.ok, `命令失败：${result.error} ${result.message}`);
  equal(JSON.stringify(profile), before, '命令不得修改输入');
  assert(result.profile !== profile && result.profile.materials !== profile.materials, '成功档案必须深克隆');
  assert(validateProfile(result.profile).ok, '结果必须符合存档契约');
  equal(result.profile.revision, profile.revision, '领域层不递增持久化版本');
  for (const material of ['metal', 'wood', 'herb', 'crystal']) {
    equal(result.profile.materials[material], profile.materials[material] - (quote.cost[material] || 0) + (quote.reward[material] || 0), '报价与实际扣费/奖励一致');
  }
  return result.profile;
}
function finishResearch(profile, id, now = 1000) {
  const started = accepted(profile, { type: 'research', id }, now);
  assert(started.research?.id === id && started.tech[id] === profile.tech[id], '开工只扣费、不提前授予科技');
  return accepted(started, { type: 'research', id }, started.research.completesAt);
}
function rejected(profile, command, error, now = command?.type === 'research' ? 1000 : 0) {
  const before = JSON.stringify(profile);
  const result = homeCommand(deepFreeze(profile), command, now);
  assert(!result.ok && result.error === error, `应拒绝为${error}，实际${result.error}`);
  assert(!Object.prototype.hasOwnProperty.call(result, 'profile'), '失败不得返回可误提交的部分扣费档案');
  equal(JSON.stringify(profile), before, '拒绝命令不得修改输入');
  assert(typeof result.message === 'string' && /[一-鿿]/.test(result.message), '拒绝原因须为中文');
}

export const homeTests = [
  ['初始档案字段与独立对象', () => {
    const a = createProfile(); const b = createProfile();
    assert(validateProfile(a).ok);
    equal(Object.keys(a), ['schemaVersion', 'revision', 'materials', 'modules', 'buildings', 'tech', 'heroes', 'selectedHero', 'progress', 'idleAt', 'daily', 'receipts', 'treasures', 'research']);
    equal(a.treasures, {}); equal(a.research, null);
    equal(a.heroes, { mage: { level: 1, equipment: [0, 0, 0], injury: 0 } });
    equal(a.progress.unlockedPoints, ['ruins']); equal(a.buildings, {}); equal(a.tech, {}); equal(a.idleAt, 0);
    assert(a.materials !== b.materials && a.heroes.mage.equipment !== b.heroes.mage.equipment);
    equal(createProfile(1234).idleAt, 1234); equal(createProfile(-1).idleAt, 0);
  }],
  ['静态定义可用于UI且冻结', () => {
    equal(BUILDINGS.length, 7); equal(TECHNOLOGIES.length, 15); equal(HEROES.length, 3);
    assert(BUILDINGS.every(item => item.id && item.name && item.asset && item.maxLevel === 3 && item.description));
    assert(TECHNOLOGIES.every(item => item.branch && item.maxLevel > 0));
    equal(HEROES.map(item => item.asset), ['hero_mage', 'hero_second', 'hero_third']);
    assert(Object.isFrozen(HOME_BALANCE.starter) && Object.isFrozen(MODULES[0].cost));
  }],
  ['七建筑均可从零建造', () => {
    for (const definition of BUILDINGS) {
      const p = funded(); delete p.buildings[definition.id];
      const next = accepted(p, { type: 'building', id: definition.id });
      equal(next.buildings[definition.id], 1);
    }
  }],
  ['教学材料足够戒指工坊与首次扩容', () => {
    let p = accepted(createProfile(), { type: 'building', id: 'ringWorkshop' });
    p = finishResearch(p, 'ringCapacity');
    equal(deriveHome(p).capacity, 8); equal(p.progress.blueprints, []);
  }],
  ['建筑费用及三级蓝图前置', () => {
    const p = funded(); p.buildings.workshop = 1;
    const q = getHomeQuote(p, { type: 'building', id: 'workshop' });
    equal(q.cost, { metal: 240, wood: 160, crystal: 15 });
    equal(accepted(p, { type: 'building', id: 'workshop' }).buildings.workshop, 2);
    const noBlueprint = funded(); noBlueprint.buildings.workshop = 2; noBlueprint.progress.blueprints = [];
    rejected(noBlueprint, { type: 'building', id: 'workshop' }, 'PREREQUISITE');
    rejected(funded(), { type: 'building', id: 'workshop' }, 'MAX_LEVEL');
  }],
  ['不足及未知命令不扣费', () => {
    const p = createProfile(); p.materials = { metal: 0, wood: 0, herb: 0, crystal: 0 };
    rejected(p, { type: 'building', id: 'workshop' }, 'INSUFFICIENT_MATERIALS');
    rejected(createProfile(), { type: 'building', id: 'not-a-building' }, 'UNKNOWN_BUILDING');
    rejected(createProfile(), { type: 'research', id: 'not-a-tech' }, 'UNKNOWN_TECHNOLOGY');
    rejected(createProfile(), { type: 'cheat' }, 'UNKNOWN_COMMAND');
    rejected(createProfile(), null, 'INVALID_COMMAND');
  }],
  ['科技前置与完整升级上限', () => {
    rejected(createProfile(), { type: 'research', id: 'ringCapacity' }, 'PREREQUISITE');
    for (const definition of TECHNOLOGIES) {
      let p = funded();
      for (let n = 0; n < definition.maxLevel; n++) p = finishResearch(p, definition.id);
      equal(p.tech[definition.id], definition.maxLevel);
      rejected(p, { type: 'research', id: definition.id }, 'MAX_LEVEL');
    }
  }],
  ['容量、堆叠、回收与保险精确边界', () => {
    const p = funded();
    for (let n = 0; n <= 5; n++) { p.tech.ringCapacity = n; equal(deriveHome(p).capacity, 6 + n * 2); }
    for (let n = 0; n <= 2; n++) { p.tech.stack = n; equal(deriveHome(p).stack, 20 + n * 6); }
    [0, 0.08, 0.14, 0.2, 0.25].forEach((expected, n) => { p.tech.salvage = n; equal(deriveHome(p).salvage, expected); });
    equal(deriveHome(p).protection, 0.2); p.tech.insurance = 1; equal(deriveHome(p).protection, 0.35);
    p.tech.harvest = 4; equal(deriveHome(p).harvestSpeed, 0.7);
    p.tech.rarity = 2; equal(deriveHome(p).rareBonus, 0.03);
    p.tech.autoRepair = 2; equal(deriveHome(p).autoLevel.autoRepair, 2);
  }],
  ['模块使用指定kind、配方及独立实例成本', () => {
    for (const definition of MODULES) {
      let p = accepted(funded(), { type: 'craft', id: definition.id });
      equal(p.modules[0].kind, definition.id); equal(p.modules[0].cost, definition.cost);
      const previousId = p.modules[0].id;
      p = accepted(p, { type: 'craft', id: definition.id });
      assert(p.modules[1].id !== previousId);
    }
    rejected(funded(), { type: 'craft', id: 'arbitrary' }, 'UNKNOWN_MODULE');
    rejected(createProfile(), { type: 'craft', id: 'pillar' }, 'PREREQUISITE');
  }],
  ['模块超过戒指格数拒绝', () => {
    let p = funded();
    for (let n = 0; n < 3; n++) p = accepted(p, { type: 'craft', id: 'frost_ring' });
    equal(p.modules.length, 3);
    rejected(p, { type: 'craft', id: 'pillar' }, 'CAPACITY_FULL');
  }],
  ['训练与装备升级及装备槽限制', () => {
    let p = funded();
    p = accepted(p, { type: 'train', id: 'mage' }); equal(p.heroes.mage.level, 2);
    p = accepted(p, { type: 'equip', id: 'mage', slot: 0 }); equal(p.heroes.mage.equipment, [1, 0, 0]);
    const q = getHomeQuote(p, { type: 'equip', id: 'mage', slot: 0 }); equal(q.cost, { metal: 70, crystal: 20 });
    rejected(p, { type: 'equip', id: 'mage', slot: 3 }, 'INVALID_SLOT');
    rejected(p, { type: 'equip', id: 'mage', slot: -1 }, 'INVALID_SLOT');
    rejected(p, { type: 'equip', id: 'mage', slot: '0' }, 'INVALID_SLOT');
    rejected(p, { type: 'train', id: 'second' }, 'HERO_NOT_OWNED');
    const capped = funded(); capped.heroes.mage.level = 10; capped.heroes.mage.equipment[0] = 5;
    rejected(capped, { type: 'train', id: 'mage' }, 'MAX_LEVEL'); rejected(capped, { type: 'equip', id: 'mage', slot: 0 }, 'MAX_LEVEL');
    const lowGround = funded(); lowGround.buildings.trainingGround = 1; lowGround.heroes.mage.level = 4;
    rejected(lowGround, { type: 'train', id: 'mage' }, 'MAX_LEVEL');
  }],
  ['招募必须明确支付共享碎片或200材料', () => {
    rejected(funded(), { type: 'recruit', id: 'second' }, 'PAYMENT_REQUIRED');
    const insufficient = funded(); insufficient.shards = 2;
    rejected(insufficient, { type: 'recruit', id: 'second', payment: 'shards' }, 'INSUFFICIENT_SHARDS');
    const shards = funded(); shards.shards = 3;
    const recruited = accepted(shards, { type: 'recruit', id: 'second', payment: 'shards' }); equal(recruited.shards, 0); equal(recruited.materials, shards.materials);
    const material = accepted(funded(), { type: 'recruit', id: 'third', payment: 'materials', material: 'wood' }); equal(material.materials.wood, 4800);
    rejected(material, { type: 'recruit', id: 'third', payment: 'materials' }, 'ALREADY_OWNED');
    rejected(funded(), { type: 'recruit', id: 'third', payment: 'materials', material: 'token' }, 'INVALID_MATERIAL');
  }],
  ['选择英雄及派生数值不消耗重伤', () => {
    let p = accepted(funded(), { type: 'recruit', id: 'second', payment: 'materials' });
    p = accepted(p, { type: 'selectHero', id: 'second' }); equal(p.selectedHero, 'second');
    const hurt = clone(p); hurt.heroes.second.injury = 2; hurt.tech.heroAura = 1;
    const normal = clone(hurt); normal.heroes.second.injury = 0;
    const h = deriveHero(deepFreeze(hurt)); const n = deriveHero(normal);
    assert(h.injured && !n.injured && h.aura < n.aura && h.repair < n.repair); equal(hurt.heroes.second.injury, 2);
    equal(deriveHero(p, 'third'), null);
    for (const hero of HEROES) { const f = funded(); f.heroes[hero.id] = { level: 1, equipment: [0, 0, 0], injury: 0 }; const d = deriveHero(f, hero.id); assert(d.hp > 0 && d.damage > 0 && d.skillCooldown >= 25 && d.skillCooldown <= 40 && d.roomCooldown >= 6 && d.roomCooldown <= 10); }
  }],
  ['疗伤与疗愈科技费用', () => {
    const p = funded(); p.heroes.mage.injury = 2;
    equal(getHomeQuote(p, { type: 'heal', id: 'mage' }).cost, { herb: 80 });
    p.tech.healing = 2; equal(getHomeQuote(p, { type: 'heal', id: 'mage' }).cost, { herb: 56 });
    equal(accepted(p, { type: 'heal', id: 'mage' }).heroes.mage.injury, 0);
    rejected(funded(), { type: 'heal', id: 'mage' }, 'NOT_INJURED');
  }],
  ['兑换按4兑1且拒绝畸形数量', () => {
    const p = accepted(funded(), { type: 'exchange', from: 'metal', to: 'herb', amount: 40 }); equal(p.materials.metal, 4960); equal(p.materials.herb, 5010);
    rejected(funded(), { type: 'exchange', from: 'metal', to: 'metal', amount: 4 }, 'INVALID_EXCHANGE');
    for (const amount of [-4, 0, 2, 4.5, '4']) rejected(funded(), { type: 'exchange', from: 'metal', to: 'wood', amount }, 'INVALID_AMOUNT');
    for (const amount of [NaN, Infinity]) rejected(funded(), { type: 'exchange', from: 'metal', to: 'wood', amount }, 'INVALID_COMMAND');
  }],
  ['仓库满拒绝兑换而非截断库存', () => {
    const p = funded(); p.materials.wood = deriveHome(p).warehouse;
    rejected(p, { type: 'exchange', from: 'metal', to: 'wood', amount: 4 }, 'WAREHOUSE_FULL');
  }],
  ['挂机无可信时间、倒退时间拒绝', () => {
    const p = funded(); p.idleAt = 1000;
    rejected(p, { type: 'idle' }, 'TRUSTED_TIME_REQUIRED');
    rejected(p, { type: 'idle' }, 'TRUSTED_TIME_REQUIRED', NaN);
    rejected(p, { type: 'idle' }, 'CLOCK_REVERSED', 999);
  }],
  ['挂机首次只建基线、保留不足一分钟余量、不能重复领取', () => {
    let p = funded(); p.buildings.greenhouse = 1; p.buildings.warehouse = 1; p.materials = { metal: 0, wood: 0, herb: 0, crystal: 0 };
    p = accepted(p, { type: 'idle' }, 1000); equal(p.materials.herb, 0); equal(p.idleAt, 1000);
    p = accepted(p, { type: 'idle' }, 91000); equal(p.materials.herb, 2); equal(p.materials.metal, 1); equal(p.idleAt, 61000);
    const duplicate = accepted(p, { type: 'idle' }, 91000); equal(duplicate.materials, p.materials); equal(duplicate.idleAt, p.idleAt);
  }],
  ['挂机封顶8小时、奖励与时间同时拒绝', () => {
    const p = funded(); p.buildings.greenhouse = 1; p.buildings.warehouse = 1; p.materials = { metal: 0, wood: 0, herb: 0, crystal: 0 }; p.idleAt = 1;
    const now = HOME_BALANCE.idleMaxMs * 10 + 1;
    const next = accepted(p, { type: 'idle' }, now); equal(next.materials.herb, 960); equal(next.materials.metal, 480); equal(next.idleAt, now);
    const full = clone(p); full.materials.herb = deriveHome(full).warehouse;
    rejected(full, { type: 'idle' }, 'WAREHOUSE_FULL', now); equal(full.idleAt, 1);
  }],
  ['产出建筑升级按旧等级原子结算，无可信时间暂停基线', () => {
    const p = funded(); p.buildings.greenhouse = 1; p.buildings.warehouse = 1; p.idleAt = 1000;
    const quote = getHomeQuote(p, { type: 'building', id: 'greenhouse' }, 61000);
    equal(quote.reward.idleMaterials, { metal: 1, herb: 2 });
    // 使用低库存避免测试夹具的高库存超过低级仓库，而不是截断真实库存。
    const low = clone(p); low.materials = { metal: 500, wood: 500, herb: 500, crystal: 100 };
    const upgraded = accepted(low, { type: 'building', id: 'greenhouse' }, 61000);
    equal(upgraded.buildings.greenhouse, 2); equal(upgraded.idleAt, 61000); equal(upgraded.materials.herb, 422);
    const paused = accepted(low, { type: 'building', id: 'greenhouse' }); equal(paused.idleAt, 0);
    const first = clone(low); first.buildings.greenhouse = 0;
    const built = accepted(first, { type: 'building', id: 'greenhouse' }, 61000); equal(built.materials.herb, 480); equal(built.idleAt, 61000);
    const expanding = clone(low); expanding.materials.herb = 2499;
    const larger = accepted(expanding, { type: 'building', id: 'warehouse' }, 61000);
    equal(larger.buildings.warehouse, 2); equal(larger.materials.herb, 2501); equal(deriveHome(larger).warehouse, 4000);
  }],
  ['地点解锁严格检查且不消耗蓝图', () => {
    const forest = accepted(funded(), { type: 'unlock', id: 'forest' }); equal(forest.materials.metal, 4800); assert(forest.progress.unlockedPoints.includes('forest'));
    const p = funded();
    const library = accepted(p, { type: 'unlock', id: 'library' }); equal(library.progress.blueprints, p.progress.blueprints);
    const rift = accepted(p, { type: 'unlock', id: 'rift' }); equal(rift.progress.blueprints, p.progress.blueprints);
    rejected(rift, { type: 'unlock', id: 'rift' }, 'ALREADY_UNLOCKED');
    const missing = funded(); missing.progress.blueprints = [];
    rejected(missing, { type: 'unlock', id: 'library' }, 'PREREQUISITE'); rejected(missing, { type: 'unlock', id: 'rift' }, 'PREREQUISITE');
  }],
  ['捐献独立凭证仅扩池，不接受普通材料或增加属性', () => {
    const p = funded(); p.progress.donations.ember_crown = 1;
    const stats = deriveHero(p); const home = deriveHome(p);
    const next = accepted(p, { type: 'donate', id: 'ember_crown' });
    equal(next.progress.donations.ember_crown, 0); assert(next.progress.relicUnlocks.includes('ember_crown'));
    equal(next.materials, p.materials); equal(deriveHero(next), stats); equal(deriveHome(next), home);
    rejected(next, { type: 'donate', id: 'ember_crown' }, 'ALREADY_UNLOCKED');
    rejected(funded(), { type: 'donate', id: 'ember_crown' }, 'INSUFFICIENT_VOUCHERS');
    rejected(funded(), { type: 'donate', id: 'ember_crown', material: 'crystal', amount: 20 }, 'INVALID_AMOUNT');
    rejected(funded(), { type: 'donate', id: 'unknown' }, 'UNKNOWN_DONATION');
    rejected(funded(), { type: 'donate', id: 'sharpened_arrow' }, 'UNKNOWN_DONATION');
  }],
  ['研究单槽、可信时间、等待及免费领取', () => {
    const p = funded();
    rejected(p, { type: 'research', id: 'ringCapacity' }, 'TRUSTED_TIME_REQUIRED', 0);
    const start = getHomeQuote(p, { type: 'research', id: 'ringCapacity' }, 1000);
    equal(start.phase, 'start'); equal(start.durationMs, 10000); equal(start.remainingMs, 10000);
    const next = accepted(p, { type: 'research', id: 'ringCapacity' }, 1000);
    equal(next.tech, p.tech); equal(next.research, { id: 'ringCapacity', level: 1, startedAt: 1000, completesAt: 11000 });
    rejected(next, { type: 'research', id: 'ringCapacity' }, 'RESEARCH_PENDING', 10999);
    rejected(next, { type: 'research', id: 'stack' }, 'RESEARCH_BUSY', 2000);
    rejected(next, { type: 'research', id: 'ringCapacity' }, 'CLOCK_REVERSED', 999);
    const completed = accepted(next, { type: 'research', id: 'ringCapacity' }, 11000);
    equal(completed.materials, next.materials); equal(completed.research, null); equal(completed.tech.ringCapacity, 1);
    equal(getHomeQuote(completed, { type: 'research', id: 'ringCapacity' }, 12000).durationMs, 120000);
    rejected(funded(), { type: 'research', id: 'ringCapacity' }, 'INVALID_TIME', Number.MAX_SAFE_INTEGER);
  }],
  ['旧版缺省扩展字段与宝物不丢失', () => {
    const old = createProfile(); delete old.treasures; delete old.research;
    assert(validateProfile(old).ok);
    const p = funded(); p.treasures = { ancient_coin: 2 };
    equal(accepted(p, { type: 'selectHero', id: 'mage' }).treasures, p.treasures);
  }],
  ['功能上线前旧档缺每日目标/里程碑字段可平滑迁移且不丢进度', () => {
    const old = createProfile();
    delete old.daily.goals; delete old.progress.milestoneClaims; delete old.treasures; delete old.research;
    assert(!validateProfile(old).ok, '迁移前旧档不符合存档契约');
    const migrated = migrateLegacyProfile(old);
    assert(validateProfile(migrated).ok, '迁移后应符合存档契约');
    equal(migrated.daily.goals.claimed, []);
    equal(migrated.progress.milestoneClaims, []);
    equal(migrated.treasures, {});
    equal(migrated.research, null);
    equal(migrated.materials, old.materials);
    assert(old.daily.goals === undefined && !Array.isArray(old.progress.milestoneClaims), '迁移不得改动入参');
  }],
  ['图鉴里程碑碎片首次达标发放、重复领取幂等', () => {
    const fresh = createProfile();
    const below = claimMilestoneShards(fresh, 9);
    equal(below.profile.shards, 0); equal(below.granted, []); assert(validateProfile(below.profile).ok);
    const first = claimMilestoneShards(fresh, 10);
    equal(first.profile.shards, MILESTONE_SHARD_REWARDS['10']); equal(first.granted, ['10']);
    assert(validateProfile(first.profile).ok);
    const again = claimMilestoneShards(first.profile, 10);
    equal(again.profile.shards, MILESTONE_SHARD_REWARDS['10']); equal(again.granted, []);
    equal(again.profile.progress.milestoneClaims, ['10']);
    const before = JSON.stringify(fresh);
    claimMilestoneShards(fresh, 70);
    equal(JSON.stringify(fresh), before, '纯函数不得改动入参');
  }],
  ['每日目标：初始结构、达标领取发碎片且幂等', () => {
    const fresh = createProfile();
    equal(fresh.daily.goals.day, '');
    equal(fresh.daily.goals.progress, { runs: 0, discover: 0, harvest: 0 });
    equal(fresh.daily.goals.claimed, []);
    assert(validateProfile(fresh).ok);
    const p = funded(); p.shards = 0;
    p.daily.goals = { day: '2026-12-20', progress: { runs: 2, discover: 0, harvest: 0 }, claimed: [] };
    rejected(p, { type: 'claimGoal', id: 'discover' }, 'PREREQUISITE');
    rejected(p, { type: 'claimGoal', id: 'unknown' }, 'UNKNOWN_GOAL');
    const before = p.shards;
    const got = accepted(p, { type: 'claimGoal', id: 'runs' });
    equal(got.shards, before + DAILY_GOALS.find(g => g.id === 'runs').reward);
    assert(got.daily.goals.claimed.includes('runs'));
    rejected(got, { type: 'claimGoal', id: 'runs' }, 'ALREADY_CLAIMED');
  }],
  ['每日目标：跨天重置、视图对齐当日、旧档补默认', () => {
    const p = funded();
    p.daily.goals = { day: '2026-12-19', progress: { runs: 3, discover: 2, harvest: 1 }, claimed: ['runs', 'discover'] };
    const rolled = rollDailyGoals(p, '2026-12-20');
    equal(rolled.daily.goals.day, '2026-12-20');
    equal(rolled.daily.goals.progress, { runs: 0, discover: 0, harvest: 0 });
    equal(rolled.daily.goals.claimed, []);
    assert(validateProfile(rolled).ok);
    const kept = rollDailyGoals(p, null);
    equal(kept.daily.goals.progress.runs, 3);
    const view = dailyGoalView(p, '2026-12-20');
    const runs = view.find(g => g.id === 'runs');
    equal(runs.progress, 0); equal(runs.claimed, false);
    const legacy = createProfile(); delete legacy.daily.goals;
    const norm = normalizeDailyGoals(legacy.daily);
    assert(validateProfile({ ...legacy, daily: norm }).ok);
    // 跨天残留进度在领取前先重置：昨日达标今日不再可领。
    const stale = funded(); stale.shards = 0;
    stale.daily.goals = { day: '2026-12-19', progress: { runs: 2, discover: 0, harvest: 0 }, claimed: [] };
    const after = homeCommand(stale, { type: 'claimGoal', id: 'runs' }, 0, '2026-12-20');
    assert(!after.ok && after.error === 'PREREQUISITE');
    equal(stale.daily.goals.day, '2026-12-19', '拒绝命令不得改动入参');
  }],
  ['每日目标：非法进度与已领记录被校验拒绝', () => {
    const badNeg = createProfile(); badNeg.daily.goals.progress.runs = -1; assert(!validateProfile(badNeg).ok);
    const badClaim = createProfile(); badClaim.daily.goals.claimed = ['ghost']; assert(!validateProfile(badClaim).ok);
    const badType = createProfile(); badType.daily.goals.progress.runs = 'x'; assert(!validateProfile(badType).ok);
    const badKey = createProfile(); badKey.daily.goals.progress = { ghost: 1 }; assert(!validateProfile(badKey).ok);
  }],
  ['类型混淆、稀疏数组、序列化钩子被拒绝', () => {
    for (const selectedHero of [['mage'], { toString: null }, null, 0]) { const p = createProfile(); p.selectedHero = selectedHero; assert(!validateProfile(p).ok); }
    const sparse = createProfile(); sparse.heroes.mage.equipment = new Array(3); assert(!validateProfile(sparse).ok);
    const blueprint = createProfile(); blueprint.progress.blueprints = new Array(1); assert(!validateProfile(blueprint).ok);
    const hooks = createProfile(); hooks.heroes.mage.equipment.toJSON = () => { throw new Error('不应执行'); }; assert(!validateProfile(hooks).ok);
    const nullArray = createProfile(); Object.setPrototypeOf(nullArray.heroes.mage.equipment, null); assert(!validateProfile(nullArray).ok);
    const inherited = createProfile(); Object.setPrototypeOf(inherited.heroes.mage.equipment, { toJSON() { throw new Error('不应执行'); } }); assert(!validateProfile(inherited).ok);
    equal(deriveHero(createProfile(), ['mage']), null);
  }],
  ['无目录图鉴只认旧词缀遗物，不用任意字符串凑门槛', () => {
    const p = createProfile(); const stats = deriveHero(p);
    equal(deriveCodex(p).nextThreshold, 10);
    p.progress.seen = Array.from({ length: 70 }, (_, n) => `seen_${n}`);
    equal(deriveCodex(p).count, 0); equal(deriveCodex(p).reached, []);
    p.progress.seen.push('iron_wall', 'affix:iron_wall', 'sharpened_arrow', 'relic:sharpened_arrow');
    equal(deriveCodex(p).count, 2); equal(deriveCodex(p).unlockedAffixes, []);
    p.progress.seen = ['iron_wall', 'gale', 'overgrowth', 'corrosion', 'void_harvest', 'scavenger', 'greed', 'mirror', 'reflux', 'void_bite'];
    const before = JSON.stringify(p), view = deriveCodex(deepFreeze(p));
    equal(view.count, 10); equal(view.reached, [10]); equal(view.nextThreshold, 25);
    assert(view.milestones.every(item => !item.enabled && !item.unlocked), '缺目录时不能声称配置池已开放');
    equal(JSON.stringify(p), before); equal(deriveHero(p), stats);
  }],
  ['严格校验不持久化本趟与付费真源', () => {
    const cases = [p => { p.run = {}; }, p => { p.entitlements = { paid: true }; }, p => { p.materials.metal = -1; }, p => { p.tech.ringCapacity = 6; }, p => { p.heroes.mage.equipment = [0, 0]; }, p => { p.heroes.mage.injury = 3; }, p => { p.daily.rift = 2; }, p => { p.receipts = ['x', 'x']; }, p => { p.progress.affixHistory = [[], [], []]; }];
    for (const mutate of cases) { const p = createProfile(); mutate(p); assert(!validateProfile(p).ok); rejected(p, { type: 'selectHero', id: 'mage' }, 'INVALID_PROFILE'); }
    const p = createProfile(); p.progress.blueprints = ['书库遗志']; p.receipts = ['transaction with spaces']; assert(validateProfile(p).ok);
  }],
];

/** 不在导入时运行。返回每例结果，便于浏览器控制台/宿主纯测试面板使用。 */
export function runHomeTests({ throwOnFailure = false } = {}) {
  const results = homeTests.map(([name, execute]) => {
    try { execute(); return { name, ok: true }; }
    catch (error) { return { name, ok: false, message: error instanceof Error ? error.message : String(error) }; }
  });
  const failed = results.filter(item => !item.ok);
  if (throwOnFailure && failed.length) throw new Error(failed.map(item => `${item.name}：${item.message}`).join('\n'));
  return { ok: failed.length === 0, passed: results.length - failed.length, failed: failed.length, results };
}
