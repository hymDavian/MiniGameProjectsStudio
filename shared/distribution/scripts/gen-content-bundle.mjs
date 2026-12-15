/**
 * 扫描 src/config/*.json 生成 contentBundle.js（fetch 失败时的内置回退）。
 * 用法：node shared/distribution/scripts/gen-content-bundle.mjs [子游戏根目录]
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || process.cwd());
const configDir = path.join(root, 'src', 'config');
const skip = new Set(['contentBundle']);

if (!fs.existsSync(configDir)) {
  console.error('[content] missing', configDir);
  process.exit(1);
}

const keys = fs
  .readdirSync(configDir)
  .filter((name) => name.endsWith('.json'))
  .map((name) => name.slice(0, -5))
  .filter((name) => !skip.has(name))
  .sort();

const lines = [
  '// 由 gen-content-bundle.mjs 生成；源数据在 src/config/*.json。',
  '// 仅作为运行时 fetch 失败时的内置回退，不要手改。',
  'export const CONTENT = {',
];

for (const key of keys) {
  const file = path.join(configDir, `${key}.json`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  lines.push(`  ${key}: ${JSON.stringify(data)},`);
}
lines.push('};');

const target = path.join(configDir, 'contentBundle.js');
fs.writeFileSync(target, `${lines.join('\n')}\n`, 'utf8');
console.log('[content] generated', target, `(${keys.length} files)`);