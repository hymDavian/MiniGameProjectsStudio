import { campaignEnemyVisible } from './campaignOrders.js';
import { recordSupplementIncome } from './workerEconomy.js';
import { sideMissionsOf, DEFAULT_FACTION_ID } from '../config/factions/registry.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// 支线目标内容读本族 campaign.sideMissions（人族九关内容在 config/campaign.js 的 CHAPTER_SIDE_MISSIONS）；
// 新阵营没配时只保留空的章节容器（末波敌将等通用字段仍照常工作），不套用人族支线。
export function sceneNodeActive(node,level){const tags=node.gameplay&&node.gameplay.tags||[];const list=tags.filter(x=>/^level-\d+$/.test(x));return !list.length||list.includes('level-'+level);}
export function initializeChapter(w){
 const missions=sideMissionsOf(w.faction?w.faction.id:DEFAULT_FACTION_ID);
 const spec=Array.isArray(missions)?missions[w.levelId-1]:null;
 const node=w.map.document.nodes.find(n=>(n.gameplay&&n.gameplay.tags||[]).includes('chapter-objective')&&sceneNodeActive(n,w.levelId));
 if(!spec){w.chapter={title:'',brief:'',type:'none',rewards:{},marker:null,held:0,done:false,claimed:false,commanderDefeated:false};return;}
 w.chapter={title:spec[0],brief:spec[1],type:spec[2],rewards:spec[3],marker:node?{x:node.transform.x,y:node.transform.y,name:node.name}:null,held:0,done:false,claimed:false,commanderDefeated:false};
}
export function chapterKill(w,e){if(w.chapter&&e.kind==='commander')w.chapter.commanderDefeated=true;}
export function tickChapter(w,dt){const q=w.chapter;if(!q||q.done||!q.marker)return;const at=w.allies.filter(u=>u.alive&&u.kind!=='worker'&&distance(u,q.marker)<150),hero=distance(w.hero,q.marker)<180&&!w.hero.down;const owned=kind=>w.structures.some(s=>s.kind===kind&&s.alive&&s.team==='player');let condition=false;
 if(['visit','scout','ford','high'].includes(q.type))condition=hero&&at.length>0&&campaignEnemyVisible(w,q.marker);
 if(q.type==='ford')condition=condition&&Boolean(w.terrain.bridge&&w.terrain.bridge.broken);
 if(q.type==='high')condition=condition&&w.terrain.high.some(z=>Math.abs(w.hero.x-z.x)<=z.w/2&&Math.abs(w.hero.y-z.y)<=z.h/2);
 if(q.type==='mine-hold'||q.type==='rescue'){const safe=!w.enemies.some(e=>e.alive&&distance(e,q.marker)<200),qualified=q.type==='rescue'?at.some(u=>u.role==='mobile'):at.length>0&&owned('mine');q.held=qualified&&safe?q.held+dt:0;condition=q.held>=20;}
 if(q.type==='two-posts')condition=owned('mine')&&owned('lumberCamp');if(q.type==='commander')condition=q.commanderDefeated;
 if(condition){q.done=true;Object.keys(q.rewards).forEach(k=>w.resources[k]=(Number(w.resources[k])||0)+q.rewards[k]);recordSupplementIncome(w,'chapter',q.rewards);q.claimed=true;w.feedback='支线完成：'+q.title+'补给已入库。';w.log.push({t:Math.round(w.elapsed),kind:'chapter',text:w.feedback});if(w.log.length>60)w.log.shift();if(w.economy)w.economy.chapterRewards=Object.assign({},q.rewards);}
}
export function chapterMissionTarget(w,e){if(!e.waveId||e.mission!=='assault'||e.squad==='keep')return null;const kind=e.squad==='flank-mine'?'mine':e.squad==='flank-lumber'?'lumberCamp':e.squad==='flank-pass'?'pass':'';return kind?w.structures.find(s=>s.kind===kind&&s.alive&&s.team==='player')||null:null;}
