/**
 * 合并 channels/hupu/activity/*-url-map.json，写入 game/adapter/asset-url-map.js
 * 用法：node write-asset-url-map.mjs <channels/hupu 目录>
 */
import fs from 'node:fs';
import path from 'node:path';

const hupuRoot = path.resolve(process.argv[2] || '.');
const activity = path.join(hupuRoot, 'activity');
const outJs = path.join(hupuRoot, 'game', 'adapter', 'asset-url-map.js');
const outJson = path.join(activity, 'material-url-map-all.json');
const sources = [
  path.join(activity, 'material-url-map.json'),
  path.join(activity, 'audio-url-map.json'),
  path.join(activity, 'battle-fx-url-map.json'),
];

const all = {};
const seen = {};
for (const file of sources) {
  if (!fs.existsSync(file)) continue;
  let text = fs.readFileSync(file, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const map = JSON.parse(text);
  for (const key of Object.keys(map)) {
    if (!map[key]) continue;
    all[key] = map[key];
    seen[path.basename(file)] = (seen[path.basename(file)] || 0) + 1;
  }
}

fs.mkdirSync(path.dirname(outJs), { recursive: true });
fs.mkdirSync(activity, { recursive: true });
fs.writeFileSync(outJson, `${JSON.stringify(all, null, 2)}\n`, 'utf8');
const js = [
  '/* 由 write-asset-url-map.mjs 生成；不要手改。 */',
  `export const ASSET_URL_MAP = ${JSON.stringify(all, null, 2)};`,
  '',
].join('\n');
fs.writeFileSync(outJs, js, 'utf8');

const audioCount = Object.keys(all).filter((key) => key.startsWith('public/audio/')).length;
console.log(JSON.stringify({
  outJs,
  outJson,
  total: Object.keys(all).length,
  imageOrOther: Object.keys(all).length - audioCount,
  audio: audioCount,
  sources: seen,
}, null, 2));