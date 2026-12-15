/**
 * 皮肤基类：通用骨架、主题注入与布局契约。
 * 世界特有版式/视觉在子类聚合；引擎/账本层不感知皮肤。
 * 钩子提供通用兜底，子类按需覆盖为世界专属版式。
 */
import { resolveAssetUrl } from "./asset-loader.js";
import { AudioBank } from "./audio-bank.js";
import { el, iconNode } from "./dom.js";

export class BaseSkin {
  static id = "base";

  // 当前皮肤包基路径（资源相对解析基准），子类覆盖为自身 import.meta.url
  assetBase = "";

  // 主题令牌（注入 CSS 变量 + 场景背景）
  theme = {
    bg: "",
    core: "#7fd4ff",
    accent: "#3aa7ff",
    card: "rgba(20,34,48,.82)",
    cardLine: "rgba(255,255,255,.08)",
  };

  // 核心按钮外观
  core = {
    shape: "circle", // circle | cookie | blob
    label: "点击核心",
    particle: "spark", // spark | crumb | dust | none
    glow: "",
  };

  // 生产者卡片变体
  cards = { variant: "glass", radius: 14 };

  // 事件精灵外观
  eventSprite = { icon: "⭐", tint: "#f2b25c" };

  // 玩家在设置里手动关闭动效（与系统 reduced-motion 取或）
  forceReducedMotion = false;

  // 场景漂浮粒子：{ type, count, color, size }
  scene = {
    motif: "",
    particles: [],
    decorations: [],
  };

  /**
   * 布局契约：控制场景母题、生产者排布、底部目标栏变体与核心尺寸。
   * 子类覆盖为世界专属版式；骨架只消费这些描述，不写死单一布局。
   */
  layout = {
    scene: "plain",         // 场景母题类后缀（scene-<scene>）
    producerLayout: "list", // list | grid | station | berth
    producerCols: 1,        // 网格列数
    bottom: "card",          // 底部目标栏变体（goal-<bottom>）
    coreSize: 190,
  };

  /** 注入主题变量到根节点，背景挂到 host。 */
  applyTheme(rootEl, hostEl) {
    const t = this.theme;
    const root = rootEl.style;
    root.setProperty("--core", t.core);
    root.setProperty("--accent", t.accent);
    root.setProperty("--card", t.card);
    root.setProperty("--card-line", t.cardLine);
    if (t.bg) hostEl.style.background = t.bg;
  }

  /** 取单个生产者图标；默认用配置 icon，子类可按等级/世界覆盖。 */
  producerIcon(producer /*, level */) {
    return producer.icon;
  }

  /** 默认场景视觉：立绘挂节点，缺失回退字形；子类覆盖为世界专属视觉子树。 */
  _visual(id) {
    const meta = this.producers?.[id] || {};
    const fallback = meta.icon || "◈";
    const node = el("div", "actor-visual", fallback);
    if (meta.art) this.mountProducerArt(node, meta.art, fallback);
    return node;
  }

  /** 生产者卡片框色；默认空，子类可覆盖。 */
  producerFrame(/* producer */) {
    return "";
  }

  /** 核心容器装饰钩子：默认无，子类可挂徽章/碎屑/立绘。 */
  coreDecor(/* container, ctx */) {}

  /** 场景装饰钩子：默认无，子类可挂母题/粒子/挂件。ctx 含 { save, ws, world }。 */
  sceneDecor(scene, ctx) {}

  /**
   * 场景可点击事物（M7 契约）：视觉子树 + Lv 徽章 + 升级气泡。
   * 点击事物切换自身气泡并收起其他；气泡按钮走 ui.onBuy，与抽屉卡片共用同一成本/等级/可购计算。
   * @param {object} opts
   * @param {HTMLElement} opts.scene 场景容器
   * @param {object} opts.p 生产者配置
   * @param {object} opts.view 展示数据（level/canBuy/costText/buyLabel）
   * @param {object} opts.ui 交互上下文：onPress / onBuy / toast
   * @param {string} opts.prefix 类名前缀（跨世界样式隔离），如 "lab-act"
   * @param {HTMLElement} [opts.visual] 视觉子树节点
   */
  /** 演员层级：0 新手 / 1 成型 / 2 规模 / 3 成熟，随等级递增。 */
  actorTier(level) {
    if (level >= 30) return 3;
    if (level >= 12) return 2;
    if (level >= 5) return 1;
    return 0;
  }

  /** 场景内同单位数量，随等级递增并封顶 3，直观反映工坊规模。 */
  unitCount(level) {
    return Math.min(3, 1 + Math.floor(level / 10));
  }

  buildSceneActor({ scene, p, view, ui, prefix, visual }) {
    const act = el("div", `scene-deco ${prefix} ${prefix}-${p.id}`);
    const tier = this.actorTier(view.level);
    act.classList.add(`actor-tier-${tier}`);

    // 等级越高，场景里同单位越多；每份副本独立构建视觉，避免克隆异步立绘时序问题
    const units = el("div", "actor-units");
    const count = this.unitCount(view.level);
    for (let i = 0; i < count; i++) {
      units.append(i === 0 ? visual : this._visual(p.id));
    }
    act.append(units);
    act.append(el("span", `${prefix}-lv`, `Lv.${view.level}`));

    const pop = el("div", `${prefix}-pop`);
    const cost = el("div", `${prefix}-cost` + (view.canBuy ? "" : " cant"), view.costText);
    const btn = el("button", `${prefix}-btn` + (view.canBuy ? "" : " disabled"), view.buyLabel);
    ui.onPress(btn, () => {
      if (!view.canBuy) { ui.toast("资源不足"); return; }
      ui.onBuy(p.id);
    });
    pop.append(cost, btn);
    act.append(pop);

    ui.onPress(act, () => {
      const open = scene.querySelector(`.${prefix}-pop.open`);
      if (open && open !== pop) open.classList.remove("open");
      pop.classList.toggle("open");
    });
    return act;
  }

  /**
   * 构建单个生产者卡片（世界专属版式入口）。
   * @param {object} p 生产者配置
   * @param {object} view 已算好的展示数据（名称/等级/单产/成本/可购/锁定文案）
   * @param {object} ui 交互上下文：onPress / onBuy / toast
   * @returns {HTMLElement}
   */
  buildProducerCard(p, view, ui) {
    const card = el("div", `prod-card ${this.cards.variant}` + (view.visible ? "" : " locked"));
    const icon = iconNode(this, p, this.producers?.[p.id]?.art, this.producerIcon(p));
    const info = el("div", "p-info");
    info.append(el("div", "p-name", view.name));
    info.append(el("div", "p-meta", view.metaText));

    const buy = el("div", "p-buy");
    if (view.visible) {
      const costEl = el("div", "p-cost" + (view.canBuy ? "" : " cant"), view.costText);
      const btn = el("button", "p-btn" + (view.canBuy ? "" : " disabled"), view.buyLabel);
      ui.onPress(btn, () => {
        if (!view.canBuy) { ui.toast("资源不足"); return; }
        ui.onBuy(p.id);
      });
      buy.append(costEl, btn);
    } else {
      buy.append(el("div", "p-cost cant", view.lockedText));
    }
    card.append(icon, info, buy);
    return card;
  }

  /**
   * 构建底部目标/操作栏（世界专属版式入口）。
   * @param {object} view 阶段/目标/转生展示数据
   * @param {object} ui 交互上下文：onPress / onAction / onPrestige
   * @returns {HTMLElement}
   */
  buildGoal(view, ui) {
    const wrap = el("div", "goal-inner");
    const top = el("div", "goal-top");
    const text = el("div", "goal-text");
    text.append(el("div", "goal-title", view.goalTitle), el("div", "goal-sub", view.goalSub));
    const action = el("button", "btn-primary", view.actionLabel);
    ui.onPress(action, ui.onAction);
    top.append(text, action);

    const prestige = el("div", "goal-prestige");
    const pt = el("div", "gp-text", view.prestige.text);
    const bar = el("div", "gp-bar");
    const fill = el("i");
    fill.style.width = `${Math.min(100, view.prestige.progress * 100)}%`;
    bar.append(fill);
    prestige.append(pt, bar);
    wrap.append(top, prestige);
    return wrap;
  }

  /** 是否关闭漂浮/弹跳动效（跟随系统 reduced-motion）。 */
  get prefersReducedMotion() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  /** 动效是否启用：系统 reduced-motion 或玩家手动关闭均视为关闭。 */
  get motionEnabled() {
    return !this.prefersReducedMotion && !this.forceReducedMotion;
  }

  /** 音效槽位懒实例化。 */
  get audio() {
    if (!this._audio) this._audio = new AudioBank(this.assetBase);
    return this._audio;
  }

  /** 异步解析资源 URL；缺失/失败返回 null，调用方降级。 */
  async loadAsset(ref) {
    return resolveAssetUrl(ref, this.assetBase);
  }

  // 生产者立绘懒加载；资源缺失或出错时回退 emoji 图标
  async mountProducerArt(node, art, fallback) {
    const url = await this.loadAsset(art);
    if (!url) { node.textContent = fallback; return; }
    const img = document.createElement("img");
    img.alt = "";
    img.src = url;
    img.onerror = () => { node.textContent = fallback; };
    node.textContent = "";
    node.append(img);
  }
}
