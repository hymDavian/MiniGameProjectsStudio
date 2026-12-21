// P2-B 开放战场几何迁移：forest/library/rift 三图
// - 移除旧固定塔位候选（tower-slot-candidate）与旧道路条（battle-road）
// - 三采集器迁至后排竖排采集带，升为 collector-slot，按分区顺序绑定资源 Kind
// - 登记 5 块不可破坏静态岩体（坐标与 ruins 对齐，复用占位岩贴图）
// 幂等：重复执行得到相同结果。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sceneDir = join(root, 'src', 'partymaker-scenes');

const COLLECTOR_ASSET = {
    metal: 'public/images/battle-parts/world_device_collector_crystal.webp',
    wood: 'public/images/battle-parts/world_device_collector_wood.webp',
    crystal: 'public/images/battle-parts/world_device_collector_crystal.webp',
    herb: 'public/images/battle-parts/world_device_collector_herb.webp'
};
const COLLECTOR_SIZE = { metal: 126.07, wood: 122.97, crystal: 129.38, herb: 122.97 };
const COLLECTOR_NAME = { metal: '金属采集器', wood: '木料采集器', crystal: '晶矿采集器', herb: '药草采集器' };
const SLOT_Y = [400, 560, 720];

// 分区顺序（近区/侧翼/深处）对应的采集槽资源 Kind，对齐 state.js POINT_ZONE_DEFS。
const SCENES = {
    forest: { kinds: ['wood', 'herb', 'wood'] },
    library: { kinds: ['metal', 'crystal', 'crystal'] },
    rift: { kinds: ['crystal', 'metal', 'crystal'] }
};

const OBSTACLES = [
    { id: '01', x: 500, y: 560, radius: 72, size: 144, rotation: 0 },
    { id: '02', x: 720, y: 360, radius: 60, size: 120, rotation: 18 },
    { id: '03', x: 700, y: 800, radius: 56, size: 112, rotation: -12 },
    { id: '04', x: 1020, y: 500, radius: 72, size: 144, rotation: 8 },
    { id: '05', x: 1040, y: 720, radius: 54, size: 108, rotation: -20 }
];

const hasTag = (node, tag) => node.gameplay?.tags?.includes(tag);

function collectorNode(prefix, kind, index, order) {
    const dup = SCENES[prefix].kinds.filter(k => k === kind).length > 1;
    const id = `${prefix}-collector-${kind}${dup ? `-${index}` : ''}`;
    return {
        id,
        type: 'sprite',
        name: COLLECTOR_NAME[kind],
        layerId: 'objects',
        parentId: null,
        order: 30 + order,
        visible: true,
        locked: false,
        sortGroupId: 'fixed',
        sortAnchorY: 0,
        sortOffset: 0,
        transform: {
            x: 1330, y: SLOT_Y[order],
            width: COLLECTOR_SIZE[kind], height: 152,
            rotation: 0, anchorX: 0.5, anchorY: 0.9
        },
        appearance: { opacity: 1, flipX: false, flipY: false },
        resource: { assetId: COLLECTOR_ASSET[kind] },
        gameplay: {
            role: 'decoration',
            logicKey: `collector.${kind}`,
            tags: ['collector', 'collector-slot', `collector-kind:${kind}`]
        }
    };
}

function obstacleNode(prefix, obs, order) {
    return {
        id: `${prefix}-obstacle-${obs.id}`,
        type: 'sprite',
        name: `静态岩体${obs.id}`,
        layerId: 'objects',
        parentId: null,
        order: 20 + order,
        visible: true,
        locked: false,
        sortGroupId: 'fixed',
        sortAnchorY: 0,
        sortOffset: 0,
        transform: {
            x: obs.x, y: obs.y,
            width: obs.size, height: obs.size,
            rotation: obs.rotation, anchorX: 0.5, anchorY: 0.5
        },
        appearance: { opacity: 0.9, flipX: false, flipY: false },
        resource: { assetId: 'public/images/battle-parts/battle_ground_stone_tile.webp' },
        gameplay: {
            role: 'decoration',
            logicKey: `obstacle.static.${obs.id}`,
            tags: ['obstacle-static', `obstacle-radius:${obs.radius}`]
        }
    };
}

for (const [prefix, config] of Object.entries(SCENES)) {
    const file = join(sceneDir, `${prefix}.scene.json`);
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    const kept = doc.nodes.filter(n =>
        !hasTag(n, 'tower-slot-candidate') && !hasTag(n, 'battle-road'));
    const collectors = config.kinds.map((kind, order) =>
        collectorNode(prefix, kind, order, order));
    const obstacles = OBSTACLES.map((obs, i) => obstacleNode(prefix, obs, i));
    // 保持图层顺序：background / obstacles / collectors / core / ground。
    const background = kept.find(n => n.gameplay?.logicKey === 'world.background');
    const core = kept.find(n => n.gameplay?.logicKey === 'world.core');
    const ground = kept.find(n => hasTag(n, 'battle-ground'));
    doc.nodes = [background, ...obstacles, ...collectors, core, ground].filter(Boolean);
    doc.revision = (Number(doc.revision) || 1) + 1;
    writeFileSync(file, JSON.stringify(doc, null, 2) + '\n', 'utf8');
    console.log(`${prefix}: ${doc.nodes.length} 节点（${obstacles.length} 岩体 / ${collectors.length} 采集槽）`);
}
