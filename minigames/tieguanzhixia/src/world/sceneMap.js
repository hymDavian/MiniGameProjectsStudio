// Scene Document 是稳定地图的唯一数据源；此处只校验、派生运行时读模型。
function waitForRuntime() {
    return new Promise((resolve, reject) => {
        let poll;
        const finish = runtime => {
            clearTimeout(timeout); clearTimeout(poll);
            window.removeEventListener('partymaker:scene-enter', check);
            resolve(runtime);
        };
        const check = () => {
            const runtime = window.PartyMakerSceneRuntime;
            if (runtime && typeof runtime.enter === 'function' && typeof runtime.getDocument === 'function') finish(runtime);
            else poll = setTimeout(check, 50);
        };
        const timeout = setTimeout(() => {
            clearTimeout(poll);
            window.removeEventListener('partymaker:scene-enter', check);
            reject(new Error('地图运行环境尚未就绪，请重新进入演练。'));
        }, 10000);
        window.addEventListener('partymaker:scene-enter', check);
        check();
    });
}
function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
export function deriveSceneMap(document, source, assetUrls) {
    if (!document || document.format !== 'partymaker-scene-2d' || document.version !== 1 || !Array.isArray(document.nodes)) {
        throw new Error('地图文档不完整，请重新加载。');
    }
    const canvas = document.canvas;
    if (!canvas || !finite(canvas.width) || !finite(canvas.height) || canvas.width <= 0 || canvas.height <= 0) throw new Error('地图尺寸无效。');
    if (source.sceneId !== document.sceneId || source.sceneRevision !== document.revision || source.nodeCount !== document.nodes.length) {
        throw new Error('地图版本不同步，请重新加载。');
    }
    const layers = document.layers || [];
    const layerOrder = id => { const layer=layers.find(item => item.id===id); return layer ? layer.order : 0; };
    const nodes = document.nodes.filter(node => node.visible !== false && !layers.some(layer => layer.id===node.layerId && layer.visible===false));
    nodes.forEach(node => {
        const t=node.transform;
        if (!t || ![t.x,t.y,t.width,t.height,t.rotation,t.anchorX,t.anchorY].every(finite)) throw new Error('地图物件变换无效。');
    });
    const player = nodes.find(node => node.gameplay && node.gameplay.role === 'player');
    if (!player || !player.collider || !player.collider.enabled) throw new Error('地图缺少有效出生点。');
    const ground = nodes.filter(node => node.sortGroupId !== 'ground-y' && node !== player).sort((a,b) => layerOrder(a.layerId)-layerOrder(b.layerId) || a.order-b.order);
    const objects = nodes.filter(node => node.sortGroupId === 'ground-y' && node !== player);
    const landmarks = nodes.filter(node => node.gameplay && (node.gameplay.tags || []).indexOf('landmark') !== -1);
    const colliders = nodes.filter(node => node !== player && node.collider && node.collider.enabled && !node.collider.isTrigger && node.collider.bodyType === 'static');
    return { document, source, assetUrls, nodes, ground, objects, landmarks, colliders, player, width:canvas.width, height:canvas.height, background:canvas.backgroundColor, camera:document.camera };
}
export async function loadSceneMap(root) {
    const runtime = await waitForRuntime();
    await runtime.ready;
    const manifest = runtime.getManifest();
    if (!manifest || !manifest.entrySceneId) throw new Error('地图清单尚未加载，请重试。');
    root.style.visibility = 'hidden';
    let entered = false;
    try {
        // 本函数仅由玩家点击原菜单的开始按钮后调用，保留原工程入口。
        entered = true;
        await window.PartyMakerSceneRuntime.enter(manifest.entrySceneId);
        const document = runtime.getDocument();
        const state = runtime.getState();
        if (!document || !Array.isArray(document.nodes) || !state || state.sceneId !== manifest.entrySceneId) {
            throw new Error('地图尚未成功打开，请重新进入；当前进度不会被清除。');
        }
        const source = { sceneId:state.sceneId, sceneRevision:state.sceneRevision, nodeCount:state.nodeCount, manifestRevision:state.manifestRevision, manifestLandscape:manifest.editorPreferences.previewLandscape };
        const assetUrls = {};
        (document.nodes || []).forEach(node => {
            const id=node.resource && node.resource.assetId;
            if (id) assetUrls[id]=runtime.resolveAsset(id);
        });
        // 必须先读取、校验和派生当前文档，再退出原场景画面；不建立平行布局。
        const map = deriveSceneMap(document, source, assetUrls);
        map.images = {};
        await Promise.all(Object.keys(assetUrls).map(id => new Promise((resolve,reject) => {
            const image = new Image();
            const timeout = setTimeout(() => { image.onload=null; image.onerror=null; reject(new Error('地图图片加载超时，请重试。')); }, 10000);
            image.onload = () => { clearTimeout(timeout); map.images[id]=image; resolve(); };
            image.onerror = () => { clearTimeout(timeout); reject(new Error('地图图片未能加载，请重试。')); };
            image.src = assetUrls[id];
        })));
        await runtime.exit();
        entered = false;
        return map;
    } finally {
        try {
            if (entered) await runtime.exit();
        } finally {
            root.style.visibility = '';
        }
    }
}
// 基础阻挡直接读取Scene Node collider，临时物件/正式贴图均不改变碰撞真源。
// 碰撞索引：按世界包围盒分格缓存每个静态碰撞体，并预算好旋转，不再每次判定都对全部节点算三角函数。
const colliderIndexes = new WeakMap();
const INDEX_CELL = 256;
function hitsBox(pc, item, px, py, hw, hh) {
    const c = item.c, t = item.t;
    const dx = px - t.x - item.ox, dy = py - t.y - item.oy;
    if (c.shape === 'circle') {
        const ex = Math.max(Math.abs(dx) - hw, 0), ey = Math.max(Math.abs(dy) - hh, 0);
        return ex * ex + ey * ey < c.radius * c.radius;
    }
    const bw = c.width / 2, bh = c.height / 2;
    return Math.abs(dx) < hw + bw * item.ac + bh * item.as && Math.abs(dy) < hh + bw * item.as + bh * item.ac && Math.abs(dx * item.co + dy * item.si) < bw + hw * item.ac + hh * item.as && Math.abs(-dx * item.si + dy * item.co) < bh + hw * item.as + hh * item.ac;
}
function colliderIndexFor(map) {
    const list = map.colliders || [];
    const count = list.length;
    let index = colliderIndexes.get(map);
    if (index && index.list === list && index.count === count && index.first === list[0] && index.last === list[count - 1]) return index;
    const pc = map.player.collider;
    const pcMask = pc.mask || [];
    const cells = new Map();
    for (let i = 0; i < count; i++) {
        const node = list[i];
        const c = node && node.collider, t = node && node.transform;
        if (!c || !t) continue;
        if (pcMask.indexOf(c.group) === -1 || (c.mask || []).indexOf(pc.group) === -1) continue;
        const nodeAngle = t.rotation * Math.PI / 180;
        const ox = (c.offsetX || 0) * Math.cos(nodeAngle) - (c.offsetY || 0) * Math.sin(nodeAngle);
        const oy = (c.offsetX || 0) * Math.sin(nodeAngle) + (c.offsetY || 0) * Math.cos(nodeAngle);
        const cx = t.x + ox, cy = t.y + oy;
        let rx = 0, ry = 0, co = 0, si = 0, ac = 0, as = 0;
        if (c.shape === 'circle') {
            rx = ry = c.radius;
        } else {
            const angle = (t.rotation + (c.rotation || 0)) * Math.PI / 180;
            co = Math.cos(angle); si = Math.sin(angle);
            ac = Math.abs(co); as = Math.abs(si);
            rx = c.width / 2 * ac + c.height / 2 * as;
            ry = c.width / 2 * as + c.height / 2 * ac;
        }
        const item = { c, t, ox, oy, cx, cy, rx, ry, co, si, ac, as };
        const x0 = Math.floor((cx - rx - 0.01) / INDEX_CELL), x1 = Math.floor((cx + rx + 0.01) / INDEX_CELL);
        const y0 = Math.floor((cy - ry - 0.01) / INDEX_CELL), y1 = Math.floor((cy + ry + 0.01) / INDEX_CELL);
        for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
            const key = gx * 4096 + gy;
            let bucket = cells.get(key);
            if (!bucket) cells.set(key, bucket = []);
            bucket.push(item);
        }
    }
    index = { list, count, first: list[0], last: list[count - 1], cells };
    colliderIndexes.set(map, index);
    return index;
}
export function canStand(map, x, y) {
    if (!map) return false;
    const pc=map.player.collider;
    const px=x+(pc.offsetX||0), py=y+(pc.offsetY||0);
    const hw=pc.width/2, hh=pc.height/2;
    if (px-hw < 0 || px+hw > map.width || py-hh < 0 || py+hh > map.height) return false;
    // 只拿身体盒子附近几格里的碰撞体做精确判定；远处的节点不可能碰到。
    const index = colliderIndexFor(map);
    const x0 = Math.floor((px - hw) / INDEX_CELL), x1 = Math.floor((px + hw) / INDEX_CELL);
    const y0 = Math.floor((py - hh) / INDEX_CELL), y1 = Math.floor((py + hh) / INDEX_CELL);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
        const bucket = index.cells.get(gx * 4096 + gy);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
            const item = bucket[i];
            // 先比世界包围盒：错开就不必再算旋转后的精确判定。
            if (Math.abs(px - item.cx) > hw + item.rx + 0.01 || Math.abs(py - item.cy) > hh + item.ry + 0.01) continue;
            if (hitsBox(pc, item, px, py, hw, hh)) return false;
        }
    }
    return true;
}
export function moveWithinMap(map, hero, dx, dy) {
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/8));
    for (let i=0;i<steps;i++) {
        const nextX=hero.x+dx/steps, nextY=hero.y+dy/steps;
        if (canStand(map,nextX,hero.y)) hero.x=nextX;
        if (canStand(map,hero.x,nextY)) hero.y=nextY;
    }
}
