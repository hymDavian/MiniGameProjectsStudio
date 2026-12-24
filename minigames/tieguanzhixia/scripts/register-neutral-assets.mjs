// 登记中立野怪/弩手美术与特效到 partymaker-scenes/manifest.json（幂等）。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'src', 'partymaker-scenes', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

const units = [
    ['unit_ally_crossbow', '小兵美术 · 我方弩手'],
    ['unit_neutral_fang_scout', '野怪美术 · 獠牙斥候'],
    ['unit_neutral_fang_slinger', '野怪美术 · 狼牙投石手'],
    ['unit_neutral_fang_alpha', '野怪美术 · 獠牙头狼'],
    ['unit_neutral_fang_shaman', '野怪美术 · 狼牙萨满'],
    ['unit_neutral_fang_king', '野怪美术 · 狼王'],
    ['unit_neutral_bone_grunt', '野怪美术 · 骸骨步兵'],
    ['unit_neutral_bone_bowman', '野怪美术 · 骸骨弓手'],
    ['unit_neutral_bone_guard', '野怪美术 · 骸骨卫士'],
    ['unit_neutral_bone_priest', '野怪美术 · 骸骨祭司'],
    ['unit_neutral_bone_knight', '野怪美术 · 骸骨骑士'],
    ['unit_neutral_rock_lizard', '野怪美术 · 岩壳蜥蜴'],
    ['unit_neutral_rock_caster', '野怪美术 · 岩壳术士'],
    ['unit_neutral_rock_priest', '野怪美术 · 岩壳祭司'],
    ['unit_neutral_rock_behemoth', '野怪美术 · 岩壳巨兽'],
    ['unit_neutral_rock_king', '野怪美术 · 岩壳王'],
    ['unit_neutral_bog_thrall', '野怪美术 · 沼泽仆从'],
    ['unit_neutral_bog_spitter', '野怪美术 · 沼泽喷吐者'],
    ['unit_neutral_bog_toad', '野怪美术 · 沼泽蟾蜍'],
    ['unit_neutral_bog_seer', '野怪美术 · 沼泽先知'],
    ['unit_neutral_bog_mother', '野怪美术 · 沼泽母蛛'],
    ['unit_neutral_wind_dart', '野怪美术 · 风翼飞镖'],
    ['unit_neutral_wind_hawk', '野怪美术 · 风翼隼'],
    ['unit_neutral_wind_thrower', '野怪美术 · 风翼投掷手'],
    ['unit_neutral_wind_roc', '野怪美术 · 风翼大鹏'],
    ['unit_neutral_wind_priest', '野怪美术 · 风翼祭司'],
];

const fx = [
    ['fx_neutral_fang_attack', '野怪特效 · 爪牙攻击'],
    ['fx_neutral_fang_hit', '野怪特效 · 爪牙受击'],
    ['fx_neutral_fang_king_attack', '野怪特效 · 狼王攻击'],
    ['fx_neutral_fang_king_hit', '野怪特效 · 狼王受击'],
    ['fx_neutral_bone_attack', '野怪特效 · 骸骨攻击'],
    ['fx_neutral_bone_hit', '野怪特效 · 骸骨受击'],
    ['fx_neutral_bone_knight_attack', '野怪特效 · 骸骨骑士攻击'],
    ['fx_neutral_bone_knight_hit', '野怪特效 · 骸骨骑士受击'],
    ['fx_neutral_rock_attack', '野怪特效 · 岩壳攻击'],
    ['fx_neutral_rock_hit', '野怪特效 · 岩壳受击'],
    ['fx_neutral_rock_king_attack', '野怪特效 · 岩壳王攻击'],
    ['fx_neutral_rock_king_hit', '野怪特效 · 岩壳王受击'],
    ['fx_neutral_bog_attack', '野怪特效 · 沼泽攻击'],
    ['fx_neutral_bog_hit', '野怪特效 · 沼泽受击'],
    ['fx_neutral_bog_mother_attack', '野怪特效 · 母蛛攻击'],
    ['fx_neutral_bog_mother_hit', '野怪特效 · 母蛛受击'],
    ['fx_neutral_wind_attack', '野怪特效 · 翼风攻击'],
    ['fx_neutral_wind_hit', '野怪特效 · 翼风受击'],
    ['fx_neutral_wind_roc_attack', '野怪特效 · 大鹏攻击'],
    ['fx_neutral_wind_roc_hit', '野怪特效 · 大鹏受击'],
];

const existing = new Set((manifest.resources || []).map(r => r.path));
const add = (path, name) => {
    if (existing.has(path)) return;
    manifest.resources.push({ path, name, category: 'ui' });
    existing.add(path);
};

for (const [id, name] of units) {
    add(`public/images/units/${id}.webp`, name);
}
for (const [id, name] of fx) {
    add(`public/images/vfx/${id}.webp`, name);
}

manifest.revision = (manifest.revision || 28) + 1;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`registered ${manifest.resources.length} resources, revision ${manifest.revision}`);
