// 英雄队伍、局内成长和永久选择。只从既有主循环调用，不创建另一套战斗循环。
import { HERO_ARCHETYPES, UNIT_TYPES } from '../config/campaign.js';
import { ROSTER_RULES as RULES, XP_LEVELS, gearDefinition, gearSellPrice, EQUIPMENT, normalizeMeta, unitMasteryMedals, heroMasteryMedals, slotUpgradeMul, slotUpgradeCost, SLOT_UPGRADE_RULES, SLOT_NAMES } from '../config/campaignExpansion.js';
import { campaignEnemyVisible } from './campaignOrders.js';
import { campaignLineOfSight } from '../world/campaignSight.js';
import { moveCampaignUnit, campaignCanWalk } from '../world/campaignNavigation.js';
import { saveProgress, heroUnlocked } from './progress.js';
import { recordWorkerSpending, recordSupplementIncome } from './workerEconomy.js';
import { recordCampaignCollection, CAMPAIGN_TITLES } from './campaignCollection.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const kinds=['shield','archer','rider','wader','medic','flyer'];
function heroEntry(id) {return {id,skills:{power:0,vitality:0,command:0},equipment:{weapon:null,armor:null,trinket:null},cooldowns:[0,0,0]};}
function announce(w,text){w.feedback=text;if(w.log){w.log.push({t:Math.round(w.elapsed),kind:'hero',text});if(w.log.length>60)w.log.shift();}}
function safeSpot(w,x,y){if(campaignCanWalk(w,x,y))return{x,y};for(let r=24;r<=240;r+=24)for(let i=0;i<16;i++){const a=i*Math.PI/8,p={x:x+Math.cos(a)*r,y:y+Math.sin(a)*r};if(campaignCanWalk(w,p.x,p.y))return p;}return{x:w.hero.spawnX,y:w.hero.spawnY};}
export function initializeRoster(w,p,base,makeConfig){
 const owned=Object.keys(HERO_ARCHETYPES).filter(id=>heroUnlocked(p,id));
 const entries={};Object.keys(HERO_ARCHETYPES).forEach(id=>{entries[id]=heroEntry(id);});
 const standby=w.levelId<2?'':owned.indexOf(p.standby)!==-1&&p.standby!==w.heroId?p.standby:owned.find(id=>id!==w.heroId)||'';
 w.roster={runId:Date.now().toString(36)+'-'+p.runs+'-'+w.levelId,active:w.heroId,standby,usedHeroes:[w.heroId],owned:owned.slice(),entries,officer:null,role:p.officerRole==='mobile'?'mobile':'guard',level:1,xp:0,loot:[],inventory:[],serial:0,kills:0,unitKills:{},swap:null,fade:20,forge:null,forgePreference:'',retired:{},trial:null,camp:null,base:Object.assign({},base),makeConfig,bonusSnapshot:null};
 w.metaProgress=p;w.baseCombatConfig=Object.assign({},base);w.metaSnapshot=normalizeMeta(p.meta);
 const home=w.structures.find(x=>x.kind==='keep');
 if(standby&&w.levelId>=2){const pos=safeSpot(w,home.x+230,home.y+180);w.roster.officer={id:standby,kind:'officer',role:w.roster.role,x:pos.x,y:pos.y,hp:180,maxHp:180,alive:true,down:false,retreat:0,cooldown:0,radius:13,speed:110};}
 // 招募营地使用原场景地标，不建立替代地图或碰撞。
 const node=w.map.nodes.find(n=>(n.gameplay&&n.gameplay.tags||[]).includes('anchor-ruins'))||w.map.nodes.find(n=>n.id==='ruins');
 if(node&&w.levelId>=2)w.roster.camp={x:node.transform.x,y:node.transform.y,cleared:false,recruited:false};
 refreshHero(w,true);
}
function bonusFor(w,id){
 const r=w.roster,e=r.entries[id],m=w.metaSnapshot,mastery=clamp(Number(m.heroMastery[id])||0,0,10)*.015;
 let attack=mastery,health=mastery+(r.level-1)*.025+e.skills.vitality*.04,speed=0;
 Object.keys(e.equipment).forEach(slot=>{const item=e.equipment[slot];if(!item)return;const d=gearDefinition(item.definition);if(!d)return;const mul=slotUpgradeMul(m.slotUpgrades?m.slotUpgrades[slot]:0);attack+=d.attack*mul;health+=d.health*mul;speed+=d.speed;});
 const b=Object.assign({},w.bonus);b.heroAttackMul=(b.heroAttackMul||0)+attack+(r.level-1)*.025;
 b.heroHealthMul=(b.heroHealthMul||0)+health;b.heroSkillMul=(b.heroSkillMul||0)+e.skills.power*.10;
 if(b.windRelic)b.heroAttackMul-=.04;if(b.studyRelic)b.heroAttackMul-=.05;if(b.lastRelic)b.heroAttackMul-=.03;
 if(b.heartRelic){b.heroHealthMul+=.10;speed-=.04;}if(b.emberRelic){b.heroHealthMul-=.06;b.heroSkillMul+=.10;}
 return {bonus:b,speed};
}
function refreshOfficer(w,full=false){
 const r=w.roster,o=r&&r.officer;if(!o)return;
 const stats=bonusFor(w,o.id),base=r.makeConfig(r.base,o.id,{}),next=r.makeConfig(r.base,o.id,stats.bonus),ratio=o.maxHp?o.hp/o.maxHp:1;
 o.maxHp=180*next.heroHealth/Math.max(1,base.heroHealth);o.hp=full?o.maxHp:clamp(o.maxHp*ratio,0,o.maxHp);
 o.attackDamage=16*next.heroAttack/Math.max(1,base.heroAttack);o.attackInterval=1.3*next.heroAttackInterval/Math.max(.1,base.heroAttackInterval);o.speed=110*(1+stats.speed);
}
export function refreshHero(w,full=false){
 const r=w.roster;if(!r)return;const e=r.entries[r.active],stats=bonusFor(w,r.active),next=r.makeConfig(r.base,r.active,stats.bonus),ratio=w.hero.maxHealth?w.hero.health/w.hero.maxHealth:1;
 next.heroSpeed*=1+stats.speed;next.skillCooldowns=(next.skillCooldowns||[8,12,6]).map(x=>x*(1-Math.min(.2,e.skills.power*.025)));
 Object.assign(w.combatConfig,next);w.hero.id=r.active;w.hero.name=next.heroName;w.hero.primarySkill=next.heroSkill;w.hero.maxHealth=next.heroHealth;w.hero.health=full?next.heroHealth:clamp(next.heroHealth*ratio,0,next.heroHealth);
 w.heroId=r.active;w.heroName=next.heroName;refreshOfficer(w,full);
}
export function rosterKill(w,enemy,source){
 const r=w.roster;if(!r||enemy.rosterRewarded)return;enemy.rosterRewarded=true;
 if(enemy.trialId){if(r.trial&&enemy.trialId===r.trial.id)r.trial.defeated++;return;}
 r.kills++;const kind=source&&source.kind;if(kinds.indexOf(kind)!==-1)r.unitKills[kind]=(r.unitKills[kind]||0)+1;
 r.xp+=Math.round((enemy.kind==='commander'?90:22)*(w.bonus.studyRelic?1.2:1));
 let old=r.level;while(r.level<10&&r.xp>=XP_LEVELS[r.level])r.level++;
 if(r.level!==old){refreshHero(w);announce(w,'队伍升到'+r.level+'级，已招募英雄均获得可独立分配的技能点。');}
 // 掉落频率下调：原来每 3 个击杀掉一件，现在每 6 个击杀掉一件，指挥官仍然必掉。
 if(r.kills%6===0||enemy.kind==='commander'){
 const definition=EQUIPMENT[(r.kills*7+w.levelId*3)%EQUIPMENT.length];
 r.loot.push({id:'loot:'+ ++r.serial,definition:definition.id,grade:0,x:enemy.x,y:enemy.y});
 if(r.loot.length>24)r.loot.shift();
 }
}
export function officerTarget(w){const o=w.roster&&w.roster.officer;return o&&o.alive&&!o.down&&o.hp>0?o:null;}
export function nearOwnedPoint(w){return w.structures.some(s=>s.alive&&s.team==='player'&&['keep','mine','lumberCamp','pass'].indexOf(s.kind)!==-1&&distance(s,w.hero)<(s.radius||90)+100);}
// 「交战中」按英雄当前的真实射程算（游侠 153 / 术士 117 / 铁卫 90），不再一律按 250 像素：
// 敌兵还在射程外时英雄本来就打不到，却会被当成交战而换不了人。
export function heroReach(w){const range=Number(w.combatConfig&&w.combatConfig.heroAttackRange)||90;return Math.max(60,range)+12;}
export function heroEngaged(w){const reach=heroReach(w);return w.hero.down||w.hero.hurtTime>0||Boolean(w.hero.attack)||w.enemies.some(e=>e.alive&&distance(e,w.hero)<reach&&campaignEnemyVisible(w,e)&&campaignLineOfSight(w,w.hero.x,w.hero.y,e.x,e.y));}
function swapHeroes(w){
 const r=w.roster,old=r.active,next=r.standby;if(!next)return;
 r.entries[old].cooldowns=w.cooldowns.slice();r.active=next;r.standby=old;if(r.usedHeroes.indexOf(next)===-1)r.usedHeroes.push(next);
 for(let i=0;i<3;i++)w.cooldowns[i]=Math.max(w.cooldowns[i]||0,r.entries[next].cooldowns[i]||0);
 if(r.officer){r.officer.id=old;r.officer.hp=r.officer.maxHp;r.officer.down=false;r.officer.alive=true;}
 else {const p=safeSpot(w,w.hero.x+35,w.hero.y+35);r.officer={id:old,kind:'officer',role:r.role,x:p.x,y:p.y,hp:180,maxHp:180,alive:true,down:false,retreat:0,cooldown:0,radius:13,speed:110};}
 r.fade=0;r.swap=null;w.hero.attack=null;w.hero.primarySkill=null;refreshHero(w);announce(w,'已切换'+HERO_ARCHETYPES[next].name+'，军旗光环将在20秒内渐入。');
}
function auraFor(w,unit){
 const r=w.roster,sources=[];const radius=RULES.auraRadius*(1+Math.min(.3,(r.entries[r.active].skills.command||0)*.04+(w.bonus.windRelic ? .2 : 0)));
 if(!w.hero.down&&distance(unit,w.hero)<=radius)sources.push({id:r.active,strength:Math.min(1,r.fade/20)});
 const o=r.officer;if(o&&o.alive&&!o.down&&unit.role===r.role&&distance(unit,o)<=RULES.auraRadius*(1+Math.min(.3,(r.entries[o.id].skills.command||0)*.04+(w.bonus.windRelic ? .2 : 0))))sources.push({id:o.id,strength:Math.min(1,r.fade/20)});
 sources.sort((a,b)=>b.strength-a.strength);return sources[0]||null;
}
export function tickRoster(w,dt){
 const r=w.roster;if(!r||w.outcome)return;r.fade=Math.min(20,r.fade+dt);
 if(r.swap){if(!nearOwnedPoint(w)||heroEngaged(w)){r.swap=null;announce(w,'换人中止：请留在己方点位并脱离战斗，不消耗国王令。');}else{r.swap.remaining-=dt;if(r.swap.remaining<=0)swapHeroes(w);}}
 const o=r.officer;
 if(o){
  if(o.hp<=0&&!o.down){o.down=true;o.retreat=10;o.hp=0;announce(w,'带队官倒地，城主安排后撤，不影响本局胜负。');}
  const home=w.structures.find(s=>s.kind==='keep'&&s.alive);
  const mobile=w.allies.filter(u=>u.alive&&u.kind!=='worker'&&u.role==='mobile');
  const anchor=o.down||w.ai.defend?home:r.role==='guard'?home:mobile[0]||w.hero;
  o.moving=false;const reach=RULES.officerReach,sortie=RULES.officerSortie;let foe=null,foeGap=Infinity;
  // 带队官不再只打贴身敌兵：岗位 sortie 内有看得见的敌兵（包括正在拆王城的）就上前接敌。
  if(!o.down){for(const e of w.enemies){if(!e.alive||e.flying)continue;if(anchor&&distance(e,anchor)>sortie)continue;const gap=distance(e,o);if(gap>=foeGap)continue;if(!campaignEnemyVisible(w,e)||!campaignLineOfSight(w,o.x,o.y,e.x,e.y))continue;foe=e;foeGap=gap;}}
  if(o.down){
   // 倒地后城主安排后撤：一边往王城方向走，一边等 10 秒计时；计时归零直接回城满血复活。
   // 旧逻辑要求人已经走到王城 330 像素内才复活，倒得远就永远停在「后撤」起不来。
   o.retreat=Math.max(0,o.retreat-dt);
   if(home&&distance(o,home)>90){const dx=home.x-o.x,dy=home.y-o.y,length=Math.hypot(dx,dy)||1;o.facing={x:dx/length,y:dy/length};o.moving=moveCampaignUnit(w,o,home.x+45,home.y+55,o.speed||110,dt,70)>0;}
   if(!o.retreat){if(home){const spot=safeSpot(w,home.x+70,home.y+90);o.x=spot.x;o.y=spot.y;}o.hp=o.maxHp;o.down=false;o.moving=false;o.cooldown=0;announce(w,'带队官已在王城满血复活，重新归队。');}
  }
  else {o.cooldown=Math.max(0,o.cooldown-dt);
   // 有敌人就一直咬住（远了追、到了停手），没敌人才回岗；离岗不超过 sortie+60，不会被引走。
   if(foe&&(!anchor||distance(o,anchor)<=sortie+60)){if(foeGap>reach-6){const dx=foe.x-o.x,dy=foe.y-o.y,length=Math.hypot(dx,dy)||1;o.facing={x:dx/length,y:dy/length};o.moving=moveCampaignUnit(w,o,foe.x,foe.y,o.speed||110,dt,reach-10)>0;}}
   else if(anchor&&distance(o,anchor)>60){const dx=anchor.x-o.x,dy=anchor.y-o.y,length=Math.hypot(dx,dy)||1;o.facing={x:dx/length,y:dy/length};o.moving=moveCampaignUnit(w,o,anchor.x+45,anchor.y+55,o.speed||110,dt,55)>0;}
   if(foe&&foeGap<=reach&&!o.cooldown){w.hooks.damageEnemy(foe,o.attackDamage||16,'officer-hit',o);o.cooldown=o.attackInterval||1.3;}}
 }
 for(const u of w.allies){if(!u.alive||u.kind==='worker')continue;u.auraMove=1;u.auraTaken=1;u.auraInterval=1;u.auraCrit=0;const a=auraFor(w,u);
  if(a){if(a.id==='guard')u.auraTaken=1-(.12+(u.kind==='shield' ? .08 : 0))*a.strength;
   if(a.id==='ranger'){u.auraMove=1+.15*a.strength;if(u.kind==='rider')u.auraCrit=.1*a.strength;}
   if(a.id==='mage'){u.auraInterval=1-.12*a.strength;u.hp=Math.min(u.maxHp,u.hp+u.maxHp*.015*a.strength*dt);}
   // 枪骑光环：行军更快、受击更轻，与其它英雄一样只取一份有效光环。
   if(a.id==='lancer'){u.auraMove=1+.08*a.strength;u.auraTaken=1-.07*a.strength;}}
  if(w.bonus.oathRelic){if(u.role==='mobile')u.auraMove*=.95;else u.auraTaken*=.92;}
  const keep=w.structures.find(s=>s.kind==='keep');if(w.bonus.lastRelic&&keep&&keep.hp<keep.maxHp*.5&&u.role==='mobile')u.auraTaken*=.92;
  if(w.bonus.medicRelic&&w.structures.some(s=>s.alive&&s.team==='player'&&distance(s,u)<240))u.hp=Math.min(u.maxHp,u.hp+u.maxHp*.005*dt);
 }
 if(r.camp&&!r.camp.cleared){const soldiers=w.allies.filter(u=>u.alive&&u.kind!=='worker'&&distance(u,r.camp)<240);if(soldiers.length&&!w.enemies.some(e=>e.alive&&distance(e,r.camp)<260)){r.camp.cleared=true;announce(w,'招募营地已由部队清理，可在营地附近参加60秒试炼。');}}
 if(r.trial){r.trial.elapsed+=dt;if(r.trial.defeated>=r.trial.total){r.trial.won=true;}
  else if(r.trial.elapsed>=60||w.hero.down){const id=r.trial.id;w.enemies.forEach(e=>{if(e.trialId===id)e.alive=false;});r.trial=null;announce(w,'招募试炼结束，未获胜；没有扣招募费，可重新挑战。');}}
 if(r.forge){r.forge.remaining-=dt;if(r.forge.remaining<=0&&r.inventory.length<24){r.inventory.push(r.forge.item);announce(w,'城主锻造完成：'+gearDefinition(r.forge.item.definition).name);r.forge=null;}}
 // 锻造由城主按真实余粮与主城阶段安排，不跳过应急、前置和已付款工程。
 if(!r.forge&&r.forgePreference&&w.develop.keepLevel>=2&&!w.ai.defend){const bp=w.metaSnapshot.blueprints.find(b=>b.id===r.forgePreference);if(bp&&w.resources.gold>=60&&w.resources.wood>=45&&w.resources.stone>=30&&r.inventory.length<24){w.resources.gold-=40;w.resources.wood-=30;w.resources.stone-=20;recordWorkerSpending(w,{gold:40,wood:30,stone:20});const item={id:'gear:'+ ++r.serial,definition:bp.definition,grade:0};r.forge={item,remaining:25};r.forgePreference='';}}
}
// 城主开工锻造还缺什么：界面直接读这里，玩家不用再猜「为什么排了队却没动静」。
export function forgeBlockers(w){
 const r=w.roster;if(!r)return [];
 const out=[],keepLevel=Number(w.develop&&w.develop.keepLevel)||1;
 if(keepLevel<2)out.push('主城升到 2 级（现 '+keepLevel+' 级）');
 if(w.ai&&w.ai.defend)out.push('等这波应急守城结束');
 if(r.inventory.length>=24)out.push('腾出一个背包空位（现 '+r.inventory.length+'/24）');
 const res=w.resources||{};
 [['gold',60,'金币'],['wood',45,'木料'],['stone',30,'石料']].forEach(([key,min,label])=>{const have=Math.floor(Number(res[key])||0);if(have<min)out.push(label+'还差 '+(min-have)+'（要留够 '+min+'）');});
 return out;
}
export function rosterAction(w,p,action,data={}){
 const r=w.roster;if(!r||w.outcome)return '当前不能进行局内操作。';const id=data.hero||r.active,e=r.entries[id];
 if(action==='swap'||action==='swap-instant'){
  if(w.levelId<2)return '第二关起开放待命岗位与换人。';
  if(!r.standby)return '尚无待命英雄，先解锁或在营地招募。';if(r.swap&&action==='swap')return '正在换人。';
  if(!nearOwnedPoint(w))return '换人只能在己方点位（王城、矿点、林场、关隘）里进行：先走近点位。';
  if(heroEngaged(w))return '射程内有看得见的敌兵正在交手，不能换人；先打掉或拉开距离再换。';
  if(action==='swap-instant'){if(w.kingOrders<=0)return '国王令已用完。';w.kingOrders--;w.stats.orders++;swapHeroes(w);}else{r.swap={remaining:15};announce(w,'开始换人，留在点位15秒；可用国王令立即完成。');}return '';
 }
 if(action==='cancel-swap'){r.swap=null;return '已取消换人。';}
 if(action==='officer-role'){r.role=data.role==='mobile'?'mobile':'guard';if(r.officer)r.officer.role=r.role;return r.role==='mobile'?'带队官跟随机动线。':'带队官负责王城守备线。';}
 if(action==='skill'){
  if(!e||r.owned.indexOf(id)===-1)return '该英雄尚未加入队伍。';const key=data.key;if(['power','vitality','command'].indexOf(key)===-1)return '没有这项技能。';
  const used=Object.keys(e.skills).reduce((n,k)=>n+e.skills[k],0),caps=w.metaSnapshot.studies[id]||{};
  if(used>=r.level-1)return '技能点不足，升级后再分配。';if(e.skills[key]>=3+Math.min(2,Number(caps[key])||0))return '已达到本项技能上限，可在结算进修。';e.skills[key]++;if(id===r.active)refreshHero(w);else refreshOfficer(w);return '技能点已分配。';
 }
 if(action==='pickup'){const item=r.loot.find(x=>x.id===data.id);if(!item||distance(item,w.hero)>110)return '请走到掉落物附近再拾取。';if(r.inventory.length>=24)return '背包已满，请出售或装备物品。';r.loot.splice(r.loot.indexOf(item),1);r.inventory.push(item);return '已拾取'+gearDefinition(item.definition).name+'。';}
 if(action==='equip'){
  if(!e||r.owned.indexOf(id)===-1)return '该英雄尚未加入。';const item=r.inventory.find(x=>x.id===data.id);if(!item)return '物品已不在背包。';const d=gearDefinition(item.definition);r.inventory.splice(r.inventory.indexOf(item),1);if(e.equipment[d.slot])r.inventory.push(e.equipment[d.slot]);e.equipment[d.slot]=item;if(id===r.active)refreshHero(w);else refreshOfficer(w);return d.name+'已装备。';
 }
 if(action==='unequip'){if(!e||r.inventory.length>=24)return '背包已满或英雄无效。';if(!e.equipment[data.slot])return '这个装备栏为空。';r.inventory.push(e.equipment[data.slot]);e.equipment[data.slot]=null;if(id===r.active)refreshHero(w);else refreshOfficer(w);return '装备已放回背包。';}
 // 主界面装备栏的「丢弃」：直接卖掉当前英雄身上那件装备，只换金币，不返还材料。
 if(action==='discard'){
  if(['weapon','armor','trinket'].indexOf(data.slot)===-1)return '没有这个装备栏。';
  if(!e||r.owned.indexOf(id)===-1)return '该英雄尚未加入。';
  const item=e.equipment[data.slot];if(!item)return '这个装备栏空着。';
  const d=gearDefinition(item.definition);e.equipment[data.slot]=null;
  const income=gearSellPrice(item,w.bonus);w.resources.gold+=income;recordSupplementIncome(w,'equipment-sale',{gold:income});
  if(id===r.active)refreshHero(w);else refreshOfficer(w);
  return '已丢弃'+d.name+'，换回'+income+'金币。';
 }
 if(action==='sell'){const item=r.inventory.find(x=>x.id===data.id);if(!item)return '物品已不在背包。';const d=gearDefinition(item.definition);r.inventory.splice(r.inventory.indexOf(item),1);const income=gearSellPrice(item,w.bonus);w.resources.gold+=income;recordSupplementIncome(w,'equipment-sale',{gold:income});return '已出售'+d.name+'，获得'+income+'金币。';}
 if(action==='forge-cancel'){if(!r.forgePreference)return '当前没有排队的锻造图纸。';r.forgePreference='';return '已取消锻造排队，未消耗资源。';}
 if(action==='forge'){if(!w.metaSnapshot.blueprints.some(x=>x.id===data.id))return '尚未获得这张图纸。';if(r.forge)return '锻造正在进行。';r.forgePreference=data.id;return '锻造意向已交给城主：主城2级、非应急且材料充足时开工，需40金30木20石。';}
 if(action==='trial'){
  if(!r.camp||!r.camp.cleared||distance(w.hero,r.camp)>240)return '先带部队清理招募营地，再到营地附近试炼。';if(r.trial)return '试炼已开始。';const hero=Object.keys(HERO_ARCHETYPES).find(x=>!HERO_ARCHETYPES[x].gacha&&r.owned.indexOf(x)===-1);if(!hero)return '三名英雄均已加入。';
  const id='trial:'+ ++r.serial;r.trial={id,hero,elapsed:0,defeated:0,total:3,won:false};
  for(let i=0;i<3;i++){const pos=safeSpot(w,r.camp.x+150+i*36,r.camp.y+110);w.enemies.push({id:id+':'+i,trialId:id,x:pos.x,y:pos.y,homeX:pos.x,homeY:pos.y,health:70,maxHealth:70,alive:true,external:true,kind:'trial',waveId:0,mission:'guard',squad:'',mode:'idle',radius:12,speed:72,attackDamage:10,attackRange:40,attackInterval:1.3,attackCooldown:1,stunRemaining:0,hurtTime:0,facing:{x:-1,y:0},returnTrail:[pos],demolitionTarget:'',demolitionMissionTarget:''});}
  return '60秒招募试炼开始：击败3名营地卫士后才可花金币招募。';
 }
 if(action==='recruit'){
  if(!r.trial||!r.trial.won||!r.camp||distance(w.hero,r.camp)>240)return '先在营地赢得招募试炼。';if(w.resources.gold<120)return '还差'+Math.ceil(120-w.resources.gold)+'金币。';w.resources.gold-=120;recordWorkerSpending(w,{gold:120});const next=r.trial.hero;r.owned.push(next);if(!Array.isArray(p.meta.recruited))p.meta.recruited=[];if(p.meta.recruited.indexOf(next)===-1)p.meta.recruited.push(next);saveProgress(p);if(r.standby)r.retired[r.standby]=true;r.standby=next;r.retired[next]=false;r.trial=null;r.camp.recruited=true;const pos=safeSpot(w,w.hero.x+40,w.hero.y+30);r.officer={id:next,kind:'officer',role:r.role,x:pos.x,y:pos.y,hp:180,maxHp:180,alive:true,down:false,retreat:0,cooldown:0,radius:13,speed:110};refreshOfficer(w,true);return '已招募'+HERO_ARCHETYPES[next].name+'；本局可作为待命英雄换人。';
 }
 if(action==='retire'){if(!r.standby)return '没有待命英雄。';r.retired[r.standby]=true;r.standby='';r.officer=null;return '待命英雄暂时退队，技能和装备保留，可免费再招。';}
 if(action==='rejoin'){const next=Object.keys(r.retired).find(x=>r.retired[x]&&x!==r.active);if(!next)return '没有可再招的离队英雄。';if(!nearOwnedPoint(w))return '请回己方点位再招。';if(r.standby)return '先让当前待命英雄退队。';r.standby=next;r.retired[next]=false;const pos=safeSpot(w,w.hero.x+40,w.hero.y+30);r.officer={id:next,kind:'officer',role:r.role,x:pos.x,y:pos.y,hp:180,maxHp:180,alive:true,down:false,retreat:0,cooldown:0,radius:13,speed:110};refreshOfficer(w,true);return '英雄已免费归队，原技能和装备仍在。';}
 return '没有这项操作。';
}
export function settleRoster(w,p,report){
 const r=w.roster;if(!r)return;const m=p.meta=normalizeMeta(p.meta);if(m.recentRuns.indexOf(r.runId)!==-1)return;m.recentRuns.push(r.runId);m.recentRuns=m.recentRuns.slice(-30);
 if(w.outcome==='victory'){
  if(!report.first){p.medals+=1;report.medals=(report.medals||0)+1;}
  let overflow=0;
  r.usedHeroes.forEach(id=>{const cur=Number(m.heroMastery[id])||0,next=cur+1;if(next>10)overflow+=heroMasteryMedals(next-10);m.heroMastery[id]=Math.min(10,next);});
  kinds.forEach(kind=>{const survived=w.allies.some(u=>u.alive&&u.kind===kind);const cur=Number(m.unitMastery[kind])||0,next=cur+(r.unitKills[kind]||0)+(survived?2:0);if(next>100)overflow+=unitMasteryMedals(next-100);m.unitMastery[kind]=Math.min(100,next);});
  if(overflow){p.medals+=overflow;report.overflowMedals=(report.overflowMedals||0)+overflow;}
  const key=String(w.levelId);m.threatBest[key]=Math.max(Number(m.threatBest[key])||0,w.threat||0);
  if(w.threat>0&&[1,2,3,4,5,6,7,8,9].every(id=>(m.threatBest[String(id)]||0)>=w.threat))m.highestThreat=Math.max(m.highestThreat,w.threat+1);
  if(p.cleared.length===9)m.highestThreat=Math.max(1,m.highestThreat);
  const items=r.inventory.concat(Object.keys(r.entries).reduce((all,id)=>all.concat(Object.values(r.entries[id].equipment).filter(Boolean)),[]));
  m.debrief={runId:r.runId,studyDone:false,engravingDone:false,items:items.map(x=>({id:x.id,definition:x.definition,grade:x.grade||0})).slice(0,36)};
  report.mastery=HERO_ARCHETYPES[r.active].name+'熟练 +1';report.growth='进修与铭刻可在大厅完成；局内等级和装备下局重置。'+(overflow?('已满级的熟练溢出折算战勋 +'+overflow+'，可去「成长 → 军功」升阶。'):'');
 }
 recordCampaignCollection(w,p,report);
 saveProgress(p);
}
export function metaAction(p,action,data={}){
 const m=p.meta=normalizeMeta(p.meta),d=m.debrief;
 if(action==='title'){const id=data.id||'';const title=CAMPAIGN_TITLES.find(t=>t.id===id);if(id&&(!title||!title.test(p,m)))return '称号尚未解锁。';m.collection.title=id;saveProgress(p);return title?'已展示称号：'+title.name+'。':'已取消展示称号。';}
 if(action==='study'){
  if(!d||d.studyDone)return '本次结算已进修或没有可用次数。';const hero=data.hero,key=data.key;if(!heroUnlocked(p,hero)||['power','vitality','command'].indexOf(key)===-1)return '请选择已解锁英雄和技能。';
  const studies=m.studies[hero]||(m.studies[hero]={});if((studies[key]||0)>=2)return '该技能已达进修上限。';studies[key]=(studies[key]||0)+1;d.studyDone=true;saveProgress(p);return '进修完成：下一局该项技能上限+1，可选出战或未出战英雄。';
 }
 if(action==='engrave'){
  if(!d||d.engravingDone)return '本次结算已铭刻或没有可用次数。';const item=d.items.find(x=>x.id===data.id);if(!item)return '这件装备不在本次结算中。';
  const bp={id:item.definition,definition:item.definition,grade:0};if(m.blueprints.some(x=>x.id===bp.id))return '已经拥有这张图纸，可选择其它装备。';
  if(m.blueprints.length>=24){const index=Number(data.replace);if(!Number.isInteger(index)||index<0||index>=24)return '图鉴已满，请明确选择替换哪张图纸。';m.blueprints.splice(index,1,bp);}else m.blueprints.push(bp);
  d.engravingDone=true;saveProgress(p);return '装备已铭刻为永久图纸，下局可交给城主锻造。';
 }
 if(action==='slot-upgrade'){
  const slot=data.slot;if(['weapon','armor','trinket'].indexOf(slot)===-1)return '没有这个装备槽位。';
  const level=m.slotUpgrades[slot];
  const cost=slotUpgradeCost(level);if(m.materials<cost)return '材料不足：'+SLOT_NAMES[slot]+'升到 +'+(level+1)+' 需 '+cost+' 份，现有 '+m.materials+' 份。';
  m.materials-=cost;m.slotUpgrades[slot]=level+1;saveProgress(p);return SLOT_NAMES[slot]+'强化到 +'+m.slotUpgrades[slot]+'，每档攻击/生命 +'+Math.round(SLOT_UPGRADE_RULES.step*100)+'%。';
 }
 if(action==='threat'){const max=Math.max(p.cleared.length===9?1:0,m.highestThreat),v=Math.floor(Number(data.value)||0);if(v<0||v>max)return '这个威胁等级还未解锁。';p.threat=v;saveProgress(p);return '下次出征使用威胁等级'+v+'。';}
 if(action==='standby'){if(data.hero===p.hero||!heroUnlocked(p,data.hero))return '待命英雄须已解锁且不同于出战英雄。';p.standby=data.hero;saveProgress(p);return '待命英雄已设置。';}
 if(action==='default-role'){p.officerRole=data.role==='mobile'?'mobile':'guard';saveProgress(p);return '默认带队岗位已保存。';}
 return '没有这项永久成长操作。';
}
