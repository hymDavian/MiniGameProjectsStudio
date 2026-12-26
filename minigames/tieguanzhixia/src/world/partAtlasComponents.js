// 从 RGBA 图集提取连通块（与 scripts/build_atlas_rigs.py 口径一致）。

export function extractComponents(imageData, minArea = 36) {
    const { width: w, height: h, data } = imageData;
    const mask = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
        if (data[p + 3] > 24) mask[i] = 1;
    }
    const seen = new Uint8Array(w * h);
    const out = [];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const start = y * w + x;
            if (!mask[start] || seen[start]) continue;
            const stack = [start];
            seen[start] = 1;
            let minx = x; let maxx = x; let miny = y; let maxy = y; let area = 0;
            while (stack.length) {
                const cur = stack.pop();
                const cy = (cur / w) | 0;
                const cx = cur - cy * w;
                area++;
                if (cx < minx) minx = cx;
                if (cx > maxx) maxx = cx;
                if (cy < miny) miny = cy;
                if (cy > maxy) maxy = cy;
                for (const [dy, dx] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                    const ny = cy + dy;
                    const nx = cx + dx;
                    if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                    const n = ny * w + nx;
                    if (!mask[n] || seen[n]) continue;
                    seen[n] = 1;
                    stack.push(n);
                }
            }
            if (area >= minArea) {
                out.push({
                    id: `c${out.length}`,
                    box: [minx, miny, maxx - minx + 1, maxy - miny + 1],
                    area,
                });
            }
        }
    }
    out.sort((a, b) => b.area - a.area);
    out.forEach((c, i) => { c.id = `c${i}`; });
    return out;
}

/** 与 fitReferenceToSpace / build_atlas_rigs.fit_reference 同一套缩放，用于把参考立绘像素映射到 256 逻辑格。 */
export function measureReferenceFit(image, space = 256) {
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(image, 0, 0);
    const { data, width, height } = tctx.getImageData(0, 0, w, h);
    let minx = width; let miny = height; let maxx = 0; let maxy = 0; let any = false;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] <= 24) continue;
            any = true;
            if (x < minx) minx = x;
            if (x > maxx) maxx = x;
            if (y < miny) miny = y;
            if (y > maxy) maxy = y;
        }
    }
    if (!any) {
        return { scale: 1, cropW: w, cropH: h, sourceW: w, sourceH: h };
    }
    const cw = maxx - minx + 1;
    const ch = maxy - miny + 1;
    const scale = Math.min((space - 16) / cw, (space - 16) / ch);
    return { scale, cropW: cw, cropH: ch, sourceW: w, sourceH: h };
}

/** 散装部位图集（整张大画布）相对 256 骨骼格的绘制缩放；打包好的 rigs/*.webp 为 1。 */
export function looseAtlasPartScale(atlasImage, refImage, space = 256) {
    const aw = atlasImage.naturalWidth || 1;
    const ah = atlasImage.naturalHeight || 1;
    if (!refImage || !refImage.naturalWidth) {
        return (space - 16) / Math.max(aw, ah, 1);
    }
    const refM = measureReferenceFit(refImage, space);
    const refExtent = Math.max(refM.cropW, refM.cropH, 1);
    return refM.scale * refExtent / Math.max(aw, ah, 1);
}

export function isLoosePartAtlasPath(atlasPath) {
    return String(atlasPath || '').includes('part-atlases/');
}

export function fitReferenceToSpace(image, space = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = space;
    canvas.height = space;
    const ctx = canvas.getContext('2d');
    const tmp = document.createElement('canvas');
    tmp.width = image.naturalWidth;
    tmp.height = image.naturalHeight;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(image, 0, 0);
    const { data, width, height } = tctx.getImageData(0, 0, tmp.width, tmp.height);
    let minx = width; let miny = height; let maxx = 0; let maxy = 0; let any = false;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] <= 24) continue;
            any = true;
            if (x < minx) minx = x;
            if (x > maxx) maxx = x;
            if (y < miny) miny = y;
            if (y > maxy) maxy = y;
        }
    }
    if (!any) {
        ctx.clearRect(0, 0, space, space);
        return canvas;
    }
    const cw = maxx - minx + 1;
    const ch = maxy - miny + 1;
    const scale = Math.min((space - 16) / cw, (space - 16) / ch);
    const dw = cw * scale;
    const dh = ch * scale;
    const ox = (space - dw) / 2;
    const oy = space - dh - 8;
    ctx.clearRect(0, 0, space, space);
    ctx.drawImage(image, minx, miny, cw, ch, ox, oy, dw, dh);
    return canvas;
}