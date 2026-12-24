/**
 * 固定镜头遮挡淡出（Occlusion Fade）。
 *
 * 相机相对玩家固定在 (0, 15.2, 10.8)，方向永不变化，因此只会被
 * 玩家南侧「玩家胸口 → 相机」窄走廊上的高大树冠挡住。
 * 只有 tree / maple 的树冠参与判定；命中时树冠淡到 28%，树干保持不透明。
 * 本模块只做纯数学与参数，不依赖 three.js，便于自测。
 */

export const OCCLUSION_FADE_OPACITY = 0.28;
export const OCCLUSION_FADE_SECONDS = 0.15;
export const OCCLUSION_MARGIN = 0.35;
export const OCCLUSION_PLAYER_HEIGHT = 1.0;
export const TALL_DECOR_SPACING = 2;

export function isTallDecorKind(kind) {
    return kind === 'tree' || kind === 'maple';
}

/** 点 p 到线段 a→b 的最小距离平方（纯对象参数，避免分配向量）。 */
export function pointSegmentDistanceSq(p, a, b) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const apx = p.x - a.x;
    const apy = p.y - a.y;
    const apz = p.z - a.z;
    const lenSq = abx * abx + aby * aby + abz * abz;
    let t = lenSq > 1e-9 ? (apx * abx + apy * aby + apz * abz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const dx = apx - abx * t;
    const dy = apy - aby * t;
    const dz = apz - abz * t;
    return dx * dx + dy * dy + dz * dz;
}

// 玩家轮廓采样点：按全身高度与左右肩/手臂/双脚外缘多点采样，
// 任一点与树冠球相交都算遮挡。只测中轴线或胸口会漏掉侧后方树冠——
// 斜向来的树只压住主角一侧肩膀、腿脚时，画面里明明挡住了却不会淡出。
const SILHOUETTE_POINTS = [
    [0, 0.05], [-0.32, 0.12], [0.32, 0.12],
    [0, 0.32], [-0.35, 0.42], [0.35, 0.42],
    [0, 0.58], [-0.36, 0.68], [0.36, 0.68],
    [0, 0.86], [-0.37, 0.92], [0.37, 0.92],
    [0, 1.14], [-0.35, 1.2], [0.35, 1.2],
    [0, 1.42], [-0.3, 1.42], [0.3, 1.42],
    [0, 1.68], [-0.2, 1.62], [0.2, 1.62],
];
const silhouetteScratch = SILHOUETTE_POINTS.map(() => ({ x: 0, y: 0, z: 0 }));

/** 任一树冠球与「相机→玩家轮廓采样点」任一线段相交即视为遮挡。crowns: [{x,y,z,r}]。 */
export function crownsOccludePlayer(crowns, player, camera, margin = OCCLUSION_MARGIN) {
    if (!Array.isArray(crowns) || crowns.length === 0) return false;
    const baseY = (Number(player?.y) || 1.0) - 1.0;
    for (let i = 0; i < crowns.length; i++) {
        const crown = crowns[i];
        const radius = crown.r + margin;
        const radiusSq = radius * radius;
        for (let j = 0; j < SILHOUETTE_POINTS.length; j++) {
            const pt = silhouetteScratch[j];
            pt.x = player.x + SILHOUETTE_POINTS[j][0];
            pt.y = baseY + SILHOUETTE_POINTS[j][1];
            pt.z = player.z;
            if (pointSegmentDistanceSq(crown, pt, camera) <= radiusSq) return true;
        }
    }
    return false;
}

/** 遮挡淡出的目标不透明度：遮挡时淡到 28%，否则回到 1。 */
export function occlusionTargetOpacity(occluding) {
    return occluding ? OCCLUSION_FADE_OPACITY : 1;
}

/**
 * 把当前不透明度写进树冠材质。
 * three r152 把 `opaque = transparent === false && blending === NormalBlending` 编进着色器
 * 程序参数：不透明程序会带 `#define OPAQUE`，片元里强制 `diffuseColor.a = 1.0`。
 * 所以运行时切换 transparent 必须同时置 needsUpdate，否则仍是旧的不透明程序，
 * 即使 opacity 设成 0.28、混合也打开了，画面上树冠依旧全实心。
 *
 * 贴图 billboard 精灵（Sprite）例外：它必须始终保持透明混合。若淡出结束后把
 * transparent 关掉，精灵会切回不透明程序，贴图 alpha 被强制为 1，透明区黑底就会
 * 显成黑块。因此 Sprite 材质恒 transparent=true、depthWrite=false，只随淡出调 opacity。
 */
export function applyCrownOpacity(crownMeshes, opacity) {
    const blended = opacity < 0.999;
    for (const mesh of crownMeshes) {
        const mat = mesh.material;
        if (!mat) continue;
        mat.opacity = opacity;
        const keepTransparent = !!mesh.isSprite;
        const wantTransparent = keepTransparent ? true : blended;
        if (mat.transparent !== wantTransparent) {
            mat.transparent = wantTransparent;
            mat.depthWrite = keepTransparent ? false : !blended;
            mat.needsUpdate = true;
        }
    }
}

/** 以固定时长线性逼近目标，返回 { value, done }。 */
export function stepOcclusionOpacity(current, target, dtSeconds, seconds = OCCLUSION_FADE_SECONDS) {
    const duration = Math.max(0.01, seconds);
    const step = Math.max(0, Number(dtSeconds) || 0) / duration;
    let value = Number(current);
    if (!Number.isFinite(value)) value = 1;
    if (value < target) value = Math.min(target, value + step);
    else if (value > target) value = Math.max(target, value - step);
    return { value, done: Math.abs(value - target) < 1e-4 };
}

/** 高大装饰间距：同一格周围 spacing 格内已存在 tree/maple 时不再生成。 */
export function hasTallDecorNear(occupied, tx, ty, spacing = TALL_DECOR_SPACING) {
    for (let dy = -spacing; dy <= spacing; dy++) {
        for (let dx = -spacing; dx <= spacing; dx++) {
            if (occupied.has(`${tx + dx},${ty + dy}`)) return true;
        }
    }
    return false;
}
