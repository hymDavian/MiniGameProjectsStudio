/**
 * 皮肤资源加载器：按皮肤包相对路径解析图片/音频引用。
 * 缺失或加载失败一律回退 null，由调用方降级到 emoji / 占位，不阻塞渲染。
 */
const cache = new Map();

export async function resolveAssetUrl(ref, baseUrl) {
  if (!ref) return null;
  // 外链 / data / blob 直接采用；已是路径（绝对 / 相对）的导入产物保持原样，
  // 交给浏览器按文档基准解析，避免按模块目录二次拼接导致构建后 404。
  if (/^(https?:|data:|blob:)/.test(ref) || /^\/|^\.{1,2}\//.test(ref)) return ref;
  const cacheKey = `${baseUrl}|${ref}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  try {
    const url = new URL(ref, baseUrl).href;
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    cache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}

/** 同步判断引用是否指向可加载的本地资源（带扩展名的路径）。 */
export function isAssetRef(ref) {
  return !!ref && /\.(png|svg|webp|jpg|jpeg|gif|mp3|wav|ogg)$/i.test(ref);
}
