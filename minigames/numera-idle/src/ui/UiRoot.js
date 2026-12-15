/**
 * UI 根：竖屏骨架（HUD / 场景核心 / 目标卡 / 生产者抽屉 / 散落入口 / 专属面板 / 浮字通知）。
 * UI 只读 save 快照，指令经 events 发往系统；不直接改账本。
 */
import "./styles.css";
import { WORLDS, getWorld, ASCENSION_TREE, ACHIEVEMENTS } from "../config/worlds.js";
import {
  perSecond, clickValue, producerCost, maxAffordable, nextStage, prestigeGain,
  canPrestige, upgradeRequirementMet, ascensionBonuses, globalMultiplier,
} from "../core/engine.js";
import { bn, bnFormat, bnLt, bnToNumber } from "../core/big.js";
import { getSkin } from "./skins/registry.js";

const BUY_MODES = ["1", "10", "100", "max"];

const ENTRIES = [
  { id: "research", label: "研究", icon: "🔬", pos: "pos-l1" },
  { id: "ascension", label: "传承", icon: "🔱", pos: "pos-r1" },
  { id: "achievements", label: "成就", icon: "🏆", pos: "pos-l2" },
  { id: "codex", label: "图鉴", icon: "📖", pos: "pos-r2" },
  { id: "shop", label: "补给", icon: "🎁", pos: "pos-r3" },
  { id: "profile", label: "档案", icon: "📊", pos: "pos-l3" },
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export class UiRoot {
  constructor() {
    this.store = null;
    this.events = null;
    this.host = null;
    this.buyMode = "1";
    this.currentEntry = null;
    this.skin = null;
    this.eventSprite = null;
    this.eventSpriteNode = null;
    this.floats = [];
    this.disposers = [];
    this.resetArmed = false;
    this.resetArmTimer = null;
  }

  init(host) {
    this.host = host;
    this.buildShell();
  }

  // 触摸/点击统一入口：pointerdown 优先，click 兜底，500ms 内去重，避免 WebView 吞事件或重复触发。
  onPress(el, handler) {
    let last = 0;
    const fire = (e) => {
      if (e) e.preventDefault();
      const now = Date.now();
      if (now - last < 500) return;
      last = now;
      handler();
    };
    el.addEventListener("pointerdown", fire);
    el.addEventListener("click", fire);
  }

  bind(store, events) {
    this.store = store;
    this.events = events;

    this.disposers.push(events.on("fx:click", (p) => { this.spawnFloat(p.value); this.skin?.audio?.play("produce"); }));
    this.disposers.push(events.on("fx:buy", () => { this.skin?.audio?.play("produce"); }));
    this.disposers.push(events.on("fx:upgrade", () => this.toast("研究完成")));
    this.disposers.push(events.on("fx:prestige", (p) => this.banner("转生完成", `获得 ${p.gain} 传承货币`)));
    this.disposers.push(events.on("fx:dimension", (p) => this.banner("超维跃迁", `获得 ${p.cores} 点超维核心`)));
    this.disposers.push(events.on("fx:ascension", () => this.toast("传承节点已强化")));
    this.disposers.push(events.on("fx:unlock", () => this.toast("新世界已解锁")));
    this.disposers.push(events.on("fx:event-spawn", (ev) => { this.eventSprite = ev; this.renderEventSprite(); this.skin?.audio?.play("event"); }));
    this.disposers.push(events.on("fx:event-despawn", () => { this.eventSprite = null; this.renderEventSprite(); }));
    this.disposers.push(events.on("fx:event-reward", (p) => {
      this.eventSprite = null; this.renderEventSprite();
      this.skin?.audio?.play("collect");
      if (p.kind === "rate") this.toast(`黄金事件：+${bnFormat(p.amount)}`);
      else this.toast("黄金事件：30 秒全局 ×2");
    }));
    this.disposers.push(events.on("fx:achievement", (a) => this.toast(`成就达成：${a.name}（+${a.gem} 宝石）`, "good")));
    this.disposers.push(events.on("fx:offline", (r) => this.banner("离线收益", `离开 ${Math.floor(r.seconds)} 秒 · 效率 ${Math.round(r.eff * 100)}% · 收获 ${bnFormat(r.amount)}`)));
    this.disposers.push(events.on("fx:shop", (p) => {
      if (p.kind === "gemDaily") this.toast(`+${p.gems} 宝石`);
      else if (p.kind === "collectRate") this.toast(`领取产量：+${bnFormat(p.amount)}`);
      else this.toast("增益已生效");
    }));

    this.disposers.push(store.subscribe(() => this.refreshLists()));

    this.coachStarted = false;
  }

  // ---------- 首次启动教练引导 ----------

  get coachSteps() {
    return [
      { target: this.coreBtn, title: "① 点核心赚资源", body: "点一下中央核心就产出资源，连点越快、赚得越多。这是你最初的收入来源。" },
      { target: this.goalAction, title: "② 买自动生产者", body: "点「生产」打开清单，买下自动工人和装置。你不点、甚至离线时，它们也在持续帮你产出。" },
      { target: this.entryDock, title: "③ 六个功能入口", body: "周围环绕的按钮分别是：研究（强化）、传承（转生）、成就（奖励）、图鉴（世界）、补给（商店）、档案（数据）。" },
      { target: this.entryButtons.ascension, title: "④ 转生：重置换永久强化", body: "产出攒够门槛后可转生：清空本轮进度，换传承货币，拿去买永久强化，下一轮起步更快。点这个「传承」入口即可操作。" },
      { target: this.coreBtn, title: "⑤ 超维跃迁：长线永久加成", body: "转生满 5 次可超维跃迁，换超维核心；每点核心让全局产出永久 +50%，而且不会随转生消失。" },
    ];
  }

  startCoach() {
    const save = this.store.get().save;
    if (save.tutorial?.done) return;
    this.coachStep = 0;
    this.showCoachStep();
  }

  showCoachStep() {
    const steps = this.coachSteps;
    if (this.coachStep >= steps.length) { this.finishCoach(); return; }
    this.clearCoachSpot();
    const s = steps[this.coachStep];
    s.target.classList.add("coach-on");
    this.coachTitle.textContent = s.title;
    this.coachBody.textContent = s.body;
    this.coachNext.textContent = this.coachStep === steps.length - 1 ? "开始游戏" : "下一步";
    this.coach.style.display = "flex";
  }

  nextCoach() { this.coachStep += 1; this.showCoachStep(); }
  skipCoach() { this.finishCoach(); }

  finishCoach() {
    this.clearCoachSpot();
    this.coach.style.display = "none";
    this.store.mutate((d) => { d.save.tutorial = d.save.tutorial || {}; d.save.tutorial.done = true; });
    this.events.emit("save:flush");
  }

  clearCoachSpot() {
    this.coachSteps.forEach((s) => { if (s.target) s.target.classList.remove("coach-on"); });
  }

  // ---------- 面板帮助气泡 ----------

  toggleHelp() {
    this.helpOpen = !this.helpOpen;
    let bubble = this.panelBody.querySelector(".help-bubble");
    if (!this.helpOpen) { if (bubble) bubble.remove(); return; }
    if (bubble) return;
    bubble = el("div", "help-bubble");
    bubble.append(el("div", "hb-title", "这个面板是做什么的"));
    bubble.append(el("div", "hb-body", this.helpText()));
    this.panelBody.prepend(bubble);
  }

  helpText() {
    const map = {
      research: "用资源完成研究，永久强化点击或产出。部分研究有前置条件（先把对应生产者升到指定等级、或累计产出达标），满足后即可购买。",
      ascension: "转生后获得传承货币，在这里兑换永久强化：产能、点击、专属生产者加成、成本优惠、离线效率，乃至自动采购/自动点击。强化跨转生保留。",
      achievements: "完成各类目标即可领宝石奖励，宝石用于在补给商店兑换永久产能或解锁新世界。进度会自动统计，达成即发奖。",
      profile: "这里是你的成绩单：每秒产出、累计点击、生产者等级、转生次数、离线时长、事件与核心数量，以及当前全局总倍率。",
      codex: "图鉴展示可游玩的世界。每个世界有独立的生产者、阶段目标与配色；用宝石解锁新世界后可随时切换装备。",
      shop: "补给商店：每日领宝石、短时双倍增益、直接领取一批产量，或用宝石逐级提升永久全局产能。",
    };
    return map[this.currentEntry] || "";
  }

  // ---------- 骨架 ----------

  buildShell() {
    this.host.innerHTML = "";

    // 顶部 HUD
    this.hud = el("div", "hud");
    this.resBlock = el("div", "res-block");
    this.resNum = el("div", "res-num", "0");
    this.resRate = el("div", "res-rate", "0/s");
    this.resBlock.append(this.resNum, this.resRate);
    this.hudRight = el("div", "hud-right");
    this.gemChip = el("button", "hud-chip");
    this.gemChip.innerHTML = '<span class="icon">💎</span><span class="gem-num">0</span>';
    this.hudRight.append(this.gemChip);
    this.hud.append(this.resBlock, this.hudRight);

    // 场景核心
    this.scene = el("div", "scene");
    this.worldTag = el("div", "world-tag", "");
    this.coreBtn = el("button", "core-btn");
    this.coreLabel = el("div", "core-label", "点击核心");
    this.coreRate = el("div", "core-rate", "");
    this.coreBtn.append(this.worldTag, this.coreLabel, this.coreRate);
    this.scene.append(this.coreBtn);
    this.eventLayer = el("div", "event-layer");
    this.scene.append(this.eventLayer);

    // 散落入口
    this.entryDock = el("div", "entry-dock");
    this.entryButtons = {};
    for (const ent of ENTRIES) {
      const b = el("button", `entry-btn ${ent.pos}`);
      b.innerHTML = `<span class="e-icon">${ent.icon}</span><span class="e-label">${ent.label}</span>`;
      this.onPress(b, () => this.openPanel(ent.id));
      this.entryButtons[ent.id] = b;
      this.entryDock.append(b);
    }

    // 目标卡：内部版式由当前皮肤 buildGoal 填充（世界专属底部操作栏）
    this.goal = el("div", "goal-card");
    this.goalTop = null;
    this.goalAction = null;

    // 独立悬浮转生按钮（不占用生产按钮；达标才出现，二次点击确认）
    this.prestigePill = el("button", "prestige-pill");
    this.prestigePill.innerHTML = '<span class="pp-icon">🔱</span><span class="pp-text">转生</span>';
    this.prestigePill.style.display = "none";
    this.prestigeArmed = false;
    this.prestigeArmTimer = null;

    // 生产者抽屉
    this.drawer = el("div", "drawer");
    this.drawerHead = el("div", "drawer-head");
    this.drawerTitle = el("h3", "", "生产实体");
    this.drawerClose = el("button", "btn-ghost drawer-close", "✕ 收起");
    this.buyModes = el("div", "buy-modes");
    for (const m of BUY_MODES) {
      const b = el("button", m === this.buyMode ? "active" : "", m === "max" ? "Max" : `×${m}`);
      this.onPress(b, () => { this.buyMode = m; this.refreshModes(); this.refreshLists(); });
      this.buyModes.append(b);
    }
    this.onPress(this.drawerClose, () => this.toggleDrawer(false));
    this.drawerHead.append(this.drawerTitle, this.drawerClose, this.buyModes);
    this.prodList = el("div", "prod-list");
    this.drawer.append(this.drawerHead, this.prodList);

    this.floatLayer = el("div", "float-layer");
    this.toastStack = el("div", "toast-stack");

    // 专属面板
    this.panel = el("div", "entry-panel");
    this.panelHead = el("div", "panel-head");
    this.panelTitle = el("h2", "");
    this.panelHelp = el("button", "btn-help", "?");
    this.panelClose = el("button", "btn-ghost", "✕");
    this.onPress(this.panelHelp, () => this.toggleHelp());
    this.onPress(this.panelClose, () => this.closePanel());
    this.panelHead.append(this.panelTitle, this.panelHelp, this.panelClose);
    this.panelBody = el("div", "panel-body");
    this.panel.append(this.panelHead, this.panelBody);

    // 首次启动分步教练引导
    this.coach = el("div", "coach");
    this.coachBubble = el("div", "coach-bubble");
    this.coachTitle = el("div", "coach-title", "");
    this.coachBody = el("div", "coach-body", "");
    this.coachFoot = el("div", "coach-foot");
    this.coachSkip = el("button", "btn-ghost coach-skip", "跳过");
    this.coachNext = el("button", "btn-primary", "下一步");
    this.onPress(this.coachSkip, () => this.skipCoach());
    this.onPress(this.coachNext, () => this.nextCoach());
    this.coachFoot.append(this.coachSkip, this.coachNext);
    this.coachBubble.append(this.coachTitle, this.coachBody, this.coachFoot);
    this.coach.append(this.coachBubble);
    this.coachStep = 0;
    this.helpOpen = false;

    this.host.append(this.hud, this.scene, this.entryDock, this.goal, this.prestigePill, this.drawer, this.floatLayer, this.toastStack, this.panel, this.coach);
    this.panel.style.display = "none";
    this.coach.style.display = "none";

    this.coreBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.events.emit("core:click");
      this.pulseCore();
    });
    this.onPress(this.prestigePill, () => this.onPrestigeTap());
    this.onPress(this.gemChip, () => { this.toggleDrawer(false); this.openPanel("shop"); });
  }

  // ---------- 帧刷新 ----------

  render(state) {
    const save = state.save;
    if (!save) return;
    const ws = save.worlds[save.activeWorld];
    if (!ws) return;
    const world = getWorld(ws.worldId);
    this.skin = getSkin(world);
    this.skin.applyTheme(document.documentElement, this.host);

    // 设置落档后同步到皮肤：音效静音、手动减弱动效
    this.skin.forceReducedMotion = !!save.settings.reducedMotion;
    this.skin.audio.muted = !save.settings.sfx;
    this.host.classList.toggle("reduced-motion", this.skin.forceReducedMotion);

    const skinKey = this.skin.constructor.id;
    const views = this._producerViews(save, ws, world);
    const sceneCtx = { save, ws, world, views, ui: this._ui() };
    // 场景签名：世界 + 已购生产者及其等级 + 阶段；购买/升级/阶段推进后场景随成长重建
    const sceneSig = `${world.id}|${ws.stageIndex}|${Object.entries(ws.producers)
      .filter(([, v]) => v > 0).map(([k, v]) => `${k}:${v}`).join(",")}`;
    if (this._skinKey !== skinKey || this._sceneSig !== sceneSig) {
      this._skinKey = skinKey;
      this._sceneSig = sceneSig;
      this.decorateCore();
      this.decorateScene(sceneCtx);
    }

    // 场景母题与核心尺寸随皮肤切换
    this.scene.className = `scene scene-${this.skin.layout.scene}`;
    const coreSize = this.skin.layout.coreSize || 190;
    this.coreBtn.style.width = `${coreSize}px`;
    this.coreBtn.style.height = `${coreSize}px`;

    const rate = perSecond(save, ws);
    this.resNum.textContent = bnFormat(ws.resource);
    this.resRate.textContent = `${bnFormat(rate)}/s`;
    this.coreRate.textContent = `点击 +${bnFormat(clickValue(save, ws))}`;
    this.coreLabel.textContent = this.skin.core.label;
    this.worldTag.textContent = `${world.name} · ${world.subtitle}`;
    this.gemChip.querySelector(".gem-num").textContent = String(save.gems);

    if (!this.coachStarted) { this.coachStarted = true; this.startCoach(); }
    this.renderGoal(save, ws, world);
    this.renderEventSprite();
  }

  // 交互上下文：传给皮肤卡片/目标栏构建，避免皮肤直接持有事件总线
  _ui() {
    return {
      onPress: (node, fn) => this.onPress(node, fn),
      onBuy: (id) => this.events.emit("producer:buy", { id, mode: this.buyMode }),
      toast: (msg) => this.toast(msg),
      onAction: () => this.toggleDrawer(!this.host.classList.contains("drawer-open")),
      onPrestige: () => this.onPrestigeTap(),
    };
  }

  renderGoal(save, ws, world) {
    const stage = nextStage(ws);
    const goalTitle = stage ? `阶段 · ${stage.name}` : "阶段已全部通关";
    const goalSub = stage
      ? `${bnFormat(ws.cumThisRun)} / ${bnFormat(bn(stage.target))}`
      : "继续累积以冲击转生";

    // 转生条件常驻显示：未达标写清门槛与差距，达标写清预计收益
    const threshold = world.prestige.threshold;
    const cumNum = bnToNumber(ws.cumThisRun);
    const progress = Math.min(1, cumNum / threshold);
    const eligible = canPrestige(save, ws);
    const gain = prestigeGain(save, ws);
    const prestige = {
      eligible,
      gain,
      progress,
      text: eligible
        ? `✅ 可转生 · 预计 +${gain} 传承货币（清空本轮，换永久强化）`
        : `转生需累计产出 ${bnFormat(ws.cumThisRun)} / ${bnFormat(bn(threshold))}（还差 ${bnFormat(bn(Math.max(0, threshold - cumNum)))}）`,
    };

    const view = {
      goalTitle,
      goalSub,
      actionLabel: this.skin.layout.actionLabel || "生产",
      prestige,
    };
    this.goal.innerHTML = "";
    this.goal.append(this.skin.buildGoal(view, this._ui()));
    this.goalAction = this.goal.querySelector(".btn-primary, .goal-action");

    // 转生为独立悬浮按钮：达标才出现；不占用生产操作
    if (!eligible) {
      this.disarmPrestige();
      this.prestigePill.style.display = "none";
      return;
    }
    this.prestigePill.style.display = "flex";
    this.prestigePill.querySelector(".pp-text").textContent = this.prestigeArmed ? "确认转生？" : `转生 +${gain}`;
  }

  onPrestigeTap() {
    if (!this.prestigeArmed) {
      // 第一次点击：进入待确认状态，3 秒内不点第二次自动取消
      this.prestigeArmed = true;
      this.prestigePill.classList.add("armed");
      this.prestigePill.querySelector(".pp-text").textContent = "确认转生？";
      if (this.prestigeArmTimer) clearTimeout(this.prestigeArmTimer);
      this.prestigeArmTimer = setTimeout(() => this.disarmPrestige(), 3000);
      return;
    }
    // 第二次点击：确认执行
    this.disarmPrestige();
    this.events.emit("prestige:do");
  }

  disarmPrestige() {
    this.prestigeArmed = false;
    this.prestigePill.classList.remove("armed");
    if (this.prestigeArmTimer) { clearTimeout(this.prestigeArmTimer); this.prestigeArmTimer = null; }
  }

  renderEventSprite() {
    const ev = this.skin?.eventSprite || { icon: "⭐", tint: "#f2b25c" };
    if (!this.eventSpriteNode) {
      const s = el("button", "event-sprite", ev.icon);
      this.onPress(s, () => this.events.emit("event:collect"));
      this.eventLayer.append(s);
      this.eventSpriteNode = s;
    }
    const node = this.eventSpriteNode;
    node.textContent = ev.icon;
    node.style.setProperty("--sprite-tint", ev.tint);
    if (!this.eventSprite) { node.style.display = "none"; return; }
    node.style.display = "flex";
    node.style.left = `${12 + this.eventSprite.x * 70}%`;
    node.style.top = `${10 + this.eventSprite.y * 60}%`;
  }

  pulseCore() {
    this.coreBtn.style.transform = "scale(.94)";
    setTimeout(() => { this.coreBtn.style.transform = ""; }, 90);
  }

  // 皮肤切换时重建核心造型装饰与场景粒子
  decorateCore() {
    this.coreBtn.className = `core-btn ${this.skin.core.shape}`;
    this.coreBtn.querySelectorAll(".cookie-chip, .neon-star").forEach((c) => c.remove());
    this.skin.coreDecor(this.coreBtn);
  }

  decorateScene(ctx) {
    this.scene.querySelectorAll(".scene-particle, .scene-deco").forEach((p) => p.remove());
    this.skin.sceneDecor(this.scene, ctx || {});
  }

  // ---------- 列表刷新 ----------

  refreshLists() {
    if (!this.store) return;
    const save = this.store.get().save;
    if (!save) return;
    this.renderProducers(save);
    if (this.panel.style.display !== "none") this.renderPanel(save);
  }

  refreshModes() {
    [...this.buyModes.children].forEach((b, i) => {
      b.classList.toggle("active", BUY_MODES[i] === this.buyMode);
    });
  }

  // 生产者展示视图（场景 act 与抽屉卡片共用同一份计算结果）
  _producerViews(save, ws, world) {
    const asc = ascensionBonuses(save);
    const views = [];
    for (const p of world.producers) {
      const visible = p.unlock <= 0 || !bnLt(ws.cumThisRun, bn(p.unlock));
      const lvl = ws.producers[p.id] || 0;
      const count = this.buyMode === "max" ? maxAffordable(world, ws, asc, p.id) : Number(this.buyMode);
      const cost = producerCost(world, ws, asc, p.id, Math.max(1, count));
      const canBuy = count > 0 && !bnLt(ws.resource, cost);
      views.push({
        p,
        view: {
          name: p.name,
          level: lvl,
          visible,
          metaText: visible
            ? `等级 ${lvl} · 单个 ${bnFormat(bn(p.baseRate * Math.max(1, lvl)))} /s`
            : `累计产出达到 ${bnFormat(bn(p.unlock))} 解锁`,
          lockedText: "未解锁",
          costText: bnFormat(cost),
          count,
          canBuy,
          buyLabel: this.buyMode === "max" ? `买 ${count}` : `×${count}`,
        },
      });
    }
    return views;
  }

  renderProducers(save) {
    const ws = save.worlds[save.activeWorld];
    if (!ws) return;
    const world = getWorld(ws.worldId);
    // 按当前世界解析皮肤：切换世界后不得复用上一世界的旧皮肤实例
    const skin = getSkin(world);
    if (!this.skin) this.skin = skin;
    const ui = this._ui();
    this.prodList.innerHTML = "";
    this.prodList.className = `prod-list ${skin.layout.producerLayout} cols-${skin.layout.producerCols}`;

    for (const { p, view } of this._producerViews(save, ws, world)) {
      this.prodList.append(skin.buildProducerCard(p, view, ui));
    }
  }

  // ---------- 专属面板 ----------

  openPanel(id) {
    this.currentEntry = id;
    this.helpOpen = false;
    this.toggleDrawer(false);
    const ent = ENTRIES.find((e) => e.id === id);
    this.panelTitle.textContent = ent ? `${ent.icon} ${ent.label}` : "";
    const save = this.store.get().save;
    this.renderPanel(save);
    this.panel.style.display = "flex";
  }

  closePanel() {
    this.panel.style.display = "none";
    this.currentEntry = null;
  }

  toggleDrawer(open) {
    this.drawer.classList.toggle("open", open);
    this.host.classList.toggle("drawer-open", open);
  }

  renderPanel(save) {
    this.panelBody.innerHTML = "";
    switch (this.currentEntry) {
      case "research": this.renderResearch(save); break;
      case "ascension": this.renderAscension(save); break;
      case "achievements": this.renderAchievements(save); break;
      case "profile": this.renderProfile(save); break;
      case "codex": this.renderCodex(save); break;
      case "shop": this.renderShop(save); break;
      default: break;
    }
  }

  // 研究：研究所条目流
  renderResearch(save) {
    const ws = save.worlds[save.activeWorld];
    const world = getWorld(ws.worldId);
    const list = el("div", "lab-list");
    for (const u of world.upgrades) {
      const owned = ws.upgrades.includes(u.id);
      const met = upgradeRequirementMet(world, ws, u);
      const row = el("div", "lab-row" + (owned ? " owned" : ""));
      const chip = el("div", "lab-chip", owned ? "✓" : kindIcon(u.kind));
      const info = el("div", "lab-info");
      info.append(el("div", "u-name", u.name || upgradeName(u)));
      info.append(el("div", "u-desc", upgradeDesc(u)));
      const right = el("div", "lab-action");
      if (owned) {
        right.append(el("div", "node-lvl", "已拥有"));
      } else {
        const cant = !met || bnLt(ws.resource, bn(u.cost));
        right.append(el("div", "p-cost" + (cant ? " cant" : ""), bnFormat(bn(u.cost))));
        const btn = el("button", "btn-small" + (cant ? " disabled" : ""), met ? "研究" : "未满足");
        this.onPress(btn, () => {
          if (cant) { this.toast(met ? "资源不足" : "前置未满足"); return; }
          this.events.emit("upgrade:buy", { id: u.id });
        });
        right.append(btn);
      }
      row.append(chip, info, right);
      list.append(row);
    }
    this.panelBody.append(list);
  }

  // 传承：分支树 + 摘要 + 跃迁胶囊
  renderAscension(save) {
    const ws = save.worlds[save.activeWorld];
    const world = getWorld(ws.worldId);
    const gain = prestigeGain(save, ws);
    const can = canPrestige(save, ws);
    const threshold = world.prestige.threshold;
    const cumNum = bnToNumber(ws.cumThisRun);

    // 白话说明：转生是什么、有什么用
    const explainer = el("div", "explain-strip");
    explainer.append(el("div", "e-title", "🔱 转生是怎么回事"));
    explainer.append(el("div", "e-body", "产出攒够门槛后可转生：清空本轮的资源、生产者与研究，换取「传承货币」。货币在下方传承树购买永久强化；转生后每一轮都起步更快，是越玩越强的核心循环。"));

    const summary = el("div", "asc-summary");
    summary.append(
      statBlock("传承货币", String(ws.prestigeCurrencies)),
      statBlock("转生次数", String(save.prestigeCount)),
      statBlock("超维核心", String(save.dimensionCores)),
    );
    const nextRow = el("div", "asc-next-row");
    const nextText = el("div", "asc-next", can
      ? `累计 ${bnFormat(ws.cumThisRun)} / ${bnFormat(bn(threshold))} · 转生预计 +${gain} 货币`
      : `累计 ${bnFormat(ws.cumThisRun)} / ${bnFormat(bn(threshold))}，还差 ${bnFormat(bn(Math.max(0, threshold - cumNum)))} 可转生`);
    const prestigeBtn = el("button", "btn-small" + (can ? "" : " disabled"), can ? "转生" : "未达标");
    this.onPress(prestigeBtn, () => {
      if (!can) { this.toast("累计产出尚未达标"); return; }
      this.disarmPrestige();
      this.events.emit("prestige:do");
      this.closePanel();
    });
    nextRow.append(nextText, prestigeBtn);
    summary.append(nextRow);

    const tree = el("div", "asc-tree");
    for (const node of ASCENSION_TREE) {
      const lvl = save.ascension[node.id] || 0;
      const maxed = lvl >= node.max;
      const reqOk = !node.req || (save.ascension[node.req.node] || 0) >= node.req.level;
      const cost = Math.ceil(node.costBase * Math.pow(node.mul, lvl));
      const row = el("div", "asc-node" + (maxed ? " maxed" : "") + (reqOk ? "" : " locked"));
      const pips = el("div", "asc-pips");
      for (let i = 0; i < node.max; i++) {
        pips.append(el("i", i < lvl ? "on" : ""));
      }
      const info = el("div", "asc-info");
      info.append(el("div", "n-name", node.name));
      info.append(el("div", "n-desc", node.desc));
      const act = el("div", "asc-action");
      if (!maxed) {
        const btn = el("button", "btn-small" + (!reqOk || save.prestigeCurrencies < cost ? " disabled" : ""), reqOk ? `升级 ${cost}` : "前置");
        this.onPress(btn, () => {
          if (!reqOk) { this.toast("前置节点未满足"); return; }
          if (save.prestigeCurrencies < cost) { this.toast("传承货币不足"); return; }
          this.events.emit("ascension:buy", { id: node.id });
        });
        act.append(btn);
      } else {
        act.append(el("div", "node-lvl", "已满级"));
      }
      row.append(pips, info, act);
      tree.append(row);
    }

    const dim = el("div", "asc-dim");
    const dimCores = Math.floor(save.prestigeCount / 5);
    const dimReady = save.prestigeCount >= 5;
    dim.append(el("div", "n-name", "🌀 超维跃迁"));
    dim.append(el("div", "u-desc",
      `条件：累计转生 5 次（当前 ${save.prestigeCount}/5）。` +
      `收益：每 5 次转生换 1 点超维核心，每点让全局产出永久 +50%，核心不会因转生消失。` +
      `代价：跃迁会清空本轮进度，并把传承树等级重置回 0。`));
    const dimBtn = el("button", "btn-primary" + (dimReady ? "" : " disabled"), dimReady ? `跃迁（+${dimCores} 核心）` : "未达转生 5 次");
    this.onPress(dimBtn, () => {
      if (!dimReady) { this.toast("转生次数不足，先完成 5 次转生"); return; }
      this.events.emit("dimension:ascend");
    });
    dim.append(dimBtn);

    this.panelBody.append(explainer, summary, tree, dim);
  }

  // 成就：徽章墙
  renderAchievements(save) {
    const ws = save.worlds[save.activeWorld];
    const wall = el("div", "badge-wall");
    for (const ach of ACHIEVEMENTS) {
      const done = !!save.achievements[ach.id];
      const cur = this.metricFor(save, ws, ach.metric);
      const pct = Math.min(1, cur / ach.target);
      const badge = el("div", "badge" + (done ? " done" : ""));
      const ring = el("div", "badge-ring");
      ring.style.background = `conic-gradient(var(--good) ${pct * 360}deg, rgba(255,255,255,.1) 0deg)`;
      const medal = el("div", "badge-medal", done ? "🏆" : "🔒");
      ring.append(medal);
      const name = el("div", "a-name", ach.name);
      const prog = el("div", "node-lvl", done ? `+${ach.gem} 🏆` : `${Math.floor(cur)}/${ach.target}`);
      badge.append(ring, name, prog);
      wall.append(badge);
    }
    this.panelBody.append(wall);
  }

  metricFor(save, ws, metric) {
    switch (metric) {
      case "clicks": return save.stats.clicks;
      case "cumThisRun": return bnToNumber(ws.cumThisRun);
      case "perSecond": return bnToNumber(perSecond(save, ws));
      case "producerLevels": return Object.values(ws.producers).reduce((a, b) => a + b, 0);
      case "prestiges": return save.stats.prestiges;
      case "offlineSeconds": return save.stats.offlineSeconds;
      case "events": return save.stats.events;
      case "unlockedWorlds": return save.unlockedWorlds.length;
      case "dimensionCores": return save.dimensionCores;
      default: return 0;
    }
  }

  // 档案：数据仪表盘
  renderProfile(save) {
    const ws = save.worlds[save.activeWorld];
    const tiles = [
      ["每秒产出", bnFormat(perSecond(save, ws))],
      ["累计点击", String(save.stats.clicks)],
      ["生产者总等级", String(Object.values(ws.producers).reduce((a, b) => a + b, 0))],
      ["转生次数", String(save.stats.prestiges)],
    ];
    const tileGrid = el("div", "stat-tiles");
    for (const [k, v] of tiles) tileGrid.append(statBlock(k, v, "tile"));

    const mult = globalMultiplier(save, ws);
    const multBar = el("div", "mult-bar");
    multBar.append(el("div", "u-desc", "全局倍率"));
    multBar.append(el("div", "mult-value", `×${mult.toFixed(2)}`));
    const track = el("div", "mult-track");
    const fill = el("i"); fill.style.width = `${Math.min(100, Math.log10(mult + 1) * 30)}%`;
    track.append(fill);
    multBar.append(track);

    const rest = el("div", "profile-rest");
    const rows = [
      ["累计离线", `${Math.floor(save.stats.offlineSeconds)} 秒`],
      ["黄金事件", String(save.stats.events)],
      ["已解锁世界", `${save.unlockedWorlds.length} / ${WORLDS.length}`],
      ["超维核心", String(save.dimensionCores)],
    ];
    for (const [k, v] of rows) {
      const r = el("div", "row");
      r.append(el("span", "k", k), el("span", "", v));
      rest.append(r);
    }
    this.panelBody.append(tileGrid, multBar, rest);
    this.renderSettings(save);
  }

  // 设置：音效 / 减弱动效（音乐暂无播放管线，暂不暴露开关）
  renderSettings(save) {
    const sec = el("div", "settings-sec");
    sec.append(el("div", "sec-title", "⚙ 设置"));
    const rows = [
      { key: "sfx", label: "音效", desc: "点击、购买与事件提示音" },
      { key: "reducedMotion", label: "减弱动效", desc: "关闭场景漂浮、旋转等循环动画" },
    ];
    for (const r of rows) {
      const row = el("div", "setting-row");
      const info = el("div", "lab-info");
      info.append(el("div", "u-name", r.label));
      info.append(el("div", "u-desc", r.desc));
      const on = !!save.settings[r.key];
      const sw = el("button", "switch" + (on ? " on" : ""), on ? "开" : "关");
      this.onPress(sw, () => this.toggleSetting(r.key));
      row.append(info, sw);
      sec.append(row);
    }

    // 存档管理：两步确认的重置入口（清档后重载到新档）
    const danger = el("div", "settings-sec danger-zone");
    danger.append(el("div", "sec-title", "存档管理"));
    danger.append(el("div", "u-desc", "清空全部进度、宝石与已解锁世界，且不可恢复。"));
    const resetBtn = el("button", "btn-danger" + (this.resetArmed ? " armed" : ""), this.resetArmed ? "再次点击确认重置" : "重置存档");
    this.onPress(resetBtn, () => this.onResetTap(resetBtn));
    danger.append(resetBtn);
    sec.append(danger);

    this.panelBody.append(sec);
  }

  onResetTap(btn) {
    if (!this.resetArmed) {
      this.resetArmed = true;
      btn.classList.add("armed");
      btn.textContent = "再次点击确认重置";
      if (this.resetArmTimer) clearTimeout(this.resetArmTimer);
      this.resetArmTimer = setTimeout(() => this.disarmReset(btn), 3000);
      return;
    }
    this.disarmReset(btn);
    this.events.emit("save:reset");
  }

  disarmReset(btn) {
    this.resetArmed = false;
    if (btn) { btn.classList.remove("armed"); btn.textContent = "重置存档"; }
    if (this.resetArmTimer) { clearTimeout(this.resetArmTimer); this.resetArmTimer = null; }
  }

  toggleSetting(key) {
    this.store.mutate((d) => {
      d.save.settings = d.save.settings || {};
      d.save.settings[key] = !d.save.settings[key];
    });
    this.events.emit("save:flush");
  }

  // 图鉴：世界预览墙
  renderCodex(save) {
    const wall = el("div", "world-wall");
    for (const w of WORLDS) {
      const unlocked = save.unlockedWorlds.includes(w.id);
      const active = save.activeWorld === w.id;
      const card = el("div", "world-card" + (active ? " active" : ""));
      const banner = el("div", "world-banner");
      banner.style.background = `linear-gradient(135deg, ${w.theme.core}33, ${w.theme.accent}22)`;
      banner.append(el("div", "w-name", w.name));
      banner.append(el("div", "w-sub", w.subtitle));
      card.append(banner);
      const status = el("div", "u-desc", unlocked ? "已拥有" : `解锁价 💎${w.priceGems}`);
      const cant = !unlocked && save.gems < (w.priceGems || 0);
      const btn = el("button", "btn-small" + (active || cant ? " disabled" : ""), active ? "使用中" : unlocked ? "装备" : "解锁");
      this.onPress(btn, () => {
        if (unlocked) this.events.emit("world:equip", { id: w.id });
        else this.events.emit("world:unlock", { id: w.id });
      });
      card.append(status, btn);
      wall.append(card);
    }
    this.panelBody.append(wall);
  }

  // 补给：奖励堆
  renderShop(save) {
    const now = Date.now();
    const gemReady = now - (save.shopLastGem || 0) >= 24 * 3600_000;
    const permLevel = save.shopPermLevel || 0;
    const permCost = Math.ceil(100 * Math.pow(2, permLevel));

    const hero = el("div", "shop-hero");
    hero.append(el("div", "shop-icon", "💎"));
    const hInfo = el("div", "lab-info");
    hInfo.append(el("div", "u-name", "每日宝石"));
    hInfo.append(el("div", "u-desc", "看广告领取 25 宝石，每日一次"));
    const g1 = el("button", "btn-primary" + (gemReady ? "" : " disabled"), gemReady ? "领取" : "已领取");
    this.onPress(g1, () => { if (gemReady) this.events.emit("shop:claim", { kind: "gemDaily" }); });
    hero.append(hInfo, g1);

    const stack = el("div", "shop-stack");
    const offers = [
      { icon: "⚡", name: "限时双倍", desc: "30 分钟全局产出 ×2", kind: "doubleRate" },
      { icon: "📦", name: "领取产量", desc: "立即获得 1 小时当前产量", kind: "collectRate" },
      { icon: "🔮", name: `永久产能 Lv.${permLevel}`, desc: `每级 +10% 全局，逐级翻倍（${permCost} 💎）`, kind: "permanent", cant: save.gems < permCost },
    ];
    for (const o of offers) {
      const row = el("div", "offer-row");
      row.append(el("div", "lab-chip", o.icon));
      const info = el("div", "lab-info");
      info.append(el("div", "u-name", o.name));
      info.append(el("div", "u-desc", o.desc));
      const btn = el("button", "btn-small" + (o.cant ? " disabled" : ""), o.kind === "permanent" ? (o.cant ? "宝石不足" : "升级") : "领取");
      this.onPress(btn, () => {
        if (o.cant) { this.toast("宝石不足"); return; }
        this.events.emit("shop:claim", { kind: o.kind });
      });
      row.append(info, btn);
      stack.append(row);
    }
    this.panelBody.append(hero, stack);
  }

  // ---------- 浮字 / 通知 ----------

  spawnFloat(value) {
    const num = bnFormat(value);
    const f = el("div", "float-num", `+${num}`);
    const x = 30 + Math.random() * 40;
    f.style.left = `${x}%`;
    f.style.top = `${38 + Math.random() * 12}%`;
    this.floatLayer.append(f);
    setTimeout(() => f.remove(), 900);
  }

  toast(text, kind) {
    const t = el("div", "toast" + (kind ? " " + kind : ""), text);
    this.toastStack.append(t);
    setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 250); }, 2200);
  }

  banner(title, desc) {
    const old = this.host.querySelector(".banner");
    if (old) old.remove();
    const b = el("div", "banner");
    b.append(el("h3", "", title), el("p", "", desc));
    const btn = el("button", "btn-primary", "收下");
    this.onPress(btn, () => b.remove());
    b.append(btn);
    this.host.append(b);
    setTimeout(() => b.remove(), 6000);
  }

  dispose() {
    this.disposers.forEach((off) => { try { off(); } catch { /* ignore */ } });
    this.disposers = [];
  }
}

function statBlock(k, v, extra) {
  const b = el("div", "stat-block" + (extra ? " " + extra : ""));
  b.append(el("div", "stat-v", String(v)));
  b.append(el("div", "stat-k", k));
  return b;
}

function kindIcon(kind) {
  return { clickMul: "✦", clickFlat: "＋", clickPct: "✧", prodMul: "⬡", globalMul: "🌐", costDiscount: "🏷" }[kind] || "🔬";
}

function upgradeName(u) {
  const map = { clickMul: "点击强化", clickFlat: "点击固定", clickPct: "点击领悟", prodMul: "单体强化", globalMul: "全局产能", costDiscount: "成本优化" };
  return map[u.kind] || "研究";
}
function upgradeDesc(u) {
  switch (u.kind) {
    case "clickMul": return `点击收益 ×${u.value}`;
    case "clickFlat": return `点击固定 +${u.value}`;
    case "clickPct": return `点击额外 +${Math.round(u.value * 100)}% 当前产速`;
    case "prodMul": return "指定生产者产出 ×" + u.value;
    case "globalMul": return `全产出 ×${u.value}`;
    case "costDiscount": return "指定生产者成本 ×" + u.value;
    default: return "";
  }
}
