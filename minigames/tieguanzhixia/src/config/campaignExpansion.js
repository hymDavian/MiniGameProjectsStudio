// 完整英雄系统的固定内容；局内物品绝不作为付费资产。
export const ROSTER_RULES = { maxLevel: 10, swapSeconds: 15, auraFade: 20, auraRadius: 280, recruitGold: 120, trialSeconds: 60, blueprintLimit: 24, officerReach: 110, officerSortie: 320 };
// 局外槽位强化：武器/护甲/饰品三条永久等级，大厅用锻造材料无限升级；局内捡到对应槽位装备自动套用该等级加成。
// 不设档位上限，每档攻击/生命 +12%（移速不吃加成），升到下一档消耗 costBase×(当前等级+1) 份材料。
export const SLOT_UPGRADE_RULES = { max: Infinity, step: 0.12, costBase: 2 };
export function slotUpgradeCost(level) { const cur = Math.max(0, Math.floor(Number(level) || 0)); return SLOT_UPGRADE_RULES.costBase * (cur + 1); }
export function slotUpgradeMul(level) { return 1 + Math.max(0, Math.floor(Number(level) || 0)) * SLOT_UPGRADE_RULES.step; }
// 军功阶：战勋的无限去向。天赋只有 21 项，点满后战勋继续升阶：每阶全体部队与英雄攻击、生命 +0.5%，
// 消耗逐阶递增且不封顶（第 n 阶 = base + step × n），后期一直有得花、也一直有小幅收益。
export const RANK_RULES = {
    base: 10, step: 5, perRank: 0.005,
    tiers: [
        { min: 0, name: '王城民团' }, { min: 1, name: '什长' }, { min: 3, name: '百夫长' }, { min: 6, name: '校尉' },
        { min: 10, name: '都尉' }, { min: 15, name: '镇将' }, { min: 22, name: '柱国' }, { min: 30, name: '大元帅' }, { min: 45, name: '铁冠名将' },
    ],
};
export function rankCost(rank) { return RANK_RULES.base + RANK_RULES.step * Math.max(0, Math.floor(Number(rank) || 0)); }
export function rankName(rank) {
    const value = Math.max(0, Math.floor(Number(rank) || 0));
    let out = RANK_RULES.tiers[0].name;
    RANK_RULES.tiers.forEach(tier => { if (value >= tier.min) out = tier.name; });
    return out;
}
// 材料熔炼：用不完的锻造材料可熔成战勋，于是「材料 → 战勋 → 军功阶」也是一条没有终点的链。
export const SMELT_RULES = { materialPer: 10, medals: 2 };
// 熟练度溢出：满级后继续拿到的熟练自动折战勋，抽卡奖励与战后结算共用这一套换算。
export const OVERFLOW_RULES = { unitPointsPerMedal: 5, heroLevelMedals: 3 };
export function unitMasteryMedals(overflowPoints) {
    return Math.floor(Math.max(0, Math.floor(Number(overflowPoints) || 0)) / OVERFLOW_RULES.unitPointsPerMedal);
}
export function heroMasteryMedals(overflowPoints) {
    return Math.max(0, Math.floor(Number(overflowPoints) || 0)) * OVERFLOW_RULES.heroLevelMedals;
}
export const XP_LEVELS = [0, 40, 90, 155, 235, 330, 435, 550, 680, 825];
export const EQUIPMENT = [
 {id:'iron-sword',name:'城卫长剑',slot:'weapon',attack:0.06,health:0,speed:0,price:18},
 {id:'ash-bow',name:'白蜡木弓',slot:'weapon',attack:0.08,health:0,speed:0,price:22},
 {id:'ember-staff',name:'余烬法杖',slot:'weapon',attack:0.10,health:0,speed:-0.02,price:26},
 {id:'vanguard-blade',name:'先锋之刃',slot:'weapon',attack:0.12,health:0,speed:0.02,price:35},
 {id:'cliff-spear',name:'崖风长枪',slot:'weapon',attack:0.10,health:0.04,speed:0,price:32},
 {id:'crown-edge',name:'铁冠誓刃',slot:'weapon',attack:0.15,health:0.05,speed:0,price:45},
 {id:'linen-coat',name:'行军布衣',slot:'armor',attack:0,health:0.08,speed:0.02,price:16},
 {id:'iron-mail',name:'城卫锁甲',slot:'armor',attack:0,health:0.15,speed:-0.03,price:25},
 {id:'river-coat',name:'河湾轻甲',slot:'armor',attack:0,health:0.10,speed:0.04,price:28},
 {id:'rampart-plate',name:'壁垒胸甲',slot:'armor',attack:-0.02,health:0.22,speed:-0.04,price:36},
 {id:'night-cloak',name:'夜行披风',slot:'armor',attack:0.04,health:0.10,speed:0.03,price:34},
 {id:'royal-plate',name:'王庭重甲',slot:'armor',attack:0,health:0.26,speed:-0.03,price:45},
 {id:'copper-ring',name:'铜纹指环',slot:'trinket',attack:0.03,health:0.03,speed:0,price:14},
 {id:'scout-charm',name:'斥候护符',slot:'trinket',attack:0,health:0.03,speed:0.06,price:20},
 {id:'banner-knot',name:'军旗绳结',slot:'trinket',attack:0.04,health:0.06,speed:0,price:24},
 {id:'ford-stone',name:'浅滩石坠',slot:'trinket',attack:0.03,health:0.05,speed:0.04,price:30},
 {id:'sun-seal',name:'晨曦印章',slot:'trinket',attack:0.06,health:0.08,speed:0,price:38},
 {id:'iron-crown-shard',name:'铁冠碎片',slot:'trinket',attack:0.08,health:0.08,speed:0.03,price:48}
];
export const SLOT_NAMES = { weapon:'武器', armor:'护甲', trinket:'饰品' };
export const SKILL_NAMES = { power:'主动技强化', vitality:'坚韧', command:'军旗统御' };
export const EXTRA_RELICS = [
 {id:'relic-shepherd',name:'牧羊人的铃',brief:'机动行军+20%；至少留2名王城守备',effect:{key:'mobileMarch',value:.2},unlockLevel:2},
 {id:'relic-cliff',name:'断崖徽记',brief:'高打低再+10%；低地受到伤害+10%',effect:{key:'cliffRelic',value:1},unlockLevel:7},
 {id:'relic-water',name:'水纹石',brief:'近战兵浅滩不减速；不解锁深水',effect:{key:'fordRelic',value:1},unlockLevel:5},
 {id:'relic-smith-anvil',name:'铁匠旧砧',brief:'装备出售所得减少20%',effect:{key:'anvilRelic',value:1},unlockLevel:4},
 {id:'relic-wind',name:'风向旗',brief:'军旗范围+20%；英雄攻击-4%',effect:{key:'windRelic',value:1},unlockLevel:3},
 {id:'relic-oath',name:'守城誓约',brief:'守备减伤+8%；机动移速-5%',effect:{key:'oathRelic',value:1},unlockLevel:4},
 {id:'relic-march',name:'远征罗盘',brief:'机动行军+10%；王城初始生命-8%',effect:{key:'marchRelic',value:1},unlockLevel:6},
 {id:'relic-medic',name:'军医药匣',brief:'己方基地附近部队缓慢回血；训练时间+8%',effect:{key:'medicRelic',value:1},unlockLevel:3},
 {id:'relic-ember',name:'余烬灯',brief:'主动技伤害+10%；英雄最大生命-6%',effect:{key:'emberRelic',value:1},unlockLevel:7},
 {id:'relic-coin',name:'旧王铸币',brief:'装备出售所得+25%',effect:{key:'coinRelic',value:1},unlockLevel:2},
 {id:'relic-study',name:'学者手札',brief:'局内经验+20%；英雄普攻-5%',effect:{key:'studyRelic',value:1},unlockLevel:3},
 {id:'relic-heart',name:'石心吊坠',brief:'英雄生命+10%；移动速度-4%',effect:{key:'heartRelic',value:1},unlockLevel:6},
 {id:'relic-star',name:'晨星徽章',brief:'新兵初始冷却缩短；兵种训练时间+5%',effect:{key:'starRelic',value:1},unlockLevel:8},
 {id:'relic-last',name:'最后的军旗',brief:'王城半血时机动临时减伤；英雄普攻-3%',effect:{key:'lastRelic',value:1},unlockLevel:9}
];
export function gearDefinition(id) { return EQUIPMENT.find(item=>item.id===id); }
// 装备基础战力：把攻击/生命/移速折算成一个便于比较的数字。同槽位装备共享局外槽位等级，对比时倍率一致，这里只比基础属性。
export function gearPower(item) {
 const d = item ? gearDefinition(item.definition) : null;
 if (!d) return 0;
 // 移速不吃槽位强化加成（和英雄属性结算一致），所以只对攻击与生命乘槽位系数。
 return Math.round(d.attack * 600 + d.health * 500 + d.speed * 400);
}
// 出售装备的金币收入：铁匠旧砧 -20%、旧王铸币 +25%，与局内出售结算同一公式。
export function gearSellPrice(item, bonus) {
 const d = item ? gearDefinition(item.definition) : null;
 if (!d) return 0;
 return Math.floor(d.price * (bonus && bonus.anvilRelic ? .8 : 1) * (bonus && bonus.coinRelic ? 1.25 : 1));
}
export function freshMeta() { return { version:1, heroMastery:{}, unitMastery:{}, studies:{}, blueprints:[], threatBest:{}, highestThreat:0, debrief:null, recentRuns:[], materials:0, slotUpgrades:{weapon:0,armor:0,trinket:0}, rank:0, gacha:{pity:0,total:0,history:[],ops:[]}, collection:{version:1,title:'',owned:[],totals:{},levels:{},history:[]} }; }
export function normalizeMeta(raw) {
 const r=raw&&typeof raw==='object'?raw:{},m=freshMeta(),heroes=['guard','ranger','mage','lancer'];
 heroes.forEach(id=>{m.heroMastery[id]=Math.max(0,Math.min(10,Math.floor(Number(r.heroMastery&&r.heroMastery[id])||0)));const source=r.studies&&r.studies[id]||{};m.studies[id]={};['power','vitality','command'].forEach(key=>m.studies[id][key]=Math.max(0,Math.min(2,Math.floor(Number(source[key])||0))));});
 ['shield','archer','rider','wader','medic','flyer'].forEach(id=>m.unitMastery[id]=Math.max(0,Math.min(100,Math.floor(Number(r.unitMastery&&r.unitMastery[id])||0))));
 m.respecOperations=(Array.isArray(r.respecOperations)?r.respecOperations:[]).filter(x=>typeof x==='string'&&x.length<100).slice(-100);
 m.recruited=(Array.isArray(r.recruited)?r.recruited:[]).filter((id,i,a)=>heroes.includes(id)&&a.indexOf(id)===i);
 m.blueprints=(Array.isArray(r.blueprints)?r.blueprints:[]).filter(x=>x&&gearDefinition(x.definition)).slice(0,24).map(x=>{return{id:x.definition,definition:x.definition,grade:0};});
 m.recentRuns=(Array.isArray(r.recentRuns)?r.recentRuns:[]).filter(x=>typeof x==='string'&&x.length<80).slice(-30);
 m.materials=Math.max(0,Math.floor(Number(r.materials)||0));m.rank=Math.max(0,Math.min(100000,Math.floor(Number(r.rank)||0)));m.highestThreat=Math.max(0,Math.floor(Number(r.highestThreat)||0));
 const srcSlots=r.slotUpgrades&&typeof r.slotUpgrades==='object'?r.slotUpgrades:{};
 ['weapon','armor','trinket'].forEach(slot=>{m.slotUpgrades[slot]=Math.max(0,Math.floor(Number(srcSlots[slot])||0));});
 for(let i=1;i<=9;i++){if(r.threatBest&&Number.isFinite(Number(r.threatBest[i])))m.threatBest[i]=Math.max(0,Math.floor(Number(r.threatBest[i])));}
 if(r.debrief&&typeof r.debrief.runId==='string'&&r.debrief.runId.length<80){m.debrief={runId:r.debrief.runId,studyDone:Boolean(r.debrief.studyDone),engravingDone:Boolean(r.debrief.engravingDone),items:(Array.isArray(r.debrief.items)?r.debrief.items:[]).filter(x=>x&&/^(loot|gear):[0-9]+$/.test(x.id)&&gearDefinition(x.definition)).slice(0,36).map(x=>({id:x.id,definition:x.definition,grade:Math.max(0,Math.min(5,Math.floor(Number(x.grade)||0)))}))};}
 const collection=r.collection&&typeof r.collection==='object'?r.collection:{},count=v=>{const n=Number(v);return Number.isFinite(n)?Math.max(0,Math.min(1000000000,Math.floor(n))):0;};
 m.collection={version:1,title:typeof collection.title==='string'&&/^[a-z-]{1,40}$/.test(collection.title)?collection.title:'',owned:(Array.isArray(collection.owned)?collection.owned:[]).filter((x,i,a)=>typeof x==='string'&&/^[a-z-]{1,40}$/.test(x)&&a.indexOf(x)===i).slice(0,40),totals:{},levels:{},history:[]};
 ['wins','defeats','kills','trained','lost','heroDowns','gold','wood','stone','food','commands','commanders'].forEach(key=>m.collection.totals[key]=count(collection.totals&&collection.totals[key]));
 for(let i=1;i<=9;i++){const rec=collection.levels&&collection.levels[i];if(!rec||typeof rec!=='object')continue;m.collection.levels[i]={wins:count(rec.wins),defeats:count(rec.defeats),bestSeconds:count(rec.bestSeconds),bestKeep:Math.min(100,count(rec.bestKeep)),sideDone:Boolean(rec.sideDone)};}
 m.collection.history=(Array.isArray(collection.history)?collection.history:[]).filter(x=>x&&typeof x.runId==='string'&&x.runId.length<80&&Number.isInteger(x.levelId)&&x.levelId>=1&&x.levelId<=9&&['victory','defeat'].includes(x.outcome)).slice(-20).map(x=>({runId:x.runId,levelId:x.levelId,outcome:x.outcome,hero:heroes.includes(x.hero)?x.hero:'guard',seconds:count(x.seconds),keepRate:Math.min(100,count(x.keepRate)),kills:count(x.kills),trained:count(x.trained),lost:count(x.lost),deaths:count(x.deaths),medals:count(x.medals),threat:count(x.threat),sideDone:Boolean(x.sideDone)}));
 const gacha=r.gacha&&typeof r.gacha==='object'?r.gacha:{};
 m.gacha={pity:Math.max(0,Math.min(999,Math.floor(Number(gacha.pity)||0))),total:count(gacha.total),history:(Array.isArray(gacha.history)?gacha.history:[]).filter(x=>x&&typeof x.name==='string').slice(-30).map(x=>({t:count(x.t),name:x.name.slice(0,40),kind:['hero','materials','medals','duplicate','unitMastery','heroMastery'].indexOf(x.kind)!==-1?x.kind:'materials',amount:count(x.amount)})),ops:(Array.isArray(gacha.ops)?gacha.ops:[]).filter(x=>typeof x==='string'&&x.length<100).slice(-50)};
 return m;
}
