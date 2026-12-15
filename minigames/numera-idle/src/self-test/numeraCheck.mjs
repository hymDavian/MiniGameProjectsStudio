/**
 * 数值内核自检：大数运算、成本曲线、产速守恒、点击/转生公式。
 * 运行：node src/self-test/numeraCheck.mjs
 */
import {
  bn, bnAdd, bnMul, bnDiv, bnSub, bnLt, bnLe, bnFormat, bnToNumber, geometricCost,
} from "../core/big.js";
import {
  perSecond, clickValue, producerCost, maxAffordable, prestigeGain, canPrestige,
  nextStage, ascensionBonuses,
} from "../core/engine.js";
import { freshSave, migrateSave, SAVE_VERSION } from "../core/state.js";
import { registerCloudSave, wipeSave } from "../core/saveService.js";
import {
  registerPlatform, showRewardedAd, purchase, track, hasPlatformService,
} from "../core/platform.js";
import { IdleSystem } from "../systems/IdleSystem.js";
import { Store } from "../core/store.js";
import { EventBus } from "../core/eventBus.js";
import { WORLDS } from "../config/worlds.js";

let failures = 0;
function assert(cond, msg) {
  if (cond) console.log("  ✓ " + msg);
  else { failures++; console.error("  ✗ " + msg); }
}

console.log("[1] 大数运算");
{
  const a = bn(1234);
  const b = bn(500);
  assert(Math.abs(bnToNumber(bnAdd(a, b)) - 1734) < 1e-6, "加法 1234+500=1734");
  assert(Math.abs(bnToNumber(bnMul(a, 2)) - 2468) < 1e-6, "乘法 ×2");
  assert(Math.abs(bnToNumber(bnDiv(a, b)) - 2.468) < 1e-4, "除法 1234/500");
  assert(bnToNumber(bnSub(b, a)) === 0, "减法不产生负值");
  assert(bnFormat(bn(1500)) === "1.50K", "后缀格式化 1.50K");
  assert(bnFormat(bn(2.4e9)) === "2.40B", "后缀格式化 2.40B");
}

console.log("[2] 等比成本");
{
  const cost = geometricCost(bn(15), 1.15, 0, 10);
  const expected = 15 * (Math.pow(1.15, 10) - 1) / (1.15 - 1);
  assert(Math.abs(bnToNumber(cost) - expected) / expected < 1e-6, "等比求和与闭式一致");
}

console.log("[3] 产速与守恒");
{
  const save = freshSave();
  const ws = save.worlds[save.activeWorld];
  // 手动给首个生产者 10 级
  ws.producers.p1 = 10;
  const rate = perSecond(save, ws);
  assert(bnToNumber(rate) > 0, "有生产者时产速为正");
  const beforeRes = bnToNumber(ws.resource);
  const beforeCum = bnToNumber(ws.cumThisRun);
  // 模拟 1 秒结算
  const gain = bnMul(rate, 1);
  ws.resource = bnAdd(ws.resource, gain);
  ws.cumThisRun = bnAdd(ws.cumThisRun, gain);
  assert(Math.abs(bnToNumber(ws.resource) - beforeRes - bnToNumber(rate)) < 1e-4, "资源按产速累加");
  assert(Math.abs(bnToNumber(ws.cumThisRun) - beforeCum - bnToNumber(rate)) < 1e-4, "累计与资源增量守恒");
}

console.log("[4] 点击收益");
{
  const save = freshSave();
  const ws = save.worlds[save.activeWorld];
  const cv = clickValue(save, ws);
  assert(bnToNumber(cv) >= 1, "基础点击 ≥1");
}

console.log("[5] 购买与可负担");
{
  const save = freshSave();
  const ws = save.worlds[save.activeWorld];
  ws.resource = bn(1000);
  const asc = ascensionBonuses(save);
  const world = { producers: [{ id: "p1", baseCost: 15, growth: 1.15, baseRate: 0.1, unlock: 0 }] };
  const cost1 = producerCost(world, ws, asc, "p1", 1);
  assert(bnToNumber(cost1) > 0, "单个成本为正");
  const affordable = maxAffordable(world, ws, asc, "p1");
  assert(affordable >= 1, "1000 资源至少买 1 个");
}

console.log("[6] 转生曲线");
{
  const save = freshSave();
  const ws = save.worlds[save.activeWorld];
  ws.cumThisRun = bn(500);
  assert(!canPrestige(save, ws), "未达门槛不可转生");
  ws.cumThisRun = bn(100000);
  assert(canPrestige(save, ws), "达门槛可转生");
  const gain = prestigeGain(save, ws);
  assert(gain >= 1, "转生货币 ≥1");
}

console.log("[7] 阶段推进");
{
  const save = freshSave();
  const ws = save.worlds[save.activeWorld];
  const stage = nextStage(ws);
  assert(stage && stage.target > 0, "默认世界存在阶段目标");
}

console.log("[8] 世界解锁链路");
{
  const locked = WORLDS.find((w) => !w.free);
  const price = locked.priceGems || 0;

  // 构造桩 ctx：绕过 init 的读档，直接挂 store/events
  const store = new Store({ save: freshSave() });
  const events = new EventBus();
  const idle = new IdleSystem();
  idle.ctx = { store, events };
  const save = store.get().save;

  // 宝石充足：按目标世界 id 扣费并解锁
  save.gems = price;
  idle.unlockWorld({ id: locked.id });
  assert(save.unlockedWorlds.includes(locked.id), "付费世界解锁后进入已解锁列表");
  assert(save.gems === 0, "按该世界定价扣费（余额归零）");
  assert(save.worlds[locked.id], "解锁后补齐该世界进度档");
  assert(save.stats.unlockedWorlds === save.unlockedWorlds.length, "已解锁世界计数同步");

  // 宝石不足：不解锁、不扣宝石
  const store2 = new Store({ save: freshSave() });
  const idle2 = new IdleSystem();
  idle2.ctx = { store: store2, events: new EventBus() };
  const save2 = store2.get().save;
  save2.gems = Math.max(0, price - 1);
  idle2.unlockWorld({ id: locked.id });
  assert(!save2.unlockedWorlds.includes(locked.id), "宝石不足保持锁定");
  assert(save2.gems === Math.max(0, price - 1), "宝石不足不扣费");

  // 已解锁：重复解锁不重复扣费
  const gemsBefore = save.gems;
  idle.unlockWorld({ id: locked.id });
  assert(save.gems === gemsBefore, "重复解锁不重复扣费");

  // 非法 id：不回退到默认世界，不改动解锁列表
  const beforeIds = [...save.unlockedWorlds];
  idle.unlockWorld({ id: "no-such-world" });
  assert(JSON.stringify(save.unlockedWorlds) === JSON.stringify(beforeIds), "非法世界 id 不改动解锁列表");
}

console.log("[9] 存档迁移与重置");
{
  const fresh = migrateSave(null);
  assert(fresh.version === SAVE_VERSION, "空档迁移为新档");
  assert(fresh.unlockedWorlds.length === 1, "新档仅默认世界");
  const partial = migrateSave({ gems: 999, worlds: {} });
  assert(partial.gems === 999, "保留已有宝石");
  assert(partial.worlds.lab && partial.worlds.bakery, "补齐缺失世界进度档");
  registerCloudSave({ onSave: () => {}, onClear: () => {} });
  registerCloudSave(null);
  assert(true, "云存档钩子可注册与摘除");
  const w = wipeSave();
  assert(w && typeof w === "object", "重置存档不抛异常");
}

console.log("[10] 平台服务适配层");
{
  // 默认空实现：广告不发奖、内购不可用、埋点静默，且不抛异常
  const adDefault = await showRewardedAd({ placement: "gemDaily" });
  assert(adDefault === false, "默认激励视频 resolve(false)");
  const payDefault = await purchase("gem-pack");
  assert(payDefault.ok === false && payDefault.reason === "unavailable", "默认内购返回 unavailable");
  let threw = false;
  try { track("probe", { a: 1 }); } catch { threw = true; }
  assert(!threw && !hasPlatformService("track"), "默认埋点静默且未注入真实实现");

  // 注入真实钩子：出口返回钩子结果
  const calls = [];
  registerPlatform({
    showRewardedAd: async () => true,
    purchase: async (id) => ({ ok: true, receipt: `r-${id}` }),
    track: (e, p) => calls.push([e, p]),
  });
  assert(hasPlatformService("showRewardedAd") && hasPlatformService("purchase"), "注入后识别为真实实现");
  assert((await showRewardedAd()).valueOf() === true, "注入激励视频返回完成");
  const pay = await purchase("gem-pack");
  assert(pay.ok === true && pay.receipt === "r-gem-pack", "注入内购返回订单回执");
  track("probe", { b: 2 });
  assert(calls.length === 1 && calls[0][0] === "probe", "注入埋点被调用");

  // 钩子抛错：兜底为安全默认，不向业务抛异常
  registerPlatform({
    showRewardedAd: async () => { throw new Error("ad-fail"); },
    purchase: async () => { throw new Error("iap-fail"); },
    track: () => { throw new Error("track-fail"); },
  });
  assert((await showRewardedAd()) === false, "广告钩子抛错兜底 false");
  const payFail = await purchase("x");
  assert(payFail.ok === false && payFail.reason === "error", "内购钩子抛错兜底 error");
  let trackThrew = false;
  try { track("probe"); } catch { trackThrew = true; }
  assert(!trackThrew, "埋点钩子抛错静默丢弃");

  // 摘除回默认
  registerPlatform(null);
  assert(!hasPlatformService("purchase") && (await purchase("x")).reason === "unavailable", "摘除钩子回退默认");
}

if (failures > 0) {
  console.error(`\n自检失败：${failures} 项`);
  process.exit(1);
}
console.log("\n全部数值自检通过");
