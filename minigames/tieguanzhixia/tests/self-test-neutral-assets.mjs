// 中立野怪 / 弩手 / 特效数据一致性自检（Node 直跑，不依赖浏览器）。
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { NEUTRAL_MONSTERS, NEUTRAL_FACTIONS, LEVEL_NEUTRAL_CAMPS, neutralMonsterById } from '../src/config/neutralMonsters.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const ok = (cond, msg) => { if (!cond) errors.push(msg); };

// 1. 怪物数量与族群齐全
const ids = Object.keys(NEUTRAL_MONSTERS);
ok(ids.length === 25, `中立怪物应为 25 只，实际 ${ids.length}`);
for (const faction of Object.keys(NEUTRAL_FACTIONS)) {
    const count = ids.filter(id => NEUTRAL_MONSTERS[id].faction === faction).length;
    ok(count === 5, `族群 ${faction} 应为 5 只，实际 ${count}`);
}

// 2. 每只怪物：本体图、攻击/受击特效图落盘；数值合法；掉落齐全
for (const id of ids) {
    const def = NEUTRAL_MONSTERS[id];
    ok(def.name, `${id} 缺名称`);
    const unitImg = join(root, 'public', 'images', 'units', `unit_neutral_${id}.webp`);
    ok(existsSync(unitImg), `缺本体图 ${unitImg}`);
    for (const fxKey of [def.attackFx, def.hitFx]) {
        const fxImg = join(root, 'public', 'images', 'vfx', `fx_neutral_${fxKey}.webp`);
        ok(existsSync(fxImg), `缺特效图 ${fxImg}`);
    }
    ok(def.hp > 0 && def.attack > 0 && def.speed > 0 && def.range > 0 && def.interval > 0, `${id} 数值非法`);
    ok(def.drops && def.drops.gold >= 0, `${id} 缺掉落`);
}

// 3. 关卡营地引用的怪物都存在；补员规则与地形标签齐全
for (const [level, camps] of Object.entries(LEVEL_NEUTRAL_CAMPS)) {
    for (const camp of camps) {
        for (const type of camp.types) {
            ok(Boolean(neutralMonsterById(type)), `关卡 ${level} 引用了不存在的怪物 ${type}`);
        }
        ok(camp.count > 0, `关卡 ${level} 营地数量为 0`);
        ok(Boolean(camp.terrainTag), `关卡 ${level} 营地缺 terrainTag`);
        if (camp.respawn) {
            ok(camp.respawn.interval > 0 && camp.respawn.maxTimes >= 0, `关卡 ${level} 营地补员规则非法`);
        }
    }
}

// 3b. 召唤/技能引用合法
const SKILL_TYPES = new Set(['buffAttack', 'buffSpeed', 'shield', 'slow', 'dot', 'armor', 'rangedResist', 'knockback']);
for (const id of ids) {
    const def = NEUTRAL_MONSTERS[id];
    if (def.summon) {
        ok(Boolean(neutralMonsterById(def.summon.id)), `${id} 召唤了不存在的怪物 ${def.summon.id}`);
        ok(def.summon.maxOnField > 0 && def.summon.count > 0, `${id} 召唤数量上限非法`);
    }
    if (def.skill) {
        ok(SKILL_TYPES.has(def.skill.type), `${id} 技能类型未知 ${def.skill.type}`);
    }
}

// 4. unitArt.js / combatVfx.js 登记的路径都落盘
const unitArt = readFileSync(join(root, 'src', 'world', 'unitArt.js'), 'utf8');
const artPaths = [...unitArt.matchAll(/public\/images\/units\/[\w-]+\.webp/g)].map(m => m[0]);
for (const p of artPaths) ok(existsSync(join(root, p)), `unitArt 缺文件 ${p}`);

const vfx = readFileSync(join(root, 'src', 'world', 'combatVfx.js'), 'utf8');
const vfxPaths = [...vfx.matchAll(/public\/images\/vfx\/[\w-]+\.webp/g)].map(m => m[0]);
for (const p of vfxPaths) ok(existsSync(join(root, p)), `combatVfx 缺文件 ${p}`);

// 5. 弩手配置（当前为敌方模板，不再走可训练 MIX_KINDS / pierce 旧字段）
const cfg = readFileSync(join(root, 'src', 'config', 'campaign.js'), 'utf8');
ok(/id: 'crossbow', kind: 'crossbow', name: '弩手'/.test(cfg), '弩手配置缺失（campaign.js）');
const crossbowImg = join(root, 'public', 'images', 'units', 'unit_ally_crossbow.webp');
ok(existsSync(crossbowImg), '缺弩手本体图');
ok(unitArt.includes('ally_crossbow'), 'unitArt 未登记 ally_crossbow');

// 6. manifest 登记的 units/vfx 文件落盘
const manifest = JSON.parse(readFileSync(join(root, 'src', 'partymaker-scenes', 'manifest.json'), 'utf8'));
for (const res of manifest.resources || []) {
    if (/images\/(units|vfx)\//.test(res.path)) {
        ok(existsSync(join(root, res.path)), `manifest 缺文件 ${res.path}`);
    }
}

if (errors.length) {
    console.error('自检失败：\n' + errors.map(e => ' - ' + e).join('\n'));
    process.exit(1);
}
console.log(`自检通过：${ids.length} 只中立怪、${artPaths.length} 条兵种图路径、${vfxPaths.length} 条特效路径、manifest ${manifest.resources.length} 条资源。`);
