import { Canvas2dRendererAdapter } from './canvas2dRendererAdapter.js';
import { campaignTargetVisible, campaignEnemyVisible } from '../systems/campaignOrders.js';
import { sceneNodeActive } from '../systems/campaignChapters.js';
import { drawCombatHero, drawCombatEnemy, drawCombatEffects, drawCombatLabels } from './heroCombatPainter.js';
import { drawShots } from '../systems/projectiles.js';
import { ensureTerrainArt, terrainPattern } from '../world/terrainArt.js';
import { ensureStructureArt, structureSprite } from '../world/structureArt.js';
import { ensureUnitArt, allyArtKey, unitSprite } from '../world/unitArt.js';
import { ensureHeroArt } from '../world/heroArt.js';
import { ensurePropArt, propSprite } from '../world/propArt.js';
import { ensureUnitRigs, drawUnitRig, unitRigReady } from '../world/unitRig.js';
import { paintCampaignTerrain, paintRoad, paintRegionOverlay } from '../world/terrainPaint.js';

// 英雄美术缩放：原尺寸比小兵大一倍多，收小一档让主角和队伍比例更协调；碰撞与技能范围不变。
const HERO_ART_SCALE = 0.78;
// 迷雾格是否已探明：随机战场与战役共用同一份三态迷雾表。
function fogSeen(world, x, y) {
    const fog = world && world.fog;
    if (!fog) return true;
    const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
    if (!(cx >= 0 && cy >= 0 && cx < fog.cols && cy < fog.rows)) return false;
    return fog.state[cy * fog.cols + cx] > 0;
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
// 每局只建一次的倒查表：节点→树、节点→落石障碍、以及带玩家的地标列表，避免每帧重复扫描。
const worldIndexes = new WeakMap();
const mapLandmarks = new WeakMap();
function unitIndex(world) {
    let index = worldIndexes.get(world);
    if (index && index.treeList === world.trees && index.rockList === world.rockObstacles) return index;
    const trees = new Map(), rocks = new Map();
    (world.trees || []).forEach(tree => { if (tree.node) trees.set(tree.node, tree); });
    (world.rockObstacles || []).forEach(item => { if (item.node) rocks.set(item.node, item); });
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
        // 树石等环境物件正式图与兵种分件装配按需加载；未就绪时各自退回原画法。
        ensurePropArt();
        ensureUnitRigs();
        // 前景遮住英雄时临时压低的透明度系数，默认 1。
        this.heroFade = 1;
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
        const tree = node.editorPreview && node.editorPreview.presetId==='tree' ? (unitIndex(world).trees.get(node) || null) : null;
        if (tree && tree.knownChopped) {
            // 失去视野后只画最后已知树桩，隐蔽伐木不实时改变探索区剪影。
            ctx.save(); ctx.translate(tree.x, tree.y);
            const stumpArt = propSprite('stump', node);
            if (stumpArt) {
                ctx.drawImage(stumpArt.image, -stumpArt.w / 2, stumpArt.ground - stumpArt.h, stumpArt.w, stumpArt.h);
                ctx.restore(); return;
            }
            ellipse(ctx, 0, -4, 13, 7, '#65543e');
            ellipse(ctx, 0, -7, 11, 5, '#b99b6d');
            if (tree.knownWood > 0) {
                ctx.fillStyle = '#927448'; ctx.fillRect(12, -8, 28, 8); ctx.fillRect(17, -15, 25, 7);
                ellipse(ctx, 39, -4, 4, 4, '#c5a675');
            }
            ctx.restore(); return;
        }
        // 仅已目击拆开的岩石消失；失去视野后保留最后所见剪影，不泄露隐藏拆路。
        const obstacle = unitIndex(world).rocks.get(node);
        if (obstacle && obstacle.destructible && obstacle.knownSeen && !obstacle.knownAlive) return;
        // 战役家矿由同一Scene位置派生的真实建筑绘制，避免静态矿外观盖住己方金矿；演练仍保留Scene节点。
        if (world.mode === 'campaign' && (node.id === 'home-mine' || (node.gameplay && node.gameplay.logicKey === 'home_mine')) && (world.structures || []).some(item => item.kind === 'homeMine')) return;
        // 已被摧毁的目标（前哨、主寨等）不再画原地标建筑，画面随真实状态一起消失。
        if (world.mode === 'campaign' && isLandmarkNode(node)) {
            const built = structureAtPoint(world, node.transform);
            if (built && !built.alive) return;
            // 已经有正式建筑贴图的种类由建筑贴图来画，原程序化地标不再叠一层；贴图没加载时照旧画。
            if (built && structureSprite(built)) return;
        }
        const t=node.transform,p=node.editorPreview?node.editorPreview.params||{}:{};
        const point=neutralPointState(world,node),muted=Boolean(point&&!point.owned);
        const kind=node.editorPreview?node.editorPreview.presetId:'';
        const w=t.width,h=t.height;
        ctx.save();
        ctx.globalAlpha=(node.appearance.opacity===undefined?1:node.appearance.opacity)*this.heroFade;
        ctx.translate(isPlayer?world.hero.x:t.x,isPlayer?world.hero.y:t.y);
        ctx.rotate(t.rotation*Math.PI/180);
        ctx.scale(node.appearance.flipX?-1:1,node.appearance.flipY?-1:1);
        ctx.translate(-w*t.anchorX,-h*t.anchorY);
        // 商路遗迹不在建筑列表里，用遗迹贴图替换原程序化地标；还没探索时用灰暗版。
        const ruinsArt=point&&point.kind==='ruins'?structureSprite({kind:'ruins',team:point.owned?'player':'neutral',w:t.width}):null;
        const image=world.map.images && world.map.images[node.resource.assetId];
        if(image) {
            ctx.drawImage(image,0,0,w,h);
        } else if(isPlayer) {
            ctx.translate(w/2,h);ctx.scale(w/50*HERO_ART_SCALE,h/66*HERO_ART_SCALE);
            const heroVisual=this.heroVisual||(this.heroVisual={});
            Object.assign(heroVisual,world.hero);heroVisual.x=0;heroVisual.y=0;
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
            ctx.drawImage(ruinsArt.image,w/2-ruinsArt.w/2,h+ruinsArt.ground-ruinsArt.h,ruinsArt.w,ruinsArt.h);
        } else if(kind==='building') {
            ellipse(ctx,w*.52,h*.98,w*.48,h*.08,'rgba(31,51,51,.25)');
            const wall=tint(p.color,muted),roof=tint(p.accentColor||p.color,muted);
            ctx.fillStyle=wall;ctx.fillRect(w*.15,h*.44,w*.7,h*.5);
            polygon(ctx,[[w*.15,h*.94],[w*.15,h*.44],[w*.46,h*.25],[w*.85,h*.44],[w*.85,h*.94]],wall,tint('#415c68',muted));
            polygon(ctx,[[w*.08,h*.45],[w*.46,h*.12],[w*.92,h*.45]],roof,tint('#365261',muted));
            polygon(ctx,[[w*.46,h*.12],[w*.92,h*.45],[w*.47,h*.45]],tint('#344e62',muted));
            ctx.fillStyle=tint('#334e55',muted);ctx.fillRect(w*.4,h*.65,w*.2,h*.29);
            ctx.strokeStyle=tint('#e2ca83',muted);ctx.lineWidth=3;
            ctx.beginPath();ctx.moveTo(w*.46,h*.13);ctx.lineTo(w*.46,0);ctx.stroke();
            polygon(ctx,[[w*.46,0],[w*.7,h*.05],[w*.46,h*.11]],roof,tint('#d4c58f',muted));
            ctx.fillStyle=tint('#d8cf9b',muted);ctx.fillRect(w*.22,h*.57,w*.08,h*.1);ctx.fillRect(w*.7,h*.57,w*.08,h*.1);
            if(muted) {
                // 没人占的中立点位：沿建筑轮廓再压一层冷灰，明确它是暗着的。
                ctx.fillStyle='rgba(24,38,44,.2)';
                ctx.beginPath();ctx.moveTo(w*.15,h*.94);ctx.lineTo(w*.15,h*.44);ctx.lineTo(w*.46,h*.25);ctx.lineTo(w*.85,h*.44);ctx.lineTo(w*.85,h*.94);ctx.closePath();ctx.fill();
                ctx.beginPath();ctx.moveTo(w*.08,h*.45);ctx.lineTo(w*.46,h*.12);ctx.lineTo(w*.92,h*.45);ctx.lineTo(w*.47,h*.45);ctx.closePath();ctx.fill();
            } else if(point) {
                // 被我方占下：脚下亮起暖光，屋顶插上己方小旗。
                ellipse(ctx,w*.5,h*.99,w*.62,h*.12,'rgba(255,228,150,.24)');
                ctx.fillStyle='rgba(240,214,140,.92)';ctx.fillRect(w*.42,h*.02,Math.max(5,w*.045),h*.09);
            }
        } else if(kind==='tree') {
            ellipse(ctx,w*.53,h*.95,w*.45,h*.06,'rgba(22,52,41,.2)');
            // 正式杉树图按节点尺寸等比贴合；图片未就绪时退回原来的三角树冠。
            const treeArt = propSprite('tree', node);
            if (treeArt) {
                ctx.drawImage(treeArt.image, w / 2 - treeArt.w / 2, h + treeArt.ground - treeArt.h, treeArt.w, treeArt.h);
            } else {
                ctx.fillStyle='#76664d';ctx.fillRect(w*.46,h*.54,w*.08,h*.42);
                polygon(ctx,[[0,h*.76],[w*.18,h*.35],[w*.48,0],[w*.83,h*.32],[w,h*.76]],p.color,'#3d6154');
                polygon(ctx,[[0,h*.76],[w*.18,h*.35],[w*.48,0],[w*.46,h*.8]],p.accentColor);
            }
            if (tree && tree.breakHp < tree.maxBreakHp && campaignEnemyVisible(world, tree)) this.drawBar(ctx, w / 2, h - 22, 48, tree.breakHp / tree.maxBreakHp, '#d8b978');
        } else if(kind==='rock' || kind==='mine') {
            ellipse(ctx,w*.5,h*.96,w*.47,h*.08,'rgba(31,50,52,.22)');
            // 路障按能不能砸分图：落石堆用碎石堆，巨岩用巨石；采石岩石与矿点用岩石图。
            const rockArt = propSprite(kind === 'mine' ? 'rock' : (obstacle ? (obstacle.destructible ? 'rubble' : 'boulder') : 'rock'), node);
            if (rockArt) {
                ctx.drawImage(rockArt.image, w / 2 - rockArt.w / 2, h + rockArt.ground - rockArt.h, rockArt.w, rockArt.h);
            } else {
                polygon(ctx,[[0,h*.9],[w*.12,h*.45],[w*.4,h*.16],[w*.8,h*.3],[w,h*.85],[w*.6,h]],tint(p.color,muted),tint('#5a6d70',muted));
                polygon(ctx,[[w*.12,h*.45],[w*.4,h*.16],[w*.8,h*.3],[w*.5,h*.57]],tint(p.accentColor,muted));
                if(kind==='mine') {
                    polygon(ctx,[[w*.28,h*.94],[w*.32,h*.58],[w*.56,h*.45],[w*.78,h*.66],[w*.78,h*.94]],tint('#354c52',muted));
                    ctx.strokeStyle=tint('#c5a16e',muted);ctx.lineWidth=w*.055;ctx.beginPath();ctx.moveTo(w*.27,h*.95);ctx.lineTo(w*.3,h*.53);ctx.lineTo(w*.77,h*.53);ctx.lineTo(w*.81,h*.95);ctx.stroke();
                }
            }
            if(point&&!muted) ellipse(ctx,w*.5,h*.97,w*.56,h*.11,'rgba(255,228,150,.2)');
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
    drawStructure(ctx, structure, world) {
        if (!structure || !structure.alive) return;
        const w = structure.w || 200, h = structure.h || 200;
        const accent = structure.team === 'player' ? '#d9c98c' : structure.team === 'enemy' ? '#c98c86' : '#c9cfae';
        ctx.save();
        ctx.translate(structure.x, structure.y);
        ellipse(ctx, 0, 8, w * 0.46, h * 0.1, 'rgba(24,44,48,.28)');
        // 有正式美术的建筑直接贴图，底边对齐地面；没有图的种类继续走下面的程序化造型。
        const structureSpriteArt = structureSprite(structure);
        if (structureSpriteArt) {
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
    drawWorkerTool(ctx, unit, elapsed) {
        const mining = unit.state === 'gatherGold' || unit.state === 'quarry';
        const chopping = unit.state === 'chop' || unit.state === 'harvest';
        const active = mining || chopping;
        const wood = chopping || (!mining && unit.workKind === 'wood');
        const progress = Math.max(0, Math.min(1, unit.workProgress || 0));
        const swing = active ? Math.sin(elapsed * 10 + progress * Math.PI) * 0.32 : 0;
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
    allyRigState(unit, world) {
        const key = allyArtKey(unit);
        if (!unitRigReady(key)) return null;
        const elapsed = world ? world.elapsed || 0 : 0;
        const interval = Math.max(0.2, (Number(unit.interval) || 1) * (Number(unit.auraInterval) || 1));
        const remaining = Number(unit.cooldown);
        const progress = unit.state === 'attack' && Number.isFinite(remaining) ? this.attackProgress(remaining, interval) : -1;
        const moving = this.unitMoving('ally:' + (unit.id || unit.kind), unit, elapsed);
        const facing = unit.facing || {};
        return {
            elapsed: elapsed,
            foot: 3,
            hurt: unit.hurtTime > 0,
            action: progress >= 0 ? 'attack' : (moving ? 'walk' : 'idle'),
            progress: progress >= 0 ? progress : 0,
            dir: facing.x < 0 ? -1 : 1,
        };
    }
    drawAlly(ctx, unit, world) {
        if (!unit || !unit.alive) return;
        const hurt = unit.hurtTime > 0;
        ctx.save();
        ctx.translate(unit.x, unit.y);
        ellipse(ctx, 0, 3, 11, 4, 'rgba(20,38,44,.28)');
        const allySprite = unitSprite(allyArtKey(unit));
        // 分件骨骼优先：装配清单与图集都到位时按真实动作画各部件，否则继续贴单张静态图。
        const rigState = this.allyRigState(unit, world);
        const drewRig = Boolean(rigState) && drawUnitRig(ctx, allyArtKey(unit), rigState);
        if (drewRig || allySprite) {
            // 正式美术：工人背上的货与数字牌照旧叠在图上；涉水兵的水纹、医疗兵的治疗圈也照旧补画。
            if (unit.kind === 'worker') this.drawWorkerCargo(ctx, unit, world ? world.elapsed || 0 : 0);
            if (!drewRig) ctx.drawImage(allySprite.image, -allySprite.w / 2, allySprite.foot - allySprite.h, allySprite.w, allySprite.h);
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
            if (unit.carry > 0 && { gold: 1, wood: 1, stone: 1, food: 1 }[unit.carryKind]) {
                const text = ({ gold: '金', wood: '木', stone: '石', food: '粮' }[unit.carryKind] || '') + unit.carry;
                ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center';
                const width = ctx.measureText(text).width;
                ctx.fillStyle = 'rgba(18,35,42,.9)'; ctx.fillRect(-width / 2 - 4, -42, width + 8, 16);
                ctx.fillStyle = '#f3e7c8'; ctx.fillText(text, 0, -30);
            }
        } else if (unit.kind === 'shield') {
            polygon(ctx, [[-8, 0], [-7, -18], [7, -18], [8, 0]], '#7fa8c4', '#334d5d');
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
        } else if (unit.kind === 'rider') {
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
            if (structure.hp < structure.maxHp || structure.kind === 'keep' || structure.team === 'enemy') {
                this.drawBar(ctx, structure.x, baseY, width, structure.hp / structure.maxHp, structure.team === 'enemy' ? '#d98d84' : '#8fd9a4');
            }
            if (structure.kind === 'farm' && structure.initialFood > 0 && structure.foodRemaining < structure.initialFood) {
                this.drawBar(ctx, structure.x, baseY + 9, width, structure.foodRemaining / structure.initialFood, '#e0d27f');
            }
            // 中立点位（矿点、林场、关隘）被争夺时，场景里直接显示占领进度：我方推进是青色，我方占着但正在失守是红色。
            const capturable = structure.kind === 'mine' || structure.kind === 'lumberCamp' || structure.kind === 'pass';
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
    drawFog(ctx, world) {
        const fog = world.fog;
        if (!fog) return;
        const canvas = this.fogCanvas || (this.fogCanvas = document.createElement('canvas'));
        if (canvas.width !== fog.cols || canvas.height !== fog.rows) {
            canvas.width = fog.cols;
            canvas.height = fog.rows;
            this.fogImage = null;
        }
        const cctx = canvas.getContext('2d');
        // 复用同一张像素缓存：迷雾状态没变就不重填像素、不重传。
        if (!this.fogImage || this.fogImage.width !== fog.cols || this.fogImage.height !== fog.rows) {
            this.fogImage = cctx.createImageData(fog.cols, fog.rows);
            this.fogDrawnVersion = -2;
            this.fogDrawnState = null;
        }
        const version = fog.version === undefined ? -1 : fog.version;
        if (this.fogDrawnVersion !== version || this.fogDrawnState !== fog.state) {
            const data = this.fogImage.data;
            const state = fog.state;
            for (let i = 0; i < state.length; i++) {
                const offset = i * 4;
                const value = state[i];
                if (value === 2) { data[offset + 3] = 0; continue; }
                data[offset] = 8;
                data[offset + 1] = 16;
                data[offset + 2] = 22;
                data[offset + 3] = value === 1 ? 108 : 236;
            }
            cctx.putImageData(this.fogImage, 0, 0);
            this.fogDrawnVersion = version;
            this.fogDrawnState = fog.state;
        }
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(canvas, 0, 0, fog.cols * fog.cell, fog.rows * fog.cell);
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
            if (!entry) entry = pool[entryCount] = { node: null, enemy: null, structure: null, ally: null, officer: null, y: 0, order: 0 };
            entryCount++;
            entry.node = null; entry.enemy = null; entry.structure = null; entry.ally = null; entry.officer = null;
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
                const visual={id:o.id,x:o.x,y:o.y,facing:o.facing||{x:0,y:1},moving:o.moving,down:o.down,health:o.hp,maxHealth:o.maxHp,hurtTime:0,attack:null,recallRemaining:0};
                ctx.save();ctx.globalAlpha=o.down ? .5 : .85;drawCombatHero(ctx,visual,world.elapsed);ctx.restore();
                ctx.fillStyle='#e9d99f';ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText(o.down?'带队官 · 后撤 '+Math.max(0,Math.ceil(o.retreat||0))+'秒后回城复活':o.mode?(o.mode==='hold'?'带队官 · 守城':'带队官 · 跟随英雄'):o.role==='mobile'?'机动官':'守备官',o.x,o.y-70);return;
            }
            if(item.structure) {
                const s = item.structure, sw = s.w || 200, sh = s.h || 200;
                // 迷雾里还没探明的敌方建筑先不画，等英雄或部队看到再出现（己方与盟友建筑照常显示）。
                if (world.fog && s.team === 'enemy' && !fogSeen(world, s.x, s.y)) return;
                // 画在英雄前面的建筑只要盖住主角，就整座压成半透明。
                if (s.y >= heroSortY && coversHero(s.x - sw * 0.55, s.x + sw * 0.55, s.y - sh * 1.2, s.y + 12)) {
                    ctx.save(); ctx.globalAlpha *= HERO_OCCLUDER_ALPHA; this.drawStructure(ctx, s, world); ctx.restore(); return;
                }
                this.drawStructure(ctx,item.structure,world); return;
            }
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
            const x=w/2+((isPlayer?world.hero.x:t.x)-c.x)*c.scale;
            const y=h/2+((isPlayer?world.hero.y:t.y)-c.y)*c.scale-t.height*c.scale-10;
            if(x<0 || x>w || y<0 || y>h)return;
            const text=isPlayer?((world.hero.name||world.heroName||'铁卫·赫兰')+(world.hero.down?' · 倒地':'')):node.name;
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
