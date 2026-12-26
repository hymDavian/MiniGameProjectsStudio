// 英雄队伍、局内成长和永久选择。只从既有主循环调用，不创建另一套战斗循环。
import { ROSTER_RULES as RULES, XP_LEVELS, gearDefinition, gearSellPrice, EQUIPMENT_DROPS, EQUIPMENT_SLOTS, INVENTORY_LIMIT, normalizeMeta, unitMasteryMedals, heroMasteryMedals, slotUpgradeMul, slotUpgradeCost, SLOT_UPGRADE_RULES, SLOT_NAMES, matchEquipmentRecipe, recipeById } from '../config/campaignExpansion.js';
import { treasureBonus, treasureAura, dropBattleTreasure, takeBattleTreasure } from './battleTreasureCore.js';
import { DEFAULT_FACTION_ID, resolveHero, heroIdsOf, unitIdsOf, heroesOf, chaptersOf, metaWhitelistOf } from '../config/factions/registry.js';
import { campaignEnemyVisible } from './campaignOrders.js';
import { campaignLineOfSight } from '../world/campaignSight.js';
import { moveCampaignUnit, campaignCanWalk } from '../world/campaignNavigation.js';
import { saveProgress, heroUnlocked } from './progress.js';
import { loadGlobalMeta, saveGlobalMeta } from './progressService.js';
import { recordCodexClear, recordCodexUnit } from './metaContainers.js';
import { recordSupplementIncome } from './workerEconomy.js';
import { playerGoldAvailable, payPlayerResources } from './vaultCore.js';
import { recordCampaignCollection, CAMPAIGN_TITLES } from './campaignCollection.js';
import { tickOfficerTimers, castOfficerAutoSkill, stepOfficerAssault } from './officerControl.js';
import { chooseStandbyHeroId, createOfficer, assignOfficer, officerOf, OFFICER_BASE, OFFICER_REVIVE_SECONDS } from './officerUnit.js';
import { resetAuraFields, applyAuraToUnit } from './heroAura.js';
import { logEvent } from './campaignLog.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function rosterKinds(factionId){return unitIdsOf(factionId,{includeWorker:false});}
function heroEntry(id) {return {id,skills:{power:0,vitality:0,command:0},equipment:{weapon:null,armor:null,trinket:null},cooldowns:[0,0,0]};}
// 持久装备在局内是工作副本：读入/写回都深拷贝，避免本局改动污染 snapshot 或 meta 原对象。
function copyItem(item) { return item ? {id:item.id,definition:item.definition,grade:Math.max(0,Math.floor(Number(item.grade)||0))} : null; }
function copyInventory(list) { return (Array.isArray(list)?list:[]).map(copyItem).filter(Boolean); }
function copyEquipmentSlots(source) { const slots={weapon:null,armor:null,trinket:null}; EQUIPMENT_SLOTS.forEach(slot=>{ slots[slot]=copyItem(source&&source[slot]); }); return slots; }
// 持久 id 序号：优先用 r.itemSerial；旧测试/旧局未初始化时从现有 item:<n> 兜底，避免重号。
function nextPersistentSerial(r) {
 let max=0;
 const scan=item=>{ const hit=item&&typeof item.id==='string'?/^item:(\d+)$/.exec(item.id):null; if(hit)max=Math.max(max,Number(hit[1])); };
 (Array.isArray(r&&r.inventory)?r.inventory:[]).forEach(scan);
 Object.keys((r&&r.entries)||{}).forEach(id=>{ const eq=r.entries[id]&&r.entries[id].equipment; if(eq)EQUIPMENT_SLOTS.forEach(slot=>scan(eq[slot])); });
 return Math.max(1,Math.floor(Number(r&&r.itemSerial)||1),max+1);
}
function findEquippedItem(meta,itemId) { if(!meta||!meta.equipment)return null; for(const hero of Object.keys(meta.equipment)){const slots=meta.equipment[hero];if(!slots)continue;for(const slot of EQUIPMENT_SLOTS){const item=slots[slot];if(item&&item.id===itemId)return {hero,slot,item};}}return null; }
function equipmentName(item) { const d=item&&gearDefinition(item.definition); return d?d.name:(item&&item.definition)||'装备'; }
function heroLabel(fId,id) { return (resolveHero(fId,id)||{}).name||id; }
function announce(w,text){w.feedback=text;if(w.log){w.log.push({t:Math.round(w.elapsed),kind:'hero',text});if(w.log.length>60)w.log.shift();}}
function safeSpot(w,x,y){if(campaignCanWalk(w,x,y))return{x,y};for(let r=24;r<=240;r+=24)for(let i=0;i<16;i++){const a=i*Math.PI/8,p={x:x+Math.cos(a)*r,y:y+Math.sin(a)*r};if(campaignCanWalk(w,p.x,p.y))return p;}return{x:w.hero.spawnX,y:w.hero.spawnY};}
export function initializeRoster(w,p,base,makeConfig){
 // 以世界已归一化的阵营为准（未知 id 已被 createCampaignWorld 回退默认阵营）。
 const factionId=(w.faction&&w.faction.id)||p.factionId||DEFAULT_FACTION_ID;
 const pool=heroIdsOf(factionId);
 const heroDefs=heroesOf(factionId);
 const owned=pool.filter(id=>heroUnlocked(p,id));
 // 军旗光环数值挂在阵营 hero 配置的 aura 字段上（不再按 hero id 写死在 tickRoster 里）。
 const entries={};pool.forEach(id=>{entries[id]=Object.assign(heroEntry(id),{aura:(heroDefs[id]&&heroDefs[id].aura)||null});});
 const standby=w.levelId<2?'':chooseStandbyHeroId({activeHeroId:w.heroId,standby:p.standby,ownedHeroIds:owned});
 w.roster={runId:Date.now().toString(36)+'-'+p.runs+'-'+w.levelId,active:w.heroId,standby,usedHeroes:[w.heroId],owned:owned.slice(),entries,officer:null,role:p.officerRole==='mobile'?'mobile':'guard',level:1,xp:0,loot:[],inventory:[],treasures:[],serial:0,itemSerial:1,kills:0,unitKills:{},swap:null,fade:20,retired:{},trial:null,camp:null,base:Object.assign({},base),makeConfig,bonusSnapshot:null};
 w.metaProgress=p;w.baseCombatConfig=Object.assign({},base);w.metaSnapshot=normalizeMeta(p.meta,metaWhitelistOf(factionId));
 // 持久装备/背包载入本局工作副本：r.inventory / entries[hero].equipment 可自由改，胜利结算才写回 meta。
 w.roster.inventory=copyInventory(w.metaSnapshot.inventory);
 w.roster.itemSerial=Math.max(1,Math.floor(Number(w.metaSnapshot.nextItemId)||1));
 pool.forEach(id=>{ entries[id].equipment=copyEquipmentSlots(w.metaSnapshot.equipment&&w.metaSnapshot.equipment[id]); });
 const home=w.structures.find(x=>x.kind==='keep');
 if(standby&&w.levelId>=2){const pos=safeSpot(w,home.x+230,home.y+180);const officer=createOfficer({heroId:standby,factionId,role:w.roster.role,mode:w.roster.role,team:'player',x:pos.x,y:pos.y,base:OFFICER_BASE});assignOfficer(w,officer);}
 else assignOfficer(w,null);
 // 招募营地锚点：优先取本关已占领的雇佣兵营地点位；它才是玩家实际带兵站过、可招募的营地。
 // 旧版锚到商路遗迹（anchor-ruins），与雇佣兵营地并非同一地标，导致「已占领营地」仍判未清理、提示试炼。
 const merc=w.structures&&w.structures.find(s=>s.kind==='mercenaryCamp'&&s.team==='player');
 const node=merc?{transform:{x:merc.x,y:merc.y}}:w.map.nodes.find(n=>(n.gameplay&&n.gameplay.tags||[]).includes('anchor-mercenary-camp'))||w.map.nodes.find(n=>(n.gameplay&&n.gameplay.tags||[]).includes('anchor-ruins'))||w.map.nodes.find(n=>n.id==='ruins');
 if(node&&w.levelId>=2)w.roster.camp={x:node.transform.x,y:node.transform.y,cleared:Boolean(merc&&merc.alive),recruited:false};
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
 // V1.1 局内宝物：英雄加成与圣物/天赋同口径叠加，只在本局 roster.treasures 生效。
 const tb=treasureBonus(w);b.heroAttackMul=(b.heroAttackMul||0)+tb.heroAttackMul;b.heroHealthMul=(b.heroHealthMul||0)+tb.heroHealthMul;b.heroSkillMul=(b.heroSkillMul||0)+tb.heroSkillMul;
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
 next.heroSpeed*=1+stats.speed;next.skillCooldowns=(next.skillCooldowns||[8,16,24]).map(x=>x*(1-Math.min(.2,e.skills.power*.025)));
 Object.assign(w.combatConfig,next);w.hero.id=r.active;w.hero.name=next.heroName;w.hero.primarySkill=next.heroSkill;w.hero.skill2=next.heroSkill2===null?null:Object.assign({},next.heroSkill2);w.hero.skill3=next.heroSkill3===null?null:Object.assign({},next.heroSkill3);w.hero.maxHealth=next.heroHealth;w.hero.health=full?next.heroHealth:clamp(next.heroHealth*ratio,0,next.heroHealth);
 w.heroId=r.active;w.heroName=next.heroName;refreshOfficer(w,full);
}
export function rosterKill(w,enemy,source){
 const r=w.roster;if(!r||enemy.rosterRewarded)return;enemy.rosterRewarded=true;
 if(enemy.trialId){if(r.trial&&enemy.trialId===r.trial.id)r.trial.defeated++;return;}
 r.kills++;const kind=source&&source.kind;const fId=w.faction?w.faction.id:DEFAULT_FACTION_ID;const kinds=rosterKinds(fId);if(kinds.indexOf(kind)!==-1)r.unitKills[kind]=(r.unitKills[kind]||0)+1;
 if(w.mode==='campaign') logEvent(w,'kill','击败'+(enemy.factionName||enemy.kindName||'敌兵'));
 r.xp+=Math.round((enemy.kind==='commander'?90:22)*(w.bonus.studyRelic?1.2:1));
 let old=r.level;while(r.level<10&&r.xp>=XP_LEVELS[r.level])r.level++;
 if(r.level!==old){refreshHero(w);announce(w,'队伍升到'+r.level+'级，已招募英雄均获得可独立分配的技能点。');}
 // 掉落频率下调：原来每 3 个击杀掉一件，现在每 6 个击杀掉一件，指挥官仍然必掉。
 if(r.kills%6===0||enemy.kind==='commander'){
 // 只在可掉落池（18 件）里取；合成专属装备不会直接掉落。拾取时才分配持久 item:<n>。
 const definition=EQUIPMENT_DROPS[(r.kills*7+w.levelId*3)%EQUIPMENT_DROPS.length];
 r.loot.push({id:'loot:'+ ++r.serial,definition:definition.id,grade:0,x:enemy.x,y:enemy.y});
 if(r.loot.length>INVENTORY_LIMIT)r.loot.shift();
 }
 // V1.1 局内宝物：首领/精英/关底敌将额外掉一件，第三关起开放；基线全在 level 2，零漂移。
 dropBattleTreasure(w,enemy);
}
export function officerTarget(w){const o=officerOf(w);return o&&o.alive&&!o.down&&o.hp>0?o:null;}
export function nearOwnedPoint(w){return w.structures.some(s=>s.alive&&s.team==='player'&&['keep','mine','lumberCamp','pass'].indexOf(s.kind)!==-1&&distance(s,w.hero)<(s.radius||90)+100);}
// 「交战中」按英雄当前的真实射程算（游侠 153 / 术士 117 / 铁卫 90），不再一律按 250 像素：
// 敌兵还在射程外时英雄本来就打不到，却会被当成交战而换不了人。
export function heroReach(w){const range=Number(w.combatConfig&&w.combatConfig.heroAttackRange)||90;return Math.max(60,range)+12;}
export function heroEngaged(w){const reach=heroReach(w);return w.hero.down||w.hero.hurtTime>0||Boolean(w.hero.attack)||w.enemies.some(e=>e.alive&&distance(e,w.hero)<reach&&campaignEnemyVisible(w,e)&&campaignLineOfSight(w,w.hero.x,w.hero.y,e.x,e.y));}
function swapHeroes(w){
 const r=w.roster,old=r.active,next=r.standby;if(!next)return;
 const fId=w.faction?w.faction.id:DEFAULT_FACTION_ID;
 r.entries[old].cooldowns=w.cooldowns.slice();r.active=next;r.standby=old;if(r.usedHeroes.indexOf(next)===-1)r.usedHeroes.push(next);
 for(let i=0;i<3;i++)w.cooldowns[i]=Math.max(w.cooldowns[i]||0,r.entries[next].cooldowns[i]||0);
 if(r.officer){
  r.officer.id=old;r.officer.heroId=old;r.officer.name=(resolveHero(fId,old)||{}).name||old;
  r.officer.hp=r.officer.maxHp;r.officer.down=false;r.officer.alive=true;
  assignOfficer(w,r.officer);
 } else {
  const p=safeSpot(w,w.hero.x+35,w.hero.y+35);
  const officer=createOfficer({heroId:old,factionId:fId,role:r.role,mode:r.role,team:'player',x:p.x,y:p.y,base:OFFICER_BASE});
  assignOfficer(w,officer);
 }
 r.fade=0;r.swap=null;w.hero.attack=null;w.hero.primarySkill=null;refreshHero(w);announce(w,'已切换'+(resolveHero(fId,next)||{}).name+'，军旗光环将在20秒内渐入。');
}
// 带队官（待命英雄）按同一套英雄技能表自动施放副技能：守城/随军时看到机会就放。
// 技能种类、冷却门槛与效果统一在 heroAutoSkills.js；真实 standby 英雄解析与自动施放骨架在 officerControl.js，这里只做本模式的日志播报。
function officerAutoSkill(w,o,foe,foeGap){
 const result=castOfficerAutoSkill(w,o,{foe,foeGap});
 if(result.ok)announce(w,result.hero.name+'·带队官施放'+result.skill.name+'。');
}
function auraFor(w,unit){
 const r=w.roster,sources=[];const radius=RULES.auraRadius*(1+Math.min(.3,(r.entries[r.active].skills.command||0)*.04+(w.bonus.windRelic ? .2 : 0)));
 if(!w.hero.down&&distance(unit,w.hero)<=radius)sources.push({id:r.active,strength:Math.min(1,r.fade/20)});
 const o=r.officer;if(o&&o.alive&&!o.down&&unit.role===r.role&&distance(unit,o)<=RULES.auraRadius*(1+Math.min(.3,(r.entries[o.id].skills.command||0)*.04+(w.bonus.windRelic ? .2 : 0))))sources.push({id:o.id,strength:Math.min(1,r.fade/20)});
 sources.sort((a,b)=>b.strength-a.strength);return sources[0]||null;
}
export function tickRoster(w,dt){
 const r=w.roster;if(!r||w.outcome)return;r.fade=Math.min(20,r.fade+dt);const tAura=treasureAura(w);
 if(r.swap){if(!nearOwnedPoint(w)||heroEngaged(w)){r.swap=null;announce(w,'换人中止：请留在己方点位并脱离战斗，不消耗国王令。');}else{r.swap.remaining-=dt;if(r.swap.remaining<=0)swapHeroes(w);}}
 const o=r.officer;
 if(o){
  if(o.hp<=0&&!o.down){o.down=true;o.retreat=OFFICER_REVIVE_SECONDS;o.hp=0;announce(w,'带队官倒地，城主安排后撤，不影响本局胜负。');}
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
  else {tickOfficerTimers(o,dt);
   // 有敌人且离岗不超过 sortie+60 就一直咬住（远了追、到了停手），没敌人才回岗；离岗超过 sortie+60 不会被引走。
   // 面向/接近/出手统一走共享 stepOfficerAssault；攻击回调仍走本模式伤害入口。
   const attack=()=>w.hooks.damageEnemy(foe,o.attackDamage||16,'officer-hit',o);
   if(foe&&(!anchor||distance(o,anchor)<=sortie+60)){stepOfficerAssault(w,o,dt,{ref:foe},{reach,moveAbove:reach-6,attackRange:reach,stopAt:reach-10,attackWhileMoving:true,attack});}
   else {
    // 离岗太远/没有可追击目标：先回锚点；但只要敌人已在 reach 内，仍按同一套骨架贴脸出手（不再追远敌）。
    if(foe&&foeGap<=reach)stepOfficerAssault(w,o,dt,{ref:foe},{reach,moveAbove:reach,attackRange:reach,stopAt:reach-10,attackWhileMoving:true,attack});
    if(anchor&&distance(o,anchor)>60){const dx=anchor.x-o.x,dy=anchor.y-o.y,length=Math.hypot(dx,dy)||1;o.facing={x:dx/length,y:dy/length};o.moving=moveCampaignUnit(w,o,anchor.x+45,anchor.y+55,o.speed||110,dt,55)>0;}
   }
   officerAutoSkill(w,o,foe,foeGap);}
 }
 for(const u of w.allies){if(!u.alive||u.kind==='worker')continue;resetAuraFields(u);const a=auraFor(w,u);
  // 光环读本族英雄配置的 aura；全部数值应用走 heroAura.js（与随机战共用同一份）。来源/渐入/岗位过滤仍由本模式 auraFor 决定。
  if(a){const aura=(r.entries[a.id]&&r.entries[a.id].aura)||null;
   if(aura)applyAuraToUnit(u,aura,a.strength,dt);
  }
  // 带队官坚壁阵：阵中近战友军同样减伤。
  const stanceOfficer=r.officer;
  if(stanceOfficer&&stanceOfficer.alive&&!stanceOfficer.down&&stanceOfficer.stanceRemaining>0&&distance(u,stanceOfficer)<=(stanceOfficer.stanceRadius||190)&&(Number(u.range)||0)<100)u.auraTaken*=1-Math.min(.8,stanceOfficer.stanceAllyReduce||0);
  if(w.bonus.oathRelic){if(u.role==='mobile')u.auraMove*=.95;else u.auraTaken*=.92;}
  // V1.1 局内宝物光环：叠在英雄光环之后，与 auraMove/auraTaken 同口径被战斗循环消费。
  if(tAura.move)u.auraMove*=1+tAura.move;if(tAura.taken)u.auraTaken*=1-tAura.taken;
  const keep=w.structures.find(s=>s.kind==='keep');if(w.bonus.lastRelic&&keep&&keep.hp<keep.maxHp*.5&&u.role==='mobile')u.auraTaken*=.92;
  if(w.bonus.medicRelic&&w.structures.some(s=>s.alive&&s.team==='player'&&distance(s,u)<240))u.hp=Math.min(u.maxHp,u.hp+u.maxHp*.005*dt*Math.max(0,Math.min(1,Number(u.healReduce)||1)));
 }
 if(r.camp&&!r.camp.cleared){const merc=w.structures&&w.structures.find(s=>s.kind==='mercenaryCamp'&&s.team==='player');if(merc&&merc.alive){r.camp.cleared=true;announce(w,'招募营地已占领，可在营地附近参加60秒试炼。');}}
 if(r.trial){r.trial.elapsed+=dt;if(r.trial.defeated>=r.trial.total){r.trial.won=true;}
  else if(r.trial.elapsed>=60||w.hero.down){const id=r.trial.id;w.enemies.forEach(e=>{if(e.trialId===id)e.alive=false;});r.trial=null;announce(w,'招募试炼结束，未获胜；没有扣招募费，可重新挑战。');}}
}
export function rosterAction(w,p,action,data={}){
 const r=w.roster;if(!r||w.outcome)return '当前不能进行局内操作。';const id=data.hero||r.active,e=r.entries[id];const fId=w.faction?w.faction.id:DEFAULT_FACTION_ID;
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
 if(action==='pickup'){
  const loot=r.loot.find(x=>x.id===data.id);if(!loot||distance(loot,w.hero)>110)return '请走到掉落物附近再拾取。';
  // V1.1 局内宝物：本局生效、不占持久背包、不写存档；拾取后立即刷新英雄属性。
  if(loot.treasure){const message=takeBattleTreasure(w,loot);refreshHero(w);return message;}
  if(r.inventory.length>=INVENTORY_LIMIT)return '背包已满（'+r.inventory.length+'/'+INVENTORY_LIMIT+'），请出售或装备物品。';
  const d=gearDefinition(loot.definition);if(!d)return '这件掉落物已失效。';
  // 拾取时把本局掉落物换成持久 item:<n>：持久背包里只存持久 id，loot 的 id 只在本局地上有效。
  const serial=nextPersistentSerial(r);
  const item={id:'item:'+serial,definition:d.id,grade:Math.max(0,Math.min(5,Math.floor(Number(loot.grade)||0)))};
  r.itemSerial=serial+1;
  r.loot.splice(r.loot.indexOf(loot),1);r.inventory.push(item);
  return '已拾取'+d.name+'（背包 '+r.inventory.length+'/'+INVENTORY_LIMIT+'）。';
 }
 if(action==='equip'){
  if(!e||r.owned.indexOf(id)===-1)return '该英雄尚未加入。';const item=r.inventory.find(x=>x.id===data.id);if(!item)return '物品已不在背包。';const d=gearDefinition(item.definition);if(!d||!e.equipment||EQUIPMENT_SLOTS.indexOf(d.slot)===-1)return '这件装备没有可用的槽位。';r.inventory.splice(r.inventory.indexOf(item),1);if(e.equipment[d.slot])r.inventory.push(e.equipment[d.slot]);e.equipment[d.slot]=item;if(id===r.active)refreshHero(w);else refreshOfficer(w);return d.name+'已装备。';
 }
 if(action==='unequip'){
  if(!e)return '英雄无效。';if(EQUIPMENT_SLOTS.indexOf(data.slot)===-1)return '没有这个装备栏。';if(!e.equipment[data.slot])return '这个装备栏为空。';
  if(r.inventory.length>=INVENTORY_LIMIT)return '背包已满（'+r.inventory.length+'/'+INVENTORY_LIMIT+'），请先腾出空位或出售物品。';
  r.inventory.push(e.equipment[data.slot]);e.equipment[data.slot]=null;if(id===r.active)refreshHero(w);else refreshOfficer(w);return '装备已放回背包。';
 }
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
 if(action==='sell'){const item=r.inventory.find(x=>x.id===data.id);if(!item)return '物品已不在背包。';const d=gearDefinition(item.definition);if(!d)return '这件装备已失效。';r.inventory.splice(r.inventory.indexOf(item),1);const income=gearSellPrice(item,w.bonus);w.resources.gold+=income;recordSupplementIncome(w,'equipment-sale',{gold:income});return '已出售'+d.name+'，获得'+income+'金币。';}
 if(action==='trial'){
  const merc=w.structures&&w.structures.find(s=>s.kind==='mercenaryCamp'&&s.team==='player');
  if(!r.camp||!r.camp.cleared||!merc||!merc.alive||distance(w.hero,r.camp)>240)return '先占领雇佣兵营地（带兵站进营地范围），再到营地附近试炼。';if(r.trial)return '试炼已开始。';const hero=heroIdsOf(fId).find(x=>!resolveHero(fId,x).gacha&&r.owned.indexOf(x)===-1);if(!hero)return '本族可试炼招募的英雄均已加入。';
  const id='trial:'+ ++r.serial;r.trial={id,hero,elapsed:0,defeated:0,total:3,won:false};
  for(let i=0;i<3;i++){const pos=safeSpot(w,r.camp.x+150+i*36,r.camp.y+110);w.enemies.push({id:id+':'+i,trialId:id,x:pos.x,y:pos.y,homeX:pos.x,homeY:pos.y,health:70,maxHealth:70,alive:true,external:true,kind:'trial',waveId:0,mission:'guard',squad:'',mode:'idle',radius:12,speed:72,attackDamage:10,attackRange:40,attackInterval:1.3,attackCooldown:1,stunRemaining:0,hurtTime:0,facing:{x:-1,y:0},returnTrail:[pos],demolitionTarget:'',demolitionMissionTarget:''});}
  return '60秒招募试炼开始：击败3名营地卫士后才可花金币招募。';
 }
 if(action==='recruit'){
  const merc=w.structures&&w.structures.find(s=>s.kind==='mercenaryCamp'&&s.team==='player');
  if(!r.trial||!r.trial.won||!r.camp||!merc||!merc.alive||distance(w.hero,r.camp)>240)return '先在营地赢得招募试炼。';const gold=playerGoldAvailable(w);if(gold<120)return '还差'+Math.ceil(120-gold)+'金币。';payPlayerResources(w,{gold:120});const next=r.trial.hero;r.owned.push(next);if(!Array.isArray(p.meta.recruited))p.meta.recruited=[];if(p.meta.recruited.indexOf(next)===-1)p.meta.recruited.push(next);saveProgress(p);if(r.standby)r.retired[r.standby]=true;r.standby=next;r.retired[next]=false;r.trial=null;r.camp.recruited=true;const pos=safeSpot(w,w.hero.x+40,w.hero.y+30);const officer=createOfficer({heroId:next,factionId:fId,role:r.role,mode:r.role,team:'player',x:pos.x,y:pos.y,base:OFFICER_BASE});assignOfficer(w,officer);refreshOfficer(w,true);return '已招募'+(resolveHero(fId,next)||{}).name+'；本局可作为待命英雄换人。';
 }
 if(action==='retire'){if(!r.standby)return '没有待命英雄。';r.retired[r.standby]=true;r.standby='';assignOfficer(w,null);return '待命英雄暂时退队，技能和装备保留，可免费再招。';}
 if(action==='rejoin'){const next=Object.keys(r.retired).find(x=>r.retired[x]&&x!==r.active);if(!next)return '没有可再招的离队英雄。';if(!nearOwnedPoint(w))return '请回己方点位再招。';if(r.standby)return '先让当前待命英雄退队。';r.standby=next;r.retired[next]=false;const pos=safeSpot(w,w.hero.x+40,w.hero.y+30);const officer=createOfficer({heroId:next,factionId:fId,role:r.role,mode:r.role,team:'player',x:pos.x,y:pos.y,base:OFFICER_BASE});assignOfficer(w,officer);refreshOfficer(w,true);return '英雄已免费归队，原技能和装备仍在。';}
 return '没有这项操作。';
}
export function settleRoster(w,p,report){
 const r=w.roster;if(!r)return;const fId=w.faction?w.faction.id:DEFAULT_FACTION_ID;const m=p.meta=normalizeMeta(p.meta,metaWhitelistOf(fId));if(m.recentRuns.indexOf(r.runId)!==-1)return;m.recentRuns.push(r.runId);m.recentRuns=m.recentRuns.slice(-30);
 if(w.outcome==='victory'){
  if(!report.first){p.medals+=1;report.medals=(report.medals||0)+1;}
  let overflow=0;
  const kinds=rosterKinds(fId);
  r.usedHeroes.forEach(id=>{const cur=Number(m.heroMastery[id])||0,next=cur+1;if(next>10)overflow+=heroMasteryMedals(next-10);m.heroMastery[id]=Math.min(10,next);});
  kinds.forEach(kind=>{const survived=w.allies.some(u=>u.alive&&u.kind===kind);const cur=Number(m.unitMastery[kind])||0,next=cur+(r.unitKills[kind]||0)+(survived?2:0);if(next>100)overflow+=unitMasteryMedals(next-100);m.unitMastery[kind]=Math.min(100,next);});
  if(overflow){p.medals+=overflow;report.overflowMedals=(report.overflowMedals||0)+overflow;}
  const key=String(w.levelId);m.threatBest[key]=Math.max(Number(m.threatBest[key])||0,w.threat||0);
  // 威胁等级解锁按本族关卡清单判断（人族九关，新阵营自己的章节数），不再写死 1..9 / cleared.length===9。
  const chapters=chaptersOf(fId);
  if(w.threat>0&&chapters.length&&chapters.every(level=>(m.threatBest[String(level.id)]||0)>=w.threat))m.highestThreat=Math.max(m.highestThreat,w.threat+1);
  if(chapters.length&&chapters.every(level=>p.cleared.includes(level.id)))m.highestThreat=Math.max(1,m.highestThreat);
  // 只有胜利结算才把本局工作副本写回持久装备/背包/序号；失败或中途退出保留进入本局前的 meta 原值。
  m.inventory=copyInventory(r.inventory);
  m.equipment={};
  Object.keys(r.entries).forEach(id=>{ m.equipment[id]=copyEquipmentSlots(r.entries[id].equipment); });
  m.nextItemId=nextPersistentSerial(r);
  m.debrief={runId:r.runId,studyDone:false};
  report.mastery=(resolveHero(fId,r.active)||{}).name+'熟练 +1';report.growth='等级/技能点每局重置；装备与背包已跨局保留，可在大厅「成长 → 装备」调整/合成；进修在大厅完成。'+(overflow?('已满级的熟练溢出折算战勋 +'+overflow+'，可去「成长 → 军功」升阶。'):'');
  const globalMeta=loadGlobalMeta();
  recordCodexClear(globalMeta,{factionId:fId,levelId:w.levelId,heroId:r.active});
  r.usedHeroes.forEach(id=>recordCodexClear(globalMeta,{factionId:fId,heroId:id}));
  kinds.forEach(kind=>{
   if((r.unitKills[kind]||0)>0||w.allies.some(u=>u.alive&&u.kind===kind))recordCodexUnit(globalMeta,fId,kind);
  });
  saveGlobalMeta(globalMeta);
 }
 recordCampaignCollection(w,p,report);
 saveProgress(p);
}
export function metaAction(p,action,data={}){
 data=data&&typeof data==='object'?data:{};const fId=p.factionId||DEFAULT_FACTION_ID;const m=p.meta=normalizeMeta(p.meta,metaWhitelistOf(fId)),d=m.debrief;
 if(action==='title'){const id=data.id||'';const title=CAMPAIGN_TITLES.find(t=>t.id===id);if(id&&(!title||!title.test(p,m)))return '称号尚未解锁。';m.collection.title=id;saveProgress(p);return title?'已展示称号：'+title.name+'。':'已取消展示称号。';}
 if(action==='study'){
  if(!d||d.studyDone)return '本次结算已进修或没有可用次数。';const hero=data.hero,key=data.key;if(!heroUnlocked(p,hero)||['power','vitality','command'].indexOf(key)===-1)return '请选择已解锁英雄和技能。';
  const studies=m.studies[hero]||(m.studies[hero]={});if((studies[key]||0)>=2)return '该技能已达进修上限。';studies[key]=(studies[key]||0)+1;d.studyDone=true;saveProgress(p);return '进修完成：下一局该项技能上限+1，可选出战或未出战英雄。';
 }
 // 大厅「装备」页：穿脱与合成直接写 meta 并立即保存（不影响战斗内工作副本；下一局 initializeRoster 读取）。
 if(action==='equip'){
  const hero=data.hero,itemId=data.itemId;
  if(!hero||!heroUnlocked(p,hero))return '该英雄尚未解锁，不能装备。';
  if(!m.equipment||typeof m.equipment!=='object')m.equipment={};
  if(!m.equipment[hero])m.equipment[hero]={weapon:null,armor:null,trinket:null};
  const slots=m.equipment[hero],item=m.inventory.find(x=>x.id===itemId);
  if(!item)return '物品已不在背包。';
  const def=gearDefinition(item.definition);if(!def||EQUIPMENT_SLOTS.indexOf(def.slot)===-1)return '这件装备没有可用的槽位。';
  const old=slots[def.slot]||null;
  m.inventory.splice(m.inventory.indexOf(item),1);
  if(old)m.inventory.push(old);
  slots[def.slot]=item;
  saveProgress(p);
  return '已为'+heroLabel(fId,hero)+'装备「'+def.name+'」'+(old?'，旧装备「'+equipmentName(old)+'」已放回背包。':'。');
 }
 if(action==='unequip'){
  const hero=data.hero,slot=data.slot;
  if(!hero||!heroUnlocked(p,hero))return '该英雄尚未解锁，不能操作装备。';
  if(EQUIPMENT_SLOTS.indexOf(slot)===-1)return '没有这个装备栏。';
  const slots=m.equipment&&m.equipment[hero],item=slots&&slots[slot];
  if(!item)return '这个装备栏为空。';
  if(m.inventory.length>=INVENTORY_LIMIT)return '背包已满（'+m.inventory.length+'/'+INVENTORY_LIMIT+'），无法卸下装备；请先合成或出售。';
  slots[slot]=null;m.inventory.push(item);
  saveProgress(p);
  return '已卸下「'+equipmentName(item)+'」并放回背包。';
 }
 if(action==='synthesize'){
  const inventory=Array.isArray(m.inventory)?m.inventory:[];
  let recipe=null,chosen=[];
  const hasItemIds=data.itemIds!==undefined&&data.itemIds!==null;
  let auto=!hasItemIds;
  if(hasItemIds){
   if(!Array.isArray(data.itemIds))return '合成原料格式不正确。';
   if(data.itemIds.some(id=>typeof id!=='string'||!id))return '合成原料格式不正确。';
   if(new Set(data.itemIds).size!==data.itemIds.length)return '合成槽内有重复的装备，每件装备只能使用一次。';
   if(data.itemIds.length){
    const items=[];
    for(const id of data.itemIds){
     const item=inventory.find(x=>x.id===id);
     if(!item){
      const equipped=findEquippedItem(m,id);
      if(equipped)return '原料「'+equipmentName(equipped.item)+'」已穿戴，请先卸下再合成。';
      return '背包中没有这件合成原料。';
     }
     items.push(item);
    }
    recipe=matchEquipmentRecipe(items.map(item=>item.definition));
    if(!recipe)return '所选装备不匹配任何合成配方。';
    if(data.recipeId!==undefined&&data.recipeId!==null&&data.recipeId!==''){
     const selected=recipeById(String(data.recipeId));if(!selected)return '没有这个合成配方。';if(selected.id!==recipe.id)return '所选装备与配方不匹配。';
    }
    chosen=items;auto=false;
   } else if(!data.recipeId)return '合成槽为空，请先放入原料。';
   else auto=true;
  }
  if(auto){
   if(!data.recipeId)return '请选择合成配方，或放入合成槽中的装备。';
   recipe=recipeById(String(data.recipeId));if(!recipe)return '没有这个合成配方。';
   const used=new Set(),missing=[];
   for(const definition of recipe.ingredients){
    const item=inventory.find(x=>!used.has(x.id)&&x.definition===definition);
    if(item){used.add(item.id);chosen.push(item);}else missing.push(definition);
   }
   if(missing.length){
    const labels=missing.map(def=>{const d=gearDefinition(def);const equipped=Object.values(m.equipment||{}).some(slots=>slots&&EQUIPMENT_SLOTS.some(slot=>slots[slot]&&slots[slot].definition===def));return '「'+((d&&d.name)||def)+'」'+(equipped?'（已穿戴，需先卸下）':'');});
    return '背包中缺少合成原料：'+labels.join('、')+'。';
   }
  }
  // 消耗 k 件、加入 1 件后仍不得超过持久背包上限；原料和产物都只经由持久背包流转。
  const resultLength=inventory.length-chosen.length+1;
  if(resultLength>INVENTORY_LIMIT)return '背包空间不足：合成后会有 '+resultLength+' 件，超过上限 '+INVENTORY_LIMIT+' 件；请先腾出空位。';
  const consumed=new Set(chosen.map(item=>item.id));
  m.inventory=m.inventory.filter(item=>!consumed.has(item.id));
  const serial=Math.max(1,Math.floor(Number(m.nextItemId)||1));
  const resultItem={id:'item:'+serial,definition:recipe.result,grade:0};
  m.inventory.push(resultItem);m.nextItemId=serial+1;
  saveProgress(p);
  return '合成成功：消耗 '+chosen.length+' 件装备，获得「'+equipmentName(resultItem)+'」。';
 }
 if(action==='slot-upgrade'){
  const slot=data.slot;if(['weapon','armor','trinket'].indexOf(slot)===-1)return '没有这个装备槽位。';
  const level=m.slotUpgrades[slot];
  const cost=slotUpgradeCost(level);if(m.materials<cost)return '材料不足：'+SLOT_NAMES[slot]+'升到 +'+(level+1)+' 需 '+cost+' 份，现有 '+m.materials+' 份。';
  m.materials-=cost;m.slotUpgrades[slot]=level+1;saveProgress(p);return SLOT_NAMES[slot]+'强化到 +'+m.slotUpgrades[slot]+'，每档攻击/生命 +'+Math.round(SLOT_UPGRADE_RULES.step*100)+'%。';
 }
 if(action==='threat'){const chapters=chaptersOf(fId);const cleared=chapters.length&&chapters.every(level=>p.cleared.includes(level.id));const max=Math.max(cleared?1:0,m.highestThreat),v=Math.floor(Number(data.value)||0);if(v<0||v>max)return '这个威胁等级还未解锁。';p.threat=v;saveProgress(p);return '下次出征使用威胁等级'+v+'。';}
 if(action==='standby'){if(data.hero===p.hero||!heroUnlocked(p,data.hero))return '待命英雄须已解锁且不同于出战英雄。';p.standby=data.hero;saveProgress(p);return '待命英雄已设置。';}
 if(action==='default-role'){p.officerRole=data.role==='mobile'?'mobile':'guard';saveProgress(p);return '默认带队岗位已保存。';}
 return '没有这项永久成长操作。';
}
