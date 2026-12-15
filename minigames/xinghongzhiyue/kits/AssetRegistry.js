/**
 * 资源槽注册表 —— 音效 / BGM / 语音 / 立绘 / 图标 / UI 的 id → URL 解析。
 *
 * 设计目标：**素材没做之前也能把功能跑通**。
 *   data/assets.json 里每条资源有 state：todo（未生产）/ wip（有占位）/ done（可用）。
 *   todo 一律返回 null，调用方必须走程序化兜底（合成音、色块图标、体素头像）。
 *   这样逻辑验收和素材生产可以并行，互不阻塞。
 *
 * 纯数据 + 纯函数，不碰浏览器 API，node 自测可 import。
 */
import { assets as ASSET_DB } from '../data/gameData.js';

const ROOT = (ASSET_DB && ASSET_DB.root) || 'assets/';
const ITEMS = (ASSET_DB && ASSET_DB.items) || {};

/** 单条资源定义 */
export function assetDef(id) {
  return ITEMS[id] || null;
}

/** 是否已可用（wip 视为可用：有占位就先听占位） */
export function hasAsset(id) {
  const d = ITEMS[id];
  return !!d && !!d.file && d.state !== 'todo';
}

/** 解析出相对 URL；不可用返回 null，由调用方兜底 */
export function assetUrl(id) {
  if (!hasAsset(id)) return null;
  return ROOT + ITEMS[id].file;
}

/** 音效快捷：assetUrl('sfx.hit') */
export function sfxUrl(kind) {
  return assetUrl(`sfx.${kind}`);
}

/** BGM 快捷 */
export function bgmUrl(id) {
  return assetUrl(`bgm.${id}`);
}

export function voiceUrl(who, kind = 'greet') {
  return assetUrl(`voice.${who}.${kind}`);
}

export function portraitUrl(who) {
  return assetUrl(`portrait.${who}`);
}

/** 图标：约定 icon.<type>.<id>，缺失返回 null → 程序化色块 */
export function iconUrl(type, id) {
  return assetUrl(`icon.${type}.${id}`);
}

/** 工单视图：按 type 分组，标出 todo/wip/done 数量 */
export function catalog() {
  const out = {};
  for (const [id, d] of Object.entries(ITEMS)) {
    const t = d.type || 'misc';
    out[t] ||= { total: 0, todo: 0, wip: 0, done: 0, items: [] };
    out[t].total += 1;
    const st = d.state || 'todo';
    if (out[t][st] != null) out[t][st] += 1;
    out[t].items.push({ id, ...d });
  }
  return out;
}

/** 还缺哪些（给物编「资源」页红字提示用） */
export function missing(type = null) {
  return Object.entries(ITEMS)
    .filter(([, d]) => (d.state || 'todo') === 'todo' && (!type || d.type === type))
    .map(([id]) => id);
}

/** 进度：done / total */
export function progress() {
  const all = Object.values(ITEMS);
  const done = all.filter((d) => d.state === 'done').length;
  const wip = all.filter((d) => d.state === 'wip').length;
  return { done, wip, todo: all.length - done - wip, total: all.length };
}