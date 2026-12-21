// 一次性迁移：把子游戏根 index.html 内联的完整游戏样式合并进渠道壳 index.html。
// 渠道脚手架模板只生成了极简 reset，未迁移根页面内联 <style>，导致产物布局塌缩。
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const channelHtml = resolve(__dirname, '..', 'index.html');
const rootHtml = resolve(__dirname, '..', '..', '..', 'index.html');

const root = fs.readFileSync(rootHtml, 'utf8');
const channel = fs.readFileSync(channelHtml, 'utf8');

const rootStyle = root.match(/<style>([\s\S]*?)<\/style>/);
if (!rootStyle) throw new Error('根 index.html 未找到 <style> 块');

const next = channel.replace(
  /<style>[\s\S]*?<\/style>/,
  `<style>\n${rootStyle[1]}\n    </style>`
);

if (next === channel) throw new Error('渠道 index.html 样式块未被替换');

fs.writeFileSync(channelHtml, next, 'utf8');
console.log('样式已迁移，渠道 index.html 长度:', next.length);
