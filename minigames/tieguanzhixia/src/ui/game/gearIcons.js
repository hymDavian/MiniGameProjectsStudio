const ICON_MODULES = import.meta.glob('../../../art/icons/**/*.{webp,png}', {
    eager: true,
    query: '?url',
    import: 'default',
});

const ICON_URLS = new Map();
for (const [path, url] of Object.entries(ICON_MODULES)) {
    const normalized = path.replace(/\\/g, '/');
    const marker = normalized.indexOf('/art/');
    const key = marker >= 0 ? normalized.slice(marker + 5) : normalized;
    ICON_URLS.set(key, url);
}

export function gearIconUrl(iconPath) {
    if (!iconPath) return '';
    return ICON_URLS.get(iconPath) || '';
}
