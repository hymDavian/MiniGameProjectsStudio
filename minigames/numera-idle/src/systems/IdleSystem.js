/**
 * 主玩法系统：经济结算 / 点击 / 购买 / 阶段 / 转生 / 传承 / 事件 / 成就 / 离线。
 * 系统只读写 store 中的 save 账本；UI 经事件发指令，不直接改数值。
 */
import {
  bn, bnZero, bnAdd, bnMul, bnSub, bnLt, bnLe, bnFormat,
} from "../core/big.js";
import {
  getWorld, WORLDS, ASCENSION_TREE, ACHIEVEMENTS,
} from "../config/worlds.js";
import {
  perSecond, clickValue, producerCost, maxAffordable, prestigeGain, canPrestige,
  nextStage, offlineEarnings, upgradeRequirementMet, ascensionBonuses,
} from "../core/engine.js";
import { persistSave, loadSave, wipeSave } from "../core/saveService.js";
import { freshWorldState } from "../core/state.js";
import { track } from "../core/platform.js";

const AUTOSAVE_MS = 30_000;
const OFFLINE_MIN_MS = 30_000;

export class IdleSystem {
  constructor() {
    this.id = "idle";
    this.ctx = null;
    this.autoSaveTimer = 0;
    this.eventTimer = 0;
    this.eventActive = null;
    this.autoBuyAcc = 0;
    this.autoClickAcc = 0;
    this.onVisibility = () => this.handleVisibility();
  }

  init(ctx) {
    this.ctx = ctx;
    const { store, events } = ctx;

    // 读档（无档则新档）
    const loaded = loadSave();
    store.mutate((draft) => { draft.save = loaded; });

    // 离线结算
    this.settleOffline();

    // 事件订阅
    events.on("core:click", () => this.applyClick());
    events.on("producer:buy", (p) => this.buyProducer(p));
    events.on("upgrade:buy", (p) => this.buyUpgrade(p));
    events.on("prestige:do", () => this.doPrestige());
    events.on("ascension:buy", (p) => this.buyAscension(p));
    events.on("dimension:ascend", () => this.doDimension());
    events.on("world:equip", (p) => this.equipWorld(p));
    events.on("world:unlock", (p) => this.unlockWorld(p));
    events.on("event:collect", () => this.collectEvent());
    events.on("shop:claim", (p) => this.claimShop(p));
    events.on("save:flush", () => this.flush());
    events.on("save:reset", () => this.resetSave());

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibility);
      window.addEventListener("beforeunload", this.onVisibility);
    }

    this.rollEventTimer();
  }

  teardown() {
    this.flush();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisibility);
      window.removeEventListener("beforeunload", this.onVisibility);
    }
  }

  handleVisibility() {
    if (typeof document !== "undefined" && document.hidden) this.flush();
  }

  // ---------- 取值辅助 ----------

  get save() { return this.ctx.store.get().save; }
  get ws() { return this.save.worlds[this.save.activeWorld]; }
  emit(ev, payload) { this.ctx.events.emit(ev, payload); }

  // ---------- 主循环 ----------

  update(deltaMs) {
    const save = this.save;
    const ws = this.ws;
    const dt = deltaMs / 1000;

    // 限时增益过期
    if (save.activeBuffUntil && Date.now() > save.activeBuffUntil) {
      this.ctx.store.mutate((draft) => {
        draft.save.activeBuffMul = 1;
        draft.save.activeBuffUntil = 0;
      });
    }

    // 自动产出
    const rate = perSecond(save, ws);
    if (!bnLt(rate, bn(0))) {
      const gain = bnMul(rate, dt);
      this.applyGain(gain);
    }

    // 自动化节点
    const asc = ascensionBonuses(save);
    if (asc.autoClick) {
      this.autoClickAcc += dt;
      if (this.autoClickAcc >= 1) { this.autoClickAcc -= 1; this.applyClick(); }
    }
    if (asc.autoBuy) {
      this.autoBuyAcc += dt;
      if (this.autoBuyAcc >= 1) { this.autoBuyAcc -= 1; this.autoBuyCheapest(); }
    }

    // 阶段推进
    this.checkStages();

    // 黄金事件计时
    this.tickEvent(deltaMs);

    // 成就
    this.checkAchievements();

    // 自动保存
    this.autoSaveTimer += deltaMs;
    if (this.autoSaveTimer >= AUTOSAVE_MS) { this.autoSaveTimer = 0; this.flush(); }
  }

  applyGain(amount) {
    if (bnZeroEq(amount)) return;
    this.ctx.store.mutate((draft) => {
      const ws = draft.save.worlds[draft.save.activeWorld];
      ws.resource = bnAdd(ws.resource, amount);
      ws.cumThisRun = bnAdd(ws.cumThisRun, amount);
    });
  }

  applyClick() {
    const save = this.save;
    const ws = this.ws;
    const value = clickValue(save, ws);
    this.applyGain(value);
    this.ctx.store.mutate((draft) => {
      draft.save.stats.clicks += 1;
    });
    this.emit("fx:click", { value });
  }

  // ---------- 购买 ----------

  buyProducer({ id, mode }) {
    const save = this.save;
    const ws = this.ws;
    const world = getWorld(ws.worldId);
    const asc = ascensionBonuses(save);
    const p = world.producers.find((x) => x.id === id);
    if (!p || !producerVisibleSafe(world, ws, p)) return;

    let count = mode === "max" ? maxAffordable(world, ws, asc, id) : Number(mode) || 1;
    if (count <= 0) return;
    const cost = producerCost(world, ws, asc, id, count);
    if (bnLt(ws.resource, cost)) return;

    this.ctx.store.mutate((draft) => {
      const dws = draft.save.worlds[draft.save.activeWorld];
      dws.resource = subBn(dws.resource, cost);
      dws.producers[id] = (dws.producers[id] || 0) + count;
    });
    track("producer_buy", { id, count, mode });
    this.emit("fx:buy", { id, count });
  }

  autoBuyCheapest() {
    const save = this.save;
    const ws = this.ws;
    const world = getWorld(ws.worldId);
    const asc = ascensionBonuses(save);
    let best = null;
    for (const p of world.producers) {
      if (!producerVisibleSafe(world, ws, p)) continue;
      const count = maxAffordable(world, ws, asc, p.id);
      if (count <= 0) continue;
      const cost = producerCost(world, ws, asc, p.id, 1);
      const rate = producerRateSafe(world, ws, asc, p.id);
      if (bnZeroEq(rate)) continue;
      const eff = bnDiv(rate, cost); // 性价比：单位成本产出
      if (!best || bnGtSafe(eff, best.eff)) best = { id: p.id, eff, count };
    }
    if (best) this.buyProducer({ id: best.id, mode: best.count >= 10 ? "max" : 1 });
  }

  buyUpgrade({ id }) {
    const save = this.save;
    const ws = this.ws;
    const world = getWorld(ws.worldId);
    const u = world.upgrades.find((x) => x.id === id);
    if (!u || ws.upgrades.includes(id)) return;
    if (!upgradeRequirementMet(world, ws, u)) return;
    if (bnLt(ws.resource, bn(u.cost))) return;
    this.ctx.store.mutate((draft) => {
      const dws = draft.save.worlds[draft.save.activeWorld];
      dws.resource = subBn(dws.resource, bn(u.cost));
      dws.upgrades.push(id);
    });
    track("upgrade_buy", { id });
    this.emit("fx:upgrade", { id });
  }

  // ---------- 转生 / 维度 ----------

  doPrestige() {
    const save = this.save;
    const ws = this.ws;
    if (!canPrestige(save, ws)) return;
    const gain = prestigeGain(save, ws);
    const world = getWorld(ws.worldId);

    this.ctx.store.mutate((draft) => {
      const dws = draft.save.worlds[draft.save.activeWorld];
      dws.prestigeCurrencies += gain;
      dws.resource = bnZero();
      dws.cumThisRun = bnZero();
      dws.stageIndex = 0;
      dws.upgrades = [];
      for (const p of world.producers) dws.producers[p.id] = 0;
      draft.save.stats.prestiges += 1;
      draft.save.prestigeCount += 1;
    });
    track("prestige", { gain });
    this.emit("fx:prestige", { gain });
    this.flush();
  }

  buyAscension({ id }) {
    const save = this.save;
    const node = ASCENSION_TREE.find((n) => n.id === id);
    if (!node) return;
    const lvl = save.ascension[id] || 0;
    if (lvl >= node.max) return;
    // 前置条件
    if (node.req) {
      const reqLvl = save.ascension[node.req.node] || 0;
      if (reqLvl < node.req.level) return;
    }
    const cost = Math.ceil(node.costBase * Math.pow(node.mul, lvl));
    if (save.prestigeCurrencies < cost) return;

    this.ctx.store.mutate((draft) => {
      draft.save.prestigeCurrencies -= cost;
      draft.save.ascension[id] = lvl + 1;
    });
    track("ascension_buy", { id, level: lvl + 1 });
    this.emit("fx:ascension", { id, level: lvl + 1 });
  }

  doDimension() {
    const save = this.save;
    if (save.prestigeCount < 5) return;
    const cores = Math.floor(save.prestigeCount / 5);
    if (cores <= 0) return;
    const world = getWorld(save.activeWorld);
    this.ctx.store.mutate((draft) => {
      draft.save.dimensionCores += cores;
      draft.save.prestigeCount = 0;
      draft.save.prestigeCurrencies = 0;
      for (const n of ASCENSION_TREE) draft.save.ascension[n.id] = 0;
      const dws = draft.save.worlds[draft.save.activeWorld];
      dws.resource = bnZero(); dws.cumThisRun = bnZero(); dws.stageIndex = 0; dws.upgrades = [];
      for (const p of world.producers) dws.producers[p.id] = 0;
    });
    track("dimension_ascend", { cores });
    this.emit("fx:dimension", { cores });
    this.flush();
  }

  // ---------- 世界 ----------

  ensureWorld(draft, id) {
    if (!draft.save.worlds[id]) draft.save.worlds[id] = freshWorldState(id);
  }

  equipWorld({ id }) {
    const save = this.save;
    if (!save.unlockedWorlds.includes(id)) return;
    this.ctx.store.mutate((draft) => {
      this.ensureWorld(draft, id);
      draft.save.activeWorld = id;
    });
    track("world_equip", { id });
    this.emit("fx:world", { id });
    this.flush();
  }

  unlockWorld(payload) {
    const save = this.save;
    const target = WORLDS.find((w) => w.id === payload?.id);
    if (!target) return; // 非法世界 id：不回退到默认世界
    if (save.unlockedWorlds.includes(target.id)) return;
    const price = target.priceGems || 0;
    if (!target.free && save.gems < price) return;

    this.ctx.store.mutate((draft) => {
      if (!target.free) draft.save.gems -= price;
      draft.save.unlockedWorlds.push(target.id);
      this.ensureWorld(draft, target.id);
      draft.save.stats.unlockedWorlds = draft.save.unlockedWorlds.length;
    });
    track("world_unlock", { id: target.id });
    this.emit("fx:unlock", { id: target.id });
    this.flush();
  }

  // ---------- 黄金事件 ----------

  rollEventTimer() {
    this.eventTimer = 45_000 + Math.random() * 45_000;
  }

  tickEvent(deltaMs) {
    if (this.eventActive) {
      this.eventActive.remaining -= deltaMs;
      if (this.eventActive.remaining <= 0) { this.eventActive = null; this.rollEventTimer(); this.emit("fx:event-despawn"); }
      return;
    }
    this.eventTimer -= deltaMs;
    if (this.eventTimer <= 0) {
      const rewardType = Math.random() < 0.5 ? "rate" : "buff";
      this.eventActive = { remaining: 10_000, rewardType, x: Math.random(), y: Math.random() };
      this.emit("fx:event-spawn", this.eventActive);
    }
  }

  collectEvent() {
    const ev = this.eventActive;
    if (!ev) return;
    const save = this.save;
    const ws = this.ws;
    if (ev.rewardType === "rate") {
      const rate = perSecond(save, ws);
      const amount = bnMul(rate, 30);
      this.applyGain(amount);
      this.emit("fx:event-reward", { kind: "rate", amount });
    } else {
      this.ctx.store.mutate((draft) => { draft.save.activeBuffMul = 2; draft.save.activeBuffUntil = Date.now() + 30_000; });
      this.emit("fx:event-reward", { kind: "buff" });
    }
    this.ctx.store.mutate((draft) => { draft.save.stats.events += 1; });
    track("event_collect", { kind: ev.rewardType });
    this.eventActive = null;
    this.rollEventTimer();
    this.emit("fx:event-despawn");
  }

  // ---------- 商店 ----------

  claimShop({ kind }) {
    const save = this.save;
    const now = Date.now();
    track("shop_claim", { kind });
    switch (kind) {
      case "gemDaily": {
        const last = save.shopLastGem || 0;
        if (now - last < 24 * 3600_000) return;
        this.ctx.store.mutate((draft) => {
          draft.save.gems += 25;
          draft.save.shopLastGem = now;
        });
        this.emit("fx:shop", { kind, gems: 25 });
        break;
      }
      case "doubleRate": {
        this.ctx.store.mutate((draft) => {
          draft.save.activeBuffMul = 2;
          draft.save.activeBuffUntil = now + 30 * 60_000;
        });
        this.emit("fx:shop", { kind });
        break;
      }
      case "collectRate": {
        const ws = this.ws;
        const rate = perSecond(save, ws);
        const amount = bnMul(rate, 3600);
        this.applyGain(amount);
        this.emit("fx:shop", { kind, amount });
        break;
      }
      case "permanent": {
        const level = save.shopPermLevel || 0;
        const cost = Math.ceil(100 * Math.pow(2, level));
        if (save.gems < cost) return;
        this.ctx.store.mutate((draft) => {
          draft.save.gems -= cost;
          draft.save.shopPermLevel = level + 1;
          draft.save.shopPermanentMul = (draft.save.shopPermanentMul || 1) * 1.1;
        });
        this.emit("fx:shop", { kind });
        break;
      }
    }
  }

  // ---------- 阶段 ----------

  checkStages() {
    const save = this.save;
    const ws = this.ws;
    const stage = nextStage(ws);
    if (!stage) return;
    if (!bnLt(ws.cumThisRun, bn(stage.target))) {
      this.ctx.store.mutate((draft) => {
        draft.save.worlds[draft.save.activeWorld].stageIndex += 1;
      });
      this.emit("fx:stage", { name: stage.name, mul: stage.globalMul });
    }
  }

  // ---------- 成就 ----------

  metricValue(metric) {
    const save = this.save;
    const ws = this.ws;
    switch (metric) {
      case "clicks": return save.stats.clicks;
      case "cumThisRun": return bnToNum(ws.cumThisRun);
      case "perSecond": return bnToNum(perSecond(save, ws));
      case "producerLevels": return Object.values(ws.producers).reduce((a, b) => a + b, 0);
      case "prestiges": return save.stats.prestiges;
      case "offlineSeconds": return save.stats.offlineSeconds;
      case "events": return save.stats.events;
      case "unlockedWorlds": return save.unlockedWorlds.length;
      case "dimensionCores": return save.dimensionCores;
      default: return 0;
    }
  }

  checkAchievements() {
    const save = this.save;
    for (const ach of ACHIEVEMENTS) {
      if (save.achievements[ach.id]) continue;
      if (this.metricValue(ach.metric) >= ach.target) {
        this.ctx.store.mutate((draft) => {
          draft.save.achievements[ach.id] = true;
          draft.save.gems += ach.gem;
        });
        track("achievement", { id: ach.id, gem: ach.gem });
        this.emit("fx:achievement", ach);
      }
    }
  }

  // ---------- 离线 ----------

  settleOffline() {
    const save = this.save;
    const ws = this.ws;
    const lastSeen = ws.lastSeen || Date.now();
    const awayMs = Date.now() - lastSeen;
    if (awayMs < OFFLINE_MIN_MS) return;
    const res = offlineEarnings(save, ws, awayMs);
    if (res.seconds <= 0 || bnZeroEq(res.amount)) return;
    this.ctx.store.mutate((draft) => {
      const dws = draft.save.worlds[draft.save.activeWorld];
      dws.resource = bnAdd(dws.resource, res.amount);
      dws.cumThisRun = bnAdd(dws.cumThisRun, res.amount);
      draft.save.stats.offlineSeconds += res.seconds;
    });
    this.emit("fx:offline", res);
  }

  flush() {
    if (!this.ctx) return;
    persistSave(this.save);
  }

  // 重置存档：清掉本地档（及预留云存档）后重载到新档。
  resetSave() {
    wipeSave();
    if (typeof window !== "undefined") window.location.reload();
  }
}

// ---------- 内部小数工具（避免引擎导出过多） ----------

function bnZeroEq(v) { return !v || v.m === 0; }
function bnToNum(v) { return v.m * Math.pow(10, v.e); }
function subBn(a, b) { return bnSub(a, b); }
function bnGtSafe(a, b) {
  if (a.e !== b.e) return a.e > b.e;
  return a.m > b.m;
}
function producerVisibleSafe(world, ws, p) {
  if (p.unlock <= 0) return true;
  return !bnLt(ws.cumThisRun, bn(p.unlock));
}
function producerRateSafe(world, ws, asc, id) {
  // 与 engine.producerRate 同口径，避免循环导入
  const p = world.producers.find((x) => x.id === id);
  if (!p) return bnZero();
  const level = ws.producers[id] || 0;
  if (level <= 0) return bnZero();
  const solo = asc.prodMul[id] || 1;
  const ms = world.milestoneEvery ? Math.pow(world.milestoneMul, Math.floor(level / world.milestoneEvery)) : 1;
  return bn(p.baseRate * level * solo * ms);
}
