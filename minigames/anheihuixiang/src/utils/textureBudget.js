/**
 * 移动端贴图预算：只缩小过大的内嵌贴图，不替换模型、骨骼、动作或材质外观。
 * 2048² 贴图在手机屏幕上与 1024² 几乎无差别，但显存和纹理带宽相差 4 倍。
 */

const THREE = typeof window !== 'undefined' ? window.THREE : null;

const TEXTURE_SLOTS = [
    'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap',
    'alphaMap', 'bumpMap', 'displacementMap', 'clearcoatMap', 'clearcoatNormalMap',
    'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularMap',
    'specularColorMap', 'transmissionMap', 'thicknessMap',
];

function isPowerOfTwo(value) {
    return value > 0 && (value & (value - 1)) === 0;
}

function isCoarsePointer() {
    try {
        return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(pointer: coarse)').matches;
    } catch (e) {
        return false;
    }
}

/** 手机/平板横屏下最多 1024，桌面保持原贴图尺寸。 */
export function textureBudgetSize() {
    return isCoarsePointer() ? 1024 : 0;
}

function scaledTexture(source, maxSize) {
    if (!THREE || !source || !source.isTexture || !source.image) return null;
    const image = source.image;
    const width = Number(image.width) || Number(image.videoWidth) || 0;
    const height = Number(image.height) || Number(image.videoHeight) || 0;
    if (!width || !height || (width <= maxSize && height <= maxSize)) return null;
    // WebGL1 的重复采样与 mipmap 要求 2 的幂；非 2 的幂保留原图更安全。
    if (!isPowerOfTwo(width) || !isPowerOfTwo(height)) return null;
    let targetW = width;
    let targetH = height;
    while (targetW > maxSize || targetH > maxSize) {
        targetW = Math.max(1, targetW >> 1);
        targetH = Math.max(1, targetH >> 1);
    }
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    try {
        ctx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(image, 0, 0, targetW, targetH);
    } catch (e) {
        return null;
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.name = source.name || '';
    texture.flipY = source.flipY;
    texture.colorSpace = source.colorSpace;
    texture.wrapS = source.wrapS;
    texture.wrapT = source.wrapT;
    texture.magFilter = source.magFilter;
    texture.minFilter = source.minFilter;
    texture.anisotropy = source.anisotropy;
    texture.generateMipmaps = source.generateMipmaps;
    texture.premultiplyAlpha = source.premultiplyAlpha;
    texture.unpackAlignment = source.unpackAlignment;
    texture.channel = source.channel;
    if (source.offset && texture.offset) texture.offset.copy(source.offset);
    if (source.repeat && texture.repeat) texture.repeat.copy(source.repeat);
    if (source.center && texture.center) texture.center.copy(source.center);
    texture.rotation = source.rotation;
    texture.matrixAutoUpdate = source.matrixAutoUpdate;
    texture.userData = { ...(source.userData || {}), shared: true };
    texture.needsUpdate = true;
    return texture;
}

/**
 * 遍历模型的所有材质贴图；同一张源贴图只缩放一次并复用到所有材质槽。
 * 返回替换数量，便于调试和自测观察。
 */
export function applyTextureBudget(root, maxSize = textureBudgetSize()) {
    if (!root || !maxSize || !THREE) return 0;
    const replacements = new WeakMap();
    let changed = 0;
    const resolve = (texture) => {
        if (!texture || !texture.isTexture) return texture;
        let next = replacements.get(texture);
        if (next === undefined) {
            next = scaledTexture(texture, maxSize) || null;
            replacements.set(texture, next);
            if (next) changed++;
        }
        return next || texture;
    };
    root.traverse((node) => {
        if (!node.isMesh && !node.isSkinnedMesh && !node.isSprite) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
            if (!material) continue;
            let touched = false;
            for (const slot of TEXTURE_SLOTS) {
                const source = material[slot];
                if (!source || !source.isTexture) continue;
                const next = resolve(source);
                if (next !== source) {
                    material[slot] = next;
                    touched = true;
                }
            }
            if (touched) material.needsUpdate = true;
        }
    });
    return changed;
}
