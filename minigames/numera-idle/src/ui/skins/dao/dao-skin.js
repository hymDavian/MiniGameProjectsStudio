import { BaseSkin } from "../base-skin.js";
import { el, iconNode } from "../dom.js";
import { buildBackdrop } from "./dao-backdrop.js";
import artFurnace from "./assets/p1-furnace.png";
import artMortar from "./assets/p2-mortar.png";
import artHerb from "./assets/p3-herb.png";
import artTalisman from "./assets/p4-talisman.png";

/**
 * 丹道工坊皮肤：古风炼丹母题（朱砂 / 青玉 / 暖金）。
 * 场景为丹房炉灶，生产者是 2×2 丹器卡槽，底部是丹房台账横条。
 * 仅靠「世界配置 + 本皮肤包」接入，不改引擎与通用骨架。
 */
export class DaoSkin extends BaseSkin {
  static id = "dao";

  assetBase = new URL("./", import.meta.url).href;

  theme = {
    bg: "radial-gradient(circle at 50% 28%, #2a2416, #0e0b07 72%)",
    core: "#e8b05a",
    accent: "#c85a3a",
    card: "rgba(44,34,20,.82)",
    cardLine: "rgba(232,176,90,.24)",
  };

  core = {
    shape: "circle",
    label: "添柴炼丹",
    particle: "spark",
    glow: "color-mix(in srgb, var(--core) 35%, transparent)",
  };

  cards = { variant: "jade", radius: 14 };

  eventSprite = { icon: "🔮", tint: "#e8b05a" };

  layout = {
    scene: "forge",
    producerLayout: "grid",
    producerCols: 2,
    bottom: "console",
    coreSize: 180,
    actionLabel: "添柴炼丹",
  };

  // 生产者外观：立绘由资源目录 PNG 提供，缺失自动回退字形；frame 为卡槽框色。
  producers = {
    p1: { icon: "🔥", art: artFurnace,  frame: "#6b4423", tint: "#f2b25c", levelIcon: "🔥" },
    p2: { icon: "⚱️", art: artMortar,  frame: "#5a5a34", tint: "#e8d8a0", levelIcon: "🌿" },
    p3: { icon: "🌿", art: artHerb,    frame: "#3f6a3a", tint: "#b8e8a0", levelIcon: "🍃" },
    p4: { icon: "📜", art: artTalisman, frame: "#6a3a2a", tint: "#e8c8a8", levelIcon: "🌀" },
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

  /** 丹房场景：叙事背景层 + 已购生产者演员 + 余烬光点。 */
  sceneDecor(scene, ctx) {
    const { views = [], ui, ws } = ctx;
    scene.append(buildBackdrop(ws?.stageIndex || 0));

    for (const { p, view } of views) {
      if (view.level <= 0) continue; // 已购才进场
      scene.append(this.buildSceneActor({ scene, p, view, ui, prefix: "dao-act", visual: this._visual(p.id) }));
    }

    if (!this.motionEnabled) return;
    for (let i = 0; i < 6; i++) {
      const ember = el("i", "scene-particle spark-ember");
      ember.style.left = `${Math.random() * 90 + 5}%`;
      ember.style.top = `${Math.random() * 80 + 10}%`;
      ember.style.animationDelay = `${Math.random() * 5}s`;
      scene.append(ember);
    }
  }

  /** 按生产者 id 取场景视觉子树：有立绘挂图片，缺失回退字形 + CSS 动效。 */
  _visual(id) {
    const cls = { p1: "dao-furnace", p2: "dao-mortarv", p3: "dao-herb", p4: "dao-talisman" }[id] || "dao-furnace";
    const art = this.producers?.[id]?.art;
    const fallback = this.producers?.[id]?.icon || "🔥";
    const node = el("div", `dao-visual ${cls}`, fallback);
    if (art) this.mountProducerArt(node, art, fallback);
    return node;
  }

  /** 丹器卡槽卡片：图标槽 + 等级刻度 + 安装/扩容按钮。 */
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

  /** 底部丹房台账：阶段火候进度 + 添柴炼丹主按钮。 */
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
