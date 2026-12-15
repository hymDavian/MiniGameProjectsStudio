import { BaseSkin } from "../base-skin.js";
import { el, iconNode } from "../dom.js";
import { buildBackdrop } from "./lab-backdrop.js";
import artNode from "./assets/p1-node.png";
import artOrbit from "./assets/p2-orbit.png";
import artCore from "./assets/p3-core.png";
import artRift from "./assets/p4-rift.png";

/**
 * 默认皮肤：维度实验室（冷蓝科技沙盒 · 反应堆/模块面板版式）。
 * 场景为中央反应堆，生产者是 2×2 模块卡槽，底部是控制台横条。
 */
export class DefaultSkin extends BaseSkin {
  static id = "lab";

  assetBase = new URL("./", import.meta.url).href;

  theme = {
    bg: "radial-gradient(circle at 50% 28%, #132032, #07090f 72%)",
    core: "#7fd4ff",
    accent: "#3aa7ff",
    card: "rgba(20,34,48,.82)",
    cardLine: "rgba(255,255,255,.08)",
  };

  core = {
    shape: "circle",
    label: "点击核心",
    particle: "spark",
    glow: "color-mix(in srgb, var(--core) 35%, transparent)",
  };

  cards = { variant: "glass", radius: 14 };

  eventSprite = { icon: "⭐", tint: "#f2b25c" };

  layout = {
    scene: "reactor",
    producerLayout: "grid",
    producerCols: 2,
    bottom: "console",
    coreSize: 180,
    actionLabel: "启动产线",
  };

  // 生产者外观：立绘由资源目录 PNG 提供，缺失自动回退字形；frame 为卡槽框色。
  producers = {
    p1: { icon: "◈", art: artNode, frame: "#1f4d6b", tint: "#7fd4ff", levelIcon: "🔷" },
    p2: { icon: "◎", art: artOrbit, frame: "#2a5a7a", tint: "#a8d8ff", levelIcon: "🛰" },
    p3: { icon: "⬡", art: artCore, frame: "#2f4a7a", tint: "#d8e8ff", levelIcon: "🔮" },
    p4: { icon: "✦", art: artRift, frame: "#4a3a7a", tint: "#c8b8ff", levelIcon: "🌀" },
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
    this.audio.register("produce", new URL("./assets/audio/produce.wav", import.meta.url).href);
    this.audio.register("collect", new URL("./assets/audio/collect.wav", import.meta.url).href);
    this.audio.register("event", new URL("./assets/audio/event.wav", import.meta.url).href);
  }

  /** 反应堆场景：叙事背景层 + 已购生产者演员 + 外环刻度 + 数据节点光点。 */
  sceneDecor(scene, ctx) {
    const { views = [], ui, ws } = ctx;
    scene.append(buildBackdrop(ws?.stageIndex || 0));
    const ring = el("div", "scene-deco reactor-ring");
    scene.append(ring);

    for (const { p, view } of views) {
      if (view.level <= 0) continue; // 已购才进场
      scene.append(this.buildSceneActor({ scene, p, view, ui, prefix: "lab-act", visual: this._visual(p.id) }));
    }

    if (!this.motionEnabled) return;
    for (let i = 0; i < 6; i++) {
      const dot = el("i", "scene-particle spark-dot");
      dot.style.left = `${Math.random() * 90 + 5}%`;
      dot.style.top = `${Math.random() * 80 + 10}%`;
      dot.style.animationDelay = `${Math.random() * 5}s`;
      scene.append(dot);
    }
  }

  /** 按生产者 id 取场景视觉子树：有立绘挂图片，缺失回退字形 + CSS 动效。 */
  _visual(id) {
    const cls = { p1: "lab-node", p2: "lab-orbit", p3: "lab-hex", p4: "lab-riftv" }[id] || "lab-node";
    const art = this.producers?.[id]?.art;
    const fallback = this.producers?.[id]?.icon || "◈";
    const node = el("div", `lab-visual ${cls}`, fallback);
    if (art) this.mountProducerArt(node, art, fallback);
    return node;
  }

  /** 模块卡槽卡片：图标槽 + 等级刻度 + 安装/扩容按钮。 */
  buildProducerCard(p, view, ui) {
    const card = el("div", `module-card ${this.cards.variant}` + (view.visible ? "" : " locked"));
    const socket = iconNode(this, p, this.producers?.[p.id]?.art, this.producerIcon(p), "m-socket");

    const body = el("div", "m-body");
    body.append(el("div", "m-name", view.name));
    body.append(el("div", "m-meta", view.metaText));
    const pips = el("div", "m-pips");
    for (let i = 0; i < 6; i++) pips.append(el("i", i < view.level ? "on" : ""));
    body.append(pips);

    const act = el("div", "m-action");
    if (view.visible) {
      const cost = el("div", "m-cost" + (view.canBuy ? "" : " cant"), view.costText);
      const btn = el("button", "m-btn" + (view.canBuy ? "" : " disabled"), view.buyLabel);
      ui.onPress(btn, () => {
        if (!view.canBuy) { ui.toast("资源不足"); return; }
        ui.onBuy(p.id);
      });
      act.append(cost, btn);
    } else {
      act.append(el("div", "m-cost cant", view.lockedText));
    }
    card.append(socket, body, act);
    return card;
  }

  /** 底部控制台：阶段能量进度 + 启动产线主按钮。 */
  buildGoal(view, ui) {
    const wrap = el("div", "goal-inner console");
    const stage = el("div", "console-stage");
    stage.append(el("div", "goal-title", view.goalTitle));
    stage.append(el("div", "goal-sub", view.goalSub));

    const energy = el("div", "console-energy");
    const bar = el("div", "gp-bar");
    const fill = el("i");
    fill.style.width = `${Math.min(100, view.prestige.progress * 100)}%`;
    bar.append(fill);
    energy.append(bar);

    const action = el("button", "btn-primary goal-action", view.actionLabel);
    ui.onPress(action, ui.onAction);

    wrap.append(stage, energy, action);
    wrap.append(el("div", "gp-text", view.prestige.text));
    return wrap;
  }
}
