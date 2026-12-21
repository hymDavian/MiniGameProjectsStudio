// 刚性分件试验运行时：只求姿态/绘图，没有rAF、计时器或玩法状态写入。
import { SAMPLE_ACTIONS, sampleSouthPose, sampleActionPhase } from './ironGuardSouthRig.js';

function multiply(a, b) {
    return [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
}
function point(matrix, x, y) {
    return { x: matrix[0]*x+matrix[2]*y+matrix[4], y: matrix[1]*x+matrix[3]*y+matrix[5] };
}
function borderIsClear(context, width, height, pad) {
    const data = context.getImageData(0, 0, width, height).data;
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
        if ((x<pad || y<pad || x>=width-pad || y>=height-pad) && data[(y*width+x)*4+3] !== 0) return false;
    }
    return true;
}

export class CutoutRig {
    constructor(definition, layers, motion) {
        this.definition = definition;
        if (definition.direction !== 'south' && !motion) throw new Error('非南向试装必须提供独立动作');
        this.motion = motion || { actions: SAMPLE_ACTIONS, samplePose: sampleSouthPose, phase: sampleActionPhase };
        if (!this.motion.actions || !this.motion.actions.idle || typeof this.motion.samplePose !== 'function' || typeof this.motion.phase !== 'function') throw new Error('方向动作契约无效');
        if (Object.keys(this.motion.actions).some(id => { const clip=this.motion.actions[id]; return !clip || !Number.isFinite(clip.duration) || clip.duration <= 0 || typeof clip.loop !== 'boolean'; })) throw new Error('方向动作时长无效');
        this.groups = definition.groups || [];
        this.groupBindingValid = this.groups.every(group => Array.isArray(group.layers) && group.layers.length > 1 && group.layers.every(id => definition.sprites.some(sprite => sprite.layer === id && sprite.bone === group.bone)));
        if (!this.groupBindingValid) throw new Error('同骨分组与装配不一致');
        this.action = 'idle';
        this.elapsed = 0;
        this.playing = false;
        this.completed = false;
        this.frames = 0;
        this.replays = 0;
        this.pausedAt = 0;
        this.textures = {};
        this.bones = {};
        this.bytes = 0;
        this.swordPixelsRemoved = 0;
        this.clearBorders = 0;
        this.overlay = false;
        this.lastState = null;
        definition.bones.forEach(bone => {
            if (this.bones[bone.id] || (bone.parent && !this.bones[bone.parent])) throw new Error('试验骨骼层级无效');
            this.bones[bone.id] = bone;
        });
        const pad = definition.texturePadding, allocated = [];
        try { definition.sprites.forEach(sprite => {
            const layer = layers.find(item => item.z === sprite.layer);
            if (!layer || !layer.texture || !this.bones[sprite.bone]) throw new Error('试验装配缺少部件');
            const source = layer.texture;
            const texture = layer.preparedTexture || document.createElement('canvas');
            if (!layer.preparedTexture) {
                allocated.push(texture);
                texture.width = source.width + pad*2;
                texture.height = source.height + pad*2;
            }
            if (texture.width !== source.width+pad*2 || texture.height !== source.height+pad*2) throw new Error('整理纹理与原始画幅不一致');
            const context = texture.getContext('2d');
            if (!context) throw new Error('无法准备动作纹理');
            if (layer.preparedTexture) {
                // 图集已经清理和补边；复用实际切片，不二次缩放、补边或裁剑。
                this.swordPixelsRemoved += layer.preparedPixelsRemoved || 0;
            } else {
                context.drawImage(source, pad, pad);
                if (sprite.bone === 'sword' && Number.isFinite(definition.swordMaskStartRatio)) {
                    const start = pad + Math.floor(source.width * definition.swordMaskStartRatio);
                    const pixels = context.getImageData(start, pad, texture.width-start-pad, source.height).data;
                    for (let i=3; i<pixels.length; i+=4) if (pixels[i]) this.swordPixelsRemoved++;
                    context.clearRect(start, pad, texture.width-start-pad, source.height);
                }
            }
            if (!borderIsClear(context, texture.width, texture.height, pad)) throw new Error('动作纹理透明留白检查失败');
            this.clearBorders++;
            this.bytes += texture.width*texture.height*4;
            this.textures[sprite.layer] = { texture, layer, pad };
        }); } catch (error) {
            // 仅回收构造期自建纹理；外部图集切片仍由调用方负责。
            allocated.forEach(texture => { texture.width=0; texture.height=0; });
            this.textures = {};
            throw error;
        }
    }
    select(action) {
        if (!this.motion.actions[action]) throw new Error('未知样板动作');
        this.action = action;
        this.elapsed = 0;
        this.pausedAt = 0;
        this.completed = false;
        this.playing = true;
    }
    toggle() {
        if (this.completed) { this.replay(); return; }
        this.playing = !this.playing;
        this.pausedAt = this.elapsed;
    }
    replay() {
        this.replays++;
        this.select(this.action);
    }
    stop() {
        this.playing = false;
        this.pausedAt = this.elapsed;
    }
    seek(seconds) {
        // 只用于菜单检视：暂停并把时间轴定位到指定秒，不推进播放。
        const clip = this.motion.actions[this.action];
        if (!clip || !Number.isFinite(seconds)) return false;
        this.elapsed = Math.min(clip.duration, Math.max(0, seconds));
        this.completed = !clip.loop && this.elapsed >= clip.duration;
        this.playing = false;
        this.pausedAt = this.elapsed;
        return true;
    }
    update(deltaMs) {
        if (!this.playing || !Number.isFinite(deltaMs) || deltaMs <= 0) return false;
        this.elapsed += Math.min(deltaMs, 50) / 1000;
        const clip = this.motion.actions[this.action];
        if (!clip.loop && this.elapsed >= clip.duration) {
            this.elapsed = clip.duration;
            this.completed = true;
            this.stop();
        }
        return true;
    }
    pose(rest) {
        const offsets = rest ? {} : this.motion.samplePose(this.action, this.elapsed), matrices = {};
        this.definition.bones.forEach(bone => {
            const parent = bone.parent && this.bones[bone.parent];
            const pose = offsets[bone.id] || {};
            const angle = pose.angle || 0, c=Math.cos(angle), s=Math.sin(angle);
            const local = [c,s,-s,c,bone.x-(parent ? parent.x : 0)+(pose.x||0),bone.y-(parent ? parent.y : 0)+(pose.y||0)];
            matrices[bone.id] = parent ? multiply(matrices[parent.id], local) : local;
        });
        return matrices;
    }
    draw(canvas, colors) {
        const context = canvas.getContext('2d');
        if (!context) throw new Error('无法绘制动作小样');
        const matrices = this.pose(), size=this.definition.canvasSize;
        const scale = canvas.width / size * 0.8;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        context.translate((canvas.width-size*scale)/2, (canvas.height-size*scale)/2);
        context.scale(scale, scale);
        // 动作可声明哪些部件要先画（被身体遮挡）；未声明时保持原层序。
        const behind = this.motion.drawBehind ? this.motion.drawBehind(this.action, this.elapsed) || [] : [];
        const sprites = behind.length
            ? this.definition.sprites.filter(sprite => behind.indexOf(sprite.layer) >= 0).concat(this.definition.sprites.filter(sprite => behind.indexOf(sprite.layer) < 0))
            : this.definition.sprites;
        sprites.forEach(sprite => {
            const cache=this.textures[sprite.layer], bone=this.bones[sprite.bone], frame=cache.layer.box;
            const sx=(frame[2]-frame[0])/cache.layer.texture.width;
            const sy=(frame[3]-frame[1])/cache.layer.texture.height;
            context.save();
            context.transform.apply(context, matrices[bone.id]);
            context.drawImage(cache.texture, frame[0]-bone.x-cache.pad*sx, frame[1]-bone.y-cache.pad*sy, cache.texture.width*sx, cache.texture.height*sy);
            context.restore();
        });
        if (this.overlay) {
            context.strokeStyle=colors.accent; context.fillStyle=colors.accent; context.lineWidth=5;
            this.definition.bones.forEach(bone => {
                const p=point(matrices[bone.id],0,0);
                if (bone.parent) {
                    const parent=point(matrices[bone.parent],0,0);
                    context.beginPath(); context.moveTo(parent.x,parent.y); context.lineTo(p.x,p.y); context.stroke();
                }
                context.beginPath(); context.arc(p.x,p.y,10,0,Math.PI*2); context.fill();
            });
        }
        context.restore();
        const swordBone=this.bones.sword, parent=this.bones[swordBone.parent];
        const hand=point(matrices[parent.id],swordBone.x-parent.x,swordBone.y-parent.y);
        const weapon=point(matrices.sword,0,0);
        const shieldBone=this.bones.shield, shieldParent=this.bones[shieldBone.parent];
        const shieldHand=point(matrices[shieldParent.id],shieldBone.x-shieldParent.x,shieldBone.y-shieldParent.y);
        const shieldGrip=point(matrices.shield,0,0);
        const shieldSprite=this.definition.sprites.find(sprite => sprite.bone === 'shield');
        const referenceLayer=this.definition.diagnosticReferenceLayer || 3;
        const referenceSprite=this.definition.sprites.find(sprite => sprite.layer === referenceLayer);
        if (!shieldSprite || !referenceSprite) throw new Error('装配观察部件缺失');
        const shieldBox=this.textures[shieldSprite.layer].layer.box, referenceBox=this.textures[referenceLayer].layer.box;
        const shieldCenter=point(matrices.shield,(shieldBox[0]+shieldBox[2])/2-shieldBone.x,(shieldBox[1]+shieldBox[3])/2-shieldBone.y);
        const referenceBone=this.bones[referenceSprite.bone];
        const referenceCenter=point(matrices[referenceBone.id],(referenceBox[0]+referenceBox[2])/2-referenceBone.x,(referenceBox[1]+referenceBox[3])/2-referenceBone.y);
        const referenceCenterKind=this.definition.referenceCenterKind || 'chest';
        this.frames++;
        this.lastState = {
            action:this.action, time:this.elapsed, playing:this.playing, completed:this.completed,
            phase:this.motion.phase(this.action, this.elapsed, this.completed),
            rootX:matrices.root[4], rootY:matrices.root[5], rootAngle:Math.atan2(matrices.root[1], matrices.root[0]),
            frames:this.frames, replays:this.replays, pausedAt:this.pausedAt,
            swordX:weapon.x, swordY:weapon.y,
            attachmentError:Math.hypot(weapon.x-hand.x,weapon.y-hand.y),
            shieldAttachmentError:Math.hypot(shieldGrip.x-shieldHand.x,shieldGrip.y-shieldHand.y),
            shieldCenterX:shieldCenter.x, shieldCenterY:shieldCenter.y,
            chestCenterX:referenceCenterKind === 'chest' ? referenceCenter.x : null,
            chestCenterY:referenceCenterKind === 'chest' ? referenceCenter.y : null,
            referenceCenterKind, referenceCenterX:referenceCenter.x, referenceCenterY:referenceCenter.y,
            groupCount:this.groups.length, groupBindingValid:this.groupBindingValid,
            shieldBehind:behind.indexOf(shieldSprite.layer) >= 0,
            boneCount:this.definition.bones.length, layerCount:this.definition.sprites.length,
            clearBorders:this.clearBorders, swordPixelsRemoved:this.swordPixelsRemoved, textureBytes:this.bytes,
        };
        return this.lastState;
    }
    // 静止姿态的内容外框；用于确定正式尺寸口径的总高（尖冠顶至足底）。
    measure() {
        if (this.bounds) return this.bounds;
        let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
        this.definition.sprites.forEach(sprite => {
            const box=this.textures[sprite.layer].layer.box;
            if (box[0]<minX) minX=box[0];
            if (box[1]<minY) minY=box[1];
            if (box[2]>maxX) maxX=box[2];
            if (box[3]>maxY) maxY=box[3];
        });
        this.bounds = { minX, minY, maxX, maxY, width: maxX-minX, height: maxY-minY };
        return this.bounds;
    }
    partExtent(layer) {
        const cache=this.textures[layer];
        if (!cache) return null;
        const box=cache.layer.box;
        return { width: box[2]-box[0], height: box[3]-box[1] };
    }
    // 按指定逻辑像素高度绘制当前姿态；不写诊断状态、不推进时间、不改纹理。
    drawSized(canvas, options) {
        const context = canvas.getContext('2d');
        if (!context) throw new Error('无法绘制尺寸对照');
        const bounds = this.measure();
        const heightPx = options.heightPx, dpr = options.dpr || 1;
        if (!(heightPx > 0) || !(dpr > 0)) throw new Error('尺寸对照高度无效');
        const scale = heightPx / bounds.height;
        const matrices = this.pose(options.rest === true);
        context.setTransform(1, 0, 0, 1, 0, 0);
        if (options.clear !== false) context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        context.scale(dpr, dpr);
        context.translate(options.centerX - (bounds.minX + bounds.width/2) * scale, options.baselineY - bounds.maxY * scale);
        context.scale(scale, scale);
        this.definition.sprites.forEach(sprite => {
            const cache=this.textures[sprite.layer], bone=this.bones[sprite.bone], frame=cache.layer.box;
            const sx=(frame[2]-frame[0])/cache.layer.texture.width;
            const sy=(frame[3]-frame[1])/cache.layer.texture.height;
            context.save();
            context.transform.apply(context, matrices[bone.id]);
            context.drawImage(cache.texture, frame[0]-bone.x-cache.pad*sx, frame[1]-bone.y-cache.pad*sy, cache.texture.width*sx, cache.texture.height*sy);
            context.restore();
        });
        context.restore();
        return { heightPx: bounds.height * scale, scale };
    }
    destroy() {
        this.stop();
        this.bounds = null;
        Object.keys(this.textures).forEach(id => { this.textures[id].texture.width=0; this.textures[id].texture.height=0; });
        this.textures = {};
        this.lastState = null;
    }
}
