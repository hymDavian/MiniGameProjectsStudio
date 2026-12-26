// 阶段 A：默认只读核对；--write 只更新清单的自动生成段。无需启动预览或构建。
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { ART, MENU_ART_KEYS, artPath, skillIconKey } from '../src/game/artAssets.js';
import { ELEMENTS } from '../src/game/data/core.js';
import { BASES, UNIQUES, SETS, RUNEWORDS, RUNES, GEM_TYPES, GEM_TIER_NAMES, setPieceDef } from '../src/game/data/items.js';
import { BLESSINGS, BLESSING_ATOMS, BLESSING_RARITIES, BLESSING_TAGS } from '../src/game/data/blessings.js';
import { BOSSES, ELITE_MODS, MONSTERS, pickBoss } from '../src/game/data/monsters.js';
import { BOSS_SPECIAL_DROPS, bossSpecialDropForDepth } from '../src/game/data/bossLoot.js';
import { bossKeyForDepth, QUEST_CHAPTERS, QUEST_ENDLESS_UNLOCK_DEPTH } from '../src/game/data/quests.js';
import { createRng } from '../src/game/rng.js';

const file = path => new URL(`../${path}`, import.meta.url);
const read = path => readFileSync(file(path), 'utf8').replace(/\r\n/g, '\n');
const report = 'docs/design/stage-a-data.md';
const marker = '<!-- stage-a-data:generated -->';
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !['--write', '--check'].includes(args[0]))) {
    throw new Error('用法：node scripts/stage-a-data.mjs [--check|--write]');
}

// 模拟 boot.js 注入本地配置，不能静态提前导入依赖 tuning.js 的模块。
globalThis.window = { __PM_PROJECT_CONFIGS__: { 'src/config/game.json': JSON.parse(read('src/config/game.json')) } };
const { TUNING } = await import('../src/config/tuning.js');
const { CLASSES } = await import('../src/game/data/classes.js');
const { createProfile, sanitizeProfile, deriveStats } = await import('../src/game/player.js');
const { resolveBranch, snapshotBranchesToRun } = await import('../src/game/skillBranches.js');
const { buildSlotsSaveSnapshot, serializeCloudPayloadSnapshot } = await import('../src/game/worldSaveCore.js');
const { WorldSystem } = await import('../src/game/world.js');
const { MAP_H, MAP_W } = await import('../src/game/dungeon.js');
const items = await import('../src/game/itemFactory.js');
const blessings = await import('../src/game/blessings.js');
const rng = createRng(20261224);
const errors = [];
const notes = [];
const output = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const roundTrip = data => JSON.parse(JSON.stringify(data));
const noop = () => {};

function index(label, rows, field = 'key') {
    const byId = new Map();
    check(rows.length > 0, `${label} 空表`);
    for (const row of rows) {
        const id = row[field];
        check(typeof id === 'string' && /^[A-Za-z][\w.-]*$/.test(id), `${label} 非法 ${field}: ${id}`);
        check(!byId.has(id), `${label} 重复 ${field}: ${id}`);
        byId.set(id, row);
    }
    return byId;
}

function table(title, headings, rows) {
    const line = row => `| ${row.map(cell => String(cell ?? '—').replaceAll('|', '\\|')).join(' | ')} |`;
    output.push(`### ${title}（${rows.length}）`, '', line(headings), line(headings.map(() => '---')), ...rows.map(line), '');
}

const classes = index('职业', CLASSES, 'id');
const skills = index('技能', CLASSES.flatMap(c => c.skills), 'id');
const bases = index('底材', BASES);
const uniques = index('暗金', UNIQUES);
const sets = index('套装', SETS);
const pieces = index('套装部件', SETS.flatMap(s => s.pieces));
const runes = index('符文', RUNES);
const gems = index('宝石', GEM_TYPES);
const words = index('符文之语', RUNEWORDS);
const monsters = index('怪物', MONSTERS);
const bosses = index('首领', BOSSES);
index('精英词缀', ELITE_MODS);
index('祝福', BLESSINGS, 'id');

const slot = buildSlotsSaveSnapshot({ savedProfiles: [] });
const cloud = JSON.parse(serializeCloudPayloadSnapshot({ savedProfiles: [] }));
const version = createProfile('sorceress').version;
const classList = [...classes.keys()].join('、');
check(classList === 'sorceress、paladin、berserker、druid', `A1 职业基线变动：${classList}`);
check(version === 7 && slot.version === 3 && cloud.version === 3, 'A1 档案/槽负载版本变动');
check(uniques.size === 33 && sets.size === 6 && pieces.size === 24, 'A1 暗金/套装/部件数量变动');
check(runes.size === 33 && gems.size === 6 && GEM_TIER_NAMES.length === 5, 'A1 材料基线变动');
check(TUNING.monster.maxDepth === 99, 'A1 层数上限变动');

function checkClasses(owner, ids = []) {
    for (const id of ids) check(classes.has(id), `${owner} 未知职业 ${id}`);
}
function allowed(base) {
    if (!base) return '缺底材';
    return CLASSES.filter(c => !items.isClassIncompatible({ kind: base.kind, baseKey: base.key }, c.id))
        .map(c => c.name).join('、');
}

const passive = TUNING.passive;
const pct = value => `${Number((value * 100).toFixed(3))}%`;
const costs = {
    inferno: `每秒 ${pct(passive.infernoManaPerSecRatio)} 蓝，结束冷却 ${passive.infernoPostChannelCdMs}`,
    orb_flash: `每秒 ${pct(passive.orbFlashManaPerSecRatio)} 蓝，结束冷却 ${passive.orbFlashPostChannelCdMs}`,
    blessed_blade: `开关，命中 ${pct(passive.blessedBladeManaPerHitRatio)} 蓝`,
    double_edge: `开关，命中 ${pct(passive.doubleEdgeSelfLossRatio)} 血`,
    damage_convert: `开关，命中 ${pct(passive.damageConvertManaPerHitRatio)} 蓝`,
    werewolf_form: '开关',
    summon_bear: `另有死亡冷却 ${passive.druidBearDeathCd || 30000}`,
};
const skillRows = [];
const icons = new Map();
for (const cls of CLASSES) {
    const profile = createProfile(cls.id);
    check(profile.classId === cls.id && profile.version === version && cls.skills.length === 4, `A1 ${cls.id} 建档/技能数异常`);
    profile.level = 40;
    for (const skill of cls.skills) {
        const owner = `${cls.id}/${skill.id}`;
        const branches = index(`${owner} 分支`, skill.branches, 'id');
        check(branches.size >= 2 && branches.has('original'), `${owner} 缺原路线或分支数不符`);
        const key = skillIconKey(cls.id, skill.id);
        const path = artPath(key);
        const asset = path ? statSync(file(path), { throwIfNoEntry: false }) : null;
        check(Object.hasOwn(ART, key) && MENU_ART_KEYS.includes(key) && asset?.isFile() && asset.size > 0,
            `${owner} 技能图标缺注册、预载或非空文件：${key} → ${path}`);
        icons.set(key, path);
        check(Object.hasOwn(profile.skills, skill.id), `${owner} 档案缺技能键`);
        profile.skills[skill.id] = 1;
        for (const b of skill.branches) {
            profile.skillBranches[skill.id] = b.id;
            const restored = sanitizeProfile(roundTrip(profile));
            const run = {};
            snapshotBranchesToRun(restored, run);
            check(restored?.version === version && restored.classId === cls.id && restored.skills[skill.id] === 1
                && run.skillBranches[skill.id] === b.id && resolveBranch(restored, run, skill.id)?.id === b.id,
                `${owner}/${b.id} 档案或进本快照往返失败`);
            const cd = b.cooldown > 0 ? b.cooldown : skill.cooldown;
            check(b.type && b.element && Number.isFinite(skill.mana) && skill.mana >= 0 && Number.isFinite(cd)
                && cd > 0 && Number.isInteger(skill.unlock) && skill.unlock > 0, `${owner}/${b.id} 配置字段异常`);
            if (!Object.hasOwn(ELEMENTS, b.element)) {
                const msg = `${owner}/${b.id} 的 ${b.element} 不在 ELEMENTS 元素目录`;
                if (b.id === 'nature_spirit' && b.element === 'nature') notes.push(`${msg}；当前为治疗/移速召唤标签。`);
                else errors.push(msg);
            }
            skillRows.push([cls.id, skill.id, b.id, b.name, b.type, skill.mana, cd, b.element,
                (b.tags ?? skill.tags)?.join('、'), skill.unlock, costs[b.id] ?? (b.type === 'passive' ? '被动，见说明' : null)]);
        }
    }
}
check(icons.size === skills.size, '技能图标键冲突');
table('技能分支', ['职业', 'skillId', '分支', '名称', '类型', '起手蓝', '配置冷却 ms', '元素', '标签', '解锁', '特殊规则'], skillRows);
table('技能图标', ['图标键', '源文件'], [...icons]);

function verifyItem(item, expected) {
    const saved = items.sanitizeItem(roundTrip(item));
    for (const [key, value] of Object.entries({ id: item.id, ...expected })) {
        check(value != null && item[key] === value && saved?.[key] === value, `${item.name} 制造/清洗丢失 ${key}=${value}`);
    }
    return saved;
}

table('装备底材', ['key', '名称', '种类', '孔上限', '可用职业'], BASES.map(b => {
    checkClasses(b.key, b.classes);
    check(Number.isInteger(b.sockets) && b.sockets >= 0 && allowed(b), `${b.key} 孔数/职业错误`);
    verifyItem(items.createEquipment(rng, b.req, 'normal', b.key), { baseKey: b.key });
    return [b.key, b.name, b.weaponType ?? b.kind, b.sockets, allowed(b)];
}));

function namedItem(def, set) {
    const base = bases.get(def.baseKey);
    const owner = set ? `套装部件 ${set.key}/${def.key}` : `暗金 ${def.key}`;
    check(base, `${owner} 缺底材 ${def.baseKey}`);
    let item;
    if (base && set) {
        check(setPieceDef(set.key, def.key) === def, `${owner} 无法按键查回`);
        item = verifyItem(items.createSetItem(rng, set, def, def.ilvl),
            { baseKey: base.key, setKey: set.key, setPieceKey: def.key });
    } else if (base) {
        item = verifyItem(items.createUniqueItem(rng, def, def.ilvl), { baseKey: base.key, uniqueKey: def.key });
    }
    return [def.key, def.name, def.baseKey, item?.sockets.length, base?.sockets, allowed(base)];
}
const gearFields = ['key', '名称', 'baseKey', '初始孔', '底材上限', '可用职业'];
table('暗金', gearFields, UNIQUES.map(def => namedItem(def)));
table('套装部件', ['套装 key', '套名', '断点', ...gearFields], SETS.flatMap(s => {
    index(`${s.key} 部件`, s.pieces);
    const counts = s.bonuses.map(b => b.pieces);
    check(counts.length && counts.every(n => Number.isInteger(n) && n > 0 && n <= s.pieces.length)
        && Math.max(...counts) === s.pieces.length, `${s.key} 套装断点与部件数不符`);
    return s.pieces.map(p => [s.key, s.name, counts.join('/'), ...namedItem(p, s)]);
}));

const stacks = items.createStackInventory();
function material(item, key) {
    check(Object.hasOwn(stacks, key) && items.materialKey(items.sanitizeItem(roundTrip(item))) === key
        && items.materialKey(items.stackItemFromMaterialKey(key)) === key, `堆叠材料无法按键往返 ${key}`);
    return key;
}
table('符文', ['key', '名称', '材料键'], RUNES.map(r => [r.key, r.name, material(items.makeRune(r.key), `rune:${r.key}`)]));
table('宝石', ['key', '名称', ...GEM_TIER_NAMES], GEM_TYPES.map(g => {
    check(g.tiers.length === GEM_TIER_NAMES.length, `${g.key} 宝石等级不全`);
    return [g.key, g.name, ...GEM_TIER_NAMES.map((_, tier) => material(items.makeGem(g.key, tier), `gem:${g.key}:${tier}`))];
}));

table('符文之语', ['key', '名称', '顺序', '孔数', '底材种类 → 可用职业'], RUNEWORDS.map(word => {
    for (const key of word.runes) check(runes.has(key), `${word.key} 缺符文 ${key}`);
    check(word.runes.length && word.bases.length, `${word.key} 空配方`);
    const types = word.bases.map(type => {
        const choices = BASES.filter(b => (b.weaponType ?? b.kind) === type && b.sockets >= word.runes.length);
        check(choices.length, `${word.key} 缺 ${word.runes.length} 孔底材 ${type}`);
        for (const b of choices) {
            const item = items.createEquipment(rng, b.req, 'normal', b.key);
            item.maxSockets = word.runes.length;
            item.sockets = Array(item.maxSockets).fill(null);
            for (const key of word.runes) items.socketItem(item, items.makeRune(key), rng);
            const saved = verifyItem(item, { baseKey: b.key });
            check(saved?.runeword?.key === word.key && word.runes.every((r, i) => saved.sockets[i]?.key === r),
                `${word.key} 在 ${b.key} 未按键合成/保存`);
        }
        return `${type} → ${[...new Set(choices.map(allowed))].join(' / ')}`;
    });
    return [word.key, word.name, word.runes.join(' → '), word.runes.length, types.join('；')];
}));

// 固定种子抽查掉落入口；穷举的制造与清洗检查见上。数组位置不作为模板身份。
for (const rarity of ['unique', 'set', 'normal']) {
    // 已发现断链时，不把无效底材交给制造器，以保留全部具体错误。
    if (errors.length) break;
    const ilvl = rarity === 'unique' ? UNIQUES[0].ilvl : SETS[0].pieces[0].ilvl;
    const drop = items.rollDropItem(rng, { rarity, ilvl });
    check(drop.rarity === rarity && bases.has(drop.baseKey)
        && (rarity !== 'unique' || uniques.get(drop.uniqueKey)?.baseKey === drop.baseKey)
        && (rarity !== 'set' || setPieceDef(drop.setKey, drop.setPieceKey)?.baseKey === drop.baseKey),
        `${rarity} 掉落模板键不符`);
}

table('普通怪物', ['key', '名称', '行为', '起始层'], MONSTERS.map(m => [m.key, m.name, m.ai, m.minDepth]));
table('精英词缀', ['key', '名称'], ELITE_MODS.map(m => [m.key, m.name]));
const endless = new Set();
for (let depth = 1; depth <= TUNING.monster.maxDepth; depth++) {
    const key = bossKeyForDepth(depth);
    if (depth < QUEST_ENDLESS_UNLOCK_DEPTH) {
        check(bosses.has(key) && !bosses.get(key).endlessOnly, `主线 ${depth} 层首领错误 ${key}`);
        check(bossSpecialDropForDepth(depth)?.bossKey === key, `主线 ${depth} 层缺专属暗金 ${key}`);
    } else {
        check(!key, `无尽 ${depth} 层意外绑定章节 ${key}`);
        endless.add(pickBoss(depth).key);
    }
}
for (const [boss, unique] of Object.entries(BOSS_SPECIAL_DROPS)) {
    check(bosses.has(boss) && uniques.has(unique), `专属掉落引用缺失 ${boss} → ${unique}`);
}

// 逐项让真实首领调度器触发。未知 id 也会落入预警兜底，因此不能用“没有抛错”判断通过。
const world = WorldSystem.prototype;
function probeAbility(def, a) {
    const shots = [];
    const hits = [];
    const ctx = Object.assign(Object.create(world), {
        rng, time: 1000, world: { view: { shake: 0 } }, effect: noop, emitQuestFact: noop,
        spawnProjectile: p => shots.push(p), damagePlayer: (_, damage) => hits.push(damage),
        applyPlayerSlow: run => { run.slowed = true; },
    });
    const run = { depth: 10, monsters: [], telegraphs: [], player: { x: 535, y: 500, radius: 14 },
        map: { tiles: new Uint8Array(MAP_W * MAP_H).fill(1) } };
    const m = ctx.createBoss(def, 500, 500, run.depth, rng);
    m.abilities = m.abilities.filter(entry => entry.id === a.id);
    for (const entry of m.abilities) entry.timer = 0;
    ctx.updateBoss(run, m, 1, 0.001, 35);
    switch (a.id) {
        case 'fan': {
            // 扇形弹幕先进入前摇预警；推到前摇结束后再校验弹幕数量。
            if (!m.fanWindup) return false;
            const tele = a.telegraph || 600;
            ctx.time += tele;
            ctx.updateBoss(run, m, tele, tele / 1000, 35);
            return shots.length === a.count && shots.every(p => p.owner === 'monster' && p.parts[0].amount > 0);
        }
        case 'summon': return monsters.has(a.monster) && run.monsters.length === a.count
            && run.monsters.every(add => add.key === a.monster && add.summonedBy === m.id);
        case 'charge': {
            // 前摇阶段：先进入 chargeWindup 锁定朝向与距离，尚未突进；过完前摇才提交 dash。
            if (!m.chargeWindup || m.dash) return false;
            const tele = m.chargeWindup;
            ctx.time += tele;
            ctx.updateBoss(run, m, tele, tele / 1000, 35);
            if (!m.dash) return false;
            // 推进突进帧直到命中玩家。
            ctx.updateBoss(run, m, 16, 0.05, 35);
            return m.dash.hitPlayer && hits[0] > 0;
        }
        case 'water_prison':
            ctx.updateBossZones(run, 16);
            return run.slowed && hits[0] > 0 && run.bossZones[0]?.radius === a.radius;
        case 'root':
        case 'slam':
        case 'nova':
            if (run.telegraphs[0]?.until !== ctx.time + a.telegraph || run.telegraphs[0]?.radius !== a.radius) return false;
            ctx.time += a.telegraph;
            ctx.updateTelegraphs(run, 16);
            return hits[0] > 0 && (a.id !== 'root' || (a.root > 0 && run.player.rootUntil === ctx.time + a.root));
        default: return false;
    }
}
const abilityIds = new Set();
table('首领', ['key', '名称', '主线层', '无尽', '能力 id（召唤 → 怪物）', '专属暗金'], BOSSES.map(b => {
    const chapter = QUEST_CHAPTERS.find(c => c.bossKey === b.key);
    check(endless.has(b.key) && !!chapter !== !!b.endlessOnly, `${b.key} 主线/无尽池不符`);
    index(`${b.key} 能力`, b.abilities, 'id');
    for (const a of b.abilities) {
        abilityIds.add(a.id);
        check(a.cooldown > 0 && probeAbility(b, a), `${b.key} 首领能力不可识别或行为不符：${a.id} ${a.monster ?? ''}`);
    }
    return [b.key, b.name, chapter && `${chapter.fromDepth}–${chapter.toDepth}`, endless.has(b.key) ? '是' : '否',
        b.abilities.map(a => a.monster ? `${a.id} → ${a.monster}` : a.id).join('、'), BOSS_SPECIAL_DROPS[b.key]];
}));

const atomUses = new Map();
// 普通调用直接核对字面键；非物理伤害还用模板字符串动态查询。
for (const path of ['src/game/world.js', 'src/game/blessings.js']) {
    for (const [, key] of read(path).matchAll(/\bblessingQuery\(\s*[^,()]+,\s*['"]([^'"]+)['"]/g)) {
        check(Object.hasOwn(BLESSING_ATOMS, key), `${path} 查询未知祝福原子 ${key}`);
    }
}
if (world.damageMonster.toString().includes('`element.${element}`')) {
    for (const element of Object.keys(ELEMENTS)) {
        const key = `element.${element}`;
        if (element === 'physical' || Object.hasOwn(BLESSING_ATOMS, key)) continue;
        if (['magic', 'holy', 'nature'].includes(element)) notes.push(`非物理伤害动态查询 ${key}，无对应原子，按 0 加成处理。`);
        else errors.push(`伤害查询未知祝福原子 ${key}`);
    }
}
function atoms(owner, list) {
    check(list.length > 0, `${owner} 原子为空`);
    return list.map(a => {
        check(Object.hasOwn(BLESSING_ATOMS, a.key) && BLESSING_ATOMS[a.key].key === a.key, `${owner} 未知祝福原子 ${a.key}`);
        atomUses.set(a.key, (atomUses.get(a.key) ?? 0) + 1);
        return a.effect ? `${a.key}:${a.effect}` : a.key;
    }).join('、');
}
table('祝福', ['id', '名称', '稀有度', '职业', '标签', '原子键'], BLESSINGS.map(b => {
    checkClasses(b.id, b.classes);
    check(Object.hasOwn(BLESSING_RARITIES, b.rarity), `${b.id} 未知稀有度 ${b.rarity}`);
    for (const tag of b.tags) check(Object.hasOwn(BLESSING_TAGS, tag), `${b.id} 未知共鸣 ${tag}`);
    const text = atoms(b.id, b.atoms);
    const runtime = blessings.createBlessingRuntime({ seed: 42 });
    blessings.acquireBlessing(runtime, { id: b.id });
    const saved = blessings.serializeBlessingRuntime(runtime);
    const restored = blessings.restoreBlessingRuntime(roundTrip(saved));
    check(saved.instances[0]?.id === b.id && restored.instances[0]?.id === b.id, `${b.id} 祝福检查点往返失败`);
    for (const a of b.atoms) {
        const snap = restored.snapshot;
        const routed = a.key?.startsWith('proc.') ? snap.procs[a.key.slice(5)]?.some(p => p.effect && p.effect === a.effect)
            : a.when ? snap.conditional.some(c => c.key === a.key)
                : snap.statMods.some(m => m.atom === a.key) || Object.hasOwn(snap.queries, a.key);
        check(routed, `${b.id} 原子未进入运行时汇总 ${a.key}`);
    }
    return [b.id, b.name, b.rarity, b.classes?.join('、') ?? '通用', b.tags.join('、'), text];
}));
table('共鸣', ['标签', '件数', '原子键'], Object.entries(BLESSING_TAGS).flatMap(([tag, def]) =>
    def.tiers.map(t => [tag, t.count, atoms(`${tag}/${t.count}`, t.atoms)])));
table('祝福原子', ['key', '名称', '属性字段', '配方与共鸣引用数'], Object.entries(BLESSING_ATOMS).map(([key, def]) => {
    check(def.key === key, `原子目录键不一致 ${key} → ${def.key}`);
    return [key, def.name, def.stat, atomUses.get(key) ?? 0];
}));

// 属性型原子和查询型原子分开汇总。用未满血的相同面板对比真实药水入口。
// 药引走属性汇总链路（stats.potionPower），单路加算：回复量 = 基础 × (1 + potionPower/100)，
// 不再从祝福查询表取值，避免双读叠加。
function potionGain(withBlessing) {
    const profile = createProfile('sorceress');
    const runtime = blessings.createBlessingRuntime({ seed: 42 });
    if (withBlessing) blessings.acquireBlessing(runtime, { id: 'potion_guide' });
    const stats = deriveStats(profile, { blessings: blessings.blessingStatMods(runtime) });
    const run = { player: { hp: 1, potionCd: 0 }, stats: { ...stats, maxLife: 1000 }, blessings: runtime, depth: 1 };
    const ctx = { world: { profile, run }, time: 0, canCombatAct: () => true, addFloating: noop, queueSave: noop, refreshUI: noop };
    check(world.usePotion.call(ctx, 'hp', true).ok, '药引对照试验未能使用药水');
    return { gain: run.player.hp - 1, power: stats.potionPower, query: blessings.blessingQuery(runtime, 'vital.potionPower') };
}
const control = potionGain(false);
const guided = potionGain(true);
check(guided.gain > control.gain, `药引 potion_guide 未提高药水回复：未选/选 1 级回复 ${control.gain}/${guided.gain}`);
const expectedGuided = Math.round(control.gain * (1 + guided.power / 100));
check(guided.gain === expectedGuided, `药引 potion_guide 回复量与属性汇总不一致：实际 ${guided.gain}，预期 ${expectedGuided}（potionPower=${guided.power}，查询表=${guided.query}）`);
if (guided.gain !== control.gain) notes.push(`药引 potion_guide：满血上限 1000、初始生命 1，未选/选 1 级分别回复 ${control.gain}/${guided.gain}；属性汇总 potionPower=${guided.power}，单路加算生效。`);

const counts = `职业 ${classes.size}，技能 ${skills.size} / 分支 ${skillRows.length} / 图标 ${icons.size}，底材 ${bases.size}，暗金 ${uniques.size}，套装 ${sets.size} / 部件 ${pieces.size}，符文之语 ${words.size}，符文 ${runes.size}，宝石 ${gems.size}×${GEM_TIER_NAMES.length}，怪物 ${monsters.size}，首领 ${bosses.size} / 能力 ${BOSSES.flatMap(b => b.abilities).length} 条 ${abilityIds.size} 种，祝福 ${BLESSINGS.length} / 原子 ${atomUses.size} 种被引用、目录 ${Object.keys(BLESSING_ATOMS).length} 种。`;
console.log(counts);
for (const note of notes) console.warn(`提示：${note}`);
const [manual, previous, extra] = read(report).split(marker);
check(previous != null && extra == null, `${report} 需要唯一生成标记`);
const generated = [
    '', '', '## 自动核对结果', '',
    `档案版本 ${version}，本地/云端槽负载 ${slot.version}/${cloud.version}，层数上限 ${TUNING.monster.maxDepth}。${counts}`, '',
    ...notes.map(note => `- ${note}`), '', ...output,
].join('\n');
if (!errors.length && args[0] === '--write') {
    writeFileSync(file(report), manual + marker + generated);
} else if (!errors.length) {
    check(previous === generated, '清单与源码不符，请先审核标识与兼容性，再运行 --write 更新生成段');
}
if (errors.length) {
    for (const error of errors) console.error(`失败：${error}`);
    process.exitCode = 1;
} else {
    console.log(args[0] === '--write' ? `已更新 ${report}` : 'A1/A4 数据清单与引用检查通过');
}
