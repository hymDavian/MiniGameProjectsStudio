// 分关位置只来自原Scene中的anchor-*节点；不复制坐标、不改文档及版本回执。
import { sceneNodeActive } from '../systems/campaignChapters.js';
// 分关锚点在场景里的名字带「第9关 · 」前缀，是给编辑器和分关标记用的；游戏里只显示地名本身。
const LEVEL_PREFIX = /^\s*第\s*[0-9０-９一二三四五六七八九十百]+\s*关\s*[·•・\-—:：]?\s*/;
export function placeName(name) {
    return typeof name === 'string' ? name.replace(LEVEL_PREFIX, '') : name;
}
// 只换显示名，不改 Scene 文档：名字本来就不带前缀的节点继续沿用原对象，保持与文档同一身份。
function withPlaceNames(nodes) {
    const copies = new Map();
    return nodes.map(node => {
        if (!node || typeof node.name !== 'string') return node;
        const clean = placeName(node.name);
        if (!clean || clean === node.name) return node;
        let copy = copies.get(node);
        if (!copy) { copy = Object.assign({}, node, { name: clean }); copies.set(node, copy); }
        return copy;
    });
}
export function deriveCampaignLayout(map, levelId) {
    const active = map.nodes.filter(node => sceneNodeActive(node, levelId));
    const replacement = new Set();
    active.forEach(node => {
        const tags = node.gameplay && node.gameplay.tags || [];
        if (!tags.includes('campaign-layout')) return;
        tags.forEach(tag => { if (tag.indexOf('anchor-') === 0) replacement.add(tag.slice(7)); });
    });
    const nodes = active.filter(node => !replacement.has(node.id));
    const selected = new Set(nodes);
    // 出生点由本章 anchor-player 标记接管（只给坐标）；平台要求场景只能有一份玩家分组碰撞体，
    // 身体碰撞盒与英雄外观（透明度、预览型号）继续取基础图唯一的玩家节点，标记本身不带碰撞盒、不参与绘制。
    const marker = nodes.find(node => { const tags = node.gameplay && node.gameplay.tags || []; return tags.includes('anchor-player'); });
    const basePlayer = map.player;
    const bodyCollider = basePlayer && basePlayer.collider;
    const player = marker && bodyCollider
        ? Object.assign({}, marker, {
            collider: bodyCollider,
            appearance: basePlayer.appearance || marker.appearance,
            editorPreview: basePlayer.editorPreview,
            resource: basePlayer.resource || marker.resource
        })
        : (marker || nodes.find(node => node.gameplay && node.gameplay.role === 'player') || basePlayer);
    const result = Object.assign({}, map, { nodes: withPlaceNames(nodes), player });
    const skip = new Set([player, marker]);
    ['ground','objects','landmarks','colliders'].forEach(key => { result[key] = withPlaceNames(map[key].filter(node => selected.has(node) && !skip.has(node))); });
    // 每局独立碰撞副本，使分关寻路缓存、砍树和拆岩不会污染下一局或演练。
    result.baseColliders = result.colliders.slice();
    return result;
}

// 清野演练只该看到九关共用的基础场景。带 level-N 标记的分关节点（各关王城、金矿、前哨等锚点）
// 连碰撞体一起排除：这些锚点只在对应关卡里才该存在，留在演练里就是看不见的墙
// （第 4 关王城金矿的碰撞盒正好压在商路野怪出生点一上，红牙、英雄都动不了也打不到）。
const LEVEL_TAG = /^level-\d+$/;
export function deriveDrillLayout(map) {
    if (!map) return map;
    const nodes = map.nodes.filter(node => {
        const tags = (node.gameplay && node.gameplay.tags) || [];
        return !tags.some(tag => LEVEL_TAG.test(tag));
    });
    const selected = new Set(nodes);
    const result = Object.assign({}, map, { nodes: withPlaceNames(nodes) });
    ['ground', 'objects', 'landmarks', 'colliders'].forEach(key => {
        result[key] = withPlaceNames((map[key] || []).filter(node => selected.has(node)));
    });
    // 演练自己的碰撞副本，不跟战役共用一份可改写的数组。
    result.baseColliders = result.colliders.slice();
    return result;
}
