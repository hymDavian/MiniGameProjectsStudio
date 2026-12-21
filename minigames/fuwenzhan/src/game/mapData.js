// 地图数据从 public/data/map-*.json 载入：改关卡只动数据，不动代码。
// 载入失败时世界会退回 world.js 里的兜底图，至少还能进得去。
import { manifestPathToUrl } from '../ui/publicAsset.js';
import { setMapPool } from './world.js';

// 顺序 = 普通区域顺序（跳过 BOSS 关）：0 号用第一张，1 号用第二张……
const FILES = ['map-1-1.json', 'map-1-2.json', 'map-2-1.json', 'map-2-2.json', 'map-3-1.json', 'map-3-2.json'];

function validMap(m) {
  if (!m || typeof m.id !== 'string') return false;
  if (!m.bounds || typeof m.bounds.minX !== 'number') return false;
  if (!Array.isArray(m.walls) || !m.walls.length) return false;
  if (!Array.isArray(m.rooms) || !m.rooms.length) return false;
  if (!m.exit || !m.start) return false;
  for (let i = 0; i < m.walls.length; i += 1) {
    const w = m.walls[i];
    if (!w || ![w.x, w.y, w.w, w.h].every(isFinite)) return false;
  }
  for (let i = 0; i < m.rooms.length; i += 1) {
    const r = m.rooms[i];
    if (!r || !r.id || !r.rect) return false;
    if (![r.rect.x, r.rect.y, r.rect.w, r.rect.h].every(isFinite)) return false;
  }
  return true;
}

export async function loadMaps() {
  const loaded = [];
  for (let i = 0; i < FILES.length; i += 1) {
    const file = FILES[i];
    try {
      const url = manifestPathToUrl('public/data/' + file, { cacheBust: true });
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!validMap(data)) throw new Error('字段不完整');
      loaded.push(data);
    } catch (error) {
      console.error('[地图] ' + file + ' 载入失败', error);
    }
  }
  if (loaded.length) setMapPool(loaded);
  else console.error('[地图] 全部载入失败，使用内置兜底地图');
  return loaded.length;
}
