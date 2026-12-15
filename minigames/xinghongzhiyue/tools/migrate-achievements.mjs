/**
 * 一次性迁移脚本：把 data/achievements.js 的导出落成 data/achievements.json。
 * 之后 achievements.js 只做 re-export，JSON 为唯一真源。
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, '..', 'data');

const { ACHIEVEMENTS, BADGES } = await import('../data/achievements.js');

const out = {
  _doc: '成就与徽章。condition.type 由 AchievementKit 解释；rewards 支持 badge / currency。',
  badges: BADGES,
  achievements: ACHIEVEMENTS,
};

writeFileSync(join(dataDir, 'achievements.json'), JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log('已写出 data/achievements.json，徽章', Object.keys(BADGES).length, '成就', Object.keys(ACHIEVEMENTS).length);