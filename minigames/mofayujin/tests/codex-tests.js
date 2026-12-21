// @ts-check
/** Export-only pure rule suite. No Node imports, DOM, IO, SDK or import-time run.
 * Host passes the actual loaded catalog, including data/rooms.json:
 * await runCodexTests(catalog) -> {ok,total,passed,failed,results}.
 * Fixtures represent test histories only; production never enumerates discovery.
 * This development task writes the tests but deliberately does not execute them.
 */
import { buildCodexCatalog, codexCount, discover, discoverProfile, CODEX_THRESHOLDS } from '../src/systems/codex/index.js';
import { createProfile, deriveCodex, deriveHome, deriveHero, validateProfile, BUILDINGS, HEROES, MODULES } from '../src/systems/home/index.js';
import { unlocked } from '../src/systems/rogue/support.js';
import { applicableRelic, draftRelics } from '../src/systems/rogue/relic-pool.js';
import { validateCatalog, createCatalog, loadCatalog, DONATION_RELIC_IDS } from '../src/config/emberCatalog.js';

const clone = value => JSON.parse(JSON.stringify(value));
const assert = (condition, message = '断言不成立') => { if (!condition) throw new Error(message); };
const equal = (a, b, message = '值不相等') => assert(JSON.stringify(a) === JSON.stringify(b), `${message}：${JSON.stringify(a)} / ${JSON.stringify(b)}`);
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const COUNTS = { affix: 16, relic: 32, enemy: 10, incident: 9, roomEvent: 18, chest: 5, merchant: 5, trap: 6,
  treasure: 6, blueprint: 3, point: 5, hero: 3, module: 3, building: 7, tower: 6 };

/** All fixtures reference real entries which are reachable without gated content.
 * @param {any} catalog @returns {Array<[string,()=>void|Promise<void>]>} */
export function codexTests(catalog) {
  const registry = buildCodexCatalog(catalog);
  const independent = registry.entries.filter(entry => !['codex', 'donation'].includes(entry.unlock?.kind));
  const seenAt = n => independent.slice(0, n).map(entry => entry.key);
  const runAt = n => ({ seed: 'codex-rule-fixture', depth: 3, tutorial: false, affixes: [], relics: [],
    towers: [{ kind: 'arrow' }], collectors: [{ hp: 100 }], seen: [],
    profileSnapshot: { progress: { runs: 3, seen: seenAt(n), relicUnlocks: [], affixHistory: [] } }, codexCatalog: catalog });
  const gatePool = (run, table) => catalog[table].filter(entry => unlocked(run, entry)).map(entry => entry.id);
  return [
    ['目录103项、15分类且canonical键无重复', () => {
      assert(registry.total >= 70); equal(registry.total, 134);
      equal(Object.fromEntries(registry.categories.map(c => [c.id, c.total])), COUNTS);
      equal(new Set(registry.entries.map(e => e.key)).size, registry.total);
      equal(Object.keys(registry.byKey).length, registry.total);
      assert(Object.getPrototypeOf(registry.byKey) === Object.prototype, 'byKey必须普通对象');
      assert(registry.entries.every(e => e.id && e.key === `${e.category}:${e.id}` && e.name && e.assetId && e.description));
      equal(registry.entries.filter(e => e.category === 'tower').length, catalog.towers.length, '塔按种类，不按等级计数');
    }],
    ['每个条目都能追溯实际表或唯一HOME定义', () => {
      const source = { towers: catalog.towers, points: catalog.points, affixes: catalog.affixes, relics: catalog.relics,
        incidents: catalog.incidents, 'balance.enemies': catalog.balance.enemies,
        'rooms.events': catalog.rooms.events, 'rooms.chests': catalog.rooms.chests,
        'rooms.merchants': catalog.rooms.merchants, 'rooms.traps': catalog.rooms.traps,
        'HOME.BUILDINGS': BUILDINGS, 'HOME.HEROES': HEROES, 'HOME.MODULES': MODULES };
      const objectReferences = new Set();
      for (const entry of registry.entries) {
        const row = source[entry.sourceTable]?.[entry.sourceIndex];
        assert(row, `缺真实源：${entry.key}`);
        if (entry.category === 'treasure') assert((row.reward?.treasures || []).includes(entry.id), `宝物无真实奖励：${entry.key}`);
        else if (entry.category === 'blueprint') assert([...(row.reward?.blueprints || []), ...(row.blueprintPool || [])].includes(entry.id), `图纸无真实来源：${entry.key}`);
        else {
          equal(row.id || row.kind, entry.id, `源ID：${entry.key}`);
          assert(!objectReferences.has(row), `同一配置对象不能重复凑数：${entry.key}`); objectReferences.add(row);
        }
      }
      equal(registry.entries.filter(e => e.category === 'treasure').map(e => e.id).sort(), Object.keys(catalog.rooms.treasureSlots).sort());
      assert(!registry.byKey['treasure:crystal_cache'] && !registry.byKey['tower:arrow_lv2'], '不为随机实例或塔等级造条目');
    }],
    ['目录缓存复用、后附rooms可刷新、读取不改配置', () => {
      const before = JSON.stringify(catalog); assert(buildCodexCatalog(catalog) === registry);
      const partial = { ...catalog }; delete partial.rooms;
      const first = buildCodexCatalog(partial); partial.rooms = catalog.rooms;
      const second = buildCodexCatalog(partial);
      assert(first !== second && second.total === 134);
      assert(buildCodexCatalog(second) === second, '目录本身可作为计数入参');
      equal(JSON.stringify(catalog), before);
    }],
    ['裸ID与canonical去重、未知不计且不删除', () => {
      const seen = ['iron_wall', 'affix:iron_wall', 'sharpened_arrow', 'relic:sharpened_arrow',
        'enemy:bone_walker', 'bone_walker', 'unknown-old-id', 'affix:unknown', 'constructor', '__proto__'];
      const before = JSON.stringify(seen);
      equal(codexCount(seen, catalog), 3); equal(codexCount(seen, registry), 3);
      equal(codexCount(seen), 2, '无目录只认已知历史词缀遗物');
      equal(codexCount(['affix:fake', ...Array.from({ length: 80 }, (_, i) => `old_${i}`)], catalog), 0);
      equal(JSON.stringify(seen), before);
    }],
    ['发现仅追加合法run.seen，重复幂等、拒绝原子', () => {
      const run = { seen: ['unknown-old-id', 'iron_wall'], profileSnapshot: freeze(createProfile()), temporary: { metal: 7 }, depth: 2 };
      const before = JSON.stringify(run);
      equal(discover(run, 'affix', 'iron_wall', catalog), { ok: true, key: 'affix:iron_wall', newlySeen: false });
      equal(JSON.stringify(run), before);
      equal(discover(run, 'enemy', 'bone_walker', catalog), { ok: true, key: 'enemy:bone_walker', newlySeen: true });
      equal(discover(run, 'enemy', 'bone_walker', catalog).newlySeen, false);
      equal(run.seen, ['unknown-old-id', 'iron_wall', 'enemy:bone_walker']); equal(run.temporary, { metal: 7 });
      for (const [category, id] of [['enemy', 'not-configured'], ['enemy', 'enemy:bone_walker'], ['unknown', 'iron_wall'], ['tower', 'arrow_lv2'], ['treasure', 'random-instance-123']]) {
        const snapshot = JSON.stringify(run); assert(!discover(run, category, id, catalog).ok); equal(JSON.stringify(run), snapshot);
      }
      const bad = { seen: 'invalid', other: 1 }; const badBefore = JSON.stringify(bad);
      assert(!discover(bad, 'enemy', 'bone_walker', catalog).ok); equal(JSON.stringify(bad), badBefore);
      const empty = {}; assert(!discover(empty, 'enemy', 'bad', catalog).ok); equal(empty, {});
    }],
    ['discoverProfile深克隆且只写发现，保留未知历史与版本', () => {
      const profile = createProfile(); profile.progress.seen = ['unknown-old-id', 'sharpened_arrow'];
      const before = JSON.stringify(profile), home = deriveHome(profile), hero = deriveHero(profile);
      const next = discoverProfile(freeze(profile), 'building', 'workshop', catalog);
      assert(next !== profile && next.progress !== profile.progress && next.materials !== profile.materials);
      equal(next.progress.seen, ['unknown-old-id', 'sharpened_arrow', 'building:workshop']);
      equal(deriveHome(next), home); equal(deriveHero(next), hero); equal(next.revision, profile.revision);
      equal(next.progress.relicUnlocks, []); assert(validateProfile(next).ok);
      equal(JSON.stringify(profile), before);
      equal(discoverProfile(next, 'building', 'workshop', catalog), next);
      equal(discoverProfile(next, 'building', 'unknown', catalog), next, '未知条目返回等值档案，而非null或部分扣费');
    }],
    ['9/10/24/25/44/45/69/70每一处精确门槛', () => {
      assert(independent.length >= 70, '70条不得依赖70档内容才能达到');
      for (const count of [9, 10, 24, 25, 44, 45, 69, 70]) {
        const profile = createProfile(); profile.progress.seen = seenAt(count);
        const before = JSON.stringify(profile), view = deriveCodex(freeze(profile), catalog);
        equal(view.count, count); equal(view.reached, CODEX_THRESHOLDS.filter(n => n <= count));
        equal(view.nextThreshold, CODEX_THRESHOLDS.find(n => n > count) ?? null);
        assert(view.milestones.every(m => m.enabled && m.reached === (count >= m.count) && m.unlocked === (count >= m.count)));
        for (const table of ['affixes', 'relics']) for (const entry of catalog[table]) if (entry.unlock?.kind === 'codex') {
          equal(unlocked(runAt(count), entry), count >= entry.unlock.count, `${entry.id}门槛${count}`);
        }
        equal(JSON.stringify(profile), before);
      }
    }],
    ['45/70真实扩下一趟池且donation四件排它', () => {
      for (const [threshold, affix, relic] of [[45, 'mirror', 'extra_collector'], [70, 'reflux', 'deep_vein']]) {
        const before = runAt(threshold - 1), after = runAt(threshold);
        equal(gatePool(after, 'affixes').filter(id => !gatePool(before, 'affixes').includes(id)), [affix]);
        equal(gatePool(after, 'relics').filter(id => !gatePool(before, 'relics').includes(id)), [relic]);
        assert(!applicableRelic(before, catalog.relics.find(row => row.id === relic)));
        assert(applicableRelic(after, catalog.relics.find(row => row.id === relic)));
      }
      const run = runAt(70); run.profileSnapshot.progress.seen = registry.entries.map(entry => entry.key);
      for (const id of DONATION_RELIC_IDS) {
        const entry = catalog.relics.find(row => row.id === id);
        equal(entry.unlock, { kind: 'donation', id }); assert(!unlocked(run, entry));
        run.profileSnapshot.progress.affixUnlocks = [id]; assert(!unlocked(run, entry), '不能拿词缀解锁冒充捐献');
        run.profileSnapshot.progress.relicUnlocks = [id]; assert(unlocked(run, entry)); run.profileSnapshot.progress.relicUnlocks = [];
      }
    }],
    ['本趟发现不能越过出发快照门槛', () => {
      for (const threshold of CODEX_THRESHOLDS) {
        const run = runAt(threshold - 1);
        run.seen = seenAt(70);
        for (const entry of [...catalog.affixes, ...catalog.relics].filter(row => row.unlock?.count === threshold)) assert(!unlocked(run, entry));
        run.profile = { progress: { seen: seenAt(70) } }; // Even a later outer profile cannot change the departure pool.
        for (const entry of [...catalog.affixes, ...catalog.relics].filter(row => row.unlock?.count === threshold)) assert(!unlocked(run, entry));
      }
    }],
    ['新手3温和词缀、6简单遗物与基本反制足量', () => {
      const run = runAt(0); run.tutorial = true; run.profileSnapshot.progress.runs = 0;
      equal(catalog.affixes.filter(e => e.tutorial && unlocked(run, e)).map(e => e.id).sort(), ['gale', 'iron_wall', 'long_night']);
      equal(catalog.relics.filter(e => applicableRelic(run, e)).length, 6);
      assert(catalog.relics.filter(e => e.tutorial).every(e => e.unlock.kind === 'initial' && e.effects.every(effect => effect.op === 'mul')));
      assert(draftRelics(run, catalog, 0).ok);
      run.collectors = []; assert(draftRelics(run, catalog, 1).ok, '无采集点仍有4件通用新手遗物');
      const standard = runAt(0);
      equal(gatePool(standard, 'affixes').length, 11); equal(gatePool(standard, 'relics').length, 26);
      for (const id of ['breach_shard', 'blast_compass', 'repair_sigil', 'safety_knot', 'pocket_fold']) assert(gatePool(standard, 'relics').includes(id));
      assert(draftRelics(standard, catalog, 0, 0, 'rare').ok, '事件稀有三选一的初始池仍足够');
    }],
    ['查看全目录不自动发现、不增加永久战斗数值', () => {
      const profile = createProfile(), run = runAt(0);
      const before = JSON.stringify(profile), beforeRun = JSON.stringify(run), home = deriveHome(profile), hero = deriveHero(profile);
      for (let n = 0; n < 3; n++) {
        const view = deriveCodex(profile, catalog); view.entries.forEach(entry => { assert(entry.key && !entry.discovered); });
        equal(view.total, 134); equal(view.count, 0); equal(view.unlockedAffixes, []); equal(view.unlockedRelics, []);
        buildCodexCatalog(catalog).entries.forEach(entry => assert(entry.sourceTable));
      }
      equal(JSON.stringify(profile), before); equal(JSON.stringify(run), beforeRun);
      const fullySeen = clone(profile); fullySeen.progress.seen = registry.entries.map(e => e.key);
      equal(deriveHome(fullySeen), home); equal(deriveHero(fullySeen), hero);
      assert(!gatePool(run, 'affixes').includes('mirror'));
    }],
    ['配置校验接受45/70与旧六表，拒绝错误门槛及圣所改免费', () => {
      assert(validateCatalog(catalog).ok);
      const six = clone(catalog); delete six.rooms; assert(validateCatalog(six).ok);
      assert(!Object.prototype.hasOwnProperty.call(createCatalog(six), 'rooms'));
      const full = createCatalog(clone(catalog)); assert(Object.isFrozen(full.rooms) && Object.isFrozen(full.rooms.events[0]));
      for (const mutate of [c => { c.affixes.find(e => e.id === 'mirror').unlock.count = 42; },
        c => { c.relics.find(e => e.id === 'deep_vein').unlock.count = 69; },
        c => { c.relics.find(e => e.id === 'ember_crown').unlock = { kind: 'codex', count: 70 }; },
        c => { c.relics.find(e => e.tutorial).unlock = { kind: 'codex', count: 10 }; }]) {
        const invalid = clone(catalog); mutate(invalid); assert(!validateCatalog(invalid).ok);
      }
    }],
    ['loader只读加载并冻结rooms，不丢原六字段', async () => {
      const requests = [];
      const loaded = await loadCatalog(async url => {
        const match = String(url).match(/data\/([a-z]+)\.json(?:\?.*)?$/);
        assert(match, `非数据表请求：${url}`); const key = match[1]; requests.push(key);
        return { ok: true, status: 200, json: async () => clone(catalog[key]) };
      });
      equal(requests.sort(), ['affixes', 'balance', 'incidents', 'points', 'relics', 'rooms', 'towers']);
      equal(loaded.rooms, catalog.rooms); assert(Object.isFrozen(loaded.rooms)); equal(buildCodexCatalog(loaded).total, 134);
    }],
  ];
}

/** Host explicitly runs this; importing does not execute any case.
 * @param {any} catalog @returns {Promise<any>} */
export async function runCodexTests(catalog) {
  const results = [];
  for (const [name, execute] of codexTests(catalog)) {
    try { await execute(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, message: error instanceof Error ? error.message : String(error) }); }
  }
  const failed = results.filter(item => !item.ok).length;
  return { ok: failed === 0, total: results.length, passed: results.length - failed, failed, results };
}
