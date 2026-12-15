import { BaseSkin } from "../base-skin.js";
import { el, iconNode } from "../dom.js";
import { buildBackdrop } from "./bakery-backdrop.js";
import artOven from "./assets/p1-oven.png";
import artDough from "./assets/p2-dough.png";
import artChef from "./assets/p3-chef.png";
import artLine from "./assets/p4-line.png";
import artTruck from "./assets/p5-truck.png";
import artLighthouse from "./assets/p6-lighthouse.png";

/**
 * 饼干工厂皮肤：暖棕烘焙主题。
 * 场景为作坊柜台，生产者是竖向工位列，底部是订单票据卡。
 * 数值内核与本皮肤解耦；场景立绘由资源目录 PNG 提供，缺失自动回退 emoji。
 */
export class BakerySkin extends BaseSkin {
  static id = "bakery";

  assetBase = new URL("./", import.meta.url).href;

  theme = {
    bg: "radial-gradient(circle at 50% 26%, #4a321c, #170f09 74%)",
    core: "#f2b25c",
    accent: "#e8863a",
    card: "rgba(58,38,20,.82)",
    cardLine: "rgba(214,164,104,.25)",
  };

  core = {
    shape: "cookie",
    label: "烤一块饼干",
    particle: "crumb",
    glow: "color-mix(in srgb, var(--core) 35%, transparent)",
  };

  cards = { variant: "wood", radius: 14 };

  eventSprite = { icon: "🍪", tint: "#f2b25c" };

  layout = {
    scene: "counter",
    producerLayout: "station",
    producerCols: 1,
    bottom: "ticket",
    coreSize: 188,
    actionLabel: "出炉一批",
  };

  scene = {
    motif: "bakery-counter",
    particles: [
      { type: "crumb", count: 8, color: "#e8b97a", size: 6 },
      { type: "dust", count: 6, color: "#c9a878", size: 3 },
    ],
    decorations: [],
  };

  // 各生产者外观：立绘由资源目录 PNG 提供，缺失自动回退 emoji；frame 为卡片框色。
  producers = {
    p1: { icon: "🍪", art: artOven, frame: "#6b4423", tint: "#f2b25c", levelIcon: "🔥" },
    p2: { icon: "🥖", art: artDough, frame: "#7a5a34", tint: "#e8c48a", levelIcon: "🥨" },
    p3: { icon: "👨‍🍳", art: artChef, frame: "#8a6a44", tint: "#f0d8b0", levelIcon: "🧁" },
    p4: { icon: "🏭", art: artLine, frame: "#5a4632", tint: "#d8a878", levelIcon: "⚙️" },
    p5: { icon: "🚚", art: artTruck, frame: "#7a4a2a", tint: "#e89a6a", levelIcon: "📦" },
    p6: { icon: "🗼", art: artLighthouse, frame: "#6a5a4a", tint: "#d8c8a8", levelIcon: "🔦" },
  };

  producerIcon(producer) {
    return this.producers[producer.id]?.icon || producer.icon;
  }

  producerFrame(producer) {
    return this.producers[producer.id]?.frame || "";
  }

  producerTint(producer) {
    return this.producers[producer.id]?.tint || "";
  }

  constructor() {
    super();
    // 音效槽位预留；资源缺失时静默回退，不阻塞玩法
    this.audio.register("collect", new URL("./assets/audio/collect.wav", import.meta.url).href);
    this.audio.register("produce", new URL("./assets/audio/produce.wav", import.meta.url).href);
    this.audio.register("event", new URL("./assets/audio/event.wav", import.meta.url).href);
  }

  /** 核心饼干点缀：巧克力豆碎屑。 */
  coreDecor(container) {
    if (!this.motionEnabled) return;
    const chips = [
      { left: "30%", top: "24%", size: 7 },
      { left: "64%", top: "30%", size: 6 },
      { left: "42%", top: "66%", size: 7 },
      { left: "70%", top: "58%", size: 5 },
    ];
    for (const c of chips) {
      const chip = document.createElement("i");
      chip.className = "cookie-chip";
      chip.style.left = c.left;
      chip.style.top = c.top;
      chip.style.width = `${c.size}px`;
      chip.style.height = `${c.size}px`;
      container.append(chip);
    }
  }

  /** 场景：随生产者已购逐段进场的活化工坊。首级从抽屉卡片买出，之后可直接点场景事物升级。 */
  sceneDecor(scene, ctx) {
    const { views = [], ui, ws } = ctx;
    // 工坊地板基线
    scene.append(el("div", "scene-deco wk-floor"));
    // 叙事背景层：按阶段推进，置于演员之下
    scene.append(buildBackdrop(ws?.stageIndex || 0));

    for (const { p, view } of views) {
      if (view.level <= 0) continue; // 已购才进场
      scene.append(this._actor(scene, p, view, ui));
    }

    // 漂浮碎屑 / 面粉粒子
    if (!this.motionEnabled) return;
    for (const spec of this.scene.particles) {
      for (let i = 0; i < spec.count; i++) {
        const p = document.createElement("i");
        p.className = `scene-particle ${spec.type}`;
        p.style.left = `${Math.random() * 92 + 4}%`;
        p.style.top = `${Math.random() * 88 + 6}%`;
        p.style.background = spec.color;
        p.style.width = `${spec.size}px`;
        p.style.height = `${spec.size}px`;
        p.style.animationDelay = `${Math.random() * 6}s`;
        p.style.animationDuration = `${5 + Math.random() * 5}s`;
        scene.append(p);
      }
    }
  }

  /** 场景可点击事物：视觉 + 等级徽章 + 升级气泡；点击事物弹出自身气泡并收起其他。 */
  _actor(scene, p, view, ui) {
    const act = el("div", `scene-deco wk-act wk-${p.id}`);
    act.classList.add(`actor-tier-${this.actorTier(view.level)}`);

    // 等级越高，工坊里同单位越多；每份副本独立构建视觉，避免克隆异步立绘时序问题
    const units = el("div", "actor-units");
    const count = this.unitCount(view.level);
    for (let i = 0; i < count; i++) {
      units.append(this._visual(p.id));
    }
    act.append(units);
    act.append(el("span", "wk-lv", `Lv.${view.level}`));

    const pop = el("div", "wk-up-pop");
    const cost = el("div", "wk-cost" + (view.canBuy ? "" : " cant"), view.costText);
    const btn = el("button", "wk-btn" + (view.canBuy ? "" : " disabled"), view.buyLabel);
    ui.onPress(btn, () => {
      if (!view.canBuy) { ui.toast("资源不足"); return; }
      ui.onBuy(p.id);
    });
    pop.append(cost, btn);
    act.append(pop);

    ui.onPress(act, () => {
      const open = scene.querySelector(".wk-up-pop.open");
      if (open && open !== pop) open.classList.remove("open");
      pop.classList.toggle("open");
    });
    return act;
  }

  /** 立绘节点：有 PNG 时挂载图片，缺失回退 emoji。 */
  _artNode(art, fallback, sizeClass) {
    const node = el("div", `wk-art ${sizeClass}`, fallback);
    this.mountProducerArt(node, art, fallback);
    return node;
  }

  /** 按生产者 id 取场景视觉子树。 */
  _visual(id) {
    switch (id) {
      case "p1": return this._ovenVisual();
      case "p2": return this._doughVisual();
      case "p3": return this._chefVisual();
      case "p4": return this._lineVisual();
      case "p5": return this._cartVisual();
      case "p6": return this._lighthouseVisual();
      default: return this._artNode(null, "🍪", "wk-art-oven");
    }
  }

  /** 小烤箱：炉门烤着面包，顶部蒸汽缓缓升起。 */
  _ovenVisual() {
    const wrap = el("div", "wk-oven-wrap");
    wrap.append(this._artNode(this.producers.p1.art, "🍪", "wk-art-oven"));
    const steam = el("div", "wk-steam");
    steam.append(el("i"), el("i"));
    wrap.append(steam);
    return wrap;
  }

  /** 面团工位：师傅在案板上揉面，身体随揉压上下起伏。 */
  _doughVisual() {
    const wrap = el("div", "wk-station wk-dough-wrap");
    wrap.append(this._artNode(this.producers.p2.art, "🥖", "wk-art-dough"));
    return wrap;
  }

  /** 甜点师：在托盘上挤花装饰，手腕随挤花轻轻下压。 */
  _chefVisual() {
    const wrap = el("div", "wk-station wk-chef-wrap");
    wrap.append(this._artNode(this.producers.p3.art, "👨‍🍳", "wk-art-chef"));
    return wrap;
  }

  /** 流水线：传送带流光带动，饼干从左送到右。 */
  _lineVisual() {
    const line = el("div", "wk-line-inner");
    line.append(this._artNode(this.producers.p4.art, "🏭", "wk-art-line"));
    line.append(el("div", "wk-belt-sheen"));
    return line;
  }

  /** 车队：送货小车驶出工坊，循环往返。 */
  _cartVisual() {
    const cart = el("div", "wk-cart-inner");
    cart.append(this._artNode(this.producers.p5.art, "🚚", "wk-art-truck"));
    return cart;
  }

  /** 群岛灯塔：角落塔楼，光束来回扫过港湾。 */
  _lighthouseVisual() {
    const tower = el("div", "wk-lighthouse-inner");
    tower.append(this._artNode(this.producers.p6.art, "🗼", "wk-art-light"));
    tower.append(el("div", "wk-beam"));
    return tower;
  }

  /** 工位卡片：木质台面 + 工位图标 + 师傅/设备数量 + 添料按钮。 */
  buildProducerCard(p, view, ui) {
    const card = el("div", `station-card wood` + (view.visible ? "" : " locked"));
    const stall = iconNode(this, p, this.producers?.[p.id]?.art, this.producerIcon(p), "s-stall");

    const info = el("div", "s-info");
    info.append(el("div", "s-name", view.name));
    info.append(el("div", "s-meta", view.metaText));

    const act = el("div", "s-action");
    if (view.visible) {
      const cost = el("div", "s-cost" + (view.canBuy ? "" : " cant"), view.costText);
      const btn = el("button", "s-btn" + (view.canBuy ? "" : " disabled"), view.buyLabel);
      ui.onPress(btn, () => {
        if (!view.canBuy) { ui.toast("资源不足"); return; }
        ui.onBuy(p.id);
      });
      act.append(cost, btn);
    } else {
      act.append(el("div", "s-cost cant", view.lockedText));
    }
    card.append(stall, info, act);
    return card;
  }

  /** 底部订单票据：当前订单进度 + 出炉一批按钮。 */
  buildGoal(view, ui) {
    const wrap = el("div", "goal-inner ticket");
    const head = el("div", "ticket-head");
    head.append(el("div", "goal-title", view.goalTitle));
    head.append(el("div", "goal-sub", view.goalSub));

    const sack = el("div", "ticket-sack");
    const bar = el("div", "gp-bar");
    const fill = el("i");
    fill.style.width = `${Math.min(100, view.prestige.progress * 100)}%`;
    bar.append(fill);
    sack.append(bar);

    const action = el("button", "btn-primary goal-action", view.actionLabel);
    ui.onPress(action, ui.onAction);

    wrap.append(head, sack, action, el("div", "gp-text", view.prestige.text));
    return wrap;
  }
}
