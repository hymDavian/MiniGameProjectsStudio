// 免费收藏只记录真实本地战役事实；不签发宝石、券、月卡或付费资格。
import { normalizeMeta, countOwnedEquipment } from '../config/campaignExpansion.js';
import { DEFAULT_FACTION_ID, resolveHero, heroIdsOf, chaptersOf, relicsOf, metaWhitelistOf } from '../config/factions/registry.js';
import { heroUnlocked, unlockedRelics } from './progress.js';
const count=v=>{const n=Number(v);return Number.isFinite(n)?Math.max(0,Math.min(1000000000,Math.floor(n))):0;};
export const CAMPAIGN_TITLES=[
 {id:'road-warden',name:'商路守望者',brief:'通关商路清野',test:(p,m)=>p.cleared.includes(1)},
 {id:'mine-keeper',name:'银脉守备官',brief:'通关矿点争夺',test:(p,m)=>p.cleared.includes(2)},
 {id:'night-scout',name:'夜行斥候',brief:'通关夜袭',test:(p,m)=>p.cleared.includes(3)},
 {id:'city-bulwark',name:'王城壁垒',brief:'通关坚守三刻',test:(p,m)=>p.cleared.includes(4)},
 {id:'ford-pathfinder',name:'浅滩开拓者',brief:'完成断桥关支线并胜利',test:(p,m)=>Boolean(m.collection.levels[5]&&m.collection.levels[5].sideDone)},
 {id:'highland-vanguard',name:'高地先锋',brief:'通关高地',test:(p,m)=>p.cleared.includes(7)},
 {id:'ironbreaker',name:'破壁者',brief:'通关铁壁',test:(p,m)=>p.cleared.includes(8)},
 {id:'crown-conqueror',name:'铁冠归来',brief:'通关本族全部关卡',test:(p,m)=>chaptersOf(p.factionId||DEFAULT_FACTION_ID).every(l=>p.cleared.includes(l.id))},
 {id:'commander-slayer',name:'斩将者',brief:'胜利结算中击败王庭末波敌将',test:(p,m)=>m.collection.totals.commanders>=1},
 {id:'veteran-banner',name:'百战军旗',brief:'累计击败100名敌人',test:(p,m)=>m.collection.totals.kills>=100},
 {id:'master-smith',name:'军械收藏家',brief:'拥有10件装备（背包+已穿戴）',test:(p,m)=>countOwnedEquipment(m)>=10},
 {id:'relic-curator',name:'圣物藏家',brief:'解锁本族全部圣物',test:(p,m)=>unlockedRelics(p).length===relicsOf(p.factionId||DEFAULT_FACTION_ID).length},
 {id:'three-heroes',name:'三军统领',brief:'本族免费英雄熟练全部达到10',test:(p,m)=>heroIdsOf(p.factionId||DEFAULT_FACTION_ID).filter(id=>!resolveHero(p.factionId||DEFAULT_FACTION_ID,id).gacha).every(id=>(m.heroMastery[id]||0)>=10)},
 {id:'seasoned-regent',name:'经略有方',brief:'累计真实下达50次指标/指挥变更',test:(p,m)=>m.collection.totals.commands>=50},
 // 军需兑换称号：只供展示，不加战力；拥有资格来自服务器资产，本地只缓存已购记录。
 {id:'gilded-crown',name:'金冠领主',brief:'军需兑换称号 · 纯展示',price:329,asset:'title_gilded',test:(p,m)=>Array.isArray(m.collection.owned)&&m.collection.owned.indexOf('gilded-crown')!==-1},
 {id:'azure-standard',name:'苍蓝军旗',brief:'军需兑换称号 · 纯展示',price:669,asset:'title_azure',test:(p,m)=>Array.isArray(m.collection.owned)&&m.collection.owned.indexOf('azure-standard')!==-1},
 {id:'iron-legate',name:'铁冠使节',brief:'军需兑换称号 · 纯展示',price:1289,asset:'title_legate',test:(p,m)=>Array.isArray(m.collection.owned)&&m.collection.owned.indexOf('iron-legate')!==-1}
];
/** 可用宝石在军需兑换的称号；界面与资产同步共用这一份。 */
export const SHOP_TITLES=CAMPAIGN_TITLES.filter(t=>Boolean(t.price));
export function recordCampaignCollection(world,progress,report){
 const m=progress.meta,c=m.collection,r=world.roster;if(!r||c.history.some(x=>x.runId===r.runId))return;
 const victory=world.outcome==='victory',level=String(world.levelId),old=c.levels[level]||{wins:0,defeats:0,bestSeconds:0,bestKeep:0,sideDone:false};
 const seconds=count(report.seconds),keepRate=Math.min(100,count(report.keepRate));
 const rec={runId:r.runId,levelId:world.levelId,outcome:victory?'victory':'defeat',hero:r.active,seconds,keepRate,kills:count(world.combat.kills),trained:count(world.stats.trained),lost:count(world.stats.lost),deaths:count(world.combat.deaths),medals:count(report.medals),threat:count(world.threat),sideDone:Boolean(world.chapter&&world.chapter.done)};
 old[victory?'wins':'defeats']++;
 if(victory){old.bestSeconds=old.bestSeconds>0?Math.min(old.bestSeconds,seconds):seconds;old.bestKeep=Math.max(old.bestKeep,keepRate);old.sideDone=old.sideDone||rec.sideDone;}
 c.levels[level]=old;c.history.push(rec);c.history=c.history.slice(-20);
 const t=c.totals;t[victory?'wins':'defeats']=(t[victory?'wins':'defeats']||0)+1;
 ['kills','trained','lost'].forEach(key=>t[key]=count(t[key])+rec[key]);t.heroDowns=count(t.heroDowns)+rec.deaths;
 t.commands=count(t.commands)+count(world.stats.commandChanges)+count(world.stats.quotaChanges);
 if(victory&&world.chapter&&world.chapter.commanderDefeated)t.commanders=count(t.commanders)+1;
 ['gold','wood','stone','food'].forEach(key=>{const field='delivered'+key[0].toUpperCase()+key.slice(1);t[key]=count(t[key])+count(world.economy&&world.economy[field]);});
 report.collection='战绩已记录：'+(victory?'胜利':'撤军/战败')+' · 本关 '+old.wins+' 胜 · 免费收藏与称号可在大厅查看。';
}
export function collectionSummary(progress){
 const factionId=progress.factionId||DEFAULT_FACTION_ID;
 const m=normalizeMeta(progress.meta,metaWhitelistOf(factionId)),titles=CAMPAIGN_TITLES.map(t=>({id:t.id,name:t.name,brief:t.brief,price:t.price||0,unlocked:Boolean(t.test(progress,m))}));
 const selected=titles.find(t=>t.id===m.collection.title&&t.unlocked);
 // 下一关/通关统计按本族章节走（人族九关；新阵营章节数与 id 由配置决定）。
 const chapters=chaptersOf(factionId);
 const next=chapters.find(l=>!progress.cleared.includes(l.id));
 const preview=next?Object.assign({},progress,{cleared:progress.cleared.concat(next.id)}):null;
 const pool=heroIdsOf(factionId);
 const unlocks=preview?pool.filter(id=>!heroUnlocked(progress,id)&&heroUnlocked(preview,id)).map(id=>resolveHero(factionId,id).name).concat(unlockedRelics(preview).filter(r=>!unlockedRelics(progress).some(old=>old.id===r.id)).map(r=>r.name)):[];
 return{meta:m,titles,selected:selected?selected.name:'暂无称号',heroes:pool.filter(id=>heroUnlocked(progress,id)).length,heroTotal:pool.length,relics:unlockedRelics(progress).length,next:next?'下一目标：第'+next.id+'关 '+next.name+(unlocks.length?'；通关后新增：'+unlocks.join('、'):'；完成后继续推进战役。'):(chapters.length?'本族战役已通关：可继续周目、熟练、装备与圣物搭配。':'本族尚未配置战役关卡。')};
}
