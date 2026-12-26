/** 仅 Vite 开发服：把部位图集编辑结果写回 public/characters/units/rig-bindings.json */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BINDINGS_REL = 'public/characters/units/rig-bindings.json';

function readRequestBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', chunk => chunks.push(chunk));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

export function rigBindingsDevSavePlugin(gameRoot) {
    return {
        name: 'tgx-rig-bindings-dev-save',
        configureServer(server) {
            server.middlewares.use(async (req, res, next) => {
                const path = (req.url || '').split('?')[0];
                if (path !== '/__tgx_dev/save-rig-bindings' || req.method !== 'POST') {
                    next();
                    return;
                }
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                try {
                    const raw = await readRequestBody(req);
                    const body = JSON.parse(raw || '{}');
                    const key = body.key;
                    const def = body.def;
                    if (!key || !def || typeof def !== 'object') {
                        res.statusCode = 400;
                        res.end(JSON.stringify({ ok: false, error: '需要 key 与 def' }));
                        return;
                    }
                    const filePath = join(gameRoot, BINDINGS_REL);
                    let store = { version: 1, units: {} };
                    try {
                        store = JSON.parse(readFileSync(filePath, 'utf8'));
                    } catch (_) { /* 新建 */ }
                    if (!store || store.version !== 1 || !store.units) store = { version: 1, units: {} };
                    store.units[key] = def;
                    writeFileSync(filePath, JSON.stringify(store, null, 1) + '\n', 'utf8');
                    res.end(JSON.stringify({ ok: true, path: BINDINGS_REL, key }));
                } catch (err) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({
                        ok: false,
                        error: err && err.message ? err.message : String(err),
                    }));
                }
            });
        },
    };
}