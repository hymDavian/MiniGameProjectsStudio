import { list, button, h, p } from './emberParts.js';
export const POINTS = [
  {id:'ruins',name:'晶矿废墟',description:'魔晶与自爆来袭。先建防线，再开始采集。',lock:''},
  {id:'forest',name:'腐化森林',description:'毒雾与飞行敌人，准备对空火力。',lock:'需金属200与图书馆1级'},
  {id:'library',name:'古代书库',description:'护盾敌人与漫长读条。',lock:'需图纸《书库遗志》'},
  {id:'rift',name:'裂隙',description:'更高强度与额外词缀。',lock:'需3张图纸与图书馆2级'},
  {id:'crypt',name:'地下石室',description:'盾卫与幽魂盘踞的石砌拱廊，采魔晶并追索散落图纸。',lock:'需图书馆1级'}
];
export const BUILDINGS=[['workshop','工坊','workshop'],['library','图书馆','library'],['greenhouse','温室','greenhouse'],['altar','祭坛','altar'],['warehouse','仓库','warehouse'],['ringWorkshop','戒指工坊','ring_workshop'],['trainingGround','训练场','training_ground']];
export const TECH_GROUPS=[['ring','戒指',['ringCapacity','stack','packing']],['salvage','回收',['salvage']],['auto','自动防守',['autoRepair','autoUpgrade','autoSkill','autoHarvest','towerPower']],['hero','英雄',['heroAura','heroYield','healing']],['gather','采集',['harvest','rarity']],['insurance','护符',['insurance']]];
export const TECH_NAMES={ringCapacity:'戒指扩容',stack:'材料堆叠',packing:'整束打包',salvage:'残骸回收',towerPower:'塔基础强化',autoRepair:'自动修复',autoUpgrade:'自动升级',autoSkill:'自动技能',autoHarvest:'自动采集',heroAura:'英雄光环',heroYield:'探索收益',healing:'重伤恢复',harvest:'采集提速',rarity:'稀有提升',insurance:'归魂护符'};
const FALLBACK_HEROES=[{id:'mage',name:'余烬法师',art:'mage'},{id:'second',name:'漫游法师',art:'second'},{id:'third',name:'守塔卫士',art:'third'}];
export function heroes(view){return list(view.heroes).length?list(view.heroes):FALLBACK_HEROES;}
export function heroArt(def,index){return def.art || (def.asset && def.asset.replace(/^hero_/,'')) || def.assetKey || ['mage','second','third'][index] || 'mage';}
export function heroState(view,id){return view.profile?.heroes?.[id];}
export function ownedHero(view,id){const state=heroState(view,id);return state!==undefined ? state!==false && state?.owned!==false && state?.unlocked!==false : id==='mage';}
export function inventory(view){return view.profile?.inventory || view.profile?.materials || {};}
export function moduleDefinitions(view){return list(view.moduleDefinitions || view.catalog?.modules);}
export function modules(view){return list(view.profile?.modules);}
export function moduleKind(item){return item.kind || item.definitionId || item.type || item.id;}
export function pointState(view,def){
 const explicit=view.pointStates?.[def.id],unlocked=view.profile?.progress?.unlockedPoints || view.profile?.unlockedPoints;
 if(explicit)return {unlocked:explicit.unlocked!==false && explicit.available!==false,reason:explicit.reason || explicit.message || def.lock};
 if(typeof def.unlocked==='boolean')return {unlocked:def.unlocked,reason:def.lockReason || def.lock};
 return {unlocked:def.id==='ruins' || Array.isArray(unlocked)&&unlocked.includes(def.id),reason:def.lockReason || def.lock};
}
export function homeState(ui){
 if(!ui.local.home)ui.local.home={facilityId:'workshop',facilityMode:'upgrade',researchBranch:'ring',researchIndex:0,heroId:'mage',heroMode:'profile',codexPage:0,codexEntry:0,shopPage:0,orderPage:0,departureOpen:false,departureSheet:'',modulePage:0,readingTitle:'',readingText:''};
 return ui.local.home;
}
export function homeButton(id,label,patch,options={}){return button(id,label,null,{}, {...options,local:{home:patch}});}
export function homePager(id,index,total,field){
 const count=Math.max(1,total),current=Math.max(0,Math.min(count-1,index));
 return h('nav',id,{class:'em-home-pager','aria-label':'分页选择'},[
 homeButton(id+'-prev','‹',{[field]:current-1},{disabled:current<=0,ariaLabel:'上一项'}),
 p(id+'-page',(current+1)+' / '+count),
 homeButton(id+'-next','›',{[field]:current+1},{disabled:current>=count-1,ariaLabel:'下一项'})]);
}
export function homeRead(id,title,text){return homeButton(id,'说明',{readingTitle:title,readingText:String(text || '暂无额外说明')},{class:'em-home-mini',ariaLabel:'查看'+title+'完整说明'});}
export function requirementText(view,key,def={}){
 const q=view.homeQuotes?.[key];
 if(q?.requirements?.length)return q.requirements.filter(item=>!item.met).map(item=>item.message).join('；') || '前置已满足';
 return q?.message || q?.reason || (typeof def.requirements==='string'?def.requirements:'');
}
