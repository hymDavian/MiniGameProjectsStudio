// 手工部位绑定：本地草稿 + 包内 rig-bindings.json，运行时覆盖 unit-rigs 同键条目。
export const DRAFT_STORAGE_KEY = 'tgx-part-atlas-bindings';
const DEV_SAVE_RIG_BINDINGS_URL = '/__tgx_dev/save-rig-bindings';

/** 开发服直写 rig-bindings.json；正式包无此接口，返回 false。 */
export async function persistBindingToRigBindingsFile(key, def) {
    if (!key || !def) return { ok: false, reason: 'empty' };
    try {
        const res = await fetch(DEV_SAVE_RIG_BINDINGS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key, def }),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: Boolean(res.ok && data.ok), reason: data.error || (res.ok ? '' : 'http_' + res.status) };
    } catch (_) {
        return { ok: false, reason: 'no_dev_server' };
    }
}

export function readDraftStore() {
    if (typeof localStorage === 'undefined') return { version: 1, units: {} };
    try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (!raw) return { version: 1, units: {} };
        const data = JSON.parse(raw);
        if (!data || data.version !== 1 || !data.units) return { version: 1, units: {} };
        return data;
    } catch (_) {
        return { version: 1, units: {} };
    }
}

export function writeDraftStore(store) {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(store));
}

export function clearDraftUnit(key) {
    const store = readDraftStore();
    delete store.units[key];
    writeDraftStore(store);
}