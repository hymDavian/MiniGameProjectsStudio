import { campaignEnemyVisible } from '../systems/campaignOrders.js';
import { unitSprite, foeArtKey } from '../world/unitArt.js';
import { drawUnitRig, unitRigReady } from '../world/unitRig.js';
import { heroSprite, heroArtKey } from '../world/heroArt.js';

// 我方兵种在战场上的名字标签（工人不标，避免和运货读数叠在一起）。
const ALLY_KIND_LABEL={shield:'盾兵',archer:'弓手',rider:'游骑',wader:'涉水佣兵',medic:'医疗兵',flyer:'飞行兵',worker:'工人'};
// 临时战斗工程表现；正式分件图片/骨骼仍由D23资源任务制作，不把这些形状当成成品。
function poly(ctx, points, fill, stroke='#314e61') {
    ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.closePath(); ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.3;ctx.stroke();
}
function oval(ctx,x,y,rx,ry,fill) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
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
    const rigKey = 'hero_' + heroId;
    const rig = !hero.down && unitRigReady(rigKey) ? heroRigState(hero, heroId, elapsed, dir) : null;
    if (!sprite && !rig) return false;
    const white = hero.hurtTime > 0;
    ctx.save(); ctx.translate(hero.x, hero.y);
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
    ctx.restore();
    return true;
}
export function drawCombatHero(ctx,hero,elapsed) {
    if (drawHeroSprite(ctx, hero, elapsed)) return;
    if (hero.id === 'ranger' || hero.id === 'mage') { drawRangedHero(ctx, hero, elapsed); return; }
    const back=Math.abs(hero.facing.y)>Math.abs(hero.facing.x)&&hero.facing.y<0;
    const side=Math.abs(hero.facing.x)>Math.abs(hero.facing.y);
    const stride=hero.moving?Math.sin(elapsed*14)*4:0;
    const bob=hero.moving?Math.abs(Math.sin(elapsed*14))*1.6:Math.sin(elapsed*2)*0.4;
    const attack=hero.attack;
    const strike=attack?Math.sin(Math.min(1,attack.elapsed/attack.duration)*Math.PI):0;
    const white=hero.hurtTime>0;
    // 枪骑（卡池英雄）没有专属图片时：金棕披风 + 长枪，和铁卫的蓝白配色分开。
    const lancer=hero.id==='lancer';
    const cloak=lancer?'#7a4f1f':'#2e6689';
    const cloth=lancer?'#c99247':'#a7ccdc';
    const clothBack=lancer?'#9a6b2c':'#5d8ea9';
    const clothDark=lancer?'#8d6226':'#5b88a5';
    const helm=lancer?'#f0d79a':'#dce9e5';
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
    arm(ctx,-right*15,-31,right*(hero.dashRemaining>0?0.5:0.12+stride*0.025),true,white);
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
    const moving=enemy.mode==='chase'||enemy.mode==='return';
    const stride=moving?Math.sin(elapsed*15+enemy.homeX)*3:0;
    const white=enemy.hurtTime>0;
    ctx.save();ctx.translate(enemy.x,enemy.y);
    oval(ctx,1,3,r+4,r*.35,'rgba(35,47,43,.28)');
    ctx.scale(scale,scale);
    if(!enemy.alive){ctx.globalAlpha=.5;ctx.rotate(1.2);}
    const dir=enemy.facing.x<0?-1:1;
    // 有正式美术的兵种直接贴图：朝右画、面向左时镜像；受击时叠一层亮光代替整身泛白。
    const sprite=unitSprite(foeArtKey(enemy));
    // 分件骨骼优先：装配清单与图集到位时按真实动作画部件，缺件时仍贴单张静态图。
    const rigState=enemyRigState(enemy,elapsed,moving);
    if(rigState&&drawUnitRig(ctx,foeArtKey(enemy),rigState)){
        if(enemy.attack){ctx.strokeStyle='#f09a7c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-15,26,0,Math.PI*2*Math.min(1,enemy.attack.elapsed/enemy.attack.windup));ctx.stroke();}
        if(enemy.stunRemaining>0){ctx.fillStyle='#f3db82';for(let i=0;i<3;i++){const a=elapsed*4+i*Math.PI*2/3;ctx.fillRect(Math.cos(a)*15-2,-54+Math.sin(a)*4,4,4);}}
        ctx.restore();
        return;
    }
    if(sprite){
        const passes=white?2:1;
        for(let pass=0;pass<passes;pass++){
            ctx.save();
            if(pass){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.55;}
            ctx.scale(dir,1);
            ctx.drawImage(sprite.image,-sprite.w/2,sprite.foot-sprite.h,sprite.w,sprite.h);
            ctx.restore();
        }
        if(enemy.attack){ctx.strokeStyle='#f09a7c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-15,26,0,Math.PI*2*Math.min(1,enemy.attack.elapsed/enemy.attack.windup));ctx.stroke();}
        if(enemy.stunRemaining>0){ctx.fillStyle='#f3db82';for(let i=0;i<3;i++){const a=elapsed*4+i*Math.PI*2/3;ctx.fillRect(Math.cos(a)*15-2,-54+Math.sin(a)*4,4,4);}}
        ctx.restore();
        return;
    }
    // 兵种外观：步卒褐甲、弓手绿衣带弓、重卒灰甲扛大棒，一眼能分出打的是哪种敌人。
    const kind=enemy.kind||'grunt';
    const bodyColor=kind==='archer'?'#7d9c74':kind==='brute'?'#767b88':kind==='medic'?'#dfe9d8':kind==='flyer'?'#7fb6d4':'#8b6455';
    const bodyEdge=kind==='archer'?'#3f5237':kind==='brute'?'#3c3f49':kind==='medic'?'#5f7f68':kind==='flyer'?'#2f5468':'#563f3b';
    const hoodColor=kind==='archer'?'#96b48c':kind==='brute'?'#8f96a3':kind==='medic'?'#eef4e4':kind==='flyer'?'#dbe9f2':'#a3765f';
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
        if(e.kind==='attack'&&(e.heroId==='ranger'||e.heroId==='mage')){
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
        }else if(e.kind==='dash'){
            ctx.strokeStyle='#d4eef5';ctx.beginPath();ctx.moveTo(-e.facingX*65,-e.facingY*65);ctx.lineTo(0,-5);ctx.stroke();
        }else if(e.kind.indexOf('recall')===0||e.kind==='revive'){
            ctx.strokeStyle='#b3e4cd';ctx.beginPath();ctx.ellipse(0,0,25+p*18,10+p*7,0,0,Math.PI*2);ctx.stroke();
        }else if(e.kind==='heal'){
            ctx.strokeStyle='#9ff0b4';ctx.beginPath();ctx.arc(0,-18,10+p*16,0,Math.PI*2);ctx.stroke();
            ctx.beginPath();ctx.moveTo(0,-26-p*10);ctx.lineTo(0,-10-p*10);ctx.moveTo(-8,-18-p*10);ctx.lineTo(8,-18-p*10);ctx.stroke();
        }else if(e.damage>0||e.kind==='enemy-death'){
            ctx.strokeStyle=e.kind==='hurt'?'#eeb39e':e.kind==='arrow-hit'?'#d7efb2':e.kind==='ash-hit'?'#f4aa83':'#f2dea4';
            for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.beginPath();ctx.moveTo(Math.cos(a)*6,-17+Math.sin(a)*6);ctx.lineTo(Math.cos(a)*(12+p*20),-17+Math.sin(a)*(12+p*20));ctx.stroke();}
        }
        ctx.restore();
    });
}
export function drawCombatLabels(ctx,world,camera,width,height) {
    const project=(x,y)=>({x:width/2+(x-camera.x)*camera.scale,y:height/2+(y-camera.y)*camera.scale});
    ctx.save();ctx.textAlign='center';ctx.font='600 11px sans-serif';
    world.enemies.forEach(enemy=>{
        // 迷雾外的敌军不显示名字与血条（战役与随机战场同一口径）。
        if(!enemy.alive || (world.fog && !campaignEnemyVisible(world,enemy)))return;
        const p=project(enemy.x,enemy.y);
        if(p.x<0||p.x>width||p.y<0||p.y>height)return;
        const who=world.mode==='random'?((enemy.factionName||'敌兵')+(enemy.kindName||'')):(enemy.kindName||'野兽');
        // 敌人也只显示名字，血量不写数字：名称底板黑色，按剩余生命染色（和小兵同一套做法）。
        const text=who+(enemy.stunRemaining>0?' · 眩晕':'');
        const tw=ctx.measureText(text).width;
        const plateW=tw+10,plateH=17,left=p.x-plateW/2,top=p.y-42;
        const ratio=Math.max(0,Math.min(1,enemy.maxHealth>0?enemy.health/enemy.maxHealth:1));
        ctx.fillStyle='rgba(0,0,0,.86)';ctx.fillRect(left,top,plateW,plateH);
        ctx.fillStyle=ratio>0.5?'#a8463c':ratio>0.25?'#c0863c':'#d2664c';
        ctx.fillRect(left,top,plateW*ratio,plateH);
        ctx.strokeStyle='rgba(0,0,0,.55)';ctx.lineWidth=1;ctx.strokeRect(left+.5,top+.5,plateW-1,plateH-1);
        ctx.fillStyle='#f7e6df';ctx.fillText(text,p.x,top+12);
    });
    // 我方兵种标签：名称底板同时当血条用，黑色底板里按剩余生命从左往右染色，脚下不再另画血条。
    ctx.font='600 10px sans-serif';
    (world.allies||[]).forEach(unit=>{
        if(!unit||!unit.alive||!(unit.hp>0))return;
        const name=ALLY_KIND_LABEL[unit.kind];
        if(!name)return;
        const p=project(unit.x,unit.y);
        if(p.x<0||p.x>width||p.y<0||p.y>height)return;
        const tw=ctx.measureText(name).width;
        const plateW=Math.max(30,tw+8),plateH=15,left=p.x-plateW/2,top=p.y-58;
        const ratio=Math.max(0,Math.min(1,unit.maxHp>0?unit.hp/unit.maxHp:1));
        ctx.fillStyle='rgba(0,0,0,.86)';ctx.fillRect(left,top,plateW,plateH);
        // 剩余生命的染色：过半绿、残血转黄再转红，一眼看出谁快撑不住。
        ctx.fillStyle=ratio>0.5?'#5fb87c':ratio>0.25?'#d9b64f':'#cc5f52';
        ctx.fillRect(left,top,plateW*ratio,plateH);
        ctx.strokeStyle='rgba(0,0,0,.55)';ctx.lineWidth=1;ctx.strokeRect(left+.5,top+.5,plateW-1,plateH-1);
        ctx.fillStyle='#f4f8f4';ctx.fillText(name,p.x,top+11);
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
