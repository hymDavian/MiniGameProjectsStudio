import fs from 'node:fs';
import assert from 'node:assert/strict';

const cfg = JSON.parse(fs.readFileSync(new URL('../src/config/game.json', import.meta.url), 'utf8'));
globalThis.window = { __PM_PROJECT_CONFIGS__: { 'src/config/game.json': cfg } };

const { TUNING } = await import('../src/config/tuning.js');
const SA = await import('../src/game/subAttributes.js');
const { createProfile, sanitizeProfile, deriveStats, sprintStaminaMax, stashCapacity } = await import('../src/game/player.js');
const { totalSkillPointsForLevel, getClass } = await import('../src/game/data/classes.js');
const { sanitizeSharedStash, sharedStashCapacity, moveToSharedStash, takeFromSharedStash } = await import('../src/game/sharedStash.js');
const { LANDSCAPE_PACKS, landscapePackForDepth, decorKindForTile } = await import('../src/game/dungeonLandscape.js');
const { themeForDepth, createDungeonMap } = await import('../src/game/dungeon.js');
const { sanitizeItem } = await import('../src/game/itemFactory.js');
const { resolveBranch, skillAimable } = await import('../src/game/skillBranches.js');
const {
    OCCLUSION_FADE_OPACITY, applyCrownOpacity, crownsOccludePlayer, hasTallDecorNear, isTallDecorKind,
    occlusionTargetOpacity, stepOcclusionOpacity,
} = await import('../src/game/occlusionFade.js');
const { WorldSystem } = await import('../src/game/world.js');

const ok = [];
const check = (name, fn) => { try { fn(); ok.push(name); } catch (e) { console.error('FAIL', name, e.message); process.exitCode = 1; } };

// --- config ---
check('tuning passive defaults', () => {
    assert.equal(TUNING.passive.doubleEdgeSelfLossRatio, 0.04);
    assert.equal(TUNING.passive.axeSplitRadius, 90);
    assert.equal(TUNING.passive.axeSplitRadiusPerRank, 5);
    assert.equal(TUNING.passive.axeSplitArcDeg, 110);
    assert.equal(TUNING.passive.damageConvertManaPerHitRatio, 0.04);
    assert.equal(TUNING.progression.subAttrStartLevel, 40);
    assert.equal(TUNING.progression.subAttrPointsPerLevel, 1);
    assert.equal(TUNING.progression.sharedStashBase, 60);
    // 地狱火：加长射程并抬高扇形覆盖。
    assert.equal(TUNING.passive.infernoRangeBase, 260);
    assert.equal(TUNING.passive.infernoRangePerRank, 8);
    assert.equal(TUNING.passive.infernoConeHalfDeg, 40);
    const ids = SA.SUB_ATTRIBUTES.map((d) => d.id).join(',');
    assert.equal(ids, 'vitality,spirit,iron_skin,resilience,breath,brutality,slayer,bloodthirst,agility,fortune');
    assert.equal(SA.SUB_ATTRIBUTES.reduce((s, d) => s + d.maxPoints, 0), 91);
    assert.equal(SA.SUB_ATTRIBUTES.find((d) => d.id === 'iron_skin').perPoint, 2.5);
});

// --- sub attr pools / migration ---
check('sub attr pool formula', () => {
    assert.equal(SA.totalSubAttrPoints(1), 0);
    assert.equal(SA.totalSubAttrPoints(40), 0);
    assert.equal(SA.totalSubAttrPoints(41), 1);
    assert.equal(SA.totalSubAttrPoints(45), 5);
    assert.equal(SA.totalSubAttrPoints(50), 10);
    assert.equal(SA.totalSubAttrPoints(99), 59);
    assert.equal(totalSkillPointsForLevel(40), 40);
    assert.equal(totalSkillPointsForLevel(50), 40);
    assert.equal(totalSkillPointsForLevel(99), 40);
});

check('legacy profile migration', () => {
    const cls = getClass('berserker');
    const full = createProfile('berserker');
    full.level = 45; full.xp = 0;
    for (const s of cls.skills) full.skills[s.id] = 10;
    full.skillPoints = 5;
    delete full.subAttributes;
    delete full.version;
    const clean = sanitizeProfile(full);
    assert.equal(clean.version, 7);
    assert.equal(clean.skillPoints, 0);
    assert.deepEqual(clean.subAttributes, {});
    assert.equal(SA.availableSubAttrPoints(clean), 5);

    const partial = createProfile('berserker');
    partial.level = 45;
    for (const s of cls.skills) partial.skills[s.id] = 10;
    partial.skills[cls.skills[0].id] = 8; // spent = 38
    partial.skillPoints = 5;
    const clean2 = sanitizeProfile(partial);
    assert.equal(clean2.skillPoints, 2);
    assert.equal(SA.availableSubAttrPoints(clean2), 5);
});

check('sanitize invalid subAttributes', () => {
    const clean = SA.sanitizeSubAttributes({ vitality: 99, spirit: -3, iron_skin: 2.6, hack: 4, fortune: 'abc' }, 45);
    assert.deepEqual(clean, { vitality: 5 }); // budget 5, capped by pool first
    const clean2 = SA.sanitizeSubAttributes({ vitality: 10, hack: 3, spirit: 4 }, 99);
    assert.deepEqual(clean2, { vitality: 10, spirit: 4 });
    assert.deepEqual(SA.sanitizeSubAttributes(null, 99), {});
});

check('spend / caps / available', () => {
    const p = createProfile('sorceress');
    p.level = 42;
    let r = SA.spendSubAttrPoint(p, 'brutality');
    assert.equal(r.ok, true); assert.equal(r.value, 1); assert.equal(r.available, 1);
    r = SA.spendSubAttrPoint(p, 'brutality');
    assert.equal(r.ok, true); assert.equal(r.value, 2); assert.equal(r.available, 0);
    r = SA.spendSubAttrPoint(p, 'vitality');
    assert.equal(r.ok, false);
    p.level = 50;
    p.subAttributes = {};
    for (let i = 0; i < 10; i++) assert.equal(SA.spendSubAttrPoint(p, 'vitality').ok, true);
    assert.equal(SA.spendSubAttrPoint(p, 'vitality').ok, false);
    assert.equal(SA.availableSubAttrPoints(p), 0);
});

check('deriveStats sub attr effects', () => {
    const p = createProfile('sorceress');
    p.level = 99;
    const before = deriveStats(p, { buffs: [] });
    const picked = { vitality: 5, spirit: 5, iron_skin: 5, resilience: 5, breath: 5, brutality: 5, slayer: 5, bloodthirst: 5, agility: 5, fortune: 5 };
    p.subAttributes = picked;
    assert.equal(SA.allocatedSubAttrPoints(p), 50);
    assert.equal(SA.availableSubAttrPoints(p), 9);
    const after = deriveStats(p, { buffs: [] });
    assert.ok(after.maxLife > before.maxLife);
    assert.ok(after.maxMana > before.maxMana);
    assert.ok(after.defense > before.defense);
    assert.ok(after.critDamage > before.critDamage);
    assert.ok(after.bossDamage > before.bossDamage);
    assert.ok(after.lifesteal > before.lifesteal);
    assert.ok(after.moveSpeed > before.moveSpeed);
    assert.ok(after.magicFind > before.magicFind);
    assert.ok(after.allRes > before.allRes);
    const ratioBefore = sprintStaminaMax(before) / before.maxLife;
    const ratioAfter = sprintStaminaMax(after) / after.maxLife;
    assert.ok(ratioAfter > ratioBefore);
    assert.ok(Math.abs(ratioAfter - 0.6) < 0.003, `ratio ${ratioAfter}`);
    // 超池分配会被清洗到 59 点以内，上限仍生效
    p.subAttributes = SA.sanitizeSubAttributes({ vitality: 10, spirit: 10, iron_skin: 10, resilience: 10, breath: 5, brutality: 10, slayer: 10, bloodthirst: 6, agility: 10, fortune: 10 }, p.level);
    assert.equal(SA.allocatedSubAttrPoints(p), 59);
    const capped = deriveStats(p, { buffs: [] });
    assert.ok(capped.allRes <= 75);
    assert.ok(capped.lifesteal <= 25);
    assert.ok(capped.critDamage >= 50);
    assert.ok(capped.moveSpeed <= 90);
});

check('respec clears and refunds', () => {
    const p = createProfile('paladin');
    p.level = 60;
    p.subAttributes = { iron_skin: 8, vitality: 10, hack: 5 };
    const r = SA.respecSubAttributes(p);
    assert.equal(r.ok, true);
    assert.equal(r.refunded, 18);
    assert.deepEqual(p.subAttributes, {});
    assert.equal(SA.availableSubAttrPoints(p), 20);
});

// --- shared stash ---
const makeItem = (id, baseKey = 'axe0') => sanitizeItem({
    id, kind: 'weapon', baseKey, rarity: 'normal', ilvl: 10, req: 1,
    name: `测试装备${id}`, affixes: [], mods: [], sockets: [], durability: 40,
});

check('shared stash capacity fixed', () => {
    assert.equal(sharedStashCapacity(), 60);
    const p = createProfile('berserker');
    p.benefits.stashExpanded = true;
    assert.equal(stashCapacity(p), 90);
    assert.equal(sharedStashCapacity(), 60);
});

check('shared stash deposit / withdraw conservation', () => {
    const p = createProfile('berserker');
    const stash = [];
    const a = makeItem('itm_a'); const b = makeItem('itm_b');
    p.inventory.push(a, b);
    let r = moveToSharedStash(p, stash, 'itm_a');
    assert.equal(r.ok, true);
    assert.equal(stash.length, 1);
    assert.deepEqual(p.inventory.map((i) => i.id), ['itm_b']);
    r = moveToSharedStash(p, stash, 'itm_a');
    assert.equal(r.ok, false);
    r = takeFromSharedStash(p, stash, 'itm_a');
    assert.equal(r.ok, true);
    assert.equal(stash.length, 0);
    assert.deepEqual(p.inventory.map((i) => i.id).sort(), ['itm_a', 'itm_b']);
    // duplicate prevented
    assert.equal(sanitizeSharedStash([a, { ...a }, null, { id: 'x', kind: 'rune', runeKey: 'El' }, { id: 'y', kind: 'weapon' }]).length, 1);
});

check('shared stash rejects material and keeps item on full inventory', () => {
    const p = createProfile('berserker');
    const stash = [];
    const mat = { id: 'mat1', kind: 'rune', runeKey: 'El', name: 'x' };
    p.inventory.push(mat);
    let r = moveToSharedStash(p, stash, 'mat1');
    assert.equal(r.ok, false);
    assert.equal(stash.length, 0);
    assert.equal(p.inventory.length, 1);
    const item = makeItem('itm_c');
    stash.push(item);
    p.inventory.length = 50;
    r = takeFromSharedStash(p, stash, 'itm_c');
    assert.equal(r.ok, false);
    assert.equal(stash.length, 1);
});

check('shared stash capacity 60 limit', () => {
    const p = createProfile('berserker');
    const stash = [];
    for (let i = 0; i < 60; i++) stash.push(makeItem(`fill_${i}`));
    const extra = makeItem('extra');
    p.inventory.push(extra);
    const r = moveToSharedStash(p, stash, 'extra');
    assert.equal(r.ok, false);
    assert.equal(stash.length, 60);
    assert.equal(p.inventory.length, 1);
});

// --- landscape themes ---
check('landscape packs distinct', () => {
    const keys = ['crypt', 'ember', 'abyss'];
    const deep = keys.map((k) => LANDSCAPE_PACKS[k].blockedRenderer.waterDeep);
    const shallow = keys.map((k) => LANDSCAPE_PACKS[k].blockedRenderer.waterShallow);
    const kinds = keys.map((k) => LANDSCAPE_PACKS[k].blockedRenderer.kind);
    assert.equal(deep[0], '#1c4f58');
    assert.equal(deep[1], '#2b342e');
    assert.equal(deep[2], '#241a44');
    assert.equal(new Set(deep).size, 3);
    assert.equal(new Set(shallow).size, 3);
    assert.equal(new Set(kinds).size, 3);
    assert.equal(LANDSCAPE_PACKS.crypt.grass.enabled, true);
    assert.equal(LANDSCAPE_PACKS.ember.grass.enabled, true);
    assert.equal(LANDSCAPE_PACKS.abyss.grass.enabled, true);
    assert.notEqual(LANDSCAPE_PACKS.ember.grass.tint, LANDSCAPE_PACKS.crypt.grass.tint);
    assert.notEqual(LANDSCAPE_PACKS.abyss.palette.land, LANDSCAPE_PACKS.crypt.palette.land);
});

check('theme ground base & grass atlas assets', () => {
    const keys = ['crypt', 'ember', 'abyss'];
    const webpDims = (file) => {
        const b = fs.readFileSync(file);
        assert.equal(b.toString('latin1', 0, 4), 'RIFF');
        const tag = b.toString('latin1', 12, 16);
        if (tag === 'VP8X') return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
        if (tag === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
        throw new Error(`unsupported webp chunk ${tag}`);
    };
    const grounds = new Set();
    const atlases = new Set();
    for (const key of keys) {
        const pack = LANDSCAPE_PACKS[key];
        assert.equal(pack.groundTextures.length >= 3, true);
        const groundPath = pack.groundTextures[2].path;
        assert.ok(groundPath.includes(`/terrain/themes/${key}/ground_base.webp`), groundPath);
        assert.ok(!/wc3grass|forest_grass|forest_dirt/.test(groundPath), groundPath);
        assert.ok(fs.existsSync(groundPath), `missing ${groundPath}`);
        assert.deepEqual(webpDims(groundPath), [512, 512], groundPath);
        grounds.add(groundPath);
        const atlasPath = pack.grassAtlasPath;
        assert.ok(atlasPath.includes(`/terrain/themes/${key}/grass_atlas.webp`), atlasPath);
        assert.equal(pack.grass.atlasPath, atlasPath);
        assert.ok(fs.existsSync(atlasPath), `missing ${atlasPath}`);
        assert.deepEqual(webpDims(atlasPath), [2048, 1024], atlasPath);
        atlases.add(atlasPath);
    }
    assert.equal(grounds.size, 3);
    assert.equal(atlases.size, 3);
});

check('theme derived from pack at depths', () => {
    assert.equal(themeForDepth(1).key, 'crypt');
    assert.equal(themeForDepth(3).key, 'ember');
    assert.equal(themeForDepth(5).key, 'abyss');
    assert.equal(themeForDepth(1).waterDeep, '#1c4f58');
    assert.equal(themeForDepth(3).waterDeep, '#2b342e');
    assert.equal(themeForDepth(5).waterDeep, '#241a44');
    assert.equal(themeForDepth(3).floorA, LANDSCAPE_PACKS.ember.palette.land);
    assert.equal(themeForDepth(5).fog, LANDSCAPE_PACKS.abyss.palette.fog);
});

check('decor kinds per theme', () => {
    const map = { width: 8, height: 8, tiles: new Array(64).fill(1) };
    const seen = { crypt: new Set(), ember: new Set(), abyss: new Set() };
    const hash = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
    for (const key of Object.keys(seen)) {
        const pack = LANDSCAPE_PACKS[key];
        for (let ty = 0; ty < 8; ty++) for (let tx = 0; tx < 8; tx++) {
            const kind = decorKindForTile(map, tx, ty, hash, pack);
            if (kind) seen[key].add(kind);
        }
    }
    assert.ok(seen.ember.has('maple') || seen.ember.has('ember_mote'), [...seen.ember].join(','));
    assert.ok(seen.abyss.has('dead_tree') || seen.abyss.has('mushroom') || seen.abyss.has('wisp'), [...seen.abyss].join(','));
    assert.ok(!seen.abyss.has('tree'));
    // shore tiles get theme bank decor
    const shoreMap = { width: 8, height: 8, tiles: new Array(64).fill(1) };
    for (let ty = 0; ty < 8; ty++) shoreMap.tiles[ty * 8 + 0] = 0;
    const bank = new Set();
    for (let ty = 1; ty < 7; ty++) for (let k = 0; k < 30; k++) {
        const kind = decorKindForTile(shoreMap, 1, ty, (a, b) => hash(a + k, b), LANDSCAPE_PACKS.ember);
        if (kind) bank.add(kind);
    }
    assert.ok(bank.has('reed'), [...bank].join(','));
});

// --- 未学习技能不生效分支被动（回归：0 技能点狂战也触发会心爆/狂战斧） ---
check('unlearned skill ignores selected branch passthrough', () => {
    const base = createProfile('berserker');
    base.level = 20;
    const baseStats = deriveStats(base, { buffs: [] });
    const unlearned = createProfile('berserker');
    unlearned.level = 20;
    unlearned.skills = { frenzy: 0, whirlwind: 0, battle_cry: 0, bloodlust: 0 };
    unlearned.skillBranches = { bloodlust: 'weapon_mastery', whirlwind: 'battle_axe_split', frenzy: 'double_edge', battle_cry: 'damage_convert' };
    const unlearnedStats = deriveStats(unlearned, { buffs: [] });
    assert.equal(resolveBranch(unlearned, null, 'bloodlust').id, 'original');
    assert.equal(resolveBranch(unlearned, null, 'whirlwind').id, 'original');
    assert.equal(resolveBranch(unlearned, null, 'frenzy').id, 'original');
    assert.equal(unlearnedStats.weaponMin, baseStats.weaponMin);
    assert.equal(unlearnedStats.weaponMax, baseStats.weaponMax);

    // 投 1 点后分支恢复生效：武器掌握带来武器攻击收益，狂战斧分支被解析。
    const learned = createProfile('berserker');
    learned.level = 20;
    learned.skills.bloodlust = 1;
    learned.skills.whirlwind = 1;
    learned.skillBranches = { bloodlust: 'weapon_mastery', whirlwind: 'battle_axe_split' };
    const learnedStats = deriveStats(learned, { buffs: [] });
    assert.equal(resolveBranch(learned, null, 'bloodlust').id, 'weapon_mastery');
    assert.equal(resolveBranch(learned, null, 'whirlwind').id, 'battle_axe_split');
    assert.ok(learnedStats.weaponMax > learnedStats.weaponMin);
    // 同一角色卸下分支后武器伤害下降：武器掌握确实生效。
    const keptBranches = learned.skillBranches;
    learned.skillBranches = {};
    const plainStats = deriveStats(learned, { buffs: [] });
    learned.skillBranches = keptBranches;
    assert.ok(learnedStats.weaponMax > plainStats.weaponMax);
});

// --- 伤害回血飘字：仅实际回血 >10 显示，同批合并 ---
check('heal float merges same batch and only shows above 10', () => {
    const world = {
        time: 1000,
        floats: [],
        addFloating(x, y, text, color, ttl, crit, opts) { this.floats.push({ x, y, text, color, ttl, crit, opts }); },
    };
    const run = { player: { x: 10, y: 20 } };
    const queue = WorldSystem.prototype.queueHealFloat;
    const flush = WorldSystem.prototype.flushHealFloat;
    world.queueHealFloat = queue;
    world.flushHealFloat = flush;
    // 同批 6+5+3=14：合并为一条 +14。
    queue.call(world, run, 6, 1000);
    queue.call(world, run, 5, 1040);
    queue.call(world, run, 3, 1100);
    assert.equal(flush.call(world, run), 14);
    assert.equal(world.floats.length, 1);
    assert.equal(world.floats[0].text, '+14');
    assert.equal(world.floats[0].color, '#66e07a');
    assert.equal(world.floats[0].opts.category, 'healResource');
    // 实际回血 0（满血截断）不入队。
    queue.call(world, run, 0, 1500);
    assert.ok(run.healFloat == null);
    // 同批合计 10 及以下不显示。
    queue.call(world, run, 6, 2000);
    queue.call(world, run, 4, 2040);
    assert.equal(flush.call(world, run), 0);
    assert.equal(world.floats.length, 1);
    // 跨批：新批次到来时旧批次已超窗先冲刷；旧批 >10 显示，新批继续缓冲。
    queue.call(world, run, 12, 4000);
    queue.call(world, run, 5, 4200);
    assert.equal(world.floats.length, 2);
    assert.equal(world.floats[1].text, '+12');
    assert.equal(run.healFloat.amount, 5);
});

// --- 闪电缴械内置冷却：1.5 秒内不重复叠加禁普攻 ---
check('lightning disarm has 1.5s reapply lock', () => {
    assert.equal(TUNING.status.light.disableLock, 1500);
    const world = {
        time: 1000,
        world: { profile: null, view: { shake: 0 } },
        tutorial: { active: false },
        sfx: null,
        addFloating() {},
        effect() {},
        activeBranchForSkill: () => ({ id: 'original' }),
        vulnResist: () => 0,
    };
    world.berserkerLowHp = WorldSystem.prototype.berserkerLowHp;
    world.controlFactor = WorldSystem.prototype.controlFactor;
    const run = {
        depth: 0,
        player: { hp: 100, buffs: [], x: 0, y: 0 },
        stats: { maxLife: 100, maxMana: 30, critChance: 0, critDamage: 0, bossDamage: 0, elemPen: 0, lifesteal: 0 },
        blessings: null,
        damageDealt: 0,
    };
    const m = {
        id: 'm1', x: 0, y: 0, radius: 10, level: 1, hp: 1000, maxHp: 1000,
        defense: 0, resist: { light: 0 }, tags: [], damage: 1, dead: false,
        disableUntil: 0, disableLockUntil: 0,
    };
    const hit = () => WorldSystem.prototype.damageMonster.call(world, run, m, [{ amount: 10, element: 'light' }], { quiet: true });
    const origLog = console.log;
    console.log = () => {};
    try {
        hit();
        assert.equal(m.disableUntil, 2400);
        assert.equal(m.disableLockUntil, 2500);
        // 锁定期内（+0.5s）再次命中：不延长缴械。
        world.time = 1500;
        hit();
        assert.equal(m.disableUntil, 2400);
        assert.equal(m.disableLockUntil, 2500);
        // 锁定期过后（+1.6s）命中：重新挂缴械并刷新下一轮冷却。
        world.time = 2600;
        hit();
        assert.equal(m.disableUntil, 4000);
        assert.equal(m.disableLockUntil, 4100);
    } finally {
        console.log = origLog;
    }
});

check('tree occlusion fade: corridor, 28% and tall spacing', () => {
    // 固定相机：玩家胸口 (0, 1, 0)，相机 (0, 15.2, 10.8)。
    const player = { x: 0, y: 1.0, z: 0 };
    const camera = { x: 0, y: 15.2, z: 10.8 };
    const inCorridor = [{ x: 0.4, y: 2.2, z: 1.0, r: 0.75 }];
    assert.equal(crownsOccludePlayer(inCorridor, player, camera), true);
    // 玩家身后的树不在玩家→相机线段上，不遮挡。
    assert.equal(crownsOccludePlayer([{ x: 0.4, y: 2.2, z: -1.5, r: 0.75 }], player, camera), false);
    // 侧向远离视线的树不遮挡。
    assert.equal(crownsOccludePlayer([{ x: 4.2, y: 2.2, z: 1.0, r: 0.75 }], player, camera), false);
    // 多树冠球任一命中即遮挡。
    assert.equal(crownsOccludePlayer([{ x: 4.2, y: 2.2, z: 1.0, r: 0.4 }, { x: -0.3, y: 2.4, z: 0.8, r: 0.6 }], player, camera), true);
    // 只挡住头顶/脚下的树冠也要淡出（单点胸口视线会漏判）。
    assert.equal(crownsOccludePlayer([{ x: 0, y: 2.8, z: 0, r: 0.5 }], player, camera), true);
    // 偏在一侧、只压住主角肩/腿的树冠也要淡出（旧 9 点采样在 dx=±1 时会漏判）。
    assert.equal(crownsOccludePlayer([
        { x: -1, y: 1.76, z: 1.25, r: 0.51 },
        { x: -0.73, y: 1.5, z: 1.33, r: 0.377 },
    ], player, camera), true);
    assert.equal(crownsOccludePlayer([
        { x: 1, y: 1.76, z: 1.25, r: 0.51 },
        { x: 1.27, y: 1.5, z: 1.33, r: 0.377 },
    ], player, camera), true);
    assert.equal(crownsOccludePlayer([
        { x: -1.4, y: 2.2, z: 1.25, r: 0.6 },
    ], player, camera), false);
    // 秋林湿地降饱和：枫冠与水体不再使用高亮橙/亮色。
    assert.ok(LANDSCAPE_PACKS.ember.palette.leafEmissive <= 0.06);
    // 淡出目标与 0.15s 过渡：1 → 0.28 用 3 个 50ms 帧，回到 1 同理。
    assert.equal(OCCLUSION_FADE_OPACITY, 0.28);
    assert.equal(occlusionTargetOpacity(true), 0.28);
    assert.equal(occlusionTargetOpacity(false), 1);
    let s = stepOcclusionOpacity(1, 0.28, 0.05);
    assert.ok(Math.abs(s.value - (1 - 0.05 / 0.15)) < 1e-6);
    s = stepOcclusionOpacity(s.value, 0.28, 0.05);
    s = stepOcclusionOpacity(s.value, 0.28, 0.05);
    assert.ok(Math.abs(s.value - 0.28) < 1e-6 && s.done);
    let r = stepOcclusionOpacity(0.28, 1, 0.05);
    assert.ok(Math.abs(r.value - (0.28 + 0.05 / 0.15)) < 1e-6);
    r = stepOcclusionOpacity(stepOcclusionOpacity(r.value, 1, 0.05).value, 1, 0.05);
    assert.ok(Math.abs(r.value - 1) < 1e-6);
    // 只有 tree / maple 参与遮挡；低矮或枯树不淡出。
    assert.equal(isTallDecorKind('tree'), true);
    assert.equal(isTallDecorKind('maple'), true);
    for (const k of ['dead_tree', 'bush', 'rock', 'log', 'mushroom', 'reed', 'lily', '']) {
        assert.equal(isTallDecorKind(k), false, k);
    }
    // 高大装饰 2 格间距。
    const placed = new Set(['5,5']);
    assert.equal(hasTallDecorNear(placed, 6, 7), true);
    assert.equal(hasTallDecorNear(placed, 7, 3), true);
    assert.equal(hasTallDecorNear(placed, 8, 5), false);
    assert.equal(hasTallDecorNear(placed, 5, 8), false);
    assert.equal(hasTallDecorNear(placed, 7, 7), true);
});

check('tree occlusion fade: material toggle marks needsUpdate for three r152 OPAQUE program', () => {
    const matA = { opacity: 1, transparent: false, depthWrite: true, needsUpdate: false };
    const matB = { opacity: 1, transparent: false, depthWrite: true, needsUpdate: false };
    const meshes = [{ material: matA }, { material: matB }, { material: null }];
    // 进入淡出：不透明程序带 #define OPAQUE，必须重编译，否则 alpha 恒为 1。
    applyCrownOpacity(meshes, 0.28);
    for (const mat of [matA, matB]) {
        assert.equal(mat.opacity, 0.28);
        assert.equal(mat.transparent, true);
        assert.equal(mat.depthWrite, false);
        assert.equal(mat.needsUpdate, true);
    }
    // 同状态连续写 opacity 不应重复标脏。
    matA.needsUpdate = false;
    matB.needsUpdate = false;
    applyCrownOpacity(meshes, 0.5);
    assert.equal(matA.opacity, 0.5);
    assert.equal(matA.needsUpdate, false);
    // 回到完全不透明：切回不透明程序并恢复深度写入。
    applyCrownOpacity(meshes, 1);
    for (const mat of [matA, matB]) {
        assert.equal(mat.opacity, 1);
        assert.equal(mat.transparent, false);
        assert.equal(mat.depthWrite, true);
        assert.equal(mat.needsUpdate, true);
    }
});

// --- 回城卷轴：0 张时弹确认框花 500 金币购买并立即使用；金币不足不可用 ---
check('town scroll: empty prompts emergency buy, poor gold blocked, owned scroll direct', () => {
    assert.equal(TUNING.economy.townPortalCost, 200); // 营地购买原价不变
    assert.equal(TUNING.economy.townPortalEmergencyCost, 500);

    const makeWorld = () => {
        const profile = createProfile('sorceress');
        profile.townScrolls = 0;
        profile.gold = 0;
        const run = { player: { x: 5, y: 7, dead: false } };
        const confirmPayload = { value: null };
        const events = {
            on() {},
            emit(n, p) { confirmPayload.value = p; },
        };
        const world = {
            enteredCamp: false,
            toasts: [],
            events,
            confirmPayload,
            world: { profile, run, screen: 'playing' },
            toast(text, tone) { this.toasts.push({ text, tone }); },
            saveCurrentRunCheckpoint() { return { ok: true }; },
            effect() {}, sfx: null,
            endRunQuests() {}, releaseRunBlessings() {},
            queueSave() {}, enterCamp() { this.enteredCamp = true; }, refreshUI() {},
        };
        world.useTownScroll = WorldSystem.prototype.useTownScroll;
        world.confirmEmergencyTownScroll = WorldSystem.prototype.confirmEmergencyTownScroll;
        world.executeTownScroll = WorldSystem.prototype.executeTownScroll;
        return world;
    };

    // 1. 金币不足：不可用，不弹框。
    const poor = makeWorld();
    poor.world.profile.gold = 300;
    const r1 = poor.useTownScroll();
    assert.equal(r1.ok, false);
    assert.equal(r1.reason, 'poor');
    assert.equal(poor.confirmPayload.value, null);
    assert.equal(poor.enteredCamp, false);
    assert.ok(poor.toasts.some((t) => t.tone === 'warn'));

    // 2. 金币够：经事件桥弹确认框，此时不扣金币、不传送。
    const rich = makeWorld();
    rich.world.profile.gold = 600;
    const r2 = rich.useTownScroll();
    assert.equal(r2.ok, false);
    assert.equal(r2.reason, 'needs_confirm');
    assert.ok(rich.confirmPayload.value, 'confirm dialog should open');
    assert.match(rich.confirmPayload.value.message, /500 金币/);
    assert.equal(rich.confirmPayload.value.confirmLabel, '购买并使用');
    assert.equal(typeof rich.confirmPayload.value.onConfirm, 'function');
    assert.equal(rich.world.profile.gold, 600);
    assert.ok(rich.world.run, 'run 仍在，确认前不传送');
    assert.equal(rich.enteredCamp, false);

    // 3. 确认后：扣 500，卷轴不入库（仍为 0），立即传送回营地。
    rich.confirmPayload.value.onConfirm();
    assert.equal(rich.world.profile.gold, 100);
    assert.equal(rich.world.profile.townScrolls, 0);
    assert.equal(rich.world.run, null);
    assert.equal(rich.enteredCamp, true);

    // 4. 持有卷轴：原流程不变，直接消耗一张、金币不动。
    const owned = makeWorld();
    owned.world.profile.townScrolls = 1;
    owned.world.profile.gold = 1000;
    const r4 = owned.useTownScroll();
    assert.equal(r4.ok, true);
    assert.equal(owned.world.profile.townScrolls, 0);
    assert.equal(owned.world.profile.gold, 1000);
    assert.equal(owned.enteredCamp, true);

    // 5. 确认框打开期间金币被花掉：确认时二次拦截，不扣钱、不传送。
    const drained = makeWorld();
    drained.world.profile.gold = 500;
    drained.useTownScroll();
    drained.world.profile.gold = 100;
    const r5 = drained.confirmEmergencyTownScroll();
    assert.equal(r5.ok, false);
    assert.equal(r5.reason, 'poor');
    assert.equal(drained.world.profile.gold, 100);
    assert.equal(drained.enteredCamp, false);
});

// --- blizzard smart cast ---
check('blizzard single tap locks nearest enemy within range', () => {
    const sorc = createProfile('sorceress');
    sorc.skills.frost_nova = 3;
    sorc.skillBranches = { frost_nova: 'blizzard' };
    const base = getClass('sorceress').skills.find((s) => s.id === 'frost_nova');
    const branch = resolveBranch(sorc, null, 'frost_nova');
    assert.equal(branch.id, 'blizzard');
    // 暴风雪分支需要拖拽瞄准（原霜环为近身瞬发，不需要）。
    assert.equal(skillAimable(base, 'blizzard'), true);
    assert.equal(skillAimable(base, 'original'), false);

    const castDef = WorldSystem.prototype.effectiveCastSkill.call({}, base, branch);
    assert.equal(castDef.type, 'ground');
    assert.equal(castDef.range, 285);
    assert.equal(castDef.radius, 165);

    const run = {
        player: { x: 100, y: 100, facing: { x: 1, y: 0 } },
        stats: { revealRadius: 10.5 },
        map: {},
    };
    const ctx = {
        target: null,
        nearestSkillTarget() { return this.target; },
    };
    const resolve = (aim, options) => WorldSystem.prototype.resolveSkillCast.call(ctx, run, castDef, aim, options);

    // 单点：范围内最近敌人 → 落点就是敌人脚下，而不是身前固定距离。
    ctx.target = { id: 'm1', x: 180, y: 140 };
    let out = resolve(null, { assist: true, power: 0 });
    assert.deepEqual(out.point, { x: 180, y: 140 });
    assert.equal(out.assisted, true);
    assert.equal(out.targetId, 'm1');

    // 敌人在射程外 → 沿敌人方向截断到 285 射程边缘。
    ctx.target = { id: 'm2', x: 700, y: 100 };
    out = resolve(null, { assist: true, power: 0 });
    assert.ok(Math.abs(out.point.x - 385) < 1e-6);
    assert.ok(Math.abs(out.point.y - 100) < 1e-6);

    // 没有敌人 → 沿当前朝向落在最大射程。
    ctx.target = null;
    out = resolve(null, { assist: true, power: 0 });
    assert.deepEqual(out.point, { x: 385, y: 100 });

    // 明显拖拽 → 手动选点，按力度决定远近，不再锁敌。
    ctx.target = { id: 'm3', x: 180, y: 100 };
    out = resolve({ x: 0, y: 1 }, { assist: false, power: 0.5 });
    assert.ok(Math.abs(out.point.x - 100) < 1e-6);
    assert.ok(Math.abs(out.point.y - 242.5) < 1e-6);
    assert.equal(out.assisted, false);
});

// --- mobile potion buttons ---
{
    const { resolveMobilePotionButtons } = await import('../src/game/mobilePotionBindings.js');
    check('mobile potion button mapping', () => {
        const mk = (kind) => ({ dataset: { mobilePotion: kind }, kind });
        // 真实 DOM 顺序：雷达角落的回程按钮排在左下红/蓝药之前。
        const domOrder = [mk('town'), mk('hp'), mk('mp')];
        const bindings = resolveMobilePotionButtons(domOrder);
        assert.deepEqual(bindings.map(([action]) => action), ['potion1', 'potion2', 'townScroll']);
        assert.equal(bindings[0][1].kind, 'hp');
        assert.equal(bindings[1][1].kind, 'mp');
        assert.equal(bindings[2][1].kind, 'town');
        // 没有 data 属性时保留旧的按下标顺序绑定。
        const legacy = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
        assert.deepEqual(resolveMobilePotionButtons(legacy).map(([action, btn]) => [action, btn.id]), [
            ['potion1', 'a'], ['potion2', 'b'], ['townScroll', 'c'],
        ]);
    });
}

// --- stamina drain + loot rebalance (2026-12-19) ---
{
    const { dropItemCount, guaranteedDropRarity } = await import('../src/game/dropPolicy.js');
    check('stamina drain is 1% max life + 5 flat per second', () => {
        assert.equal(TUNING.player.sprintDrainLifeRatioPerSec, 0.01);
        assert.equal(TUNING.player.sprintDrainFlatPerSec, 5);
        const ctx = { time: 0, addFloating() {}, playerDeath() {} };
        const mk = (stamina, sprinting) => ({
            player: { hp: 1000, mana: 500, stamina, sprinting, sprintLocked: false, deathSave: { active: false } },
            stats: { maxLife: 1000, maxMana: 500, lifeRegen: 0, manaRegen: 0, manaRegenPercent: 0 },
        });
        const a = mk(500, true);
        WorldSystem.prototype.updateRegen.call(ctx, a, 1);
        assert.equal(a.player.stamina, 485);
        const b = mk(5, true);
        WorldSystem.prototype.updateRegen.call(ctx, b, 1);
        assert.equal(b.player.stamina, 0);
        assert.equal(b.player.sprinting, false);
        assert.equal(b.player.sprintLocked, true);
        const c = mk(0, false);
        WorldSystem.prototype.updateRegen.call(ctx, c, 1);
        assert.equal(c.player.stamina, 60);
    });

    check('elite/boss rare guarantee with single-item floors', () => {
        assert.equal(TUNING.loot.eliteDropCount, 1);
        assert.equal(TUNING.loot.bossDropCount, 2);
        assert.equal(TUNING.loot.eliteRareGuarantee, true);
        assert.equal(TUNING.loot.bossRareGuarantee, true);
        const cfg = TUNING.loot;
        const elite = { isElite: true }, boss = { isBoss: true };
        const champ = { isChampion: true }, normal = {};
        assert.equal(dropItemCount(elite, cfg, () => false), 1);
        assert.equal(dropItemCount(boss, cfg, () => false), 2);
        assert.equal(dropItemCount(champ, cfg, () => false), 0);
        assert.equal(dropItemCount(champ, cfg, () => true), 1);
        assert.equal(dropItemCount(normal, cfg, () => false), 0);
        assert.equal(dropItemCount(normal, cfg, () => true), 1);
        assert.equal(guaranteedDropRarity(elite, 0, cfg), 'rare');
        assert.equal(guaranteedDropRarity(boss, 0, cfg), 'rare');
        assert.equal(guaranteedDropRarity(boss, 1, cfg), 'rare');
        assert.equal(guaranteedDropRarity(champ, 0, cfg), null);
        assert.equal(guaranteedDropRarity(normal, 0, cfg), null);
        // 关掉保底开关后回到权重轮盘，bossFirstRare 仍保首件。
        const off = { ...cfg, eliteRareGuarantee: false, bossRareGuarantee: false };
        assert.equal(guaranteedDropRarity(elite, 0, off), null);
        assert.equal(guaranteedDropRarity(boss, 0, off), 'rare');
        assert.equal(guaranteedDropRarity(boss, 1, off), null);
    });

    check('magic+ weights lowered on champion/elite/boss, normal untouched', () => {
        assert.deepEqual(TUNING.rarity.normal, { normal: 1000, superior: 90, magic: 50, rare: 10, set: 3, unique: 2 });
        assert.deepEqual(TUNING.rarity.champion, { normal: 350, superior: 90, magic: 25, rare: 4, set: 1, unique: 1 });
        assert.deepEqual(TUNING.rarity.elite, { normal: 100, superior: 100, magic: 42, rare: 32, set: 11, unique: 4 });
        assert.deepEqual(TUNING.rarity.boss, { normal: 0, superior: 20, magic: 112, rare: 210, set: 63, unique: 56 });
    });
}

if (!process.exitCode) console.log(`ALL PASS (${ok.length})`);
