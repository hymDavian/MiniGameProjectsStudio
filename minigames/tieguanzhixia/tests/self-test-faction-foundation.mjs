/**
 * 多阵营基础（文档 14/15/16）可重复验证脚本（零依赖，Node 直接运行）。
 *
 * 运行：node tests/self-test-faction-foundation.mjs
 * 退出码：0 全部契约断言通过；1 任一契约断言失败或链路抛错。
 * 推荐在 `npm run build` 之后运行（最后一项校验 project-index 是否登记新模块）。
 *
 * 覆盖：
 *   1) registry 契约：真实注册表的 validateRegistry / 解析器 / 铁冠配置完整性 /
 *      heroCombat 技能 kind / 合成阵营（内存注入，不改产品注册表）的跨阵营同名 id 合法性、
 *      缺名/缺技能/缺成本/未知技能 kind/悬空引用/缺 worker 的校验报告。
 *   2) 存档服务：全局层/阵营层读写往返；materials/rank/slotUpgrades/gacha/collection 是否真正落盘；
 *      normalizeMeta 重建 meta 后的真实调用形态；buyRank/smeltMaterials/gacha 落盘；
 *      白名单与范围清洗；saveFactionProgress 丢弃全局字段；listSavedKeys/listKnownProgressKeys 动态化；
 *      未知 faction 不落脏键；旧 campaignSave 迁移（首读即生效、只迁默认阵营、旧键与备份保留）。
 *   3) 云存档：动态键上传、新设备恢复阵营层、payload 键白名单、无桥降级。
 *   4) 合成第二/第三阵营（--multi 子进程，内存注入 FACTION_REGISTRY）：
 *      存档隔离、全局层共享、按阵营白名单清洗、旧档只迁默认阵营、导入备份按当前阵营落盘、
 *      卡池枚举不串族、云存档多阵营动态键与新设备恢复。
 *   5) 静态接入检查：world.faction 上下文、运行时不再直取铁冠英雄/兵种表、F4 已知遗留项（WARN）。
 *
 * 测试只读产品源码 + 写内存 localStorage，不修改任何产品文件、不访问网络。
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'faction-foundation-test';
const CHILD = process.argv.includes('--multi');

// ---- 0. 浏览器最小环境（必须早于业务模块 import）----
const mem = new Map();
globalThis.localStorage = {
  getItem: (key) => (mem.has(key) ? mem.get(key) : null),
  setItem: (key, value) => { mem.set(key, String(value)); },
  removeItem: (key) => { mem.delete(key); },
  clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = { 'src/runtime/project-meta.json': { projectId: PROJECT_ID } };
if (typeof globalThis.CustomEvent !== 'function') {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, options) { this.type = type; this.detail = options && options.detail; }
  };
}
globalThis.dispatchEvent = () => true;

// ---- 1. 测试运行器 ----
const state = { pass: 0, fail: 0, warn: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function format(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  try { return JSON.stringify(value); } catch (_) { return String(value); }
}
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}：期望 ${format(expected)}，实际 ${format(actual)}`);
}
function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
function deepEq(actual, expected, message) {
  const a = stable(actual), b = stable(expected);
  if (a !== b) throw new Error(`${message}：\n    期望 ${b}\n    实际 ${a}`);
}
function sorted(value) { return Array.from(value).sort(); }
function assertHasIssue(report, label, matcher) {
  assert(report && report.ok === false, `${label}：validateRegistry() 应报告 ok=false，实际 ${format(report && report.ok)}`);
  assert(Array.isArray(report.issues) && report.issues.length > 0, `${label}：issues 不应为空`);
  assert(report.issues.some(matcher), `${label}：issues 中没有匹配项；实际：${format(report.issues)}`);
}
async function test(name, fn) {
  try {
    await fn();
    state.pass += 1;
    console.log('  ✓ ' + name);
  } catch (error) {
    state.fail += 1;
    const message = error && error.message ? error.message : String(error);
    state.failed.push({ name, message });
    console.log('  ✗ ' + name + ' — ' + message.replace(/\n/g, '\n      '));
    if (process.env.FACTION_FOUNDATION_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
  }
}
async function warn(name, fn) {
  try {
    await fn();
    state.pass += 1;
    console.log('  ✓ ' + name);
  } catch (error) {
    state.warn += 1;
    console.log('  ! WARN ' + name + ' — ' + (error && error.message ? error.message : String(error)));
  }
}
function printSummary() {
  console.log('\n================ 结果 ================');
  console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项${state.warn ? `，警告 ${state.warn} 项` : ''}`);
  if (state.failed.length) {
    console.log('失败项：');
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
  }
}

// ---- 2. 存储/文件辅助 ----
const rawKey = (key) => `pm:${PROJECT_ID}:${key}`;
function rawText(key) { return localStorage.getItem(rawKey(key)); }
function rawGet(key) {
  const text = rawText(key);
  if (text === null || text === undefined) return null;
  try { return JSON.parse(text); } catch (_) { return null; }
}
function rawSet(key, value) { localStorage.setItem(rawKey(key), JSON.stringify(value)); }
const readSource = (relativePath) => readFileSync(join(ROOT, relativePath), 'utf8');
const clone = (value) => JSON.parse(JSON.stringify(value));

// ---- 3. 合成阵营（与产品注册表无关；--multi 时由 loader 注入内存注册表）----
const WILD_SPEC = {
  id: 'wild-clan', order: 2, chapterCount: 12,
  heroIds: ['wolf-rider', 'wolf-shaman'], unitIds: ['wolf', 'wolf-archer'],
  techNodeId: 'wild-tech-1', talentId: 'wild-talent-1', relicId: 'wild-relic-1',
};
const BONE_SPEC = {
  id: 'bone-legion', order: 3, chapterCount: 3,
  heroIds: ['bone-lord'], unitIds: ['skeleton'],
  techNodeId: 'bone-tech-1', talentId: 'bone-talent-1', relicId: 'bone-relic-1',
};
function makeSyntheticFaction(spec) {
  const {
    id, order = 2, chapterCount = 2,
    heroIds = [id + '-hero'], unitIds = [id + '-warrior'],
    techNodeId = id + '-tech-1', talentId = id + '-talent-1', relicId = id + '-relic-1',
  } = spec;
  const heroes = {};
  heroIds.forEach((heroId, index) => {
    heroes[heroId] = {
      id: heroId, factionId: id, name: '测试英雄' + (index + 1), title: '测试', brief: '合成测试英雄',
      hpMul: 1, speedMul: 1, attackMul: 1, rangeMul: 1,
      skillName: '盾击', skill: { kind: 'shield', rangeMul: 1 }, skillMul: 1,
      skill2Name: '坚壁阵', skill2: { kind: 'guarding-stance', name: '坚壁阵', cooldown: 16, seconds: 3.5, reduce: 0.45, allyReduce: 0.2, radius: 190 }, skill2Mul: 1,
      skill3Name: '震地', skill3: { kind: 'iron-quake', name: '震地', cooldown: 24, radius: 200, damageMul: 1.35, stun: 1.6, knockback: 48 }, skill3Mul: 1,
      unlockLevel: index + 1,
    };
  });
  const units = {
    worker: { id: 'worker', factionId: id, name: '工人', role: 'worker', attackType: 'normal', armorType: 'light', hp: 60, attack: 0, speed: 104, range: 0, interval: 1, radius: 9, cost: { gold: 30, wood: 0 }, train: 4 },
  };
  unitIds.forEach((unitId, index) => {
    units[unitId] = {
      id: unitId, factionId: id, name: '测试兵种' + (index + 1), role: index % 2 ? 'ranged' : 'frontline',
      attackType: index % 2 ? 'pierce' : 'normal', armorType: 'light',
      hp: 120, attack: 16, speed: 96, range: index % 2 ? 140 : 40, interval: 1.2, radius: 11,
      cost: { gold: 40, wood: 10, food: 8 }, train: 6, unlock: techNodeId,
    };
  });
  return {
    factionId: id, name: '测试阵营·' + id, title: '测试·' + id, brief: '合成测试阵营（不写入产品注册表）',
    order, playable: true, locked: false, unlock: { type: 'default' },
    palette: { primary: '#345678', banner: '#abcdef' }, signature: { id: id + '-signature', name: '测试机制' },
    heroes, units,
    mixLevels: [{ level: 0, label: '停', weight: 0 }, { level: 1, label: '低', weight: 1 }],
    mixKinds: unitIds.map(unitId => ({ id: unitId, name: '测试兵种' })),
    talents: [{ id: id + '-talents', name: '测试天赋', nodes: [{ id: talentId, name: '血怒', cost: 1, effect: { key: 'heroAttackMul', value: 0.05 }, brief: '测试天赋' }] }],
    relics: [{ id: relicId, name: '测试圣物', brief: '测试圣物', effect: { key: 'heroHealthMul', value: 0.05 }, unlockLevel: 1 }],
    campaign: {
      chapters: Array.from({ length: chapterCount }, (_, index) => ({
        id: index + 1, name: '第 ' + (index + 1) + ' 关', variant: '测试', brief: '测试关卡',
        objective: { type: 'destroy', target: 'outpost' }, start: { gold: 100, wood: 50, workers: 2 },
        waves: { at: [20], sizes: [2] },
      })),
    },
    tech: { lines: [{ id: id + '-arms', name: '军备', nodes: [{ id: techNodeId, name: '图腾柱', cost: { gold: 20, wood: 30, stone: 10 }, seconds: 10, brief: '解锁本族兵种' }] }], keepUpgrades: [] },
    buildings: { settlement: {}, kinds: [], ringRadii: { inner: 215, mid: 325, outer: 430 } },
    defaults: { start: { gold: 100, wood: 50, workers: 2 }, plan: 'balanced' },
    developPlans: [],
  };
}

// ---- 4. 导入业务模块（动态 import，确保 mock 已就位）----
const reg = await import('../src/config/factions/registry.js');
const ironModule = await import('../src/config/factions/ironCrown/index.js');
const exp = await import('../src/config/campaignExpansion.js');
const save = await import('../src/core/save.js');
const svc = await import('../src/systems/progressService.js');
const prog = await import('../src/systems/progress.js');
const gacha = await import('../src/systems/gacha.js');
const roster = await import('../src/systems/campaignRoster.js');
const { CampaignSystem } = await import('../src/systems/campaignSystem.js');
const { RandomBattleSystem } = await import('../src/systems/randomBattleSystem.js');
const { heroEffectiveConfig } = await import('../src/systems/campaign.js');
const { createDrillWorld } = await import('../src/systems/drillSystem.js');
const cloud = await import('../src/services/cloudSave.js');
const { injectRegistrySource } = await import('./faction-foundation-test-loader.mjs');

const REGISTRY_PATH = join(ROOT, 'src/config/factions/registry.js');
const IRON_CROWN_INDEX = join(ROOT, 'src/config/factions/ironCrown/index.js');
const SHARED_COMBAT = join(ROOT, 'src/config/shared/combat.js');

/** 在 data: URL 中加载 registry.js 的副本：保留真实 ironCrown 与共享战斗表，追加合成阵营。不改磁盘文件。 */
async function registryVariant(synthetics) {
  let source = readFileSync(REGISTRY_PATH, 'utf8');
  const importRe = /import\s+ironCrown\s+from\s+['"][^'"]+['"];?/;
  assert(importRe.test(source), 'registry.js 应保留 `import ironCrown from ...`，测试注入器需同步');
  source = source.replace(importRe, `import ironCrown from '${pathToFileURL(IRON_CROWN_INDEX).href}';`);
  source = source.replace(
    /import\s+(\w+)\s+from\s+['"]\.\/([^'"]+)['"];?/g,
    (_, name, rel) => `import ${name} from '${pathToFileURL(join(ROOT, 'src/config/factions', rel)).href}';`,
  );
  source = source.replace(
    /(from\s+['"])[^'"]*shared\/combat\.js(['"])/,
    `$1${pathToFileURL(SHARED_COMBAT).href}$2`
  );
  source = injectRegistrySource(source, synthetics);
  const relativeImports = [...source.matchAll(/^\s*import\s[^;]*?from\s+['"](\.[^'"]+)['"]/gm)].map(match => match[1]);
  assert(relativeImports.length === 0, 'registry.js 新增了 data:URL 无法解析的相对 import，请同步测试注入器：' + relativeImports.join(', '));
  const url = 'data:text/javascript;base64,' + Buffer.from(source, 'utf8').toString('base64');
  return import(url);
}

// 真实铁冠配置的常用数据
const ironFaction = reg.getFaction('iron-crown');
const ironCfg = ironFaction && ironFaction.config;
const ironHeroIds = ironFaction ? reg.heroIdsOf('iron-crown') : [];
const ironUnitIds = ironFaction ? reg.unitIdsOf('iron-crown', { includeWorker: true }) : [];
const ironTrainableIds = ironFaction ? reg.unitIdsOf('iron-crown') : [];
const defaultHeroId = ironCfg ? (Object.keys(ironCfg.heroes || {}).find(id => !ironCfg.heroes[id].gacha) || ironHeroIds[0] || '') : '';
const chapterIds = ironCfg && ironCfg.campaign && Array.isArray(ironCfg.campaign.chapters) ? ironCfg.campaign.chapters.map(level => level.id) : [];
const chapterCount = chapterIds.length;
const talentIds = [];
(ironCfg && Array.isArray(ironCfg.talents) ? ironCfg.talents : []).forEach(line => (line.nodes || []).forEach(node => { if (node && node.id) talentIds.push(node.id); }));
const relicIds = (ironCfg && Array.isArray(ironCfg.relics) ? ironCfg.relics : []).map(relic => relic && relic.id).filter(Boolean);
const techNodeIds = [];
(ironCfg && ironCfg.tech && Array.isArray(ironCfg.tech.lines) ? ironCfg.tech.lines : []).forEach(line => (line.nodes || []).forEach(node => { if (node && node.id) techNodeIds.push(node.id); }));
const TALENT_A = talentIds[0] || 'talent-missing';
const RELIC_A = relicIds[0] || 'relic-missing';
const RELIC_B = relicIds[1] || relicIds[0] || 'relic-missing';
const RELIC_C = relicIds[2] || relicIds[0] || 'relic-missing';

function makeGlobal(overrides = {}) {
  return Object.assign({
    version: 3, selectedFaction: 'iron-crown', materials: 0, rank: 0,
    slotUpgrades: { weapon: 0, armor: 0, trinket: 0 },
    gacha: { pity: 0, total: 0, history: [], ops: [] },
    collection: { version: 1, title: '', owned: [], totals: {}, levels: {}, history: [] },
    tutorialDone: false,
  }, overrides);
}
function resetStorage() {
  mem.clear();
  svc.reloadProgress();
}

const implementedKinds = (() => {
  const source = readSource('src/systems/heroCombat.js');
  const bodyOf = (name) => {
    const start = source.indexOf('function ' + name + '(');
    assert(start !== -1, `heroCombat.js 未找到 function ${name}()，技能实现检查需同步`);
    const next = source.indexOf('\nfunction ', start + 10);
    return source.slice(start, next === -1 ? source.length : next);
  };
  const kindsOf = (name) => new Set([...bodyOf(name).matchAll(/skill\.kind === '([^']+)'/g)].map(match => match[1]));
  const primary = kindsOf('castPrimarySkill');
  primary.add('shield'); // castPrimarySkill 的 else 分支固定走 castShield
  return { primary, skill2: kindsOf('castSkill2'), skill3: kindsOf('castSkill3') };
})();

// =========================================================================
// A. 父进程：单阵营（真实注册表）契约
// =========================================================================
async function runParentTests() {
  // ---------- A1. 真实注册表 / 铁冠配置 ----------
  section('A1. 真实注册表与铁冠配置（文档 16 §一）');
  await test('validateRegistry() 可直接运行且对现有唯一阵营返回 ok', () => {
    const report = reg.validateRegistry();
    eq(report.ok, true, 'validateRegistry().ok');
    deepEq(report.issues, [], 'validateRegistry().issues');
    eq(report.factionCount, 5, 'factionCount（产品注册表含五族）');
  });
  await test('注册表解析器：getFaction / resolveHero / resolveUnit / 枚举函数', () => {
    for (const name of ['getFaction', 'resolveHero', 'resolveUnit', 'heroIdsOf', 'unitIdsOf', 'unitsOf', 'heroesOf', 'listFactions', 'factionExists', 'DEFAULT_FACTION_ID', 'validateRegistry']) {
      assert(name in reg && reg[name] !== undefined, 'registry 缺少导出 ' + name);
    }
    eq(reg.DEFAULT_FACTION_ID, 'iron-crown', 'DEFAULT_FACTION_ID');
    eq(reg.getFaction('iron-crown').id, 'iron-crown', 'getFaction(iron-crown).id');
    deepEq(reg.heroIdsOf('iron-crown'), Object.keys(ironCfg.heroes), 'heroIdsOf 与 heroes 配置一致');
    deepEq(reg.unitIdsOf('iron-crown', { includeWorker: true }), Object.keys(ironCfg.units), 'unitIdsOf(includes worker) 与 units 配置一致');
    assert(!reg.unitIdsOf('iron-crown').includes('worker'), 'unitIdsOf 默认不含 worker');
    deepEq(reg.unitsOf('iron-crown'), ironCfg.units, 'unitsOf 返回阵营兵种字典');
    eq(reg.resolveHero('iron-crown', 'no-such-hero').id, defaultHeroId, 'resolveHero 未知英雄回退本阵营首名免费英雄（不再写死 guard）');
    eq(reg.resolveUnit('iron-crown', 'no-such-unit'), null, 'resolveUnit 未知兵种返回 null');
    eq(reg.getFaction('no-such-faction').id, 'iron-crown', 'getFaction 未知阵营回退默认阵营（文档 14 §2.3 回退口径，也是静默掩盖拼写错误的风险点）');
    assert(reg.factionExists('iron-crown') && !reg.factionExists('no-such-faction'), 'factionExists 行为');
    deepEq(reg.listFactions().map(item => item.id), ['iron-crown', 'wild-clan', 'bone-legion', 'wildwood', 'magma-empire'], 'listFactions 排序');
  });
  await test('铁冠阵营定义顶层字段符合文档 16 §一.1', () => {
    const required = ['factionId', 'name', 'title', 'brief', 'order', 'playable', 'locked', 'unlock', 'palette', 'signature', 'heroes', 'units', 'talents', 'relics', 'campaign', 'tech', 'buildings', 'defaults', 'developPlans'];
    const missing = required.filter(key => !(key in ironCfg));
    deepEq(missing, [], 'ironCrown/index.js 顶层缺字段');
    eq(ironCfg.factionId, 'iron-crown', 'factionId');
    assert(typeof ironCfg.name === 'string' && ironCfg.name.length > 0, 'name 非空');
    assert(typeof ironCfg.order === 'number' && Number.isFinite(ironCfg.order), 'order 数值');
    eq(typeof ironCfg.playable, 'boolean', 'playable');
    assert(ironCfg.unlock && typeof ironCfg.unlock.type === 'string', 'unlock.type');
    assert(ironCfg.palette && ironCfg.palette.primary && ironCfg.palette.banner, 'palette.primary/banner');
    assert(ironCfg.signature && ironCfg.signature.id && ironCfg.signature.name, 'signature.id/name（招牌机制声明位）');
  });
  await test('铁冠英雄：factionId / 三技能槽 / unlockLevel / 卡池标记', () => {
    const gachaHeroes = [];
    for (const [heroId, hero] of Object.entries(ironCfg.heroes)) {
      eq(hero.id, heroId, `英雄 ${heroId} 的 id 与 key 一致`);
      eq(hero.factionId, 'iron-crown', `英雄 ${heroId} 的 factionId`);
      assert(typeof hero.name === 'string' && hero.name.length > 0, `英雄 ${heroId} 缺 name`);
      assert(typeof hero.unlockLevel === 'number' && Number.isFinite(hero.unlockLevel), `英雄 ${heroId} 缺 unlockLevel`);
      for (const slot of ['skill', 'skill2', 'skill3']) {
        assert(hero[slot] && typeof hero[slot].kind === 'string' && hero[slot].kind.length > 0, `英雄 ${heroId} 缺 ${slot} 或 skill.kind`);
      }
      if (hero.gacha === true) gachaHeroes.push(heroId);
    }
    assert(gachaHeroes.length >= 1, '至少一名卡池英雄标注 gacha: true（文档 16 §一.2）');
    const freeHeroes = Object.keys(ironCfg.heroes).filter(id => !ironCfg.heroes[id].gacha);
    assert(freeHeroes.length >= 1, '至少一名非卡池英雄');
    assert(freeHeroes.includes(defaultHeroId), '默认英雄来自免费英雄');
  });
  await test('铁冠兵种：factionId / role / attackType / armorType / 能力标记 / unlock 引用', () => {
    const requiredFlags = { flyer: 'flying', wader: 'swim', medic: 'heal', crossbow: 'pierce' };
    for (const [unitId, unit] of Object.entries(ironCfg.units)) {
      eq(unit.id, unitId, `兵种 ${unitId} 的 id 与 key 一致`);
      eq(unit.factionId, 'iron-crown', `兵种 ${unitId} 的 factionId`);
      assert(typeof unit.name === 'string' && unit.name.length > 0, `兵种 ${unitId} 缺 name`);
      assert(unit.cost && typeof unit.cost === 'object', `兵种 ${unitId} 缺 cost`);
      assert(typeof unit.train === 'number' && Number.isFinite(unit.train), `兵种 ${unitId} 缺 train`);
      assert(typeof unit.role === 'string' && unit.role.length > 0, `兵种 ${unitId} 缺 role`);
      if (unitId !== 'worker') {
        assert(typeof unit.attackType === 'string' && unit.attackType.length > 0, `战斗兵种 ${unitId} 缺 attackType`);
        assert(typeof unit.armorType === 'string' && unit.armorType.length > 0, `战斗兵种 ${unitId} 缺 armorType`);
      }
      assert(unit.unlock === undefined || techNodeIds.includes(unit.unlock), `兵种 ${unitId} 的 unlock=${unit.unlock} 在 tech 节点中不存在`);
    }
    assert(ironCfg.units.worker && (!ironCfg.units.worker.unlock), 'worker 存在且无科技前置');
    for (const [unitId, flag] of Object.entries(requiredFlags)) {
      assert(ironCfg.units[unitId] && ironCfg.units[unitId][flag] !== undefined, `兵种 ${unitId} 应保留能力标记 ${flag}`);
    }
    eq(ironCfg.units.flyer.flying, true, 'flyer.flying');
    eq(ironCfg.units.wader.swim, true, 'wader.swim');
    assert(ironCfg.units.medic.heal && typeof ironCfg.units.medic.heal === 'object', 'medic.heal');
    assert(Number(ironCfg.units.crossbow.pierce) > 0, 'crossbow.pierce');
    eq(ironCfg.units.crossbow.antiAir, false, 'crossbow.antiAir 显式关闭');
  });
  await test('铁冠 MIX_KINDS 与可训练兵种清单一致（文档 16 §一.3）', () => {
    deepEq(sorted((ironCfg.mixKinds || []).map(item => item.id)), sorted(ironTrainableIds), 'mixKinds 与 unitIdsOf（不含 worker）');
    deepEq(reg.unitsOf('iron-crown'), ironCfg.units, 'unitsOf 与 units');
  });
  await test('铁冠技能 kind 都能被 heroCombat 实现（主动技/二技能/三技能按槽位）', () => {
    assert(implementedKinds.primary.size >= 3 && implementedKinds.skill2.size >= 4 && implementedKinds.skill3.size >= 4,
      `heroCombat 实现的技能 kind 数量异常：primary=${sorted(implementedKinds.primary)} skill2=${sorted(implementedKinds.skill2)} skill3=${sorted(implementedKinds.skill3)}`);
    for (const [heroId, hero] of Object.entries(ironCfg.heroes)) {
      assert(implementedKinds.primary.has(hero.skill.kind), `英雄 ${heroId} 主动技 kind=${hero.skill.kind} 无 heroCombat 实现（会静默落到盾击）`);
      assert(implementedKinds.skill2.has(hero.skill2.kind), `英雄 ${heroId} skill2 kind=${hero.skill2.kind} 无 heroCombat 实现（施放会静默无效）`);
      assert(implementedKinds.skill3.has(hero.skill3.kind), `英雄 ${heroId} skill3 kind=${hero.skill3.kind} 无 heroCombat 实现（施放会静默无效）`);
    }
  });
  await test('铁冠关卡/科技/天赋/圣物引用都能在阵营配置内解析', () => {
    const heroSet = new Set(ironHeroIds);
    const relicSet = new Set(relicIds);
    for (const level of ironCfg.campaign.chapters) {
      if (level.heroUnlock !== undefined) assert(heroSet.has(level.heroUnlock), `关卡 ${level.id} 的 heroUnlock=${level.heroUnlock} 不在本族英雄中`);
    }
    for (const line of ironCfg.tech.lines) {
      for (const node of (line.nodes || [])) assert(node.id, '科技节点缺 id');
    }
    for (const relic of ironCfg.relics) assert(relicSet.has(relic.id), '圣物 id 枚举异常');
    assert(ironCfg.campaign.chapters.length === chapterCount && chapterCount > 0, '战役章节非空');
  });

  // ---------- A2. 合成阵营契约（内存注入） ----------
  section('A2. 合成阵营契约（数据：URL 内存注入，不改产品注册表）');
  await test('跨阵营同名英雄/兵种/科技/关卡 id 合法（文档 14 §1.2）', async () => {
    const sameA = makeSyntheticFaction({ id: 'same-a', order: 2, chapterCount: 2, heroIds: ['shared-hero'], unitIds: ['shared-unit'], techNodeId: 'shared-tech-1', talentId: 'shared-talent-1', relicId: 'shared-relic-1' });
    const sameB = makeSyntheticFaction({ id: 'same-b', order: 3, chapterCount: 2, heroIds: ['shared-hero'], unitIds: ['shared-unit'], techNodeId: 'shared-tech-1', talentId: 'shared-talent-1', relicId: 'shared-relic-1' });
    const variant = await registryVariant([sameA, sameB]);
    const report = variant.validateRegistry();
    assert(report.ok === true, '两个合成阵营共享同名 hero/unit/tech/level id 应合法，但 validateRegistry 报告：' + format(report.issues));
    eq(report.factionCount, 7, 'factionCount 应为 7（五族 + 2 个合成注入）');
    eq(variant.heroIdsOf('same-a')[0], 'shared-hero', '合成阵营英雄可解析');
    eq(variant.resolveUnit('same-b', 'shared-unit').factionId, 'same-b', '同名兵种按 factionId 解析到各自阵营');
    eq(variant.resolveHero('same-b', 'shared-hero').name, '测试英雄1', '同名英雄按 factionId 解析');
  });
  await test('validateRegistry 报告缺名 / 缺技能槽 / 缺成本', async () => {
    const broken = makeSyntheticFaction({ id: 'broken-clan', order: 2, chapterCount: 2, heroIds: ['broken-hero', 'skillless-hero'], unitIds: ['broken-unit', 'nameless-unit'], techNodeId: 'broken-tech-1', talentId: 'broken-talent-1', relicId: 'broken-relic-1' });
    delete broken.heroes['broken-hero'].name;
    delete broken.heroes['skillless-hero'].skill;
    delete broken.heroes['skillless-hero'].skill2;
    delete broken.heroes['skillless-hero'].skill3;
    delete broken.units['broken-unit'].cost;
    delete broken.units['nameless-unit'].name;
    const variant = await registryVariant([broken]);
    const report = variant.validateRegistry();
    assertHasIssue(report, '缺名', issue => /broken-hero/.test(issue) && /(name|名称|缺名)/i.test(issue));
    assertHasIssue(report, '缺技能槽', issue => /skillless-hero/.test(issue) && /(技能|skill)/i.test(issue));
    assertHasIssue(report, '缺兵种成本', issue => /broken-unit/.test(issue) && /(cost|成本)/i.test(issue));
    assertHasIssue(report, '缺兵种名称', issue => /nameless-unit/.test(issue) && /(name|名称|缺名)/i.test(issue));
  });
  await test('validateRegistry 报告技能 kind 未实现（文档 14 §2.3）', async () => {
    const bad = makeSyntheticFaction(WILD_SPEC);
    bad.heroes['wolf-rider'].skill3.kind = 'totally-unknown-skill';
    const variant = await registryVariant([bad]);
    const report = variant.validateRegistry();
    assertHasIssue(report, '未知技能 kind', issue => /wolf-rider/.test(issue) && (issue.includes('totally-unknown-skill') || /(技能|skill|kind)/i.test(issue)));
  });
  await test('validateRegistry 报告悬空引用：兵种 unlock / 关卡 heroUnlock（文档 14 §2.3）', async () => {
    const bad = makeSyntheticFaction(WILD_SPEC);
    bad.units.wolf.unlock = 'no-such-tech-node';
    bad.campaign.chapters[1].heroUnlock = 'no-such-hero';
    const variant = await registryVariant([bad]);
    const report = variant.validateRegistry();
    assertHasIssue(report, '兵种 unlock 引用缺失科技', issue => issue.includes('no-such-tech-node') || (/wolf/.test(issue) && /(unlock|科技|tech|前置)/i.test(issue)));
    assertHasIssue(report, '关卡 heroUnlock 引用缺失英雄', issue => issue.includes('no-such-hero') || (/heroUnlock/.test(issue) && /(英雄|hero)/i.test(issue)));
  });
  await test('validateRegistry 报告缺少工人（新阵营最低可运行配置，runtime 校验契约）', async () => {
    const bad = makeSyntheticFaction(WILD_SPEC);
    delete bad.units.worker;
    const variant = await registryVariant([bad]);
    const report = variant.validateRegistry();
    assertHasIssue(report, '缺少 worker', issue => /worker|工人/i.test(issue));
  });

  // ---------- A3. 全局层 / 阵营层直接读写 ----------
  section('A3. 全局层 / 阵营层读写往返');
  await test('全局层 saveGlobalMeta → reload → loadGlobalMeta 往返', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({
      materials: 123, rank: 4, slotUpgrades: { weapon: 2, armor: 1, trinket: 3 },
      gacha: { pity: 9, total: 7, history: [{ t: 1, name: '测试', kind: 'hero', amount: 1 }], ops: ['op-1'] },
      collection: { version: 1, title: 'gilded-crown', owned: ['gilded-crown'], totals: { wins: 3, kills: 50 }, levels: { 1: { wins: 1, defeats: 0, bestSeconds: 60, bestKeep: 80, sideDone: true } }, history: [] },
      tutorialDone: true,
    }));
    svc.reloadProgress();
    const global = svc.loadGlobalMeta();
    eq(global.materials, 123, 'materials');
    eq(global.rank, 4, 'rank');
    eq(global.slotUpgrades.weapon, 2, 'slotUpgrades.weapon');
    eq(global.gacha.pity, 9, 'gacha.pity');
    eq(global.gacha.total, 7, 'gacha.total');
    eq(global.gacha.ops[0], 'op-1', 'gacha.ops');
    eq(global.collection.title, 'gilded-crown', 'collection.title');
    eq(global.collection.totals.wins, 3, 'collection.totals.wins');
    eq(global.collection.levels[1].sideDone, true, 'collection.levels[1]');
    eq(global.tutorialDone, true, 'tutorialDone');
    const raw = rawGet('metaGlobal');
    eq(raw.materials, 123, '落盘 metaGlobal.materials');
    eq(raw.slotUpgrades.trinket, 3, '落盘 metaGlobal.slotUpgrades.trinket');
  });
  await test('阵营层 saveFactionProgress → reload → getFactionProgress 往返', () => {
    resetStorage();
    svc.saveFactionProgress('iron-crown', {
      version: 3, factionId: 'iron-crown', hero: 'ranger', standby: 'mage', officerRole: 'mobile',
      medals: 42, cleared: [1, 2, 3], unlocked: 4, talents: [TALENT_A], relics: [RELIC_A],
      threat: 2, runs: 5, bestTime: 77.5, lastLevel: 4,
      meta: {
        heroMastery: { guard: 3, ranger: 5 }, unitMastery: { shield: 12, archer: 8 },
        studies: { guard: { power: 1, vitality: 2, command: 0 } }, recruited: ['ranger'],
        blueprints: [{ id: 'iron-sword', definition: 'iron-sword', grade: 0 }], highestThreat: 1,
      },
    });
    svc.reloadProgress();
    const p = svc.getFactionProgress('iron-crown');
    eq(p.hero, 'ranger', 'hero');
    eq(p.standby, 'mage', 'standby');
    eq(p.officerRole, 'mobile', 'officerRole');
    eq(p.medals, 42, 'medals');
    deepEq(p.cleared, [1, 2, 3], 'cleared');
    eq(p.unlocked, 4, 'unlocked');
    deepEq(p.talents, [TALENT_A], 'talents');
    deepEq(p.relics, [RELIC_A], 'relics');
    eq(p.threat, 2, 'threat');
    eq(p.runs, 5, 'runs');
    eq(p.bestTime, 77.5, 'bestTime');
    eq(p.lastLevel, 4, 'lastLevel');
    eq(p.meta.heroMastery.ranger, 5, 'heroMastery.ranger');
    eq(p.meta.unitMastery.shield, 12, 'unitMastery.shield');
    eq(p.meta.studies.guard.vitality, 2, 'studies.guard.vitality');
    deepEq(p.meta.recruited, ['ranger'], 'recruited');
    deepEq(p.meta.inventory, [{ id: 'legacy-bp:iron-sword', definition: 'iron-sword', grade: 0 }], '旧 blueprints 迁移为持久背包 item（文档 17 §2/§7）');
    assert(!('blueprints' in p.meta), 'meta 不再含 blueprints 字段');
    eq(p.factionId, 'iron-crown', 'factionId');
  });
  await test('阵营层持久 inventory/equipment/nextItemId 往返', () => {
    resetStorage();
    svc.saveFactionProgress('iron-crown', {
      version: 3, factionId: 'iron-crown', hero: 'guard', cleared: [1], unlocked: 2,
      meta: {
        inventory: [{ id: 'item:7', definition: 'iron-sword', grade: 0 }, { id: 'item:8', definition: 'iron-mail', grade: 0 }],
        equipment: {
          guard: { weapon: { id: 'item:3', definition: 'ash-bow', grade: 0 }, armor: null, trinket: { id: 'item:4', definition: 'copper-ring', grade: 0 } },
          ranger: { weapon: null, armor: { id: 'item:5', definition: 'night-cloak', grade: 0 }, trinket: null },
        },
        nextItemId: 9,
      },
    });
    svc.reloadProgress();
    const p = svc.getFactionProgress('iron-crown');
    deepEq(p.meta.inventory, [
      { id: 'item:7', definition: 'iron-sword', grade: 0 },
      { id: 'item:8', definition: 'iron-mail', grade: 0 },
    ], '持久背包往返');
    eq(p.meta.equipment.guard.weapon.definition, 'ash-bow', 'guard.weapon 往返');
    eq(p.meta.equipment.guard.armor, null, 'guard.armor 空槽往返');
    eq(p.meta.equipment.guard.trinket.definition, 'copper-ring', 'guard.trinket 往返');
    eq(p.meta.equipment.ranger.armor.definition, 'night-cloak', 'ranger.armor 往返');
    eq(p.meta.nextItemId, 9, 'nextItemId 往返');
    assert(!('blueprints' in p.meta), '新字段往返后仍无 blueprints');
  });

  // ---------- A4. saveProgress 全局字段持久化（本轮 P0 回归） ----------
  section('A4. saveProgress 是否把全局字段真正写入 metaGlobal');
  await test('合并视图修改 materials/rank/slotUpgrades/gacha/collection 后 saveProgress 真正落盘', () => {
    resetStorage();
    let p = svc.getFactionProgress('iron-crown');
    p.meta.materials = 321;
    p.meta.rank = 5;
    p.meta.slotUpgrades.weapon = 2;
    p.meta.slotUpgrades.armor = 1;
    p.meta.gacha.pity = 7;
    p.meta.gacha.total = 3;
    p.meta.gacha.ops = ['op-x'];
    p.meta.collection.totals.wins = 2;
    p.meta.collection.history = [{ runId: 'run-1', levelId: 1, outcome: 'victory', hero: defaultHeroId, seconds: 30, keepRate: 90, kills: 4, trained: 2, lost: 0, deaths: 0, medals: 1, threat: 0, sideDone: false }];
    p.medals = 9;
    p.cleared = [1];
    prog.saveProgress(p);
    prog.reloadSharedProgress();
    const p2 = prog.getSharedProgress();
    eq(p2.meta.materials, 321, 'reload 后 materials');
    eq(p2.meta.rank, 5, 'reload 后 rank');
    eq(p2.meta.slotUpgrades.weapon, 2, 'reload 后 slotUpgrades.weapon');
    eq(p2.meta.slotUpgrades.armor, 1, 'reload 后 slotUpgrades.armor');
    eq(p2.meta.gacha.pity, 7, 'reload 后 gacha.pity');
    eq(p2.meta.gacha.total, 3, 'reload 后 gacha.total');
    eq(p2.meta.gacha.ops[0], 'op-x', 'reload 后 gacha.ops');
    eq(p2.meta.collection.totals.wins, 2, 'reload 后 collection.totals.wins');
    eq(p2.meta.collection.history.length, 1, 'reload 后 collection.history.length');
    eq(p2.medals, 9, 'reload 后阵营层 medals');
    deepEq(p2.cleared, [1], 'reload 后阵营层 cleared');
    const gRaw = rawGet('metaGlobal');
    eq(gRaw.materials, 321, 'metaGlobal.materials');
    eq(gRaw.rank, 5, 'metaGlobal.rank');
    eq(gRaw.slotUpgrades.armor, 1, 'metaGlobal.slotUpgrades.armor');
    eq(gRaw.gacha.pity, 7, 'metaGlobal.gacha.pity');
    eq(gRaw.collection.totals.wins, 2, 'metaGlobal.collection.totals.wins');
    const fRaw = rawGet('faction:iron-crown');
    for (const key of ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection']) {
      assert(!(key in (fRaw.meta || {})), `阵营层 fRaw.meta 不应保留全局字段副本 ${key}`);
      assert(!(key in fRaw), `阵营层 fRaw 顶层不应出现全局字段 ${key}`);
    }
  });
  await test('调用方按实际习惯 normalizeMeta(meta) 重建 meta 后再 saveProgress 仍落盘', () => {
    // gacha.js / campaignRoster.js 均会执行 progress.meta = normalizeMeta(progress.meta)，把 meta 换成新对象
    resetStorage();
    let p = svc.getFactionProgress('iron-crown');
    p.meta = exp.normalizeMeta(p.meta);
    p.meta.materials = 77;
    p.meta.rank = 6;
    p.meta.slotUpgrades.trinket = 3;
    p.meta.gacha.pity = 11;
    p.meta.collection.totals.wins = 4;
    prog.saveProgress(p);
    prog.reloadSharedProgress();
    const p2 = prog.getSharedProgress();
    eq(p2.meta.materials, 77, 'materials');
    eq(p2.meta.rank, 6, 'rank');
    eq(p2.meta.slotUpgrades.trinket, 3, 'slotUpgrades.trinket');
    eq(p2.meta.gacha.pity, 11, 'gacha.pity');
    eq(p2.meta.collection.totals.wins, 4, 'collection.totals.wins');
  });
  await test('真实进度函数 buyRank / smeltMaterials 的修改落盘', () => {
    resetStorage();
    let p = prog.getSharedProgress();
    p.medals = 100;
    p.meta.materials = 30;
    const bought = prog.buyRank(p);
    assert(bought.ok === true, 'buyRank 应成功');
    const smelted = prog.smeltMaterials(p, 'all');
    assert(smelted.ok === true, 'smeltMaterials 应成功');
    prog.reloadSharedProgress();
    p = prog.getSharedProgress();
    eq(p.meta.rank, 1, '军功阶落盘');
    eq(p.meta.materials, 0, '材料落盘');
    eq(p.medals, 100 - 10 + 6, '战勋 = 初始 100 - 升阶 10 + 熔炼 6');
    const gRaw = rawGet('metaGlobal');
    eq(gRaw.rank, 1, 'metaGlobal.rank');
    eq(gRaw.materials, 0, 'metaGlobal.materials');
  });
  await test('gacha rollOne/applyResult + saveProgress 后保底/材料/历史落盘', () => {
    resetStorage();
    let p = prog.getSharedProgress();
    const sequence = [0.99, 0.7]; // 第一抽不中英雄；填充权重累计 56..82 为普通「强化材料 +10」，70 命中它
    let calls = 0;
    const rnd = () => sequence[Math.min(calls++, sequence.length - 1)];
    const roll = gacha.rollOne(p, rnd);
    eq(roll.kind, 'materials', '确定性随机应抽到材料填充');
    eq(roll.amount, 10, '材料数量');
    gacha.applyResult(p, roll);
    prog.saveProgress(p);
    prog.reloadSharedProgress();
    p = prog.getSharedProgress();
    eq(p.meta.gacha.total, 1, 'gacha.total 落盘');
    eq(p.meta.gacha.pity, 1, 'gacha.pity 落盘');
    eq(p.meta.materials, 10, '材料落盘');
    eq(p.meta.gacha.history.length, 1, 'gacha.history 落盘');
    eq(rawGet('metaGlobal').materials, 10, 'metaGlobal.materials');
    eq(rawGet('metaGlobal').gacha.total, 1, 'metaGlobal.gacha.total');
  });
  await test('saveFactionProgress 丢弃顶层与 meta 内的全局字段，不污染阵营层', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 10, rank: 1 }));
    svc.saveFactionProgress('iron-crown', {
      medals: 1, materials: 777, rank: 8, slotUpgrades: { weapon: 9 }, gacha: { pity: 5 }, collection: { totals: { wins: 9 } },
      meta: {
        heroMastery: { guard: 2 },
        materials: 777, rank: 8, slotUpgrades: { weapon: 9 }, gacha: { pity: 5 }, collection: { totals: { wins: 9 } },
      },
    });
    const raw = rawGet('faction:iron-crown');
    for (const key of ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection']) {
      assert(!(key in raw), `faction raw 顶层残留 ${key}`);
      assert(!(key in (raw.meta || {})), `faction raw meta 残留 ${key}`);
    }
    eq(raw.meta.heroMastery.guard, 2, '阵营层自己的 heroMastery 保留');
    const merged = svc.getFactionProgress('iron-crown');
    eq(merged.meta.materials, 10, '合并视图取全局层 materials');
    eq(merged.meta.rank, 1, '合并视图取全局层 rank');
  });

  // ---------- A5. 清洗 ----------
  section('A5. 旧档/脏档清洗（白名单、负数、越界）');
  await test('阵营层白名单清洗：脏英雄/兵种 id、负数、超范围、重复', () => {
    resetStorage();
    const dirty = {
      version: 2, hero: 'dragon', standby: 'dragon', officerRole: 'weird', medals: -5,
      cleared: [0, 1, 9, 10, -2, '2', 2.5, 1], unlocked: 99,
      talents: [TALENT_A, 'bogus-talent', TALENT_A], relics: [RELIC_A, RELIC_B, RELIC_C, 'bogus-relic'],
      threat: -3, runs: -1, bestTime: -5, lastLevel: 99,
      meta: {
        heroMastery: { guard: 12, ranger: -1, dragon: 5, lancer: 3 },
        unitMastery: { shield: 150, archer: 30, dragon: 20, worker: 3 },
        recruited: ['guard', 'dragon', 'guard'],
        studies: { guard: { power: 9, vitality: -2, command: 1 }, dragon: { power: 1 } },
        blueprints: [{ id: 'iron-sword', definition: 'iron-sword', grade: 0 }, { id: 'bogus', definition: 'not-a-real-gear', grade: 0 }],
        threatBest: { 1: 2, 99: 5 },
        collection: {
          version: 1, title: 'x', owned: ['gilded-crown'], totals: { wins: 1 },
          levels: { 1: { wins: 1 }, 99: { wins: 2 } },
          history: [
            { runId: 'r1', levelId: 1, outcome: 'victory', hero: 'dragon', seconds: 10, keepRate: 50, kills: 1, trained: 0, lost: 0, deaths: 0, medals: 0, threat: 0, sideDone: false },
            { runId: 'r2', levelId: 1, outcome: 'victory', hero: 'ranger', seconds: 10, keepRate: 50, kills: 1, trained: 0, lost: 0, deaths: 0, medals: 0, threat: 0, sideDone: false },
          ],
        },
        materials: 999, rank: 7, slotUpgrades: { weapon: 2, armor: 1, trinket: 0 },
        gacha: { pity: 5, total: 1, history: [], ops: [] },
      },
    };
    rawSet('faction:iron-crown', dirty);
    svc.reloadProgress();
    const f = svc.loadFactionProgress('iron-crown');
    eq(f.hero, defaultHeroId, '脏 hero 回退默认免费英雄');
    eq(f.standby, '', '脏 standby 置空');
    eq(f.officerRole, 'guard', '非法 officerRole 规范为 guard');
    eq(f.medals, 0, '负数战勋归零');
    deepEq(f.cleared, [1, 9, 10], 'cleared：去 0/负数/非整数/越界与重复（合法 10 关内保留，上限章节 ' + chapterCount + '）');
    eq(f.unlocked, chapterCount, 'unlocked 夹到章节数');
    deepEq(f.talents, [TALENT_A], 'talents：只留本族存在且去重');
    deepEq(f.relics, [RELIC_A, RELIC_B], 'relics：只留本族存在、去重、最多 2 件');
    eq(f.threat, 0, '负数 threat 归零');
    eq(f.runs, 0, '负数 runs 归零');
    eq(f.bestTime, 0, '负数 bestTime 归零');
    eq(f.lastLevel, chapterCount, 'lastLevel 夹到章节数');
    deepEq(sorted(Object.keys(f.meta.heroMastery)), sorted(ironHeroIds), 'heroMastery key 集合 = 本族英雄白名单');
    eq(f.meta.heroMastery.guard, 10, 'guard 熟练夹到 10');
    eq(f.meta.heroMastery.ranger, 0, '负数熟练归零');
    eq(f.meta.heroMastery.lancer, 3, 'lancer 熟练保留');
    assert(!('dragon' in f.meta.heroMastery), '脏英雄 dragon 不写入熟练字典');
    deepEq(sorted(Object.keys(f.meta.unitMastery)), sorted(ironUnitIds), 'unitMastery key 集合 = 本族兵种白名单（含 worker）');
    eq(f.meta.unitMastery.shield, 100, '兵种熟练夹到 100');
    eq(f.meta.unitMastery.archer, 30, 'archer 熟练保留');
    eq(f.meta.unitMastery.worker, 3, 'worker 熟练保留');
    assert(!('dragon' in f.meta.unitMastery), '脏兵种不写入熟练字典');
    deepEq(f.meta.recruited, ['guard'], 'recruited：只留本族、去重');
    deepEq(sorted(Object.keys(f.meta.studies)), sorted(ironHeroIds), 'studies key 集合 = 本族英雄白名单');
    deepEq(f.meta.studies.guard, { power: 2, vitality: 0, command: 1 }, 'studies 夹到 0..2');
    assert(!('dragon' in f.meta.studies), '脏英雄不写入 studies');
    deepEq(f.meta.inventory, [{ id: 'legacy-bp:iron-sword', definition: 'iron-sword', grade: 0 }], '旧 blueprints 只迁移有效装备定义并转为持久背包 item');
    assert(!('blueprints' in f.meta), '清洗后 meta 不再含 blueprints');
    deepEq(f.meta.threatBest, { 1: 2 }, 'threatBest 只留本族关卡 id');
    for (const key of ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection']) assert(!(key in f.meta), `阵营层读出的 meta 不应含全局字段 ${key}`);
    const merged = svc.getFactionProgress('iron-crown');
    eq(merged.meta.materials, 0, '合并视图 materials 取全局层默认值（不是脏档里的 999）');
    eq(merged.meta.rank, 0, '合并视图 rank 取全局层默认值（不是 7）');
    // collection 归全局层（文档 14 §3.4 / §9.1）：脏 faction 里的 collection 副本被丢弃，不进入全局层。
    deepEq(merged.meta.collection.levels, {}, '阵营层脏 collection 副本不会渗入全局 collection.levels');
    deepEq(merged.meta.collection.history, [], '阵营层脏 collection 副本不会渗入全局 collection.history');
  });
  await test('normalizeMeta：持久装备清洗（定义/ID/槽位/英雄白名单/nextItemId/旧 debrief 迁移）', () => {
    const raw = {
      equipment: {
        guard: {
          weapon: { id: 'item:5', definition: 'iron-sword', grade: 0 },
          armor: { id: 'item:6', definition: 'ash-bow', grade: 0 }, // 槽位不匹配：丢弃
          trinket: { id: 'item:7', definition: 'copper-ring', grade: 0 },
        },
        ranger: {
          weapon: { id: 'item:8', definition: 'ash-bow', grade: 0 },
          armor: { id: 'item:9', definition: 'iron-mail', grade: 0 },
          trinket: { id: 'item:10', definition: 'sun-seal', grade: 0 },
        },
        dragon: { weapon: { id: 'item:11', definition: 'iron-sword', grade: 0 } }, // 不在英雄白名单
      },
      inventory: [
        { id: 'item:5', definition: 'iron-sword', grade: 0 }, // 与装备槽重复 ID → 丢弃（装备槽优先）
        { id: 'item:12', definition: 'not-a-gear', grade: 0 }, // 非法定义
        { id: 'item:13', definition: 'vanguard-blade', grade: 0 }, // 保留
        { id: 'item:13', definition: 'ash-bow', grade: 0 }, // 重复 ID → 丢弃
        { id: 'bad id', definition: 'iron-mail', grade: 0 }, // 非法 ID
        { id: 'legacy-bp:iron-sword', definition: 'iron-sword', grade: 0 }, // 显式持久 ID，先占位
      ],
      blueprints: [
        { id: 'bp1', definition: 'iron-sword', grade: 0 }, // legacy-bp:iron-sword 已存在 → 丢弃
        { id: 'bp2', definition: 'iron-mail', grade: 0 }, // 迁移为 legacy-bp:iron-mail
        { id: 'bp3', definition: 'not-a-gear', grade: 0 }, // 非法定义
      ],
      debrief: {
        runId: 'run-old', studyDone: true, engravingDone: true,
        items: [
          { id: 'gear:1', definition: 'ash-bow', grade: 2 }, // 迁移为 legacy-debrief:gear:1（grade 保留）
          { id: 'gear:2', definition: 'not-a-gear', grade: 0 }, // 非法定义
          { id: 'gear:3', definition: 'copper-ring', grade: 0 }, // 迁移为 legacy-debrief:gear:3
        ],
      },
      nextItemId: 2, // 小于最大 item 序号 + 1 → 应提升到 14
    };
    const m = exp.normalizeMeta(raw, { heroIds: ['guard', 'ranger'], unitIds: ['shield'], levelIds: [1] });
    deepEq(sorted(Object.keys(m.equipment)), ['guard', 'ranger'], 'equipment 只按白名单英雄建槽');
    eq(m.equipment.guard.weapon.definition, 'iron-sword', 'guard.weapon 保留');
    eq(m.equipment.guard.armor, null, 'guard.armor 槽位不匹配被丢弃');
    eq(m.equipment.guard.trinket.definition, 'copper-ring', 'guard.trinket 保留');
    eq(m.equipment.ranger.weapon.definition, 'ash-bow', 'ranger.weapon 保留');
    eq(m.equipment.ranger.armor.definition, 'iron-mail', 'ranger.armor 保留');
    eq(m.equipment.ranger.trinket.definition, 'sun-seal', 'ranger.trinket 保留');
    assert(!('dragon' in m.equipment), '非白名单英雄的装备槽不写入');
    deepEq(m.inventory, [
      { id: 'item:13', definition: 'vanguard-blade', grade: 0 },
      { id: 'legacy-bp:iron-sword', definition: 'iron-sword', grade: 0 },
      { id: 'legacy-bp:iron-mail', definition: 'iron-mail', grade: 0 },
      { id: 'legacy-debrief:gear:1', definition: 'ash-bow', grade: 2 },
      { id: 'legacy-debrief:gear:3', definition: 'copper-ring', grade: 0 },
    ], '背包：非法/重复剔除；旧 blueprints 与旧 debrief.items 迁移；保留顺序');
    eq(m.nextItemId, 14, 'nextItemId = max(现有 item:<n>) + 1（不小于原值）');
    deepEq(m.debrief, { runId: 'run-old', studyDone: true }, 'debrief 只保留 runId/studyDone');
    assert(!('blueprints' in m), 'normalizeMeta 输出不含 blueprints');
    assert(!('engravingDone' in m.debrief) && !('items' in m.debrief), '旧 debrief 的 items/engravingDone 被清掉');
    // 同 ID 跨英雄装备槽：先到先得；后英雄的槽丢弃
    const dup = exp.normalizeMeta({
      equipment: {
        guard: { weapon: { id: 'item:1', definition: 'iron-sword', grade: 0 } },
        ranger: { weapon: { id: 'item:1', definition: 'ash-bow', grade: 0 } },
      },
    }, { heroIds: ['guard', 'ranger'], unitIds: [], levelIds: [] });
    eq(dup.equipment.guard.weapon.definition, 'iron-sword', '同 ID 跨英雄：先到的 guard 保留');
    eq(dup.equipment.ranger.weapon, null, '同 ID 跨英雄：后到的 ranger 槽丢弃');
    eq(dup.nextItemId, 2, 'nextItemId 至少为最大 item 序号 + 1');
  });
  await test('normalizeMeta：背包容量 24（装备槽不占容量）、nextItemId 递增/下限、countOwnedEquipment', () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ id: 'item:' + (i + 1), definition: i % 2 ? 'ash-bow' : 'iron-sword', grade: 0 }));
    const m = exp.normalizeMeta({ inventory: items, nextItemId: 1 }, { heroIds: ['guard'], unitIds: [], levelIds: [] });
    eq(m.inventory.length, 24, '背包超 24 件被截断');
    eq(m.inventory[0].id, 'item:1', '保留顺序：第 1 件');
    eq(m.inventory[23].id, 'item:24', '保留顺序：第 24 件');
    assert(!m.inventory.some(item => item.id === 'item:25'), '第 25 件起丢弃');
    // 实现口径：nextItemId 按“清洗后仍保留的装备”最大 item 序号 + 1 计算；被 24 格截断的 item:25..30 不落盘，不占用序号。
    // 与设计 17 §7 字面“所有 item:<n> 的最大 n + 1”有轻微歧义；该结果不会与保留物品冲突（保留 1..24，下一件 25）。
    eq(m.nextItemId, 25, 'nextItemId = 清洗后最大保留 item 序号 + 1（截断项不占序号）');
    const withEquip = exp.normalizeMeta({
      inventory: items.slice(0, 24),
      equipment: { guard: { weapon: { id: 'item:40', definition: 'iron-sword', grade: 0 }, armor: null, trinket: null } },
      nextItemId: 1,
    }, { heroIds: ['guard'], unitIds: [], levelIds: [] });
    eq(withEquip.inventory.length, 24, '装备槽不占背包容量');
    eq(withEquip.nextItemId, 41, 'nextItemId 计入装备槽 item 序号');
    eq(exp.countOwnedEquipment(withEquip), 25, 'countOwnedEquipment = 背包 24 + 已穿戴 1');
    const empty = exp.normalizeMeta({}, { heroIds: [], unitIds: [], levelIds: [] });
    eq(empty.nextItemId, 1, 'nextItemId 最小为 1');
    eq(empty.inventory.length, 0, '空档无背包');
    assert(!('blueprints' in empty), '空档无 blueprints');
  });
  await test('全局层 collection / gacha 经 normalizeMeta 清洗（非法标题/越界关卡/非法历史）', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({
      collection: {
        version: 1, title: 'Bad Title!', owned: ['gilded-crown', 'gilded-crown', 'BAD!'],
        totals: { wins: -5, kills: 3 },
        levels: { 1: { wins: 2, defeats: 0, bestSeconds: 50, bestKeep: 70, sideDone: true }, 1000: { wins: 9 } },
        history: [
          { runId: 'ok-1', levelId: 1, outcome: 'victory', hero: 'guard', seconds: 50, keepRate: 70, kills: 2, trained: 1, lost: 0, deaths: 0, medals: 1, threat: 0, sideDone: true },
          { runId: 'bad-level', levelId: 1000, outcome: 'victory', hero: 'guard' },
          { runId: 'bad-outcome', levelId: 1, outcome: 'weird', hero: 'guard' },
        ],
      },
      gacha: { pity: 5000, total: -3, history: [{ t: 1, name: 'x', kind: 'unknown-kind', amount: 2 }], ops: ['op-1'] },
    }));
    svc.reloadProgress();
    const global = svc.loadGlobalMeta();
    eq(global.collection.title, '', '非法称号标题清空');
    deepEq(global.collection.owned, ['gilded-crown'], '称号 owned 去重并过滤非法值');
    eq(global.collection.totals.wins, 0, '负战绩归零');
    eq(global.collection.totals.kills, 3, '合法战绩保留');
    deepEq(Object.keys(global.collection.levels), ['1'], '越界关卡 id 1000 丢弃');
    eq(global.collection.history.length, 1, '只保留合法历史记录');
    eq(global.collection.history[0].runId, 'ok-1', '合法历史记录保留');
    eq(global.collection.history[0].hero, 'guard', '无白名单时保留结构合法的 hero id');
    eq(global.gacha.pity, 999, 'gacha.pity 夹到 999');
    eq(global.gacha.total, 0, '负数 gacha.total 归零');
    eq(global.gacha.history[0].kind, 'materials', '未知 gacha 记录 kind 规范为 materials');
  });
  await test('未知 factionId 不写脏键，落默认阵营（存档层防脏）', () => {
    resetStorage();
    svc.saveFactionProgress('ghost-clan', { medals: 5, cleared: [1] });
    eq(rawGet('faction:ghost-clan'), null, '未注册阵营不应落盘');
    assert(rawGet('faction:iron-crown') !== null, '应写入默认阵营');
    eq(rawGet('faction:iron-crown').medals, 5, '默认阵营收到保存内容');
    eq(svc.switchFaction('ghost-clan'), 'iron-crown', 'switchFaction 未知 id 回退默认');
    eq(svc.selectedFactionId(), 'iron-crown', 'selectedFaction 不落脏值');
    eq(rawGet('faction:ghost-clan'), null, '切换后仍无脏键');
    eq(svc.getFactionProgress('ghost-clan').factionId, 'iron-crown', 'getFactionProgress 未知 id 归一');
    assert(rawGet('metaGlobal').selectedFaction === 'iron-crown', 'metaGlobal.selectedFaction 有效');
  });
  await test('listSavedKeys 动态枚举；listKnownProgressKeys 枚举注册阵营', () => {
    resetStorage();
    deepEq(svc.listSavedKeys(), ['metaGlobal'], '空档：仅全局键');
    svc.saveGlobalMeta(makeGlobal({ materials: 5 }));
    deepEq(svc.listSavedKeys(), ['metaGlobal'], '只写全局：仍只有全局键');
    svc.saveFactionProgress('iron-crown', { cleared: [1] });
    deepEq(svc.listSavedKeys(), ['metaGlobal', 'faction:iron-crown'], '写入阵营层后动态包含阵营键');
    deepEq(svc.listKnownProgressKeys(), ['metaGlobal', 'faction:iron-crown', 'faction:wild-clan', 'faction:bone-legion', 'faction:wildwood', 'faction:magma-empire'], '已注册阵营键全集');
    rawSet('faction:ghost-clan', { cleared: [1] });
    deepEq(svc.listSavedKeys(), ['metaGlobal', 'faction:iron-crown'], '未注册阵营的本地键不进云清单');
    assert(!svc.listKnownProgressKeys().includes('faction:ghost-clan'), '未知阵营不在已知键里');
  });
  await test('resetFaction 清空阵营层但保留全局层', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 55, rank: 2 }));
    svc.saveFactionProgress('iron-crown', { medals: 9, cleared: [1, 2], meta: { heroMastery: { guard: 5 } } });
    svc.reloadProgress();
    const fresh = svc.resetFaction('iron-crown');
    eq(fresh.medals, 0, 'reset 后 medals');
    deepEq(fresh.cleared, [], 'reset 后 cleared');
    eq(fresh.meta.heroMastery.guard, 0, 'reset 后 heroMastery');
    svc.reloadProgress();
    const p = svc.getFactionProgress('iron-crown');
    eq(p.medals, 0, '重读后阵营层已清');
    eq(p.meta.materials, 55, '全局层 materials 保留');
    eq(p.meta.rank, 2, '全局层 rank 保留');
  });

  // ---------- A6. 旧 campaignSave 迁移 ----------
  section('A6. 旧 campaignSave 迁移（文档 14 §3.2）');
  const legacy = {
    version: 2, hero: 'ranger', standby: 'dragon', officerRole: 'mobile', medals: 12,
    cleared: [1, 2, 99], unlocked: 5, talents: [TALENT_A, 'bogus-talent'], relics: [RELIC_A],
    threat: 2, runs: 3, bestTime: 95, lastLevel: 4, tutorialDone: true,
    meta: {
      heroMastery: { guard: 4, ranger: 2, dragon: 5 }, unitMastery: { shield: 8, archer: 3, dragon: 50 },
      recruited: ['ranger', 'dragon'], studies: { guard: { power: 1 }, dragon: { power: 2 } },
      blueprints: [{ id: 'iron-sword', definition: 'iron-sword', grade: 0 }],
      recentRuns: ['run-a'], materials: 88, rank: 3,
      slotUpgrades: { weapon: 2, armor: 1, trinket: 0 },
      gacha: { pity: 5, total: 9, history: [{ t: 1, name: '测试', kind: 'hero', amount: 1 }], ops: ['op-a'] },
      collection: {
        version: 1, title: '', owned: [], totals: { wins: 2 },
        levels: { 1: { wins: 2, defeats: 0, bestSeconds: 80, bestKeep: 50, sideDone: true } },
        history: [{ runId: 'run-a', levelId: 1, outcome: 'victory', hero: 'ranger', seconds: 80, keepRate: 50, kills: 3, trained: 1, lost: 0, deaths: 0, medals: 1, threat: 0, sideDone: true }],
      },
    },
  };
  await test('旧档首读即迁移：全局字段进 metaGlobal、阵营层清洗、旧键/备份保留', () => {
    resetStorage();
    rawSet('campaignSave', legacy);
    // 注意：不先调用 loadGlobalMeta，模拟启动首读；迁移写全局层后必须立刻可读到迁移值
    const first = prog.getSharedProgress();
    eq(first.factionId, 'iron-crown', '迁移目标阵营');
    eq(first.hero, 'ranger', 'hero 迁移');
    eq(first.standby, '', '脏 standby 丢弃');
    eq(first.officerRole, 'mobile', 'officerRole 迁移');
    eq(first.medals, 12, 'medals 迁移');
    deepEq(first.cleared, [1, 2], 'cleared 迁移并按本族关卡裁剪（99 丢弃）');
    eq(first.unlocked, 5, 'unlocked 迁移');
    deepEq(first.talents, [TALENT_A], 'talents 迁移并清洗');
    deepEq(first.relics, [RELIC_A], 'relics 迁移并清洗');
    eq(first.meta.heroMastery.guard, 4, 'heroMastery 迁移');
    eq(first.meta.unitMastery.shield, 8, 'unitMastery 迁移');
    assert(!('dragon' in first.meta.heroMastery) && !('dragon' in first.meta.unitMastery), '迁移后脏英雄/兵种不进入熟练');
    deepEq(first.meta.recruited, ['ranger'], 'recruited 清洗');
    deepEq(first.meta.studies.guard, { power: 1, vitality: 0, command: 0 }, 'studies 清洗/补默认');
    deepEq(first.meta.inventory, [{ id: 'legacy-bp:iron-sword', definition: 'iron-sword', grade: 0 }], '旧 blueprints 迁移为持久背包 item');
    assert(!('blueprints' in first.meta), '旧 campaignSave 迁移后 meta 不再含 blueprints');
    eq(first.meta.materials, 88, '首读即拿到迁移后的 materials（全局层）');
    eq(first.meta.rank, 3, '首读即拿到迁移后的 rank');
    eq(first.meta.slotUpgrades.weapon, 2, '首读即拿到迁移后的 slotUpgrades');
    eq(first.meta.gacha.total, 9, '首读即拿到迁移后的 gacha');
    eq(first.meta.collection.totals.wins, 2, '首读即拿到迁移后的 collection');
    eq(first.tutorialDone, true, '首读即拿到迁移后的 tutorialDone');
    const gRaw = rawGet('metaGlobal');
    assert(gRaw, '迁移应生成 metaGlobal');
    eq(gRaw.materials, 88, 'metaGlobal.materials');
    eq(gRaw.rank, 3, 'metaGlobal.rank');
    eq(gRaw.slotUpgrades.weapon, 2, 'metaGlobal.slotUpgrades.weapon');
    eq(gRaw.gacha.pity, 5, 'metaGlobal.gacha.pity');
    eq(gRaw.collection.totals.wins, 2, 'metaGlobal.collection.totals.wins');
    eq(gRaw.tutorialDone, true, 'metaGlobal.tutorialDone');
    eq(gRaw.selectedFaction, 'iron-crown', 'metaGlobal.selectedFaction');
    const fRaw = rawGet('faction:iron-crown');
    assert(fRaw, '迁移应生成 faction:iron-crown');
    eq(fRaw.medals, 12, '迁移后的阵营层 medals');
    deepEq(fRaw.cleared, [1, 2], '迁移后的阵营层 cleared 已清洗落盘');
    assert(!('dragon' in (fRaw.meta.heroMastery || {})), '迁移落盘的阵营层不残留脏英雄');
    assert(!('materials' in fRaw.meta), '迁移落盘的阵营层不含全局字段 materials');
    deepEq(rawGet('campaignSave'), legacy, '旧键 campaignSave 原样保留');
    deepEq(rawGet('campaignBackup'), legacy, 'campaignBackup 只读备份已建立');
    deepEq(sorted(svc.listSavedKeys()), ['faction:iron-crown', 'metaGlobal'], '迁移后云存档键清单不含旧键/备份');
  });
  await test('迁移后旧键写入被忽略；已有 metaGlobal 不被重复迁移覆盖', () => {
    // 承接上一测试的迁移结果
    svc.saveGlobalMeta(Object.assign(svc.loadGlobalMeta(), { materials: 500 }));
    rawSet('campaignSave', Object.assign({}, legacy, { medals: 999, meta: Object.assign({}, legacy.meta, { materials: 1 }) }));
    svc.reloadProgress();
    const p = prog.getSharedProgress();
    eq(p.meta.materials, 500, '已有 metaGlobal 不被旧档覆盖');
    eq(p.medals, 12, '已有 faction 层时旧 campaignSave 不再被读取');
    eq(rawGet('faction:iron-crown').medals, 12, '阵营层未被旧键改写');
    eq(rawGet('metaGlobal').materials, 500, 'metaGlobal 未被旧键改写');
  });
  await test('importProgressBackup 校验非法备份且不改动现有进度', () => {
    resetStorage();
    svc.saveFactionProgress('iron-crown', { medals: 7, cleared: [1] });
    svc.reloadProgress();
    const bad = prog.importProgressBackup({ version: 99, cleared: [], unlocked: 1, medals: 0 });
    eq(bad.ok, false, '非法版本应拒绝');
    eq(rawGet('faction:iron-crown').medals, 7, '拒绝后原进度不变');
    const good = prog.importProgressBackup({ version: 2, cleared: [1], unlocked: 2, medals: 4 });
    eq(good.ok, true, '合法备份应导入');
    svc.reloadProgress();
    eq(prog.getSharedProgress().medals, 4, '导入后 medals');
  });

  // ---------- A7. 云存档（真实 cloudSave.js + mock bridge） ----------
  section('A7. 云存档：动态键上传 + 新设备恢复 + payload 白名单');
  const archive = new Map();
  const savedCalls = [];
  const bridge = {
    available: () => true,
    login: async () => ({ ok: true, uid: 'u-test', name: '测试官', avatar: '' }),
    checkSession: async () => ({ ok: true }),
    load: async (key) => (archive.has(key) ? { ok: true, data: archive.get(key) } : { ok: true, data: null }),
    save: async (key, text) => { savedCalls.push({ key, text }); archive.set(key, text); return { ok: true }; },
  };
  await test('无桥时 cloudSaveAvailable=false（233/本地降级）', () => {
    resetStorage();
    delete window.__PM_CLOUD_SAVE_BRIDGE__;
    eq(cloud.cloudSaveAvailable(), false, '无桥不可用');
  });
  await test('上传 payload 按动态键打包：含 metaGlobal + 已存在阵营键，排除未注册/未决/旧键', async () => {
    resetStorage();
    delete window.__PM_CLOUD_SAVE_BRIDGE__;
    svc.saveGlobalMeta(makeGlobal({ materials: 42, rank: 2, tutorialDone: true }));
    svc.saveFactionProgress('iron-crown', { medals: 7, cleared: [1], hero: 'ranger', meta: { heroMastery: { ranger: 2 } } });
    save.saveJson('faction:ghost-clan', { cleared: [9] });
    save.saveJson('campaignSave', { legacy: true });
    save.saveJson('audioSettings', { bgm: 0.5, sfx: 0.8 });
    save.saveJson('pendingDraw', { requestId: 'pending-1' });
    window.__PM_CLOUD_SAVE_BRIDGE__ = bridge;
    eq(cloud.cloudSaveAvailable(), true, '注入桥后可用');
    const boot = await cloud.initCloudSave({ timeoutMs: 2000 });
    assert(boot && boot.ok === false && boot.reason === 'anonymous', '未登录时应 anonymous 降级，实际 ' + format(boot));
    const login = await cloud.loginCloud();
    assert(login.ok === true && login.uid === 'u-test', 'loginCloud 成功');
    const raw = archive.get('auto_save');
    assert(typeof raw === 'string' && raw.length > 0, 'login 后应自动上传 auto_save');
    const payload = JSON.parse(raw);
    eq(payload.version, 1, 'payload.version');
    eq(payload.game, 'tieguanzhixia', 'payload.game');
    assert(payload.savedAt > 0, 'payload.savedAt');
    const keys = Object.keys(payload.data);
    assert(keys.includes('metaGlobal'), 'payload 应包含 metaGlobal，实际：' + format(keys));
    assert(keys.includes('faction:iron-crown'), 'payload 应包含已存在的 faction:iron-crown，实际：' + format(keys));
    assert(keys.includes('audioSettings'), 'payload 应包含 audioSettings');
    assert(!keys.includes('faction:ghost-clan'), '未注册 faction 键不应上传');
    assert(!keys.includes('campaignSave') && !keys.includes('campaignBackup'), '旧 campaignSave/campaignBackup 不应由新上传写入');
    assert(!keys.includes('pendingDraw'), '未决交易 pendingDraw 不应上传');
    assert(!keys.includes('pendingCommerce') && !keys.includes('adGemClaims') && !keys.includes('campaignAdQuota'), '不存在的键不应上传');
    eq(JSON.parse(payload.data.metaGlobal).materials, 42, 'payload.metaGlobal.materials');
    eq(JSON.parse(payload.data['faction:iron-crown']).cleared[0], 1, 'payload 阵营层内容');
    eq(savedCalls[savedCalls.length - 1].key, 'auto_save', 'bridge.save 归档键');
  });
  await test('新设备（本地清空）restoreCloud 恢复 metaGlobal + 阵营层，忽略未注册/未决键', async () => {
    // 承接上一测试：archive.auto_save 已有合法 payload；模拟换设备清空本地
    mem.clear();
    svc.reloadProgress();
    eq(rawGet('metaGlobal'), null, '清空后本地无 metaGlobal');
    eq(rawGet('faction:iron-crown'), null, '清空后本地无阵营层');
    // 先按启动顺序读一次（会缓存默认层），验证恢复后缓存被 reloadProgress 刷新
    const before = prog.getSharedProgress();
    eq(before.meta.materials, 0, '恢复前读到默认值');
    const restored = await cloud.restoreCloud();
    assert(restored.ok === true, 'restoreCloud ok，实际 ' + format(restored));
    eq(restored.restored, true, 'restored=true');
    assert(rawGet('metaGlobal') !== null, 'metaGlobal 已恢复');
    assert(rawGet('faction:iron-crown') !== null, '新设备应恢复阵营层（此前因 listSavedKeys 只枚举本地已有键而丢失）');
    eq(rawGet('faction:iron-crown').cleared[0], 1, '恢复的阵营层 cleared');
    eq(rawGet('faction:iron-crown').hero, 'ranger', '恢复的阵营层 hero');
    eq(rawGet('metaGlobal').materials, 42, '恢复的 metaGlobal.materials');
    eq(rawGet('audioSettings').bgm, 0.5, '恢复的 audioSettings');
    eq(rawGet('faction:ghost-clan'), null, 'payload 外的未注册键不存在');
    const after = prog.getSharedProgress();
    eq(after.meta.materials, 42, '恢复后缓存刷新：materials');
    eq(after.hero, 'ranger', '恢复后缓存刷新：hero');
    eq(after.medals, 7, '恢复后缓存刷新：medals');
    eq(after.tutorialDone, true, '恢复后缓存刷新：tutorialDone');
  });
  await test('云端恶意/脏 payload：只恢复白名单键，排除 bogus/未决键/新旧并存时的旧键', async () => {
    mem.clear();
    svc.reloadProgress();
    const bogus = {
      version: 1, game: 'tieguanzhixia', savedAt: Date.now() + 60000,
      data: {
        metaGlobal: JSON.stringify(makeGlobal({ materials: 777, rank: 9 })),
        'faction:iron-crown': JSON.stringify({ version: 3, factionId: 'iron-crown', cleared: [1, 2], medals: 33, hero: 'guard', meta: {} }),
        'faction:ghost-clan': JSON.stringify({ cleared: [9] }),
        'evilKey': JSON.stringify({ hacked: true }),
        pendingDraw: JSON.stringify({ requestId: 'x' }),
        campaignSave: JSON.stringify({ version: 2, cleared: [1], unlocked: 2, medals: 1 }),
      },
    };
    archive.set('auto_save', JSON.stringify(bogus));
    const restored = await cloud.restoreCloud();
    assert(restored.ok === true, 'restoreCloud ok');
    eq(rawGet('metaGlobal').materials, 777, '白名单内的 metaGlobal 被恢复');
    eq(rawGet('faction:iron-crown').medals, 33, '白名单内的已注册阵营键被恢复');
    eq(rawGet('faction:ghost-clan'), null, '未注册阵营键被忽略');
    eq(rawGet('evilKey'), null, '任意键被忽略');
    eq(rawGet('pendingDraw'), null, '未决交易键被忽略');
    eq(rawGet('campaignSave'), null, 'payload 同时含新结构键时，旧 campaignSave 不应写回（避免旧键盖过新结构）');
    eq(JSON.parse(archive.get('auto_save')).data.evilKey, JSON.stringify({ hacked: true }), '原云端归档未被改写');
  });
  await test('纯旧档云备份（仅 campaignSave）可恢复，并由下次读取迁移（旧档不丢）', async () => {
    mem.clear();
    svc.reloadProgress();
    const legacyOnly = { version: 2, hero: 'guard', cleared: [1], unlocked: 2, medals: 6, meta: { materials: 44, rank: 1, gacha: { pity: 2, total: 3, history: [], ops: [] } } };
    archive.set('auto_save', JSON.stringify({ version: 1, game: 'tieguanzhixia', savedAt: Date.now() + 120000, data: { campaignSave: JSON.stringify(legacyOnly) } }));
    const restored = await cloud.restoreCloud();
    assert(restored.ok === true, 'restoreCloud ok');
    assert(rawGet('campaignSave') !== null, '纯旧档 payload 应写回 campaignSave 作为迁移源');
    const p = prog.getSharedProgress();
    eq(p.medals, 6, '旧档迁移后阵营层 medals');
    deepEq(p.cleared, [1], '旧档迁移后 cleared');
    eq(p.meta.materials, 44, '旧档迁移后全局 materials');
    eq(p.meta.rank, 1, '旧档迁移后全局 rank');
    eq(p.meta.gacha.total, 3, '旧档迁移后全局 gacha');
    assert(rawGet('faction:iron-crown') !== null, '迁移写入 faction:iron-crown');
    assert(rawGet('metaGlobal') !== null, '迁移写入 metaGlobal');
  });

  // ---------- A8. 静态架构检查 ----------
  section('A8. 接入点静态检查与 F4 已知遗留（文档 14 §5/§7、文档 16 §三/§五）');
  await test('world.faction = { id, config } 在战役与随机对战世界初始化时写入（文档 16 §三.1）', () => {
    for (const file of ['src/systems/campaign.js', 'src/systems/randomBattle.js']) {
      const source = readSource(file);
      assert(/world\.faction\s*=\s*\{[^}]*\bid\s*:[^}]*\bconfig\s*:\s*[^}]+\}/.test(source), `${file} 未见 world.faction = { id, config } 赋值`);
    }
  });
  await test('运行时不再直接 import 铁冠英雄/兵种表（HERO_ARCHETYPES / UNIT_TYPES / factions/ironCrown）', () => {
    const offenders = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'vendor' || entry.name === 'node_modules' || entry.name === 'config') continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|mjs)$/.test(entry.name)) {
          const rel = full.slice(ROOT.length + 1).split('\\').join('/');
          const source = readFileSync(full, 'utf8');
          const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+['"][^'"]+['"];?/gm)].map(match => match[0]);
          for (const statement of imports) {
            if (/\b(HERO_ARCHETYPES|UNIT_TYPES)\b/.test(statement) || /factions\/ironCrown/.test(statement)) {
              offenders.push(rel + ' :: ' + statement.replace(/\s+/g, ' ').slice(0, 160));
            }
          }
        }
      }
    };
    walk(join(ROOT, 'src'));
    deepEq(offenders, [], '运行时/界面仍有直取铁冠英雄/兵种表的 import');
  });
  await test('业务层不再直接写旧 campaignSave 键（只允许存档/云存档/迁移内部兼容）', () => {
    const allowed = new Set(['src/core/save.js', 'src/services/cloudSave.js', 'src/systems/progressService.js']);
    const offenders = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'vendor' || entry.name === 'node_modules') continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|mjs)$/.test(entry.name)) {
          const rel = full.slice(ROOT.length + 1).split('\\').join('/');
          if (allowed.has(rel)) continue;
          const source = readFileSync(full, 'utf8');
          const lines = source.split(/\r?\n/);
          lines.forEach((line, index) => {
            if (/saveJson\(\s*['"]campaignSave['"]/.test(line) || /writeSaveText\(\s*['"]campaignSave['"]/.test(line)) {
              offenders.push(`${rel}:${index + 1} :: ${line.trim().slice(0, 140)}`);
            }
          });
        }
      }
    };
    walk(join(ROOT, 'src'));
    deepEq(offenders, [], '仍有业务代码直接写旧 campaignSave（新读取链只认 metaGlobal / faction:<id>，写入会丢进度）');
  });
  await test('随机对战招兵按钮按当前阵营动态生成（铁冠仍保留 random.recruit_shield）', () => {
    const ui = readSource('src/ui/game/CampaignUi.js');
    const layout = readSource('src/ui/game/campaignLayout.js');
    assert(/buildRecruitButtons\s*\(\)/.test(ui), 'CampaignUi 缺少 buildRecruitButtons()');
    assert(/randomBattleUnitsOf\(/.test(ui), '招兵按钮应通过 registry.randomBattleUnitsOf(factionId) 枚举当前阵营兵种');
    assert(/data-recruit-kind=/.test(ui), '动态招兵按钮应带 data-recruit-kind');
    assert(/closest\('\[data-recruit-kind\]'\)/.test(ui) && /emit\('random:recruit'/.test(ui), '招兵按钮应通过容器委托发 random:recruit');
    assert(/recruitRefs/.test(ui) && /\.hidden = !type/.test(ui), '未配置兵种应隐藏按钮');
    assert(layout.includes('campaign-recruit-buttons'), '版式应保留动态招兵容器 #campaign-recruit-buttons');
    assert(!/campaign-recruit-shield/.test(layout), '版式不应再静态写死 campaign-recruit-shield 等铁冠六兵种按钮');
    const kinds = reg.randomBattleUnitsOf ? reg.randomBattleUnitsOf('iron-crown') : null;
    assert(Array.isArray(kinds) && kinds.includes('shield'), '铁冠 randomBattleUnitsOf 应包含 shield（自检 #campaign-recruit-shield 仍生成/可见）');
    assert(kinds.includes('crossbow'), '铁冠随机战招兵清单应包含弩手');
    // 说明：本断言为静态结构检查；真实点击/可见性由预览自检（random.recruit_shield）与 ui-entry 的 headless Chrome 验证覆盖。
  });
  await test('备份导入刷新链路（静态）：导入 → progress:imported → 入口刷新 → faction:changed → UI 重建', () => {
    const expansion = readSource('src/ui/game/CampaignExpansionUi.js');
    const entry = readSource('src/ironCrown.js');
    const campaignUi = readSource('src/ui/game/CampaignUi.js');
    const drillUi = readSource('src/ui/game/DrillUi.js');
    assert(/importProgressBackup\(/.test(expansion) && /emit\('progress:imported'/.test(expansion), 'CampaignExpansionUi 导入后应 emit progress:imported');
    assert(/on\('progress:imported'/.test(entry), '入口应监听 progress:imported 并刷新');
    assert(/syncProgressInPlace\(/.test(entry) && /emit\('faction:changed'/.test(entry), '入口应原地同步 app.progress 并广播 faction:changed');
    assert(/on\('faction:changed'/.test(campaignUi), 'CampaignUi 应监听 faction:changed 重建内容');
    assert(/on\('faction:changed'/.test(drillUi), 'DrillUi 应监听 faction:changed');
    assert(/faction:select/.test(entry) && /isFactionSelectable\(/.test(entry), '入口应校验可选择的阵营');
  });
  await test('project-index.json 已登记多阵营新模块（文档 16 §五.7）', () => {
    const indexPath = join(ROOT, 'docs/project-index.json');
    assert(existsSync(indexPath), 'docs/project-index.json 不存在，请先 npm run build');
    const index = JSON.parse(readFileSync(indexPath, 'utf8'));
    const paths = new Set((index.modules || []).map(item => item.path));
    for (const file of ['src/config/factions/registry.js', 'src/config/factions/ironCrown/index.js', 'src/config/factions/ironCrown/heroes.js', 'src/config/factions/ironCrown/units.js', 'src/systems/progressService.js']) {
      assert(paths.has(file), 'project-index.json 未登记 ' + file + '（请 npm run build 重新生成）');
    }
  });
  await test('registry 提供 resolveBuilding / resolveTech（文档 14 §7 后续项，runtime 已补）', () => {
    assert(typeof reg.resolveBuilding === 'function' && typeof reg.resolveTech === 'function', 'registry 尚无 resolveBuilding / resolveTech（文档 14 §7 已列为后续族接入时再做，不阻塞本轮）');
    const building = reg.resolveBuilding ? reg.resolveBuilding('iron-crown', 'arms-1') : null;
    assert(building && typeof building === 'object', 'resolveBuilding(iron-crown, arms-1) 应返回聚落建筑定义');
    const tech = reg.resolveTech ? reg.resolveTech('iron-crown', 'arms-1') : null;
    assert(tech && typeof tech === 'object', 'resolveTech(iron-crown, arms-1) 应返回科技节点');
  });
  await warn('F4 后续项：randomBattleOrders 兵种映射改为按阵营解析（文档 14 §7 明示留待后续）', () => {
    const source = readSource('src/systems/randomBattleOrders.js');
    assert(!/const KINDS = \{/.test(source) && !/const MIX_ORDER = \[/.test(source), 'randomBattleOrders.js 仍写死人族兵种映射 KINDS/MIX_ORDER（文档 14 §7 已列为后续项）');
  });
  await warn('F4 后续项：敌方模板表与 AI 性格解耦（文档 14 §9.3）', () => {
    const campaign = readSource('src/systems/campaign.js');
    assert(!/ENEMY_BASE/.test(campaign) || /enemyTemplate|enemyTemplates/.test(campaign), '敌方仍沿用现有配置，未见独立敌方阵营模板表（文档 14 §9.3 明示本轮未抽象）');
  });
  await test('自检观察项 faction.registry 同时暴露 validateRegistry().warnings', () => {
    const contract = readSource('src/self-test/projectSelfTestContract.js');
    assert(/warnings\s*:\s*report\.warnings/.test(contract), 'projectSelfTestContract 的 faction.registry 观察项只返回 issues，未返回 warnings；registry 注释要求“自检应一并展示”');
    assert(/warningCount/.test(contract), '自检观察项应同时给出 warningCount，便于预览自检读取');
  });
  await test('新阵营按 16 号最小字段接入时，validateRegistry 提示 UI 必需的 mixKinds/mixLevels', async () => {
    const bare = makeSyntheticFaction(WILD_SPEC);
    delete bare.mixKinds;
    delete bare.mixLevels;
    const variant = await registryVariant([bare]);
    const report = variant.validateRegistry();
    assert(report.issues.some(issue => /mixKinds|mixLevels/i.test(issue)) || report.warnings.some(item => /mixKinds|mixLevels/i.test(item)),
      '合成阵营缺 mixKinds/mixLevels 时 validateRegistry 不报告；而 CampaignUi.buildMix 直接读 factionContent().mixKinds，按 16 号 §一.1 字段清单接入的新族战役兵种卡会为空');
  });
  await warn('建议项：metaGlobal / faction 键没有本地自动健康备份（save.js 只为旧 campaignSave 写 campaignBackup）', () => {
    const saveSource = readSource('src/core/save.js');
    const text = saveSource;
    assert(/campaignSave/.test(text) && /campaignBackup/.test(text), 'save.js 健康备份逻辑缺失？');
    assert(/metaGlobal|faction:/.test(text), 'save.js 仍只为旧 campaignSave 保留本地健康备份；新分层键依赖手动导出/云存档兜底（建议项，不阻塞多阵营基础）');
  });
  // ---------- A9. 运行时回归（P0-4 / P0-5） ----------
  section('A9. 运行时回归：rosterKill 未定义变量（P0-4）与系统缓存旧族进度（P0-5）');
  await test('rosterKill 击杀合法兵种累计 unitKills，不再引用未定义的 kinds（P0-4）', () => {
    const makeWorld = () => ({
      roster: { kills: 0, unitKills: {}, xp: 0, level: 1, entries: {}, usedHeroes: [] },
      faction: { id: 'iron-crown' }, bonus: {}, hero: {}, levelId: 1,
    });
    const w = makeWorld();
    const enemy = { rosterRewarded: false, kind: 'grunt', x: 0, y: 0 };
    roster.rosterKill(w, enemy, { kind: 'shield' });
    eq(w.roster.kills, 1, '击杀计数');
    eq(w.roster.unitKills.shield, 1, '合法兵种单元击杀累计');
    eq(w.roster.xp, 22, '击杀经验');
    eq(enemy.rosterRewarded, true, '同一敌人标记已结算');
    roster.rosterKill(w, enemy, { kind: 'shield' });
    eq(w.roster.kills, 1, '同一敌人不重复结算');
    const w2 = makeWorld();
    roster.rosterKill(w2, { rosterRewarded: false, kind: 'grunt', x: 0, y: 0 }, { kind: 'dragon' });
    eq(w2.roster.kills, 1, '非法兵种击杀仍计入击杀数');
    deepEq(w2.roster.unitKills, {}, '非本族兵种 id 不计入 unitKills');
    const source = readSource('src/systems/campaignRoster.js');
    const fn = source.match(/export function rosterKill\([\s\S]*?\n\}/);
    assert(fn && /const kinds\s*=\s*rosterKinds\(fId\)/.test(fn[0]), 'rosterKill 应从 rosterKinds(fId) 取本族兵种清单（原 bug：kinds 未定义为 ReferenceError）');
  });
  await test('rosterAction 顶部定义 fId，试炼/招募分支使用本族 fId（P0-6 回归）', () => {
    const source = readSource('src/systems/campaignRoster.js');
    const start = source.indexOf('export function rosterAction(');
    assert(start !== -1, 'campaignRoster.js 未找到 rosterAction');
    const body = source.slice(start);
    const decl = body.indexOf('const fId=w.faction?w.faction.id:DEFAULT_FACTION_ID');
    assert(decl !== -1, 'rosterAction 顶部缺少 const fId 定义（招募/试炼分支会 ReferenceError）');
    assert(!body.slice(0, decl).includes('fId'), 'rosterAction 在 fId 声明之前就使用了 fId');
    assert(/heroIdsOf\(fId\)/.test(body) && /resolveHero\(fId,next\)/.test(body), '试炼/招募分支应使用本族 fId（不再回退默认族）');
    // 说明：rosterAction 招募分支依赖完整 world（safeSpot/refreshOfficer/workerEconomy），
    // 这里用函数体静态断言覆盖作用域回归；其依赖的本族白名单由 B 组存档/卡池用例覆盖。
  });
  await test('演练跟随当前阵营/当前出战英雄：heroEffectiveConfig + createDrillWorld 产出当前英雄技能（lead 收尾修复）', () => {
    const base = { skillCooldowns: [8, 16, 24], heroHealth: 200, heroSpeed: 110, heroAttack: 20, heroAttackRange: 90, heroAttackInterval: 1, shieldDamage: 30, heroRespawnSeconds: 5, shieldStun: 1, heroAttackDuration: 0.3, beastHealth: 60, beastAttackRange: 40 };
    const guardWorld = createDrillWorld(heroEffectiveConfig(base, 'guard', {}, 'iron-crown'));
    eq(guardWorld.hero.id, 'guard', '默认 guard 演练英雄 id');
    eq(guardWorld.hero.primarySkill.kind, 'shield', 'guard 主动技');
    eq(guardWorld.hero.skill2.kind, 'guarding-stance', 'guard 二技能');
    eq(guardWorld.hero.skill3.kind, 'iron-quake', 'guard 三技能');
    const rangerWorld = createDrillWorld(heroEffectiveConfig(base, 'ranger', {}, 'iron-crown'));
    eq(rangerWorld.hero.id, 'ranger', '换英雄后演练英雄 id');
    eq(rangerWorld.hero.primarySkill.kind, 'piercing-arrow', 'ranger 主动技');
    eq(rangerWorld.hero.skill2.kind, 'rapid-volley', 'ranger 二技能');
    eq(rangerWorld.hero.skill3.kind, 'thorn-trap', 'ranger 三技能');
    const entry = readSource('src/ironCrown.js');
    assert(/drillConfigFor\s*=\s*\(\)\s*=>\s*heroEffectiveConfig\(config,\s*progress\.hero,\s*\{\},\s*activeFactionId\(progress\)\)/.test(entry), 'ironCrown.js 应提供按当前阵营/出战英雄重取演练配置的 drillConfigFor');
    assert(/new DrillSystem\(config,\s*controls,\s*loadMap,\s*drillConfigFor\)/.test(entry), 'DrillSystem 构造应注入 drillConfigFor');
    const drillSource = readSource('src/systems/drillSystem.js');
    assert(/resolveConfig/.test(drillSource) && /this\.resolveConfig\(\)/.test(drillSource), 'DrillSystem.start 应调用 resolveConfig 重取当前阵营配置');
  });
  await test('CampaignSystem / RandomBattleSystem 的 currentProgress 在注入进度阵营不一致时重取当前视图（P0-5 入口侧）', () => {
    resetStorage();
    svc.saveFactionProgress('iron-crown', { medals: 5, cleared: [1] });
    svc.reloadProgress();
    const stale = { factionId: 'wild-clan', medals: 0 }; // 模拟切族前系统缓存的旧族进度
    const campaignSystem = new CampaignSystem({}, null, null, stale);
    const randomBattleSystem = new RandomBattleSystem({}, null, stale);
    const campaignProgress = campaignSystem.currentProgress();
    eq(campaignProgress.factionId, 'iron-crown', '战役系统应取当前选用阵营（iron-crown），而不是旧注入对象');
    eq(campaignProgress.medals, 5, '战役系统取到最新落盘进度');
    eq(randomBattleSystem.currentProgress().factionId, 'iron-crown', '随机对战系统同样重取当前阵营');
    eq(randomBattleSystem.currentProgress().medals, 5, '随机对战系统取到最新进度');
    for (const file of ['src/systems/campaignSystem.js', 'src/systems/randomBattleSystem.js']) {
      const source = readSource(file);
      assert(/currentProgress\(\)\s*\{/.test(source), `${file} 缺少 currentProgress()`);
      assert(/selectedFactionId\(\)/.test(source) && /getSharedProgress\(\)/.test(source), `${file} currentProgress 应按 selectedFactionId/getSharedProgress 校验`);
    }
    const campaignSystemSource = readSource('src/systems/campaignSystem.js');
    assert(/campaign:start[\s\S]{0,220}this\.currentProgress\(\)/.test(campaignSystemSource), 'campaign:start 开局应通过 currentProgress() 取进度');
  });

  // 信息：运行时/界面仍从 campaign.js 读取的人族表（不算失败，供审核记录引用）
  const campaignImportReport = [];
  for (const dir of ['systems', 'world', 'adapters', 'ui', 'components']) {
    const base = join(ROOT, 'src', dir);
    if (!existsSync(base)) continue;
    const walk = (current) => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const full = join(current, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|mjs)$/.test(entry.name)) {
          const source = readFileSync(full, 'utf8');
          for (const match of source.matchAll(/^\s*import\s*\{([^}]*)\}\s*from\s*['"][^'"]*config\/campaign\.js['"]/gm)) {
            const rel = full.slice(ROOT.length + 1).split('\\').join('/');
            campaignImportReport.push(rel + ' ← ' + match[1].replace(/\s+/g, ' ').trim());
          }
        }
      }
    };
    walk(base);
  }
  console.log('\n  · 信息：仍在从 config/campaign.js 读取符号的运行时/界面模块（人工判断是否为共享规则或人族专属表）：');
  if (campaignImportReport.length === 0) console.log('    （无）');
  else campaignImportReport.forEach(line => console.log('    ' + line));
}

// =========================================================================
// B. --multi 子进程：合成第二/第三阵营
// =========================================================================
async function runChildTests() {
  const ids = reg.listFactions().map(item => item.id);
  const wildHeroes = reg.heroIdsOf('wild-clan');
  const wildUnits = reg.unitIdsOf('wild-clan', { includeWorker: false });
  const wildAllUnits = reg.unitIdsOf('wild-clan', { includeWorker: true });
  const wildCfg = reg.getFaction('wild-clan').config;
  const boneHeroes = reg.heroIdsOf('bone-legion');
  const wildHeroA = wildHeroes[0];
  const wildHeroB = wildHeroes[1];
  const wildUnitA = wildUnits[0];
  const wildTalent = wildCfg.talents[0].nodes[0].id;
  const wildRelic = wildCfg.relics[0].id;
  const ironCfgRef = reg.getFaction('iron-crown').config;
  const ironTalent = ironCfgRef.talents[0].nodes[0].id;

  section('B1. 合成阵营注册与解析（文档 16 §五.1）');
  await test('多阵营登记成功，listFactions 按 order 排序', () => {
    deepEq(ids, ['iron-crown', 'wild-clan', 'bone-legion', 'wildwood', 'magma-empire'], '注册阵营列表');
    deepEq(reg.listFactions().map(item => item.order), [1, 2, 3, 4, 5], 'order 排序');
    assert(reg.heroIdsOf('wild-clan').length >= 3, 'wild-clan 英雄枚举');
    assert(reg.unitIdsOf('wild-clan', { includeWorker: true }).includes('worker'), 'wild-clan 含 worker');
    assert(reg.heroIdsOf('bone-legion').includes('bone-lord'), 'bone-legion 英雄枚举');
  });
  await test('新阵营解析不回退铁冠：resolveHero / resolveUnit / heroIdsOf 都读本族', () => {
    eq(reg.resolveHero('wild-clan', 'guard').id, wildHeroA, 'wild-clan 查铁冠英雄 guard 应回退本族首名免费英雄，而不是铁冠 guard');
    eq(reg.resolveHero('wild-clan', 'lancer').id, wildHeroA, 'wild-clan 查铁冠卡池英雄 lancer 应回退本族首名免费英雄');
    eq(reg.resolveUnit('wild-clan', 'shield'), null, 'wild-clan 不应解析到铁冠兵种 shield');
    eq(reg.resolveUnit('wild-clan', wildUnitA).factionId, 'wild-clan', '本族兵种正常解析');
    eq(reg.resolveHero('bone-legion', 'guard').id, 'bone-lord', 'bone-legion 回退本族英雄');
    assert(!reg.heroIdsOf('wild-clan').includes('guard') && !reg.unitIdsOf('wild-clan').includes('shield'), '本族枚举不含铁冠 id');
  });

  section('B2. 新阵营存档隔离与全局层共享（文档 16 §二、§五.2）');
  await test('两族进度互不串档，全局层共享', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 50, rank: 2 }));
    svc.reloadProgress();
    let a = svc.getFactionProgress('iron-crown');
    let b = svc.getFactionProgress('wild-clan');
    eq(a.meta.materials, 50, 'iron-crown 看到全局 materials');
    eq(b.meta.materials, 50, 'wild-clan 看到同一份全局 materials（新阵营首启为空档）');
    deepEq(b.cleared, [], 'wild-clan 首启 cleared 为空');
    eq(b.medals, 0, 'wild-clan 首启 medals 为 0');
    a.medals = 11; a.cleared = [1]; a.hero = 'ranger';
    b.medals = 22; b.cleared = [1, 2]; b.hero = wildHeroA; b.meta.heroMastery[wildHeroA] = 4; b.meta.unitMastery[wildUnitA] = 9;
    prog.saveProgress(a);
    prog.saveProgress(b);
    svc.reloadProgress();
    a = svc.getFactionProgress('iron-crown');
    b = svc.getFactionProgress('wild-clan');
    eq(a.medals, 11, 'iron-crown 自己的 medals');
    deepEq(a.cleared, [1], 'iron-crown 自己的 cleared');
    eq(b.medals, 22, 'wild-clan 自己的 medals');
    deepEq(b.cleared, [1, 2], 'wild-clan 自己的 cleared');
    eq(b.hero, wildHeroA, 'wild-clan 自己的 hero');
    eq(b.meta.heroMastery[wildHeroA], 4, 'wild-clan 自己的英雄熟练');
    eq(a.meta.heroMastery[wildHeroA] || 0, 0, 'wild-clan 熟练不串到 iron-crown');
    assert(!('guard' in b.meta.heroMastery), 'iron-crown 英雄不进入 wild-clan 熟练字典');
    assert(rawGet('faction:wild-clan') && rawGet('faction:iron-crown'), '两族各有自己的存档键');
    for (const key of ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection']) {
      assert(!(key in rawGet('faction:wild-clan').meta), `wild-clan 层 meta 不应含全局字段 ${key}`);
    }
    // 全局层修改：两族都看到
    a = svc.getFactionProgress('iron-crown');
    a.meta.materials = 99;
    a.meta.rank = 4;
    a.meta.gacha.pity = 6;
    prog.saveProgress(a);
    svc.reloadProgress();
    eq(svc.getFactionProgress('wild-clan').meta.materials, 99, '全局 materials 两族共享');
    eq(svc.getFactionProgress('wild-clan').meta.rank, 4, '全局 rank 两族共享');
    eq(svc.getFactionProgress('wild-clan').meta.gacha.pity, 6, '全局 gacha 两族共享');
    // 切换阵营写 selectedFaction
    eq(svc.switchFaction('wild-clan'), 'wild-clan', 'switchFaction(wild-clan)');
    eq(svc.selectedFactionId(), 'wild-clan', 'selectedFaction');
    eq(prog.getSharedProgress().factionId, 'wild-clan', 'getSharedProgress 按当前阵营取');
    eq(prog.getSharedProgress().medals, 22, '切换后进度为该族');
    assert(rawGet('metaGlobal').selectedFaction === 'wild-clan', 'selectedFaction 落盘');
    eq(svc.switchFaction('no-such'), 'iron-crown', '未知阵营切回默认');
  });
  await test('清空旧族（iron-crown）不影响新族（wild-clan）熟练/通关；全局层保留（文档 16 §五.2）', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 21 }));
    svc.saveFactionProgress('iron-crown', { medals: 6, cleared: [1], meta: { heroMastery: { guard: 8 } } });
    svc.saveFactionProgress('wild-clan', { medals: 14, cleared: [1, 2], hero: wildHeroA, meta: { heroMastery: { [wildHeroA]: 6 }, unitMastery: { [wildUnitA]: 30 } } });
    svc.reloadProgress();
    svc.resetFaction('iron-crown');
    svc.reloadProgress();
    const iron = svc.getFactionProgress('iron-crown');
    const wild = svc.getFactionProgress('wild-clan');
    deepEq(iron.cleared, [], 'iron-crown 已清空');
    eq(iron.meta.heroMastery.guard, 0, 'iron-crown 熟练已清空');
    eq(wild.medals, 14, 'wild-clan medals 不受影响');
    deepEq(wild.cleared, [1, 2], 'wild-clan cleared 不受影响');
    eq(wild.meta.heroMastery[wildHeroA], 6, 'wild-clan 英雄熟练不受影响');
    eq(wild.meta.unitMastery[wildUnitA], 30, 'wild-clan 兵种熟练不受影响');
    eq(wild.meta.materials, 21, '全局 materials 保留');
  });

  section('B3. 新阵营白名单清洗与 meta（文档 14 §3.2、§5.2、文档 16 §二）');
  await test('wild-clan 脏档按本族白名单清洗：铁冠 id 全丢弃/映射，不写进本族字典', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 10 }));
    rawSet('faction:wild-clan', {
      version: 3, hero: 'guard', standby: 'shield', officerRole: 'weird', medals: 5,
      cleared: [0, 1, 2, 12, 13], unlocked: 99, talents: [wildTalent, ironTalent, wildTalent],
      relics: [wildRelic], threat: 1, runs: 2, bestTime: 10, lastLevel: 99,
      meta: {
        heroMastery: { guard: 5, [wildHeroA]: 3, dragon: 7 },
        unitMastery: { shield: 50, [wildUnitA]: 20, dragon: 9 },
        recruited: ['guard', wildHeroA, wildHeroA, 'dragon'],
        studies: { guard: { power: 2 }, [wildHeroA]: { power: 1, vitality: 9 } },
        blueprints: [{ id: 'iron-sword', definition: 'iron-sword', grade: 0 }],
        collection: {
          version: 1, title: '', owned: [], totals: { wins: 1 },
          levels: { 1: { wins: 1 }, 13: { wins: 2 } },
          history: [
            { runId: 'r1', levelId: 1, outcome: 'victory', hero: 'guard', seconds: 10, keepRate: 50, kills: 1, trained: 0, lost: 0, deaths: 0, medals: 0, threat: 0, sideDone: false },
            { runId: 'r2', levelId: 2, outcome: 'victory', hero: wildHeroA, seconds: 10, keepRate: 50, kills: 1, trained: 0, lost: 0, deaths: 0, medals: 0, threat: 0, sideDone: false },
            { runId: 'r3', levelId: 13, outcome: 'victory', hero: wildHeroA, seconds: 10, keepRate: 50, kills: 1, trained: 0, lost: 0, deaths: 0, medals: 0, threat: 0, sideDone: false },
          ],
        },
        threatBest: { 1: 2, 13: 5 },
        materials: 500, rank: 9, slotUpgrades: { weapon: 2, armor: 0, trinket: 0 }, gacha: { pity: 3, total: 1, history: [], ops: [] },
      },
    });
    svc.reloadProgress();
    const f = svc.loadFactionProgress('wild-clan');
    eq(f.hero, wildHeroA, '铁冠 hero guard 不写入 wild-clan，回退本族首名免费英雄');
    eq(f.standby, '', '铁冠兵种 shield 作为 standby 被丢弃');
    eq(f.officerRole, 'guard', 'officerRole 规范化');
    const wildMax = wildCfg.campaign.chapters.length;
    deepEq(f.cleared, [1, 2], 'cleared：只留 wild-clan 合法关卡（12/13 丢弃）');
    eq(f.unlocked, wildMax, 'unlocked 夹到本族最高关');
    eq(f.lastLevel, wildMax, 'lastLevel 夹到本族最高关');
    deepEq(f.talents, [wildTalent], 'talents：只留 wild-clan 天赋，铁冠天赋丢弃');
    deepEq(sorted(Object.keys(f.meta.heroMastery)), sorted(wildHeroes), 'heroMastery key = wild-clan 英雄');
    eq(f.meta.heroMastery[wildHeroA], 3, '本族熟练保留');
    assert(!('guard' in f.meta.heroMastery) && !('dragon' in f.meta.heroMastery), '铁冠/脏英雄不写入 wild-clan 熟练');
    deepEq(sorted(Object.keys(f.meta.unitMastery)), sorted(wildAllUnits), 'unitMastery key = wild-clan 兵种（含 worker）');
    assert(!('shield' in f.meta.unitMastery), '铁冠兵种不写入 wild-clan 兵种熟练');
    eq(f.meta.unitMastery[wildUnitA], 20, '本族兵种熟练保留');
    deepEq(f.meta.recruited, [wildHeroA], 'recruited：只留本族英雄并去重');
    deepEq(sorted(Object.keys(f.meta.studies)), sorted(wildHeroes), 'studies key = wild-clan 英雄');
    assert(!('guard' in f.meta.studies), '铁冠英雄不写入 wild-clan studies');
    assert(!('collection' in f.meta), 'collection 属全局层，不应留在 wild-clan 阵营层 meta（脏副本不渗入全局）');
    deepEq(f.meta.threatBest, { 1: 2 }, 'threatBest 只留 wild-clan 合法关卡 id（13 丢弃）');
    const mergedWild = svc.getFactionProgress('wild-clan');
    eq(mergedWild.meta.materials, 10, '合并视图 materials 取全局层 10，而不是脏档 500');
    deepEq(mergedWild.meta.collection.history, [], '阵营层脏 collection 副本不会进入全局 collection.history');
  });
  await test('wild-clan 本族关卡 threatBest / collection.levels / history / 英雄熟练可保存（不再被 1..9 写死）', () => {
    resetStorage();
    const p0 = svc.getFactionProgress('wild-clan');
    p0.meta.heroMastery[wildHeroA] = 7;
    p0.meta.unitMastery[wildUnitA] = 44;
    p0.talents = [wildTalent];
    p0.relics = [wildRelic];
    const wildMax = wildCfg.campaign.chapters.length;
    p0.meta.threatBest = { [wildMax]: 3 };
    p0.meta.collection.levels = { [wildMax]: { wins: 2, defeats: 1, bestSeconds: 70, bestKeep: 60, sideDone: false } };
    p0.meta.collection.history = [{ runId: 'w1', levelId: wildMax, outcome: 'victory', hero: wildHeroB, seconds: 70, keepRate: 60, kills: 4, trained: 2, lost: 0, deaths: 0, medals: 1, threat: 0, sideDone: false }];
    prog.saveProgress(p0);
    svc.reloadProgress();
    const p = svc.getFactionProgress('wild-clan');
    eq(p.meta.heroMastery[wildHeroA], 7, 'wild-clan 英雄熟练落盘');
    eq(p.meta.unitMastery[wildUnitA], 44, 'wild-clan 兵种熟练落盘');
    deepEq(p.talents, [wildTalent], 'wild-clan 天赋落盘');
    deepEq(p.relics, [wildRelic], 'wild-clan 圣物落盘');
    eq(p.meta.threatBest[String(wildMax)], 3, '末关 threatBest 不被 1..9 写死丢弃');
    eq(p.meta.collection.levels[wildMax].wins, 2, '末关 collection.levels 保留');
    eq(p.meta.collection.history.length, 1, '末关 history 保留');
    eq(p.meta.collection.history[0].hero, wildHeroB, 'history.hero 保留 wild-clan 英雄（不被强改为 iron-crown guard）');
    eq(p.meta.collection.history[0].levelId, wildMax, 'history.levelId 保留末关');
    // 不影响 iron-crown
    const other = svc.getFactionProgress('iron-crown');
    assert(!(wildHeroA in other.meta.heroMastery), 'wild-clan 熟练不串到 iron-crown');
    deepEq(other.talents, [], 'wild-clan 天赋不串到 iron-crown');
  });
  await test('卡池/成就枚举按本族：rollOne/applyResult 不产生铁冠 id', () => {
    resetStorage();
    const p = svc.getFactionProgress('wild-clan');
    const before = p.meta.unitMastery[wildUnitA] || 0;
    const result = gacha.applyResult(p, { kind: 'unitMastery', name: '兵种熟练', amount: 5, rarity: 'normal', unit: 'shield' });
    eq(result.kind, 'unitMastery', 'applyResult 返回 unitMastery');
    assert(!('shield' in p.meta.unitMastery), '铁冠兵种 shield 不应写入 wild-clan 熟练');
    eq(p.meta.unitMastery[wildUnitA], before + 5, '兵种熟练落到 wild-clan 自己的兵种');
    // rollOne 抽中英雄时同样不返回铁冠 lancer
    const p2 = svc.getFactionProgress('wild-clan');
    const roll = gacha.rollOne(p2, () => 0);
    eq(roll.kind, 'hero', 'rnd=0 必中英雄');
    assert(wildHeroes.includes(roll.hero), '抽中英雄应属于 wild-clan，实际 ' + roll.hero);
    assert(roll.hero !== 'lancer' && roll.hero !== 'guard', '不出现铁冠英雄 id');
    assert(p2.meta.recruited.every(id => wildHeroes.includes(id)), 'recruited 只含本族英雄');
  });
  await test('GACHA 保底/材料跨阵营共享且落盘（全局层）', () => {
    resetStorage();
    let p = svc.getFactionProgress('iron-crown');
    p.meta.gacha.pity = 12;
    p.meta.materials = 30;
    prog.saveProgress(p);
    svc.reloadProgress();
    const wild = svc.getFactionProgress('wild-clan');
    eq(wild.meta.gacha.pity, 12, 'wild-clan 看到共享的卡池保底');
    eq(wild.meta.materials, 30, 'wild-clan 看到共享的材料');
    wild.meta.gacha.pity = 13;
    wild.meta.materials = 31;
    prog.saveProgress(wild);
    svc.reloadProgress();
    eq(svc.getFactionProgress('iron-crown').meta.gacha.pity, 13, 'wild-clan 改保底后 iron-crown 可见');
    eq(svc.getFactionProgress('iron-crown').meta.materials, 31, 'wild-clan 改材料后 iron-crown 可见');
  });

  section('B4. 存档键动态化与旧档迁移范围（文档 16 §二）');
  await test('listSavedKeys 动态包含已存在的第二阵营；未存档阵营不进上传清单', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 3 }));
    svc.saveFactionProgress('wild-clan', { cleared: [1] });
    deepEq(svc.listSavedKeys(), ['metaGlobal', 'faction:wild-clan'], '只写 wild-clan：只含全局 + wild-clan');
    rawSet('faction:ghost-clan', { cleared: [1] });
    deepEq(svc.listSavedKeys(), ['metaGlobal', 'faction:wild-clan'], '未注册/未存档阵营不进清单');
    deepEq(svc.listKnownProgressKeys(), ['metaGlobal', 'faction:iron-crown', 'faction:wild-clan', 'faction:bone-legion', 'faction:wildwood', 'faction:magma-empire'], '已知键 = 全局 + 全部已注册阵营');
    svc.saveFactionProgress('bone-legion', { cleared: [1] });
    deepEq(svc.listSavedKeys(), ['metaGlobal', 'faction:wild-clan', 'faction:bone-legion'], '第三阵营写入后动态出现');
  });
  await test('旧 campaignSave 只迁入默认阵营；先读新阵营不会触发迁移/写入', () => {
    resetStorage();
    rawSet('campaignSave', { version: 2, hero: 'guard', cleared: [1, 2], unlocked: 3, medals: 9, tutorialDone: true, meta: { materials: 33, rank: 1, heroMastery: { guard: 3, [wildHeroA]: 9 }, recruited: ['guard', wildHeroA], materials: 33 } });
    const wild = svc.getFactionProgress('wild-clan');
    deepEq(wild.cleared, [], '先读 wild-clan：不迁移旧档');
    eq(wild.medals, 0, 'wild-clan 首启为空档');
    eq(rawGet('faction:wild-clan'), null, 'wild-clan 未被写入旧档数据');
    eq(rawGet('metaGlobal'), null, '读新阵营不应触发默认阵营迁移');
    const iron = svc.getFactionProgress('iron-crown');
    eq(iron.medals, 9, '随后读默认阵营触发迁移');
    eq(iron.meta.materials, 33, '迁移的全局材料');
    deepEq(iron.cleared, [1, 2], '迁移的 cleared');
    assert(!(wildHeroA in iron.meta.heroMastery), '旧档里的 wild-clan 英雄不进入 iron-crown 熟练');
    eq(iron.meta.heroMastery.guard, 3, '旧档里的 iron-crown 英雄熟练保留');
    eq(rawGet('faction:wild-clan'), null, '迁移后 wild-clan 仍为空档键');
    eq(rawGet('faction:iron-crown').medals, 9, '迁移落入默认阵营键');
    eq(rawGet('metaGlobal').materials, 33, '迁移的全局层写入 metaGlobal');
  });
  await test('importProgressBackup 落到当前选用阵营；全局字段经 saveProgress 写回 metaGlobal，阵营层仍清洗', () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 33 }));
    svc.reloadProgress();
    eq(svc.switchFaction('wild-clan'), 'wild-clan', '切到 wild-clan');
    const result = prog.importProgressBackup({
      version: 2, cleared: [1, 2, 13], unlocked: 2, medals: 4, hero: 'guard', standby: 'shield',
      talents: [wildTalent, ironTalent], relics: [wildRelic],
      meta: {
        heroMastery: { guard: 5, [wildHeroA]: 2 }, unitMastery: { shield: 10, [wildUnitA]: 6 },
        recruited: ['guard', wildHeroA], materials: 500, rank: 9,
        slotUpgrades: { weapon: 4, armor: 4, trinket: 4 }, gacha: { pity: 8, total: 5, history: [], ops: [] },
        collection: { totals: { wins: 9 } },
      },
    });
    eq(result.ok, true, '合法备份导入成功');
    svc.reloadProgress();
    const p = svc.getFactionProgress('wild-clan');
    eq(p.medals, 4, 'medals 写入 wild-clan');
    deepEq(p.cleared, [1, 2], 'cleared 按 wild-clan 关卡裁剪（13 丢弃）');
    eq(p.hero, wildHeroA, '铁冠 guard 不落为 wild-clan 出战英雄，回退本族默认');
    eq(p.standby, '', '铁冠兵种作为 standby 被丢弃');
    deepEq(p.talents, [wildTalent], '天赋按 wild-clan 白名单');
    deepEq(sorted(Object.keys(p.meta.heroMastery)), sorted(wildHeroes), 'heroMastery 只含本族英雄');
    assert(!('guard' in p.meta.heroMastery) && !('shield' in p.meta.unitMastery), '铁冠 id 不进入 wild-clan 存档');
    deepEq(p.meta.recruited, [wildHeroA], 'recruited 清洗');
    eq(p.meta.materials, 500, '备份里的全局 materials 经 saveProgress 写回 metaGlobal（导入即恢复全局层）');
    eq(p.meta.rank, 9, '备份里的全局 rank 写回 metaGlobal');
    eq(p.meta.slotUpgrades.weapon, 4, '备份里的 slotUpgrades 写回 metaGlobal');
    eq(p.meta.gacha.pity, 8, '备份里的 gacha 写回 metaGlobal');
    eq(p.meta.collection.totals.wins, 9, '备份里的 collection 写回 metaGlobal');
    eq(rawGet('metaGlobal').materials, 500, 'metaGlobal 落盘 materials');
    for (const key of ['materials', 'rank', 'slotUpgrades', 'gacha', 'collection']) assert(!(key in rawGet('faction:wild-clan').meta), `导入后 wild-clan 层不应含全局字段 ${key}`);
    eq(svc.switchFaction('iron-crown'), 'iron-crown', '切回 iron-crown');
    deepEq(svc.getFactionProgress('iron-crown').cleared, [], '导入 wild-clan 不影响 iron-crown');
  });

  section('B5. 云存档多阵营：动态键 + 新设备恢复第二阵营');
  await test('上传包含两个已存档阵营；新设备恢复后 wild-clan 独立数据完整', async () => {
    resetStorage();
    svc.saveGlobalMeta(makeGlobal({ materials: 64, rank: 3 }));
    svc.saveFactionProgress('iron-crown', { cleared: [1], medals: 3, hero: 'guard' });
    svc.saveFactionProgress('wild-clan', { cleared: [1, 2], medals: 8, hero: wildHeroA, meta: { heroMastery: { [wildHeroA]: 5 } } });
    const localArchive = new Map();
    const mockBridge = {
      available: () => true,
      login: async () => ({ ok: true, uid: 'u-multi', name: '多族测试', avatar: '' }),
      checkSession: async () => ({ ok: true }),
      load: async (key) => (localArchive.has(key) ? { ok: true, data: localArchive.get(key) } : { ok: true, data: null }),
      save: async (key, text) => { localArchive.set(key, text); return { ok: true }; },
    };
    window.__PM_CLOUD_SAVE_BRIDGE__ = mockBridge;
    const boot = await cloud.initCloudSave({ timeoutMs: 2000 });
    assert(boot && boot.reason === 'anonymous', 'init 应 anonymous 降级');
    const login = await cloud.loginCloud();
    assert(login.ok === true, 'loginCloud 成功');
    const raw = localArchive.get('auto_save');
    assert(typeof raw === 'string', '自动上传 payload 存在');
    const payload = JSON.parse(raw);
    const keys = Object.keys(payload.data);
    assert(keys.includes('metaGlobal') && keys.includes('faction:iron-crown') && keys.includes('faction:wild-clan'), 'payload 应含全局 + 两个已存档阵营键，实际：' + format(keys));
    assert(!keys.includes('faction:bone-legion'), '未存档的已注册阵营不应上传');
    eq(JSON.parse(payload.data['faction:wild-clan']).medals, 8, 'payload 中 wild-clan 内容');
    // 新设备
    mem.clear();
    svc.reloadProgress();
    const restored = await cloud.restoreCloud();
    assert(restored.ok === true && restored.restored === true, 'restoreCloud 应恢复');
    assert(rawGet('faction:wild-clan') !== null, '新设备应恢复第二阵营键 faction:wild-clan');
    assert(rawGet('faction:iron-crown') !== null, '新设备应恢复默认阵营键');
    eq(rawGet('faction:bone-legion'), null, '未在云端/本地的 bone-legion 不应凭空创建');
    const wild = svc.getFactionProgress('wild-clan');
    deepEq(wild.cleared, [1, 2], '恢复后 wild-clan cleared');
    eq(wild.medals, 8, '恢复后 wild-clan medals');
    eq(wild.meta.heroMastery[wildHeroA], 5, '恢复后 wild-clan 英雄熟练');
    eq(wild.meta.materials, 64, '恢复后全局 materials');
    eq(svc.getFactionProgress('iron-crown').medals, 3, '恢复后 iron-crown medals');
    eq(svc.getFactionProgress('iron-crown').meta.rank, 3, '恢复后全局 rank');
  });

  section('B6. 运行时回归：多族 rosterKill 与切族后的系统进度（P0-4 / P0-5）');
  await test('rosterKill 按当前阵营枚举兵种：wild-clan 击杀计本族、铁冠兵种不计（P0-4 多族侧）', () => {
    const makeWorld = (factionId) => ({
      roster: { kills: 0, unitKills: {}, xp: 0, level: 1, entries: {}, usedHeroes: [] },
      faction: { id: factionId }, bonus: {}, hero: {}, levelId: 1,
    });
    const w = makeWorld('wild-clan');
    roster.rosterKill(w, { rosterRewarded: false, kind: 'grunt', x: 0, y: 0 }, { kind: wildUnitA });
    eq(w.roster.kills, 1, 'wild-clan 击杀计数');
    eq(w.roster.unitKills[wildUnitA], 1, 'wild-clan 自己的兵种计入 unitKills');
    assert(!('shield' in w.roster.unitKills), '铁冠兵种 shield 不应计入 wild-clan unitKills');
    w.roster.xp = 0; // 避免第二次击杀触发升级进入 refreshHero（本用例只验证兵种枚举，不构造整支队伍）
    roster.rosterKill(w, { rosterRewarded: false, kind: 'grunt', x: 0, y: 0 }, { kind: 'shield' });
    eq(w.roster.kills, 2, '铁冠兵种击杀仍计入击杀数');
    assert(!('shield' in w.roster.unitKills), '铁冠兵种仍不进入 wild-clan unitKills');
  });
  await test('切族后 CampaignSystem / RandomBattleSystem.currentProgress 取新族进度，不沿用旧族（P0-5）', () => {
    resetStorage();
    svc.saveFactionProgress('iron-crown', { medals: 3, cleared: [1] });
    svc.saveFactionProgress('wild-clan', { medals: 9, cleared: [1, 2], hero: wildHeroA });
    svc.reloadProgress();
    eq(svc.switchFaction('iron-crown'), 'iron-crown', '先切到 iron-crown');
    svc.reloadProgress();
    const injected = prog.getSharedProgress();
    const campaignSystem = new CampaignSystem({}, null, null, injected);
    const randomBattleSystem = new RandomBattleSystem({}, null, injected);
    eq(campaignSystem.currentProgress(), injected, '同阵营时沿用注入对象（配合 syncProgressInPlace）');
    eq(campaignSystem.currentProgress().medals, 3, 'iron-crown 进度');
    eq(svc.switchFaction('wild-clan'), 'wild-clan', '切到 wild-clan');
    svc.reloadProgress();
    // 直接调用 currentProgress 模拟开局：系统持有的 injected 仍是 iron-crown，必须换成 wild-clan
    const campaignProgress = campaignSystem.currentProgress();
    eq(campaignProgress.factionId, 'wild-clan', '战役系统切族后应取 wild-clan 进度');
    eq(campaignProgress.medals, 9, '战役系统取到新族 medals');
    deepEq(campaignProgress.cleared, [1, 2], '战役系统取到新族 cleared');
    const randomProgress = randomBattleSystem.currentProgress();
    eq(randomProgress.factionId, 'wild-clan', '随机对战系统切族后应取 wild-clan 进度');
    eq(randomProgress.medals, 9, '随机对战系统取到新族 medals');
    eq(svc.switchFaction('iron-crown'), 'iron-crown', '切回 iron-crown');
    svc.reloadProgress();
    eq(campaignSystem.currentProgress().factionId, 'iron-crown', '切回后系统再次取 iron-crown');
    eq(campaignSystem.currentProgress().medals, 3, '切回后进度正确');
    eq(randomBattleSystem.currentProgress().factionId, 'iron-crown', '随机对战切回后正确');
  });
  await test('演练配置解析在新阵营取本族当前英雄（wild-clan，不回退铁冠 guard）', () => {
    const base = { skillCooldowns: [8, 16, 24], heroHealth: 200, heroSpeed: 110, heroAttack: 20, heroAttackRange: 90, heroAttackInterval: 1, shieldDamage: 30, heroRespawnSeconds: 5, shieldStun: 1, heroAttackDuration: 0.3, beastHealth: 60, beastAttackRange: 40 };
    const wildWorld = createDrillWorld(heroEffectiveConfig(base, wildHeroA, {}, 'wild-clan'));
    eq(wildWorld.hero.id, wildHeroA, 'wild-clan 演练英雄 id');
    eq(wildWorld.hero.primarySkill.kind, 'shield', 'wild-clan 主动技（合成配置）');
    eq(wildWorld.hero.skill2.kind, 'guarding-stance', 'wild-clan 二技能（合成配置）');
    eq(wildWorld.hero.skill3.kind, 'iron-quake', 'wild-clan 三技能（合成配置）');
    assert(wildWorld.hero.id !== 'guard', '演练不应固定回退铁冠 guard');
    const fallbackWorld = createDrillWorld(heroEffectiveConfig(base, 'no-such-hero', {}, 'wild-clan'));
    eq(fallbackWorld.hero.id, wildHeroA, '未知英雄回退 wild-clan 本族首名免费英雄');
  });
}

// =========================================================================
// C. 入口
// =========================================================================
if (CHILD) {
  await runChildTests();
  printSummary();
  console.log('__MULTI_SUMMARY__' + JSON.stringify({ pass: state.pass, fail: state.fail, warn: state.warn, failed: state.failed }));
  process.exit(state.fail > 0 ? 1 : 0);
}

await runParentTests();

// 子进程：注入两个合成阵营
const childEnv = Object.assign({}, process.env, {
  FACTION_FOUNDATION_SYNTHETIC: JSON.stringify([]),
});
const childScript = fileURLToPath(import.meta.url);
const registerModule = pathToFileURL(join(HERE, 'faction-foundation-test-register.mjs')).href;
console.log('\n## B. 合成第二/第三阵营（子进程：内存注入 FACTION_REGISTRY）');
const childRun = spawnSync(process.execPath, ['--import', registerModule, childScript, '--multi'], {
  cwd: ROOT, env: childEnv, encoding: 'utf8', timeout: 180000,
});
const childStdout = String(childRun.stdout || '');
for (const line of childStdout.split(/\r?\n/)) {
  if (!line.startsWith('__MULTI_SUMMARY__')) console.log(line);
}
if (childRun.stderr) process.stderr.write(childRun.stderr);
const summaryLine = childStdout.split(/\r?\n/).find(line => line.startsWith('__MULTI_SUMMARY__'));
if (summaryLine) {
  const childSummary = JSON.parse(summaryLine.slice('__MULTI_SUMMARY__'.length));
  state.pass += childSummary.pass || 0;
  state.fail += childSummary.fail || 0;
  state.warn += childSummary.warn || 0;
  (childSummary.failed || []).forEach(item => state.failed.push({ name: '[multi] ' + item.name, message: item.message }));
  if (childRun.status !== 0 && !(childSummary.fail > 0)) {
    state.fail += 1;
    state.failed.push({ name: '[multi] 子进程退出码', message: 'exit=' + childRun.status });
  }
} else {
  state.fail += 1;
  state.failed.push({ name: '[multi] 子进程未产出结果', message: childRun.error ? String(childRun.error.message || childRun.error) : 'exit=' + childRun.status + ' stderr=' + String(childRun.stderr || '').slice(0, 800) });
}

printSummary();
console.log('\n提示：本次测试未修改产品源码；合成阵营仅存在于子进程内存。');
process.exit(state.fail > 0 ? 1 : 0);
