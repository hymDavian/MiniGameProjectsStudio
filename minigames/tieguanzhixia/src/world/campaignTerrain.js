// 可编辑关卡区域只存于同一 Scene Document；消费节点变换，不复制布局。
const KINDS = ['high', 'cliff', 'ramp', 'water', 'ford', 'rush', 'mud'];
export function applySceneCampaignTerrain(world, levelId) {
    const nodes = world.map && world.map.document && world.map.document.nodes || [];
    for (const node of nodes) {
        const tags = node.gameplay && node.gameplay.tags || [];
        if (tags.indexOf('campaign-terrain') === -1 || tags.indexOf('level-' + levelId) === -1) continue;
        const kind = KINDS.find(key => tags.indexOf('terrain-' + key) !== -1);
        const t = node.transform;
        if (!kind || !t || node.visible === false || !(t.width > 0) || !(t.height > 0)) continue;
        world.terrain[kind].push({ id: node.id, x: t.x, y: t.y, w: t.width, h: t.height });
    }
}
