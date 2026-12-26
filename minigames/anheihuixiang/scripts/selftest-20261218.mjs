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
const { sanitizeItem, diffItemStats } = await import('../src/game/itemFactory.js');
const { formatDeathDuration, describeDeathCause } = await import('../src/game/worldUtils.js');
const { SELL_RARITY_GROUPS, sanitizeSellSettings, matchesSellFilter, rarityToGroup } = await import('../src/game/sellFilter.js');
const { resolveBranch, skillAimable, getBranchDef, skillBranches, sanitizeSkillBranches } = await import('../src/game/skillBranches.js');
const { describeSkillDetail } = await import('../src/game/skillDetail.js');
const { ELITE_MODS } = await import('../src/game/data/monsters.js');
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
    // 夹具确定性：createProfile 的初始武器/护甲走随机种子，先脱装备，保证两份基线只受技能/分支差异影响。
    const stripGear = (p) => { p.equipment = {}; p.inventory = []; p.stash = []; return p; };
    const base = stripGear(createProfile('berserker'));
    base.level = 20;
    const baseStats = deriveStats(base, { buffs: [] });
    const unlearned = stripGear(createProfile('berserker'));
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
    const learned = stripGear(createProfile('berserker'));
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
    world.rageDamageBonus = WorldSystem.prototype.rageDamageBonus;
    world.addRage = WorldSystem.prototype.addRage;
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

check('hitStop tiers and knockback: normal/crit/heavy/quiet', () => {
    const makeWorld = () => ({
        time: 1000,
        hitStopUntil: 0,
        world: { profile: { skills: {} }, view: { shake: 0 } },
        tutorial: { active: false },
        sfx: null,
        addFloating() {},
        effect() {},
        activeBranchForSkill: () => ({ id: 'original' }),
        vulnResist: () => 0,
        berserkerLowHp: WorldSystem.prototype.berserkerLowHp,
        rageDamageBonus: WorldSystem.prototype.rageDamageBonus,
        addRage: WorldSystem.prototype.addRage,
        controlFactor: WorldSystem.prototype.controlFactor,
    });
    const makeRun = (critChance) => ({
        depth: 0,
        player: { hp: 100, buffs: [], x: 0, y: 0 },
        stats: { maxLife: 100, maxMana: 30, critChance, critDamage: 0, bossDamage: 0, elemPen: 0, lifesteal: 0 },
        blessings: null,
        damageDealt: 0,
        effects: [],
    });
    const makeMonster = () => ({
        id: 'm1', x: 10, y: 0, radius: 10, level: 1, hp: 1000, maxHp: 1000,
        defense: 0, resist: { light: 0 }, tags: [], damage: 1, dead: false,
        disableUntil: 0, disableLockUntil: 0, kbX: 0, kbY: 0, kbUntil: 0,
    });
    const origLog = console.log;
    console.log = () => {};
    try {
        // 普通命中：停顿 30ms，击退沿 +x 方向施加。
        let w = makeWorld(); let r = makeRun(0); let m = makeMonster();
        WorldSystem.prototype.damageMonster.call(w, r, m, [{ amount: 10, element: 'light' }], { source: 'basic' });
        assert.equal(w.hitStopUntil, 1030);
        assert.ok(m.kbX > 2, 'normal knockback applied');
        // 暴击：停顿 70ms。生产把暴击率钳制到 90，夹具固定随机数确保必暴，避免偶发不暴击。
        w = makeWorld(); r = makeRun(90); m = makeMonster();
        const origRandCrit = Math.random;
        Math.random = () => 0;
        try {
            WorldSystem.prototype.damageMonster.call(w, r, m, [{ amount: 10, element: 'light' }], { source: 'basic' });
        } finally {
            Math.random = origRandCrit;
        }
        assert.equal(w.hitStopUntil, 1070);
        // 重击 source：停顿 100ms。
        w = makeWorld(); r = makeRun(0); m = makeMonster();
        WorldSystem.prototype.damageMonster.call(w, r, m, [{ amount: 10, element: 'light' }], { source: 'slam' });
        assert.equal(w.hitStopUntil, 1100);
        // DoT(quiet)：不停顿、不击退。
        w = makeWorld(); r = makeRun(0); m = makeMonster();
        WorldSystem.prototype.damageMonster.call(w, r, m, [{ amount: 10, element: 'light' }], { quiet: true, source: 'dot' });
        assert.equal(w.hitStopUntil, 0);
        assert.equal(m.kbX, 0);
    } finally {
        console.log = origLog;
    }
});

check('elite affix palette: eight mods each with name and hex color', () => {
    const expected = ['berserk', 'sturdy', 'cold_enchanted', 'fire_enchanted', 'light_enchanted', 'vampiric', 'spectral', 'summoner'];
    const keys = ELITE_MODS.map((m) => m.key);
    assert.deepEqual(keys, expected);
    for (const mod of ELITE_MODS) {
        assert.ok(typeof mod.name === 'string' && mod.name.length > 0, `${mod.key} has name`);
        assert.match(mod.color, /^#[0-9a-fA-F]{6}$/, `${mod.key} color is hex`);
        assert.ok(mod.mods && typeof mod.mods === 'object', `${mod.key} has mods`);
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
        const run = { player: { x: 5, y: 7, dead: false, hp: 10 } };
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
            world: { profile, run, screen: 'playing', ui: {} },
            state: { is: name => name === 'playing' },
            canCombatAct: WorldSystem.prototype.canCombatAct,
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

// --- 一键出售筛选：品级多选 + 职业不可用 ---
check('sell filter: rarity groups and class-only', () => {
    assert.deepEqual(SELL_RARITY_GROUPS.map((g) => g.id), ['normal', 'magic', 'rare', 'set', 'unique']);
    const def = sanitizeSellSettings(null);
    assert.equal(def.rarities.normal, true);
    assert.equal(def.rarities.magic, true);
    assert.equal(def.rarities.rare, false);
    assert.equal(def.rarities.set, false);
    assert.equal(def.rarities.unique, false);
    assert.equal(def.classOnly, false);
    assert.equal(rarityToGroup('superior'), 'normal');
    assert.equal(rarityToGroup('rune'), null);
    assert.equal(rarityToGroup('gem'), null);

    const mk = (rarity, baseKey, kind) => sanitizeItem({
        id: `t_${rarity}_${baseKey}`, kind: kind || 'weapon', baseKey, rarity, ilvl: 10, req: 1,
        name: 't', affixes: [], mods: [], sockets: [], durability: 40,
    });
    const axe = mk('normal', 'axe0');            // 限 berserker
    const staff = mk('normal', 'staff0');       // 限 sorceress/druid
    const shield = mk('normal', 'shield0', 'shield'); // 限 paladin
    // 默认配置（不看职业）：三件普通都命中。
    assert.equal(matchesSellFilter(axe, def, 'berserker'), true);
    assert.equal(matchesSellFilter(staff, def, 'berserker'), true);
    assert.equal(matchesSellFilter(shield, def, 'berserker'), true);
    // 开启职业限制：berserker 留可用战斧，卖法杖与盾牌。
    const co = { ...def, classOnly: true };
    assert.equal(matchesSellFilter(axe, co, 'berserker'), false);
    assert.equal(matchesSellFilter(staff, co, 'berserker'), true);
    assert.equal(matchesSellFilter(shield, co, 'berserker'), true);
    // 未勾选品级不卖；材料永不批量出售。
    assert.equal(matchesSellFilter(mk('rare', 'axe0'), def, 'berserker'), false);
    assert.equal(matchesSellFilter({ id: 'r', kind: 'rune', rarity: 'normal' }, def, 'berserker'), false);
    // 清洗：未知品级剔除，非布尔 classOnly 归 false。
    const dirty = sanitizeSellSettings({ rarities: { normal: false, hack: true, unique: true }, classOnly: 'yes' });
    assert.equal(dirty.rarities.normal, false);
    assert.equal(dirty.rarities.unique, true);
    assert.equal(dirty.classOnly, false);
});

// --- 地牢机关系统（2026-12-23） ---
{
    const traps = await import('../src/game/traps.js');
    const { generateDungeon, TILE, reachableRooms, isWalkable } = await import('../src/game/dungeon.js');
    const { createRng } = await import('../src/game/rng.js');
    const { BLESSING_ATOMS, BLESSING_BY_ID, BLESSINGS, atomText } = await import('../src/game/data/blessings.js');
    const { TRAP_TEMPLATES } = await import('../src/game/traps.js');

    check('trap blessing atom exists and text renders', () => {
        const atom = BLESSING_ATOMS['defense.trapDamage'];
        assert.ok(atom, 'defense.trapDamage atom registered');
        assert.equal(atom.unit, '%');
        assert.equal(atom.mode, 'add');
        assert.ok(atom.cap <= 40);
        const recipe = BLESSING_BY_ID['trapward'];
        assert.ok(recipe, 'trapward blessing recipe registered');
        assert.equal(recipe.rarity, 'rare');
        assert.ok(recipe.tags.includes('guard'));
        const text = atomText(recipe.atoms[0], 1);
        assert.match(text, /机关伤害 -\d+%/);
        // 新配方进入全量祝福池，抽取链路不遗漏。
        assert.ok(BLESSINGS.includes(recipe));
    });

    check('traps: tutorial floor spawns none, normal floor places walkable non-blocking traps', () => {
        const rng = createRng(12345);
        const map = generateDungeon(rng, 3);
        const player = { x: map.start.x, y: map.start.y, radius: 13 };
        const run = { depth: 3, map, player, rng: createRng(999), monsters: [] };
        // 教学期不投放主动机关。
        const tutorialTraps = traps.spawnTraps(run, { tutorialActive: true, interactables: [] });
        assert.deepEqual(tutorialTraps, []);

        const lowRun = { depth: 3, map, player, rng: createRng(999), monsters: [] };
        const lowPowerTraps = traps.spawnTraps(lowRun, { tutorialActive: false, lowPower: true, interactables: [] });
        assert.ok(lowPowerTraps.some((trap) => !trap.reward), 'lowPower still places threatening traps');
        assert.ok(lowPowerTraps.every((trap) => trap.lowPower));

        const placed = traps.spawnTraps(run, { tutorialActive: false, interactables: [] });
        assert.ok(Array.isArray(placed));
        // 至少应出现一个威胁机关（地面/定向/灾害）；奖励机关单独校验。
        const threats = placed.filter((t) => !t.reward);
        assert.ok(threats.length >= 1, 'at least one threatening trap placed');
        // 机关不得压出生 / Boss / 出口贴身格。
        for (const t of placed) {
            assert.ok(Math.hypot(t.x - map.start.x, t.y - map.start.y) >= 110);
            assert.ok(Math.hypot(t.x - map.boss.x, t.y - map.boss.y) >= 110);
            if (map.exit) assert.ok(Math.hypot(t.x - map.exit.x, t.y - map.exit.y) >= 90);
            assert.ok(t.radius > 0);
            if (t.reward) {
                assert.equal(t.playerDamage, 0);
                assert.equal(t.monsterDamage, 0);
            } else {
                assert.ok(t.playerDamage >= 1 && t.monsterDamage >= 1);
            }
            assert.ok(['idle', 'telegraph', 'active', 'cooldown'].includes(t.state));
        }
        // 机关之间保持间距。
        for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
                assert.ok(Math.hypot(placed[i].x - placed[j].x, placed[i].y - placed[j].y) > 64 * 0.8);
            }
        }
    });

    check('traps: state machine telegraph→active→cooldown→idle and hit dedupe', () => {
        const rng = createRng(777);
        const map = generateDungeon(rng, 3);
        const player = { x: map.start.x, y: map.start.y, radius: 13, dead: false };
        const run = { depth: 3, map, player, rng: createRng(1), monsters: [] };
        const placed = traps.spawnTraps(run, { tutorialActive: false, interactables: [] });
        // 兜底：手动造一个周期火区验证状态机（放在玩家附近，保证可见判定通过）。
        const fire = {
            id: 't-fire', kind: 'fire_patch', label: '余烬火区', element: 'fire',
            x: player.x + 60, y: player.y + 60, tx: 0, ty: 0, radius: 34,
            state: 'idle', telegraphMs: 300, activeMs: 400, cooldownMs: 1000,
            cooldownUntil: 0, stateUntil: 0, playerDamage: 10, monsterDamage: 7,
            dot: true, repeat: true, stunMs: 0, hitSet: new Set(), dotTickUntil: 0,
            visible: true, lowPower: false, alive: true,
        };
        const ctx = { player, monsters: [], map, forceArm: true, forceVisible: true };
        let now = 0;
        assert.equal(fire.state, 'idle');
        // 周期机关：由 idle 自动进入 telegraph。
        let evs = traps.updateTrap(fire, now, 16, ctx);
        assert.ok(evs.some((e) => e.event === 'telegraph'), 'repeat trap arms from idle');
        assert.equal(fire.state, 'telegraph');
        now = 301;
        evs = traps.updateTrap(fire, now, 16, ctx);
        assert.ok(evs.some((e) => e.event === 'enterActive'));
        assert.equal(fire.state, 'active');
        now = 701;
        evs = traps.updateTrap(fire, now, 16, ctx);
        assert.ok(evs.some((e) => e.event === 'exitActive'));
        assert.equal(fire.state, 'cooldown');
        now = 1701;
        evs = traps.updateTrap(fire, now, 16, ctx);
        assert.ok(evs.some((e) => e.event === 'rearm'));
        assert.equal(fire.state, 'idle');
        void placed;
    });

    check('traps: monster trap reduction and elite/boss control immunity', () => {
        assert.equal(traps.monsterTrapMult({ isBoss: true }), 0.45);
        assert.equal(traps.monsterTrapMult({ isChampion: true }), 0.6);
        assert.equal(traps.monsterTrapMult({ isElite: true }), 0.7);
        assert.equal(traps.monsterTrapMult({}), 1);
        assert.equal(traps.monsterImmuneToTrapControl({ isBoss: true }), true);
        assert.equal(traps.monsterImmuneToTrapControl({ isElite: true }), true);
        assert.equal(traps.monsterImmuneToTrapControl({}), false);
    });

    check('traps: P1 directed cone and arrow/rock templates', () => {
        const rng = createRng(20261224);
        const map = generateDungeon(rng, 4);
        const player = { x: map.start.x, y: map.start.y, radius: 13, dead: false };
        const run = { depth: 4, map, player, rng: createRng(42), monsters: [] };
        const placed = traps.spawnTraps(run, { tutorialActive: false, interactables: [] });
        const kinds = new Set(placed.map((t) => t.kind));
        // 模板表齐全：壁弩/火舌/落石/泉眼都已注册。
        for (const k of ['arrow_trap', 'flame_jet', 'falling_rock', 'healing_spring']) {
            assert.ok(TRAP_TEMPLATES[k], `${k} template registered`);
        }
        void kinds;

        // 扇形判定：朝 +x 方向，正前方命中，侧后方不命中。
        const jet = {
            kind: 'flame_jet', x: 0, y: 0, dirX: 1, dirY: 0,
            cone: { angle: Math.PI / 3, range: 130 }, radius: 44,
        };
        assert.equal(traps.inCone(jet, { x: 90, y: 0, radius: 12, dead: false }), true);
        assert.equal(traps.inCone(jet, { x: 0, y: 90, radius: 12, dead: false }), false);
        assert.equal(traps.inCone(jet, { x: -60, y: 0, radius: 12, dead: false }), false);

        // 落石落点在半径内。
        const rock = { kind: 'falling_rock', x: 0, y: 0, radius: 34 };
        const land = traps.rockLanding(rock, rng);
        assert.ok(Math.hypot(land.x, land.y) <= 34);

        // 奖励机关不产生伤害、常驻 active。
        const spring = placed.find((t) => t.kind === 'healing_spring');
        if (spring) {
            assert.equal(spring.reward, true);
            assert.equal(spring.playerDamage, 0);
            assert.equal(spring.monsterDamage, 0);
            assert.equal(spring.state, 'active');
            assert.ok(spring.healRatioPerSec > 0);
        }
    });

    check('traps: P2 new category templates, noDamage ice and DoT throttling', () => {
        // 四个新类别模板已注册，元素口径正确。
        for (const k of ['poison_pool', 'ice_slick', 'spore_puff', 'shock_ward']) {
            assert.ok(TRAP_TEMPLATES[k], `${k} template registered`);
        }
        assert.equal(TRAP_TEMPLATES.poison_pool.element, 'poison');
        assert.equal(TRAP_TEMPLATES.ice_slick.element, 'cold');
        assert.equal(TRAP_TEMPLATES.spore_puff.element, 'poison');
        assert.equal(TRAP_TEMPLATES.shock_ward.element, 'light');

        const rng = createRng(555);
        const map = generateDungeon(rng, 4);
        const player = { x: 0, y: 0, radius: 13, dead: false };
        const run = { depth: 4, map, player, rng: createRng(9), monsters: [] };
        const placed = traps.spawnTraps(run, { tutorialActive: false, interactables: [] });
        void placed;

        const mk = (kind, patch) => {
            const t = {
                id: `t-${kind}`, kind, x: 0, y: 0, radius: 34, state: 'active',
                hitSet: new Set(), dotTickUntil: 0, alive: true, ...patch,
            };
            return t;
        };

        // 冰面：纯减速，玩家/怪物都进目标列表但不产生伤害字段。
        const ice = mk('ice_slick', { noDamage: true, playerDamage: 0, monsterDamage: 0, slow: 0.35 });
        const iceTarget = { x: 10, y: 0, radius: 12, dead: false };
        const iceOut = traps.activeTargets(ice, { player: iceTarget, monsters: [] }, 1000);
        assert.equal(iceOut.players.length, 1, 'ice slick pushes player for slow branch');
        assert.equal(ice.playerDamage, 0, 'ice slick deals zero damage');
        assert.equal(ice.monsterDamage, 0, 'ice slick deals zero damage to monsters');

        // 毒沼：DoT 节流，500ms 内只跳一次。
        const pool = mk('poison_pool', { dot: true });
        const poolTarget = { x: 10, y: 0, radius: 12, dead: false };
        const ctx = { player: poolTarget, monsters: [] };
        let first = traps.activeTargets(pool, ctx, 1000);
        assert.equal(first.players.length, 1, 'poison pool first tick hits');
        let second = traps.activeTargets(pool, ctx, 1001);
        assert.equal(second.players.length, 0, 'poison pool throttled within 500ms');
        let third = traps.activeTargets(pool, ctx, 1501);
        assert.equal(third.players.length, 1, 'poison pool next tick after 500ms');

        // 惊魂法阵：短控，单次命中去重（非 DoT）。
        const ward = mk('shock_ward', { stunMs: 450 });
        const wardTarget = { x: 10, y: 0, radius: 12, dead: false };
        const wardOut1 = traps.activeTargets(ward, { player: wardTarget, monsters: [] }, 1000);
        const wardOut2 = traps.activeTargets(ward, { player: wardTarget, monsters: [] }, 1001);
        assert.equal(wardOut1.players.length, 1, 'ward first hit stuns');
        assert.equal(wardOut2.players.length, 0, 'ward does not re-stun same window');
        assert.ok(ward.stunMs > 0, 'ward carries short control duration');
    });

    check('traps: off-room traps stay idle and do not hit monsters until player arrives', () => {
        const rng = createRng(424242);
        const map = generateDungeon(rng, 4);
        const other = map.rooms.find((r) => r !== map.startRoom) || map.rooms[1];
        const px = (other.cx + 0.5) * TILE;
        const py = (other.cy + 0.5) * TILE;
        const trap = {
            id: 't-room', kind: 'spike_trap', x: px, y: py, room: other, radius: 34,
            state: 'idle', repeat: true, dot: false, telegraphMs: 300, activeMs: 400,
            cooldownMs: 1000, cooldownUntil: 0, stateUntil: 0, playerDamage: 10, monsterDamage: 7,
            hitSet: new Set(), dotTickUntil: 0, alive: true, visible: true,
        };
        const player = { x: map.start.x, y: map.start.y, radius: 13, dead: false };
        const monster = { id: 'm1', x: px, y: py, radius: 12, dead: false, hp: 100 };
        const ctx = { player, monsters: [monster], map };

        // 玩家留在出生房：跨房间机关冻结，不预警、不推进状态机。
        let evs = traps.updateTrap(trap, 0, 16, ctx);
        assert.equal(trap.state, 'idle', 'off-room trap stays idle');
        assert.ok(!evs.some((e) => e.event === 'telegraph'), 'off-room trap does not telegraph');

        // 强制 active 后，跨房间机关仍不对怪物结算。
        trap.state = 'active';
        const offTargets = traps.activeTargets(trap, ctx, 1000);
        assert.equal(offTargets.monsters.length, 0, 'off-room trap does not hit monsters');

        // 玩家进入机关所在房间后，状态机正常触发、怪物才进入目标列表。
        player.x = px;
        player.y = py;
        trap.state = 'idle';
        evs = traps.updateTrap(trap, 0, 16, ctx);
        assert.ok(evs.some((e) => e.event === 'telegraph'), 'same-room trap arms');
        trap.state = 'active';
        const onTargets = traps.activeTargets(trap, ctx, 1000);
        assert.equal(onTargets.monsters.length, 1, 'same-room trap includes monsters');
    });

    check('traps: guardian traps guard chest and disarm on open/approach', () => {
        const rng = createRng(808);
        const map = generateDungeon(rng, 5);
        const player = { x: map.start.x, y: map.start.y, radius: 13, dead: false };
        const run = { depth: 5, map, player, rng: createRng(11), monsters: [] };

        // 在某个可行走房间中心放一只诅咒宝箱作为环护目标。
        const room = map.rooms.find((r) => r !== map.startRoom && r !== map.bossRoom) || map.rooms[0];
        const chestPoint = { x: (room.cx + 0.5) * TILE, y: (room.cy + 0.5) * TILE };
        const chest = {
            uid: 'chest-test-1', kind: 'cursed_chest', x: chestPoint.x, y: chestPoint.y,
            radius: 20, state: 'idle', available: true, committed: false,
        };
        const placed = traps.spawnTraps(run, { tutorialActive: false, interactables: [chest] });
        const guardians = placed.filter((t) => t.guardian === true);
        assert.ok(guardians.length >= 1, 'at least one guardian trap rings the chest');
        assert.ok(guardians.every((t) => t.guardOf === chest.uid), 'guardian linked to chest uid');

        // 宝箱已开启：守卫永久解除，状态机不再预警。
        const doneChest = [{ ...chest, state: 'done', committed: true, available: false }];
        const g = guardians[0];
        const ctxDone = { player, monsters: [], map, interactables: doneChest, forceArm: true, forceVisible: true };
        traps.updateTrap(g, 0, 16, ctxDone);
        assert.equal(g.disarmed, true, 'guardian disarmed after chest opened');
        assert.equal(g.state, 'idle', 'disarmed guardian holds idle');

        // 走近宝箱：本帧待命，不进入 telegraph。
        const fresh = traps.spawnTraps(run, { tutorialActive: false, interactables: [chest] })
            .find((t) => t.guardian === true);
        assert.ok(fresh, 'fresh guardian available for approach check');
        const near = { x: chestPoint.x + 10, y: chestPoint.y, radius: 13, dead: false };
        const ctxNear = { player: near, monsters: [], map, interactables: [chest], forceArm: true, forceVisible: true };
        traps.updateTrap(fresh, 0, 16, ctxNear);
        assert.equal(fresh.state, 'idle', 'guardian holds off while player near chest');
    });

    check('dungeon: secret rooms are connected, flagged, and excluded from spawn/respawn', () => {
        let anySecret = false;
        let bad = 0;
        for (let seed = 1; seed <= 30; seed++) {
            const rng = createRng(seed * 1013);
            const map = generateDungeon(rng, 5);
            const reach = reachableRooms(map, map.start.x, map.start.y);
            const spawnRoomSet = new Set(map.spawnRooms.map((s) => s.room));
            for (const room of map.secretRooms || []) {
                anySecret = true;
                if (!room.secret) bad++;
                if (!reach.includes(room)) bad++;
                if (spawnRoomSet.has(room)) bad++;
                const c = { x: (room.cx + 0.5) * TILE, y: (room.cy + 0.5) * TILE };
                if (!isWalkable(map, c.x, c.y, 8)) bad++;
                if (room.x < 1 || room.y < 1 || room.x + room.w >= 65 || room.y + room.h >= 65) bad++;
            }
        }
        assert.ok(anySecret, 'at least one secret room carved across seeds');
        assert.equal(bad, 0, 'secret rooms reachable, flagged, walkable, in bounds, off spawn list');
    });

    check('traps: trap-only blessing reduction does not affect monster damage path', () => {
        const world = {
            time: 1000,
            hitStopUntil: 0,
            world: { profile: { level: 1, skills: {} }, view: { shake: 0 } },
            tutorial: { active: false },
            sfx: null,
            addFloating() {},
            effect() {},
            activeBranchForSkill: () => ({ id: 'original' }),
            vulnResist: () => 0,
            absorbShield() {},
            addShield() { return 0; },
            wearEquippedArmor() {},
            tryAutoHpPotion() {},
            quests: { cancelChannels() {} },
        };
        const makeRun = (blessings) => ({
            depth: 1,
            player: { hp: 1000, buffs: [], x: 0, y: 0, blessingShield: 0, deathSave: { active: false } },
            stats: { maxLife: 1000, maxMana: 30, defense: 0, allRes: 0, reduceDamage: 0, blockChance: 0 },
            blessings,
            damageDealt: 0, damageTaken: 0, lastDamageSource: '',
        });
        // 无祝福：机关与怪物伤害同口径。
        const noBless = traps.testBlessingRuntime();
        const r1 = makeRun(noBless);
        WorldSystem.prototype.damagePlayer.call(world, r1, 100, 'physical', '机关 · 尖刺板', { isTrap: true });
        const trapTaken = r1.damageTaken;
        const r2 = makeRun(noBless);
        WorldSystem.prototype.damagePlayer.call(world, r2, 100, 'physical', '堕落者');
        assert.ok(Math.abs(trapTaken - r2.damageTaken) < 2);
        // 带机关防护祝福：仅机关伤害下降；模拟运行时 queries 直接挂到 blessings。
        const blessed = traps.testBlessingRuntime({ 'defense.trapDamage': 30 });
        const r3 = makeRun(blessed);
        WorldSystem.prototype.damagePlayer.call(world, r3, 100, 'physical', '机关 · 尖刺板', { isTrap: true });
        assert.ok(r3.damageTaken < trapTaken, 'trap damage reduced by trap blessing');
        const r4 = makeRun(blessed);
        WorldSystem.prototype.damagePlayer.call(world, r4, 100, 'physical', '堕落者');
        assert.equal(r4.damageTaken, r2.damageTaken, 'monster damage untouched by trap blessing');
        assert.match(r3.lastDamageSource, /机关/);
    });
}

// --- 塑造残骸：一键熔炼 + 残骸兑换世界之石碎片（2026-12-24） ---
{
    const { WORLDSTONE_KEY } = await import('../src/game/worldstone.js');
    const econ = TUNING.economy;
    const mkItem = (id, rarity, extra = {}) => ({ id, kind: 'weapon', weaponType: 'sword', rarity, ...extra });

    const makeWorld = (profile) => {
        const world = {
            world: { profile, ui: { cube: [] } },
            tutorial: { protect: () => false },
            toasts: [],
            toast(text, tone) { this.toasts.push({ text, tone }); },
            updateCubeRecipe() {}, queueSave() {}, refreshUI() {},
            sfx: null,
        };
        world.smeltJunk = WorldSystem.prototype.smeltJunk;
        world.exchangeRemainsForShard = WorldSystem.prototype.exchangeRemainsForShard;
        world.remainsPerRarity = WorldSystem.prototype.remainsPerRarity;
        return world;
    };

    check('remains: profile sanitize persists and clamps', () => {
        const p = sanitizeProfile({ classId: 'sorceress', remains: 42 });
        assert.equal(p.remains, 42);
        const bad = sanitizeProfile({ classId: 'sorceress', remains: -9 });
        assert.equal(bad.remains, 0);
        const fresh = createProfile('berserker');
        assert.equal(fresh.remains, 0);
    });

    check('smelt: splits remains by rarity, respects shared sell filter and protection', () => {
        const profile = createProfile('sorceress');
        profile.settings.sell = sanitizeSellSettings({ rarities: { normal: true, magic: true, rare: true, set: true, unique: true }, classOnly: false });
        profile.inventory = [
            mkItem('n1', 'normal'),
            mkItem('n2', 'superior'),
            mkItem('m1', 'magic'),
            mkItem('r1', 'rare'),
            mkItem('s1', 'set'),
            mkItem('u1', 'unique'),
            mkItem('pw', 'magic', { runeword: true }),
            mkItem('pt', 'rare'),
        ];
        const world = makeWorld(profile);
        world.tutorial.protect = (id) => id === 'pt';
        world.smeltJunk();
        // 普通1 + 优良1 + 魔法3 + 稀有10 + 套装25 + 暗金25 = 65；符文之语与教学保护件保留。
        assert.equal(profile.remains, econ.smeltRemainsNormal + econ.smeltRemainsNormal + econ.smeltRemainsMagic
            + econ.smeltRemainsRare + econ.smeltRemainsSet + econ.smeltRemainsUnique);
        assert.equal(profile.inventory.length, 2);
        assert.ok(profile.inventory.some((it) => it.id === 'pw'));
        assert.ok(profile.inventory.some((it) => it.id === 'pt'));
    });

    check('smelt: default filter only melts normal/magic; nothing eligible gives info toast', () => {
        const profile = createProfile('sorceress');
        profile.inventory = [mkItem('r1', 'rare'), mkItem('u1', 'unique'), mkItem('m1', 'magic')];
        const world = makeWorld(profile);
        world.smeltJunk();
        assert.equal(profile.remains, econ.smeltRemainsMagic);
        assert.equal(profile.inventory.length, 2);
        const profile2 = createProfile('sorceress');
        profile2.inventory = [mkItem('r1', 'rare')];
        const w2 = makeWorld(profile2);
        w2.smeltJunk();
        assert.equal(profile2.remains, 0);
        assert.ok(w2.toasts.some((t) => t.tone === 'info'));
    });

    check('exchange: remains convert to worldstone shard; insufficient blocked', () => {
        const profile = createProfile('sorceress');
        profile.remains = econ.remainsPerShard;
        const before = profile.stackInventory[WORLDSTONE_KEY] || 0;
        const world = makeWorld(profile);
        world.exchangeRemainsForShard();
        assert.equal(profile.remains, 0);
        assert.equal(profile.stackInventory[WORLDSTONE_KEY], before + 1);
        const profile2 = createProfile('sorceress');
        profile2.remains = econ.remainsPerShard - 1;
        const before2 = profile2.stackInventory[WORLDSTONE_KEY] || 0;
        const w2 = makeWorld(profile2);
        w2.exchangeRemainsForShard();
        assert.equal(profile2.remains, econ.remainsPerShard - 1);
        assert.equal(profile2.stackInventory[WORLDSTONE_KEY], before2);
        assert.ok(w2.toasts.some((t) => t.tone === 'warn'));
    });
}

// --- B0 装备机制效果骨架（2026-12-25） ---
{
    const effects = await import('../src/game/itemEffects.js');
    const mkDemo = (id, uniqueEffectId, baseKey = 'axe0', kind = 'weapon') => sanitizeItem({
        id, kind, baseKey, rarity: 'unique', ilvl: 10, req: 1,
        name: '测试', affixes: [], mods: [], sockets: [], durability: 40, uniqueEffectId,
    });

    check('item effect: sanitize preserves/normalizes uniqueEffectId', () => {
        const demo = mkDemo('b0_demo', 'b0.demo_onkill');
        assert.equal(demo.uniqueEffectId, 'b0.demo_onkill');
        const noId = mkDemo('b0_x', '  ', 'armor0', 'armor');
        assert.equal(noId.uniqueEffectId, null);
    });

    check('item effect: empty registry collects nothing and dispatch is no-op', () => {
        const profile = createProfile('sorceress');
        const run = {};
        for (const ev of effects.ITEM_EVENTS) assert.deepEqual(effects.collectItemEffects(run, profile, ev, 0), []);
        effects.dispatchItemEffects({}, run, profile, 'onKill', {}, 0);
        assert.equal(run.itemEffectTimers, undefined);
    });

    check('item effect: matches bucket, runs handler, respects cooldown', () => {
        effects.registerItemEffect({ id: 'b0.demo_onkill', bucket: 'onKill', cooldownMs: 500, label: '测试' });
        const calls = [];
        effects.registerItemEffectHandler('b0.demo_onkill', (world, run, ctx, entry) => calls.push(entry.effectId));
        const profile = createProfile('berserker');
        profile.equipment.weapon = mkDemo('b0_demo', 'b0.demo_onkill');
        const run = { itemEffectTimers: {} };
        // 非匹配事件不收录。
        assert.deepEqual(effects.collectItemEffects(run, profile, 'onHurt', 10), []);
        assert.equal(effects.collectItemEffects(run, profile, 'onKill', 10).length, 1);
        effects.dispatchItemEffects({}, run, profile, 'onKill', {}, 10);
        assert.deepEqual(calls, ['b0.demo_onkill']);
        // 冷却内再次收集为空；冷却结束后可再次触发。
        assert.deepEqual(effects.collectItemEffects(run, profile, 'onKill', 200), []);
        assert.equal(effects.collectItemEffects(run, profile, 'onKill', 600).length, 1);
    });

    check('item effect: unknown effect id ignored without throw', () => {
        const profile = createProfile('sorceress');
        profile.equipment.armor = mkDemo('b0_unk', 'does.not.exist', 'armor0', 'armor');
        const run = {};
        assert.deepEqual(effects.collectItemEffects(run, profile, 'onKill', 0), []);
    });
}

// --- B1a 燃烧引爆 / 审判标记（2026-12-25） ---
{
    const makeWorld = () => ({
        time: 1000,
        world: { profile: { level: 1, skills: {} }, view: { shake: 0 } },
        tutorial: { active: false },
        sfx: null,
        addFloating() {}, effect() {},
        activeBranchForSkill: () => ({ id: 'original' }),
        vulnResist: () => 0,
        berserkerLowHp: WorldSystem.prototype.berserkerLowHp,
        rageDamageBonus: WorldSystem.prototype.rageDamageBonus,
        addRage: WorldSystem.prototype.addRage,
        controlFactor: WorldSystem.prototype.controlFactor,
        damageMonster: WorldSystem.prototype.damageMonster,
        applyAoE: WorldSystem.prototype.applyAoE,
        applyBurnStack: WorldSystem.prototype.applyBurnStack,
        detonateBurn: WorldSystem.prototype.detonateBurn,
        applyHolyMark: WorldSystem.prototype.applyHolyMark,
        holyMarkBurst: WorldSystem.prototype.holyMarkBurst,
    });
    const makeRun = () => ({
        depth: 0,
        player: { hp: 100, level: 1, buffs: [], x: 0, y: 0 },
        stats: { maxLife: 100, maxMana: 30, critChance: 0, critDamage: 0, bossDamage: 0, elemPen: 0, lifesteal: 0, damageVsUndead: 0, damagePercent: 0 },
        blessings: null,
        damageDealt: 0,
        monsters: [],
    });
    const makeMonster = (over = {}) => ({
        id: 'm1', x: 0, y: 0, radius: 10, level: 1, hp: 1000, maxHp: 1000,
        defense: 0, resist: { fire: 0, holy: 0, physical: 0 }, tags: [], damage: 1, dead: false,
        burn: null, burnStacks: 0, holyMark: null, ...over,
    });
    const hit = (w, r, m, parts, opts) => WorldSystem.prototype.damageMonster.call(w, r, m, parts, opts);
    const origLog = console.log;
    console.log = () => {};
    try {
        check('B1a tuning defaults: fire detonate and holy mark constants', () => {
            assert.equal(TUNING.status.fire.maxStacks, 3);
            assert.equal(TUNING.status.fire.detonateStacks, 2);
            assert.equal(TUNING.status.fire.bossDetonateStacks, 2);
            assert.equal(TUNING.status.fire.detonateRadius, 90);
            assert.equal(TUNING.status.fire.detonateRatio, 0.6);
            assert.equal(TUNING.status.fire.bossStackFactor, 0.5);
            assert.equal(TUNING.status.fire.detonateCooldownMs, 1500);
            assert.equal(TUNING.status.holyMark.maxStacks, 3);
            assert.equal(TUNING.status.holyMark.duration, 4000);
            assert.equal(TUNING.status.holyMark.burstStacks, 3);
            assert.equal(TUNING.status.holyMark.vulnPerStack, 6);
            assert.equal(TUNING.status.holyMark.maxVuln, 18);
            assert.equal(TUNING.status.holyMark.burstRatio, 1.2);
        });

        check('B1a fire stacks detonate at threshold, cooldown blocks repeat, refreshes after cooldown', () => {
            const w = makeWorld(); const r = makeRun();
            const m = makeMonster();
            let bursts = 0;
            w.effect = (kind) => { if (kind === 'fireball_burst') bursts++; };
            const fire = [{ amount: 20, element: 'fire' }];
            const fireHit = () => hit(w, r, m, fire, { source: 'fireball', quiet: true });
            // time=1000：前两次命中叠满阈值 2，引爆一次并清层，进入引爆冷却。
            fireHit(); fireHit();
            assert.equal(bursts, 1);
            assert.equal(m.burnStacks, 0);
            // 冷却内再命中两次：叠到第 2 层封层，不再引爆。
            fireHit(); fireHit();
            assert.equal(bursts, 1);
            assert.equal(m.burnStacks, 2);
            // 推进时间越过冷却：残留层数已达阈值，下一次命中即引爆第二次并清层。
            w.time = 2600;
            fireHit();
            assert.equal(bursts, 2);
            assert.equal(m.burnStacks, 0);
        });

        check('B1a boss detonate at reduced threshold but no proc inside cooldown', () => {
            const w = makeWorld(); const r = makeRun();
            const boss = makeMonster({ id: 'boss', isBoss: true });
            let bursts = 0;
            w.effect = (kind) => { if (kind === 'fireball_burst') bursts++; };
            const bossCap = Math.max(1, Math.round(TUNING.status.fire.maxStacks * TUNING.status.fire.bossStackFactor));
            const bossThreshold = TUNING.status.fire.bossDetonateStacks;
            assert.ok(bossCap >= bossThreshold, 'boss cap reaches detonate threshold');
            const fire = [{ amount: 20, element: 'fire' }];
            const bossHit = () => hit(w, r, boss, fire, { source: 'fireball', quiet: true });
            // 前两次命中叠满 Boss 阈值 2，引爆一次并清层，进入冷却。
            bossHit(); bossHit();
            assert.equal(bursts, 1);
            // 冷却内再命中：封层，不再连发引爆。
            bossHit(); bossHit();
            assert.equal(bursts, 1);
            assert.ok(boss.burnStacks > 0, 'boss keeps stacks while in cooldown');
        });

        check('B1a refreshing burn keeps dot tick progress instead of resetting it', () => {
            const w = makeWorld(); const r = makeRun();
            const m = makeMonster({ burn: { dps: 10, until: 3000, element: 'fire' }, burnTick: 400, burnStacks: 0 });
            hit(w, r, m, [{ amount: 20, element: 'fire' }], { source: 'fireball', quiet: true });
            assert.equal(m.burnTick, 400);
        });

        check('B1a holy mark stacks to threshold, bursts once and resets', () => {
            const w = makeWorld(); const r = makeRun(); const m = makeMonster();
            const before = m.hp;
            for (let i = 0; i < TUNING.status.holyMark.burstStacks; i++) {
                hit(w, r, m, [{ amount: 10, element: 'holy' }], { source: 'holy_bolt', quiet: true });
            }
            assert.equal(m.holyMark, null);
            assert.ok(m.hp < before, 'holy mark burst dealt damage');
        });

        check('B1a holy mark bursts on boss at reduced boss threshold', () => {
            const w = makeWorld(); const r = makeRun();
            const boss = makeMonster({ id: 'boss', isBoss: true });
            const before = boss.hp;
            const threshold = TUNING.status.holyMark.bossBurstStacks;
            // Boss 折算叠层上限必须不低于爆发阈值，否则永远叠不满、不会触发圣光爆发。
            const bossCap = Math.max(threshold, Math.round(TUNING.status.holyMark.maxStacks * TUNING.status.holyMark.bossStackFactor));
            assert.ok(bossCap >= threshold, 'boss mark cap reaches burst threshold');
            for (let i = 0; i < threshold; i++) {
                hit(w, r, boss, [{ amount: 10, element: 'holy' }], { source: 'holy_bolt', quiet: true });
            }
            assert.equal(boss.holyMark, null);
            assert.ok(boss.hp < before, 'boss holy mark burst dealt damage');
        });

        check('B1a holy mark raises holy/physical vulnerability', () => {
            const w = makeWorld(); const r = makeRun();
            const a = makeMonster({ id: 'a' });
            const b = makeMonster({ id: 'b' });
            // 先给 b 挂 1 层标记（本一击不吃自身易伤）。
            hit(w, r, b, [{ amount: 10, element: 'holy' }], { source: 'holy_bolt', quiet: true });
            assert.equal(b.holyMark.stacks, 1);
            const hpA = a.hp, hpB = b.hp;
            hit(w, r, a, [{ amount: 50, element: 'holy' }], { source: 'basic', quiet: true });
            hit(w, r, b, [{ amount: 50, element: 'holy' }], { source: 'basic', quiet: true });
            assert.ok((hpB - b.hp) > (hpA - a.hp), 'marked target takes more holy damage');
        });

        check('B1a detonate burns other monsters, spares primary, no reburn', () => {
            const w = makeWorld(); const r = makeRun();
            const main = makeMonster({ id: 'main', x: 0, y: 0, burn: { dps: 10, until: 2000, element: 'fire' }, burnStacks: 3 });
            const other = makeMonster({ id: 'other', x: 30, y: 0 });
            r.monsters = [main, other];
            w.detonateBurn(r, main);
            assert.ok(other.hp < other.maxHp, 'other monster took detonate damage');
            assert.equal(main.hp, main.maxHp, 'primary monster spared from detonate');
            assert.equal(other.burn, null, 'detonate does not reattach burn');
        });
    } finally {
        console.log = origLog;
    }
}

// --- B1b 狂战血怒层 / 德鲁伊狼群协同（2026-12-25） ---
{
    const makeRageWorld = (classId) => ({
        time: 1000,
        world: { profile: { classId, level: 1, skills: {} }, view: { shake: 0 } },
        tutorial: { active: false },
        sfx: null,
        addFloating() {}, effect() {},
        activeBranchForSkill: () => ({ id: 'original' }),
        vulnResist: () => 0,
        berserkerLowHp: WorldSystem.prototype.berserkerLowHp,
        rageDamageBonus: WorldSystem.prototype.rageDamageBonus,
        addRage: WorldSystem.prototype.addRage,
        controlFactor: WorldSystem.prototype.controlFactor,
    });
    const makeRageRun = () => ({
        player: { hp: 100, dead: false, buffs: [], x: 0, y: 0 },
        stats: { maxLife: 100, maxMana: 30, critChance: 0, critDamage: 0, bossDamage: 0, elemPen: 0, lifesteal: 0, damageVsUndead: 0, damagePercent: 0 },
        blessings: null,
        rageStacks: 0,
        rageUntil: 0,
    });
    const origLog = console.log;
    console.log = () => {};
    try {
        check('B1b tuning defaults: rage and wolf synergy constants', () => {
            assert.equal(TUNING.passive.berserkerRageMaxStacks, 5);
            assert.equal(TUNING.passive.berserkerRageDurationMs, 6000);
            assert.equal(TUNING.passive.berserkerRageDamagePerStack, 3);
            assert.equal(TUNING.passive.berserkerRageKillHealRatio, 1);
            assert.equal(TUNING.passive.berserkerRageCritStack, true);
            assert.equal(TUNING.passive.druidWolfInheritLifeRatio, 0.25);
            assert.equal(TUNING.passive.druidWolfSynergyRegen, 0.08);
            assert.equal(TUNING.passive.druidWolfFleeRatio, 0.35);
        });

        check('B1b rage stacks cap and scale bonus for berserker only', () => {
            const w = makeRageWorld('berserker');
            const r = makeRageRun();
            w.addRage(r, 1);
            assert.equal(r.rageStacks, 1);
            w.addRage(r, 5);
            assert.equal(r.rageStacks, TUNING.passive.berserkerRageMaxStacks);
            assert.equal(w.rageDamageBonus(r), TUNING.passive.berserkerRageMaxStacks * TUNING.passive.berserkerRageDamagePerStack);
            // 非狂战不叠层、无加成。
            const w2 = makeRageWorld('sorceress');
            const r2 = makeRageRun();
            w2.addRage(r2, 3);
            assert.equal(r2.rageStacks, 0);
            assert.equal(w2.rageDamageBonus(r2), 0);
        });

        check('B1b rage bonus expires after combat window', () => {
            const w = makeRageWorld('berserker');
            const r = makeRageRun();
            w.addRage(r, 3);
            assert.ok(w.rageDamageBonus(r) > 0);
            w.time = r.rageUntil + 1;
            assert.equal(w.rageDamageBonus(r), 0);
        });
    } finally {
        console.log = origLog;
    }
}

// --- B2 代表技能第三符文方向（2026-12-25） ---
{
    const origLog = console.log;
    console.log = () => {};
    try {
        const skillOf = (clsId, skillId) => getClass(clsId).skills.find((s) => s.id === skillId);

        check('B2 tuning defaults: holy judge dot and wolf pack ratios', () => {
            assert.equal(TUNING.status.holyJudge.dpsBase, 5);
            assert.equal(TUNING.status.holyJudge.dpsPerRank, 2);
            assert.equal(TUNING.status.holyJudge.durationMs, 2500);
            assert.equal(TUNING.passive.druidWolfPackLifeRatio, 0.25);
            assert.equal(TUNING.passive.druidWolfPackDamageRatio, 0.20);
        });

        check('B2 four third branches exist with direction and resolve/sanitize', () => {
            const cases = [
                ['sorceress', 'fireball', 'flame_core', 'numeric'],
                ['paladin', 'holy_bolt', 'holy_judge', 'mechanic'],
                ['berserker', 'bloodlust', 'blood_bargain', 'conversion'],
                ['druid', 'summon_wolves', 'wolf_pack', 'mechanic'],
            ];
            for (const [clsId, skillId, branchId, direction] of cases) {
                const skill = skillOf(clsId, skillId);
                const def = getBranchDef(skill, branchId);
                assert.equal(def.id, branchId, `${skillId} branch resolves`);
                assert.equal(def.direction, direction, `${skillId} direction label`);
                // 档案清洗保留合法新分支，丢弃未知 ID。
                const kept = sanitizeSkillBranches({ [skillId]: branchId }, clsId);
                assert.equal(kept[skillId], branchId);
                const dropped = sanitizeSkillBranches({ [skillId]: 'no_such_branch' }, clsId);
                assert.equal(dropped[skillId], undefined);
            }
        });

        check('B2 flame_core applies numeric damage/radius multipliers only', () => {
            const skill = skillOf('sorceress', 'fireball');
            const eff = WorldSystem.prototype.effectiveCastSkill.call(null, skill, getBranchDef(skill, 'flame_core'));
            assert.equal(eff.branchDamageMult, 1.2);
            assert.equal(eff.branchRadiusMult, 1.15);
            const orig = WorldSystem.prototype.effectiveCastSkill.call(null, skill, getBranchDef(skill, 'original'));
            assert.equal(orig.branchDamageMult, undefined);
            assert.equal(orig.branchRadiusMult, undefined);
        });

        check('B2 blood_bargain converts half crit to lifesteal, keeps damage bonus', () => {
            const skill = skillOf('berserker', 'bloodlust');
            const conv = WorldSystem.prototype.buffMods.call(null, skill, 5, getBranchDef(skill, 'blood_bargain'));
            const crit = conv.find((m) => m.stat === 'critChance').value;
            const ls = conv.find((m) => m.stat === 'lifesteal').value;
            // 5 级原始暴击 = 14 + 5×2 = 24，转化后暴击/吸血各半 = 12。
            assert.equal(crit, 12);
            assert.equal(ls, 12);
            assert.ok(conv.some((m) => m.stat === 'damagePercent'));
            const orig = WorldSystem.prototype.buffMods.call(null, skill, 5, getBranchDef(skill, 'original'));
            assert.ok(!orig.some((m) => m.stat === 'lifesteal'));
        });

        check('B2 third branches render detail rows without throwing', () => {
            const cases = [
                ['sorceress', 'fireball', 'flame_core'],
                ['paladin', 'holy_bolt', 'holy_judge'],
                ['berserker', 'bloodlust', 'blood_bargain'],
                ['druid', 'summon_wolves', 'wolf_pack'],
            ];
            for (const [clsId, skillId, branchId] of cases) {
                const skill = skillOf(clsId, skillId);
                const rows = describeSkillDetail(skill, getBranchDef(skill, branchId), 5, {}, 20);
                assert.ok(Array.isArray(rows) && rows.length >= 0, `${skillId} detail rows`);
            }
        });
    } finally {
        console.log = origLog;
    }
}

// --- B3a 法师 + 圣骑机制暗金（2026-12-25） ---
{
    const effects = await import('../src/game/itemEffects.js');
    const { UNIQUE_BY_KEY } = await import('../src/game/data/items.js');
    const origLog = console.log;
    const origRandom = Math.random;
    console.log = () => {};
    try {
        const B3A = [
            ['ember_reaper', 'onAttack', 'fire'],
            ['chain_relic', 'onKill', 'light'],
            ['ash_veil', 'onHurt', 'physical'],
            ['judge_circlet', 'onAttack', 'holy'],
            ['retort_grip', 'onHurt', 'holy'],
            ['sanctuary_signet', 'onCast', 'holy'],
        ];
        const makeWorld = () => ({
            time: 1000,
            world: { profile: { level: 5, skills: {} } },
            rng: { chance: () => true, next: () => 0 },
            addFloating() {}, effect() {}, toast() {}, refreshStats() {},
            addBuff: WorldSystem.prototype.addBuff,
            applyAoE: WorldSystem.prototype.applyAoE,
            applyBurnStack: WorldSystem.prototype.applyBurnStack,
            applyHolyMark: WorldSystem.prototype.applyHolyMark,
            holyMarkBurst: WorldSystem.prototype.holyMarkBurst,
            damageMonster: WorldSystem.prototype.damageMonster,
            fxEmberReaper: WorldSystem.prototype.fxEmberReaper,
            fxJudgeCirclet: WorldSystem.prototype.fxJudgeCirclet,
        });
        const makeRun = () => ({
            depth: 0, player: { hp: 100, level: 5, buffs: [], x: 0, y: 0, mana: 30 },
            stats: { maxLife: 100, maxMana: 30, critChance: 0, damagePercent: 0, allRes: 0, moveSpeed: 0 },
            blessings: null, monsters: [],
        });
        const makeMonster = (over = {}) => ({
            id: 'm1', x: 10, y: 0, radius: 10, level: 1, hp: 1000, maxHp: 1000,
            defense: 0, resist: { fire: 0, holy: 0, physical: 0 }, tags: [], dead: false,
            burn: null, burnStacks: 0, holyMark: null, ...over,
        });

        check('B3a tuning defaults: six item-effect blocks', () => {
            assert.equal(TUNING.itemEffect.emberReaper.cooldownMs, 400);
            assert.equal(TUNING.itemEffect.chainRelic.chance, 25);
            assert.equal(TUNING.itemEffect.ashVeil.duration, 3000);
            assert.equal(TUNING.itemEffect.judgeCirclet.chance, 30);
            assert.equal(TUNING.itemEffect.retortGrip.radius, 80);
            assert.equal(TUNING.itemEffect.sanctuarySignet.damagePercent, 12);
        });

        check('B3a descriptors registered with id/bucket/element/cooldown', () => {
            for (const [id, bucket, element] of B3A) {
                const desc = effects.getItemEffect(id);
                assert.ok(desc, `${id} registered`);
                assert.equal(desc.id, id, `${id} descriptor keeps id`);
                assert.equal(desc.bucket, bucket, `${id} bucket`);
                assert.equal(desc.element, element, `${id} element`);
                assert.ok(desc.cooldownMs > 0, `${id} cooldown`);
                assert.ok(Number.isFinite(desc.chance) && desc.chance >= 0 && desc.chance <= 100, `${id} chance normalized`);
            }
        });

        check('B3a six uniques carry stable uniqueEffectId and survive sanitize', () => {
            for (const [id] of B3A) {
                const tpl = UNIQUE_BY_KEY[id];
                assert.ok(tpl, `${id} template exists`);
                assert.equal(tpl.uniqueEffectId, id, `${id} effect id`);
                const clean = sanitizeItem({
                    id: `s_${id}`, kind: 'weapon', baseKey: tpl.baseKey, rarity: 'unique',
                    ilvl: 26, req: 1, name: tpl.name, affixes: [], mods: [], sockets: [],
                    durability: 40, uniqueKey: id, uniqueEffectId: id,
                });
                assert.equal(clean.uniqueEffectId, id);
            }
        });

        check('B3a ember_reaper stacks a burn on hit', () => {
            const w = makeWorld(); const r = makeRun(); const m = makeMonster();
            WorldSystem.prototype.fxEmberReaper.call(w, r, { monster: m });
            assert.equal(m.burnStacks, 1);
            assert.ok(m.burn && m.burn.dps >= 1, 'burn dot attached');
        });

        check('B3a chain_relic procs light AoE on kill, excludes corpse, no status', () => {
            const w = makeWorld(); const r = makeRun(); const m = makeMonster();
            const aoe = [];
            w.applyAoE = (run, parts, x, y, radius, opts) => aoe.push({ parts, x, y, radius, opts });
            Math.random = () => 0; // roll 0 < 概率，强制过检
            WorldSystem.prototype.fxChainRelic.call(w, r, { monster: m });
            assert.equal(aoe.length, 1);
            assert.equal(aoe[0].parts[0].element, 'light');
            assert.equal(aoe[0].opts.exclude, m.id);
            assert.equal(aoe[0].opts.noStatus, true);
        });

        check('B3a ash_veil grants all-resist + move speed buff on hurt', () => {
            const w = makeWorld(); const r = makeRun();
            WorldSystem.prototype.fxAshVeil.call(w, r);
            const buff = r.player.buffs.find((b) => b.id === 'ash_veil');
            assert.ok(buff, 'ash veil buff present');
            assert.ok(buff.mods.some((x) => x.stat === 'allRes' && x.value > 0));
            assert.ok(buff.mods.some((x) => x.stat === 'moveSpeed' && x.value > 0));
        });

        check('B3a judge_circlet stacks holy mark on proc', () => {
            const w = makeWorld(); const r = makeRun(); const m = makeMonster();
            const marks = [];
            w.applyHolyMark = (run, mm) => marks.push(mm);
            Math.random = () => 0;
            WorldSystem.prototype.fxJudgeCirclet.call(w, r, { monster: m });
            assert.equal(marks.length, 1);
            assert.equal(marks[0], m);
        });

        check('B3a retort_grip reflects holy AoE around player on hurt', () => {
            const w = makeWorld(); const r = makeRun();
            const aoe = [];
            w.applyAoE = (run, parts, x, y, radius, opts) => aoe.push({ parts, x, y, radius, opts });
            WorldSystem.prototype.fxRetortGrip.call(w, r);
            assert.equal(aoe.length, 1);
            assert.equal(aoe[0].parts[0].element, 'holy');
            assert.equal(aoe[0].opts.source, 'retort_grip');
            assert.equal(aoe[0].opts.noStatus, true);
        });

        check('B3a sanctuary_signet grants damage buff on cast', () => {
            const w = makeWorld(); const r = makeRun();
            WorldSystem.prototype.fxSanctuarySignet.call(w, r);
            const buff = r.player.buffs.find((b) => b.id === 'sanctuary_signet');
            assert.ok(buff, 'sanctuary buff present');
            assert.ok(buff.mods.some((x) => x.stat === 'damagePercent' && x.value > 0));
        });

        check('B3a routing matches bucket through registry collection', () => {
            const profile = createProfile('sorceress');
            profile.equipment.weapon = sanitizeItem({
                id: 'r_ember', kind: 'weapon', baseKey: 'staff2', rarity: 'unique', ilvl: 26,
                req: 1, name: '烬镰杖', affixes: [], mods: [], sockets: [], durability: 40,
                uniqueKey: 'ember_reaper', uniqueEffectId: 'ember_reaper',
            });
            const run = {};
            assert.equal(effects.collectItemEffects(run, profile, 'onAttack', 0).length, 1);
            assert.equal(effects.collectItemEffects(run, profile, 'onKill', 0).length, 0);
        });

        check('B3a onAttack effects only proc on matching element', () => {
            // 生产环境 HANDLERS 在 WorldSystem 构造时注册；本测试不构造实例，这里补登记一次复刻生产状态。
            WorldSystem.prototype.registerItemEffectHandlers();
            const emberTpl = UNIQUE_BY_KEY.ember_reaper;
            const emberProfile = createProfile('sorceress');
            emberProfile.equipment.weapon = sanitizeItem({
                id: 'r_ember', kind: 'weapon', baseKey: emberTpl.baseKey, rarity: 'unique', ilvl: 26,
                req: 1, name: emberTpl.name, affixes: [], mods: [], sockets: [], durability: 40,
                uniqueKey: 'ember_reaper', uniqueEffectId: 'ember_reaper',
            });
            const judgeTpl = UNIQUE_BY_KEY.judge_circlet;
            const judgeProfile = createProfile('paladin');
            judgeProfile.equipment.helm = sanitizeItem({
                id: 'r_judge', kind: 'helm', baseKey: judgeTpl.baseKey, rarity: 'unique', ilvl: 26,
                req: 1, name: judgeTpl.name, affixes: [], mods: [], sockets: [], durability: 40,
                uniqueKey: 'judge_circlet', uniqueEffectId: 'judge_circlet',
            });
            const w = makeWorld(); const run = {};
            // 烬镰杖：物理命中不叠燃烧，火焰命中才叠。
            let m = makeMonster();
            effects.dispatchItemEffects(w, run, emberProfile, 'onAttack', { monster: m, elements: ['physical'] }, 0);
            assert.equal(m.burnStacks, 0, 'ember reaper does not proc on physical hit');
            m = makeMonster();
            effects.dispatchItemEffects(w, run, emberProfile, 'onAttack', { monster: m, elements: ['fire'] }, 0);
            assert.equal(m.burnStacks, 1, 'ember reaper procs on fire hit');
            // 裁断盔：物理命中不叠审判，神圣命中才叠（概率掷 0 必过）。
            Math.random = () => 0;
            let j = makeMonster();
            effects.dispatchItemEffects(w, run, judgeProfile, 'onAttack', { monster: j, elements: ['physical'] }, 0);
            assert.equal(j.holyMark, null, 'judge circlet does not proc on physical hit');
            j = makeMonster();
            effects.dispatchItemEffects(w, run, judgeProfile, 'onAttack', { monster: j, elements: ['holy'] }, 0);
            assert.ok(j.holyMark, 'judge circlet procs on holy hit');
        });
    } finally {
        Math.random = origRandom;
        console.log = origLog;
    }
}

// --- B3b 狂战 + 德鲁伊 + 通用机制暗金（2026-12-25） ---
{
    const effects = await import('../src/game/itemEffects.js');
    const { UNIQUE_BY_KEY } = await import('../src/game/data/items.js');
    const origLog = console.log;
    console.log = () => {};
    try {
        const B3B = [
            ['blood_ring', 'onKill', 'physical'],
            ['skull_splitter', 'onAttack', 'physical'],
            ['giant_bane', 'onAttack', 'physical'],
            ['pack_call', 'onKill', 'nature'],
            ['moss_carapace', 'onHurt', 'nature'],
            ['spring_root', 'onKill', 'nature'],
            ['grab_line', 'onKill', 'physical'],
        ];
        const makeWorld = () => ({
            time: 1000,
            world: { profile: { level: 5, skills: {}, classId: 'berserker' } },
            addFloating() {}, effect() {}, toast() {}, refreshStats() {}, queueHealFloat() {},
            addBuff: WorldSystem.prototype.addBuff,
            addRage(run, n) { this._rage = (this._rage || 0) + n; },
            damageMonster() {},
        });
        const makeRun = () => ({
            depth: 0, player: { hp: 80, level: 5, mana: 30, buffs: [], x: 0, y: 0 },
            stats: { maxLife: 100, maxMana: 60, critChance: 0, damagePercent: 0, magicFind: 0, goldFind: 0 },
            blessings: null, allies: [], monsters: [],
        });
        const makeMonster = (over = {}) => ({
            id: 'm1', x: 10, y: 0, radius: 10, level: 1, hp: 1000, maxHp: 1000,
            defense: 0, resist: { fire: 0, holy: 0, physical: 0 }, tags: [], dead: false,
            burn: null, burnStacks: 0, holyMark: null, ...over,
        });

        check('B3b tuning defaults: seven item-effect blocks', () => {
            assert.equal(TUNING.itemEffect.bloodRing.cooldownMs, 1000);
            assert.equal(TUNING.itemEffect.skullSplitter.damageRatio, 0.25);
            assert.equal(TUNING.itemEffect.giantBane.maxStacks, 5);
            assert.equal(TUNING.itemEffect.packCall.boostRatio, 0.20);
            assert.equal(TUNING.itemEffect.mossCarapace.healPerWolfRatio, 0.04);
            assert.equal(TUNING.itemEffect.springRoot.manaAmount, 8);
            assert.equal(TUNING.itemEffect.grabLine.goldFind, 25);
        });

        check('B3b descriptors registered with bucket/element/cooldown', () => {
            for (const [id, bucket, element] of B3B) {
                const desc = effects.getItemEffect(id);
                assert.ok(desc, `${id} registered`);
                assert.equal(desc.bucket, bucket, `${id} bucket`);
                assert.equal(desc.element, element, `${id} element`);
                assert.ok(desc.cooldownMs > 0, `${id} cooldown`);
            }
        });

        check('B3b seven uniques carry stable uniqueEffectId and survive sanitize', () => {
            for (const [id] of B3B) {
                const tpl = UNIQUE_BY_KEY[id];
                assert.ok(tpl, `${id} template exists`);
                assert.equal(tpl.uniqueEffectId, id, `${id} effect id`);
                const clean = sanitizeItem({
                    id: `s_${id}`, kind: 'weapon', baseKey: tpl.baseKey, rarity: 'unique', ilvl: 26,
                    req: 1, name: tpl.name, affixes: [], mods: [], sockets: [], durability: 40,
                    uniqueKey: id, uniqueEffectId: id,
                });
                assert.equal(clean.uniqueEffectId, id);
            }
        });

        check('B3b blood_ring stacks rage on kill', () => {
            const w = makeWorld(); const r = makeRun();
            WorldSystem.prototype.fxBloodRing.call(w, r);
            assert.equal(w._rage, TUNING.itemEffect.bloodRing.stacks);
        });

        check('B3b skull_splitter only hits on crit, physical extra with no recursion guard', () => {
            const w = makeWorld(); const r = makeRun(); const m = makeMonster();
            const hits = [];
            w.damageMonster = (run, mm, parts, opts) => hits.push({ parts, opts });
            WorldSystem.prototype.fxSkullSplitter.call(w, r, { monster: m, damage: 100, crit: false });
            assert.equal(hits.length, 0);
            WorldSystem.prototype.fxSkullSplitter.call(w, r, { monster: m, damage: 100, crit: true });
            assert.equal(hits.length, 1);
            assert.equal(hits[0].parts[0].element, 'physical');
            assert.equal(hits[0].opts.noItemEffect, true);
            assert.ok(hits[0].parts[0].amount >= 1);
        });

        check('B3b giant_bane stacks on boss/elite, spares normal monster', () => {
            const w = makeWorld(); const r = makeRun();
            const boss = makeMonster({ id: 'boss', isBoss: true });
            WorldSystem.prototype.fxGiantBane.call(w, r, { monster: boss });
            assert.ok(boss.armorBreak && boss.armorBreak.stacks === 1);
            const normal = makeMonster({ id: 'normal' });
            WorldSystem.prototype.fxGiantBane.call(w, r, { monster: normal });
            assert.equal(normal.armorBreak, undefined);
        });

        check('B3b pack_call boosts and heals living wolves, noop without wolves', () => {
            const w = makeWorld(); const r = makeRun();
            const w1 = { type: 'wolf', hp: 50, maxHp: 100, damage: 20 };
            const w2 = { type: 'wolf', hp: 80, maxHp: 100, damage: 20 };
            r.allies = [w1, w2];
            WorldSystem.prototype.fxPackCall.call(w, r);
            for (const wolf of [w1, w2]) {
                assert.ok(wolf.packBoostUntil > 1000);
                assert.equal(wolf.packBoostMult, 1 + TUNING.itemEffect.packCall.boostRatio);
                assert.ok(wolf.hp > (wolf === w1 ? 50 : 80));
            }
            const empty = makeRun();
            WorldSystem.prototype.fxPackCall.call(w, empty);
            assert.equal(empty.allies.length, 0);
        });

        check('B3b moss_carapace heals by wolf count, noop without wolves', () => {
            const w = makeWorld(); const r = makeRun();
            r.allies = [{ type: 'wolf', hp: 1 }, { type: 'wolf', hp: 1 }];
            WorldSystem.prototype.fxMossCarapace.call(w, r);
            assert.ok(r.player.hp > 80, 'healed by two wolves');
            const lonely = makeRun();
            const before = lonely.player.hp;
            WorldSystem.prototype.fxMossCarapace.call(w, lonely);
            assert.equal(lonely.player.hp, before);
        });

        check('B3b spring_root restores hp and mana on kill', () => {
            const w = makeWorld(); const r = makeRun();
            WorldSystem.prototype.fxSpringRoot.call(w, r);
            assert.equal(r.player.hp, 80 + TUNING.itemEffect.springRoot.healAmount);
            assert.equal(r.player.mana, 30 + TUNING.itemEffect.springRoot.manaAmount);
        });

        check('B3b grab_line grants magic/gold find buff on kill', () => {
            const w = makeWorld(); const r = makeRun();
            WorldSystem.prototype.fxGrabLine.call(w, r);
            const buff = r.player.buffs.find((b) => b.id === 'grab_line');
            assert.ok(buff, 'grab line buff present');
            assert.ok(buff.mods.some((x) => x.stat === 'magicFind' && x.value > 0));
            assert.ok(buff.mods.some((x) => x.stat === 'goldFind' && x.value > 0));
        });

        check('B3b routing matches bucket through registry collection', () => {
            const profile = createProfile('berserker');
            profile.equipment.weapon = sanitizeItem({
                id: 'r_blood', kind: 'ring', baseKey: 'ring0', rarity: 'unique', ilvl: 20,
                req: 1, name: '嗜血战戒', affixes: [], mods: [], sockets: [], durability: 40,
                uniqueKey: 'blood_ring', uniqueEffectId: 'blood_ring',
            });
            const run = {};
            assert.equal(effects.collectItemEffects(run, profile, 'onKill', 0).length, 1);
            assert.equal(effects.collectItemEffects(run, profile, 'onAttack', 0).length, 0);
        });
    } finally {
        console.log = origLog;
    }
}

// --- B4 套装断点 2/4 与狂战血掠者雏形（2026-12-25） ---
{
    const items = await import('../src/game/itemFactory.js');
    const { SETS, SET_BY_KEY, BASE_BY_KEY, baseCompatibleWithClass } = await import('../src/game/data/items.js');
    const { activeSetBonuses, countSetPieces } = await import('../src/game/player.js');
    const { createRng } = await import('../src/game/rng.js');

    const slotFor = (item) => (item.slot === 'ring' ? 'ring1' : item.slot);
    const equipN = (profile, setKey, n) => {
        for (const k of Object.keys(profile.equipment)) profile.equipment[k] = null;
        const set = SET_BY_KEY[setKey];
        const rng = createRng(20261225);
        set.pieces.slice(0, n).forEach((piece) => {
            const item = items.createSetItem(rng, set, piece, 30);
            profile.equipment[slotFor(item)] = item;
        });
    };
    const bonusesOf = (profile, setKey) =>
        activeSetBonuses(profile).active.filter((a) => a.set.key === setKey).map((a) => a.pieces);

    check('B4 six sets use 2/4 breakpoints, max breakpoint equals piece count', () => {
        assert.equal(SETS.length, 6);
        for (const s of SETS) {
            const bps = s.bonuses.map((b) => b.pieces);
            assert.deepEqual(bps, [2, 4], `${s.key} breakpoints`);
            assert.equal(Math.max(...bps), s.pieces.length, `${s.key} breakpoint vs pieces`);
        }
    });

    check('B4 blood_reaver berserker set activates 2/4 and drops 4 when a piece leaves', () => {
        const p = createProfile('berserker');
        equipN(p, 'blood_reaver', 2);
        assert.deepEqual(bonusesOf(p, 'blood_reaver'), [2]);
        equipN(p, 'blood_reaver', 4);
        assert.deepEqual(bonusesOf(p, 'blood_reaver'), [2, 4]);
        equipN(p, 'blood_reaver', 3);
        assert.deepEqual(bonusesOf(p, 'blood_reaver'), [2]);
        assert.equal(countSetPieces(p)['blood_reaver'], 3);
    });

    check('B4 emberwalker reaches 4-piece bonus only with all four', () => {
        const p = createProfile('sorceress');
        equipN(p, 'emberwalker', 3);
        assert.deepEqual(bonusesOf(p, 'emberwalker'), [2]);
        equipN(p, 'emberwalker', 4);
        assert.deepEqual(bonusesOf(p, 'emberwalker'), [2, 4]);
    });

    check('B4 berserker set weapon base is berserker-only, armor pieces neutral', () => {
        const set = SET_BY_KEY['blood_reaver'];
        const axe = set.pieces.find((p) => p.baseKey === 'axe2');
        assert.ok(axe, 'berserker axe piece exists');
        assert.ok(baseCompatibleWithClass(BASE_BY_KEY[axe.baseKey], 'berserker'));
        assert.ok(!baseCompatibleWithClass(BASE_BY_KEY[axe.baseKey], 'paladin'));
        for (const piece of set.pieces.filter((p) => p.baseKey !== 'axe2')) {
            assert.ok(!BASE_BY_KEY[piece.baseKey].classes || BASE_BY_KEY[piece.baseKey].classes.length === 0
                || BASE_BY_KEY[piece.baseKey].classes.includes('berserker'), piece.key);
        }
    });
}

// --- B5-a 装备词条净增减纯函数（2026-12-25） ---
{
    const mk = (mods) => ({ affixes: [], mods: mods.map(([stat, value]) => ({ stat, value })), sockets: [], runeword: null });
    const byStat = (list) => Object.fromEntries(list.map((d) => [d.stat, d]));

    check('B5-a diff: 涨 / 跌 / 持平 / 单边分别标记', () => {
        const cand = mk([['life', 20], ['critChance', 8], ['mana', 30], ['critDamage', 30]]);
        const cur = mk([['life', 10], ['critChance', 8], ['mana', 30], ['fireRes', 12]]);
        const diff = byStat(diffItemStats(cand, cur));
        assert.equal(diff.life.value, 10);
        assert.equal(diff.life.flat, false);
        assert.equal(diff.critChance.value, 0);
        assert.equal(diff.critChance.flat, true);
        assert.equal(diff.mana.flat, true);
        assert.equal(diff.critDamage.value, 30);
        assert.equal(diff.fireRes.value, -12);
    });

    check('B5-a diff: 空当前件时全部按候选正向计算', () => {
        const cand = mk([['life', 25], ['lifesteal', 4]]);
        const diff = byStat(diffItemStats(cand, {}));
        assert.equal(diff.life.value, 25);
        assert.equal(diff.lifesteal.value, 4);
        assert.equal(Object.keys(diff).length, 2);
    });

    check('B5-a diff: reqReduction 不计入面板汇总', () => {
        const cand = mk([['life', 20], ['reqReduction', 8]]);
        const cur = mk([['life', 10]]);
        const diff = byStat(diffItemStats(cand, cur));
        assert.ok(!diff.reqReduction);
        assert.equal(diff.life.value, 10);
    });
}

// --- B5-b 失败结算回顾纯函数（2026-12-25） ---
{
    check('B5-b 时长格式化：0 / 分秒 / 小数 / 负数降级', () => {
        assert.equal(formatDeathDuration(0), '0:00');
        assert.equal(formatDeathDuration(75), '1:15');
        assert.equal(formatDeathDuration(0.5), '0:01');
        assert.equal(formatDeathDuration(-9), '0:00');
        assert.equal(formatDeathDuration(undefined), '0:00');
    });
    check('B5-b 原因文案：来源 · 动作标签 · 元素，physical 不重复元素', () => {
        const text = describeDeathCause({ source: '烈焰骷髅', action: 'explosion', element: 'fire' });
        assert.ok(text.includes('烈焰骷髅'));
        assert.ok(text.includes('爆炸'));
        assert.ok(text.includes('火焰'));
        assert.ok(!text.includes('explosion'));
        const phys = describeDeathCause({ source: '蛮族战士', element: 'physical' });
        assert.equal(phys, '蛮族战士');
        const empty = describeDeathCause(null);
        assert.equal(empty, '');
    });
    check('B5-b 原因文案：未知动作代码不外露，trap: 前缀归为陷阱', () => {
        const unknown = describeDeathCause({ source: '幽魂', action: 'mystery_skill', element: 'cold' });
        assert.ok(!unknown.includes('mystery_skill'));
        assert.ok(unknown.includes('幽魂'));
        const trap = describeDeathCause({ source: '地刺', action: 'trap:poison', element: 'poison' });
        assert.ok(trap.includes('陷阱'));
    });
    check('B5-b 原因文案：缺字段安全降级', () => {
        assert.equal(describeDeathCause({ source: '', element: '', action: '' }), '');
        assert.equal(describeDeathCause({ source: '毒蛛', element: 'poison' }), '毒蛛 · 毒素');
    });
}

// --- 首领冲锋：前摇读取 ability.distance/telegraph/speed，结束后按距离/速度提交突进 ---
{
    const w = Object.create(WorldSystem.prototype);
    w.time = 1000;
    w.world = { view: { shake: 0 }, profile: { level: 1 } };
    w.tutorial = { active: false };
    w.effect = () => {};
    w.sfx = { play() {} };
    w.damagePlayer = () => {};
    const run = {
        depth: 5, player: { x: 535, y: 500, radius: 14, hp: 100, buffs: [] },
        monsters: [], telegraphs: [], bossZones: [], map: {},
    };
    const m = {
        id: 'b1', key: 'charon', x: 500, y: 500, radius: 27, level: 5, hp: 1000, maxHp: 1000,
        defense: 0, resist: {}, tags: [], damage: 20, dead: false,
        abilities: [], chargeWindup: 0, chargeDir: null, chargeMeta: null, dash: null,
        facingDir: { x: 1, y: 0 }, attackTimer: 0, attackCd: 1.5, attackSeq: 0,
        disableUntil: 0, phase: 1, accent: '#ff7a3c',
    };
    check('charge enters telegraph windup from config, does not dash immediately', () => {
        const ability = { id: 'charge', cooldown: 8000, distance: 260, damage: 2.2, telegraph: 700 };
        w.triggerBossAbility(run, m, ability);
        assert.equal(m.chargeWindup, 700, 'windup reads ability.telegraph');
        assert.equal(m.chargeMeta.distance, 260, 'distance reads ability.distance');
        assert.equal(m.chargeMeta.speed, 500, 'speed defaults to 500');
        assert.ok(m.chargeMeta.damage > 0, 'charge damage stored');
        assert.equal(m.dash, null, 'no dash during windup');
    });
    check('charge commits dash after windup, remaining = distance / speed', () => {
        w.updateBoss(run, m, 700, 0.7, 35);
        assert.equal(m.chargeWindup, 0);
        assert.ok(m.dash, 'dash committed after windup');
        assert.equal(m.dash.speed, 500);
        assert.ok(Math.abs(m.dash.remaining - 260 / 500) < 1e-9, 'remaining derived from distance/speed');
        assert.equal(m.chargeMeta, null);
    });
}

if (!process.exitCode) console.log(`ALL PASS (${ok.length})`);
