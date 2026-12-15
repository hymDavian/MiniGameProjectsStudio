/**
 * 将 manifest / 磁盘上的 `public/...` 路径转为 Vite 预览与 dist 下的合法 URL。
 * 规则见平台资源管线规范（asset pipeline）。
 */
import { appendCacheBust } from "../utils/assetCacheBust.js";
function viteBase() {
    const raw = import.meta.env?.BASE_URL || new URL('../../',import.meta.url).pathname || '/';
    return raw.endsWith('/') ? raw : `${raw}/`;
}
function normalizeToUrlPath(input) {
    let p = (input || '').trim().replace(/\\/g, '/');
    if (!p)
        return '';
    if (p.startsWith('public/'))
        p = p.slice('public/'.length);
    if (p.startsWith('/'))
        p = p.slice(1);
    return p;
}
/**
 * 渠道外链覆盖：虎扑 compact 包把模型/音频放在素材库，adapter 把映射挂到 window.__PM_ASSET_URL_MAP__。
 * 键形如 `public/models/xxx.glb`，与 manifest 里的路径一致。
 */
function remoteAssetUrl(rel) {
    if (!rel || typeof window === 'undefined')
        return '';
    const map = window.__PM_ASSET_URL_MAP__;
    if (!map || typeof map !== 'object')
        return '';
    const hit = map[`public/${rel}`];
    return typeof hit === 'string' ? hit : '';
}
/** manifest slot 的 `path`（常带 `public/`）→ 运行时 URL */
export function manifestPathToUrl(manifestPath, opts) {
    const rel = normalizeToUrlPath(manifestPath);
    const remote = remoteAssetUrl(rel);
    if (remote)
        return remote;
    const url = rel ? `${viteBase()}${rel}` : viteBase();
    if (opts?.cacheBust) {
        return appendCacheBust(url);
    }
    return url;
}
/** 已相对于 `public/` 根的路径（可带或不带 `public/` 前缀）→ 运行时 URL */
export function publicAsset(pathUnderPublic) {
    return manifestPathToUrl(pathUnderPublic);
}
