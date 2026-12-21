#!/usr/bin/env node
/**
 * 把 `copy-art` 登记到 art/manifest.json 的公共库音效同步进运行时静态目录。
 *
 *   先：node ../../tools/pipeline.mjs copy-art --game mofayujin --asset audio.sy.sfx.xxx
 *   再：node tools/sync-shared-audio.mjs
 *
 * 产出 public/audio/sfx/<语义名>.m4a 与 src/utils/soundBank.js（纯数据，运行时零 fetch）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'audio', 'sfx');
const MANIFEST = join(ROOT, 'art', 'manifest.json');

/** 语义名 → 公共库资源 id；与 src/utils/soundFx.js 的触发点一一对应。 */
const SOUND_MAP = Object.freeze({
    ui_click: 'audio.sy.sfx.ui_click',
    ui_back: 'audio.sy.sfx.ui_back',
    coin: 'audio.sy.sfx.coin',
    crit: 'audio.sy.sfx.crit',
    hit: 'audio.sy.sfx.hit',
    kill: 'audio.sy.sfx.enemy_die',
    blast: 'audio.sy.sfx.enemy_blast',
    chest: 'audio.sy.sfx.chest_open',
    skill: 'audio.sy.sfx.skill_cast',
    build: 'audio.sy.sfx.raise_stele',
    wall: 'audio.sy.sfx.shield_wall',
    frost: 'audio.sy.sfx.frost_prison',
    heal: 'audio.sy.sfx.heal',
    victory: 'audio.sy.sfx.victory',
    defeat: 'audio.sy.sfx.defeat',
    start: 'audio.sy.sfx.start_game',
    event: 'audio.sy.sfx.event_open',
    core_hit: 'audio.sy.sfx.hammer_smash',
    speed: 'audio.sy.sfx.star_dust',
    wave: 'audio.sy.sfx.bell_chime',
    draw: 'audio.sy.sfx.gacha_draw',
    group_heal: 'audio.sy.sfx.group_heal',
    shield_up: 'audio.sy.sfx.holy_light',
    fire_shot: 'audio.sy.sfx.fire_bolt',
    frost_shot: 'audio.sy.sfx.frost_arrow',
    charge: 'audio.sy.sfx.enemy_charge',
    research_done: 'audio.sy.sfx.stairs',
    shard: 'audio.sy.sfx.chisel_tap',
    poison: 'audio.sy.sfx.enemy_poison',
    unlock: 'audio.sy.sfx.story.story_ember',
});

/** 同名短音的最小间隔（ms），防止同帧叠音炸耳。 */
const MIN_GAP_MS = Object.freeze({
    ui_click: 45, ui_back: 90, coin: 110, crit: 130, hit: 70, kill: 130,
    blast: 140, chest: 500, skill: 180, build: 90, wall: 90, frost: 140,
    heal: 160, victory: 800, defeat: 800, start: 500, event: 180,
    core_hit: 180, speed: 90, wave: 260,
    draw: 180, group_heal: 200, shield_up: 200, fire_shot: 90, frost_shot: 100,
    charge: 200, research_done: 300, shard: 120, poison: 160, unlock: 400,
});

const copied = JSON.parse(readFileSync(MANIFEST, 'utf8')).copied || [];
const byId = new Map(copied.map(item => [item.id, item]));
mkdirSync(OUT, { recursive: true });
const bank = {};
for (const [name, id] of Object.entries(SOUND_MAP)) {
    const record = byId.get(id);
    if (!record) throw new Error(`${name} 未在 art/manifest.json 登记：先跑 copy-art --asset ${id}`);
    const source = join(ROOT, 'art', record.path);
    if (!existsSync(source)) throw new Error(`登记文件缺失：${record.path}`);
    const file = `${name}.m4a`;
    copyFileSync(source, join(OUT, file));
    bank[name] = { src: `audio/sfx/${file}`, assetId: id, gap: MIN_GAP_MS[name] || 100 };
}
writeFileSync(join(ROOT, 'src', 'utils', 'soundBank.js'),
    `// 由 tools/sync-shared-audio.mjs 生成，请勿手改。\n`
    + `// 来源：shared/art/audio（《噬渊回廊》入库音效，project-internal）。\n`
    + `export const SOUND_BANK = Object.freeze(${JSON.stringify(bank, null, 2)});\n`);
writeFileSync(join(OUT, 'README.md'), [
    '# 音效资源', '',
    '由 `tools/sync-shared-audio.mjs` 从 `art/audio/`（`copy-art` 登记的公共美术库副本）同步而来。',
    '登记来源与许可见 `art/manifest.json` 与 `shared/art/catalog.json`；运行时由 `src/utils/soundFx.js` 播放，',
    '加载失败静默回退到 WebAudio 合成短音。', '',
    `共 ${Object.keys(bank).length} 个短音效（m4a/AAC）。`, '',
].join('\n'));
console.log(`同步 ${Object.keys(bank).length} 个音效到 ${OUT}`);
