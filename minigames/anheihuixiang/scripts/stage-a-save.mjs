// 隔离内存存储：绝不读取开发机器或浏览器的真实角色。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cfg = JSON.parse(readFileSync(new URL('../src/config/game.json', import.meta.url), 'utf8'));
globalThis.window = { __PROJECT_ID__: 'test', __PM_PROJECT_CONFIGS__: { 'src/config/game.json': cfg } };
const entries = new Map();
let failWrite, failRead;
globalThis.localStorage = {
    get length() { return entries.size; },
    key: i => [...entries.keys()][i],
    getItem(key) {
        if (failRead) throw new Error('unavailable');
        return entries.get(key) ?? null;
    },
    setItem(key, value) {
        if (key.endsWith(`:${failWrite}`)) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
        entries.set(key, String(value));
    },
    removeItem: key => entries.delete(key),
};
const { WorldSystem, createInitialWorld } = await import('../src/game/world.js');
const { createProfile } = await import('../src/game/player.js');
const { loadLocalSlots, MIGRATION_BACKUP, CLOUD_BACKUP } = await import('../src/game/saveMigration.js');
const { saveRunCheckpoint, loadRunCheckpoint } = await import('../src/game/runCheckpoint.js');
const { normalizeCloudPayload } = await import('../src/game/worldSaveCore.js');
const { SAVE_KEY, SAVE_SLOTS_KEY: key } = await import('../src/game/worldUtils.js');
const { readRawSave: raw, writeRawSave: put, listCorruptBackupKeys } = await import('../src/core/save.js');
const read = () => JSON.parse(raw(key));
const checkpoint = () => saveRunCheckpoint(0, { seed: 42, depth: 6 });
async function boot() {
    const s = new WorldSystem();
    s.world = createInitialWorld();
    s.events = { emit() {} };
    s.store = { mutate() {} };
    s.state = { is: n => n === 'menu', setState() {} };
    await s.loadSavedProfile();
    return s;
}
const hero = createProfile('paladin');
Object.assign(hero, {
    level: 19, maxDepth: 14, gold: 1853, stash: [createProfile('druid').equipment.weapon],
    worldstone: { cycles: 2, bestDepth: 32, dryKills: 3 },
});
hero.settings.autoCloudUpload = false;
hero.blessingCodex.bestRun = { depth: 12, blessings: 4, resonances: [] };
const current = { version: 3, activeSlot: 0, savedAt: 123, slots: [hero, createProfile('sorceress')],
    sharedStash: [createProfile('druid').equipment.armor] };
const old = structuredClone(current);
old.version = 2;
old.slots[0].version = 6;
const legacy = JSON.stringify(old, null, 2);
const partial = { version: 3, slots: [{ classId: 'druid', version: 7, level: 8 }] };
function verify(s) {
    const p = s.savedProfile;
    for (const field of ['classId', 'level', 'gold', 'maxDepth', 'worldstone', 'createdAt']) {
        assert.deepEqual(p[field], hero[field], field);
    }
    assert.equal(p.equipment.weapon.id, hero.equipment.weapon.id);
    assert.equal(p.stash[0].id, hero.stash[0].id);
    assert.equal(s.sharedStash[0].id, current.sharedStash[0].id);
    assert.equal(p.blessingCodex.bestRun.blessings, 4);
    assert.equal(p.settings.autoCloudUpload, false);
    assert.equal(s.localSavedAt, 123);
}
put(key, JSON.stringify(current));
verify(await boot());
assert.equal(raw(MIGRATION_BACKUP), null);
put(key, legacy);
let backedUp = false;
const thrown = await loadLocalSlots(() => {
    backedUp = raw(MIGRATION_BACKUP) === legacy;
    throw new Error('migration fault');
});
assert.ok(backedUp);
assert.equal(thrown.reason, 'migration_failed');
assert.equal(raw(key), legacy);
for (failWrite of [key, MIGRATION_BACKUP]) {
    const s = await boot();
    assert.ok(s.saveBlocked);
    assert.match(s.world.meta.saveNotice, /已满/);
    assert.equal(s.saveSlots(true).ok, false);
    assert.equal(raw(key), legacy);
}
failWrite = null;
const concurrent = await loadLocalSlots(payload => {
    put(key, JSON.stringify(current));
    return normalizeCloudPayload(payload);
});
assert.equal(concurrent.reason, 'save_changed');
assert.deepEqual(read(), current);
put(key, legacy);
verify(await boot());
assert.equal(read().version, 3);
assert.equal(read().slots[0].version, 7);
verify(await boot());
assert.equal(raw(MIGRATION_BACKUP), legacy);
put(key, JSON.stringify(partial));
const repaired = await boot();
for (const field of ['quest', 'settings', 'worldstone', 'blessingCodex', 'skillBranches', 'stackInventory']) {
    assert.ok(repaired.savedProfile[field], field);
}
assert.equal(repaired.savedProfile.level, 8);
assert.deepEqual(repaired.sharedStash, []);
assert.equal((await loadLocalSlots()).migrated, false);
console.log('PASS 当前/旧版/缺字段、备份先行、抛错/配额/并发回滚、重复启动');

for (const foreign of [false, true]) {
    entries.clear();
    const single = JSON.stringify(old.slots[0]);
    if (foreign) entries.set(`pm:previous:${SAVE_KEY}`, single);
    else put(SAVE_KEY, single);
    const s = await boot();
    assert.equal(s.savedProfiles[0].classId, 'paladin');
    assert.equal(s.savedProfiles.filter(Boolean).length, 1);
    assert.equal(raw(MIGRATION_BACKUP), single);
    if (foreign) assert.equal(entries.get(`pm:previous:${SAVE_KEY}`), single);
}
failRead = true;
assert.ok((await boot()).saveBlocked);
failRead = false;
for (const bad of [{ ...current, version: 4 }, { slots: [{ classId: 'future' }] }, { slots: [false] }]) {
    put(key, JSON.stringify(bad));
    assert.ok((await boot()).saveBlocked);
    assert.deepEqual(read(), bad);
}
put(MIGRATION_BACKUP, legacy);
for (const bad of ['', '{"slots":']) {
    put(key, bad);
    const s = await boot();
    assert.match(s.world.meta.saveNotice, /损坏/);
    assert.equal(s.recovery.count, 2);
    s.startNewGame('druid', true, 0);
    assert.equal(raw(key), bad);
    const n = listCorruptBackupKeys(key).length;
    await boot();
    assert.equal(listCorruptBackupKeys(key).length, n);
    failWrite = key;
    s.restoreLocalBackup();
    assert.equal(raw(key), bad);
    assert.ok(s.saveBlocked);
    failWrite = null;
    s.restoreLocalBackup();
    assert.equal(s.saveBlocked, false);
    assert.equal((await boot()).savedProfile.gold, hero.gold);
}
console.log('PASS 旧单档及旧前缀、不可读/未来版本/损坏保护、原文去重与确认恢复');

put(key, JSON.stringify(current));
const s = await boot();
checkpoint();
const remote = { ...current, savedAt: 999, slots: [createProfile('druid')] };
for (failWrite of [CLOUD_BACKUP, key]) {
    assert.equal(await s.applyCloudPayload(remote), false);
    verify(s);
    assert.deepEqual(read(), current);
    assert.equal(loadRunCheckpoint(0).depth, 6);
}
failWrite = null;
assert.ok(await s.applyCloudPayload(remote));
assert.equal(s.savedProfile.classId, 'druid');
assert.equal(loadRunCheckpoint(0), null);
assert.deepEqual(JSON.parse(raw(CLOUD_BACKUP)), current);
assert.equal(read().savedAt, 999);
s.world.profile = s.savedProfile;
assert.equal(await s.applyCloudPayload(current), false);
s.world.profile = null;
assert.equal(await s.applyCloudPayload('broken'), false);
put(key, JSON.stringify(current));
const m = await boot();
checkpoint();
failWrite = key;
m.startNewGame('druid', true, 0);
m.deleteSlot(0);
m.resetSave();
verify(m);
assert.deepEqual(read(), current);
assert.equal(loadRunCheckpoint(0).depth, 6);
failWrite = null;
m.deleteSlot(0);
assert.equal(read().slots[0], null);
assert.equal(read().slots[1].classId, 'sorceress');
assert.equal(read().sharedStash[0].id, current.sharedStash[0].id);
assert.equal(loadRunCheckpoint(0), null);
m.resetSave();
assert.ok(read().savedAt > 0);
assert.deepEqual(read().sharedStash, []);
assert.equal((await boot()).savedProfiles.some(Boolean), false);
for (const name of [SAVE_KEY, MIGRATION_BACKUP, CLOUD_BACKUP]) assert.equal(raw(name), null);
console.log('PASS 云覆盖失败/成功、游戏中拒绝覆盖、建档/删槽/重置失败保护、公共库及检查点边界');
