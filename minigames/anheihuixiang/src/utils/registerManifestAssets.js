/**
 * 将 `public/data/asset_manifest.json` 中的文件类槽位注册到 assetRegistry，
 * 业务可优先用稳定 id（与 manifest `id` 一致）+ getAsset(id)，减少手写路径与 manifest 不一致。
 */
import { registerAsset } from "./assetRegistry.js";
import { manifestPathToUrl } from "../ui/publicAsset.js";
import { markAssetsReady } from "./renderAsset.js";
const KINDS_WITH_FILE = new Set([
    'svg',
    'image',
    'png',
    'jpg',
    'jpeg',
    'webp',
    'gif',
    'asset_file',
    'programmatic_svg',
]);
function slotLooksLikeFile(slot) {
    const k = (slot.kind || '').toLowerCase();
    const p = (slot.path || '').toLowerCase();
    if (KINDS_WITH_FILE.has(k))
        return true;
    return /\.(svg|png|jpe?g|webp|gif)$/i.test(p);
}
/** 从 manifest 注册文件槽位；结束时 resolve assetsReady */
export async function registerAssetsFromManifest() {
    try {
        const res = await fetch(manifestPathToUrl('public/data/asset_manifest.json', { cacheBust: true }), { cache: 'no-store' });
        if (!res.ok)
            return { ok: false };
        const data = (await res.json());
        const slots = Array.isArray(data.slots) ? data.slots : [];
        for (const slot of slots) {
            const id = slot.id;
            const path = slot.path;
            if (!id || !path || !slotLooksLikeFile(slot))
                continue;
            registerAsset(id, { kind: 'image', src: manifestPathToUrl(path, { cacheBust: true }) });
        }
        return { ok: true };
    }
    catch {
        // 保持直接资源路径可用，但不能将注册失败报告成下载成功。
        return { ok: false };
    }
    finally {
        markAssetsReady();
    }
}
