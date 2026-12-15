/**
 * 皮肤叙事布景烟测：用最小 DOM 桩验证面包房 / 实验室 / 星海背景层按 stageIndex 叠加，
 * 不依赖浏览器环境。运行：node src/self-test/skinBackdropCheck.mjs
 */
function makeNode(tag) {
  const node = {
    tag, className: "", textContent: "", children: [],
    append(...children) { this.children.push(...children); },
    cloneNode() { return makeNode(this.tag); },
    classList: { add(...cls) { node._cls = (node._cls || []).concat(cls); } },
  };
  return node;
}
globalThis.document = { createElement: makeNode };

const { buildBackdrop: bakeryBackdrop } = await import("../ui/skins/bakery/bakery-backdrop.js");
const { buildBackdrop: labBackdrop } = await import("../ui/skins/default/lab-backdrop.js");
const { buildBackdrop: neonBackdrop } = await import("../ui/skins/neon/neon-backdrop.js");
const { buildBackdrop: daoBackdrop } = await import("../ui/skins/dao/dao-backdrop.js");
const { BaseSkin } = await import("../ui/skins/base-skin.js");

let failures = 0;
function assert(cond, msg) {
  if (cond) console.log("  ✓ " + msg);
  else { failures++; console.error("  ✗ " + msg); }
}

function topClasses(builder, stage) {
  const bg = builder(stage);
  return bg.children.map((c) => c.className);
}

/* 面包房：数据萌芽 → 传奇工坊 */
const b0 = topClasses(bakeryBackdrop, 0);
assert(b0.includes("wk-wall") && b0.includes("wk-window"), "面包房阶段0 含后墙与暖光窗");
assert(!b0.some((c) => c.startsWith("wk-shelves")), "面包房阶段0 不出货架/招牌");
const b1 = topClasses(bakeryBackdrop, 1);
assert(b1.includes("wk-shelves") && b1.includes("wk-sign"), "面包房阶段1 货架与招牌进场");
const b2 = topClasses(bakeryBackdrop, 2);
assert(b2.includes("wk-crates") && b2.includes("wk-rail"), "面包房阶段2 出口箱与船坞栏进场");
const b3 = topClasses(bakeryBackdrop, 3);
assert(b3.includes("wk-awning") && b3.includes("wk-banners"), "面包房阶段3 遮阳篷与彩旗进场");
const b4 = topClasses(bakeryBackdrop, 4);
assert(b4.includes("wk-trophy") && b4.includes("wk-legend-glow"), "面包房阶段4 传奇奖杯与光晕进场");

/* 实验室：数据萌芽 → 轨道成型 → 量子跃迁 → 维度震荡 → 超维边界 */
const l0 = topClasses(labBackdrop, 0);
assert(l0.includes("lab-wall") && l0.includes("lab-monitor"), "实验室阶段0 含后墙板与监控");
assert(!l0.some((c) => c.startsWith("lab-racks")), "实验室阶段0 不出服务器架");
const l1 = topClasses(labBackdrop, 1);
assert(l1.includes("lab-racks") && l1.includes("lab-conduit"), "实验室阶段1 服务器架与线缆进场");
const l2 = topClasses(labBackdrop, 2);
assert(l2.includes("lab-chamber") && l2.includes("lab-holo"), "实验室阶段2 量子舱与全息环进场");
const l3 = topClasses(labBackdrop, 3);
assert(l3.includes("lab-rift") && l3.includes("lab-arc"), "实验室阶段3 裂隙与能量弧进场");
const l4 = topClasses(labBackdrop, 4);
assert(l4.includes("lab-boundary") && l4.includes("lab-beacon"), "实验室阶段4 边界线与信标进场");

/* 星海：近港巡航 → 星轨组网 → 深空信标 */
const n0 = topClasses(neonBackdrop, 0);
assert(n0.includes("nh-shore") && n0.includes("nh-water"), "星海阶段0 含岸线与水面");
assert(!n0.some((c) => c.startsWith("nh-cranes")), "星海阶段0 不出天线吊塔");
const n1 = topClasses(neonBackdrop, 1);
assert(n1.includes("nh-cranes") && n1.includes("nh-pylons"), "星海阶段1 天线与港桩进场");
const n2 = topClasses(neonBackdrop, 2);
assert(n2.includes("nh-beacon") && n2.includes("nh-buoys"), "星海阶段2 信标与航标进场");

/* 丹道工坊：初识丹火 → 药圃初成 → 灵丹成炉 → 丹道通玄 */
const d0 = topClasses(daoBackdrop, 0);
assert(d0.includes("dao-wall") && d0.includes("dao-hearth"), "丹房阶段0 含后墙与丹火炉");
assert(!d0.some((c) => c.startsWith("dao-herbs")), "丹房阶段0 不出药圃");
const d1 = topClasses(daoBackdrop, 1);
assert(d1.includes("dao-herbs") && d1.includes("dao-mortar"), "丹房阶段1 药圃与药臼进场");
const d2 = topClasses(daoBackdrop, 2);
assert(d2.includes("dao-cauldron") && d2.includes("dao-garden"), "丹房阶段2 丹炉与灵草圃进场");
const d3 = topClasses(daoBackdrop, 3);
assert(d3.includes("dao-scrolls") && d3.includes("dao-ring"), "丹房阶段3 符箓架与法环进场");

/* 场景演员 M7 契约：视觉 + Lv 徽章 + 升级气泡 + 购买按钮 */
const uiStub = { onPress: () => {}, onBuy: () => {}, toast: () => {} };
function actorContract(skin, prefix, id, level = 3) {
  const scene = makeNode("div");
  scene.querySelector = () => null;
  const p = { id };
  const view = { level, canBuy: true, costText: "12.00", buyLabel: "×1" };
  const act = skin.buildSceneActor({ scene, p, view, ui: uiStub, prefix, visual: makeNode("div") });
  const lv = act.children.find((c) => c.className.endsWith("-lv"));
  const pop = act.children.find((c) => c.className.endsWith("-pop"));
  const btn = pop && pop.children.find((c) => c.className.endsWith("-btn"));
  const units = act.children.find((c) => c.className === "actor-units");
  return {
    cls: act.className,
    tier: (act._cls || []).find((c) => c.startsWith("actor-tier-")),
    unitCount: units ? units.children.length : 0,
    lvText: lv?.textContent,
    hasPop: !!pop,
    btnText: btn?.textContent,
  };
}
const labActor = actorContract(new BaseSkin(), "lab-act", "p1");
assert(labActor.cls.includes("lab-act lab-act-p1"), "实验室演员挂 p1 定位类");
assert(labActor.lvText === "Lv.3", "实验室演员显示等级徽章");
assert(labActor.tier === "actor-tier-0" && labActor.unitCount === 1, "实验室演员低等级为 1 单位 / tier0");
assert(labActor.hasPop && labActor.btnText === "×1", "实验室演员含升级气泡与购买按钮");
const nhActor = actorContract(new BaseSkin(), "nh-act", "p2", 15);
assert(nhActor.cls.includes("nh-act nh-act-p2"), "星海演员挂 p2 定位类");
assert(nhActor.lvText === "Lv.15", "星海演员显示等级徽章");
assert(nhActor.tier === "actor-tier-2" && nhActor.unitCount === 2, "星海演员 15 级为 2 单位 / tier2");
assert(nhActor.hasPop && nhActor.btnText === "×1", "星海演员含升级气泡与购买按钮");
const labMature = actorContract(new BaseSkin(), "lab-act", "p4", 30);
assert(labMature.tier === "actor-tier-3" && labMature.unitCount === 3, "实验室演员 30 级为 3 单位 / tier3");
const daoActor = actorContract(new BaseSkin(), "dao-act", "p1", 3);
assert(daoActor.cls.includes("dao-act dao-act-p1"), "丹房演员挂 p1 定位类");
assert(daoActor.tier === "actor-tier-0" && daoActor.unitCount === 1, "丹房演员低等级为 1 单位 / tier0");
const daoMature = actorContract(new BaseSkin(), "dao-act", "p3", 30);
assert(daoMature.tier === "actor-tier-3" && daoMature.unitCount === 3, "丹房演员 30 级为 3 单位 / tier3");

if (failures > 0) {
  console.error(`\n布景烟测失败：${failures} 项`);
  process.exit(1);
}
console.log("\n布景烟测通过");
