/**
 * 音效批量合成：用 ffmpeg 的 aevalsrc 现场算波形，产出 14 个短音效到 assets/audio/sfx/。
 *
 * 为什么是合成不是找素材：现在 30 个槽全是 todo，游戏靠程序化兜底发声。
 * 先给一版"能听、风格统一、体积小"的占位音，槽位就能标 done；
 * 以后换真人录音/买素材，只改 assets.json 的 file 与 state，不动代码。
 *
 * 用法：node tools/gen-sfx.mjs [--force]
 * 特性：单声道 22.05kHz、mp3 96k，14 个文件合计约 100KB 量级。
 */
import { mkdir, stat, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'audio', 'sfx');
const force = process.argv.includes('--force');

const TAU = '2*PI';
const noise = (seed) => `(${0.6}*(random(${seed})*2-1))`;

/**
 * 一条音效 = 段时长 + 一个 ffmpeg 表达式（t 为秒）。
 * 设计口径：打击音走"噪声瞬态 + 低频体"，技能音走向上扫频，UI 走极短高频点。
 */
const RECIPES = {
  // 普攻挥砍：极短噪声 + 下滑音
  atk: { dur: 0.14, expr: `0.5*exp(-t*26)*${noise(11)} + 0.55*exp(-t*18)*sin(${TAU}*(520-1600*t)*t)` },
  // 命中：短促、闷
  hit: { dur: 0.11, expr: `0.6*exp(-t*34)*${noise(12)} + 0.65*exp(-t*24)*sin(${TAU}*130*t)` },
  // 暴击：命中 + 高频金属尾
  crit: { dur: 0.26, expr: `0.55*exp(-t*20)*sin(${TAU}*(900-1800*t)*t) + 0.35*exp(-t*16)*${noise(13)}` },
  // 击杀：低频体 + 尾巴
  kill: { dur: 0.36, expr: `0.6*exp(-t*7)*sin(${TAU}*(95+30*exp(-t*8))*t) + 0.28*exp(-t*6)*${noise(14)}` },
  // 技能释放：上扫
  skill: { dur: 0.3, expr: `0.5*exp(-t*7)*sin(${TAU}*(320+1500*t)*t) + 0.12*exp(-t*10)*${noise(15)}` },
  // 大招：下沉 + 颤音
  ult: { dur: 0.8, expr: `0.5*exp(-t*3.2)*sin(${TAU}*(760-520*t)*t)*(0.75+0.25*sin(${TAU}*17*t)) + 0.18*exp(-t*2)*${noise(16)}` },
  // 升级：两音上行
  level: { dur: 0.42, expr: `0.42*exp(-t*5)*(lt(t,0.16)*sin(${TAU}*523.25*t)+gte(t,0.16)*sin(${TAU}*783.99*(t-0.16)))` },
  // 拾取：亮点
  loot: { dur: 0.2, expr: `0.36*exp(-t*15)*(sin(${TAU}*1240*t)+0.55*sin(${TAU}*1860*t))` },
  // 开箱：摩擦噪声 + 提示音
  chest: { dur: 0.46, expr: `0.3*exp(-t*4)*${noise(17)}*0.7 + 0.38*exp(-t*9)*gte(t,0.16)*sin(${TAU}*900*(t-0.16))` },
  // 受伤：低而钝
  hurt: { dur: 0.22, expr: `0.55*exp(-t*12)*sin(${TAU}*165*t) + 0.3*exp(-t*18)*${noise(18)}*0.7` },
  // 头目登场：低频轰鸣
  boss: { dur: 0.95, expr: `0.58*exp(-t*2.1)*sin(${TAU}*56*t) + 0.22*exp(-t*1.4)*${noise(19)}*0.6` },
  // 治疗：柔和上行
  heal: { dur: 0.5, expr: `0.36*exp(-t*4)*sin(${TAU}*(440+240*t)*t)*(0.82+0.18*sin(${TAU}*6*t))` },
  // UI 点击：极短高频点
  ui_click: { dur: 0.055, expr: `0.32*exp(-t*60)*sin(${TAU}*2100*t)` },
  // UI 打开：两个音
  ui_open: { dur: 0.22, expr: `0.32*exp(-t*11)*(lt(t,0.08)*sin(${TAU}*660*t)+gte(t,0.08)*sin(${TAU}*880*(t-0.08)))` },
};

await mkdir(OUT, { recursive: true });

const rows = [];
let total = 0;
for (const [name, r] of Object.entries(RECIPES)) {
  const file = join(OUT, `${name}.mp3`);
  let exists = false;
  try { exists = (await stat(file)).size > 0; } catch {}
  if (exists && !force) {
    total += (await stat(file)).size;
    rows.push(`${name.padEnd(9)} 已存在，跳过`);
    continue;
  }
  // ffmpeg 的 filtergraph 用逗号分隔过滤器，表达式内部的逗号必须转义成 \,
  const src = `aevalsrc=${r.expr.replace(/,/g, '\\,')}:s=22050:d=${r.dur}`;
  await run('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', src,
    '-af', `afade=t=out:st=${Math.max(0, r.dur - 0.02)}:d=0.02,volume=0.9`,
    '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '96k',
    file,
  ]);
  const size = (await stat(file)).size;
  total += size;
  rows.push(`${name.padEnd(9)} ${(size / 1024).toFixed(1).padStart(6)} KB  ${r.dur}s`);
}

// 文件落地就把资源槽标 done（只标确实存在的）
const assetsPath = join(ROOT, 'data', 'assets.json');
const table = JSON.parse(await readFile(assetsPath, 'utf8'));
let touched = 0;
for (const [key, slot] of Object.entries(table.items || {})) {
  if (!slot || typeof slot.file !== 'string' || !slot.file.startsWith('audio/sfx/')) continue;
  try {
    const size = (await stat(join(ROOT, 'assets', slot.file))).size;
    if (size > 0 && slot.state !== 'done') { slot.state = 'done'; touched += 1; }
  } catch {}
}
if (touched) await writeFile(assetsPath, `${JSON.stringify(table, null, 2)}\n`, 'utf8');

console.log(rows.join('\n'));
console.log(`\n合计 ${(total / 1024).toFixed(1)} KB · 新增标记 done ${touched} 槽`);
if (touched) console.log('接着跑：node tools/gen-gameData.mjs');