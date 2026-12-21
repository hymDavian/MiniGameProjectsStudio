// 关卡选框里的真实布局缩略图：直接读取静态场景文档，按 level-{id} 标签筛出本关的
// 地形区域与阵营点位，在小 canvas 上按局内同一套坐标绘制俯视小地图。不依赖场景运行时，
// 文档缺失或节点为空时返回 false，调用方回退到默认渐变底与序号。
import sceneDoc from '../../partymaker-scenes/borderlands.scene.json';

const TERRAIN_FILL = {
    water: 'rgba(74, 134, 165, .55)',
    ford: 'rgba(126, 186, 205, .4)',
    rush: 'rgba(38, 78, 118, .72)',
    mud: 'rgba(122, 96, 60, .5)',
    high: 'rgba(118, 150, 92, .5)',
    cliff: 'rgba(126, 126, 126, .42)',
    ramp: 'rgba(182, 152, 92, .4)',
};

const FACTION_COLOR = {
    friendly: '#7fb7c9',
    neutral: '#e2ca83',
    enemy: '#d97a6e',
};
const NEUTRAL_TAG = '#8fa3a0';

function tagsOf(node) {
    return (node.gameplay && node.gameplay.tags) || [];
}

function levelNodes(levelId) {
    const tag = 'level-' + levelId;
    const nodes = (sceneDoc && sceneDoc.nodes) || [];
    return nodes.filter(node => {
        const t = node.transform;
        return t && t.width > 0 && t.height > 0 && tagsOf(node).indexOf(tag) !== -1;
    });
}

function bounds(nodes) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    nodes.forEach(node => {
        const t = node.transform;
        x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y);
        x1 = Math.max(x1, t.x + t.width); y1 = Math.max(y1, t.y + t.height);
    });
    if (!Number.isFinite(x0)) return null;
    return { x0, y0, x1, y1 };
}

function factionOf(tags) {
    if (tags.indexOf('friendly') !== -1) return 'friendly';
    if (tags.indexOf('neutral') !== -1) return 'neutral';
    if (tags.indexOf('enemy') !== -1) return 'enemy';
    return null;
}

function drawTerrain(ctx, node, map) {
    const tags = tagsOf(node);
    const kind = tags.find(t => t.indexOf('terrain-') === 0);
    if (!kind) return;
    const fill = TERRAIN_FILL[kind.slice('terrain-'.length)];
    if (!fill) return;
    const t = node.transform;
    ctx.fillStyle = fill;
    ctx.fillRect(map.x(t.x), map.y(t.y), map.sx(t.width), map.sy(t.height));
}

function drawAnchor(ctx, node, map) {
    const tags = tagsOf(node);
    const t = node.transform;
    const preset = (node.editorPreview && node.editorPreview.presetId) || '';
    const cx = map.x(t.x + t.width / 2);
    const cy = map.y(t.y + t.height / 2);
    const w = Math.max(map.s(t.width), map.s(t.height));
    const faction = factionOf(tags);
    const color = faction ? FACTION_COLOR[faction] : NEUTRAL_TAG;
    const isObjective = tags.indexOf('chapter-objective') !== -1 || (node.gameplay && node.gameplay.role === 'collectible');
    const isRoad = preset === 'road' || tags.indexOf('anchor-road-main') !== -1 || tags.indexOf('anchor-road-keep') !== -1;

    if (isRoad) {
        // 道路只画一条半透明引导条，不画点位。
        ctx.fillStyle = 'rgba(190, 168, 120, .22)';
        ctx.fillRect(map.x(t.x), map.y(t.y), map.sx(t.width), map.sy(t.height));
        return;
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(10, 18, 20, .7)';
    ctx.lineWidth = 1;
    if (isObjective) {
        // 目标点：金色描边菱形，叠在阵营色上。
        const r = Math.max(w * 0.22, 6);
        ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fillStyle = '#f4e4b8';
        ctx.fill(); ctx.stroke();
    } else if (preset === 'mine') {
        const r = Math.max(w * 0.18, 5);
        ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
    } else if (preset === 'building' || tags.indexOf('anchor-home') !== -1 || tags.indexOf('anchor-enemy-keep') !== -1) {
        const bw = Math.max(w * 0.34, 7), bh = Math.max(w * 0.3, 6);
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 2);
        else ctx.rect(-bw / 2, -bh / 2, bw, bh);
        ctx.fill(); ctx.stroke();
    } else {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(w * 0.14, 4), 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
    }
    ctx.restore();
}

// 把局内坐标映射到缩略图画布：按本关取景框横纵分别拉伸铺满（缩略图允许轻微形变，
// 优先保证点位与地形都铺满画框，不在某一侧留大片空边）。
function makeMap(bounds, canvasW, canvasH, pad) {
    const bw = bounds.x1 - bounds.x0;
    const bh = bounds.y1 - bounds.y0;
    const sx = (canvasW - pad * 2) / bw;
    const sy = (canvasH - pad * 2) / bh;
    const ox = (canvasW - bw * sx) / 2 - bounds.x0 * sx;
    const oy = (canvasH - bh * sy) / 2 - bounds.y0 * sy;
    return {
        s: v => v * Math.min(sx, sy),
        sx: v => v * sx,
        sy: v => v * sy,
        x: v => v * sx + ox,
        y: v => v * sy + oy,
    };
}

export function drawLevelThumb(canvas, levelId) {
    if (!canvas) return false;
    const nodes = levelNodes(levelId);
    const anchors = nodes.filter(node => tagsOf(node).indexOf('campaign-layout') !== -1);
    const isRoad = node => {
        const tags = tagsOf(node);
        const preset = (node.editorPreview && node.editorPreview.presetId) || '';
        return preset === 'road' || tags.indexOf('anchor-road-main') !== -1 || tags.indexOf('anchor-road-keep') !== -1;
    };
    const focus = anchors.filter(node => !isRoad(node));
    const box = bounds(focus.length ? focus : anchors);
    if (!box) return false;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || canvas.width || 240;
    const ch = canvas.clientHeight || canvas.height || 160;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // 底图：暗色草地，留出四角暗角感。
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, 'rgba(28, 48, 40, .92)');
    bg.addColorStop(1, 'rgba(18, 32, 28, .92)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const map = makeMap(box, cw, ch, 12);
    nodes.forEach(node => drawTerrain(ctx, node, map));
    anchors.forEach(node => drawAnchor(ctx, node, map));
    return true;
}
