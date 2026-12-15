/**
 * 由 data/*.json 生成 data/gameData.js（运行时唯一数据入口）。
 *
 *   node tools/gen-gameData.mjs
 *
 * 物编保存时会用同样的规则重新生成，两边必须保持一致；
 * 改动这里的段位/默认值，记得同步 object-editor/editor.js 的 SECTIONS。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, '..', 'data');

/** 段位顺序 + 缺省值（缺文件时不炸，给空容器） */
export const SECTIONS = [
  { key: 'meta', kind: 'obj' },
  { key: 'units', kind: 'obj' },
  { key: 'enemies', kind: 'obj' },
  { key: 'items', kind: 'obj' },
  { key: 'abilities', kind: 'obj' },
  { key: 'buffs', kind: 'obj' },
  { key: 'affixes', kind: 'obj' },
  { key: 'achievements', kind: 'obj' },
  { key: 'balance', kind: 'obj' },
  { key: 'difficulty', kind: 'obj' },
  { key: 'assets', kind: 'obj' },
  { key: 'recipes', kind: 'arr' },
  { key: 'shop', kind: 'arr' },
  { key: 'triggers', kind: 'arr' },
];

const stripDoc = (v) => {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, val] of Object.entries(v)) {
    if (k.startsWith('_')) continue;
    out[k] = val;
  }
  return out;
};

const db = {};
const report = [];
for (const { key, kind } of SECTIONS) {
  const file = join(dataDir, `${key}.json`);
  if (!existsSync(file)) {
    db[key] = kind === 'arr' ? [] : {};
    report.push(`- ${key}: 缺文件，用空${kind === 'arr' ? '数组' : '对象'}`);
    continue;
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    db[key] = stripDoc(raw);
    const n = kind === 'arr' ? db[key].length : Object.keys(db[key]).length;
    report.push(`- ${key}: ${n} 条`);
  } catch (err) {
    throw new Error(`解析 data/${key}.json 失败：${err.message}`);
  }
}

const j = (v) => JSON.stringify(v, null, 2);
const parts = [
  '/** 物编权威数据 — 由 data/*.json 生成（object-editor 保存或 tools/gen-gameData.mjs），请勿手改 */',
  '',
];
for (const { key } of SECTIONS) {
  parts.push(`export const ${key} = ${j(db[key])};`, '');
}
parts.push(
  'export function getDb() {',
  `  return { ${SECTIONS.map((s) => s.key).join(', ')} };`,
  '}',
  '',
);

writeFileSync(join(dataDir, 'gameData.js'), parts.join('\n'), 'utf8');
console.log('已生成 data/gameData.js');
for (const line of report) console.log(line);