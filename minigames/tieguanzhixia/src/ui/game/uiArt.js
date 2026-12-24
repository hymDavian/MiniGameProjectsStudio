// 战斗 UI 图像资源：从本地 art/ 收集（已从 shared/art 复制的 sy-ui 图标、tgx 建筑与夜景背景）。
// 使用方式：uiArtUrl('icons/sy-ui-atk.svg') / uiArtUrl('characters/tgx/buildings/tower.webp')。
const ART_MODULES = import.meta.glob('../../../art/**/*.{svg,webp,png}', {
    eager: true,
    query: '?url',
    import: 'default',
});

const ART_URLS = new Map();
for (const [path, url] of Object.entries(ART_MODULES)) {
    const normalized = path.replace(/\\/g, '/');
    const marker = normalized.indexOf('/art/');
    const key = marker >= 0 ? normalized.slice(marker + 5) : normalized;
    ART_URLS.set(key, url);
}

export function uiArtUrl(path) {
    if (!path) return '';
    return ART_URLS.get(String(path).replace(/\\/g, '/')) || '';
}
