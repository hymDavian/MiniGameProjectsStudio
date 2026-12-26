import { Canvas2dRendererAdapter } from './canvas2dRendererAdapter.js';
import { campaignTargetVisible, campaignEnemyVisible } from '../systems/campaignOrders.js';
import { sceneNodeActive } from '../systems/campaignChapters.js';
import { drawCombatHero, drawCombatEnemy, drawCombatEffects, drawCombatLabels } from './heroCombatPainter.js';
import { drawShots } from '../systems/projectiles.js';
import { ensureTerrainArt, terrainPattern } from '../world/terrainArt.js';
import { ensureStructureArt, structureSprite } from '../world/structureArt.js';
import { ensureUnitArt, allyArtKey, unitSprite } from '../world/unitArt.js';
import { ensureHeroArt } from '../world/heroArt.js';
import { ensureCombatVfx, combatVfx } from '../world/combatVfx.js';
import { ensurePropArt, propSprite } from '../world/propArt.js';
import { ensureUnitRigs, drawUnitRig, unitRigReady, workerGatherPose } from '../world/unitRig.js';
import { paintCampaignTerrain, paintRoad, paintRegionOverlay } from '../world/terrainPaint.js';

// 英雄美术缩放：原尺寸比小兵大一倍多，收小一档让主角和队伍比例更协调；碰撞与技能范围不变。
const HERO_ART_SCALE = 0.78;
// 我方兵种整体美术放大一档（仅视觉，碰撞/索敌不变）；敌方与野怪档位见 heroCombatPainter.js。
const ALLY_ART_SCALE = 1.18;
// 迷雾边缘过渡：主迷雾图放大到世界坐标后再做一次 3px 高斯模糊，
// 让未探索(深) / 已探明(半暗) / 可见(透明) 三者交界不再是硬边黑块，雾边随地形平滑淡出。
const FOG_BLUR_PX = 3;
// 战争迷雾状态过渡：只影响 drawFog 的视觉，不改 fog.state / fog.version / 玩法可见性。
// 三态目标 RGBA：0 未探索（深黑不透明）/ 1 已探索（半透）/ 2 可见（透明）。
// RGB 也参与过渡：0→1→2 会从深黑蓝过渡到偏亮蓝灰，避免只有透明度突变。
// 玩家反馈“还是一段一段的硬切”：把单次过渡拉长到 1.1s、用先慢后慢的 smoothstep，
// 并按格距让新探明区域由内向外 0~500ms 依次开始，叠加多批刷新后不再出现阶段性闪边。
export const FOG_TRANSITION_MS = 1100;
export const FOG_SPREAD_MS = 500;
export const FOG_DELAY_PER_CELL_MS = 13;
export const FOG_STATE_COLORS = Object.freeze([
    Object.freeze([6, 12, 18, 236]),
    Object.freeze([8, 16, 22, 108]),
    Object.freeze([20, 33, 41, 0]),
]);
function fogStateColor(value) {
    return FOG_STATE_COLORS[value] || FOG_STATE_COLORS[0];
}
function fogClockNow() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') return performance.now();
    return Date.now();
}
function fogEaseOutCubic(t) {
    // 保持函数名兼容旧夹具/旧引用，曲线改为 smoothstep：起步和收尾都慢，中段持续变化，避免整带一起“亮一下”。
    const value = t <= 0 ? 0 : t >= 1 ? 1 : t;
    return value * value * (3 - 2 * value);
}
// 近处先、远处后：按到英雄的格距给出 0~500ms 延迟；英雄半径约 40 格时最外圈约 520ms→封顶 500ms，
// 同一批新探明格内部也有约 100ms 的由内向外错峰，不再整圈同时开始。换图/初始直接落目标不加延迟。
function fogDelayForCell(index, cols, cell, hero) {
    if (!hero || !Number.isFinite(hero.x) || !Number.isFinite(hero.y) || !(cell > 0)) return 0;
    const cx = index % cols, cy = Math.floor(index / cols);
    const hx = Math.floor(hero.x / cell), hy = Math.floor(hero.y / cell);
    return Math.min(FOG_SPREAD_MS, Math.hypot(cx - hx, cy - hy) * FOG_DELAY_PER_CELL_MS);
}
function writeFogPixel(data, index, color) {
    const offset = index * 4;
    let changed = false;
    for (let i = 0; i < 4; i++) {
        if (data[offset + i] !== color[i]) {
            data[offset + i] = color[i];
            changed = true;
        }
    }
    return changed;
}
// 迷雾格是否已探明：随机战场与战役共用同一份三态迷雾表。
function fogStateAt(world, x, y) {
    const fog = world && world.fog;
    if (!fog) return 2;
    const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
    if (!(cx >= 0 && cy >= 0 && cx < fog.cols && cy < fog.rows)) return 0;
    return fog.state[cy * fog.cols + cx];
}
function fogSeen(world, x, y) {
    return fogStateAt(world, x, y) > 0;
}
// 前景建筑或树石遮住英雄时的透明度：压成半透明，保证主角始终看得清。
const HERO_OCCLUDER_ALPHA = 0.5;
// 小兵出手动画时长（秒）：从冷却被重置那一刻起算，蓄力—出招—收势都在这段里。
const ATTACK_ANIM = 0.5;
// 工程演示画法：稳定布局完全来自Scene Document，不代替D23正式图片资源。
function polygon(ctx, points, fill, stroke) {
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}
function ellipse(ctx, x, y, rx, ry, fill) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}
// 中立点位没被占下来时压成灰暗色，拿下后才恢复彩色：只改配色，不改造型。
function shade(color, amount) {
    if (typeof color !== 'string' || color.charAt(0) !== '#') return color;
    const raw = color.slice(1);
    const full = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw;
    if (full.length !== 6) return color;
    const num = parseInt(full, 16);
    if (!isFinite(num)) return color;
    const r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    const gray = lum * 0.68;
    const mix = channel => Math.round((channel + (gray - channel) * amount) * 0.97);
    return 'rgb(' + mix(r) + ',' + mix(g) + ',' + Math.round(mix(b) * 1.02) + ')';
}
function tint(color, muted) {
    return muted ? shade(color, 1) : color;
}
// 场景里的中立可占领点位（矿点、林场、关隘、商路遗迹）：按坐标对齐世界状态，判断是否已被我方拿下。
function nearPoint(item, t) {
    return Boolean(item) && Math.abs(item.x - t.x) < 4 && Math.abs(item.y - t.y) < 4;
}
function neutralPointState(world, node) {
    if (!world || world.mode !== 'campaign' || !node || !node.transform) return null;
    const t = node.transform;
    if (nearPoint(world.ruins, t)) return { owned: Boolean(world.ruins.explored), kind: 'ruins' };
    const list = world.structures || [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item || !item.alive || !nearPoint(item, t)) continue;
        if (item.kind !== 'mine' && item.kind !== 'lumberCamp' && item.kind !== 'pass') continue;
        return { owned: item.team === 'player', kind: item.kind };
    }
    return null;
}
function tower(ctx, x, y, width, height) {
    ellipse(ctx, x + 8, y + 5, width * 0.8, 12, 'rgba(35,58,54,.25)');
    polygon(ctx, [[x-width/2,y],[x-width/2,y-height],[x+width/2,y-height],[x+width/2,y]], '#c7d4ce', '#405c69');
    polygon(ctx, [[x+width/2,y],[x+width/2,y-height],[x+width*.74,y-height-8],[x+width*.74,y-8]], '#839b9b');
    polygon(ctx, [[x-width*.68,y-height],[x,y-height-40],[x+width*.7,y-height]], '#3e6f91', '#314e61');
    polygon(ctx, [[x,y-height-40],[x+width*.7,y-height],[x+5,y-height]], '#254b6b');
    ctx.fillStyle = '#415d64'; ctx.fillRect(x-5, y-height+19, 10, 18);
    ctx.fillStyle = '#f1d27e'; ctx.fillRect(x-3, y-height+21, 4, 11);
}
function tree(ctx, x, y, size) {
    ellipse(ctx, x+9, y+5, size*.65, size*.2, 'rgba(25,60,49,.18)');
    ctx.fillStyle = '#786c50'; ctx.fillRect(x-3, y-size*.7, 6, size*.7);
    polygon(ctx, [[x-size*.62,y-size*.35],[x-size*.47,y-size*1.0],[x,y-size*1.65],[x+size*.55,y-size*.95],[x+size*.68,y-size*.35]], '#527b5b', '#426552');
    polygon(ctx, [[x-size*.62,y-size*.35],[x-size*.47,y-size*1.0],[x,y-size*1.65],[x-3,y-size*.45]], '#71976b');
}
function drawKnight(ctx, hero, elapsed) {
    const bob = hero.moving ? Math.sin(elapsed*15)*2 : Math.sin(elapsed*2)*.5;
    ctx.save(); ctx.translate(hero.x, hero.y);
    ellipse(ctx, 3, 4, 22, 8, 'rgba(25,45,52,.3)');
    ctx.strokeStyle = '#efd27d'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 0, 25, 10, 0, 0, Math.PI*2); ctx.stroke();
    ctx.translate(0, bob);
    polygon(ctx, [[-10,-34],[-18,-1],[7,-6],[15,-31]], '#2d668b', '#284455');
    const stride = hero.moving ? Math.sin(elapsed*15)*4 : 0;
    ctx.fillStyle = '#304755'; ctx.fillRect(-9,-9,7,12+stride); ctx.fillRect(3,-9,7,12-stride);
    polygon(ctx, [[-12,-33],[9,-35],[14,-13],[-10,-10]], '#9cc4d8', '#314f64');
    polygon(ctx, [[1,-34],[9,-35],[14,-13],[1,-12]], '#5b88a6');
    ellipse(ctx, 0,-43,12,13,'#b7d1dc');
    polygon(ctx, [[-13,-45],[-4,-57],[9,-55],[14,-44],[5,-41],[-12,-42]], '#d8e9e9', '#36576d');
    ctx.fillStyle = '#2c455a'; ctx.fillRect(-10,-43,20,4);
    polygon(ctx, [[0,-55],[0,-63],[11,-61],[9,-55]], '#dfb761');
    polygon(ctx, [[-23,-30],[-10,-33],[-9,-14],[-16,-6],[-24,-16]], '#4481af', '#d4c28c');
    ctx.strokeStyle = '#d9d5b0'; ctx.beginPath(); ctx.moveTo(-18,-27); ctx.lineTo(-16,-13); ctx.stroke();
    polygon(ctx, [[15,-32],[23,-55],[26,-52],[20,-25]], '#dce5de', '#556a77');
    ctx.fillStyle = '#d9b969'; ctx.fillRect(13,-29,12,3);
    ctx.restore();
}
// 每局只建一次的倒查表：节点 id→树、节点 id→落石障碍、以及带玩家的地标列表，避免每帧重复扫描。
// 必须按 id 而非 node 对象身份索引：world.trees/rockObstacles 的 node 来自 map.nodes，
// 渲染遍历的却是 map.ground/map.objects 的节点对象，两者引用不同；否则砍树/岩石情报分支永远命中不到。
const worldIndexes = new WeakMap();
const mapLandmarks = new WeakMap();
function unitIndex(world) {
    let index = worldIndexes.get(world);
    if (index && index.treeList === world.trees && index.rockList === world.rockObstacles) return index;
    const trees = new Map(), rocks = new Map();
    (world.trees || []).forEach(tree => { if (tree && tree.id != null) trees.set(String(tree.id), tree); });
    (world.rockObstacles || []).forEach(item => { if (item && item.id != null) rocks.set(String(item.id), item); });
    index = { trees, rocks, treeList: world.trees, rockList: world.rockObstacles };
    worldIndexes.set(world, index);
    return index;
}
// 地标标签表：场景地标加玩家，再补上玩家自己修的箭塔（它们在场景里没有节点，但是真实建筑）。
function markedLandmarks(world) {
    const map = world.map;
    const structures = world.structures || [];
    let entry = mapLandmarks.get(map);
    if (!entry || entry.count !== structures.length) {
        const list = map.landmarks.concat([map.player]);
        structures.forEach(item => {
            if (!item || !item.built) return;
            list.push({ transform: { x: item.x, y: item.y, height: item.h || 150 }, name: item.name, gameplay: { tags: ['friendly'] } });
        });
        entry = { list, count: structures.length };
        mapLandmarks.set(map, entry);
    }
    return entry.list;
}
// 同一位置的战役建筑：被摧毁后，原 Scene 地标不再重画，避免“已摧毁仍在原地”。
function structureAtPoint(world, t) {
    const list = world.structures || [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item && Math.abs(item.x - t.x) <= 1 && Math.abs(item.y - t.y) <= 1) return item;
    }
    return null;
}
function isLandmarkNode(node) {
    return Boolean(node && node.gameplay && (node.gameplay.tags || []).indexOf('landmark') !== -1);
}
export class DrillRenderer extends Canvas2dRendererAdapter {
    constructor(camera) {
        super((ctx,world,view)=>this.draw(ctx,world,view));
        this.camera=camera;this.firstFrame=false;this.lastMapSignature='';this.onFrame=null;
        // 地形纹理按需加载；未就绪时地形绘制自动退回纯色，不阻塞首帧。
        ensureTerrainArt();
        // 建筑与小兵的正式美术按需加载；未就绪时绘制自动退回程序化造型。
        ensureStructureArt();
        ensureUnitArt();
        ensureHeroArt();
        ensureCombatVfx();
        // 树石等环境物件正式图与兵种分件装配按需加载；未就绪时各自退回原画法。
        ensurePropArt();
        ensureUnitRigs();
        // 前景遮住英雄时临时压低的透明度系数，默认 1。
        this.heroFade = 1;
        // 战争迷雾过渡：lead 每帧按暂停设置写 fogTransitionEnabled / fogSpeed（默认开启、1.0×）；fogNow 可注入测试时钟。
        this.fogTransitionEnabled = true;
        this.fogSpeed = 1;
        this.fogNow = null;
        this.fogTransitions = new Map();
        this.fogStateSnapshot = null;
        this.fogRef = null;
        this.fogMapRef = null;
        this.fogGridKey = '';
        this.fogImageDirty = false;
        this.fogBlurDirty = true;
        this.fogImageWrites = 0;
        this.fogBlurRebuilds = 0;
    }
    resize(width,height,layout) {
        super.resize(width,height,layout);
        this.camera.resize(width,height);
    }
    drawNode(ctx,node,world,isPlayer=false) {
        if (!sceneNodeActive(node, world.mode === 'campaign' ? world.levelId : 0)) return;
        // 支线地标仍从Scene节点读取位置，不另建布局或碰撞；它只是目标提示，不是正式建筑美术。
        if (node.gameplay && (node.gameplay.tags || []).indexOf('chapter-objective') !== -1) {
            if (world.mode !== 'campaign' || !world.chapter) return;
            const t = node.transform, done = world.chapter.done;
            ctx.save(); ctx.translate(t.x, t.y);
            const color = done ? '#8bd2b1' : '#f2d28a';
            ctx.strokeStyle = color; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(0, 0, 35, 15, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -70); ctx.stroke();
            polygon(ctx, [[0,-70],[35,-60],[0,-45]], color, '#304d51');
            if (world.chapter.held > 0 && !done) this.drawBar(ctx, 0, 19, 58, world.chapter.held / 20, '#f2d28a');
            ctx.restore(); return;
        }
        // 场景区域由当前关卡的 terrain 统一绘制，不能把其它关卡的区域叠进来。
        if (node.gameplay && (node.gameplay.tags || []).indexOf('campaign-terrain') !== -1) return;
        const tree = node.editorPreview && node.editorPreview.presetId==='tree' ? (unitIndex(world).trees.get(String(node.id)) || null) : null;
        // 工人砍完（tree.chopped）立即换树桩/移除树冠；knownChopped 只用于失去视野后的最后已知外观。
        // 此前只认 knownChopped，而它只在“敌方情报可见”时刷新，导致已砍树仍显示完整树冠。
        const chopped = Boolean(tree && (tree.chopped || tree.knownChopped));
        if (chopped) {
            // 失去视野后只画最后已知树桩，隐蔽伐木不实时改变探索区剪影。
            this.placeProp(ctx, { x: tree.x, y: tree.y, width: node.transform.width, height: node.transform.height, anchorX: 0.5, anchorY: 1 });
            const stumpArt = propSprite('stump', node);
            if (stumpArt) {
                ctx.drawImage(stumpArt.image, -stumpArt.w / 2, stumpArt.ground - stumpArt.h, stumpArt.w, stumpArt.h);
                ctx.restore(); return;
            }
            ellipse(ctx, 0, -4, 13, 7, '#65543e');
            ellipse(ctx, 0, -7, 11, 5, '#b99b6d');
            const shownWood = tree.chopped ? Math.max(0, Number(tree.woodRemaining) || 0) : Math.max(0, Number(tree.knownWood) || 0);
            if (shownWood > 0) {
                ctx.fillStyle = '#927448'; ctx.fillRect(12, -8, 28, 8); ctx.fillRect(17, -15, 25, 7);
                ellipse(ctx, 39, -4, 4, 4, '#c5a675');
            }
            ctx.restore(); return;
        }
        // 仅已目击拆开的岩石消失；失去视野后保留最后所见剪影，不泄露隐藏拆路。
        const obstacle = unitIndex(world).rocks.get(String(node.id));
        if (obstacle && obstacle.destructible && obstacle.knownSeen && !obstacle.knownAlive) return;
        // 战役家矿由同一Scene位置派生的真实建筑绘制，避免静态矿外观盖住己方金矿；演练仍保留Scene节点。
        if (world.mode === 'campaign' && (node.id === 'home-mine' || (node.gameplay && node.gameplay.logicKey === 'home_mine')) && (world.structures || []).some(item => item.kind === 'homeMine')) return;
        // 已被摧毁的目标（前哨、主寨等）不再画原地标建筑，画面随真实状态一起消失。
        if (world.mode === 'campaign' && isLandmarkNode(node)) {
            const built = structureAtPoint(world, node.transform);
            if (built && !built.alive) return;
            // 已派生成真实建筑的节点统一由 drawStructure 绘制（贴图或程序化造型），原程序化地标不再叠一层。
            if (built) return;
        }
        const t=node.transform,p=node.editorPreview?node.editorPreview.params||{}:{};
        const point=neutralPointState(world,node),muted=Boolean(point&&!point.owned);
        const kind=node.editorPreview?node.editorPreview.presetId:'';
        const w=t.width,h=t.height;
        // 统一放置：归一到脚底中点局部系（原点脚底、x 居中、y=0 地面，向上为负）。
        this.placeProp(ctx, { x:isPlayer?world.hero.x:t.x, y:isPlayer?world.hero.y:t.y, width:w, height:h,
            anchorX:t.anchorX, anchorY:t.anchorY, rotation:t.rotation, flipX:node.appearance.flipX, flipY:node.appearance.flipY,
            alpha:(node.appearance.opacity===undefined?1:node.appearance.opacity)*this.heroFade });
        // 商路遗迹不在建筑列表里，用遗迹贴图替换原程序化地标；还没探索时用灰暗版。
        const ruinsArt=point&&point.kind==='ruins'?structureSprite({kind:'ruins',team:point.owned?'player':'neutral',w:t.width}):null;
        const image=world.map.images && world.map.images[node.resource.assetId];
        if(image) {
            ctx.drawImage(image,-w/2,-h,w,h);
        } else if(isPlayer) {
            ctx.translate(w/2,0);ctx.scale(w/50*HERO_ART_SCALE,h/66*HERO_ART_SCALE);
            const heroVisual=this.heroVisual||(this.heroVisual={});
            Object.assign(heroVisual,world.hero);heroVisual.x=0;heroVisual.y=0;
            // 外观归属带阵营：新族英雄 id 与人族重名时不会误用铁冠贴图/骨骼；缺图时用本族配色走程序化造型。
            heroVisual.factionId=(world.faction&&world.faction.id)||'';
            heroVisual.palette=(world.faction&&world.faction.config&&world.faction.config.palette)||null;
            drawCombatHero(ctx,heroVisual,world.elapsed);
        } else if(kind==='ground' || kind==='road') {
            const groundColor=p.color||world.map.background;
            if(kind==='road') {
                // 土路：泥土纹理加两侧渐隐与车辙，不再画硬边色带。
                paintRoad(ctx,w,h,groundColor,((t.x*0.013+t.y*0.017)%6.283));
            } else if(node.id==='terrain' || node.id==='random-ground' || (w>=world.map.width*0.98 && h>=world.map.height*0.98)) {
                // 全图底色已由 draw() 的草地纹理铺底（战役与随机战场同一处理），这里不再叠一块纯色矩形。
            } else if(/^region-/.test(node.id)) {
                // 冷/暖分区改用向地图中线渐隐的色温叠层，不再出现直角分界。
                paintRegionOverlay(ctx,world,node,w,h,groundColor);
            } else {
                ctx.fillStyle=groundColor;ctx.fillRect(0,0,w,h);
            }
        } else if(ruinsArt) {
            // 脚底局部系：贴图底部贴地面线（y=0），x 居中。
            ctx.drawImage(ruinsArt.image,-ruinsArt.w/2,ruinsArt.ground-ruinsArt.h,ruinsArt.w,ruinsArt.h);
        } else if(kind==='building') {
        const wall=tint(p.color,muted),roof=tint(p.accentColor||p.color,muted);
        ellipse(ctx,0,-4,w*.48,h*.08,'rgba(31,51,51,.25)');
        ctx.fillStyle=wall;ctx.fillRect(-w*.35,-h*.56,w*.7,h*.5);
        polygon(ctx,[[-w*.35,-h*.06],[-w*.35,-h*.56],[0,-h*.75],[w*.35,-h*.56],[w*.35,-h*.06]],wall,tint('#415c68',muted));
        polygon(ctx,[[-w*.42,-h*.55],[0,-h*.88],[w*.46,-h*.55]],roof,tint('#365261',muted));
        polygon(ctx,[[0,-h*.88],[w*.46,-h*.55],[w*0,-h*.55]],tint('#344e62',muted));
        ctx.fillStyle=tint('#334e55',muted);ctx.fillRect(-w*.1,-h*.35,w*.2,h*.29);
        ctx.strokeStyle=tint('#e2ca83',muted);ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(0,-h*.87);ctx.lineTo(0,-h*1);ctx.stroke();
        polygon(ctx,[[0,-1],[w*.24,-h*.95],[0,-h*.89]],roof,tint('#d4c58f',muted));
        ctx.fillStyle=tint('#d8cf9b',muted);ctx.fillRect(-w*.24,-h*.43,w*.08,h*.1);ctx.fillRect(w*.2,-h*.43,w*.08,h*.1);
        if(muted) {
            // 没人占的中立点位：沿建筑轮廓再压一层冷灰，明确它是暗着的。
            ctx.fillStyle='rgba(24,38,44,.2)';
            ctx.beginPath();ctx.moveTo(-w*.35,-h*.06);ctx.lineTo(-w*.35,-h*.56);ctx.lineTo(0,-h*.75);ctx.lineTo(w*.35,-h*.56);ctx.lineTo(w*.35,-h*.06);ctx.closePath();ctx.fill();
            ctx.beginPath();ctx.moveTo(-w*.42,-h*.55);ctx.lineTo(0,-h*.88);ctx.lineTo(w*.46,-h*.55);ctx.lineTo(0,-h*.55);ctx.closePath();ctx.fill();
        } else if(point) {
            // 被我方占下：脚下亮起暖光，屋顶插上己方小旗。
            ellipse(ctx,0,-4,w*.62,h*.12,'rgba(255,228,150,.24)');
            ctx.fillStyle='rgba(240,214,140,.92)';ctx.fillRect(-w*.08,-h*.98,Math.max(5,w*.045),h*.09);
        }
        } else if(kind==='tree') {
            // 正式杉树图按节点尺寸等比贴合；图片未就绪时退回原来的三角树冠。
            const treeArt = propSprite('tree', node);
            if (treeArt) {
                // 脚底局部系：影子贴脚底中点，贴图底部贴地面线、x 居中。
                this.drawGroundShadow(ctx, treeArt, { rx: treeArt.w * 0.36, ry: Math.max(4, treeArt.h * 0.05), alpha: 0.2 });
                ctx.drawImage(treeArt.image,-treeArt.w/2,treeArt.ground-treeArt.h,treeArt.w,treeArt.h);
            } else {
                ellipse(ctx,0,-4,w*0.45,h*0.06,'rgba(22,52,41,.2)');
                ctx.fillStyle='#76664d';ctx.fillRect(-w*.04,-h*.42,w*.08,h*.42);
                polygon(ctx,[[-w*.5,-h*.24],[-w*.32,-h*.65],[0,-1],[w*.33,-h*.68],[w*.5,-h*.24]],p.color,'#3d6154');
                polygon(ctx,[[-w*.5,-h*.24],[-w*.32,-h*.65],[0,-1],[w*.04,-h*.2]],p.accentColor);
            }
            if (tree && tree.breakHp < tree.maxBreakHp && campaignEnemyVisible(world, tree)) this.drawBar(ctx, 0, -22, 48, tree.breakHp / tree.maxBreakHp, '#d8b978');
        } else if(kind==='rock' || kind==='mine') {
            // 路障按能不能砸分图：落石堆用碎石堆，巨岩用巨石；采石岩石与矿点用岩石图。
            const rockArt = propSprite(kind === 'mine' ? 'rock' : (obstacle ? (obstacle.destructible ? 'rubble' : 'boulder') : 'rock'), node);
            if (rockArt) {
                this.drawGroundShadow(ctx, rockArt, { rx: rockArt.w * 0.46, ry: Math.max(5, rockArt.h * 0.08), alpha: 0.2 });
                ctx.drawImage(rockArt.image,-rockArt.w/2,rockArt.ground-rockArt.h,rockArt.w,rockArt.h);
            } else {
                ellipse(ctx,0,-4,w*0.47,h*0.08,'rgba(31,50,52,.22)');
                polygon(ctx,[[-w*.5,-h*.1],[w*.38,-h*.55],[w*.78,-h*.84],[w*0,-h*.7],[w*.5,-h*.15],[-w*.14,0]],tint(p.color,muted),tint('#5a6d70',muted));
                polygon(ctx,[[-w*.38,-h*.55],[w*.0,-h*.84],[w*.3,-h*.7],[w*.04,-h*.43]],tint(p.accentColor,muted));
                if(kind==='mine') {
                    polygon(ctx,[[-w*.22,-h*.06],[-w*.18,-h*.42],[w*.06,-h*.55],[w*.28,-h*.34],[w*.28,-h*.06]],tint('#354c52',muted));
                    ctx.strokeStyle=tint('#c5a16e',muted);ctx.lineWidth=w*.055;ctx.beginPath();ctx.moveTo(-w*.23,-h*.05);ctx.lineTo(-w*.2,-h*.47);ctx.lineTo(w*.27,-h*.47);ctx.lineTo(w*.31,-h*.05);ctx.stroke();
                }
            }
            if(point&&!muted) ellipse(ctx,0,-4,w*.56,h*.11,'rgba(255,228,150,.2)');
        }
        ctx.restore();
    }

    // 战役地形：区域仍只读 world.terrain；有机轮廓、纹理与动态水波由 terrainPaint 负责。
    drawTerrain(ctx, world, bounds) {
        if (!world.terrain) return;
        const inView = (zone, pad) => !bounds || (zone.x + zone.w / 2 + pad >= bounds.left && zone.x - zone.w / 2 - pad <= bounds.right && zone.y + zone.h / 2 + pad >= bounds.top && zone.y - zone.h / 2 - pad <= bounds.bottom);
        paintCampaignTerrain(ctx, world.terrain, inView, world.elapsed || 0);
    }
    // 掉在地上的装备：镜头内才画，带英雄或带队官走过去就捡得到。
    drawLoot(ctx, world, bounds) {
        const loot = world.loot || [];
        if (!loot.length) return;
        for (let i = 0; i < loot.length; i++) {
            const item = loot[i];
            if (bounds && (item.x < bounds.left - 40 || item.x > bounds.right + 40 || item.y < bounds.top - 40 || item.y > bounds.bottom + 40)) continue;
            const pulse = 0.5 + 0.5 * Math.sin((world.elapsed || 0) * 4 + i);
            ctx.save();
            ctx.translate(item.x, item.y);
            ellipse(ctx, 0, 2, 16, 6, 'rgba(20,36,40,.28)');
            ellipse(ctx, 0, -3, 13 + pulse * 3, 8 + pulse * 2, 'rgba(240,214,140,.22)');
            polygon(ctx, [[-9, -3], [-9, -17], [9, -17], [9, -3]], '#c9a45e', '#7d5f31');
            ctx.fillStyle = '#e8c87b';
            ctx.fillRect(-9, -12, 18, 3);
            ctx.restore();
        }
    }
    drawBar(ctx, x, y, width, ratio, color) {
        ctx.fillStyle = 'rgba(12,22,26,.78)';
        ctx.fillRect(x - width / 2, y, width, 6);
        ctx.fillStyle = color;
        ctx.fillRect(x - width / 2 + 1, y + 1, Math.max(0, width - 2) * Math.max(0, Math.min(1, ratio)), 4);
    }
    // 统一放置：所有静态物体（树/石/矿/遗迹/建筑/农田）都先把世界坐标归一到
    // 「脚底中点」局部系——原点在脚底、x=0 居中、y=0 是地面接触线，向上为负。
    // 调用方在这个局部系里画贴图、影子、程序化造型，不再各自维护锚点平移。
    // opts: { x,y, width,height, anchorX,anchorY, rotation, flipX,flipY, alpha }
    placeProp(ctx, opts) {
        const o = opts || {};
        const w = o.width || 0, h = o.height || 0;
        const ax = o.anchorX === undefined ? 0.5 : o.anchorX;
        const ay = o.anchorY === undefined ? 1 : o.anchorY;
        ctx.save();
        if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
        ctx.translate(o.x || 0, o.y || 0);
        if (o.rotation) ctx.rotate(o.rotation * Math.PI / 180);
        ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
        // 场景节点锚点把局部原点平移到包围盒角上；这里换算回脚底中点局部系：
        // 世界脚底 = 锚点世界坐标 + (anchorX-0.5)*宽, (anchorY-1)*高。
        ctx.translate((ax - 0.5) * w, (ay - 1) * h);
        return w;
    }
    // 落地投影：优先复用本体轮廓底片（sprite.shadow，与本体同像素同基准），
    // 在脚底中点局部系里沿顺时针方向斜压拉长；底片缺失时退回程序化扁椭圆。
    // 局部系：原点脚底、x 居中、y=0 地面，向上为负；影子向光源反方向（右下）铺开。
    drawGroundShadow(ctx, sprite, opts) {
    const o = opts || {};
    const dw = sprite.w, dh = sprite.h;
    const cx = o.cx === undefined ? 0 : o.cx;
    const cy = o.cy === undefined ? 0 : o.cy;
    const alpha = o.alpha === undefined ? 0.22 : o.alpha;
    // 地面投影：影子保持本体宽高比，只在竖直方向（纵深）拉长到 stretch 倍，
    // 再绕脚底顺时针旋向光源反方向（右下）；不做横向压扁，也不把宽度拉宽。
    const shadowAngle = o.angle === undefined ? 18 : o.angle;
    const shadowStretch = o.stretch === undefined ? 1.25 : o.stretch;
    ctx.save();
    if (sprite.shadow) {
        ctx.translate(cx, cy);
        ctx.rotate(shadowAngle * Math.PI / 180);
        ctx.globalAlpha = alpha;
        // 宽保持本体 dw，高 = dh*stretch（纵深拉长），底边对齐脚底地面线。
        const sw = dw, sh = dh * shadowStretch;
        ctx.drawImage(sprite.shadow, -sw / 2, -sh, sw, sh);
        ctx.restore();
        return;
    }
    const rx = o.rx === undefined ? dw * 0.42 : o.rx;
    const ry = o.ry === undefined ? Math.max(4, Math.min(12, dh * 0.06)) : o.ry;
    ctx.fillStyle = 'rgba(20,32,36,' + alpha + ')';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry * shadowStretch, shadowAngle * Math.PI / 180, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
drawStructure(ctx, structure, world) {
        if (!structure || (!structure.alive && !structure.rubble)) return;
        const w = structure.w || 200, h = structure.h || 200;
        const accent = structure.team === 'player' ? '#d9c98c' : structure.team === 'enemy' ? '#c98c86' : '#c9cfae';
        // 统一放置：建筑也是脚底中点局部系（原点脚底、x 居中、y=0 地面，向上为负）。
        this.placeProp(ctx, { x: structure.x, y: structure.y, width: w, height: h, anchorX: 0.5, anchorY: 1 });
        if (!structure.alive && structure.rubble) {
            // 被拆毁的聚落建筑留废墟标记：烧焦地基与断梁，等待玩家重修。
            ellipse(ctx, 0, 8, w * 0.44, h * 0.12, 'rgba(24,44,48,.24)');
            polygon(ctx, [[-w * 0.36, 0], [-w * 0.28, -h * 0.16], [w * 0.3, -h * 0.2], [w * 0.38, 0]], '#6f6a5e', '#3b3832');
            ctx.strokeStyle = '#4e4336';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(-w * 0.22, -h * 0.06); ctx.lineTo(w * 0.16, -h * 0.26); ctx.moveTo(w * 0.2, -h * 0.05); ctx.lineTo(-w * 0.12, -h * 0.28); ctx.stroke();
            ctx.fillStyle = 'rgba(220,170,110,.35)';
            ctx.beginPath(); ctx.arc(0, -h * 0.06, Math.max(6, w * 0.08), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            return;
        }
        // 恢复泉水的范围圈与脉动先画，贴图建筑也要保留可争夺地形提示。
        if (structure.kind === 'spring') {
            const aura = structure.auraRadius || 170;
            const pulse = 0.5 + 0.5 * Math.sin((world && world.elapsed ? world.elapsed : 0) * 2.2);
            ctx.save();
            ctx.strokeStyle = 'rgba(140,224,190,' + (0.35 + pulse * 0.35) + ')';
            ctx.fillStyle = 'rgba(120,210,180,.10)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(0, 0, aura, aura * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
            const springVfx = combatVfx('spring');
            if (springVfx) {
                const size = Math.max(120, w * 1.5);
                ctx.save();
                ctx.globalAlpha = 0.62 + pulse * 0.18;
                ctx.drawImage(springVfx, -size / 2, -size * 0.8, size, size);
                ctx.restore();
            }
        }
        // 落地投影：先归零到脚底基准，树/石/建筑同一坐标与形状；轮廓剪影留到下一步。
        const structureSpriteArt = structureSprite(structure, world && world.faction && world.faction.id);
        if (structureSpriteArt) {
            this.drawGroundShadow(ctx, structureSpriteArt, { rx: structureSpriteArt.w * 0.44, ry: Math.max(5, structureSpriteArt.h * 0.06), alpha: 0.22 });
            ctx.drawImage(structureSpriteArt.image, -structureSpriteArt.w / 2, structureSpriteArt.ground - structureSpriteArt.h, structureSpriteArt.w, structureSpriteArt.h);
            ctx.restore();
            return;
        }
        if (structure.kind === 'keep') {
            polygon(ctx, [[-w * 0.4, 0], [-w * 0.4, -h * 0.55], [w * 0.4, -h * 0.55], [w * 0.4, 0]], '#cfdad2', '#3f5b69');
            polygon(ctx, [[-w * 0.46, -h * 0.55], [0, -h * 0.86], [w * 0.46, -h * 0.55]], accent, '#3a5563');
            ctx.fillStyle = '#3c5560';
            ctx.fillRect(-w * 0.1, -h * 0.32, w * 0.2, h * 0.32);
            ctx.fillStyle = 'rgba(240,220,150,.9)';
            ctx.fillRect(-w * 0.32, -h * 0.42, w * 0.1, h * 0.1);
            ctx.fillRect(w * 0.22, -h * 0.42, w * 0.1, h * 0.1);
            ctx.strokeStyle = '#e8d091';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, -h * 0.86);
            ctx.lineTo(0, -h * 1.14);
            ctx.stroke();
            polygon(ctx, [[0, -h * 1.14], [w * 0.22, -h * 1.06], [0, -h * 0.98]], accent, '#d4c58f');
        } else if (structure.kind === 'nest') {
            polygon(ctx, [[-w * 0.44, 0], [-w * 0.36, -h * 0.62], [w * 0.36, -h * 0.62], [w * 0.44, 0]], '#4b4a52', '#2b2f36');
            polygon(ctx, [[-w * 0.5, -h * 0.62], [0, -h * 0.95], [w * 0.5, -h * 0.62]], '#6b4f57', '#33262b');
            ctx.fillStyle = '#2a2228';
            ctx.fillRect(-w * 0.1, -h * 0.34, w * 0.2, h * 0.34);
            ctx.fillStyle = accent;
            for (let i = -2; i <= 2; i++) ctx.fillRect(i * w * 0.14 - 3, -h * 0.7, 6, h * 0.12);
            ctx.strokeStyle = '#c98c86';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, -h * 0.95);
            ctx.lineTo(0, -h * 1.18);
            ctx.stroke();
        } else if (structure.kind === 'outpost') {
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.42, -h * 0.34], [0, -h * 0.7], [w * 0.42, -h * 0.34], [w * 0.42, 0]], '#8f7f74', '#453b36');
            ctx.fillStyle = '#3d332e';
            ctx.fillRect(-w * 0.1, -h * 0.28, w * 0.2, h * 0.26);
            ctx.strokeStyle = '#4a3c33';
            ctx.lineWidth = 4;
            for (let i = -3; i <= 3; i++) {
                ctx.beginPath();
                ctx.moveTo(i * w * 0.12, 4);
                ctx.lineTo(i * w * 0.12, -h * 0.2);
                ctx.stroke();
            }
            ctx.strokeStyle = accent;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, -h * 0.7);
            ctx.lineTo(0, -h * 0.92);
            ctx.stroke();
        } else if (structure.kind === 'mine' || structure.kind === 'homeMine') {
            // 中立矿点没人占时整座山压成灰暗色；被我方拿下后亮起本色，还长出金矿亮点。
            const lit = structure.kind === 'homeMine' || structure.team === 'player';
            ellipse(ctx, 0, -h * 0.1, w * 0.42, h * 0.34, tint('#7d878a', !lit));
            polygon(ctx, [[-w * 0.3, -h * 0.02], [-w * 0.18, -h * 0.42], [w * 0.16, -h * 0.34], [w * 0.32, h * 0.02]], tint('#8a969c', !lit), tint('#3f4c50', !lit));
            if (lit) {
                polygon(ctx, [[-w * 0.34, -h * 0.1], [-w * 0.27, -h * 0.3], [-w * 0.17, -h * 0.14]], '#edc45f', '#8b6c35');
                polygon(ctx, [[w * 0.18, -h * 0.13], [w * 0.27, -h * 0.27], [w * 0.35, -h * 0.07]], '#edc45f', '#8b6c35');
            }
            ctx.fillStyle = tint('#3a4a4e', !lit);
            ctx.fillRect(-w * 0.12, -h * 0.3, w * 0.24, h * 0.3);
            ctx.strokeStyle = tint('#caa36d', !lit);
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(-w * 0.16, -h * 0.28);
            ctx.lineTo(-w * 0.16, -h * 0.56);
            ctx.lineTo(w * 0.16, -h * 0.56);
            ctx.lineTo(w * 0.16, -h * 0.28);
            ctx.stroke();
            if (lit) {
                ellipse(ctx, 0, 2, w * 0.5, h * 0.1, 'rgba(255,228,150,.2)');
                ctx.fillStyle = 'rgba(120,200,220,.85)';
                ctx.beginPath();
                ctx.arc(0, -h * 0.66, 7, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (structure.kind === 'tower') {
            polygon(ctx, [[-w * 0.34, 0], [-w * 0.22, -h * 0.72], [w * 0.22, -h * 0.72], [w * 0.34, 0]], '#cfdad2', '#3f5b69');
            polygon(ctx, [[-w * 0.3, -h * 0.72], [0, -h * 0.95], [w * 0.3, -h * 0.72]], accent, '#3a5563');
            ctx.fillStyle = '#2f4750';
            ctx.fillRect(-w * 0.08, -h * 0.3, w * 0.16, h * 0.3);
        } else if (structure.kind === 'house') {
            // 民居：城内新建筑只做可辨识的工程标记，不当作正式美术。
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.42, -h * 0.42], [w * 0.42, -h * 0.42], [w * 0.42, 0]], '#d8c9a8', '#5b4b3a');
            polygon(ctx, [[-w * 0.5, -h * 0.42], [0, -h * 0.78], [w * 0.5, -h * 0.42]], '#a4634f', '#5b3a30');
            ctx.fillStyle = '#5b4b3a';
            ctx.fillRect(-w * 0.08, -h * 0.3, w * 0.16, h * 0.3);
        } else if (structure.kind === 'dock') {
            // 船坞：解锁涉水佣兵的标记，木栈桥加撑杆，只做可辨识的工程标记，不当作正式美术。
            polygon(ctx, [[-w * 0.5, 0], [-w * 0.5, -h * 0.18], [w * 0.5, -h * 0.18], [w * 0.5, 0]], '#b08a5a', '#5c4630');
            ctx.strokeStyle = '#6d5236';
            ctx.lineWidth = 3;
            for (let i = -2; i <= 2; i++) {
                ctx.beginPath();
                ctx.moveTo(i * w * 0.22, -h * 0.18);
                ctx.lineTo(i * w * 0.22, -h * 0.62);
                ctx.stroke();
            }
            polygon(ctx, [[-w * 0.34, -h * 0.62], [w * 0.34, -h * 0.62], [w * 0.26, -h * 0.86], [-w * 0.26, -h * 0.86]], '#c9a273', '#5c4630');
        } else if (structure.kind === 'barracks') {
            polygon(ctx, [[-w * 0.46, 0], [-w * 0.46, -h * 0.4], [w * 0.46, -h * 0.4], [w * 0.46, 0]], '#b9c2a4', '#4a5540');
            polygon(ctx, [[-w * 0.52, -h * 0.4], [0, -h * 0.72], [w * 0.52, -h * 0.4]], accent, '#3a5563');
            ctx.fillStyle = '#3c4a3a';
            ctx.fillRect(-w * 0.1, -h * 0.28, w * 0.2, h * 0.28);
        } else if (structure.kind === 'farm') {
            // 麦田：王城旁的口粮来源，只做可辨识的田垄标记，不当作正式美术。
            polygon(ctx, [[-w * 0.46, 0], [-w * 0.46, -h * 0.3], [w * 0.46, -h * 0.3], [w * 0.46, 0]], '#c9b96a', '#6b6234');
            ctx.strokeStyle = '#8f8b45';
            ctx.lineWidth = 2;
            for (let i = -2; i <= 2; i++) {
                ctx.beginPath();
                ctx.moveTo(i * w * 0.18, 0);
                ctx.lineTo(i * w * 0.18, -h * 0.3);
                ctx.stroke();
            }
        } else if (structure.kind === 'pointTower') {
            // R5-3 分点箭塔：比王城箭塔小一号的守望塔，只做可辨识的工程标记，不当作正式美术。
            polygon(ctx, [[-w * 0.3, 0], [-w * 0.2, -h * 0.66], [w * 0.2, -h * 0.66], [w * 0.3, 0]], '#cfdad2', '#3f5b69');
            polygon(ctx, [[-w * 0.28, -h * 0.66], [0, -h * 0.9], [w * 0.28, -h * 0.66]], accent, '#3a5563');
            ctx.fillStyle = '#2f4750';
            ctx.fillRect(-w * 0.07, -h * 0.28, w * 0.14, h * 0.28);
            ctx.strokeStyle = '#e8d091';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -h * 0.9);
            ctx.lineTo(0, -h * 1.06);
            ctx.stroke();
        } else if (structure.kind === 'pointBarracks') {
            // R5-3 分点兵营：营帐标记，对应守备上限 +2 与本地招兵同价。
            polygon(ctx, [[-w * 0.46, 0], [-w * 0.46, -h * 0.34], [0, -h * 0.72], [w * 0.46, -h * 0.34], [w * 0.46, 0]], '#b9c2a4', '#4a5540');
            ctx.fillStyle = '#3c4a3a';
            ctx.fillRect(-w * 0.1, -h * 0.26, w * 0.2, h * 0.26);
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -h * 0.72);
            ctx.lineTo(0, -h * 0.94);
            ctx.stroke();
        } else if (structure.kind === 'pointBarricade') {
            // R5-3 分点拒马：交叉木桩，圈内敌军行军变慢。
            ctx.strokeStyle = '#8a6a44';
            ctx.lineWidth = 4;
            for (let i = -2; i <= 2; i++) {
                const bx = i * w * 0.18;
                ctx.beginPath();
                ctx.moveTo(bx - w * 0.11, 0);
                ctx.lineTo(bx + w * 0.11, -h * 0.5);
                ctx.moveTo(bx + w * 0.11, 0);
                ctx.lineTo(bx - w * 0.11, -h * 0.5);
                ctx.stroke();
            }
            ctx.fillStyle = '#6d5236';
            ctx.fillRect(-w * 0.48, -h * 0.24, w * 0.96, 5);
        } else if (structure.kind === 'stable') {
            // 马廐：长条木棚、双坡屋顶与围栏。
            polygon(ctx, [[-w * 0.44, 0], [-w * 0.44, -h * 0.36], [w * 0.44, -h * 0.36], [w * 0.44, 0]], '#b59a76', '#5b4630');
            polygon(ctx, [[-w * 0.5, -h * 0.36], [0, -h * 0.68], [w * 0.5, -h * 0.36]], '#9a7449', '#4f3924');
            ctx.fillStyle = '#4e3b27';
            ctx.fillRect(-w * 0.12, -h * 0.26, w * 0.24, h * 0.26);
            ctx.strokeStyle = '#7b603f';
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(w * 0.3, 0); ctx.lineTo(w * 0.46, -h * 0.12); ctx.stroke();
        } else if (structure.kind === 'forge') {
            // 锻造铺：石砌铺面、烟囱与炉火。
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.42, -h * 0.4], [w * 0.42, -h * 0.4], [w * 0.42, 0]], '#9aa0a0', '#484f52');
            polygon(ctx, [[-w * 0.48, -h * 0.4], [0, -h * 0.66], [w * 0.48, -h * 0.4]], '#6c7173', '#3b4042');
            ctx.fillStyle = '#555b5c';
            ctx.fillRect(w * 0.18, -h * 0.86, w * 0.14, h * 0.34);
            ctx.fillStyle = '#e58a3a';
            ctx.beginPath(); ctx.arc(-w * 0.12, -h * 0.18, Math.max(5, w * 0.08), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#2f3435';
            ctx.fillRect(-w * 0.06, -h * 0.26, w * 0.14, h * 0.26);
        } else if (structure.kind === 'banner') {
            // 军旗台：石座与高挑战旗。
            polygon(ctx, [[-w * 0.4, 0], [-w * 0.3, -h * 0.16], [w * 0.3, -h * 0.16], [w * 0.4, 0]], '#8e9592', '#404848');
            ctx.strokeStyle = '#d8c48e';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(0, -h * 0.14); ctx.lineTo(0, -h * 0.96); ctx.stroke();
            polygon(ctx, [[0, -h * 0.92], [w * 0.42, -h * 0.79], [0, -h * 0.64]], accent, '#6b5a34');
        } else if (structure.kind === 'wall') {
            // 寨墙段：石砌矮墙与垛口。
            polygon(ctx, [[-w * 0.48, 0], [-w * 0.48, -h * 0.6], [w * 0.48, -h * 0.6], [w * 0.48, 0]], '#b9bcb2', '#4c514d');
            ctx.fillStyle = '#8f9389';
            for (let i = -2; i <= 2; i++) ctx.fillRect(i * w * 0.19 - w * 0.07, -h * 0.78, w * 0.14, h * 0.18);
            ctx.fillStyle = 'rgba(60,70,66,.4)';
            for (let i = -1; i <= 1; i++) ctx.fillRect(i * w * 0.3 - 1, -h * 0.5, 2, h * 0.44);
        } else if (structure.kind === 'repairShop') {
            // 维修棚：敞棚、工作台与木料。
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.36, -h * 0.34], [w * 0.36, -h * 0.34], [w * 0.42, 0]], '#b09a74', '#57472f');
            polygon(ctx, [[-w * 0.5, -h * 0.34], [0, -h * 0.64], [w * 0.5, -h * 0.34]], '#8d7550', '#4c3a24');
            ctx.strokeStyle = '#5c472d'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-w * 0.12, -h * 0.2); ctx.lineTo(w * 0.12, -h * 0.2); ctx.moveTo(0, -h * 0.26); ctx.lineTo(0, -h * 0.08); ctx.stroke();
        } else if (structure.kind === 'taxOffice') {
            // 税所：账房小屋、匾额与钱箱标记。
            polygon(ctx, [[-w * 0.4, 0], [-w * 0.4, -h * 0.42], [w * 0.4, -h * 0.42], [w * 0.4, 0]], '#d7c9a6', '#5a4b38');
            polygon(ctx, [[-w * 0.46, -h * 0.42], [0, -h * 0.74], [w * 0.46, -h * 0.42]], '#8e5a44', '#54352a');
            ctx.fillStyle = '#3f3b30';
            ctx.fillRect(-w * 0.08, -h * 0.3, w * 0.16, h * 0.3);
            ctx.fillStyle = '#e2c376';
            ctx.beginPath(); ctx.arc(w * 0.24, -h * 0.24, Math.max(4, w * 0.06), 0, Math.PI * 2); ctx.fill();
        } else if (structure.kind === 'granary') {
            // 粮仓：圆形谷仓与草顶。
            ellipse(ctx, 0, -h * 0.28, w * 0.4, h * 0.32, '#c9ab6f');
            polygon(ctx, [[-w * 0.44, -h * 0.3], [0, -h * 0.72], [w * 0.44, -h * 0.3]], '#b68f4d', '#6b5330');
            ctx.fillStyle = '#5c472a';
            ctx.fillRect(-w * 0.08, -h * 0.26, w * 0.16, h * 0.26);
            ctx.strokeStyle = '#8a6c3e'; ctx.lineWidth = 2;
            for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * w * 0.2, -h * 0.52); ctx.lineTo(i * w * 0.2, -h * 0.08); ctx.stroke(); }
        } else if (structure.kind === 'spearRack') {
            // V1.1 长枪架：木架插满长枪与盾。
            polygon(ctx, [[-w * 0.4, 0], [-w * 0.34, -h * 0.24], [w * 0.34, -h * 0.24], [w * 0.4, 0]], '#9b7c52', '#4c3a23');
            ctx.strokeStyle = '#d8c69c'; ctx.lineWidth = 2;
            for (let i = -2; i <= 2; i++) {
                ctx.beginPath(); ctx.moveTo(i * w * 0.14, -h * 0.18); ctx.lineTo(i * w * 0.14 + 2, -h * 0.78); ctx.stroke();
            }
            ctx.fillStyle = '#c9d6e8';
            ctx.beginPath(); ctx.arc(w * 0.34, -h * 0.32, Math.max(4, w * 0.09), 0, Math.PI * 2); ctx.fill();
        } else if (structure.kind === 'abbey') {
            // V1.1 修道院：白墙尖顶与钟楼。
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.42, -h * 0.46], [w * 0.42, -h * 0.46], [w * 0.42, 0]], '#e4e2d4', '#6c6a5c');
            polygon(ctx, [[-w * 0.48, -h * 0.46], [0, -h * 0.84], [w * 0.48, -h * 0.46]], '#6f88a8', '#3a4d67');
            ctx.fillStyle = '#e2c376';
            ctx.fillRect(-w * 0.06, -h * 0.76, w * 0.12, h * 0.12);
            ctx.fillStyle = '#4c5b6e';
            ctx.beginPath(); ctx.arc(0, -h * 0.24, Math.max(4, w * 0.07), 0, Math.PI * 2); ctx.fill();
        } else if (structure.kind === 'siegeWorkshop') {
            // V1.1 攻城坊：木棚、石堆与待装的投石臂。
            polygon(ctx, [[-w * 0.45, 0], [-w * 0.4, -h * 0.38], [w * 0.4, -h * 0.38], [w * 0.45, 0]], '#a8875a', '#523f29');
            polygon(ctx, [[-w * 0.5, -h * 0.38], [0, -h * 0.66], [w * 0.5, -h * 0.38]], '#7b6544', '#40331f');
            ctx.strokeStyle = '#d8c69c'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-w * 0.14, -h * 0.24); ctx.lineTo(w * 0.16, -h * 0.72); ctx.stroke();
            ctx.fillStyle = '#8b908c';
            ctx.beginPath(); ctx.arc(w * 0.18, -h * 0.72, Math.max(4, w * 0.08), 0, Math.PI * 2); ctx.fill();
        } else if (structure.kind === 'knightHall') {
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.38, -h * 0.42], [w * 0.38, -h * 0.42], [w * 0.42, 0]], '#6a7a94', '#2e3a4c');
            polygon(ctx, [[-w * 0.48, -h * 0.42], [0, -h * 0.68], [w * 0.48, -h * 0.42]], '#4a5a70', '#1e2834');
            ctx.fillStyle = '#c4a060';
            ctx.fillRect(-w * 0.06, -h * 0.56, w * 0.12, h * 0.16);
        } else if (structure.kind === 'scoutPost') {
            polygon(ctx, [[-w * 0.22, 0], [-w * 0.18, -h * 0.72], [w * 0.18, -h * 0.72], [w * 0.22, 0]], '#6a8a72', '#304838');
            ctx.strokeStyle = '#a8d0b0'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(0, -h * 0.72); ctx.lineTo(0, -h * 0.96); ctx.stroke();
            ctx.fillStyle = '#d8f0dc';
            ctx.beginPath(); ctx.moveTo(0, -h * 0.96); ctx.lineTo(w * 0.22, -h * 0.78); ctx.lineTo(-w * 0.22, -h * 0.78); ctx.closePath(); ctx.fill();
        } else if (structure.kind === 'pyromancerAcademy') {
            polygon(ctx, [[-w * 0.4, 0], [-w * 0.38, -h * 0.44], [w * 0.38, -h * 0.44], [w * 0.4, 0]], '#4a3030', '#241818');
            polygon(ctx, [[-w * 0.44, -h * 0.44], [0, -h * 0.78], [w * 0.44, -h * 0.44]], '#c85a32', '#6a2e18');
            ctx.fillStyle = '#ffd080';
            ctx.beginPath(); ctx.arc(0, -h * 0.52, Math.max(5, w * 0.1), 0, Math.PI * 2); ctx.fill();
        } else if (structure.kind === 'warlockSpire') {
            polygon(ctx, [[-w * 0.18, 0], [-w * 0.14, -h * 0.82], [w * 0.14, -h * 0.82], [w * 0.18, 0]], '#3a3450', '#1a1428');
            polygon(ctx, [[-w * 0.22, -h * 0.82], [0, -h * 0.98], [w * 0.22, -h * 0.82]], '#7a5cb0', '#3d2858');
            ctx.strokeStyle = '#b898e8'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(0, -h * 0.35); ctx.lineTo(0, -h * 0.68); ctx.stroke();
        } else if (structure.kind === 'ramYard') {
            polygon(ctx, [[-w * 0.45, 0], [-w * 0.4, -h * 0.36], [w * 0.4, -h * 0.36], [w * 0.45, 0]], '#8a6848', '#463220');
            ctx.fillStyle = '#5a4030';
            ctx.fillRect(-w * 0.32, -h * 0.12, w * 0.64, h * 0.1);
            ctx.fillStyle = '#6a6a6a';
            ctx.beginPath(); ctx.arc(w * 0.2, -h * 0.22, Math.max(5, w * 0.09), 0, Math.PI * 2); ctx.fill();
        } else if (structure.kind === 'militiaHall') {
            polygon(ctx, [[-w * 0.4, 0], [-w * 0.36, -h * 0.4], [w * 0.36, -h * 0.4], [w * 0.4, 0]], '#a08058', '#544030');
            ctx.strokeStyle = '#c8a878'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-w * 0.12, -h * 0.08); ctx.lineTo(w * 0.12, -h * 0.28); ctx.stroke();
        } else if (structure.kind === 'engineerYard') {
            polygon(ctx, [[-w * 0.38, 0], [-w * 0.34, -h * 0.38], [w * 0.34, -h * 0.38], [w * 0.38, 0]], '#b89868', '#5a4828');
            ctx.fillStyle = '#8a7058';
            ctx.fillRect(-w * 0.2, -h * 0.22, w * 0.12, h * 0.12); ctx.fillRect(w * 0.06, -h * 0.18, w * 0.1, h * 0.08);
        } else if (structure.kind === 'market') {
            // 中立商店：摊位帐篷；未占领时压暗。
            const lit = structure.team === 'player';
            polygon(ctx, [[-w * 0.42, 0], [-w * 0.42, -h * 0.38], [w * 0.42, -h * 0.38], [w * 0.42, 0]], tint('#cfb489', !lit), tint('#5a4630', !lit));
            polygon(ctx, [[-w * 0.5, -h * 0.38], [0, -h * 0.72], [w * 0.5, -h * 0.38]], tint('#b8664f', !lit), tint('#5b3328', !lit));
            ctx.fillStyle = tint('#7a5a3a', !lit);
            ctx.fillRect(-w * 0.08, -h * 0.26, w * 0.16, h * 0.26);
            if (lit) {
                ctx.fillStyle = '#f0d27c';
                ctx.beginPath(); ctx.arc(0, -h * 0.8, 5, 0, Math.PI * 2); ctx.fill();
            }
        } else if (structure.kind === 'mercenaryCamp') {
            // 雇佣兵营地：两顶营帐与篝火；未占领时压暗。
            const lit = structure.team === 'player';
            polygon(ctx, [[-w * 0.46, 0], [-w * 0.22, -h * 0.58], [w * 0.02, 0]], tint('#9f977f', !lit), tint('#444033', !lit));
            polygon(ctx, [[-w * 0.02, 0], [w * 0.2, -h * 0.5], [w * 0.46, 0]], tint('#8b8571', !lit), tint('#403c31', !lit));
            ctx.fillStyle = lit ? '#eb9a45' : tint('#8a8473', true);
            ctx.beginPath(); ctx.arc(0, -h * 0.12, Math.max(5, w * 0.07), 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = tint('#c8b27a', !lit); ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-w * 0.22, -h * 0.58); ctx.lineTo(-w * 0.22, -h * 0.72); ctx.lineTo(0, -h * 0.68); ctx.stroke();
        } else if (structure.kind === 'spring') {
            // 恢复泉水：无贴图时回落石砌泉池。
            ellipse(ctx, 0, 2, w * 0.42, h * 0.24, '#8e9c92');
            ellipse(ctx, 0, 0, w * 0.34, h * 0.18, '#4fa8b8');
            ellipse(ctx, 0, -2, w * 0.2, h * 0.1, '#8fe3e8');
            ctx.strokeStyle = '#b9c7bd'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(0, 0, w * 0.42, h * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
        // 血条不在这里画：统一交给迷雾之后的 drawWorldBars，贴在建筑底部且不会被迷雾压暗。
    }
    drawDropOff(ctx, world) {
        const dropOff = world.economy && world.economy.dropOff;
        if (!dropOff || !Number.isFinite(dropOff.x) || !Number.isFinite(dropOff.y)) return;
        ctx.save();
        ctx.translate(dropOff.x, dropOff.y);
        ellipse(ctx, 0, 0, 28, 11, 'rgba(226,202,131,.1)');
        ctx.strokeStyle = 'rgba(226,202,131,.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.ellipse(0, 0, 28, 11, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#f3e7c8'; ctx.fillText('卸货点', 0, 25);
        ctx.restore();
    }
    drawDeliveries(ctx, world) {
        const deliveries = world.economy && world.economy.deliveries;
        if (!deliveries) return;
        ctx.save();
        ctx.font = '600 13px sans-serif'; ctx.textAlign = 'center';
        deliveries.forEach(delivery => {
            if (!(delivery.life > 0) || !(delivery.amount > 0) || !Number.isFinite(delivery.x) || !Number.isFinite(delivery.y)) return;
            const unitText = { gold: '金', wood: '木', stone: '石', food: '粮' }[delivery.kind];
            if (!unitText) return;
            const remaining = Math.max(0, Math.min(1, delivery.life / (delivery.duration || 1)));
            const text = '+' + delivery.amount + unitText;
            const y = delivery.y - 34 - (1 - remaining) * 28;
            const width = ctx.measureText(text).width;
            ctx.globalAlpha = Math.min(1, remaining * 4);
            ctx.fillStyle = 'rgba(18,35,42,.9)';
            ctx.fillRect(delivery.x - width / 2 - 5, y - 13, width + 10, 19);
            ctx.fillStyle = '#f3e7c8'; ctx.fillText(text, delivery.x, y + 1);
        });
        ctx.restore();
    }
    drawWorkerCargo(ctx, unit, elapsed) {
        if (!(unit.carry > 0) || !{ gold: 1, wood: 1, stone: 1, food: 1 }[unit.carryKind]) return;
        // 始终挂在工人背/肩上；卸货时才略微下放，不创建独立货物或收入。
        const lower = unit.state === 'unload' ? Math.max(0, Math.min(1, unit.workProgress || 0)) * 14 : 0;
        ctx.save(); ctx.translate(-8, -12 + lower);
        if (unit.carryKind === 'gold') {
            ellipse(ctx, 0, 1, 7, 8, '#b5944f');
            polygon(ctx, [[-4,-5],[-5,-10],[3,-10],[4,-5]], '#d4b465', '#6e5635');
            ctx.strokeStyle = '#645136'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(-4,-5); ctx.lineTo(4,-5); ctx.stroke();
            ellipse(ctx, -1, 1, 2.5, 3, '#edcf78');
        } else if (unit.carryKind === 'stone') {
            // 石料：灰石块；口粮：黄麻袋。
            ellipse(ctx, 0, 3, 8, 7, '#9aa4a6');
            polygon(ctx, [[-6, -3], [4, -6], [7, 2], [-4, 4]], '#c1cbcd', '#57666a');
            ellipse(ctx, 1, 0, 2, 2, '#8b9597');
        } else if (unit.carryKind === 'food') {
            ellipse(ctx, 0, 3, 7, 7, '#c9b76a');
            polygon(ctx, [[-5, -4], [5, -4], [3, -11], [-3, -11]], '#8fae5a', '#5b6b34');
            ctx.strokeStyle = '#6b6234'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(4, -4); ctx.stroke();
        } else {
            ctx.rotate(-0.35);
            [-4, 0, 4].forEach(y => {
                ctx.fillStyle = '#957047'; ctx.fillRect(-9, y - 2, 17, 4);
                ellipse(ctx, 8, y, 2, 2, '#d4b685');
            });
            ctx.strokeStyle = '#e3d3a9'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(-3,-6); ctx.lineTo(-3,6); ctx.moveTo(2,-6); ctx.lineTo(2,6); ctx.stroke();
        }
        ctx.restore();
    }
    workerGatherInfo(unit) {
        if (!unit || unit.kind !== 'worker') return null;
        let period, strength;
        if (unit.state === 'chop') { period = 0.54; strength = 1.05; }
        else if (unit.state === 'gatherGold') { period = 0.58; strength = 1; }
        else if (unit.state === 'quarry') { period = 0.64; strength = 1.1; }
        else if (unit.state === 'harvest') { period = 0.72; strength = 0.72; }
        else return null;
        let hash = 0;
        const key = String(unit.id || unit.kind || 'worker');
        for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) % 997;
        return { period, strength, offset: (hash / 997) * period };
    }
    drawWorkerTool(ctx, unit, elapsed) {
        const mining = unit.state === 'gatherGold' || unit.state === 'quarry';
        const chopping = unit.state === 'chop' || unit.state === 'harvest';
        const wood = chopping || (!mining && unit.workKind === 'wood');
        const gather = this.workerGatherInfo(unit);
        const pose = gather ? workerGatherPose(elapsed + gather.offset, gather.period, gather.strength) : null;
        const swing = pose ? pose.swing * 0.9 : 0;
        ctx.save(); ctx.translate(7, -8); ctx.rotate(swing);
        ctx.strokeStyle = '#7a5b34'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(6,-12); ctx.stroke();
        if (wood) {
            polygon(ctx, [[4,-12],[10,-15],[12,-10],[6,-8]], '#aebfc1', '#4d6267');
        } else {
            ctx.strokeStyle = '#aebfc1'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(1,-11); ctx.lineTo(6,-14); ctx.lineTo(12,-12); ctx.stroke();
        }
        ctx.restore();
    }
    // 只读位置差判断单位是否在走：只驱动动画相位，不改世界坐标、碰撞或速度。
    unitMoving(key, unit, elapsed) {
        const table = this.unitMotion || (this.unitMotion = new Map());
        const last = table.get(key);
        const record = last || { x: unit.x, y: unit.y, t: elapsed, until: -1 };
        if (last) {
            const dt = elapsed - last.t;
            if (dt > 0.0005) {
                const speed = Math.sqrt((unit.x - last.x) * (unit.x - last.x) + (unit.y - last.y) * (unit.y - last.y)) / dt;
                if (speed > 6) record.until = elapsed + 0.12;
            }
            record.x = unit.x; record.y = unit.y; record.t = elapsed;
        }
        table.set(key, record);
        return elapsed < record.until;
    }
    // 出手那一下冷却刚被重置，按同一冷却倒数推算攻击动画进度（0—1），不新增玩法字段。
    attackProgress(remaining, interval) {
        const since = interval - remaining;
        if (!(since >= 0) || since > ATTACK_ANIM) return -1;
        return since / ATTACK_ANIM;
    }
    // 己方小兵的分件动作状态：攻击优先，其次按真实位移选行走，否则待机。
    allyRigState(unit, world, gatherInfo) {
        const key = allyArtKey(unit, world && world.faction && world.faction.id);
        if (!unitRigReady(key)) return null;
        const elapsed = world ? world.elapsed || 0 : 0;
        const interval = Math.max(0.2, (Number(unit.interval) || 1) * (Number(unit.auraInterval) || 1));
        const remaining = Number(unit.cooldown);
        const progress = unit.state === 'attack' && Number.isFinite(remaining) ? this.attackProgress(remaining, interval) : -1;
        const moving = this.unitMoving('ally:' + (unit.id || unit.kind), unit, elapsed);
        const facing = unit.facing || {};
        const gather = gatherInfo === undefined ? this.workerGatherInfo(unit) : gatherInfo;
        return {
            elapsed: elapsed,
            foot: 3,
            hurt: unit.hurtTime > 0,
            action: progress >= 0 ? 'attack' : (gather ? 'gather' : (moving ? 'walk' : 'idle')),
            progress: progress >= 0 ? progress : 0,
            dir: facing.x < 0 ? -1 : 1,
            phase: gather ? gather.offset : 0,
            period: gather ? gather.period : 0.56,
            strength: gather ? gather.strength : 1,
        };
    }
    drawEscort(ctx, wagon, world) {
        if (!wagon || !wagon.alive || wagon.hp <= 0) return;
        const hurt = (wagon.hurtTime || 0) > 0;
        ctx.save();
        ctx.translate(wagon.x, wagon.y);
        ctx.fillStyle = hurt ? 'rgba(240,160,120,.35)' : 'rgba(20,38,44,.25)';
        ctx.beginPath();
        ctx.ellipse(0, 8, 38, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6b4b2a';
        ctx.fillRect(-34, -18, 68, 26);
        ctx.fillStyle = '#8a6236';
        ctx.fillRect(-28, -14, 56, 18);
        ctx.fillStyle = '#3a2a18';
        ctx.beginPath();
        ctx.arc(-22, 12, 7, 0, Math.PI * 2);
        ctx.arc(22, 12, 7, 0, Math.PI * 2);
        ctx.fill();
        const ratio = wagon.maxHp > 0 ? Math.max(0, wagon.hp / wagon.maxHp) : 0;
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(-30, -32, 60, 6);
        ctx.fillStyle = ratio > 0.35 ? '#8fd9a4' : '#e38a7a';
        ctx.fillRect(-30, -32, 60 * ratio, 6);
        ctx.fillStyle = '#f0e2bc';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('辎重', 0, -38);
        ctx.restore();
    }
    drawAlly(ctx, unit, world) {
        if (!unit || !unit.alive) return;
        const hurt = unit.hurtTime > 0;
        ctx.save();
        ctx.translate(unit.x, unit.y);
        if (unit.stealthActive && !unit.stealthRevealed) ctx.globalAlpha = 0.42;
        ctx.scale(ALLY_ART_SCALE, ALLY_ART_SCALE);
        ellipse(ctx, 0, 3, 11, 4, 'rgba(20,38,44,.28)');
        // 美术键带当前阵营：新族兵种即使与人族重名，也不会误用铁冠贴图/骨骼。
        const artKey = allyArtKey(unit, world && world.faction && world.faction.id);
        const allySprite = unitSprite(artKey);
        const elapsed = world ? world.elapsed || 0 : 0;
        const gather = this.workerGatherInfo(unit);
        // 分件骨骼优先：装配清单与图集都到位时按真实动作画各部件，否则继续贴单张静态图。
        const rigState = this.allyRigState(unit, world, gather);
        const drewRig = Boolean(rigState) && drawUnitRig(ctx, artKey, rigState);
        if (drewRig || allySprite) {
            // 正式美术：工人背上的货与数字牌照旧叠在图上；涉水兵的水纹、医疗兵的治疗圈也照旧补画。
            if (unit.kind === 'worker') this.drawWorkerCargo(ctx, unit, elapsed);
            if (!drewRig) {
                ctx.save();
                if (gather) {
                    const pose = workerGatherPose(elapsed + gather.offset, gather.period, gather.strength);
                    ctx.rotate(pose.lean * 0.55);
                    ctx.translate(pose.swing * 1.4, pose.hit * 1.6);
                }
                ctx.drawImage(allySprite.image, -allySprite.w / 2, allySprite.foot - allySprite.h, allySprite.w, allySprite.h);
                ctx.restore();
            }
            if (unit.kind === 'worker' && unit.carry > 0 && { gold: 1, wood: 1, stone: 1, food: 1 }[unit.carryKind]) {
                const text = ({ gold: '金', wood: '木', stone: '石', food: '粮' }[unit.carryKind] || '') + unit.carry;
                ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center';
                const width = ctx.measureText(text).width;
                ctx.fillStyle = 'rgba(18,35,42,.9)'; ctx.fillRect(-width / 2 - 4, -42, width + 8, 16);
                ctx.fillStyle = '#f3e7c8'; ctx.fillText(text, 0, -30);
            }
            if (unit.kind === 'wader' && unit.swimming) {
                ctx.strokeStyle = 'rgba(178,226,236,.85)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.ellipse(0, 3, 13, 5, 0, 0, Math.PI * 2); ctx.stroke();
            }
            if (unit.kind === 'medic' && unit.healTimer > 0 && unit.healTimer > (unit.heal ? unit.heal.interval - 0.5 : 0)) {
                ctx.strokeStyle = 'rgba(159,240,180,.75)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.ellipse(0, 2, 20, 8, 0, 0, Math.PI * 2); ctx.stroke();
            }
        } else if (unit.kind === 'worker') {
            const elapsed = world ? world.elapsed || 0 : 0;
            this.drawWorkerCargo(ctx, unit, elapsed);
            const gather = this.workerGatherInfo(unit);
            const pose = gather ? workerGatherPose(elapsed + gather.offset, gather.period, gather.strength) : null;
            ctx.save();
            if (pose) { ctx.rotate(pose.lean * 0.45); ctx.translate(pose.swing, pose.hit * 1.2); }
            ctx.fillStyle = '#9c7f56';
            polygon(ctx, [[-6, 0], [-5, -16], [5, -16], [6, 0]], '#a98a5e', '#5d4a30');
            if (unit.carry > 0 && { gold: 1, wood: 1, stone: 1, food: 1 }[unit.carryKind]) {
                ctx.strokeStyle = '#dfc89a'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(-7,-11); ctx.lineTo(1,-16); ctx.lineTo(4,-6); ctx.stroke();
            }
            ctx.fillStyle = '#e3d3a9';
            ctx.beginPath();
            ctx.arc(0, -19, 5, 0, Math.PI * 2);
            ctx.fill();
            this.drawWorkerTool(ctx, unit, elapsed);
            ctx.restore();
            if (unit.carry > 0 && { gold: 1, wood: 1, stone: 1, food: 1 }[unit.carryKind]) {
                const text = ({ gold: '金', wood: '木', stone: '石', food: '粮' }[unit.carryKind] || '') + unit.carry;
                ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center';
                const width = ctx.measureText(text).width;
                ctx.fillStyle = 'rgba(18,35,42,.9)'; ctx.fillRect(-width / 2 - 4, -42, width + 8, 16);
                ctx.fillStyle = '#f3e7c8'; ctx.fillText(text, 0, -30);
            }
        } else if (unit.kind === 'shield' || unit.kind === 'bandit') {
            polygon(ctx, [[-8, 0], [-7, -18], [7, -18], [8, 0]], unit.kind === 'bandit' ? '#8a7454' : '#7fa8c4', '#334d5d');
            ctx.fillStyle = '#dbe9ea';
            ctx.beginPath();
            ctx.arc(0, -22, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#3f6c8c';
            ctx.beginPath();
            ctx.moveTo(-13, -20);
            ctx.lineTo(-2, -20);
            ctx.lineTo(-3, -4);
            ctx.lineTo(-11, -4);
            ctx.closePath();
            ctx.fill();
        } else if (unit.kind === 'rider' || unit.kind === 'boar') {
            // 游骑：骑马的轻骑，棕马＋缨盔骑手＋长枪，和步弓一眼能分开。
            ctx.fillStyle = '#6f4c34';
            ctx.beginPath();
            ctx.ellipse(0, -9, 15, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#48301f';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-9, -4); ctx.lineTo(-11, 5);
            ctx.moveTo(8, -4); ctx.lineTo(10, 5);
            ctx.stroke();
            // 马颈与马头
            polygon(ctx, [[9, -12], [17, -24], [23, -21], [15, -6]], '#7d573a', '#48301f');
            // 骑手
            polygon(ctx, [[-6, -17], [-4, -31], [5, -31], [7, -17]], '#c58b4a', '#6b4726');
            ctx.fillStyle = '#f2e6c8';
            ctx.beginPath();
            ctx.arc(1, -35, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#a8452f';
            ctx.beginPath();
            ctx.moveTo(-4, -38); ctx.lineTo(6, -38); ctx.lineTo(3, -45); ctx.lineTo(-1, -45);
            ctx.closePath();
            ctx.fill();
            // 长枪
            ctx.strokeStyle = '#d8c69c';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(4, -24);
            ctx.lineTo(24, -33);
            ctx.stroke();
        } else if (unit.kind === 'wader') {
            // R5-5 两栖：涉水佣兵穿深青短袍、拿撑杆；在水里时脚下画水纹。
            polygon(ctx, [[-7, 0], [-6, -17], [6, -17], [7, 0]], '#5f9a9b', '#2b4a4e');
            ctx.fillStyle = '#e8e2cb';
            ctx.beginPath();
            ctx.arc(0, -21, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#8a6a3c';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(9, 2);
            ctx.lineTo(3, -26);
            ctx.stroke();
            if (unit.swimming) {
                ctx.strokeStyle = 'rgba(178,226,236,.85)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(0, 3, 13, 5, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
        } else if (unit.kind === 'medic') {
            // 医疗兵：白袍＋胸前红十字，提药箱；在治疗时身边有淡绿光圈。
            polygon(ctx, [[-7, 0], [-6, -18], [6, -18], [7, 0]], '#e6efe0', '#6d8a72');
            ctx.fillStyle = '#f7f2e2';
            ctx.beginPath();
            ctx.arc(0, -22, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#c9453c';
            ctx.fillRect(-1.5, -17, 3, 9);
            ctx.fillRect(-4.5, -14, 9, 3);
            ctx.strokeStyle = '#8aa48f';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(7, -12); ctx.lineTo(12, -7);
            ctx.stroke();
            if (unit.healTimer > 0 && unit.healTimer > (unit.heal ? unit.heal.interval - 0.5 : 0)) {
                ctx.strokeStyle = 'rgba(159,240,180,.75)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(0, 2, 20, 8, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
        } else if (unit.kind === 'flyer') {
            // 飞行兵：脚下留淡影、身子抬高，两侧展开翅膀，手上持短弩。
            ctx.fillStyle = 'rgba(20,38,44,.16)';
            ctx.beginPath();
            ctx.ellipse(0, 5, 9, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            const flap = world ? Math.sin((world.elapsed || 0) * 9 + (unit.x || 0) * 0.01) * 3 : 0;
            polygon(ctx, [[-4, -26], [-19, -31 - flap], [-14, -19], [-3, -18]], '#d3e7f4', '#5c7f95');
            polygon(ctx, [[4, -26], [19, -31 - flap], [14, -19], [3, -18]], '#d3e7f4', '#5c7f95');
            polygon(ctx, [[-6, -14], [-5, -32], [5, -32], [6, -14]], '#6fa8c8', '#33556b');
            ctx.fillStyle = '#eef4e6';
            ctx.beginPath();
            ctx.arc(0, -36, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#b7a06a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-2, -27); ctx.lineTo(8, -29);
            ctx.stroke();
        } else if (unit.kind === 'spearman') {
            // V1.1 长枪兵：蓝银重甲、圆盾与斜举长枪，和盾兵一眼可分。
            polygon(ctx, [[-8, 0], [-7, -19], [7, -19], [8, 0]], '#5d7fa3', '#2c4158');
            ctx.fillStyle = '#e6ecf2';
            ctx.beginPath(); ctx.arc(0, -23, 6, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#d8c69c'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(22, -34); ctx.stroke();
            ctx.fillStyle = '#c9d6e8';
            ctx.beginPath(); ctx.moveTo(22, -34); ctx.lineTo(26, -37); ctx.lineTo(24, -30); ctx.closePath(); ctx.fill();
        } else if (unit.kind === 'priest') {
            // V1.1 教士：白金长袍、金色法杖与光环，和绿袍医疗兵区分。
            polygon(ctx, [[-7, 0], [-6, -19], [6, -19], [7, 0]], '#f0ead9', '#a8946b');
            ctx.fillStyle = '#f7f2e2';
            ctx.beginPath(); ctx.arc(0, -23, 5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#d8b45c'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(8, -28); ctx.stroke();
            ctx.fillStyle = '#f2d98a';
            ctx.beginPath(); ctx.arc(8, -30, 3.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#d8b45c';
            ctx.fillRect(-1.5, -16, 3, 8); ctx.fillRect(-4, -13.5, 8, 3);
            if (unit.supportTimer > 0 && unit.supportTimer < 0.6) {
                ctx.strokeStyle = 'rgba(242,217,138,.8)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.ellipse(0, 2, 20, 8, 0, 0, Math.PI * 2); ctx.stroke();
            }
        } else if (unit.kind === 'catapult') {
            // V1.1 投石车：双轮木车、抛臂与石弹，体型明显大于步兵。
            ctx.fillStyle = '#6e4f30';
            ctx.beginPath(); ctx.arc(-10, -6, 7, 0, Math.PI * 2); ctx.arc(10, -6, 7, 0, Math.PI * 2); ctx.fill();
            polygon(ctx, [[-17, -10], [17, -10], [13, -19], [-13, -19]], '#a07a4c', '#4a3620');
            ctx.strokeStyle = '#d8c69c'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-2, -16); ctx.lineTo(13, -35); ctx.stroke();
            ctx.fillStyle = '#8f9694';
            ctx.beginPath(); ctx.arc(14, -37, 5, 0, Math.PI * 2); ctx.fill();
        } else if (unit.kind === 'knight') {
            polygon(ctx, [[-9, 0], [-8, -20], [8, -20], [9, 0]], '#4a5d78', '#1c2838');
            ctx.fillStyle = '#c9d2dc';
            ctx.beginPath(); ctx.arc(0, -24, 6, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#8a9bb0';
            polygon(ctx, [[-12, -8], [-18, -18], [-8, -14]], '#8a9bb0', '#3a4a5c');
            ctx.strokeStyle = '#d4c08a'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(6, -10); ctx.lineTo(18, -6); ctx.stroke();
        } else if (unit.kind === 'militia') {
            polygon(ctx, [[-7, 0], [-6, -17], [6, -17], [7, 0]], '#8c7a5a', '#4a4030');
            ctx.fillStyle = '#e8dcc8';
            ctx.beginPath(); ctx.arc(0, -21, 5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#6a5a42'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-14, 2); ctx.stroke();
            ctx.fillStyle = '#b89a72';
            ctx.fillRect(-2, -14, 4, 10);
        } else if (unit.kind === 'scout') {
            polygon(ctx, [[-5, 0], [-4, -16], [4, -16], [5, 0]], '#5a8a6e', '#2a4435');
            ctx.fillStyle = '#ead9b0';
            ctx.beginPath(); ctx.arc(0, -19, 4.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#7ec89a';
            ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(4, -18); ctx.lineTo(-4, -18); ctx.closePath(); ctx.fill();
        } else if (unit.kind === 'ram') {
            ctx.fillStyle = '#5c4030';
            ctx.fillRect(-18, -8, 36, 14);
            polygon(ctx, [[-16, -8], [16, -8], [12, -22], [-12, -22]], '#7a5640', '#3a2818');
            ctx.strokeStyle = '#a89070'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, -32); ctx.stroke();
            ctx.fillStyle = '#4a4a4a';
            ctx.beginPath(); ctx.arc(0, -34, 6, 0, Math.PI * 2); ctx.fill();
        } else if (unit.kind === 'engineer') {
            polygon(ctx, [[-6, 0], [-5, -17], [5, -17], [6, 0]], '#c9a86c', '#6a5028');
            ctx.fillStyle = '#f0e6d0';
            ctx.beginPath(); ctx.arc(0, -21, 5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#8a7050';
            ctx.fillRect(6, -12, 10, 4); ctx.fillRect(6, -8, 3, 8);
            if (unit.repair) {
                ctx.strokeStyle = 'rgba(120,200,160,.75)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.ellipse(0, 2, 16, 7, 0, 0, Math.PI * 2); ctx.stroke();
            }
        } else {
            polygon(ctx, [[-6, 0], [-5, -17], [5, -17], [6, 0]], '#8fae7c', '#3f5237');
            ctx.fillStyle = '#e6e0c8';
            ctx.beginPath();
            ctx.arc(0, -21, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#b7a06a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(-2, -12, 9, -1.1, 1.1);
            ctx.stroke();
        }
        if (unit.rooted) {
            ctx.strokeStyle = 'rgba(88,168,96,.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
        if (hurt) {
            ctx.strokeStyle = 'rgba(255,140,120,.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(unit.x, unit.y - 10, 14, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    // 血条统一画在迷雾之后：建筑与单位一样贴在底部，不会被未探索格挡住或压暗。
    drawHealParticles(ctx, world, camera) {
        const list = world && world.healParticles;
        if (!list || !list.length) return;
        ctx.save();
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const t = p.life > 0 ? p.age / p.life : 1;
            const alpha = Math.max(0, 1 - t);
            if (alpha <= 0.02) continue;
            const size = (p.size || 4) * (1 + t * 0.35);
            ctx.globalAlpha = alpha * 0.85;
            ctx.fillStyle = '#8fe8a8';
            ctx.beginPath();
            ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = alpha * 0.45;
            ctx.fillStyle = '#d8ffe0';
            ctx.beginPath();
            ctx.arc(p.x - size * 0.35, p.y + size * 0.2, size * 0.55, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
    drawWorldBars(ctx, world) {
        const fog = world && world.fog;
        const seenAt = (x, y) => {
            if (!fog) return true;
            const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
            if (!(cx >= 0 && cy >= 0 && cx < fog.cols && cy < fog.rows)) return false;
            return fog.state[cy * fog.cols + cx] > 0;
        };
        const dense = world.mode === 'campaign' && world.level && world.level.fog === 'dense';
        (world.structures || []).forEach(structure => {
            if (!structure || !structure.alive) return;
            // 己方建筑（含王城）永远显示；敌方与中立点位只在已探明（浓雾关需当前视野）时才画，避免隔雾报血。
            const own = structure.team === 'player' || structure.kind === 'keep';
            if (!own && !seenAt(structure.x, structure.y)) return;
            if (!own && dense && !campaignEnemyVisible(world, structure)) return;
            const w = structure.w || 200;
            const width = Math.max(52, w * 0.8);
            const baseY = structure.y + 8;
        // 血条贴脚底：脚底基准下血条在脚底前方，与树石/单位同一位置。
            // 聚落建筑（含王城、箭塔、民居、作坊等）都常显血条；其余按受损情况显示。
            const showBar = structure.hp < structure.maxHp || structure.kind === 'keep' || structure.team === 'enemy' || structure.settlement;
            if (showBar && structure.kind !== 'spring') {
                this.drawBar(ctx, structure.x, baseY, width, structure.hp / Math.max(1, structure.maxHp), structure.team === 'enemy' ? '#d98d84' : '#8fd9a4');
            }
            if (structure.kind === 'farm' && structure.initialFood > 0 && structure.foodRemaining < structure.initialFood) {
                this.drawBar(ctx, structure.x, baseY + 9, width, structure.foodRemaining / structure.initialFood, '#e0d27f');
            }
            // 中立点位（矿点、林场、关隘）与商店/雇佣兵营地被争夺时，直接显示占领进度：我方推进是青色，我方占着但正在失守是红色。
            const capturable = structure.kind === 'mine' || structure.kind === 'lumberCamp' || structure.kind === 'pass'
                || structure.kind === 'market' || structure.kind === 'mercenaryCamp';
            if (capturable && structure.hp > 0) {
                const capture = Math.max(0, Math.min(1, Number(structure.capture) || 0));
                if (structure.team !== 'player' && capture > 0.004) {
                    this.drawBar(ctx, structure.x, baseY + 9, Math.max(48, w * 0.7), capture, '#7fd0e0');
                } else if (structure.team === 'player' && capture < 0.996) {
                    this.drawBar(ctx, structure.x, baseY + 9, Math.max(48, w * 0.7), capture, '#d98d84');
                }
            }
        });
        // 己方小兵的血条改画在名称底板里（见 drawCombatLabels），脚下不再另画一条；带队官仍用原来的脚底条。
        const officer = world.roster && world.roster.officer;
        if (officer) {
            this.drawBar(ctx, officer.x, officer.y + 10, 35, officer.hp / officer.maxHp, '#d1b873');
        }
    }
    // 只推进 active 过渡格；用缓动后的插值写回 fogImage.data；返回是否真的改了像素。
    fogAdvanceTransitions(data, now) {
        let dirty = false;
        for (const [index, transition] of this.fogTransitions) {
            if (now < transition.start) continue;
            const span = transition.duration > 0 ? transition.duration : 0;
            const raw = span > 0 ? (now - transition.start) / span : 1;
            const t = raw >= 1 ? 1 : raw <= 0 ? 0 : raw;
            if (t >= 1) {
                if (writeFogPixel(data, index, transition.to)) dirty = true;
                this.fogTransitions.delete(index);
                continue;
            }
            const eased = fogEaseOutCubic(t);
            const color = [
                Math.round(transition.from[0] + (transition.to[0] - transition.from[0]) * eased),
                Math.round(transition.from[1] + (transition.to[1] - transition.from[1]) * eased),
                Math.round(transition.from[2] + (transition.to[2] - transition.from[2]) * eased),
                Math.round(transition.from[3] + (transition.to[3] - transition.from[3]) * eased),
            ];
            if (writeFogPixel(data, index, color)) dirty = true;
        }
        return dirty;
    }
    // 开关关闭/换图时把进行中的过渡立即收束到目标，不再等动画。
    fogFinishTransitions(data) {
        let dirty = false;
        for (const [index, transition] of this.fogTransitions) {
            if (writeFogPixel(data, index, transition.to)) dirty = true;
        }
        this.fogTransitions.clear();
        return dirty;
    }
    drawFog(ctx, world) {
        const fog = world && world.fog;
        if (!fog) return;
        const cols = fog.cols, rows = fog.rows, cell = fog.cell;
        const state = fog.state;
        if (!state || !(cols > 0) || !(rows > 0) || !(cell > 0)) return;
        // 主像素缓存：当前视觉 RGBA（可能是过渡中的中间值），不是目标态；目标态存 fogStateSnapshot。
        const canvas = this.fogCanvas || (this.fogCanvas = document.createElement('canvas'));
        if (canvas.width !== cols || canvas.height !== rows) {
            canvas.width = cols;
            canvas.height = rows;
            this.fogImage = null;
        }
        const cctx = canvas.getContext('2d');
        if (!cctx) return;
        let forceDirect = false;
        if (!this.fogImage || this.fogImage.width !== cols || this.fogImage.height !== rows) {
            this.fogImage = cctx.createImageData(cols, rows);
            this.fogTransitions.clear();
            this.fogStateSnapshot = null;
            this.fogDrawnVersion = -2;
            this.fogDrawnState = null;
            this.fogImageDirty = true;
            this.fogBlurDirty = true;
            forceDirect = true;
        }
        const mapRef = (world && world.map) || null;
        const gridKey = cols + 'x' + rows + '@' + cell;
        if (this.fogRef !== fog || this.fogMapRef !== mapRef || this.fogGridKey !== gridKey
            || !this.fogStateSnapshot || this.fogStateSnapshot.length !== state.length) {
            // 首次/换图/尺寸变化：直接落到目标态，避免整屏从旧图慢慢闪过来。
            forceDirect = true;
        }
        if (forceDirect) this.fogTransitions.clear();
        const enabled = this.fogTransitionEnabled !== false;
        const rawSpeed = Number(this.fogSpeed);
        const fogSpeed = Number.isFinite(rawSpeed) ? Math.max(.5, Math.min(2, rawSpeed)) : 1;
        const transitionMs = FOG_TRANSITION_MS / fogSpeed;
        const now = typeof this.fogNow === 'function' ? this.fogNow() : fogClockNow();
        // fog.version 缺失的旧夹具：每帧比对状态（真实世界都有 version，静止帧不扫整表）。
        const version = fog.version === undefined ? undefined : fog.version;
        const stateScanNeeded = forceDirect || version === undefined
            || this.fogDrawnVersion !== version || this.fogDrawnState !== state;
        const data = this.fogImage.data;
        let dirty = false;
        // 先把已有过渡推进到 now，保证同一格连续变化时从“当前视觉值”续接而不是跳回旧目标。
        if (!forceDirect) {
            if (enabled) dirty = this.fogAdvanceTransitions(data, now) || dirty;
            else dirty = this.fogFinishTransitions(data) || dirty;
        }
        if (stateScanNeeded) {
            if (forceDirect) {
                for (let i = 0; i < state.length; i++) {
                    if (writeFogPixel(data, i, fogStateColor(state[i]))) dirty = true;
                }
                this.fogTransitions.clear();
                dirty = true; // 首次/换图至少重建一次离屏模糊
            } else if (!enabled) {
                // 关闭开关：立即目标、无动画、无延迟。
                for (let i = 0; i < state.length; i++) {
                    if (this.fogStateSnapshot && this.fogStateSnapshot[i] === state[i]) continue;
                    if (writeFogPixel(data, i, fogStateColor(state[i]))) dirty = true;
                }
                this.fogTransitions.clear();
            } else {
                // 只给“状态与上次目标不同”的格子建过渡；未变的格子不进入 active。
                for (let i = 0; i < state.length; i++) {
                    if (this.fogStateSnapshot && this.fogStateSnapshot[i] === state[i]) continue;
                    const current = this.fogTransitions.get(i);
                    const offset = i * 4;
                    const from = [data[offset], data[offset + 1], data[offset + 2], data[offset + 3]];
                    const to = fogStateColor(state[i]);
                    // 已处于过渡中的格子再次变向时不再加延迟：从当前视觉值连续续接，避免抖动。
                    const delay = current ? 0 : fogDelayForCell(i, cols, cell, world.hero) / fogSpeed;
                    this.fogTransitions.set(i, { from, to, start: now + delay, duration: transitionMs });
                }
            }
            if (!this.fogStateSnapshot || this.fogStateSnapshot.length !== state.length) {
                this.fogStateSnapshot = new Uint8Array(state);
            } else {
                for (let i = 0; i < state.length; i++) this.fogStateSnapshot[i] = state[i];
            }
            this.fogDrawnVersion = version === undefined ? -1 : version;
            this.fogDrawnState = state;
        }
        this.fogRef = fog;
        this.fogMapRef = mapRef;
        this.fogGridKey = gridKey;
        if (dirty) {
            cctx.putImageData(this.fogImage, 0, 0);
            this.fogImageWrites = (this.fogImageWrites || 0) + 1;
            this.fogImageDirty = true;
            this.fogBlurDirty = true;
        } else {
            this.fogImageDirty = false;
        }
        const worldW = cols * cell, worldH = rows * cell;
        // 离屏模糊缓存：只有雾图实际变化/动画帧才重建，静止/带延迟还没动的帧直接复用。
        const off = this.fogBlurCanvas || (this.fogBlurCanvas = document.createElement('canvas'));
        if (off.width !== Math.ceil(worldW) || off.height !== Math.ceil(worldH)) {
            off.width = Math.ceil(worldW);
            off.height = Math.ceil(worldH);
            this.fogBlurDirty = true;
        }
        if (this.fogBlurDirty !== false) {
            const octx = off.getContext('2d');
            octx.clearRect(0, 0, off.width, off.height);
            octx.imageSmoothingEnabled = true;
            octx.filter = `blur(${FOG_BLUR_PX}px)`;
            octx.drawImage(canvas, 0, 0, worldW, worldH);
            octx.filter = 'none';
            this.fogBlurDirty = false;
            this.fogBlurRebuilds = (this.fogBlurRebuilds || 0) + 1;
        }
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0, worldW, worldH);
        ctx.restore();
    }

    draw(ctx,world,view) {
        const w=view.width,h=view.height;
        if(!w || !h)return;
        // 天空背景渐变只建一次，画面尺寸变化时再重建。
        if (!this.backdrop || this.backdrop.h !== h) {
            const backdrop=ctx.createLinearGradient(0,0,0,h);
            backdrop.addColorStop(0,'#aeced1');backdrop.addColorStop(1,'#6c927b');
            this.backdrop = { h, gradient: backdrop };
        }
        ctx.fillStyle=this.backdrop.gradient;ctx.fillRect(0,0,w,h);
        if(!world.map){this.firstFrame=true;return;}
        this.camera.prepare(world,view.deltaMs);
        const c=this.camera.snapshot(),map=world.map;
        ctx.save();ctx.translate(w/2,h/2);ctx.scale(c.scale,c.scale);ctx.translate(-c.x,-c.y);
        ctx.fillStyle=map.background;ctx.fillRect(0,0,map.width,map.height);
        // 地表平铺草地纹理：先铺底色再叠纹理，纹理缺失时保留原底色。
        const grass=terrainPattern(ctx,'grass');
        if(grass){ctx.save();ctx.globalAlpha=.92;ctx.fillStyle=grass;ctx.fillRect(0,0,map.width,map.height);ctx.restore();}
        // 只画镜头里看得见的场景节点：屏幕外的节点不进路径构建，画面不变。
        const ground = map.ground;
        for (let i = 0; i < ground.length; i++) {
            const node = ground[i], t = node.transform;
            const gx0 = t.x - t.width * t.anchorX, gy0 = t.y - t.height * t.anchorY;
            if (gx0 + t.width < c.bounds.left - 140 || gx0 > c.bounds.right + 140 || gy0 + t.height < c.bounds.top - 140 || gy0 > c.bounds.bottom + 140) continue;
            this.drawNode(ctx,node,world);
        }
        this.drawTerrain(ctx,world,c.bounds);
        this.drawDropOff(ctx,world);
        this.drawLoot(ctx,world,c.bounds);
        // 排序表复用同一批条目对象，不再每帧为所有物件新建临时对象。
        const pool = this.sortPool || (this.sortPool = []);
        const sorted = this.sortList || (this.sortList = []);
        sorted.length = 0;
        let entryCount = 0;
        const take = () => {
            let entry = pool[entryCount];
            if (!entry) entry = pool[entryCount] = { node: null, enemy: null, structure: null, ally: null, officer: null, escort: null, y: 0, order: 0 };
            entryCount++;
            entry.node = null; entry.enemy = null; entry.structure = null; entry.ally = null; entry.officer = null; entry.escort = null;
            sorted.push(entry);
            return entry;
        };
        const objects = map.objects;
        for (let i = 0; i < objects.length; i++) {
            const node = objects[i], t = node.transform;
            const entry = take();
            entry.node = node; entry.y = t.y + (node.sortAnchorY - t.anchorY) * t.height + (node.sortOffset || 0); entry.order = node.order;
        }
        const heroEntry = take(); heroEntry.node = map.player; heroEntry.y = world.hero.y; heroEntry.order = map.player.order;
        const enemyList = world.enemies || [];
        for (let i = 0; i < enemyList.length; i++) {
            const enemy = enemyList[i];
            if (world.fog && !campaignEnemyVisible(world, enemy)) continue;
            const entry = take(); entry.enemy = enemy; entry.y = enemy.y; entry.order = 50;
        }
        const structureList = world.structures || [];
        for (let i = 0; i < structureList.length; i++) { const structure = structureList[i]; const entry = take(); entry.structure = structure; entry.y = structure.y; entry.order = 40; }
        const allyList = world.allies || [];
        for (let i = 0; i < allyList.length; i++) {
            const ally = allyList[i];
            // 带队官由下面 officer 条目按英雄造型单独画，不再按小兵重复画一遍。
            if (ally.kind === 'officer') continue;
            const entry = take(); entry.ally = ally; entry.y = ally.y; entry.order = 55;
        }
        const officer = world.roster && world.roster.officer;
        if (officer) { const entry = take(); entry.officer = officer; entry.y = officer.y; entry.order = 56; }
        if (world.escort && world.escort.alive && world.escort.hp > 0) {
            const entry = take(); entry.escort = world.escort; entry.y = world.escort.y; entry.order = 54;
        }
        sorted.sort((a,b)=>a.y-b.y || a.order-b.order);
        // 英雄脚底位置与美术体积：用来判断前景建筑、树石是否把主角挡住。
        const heroSortY = heroEntry.y;
        const heroFeetX = world.hero.x - map.player.transform.width * map.player.transform.anchorX + map.player.transform.width / 2;
        const heroFeetY = world.hero.y - map.player.transform.height * map.player.transform.anchorY + map.player.transform.height;
        const heroBox = {
            left: heroFeetX - map.player.transform.width * HERO_ART_SCALE * 0.44,
            right: heroFeetX + map.player.transform.width * HERO_ART_SCALE * 0.44,
            top: heroFeetY - map.player.transform.height * HERO_ART_SCALE,
            bottom: heroFeetY + 4,
        };
        const coversHero = (l, r, t0, b0) => r > heroBox.left && l < heroBox.right && b0 > heroBox.top && t0 < heroBox.bottom;
        sorted.forEach(item=>{
            if (item.officer) {
                const o=item.officer;
                // 带队官身份统一后 id/heroId 指向真实英雄；优先 heroId 取对应英雄造型（战役/随机都适用）。
                const visual={id:o.heroId||o.id,x:o.x,y:o.y,facing:o.facing||{x:0,y:1},moving:o.moving,down:o.down,health:o.hp,maxHealth:o.maxHp,hurtTime:0,attack:null,recallRemaining:0,factionId:(world.faction&&world.faction.id)||'',palette:(world.faction&&world.faction.config&&world.faction.config.palette)||null};
                ctx.save();ctx.globalAlpha=o.down ? .5 : .85;drawCombatHero(ctx,visual,world.elapsed);ctx.restore();
                // 名称标注：随机用“跟随英雄/守城”，战役保留“机动官/守备官”；有真实名字时放在前面。
                const officerName=o.name||'';
                const roleLabel=world.mode==='random' ? (o.mode==='hold'?'守城':'跟随英雄') : (o.role==='mobile'?'机动官':'守备官');
                const officerLabel=o.down
                    ? (officerName||'带队官')+' · 后撤 '+Math.max(0,Math.ceil(o.retreat||0))+'秒后回城复活'
                    : (officerName ? officerName+' · ' : (world.mode==='random'?'带队官 · ':''))+roleLabel;
                ctx.fillStyle='#e9d99f';ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText(officerLabel,o.x,o.y-70);return;
            }
            if(item.structure) {
                const s = item.structure, sw = s.w || 200, sh = s.h || 200;
                // 迷雾里还没探明的敌方建筑先不画，等英雄或部队看到再出现（己方与盟友建筑照常显示）。
                if (world.fog && s.team === 'enemy' && !fogSeen(world, s.x, s.y)) return;
                // 建筑只要底座一格已探明就整座完整画出；顶部伸入未探索雾区时，雾仍叠在图案上，
                // 不再把整座建筑裁成只剩下半截。已探明(记忆态)整体压一档明度，可见态保持原色。
                const baseState = world.fog ? fogStateAt(world, s.x, s.y) : 2;
                const inMemo = baseState === 1;
                const dim = inMemo ? 0.82 : 1;
                // 画在英雄前面的建筑只要盖住主角，就整座压成半透明。
                if (s.y >= heroSortY && coversHero(s.x - sw * 0.55, s.x + sw * 0.55, s.y - sh * 1.2, s.y + 12)) {
                    ctx.save(); ctx.globalAlpha *= HERO_OCCLUDER_ALPHA * dim; this.drawStructure(ctx, s, world); ctx.restore(); return;
                }
                ctx.save(); ctx.globalAlpha *= dim; this.drawStructure(ctx, s, world); ctx.restore(); return;
            }
            if(item.escort) { this.drawEscort(ctx, item.escort, world); return; }
            if(item.ally) { this.drawAlly(ctx,item.ally,world); return; }
            if(item.enemy) {
                const enemy=item.enemy,r=enemy.radius*3;
                if(enemy.x+r>=c.bounds.left && enemy.x-r<=c.bounds.right && enemy.y+r>=c.bounds.top && enemy.y-r<=c.bounds.bottom)drawCombatEnemy(ctx,enemy,world.elapsed);
                return;
            }
            const node=item.node,t=node.transform,isPlayer=node===map.player;
            const x=isPlayer?world.hero.x:t.x,y=isPlayer?world.hero.y:t.y;
            if(x+t.width<c.bounds.left || x-t.width>c.bounds.right || y+t.height<c.bounds.top || y-t.height>c.bounds.bottom)return;
            if(!isPlayer && item.y>=heroSortY){
                const preset=node.editorPreview?node.editorPreview.presetId:'';
                const tall=preset==='tree'||preset==='building'||preset==='rock'||preset==='mine'||isLandmarkNode(node);
                if(tall){
                    const nl=t.x-t.width*t.anchorX,nr=nl+t.width,nt=t.y-t.height*t.anchorY,nb=nt+t.height;
                    if(coversHero(nl,nr,nt,nb)) this.heroFade=HERO_OCCLUDER_ALPHA;
                }
            }
            this.drawNode(ctx,node,world,isPlayer);
            this.heroFade=1;
        });
        let effects = world.effects;
        if (world.fog) {
            // 复用同一份可见特效缓冲，不每帧 filter 出新数组。
            const visibleEffects = this.effectScratch || (this.effectScratch = []);
            visibleEffects.length = 0;
            for (let i = 0; i < effects.length; i++) if (campaignEnemyVisible(world, effects[i])) visibleEffects.push(effects[i]);
            effects = visibleEffects;
        }
        drawCombatEffects(ctx, effects);
        const traps = world.fieldTraps;
        if (traps && traps.length) {
            for (let ti = 0; ti < traps.length; ti++) {
                const trap = traps[ti];
                if (!trap || !trap.alive) continue;
                if (world.fog && !campaignEnemyVisible(world, trap)) continue;
                ctx.save();
                ctx.translate(trap.x, trap.y);
                ctx.globalAlpha = trap.team === 'player' ? 0.55 : 0.7;
                ctx.fillStyle = trap.team === 'player' ? '#c8a050' : '#c04848';
                ctx.beginPath();
                ctx.arc(0, 0, trap.radius || 24, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = trap.team === 'player' ? '#f0d890' : '#f08080';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            }
        }
        const corpses = world.corpses;
        if (corpses && corpses.length) {
            for (let ci = 0; ci < corpses.length; ci++) {
                const corpse = corpses[ci];
                if (!corpse || !corpse.alive) continue;
                if (world.fog && !campaignEnemyVisible(world, corpse)) continue;
                ctx.save();
                ctx.translate(corpse.x, corpse.y);
                ctx.globalAlpha = 0.72;
                ctx.fillStyle = '#6a5a7a';
                ctx.beginPath();
                ctx.ellipse(0, 4, 14, 8, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#d8d0e0';
                ctx.fillRect(-5, -10, 10, 10);
                ctx.restore();
            }
        }
        const totems = world.totems;
        if (totems && totems.length) {
            for (let ti = 0; ti < totems.length; ti++) {
                const totem = totems[ti];
                if (!totem || !totem.alive || totem.hp <= 0) continue;
                if (world.fog && !campaignEnemyVisible(world, totem)) continue;
                const maxHp = totem.maxHp || totem.hp || 1;
                const hpRatio = Math.max(0, totem.hp / maxHp);
                ctx.save();
                ctx.translate(totem.x, totem.y);
                ctx.globalAlpha = 0.85;
                ctx.fillStyle = '#4a7a4a';
                ctx.fillRect(-6, -32, 12, 34);
                ctx.fillStyle = '#c87838';
                ctx.beginPath();
                ctx.arc(0, -36, 14, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#f0d8a0';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.fillStyle = 'rgba(120,200,120,0.25)';
                ctx.beginPath();
                ctx.arc(0, 0, totem.healRadius || 170, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#23373b';
                ctx.fillRect(-18, 8, 36, 5);
                ctx.fillStyle = hpRatio > 0.35 ? '#7dd36f' : '#e28b4d';
                ctx.fillRect(-18, 8, 36 * hpRatio, 5);
                ctx.restore();
            }
        }
        // 远程投射物（箭矢 / 弩矢 / 投掷物 / 治疗光点）：和伤害同一次出手发出，画在人物之上、迷雾之下。
        drawShots(ctx, world);
        this.drawDeliveries(ctx,world);
        // 战役掉落物；随机战场的装备掉落走 world.loot（在 drawLoot 里画）。
        if (world.roster && world.roster.loot) world.roster.loot.forEach(item=>{if(!campaignEnemyVisible(world,item))return;ctx.save();ctx.translate(item.x,item.y);ctx.fillStyle='#e9cc72';ctx.fillRect(-7,-10,14,12);ctx.strokeStyle='#654a30';ctx.lineWidth=2;ctx.strokeRect(-7,-10,14,12);ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(0,2);ctx.stroke();ctx.restore();});
        this.drawFog(ctx,world);
        // 仅显示玩家已经下达的目标，不创建新的地图/碰撞节点。
        if ((world.mode === 'campaign' || world.mode === 'random') && world.command && world.command.targetId) {
            const target = world.mode === 'campaign'
                ? world.structures.find(item => item.kind === world.command.targetId)
                : world.structures.find(item => item.id === world.command.targetId);
            if (target && (world.mode === 'random' || campaignTargetVisible(world, target))) {
                ctx.save(); ctx.translate(target.x, target.y + 38);
                const color = world.command.type === 'attack' ? '#f0c779' : '#8dd3d3';
                ctx.strokeStyle = color; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.ellipse(0, 0, 30, 12, 0, 0, Math.PI * 2); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -57); ctx.stroke();
                polygon(ctx, [[0,-57],[28,-48],[0,-38]], color, '#23373b');
                ctx.font = '600 13px sans-serif'; ctx.textAlign = 'center';
                const label = world.command.label, size = ctx.measureText(label).width;
                ctx.fillStyle = 'rgba(18,35,42,.92)'; ctx.fillRect(-size/2-7, 13, size+14, 22);
                ctx.fillStyle = color; ctx.fillText(label, 0, 29);
                ctx.restore();
            }
        }
        this.drawWorldBars(ctx, world);
        this.drawHealParticles(ctx, world, c);
        ctx.restore();
        drawCombatLabels(ctx,world,c,w,h);
        ctx.font='600 12px sans-serif';ctx.textAlign='center';
        markedLandmarks(world).forEach(node=>{
            if (!sceneNodeActive(node, world.mode === 'campaign' ? world.levelId : 0)) return;
            const t=node.transform,isPlayer=node===map.player;
            // R5-6：敌方点位的名称不再浮在未探明的迷雾上；己方与中立点位标识保留。
            if (!isPlayer && world.fog) {
                const tags = (node.gameplay && node.gameplay.tags) || [];
                if (tags.indexOf('enemy') !== -1) {
                    const fog = world.fog;
                    const gx = Math.floor(t.x / fog.cell), gy = Math.floor(t.y / fog.cell);
                    const state = gx >= 0 && gy >= 0 && gx < fog.cols && gy < fog.rows ? fog.state[gy * fog.cols + gx] : 0;
                    if (state === 0) return;
                }
            }
            // 建筑被摧毁后，原地标的名字不再重画：战役与随机战场同一套口径，按坐标对上真实建筑。
            if (!isPlayer && isLandmarkNode(node)) {
                const built = structureAtPoint(world, t);
                if (built && !built.alive) return;
            }
            if (isPlayer) return;
            const x=w/2+((t.x)-c.x)*c.scale;
            const y=h/2+((t.y)-c.y)*c.scale-t.height*c.scale-10;
            if(x<0 || x>w || y<0 || y>h)return;
            const text=node.name;
            const mark=isPlayer?null:neutralPointState(world,node);
            const dim=Boolean(mark&&!mark.owned);
            const widths=this.labelWidths||(this.labelWidths=new Map());
            let tw=widths.get(text);
            if (tw===undefined){ tw=ctx.measureText(text).width; if (widths.size>96) widths.clear(); widths.set(text,tw); }
            ctx.fillStyle=dim?'rgba(22,43,51,.6)':'rgba(22,43,51,.85)';ctx.fillRect(x-tw/2-7,y-12,tw+14,20);
            ctx.fillStyle=isPlayer||(mark&&mark.owned)?'#f1d58e':dim?'#a7b0aa':'#f0eee1';ctx.fillText(text,x,y+2);
        });
        this.firstFrame=true;this.lastMapSignature=map.source.sceneId+':'+map.source.sceneRevision+':'+map.source.nodeCount;
        if(this.onFrame)this.onFrame();
    }
}
