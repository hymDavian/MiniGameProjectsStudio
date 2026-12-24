// 环境物件美术：public/images/props 下的透明底静态单图（杉树两版、树桩、岩石两版、落石堆、巨岩）。
// 每张图按透明边裁紧并保留 4px 安全边；绘制时按场景节点尺寸等比贴合。
// 图片未加载或加载失败时，绘制方继续用原来的程序化造型，不影响可玩性。
import { manifestPathToUrl } from '../ui/publicAsset.js';

const PROP_ART = {
    treeA: 'public/images/props/tree_fir_a.webp',
    treeB: 'public/images/props/tree_fir_b.webp',
    stump: 'public/images/props/tree_stump.webp',
    rockA: 'public/images/props/rock_stone_a.webp',
    rockB: 'public/images/props/rock_stone_b.webp',
    rubble: 'public/images/props/rock_rubble.webp',
    boulder: 'public/images/props/rock_boulder.webp',
};

const images = {};
const shadowImages = {};
let started = false;

// 环境物件纯黑轮廓阴影底片：与本体同名同目录的 .shadow.png，离线由 scripts/gen-structure-shadows.mjs 生成。
function shadowPathFor(srcPath) {
    const name = srcPath.slice(0, srcPath.lastIndexOf('.'));
    return name + '.shadow.png';
}

export function ensurePropArt() {
    if (started || typeof document === 'undefined' || typeof Image === 'undefined') return;
    started = true;
    Object.keys(PROP_ART).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0 && image.naturalHeight > 0) images[key] = image; } catch (_) { /* 图不可用时保留程序化造型 */ } };
        image.onerror = () => { };
        image.src = manifestPathToUrl(PROP_ART[key], { cacheBust: true });
        const shadow = new Image();
        shadow.onload = () => { try { if (shadow.naturalWidth > 0) shadowImages[key] = shadow; } catch (_) { } };
        shadow.onerror = () => { };
        shadow.src = manifestPathToUrl(shadowPathFor(PROP_ART[key]), { cacheBust: true });
    });
}

// 同一类物件按节点 id 稳定分到两个变体，避免整张地图的树石长得一模一样。
function variantKey(prefix, node) {
    const id = node && node.id ? String(node.id) : '';
    let sum = 7;
    for (let i = 0; i < id.length; i++) sum = (sum * 31 + id.charCodeAt(i)) % 9973;
    return sum % 2 === 0 ? prefix + 'A' : prefix + 'B';
}

function fitSprite(image, maxH, maxW) {
    if (!image || !(image.naturalWidth > 0) || !(image.naturalHeight > 0)) return null;
    const ratio = image.naturalWidth / image.naturalHeight;
    let h = maxH, w = h * ratio;
    if (w > maxW) { w = maxW; h = w / ratio; }
    return { image, w, h };
}

// kind：tree（杉树）、stump（砍倒后的树桩）、rock（采石岩石）、rubble（可砸的落石堆）、boulder（砸不动的巨岩）。
export function propSprite(kind, node) {
    const t = node && node.transform ? node.transform : null;
    const W = Math.max(8, (t && t.width) || 120);
    const H = Math.max(8, (t && t.height) || 120);
    let key, maxH, maxW;
    if (kind === 'tree') { key = variantKey('tree', node); maxH = H; maxW = W * 1.25; }
    else if (kind === 'stump') { key = 'stump'; maxH = H * 0.22; maxW = W * 0.7; }
    else if (kind === 'rubble') { key = 'rubble'; maxH = H * 1.25; maxW = W * 1.05; }
    else if (kind === 'boulder') { key = 'boulder'; maxH = H * 1.2; maxW = W; }
    else { key = variantKey('rock', node); maxH = H * 1.15; maxW = W; }
    const fit = fitSprite(images[key], maxH, maxW);
    if (!fit) return null;
    return { image: fit.image, shadow: shadowImages[key] || null, w: fit.w, h: fit.h, ground: 2 };
}

export function propArtReady() {
    return Object.keys(PROP_ART).every(key => Boolean(images[key]));
}
