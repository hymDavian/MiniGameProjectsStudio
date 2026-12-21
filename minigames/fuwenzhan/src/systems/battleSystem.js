// 实时战斗系统：移动、读条施法、造物飞行、敌人行为、凝滞置换。
import { resolveSpell } from '../game/tags.js';
import {
  currentSlot,
  pressureTotal,
  PRESSURE_LIMIT,
  PLAYER_MAX_HP,
  MANA_MAX,
  FOCUS_MAX,
  SWAP_MAX_SECONDS,
  SWAP_COOLDOWN,
  SWAP_ENTRY_COST,
  MOVE_SPEED,
  CAST_MOVE,
  ENEMY_SPEED_SCALE,
  moveCircle,
  moveBody,
  pushOutOfWalls,
  rebuildWalls,
  isBlocked,
  roomAt,
  setGateClosed,
  setCameraLimit,
  markRoomCleared,
  saveProgress,
  plateMove,
  updateBodyLevel,
  platRects,
  moveScale,
  loadMap,
  mapForArea,
} from '../game/world.js';
import { MATERIALS, materialIndex, materialOf, slotName, makeGear, deriveEnchant } from '../game/gear.js';
import { AREAS, getArea, bossAreaIndex, nextNormalArea } from '../game/areas.js';
import { chapterOf } from '../game/chapters.js';
import { makeRiftArea, floorHpMul, floorDmgMul, riftUnlocked } from '../game/rift.js';
import { affixesForFloor } from '../game/affixes.js';
import { createNav, rebuildNav, updateFlow, navDirTo, hasLine, distAt } from '../game/nav.js';

// 主线大图才走探索制；裂缝与旧区域仍是波次制
function isExplore(world) {
  return !!(world.explore && world.map && world.map.rooms && !(world.rift && world.rift.inRift));
}

const MAX_LOG = 4;
// 凝滞中的世界速度倍率
const SLOW_SCALE = 0.05;
// 置换费用：6 + 0.9 × (重量A + 重量B) + 0.35 × 距离（距离按 0..1 映射到 0..10 格）
const SWAP_UNIT = 10;
const SWAP_ENEMY_MULT = 1.5;
const PLAYER_WEIGHT = 8;
const SHOT_WEIGHT = 4;
const CONTACT_DAMAGE = 8;
const CONTACT_RADIUS = 0.05;

// BOSS：护甲吃单发伤害，行为各自独立。
// 血量按当前魔力经济定（持续输出受魔力限制约 8 点/秒），等成长系统上线后再整体抬高。
const BOSSES = {
  warden: { name: '凝卫', hp: 90, r: 0.062, speed: 0.1, damage: 12, armor: 2, cool: 1.4 },
  core: { name: '爆核', hp: 100, r: 0.056, speed: 0.11, damage: 14, armor: 1, cool: 2.4 },
  construct: { name: '终末构造', hp: 140, r: 0.066, speed: 0.08, damage: 9, armor: 3, cool: 2.2 },
};

function pushLog(logs, text) {
  const next = logs.concat([text]);
  while (next.length > MAX_LOG) next.shift();
  return next;
}

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

let uid = 1;

export class BattleSystem {
  constructor() {
    this.id = 'battle';
    this.disposers = [];
    this.castTimer = 0;
    // 寻路：网格流场跟着玩家走，墙变了（关卡门升降）就重建
    this.nav = null;
    this.navWalls = null;
    this.navWallCount = -1;
    this.navTimer = 0;
  }

  // 每帧维护流场。墙的数量变化说明关卡门动了，要重铺障碍
  stepNav(world, dt) {
    const map = world.map;
    if (!map || !map.walls) return;
    const walls = world.walls || map.walls;
    if (!this.nav || this.navWalls !== walls || this.navWallCount !== walls.length) {
      this.nav = createNav();
      rebuildNav(this.nav, walls.concat(platRects(map)), 0.05);
      this.navWalls = walls;
      this.navWallCount = walls.length;
      this.navTimer = 0;
    }
    this.navTimer -= dt;
    if (this.navTimer > 0) return;
    this.navTimer = 0.26;
    const p = world.player;
    if (updateFlow(this.nav, p.x, p.y)) {
      // exitReachable：玩家脚下到通关门有没有一条走得通的路，用来验封锁/开门是否真的改变连通性
      const exit = world.map && world.map.exit;
      const exitCells = exit ? distAt(this.nav, exit.x, exit.y) : -1;
      world.navInfo = {
        ready: true,
        cells: this.nav.cols * this.nav.rows,
        blocked: this.nav.blockedCount || 0,
        stamp: this.nav.stamp,
        exitReachable: exitCells >= 0,
      };
    }
  }

  // 追击方向：直线能到就直扑，被墙挡住才按流场绕，免得敌人老撞柱子
  faceAngle(world, e, p) {
    const nav = this.nav && this.nav.ready ? this.nav : null;
    if (nav && !hasLine(world, e.x, e.y, p.x, p.y)) {
      const d = navDirTo(nav, e.x, e.y);
      if (d) return Math.atan2(d.dy, d.dx);
    }
    return Math.atan2(p.y - e.y, p.x - e.x);
  }

  init(ctx) {
    this.store = ctx.store;
    this.events = ctx.events;
    this.state = ctx.state;
    const bind = (name, fn) => this.disposers.push(this.events.on(name, fn));
    bind('input:move', (p) => this.onMove(p));
    bind('input:cast', () => this.cast());
    bind('input:slot', (p) => this.selectSlot(p));
    bind('input:next', () => this.selectSlot({ index: (this.store.get().slot + 1) % 4 }));
    bind('swap:begin', () => this.swapBegin());
    bind('swap:pick', (p) => this.swapPick(p));
    bind('swap:move', (p) => this.swapMove(p));
    bind('swap:end', () => this.swapEnd());
    bind('swap:tune', (p) => this.setTuning(p));
    bind('loadout:pull', () => this.pullCurrentToEditing());
    bind('battle:start', () => this.startBattle());
    bind('battle:restart', () => this.startBattle());
    bind('battle:home', () => this.toLoadout());
    bind('loadout:element', (p) => this.addElement(p));
    bind('loadout:undo', () => this.undoElement());
    bind('loadout:clear', () => this.clearEditing());
    bind('loadout:save', (p) => this.saveLoadout(p));
    bind('loadout:area', (p) => this.selectArea(p));
    bind('loadout:enchant', (p) => this.writeEnchant(p));
    bind('loadout:material', (p) => this.cycleMaterial(p));
    bind('loadout:repair', (p) => this.repairGear(p));
    bind('loadout:set', (p) => this.setEditingParts(p));
    bind('loadout:place', (p) => this.placeRecipe(p));
    bind('gear:equip', (p) => this.equipGear(p));
    bind('gear:unequip', (p) => this.unequipGear(p));
    bind('gear:rune', (p) => this.writeRune(p));
    bind('battle:camp', () => this.toCamp());
    bind('area:reset', () => this.resetArea());
    bind('area:travel', (p) => this.travelTo(p));
    bind('chapter:boss', (p) => this.startBoss(p));
    bind('rift:enter', () => this.enterRift());
    bind('rift:next', () => this.riftNext());
  }

  teardown() {
    for (const d of this.disposers.splice(0)) {
      try { d(); } catch (e) { /* ignore */ }
    }
  }

  update(deltaMs) {
    const w = this.store.get();
    if (w.mode !== 'battle') return;
    const real = Math.min(50, deltaMs) / 1000;
    let scale = w.drag.active ? SLOW_SCALE : 1;
    // 微调配方时世界几乎完全停住，时间属于玩家
    if (w.drag.active && w.drag.tuning) scale = 0.02;
    // 命中顿帧：世界短暂骤停，让每一发打得“实在”；凝滞期间不叠这个
    if (!w.drag.active && w.hitStop > 0) scale *= 0.18;
    this.store.mutate((d) => {
      if (d.hitStop > 0) d.hitStop = Math.max(0, d.hitStop - real);
      this.step(d, real * scale);
      this.stepSwapClock(d, real);
    });
  }

  // 凝滞计时用真实时间：世界减速，但玩家的操作窗口不跟着变长
  stepSwapClock(world, dt) {
    if (world.phase !== 'fighting') return;
    if (world.swapCd > 0) world.swapCd = Math.max(0, world.swapCd - dt);
    if (!world.drag.active) {
      if (world.drag.tuning) world.drag.tuning = false;
      return;
    }
    // 微调界面开着时凝滞不倒数，关掉后继续剩余时间
    if (world.drag.tuning) return;
    world.drag.timer = Math.max(0, world.drag.timer - dt);
    if (world.drag.timer > 0) return;
    const back = Math.round(world.drag.entryCost * 0.5);
    world.player.focus = Math.min(world.player.maxFocus, world.player.focus + back);
    world.drag.active = false;
    world.drag.from = null;
    world.drag.to = null;
    world.swapCd = SWAP_COOLDOWN;
    world.logs = pushLog(world.logs, '凝滞超时，退还 ' + back + ' 精神');
  }

  // ---------- 配比台 ----------
  // 把当前槽的配方拉回编辑区（微调入口用）
  pullCurrentToEditing() {
    this.store.mutate((d) => {
      const slot = currentSlot(d);
      const parts = Object.assign({}, slot.parts);
      const order = [];
      for (let i = 0; i < (parts.ice || 0); i += 1) order.push('ice');
      for (let i = 0; i < (parts.fire || 0); i += 1) order.push('fire');
      for (let i = 0; i < (parts.bolt || 0); i += 1) order.push('bolt');
      d.editing.parts = parts;
      d.editing.order = order;
    });
  }

  // 凝滞中紧急微调配比：时间停住，改完继续
  setTuning(payload) {
    const w = this.store.get();
    if (!w.drag.active) return;
    const on = !!(payload && payload.on);
    this.store.mutate((d) => {
      d.drag.tuning = on;
      d.logs = pushLog(d.logs, on ? '凝滞中微调：改完配方点存槽，关闭后时间继续' : '微调结束');
    });
  }

  addElement(payload) {
    const w = this.store.get();
    if (w.mode === 'battle' && !w.drag.active) return;
    const id = payload && payload.id;
    if (id === 'body') {
      this.store.mutate((d) => {
        d.editing.parts.body = d.editing.parts.body ? 0 : 1;
        d.logs = pushLog(d.logs, d.editing.parts.body ? '加入人体：这一发会施放在自己身上' : '取消人体');
      });
      return;
    }
    this.store.mutate((d) => {
      d.editing.parts[id] = (d.editing.parts[id] || 0) + 1;
      d.editing.order.push(id);
      const total = d.editing.parts.ice + d.editing.parts.fire + d.editing.parts.bolt;
      if (total > 8) {
        d.editing.parts[id] -= 1;
        d.editing.order.pop();
        d.logs = pushLog(d.logs, '元素最多 8 个');
      }
    });
  }

  undoElement() {
    const w = this.store.get();
    if (w.mode === 'battle' && !w.drag.active) return;
    this.store.mutate((d) => {
      const last = d.editing.order.pop();
      if (last) d.editing.parts[last] = Math.max(0, (d.editing.parts[last] || 0) - 1);
      d.editing.parts.body = 0;
    });
  }

  clearEditing() {
    const w = this.store.get();
    if (w.mode === 'battle' && !w.drag.active) return;
    this.store.mutate((d) => {
      d.editing.parts = { ice: 0, fire: 0, bolt: 0, body: 0 };
      d.editing.order = [];
    });
  }

  saveLoadout(payload) {
    const w = this.store.get();
    if (w.mode === 'battle' && !w.drag.active) return;
    const index = payload && typeof payload.slot === 'number' ? payload.slot : w.slot;
    const parts = Object.assign({}, w.editing.parts);
    const total = parts.ice + parts.fire + parts.bolt;
    if (total <= 0) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '先配几个元素再存'); });
      return;
    }
    this.store.mutate((d) => {
      d.loadout[index] = { parts: parts, spell: resolveSpell(parts) };
      d.slot = index;
      d.logs = pushLog(d.logs, '槽 ' + (index + 1) + ' 已更新：' + d.loadout[index].spell.name);
    });
  }

  selectArea(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const index = payload && typeof payload.index === 'number' ? payload.index : 0;
    this.store.mutate((d) => {
      d.areaIndex = index;
      d.area = getArea(index);
      d.rift.inRift = false;
      loadMap(d, mapForArea(index));
      if (d.explore) d.explore.cleared = Object.assign({}, (d.explore.areas || {})[index] || {});
    });
  }

  // ---------- 配比台：元素球的抓取、融合与摆放由界面负责 ----------
  // 界面只把最终的元素构成同步回来，世界状态仍是唯一真源。
  setEditingParts(payload) {
    const w = this.store.get();
    if (w.mode === 'battle' && !w.drag.active) return;
    const src = (payload && payload.parts) || {};
    const parts = {
      ice: Math.max(0, Math.min(8, src.ice || 0)),
      fire: Math.max(0, Math.min(8, src.fire || 0)),
      bolt: Math.max(0, Math.min(8, src.bolt || 0)),
      body: src.body ? 1 : 0,
    };
    if (parts.ice + parts.fire + parts.bolt > 8) return;
    const order = [];
    for (let i = 0; i < parts.ice; i += 1) order.push('ice');
    for (let i = 0; i < parts.fire; i += 1) order.push('fire');
    for (let i = 0; i < parts.bolt; i += 1) order.push('bolt');
    this.store.mutate((d) => {
      d.editing.parts = parts;
      d.editing.order = order;
    });
  }

  // 把一团已经融合好的物质直接拖进技能槽
  placeRecipe(payload) {
    const w = this.store.get();
    if (w.mode === 'battle' && !w.drag.active) return;
    const index = payload && typeof payload.slot === 'number' ? payload.slot : w.slot;
    const src = (payload && payload.parts) || {};
    const parts = {
      ice: Math.max(0, Math.min(8, src.ice || 0)),
      fire: Math.max(0, Math.min(8, src.fire || 0)),
      bolt: Math.max(0, Math.min(8, src.bolt || 0)),
      body: src.body ? 1 : 0,
    };
    if (parts.ice + parts.fire + parts.bolt <= 0) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '这团物质里还没有元素，先拿一颗元素球过来'); });
      return;
    }
    this.store.mutate((d) => {
      d.loadout[index] = { parts: parts, spell: resolveSpell(parts) };
      d.slot = index;
      // 从熔盘点「装备」时保留熔盘里的元素球，只写入技能槽
      if (!(payload && payload.keepEditing)) d.editing.parts = Object.assign({}, parts);
      d.logs = pushLog(d.logs, '槽 ' + (index + 1) + ' 装入：' + d.loadout[index].spell.name);
    });
  }

  // ---------- 装备 ----------
  // 装上材料：用掉 1 块材料，重铸这个装备位
  equipGear(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const slotId = payload && payload.slot;
    const material = payload && payload.material;
    if (!slotId || !material) return;
    if ((w.materials[material] || 0) <= 0) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '行囊里没有这块材料了，去区域里打怪拾取'); });
      return;
    }
    this.store.mutate((d) => {
      d.materials[material] -= 1;
      d.gear[slotId] = makeGear(material);
      d.logs = pushLog(d.logs, slotName(slotId) + '换上' + materialOf(material).name + '，附魔需重新写入');
    });
  }

  // 卸下装备：拆回 1 块同档材料，槽位留空
  unequipGear(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const slotId = payload && payload.slot;
    const gear = slotId ? w.gear[slotId] : null;
    if (!gear) return;
    const material = gear.material;
    this.store.mutate((d) => {
      d.materials[material] = (d.materials[material] || 0) + 1;
      d.gear[slotId] = null;
      d.logs = pushLog(d.logs, slotName(slotId) + '已卸下，拆回 1 块' + materialOf(material).name);
    });
  }

  // 把一团平衡物质写成铭文，刻到指定装备上
  writeRune(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const slotId = payload && payload.slot;
    if (!slotId) return;
    this.applyEnchant(slotId, (payload && payload.parts) || w.editing.parts);
  }

  writeEnchant(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const slotId = payload && payload.slot;
    if (!slotId) return;
    this.applyEnchant(slotId, w.editing.parts);
  }

  applyEnchant(slotId, parts) {
    const w = this.store.get();
    const total = parts.ice + parts.fire + parts.bolt;
    if (total <= 0) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '先拼一个平衡配方再写附魔'); });
      return;
    }
    const spell = resolveSpell(parts);
    if (spell.form !== 'enchant') {
      this.store.mutate((d) => {
        d.logs = pushLog(d.logs, '只有凝聚与散溢相等才能写成附魔（当前 ' + spell.formName + '，凝聚 ' + spell.cohesion + ' / 散溢 ' + spell.spread + '）');
      });
      return;
    }
    const gear = w.gear[slotId];
    if (!gear) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, slotName(slotId) + '已损毁，需先重铸'); });
      return;
    }
    const enchant = deriveEnchant(spell, gear.material);
    const over = Math.max(0, enchant.pressure - gear.capacity);
    this.store.mutate((d) => {
      d.gear[slotId].enchant = enchant;
      d.logs = pushLog(d.logs, slotName(slotId) + '写入 ' + enchant.name + '：' + enchant.kindName + ' ' + enchant.strength +
        (over > 0 ? '，超容量 ' + over + '，会加速磨损' : ''));
    });
  }

  cycleMaterial(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const slotId = payload && payload.slot;
    if (!slotId) return;
    this.store.mutate((d) => {
      const current = d.gear[slotId];
      const curId = current ? current.material : 'iron';
      const start = materialIndex(curId);
      let next = null;
      for (let i = 1; i <= MATERIALS.length; i += 1) {
        const cand = MATERIALS[(start + i) % MATERIALS.length];
        if ((d.materials[cand.id] || 0) > 0) { next = cand; break; }
      }
      if (!next) {
        d.logs = pushLog(d.logs, '没有可用的替换材料，去区域里打怪拾取');
        return;
      }
      d.materials[next.id] -= 1;
      d.gear[slotId] = makeGear(next.id);
      d.logs = pushLog(d.logs, slotName(slotId) + '重铸为' + next.name + '（用掉 1 个，剩 ' + d.materials[next.id] + '），附魔需重新写入');
    });
  }

  repairGear(payload) {
    const w = this.store.get();
    if (w.mode === 'battle') return;
    const slotId = payload && payload.slot;
    const gear = w.gear[slotId];
    if (!gear) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '没有可修的' + slotName(slotId)); });
      return;
    }
    const steel = gear.material === 'steel';
    const cap = Math.round(gear.maxDurability * 0.9);
    const heal = Math.round(cap * (steel ? 0.6 : 0.5));
    this.store.mutate((d) => {
      const g = d.gear[slotId];
      if (!g) return;
      g.maxDurability = Math.round(g.maxDurability * 0.9);
      g.durability = Math.min(g.maxDurability, g.durability + heal);
      d.logs = pushLog(d.logs, slotName(slotId) + '修复到 ' + Math.round(g.durability) + '/' + g.maxDurability + '（耐久上限永久 -10%）');
    });
  }

  // 常态每秒 -0.4 耐久，超容量部分按 1.5 倍额外磨损；归零连同附魔一起损毁
  wearGear(world, dt) {
    for (const slot of ['staff', 'armor']) {
      const g = world.gear[slot];
      if (!g) continue;
      let loss = 0.4;
      if (g.enchant) loss += Math.max(0, g.enchant.pressure - g.capacity) * 1.5;
      g.durability = Math.max(0, g.durability - loss * dt);
      if (g.durability <= 0) {
        world.gear[slot] = null;
        world.logs = pushLog(world.logs, slotName(slot) + '耐久归零，装备与附魔一同损毁');
      }
    }
  }

  hasteFactor(world) {
    let factor = 1;
    for (const slot of ['staff', 'armor']) {
      const g = world.gear[slot];
      if (g && g.enchant && g.enchant.kind === 'haste') {
        factor = Math.min(factor, Math.max(0.8, 1 - g.enchant.strength * 0.01));
      }
    }
    return factor;
  }

  guardReduce(world) {
    let reduce = 0;
    for (const slot of ['staff', 'armor']) {
      const g = world.gear[slot];
      if (g && g.enchant && g.enchant.kind === 'guard') {
        reduce += Math.max(1, Math.round(g.enchant.strength * 0.25));
      }
    }
    return reduce;
  }

  enchantBurn(world, enemy) {
    for (const slot of ['staff', 'armor']) {
      const g = world.gear[slot];
      if (!g || !g.enchant || g.enchant.kind !== 'burn') continue;
      enemy.burn = {
        damage: Math.max(1, Math.round(g.enchant.strength * 0.5)),
        remaining: g.enchant.duration,
        timer: g.enchant.interval || 1,
        interval: g.enchant.interval || 1,
      };
    }
  }

  // ---------- 战斗流程 ----------
  startBattle(prepare) {
    const w = this.store.get();
    if (!w.loadout.length) return;
    this.castTimer = 0;
    this.store.mutate((d) => {
      // 场地准备（章节门 / 裂缝）和进战重置放在同一次提交里，避免中途闪一下别的界面
      if (typeof prepare === 'function') prepare(d);
      d.mode = 'battle';
      d.phase = 'fighting';
      d.wave = 0;
      d.enemies = [];
      d.shots = [];
      d.bullets = [];
      d.bursts = [];
      d.statuses = [];
      d.drag = { active: false, from: null, to: null, x: 0, y: 0, timer: 0, duration: 0, entryCost: 0 };
      d.swapCd = 0;
      d.floaters = [];
      d.hitStop = 0;
      d.zones = [];
      d.pending = [];
      d.player.x = (d.map && d.map.start) ? d.map.start.x : 0.5;
      d.player.y = (d.map && d.map.start) ? d.map.start.y : 0.74;
      if (d.camera) d.camera.ready = false;
      d.player.hp = PLAYER_MAX_HP;
      d.player.mana = MANA_MAX;
      d.player.focus = FOCUS_MAX;
      d.player.casting = false;
      d.player.castTimer = 0;
      d.player.castTotal = 0;
      d.player.ward = 0;
      d.player.shell = 0;
      d.player.frenzy = 0;
      d.player.moveX = 0;
      d.player.moveY = 0;
      d.player.level = 0;
      d.castCount = 0;
      d.swapCount = 0;
      d.hitCount = 0;
      d.stationNear = false;
      d.logs = [d.area.hint];
      d.chapterCleared = 0;
      if (d.area.boss) {
        const c = chapterOf(d.area.chapter);
        if (c) d.logs = pushLog(d.logs, c.bossLine);
      }
      if (isExplore(d)) {
        d.explore.roomId = null;
        d.explore.roomName = '';
        d.explore.roomNow = null;
        d.explore.spawnRect = null;
        d.explore.exitReady = false;
        d.explore.rested = false;
        d.explore.wild = null;
        d.explore.waves = null;
        setGateClosed(d, false);
        d.walls = d.map.walls.slice();
        d.wave = 0;
        d.waveTotal = 0;
        d.enemies = [];
        d.phase = 'fighting';
        if (d.camera) d.camera.limit = null;
        d.logs = pushLog(d.logs, '往右穿过走廊，进塌陷厅');
      } else {
        this.spawnWave(d, 0);
      }
    });
  }

  toLoadout() {
    this.store.mutate((d) => {
      d.mode = 'loadout';
      d.phase = 'idle';
      d.enemies = [];
      d.shots = [];
      d.bullets = [];
      d.bursts = [];
      d.statuses = [];
      d.drag = { active: false, from: null, to: null, x: 0, y: 0, timer: 0, duration: 0, entryCost: 0 };
      d.swapCd = 0;
      d.player.casting = false;
      d.stationNear = false;
      const slot = currentSlot(d);
      d.editing.parts = Object.assign({}, slot.parts);
    });
  }

  // 回营地：安全区，无敌人、无磨损，已拾材料与装备保留
  toCamp() {
    this.store.mutate((d) => {
      d.mode = 'camp';
      d.phase = 'idle';
      d.enemies = [];
      d.shots = [];
      d.bullets = [];
      d.bursts = [];
      d.statuses = [];
      d.drag = { active: false, from: null, to: null, x: 0, y: 0, timer: 0, duration: 0, entryCost: 0 };
      d.swapCd = 0;
      d.stationNear = false;
      d.player.casting = false;
      d.player.ward = 0;
      d.player.shell = 0;
      d.player.frenzy = 0;
      d.rift.inRift = false;
      d.floaters = [];
      d.hitStop = 0;
      d.zones = [];
      d.pending = [];
      const slot = currentSlot(d);
      d.editing.parts = Object.assign({}, slot.parts);
    });
  }

  // 小站重置：敌人重生、掉落重算，已拾材料保留
  resetArea() {
    const w = this.store.get();
    if (w.mode !== 'battle') return;
    this.store.mutate((d) => {
      d.enemies = [];
      d.shots = [];
      d.bullets = [];
      d.bursts = [];
      d.statuses = [];
      d.wave = 0;
      d.phase = 'fighting';
      d.player.hp = PLAYER_MAX_HP;
      d.player.mana = MANA_MAX;
      d.player.focus = FOCUS_MAX;
      d.player.ward = 0;
      d.player.shell = 0;
      d.player.frenzy = 0;
      d.player.x = (d.map && d.map.start) ? d.map.start.x : 0.5;
      d.player.y = (d.map && d.map.start) ? d.map.start.y : 0.74;
      if (d.camera) d.camera.ready = false;
      d.player.casting = false;
      d.player.castTimer = 0;
      d.castCount = 0;
      d.hitCount = 0;
      d.overPressure = false;
      d.floaters = [];
      d.hitStop = 0;
      d.zones = [];
      d.pending = [];
      d.drag = { active: false, from: null, to: null, x: 0, y: 0, timer: 0, duration: 0, entryCost: 0 };
      d.swapCd = 0;
      if (isExplore(d)) {
        d.explore.cleared = {};
        if (d.explore.areas) d.explore.areas[d.areaIndex] = {};
        d.explore.roomId = null;
        d.explore.roomName = '';
        d.explore.spawnRect = null;
        d.explore.exitReady = false;
        d.explore.rested = false;
        setGateClosed(d, false);
        d.walls = d.map.walls.slice();
        d.wave = 0;
        d.waveTotal = 0;
        if (d.camera) d.camera.limit = null;
        d.logs = pushLog(d.logs, '小站重置：本区敌人回到原位，已拾材料保留');
      } else {
        this.spawnWave(d, 0);
        d.logs = pushLog(d.logs, '区域重置，敌人重生，已拾材料保留');
      }
    });
  }

  // 营地传送站：只能去已解锁的区域。传送后仍留在传送站，由「启程」开战。
  travelTo(payload) {
    const w = this.store.get();
    const index = payload && typeof payload.index === 'number' ? payload.index : 0;
    const unlocked = w.unlocked || [0];
    if (unlocked.indexOf(index) < 0) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '这个小站还没解锁'); });
      return;
    }
    this.store.mutate((d) => {
      d.mode = 'camp';
      d.phase = 'idle';
      d.areaIndex = index;
      d.area = getArea(index);
      d.rift.inRift = false;
      loadMap(d, mapForArea(index));
      if (d.explore) d.explore.cleared = Object.assign({}, (d.explore.areas || {})[index] || {});
      d.enemies = [];
      d.shots = [];
      d.bullets = [];
      d.bursts = [];
      d.statuses = [];
      d.stationNear = false;
      d.editing.parts = Object.assign({}, currentSlot(d).parts);
      d.logs = pushLog(d.logs, '传送到 ' + getArea(index).name + '，准备好就点出发');
    });
  }

  // ---------- 无尽裂缝 ----------
  // 从营地进入：回到上次所在的层，血魔精神满起
  enterRift() {
    const w = this.store.get();
    if (!riftUnlocked(w)) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '先打完一章的塔心，裂缝才会开'); });
      return;
    }
    const floor = Math.max(1, w.rift.floor || 1);
    this.startBattle((d) => {
      d.areaIndex = -1;
      d.area = makeRiftArea(floor);
      loadMap(d, mapForArea(-1));
      d.rift.inRift = true;
      d.rift.floor = floor;
      d.rift.guardKilled = false;
      d.rift.portal = null;
      d.editing.parts = Object.assign({}, currentSlot(d).parts);
    });
  }

  // 推进一层：层间只给少量补给，完整补给要回营地
  riftAdvance(world) {
    const floor = (world.rift.floor || 1) + 1;
    world.rift.floor = floor;
    world.rift.best = Math.max(world.rift.best || 0, floor);
    world.rift.guardKilled = false;
    world.rift.portal = null;
    world.area = makeRiftArea(floor);
    world.enemies = [];
    world.shots = [];
    world.bullets = [];
    world.bursts = [];
    world.statuses = [];
    world.floaters = [];
    world.hitStop = 0;
    world.zones = [];
    world.pending = [];
    world.drag = { active: false, from: null, to: null, x: 0, y: 0, timer: 0, duration: 0, entryCost: 0 };
    world.swapCd = 0;
    world.wave = 0;
    world.phase = 'fighting';
    world.chapterCleared = 0;
    world.player.x = (world.map && world.map.start) ? world.map.start.x : 0.5;
    world.player.y = (world.map && world.map.start) ? world.map.start.y : 0.74;
    if (world.camera) world.camera.ready = false;
    world.player.casting = false;
    world.player.castTimer = 0;
    world.player.ward = 0;
    world.player.shell = 0;
    world.player.frenzy = 0;
    world.player.hp = Math.min(world.player.maxHp, world.player.hp + Math.round(world.player.maxHp * 0.25));
    world.player.mana = world.player.maxMana;
    world.player.focus = Math.min(world.player.maxFocus, world.player.focus + 15);
    world.stationNear = false;
    this.spawnWave(world, 0);
    world.logs = pushLog(world.logs, '进入第 ' + floor + ' 层，敌人更强了');
  }

  riftNext() {
    const w = this.store.get();
    if (w.mode !== 'battle' || !w.rift || !w.rift.inRift) return;
    if (w.phase === 'fighting') {
      const bossAlive = w.enemies.some(function (e) { return !!e.bossKind; });
      if (!w.rift.guardKilled || bossAlive) {
        this.store.mutate((d) => { d.logs = pushLog(d.logs, bossAlive ? '看门的还站着，路不会开' : '守卫还在，小路没开'); });
        return;
      }
    }
    this.store.mutate((d) => { this.riftAdvance(d); });
  }

  // 章节门：一句话——推开就打，中间不再停一站法术台
  startBoss(payload) {
    const ch = payload && payload.chapter;
    const idx = bossAreaIndex(ch);
    if (idx < 0) return;
    const w = this.store.get();
    if (ch > 1 && (w.chaptersDone || []).indexOf(ch - 1) < 0) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '先打完上一章的塔心'); });
      return;
    }
    this.startBattle((d) => {
      d.areaIndex = idx;
      d.area = getArea(idx);
      d.rift.inRift = false;
      // 章节 BOSS 仍打在基础图上，和以前的观感一致
      loadMap(d, mapForArea(-1));
      d.chapterCleared = 0;
      d.editing.parts = Object.assign({}, currentSlot(d).parts);
    });
  }

  rollLoot(world, force) {
    if (!force && Math.random() > 0.35) return;
    const pool = world.area.loot || ['iron'];
    const id = pool[Math.floor(Math.random() * pool.length)];
    world.materials[id] = (world.materials[id] || 0) + 1;
    world.logs = pushLog(world.logs, '拾取 ' + materialOf(id).name + ' ×1');
  }

  spawnWave(world, index) {
    const waves = (world.explore && world.explore.waves) || world.area.waves;
    const inRift = !!(world.rift && world.rift.inRift);
    const floor = inRift ? world.rift.floor : 0;
    const hpMul = inRift ? floorHpMul(floor) : 1;
    const dmgMul = inRift ? floorDmgMul(floor) : 1;
    // 层数词缀：铁壁/疾行/滞固/再生/爆裂，全是机制改写
    const affix = inRift ? affixesForFloor(floor) : [];
    const ironCut = affix.indexOf('iron') >= 0 ? 4 : 0;
    const swiftMul = affix.indexOf('swift') >= 0 ? 1.35 : 1;
    const regenRate = affix.indexOf('regen') >= 0 ? 0.02 : 0;
    const burstOnDeath = affix.indexOf('burst') >= 0;
    const noSwap = affix.indexOf('anchor') >= 0;
    if (index >= waves.length) {
      world.phase = 'cleared';
      world.logs = pushLog(world.logs, inRift ? ('第 ' + floor + ' 层清空') : '区域清空');
      return;
    }
    const groups = waves[index];
    const spawnPoint = (world.explore && world.explore.spawnRect) || (world.map && world.map.spawn) || { x: 0.24, y: 0.14, w: 0.52, h: 0.24 };
    for (const group of groups) {
      if (group.type === 'boss') {
        const b = BOSSES[group.boss];
        if (!b) continue;
        const hp = Math.round(b.hp * hpMul);
        world.enemies.push({
          id: uid++,
          type: 'boss',
          bossKind: group.boss,
          name: b.name,
          x: spawnPoint.x + spawnPoint.w / 2,
          y: spawnPoint.y + spawnPoint.h * 0.15,
          r: b.r,
          hp: hp,
          maxHp: hp,
          speed: b.speed * swiftMul * ENEMY_SPEED_SCALE,
          damage: Math.round(b.damage * dmgMul),
          armor: b.armor + (inRift ? Math.floor(floor / 10) : 0),
          cool: b.cool,
          slow: 0,
          root: 0,
          flash: 0,
          wobble: 0,
          affix: affix,
          ironCut: ironCut,
          regenRate: regenRate,
          burstOnDeath: burstOnDeath,
          noSwap: noSwap,
        });
        continue;
      }
      if (group.type === 'elite') {
        const hp = Math.round(40 * hpMul);
        world.enemies.push({
          id: uid++,
          type: 'elite',
          guard: true,
          name: '守卫',
          x: spawnPoint.x + spawnPoint.w / 2,
          y: spawnPoint.y + spawnPoint.h * 0.45,
          r: 0.05,
          hp: hp,
          maxHp: hp,
          speed: 0.115 * swiftMul * ENEMY_SPEED_SCALE,
          damage: Math.round(9 * dmgMul),
          armor: inRift ? Math.floor(floor / 6) : 0,
          cool: 0.9,
          slow: 0,
          root: 0,
          flash: 0,
          wobble: 0,
          affix: affix,
          ironCut: ironCut,
          regenRate: regenRate,
          burstOnDeath: burstOnDeath,
          noSwap: noSwap,
        });
        continue;
      }
      for (let i = 0; i < group.count; i += 1) {
        const type = group.type;
        const melee = type === 'melee';
        const hp = Math.round((melee ? 44 : 30) * hpMul);
        world.enemies.push({
          id: uid++,
          type: type,
          x: spawnPoint.x + spawnPoint.w * (0.15 + Math.random() * 0.7),
          y: spawnPoint.y + spawnPoint.h * (0.1 + Math.random() * 0.45),
          r: melee ? 0.042 : 0.036,
          hp: hp,
          maxHp: hp,
          speed: (melee ? 0.135 : 0.09) * swiftMul * ENEMY_SPEED_SCALE,
          damage: Math.round((melee ? 8 : 6) * dmgMul),
          cool: 0.6 + Math.random() * 0.8,
          slow: 0,
          root: 0,
          flash: 0,
          wobble: 0,
          affix: affix,
          ironCut: ironCut,
          regenRate: regenRate,
          burstOnDeath: burstOnDeath,
          noSwap: noSwap,
        });
      }
    }
    world.wave = index;
    world.waveTotal = waves.length;
    // 单波区域（BOSS）不写波次日志，免得盖掉 BOSS 宣言
    if (waves.length > 1) {
      world.logs = pushLog(world.logs, '第 ' + (index + 1) + ' / ' + waves.length + ' 波');
    }
  }

  // ---------- 玩家输入 ----------
  onMove(payload) {
    const w = this.store.get();
    if (w.mode !== 'battle') return;
    this.store.mutate((d) => {
      d.player.moveX = clamp((payload && payload.x) || 0, -1, 1);
      d.player.moveY = clamp((payload && payload.y) || 0, -1, 1);
    });
  }

  selectSlot(payload) {
    const w = this.store.get();
    if (w.mode !== 'battle' || w.player.casting) return;
    const index = payload && typeof payload.index === 'number' ? payload.index : w.slot;
    this.store.mutate((d) => { d.slot = clamp(index, 0, 3); });
  }

  cast() {
    const w = this.store.get();
    if (w.mode !== 'battle' || w.phase !== 'fighting') return;
    if (w.player.casting) return;
    const recipe = currentSlot(w);
    const spell = recipe.spell;
    if (w.player.mana < spell.cost) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '魔力不足'); });
      return;
    }
    const boltCount = spell.counts.bolt;
    const total = spell.total;
    const ratio = total > 0 ? boltCount / total : 0;
    const window_ = 0.35 + 0.28 * (total + (recipe.parts.body ? 1 : 0));
    const castTime = ratio > 0.8 ? 0 : window_ * (1 - ratio) * this.hasteFactor(w);

    this.store.mutate((d) => {
      d.player.mana = Math.max(0, d.player.mana - spell.cost);
      if (castTime <= 0.001) {
        this.releaseSpell(d, spell);
      } else {
        d.player.casting = true;
        d.player.castTotal = castTime;
        d.player.castTimer = castTime;
        d.player.castSpell = spell;
      }
    });
  }

  releaseSpell(world, spell) {
    world.player.casting = false;
    this.events.emit('sfx', { id: 'cast' });
    world.lastSpell = {
      name: spell.name,
      form: spell.form,
      ground: spell.ground ? spell.ground.duration : 0,
      delay: spell.delay || 0,
      noBlast: !!spell.noBlast,
      chain: spell.chain || 0,
      extra: spell.extraBurst || 0,
      rules: spell.rules.map(function (r) { return r.id; }).join(','),
    };
    world.player.castTimer = 0;
    world.castCount += 1;

    // 贴着落石施法就把石堆震塌：附魔法术直接挂目标、不飞弹道，
    // 只在命中或撞墙时判定的话，玩家对着落石放火会毫无反应
    const nearMap = world.map;
    if (nearMap && nearMap.breakables && nearMap.breakables.length) {
      this.breakStone(world, world.player.x, world.player.y, 0.1, spell);
    }

    if (spell.form === 'self') {
      const pressure = spell.pressure;
      const same = world.statuses.find(function (st) {
        return st.kind === spell.selfKind && st.name === spell.name;
      });
      if (same) {
        same.remaining = spell.lifetime;
        same.pressure = Math.max(same.pressure, pressure);
        same.damage = Math.max(same.damage, spell.damage);
        world.logs = pushLog(world.logs, '刷新 ' + spell.name + '，压力取较高 ' + same.pressure);
      } else {
        world.statuses.push({
          id: uid++,
          kind: spell.selfKind,
          name: spell.name,
          pressure: pressure,
          remaining: spell.lifetime,
          damage: spell.damage,
        });
        world.player.ward += spell.selfKind === 'ward' ? spell.damage : 0;
        world.player.shell += spell.selfKind === 'shell' ? spell.damage : 0;
        if (spell.selfKind === 'frenzy') {
          world.player.frenzy = Math.max(world.player.frenzy, spell.lifetime);
        }
        world.logs = pushLog(world.logs, '自施 ' + spell.name + '，压力 +' + pressure);
      }
      return;
    }

    const target = this.nearestEnemy(world, world.player.x, world.player.y);

    if (spell.form === 'summon') {
      world.shots.push({
        id: uid++,
        kind: 'summon',
        x: world.player.x + 0.08,
        y: world.player.y - 0.04,
        r: 0.03,
        damage: spell.damage,
        life: spell.lifetime,
        timer: 0.8,
        spell: spell,
      });
      world.logs = pushLog(world.logs, '召唤 ' + spell.name);
      return;
    }

    if (spell.form === 'enchant' && target) {
      target.dot = { damage: Math.max(1, Math.round(spell.damage * 0.5)), remaining: spell.lifetime, timer: 1.2 };
      for (const st of spell.statuses) this.applyStatus(target, st);
      world.hitCount += 1;
      target.flash = 1;
      world.logs = pushLog(world.logs, '附魔命中 ' + spell.name + '：持续 ' + Math.round(spell.lifetime) + ' 秒');
      return;
    }

    // 爆发 / 弹丸：朝最近敌人发射
    const angle = target
      ? Math.atan2(target.y - world.player.y, target.x - world.player.x)
      : -Math.PI / 2;
    world.shots.push({
      id: uid++,
      kind: 'shot',
      x: world.player.x,
      y: world.player.y,
      vx: Math.cos(angle) * spell.speed,
      vy: Math.sin(angle) * spell.speed,
      r: 0.022,
      damage: spell.damage,
      life: spell.lifetime,
      pierce: spell.pierceCount,
      noBlast: spell.noBlast,
      chain: spell.chain,
      statuses: spell.statuses,
      spell: spell,
      hitIds: [],
    });
    world.logs = pushLog(world.logs, spell.name + ' 出手（' + spell.rules.map(function (r) { return r.name; }).join('+') + '）');
  }

  nearestEnemy(world, x, y) {
    let best = null;
    let bestD = 999;
    for (const e of world.enemies) {
      const d = dist(x, y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  stepBoss(world, e, dt, d, p, factor) {
    if (e.bossKind === 'warden') {
      if (d > e.r + p.r + 0.01) {
        const ang = this.faceAngle(world, e, p);
        moveBody(world, e, Math.cos(ang) * e.speed * factor * dt, Math.sin(ang) * e.speed * factor * dt);
      } else {
        e.cool -= dt;
        if (e.cool <= 0) {
          e.cool = 1.8;
          world.bursts.push({ x: e.x, y: e.y, radius: 0.14, life: 0.4, maxLife: 0.4, color: '#FFC48A' });
          this.damagePlayer(world, e.damage, false);
          world.shake = 1;
        }
      }
      return;
    }
    if (e.bossKind === 'core') {
      if (d > e.r + p.r + 0.02) {
        const ang = this.faceAngle(world, e, p);
        moveBody(world, e, Math.cos(ang) * e.speed * factor * dt, Math.sin(ang) * e.speed * factor * dt);
      }
      if (d < 0.2) {
        e.charge = (e.charge || 0) + dt;
        e.wobble = Math.min(1, e.charge / 1.4);
        if (e.charge >= 1.4) {
          e.charge = 0;
          world.bursts.push({ x: e.x, y: e.y, radius: 0.2, life: 0.5, maxLife: 0.5, color: '#FF5C4D' });
          if (dist(e.x, e.y, p.x, p.y) < 0.2 + p.r) this.damagePlayer(world, e.damage * 2, false);
          e.hp -= Math.round(e.maxHp * 0.18);
          world.shake = 1.2;
        }
      } else {
        e.charge = Math.max(0, (e.charge || 0) - dt * 2);
      }
      return;
    }
    // 终末构造：保持距离三段射 + 定期召唤
    const want = 0.4;
    const aim = Math.atan2(p.y - e.y, p.x - e.x);
    const ang = this.faceAngle(world, e, p);
    const move = d > want ? 1 : -0.5;
    moveBody(world, e, Math.cos(ang) * e.speed * factor * dt * move, Math.sin(ang) * e.speed * factor * dt * move);
    e.cool -= dt;
    if (e.cool <= 0) {
      e.cool = 2.4;
      for (let k = -1; k <= 1; k += 1) {
        const a2 = aim + k * 0.22;
        const bspeed = 0.32 * ((e.affix && e.affix.indexOf('swift') >= 0) ? 1.35 : 1);
        world.bullets.push({
          id: uid++,
          x: e.x,
          y: e.y,
          vx: Math.cos(a2) * bspeed,
          vy: Math.sin(a2) * bspeed,
          r: 0.018,
          damage: 7,
          life: 3,
          noSwap: !!e.noSwap,
        });
      }
    }
    e.summon = (e.summon === undefined ? 4 : e.summon) - dt;
    if (e.summon <= 0) {
      e.summon = 7;
      for (let k = 0; k < 2; k += 1) {
        world.enemies.push({
          id: uid++,
          type: 'melee',
          x: e.x + (k ? 0.07 : -0.07),
          y: e.y + 0.05,
          r: 0.042,
          hp: 30,
          maxHp: 30,
          speed: 0.13,
          damage: 7,
          cool: 1,
          slow: 0,
          root: 0,
          flash: 0,
          wobble: 0,
        });
      }
      world.logs = pushLog(world.logs, '终末构造召唤了守卫');
    }
  }

  applyStatus(enemy, status) {
    if (status.kind === 'slow') enemy.slow = Math.max(enemy.slow, status.duration);
    else if (status.kind === 'root') enemy.root = Math.max(enemy.root, status.duration);
  }

  // ---------- 置换（凝滞） ----------
  swapBegin() {
    const w = this.store.get();
    if (w.mode !== 'battle' || w.phase !== 'fighting') return;
    if (w.drag.active) return;
    if (w.swapCd > 0) {
      const left = w.swapCd.toFixed(1);
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '凝滞冷却中，还剩 ' + left + ' 秒'); });
      return;
    }
    if (w.player.focus < SWAP_ENTRY_COST) {
      this.store.mutate((d) => { d.logs = pushLog(d.logs, '精神不足，凝滞至少需要 ' + SWAP_ENTRY_COST); });
      return;
    }
    this.store.mutate((d) => {
      d.player.focus = Math.max(0, d.player.focus - SWAP_ENTRY_COST);
      d.drag = {
        active: true,
        from: null,
        to: null,
        x: d.player.x,
        y: d.player.y,
        timer: SWAP_MAX_SECONDS,
        duration: SWAP_MAX_SECONDS,
        entryCost: SWAP_ENTRY_COST,
      };
      d.logs = pushLog(d.logs, '凝滞 ' + SWAP_MAX_SECONDS.toFixed(1) + ' 秒：拖一个对象到另一个上');
    });
  }

  pickAt(world, x, y, limit) {
    let best = null;
    let bestD = limit;
    const p = world.player;
    const dp = dist(x, y, p.x, p.y);
    if (dp < bestD) { bestD = dp; best = { kind: 'player', id: 0 }; }
    for (const s of world.shots) {
      const dd = dist(x, y, s.x, s.y);
      if (dd < bestD) { bestD = dd; best = { kind: 'shot', id: s.id }; }
    }
    // 敌方弹幕也能拖，费用更高；滞固词缀的弹幕拖不动
    for (const b of world.bullets) {
      if (b.noSwap) continue;
      const dd = dist(x, y, b.x, b.y);
      if (dd < bestD) { bestD = dd; best = { kind: 'bullet', id: b.id }; }
    }
    return best;
  }

  swapPick(payload) {
    const w = this.store.get();
    if (!w.drag.active) return;
    const x = payload && payload.x;
    const y = payload && payload.y;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    this.store.mutate((d) => {
      d.drag.from = this.pickAt(d, x, y, 0.09);
      d.drag.x = x;
      d.drag.y = y;
    });
  }

  swapMove(payload) {
    const w = this.store.get();
    if (!w.drag.active) return;
    const x = payload && payload.x;
    const y = payload && payload.y;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    this.store.mutate((d) => {
      d.drag.x = x;
      d.drag.y = y;
      d.drag.to = this.pickAt(d, x, y, 0.09);
    });
  }

  swapEnd() {
    const w = this.store.get();
    if (!w.drag.active) return;
    this.store.mutate((d) => {
      const from = d.drag.from;
      const to = d.drag.to;
      const entry = d.drag.entryCost || SWAP_ENTRY_COST;
      d.drag.active = false;
      d.drag.from = null;
      d.drag.to = null;
      d.swapCd = SWAP_COOLDOWN;
      const refundHalf = () => {
        const back = Math.round(entry * 0.5);
        d.player.focus = Math.min(d.player.maxFocus, d.player.focus + back);
        return back;
      };
      if (!from || !to || (from.kind === to.kind && from.id === to.id)) {
        const back = refundHalf();
        d.logs = pushLog(d.logs, '置换取消，退还 ' + back + ' 精神');
        return;
      }
      const a = this.refObject(d, from);
      const b = this.refObject(d, to);
      if (!a || !b) {
        const back = refundHalf();
        d.logs = pushLog(d.logs, '置换取消，退还 ' + back + ' 精神');
        return;
      }
      const dd = dist(a.x, a.y, b.x, b.y);
      const mult = (a.enemy || b.enemy) ? SWAP_ENEMY_MULT : 1;
      const cost = Math.round((SWAP_ENTRY_COST + 0.9 * (a.weight + b.weight) + 0.35 * dd * SWAP_UNIT) * mult);
      const extra = Math.max(0, cost - entry);
      if (d.player.focus < extra) {
        const back = refundHalf();
        d.logs = pushLog(d.logs, '精神不够：共需 ' + cost + '，退还 ' + back);
        return;
      }
      d.player.focus = Math.max(0, d.player.focus - extra);
      const ax = a.x;
      const ay = a.y;
      a.set(b.x, b.y);
      b.set(ax, ay);
      this.swapContact(d, ax, ay);
      this.swapContact(d, b.x, b.y);
      d.swapCount += 1;
      d.shake = 1;
      d.bursts.push({ x: b.x, y: b.y, radius: 0.06, life: 0.25, maxLife: 0.25, color: '#8ee6ff' });
      d.logs = pushLog(d.logs, '置换完成，消耗精神 ' + cost);
    });
  }

  // 交换后落在敌人身上就吃一次接触伤害
  swapContact(world, x, y) {
    for (const e of world.enemies) {
      if (dist(x, y, e.x, e.y) < e.r + CONTACT_RADIUS) {
        this.damageEnemy(world, e, CONTACT_DAMAGE);
        world.bursts.push({ x: e.x, y: e.y, radius: 0.05, life: 0.25, maxLife: 0.25, color: '#FFC48A' });
      }
    }
  }

  refObject(world, ref) {
    if (ref.kind === 'player') {
      return {
        kind: 'player',
        weight: PLAYER_WEIGHT,
        enemy: false,
        get x() { return world.player.x; },
        get y() { return world.player.y; },
        set: function (x, y) { world.player.x = x; world.player.y = y; },
      };
    }
    if (ref.kind === 'bullet') {
      const b = world.bullets.find(function (o) { return o.id === ref.id; });
      if (!b) return null;
      return {
        kind: 'bullet',
        target: b,
        weight: SHOT_WEIGHT,
        enemy: true,
        get x() { return b.x; },
        get y() { return b.y; },
        set: function (x, y) { b.x = x; b.y = y; },
      };
    }
    const shot = world.shots.find(function (o) { return o.id === ref.id; });
    if (!shot) return null;
    const raw = shot.spell ? shot.spell.weight || SHOT_WEIGHT : SHOT_WEIGHT;
    return {
      kind: 'shot',
      target: shot,
      weight: Math.max(1, raw),
      enemy: false,
      get x() { return shot.x; },
      get y() { return shot.y; },
      set: function (x, y) { shot.x = x; shot.y = y; },
    };
  }

  // ---------- 每帧推进 ----------
  step(world, dt) {
    world.clock += dt;
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 3);
    if (world.player.hurtFlash > 0) world.player.hurtFlash = Math.max(0, world.player.hurtFlash - dt * 3);

    for (let fi = world.floaters.length - 1; fi >= 0; fi -= 1) {
      const f = world.floaters[fi];
      f.life -= dt;
      f.y -= dt * 0.1;
      if (f.life <= 0) world.floaters.splice(fi, 1);
    }

    if (world.phase !== 'fighting') return;

    const p = world.player;
    p.mana = Math.min(p.maxMana, p.mana + 8 * dt);
    // 凝滞中不恢复精神：精神是置换资源，冻结时间与攒资源不能同时白拿
    if (!world.drag.active) p.focus = Math.min(p.maxFocus, p.focus + 6 * dt);

    // 移动
    // 霜雾：雾里移速打折
    let chill = 1;
    if (world.traps && world.traps.length) {
      for (let ci = 0; ci < world.traps.length; ci += 1) {
        const tr = world.traps[ci];
        if (tr.kind !== 'frost') continue;
        if (dist(p.x, p.y, tr.bx, tr.by) < tr.r + p.r) {
          chill = 0.55;
          break;
        }
      }
    }
    // 地形与霜雾叠乘，但有下限：再深的水加再厚的霜也不至于挪不动
    const groundScale = Math.max(0.45, moveScale(world, p.x, p.y) * chill);
    const speed = MOVE_SPEED * (p.casting ? CAST_MOVE : 1) * (p.frenzy > 0 ? 1.35 : 1) * groundScale;
    const map = world.map || null;
    const moved = moveCircle(
      p,
      p.x + p.moveX * speed * dt,
      p.y + p.moveY * speed * dt,
      p.r * 1.05,
      map ? (world.walls || map.walls) : null,
      map ? map.bounds : null
    );
    p.x = moved.x;
    p.y = moved.y;
    // 高台：地面单位只能走斜坡上去，台面边缘当墙
    const plated = plateMove(world, p, p.x, p.y);
    p.x = plated.x;
    p.y = plated.y;
    updateBodyLevel(world, p);
    // 敌人帧末兜底：嵌墙就推回最近边，避免穿墙追人
    if (map && map.walls) {
      for (const en of world.enemies) pushOutOfWalls(en, en.r * 0.9, world.walls || map.walls);
    }

    // 深渊（P2）：踩进去扣一截血、被拽回边缘，最低留 1 点，不致死
    if (world.pitCd > 0) world.pitCd -= dt;
    const pits = map && map.pits;
    if (pits && world.pitCd <= 0) {
      for (let i = 0; i < pits.length; i += 1) {
        const pit = pits[i];
        if (dist(p.x, p.y, pit.x, pit.y) >= pit.r - p.r * 0.3) continue;
        world.pitCd = 1.2;
        world.pitHits = (world.pitHits || 0) + 1;
        p.hp = Math.max(1, p.hp - Math.max(2, p.maxHp * 0.18));
        p.hurtFlash = 1;
        world.shake = 1.1;
        const ang = Math.atan2(p.y - pit.y, p.x - pit.x);
        p.x = pit.x + Math.cos(ang) * (pit.r + p.r * 0.6);
        p.y = pit.y + Math.sin(ang) * (pit.r + p.r * 0.6);
        world.logs = pushLog(world.logs, '坠入裂缝，被拽回边缘');
        break;
      }
    }

    // 火柱陷阱：预警 → 喷发。地面单位会被燙，高台上不会；不致死
    if (world.traps && world.traps.length) {
      for (let ti = 0; ti < world.traps.length; ti += 1) {
        const tr = world.traps[ti];
        tr.t += dt;
        if (tr.t >= tr.period) {
          tr.t -= tr.period;
          tr.hit = false;
        }
        if (tr.cd > 0) tr.cd = Math.max(0, tr.cd - dt);

        // 毒雾 / 霜雾：固定位置的持续区域。毒雾按秒扣血，霜雾只减速（在移动处算）
        if (tr.kind === 'mist' || tr.kind === 'frost') {
          tr.x = tr.bx;
          tr.y = tr.by;
          if (tr.kind === 'frost') continue;
          if (tr.cd > 0) continue;
          let poisoned = false;
          if ((p.level || 0) === 0 && dist(p.x, p.y, tr.x, tr.y) < tr.r + p.r) {
            p.hp = Math.max(1, p.hp - tr.damage);
            p.hurtFlash = 0.6;
            world.trapHits = (world.trapHits || 0) + 1;
            world.logs = pushLog(world.logs, '吸进毒雾，扣 ' + tr.damage + ' 点');
            poisoned = true;
          }
          for (const e of world.enemies) {
            if (dist(e.x, e.y, tr.x, tr.y) < tr.r + e.r) {
              this.damageEnemyDot(world, e, tr.damage * 0.5);
              poisoned = true;
            }
          }
          if (poisoned) tr.cd = tr.tick || 1;
          continue;
        }
        // 摆锯：位置按正弦重算，碰到就扣一次，带独立冷却
        if (tr.kind === 'saw') {
          const swing = Math.sin((tr.t / tr.period) * Math.PI * 2) * (tr.span * 0.5);
          tr.x = tr.bx + (tr.axis === 'y' ? 0 : swing);
          tr.y = tr.by + (tr.axis === 'y' ? swing : 0);
          if (tr.cd > 0) continue;
          let caught = false;
          if ((p.level || 0) === 0 && dist(p.x, p.y, tr.x, tr.y) < tr.r + p.r) {
            p.hp = Math.max(1, p.hp - tr.damage);
            p.hurtFlash = 1;
            world.shake = Math.max(world.shake, 0.9);
            world.trapHits = (world.trapHits || 0) + 1;
            world.logs = pushLog(world.logs, '被摆锯扫到，扣 ' + tr.damage + ' 点');
            caught = true;
          }
          for (const e of world.enemies) {
            if (dist(e.x, e.y, tr.x, tr.y) < tr.r + e.r) {
              this.damageEnemyDot(world, e, tr.damage * 0.6);
              caught = true;
            }
          }
          if (caught) tr.cd = 0.8;
          continue;
        }
        const burning = tr.t >= tr.warn && tr.t < tr.warn + tr.active;
        if (!burning) {
          tr.hit = false;
          continue;
        }
        if (tr.hit) continue;
        tr.hit = true;
        world.trapFires = (world.trapFires || 0) + 1;
        if ((p.level || 0) === 0 && dist(p.x, p.y, tr.x, tr.y) < tr.r + p.r) {
          p.hp = Math.max(1, p.hp - tr.damage);
          p.hurtFlash = 1;
          world.shake = Math.max(world.shake, 0.9);
          world.trapHits = (world.trapHits || 0) + 1;
          world.logs = pushLog(world.logs, (tr.kind === 'spike' ? '被地刺扎到，扣 ' : '被火柱燙到，扣 ') + tr.damage + ' 点');
        }
        for (const e of world.enemies) {
          if (dist(e.x, e.y, tr.x, tr.y) < tr.r + e.r) this.damageEnemyDot(world, e, tr.damage * 0.6);
        }
      }
    }

    // 机关：一扇门可以绑多个机关，全部满足才开（双压板、钥匙+拉杆都能配）。
    // 压板/钥匙开的门默认打开后锁死：暗室只有这一个出口，
    // 门在自己身后合上就把人关死了。
    if (map && map.mechanisms && world.phase === 'fighting') {
      if (!world.doorOpen) world.doorOpen = {};
      if (!world.plateHold) world.plateHold = {};
      if (!world.mechOn) world.mechOn = {};
      if (!world.mechTouch) world.mechTouch = {};
      if (!world.doorLatch) world.doorLatch = {};

      for (let mi = 0; mi < map.mechanisms.length; mi += 1) {
        const m = map.mechanisms[mi];
        const inside = dist(p.x, p.y, m.x, m.y) < m.r + p.r;
        if (m.kind === 'plate') {
          const hold = m.hold || 5;
          if (inside) world.plateHold[m.id] = hold;
          else if (world.plateHold[m.id] > 0) world.plateHold[m.id] = Math.max(0, world.plateHold[m.id] - dt);
          world.mechOn[m.id] = world.plateHold[m.id] > 0;
          continue;
        }
        if (m.kind === 'key') {
          if (inside && !world.mechOn[m.id]) {
            world.mechOn[m.id] = true;
            world.shake = Math.max(world.shake, 0.4);
            world.logs = pushLog(world.logs, '拾起' + (m.label || '石门钥匙'));
          }
          continue;
        }
        // 拉杆：站上去拨一次，离开复位；once 的拉杆拨过就永久有效
        if (inside && !world.mechTouch[m.id]) {
          world.mechTouch[m.id] = true;
          world.mechOn[m.id] = m.once ? true : !world.mechOn[m.id];
          world.shake = Math.max(world.shake, 0.45);
          world.logs = pushLog(world.logs, world.mechOn[m.id] ? '拉杆压下' : '拉杆复位');
        } else if (!inside) {
          world.mechTouch[m.id] = false;
        }
      }

      // 汇总：同一扇门绑的机关全满足才算开
      const want = {};
      const bound = {};
      const softDoor = {};
      for (let mi = 0; mi < map.mechanisms.length; mi += 1) {
        const m = map.mechanisms[mi];
        if (!m.door) continue;
        bound[m.door] = true;
        want[m.door] = (m.door in want ? want[m.door] : true) && !!world.mechOn[m.id];
        if (m.kind === 'plate' || m.kind === 'key') softDoor[m.door] = true;
      }
      let changed = false;
      for (const d in bound) {
        const cfg = (map.doors || []).filter(function (x) { return x.id === d; })[0];
        const latch = cfg && typeof cfg.latch === 'boolean' ? cfg.latch : !!softDoor[d];
        if (want[d] && latch) world.doorLatch[d] = true;
        const open = !!(world.doorLatch[d] || want[d]);
        if (!!world.doorOpen[d] !== open) {
          world.doorOpen[d] = open;
          changed = true;
          world.shake = Math.max(world.shake, 0.4);
          world.logs = pushLog(world.logs, open ? '石门滑开，后面是个暗室' : '石门又合上了');
        }
      }
      if (changed) rebuildWalls(world);
    }

    // 电弧栅栏：铜柱之间周期性通电，只伤地面单位；身上带 0.9 秒免疫，不会一帧连扣
    if (map && map.arcs && map.arcs.length) {
      world.arcCd = Math.max(0, (world.arcCd || 0) - dt);
      for (let ai = 0; ai < map.arcs.length; ai += 1) {
        const ar = map.arcs[ai];
        const t = (world.clock + ai * 1.13) % ar.period;
        const on = t >= ar.warn && t < ar.warn + ar.active;
        if (!on) continue;
        for (const e of world.enemies) {
          if (e.x > ar.x - e.r && e.x < ar.x + ar.w + e.r && e.y > ar.y - e.r && e.y < ar.y + ar.h + e.r) {
            this.damageEnemyDot(world, e, ar.damage * dt);
          }
        }
        if (world.arcCd > 0) continue;
        const inX = p.x > ar.x - p.r && p.x < ar.x + ar.w + p.r;
        const inY = p.y > ar.y - p.r && p.y < ar.y + ar.h + p.r;
        if ((p.level || 0) !== 0 || !inX || !inY) continue;
        world.arcCd = 0.9;
        p.hp = Math.max(1, p.hp - ar.damage);
        p.hurtFlash = 1;
        world.shake = Math.max(world.shake, 0.8);
        world.arcHits = (world.arcHits || 0) + 1;
        world.logs = pushLog(world.logs, '被电弧扫到，扣 ' + ar.damage + ' 点');
      }
    }

    // 暗室宝箱：拿到一次就只给一次
    if (map && map.chests && world.phase === 'fighting') {
      for (let ci = 0; ci < map.chests.length; ci += 1) {
        const c = map.chests[ci];
        const key = 'loot_' + c.id;
        if (world[key]) continue;
        if (dist(p.x, p.y, c.x, c.y) >= c.r + p.r) continue;
        world[key] = true;
        const loot = c.loot || { iron: 2, steel: 1 };
        const names = [];
        for (const k of Object.keys(loot)) {
          world.materials[k] = (world.materials[k] || 0) + loot[k];
          const mInfo = materialOf(k);
          names.push((mInfo ? mInfo.name : k) + ' ×' + loot[k]);
        }
        world.bursts.push({ x: c.x, y: c.y, radius: 0.12, life: 0.4, maxLife: 0.4, color: '#FFE066' });
        world.logs = pushLog(world.logs, '宝箱：' + names.join('、'));
        saveProgress(world);
      }
    }

    // 走近落石给一次提示：不提示玩家不知道这堵是能烧的
    if (!world.rockHint && map && map.breakables && map.breakables.length) {
      const brokenNow = world.broken || {};
      for (let i = 0; i < map.breakables.length; i += 1) {
        const b = map.breakables[i];
        if (brokenNow[b.id]) continue;
        const nx = Math.max(b.x, Math.min(p.x, b.x + b.w));
        const ny = Math.max(b.y, Math.min(p.y, b.y + b.h));
        if (dist(p.x, p.y, nx, ny) < 0.9) {
          world.rockHint = true;
          world.logs = pushLog(world.logs, '落石堵住去路，火系法术能烧穿');
          break;
        }
      }
    }

    // 寻路流场：敌人移动前先按玩家新位置铺一次
    this.stepNav(world, dt);

    // 探索：进厅封锁、清场开门、出口结算
    if (isExplore(world)) this.stepExplore(world);

    // 小站：靠近才能重置或回营地
    const station = (map && map.station) || world.area.station;
    world.stationNear = station ? dist(p.x, p.y, station.x, station.y) < 0.15 : false;
    if (isExplore(world)) {
      if (world.stationNear && !world.explore.locked && world.phase === 'fighting') {
        if (!world.explore.rested) {
          world.explore.rested = true;
          p.hp = p.maxHp;
          p.mana = p.maxMana;
          p.focus = p.maxFocus;
          world.logs = pushLog(world.logs, '小站：状态已恢复，进度已保存');
          saveProgress(world);
        }
      } else if (!world.stationNear) {
        world.explore.rested = false;
      }
    }

    // 读条
    if (p.casting) {
      p.castTimer -= dt;
      if (p.castTimer <= 0) this.releaseSpell(world, p.castSpell);
    }

    // 自施状态与压力
    for (let i = world.statuses.length - 1; i >= 0; i -= 1) {
      const st = world.statuses[i];
      st.remaining -= dt;
      if (st.remaining <= 0) {
        if (st.kind === 'ward') p.ward = Math.max(0, p.ward - st.damage);
        if (st.kind === 'shell') p.shell = Math.max(0, p.shell - st.damage);
        if (st.kind === 'frenzy' && p.frenzy <= 0.01) p.frenzy = 0;
        world.statuses.splice(i, 1);
      }
    }
    if (p.frenzy > 0) p.frenzy -= dt;
    const pressure = pressureTotal(world);
    if (pressure > PRESSURE_LIMIT) {
      this.damagePlayer(world, (pressure - PRESSURE_LIMIT) * 0.8 * dt, true);
      if (!world.overPressure) {
        world.overPressure = true;
        world.logs = pushLog(world.logs, '压力超限，每秒承受 ' + ((pressure - PRESSURE_LIMIT) * 0.8).toFixed(1) + ' 点伤害');
      }
    } else if (world.overPressure) {
      world.overPressure = false;
      world.logs = pushLog(world.logs, '压力回到安全线');
    }

    this.wearGear(world, dt);

    // 地面区域（熔地、雷雨）：踩在上面的敌人持续掉血，绕过护甲
    for (let zi = world.zones.length - 1; zi >= 0; zi -= 1) {
      const z = world.zones[zi];
      z.life -= dt;
      if (z.life <= 0) { world.zones.splice(zi, 1); continue; }
      for (const e of world.enemies) {
        if (dist(z.x, z.y, e.x, e.y) < z.r + e.r) this.damageEnemyDot(world, e, z.dps * dt);
      }
    }

    // 延迟命中（蓄电、冰壳）：到点才真的结算
    for (let pi = world.pending.length - 1; pi >= 0; pi -= 1) {
      const pd = world.pending[pi];
      pd.timer -= dt;
      if (pd.timer > 0) continue;
      world.pending.splice(pi, 1);
      let tgt = null;
      for (const e of world.enemies) {
        if (e.id === pd.enemyId) { tgt = e; break; }
      }
      if (!tgt) continue;
      this.damageEnemy(world, tgt, pd.damage);
      world.bursts.push({ x: tgt.x, y: tgt.y, radius: 0.09, life: 0.3, maxLife: 0.3, color: '#FFE066' });
      if (pd.chain) this.chainTo(world, tgt, pd.spell);
    }

    // 己方造物
    for (let i = world.shots.length - 1; i >= 0; i -= 1) {
      const s = world.shots[i];
      s.life -= dt;
      if (s.kind === 'summon') {
        s.x += (p.x + 0.07 - s.x) * Math.min(1, dt * 3);
        s.y += (p.y - 0.05 - s.y) * Math.min(1, dt * 3);
        s.timer -= dt;
        if (s.timer <= 0) {
          s.timer = 1.2;
          const target = this.nearestEnemy(world, s.x, s.y);
          if (target) {
            this.strike(world, target, s.spell, 1);
            world.bursts.push({ x: target.x, y: target.y, radius: 0.05, life: 0.3, maxLife: 0.3, color: '#7bf0d2' });
          }
        }
        if (s.life <= 0) world.shots.splice(i, 1);
        continue;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const sb = (world.map && world.map.bounds) || { minX: 0, minY: 0, maxX: 1, maxY: 1 };
      if (s.x < sb.minX - 0.2 || s.x > sb.maxX + 0.2 || s.y < sb.minY - 0.2 || s.y > sb.maxY + 0.2 || s.life <= 0) {
        if (!s.noBlast && s.life > 0) this.explode(world, s.x, s.y, s.spell);
        world.shots.splice(i, 1);
        continue;
      }
      const wallsNow = world.walls || (world.map && world.map.walls);
      if (wallsNow && isBlocked(s.x, s.y, Math.max(0.004, s.r * 0.8), wallsNow)) {
        // 穿透弹没有爆炸，但撞上去照样能烧落石，不然穿透法术永远拆不了地形
        this.breakStone(world, s.x, s.y, Math.max(0.07, s.r * 2), s.spell);
        if (!s.noBlast) this.explode(world, s.x, s.y, s.spell);
        world.shots.splice(i, 1);
        continue;
      }
      let hitSomething = false;
      for (const e of world.enemies) {
        if (s.hitIds.indexOf(e.id) >= 0) continue;
        if (dist(s.x, s.y, e.x, e.y) < s.r + e.r) {
          s.hitIds.push(e.id);
          hitSomething = true;
          if (s.noBlast && s.pierce > 0) {
            this.strike(world, e, s.spell, 1);
            s.pierce -= 1;
            world.fxPierce = (world.fxPierce || 0) + 1;
            if (s.pierce <= 0) {
              world.shots.splice(i, 1);
            }
            break;
          }
          if (s.noBlast) {
            this.strike(world, e, s.spell, 1);
            world.shots.splice(i, 1);
            break;
          }
          this.explode(world, s.x, s.y, s.spell);
          world.shots.splice(i, 1);
          break;
        }
      }
      if (!hitSomething && s.life <= 0) {
        if (!s.noBlast) this.explode(world, s.x, s.y, s.spell);
        world.shots.splice(i, 1);
      }
    }

    // 敌人
    for (let i = world.enemies.length - 1; i >= 0; i -= 1) {
      const e = world.enemies[i];
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 3);
      // 再生：每秒回 2% 上限血，拖时间打法会被它耗死
      if (e.regenRate > 0 && e.hp > 0 && e.hp < e.maxHp) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.regenRate * dt);
      }
      if (e.wobble > 0) e.wobble = Math.max(0, e.wobble - dt * 2);
      if (e.slow > 0) e.slow -= dt;
      if (e.root > 0) e.root -= dt;

      if (e.dot) {
        e.dot.timer -= dt;
        if (e.dot.timer <= 0) {
          e.dot.timer = 1.2;
          this.damageEnemy(world, e, e.dot.damage, true);
        }
        e.dot.remaining -= dt;
        if (e.dot.remaining <= 0) e.dot = null;
      }

      if (e.burn) {
        e.burn.timer -= dt;
        if (e.burn.timer <= 0) {
          e.burn.timer = e.burn.interval || 1;
          this.damageEnemy(world, e, e.burn.damage, true);
        }
        e.burn.remaining -= dt;
        if (e.burn.remaining <= 0) e.burn = null;
      }

      if (e.hp <= 0) {
        this.rollLoot(world, !!e.guard);
        this.events.emit('sfx', { id: e.guard ? 'guard' : 'kill' });
        if (e.burstOnDeath) {
          world.bursts.push({ x: e.x, y: e.y, radius: 0.11, life: 0.4, maxLife: 0.4, color: '#FF9A45' });
          if (dist(e.x, e.y, p.x, p.y) < 0.13 + p.r) this.damagePlayer(world, 10, false);
          world.shake = Math.max(world.shake, 0.8);
        }
        if (e.guard && world.rift) {
          world.rift.guardKilled = true;
          world.rift.portal = { x: e.x, y: e.y };
          world.logs = pushLog(world.logs, '守卫倒下，小路开启');
        }
        world.enemies.splice(i, 1);
        continue;
      }

      const frozen = e.root > 0;
      const factor = (e.slow > 0 ? 0.45 : 1) * moveScale(world, e.x, e.y);
      if (!frozen) {
        const d = dist(e.x, e.y, p.x, p.y);
        if (e.bossKind) {
          this.stepBoss(world, e, dt, d, p, factor);
        } else if (e.type === 'melee' || e.type === 'elite') {
          if (d > e.r + p.r + 0.004) {
            const ang = this.faceAngle(world, e, p);
            moveBody(world, e, Math.cos(ang) * e.speed * factor * dt, Math.sin(ang) * e.speed * factor * dt);
          } else {
            e.cool -= dt;
            if (e.cool <= 0) {
              e.cool = 1.1;
              this.damagePlayer(world, e.damage, false);
              world.shake = 0.8;
            }
          }
        } else {
          const want = 0.34;
          const ang = this.faceAngle(world, e, p);
          const move = d > want ? 1 : -0.6;
          moveBody(world, e, Math.cos(ang) * e.speed * factor * dt * move, Math.sin(ang) * e.speed * factor * dt * move);
          e.cool -= dt;
          if (e.cool <= 0 && d < 0.62) {
            e.cool = 1.9;
            const a2 = Math.atan2(p.y - e.y, p.x - e.x);
            const bspeed = 0.3 * ((e.affix && e.affix.indexOf('swift') >= 0) ? 1.35 : 1);
            world.bullets.push({
              id: uid++,
              x: e.x,
              y: e.y,
              vx: Math.cos(a2) * bspeed,
              vy: Math.sin(a2) * bspeed,
              r: 0.018,
              damage: e.damage,
              life: 3,
              noSwap: !!e.noSwap,
            });
          }
        }
      }
    }

    // 敌方弹幕
    for (let i = world.bullets.length - 1; i >= 0; i -= 1) {
      const b = world.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      const bb = (world.map && world.map.bounds) || { minX: 0, minY: 0, maxX: 1, maxY: 1 };
      if (b.life <= 0 || b.x < bb.minX - 0.2 || b.x > bb.maxX + 0.2 || b.y < bb.minY - 0.2 || b.y > bb.maxY + 0.2) {
        world.bullets.splice(i, 1);
        continue;
      }
      if (dist(b.x, b.y, p.x, p.y) < b.r + p.r) {
        this.damagePlayer(world, b.damage, false);
        world.bullets.splice(i, 1);
      }
    }

    // 爆炸特效回收
    for (let i = world.bursts.length - 1; i >= 0; i -= 1) {
      world.bursts[i].life -= dt;
      if (world.bursts[i].life <= 0) world.bursts.splice(i, 1);
    }

    // 裂缝小路：走进光门直接下一层（有 BOSS 的层得先把 BOSS 清掉）
    if (world.rift && world.rift.inRift && world.rift.portal && world.phase === 'fighting') {
      const gate = world.rift.portal;
      const bossAlive = world.enemies.some(function (e) { return !!e.bossKind; });
      if (!bossAlive && dist(p.x, p.y, gate.x, gate.y) < 0.07) {
        this.riftAdvance(world);
        return;
      }
    }

    if (p.hp <= 0) {
      world.phase = 'dead';
      world.stationNear = false;
      world.logs = pushLog(world.logs, '你倒下了，已拾材料与装备保留');
      return;
    }
    if (!isExplore(world) && world.enemies.length === 0) {
      if (world.wave + 1 < world.waveTotal) this.spawnWave(world, world.wave + 1);
      else this.finishArea(world);
    }
  }

  // 本区结算：解锁下一站、记章节、存进度
  finishArea(world) {
    world.phase = 'cleared';
    if (world.rift && world.rift.inRift) {
      world.rift.best = Math.max(world.rift.best || 0, world.rift.floor);
      world.logs = pushLog(world.logs, '第 ' + world.rift.floor + ' 层清空，记录已保存');
    } else if (world.area.boss) {
      const ch = world.area.chapter;
      if (world.chaptersDone.indexOf(ch) < 0) world.chaptersDone.push(ch);
      world.chapterCleared = ch;
      const c = chapterOf(ch);
      world.logs = pushLog(world.logs, '章节完成：' + (c ? c.name : ''));
    } else {
      const nextIndex = nextNormalArea(world.areaIndex);
      if (nextIndex >= 0 && world.unlocked.indexOf(nextIndex) < 0) {
        world.unlocked.push(nextIndex);
        world.logs = pushLog(world.logs, '区域清空，解锁小站：' + AREAS[nextIndex].name);
      } else {
        world.logs = pushLog(world.logs, '区域清空，可回营地或在小站重置再刷');
      }
    }
    saveProgress(world);
  }

  // 探索循环：进厅封锁 → 分波清场 → 开门 → 走到出口结算
  stepExplore(world) {
    const map = world.map;
    const ex = world.explore;
    const p = world.player;
    if (!map || !ex) return;
    const room = roomAt(map, p.x, p.y);
    ex.roomNow = room ? room.id : null;

    if (room && room.encounter && !ex.cleared[room.id] && !ex.locked && !ex.wild && world.phase === 'fighting') {
      if (room.lock === false) {
        // 岔路：不封门、不夹相机，敌人该来就来，跑开也算过关
        ex.wild = room.id;
        ex.waves = room.waves || null;
        ex.spawnRect = room.spawn || map.spawn;
        world.enemies = [];
        world.wave = 0;
        world.waveTotal = 0;
        this.spawnWave(world, 0);
        for (const en of world.enemies) pushOutOfWalls(en, en.r * 0.9, world.walls);
        world.logs = pushLog(world.logs, '岔路里有守卫，打不打随你');
        return;
      }
      ex.roomId = room.id;
      ex.waves = room.waves || null;
      ex.wild = null;
      ex.roomName = room.name;
      ex.spawnRect = room.spawn || map.spawn;
      ex.exitReady = false;
      setGateClosed(world, true);
      setCameraLimit(world, room.rect);
      world.enemies = [];
      world.wave = 0;
      world.waveTotal = 0;
      this.spawnWave(world, 0);
      for (const en of world.enemies) pushOutOfWalls(en, en.r * 0.9, world.walls);
      pushOutOfWalls(p, p.r * 1.05, world.walls);
      // 门正好落在玩家身上时会把人卡在门内侧边缘，往右走每一步都判成撞门。
      // 这里直接把玩家推到门内侧安全位置，保证进厅后还能走。
      if (map.gate && p.x < map.gate.x + map.gate.w + p.r + 0.02) {
        p.x = map.gate.x + map.gate.w + p.r + 0.04;
        p.y = Math.max(map.gate.y + p.r * 2, Math.min(map.gate.y + map.gate.h - p.r * 2, p.y));
      }
      world.shake = 0.7;
      world.logs = pushLog(world.logs, '关卡门落下，' + room.name + '被封锁');
      return;
    }

    if (ex.wild) {
      if (world.enemies.length === 0) {
        if (world.wave + 1 < world.waveTotal) {
          this.spawnWave(world, world.wave + 1);
          for (const en of world.enemies) pushOutOfWalls(en, en.r * 0.9, world.walls);
        } else {
          const wildRoom = map.rooms ? map.rooms.find(function (r) { return r.id === ex.wild; }) : null;
          if (wildRoom && wildRoom.rewardDoor) {
            if (!world.doorOpen) world.doorOpen = {};
            world.doorOpen[wildRoom.rewardDoor] = true;
            rebuildWalls(world);
          }
          markRoomCleared(world, ex.wild);
          saveProgress(world);
          world.logs = pushLog(world.logs, '岔路守卫清完了，宝箱可以拿了');
          ex.wild = null;
          ex.waves = null;
          ex.spawnRect = null;
        }
      }
    }

    if (ex.locked) {
      if (world.enemies.length === 0) {
        if (world.wave + 1 < world.waveTotal) {
          this.spawnWave(world, world.wave + 1);
          for (const en of world.enemies) pushOutOfWalls(en, en.r * 0.9, world.walls);
        } else {
          ex.exitReady = true;
          ex.spawnRect = null;
          ex.waves = null;
          setGateClosed(world, false);
          setCameraLimit(world, null);
          markRoomCleared(world, ex.roomId);
          saveProgress(world);
          world.shake = 0.5;
          world.logs = pushLog(world.logs, '本厅已清空，关卡门升起，往右走到通关门');
        }
      }
      return;
    }

    if (ex.exitReady && map.exit && dist(p.x, p.y, map.exit.x, map.exit.y) < map.exit.r) {
      ex.exitReady = false;
      this.finishArea(world);
    }
  }

  // 落石墙：只有带热标签的法术烧得穿
  breakStone(world, x, y, radius, spell) {
    const list = world.map && world.map.breakables;
    if (!list || !list.length) return;
    let hot = false;
    const tags = spell.tags || [];
    for (let i = 0; i < tags.length; i += 1) {
      // tags 里 name 是中文显示名，标签标识在 id 上
      if (tags[i].id === 'heat' && tags[i].tier !== 'trace') { hot = true; break; }
    }
    if (!hot) return;
    for (let i = 0; i < list.length; i += 1) {
      const b = list[i];
      if (world.broken && world.broken[b.id]) continue;
      const nx = Math.max(b.x, Math.min(x, b.x + b.w));
      const ny = Math.max(b.y, Math.min(y, b.y + b.h));
      // 判定放宽：炸点附近算直接命中；玩家贴着落石施法也算（法球常朝敌人飞，不撞墙）
      const nearHit = dist(x, y, nx, ny) <= radius + 0.3;
      const nearCast = dist(world.player.x, world.player.y, nx, ny) <= 1.1;
      if (!nearHit && !nearCast) continue;
      if (!world.rockHp) world.rockHp = {};
      const hpMax = b.maxHp || 26;
      const hpNow = world.rockHp[b.id] === undefined ? hpMax : world.rockHp[b.id];
      const hpNext = hpNow - Math.max(4, spell.damage);
      world.rockHp[b.id] = hpNext;
      if ((world.rockCracks || 0) < 3) {
        world.rockCracks = (world.rockCracks || 0) + 1;
        world.logs = pushLog(world.logs, '落石被震裂，再烧一下就通');
      }
      world.bursts.push({ x: nx, y: ny, radius: 0.07, life: 0.28, maxLife: 0.28, color: '#FFC48A' });
      if (hpNext <= 0) {
        world.broken[b.id] = true;
        world.brokenCount = (world.brokenCount || 0) + 1;
        rebuildWalls(world);
        this.nav = null;
        world.shake = Math.max(world.shake, 0.7);
        world.logs = pushLog(world.logs, '落石被烧穿，后面露出通路');
      }
    }
  }

  explode(world, x, y, spell) {
    const radius = spell.radius;
    world.bursts.push({ x: x, y: y, radius: radius, life: 0.4, maxLife: 0.4, color: '#ffd7a0' });
    for (const e of world.enemies) {
      if (dist(x, y, e.x, e.y) < radius + e.r) this.strike(world, e, spell, 1);
    }
    world.hitCount += 1;
    this.breakStone(world, x, y, radius, spell);
    // 熔地 / 雷雨：落点留下持续伤害地面
    if (spell.ground) {
      world.zones.push({
        x: x,
        y: y,
        r: Math.max(0.07, radius * 1.05),
        life: spell.ground.duration,
        maxLife: spell.ground.duration,
        dps: Math.max(2, spell.damage * spell.ground.damage),
      });
      world.fxZones = (world.fxZones || 0) + 1;
    }
    // 碎裂 / 晶爆：主爆之后再来一次小爆
    if (spell.extraBurst > 0) {
      const r2 = Math.max(0.06, radius * spell.extraBurst);
      world.fxBurst = (world.fxBurst || 0) + 1;
      world.bursts.push({ x: x, y: y, radius: r2, life: 0.32, maxLife: 0.32, color: '#B6F5E0' });
      for (const e of world.enemies) {
        if (dist(x, y, e.x, e.y) < r2 + e.r) this.damageEnemy(world, e, spell.damage * 0.5);
      }
    }
    // 发散型贴身爆发伤自己
    if (spell.form === 'burst' && dist(x, y, world.player.x, world.player.y) < radius + world.player.r) {
      this.damagePlayer(world, spell.damage * 0.6, true);
    }
  }

  // 命中结算：延迟型先挂起，到点再算（蓄电/冰壳）；带连锁的再跳一个目标
  strike(world, enemy, spell, mult) {
    const damage = spell.damage * (mult || 1);
    if (spell.delay > 0) {
      world.pending.push({
        enemyId: enemy.id,
        timer: spell.delay,
        damage: damage,
        spell: spell,
        chain: spell.chain,
      });
      world.fxDelay = (world.fxDelay || 0) + 1;
      world.bursts.push({ x: enemy.x, y: enemy.y, radius: 0.05, life: spell.delay, maxLife: spell.delay, color: '#FFE066' });
      return;
    }
    this.damageEnemy(world, enemy, damage);
    this.enchantBurn(world, enemy);
    for (const st of spell.statuses) this.applyStatus(enemy, st);
    if (spell.chain) this.chainTo(world, enemy, spell);
  }

  // 链闪：跳到附近另一个敌人身上，伤害打折
  chainTo(world, from, spell) {
    let best = null;
    let bestD = 0.26;
    for (const e of world.enemies) {
      if (e.id === from.id) continue;
      const d = dist(from.x, from.y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (!best) return;
    world.fxChain = (world.fxChain || 0) + 1;
    this.damageEnemy(world, best, spell.damage * 0.6);
    this.applyStatus(best, { kind: 'slow', duration: 0.5 });
    world.bursts.push({ x: best.x, y: best.y, radius: 0.05, life: 0.25, maxLife: 0.25, color: '#FFE066' });
  }

  // 地面与持续伤害绕过护甲，否则小额每帧伤害会被减到 1 点
  damageEnemyDot(world, enemy, amount) {
    enemy.hp -= amount;
    if (enemy.flash < 0.3) enemy.flash = 0.3;
  }

  damageEnemy(world, enemy, amount, quiet) {
    const armor = enemy.armor || 0;
    // 铁壁：每段伤害额外固定减免，专治多段小伤害
    const cut = enemy.ironCut || 0;
    const dealt = Math.max(1, amount - armor - cut);
    enemy.hp -= dealt;
    enemy.flash = 1;
    enemy.wobble = 1;
    // 持续伤害不飘字也不顿帧，否则世界会一直是慢动作
    if (!quiet) {
      world.floatersTotal = (world.floatersTotal || 0) + 1;
      if (world.floaters.length > 22) world.floaters.shift();
      world.floaters.push({
        x: enemy.x,
        y: enemy.y - enemy.r,
        text: String(Math.round(dealt)),
        life: 0.7,
        maxLife: 0.7,
        color: dealt >= 40 ? '#FFC48A' : '#E6EEFF',
      });
      world.hitStop = Math.max(world.hitStop || 0, 0.05);
      this.events.emit('sfx', { id: 'hit' });
    }
  }

  shatterShell(world) {
    const p = world.player;
    p.shell = 0;
    for (let i = world.statuses.length - 1; i >= 0; i -= 1) {
      if (world.statuses[i].kind === 'shell') world.statuses.splice(i, 1);
    }
    world.bursts.push({ x: p.x, y: p.y, radius: 0.18, life: 0.45, maxLife: 0.45, color: '#B6F5E0' });
    for (const e of world.enemies) {
      if (dist(p.x, p.y, e.x, e.y) < 0.18 + e.r) {
        this.damageEnemy(world, e, 12);
        this.applyStatus(e, { kind: 'slow', duration: 1 });
      }
    }
    world.logs = pushLog(world.logs, '甲壳破碎，碎片四散');
  }

  damagePlayer(world, amount, ignoreWard) {
    const p = world.player;
    let dmg = amount;
    if (p.frenzy > 0) dmg *= 1.3;
    // 护甲附魔固定减伤；超压伤害传 ignoreWard 跳过本段
    if (!ignoreWard) {
      const cut = this.guardReduce(world);
      if (cut > 0) dmg = Math.max(1, dmg - cut);
    }
    if (!ignoreWard && p.ward > 0) {
      const absorbed = Math.min(p.ward, dmg);
      p.ward -= absorbed;
      dmg -= absorbed;
    }
    if (!ignoreWard && p.shell > 0) {
      const absorbed = Math.min(p.shell, dmg * 0.5);
      p.shell -= absorbed;
      dmg -= absorbed;
      if (p.shell <= 0.01) this.shatterShell(world);
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.hurtFlash = 1;
    world.shake = Math.max(world.shake, 0.7);
    this.events.emit('sfx', { id: 'hurt' });
  }
}
