import { BaseSkin } from "../base-skin.js";
import { el, iconNode } from "../dom.js";
import { buildBackdrop } from "./neon-backdrop.js";
import artBerth from "./assets/p1-berth.png";
import artSat from "./assets/p2-satellite.png";
import artScope from "./assets/p3-scope.png";

/**
 * 星海占位皮肤：深紫靛蓝 + 青蓝霓虹母题。
 * 场景为星空港湾，生产者是泊位垫网格，底部是航港 manifest。
 * 仅靠「世界配置 + 本皮肤包」接入，不改引擎与通用骨架。
 */
export class NeonSkin extends BaseSkin {
  static id = "neon";

  assetBase = new URL("./", import.meta.url).href;

  theme = {
    bg: "radial-gradient(circle at 50% 26%, #1a1430, #08060f 74%)",
    core: "#8be9ff",
    accent: "#9a6bff",
    card: "rgba(26,20,48,.82)",
    cardLine: "rgba(154,107,255,.28)",
  };

  core = {
    shape: "blob",
    label: "点亮星港",
    particle: "dust",
    glow: "color-mix(in srgb, var(--core) 35%, transparent)",
  };

  cards = { variant: "neon", radius: 16 };

  eventSprite = { icon: "🌠", tint: "#8be9ff" };

  layout = {
    scene: "harbor",
    producerLayout: "berth",
    producerCols: 3,
    bottom: "manifest",
    coreSize: 182,
    actionLabel: "出航",
  };

  scene = {
    motif: "starfield",
    particles: [
      { type: "dust", count: 12, color: "#b8a4ff", size: 2 },
      { type: "crumb", count: 4, color: "#8be9ff", size: 3 },
    ],
    decorations: [],
  };

  producers = {
    p1: { icon: "🌌", art: artBerth, frame: "#3a2f66", tint: "#c8b8ff", levelIcon: "⭐" },
    p2: { icon: "🛰️", art: artSat, frame: "#463a7a", tint: "#a8d8ff", levelIcon: "📡" },
    p3: { icon: "🔭", art: artScope, frame: "#3a3466", tint: "#d8c8ff", levelIcon: "🔮" },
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

  /** 按生产者 id 取场景视觉子树：有立绘挂图片，缺失回退字形 + CSS 动效。 */
  _visual(id) {
    const cls = { p1: "nh-berth", p2: "nh-sat", p3: "nh-scope" }[id] || "nh-berth";
    const art = this.producers?.[id]?.art;
    const fallback = this.producers?.[id]?.icon || "🌌";
    const node = el("div", `nh-visual ${cls}`, fallback);
    if (art) this.mountProducerArt(node, art, fallback);
    return node;
  }

  constructor() {
    super();
    this.audio.register("collect", new URL("./assets/audio/collect.wav", import.meta.url).href);
    this.audio.register("produce", new URL("./assets/audio/produce.wav", import.meta.url).href);
    this.audio.register("event", new URL("./assets/audio/event.wav", import.meta.url).href);
  }

  /** 核心星港：点缀几颗星点。 */
  coreDecor(container) {
    if (!this.motionEnabled) return;
    const stars = [
      { left: "28%", top: "26%", size: 3 },
      { left: "66%", top: "34%", size: 2 },
      { left: "46%", top: "64%", size: 3 },
    ];
    for (const s of stars) {
      const dot = document.createElement("i");
      dot.className = "neon-star";
      dot.style.left = s.left;
      dot.style.top = s.top;
      dot.style.width = `${s.size}px`;
      dot.style.height = `${s.size}px`;
      container.append(dot);
    }
  }

  /** 场景：叙事背景层 + 已购生产者演员 + 港湾泊位光环 + 星尘粒子。 */
  sceneDecor(scene, ctx) {
    const { views = [], ui, ws } = ctx;
    scene.append(buildBackdrop(ws?.stageIndex || 0));
    const arc = el("div", "scene-deco harbor-arc");
    scene.append(arc);

    for (const { p, view } of views) {
      if (view.level <= 0) continue; // 已购才进场
      scene.append(this.buildSceneActor({ scene, p, view, ui, prefix: "nh-act", visual: this._visual(p.id) }));
    }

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
        p.style.animationDuration = `${6 + Math.random() * 5}s`;
        scene.append(p);
      }
    }
  }

  /** 泊位垫卡片：发光圆环 + 船只 + 舰队数 + 派遣船队。 */
  buildProducerCard(p, view, ui) {
    const card = el("div", `berth-card neon` + (view.visible ? "" : " locked"));
    const pad = iconNode(this, p, this.producers?.[p.id]?.art, this.producerIcon(p), "b-pad");

    const info = el("div", "b-info");
    info.append(el("div", "b-name", view.name));
    info.append(el("div", "b-meta", view.metaText));

    const act = el("div", "b-action");
    if (view.visible) {
      const cost = el("div", "b-cost" + (view.canBuy ? "" : " cant"), view.costText);
      const btn = el("button", "b-btn" + (view.canBuy ? "" : " disabled"), view.buyLabel);
      ui.onPress(btn, () => {
        if (!view.canBuy) { ui.toast("资源不足"); return; }
        ui.onBuy(p.id);
      });
      act.append(cost, btn);
    } else {
      act.append(el("div", "b-cost cant", view.lockedText));
    }
    card.append(pad, info, act);
    return card;
  }

  /** 底部航港 manifest：航程进度 + 出航按钮。 */
  buildGoal(view, ui) {
    const wrap = el("div", "goal-inner manifest");
    const head = el("div", "manifest-head");
    head.append(el("div", "goal-title", view.goalTitle));
    head.append(el("div", "goal-sub", view.goalSub));

    const track = el("div", "manifest-track");
    const bar = el("div", "gp-bar");
    const fill = el("i");
    fill.style.width = `${Math.min(100, view.prestige.progress * 100)}%`;
    bar.append(fill);
    track.append(bar);

    const action = el("button", "btn-primary goal-action", view.actionLabel);
    ui.onPress(action, ui.onAction);

    wrap.append(head, track, action, el("div", "gp-text", view.prestige.text));
    return wrap;
  }
}
