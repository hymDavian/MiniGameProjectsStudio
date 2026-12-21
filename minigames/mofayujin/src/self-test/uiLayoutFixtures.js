// Test-page-only presentation snapshots. Not a playthrough or a rule assertion.
// No repository, storage, controller, SDK, renderer, combat ticks or account data.
import { createProfile, validateProfile, deriveHome, deriveHero, deriveCodex, getHomeQuote,
  BUILDINGS, TECHNOLOGIES, HEROES, MODULES } from '../systems/home/index.js';
import { buildCodexCatalog } from '../systems/codex/index.js';
import { createRun, commandRun, estimateStability, quoteSettlement } from '../systems/run/index.js';
import { packCargo } from '../systems/cargo/index.js';
import { createExpedition, chooseNode, getNodeChoices } from '../systems/expedition/index.js';
import { marketOffers } from '../app/sanctuaryMarket.js';

const copy = value => JSON.parse(JSON.stringify(value));
const check = (ok, message) => { if (!ok) throw new Error('界面夹具：' + message); };
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
};
// A fixed fixture timestamp, NOT a claim that a trusted/platform clock is available.
const NOW = 1800000000000;
const NOTE = '仅检查真实界面的尺寸、边框、滚动与弹层；这些静态内存快照不证明战斗、收获、结算或游戏流程已经通过。';
const rows = [
  ['menu-prepare', '出发准备', 'menu', 'prepare', '', ''],
  ['menu-home', '地下经营', 'menu', 'home', '', ''],
  ['menu-research', '六分支科技', 'menu', 'research', '', ''],
  ['menu-heroes', '英雄培养', 'menu', 'heroes', '', ''],
  ['menu-codex', '分组图鉴', 'menu', 'codex', '', ''],
  ['menu-shop', '补给商店（离线）', 'menu', 'shop', '', ''],
  ['menu-tutorial', '首趟归来营地提示', 'menu', 'hub', '', ''],
  ['defense-prepare', '防守准备', 'playing', '', 'prepare', ''],
  ['defense-running', '防守进行中（冻结）', 'playing', '', 'defense', ''],
  ['tutorial-build', '首局引导·建塔', 'playing', '', 'prepare', ''],
  ['tutorial-choice', '首局引导·撤离', 'playing', '', 'choice', ''],
  ['choice', '收工去留与多项收获', 'playing', '', 'choice', ''],
  ['relicChoice', '遗物三选一', 'playing', '', 'relicChoice', ''],
  ['incident', '变局与代价选项', 'playing', '', 'incident', ''],
  ['expedition-map', '探索路线', 'playing', '', 'map', 'map'],
  ['expedition-battle', '探索战斗房间（冻结）', 'playing', '', 'map', 'room'],
  ['expedition-event', '探索事件房间', 'playing', '', 'map', 'room'],
  ['result-success', '成功结算与物资分组', 'result', '', 'settling', ''],
  ['result-failure', '失败结算与损失分组', 'result', '', 'settling', ''],
  ['paused', '暂停弹层', 'playing', '', 'defense', ''],
  ['portrait', '横屏提示弹层', 'playing', '', 'defense', ''],
  ['overflow', '仓库溢出确认弹层', 'result', '', 'settling', ''],
  ['settings', '真实设置弹层', 'menu', 'prepare', '', '']
];
export const UI_LAYOUT_CASES = freeze(rows.map(([id, name, screen, tab, phase, stage]) =>
  ({ id, name, screen, tab, phase, stage })));

/** Read the shipped open-field scene skeleton, not invented world coordinates/layout rules.
 * This does NOT enter a scene or assert the production virtual-slot layout algorithm. */
function sceneLayout(scene) {
  check(scene && scene.format === 'partymaker-scene-2d' && scene.sceneId === 'scene-ruins', '缺少真实废墟场景');
  const tagged = tag => scene.nodes.filter(node => node.visible && (node.gameplay.tags || []).includes(tag));
  const materialize = node => ({ id: node.id, x: node.transform.x, y: node.transform.y, assetId: node.resource.assetId });
  const core = tagged('world-core')[0], background = tagged('world-background')[0];
  // 开放战场：无场景候选节点，按三段建设区派生虚拟落点（与 worldAssets 契约一致）。
  const slotCount = Number(scene.nodes[0]?.editorPreview?.params?.slotCount || 6);
  const colX = [480, 900, 1310], rowY = [380, 620];
  const slots = Array.from({ length: slotCount }, (_, i) => ({
    id: `virtual-slot-${i}`, x: colX[i % 3], y: rowY[Math.floor(i / 3) % 2]
  }));
  const collectors = tagged('collector-slot').map(node => ({ ...materialize(node),
    kind: node.gameplay.tags.find(tag => tag.startsWith('collector-kind:')).slice('collector-kind:'.length) }));
  check(core && background && slots.length === slotCount && collectors.length === 3, '场景骨架字段不完整');
  return { sceneId: scene.sceneId, sceneRevision: scene.revision, nodeCount: scene.nodes.length,
    slots, collectors, core: materialize(core), background: materialize(background) };
}

function populatedProfile(catalog) {
  const profile = createProfile(NOW - 3 * 60 * 60 * 1000);
  profile.materials = { metal: 2980, wood: 2450, herb: 1780, crystal: 960 };
  profile.buildings = Object.fromEntries(BUILDINGS.map(def => [def.id, 2]));
  profile.tech = Object.fromEntries(TECHNOLOGIES.map((def, index) => [def.id, Math.min(def.maxLevel, index % 3 + 1)]));
  profile.tech.ringCapacity = 5; profile.tech.towerPower = 3;
  profile.heroes = { mage: { level: 8, equipment: [3, 2, 3], injury: 0 },
    second: { level: 5, equipment: [2, 1, 2], injury: 1 } };
  profile.progress.runs = 18; profile.progress.tutorial = 4; profile.progress.firstLoss = true;
  profile.progress.blueprints = [...catalog.rooms.blueprintIds];
  profile.progress.unlockedPoints = catalog.points.map(def => def.id);
  const registry = buildCodexCatalog(catalog);
  // Every real category has discovered AND undiscovered entries where possible.
  profile.progress.seen = registry.categories.flatMap(category => registry.entries
    .filter(entry => entry.category === category.id).slice(0, 4).map(entry => entry.key));
  profile.progress.donations = { ember_crown: 2, long_clock: 1, citadel_core: 1, phoenix_ember: 0 };
  profile.treasures = { item_treasure_01: 3, item_treasure_03: 2, item_treasure_06: 1 };
  profile.shards = 7;
  profile.modules = [...MODULES, ...Array(6).fill(MODULES.find(def => def.id === 'skycannon'))]
    .map((def, index) => ({ id: 'ui-layout-module-' + index, kind: def.id, cost: copy(def.cost) }));
  profile.research = { id: 'harvest', level: profile.tech.harvest + 1, startedAt: NOW - 20000, completesAt: NOW + 40000 };
  check(validateProfile(profile).ok, '填充档案未通过生产结构校验');
  return freeze(profile);
}

/** All state is private, disposable fixture state. Only production factories/commands
 * establish phase structure. Static harvest/cargo samples stand in for earlier ticks
 * and rooms; they are explicitly NOT proof those ticks or rewards were executed. */
export function createUiLayoutFixtures({ catalog, scene }) {
  const layout = sceneLayout(scene), profile = populatedProfile(catalog);
  const cache = new Map();
  function command(run, payload) {
    const result = commandRun(run, payload, catalog);
    check(result.ok, payload.type + '：' + (result.error || result.reason || '拒绝'));
  }
  function makeRun(seed = 'ui-layout', fortified = false) {
    const modules = fortified ? profile.modules.slice(3) : profile.modules.slice(0, 3);
    const run = createRun({ id: 'fixture:' + seed, seed, pointId: 'ruins', profile,
      stats: deriveHome(profile), hero: deriveHero(profile), modules, catalog, layout });
    // 布局快照需要展示多条防线；真实对局的锁定平台规则不在此夹具里模拟，全部开放供排版。
    run.zones.forEach(z => { z.platformUnlocked = true; });
    run.slots.forEach(slot => { slot.locked = false; slot.enabled = true; });
    if (fortified) {
      modules.forEach((item, index) => command(run, { type: 'deploy', slotId: run.slots[index].id, moduleId: item.id }));
    } else {
      run.slots.slice(0, 4).forEach(slot => command(run, { type: 'build', kind: 'arrow', slotId: slot.id }));
      command(run, { type: 'deploy', slotId: run.slots[4].id, moduleId: modules[1].id });
    }
    return run;
  }
  function choiceRun(seed = 'ui-layout-choice', fortified = false) {
    const run = makeRun(seed, fortified);
    command(run, { type: 'start' });
    // 布局快照不模拟波次清场；直接清空敌人与承诺队列，使收工决策窗口合法打开。
    run.enemies = []; run.wave.queue = [];
    // A bounded, legally shaped presentation capture, not a battle simulation.
    run.collectors.forEach((collector, index) => {
      collector.progress = [.71, .94, 1][index];
      collector.name = ['晶矿采集器·中央废墟的余烬回收装置', '木材采集器·折断高塔下的安全作业点', '草药采集器·长读条与边框检查'][index];
    });
    command(run, { type: 'close' });
    check(run.phase === 'choice', '收工阶段不完整');
    run.cargo.materials = { metal: 176, wood: 129, herb: 88, crystal: 72 };
    run.cargo.treasures = Object.keys(catalog.rooms.treasureSlots);
    run.cargo.blueprints = [...catalog.rooms.blueprintIds]; run.cargo.shards = 4;
    run.cargo.tokens = [{ id: 'ui-layout-donation', type: 'donation', relicId: 'ember_crown' }];
    return run;
  }
  /** 首局教学快照：runs=0 的档案，仅用于核验引导条排版，不代表真实奖励流。 */
  function tutorialRun(stage) {
    const firstProfile = copy(profile);
    firstProfile.progress.runs = 0; firstProfile.progress.tutorial = 0;
    const modules = firstProfile.modules.slice(0, 3);
    const run = createRun({ id: 'fixture:tutorial-' + stage, seed: 'ui-tutorial-' + stage, pointId: 'ruins',
      profile: firstProfile, stats: deriveHome(firstProfile), hero: deriveHero(firstProfile), modules, catalog, layout });
    run.zones.forEach(z => { z.platformUnlocked = true; });
    run.slots.forEach(slot => { slot.locked = false; slot.enabled = true; });
    if (stage === 'choice') {
      run.slots.slice(0, 4).forEach(slot => command(run, { type: 'build', kind: 'arrow', slotId: slot.id }));
      command(run, { type: 'start' });
      run.enemies = []; run.wave.queue = [];
      run.collectors.forEach((collector, index) => { collector.progress = [.71, .94, 1][index]; });
      command(run, { type: 'close' });
      check(run.phase === 'choice', '教学收工阶段不完整');
    }
    return run;
  }
  function baseView() {
    const homeQuotes = {};
    const quote = (key, payload) => { homeQuotes[key] = getHomeQuote(profile, payload, NOW); };
    BUILDINGS.forEach(def => quote('building:' + def.id, { type: 'building', id: def.id }));
    TECHNOLOGIES.forEach(def => quote('research:' + def.id, { type: 'research', id: def.id }));
    MODULES.forEach(def => quote('craft:' + def.id, { type: 'craft', id: def.id }));
    HEROES.forEach(def => {
      for (const type of ['train', 'heal', 'recruit']) quote(type + ':' + def.id, { type, id: def.id });
      quote('recruit-materials:' + def.id, { type: 'recruit', id: def.id, payment: 'materials' });
      for (let slot = 0; slot < 3; slot++) quote('equip:' + def.id + ':' + slot, { type: 'equip', id: def.id, slot });
    });
    for (const id of ['forest', 'library', 'rift']) quote('unlock:' + id, { type: 'unlock', id });
    for (const id of Object.keys(profile.progress.donations)) quote('donate:' + id, { type: 'donate', id });
    quote('idle', { type: 'idle' }); homeQuotes['idle:idle'] = homeQuotes.idle;
    return { screen: 'menu', tab: 'prepare', profile, stats: deriveHome(profile),
      catalog: { ...catalog, enemies: catalog.balance.enemies }, buildings: BUILDINGS, technologies: TECHNOLOGIES,
      heroes: HEROES, moduleDefinitions: MODULES, codex: deriveCodex(profile, catalog), homeQuotes,
      selectedPoint: 'ruins', selectedHero: 'mage', selectedTower: 'arrow', selectedSlot: null,
      loadout: profile.modules.slice(0, 3).map(item => item.id), loadoutUsed: 5,
      run: null, expedition: null, result: null, pack: null, estimate: null,
      paused: false, portrait: false, busy: false, ready: true, assetReady: true, message: NOTE, error: '',
      settings: { sound: true, volume: .7, music: false },
      idle: { reward: homeQuotes.idle.reward, available: true, message: '固定快照：多条挂机产出，仅核验排版，不领取、不校验可信时间。' },
      market: marketOffers(profile, catalog, '2026-12-17'),
      // Never claim products/rights came from a platform or fabricate a purchase.
      service: { adReady: false, shopReady: false, shareReady: false, assetsAvailable: false,
        dailyReady: false, researchReady: false, smeltReady: false, shopItems: [], pendingOrders: [],
        message: '只读布局夹具未连接广告、支付、账号或可信时间服务，不会创建订单。' },
      paid: { capacityBonus: 0, insuranceCards: 0, monthlyUntil: null },
      todayAffixes: catalog.affixes.filter(def => !def.penalty).slice(0, 3) };
  }
  function withRun(view, run) {
    view.screen = 'playing'; view.run = run; view.selectedSlot = run.slots[0].id;
    view.pack = packCargo(run); view.estimate = estimateStability(run, catalog);
    view.defenseQuotes = Object.fromEntries(catalog.towers.map(def => ['build:' + def.id, { cost: def.levels[0].cost }]));
    run.towers.forEach(tower => { view.defenseQuotes['upgrade:' + tower.slotId] = {
      cost: catalog.towers.find(def => def.id === tower.kind).levels[tower.level]?.cost || {} }; });
    return view;
  }
  function expeditionView(view, type) {
    const run = choiceRun('ui-layout-exploration', true);
    withRun(view, run);
    check(view.estimate.known && view.estimate.score >= 1.3, '探索快照的真实稳定度未达阈值');
    let expedition;
    for (let seed = 0; seed < 128; seed++) {
      const candidate = createExpedition('ui-layout-expedition-' + seed, {
        ...run.hero, recruitedHeroes: Object.keys(profile.heroes), heroYield: profile.tech.heroYield * .12 });
      const node = getNodeChoices(candidate)[0];
      if (!type || node.type === type) {
        if (type) check(chooseNode(candidate, node.id, run.depth).ok, '无法进入真实房间');
        expedition = candidate; break;
      }
    }
    check(expedition, '没有找到目标房间的有界种子');
    run.heroPresent = false; run.phase = 'map'; run.phaseEpoch++;
    view.expedition = expedition;
    return view;
  }
  function build(index) {
    const item = UI_LAYOUT_CASES[index], view = baseView();
    if (item.screen === 'menu') view.tab = item.tab;
    if (item.id === 'menu-tutorial') {
      const firstReturn = copy(profile); firstReturn.progress.runs = 1; firstReturn.progress.tutorial = 1;
      view.profile = freeze(firstReturn);
    }
    else if (item.id.startsWith('expedition-')) return expeditionView(view,
      item.id === 'expedition-map' ? null : item.id === 'expedition-battle' ? 'battle' : 'event');
    else if (['result-success', 'result-failure', 'overflow'].includes(item.id)) {
      const run = choiceRun('布局检查种子-长中文说明-只读静态收获样本-不得视为实际远行或奖励到账');
      const quote = quoteSettlement(run, profile, item.id === 'result-failure' ? 'failure' : 'extract');
      withRun(view, run); view.screen = 'result'; view.result = { quote };
      if (item.id === 'overflow') {
        // A valid near-full warehouse snapshot; production overflow amount calculation.
        const nearlyFull = copy(profile), capacity = deriveHome(profile).warehouse;
        for (const id of Object.keys(quote.materials)) nearlyFull.materials[id] = capacity - 1;
        view.profile = freeze(nearlyFull);
        view.overflow = { amount: Object.values(quote.materials).reduce((sum, count) => sum + Math.max(0, count - 1), 0), quote };
      }
    } else if (item.id === 'incident') {
      let selected;
      for (let seed = 0; seed < 64; seed++) {
        const run = choiceRun('ui-layout-incident-' + seed);
        command(run, { type: 'continue' });
        command(run, { type: 'relic', id: run.offers[0].id || run.offers[0] });
        if (run.phase === 'incident') { selected = run; break; }
      }
      check(selected, '没有找到真实变局的有界种子'); withRun(view, selected);
    } else if (item.id === 'tutorial-build' || item.id === 'tutorial-choice') {
      withRun(view, tutorialRun(item.id === 'tutorial-choice' ? 'choice' : 'build'));
      // 决策页按 view.profile.progress.runs 判定首趟；与 run 快照保持同一口径。
      const firstProfile = copy(view.profile); firstProfile.progress.runs = 0; firstProfile.progress.tutorial = 0;
      view.profile = freeze(firstProfile);
    } else {
      const run = item.id === 'choice' || item.id === 'relicChoice' ? choiceRun() : makeRun();
      if (item.id === 'relicChoice') command(run, { type: 'continue' });
      if (['defense-running', 'paused', 'portrait'].includes(item.id)) command(run, { type: 'start' });
      if (item.id === 'defense-running') {
        // Presentation-only snapshot: sample flagged foes, a threatened collector, a low-HP core,
        // a damage floater and a projectile, so the P0-06 readability pass can be inspected head-on.
        run.core.hp = Math.round(run.core.maxHp * .24);
        const threatened = run.collectors[0];
        threatened.threatened = true; threatened.hitTick = run.tick;
        const sample = (id, kind, x, y, extra) => ({ id, kind, assetId: 'enemy_' + kind, x, y, hp: 100, maxHp: 100,
          armor: 0, shield: 0, flying: false, thief: false, hitTick: -1, ...extra });
        run.enemies.push(
          sample('fx:elite', 'shield_guard', 760, 480, { elite: true, shield: 30, hitTick: run.tick }),
          sample('fx:flyer', 'blight_moth', 620, 600, { flying: true }),
          sample('fx:bomb', 'bomb_spore', 500, 430, { explosion: { radius: 120, damage: 45 } }),
          sample('fx:thief', 'bone_walker', 400, 640, { thief: true, slowUntil: run.tick + 60 })
        );
        run.effects.push({ id: 'fx:f1', kind: 'hit', x: 760, y: 430, radius: 18, amount: 27, age: 3, ttl: 12 });
        run.projectiles.push({ id: 'fx:p1', kind: 'arrow', x: 700, y: 470, fromX: 500, fromY: 390, targetX: 760, targetY: 480, age: 4, ttl: 10 });
      }
      withRun(view, run);
      view.paused = item.id === 'paused' || item.id === 'portrait'; view.portrait = item.id === 'portrait';
    }
    return view;
  }
  return Object.freeze({
    cases: UI_LAYOUT_CASES,
    create(index) {
      check(Number.isInteger(index) && index >= 0 && index < UI_LAYOUT_CASES.length, '案例编号无效');
      if (!cache.has(index)) cache.set(index, freeze(build(index)));
      return cache.get(index);
    },
    // Called only for an actual production DOM node button; never exposed on window.
    enterNode(view, id) {
      const expedition = copy(view.expedition);
      check(getNodeChoices(expedition).some(node => node.id === id), '节点不在当前路线');
      check(chooseNode(expedition, id, view.run.depth).ok, '节点不可进入');
      return freeze({ ...view, expedition });
    }
  });
}
