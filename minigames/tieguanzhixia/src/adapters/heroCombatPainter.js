import { campaignEnemyVisible } from '../systems/campaignOrders.js';
import { unitSprite, foeArtKey } from '../world/unitArt.js';
import { drawUnitRig, unitRigReady } from '../world/unitRig.js';
import { heroSprite, heroArtKey, heroRigKey, heroUsesIronCrownArt } from '../world/heroArt.js';
import { combatVfx } from '../world/combatVfx.js';
import { unitUpgradeTier } from '../config/shared/combat.js';
import { heroVisualCenter } from '../world/heroAnchor.js';

// 我方兵种在战场上的名字标签（工人不标，避免和运货读数叠在一起）。
const ALLY_KIND_LABEL={shield:'盾兵',archer:'弓手',rider:'游骑',wader:'涉水佣兵',medic:'医疗兵',flyer:'飞行兵',worker:'工人',bandit:'强盗步兵',crossbow:'弩手',boar:'野猪骑',spearman:'长枪兵',priest:'教士',catapult:'投石车',knight:'骑士',militia:'民兵',scout:'斥候',ram:'破城锤',engineer:'工程师'};
// 体型档位（仅美术缩放，碰撞半径/索敌/弹道不变）：普通兵种与野怪整体放大，精英再大一档，
// 设计稿五首领（leader）明显放大到比英雄还高一档。
const TROOP_ART_SCALE = 1.18;
const ELITE_ART_SCALE = 1.24;
const LEADER_ART_SCALE = 1.34;
function enemySizeMul(enemy) {
    if (enemy && enemy.leader) return LEADER_ART_SCALE;
    if (enemy && enemy.elite) return ELITE_ART_SCALE;
    return TROOP_ART_SCALE;
}
// 临时战斗工程表现；正式分件图片/骨骼仍由D23资源任务制作，不把这些形状当成成品。
function poly(ctx, points, fill, stroke='#314e61') {
    ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.closePath(); ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.3;ctx.stroke();
}
function oval(ctx,x,y,rx,ry,fill) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
/** 名称底板兼血条：黑底 + 按剩余生命从左染色（友军绿→黄→红）。 */
function drawUnitNamePlate(ctx, cx, top, text, ratio, options = {}) {
    const font = options.font || '600 10px sans-serif';
    const plateH = options.plateH || 15;
    const textColor = options.textColor || '#f4f8f4';
    const hostile = Boolean(options.hostile);
    ctx.font = font;
    const tw = ctx.measureText(text).width;
    const plateW = Math.max(30, tw + 8);
    const left = cx - plateW / 2;
    const r = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = 'rgba(0,0,0,.86)';
    ctx.fillRect(left, top, plateW, plateH);
    if (hostile) {
        ctx.fillStyle = r > 0.5 ? '#a8463c' : r > 0.25 ? '#c0863c' : '#d2664c';
    } else {
        ctx.fillStyle = r > 0.5 ? '#5fb87c' : r > 0.25 ? '#d9b64f' : '#cc5f52';
    }
    ctx.fillRect(left, top, plateW * r, plateH);
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 0.5, top + 0.5, plateW - 1, plateH - 1);
    ctx.fillStyle = textColor;
    ctx.fillText(text, cx, top + (plateH > 16 ? 12 : 11));
}

function arm(ctx,x,y,angle,shield,white) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    poly(ctx,[[-4,0],[4,0],[5,14],[-3,15]],white?'#fff5e0':'#86adc5');
    ctx.translate(0,14);
    poly(ctx,[[-3,0],[4,0],[4,12],[-3,12]],white?'#fff5e0':'#b9d5df');
    if(shield)poly(ctx,[[-9,-2],[9,-2],[8,16],[0,22],[-8,16]],white?'#fff6dd':'#407da6','#dfcb91');
    else {
        poly(ctx,[[1,7],[1,-26],[4,-31],[7,-26],[5,7]],'#e0e8e0','#66828f');
        ctx.fillStyle='#e5c77b';ctx.fillRect(-3,3,13,3);
    }
    ctx.restore();
}
// 战役远程英雄仍用轻量工程画法区分弓与法杖；不接入或改动菜单南北向动作检视。
function drawRangedHero(ctx, hero, elapsed) {
    const mage = hero.id === 'mage', white = hero.hurtTime > 0;
    const back = Math.abs(hero.facing.y) > Math.abs(hero.facing.x) && hero.facing.y < 0;
    const stride = hero.moving ? Math.sin(elapsed * 14) * 4 : 0;
    const bob = hero.moving ? Math.abs(Math.sin(elapsed * 14)) * 1.6 : Math.sin(elapsed * 2) * 0.4;
    const strike = hero.attack ? Math.sin(Math.min(1, hero.attack.elapsed / hero.attack.duration) * Math.PI) : 0;
    const cloth = white ? '#fff4e3' : mage ? '#855e9e' : '#568869';
    ctx.save(); ctx.translate(hero.x, hero.y);
    oval(ctx, 2, 3, 23, 8, 'rgba(26,45,51,.3)');
    if (hero.down) { ctx.translate(4, -6); ctx.rotate(1.3); }
    ctx.translate(0, bob);
    poly(ctx, [[-10,-35],[-18,-2],[15,-2],[10,-35]], mage ? '#473850' : '#304e42');
    ctx.fillStyle = '#314b48'; ctx.fillRect(-8,-10,6,12+stride); ctx.fillRect(3,-10,6,12-stride);
    poly(ctx, [[-10,-34],[9,-34],[12,-10],[-11,-10]], cloth);
    oval(ctx, 0, -43, 10, 11, white ? '#fff4e3' : '#d6bb98');
    poly(ctx, [[-12,-41],[-9,-55],[0,-60],[10,-53],[13,-41],[5,-48],[-4,-48]], cloth);
    if (!back) { ctx.fillStyle = '#31434c'; ctx.fillRect(-5,-44,3,3); ctx.fillRect(3,-44,3,3); }
    // 武器按逻辑朝向持握，不把弓手/术士继续画成持盾铁卫。
    ctx.save(); ctx.translate(hero.facing.x * 15, -27 + hero.facing.y * 9);
    ctx.rotate(Math.atan2(hero.facing.y, hero.facing.x));
    ctx.strokeStyle = white ? '#fff4e3' : '#d6bb98'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(3 + strike * 3, 0); ctx.stroke();
    ctx.lineWidth = 3;
    if (mage) {
        ctx.strokeStyle = '#ccaa7d'; ctx.beginPath(); ctx.moveTo(4,-22); ctx.lineTo(4,19); ctx.stroke();
        oval(ctx, 4, -24, 6 + strike * 2, 6 + strike * 2, white ? '#fff5df' : '#f5a276');
    } else {
        ctx.strokeStyle = '#e0c28a'; ctx.beginPath(); ctx.moveTo(0,-20); ctx.quadraticCurveTo(21,0,0,20); ctx.stroke();
        ctx.strokeStyle = '#d5edc2'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0,-20); ctx.lineTo(-6*strike,0); ctx.lineTo(0,20); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-8-strike*5,0); ctx.lineTo(23,0); ctx.stroke();
    }
    ctx.restore();
    if (hero.recallRemaining > 0) { ctx.strokeStyle = '#a8e2d8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0,2,27,10,0,0,Math.PI*2); ctx.stroke(); }
    ctx.restore();
}
// 英雄分件动作：攻击进度取 hero.attack 的已过时间（0—1），走动直接用玩法维护的 moving，朝向只左右镜像。
const HERO_RIG_FOOT = { guard: 6, ranger: 5, mage: 5 };
const HERO_RIG_WALK_PERIOD = 0.42;
function heroRigState(hero, heroId, elapsed, dir) {
    const attack = hero.attack;
    const progress = attack && attack.duration > 0 ? Math.min(1, Math.max(0, attack.elapsed / attack.duration)) : -1;
    return {
        elapsed: elapsed,
        foot: HERO_RIG_FOOT[heroId] || 5,
        hurt: hero.hurtTime > 0,
        action: progress >= 0 ? 'attack' : (hero.moving ? 'walk' : 'idle'),
        progress: progress >= 0 ? progress : 0,
        dir: dir,
        walkPeriod: HERO_RIG_WALK_PERIOD,
    };
}
// 有正式英雄图就直接贴图：朝右画、面向左时镜像；受击叠亮光、倒地旋转、出手前冲，影子和回城圈照旧补画。
// 分件装配到位时改画分部件骸骼（待机/行走/攻击），缺件或倒地时继续贴单张图。
function drawHeroSprite(ctx, hero, elapsed) {
    const heroId = hero && hero.id ? String(hero.id) : 'guard';
    const sprite = heroSprite(heroArtKey(hero));
    const dir = hero.facing && hero.facing.x < 0 ? -1 : 1;
    // 骨骼键按阵营归属：装配清单到位时画分件动作，否则继续贴静态单图。
    const rigKey = heroRigKey(hero);
    const rig = rigKey && !hero.down && unitRigReady(rigKey) ? heroRigState(hero, heroId, elapsed, dir) : null;
    if (rig && sprite) rig.foot = sprite.foot;
    if (!sprite && !rig) return false;
    const white = hero.hurtTime > 0;
    const stealthOn = hero.stealthActive && !hero.stealthRevealed;
    ctx.save();
    if (stealthOn) ctx.globalAlpha = 0.42;
    ctx.translate(hero.x, hero.y);
    oval(ctx, 2, 3, 23, 8, 'rgba(26,45,51,.3)');
    const drewRig = Boolean(rig) && drawUnitRig(ctx, rigKey, rig);
    if (!drewRig) {
        const bob = hero.moving ? Math.abs(Math.sin(elapsed * 14)) * 1.6 : Math.sin(elapsed * 2) * 0.4;
        const lunge = hero.attack ? Math.sin(Math.min(1, hero.attack.elapsed / hero.attack.duration) * Math.PI) * 6 : 0;
        if (hero.down) { ctx.translate(4, -6); ctx.rotate(1.3); }
        ctx.translate(0, bob);
        ctx.save(); ctx.scale(dir, 1); ctx.translate(lunge, 0);
        const passes = white ? 2 : 1;
        for (let pass = 0; pass < passes; pass++) {
            ctx.save();
            if (pass) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .55; }
            ctx.drawImage(sprite.image, -sprite.w / 2, sprite.foot - sprite.h, sprite.w, sprite.h);
            ctx.restore();
        }
        ctx.restore();
    }
    if (hero.recallRemaining > 0) {
        ctx.strokeStyle = '#a8e2d8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 2, 27, 10, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (hero.rooted) {
        ctx.strokeStyle = 'rgba(88,168,96,.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
    return true;
}
export function drawCombatHero(ctx,hero,elapsed) {
    if (drawHeroSprite(ctx, hero, elapsed)) return;
    const ironCrownHero = heroUsesIronCrownArt(hero);
    // 只有铁冠英雄按 id 走弓/法/枪骑的人族造型；新族英雄同名也不套用人族分支。
    if (ironCrownHero && (hero.id === 'ranger' || hero.id === 'mage')) { drawRangedHero(ctx, hero, elapsed); return; }
    const back=Math.abs(hero.facing.y)>Math.abs(hero.facing.x)&&hero.facing.y<0;
    const side=Math.abs(hero.facing.x)>Math.abs(hero.facing.y);
    const stride=hero.moving?Math.sin(elapsed*14)*4:0;
    const bob=hero.moving?Math.abs(Math.sin(elapsed*14))*1.6:Math.sin(elapsed*2)*0.4;
    const attack=hero.attack;
    const strike=attack?Math.sin(Math.min(1,attack.elapsed/attack.duration)*Math.PI):0;
    const white=hero.hurtTime>0;
    // 枪骑（卡池英雄）没有专属图片时：金棕披风 + 长枪，和铁卫的蓝白配色分开。
    const lancer=ironCrownHero&&hero.id==='lancer';
    // 新族缺正式美术时用阵营 palette 走程序化兜底，不再静默画成铁冠蓝白配色。
    const palette = hero.palette && typeof hero.palette === 'object' ? hero.palette : null;
    const foreign = !ironCrownHero;
    const primary = foreign && palette && palette.primary ? String(palette.primary) : '';
    const banner = foreign && palette && palette.banner ? String(palette.banner) : '';
    const cloak=foreign?(primary||'#55616c'):(lancer?'#7a4f1f':'#2e6689');
    const cloth=foreign?(banner||'#93a2ab'):(lancer?'#c99247':'#a7ccdc');
    const clothBack=foreign?(primary||'#434d56'):(lancer?'#9a6b2c':'#5d8ea9');
    const clothDark=foreign?(primary||'#3a444c'):(lancer?'#8d6226':'#5b88a5');
    const helm=foreign?'#d9d3c2':(lancer?'#f0d79a':'#dce9e5');
    ctx.save();ctx.translate(hero.x,hero.y);
    oval(ctx,2,3,23,8,'rgba(26,45,51,.3)');
    if(hero.down){ctx.translate(4,-6);ctx.rotate(1.3);}
    ctx.translate(0,bob);
    poly(ctx,[[-11,-35],[-17,-3],[9,-7],[15,-33]],cloak);
    ctx.fillStyle='#314b5d';ctx.fillRect(-9,-10,7,12+stride);ctx.fillRect(3,-10,7,12-stride);
    const right=back?-1:1;
    // 前后遮挡按朝向切换，照明不整体镜像；只表现工程动作，不伪造正式四朝向图片。
    arm(ctx,right*12,-33,-right*(0.15+strike*1.35),false,white);
    poly(ctx,[[-11,-35],[10,-35],[13,-12],[-10,-11]],white?'#fff4e3':back?clothBack:cloth);
    poly(ctx,[[0,-35],[10,-35],[13,-12],[1,-12]],white?'#ffead2':clothDark);
    oval(ctx,side?hero.facing.x*2:0,-43,11,12,white?'#fff4e3':'#b7d1dc');
    poly(ctx,[[-12,-45],[-4,-56],[8,-55],[13,-44],[5,-41],[-12,-42]],white?'#fff9e8':helm);
    if(!back){ctx.fillStyle='#304c62';ctx.fillRect(side?(hero.facing.x>0?0:-10):-9,-43,side?10:18,4);}
    poly(ctx,[[0,-55],[0,-62],[10,-60],[8,-55]],'#e3c478');
    arm(ctx,-right*15,-31,right*(hero.stanceRemaining>0?0.5:0.12+stride*0.025),true,white);
    if(lancer){
        const tip=right*(15+strike*12);
        ctx.strokeStyle=white?'#fff4e3':'#d8c48e';ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(tip,-6);ctx.lineTo(tip,-74);ctx.stroke();
        ctx.fillStyle=white?'#fff9e8':'#f4e6c0';
        ctx.beginPath();ctx.moveTo(tip,-82);ctx.lineTo(tip-4,-70);ctx.lineTo(tip+4,-70);ctx.closePath();ctx.fill();
    }
    if(hero.recallRemaining>0){ctx.strokeStyle='#a8e2d8';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,2,27,10,0,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
}
// 单张特效贴图在单位身前的叠放：hit 受击爆点偏实，attack 出手挥弧偏透。
function drawVfxArt(ctx, art, size, alpha) {
    if (!art) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(art, -size / 2, -size * 0.72, size, size);
    ctx.restore();
}
// 中立野怪自身：出手叠 attackFx 挥弧（攻击自身特效），受击叠 hitFx 爆点（命中身上特效）；两层各自独立，可同时存在。
function neutralFxOverlay(ctx, enemy) {
    if (!enemy.neutral) return;
    const size = (enemy.radius || 12) * 3.4 * enemySizeMul(enemy);
    if (enemy.hurtTime > 0 && enemy.hitFx) drawVfxArt(ctx, combatVfx(enemy.hitFx), size, 0.8);
    if (enemy.attack && enemy.attackFx) drawVfxArt(ctx, combatVfx(enemy.attackFx), size, 0.6);
}
// 敌方小兵分件动作：攻击取冷却刚重置那一下，行走取真实位移（只读，不改任何战斗状态）。
const ENEMY_ATTACK_ANIM = 0.5;
const enemyMotionTable = typeof Map === 'function' ? new Map() : null;
function enemyMoving(enemy, elapsed) {
    if (!enemyMotionTable) return enemy.mode === 'chase' || enemy.mode === 'return';
    const key = enemy.id || enemy;
    const last = enemyMotionTable.get(key);
    const record = last || { x: enemy.x, y: enemy.y, t: elapsed, until: -1 };
    if (last) {
        const dt = elapsed - last.t;
        if (dt > 0.0005) {
            const speed = Math.sqrt((enemy.x - last.x) * (enemy.x - last.x) + (enemy.y - last.y) * (enemy.y - last.y)) / dt;
            if (speed > 6) record.until = elapsed + 0.12;
        }
        record.x = enemy.x; record.y = enemy.y; record.t = elapsed;
    }
    enemyMotionTable.set(key, record);
    return elapsed < record.until;
}
function enemyRigState(enemy, elapsed, moving) {
    if (!unitRigReady(foeArtKey(enemy))) return null;
    const interval = Math.max(0.2, Number(enemy.attackInterval) || 1);
    const remaining = Number(enemy.attackCooldown);
    let progress = -1;
    if (Number.isFinite(remaining)) {
        const since = interval - remaining;
        if (since >= 0 && since <= ENEMY_ATTACK_ANIM) progress = since / ENEMY_ATTACK_ANIM;
    }
    const facing = enemy.facing || {};
    return {
        elapsed: elapsed,
        foot: 3,
        hurt: enemy.hurtTime > 0,
        action: progress >= 0 ? 'attack' : ((moving || enemyMoving(enemy, elapsed)) ? 'walk' : 'idle'),
        progress: progress >= 0 ? progress : 0,
        dir: facing.x < 0 ? -1 : 1,
    };
}
export function drawCombatEnemy(ctx,enemy,elapsed) {
    if(!enemy.alive && enemy.hurtTime<=0)return;
    const r=enemy.radius, scale=r/18;
    const sizeMul=enemySizeMul(enemy);
    const moving=enemy.mode==='chase'||enemy.mode==='return';
    const stride=moving?Math.sin(elapsed*15+enemy.homeX)*3:0;
    const white=enemy.hurtTime>0;
    ctx.save();ctx.translate(enemy.x,enemy.y);
    oval(ctx,1,3,(r+4)*sizeMul,(r*.35)*sizeMul,'rgba(35,47,43,.28)');
    // 首领/精英脚下光环：首领金环、精英青环；护盾套一层淡青环。
    if (enemy.leader || enemy.boss || enemy.elite) {
        const ring = (r + 6) * sizeMul;
        ctx.beginPath();
        ctx.ellipse(0, 3, ring, ring * 0.35, 0, 0, Math.PI * 2);
        ctx.strokeStyle = (enemy.boss || enemy.leader) ? 'rgba(224,178,74,.75)' : 'rgba(120,180,210,.7)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    if (enemy.shield > 0) {
        const shieldRing = (r + 9) * sizeMul;
        ctx.beginPath();
        ctx.ellipse(0, 0, shieldRing, shieldRing, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(120,220,220,.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
    ctx.scale(scale*sizeMul,scale*sizeMul);
    if(!enemy.alive){ctx.globalAlpha=.5;ctx.rotate(1.2);}
    const dir=enemy.facing.x<0?-1:1;
    // 出手前扑：攻击进度走半个正弦波，身体朝面向方向前倾一小段；无出手时为 0。
    const attackProgress=enemy.attack?Math.min(1,enemy.attack.elapsed/enemy.attack.duration):-1;
    const strike=attackProgress>=0?Math.sin(attackProgress*Math.PI):0;
    // 有正式美术的兵种直接贴图：朝右画、面向左时镜像；受击时叠一层亮光代替整身泛白。
    const sprite=unitSprite(foeArtKey(enemy));
    // 分件骨骼优先：装配清单与图集到位时按真实动作画部件，缺件时仍贴单张静态图。
    const rigState=enemyRigState(enemy,elapsed,moving);
    if(rigState&&drawUnitRig(ctx,foeArtKey(enemy),rigState)){
        if(enemy.attack){ctx.strokeStyle='#f09a7c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-15,26,0,Math.PI*2*Math.min(1,enemy.attack.elapsed/enemy.attack.windup));ctx.stroke();}
        if(enemy.stunRemaining>0){ctx.fillStyle='#f3db82';for(let i=0;i<3;i++){const a=elapsed*4+i*Math.PI*2/3;ctx.fillRect(Math.cos(a)*15-2,-54+Math.sin(a)*4,4,4);}}
        neutralFxOverlay(ctx,enemy);
        ctx.restore();
        return;
    }
    if(sprite){
        ctx.save();
        ctx.translate(dir*strike*6,-strike*2);
        const passes=white?2:1;
        for(let pass=0;pass<passes;pass++){
            ctx.save();
            if(pass){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.55;}
            ctx.scale(dir,1);
            ctx.drawImage(sprite.image,-sprite.w/2,sprite.foot-sprite.h,sprite.w,sprite.h);
            ctx.restore();
        }
        ctx.restore();
        if(enemy.attack){ctx.strokeStyle='#f09a7c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-15,26,0,Math.PI*2*Math.min(1,enemy.attack.elapsed/enemy.attack.windup));ctx.stroke();}
        if(enemy.stunRemaining>0){ctx.fillStyle='#f3db82';for(let i=0;i<3;i++){const a=elapsed*4+i*Math.PI*2/3;ctx.fillRect(Math.cos(a)*15-2,-54+Math.sin(a)*4,4,4);}}
        neutralFxOverlay(ctx,enemy);
        ctx.restore();
        return;
    }
    // 兵种外观：步卒褐甲、弓手绿衣带弓、重卒灰甲扛大棒，一眼能分出打的是哪种敌人。
    const kind=enemy.kind||'grunt';
    const bodyColor=kind==='archer'?'#7d9c74':kind==='brute'?'#767b88':kind==='medic'?'#dfe9d8':kind==='flyer'?'#7fb6d4':'#8b6455';
    const bodyEdge=kind==='archer'?'#3f5237':kind==='brute'?'#3c3f49':kind==='medic'?'#5f7f68':kind==='flyer'?'#2f5468':'#563f3b';
    const hoodColor=kind==='archer'?'#96b48c':kind==='brute'?'#8f96a3':kind==='medic'?'#eef4e4':kind==='flyer'?'#dbe9f2':'#a3765f';
    ctx.translate(dir*strike*5,-strike*2);
    ctx.fillStyle='#4e4943';ctx.fillRect(-12,-5,5,8+stride);ctx.fillRect(7,-5,5,8-stride);
    poly(ctx,[[-17,-18],[-9,-31],[9,-30],[18,-16],[11,-4],[-12,-5]],white?'#fff3dd':bodyColor,bodyEdge);
    ctx.save();ctx.translate(dir*11,-24);
    poly(ctx,[[-11,-7],[-9,-21],[-1,-15],[7,-21],[11,-6],[7,9],[-8,9]],white?'#fff3dd':hoodColor,bodyEdge);
    ctx.fillStyle='#f1c46c';ctx.fillRect(dir>0?4:-8,-5,4,3);
    ctx.restore();
    if(kind==='medic'){
        // 敌医疗兵胸前红十字，一眼能认出是奶妈，优先集火。
        ctx.fillStyle='#c9453c';ctx.fillRect(-2,-23,4,12);ctx.fillRect(-7,-19,14,4);
    } else if(kind==='flyer'){
        // 敌飞行兵展开双翼，飘在地面阴影上方。
        ctx.fillStyle='rgba(214,236,248,.92)';ctx.strokeStyle='#4d7186';ctx.lineWidth=2;
        for(const side of [-1,1]){
            ctx.beginPath();ctx.moveTo(side*9,-26);ctx.quadraticCurveTo(side*32,-40,side*22,-12);ctx.closePath();ctx.fill();ctx.stroke();
        }
    } else if(kind==='archer'){
        ctx.strokeStyle='#d9c58a';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(dir*16,-18,12,dir>0?-1.15:Math.PI-1.15,dir>0?1.15:Math.PI+1.15);ctx.stroke();
    } else if(kind==='brute'){
        ctx.strokeStyle='#5d4a30';ctx.lineWidth=6;
        ctx.beginPath();ctx.moveTo(dir*12,-8);ctx.lineTo(dir*27,-30);ctx.stroke();
    }
    if(enemy.attack){ctx.strokeStyle='#f09a7c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-15,26,0,Math.PI*2*Math.min(1,enemy.attack.elapsed/enemy.attack.windup));ctx.stroke();}
    if(enemy.stunRemaining>0){ctx.fillStyle='#f3db82';for(let i=0;i<3;i++){const a=elapsed*4+i*Math.PI*2/3;ctx.fillRect(Math.cos(a)*15-2,-54+Math.sin(a)*4,4,4);}}
    ctx.restore();
}
export function drawCombatEffects(ctx,effects) {
    effects.forEach(e=>{
        const ratio=Math.max(0,e.life/e.duration),p=1-ratio;
        ctx.save();ctx.translate(e.x,e.y);ctx.globalAlpha=ratio;ctx.lineWidth=3;
        if(e.kind==='neutral-hit'){
            // 命中目标身上的爆点：由出手方挂到被打的英雄/士兵位置，随 life 淡出。
            const art = e.vfx ? combatVfx(e.vfx) : null;
            const size = e.size || 44;
            if (art) { ctx.globalAlpha *= 0.85; ctx.drawImage(art, -size / 2, -size * 0.72, size, size); }
        }else if(e.kind==='attack'&&(e.heroId==='ranger'||e.heroId==='mage')){
            const mage=e.heroId==='mage',dx=e.targetX-e.x,dy=e.targetY-e.y;
            ctx.strokeStyle=mage?'#e9a284':'#d9efb7';ctx.lineWidth=mage?3:2;
            ctx.beginPath();ctx.moveTo(0,-20);ctx.lineTo(dx*p,dy*p-20);ctx.stroke();
            oval(ctx,dx*p,dy*p-20,mage?5:2,mage?5:2,mage?'#ffc08a':'#eef9d6');
        }else if(e.kind==='attack'||e.kind==='enemy-attack'){
            const a=Math.atan2(e.facingY||0,e.facingX||1);
            ctx.strokeStyle=e.kind==='attack'?'#f0dc9d':'#e49880';ctx.beginPath();ctx.arc(0,-8,45+p*18,a-0.9+p,a+0.3+p);ctx.stroke();
        }else if(e.kind==='shield'){
            const a=Math.atan2(e.facingY,e.facingX),r=e.range*(.5+p*.5),half=e.arcDegrees*Math.PI/360;
            ctx.fillStyle='rgba(184,224,243,.28)';ctx.strokeStyle='#cfedfa';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,a-half,a+half);ctx.closePath();ctx.fill();ctx.stroke();
        }else if(e.kind==='piercing-arrow'){
            ctx.rotate(Math.atan2(e.facingY,e.facingX));
            ctx.fillStyle='rgba(179,226,147,.16)';ctx.fillRect(0,-e.halfWidth,e.range,e.halfWidth*2);
            ctx.strokeStyle='#c7ed9f';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(e.range,0);ctx.stroke();
            const tip=e.range*Math.min(1,p*2);
            ctx.strokeStyle='#f0fbd7';ctx.beginPath();ctx.moveTo(Math.max(0,tip-55),0);ctx.lineTo(tip,0);ctx.stroke();
            poly(ctx,[[tip,0],[Math.max(0,tip-14),-6],[Math.max(0,tip-10),0],[Math.max(0,tip-14),6]],'#eef9d0','#b8e48a');
        }else if(e.kind==='ash-curse'){
            ctx.fillStyle='rgba(228,116,73,.22)';ctx.strokeStyle='#f0ad78';
            ctx.beginPath();ctx.arc(0,0,e.radius,0,Math.PI*2);ctx.fill();ctx.stroke();
            ctx.beginPath();ctx.arc(0,0,e.radius*(.2+p*.8),0,Math.PI*2);ctx.stroke();
            for(let i=0;i<7;i++){const a=i*Math.PI*2/7+p*.7,r=e.radius*(.25+p*.65);oval(ctx,Math.cos(a)*r,Math.sin(a)*r-10-p*15,3,7,'#ffd29b');}
        }else if(e.kind==='ash-fizzle'){
            ctx.strokeStyle='#cd94be';ctx.beginPath();ctx.arc(0,-20,8+p*15,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='iron-quake'){
            const r=(e.radius||200)*(.55+p*.45);
            const art=combatVfx('quake');
            if(art){
                const size=(e.radius||200)*2.3;
                ctx.save();ctx.globalAlpha*=0.9;
                ctx.drawImage(art,-size/2,-size*0.62,size,size);
                ctx.restore();
            }
            ctx.strokeStyle='rgba(244,222,160,.8)';ctx.lineWidth=4;
            ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='thorn-trap'){
            const r=e.radius||130;
            const art=combatVfx('trap');
            if(art){
                const size=r*2.3;
                ctx.save();ctx.globalAlpha*=0.8;
                ctx.drawImage(art,-size/2,-size*0.72,size,size);
                ctx.restore();
            }
            ctx.strokeStyle='rgba(154,216,124,.75)';ctx.lineWidth=3;
            ctx.beginPath();ctx.ellipse(0,0,r*(.82+p*.18),r*(.5+p*.12),0,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='flame-storm'){
            const r=e.radius||140;
            const art=combatVfx('flame');
            if(art){
                const size=r*2.2;
                ctx.save();ctx.globalAlpha*=0.88;
                ctx.drawImage(art,-size/2,-size*0.78,size,size);
                ctx.restore();
            }
            ctx.strokeStyle='rgba(248,154,84,.78)';ctx.lineWidth=4;
            ctx.beginPath();ctx.ellipse(0,0,r*(.85+p*.15),r*(.52+p*.12),0,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='lancer-charge'){
            const dx=(e.endX||e.x)-e.x,dy=(e.endY||e.y)-e.y,dist=Math.hypot(dx,dy)||1,angle=Math.atan2(dy,dx);
            const travel=Math.min(1,p*1.25);
            ctx.save();ctx.rotate(angle);
            ctx.strokeStyle='rgba(246,230,174,.7)';ctx.lineWidth=Math.max(8,(e.width||64)*.22);
            ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(dist*travel,0);ctx.stroke();
            const art=combatVfx('charge');
            if(art){
                const size=Math.max(70,dist*.6);
                ctx.globalAlpha*=0.85;
                ctx.drawImage(art,dist*travel-size*.65,-size/2,size,size);
            }
            ctx.restore();
        }else if(e.kind==='lancer-sweep'){
            const r=(e.radius||175)*(.5+p*.5);
            const art=combatVfx('sweep');
            if(art){
                const size=(e.radius||175)*2.2;
                ctx.save();ctx.globalAlpha*=0.85;
                ctx.drawImage(art,-size/2,-size*.62,size,size);
                ctx.restore();
            }
            ctx.strokeStyle='rgba(244,224,158,.82)';ctx.lineWidth=5;
            ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='lancer-fizzle'){
            ctx.strokeStyle='#d9cba0';ctx.beginPath();ctx.arc(0,-16,8+p*12,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='guard-stance'){
            const r=e.radius||190;
            const art=combatVfx('guard');
            if(art){
                const size=r*2.1;
                ctx.save();ctx.globalAlpha*=0.85;
                ctx.drawImage(art,-size/2,-size/2-12,size,size);
                ctx.restore();
            }else{
                ctx.fillStyle='rgba(143,198,242,.12)';ctx.strokeStyle='#bfe4fa';
                ctx.beginPath();ctx.arc(0,0,r*(.35+p*.65),0,Math.PI*2);ctx.fill();ctx.stroke();
                ctx.strokeStyle='#e8ddab';ctx.lineWidth=2;
                ctx.beginPath();ctx.arc(0,0,26+p*10,Math.PI*1.1,Math.PI*1.9);ctx.stroke();
            }
        }else if(e.kind==='volley-shot'){
            const dx=(e.targetX||0)-e.x,dy=(e.targetY||0)-e.y;
            const art=combatVfx('volley');
            if(art){
                const angle=Math.atan2(dy,dx),dist=Math.hypot(dx,dy)||1;
                const travel=Math.min(1,p*1.15),size=56;
                for(let i=0;i<3;i++){
                    const t=Math.max(0,Math.min(1,travel-i*.1));
                    const px=dx*t-Math.sin(angle)*(i-1)*6,py=dy*t+Math.cos(angle)*(i-1)*6-18;
                    ctx.save();ctx.translate(px,py);ctx.rotate(angle);
                    ctx.globalAlpha*=Math.max(0,1-i*.15);
                    ctx.drawImage(art,-size/2,-size/2,size,size);
                    ctx.restore();
                }
            }else{
                ctx.strokeStyle='#eef9d6';ctx.lineWidth=2;
                for(let i=0;i<3;i++){
                    const off=(i-1)*5,ox=dx*(.2+i*.12),oy=dy*(.2+i*.12);
                    ctx.beginPath();ctx.moveTo(ox+off,oy-18+off);ctx.lineTo(ox+dx*.18+off,oy+dy*.18-18+off);ctx.stroke();
                }
            }
        }else if(e.kind==='volley-fizzle'){
            ctx.strokeStyle='#c7ed9f';ctx.beginPath();ctx.arc(0,-20,8+p*16,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='heal-pulse'){
            const r=e.radius||210;
            const art=combatVfx('heal');
            if(art){
                const size=r*1.6;
                ctx.save();ctx.globalAlpha*=0.85;
                ctx.drawImage(art,-size/2,-size*0.914,size,size);
                ctx.restore();
            }else{
                ctx.fillStyle='rgba(159,240,180,.10)';ctx.strokeStyle='#9ff0b4';ctx.lineWidth=3;
                ctx.beginPath();ctx.arc(0,0,r*(.3+p*.7),0,Math.PI*2);ctx.fill();ctx.stroke();
            }
        }else if(e.kind==='neutral-zone'){
            const r=e.radius;
            if(e.zone==='knockback'){
                const a=Math.atan2(e.facingY||0,e.facingX||1),half=(e.arc||Math.PI/2)/2;
                ctx.fillStyle='rgba(138,143,154,.22)';ctx.strokeStyle='rgba(170,176,188,.8)';ctx.lineWidth=3;
                ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,a-half,a+half);ctx.closePath();ctx.fill();ctx.stroke();
            }else{
                const poison=e.zone==='dot';
                ctx.fillStyle=poison?'rgba(110,143,78,.28)':'rgba(126,158,106,.22)';
                ctx.strokeStyle=poison?'rgba(125,156,84,.8)':'rgba(143,174,106,.75)';ctx.lineWidth=3;
                ctx.beginPath();ctx.ellipse(0,0,r*(.82+p*.18),r*(.5+p*.12),0,0,Math.PI*2);ctx.fill();ctx.stroke();
                ctx.beginPath();ctx.ellipse(0,0,r*(.4+p*.5),r*(.24+p*.3),0,0,Math.PI*2);ctx.stroke();
            }
        }else if(e.kind.indexOf('recall')===0||e.kind==='revive'){
            ctx.strokeStyle='#b3e4cd';ctx.beginPath();ctx.ellipse(0,0,25+p*18,10+p*7,0,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='heal'){
            ctx.strokeStyle='#9ff0b4';ctx.beginPath();ctx.arc(0,-18,10+p*16,0,Math.PI*2);ctx.stroke();
            ctx.beginPath();ctx.moveTo(0,-26-p*10);ctx.lineTo(0,-10-p*10);ctx.moveTo(-8,-18-p*10);ctx.lineTo(8,-18-p*10);ctx.stroke();
        }else if(e.damage>0||e.kind==='enemy-death'){
            ctx.strokeStyle=e.kind==='hurt'?'#eeb39e':e.kind==='arrow-hit'?'#d7efb2':e.kind==='ash-hit'?'#f4aa83':e.kind==='skill-hit'?'#ffd98c':'#f2dea4';
            for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.beginPath();ctx.moveTo(Math.cos(a)*6,-17+Math.sin(a)*6);ctx.lineTo(Math.cos(a)*(12+p*20),-17+Math.sin(a)*(12+p*20));ctx.stroke();}
        }
        ctx.restore();
    });
}
// 技能瞄准预览：独立于 world.effects（不占 48 个特效上限、不参与伤害/冷却），在屏幕空间按相机投影绘制。
// 扇形/直线/圆/目标圈沿用已有效果的配色；heroCombat 只负责 world.hero.aim 的判定，这里只读不写。
export function drawSkillAimOverlay(ctx,world,camera,width,height) {
    const hero=world&&world.hero,aim=hero&&hero.aim;
    if(!aim||!aim.mode)return;
    const project=(x,y)=>({x:width/2+(x-camera.x)*camera.scale,y:height/2+(y-camera.y)*camera.scale});
    const scale=camera.scale||1;
    const hp=project(hero.x,hero.y);
    const ang=Math.atan2(aim.dir&&aim.dir.y||0,aim.dir&&aim.dir.x||1);
    const dashed=[8,6];
    ctx.save();
    ctx.lineJoin='round';ctx.textAlign='center';
    ctx.setLineDash(dashed);
    ctx.lineWidth=2;
    // 落点/自动锁类先画一圈射程参考，拖动/辅助落点不会越界。
    if((aim.mode==='target'||aim.mode==='point')&&aim.range>0){
        ctx.strokeStyle='rgba(238,244,220,.16)';ctx.lineWidth=1;ctx.setLineDash([4,8]);
        ctx.beginPath();ctx.arc(hp.x,hp.y,aim.range*scale,0,Math.PI*2);ctx.stroke();
        ctx.setLineDash(dashed);ctx.lineWidth=2;
    }
    if(aim.mode==='dir'){
        const color=aim.kind==='shield'?'#cfedfa':aim.kind==='piercing-arrow'?'#c7ed9f':'#f6e6ae';
        const fill=aim.kind==='shield'?'rgba(184,224,243,.16)':aim.kind==='piercing-arrow'?'rgba(179,226,147,.13)':'rgba(246,230,174,.13)';
        if(aim.kind==='shield'){
            const half=(aim.arcDegrees||120)*Math.PI/360,r=aim.range*scale;
            ctx.beginPath();ctx.moveTo(hp.x,hp.y);ctx.arc(hp.x,hp.y,r,ang-half,ang+half);ctx.closePath();
            ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=color;ctx.stroke();
        }else{
            const len=(aim.reach||aim.range)*scale,halfW=Math.max(2,(aim.halfWidth||0)*scale);
            ctx.save();ctx.translate(hp.x,hp.y);ctx.rotate(ang);
            ctx.fillStyle=fill;ctx.fillRect(0,-halfW,len,halfW*2);
            ctx.strokeStyle=color;ctx.strokeRect(0,-halfW,len,halfW*2);
            ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len,0);ctx.stroke();
            ctx.beginPath();ctx.moveTo(len,0);ctx.lineTo(len-11,-6);ctx.lineTo(len-11,6);ctx.closePath();ctx.fillStyle=color;ctx.fill();
            ctx.restore();
        }
        const end=project(aim.point.x,aim.point.y);
        ctx.setLineDash([]);ctx.strokeStyle=color;ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(end.x,end.y,6,0,Math.PI*2);ctx.stroke();
        ctx.beginPath();ctx.moveTo(end.x-10,end.y);ctx.lineTo(end.x+10,end.y);ctx.moveTo(end.x,end.y-10);ctx.lineTo(end.x,end.y+10);ctx.stroke();
    }else if(aim.mode==='self'){
        const r=(aim.radius||0)*scale;
        ctx.strokeStyle='rgba(244,224,158,.85)';ctx.fillStyle='rgba(244,224,158,.10)';
        ctx.beginPath();ctx.arc(hp.x,hp.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
    }else if(aim.mode==='point'){
        const p=project(aim.point.x,aim.point.y),r=(aim.radius||0)*scale;
        ctx.strokeStyle='rgba(154,216,124,.9)';ctx.fillStyle='rgba(154,216,124,.14)';
        ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.setLineDash([]);ctx.strokeStyle='rgba(238,244,220,.55)';ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(hp.x,hp.y);ctx.lineTo(p.x,p.y);ctx.stroke();
        ctx.strokeStyle='rgba(238,244,220,.9)';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(p.x-9,p.y);ctx.lineTo(p.x+9,p.y);ctx.moveTo(p.x,p.y-9);ctx.lineTo(p.x,p.y+9);ctx.stroke();
    }else if(aim.mode==='target'){
        if(aim.targetId){
            const p=project(aim.point.x,aim.point.y);
            ctx.setLineDash([]);ctx.strokeStyle='rgba(238,244,220,.5)';ctx.lineWidth=1.5;
            ctx.beginPath();ctx.moveTo(hp.x,hp.y);ctx.lineTo(p.x,p.y);ctx.stroke();
            if(aim.kind==='ash-curse'&&aim.radius>0){
                const r=aim.radius*scale;
                ctx.strokeStyle='rgba(240,173,120,.85)';ctx.fillStyle='rgba(228,116,73,.14)';
                ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
            }
            ctx.strokeStyle='#f0d48a';ctx.lineWidth=2.5;
            ctx.beginPath();ctx.arc(p.x,p.y,22,0,Math.PI*2);ctx.stroke();
            ctx.beginPath();ctx.moveTo(p.x-30,p.y);ctx.lineTo(p.x-16,p.y);ctx.moveTo(p.x+16,p.y);ctx.lineTo(p.x+30,p.y);
            ctx.moveTo(p.x,p.y-30);ctx.lineTo(p.x,p.y-16);ctx.moveTo(p.x,p.y+16);ctx.lineTo(p.x,p.y+30);ctx.stroke();
            ctx.beginPath();ctx.moveTo(p.x-10,p.y-10);ctx.lineTo(p.x+10,p.y+10);ctx.moveTo(p.x+10,p.y-10);ctx.lineTo(p.x-10,p.y+10);ctx.strokeStyle='rgba(240,212,138,.55)';ctx.lineWidth=1.5;ctx.stroke();
        }
    }
    // 操作提示：悬在英雄上方，触屏也能看到“松开释放 / Esc 取消”。
    ctx.setLineDash([]);
    ctx.font='600 12px sans-serif';
    const label=aim.mode==='self'?'松开释放 · Esc 取消':'拖动调整 · 松开释放 · Esc 取消';
    const tw=ctx.measureText(label).width;
    const boxX=hp.x-tw/2-8,boxY=Math.max(8,hp.y-84);
    ctx.fillStyle='rgba(12,24,30,.82)';ctx.fillRect(boxX,boxY,tw+16,21);
    ctx.strokeStyle='rgba(240,212,138,.35)';ctx.lineWidth=1;ctx.strokeRect(boxX+.5,boxY+.5,tw+15,20);
    ctx.fillStyle='#f3e7c8';ctx.fillText(label,hp.x,boxY+15);
    ctx.restore();
}

export function drawCombatLabels(ctx,world,camera,width,height) {
    drawSkillAimOverlay(ctx,world,camera,width,height);
    const project=(x,y)=>({x:width/2+(x-camera.x)*camera.scale,y:height/2+(y-camera.y)*camera.scale});
    ctx.save();ctx.textAlign='center';ctx.font='600 11px sans-serif';
    world.enemies.forEach(enemy=>{
        // 迷雾外的敌军不显示名字与血条（战役与随机战场同一口径）。
        if(!enemy.alive || (world.fog && !campaignEnemyVisible(world,enemy)))return;
        const p=project(enemy.x,enemy.y);
        if(p.x<0||p.x>width||p.y<0||p.y>height)return;
        const who=world.mode==='random'?((enemy.factionName||'敌兵')+(enemy.kindName||'')):(enemy.kindName||'野兽');
        const text=who+(enemy.stunRemaining>0?' · 眩晕':'');
        const ratio=enemy.maxHealth>0?enemy.health/enemy.maxHealth:1;
        drawUnitNamePlate(ctx, p.x, p.y - 42, text, ratio, { font: '600 11px sans-serif', plateH: 17, textColor: '#f7e6df', hostile: true });
    });
    const hero=world.hero;
    if(hero){
        const anchor=heroVisualCenter(world);
        const hp=project(anchor.x,anchor.y);
        if(hp.x>=0&&hp.x<=width&&hp.y>=0&&hp.y<=height){
            if(hero.down){
                const downText=(hero.name||world.heroName||'英雄')+' · 倒地';
                drawUnitNamePlate(ctx, hp.x, hp.y - 76, downText, 0, { font: '600 11px sans-serif', plateH: 17, textColor: '#d8d4c8' });
            }else if(hero.health>0){
                const heroText=hero.name||world.heroName||'英雄';
                const ratio=hero.maxHealth>0?hero.health/hero.maxHealth:1;
                drawUnitNamePlate(ctx, hp.x, hp.y - 76, heroText, ratio, { font: '600 11px sans-serif', plateH: 17, textColor: '#f4f8f4' });
            }
        }
    }
    // 我方兵种标签：名称底板同时当血条用，黑色底板里按剩余生命从左往右染色，脚下不再另画血条。
    ctx.font='600 10px sans-serif';
    const upgrade=unitUpgradeTier(world);
    (world.allies||[]).forEach(unit=>{
        if(!unit||!unit.alive||!(unit.hp>0))return;
        // 兵种名标签优先读当前阵营配置（新族兵种也能显示本族名），没有配置时再回退铁冠兼容表。
        const factionUnits=world.faction&&world.faction.config&&world.faction.config.units;
        const name=(factionUnits&&factionUnits[unit.kind]&&factionUnits[unit.kind].name)||ALLY_KIND_LABEL[unit.kind];
        if(!name)return;
        const p=project(unit.x,unit.y);
        if(p.x<0||p.x>width||p.y<0||p.y>height)return;
        const ratio=unit.maxHp>0?unit.hp/unit.maxHp:1;
        const top=p.y-58;
        drawUnitNamePlate(ctx, p.x, top, name, ratio);
        // 进阶阶位小签：老兵铜色、精锐金色；工人不挂。随机战无 develop，upgrade 为 0 不画。
        if(upgrade.label && unit.kind!=='worker'){
            ctx.font='700 9px sans-serif';
            const bw=ctx.measureText(upgrade.label).width+8;
            const bTop=top-15;
            ctx.fillStyle=upgrade.index>=2?'#c8944b':'#8a6a3a';
            ctx.fillRect(p.x-bw/2,bTop,bw,13);
            ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1;ctx.strokeRect(p.x-bw/2+.5,bTop+.5,bw-1,12);
            ctx.fillStyle='#fdf6e6';ctx.fillText(upgrade.label,p.x,bTop+10);
            ctx.font='600 10px sans-serif';
        }
    });
    ctx.font='700 13px sans-serif';
    world.effects.forEach(e=>{
        if(e.damage<=0 || (world.fog && !campaignEnemyVisible(world,e)))return;
        const p=project(e.x,e.y),rise=(1-e.life/e.duration)*24;
        ctx.globalAlpha=Math.min(1,e.life/e.duration*2);
        // 治疗飘绿字带加号，伤害飘黄字带减号。
        const healText=e.kind==='heal';
        ctx.fillStyle=healText?'#9ff0b4':e.kind==='hurt'?'#f5ab98':'#ffeb9f';
        const shown=(healText?'+':'-')+Math.ceil(e.damage);
        ctx.strokeStyle='#354751';ctx.lineWidth=3;ctx.strokeText(shown,p.x,p.y-38-rise);ctx.fillText(shown,p.x,p.y-38-rise);
    });
    ctx.restore();
}
