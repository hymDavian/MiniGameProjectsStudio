import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultsDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * 读取子游戏 build/publish-trim-dirs.json；不存在则返回空数组。
 * 可用 preset: "shiyuanhuilang" 指向仓库内示例列表。
 */
export function loadPublishTrimDirs(gameRoot) {
  const custom = path.join(gameRoot, 'build', 'publish-trim-dirs.json');
  if (fs.existsSync(custom)) {
    const data = JSON.parse(fs.readFileSync(custom, 'utf8'));
    if (Array.isArray(data.dirs)) return data.dirs;
    if (Array.isArray(data)) return data;
  }
  return [];
}

export function loadPublishTrimPreset(name) {
  const file = path.join(defaultsDir, 'presets', `${name}-trim-dirs.json`);
  if (!fs.existsSync(file)) return [];
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return Array.isArray(data.dirs) ? data.dirs : [];
}