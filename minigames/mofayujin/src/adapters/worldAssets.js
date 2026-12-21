import { publicAsset, manifestPathToUrl } from '../ui/publicAsset.js';
import { registerAsset, markAssetUsed } from '../utils/assetRegistry.js';
import { readBattleRoutes } from './sceneBattleRoutes.js';

const POINT_SCENES = Object.freeze({ ruins: 'scene-ruins', forest: 'scene-forest', library: 'scene-library', rift: 'scene-rift', crypt: 'scene-crypt' });
let sharedLoad;
let activeAssets;

function failure(message, cause) {
    const error = new Error(`${message}，请重试。`);
    if (cause) error.cause = cause;
    return error;
}
function within(promise, ms, message) {
    let timer;
    return Promise.race([Promise.resolve(promise), new Promise((_, reject) => {
        timer = setTimeout(() => reject(failure(message)), ms);
    })]).finally(() => clearTimeout(timer));
}
/** Runtime injection can arrive after this module; no parallel fallback screen. */
export async function waitForSceneRuntime(timeoutMs = 15000) {
    const runtime = await within(new Promise(resolve => {
        let interval;
        const inspect = () => {
            const candidate = window.PartyMakerSceneRuntime;
            if (candidate && typeof candidate.getDocument === 'function') {
                clearInterval(interval);
                resolve(candidate);
                return true;
            }
            return false;
        };
        if (!inspect()) {
            interval = setInterval(inspect, 40);
            setTimeout(() => clearInterval(interval), timeoutMs);
        }
    }), timeoutMs, '场景运行时尚未就绪');
    const ready = await within(runtime.ready, timeoutMs, '场景入口加载超时');
    if (ready === false || runtime.ready === false) throw failure('场景运行时未就绪');
    return runtime;
}
function validateDocument(runtime) {
    const document = runtime.getDocument();
    const state = runtime.getState();
    if (!document || document.format !== 'partymaker-scene-2d' || !Array.isArray(document.nodes)
        || document.sceneId !== state.sceneId || document.revision !== state.sceneRevision
        || document.nodes.length !== state.nodeCount) {
        throw failure('场景文档与实时修订不一致');
    }
    const assetUrls = new Map();
    for (const node of document.nodes) {
        if (node.resource?.assetId) {
            const resolved = runtime.resolveAsset(node.resource.assetId);
            if (typeof resolved !== 'string' || !resolved) throw failure(`场景图片地址不可用：${node.resource.assetId}`);
            assetUrls.set(node.resource.assetId, resolved);
        }
    }
    return { document, assetUrls, sceneId: state.sceneId, sceneRevision: state.sceneRevision,
        manifestRevision: state.manifestRevision, nodeCount: state.nodeCount };
}
async function decodeImage(src, id) {
    const image = new Image();
    image.decoding = 'async';
    await within(new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(failure(`图片加载失败：${id}`));
        image.src = src;
    }), 20000, `图片加载超时：${id}`);
    if (image.decode) {
        try { await within(image.decode(), 15000, `图片解码超时：${id}`); }
        catch (cause) { throw failure(`图片解码失败：${id}`, cause); }
    }
    if (!image.naturalWidth || !image.naturalHeight) throw failure(`图片为空：${id}`);
    return image;
}

/** Resolves only after essential images are loaded AND decoded. Registry assetsReady is unrelated. */
export async function loadWorldAssets(options = {}) {
    if (!sharedLoad) {
        sharedLoad = createWorldAssets(options).catch(error => {
            sharedLoad = undefined;
            throw failure('世界资源准备失败，请检查网络或场景资源', error);
        });
    }
    return sharedLoad;
}
async function createWorldAssets(options) {
    const [response, initial] = await Promise.all([
        within(fetch(publicAsset('data/asset_manifest.json'), { cache: 'no-store' }), 15000, '资源清单加载超时'),
        waitForSceneRuntime(options.timeoutMs).then(runtime => ({ runtime, snapshot: validateDocument(runtime) }))
    ]);
    const { runtime } = initial;
    if (!response.ok) throw failure(`资源清单加载失败（${response.status}）`);
    const manifest = await within(response.json(), 15000, '资源清单解析超时');
    if (!Array.isArray(manifest.slots) || !manifest.slots.length) throw failure('资源清单没有有效槽位');
    const sceneManifest = runtime.getManifest();
    if (!sceneManifest || sceneManifest.startupMode !== 'scene') throw failure('场景入口清单未启用');
    const byId = Object.create(null);
    const pathIds = new Map();
    const images = new Map();
    const pending = new Map();
    const loadedUrls = new Map();
    const errors = new Map();
    const resolvedPaths = new Map();
    const sceneData = new Map();
    for (const slot of manifest.slots) {
        if (!slot.id || !slot.path || byId[slot.id]) throw failure(`资源槽位缺少标识或重复：${slot.id || '未知'}`);
        byId[slot.id] = slot; // Full original slot, including assembly, dimensions and notes.
        pathIds.set(slot.path, slot.id);
        registerAsset(slot.id, { kind: 'image', src: manifestPathToUrl(slot.path), assembly: slot.assembly });
    }
    function slotFor(id) {
        if (!byId[id]) throw failure(`未登记的资源标识：${id}`);
        return byId[id];
    }
    const assets = {
        manifest, byId, images, errors, sceneData, sceneManifest, runtime, ready: false,
        idForPath(path) {
            const id = pathIds.get(path);
            if (!id) throw failure(`场景图片未登记到资源槽位：${path}`);
            return id;
        },
        url(id) {
            const slot = slotFor(id);
            markAssetUsed(id);
            return resolvedPaths.get(slot.path) || manifestPathToUrl(slot.path);
        },
        image(id) {
            slotFor(id);
            markAssetUsed(id);
            return images.get(id);
        },
        load(id, { retry = false } = {}) {
            slotFor(id);
            if (retry) errors.delete(id);
            if (images.has(id)) return Promise.resolve(images.get(id));
            if (pending.has(id)) return pending.get(id);
            const task = decodeImage(assets.url(id), id).then(image => {
                images.set(id, image);
                loadedUrls.set(id, image.src);
                errors.delete(id);
                return image;
            }).catch(error => {
                errors.set(id, error);
                throw error;
            }).finally(() => pending.delete(id));
            pending.set(id, task);
            return task;
        },
        async preload(ids) {
            const queue = [...new Set(ids)];
            let next = 0;
            await Promise.all(Array.from({ length: Math.min(6, queue.length) }, async () => {
                while (next < queue.length) await assets.load(queue[next++]);
            }));
            return assets;
        },
        async retry(ids = [...errors.keys()]) {
            for (const id of ids) errors.delete(id);
            return assets.preload(ids);
        },
        captureCurrentScene() { return rememberSnapshot(validateDocument(runtime)); },
        async preloadScene(snapshot) {
            await assets.preload([...snapshot.assetUrls.keys()].map(path => assets.idForPath(path)));
            return snapshot;
        },
        /** Capture identity/resources before exit; caller keeps its canvas root hidden until this resolves. */
        async openBattleScene(pointId) {
            const sceneId = POINT_SCENES[pointId];
            if (!sceneId) throw failure(`未知战斗点位：${pointId}`);
            if (assets.transitioning) throw failure('场景正在切换');
            assets.transitioning = true;
            try {
                await runtime.enter(sceneId);
                await within(new Promise(resolve => {
                    let poll;
                    const inspect = () => {
                        if (runtime.getState().sceneId === sceneId && runtime.getDocument()?.sceneId === sceneId) {
                            clearInterval(poll);
                            resolve();
                            return true;
                        }
                        return false;
                    };
                    if (!inspect()) {
                        poll = setInterval(inspect, 40);
                        setTimeout(() => clearInterval(poll), 15000);
                    }
                }), 15000, '战斗场景加载超时');
                const snapshot = assets.captureCurrentScene();
                if (snapshot.sceneId !== sceneId) throw failure('战斗场景切换未完成');
                await assets.preloadScene(snapshot);
                // Runtime visible until all resources are usable; no blank/second code screen.
                await runtime.exit();
                assets.consumerScene = snapshot;
                return snapshot;
            } finally { assets.transitioning = false; }
        },
        getBattleLayout(pointId) { return deriveBattleLayout(assets, pointId); },
        drawScene(ctx, viewport, source = assets.consumerScene, options = {}) {
            return drawScene(assets, ctx, viewport, source, options);
        }
    };
    function rememberSnapshot(snapshot) {
        for (const [path, resolved] of snapshot.assetUrls) {
            const id = assets.idForPath(path);
            const absolute = new URL(resolved, window.location.href).href;
            if (loadedUrls.has(id) && loadedUrls.get(id) !== absolute) images.delete(id);
            resolvedPaths.set(path, resolved);
            registerAsset(id, { kind: 'image', src: resolved, assembly: byId[id].assembly });
        }
        sceneData.set(snapshot.sceneId, snapshot);
        assets.currentScene = snapshot;
        return snapshot;
    }
    // Snapshot immediately after runtime.ready, before waiting on the asset manifest network request.
    const entry = rememberSnapshot(initial.snapshot);
    const critical = options.criticalIds || manifest.slots.filter(slot =>
        slot.category === 'ui' || slot.category === 'hero' || slot.category === 'world-sprite'
        || (slot.priority === 'P0' && ['enemy', 'tower', 'core', 'device'].includes(slot.category))
    ).map(slot => slot.id).concat(['home_base_full', 'home_base_landscape', 'env_ruins', 'env_forest', 'env_library', 'env_rift', 'env_crypt', 'device_collector_wood', 'device_collector_herb', 'tower_slot_glow']);
    await assets.preload([...critical, ...[...entry.assetUrls.keys()].map(path => assets.idForPath(path))]);
    assets.ready = true;
    activeAssets = assets;
    return assets;
}

function hasTag(node, tag) { return node.gameplay?.tags?.includes(tag); }
function tagValue(node, prefix) {
    return node.gameplay?.tags?.find(tag => tag.startsWith(prefix))?.slice(prefix.length);
}
function deriveBattleLayout(assets, pointId) {
    const snapshot = assets.sceneData.get(POINT_SCENES[pointId]);
    if (!snapshot || assets.consumerScene !== snapshot) throw failure('请先通过 openBattleScene 载入当前实时战斗文档');
    const doc = snapshot.document;
    if (doc.canvas.width !== 1920 || doc.canvas.height !== 1080) throw failure('战场画布应为1920×1080');
    const backgroundNode = doc.nodes.find(n => n.gameplay?.logicKey === 'world.background');
    const coreNode = doc.nodes.find(n => n.gameplay?.logicKey === 'world.core' && n.visible);
    const params = backgroundNode?.editorPreview?.params;
    if (!coreNode || !params || params.pointId !== pointId) throw failure('战斗场景缺少布局参数或法核');
    const materialize = node => ({ id: node.id, x: node.transform.x, y: node.transform.y,
        assetId: node.resource.assetId, imageId: assets.idForPath(node.resource.assetId), node });
    // 后排采集带固定槽位（按地图配置，如金属/木料/晶矿各一）；全部槽位开局即预置对应采集器并同时开采。
    const collectorSlots = doc.nodes.filter(n => n.visible && hasTag(n, 'collector-slot')).map(n => ({
        id: n.id, x: n.transform.x, y: n.transform.y,
        kind: tagValue(n, 'collector-kind:'),
        assetId: n.resource?.assetId, imageId: n.resource?.assetId ? assets.idForPath(n.resource.assetId) : undefined,
        node: n
    }));
    // 全部槽位直接预置采集器，无需玩家建造；同时开采收益。
    const collectors = collectorSlots.map(s => ({ ...materialize(s.node), kind: s.kind }));
    // 开放战场：不可破坏静态岩体（规则层只读几何，视觉占位）。
    const obstacles = doc.nodes.filter(n => n.visible && hasTag(n, 'obstacle-static')).map(n => ({
        id: n.id, x: n.transform.x, y: n.transform.y,
        radius: Number(tagValue(n, 'obstacle-radius:')) || 64,
        assetId: n.resource?.assetId, imageId: n.resource?.assetId ? assets.idForPath(n.resource.assetId) : undefined,
        node: n
    }));
    if (collectorSlots.length !== 3) throw failure('战场落点参数无效');
    // 开放战场：不生成固定塔位网格；塔在画布内自由落点，仅受岩体/法核/采集器/已占塔阻挡。
    const slots = [];
    const paths = readBattleRoutes(doc);
    return { slots, collectors, obstacles, collectorSlots, paths, core: materialize(coreNode),
        background: materialize(backgroundNode), sceneId: snapshot.sceneId, sceneRevision: snapshot.sceneRevision,
        nodeCount: snapshot.nodeCount, sceneData: snapshot };
}
/** Sync after await assets.openBattleScene(pointId); there is no static layout fallback. */
export function getBattleLayout(pointId) {
    if (!activeAssets) throw failure('世界资源尚未准备完成');
    return deriveBattleLayout(activeAssets, pointId);
}

function roleFor(node) {
    if (hasTag(node, 'battle-ground')) return 'ground';
    if (hasTag(node, 'battle-road')) return 'road';
    if (hasTag(node, 'world-background') || hasTag(node, 'full-bleed')) return 'background';
    if (hasTag(node, 'collector-slot')) return 'collector-slot';
    if (hasTag(node, 'collector')) return 'collector';
    if (hasTag(node, 'obstacle-static')) return 'obstacle';
    if (hasTag(node, 'world-core')) return 'core';
    return 'decoration';
}
/** Canvas only. Caller owns viewport/world matrix and dynamic enemies/towers/HUD. */
function drawScene(assets, ctx, viewport, source, { roles, excludeRoles = [], slotIds } = {}) {
    const snapshot = source?.document ? source : source?.sceneData;
    if (!snapshot) throw failure('缺少当前场景快照');
    const doc = snapshot.document;
    const layers = new Map(doc.layers.map(layer => [layer.id, layer]));
    const nodes = [...doc.nodes].sort((a, b) => (layers.get(a.layerId)?.order || 0) - (layers.get(b.layerId)?.order || 0) || a.order - b.order);
    const ids = slotIds && new Set(slotIds);
    ctx.save();
    ctx.scale(viewport.width / doc.canvas.width, viewport.height / doc.canvas.height);
    for (const node of nodes) {
        const layer = layers.get(node.layerId);
        const role = roleFor(node);
        if (!node.visible || layer?.visible === false || (roles && !roles.includes(role)) || excludeRoles.includes(role)
            || (role === 'slot' && ids && !ids.has(node.id))) continue;
        const image = node.resource?.assetId && assets.image(assets.idForPath(node.resource.assetId));
        if (node.type !== 'text' && !image) throw failure(`场景图片尚未加载：${node.id}`);
        const t = node.transform;
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.rotation * Math.PI / 180);
        ctx.scale(node.appearance.flipX ? -1 : 1, node.appearance.flipY ? -1 : 1);
        ctx.globalAlpha *= node.appearance.opacity;
        if (image) ctx.drawImage(image, -t.width * t.anchorX, -t.height * t.anchorY, t.width, t.height);
        else if (node.type === 'text') {
            ctx.fillStyle = node.content.color;
            ctx.font = `${node.content.fontWeight} ${node.content.fontSize}px sans-serif`;
            ctx.textAlign = node.content.textAlign;
            ctx.textBaseline = 'middle';
            ctx.fillText(node.content.text, 0, 0, t.width);
        }
        ctx.restore();
    }
    ctx.restore();
}
