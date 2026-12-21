// 确定性图集的加载/切片校验；不改变原分件画幅、试验轴心或动作曲线。
export const SOUTH_ATLAS_MANIFEST = 'public/characters/iron-guard/south/parts-atlas.json';
export const SOUTH_ATLAS_IMAGE = 'public/characters/iron-guard/south/parts-atlas.png';

const SOUTH_PROFILE = { direction: 'south', imagePath: SOUTH_ATLAS_IMAGE, partIds: [1,2,3,4,5,6,7,8,9,10,11,12,13,14], comparisonIds: [13] };

export function validateSouthAtlasHeader(manifest, definition) {
    return validateCutoutAtlasHeader(manifest, definition, SOUTH_PROFILE);
}

export function validateCutoutAtlasHeader(manifest, definition, profile) {
    if (!profile || profile.direction !== definition.direction || !Array.isArray(profile.partIds) || !Array.isArray(profile.comparisonIds) || !manifest || manifest.format !== 'iron-crown-cutout-atlas' || manifest.version !== 1 || manifest.direction !== profile.direction || manifest.formal_character_ready !== false || !manifest.atlas || manifest.atlas.path !== profile.imagePath || !Array.isArray(manifest.parts) || manifest.parts.length !== profile.partIds.length) throw new Error('方向图集清单无效');
    const atlas = manifest.atlas, binding = manifest.binding;
    if (![atlas.width,atlas.height].every(n => Number.isInteger(n) && n > 0 && n <= 2048) || !/^[0-9a-f]{64}$/.test(atlas.sha256 || '') || !binding || binding.canvas_size !== definition.canvasSize || binding.texture_padding !== definition.texturePadding || JSON.stringify(binding.bones) !== JSON.stringify(definition.bones) || JSON.stringify(binding.draw_order) !== JSON.stringify(definition.sprites) || JSON.stringify(binding.groups || []) !== JSON.stringify(definition.groups || [])) throw new Error('图集与当前试验骨架不一致，请重新整理');
}

function validRect(r, width, height) {
    return r && [r.x,r.y,r.width,r.height].every(Number.isInteger) && r.x >= 0 && r.y >= 0 && r.width > 0 && r.height > 0 && r.x+r.width <= width && r.y+r.height <= height;
}
function overlap(a,b) {
    return a.x < b.x+b.width && b.x < a.x+a.width && a.y < b.y+b.height && b.y < a.y+a.height;
}
function canvas(width,height) {
    const result=document.createElement('canvas');
    result.width=width; result.height=height;
    if (!result.getContext('2d')) throw new Error('无法读取方向图集');
    return result;
}

export function prepareSouthAtlasLayers(manifest, layers, image, definition) {
    return prepareCutoutAtlasLayers(manifest, layers, image, definition, SOUTH_PROFILE);
}

export function prepareCutoutAtlasLayers(manifest, layers, image, definition, profile) {
    validateCutoutAtlasHeader(manifest, definition, profile);
    if (layers.length !== profile.partIds.length || new Set(layers.map(layer => layer.z)).size !== layers.length || layers.some(layer => profile.partIds.indexOf(layer.z) < 0)) throw new Error('方向部件集合不完整');
    if (image.naturalWidth !== manifest.atlas.width || image.naturalHeight !== manifest.atlas.height) throw new Error('图集实际尺寸不符');
    const byId={}, rectangles=[], pad=definition.texturePadding;
    manifest.parts.forEach(part => {
        if (!Number.isInteger(part.id) || profile.partIds.indexOf(part.id) < 0 || byId[part.id]) throw new Error('图集部件编号重复或缺失');
        byId[part.id]=part;
        if (!validRect(part.region,image.naturalWidth,image.naturalHeight)) throw new Error('图集切片越界');
        rectangles.push(part.region);
        if (part.original_region) {
            if (profile.comparisonIds.indexOf(part.id) < 0 || !validRect(part.original_region,image.naturalWidth,image.naturalHeight)) throw new Error('原始对照切片无效');
            rectangles.push(part.original_region);
        }
    });
    if (rectangles.length !== profile.partIds.length+profile.comparisonIds.length || profile.comparisonIds.some(id => !byId[id] || !byId[id].original_region)) throw new Error('图集原始对照缺失');
    if (rectangles.some((a,i) => rectangles.slice(i+1).some(b => overlap(a,b)))) throw new Error('图集切片重叠');
    const allocated=[];
    try { return layers.map(layer => {
        const part=byId[layer.z], frame=part && part.bind_frame;
        const w=Math.ceil((layer.box[2]-layer.box[0])/3), h=Math.ceil((layer.box[3]-layer.box[1])/3);
        if (!part || !part.source || part.source.path !== layer.path || part.source.width !== layer.width || part.source.height !== layer.height || !/^[0-9a-f]{64}$/.test(part.source.sha256 || '') || !frame || frame.x !== layer.box[0] || frame.y !== layer.box[1] || frame.width !== layer.box[2]-layer.box[0] || frame.height !== layer.box[3]-layer.box[1] || part.padding !== pad || part.content_width !== w || part.content_height !== h || part.region.width !== w+2*pad || part.region.height !== h+2*pad) throw new Error('图集分件尺寸或偏移不符');
        const tile=canvas(w+2*pad,h+2*pad), r=part.region;
        allocated.push(tile);
        const context=tile.getContext('2d');
        context.drawImage(image,r.x,r.y,r.width,r.height,0,0,tile.width,tile.height);
        // 静态对照继续显示原始剑片；动作使用已清理且带透明边的独立派生缓存。
        const raw=canvas(w,h), original=part.original_region || r;
        allocated.push(raw);
        if (original.width !== r.width || original.height !== r.height) throw new Error('原始对照尺寸不符');
        raw.getContext('2d').drawImage(image,original.x+pad,original.y+pad,w,h,0,0,w,h);
        let removed=0;
        if (profile.comparisonIds.indexOf(layer.z) >= 0) {
            const before=raw.getContext('2d').getImageData(0,0,w,h).data;
            const after=context.getImageData(pad,pad,w,h).data;
            for(let i=3;i<before.length;i+=4) if(before[i]>0 && after[i]===0) removed++;
            if (!part.cleaning || !Number.isInteger(part.cleaning.preview_pixels_removed) || removed !== part.cleaning.preview_pixels_removed || removed <= 0) throw new Error('图集剑片清理校验未完成');
        }
        if (profile.comparisonIds.indexOf(layer.z) < 0 && (!part.cleaning || part.cleaning.source_pixels_removed !== 0 || part.cleaning.preview_pixels_removed !== 0)) throw new Error('未声明的方向分件清理');
        return Object.assign({},layer,{texture:raw,preparedTexture:tile,preparedPixelsRemoved:removed});
    }); } catch (error) {
        allocated.forEach(texture => { texture.width=0; texture.height=0; });
        throw error;
    }
}
