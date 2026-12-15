/**
 * 发布前清理渠道包里指向非批准域名的绝对 URL（仅用于 H5 渠道包，不影响 233 包）。
 * 目前处理：cdn.233xyx.com（233 广告 SDK，仅 233 渠道需要）、github.com（第三方库的文档与许可证链接）。
 * 用法：node sanitize-remote-domains.mjs <包目录>
 */
import fs from 'node:fs';
import path from 'node:path';

const target = path.resolve(process.argv[2] || '.');
const DENY = ['cdn.233xyx.com', 'github.com'];
const EXT = new Set(['.js', '.mjs', '.html', '.css']);
const pattern = new RegExp(`https?:\\/\\/(?:[a-z0-9-]+\\.)*(?:${DENY.map((d) => d.replace(/\./g, '\\.')).join('|')})(?:\\/[^\\s"'\`)<>,;\\\\]*)?`, 'gi');

let touched = 0;
let removed = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (!EXT.has(path.extname(entry.name).toLowerCase())) continue;
    const text = fs.readFileSync(full, 'utf8');
    let hits = 0;
    const next = text.replace(pattern, () => {
      hits += 1;
      return '';
    });
    if (hits) {
      fs.writeFileSync(full, next, 'utf8');
      touched += 1;
      removed += hits;
      console.log(`  ${path.relative(target, full)}: 去掉 ${hits} 处`);
    }
  }
}
walk(target);
console.log(`[sanitize] 处理 ${touched} 个文件，移除 ${removed} 处非批准域名链接`);