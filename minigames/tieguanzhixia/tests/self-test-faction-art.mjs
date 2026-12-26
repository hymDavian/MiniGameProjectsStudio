/**
 * 阵营换皮美术接入：单位/英雄/建筑/机制图标路径落盘，绘制键按阵营隔离。
 * 运行：node tests/self-test-faction-art.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const state = { pass: 0, fail: 0 };
function assert(cond, message) { if (!cond) throw new Error(message); }
async function test(name, fn) {
    try {
        await fn();
        state.pass += 1;
        console.log('  ✓ ' + name);
    } catch (error) {
        state.fail += 1;
        console.log('  ✗ ' + name + ' — ' + (error && error.message ? error.message : String(error)));
    }
}

const UNITS = {
    'iron-crown': ['worker', 'shield', 'archer', 'rider', 'wader', 'medic', 'flyer', 'crossbow', 'spearman', 'priest', 'catapult', 'knight', 'militia', 'scout', 'ram', 'engineer', 'pyromancer', 'warlock'],
    'wild-clan': ['worker', 'axeman', 'thrower', 'wolf-rider', 'headhunter', 'shaman', 'beast'],
    'bone-legion': ['worker', 'skeleton', 'bone-archer', 'ghoul', 'death-knight', 'crypt-witch', 'bone-golem'],
    wildwood: ['worker', 'thorn-guard', 'stalker', 'treant', 'hawk-rider', 'druid', 'ancient-guardian'],
    'magma-empire': ['worker', 'hammer-infantry', 'musketeer', 'mortar', 'siege-tank', 'sapper', 'fire-bomber', 'magma-beast'],
};
const HEROES = {
    'iron-crown': ['hero_guard.webp', 'hero_ranger.webp', 'hero_mage.webp', 'hero_iron-crown_cleric.webp', 'hero_iron-crown_lancer.webp', 'hero_iron-crown_gunner.webp', 'hero_iron-crown_commander.webp'],
    'wild-clan': ['hero_wild-clan_blood-chief.webp', 'hero_wild-clan_wolf-mother.webp', 'hero_wild-clan_prophet-shaman.webp', 'hero_wild-clan_beastlord.webp'],
    'bone-legion': ['hero_bone-legion_bone-lord.webp', 'hero_bone-legion_lich.webp', 'hero_bone-legion_banshee-queen.webp', 'hero_bone-legion_death-prince.webp'],
    wildwood: ['hero_wildwood_wood-warden.webp', 'hero_wildwood_wind-runner.webp', 'hero_wildwood_arch-druid.webp', 'hero_wildwood_ancient-one.webp'],
    'magma-empire': ['hero_magma-empire_forge-prince.webp', 'hero_magma-empire_musket-captain.webp', 'hero_magma-empire_flame-priest.webp', 'hero_magma-empire_siege-lord.webp'],
};
const BUILDINGS = {
    'wild-clan': ['keep', 'barracks', 'stable', 'abbey', 'siegeWorkshop', 'granary', 'tower', 'wall'],
    'bone-legion': ['keep', 'barracks', 'taxOffice', 'abbey', 'tower', 'granary', 'wall'],
    wildwood: ['keep', 'barracks', 'stable', 'abbey', 'spring', 'tower', 'wall'],
    'magma-empire': ['keep', 'barracks', 'siegeWorkshop', 'pyromancerAcademy', 'abbey', 'tower', 'wall'],
};

console.log('\n## 素材落盘');
await test('各族士兵立绘齐全', () => {
    for (const [faction, ids] of Object.entries(UNITS)) {
        for (const id of ids) {
            const file = faction === 'iron-crown' ? 'unit_ally_' + id + '.webp' : 'unit_ally_' + faction + '_' + id + '.webp';
            assert(existsSync(join(ROOT, 'public/images/units', file)), '缺 ' + file);
        }
    }
});
await test('各族英雄立绘齐全', () => {
    for (const files of Object.values(HEROES)) {
        for (const file of files) assert(existsSync(join(ROOT, 'public/images/heroes', file)), '缺 ' + file);
    }
});
await test('各族建筑换皮与月亮井齐全', () => {
    for (const [faction, kinds] of Object.entries(BUILDINGS)) {
        for (const kind of kinds) {
            assert(existsSync(join(ROOT, 'public/images/structures/building_' + faction + '_' + kind + '.webp')), '缺战场建筑 ' + faction + '/' + kind);
            const uiName = kind === 'spring' ? faction + '-moonwell.webp' : faction + '-' + kind + '.webp';
            assert(existsSync(join(ROOT, 'art/characters/tgx/buildings', uiName)), '缺界面建筑 ' + uiName);
        }
    }
});
await test('机制图标齐全', () => {
    for (const id of ['totem', 'corpse', 'stealth', 'root', 'magma-breath', 'moon-well']) {
        assert(existsSync(join(ROOT, 'public/images/icons/skill_' + id + '.webp')), '缺 skill_' + id);
    }
});

console.log('\n## 绘制键隔离');
await test('新族兵种键带阵营前缀，不回落铁冠图', async () => {
    const { allyArtKey } = await import('../src/world/unitArt.js');
    assert(allyArtKey({ kind: 'worker' }, 'wild-clan') === 'ally_wild-clan_worker', '氏族工人键');
    assert(allyArtKey({ kind: 'spearman' }, 'iron-crown') === 'ally_spearman', '铁冠长枪键');
    assert(allyArtKey({ kind: 'shield' }, 'iron-crown') === 'ally_shield', '铁冠盾兵键');
});
await test('新族英雄键带阵营，铁冠扩编英雄可取键', async () => {
    const { heroArtKey, heroUsesIronCrownArt, heroRigKey } = await import('../src/world/heroArt.js');
    assert(!heroUsesIronCrownArt({ id: 'blood-chief', factionId: 'wild-clan' }), '氏族英雄不走铁冠骨骼');
    assert(heroArtKey({ id: 'blood-chief', factionId: 'wild-clan' }) === '', 'Node 无 Image 时英雄图未加载');
    assert(heroRigKey({ id: 'blood-chief', factionId: 'wild-clan' }) === 'hero_wild-clan_blood-chief', '氏族英雄骨骼键');
    assert(heroRigKey({ id: 'cleric', factionId: 'iron-crown' }) === 'hero_iron-crown_cleric', '铁冠扩编英雄骨骼键');
    assert(heroRigKey({ id: 'guard', factionId: 'iron-crown' }) === 'hero_guard', '铁冠开局英雄沿用原骨骼键');
    const src = readFileSync(join(ROOT, 'src/world/heroArt.js'), 'utf8');
    assert(src.includes("'wild-clan:blood-chief'"), '登记氏族英雄键');
    assert(src.includes('hero_iron-crown_cleric.webp'), '登记薇拉立绘');
});
await test('部位图集已装配进骨骼清单', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'public/characters/units/unit-rigs.json'), 'utf8'));
    const keys = [
        'ally_militia', 'ally_knight', 'ally_catapult', 'ally_ram', 'ally_wild-clan_wolf-rider',
        'hero_iron-crown_cleric', 'hero_iron-crown_commander', 'hero_wild-clan_blood-chief',
        'hero_wildwood_ancient-one', 'hero_magma-empire_siege-lord', 'hero_bone-legion_bone-lord',
    ];
    for (const key of keys) {
        const def = manifest.units[key];
        assert(def && def.atlas && Array.isArray(def.parts) && def.parts.length >= 3, '缺骨骼 ' + key);
        assert(existsSync(join(ROOT, def.atlas)), '缺图集 ' + def.atlas);
    }
    for (const key of ['hero_bone-legion_banshee-queen', 'hero_iron-crown_gunner', 'ally_scout', 'ally_wildwood_druid', 'hero_wild-clan_wolf-mother']) {
        assert(!manifest.units[key], '对不回立绘的图集不应写入骨骼 ' + key);
    }
    assert(manifest.units.hero_guard && manifest.units.ally_shield, '原有骨骼仍在');
});
await test('玩家建筑按阵营换皮，敌方仍用默认图', async () => {
    const { structureArtKey } = await import('../src/world/structureArt.js');
    assert(structureArtKey({ kind: 'keep', team: 'player' }, 'wild-clan') === 'wild-clan:keep', '氏族王城');
    assert(structureArtKey({ kind: 'keep', team: 'enemy' }, 'wild-clan') === 'keep', '敌方王城不换皮');
    assert(structureArtKey({ kind: 'spring', team: 'neutral' }, 'wildwood') === 'wildwood:spring', '林间月亮井');
    assert(structureArtKey({ kind: 'keep', team: 'player' }, 'iron-crown') === 'keep', '铁冠保持原图');
});

console.log('\n合计 ' + (state.pass + state.fail) + ' 项，通过 ' + state.pass + '，失败 ' + state.fail);
process.exit(state.fail > 0 ? 1 : 0);
