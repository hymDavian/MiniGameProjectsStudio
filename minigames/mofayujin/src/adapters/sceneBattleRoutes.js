// @ts-check
const ROUTE_IDS = ['main', 'reverse', 'reflux'];
const CONNECTION_TOLERANCE = 1;

function invalid(message, nodeId = '') {
    throw new Error(`战场道路无效：${message}${nodeId ? `（${nodeId}）` : ''}`);
}

/** Compile root road sprites into world-space centerlines; never invent a route.
 * Scene v1 stays unchanged: road identity and ordering live in gameplay.tags.
 * @param {any} document
 * @returns {Array<{id:string,points:Array<{x:number,y:number}>,sourceNodeIds:string[]}>}
 */
export function readBattleRoutes(document) {
    if (!document || !Array.isArray(document.nodes)) invalid('缺少场景节点列表');
    const roads = document.nodes.filter(node => {
        const tags = node?.gameplay?.tags;
        return Array.isArray(tags) && tags.some(tag => tag === 'battle-road'
            || ROUTE_IDS.some(id => tag === `route-${id}`)
            || (typeof tag === 'string' && tag.startsWith('route-segment:')));
    });
    if (!roads.length) return []; // Old documents and rule fixtures have no road contract.
    if (!Array.isArray(document.layers)) invalid('缺少道路图层');
    const layers = new Map(document.layers.map(layer => [layer.id, layer]));
    const groups = new Map(ROUTE_IDS.map(id => [id, []]));
    const nodeIds = new Set();
    for (const node of roads) {
        const tags = node.gameplay.tags;
        if (!tags.includes('battle-road') || node.type !== 'sprite' || node.parentId != null
            || typeof node.id !== 'string' || !node.id || nodeIds.has(node.id)) {
            invalid('道路必须是具有唯一标识的根级 sprite 节点', node.id);
        }
        nodeIds.add(node.id);
        const layer = layers.get(node.layerId);
        if (node.visible !== true || !layer || layer.visible === false
            || !Number.isFinite(node.appearance?.opacity) || node.appearance.opacity <= 0 || node.appearance.opacity > 1) {
            invalid('道路或所在图层不可见，或透明度不合法', node.id);
        }
        if (typeof node.resource?.assetId !== 'string' || !node.resource.assetId.trim()) invalid('道路 sprite 缺少图片资源', node.id);
        const routeTags = tags.filter(tag => typeof tag === 'string'
            && tag.startsWith('route-') && !tag.startsWith('route-segment:'));
        const routeId = routeTags[0]?.slice('route-'.length);
        const sequenceTags = tags.filter(tag => typeof tag === 'string' && tag.startsWith('route-segment:'));
        const sequenceText = sequenceTags[0]?.slice('route-segment:'.length);
        const sequence = Number(sequenceText);
        if (routeTags.length !== 1 || !ROUTE_IDS.includes(routeId) || sequenceTags.length !== 1
            || !/^\d+$/.test(sequenceText || '') || !Number.isSafeInteger(sequence)) {
            invalid('路线身份或线段序号不合法', node.id);
        }
        const t = node.transform;
        if (!t || ![t.x, t.y, t.width, t.height, t.rotation].every(Number.isFinite)
            || t.height <= 0 || t.width <= t.height || t.anchorX !== .5 || t.anchorY !== .5) {
            invalid('道路中点、尺寸、旋转或中心锚点不合法', node.id);
        }
        // Artwork includes half a round cap at each end; remove both caps.
        const halfLength = (t.width - t.height) / 2;
        const radians = (t.rotation % 360) * Math.PI / 180;
        const dx = Math.cos(radians) * halfLength, dy = Math.sin(radians) * halfLength;
        const start = { x: t.x - dx, y: t.y - dy };
        const end = { x: t.x + dx, y: t.y + dy };
        if (![start.x, start.y, end.x, end.y].every(Number.isFinite)) invalid('道路端点不是有限坐标', node.id);
        groups.get(routeId).push({ id: node.id, sequence, start, end });
    }
    return ROUTE_IDS.flatMap(id => {
        const segments = groups.get(id).sort((a, b) => a.sequence - b.sequence);
        if (!segments.length) return [];
        const points = [segments[0].start];
        const sourceNodeIds = [];
        for (let index = 0; index < segments.length; index += 1) {
            const segment = segments[index], previous = segments[index - 1];
            if (previous && segment.sequence !== previous.sequence + 1) {
                invalid(previous.sequence === segment.sequence ? '同一路线的线段序号重复' : '同一路线的线段序号不连续', segment.id);
            }
            if (previous && Math.hypot(previous.end.x - segment.start.x, previous.end.y - segment.start.y) > CONNECTION_TOLERANCE) {
                invalid('相邻线段断路，连接误差超过1像素', segment.id);
            }
            points.push(segment.end);
            sourceNodeIds.push(segment.id);
        }
        return [{ id, points, sourceNodeIds }];
    });
}
