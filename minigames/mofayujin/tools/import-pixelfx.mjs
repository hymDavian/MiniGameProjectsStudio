#!/usr/bin/env node
/**
 * 把 pixelfx（MIT，https://github.com/patch-gg/pixelfx）的精选效果烘成静态序列帧。
 *
 *   node tools/import-pixelfx.mjs [--source <pixelfx 仓库路径>] [--fps 12]
 *
 * - 用 pixelfx 自带的 tools/render.mjs --sheet 导出透明 PNG + Aseprite 风格 JSON；
 * - 12fps 采样（像素动画的常规节奏），再转 WebP 无损压体积；
 * - 产出 public/effect_assets/pixelfx/<key>/{sheet.webp,frames.json,effect.meta.json}；
 * - 生成 src/adapters/pixelFxCatalog.js（纯数据，运行时零 fetch、Node 可测）。
 *
 * 依赖：Node 18+、pixelfx 仓库、可选 ffmpeg（缺失时退回 PNG）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
    const i = args.indexOf('--' + name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const SOURCE = resolve(flag('source', 'G:/MyProjects/github/pixelfx'));
const FPS = Number(flag('fps', 12));
const OUT = join(ROOT, 'public', 'effect_assets', 'pixelfx');
const TMP = join(ROOT, '.pipeline', 'pixelfx-bake');

/** id → 游戏内语义名与用途；size 只用于文档，实际帧表从导出 JSON 读。 */
const EFFECTS = [
    // 刻意不选 ui/crit-number 与 ui/coin-collect：它们自带 "CRIT 125!" / "+14" 假数字，
    // 叠进真实战斗会显示并不存在的收益或伤害；本作已有真实的伤害飘字与收益 chip。
    { id: 'impacts/hit-spark', key: 'hit_spark', purpose: '普通命中火花' },
    { id: 'impacts/crit-hit', key: 'crit_hit', purpose: '暴击 / 高额伤害' },
    { id: 'impacts/blunt-hit', key: 'blunt_hit', purpose: '重击 / 法核受击 / 立墙' },
    { id: 'explosions/small-explosion', key: 'small_explosion', purpose: '敌人阵亡爆裂' },
    { id: 'arcane/magic-circle-cast', key: 'magic_circle', purpose: '建塔 / 进入节点法阵' },
    { id: 'arcane/mana-burst', key: 'mana_burst', purpose: '收益入账 / 波次能量' },
    { id: 'holy/heal', key: 'heal', purpose: '回复 / 治疗' },
    { id: 'ice/frost-nova', key: 'frost_nova', purpose: '减速 / 冰冻陷阱' },
    { id: 'lightning/lightning-strike', key: 'lightning_strike', purpose: '英雄技能 / 落雷' },
    { id: 'ui/level-up', key: 'level_up', purpose: '防御塔升级里程碑' },
    { id: 'ui/confetti', key: 'confetti', purpose: '结算胜利彩带' },
    { id: 'pickups/chest-open', key: 'chest_open', purpose: '远古宝箱掀盖' },
];

function run(cmd, argv, opts = {}) {
    const r = spawnSync(cmd, argv, { encoding: 'utf8', ...opts });
    if (r.error || r.status !== 0) throw new Error(`${cmd} ${argv.join(' ')} 失败：${r.error?.message || r.stderr || r.stdout}`);
    return r.stdout || '';
}

function bake() {
    if (!existsSync(join(SOURCE, 'tools', 'render.mjs'))) throw new Error(`找不到 pixelfx 仓库：${SOURCE}`);
    mkdirSync(TMP, { recursive: true }); // 覆盖式导出；临时目录留在 .pipeline/ 下，不参与构建
    const ids = EFFECTS.map(e => e.id);
    console.log(`烘焙 ${ids.length} 个效果 @ ${FPS}fps …`);
    run(process.execPath, [join(SOURCE, 'tools', 'render.mjs'), ...ids, '--sheet', '--fps', String(FPS), '--out', TMP]);

    const catalog = [];
    for (const effect of EFFECTS) {
        const name = effect.id.split('/')[1];
        const dir = join(TMP, effect.id);
        const json = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));
        const png = join(dir, `${name}.png`);
        const meta = json.meta.pixelfx;
        const frames = json.frames.map(f => ({ x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h }));
        const cols = meta.columns;
        const w = meta.frameSize[0], h = meta.frameSize[1];
        const fps = meta.fps;
        const duration = Math.round(1000 / fps);
        const target = join(OUT, effect.key);
        mkdirSync(target, { recursive: true });

        // WebP 无损保留 alpha 与像素硬边；ffmpeg 不在 PATH 时直接落 PNG。
        let sheet = 'sheet.webp';
        const webp = join(target, sheet);
        const ffmpeg = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', png,
            '-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', webp], { encoding: 'utf8' });
        if (ffmpeg.error || ffmpeg.status !== 0 || !existsSync(webp)) {
            sheet = 'sheet.png';
            copyFileSync(png, join(target, sheet));
        }
        const frameJson = {
            id: effect.id, key: effect.key, sheet,
            frameSize: [w, h], columns: cols, frames: frames.length,
            fps, frameDuration: duration, durationMs: Math.round(frames.length * duration),
            pivot: meta.pivot, loop: Boolean(meta.loop),
        };
        writeFileSync(join(target, 'frames.json'), JSON.stringify(frameJson, null, 2) + '\n');
        writeFileSync(join(target, 'effect.meta.json'), JSON.stringify({
            id: `pixelfx.${effect.key}`,
            title: `pixelfx · ${meta.name}`,
            purpose_zh: effect.purpose,
            source: { project: 'pixelfx', url: 'https://github.com/patch-gg/pixelfx', license: 'MIT', effect: effect.id },
            preview: { mode: 'sprite_sheet', sheet, frames: frames.length, fps },
            implementation: { hint: 'src/adapters/pixelFx.js' },
        }, null, 2) + '\n');
        catalog.push({ id: effect.id, key: effect.key, purpose: effect.purpose,
            frameSize: [w, h], columns: cols, count: frames.length,
            fps, frameDuration: duration, durationMs: frameJson.durationMs,
            pivot: meta.pivot, loop: Boolean(meta.loop),
            sheetPath: `effect_assets/pixelfx/${effect.key}/${sheet}` });
        console.log(`  ${effect.key.padEnd(18)} ${String(frames.length).padStart(3)} 帧  ${w}x${h}  ${sheet}`);
    }

    // 纯数据目录：运行时不 fetch JSON，Node 测试可直接 import。
    const sheets = Object.fromEntries(catalog.map(({ id, key, sheetPath, purpose, frameSize, columns,
        fps, frameDuration, durationMs, pivot, loop, count }) =>
        [key, { id, path: sheetPath, purpose, w: frameSize[0], h: frameSize[1],
            columns, count, fps, frameMs: frameDuration, durationMs, pivot, loop }]));
    const source = `// 由 tools/import-pixelfx.mjs 生成，请勿手改。\n`
        + `// 来源：pixelfx (MIT) https://github.com/patch-gg/pixelfx\n`
        + `export const PIXEL_FX_FPS = ${FPS};\n`
        + `export const PIXEL_FX_SHEETS = Object.freeze(${JSON.stringify(sheets, null, 2)});\n\n`
        + `/** 游戏事件 kind → pixelfx 序列帧；未列出的 kind 只走原有 Canvas 光环。 */\n`
        + `export const PIXEL_FX_KINDS = Object.freeze({\n`
        + Object.entries({
            hit: 'hit_spark', arrow: 'hit_spark', number: 'hit_spark',
            death: 'small_explosion', kill: 'small_explosion',
            blast: 'crit_hit', crit: 'crit_hit', trapDamage: 'crit_hit',
            trapSlow: 'frost_nova', trapRoot: 'magic_circle', frost: 'frost_nova',
            skill: 'lightning_strike', heal: 'heal',
            build: 'magic_circle', upgrade: 'level_up', level: 'magic_circle',
            coin: 'mana_burst', reward: 'mana_burst', wave: 'mana_burst',
            core_hit: 'blunt_hit', wall: 'blunt_hit',
            chest: 'chest_open', victory: 'confetti',
        }).map(([k, v]) => `    ${k}: '${v}',\n`).join('')
        + `});\n`;
    writeFileSync(join(ROOT, 'src', 'adapters', 'pixelFxCatalog.js'), source);

    // 许可归档（MIT 要求保留版权声明与许可文本）。
    for (const file of ['LICENSE', 'NOTICE.md']) {
        const from = join(SOURCE, file);
        if (existsSync(from)) copyFileSync(from, join(OUT, file === 'NOTICE.md' ? 'NOTICE.md' : 'LICENSE.txt'));
    }
    writeFileSync(join(OUT, 'README.md'), [
        '# pixelfx 序列帧', '',
        '从 [pixelfx](https://github.com/patch-gg/pixelfx)（MIT）导出的静态 sprite sheet，',
        '由 `node tools/import-pixelfx.mjs` 重新生成；不要手工覆盖已有资源 id。', '',
        '- 每个子目录：`sheet.webp`（透明帧网格）、`frames.json`（帧数/fps/pivot）、`effect.meta.json`（用途与来源）。',
        '- 运行时由 `src/adapters/pixelFx.js` 按 `pixelFxCatalog.js` 的纯数据逐帧绘制，不引入 pixelfx 运行时代码。',
        '- 版权声明见 `LICENSE.txt`、`NOTICE.md`（含 Sprite Fusion / Hollow Crown 的 MIT 归属）。', '',
        `采样帧率 ${FPS}fps，共 ${EFFECTS.length} 个效果。`, '',
    ].join('\n'));
    console.log(`完成。原始导出保留在 ${TMP}`);
}

bake();
