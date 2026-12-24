// 完整英雄系统的固定内容；局内物品绝不作为付费资产。
export const ROSTER_RULES = { maxLevel: 10, swapSeconds: 15, auraFade: 20, auraRadius: 280, recruitGold: 120, trialSeconds: 60, inventoryLimit: 24, officerReach: 110, officerSortie: 320 };
// 跨局持久背包容量的唯一真源（大厅装备页、战斗内背包、脏存档清洗共用）。
export const INVENTORY_LIMIT = ROSTER_RULES.inventoryLimit;
// 局外槽位强化：武器/护甲/饰品三条永久等级，大厅用强化材料无限升级；局内捡到对应槽位装备自动套用该等级加成。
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
// 材料熔炼：用不完的强化材料可熔成战勋，于是「材料 → 战勋 → 军功阶」也是一条没有终点的链。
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
 {id:'iron-sword',name:'城卫长剑',slot:'weapon',attack:0.06,health:0,speed:0,price:18,icon:'icons/sy/equipment/sy-equip-iron-sword.webp'},
 {id:'ash-bow',name:'白蜡木弓',slot:'weapon',attack:0.08,health:0,speed:0,price:22,icon:'icons/sy/equipment/sy-equip-hunter-bow.webp'},
 {id:'ember-staff',name:'余烬法杖',slot:'weapon',attack:0.10,health:0,speed:-0.02,price:26,icon:'icons/sy/equipment/sy-equip-ember-staff.webp'},
 {id:'vanguard-blade',name:'先锋之刃',slot:'weapon',attack:0.12,health:0,speed:0.02,price:35,icon:'icons/sy/equipment/sy-equip-whisper-blade.webp'},
 {id:'cliff-spear',name:'崖风长枪',slot:'weapon',attack:0.10,health:0.04,speed:0,price:32,icon:'icons/item/de-item-weapon-polearm.webp'},
 {id:'crown-edge',name:'铁冠誓刃',slot:'weapon',attack:0.15,health:0.05,speed:0,price:45,icon:'icons/sy/equipment/sy-equip-ash-blade.webp'},
 {id:'linen-coat',name:'行军布衣',slot:'armor',attack:0,health:0.08,speed:0.02,price:16,icon:'icons/sy/equipment/sy-equip-leather-vest.webp'},
 {id:'iron-mail',name:'城卫锁甲',slot:'armor',attack:0,health:0.15,speed:-0.03,price:25,icon:'icons/sy/equipment/sy-equip-iron-plate.webp'},
 {id:'river-coat',name:'河湾轻甲',slot:'armor',attack:0,health:0.10,speed:0.04,price:28,icon:'icons/sy/equipment/sy-equip-arcane-robe.webp'},
 {id:'rampart-plate',name:'壁垒胸甲',slot:'armor',attack:-0.02,health:0.22,speed:-0.04,price:36,icon:'icons/item/de-item-armor.webp'},
 {id:'night-cloak',name:'夜行披风',slot:'armor',attack:0.04,health:0.10,speed:0.03,price:34,icon:'icons/sy/equipment/sy-equip-shadow-cloak.webp'},
 {id:'royal-plate',name:'王庭重甲',slot:'armor',attack:0,health:0.26,speed:-0.03,price:45,icon:'icons/sy/equipment/sy-equip-gilded-armor.webp'},
 {id:'copper-ring',name:'铜纹指环',slot:'trinket',attack:0.03,health:0.03,speed:0,price:14,icon:'icons/item/de-item-ring.webp'},
 {id:'scout-charm',name:'斥候护符',slot:'trinket',attack:0,health:0.03,speed:0.06,price:20,icon:'icons/item/de-item-amulet.webp'},
 {id:'banner-knot',name:'军旗绳结',slot:'trinket',attack:0.04,health:0.06,speed:0,price:24,icon:'icons/sy/equipment/sy-equip-guardian-seal.webp'},
 {id:'ford-stone',name:'浅滩石坠',slot:'trinket',attack:0.03,health:0.05,speed:0.04,price:30,icon:'icons/fwz/items/gem-iron.webp'},
 {id:'sun-seal',name:'晨曦印章',slot:'trinket',attack:0.06,health:0.08,speed:0,price:38,icon:'icons/sy/equipment/sy-equip-ember-circlet.webp'},
 {id:'iron-crown-shard',name:'铁冠碎片',slot:'trinket',attack:0.08,health:0.08,speed:0.03,price:48,icon:'icons/sy/equipment/sy-equip-void-ring.webp'},
 // 以下 6 件为跨局合成专属（crafted:true），不进入战斗掉落池；配方见 EQUIPMENT_RECIPES。
 {id:'oathblade',name:'铁誓战刃',slot:'weapon',attack:0.20,health:0.05,speed:0.03,price:52,tier:2,crafted:true,icon:'icons/item/de-item-weapon-polearm.webp'},
 {id:'crown-judgement',name:'王权裁决',slot:'weapon',attack:0.32,health:0.12,speed:0.04,price:90,tier:3,crafted:true,icon:'icons/sy/equipment/sy-equip-ash-blade.webp'},
 {id:'dusk-plate',name:'暮色重铠',slot:'armor',attack:0.03,health:0.27,speed:0.01,price:56,tier:2,crafted:true,icon:'icons/item/de-item-armor.webp'},
 {id:'crown-aegis',name:'王庭圣铠',slot:'armor',attack:0.05,health:0.42,speed:0.02,price:90,tier:3,crafted:true,icon:'icons/sy/equipment/sy-equip-gilded-armor.webp'},
 {id:'expedition-sigil',name:'远征徽记',slot:'trinket',attack:0.05,health:0.07,speed:0.06,price:32,tier:2,crafted:true,icon:'icons/item/de-item-amulet.webp'},
 {id:'crown-radiance',name:'铁冠之耀',slot:'trinket',attack:0.12,health:0.16,speed:0.06,price:80,tier:3,crafted:true,icon:'icons/sy/equipment/sy-equip-void-ring.webp'}
];
export const SLOT_NAMES = { weapon:'武器', armor:'护甲', trinket:'饰品' };
export const EQUIPMENT_SLOTS = ['weapon', 'armor', 'trinket'];
// 只从非合成专属装备中掉落；保持原有 18 件的掉落序列不变。
export const EQUIPMENT_DROPS = EQUIPMENT.filter(item => !item.crafted);
// 跨局合成：每件合成装备一条向上配方，原料 2–4 件，必须全部从背包（未装备）取。
// ingredient/result 均引用 EQUIPMENT.id；T2 可以继续作为 T3 的原料。
export const EQUIPMENT_RECIPES = [
    { id:'oathblade', result:'oathblade', ingredients:['iron-sword', 'vanguard-blade'] },
    { id:'crown-judgement', result:'crown-judgement', ingredients:['oathblade', 'crown-edge', 'sun-seal', 'cliff-spear'] },
    { id:'dusk-plate', result:'dusk-plate', ingredients:['iron-mail', 'night-cloak'] },
    { id:'crown-aegis', result:'crown-aegis', ingredients:['dusk-plate', 'royal-plate', 'ford-stone'] },
    { id:'expedition-sigil', result:'expedition-sigil', ingredients:['copper-ring', 'scout-charm'] },
    { id:'crown-radiance', result:'crown-radiance', ingredients:['expedition-sigil', 'iron-crown-shard', 'banner-knot'] },
];
export function recipeById(id) { return EQUIPMENT_RECIPES.find(recipe => recipe.id === id) || null; }
/** 某件装备作为原料参与的向上配方（点击装备后展示）。 */
export function recipesUsingEquipment(definitionId) {
    return EQUIPMENT_RECIPES.filter(recipe => recipe.ingredients.indexOf(definitionId) !== -1);
}
/** 把合成槽里的物品定义集合匹配到配方；顺序无关，数量必须一致。 */
export function matchEquipmentRecipe(definitionIds) {
    const key = list => (Array.isArray(list) ? list.slice().sort().join('|') : '');
    const target = key(definitionIds);
    if (!target) return null;
    return EQUIPMENT_RECIPES.find(recipe => key(recipe.ingredients) === target) || null;
}
/** 拥有装备总数（背包 + 所有英雄已穿戴），用于收藏/成就与摘要；不把旧图纸重复算入。 */
export function countOwnedEquipment(meta) {
    const m = meta && typeof meta === 'object' ? meta : {};
    let count = Array.isArray(m.inventory) ? m.inventory.length : 0;
    Object.values(m.equipment && typeof m.equipment === 'object' ? m.equipment : {}).forEach(slots => {
        if (!slots || typeof slots !== 'object') return;
        EQUIPMENT_SLOTS.forEach(slot => { if (slots[slot]) count++; });
    });
    return count;
}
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
export function freshMeta() { return { version:1, heroMastery:{}, unitMastery:{}, studies:{}, inventory:[], equipment:{}, nextItemId:1, threatBest:{}, highestThreat:0, debrief:null, recentRuns:[], materials:0, slotUpgrades:{weapon:0,armor:0,trinket:0}, rank:0, gacha:{pity:0,total:0,history:[],ops:[]}, collection:{version:1,title:'',owned:[],totals:{},levels:{},history:[]} }; }

// 多族清洗：不再内置铁冠英雄/兵种白名单。调用方传入当前阵营的 heroIds / unitIds / levelIds；
// 未传时只保留 raw 中结构合法的自有 id，绝不把某个阵营的数据注入另一个阵营。
const ENTITY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
const UNIT_STUDY_KEYS = ['power', 'vitality', 'command'];

function isEntityId(value) { return typeof value === 'string' && ENTITY_ID_RE.test(value); }
// 持久装备 id：item:<n>、legacy-bp:<definition>、legacy-debrief:<旧 id>；允许旧测试里的 gear:/loot: 前缀。
const ITEM_ID_RE = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$/;
function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const definition = gearDefinition(raw.definition);
    if (!definition) return null;
    if (typeof raw.id !== 'string' || !ITEM_ID_RE.test(raw.id)) return null;
    return { id: raw.id, definition: definition.id, grade: Math.max(0, Math.min(5, Math.floor(Number(raw.grade) || 0))) };
}
function emptyEquipment() { return { weapon: null, armor: null, trinket: null }; }
function uniqueIds(values) { return Array.from(new Set(values.filter(isEntityId))); }
function normalizeIdList(value) { return Array.isArray(value) ? value.filter(isEntityId) : []; }
function normalizeLevelId(value) {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 999 ? n : null;
}
function normalizeIdWhitelist(value) {
    return Array.isArray(value) ? uniqueIds(value.map(String)) : null;
}

/**
 * 清洗一份局外 meta。
 * @param {object} raw 旧存档或合并视图里的 meta
 * @param {{heroIds?: string[], unitIds?: string[], levelIds?: Array<number|string>}} [options]
 *   传入阵营白名单时按其裁剪；不传时保留 raw 中合法 id（不再回退到铁冠人族）。
 */
export function normalizeMeta(raw, options = {}) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const m = freshMeta();
    const count = v => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1000000000, Math.floor(n))) : 0; };
    const rawHeroMastery = r.heroMastery && typeof r.heroMastery === 'object' ? r.heroMastery : {};
    const rawStudies = r.studies && typeof r.studies === 'object' ? r.studies : {};
    const rawRecruited = normalizeIdList(r.recruited);
    const rawCollection = r.collection && typeof r.collection === 'object' ? r.collection : {};
    const rawHistory = Array.isArray(rawCollection.history) ? rawCollection.history : [];
    const rawThreatBest = r.threatBest && typeof r.threatBest === 'object' ? r.threatBest : {};
    const rawLevels = rawCollection.levels && typeof rawCollection.levels === 'object' ? rawCollection.levels : {};

    const heroWhitelist = normalizeIdWhitelist(options.heroIds);
    const unitWhitelist = normalizeIdWhitelist(options.unitIds);
    const levelWhitelist = Array.isArray(options.levelIds)
        ? new Set(options.levelIds.map(normalizeLevelId).filter(id => id !== null))
        : null;

    // 未传白名单时，从数据本身推导集合，避免把别的阵营 id 当成默认值。
    const heroes = heroWhitelist || uniqueIds([
        ...Object.keys(rawHeroMastery), ...Object.keys(rawStudies), ...rawRecruited,
        ...rawHistory.map(x => x && x.hero),
        ...Object.keys(r.equipment && typeof r.equipment === 'object' ? r.equipment : {}),
    ]);
    const units = unitWhitelist || uniqueIds(Object.keys(r.unitMastery && typeof r.unitMastery === 'object' ? r.unitMastery : {}));
    const levels = levelWhitelist || new Set([
        ...Object.keys(rawThreatBest).map(normalizeLevelId),
        ...Object.keys(rawLevels).map(normalizeLevelId),
        ...rawHistory.map(x => x && normalizeLevelId(x.levelId)),
    ].filter(id => id !== null));

    heroes.forEach(id => {
        m.heroMastery[id] = Math.max(0, Math.min(10, Math.floor(Number(rawHeroMastery[id]) || 0)));
        const source = rawStudies[id] && typeof rawStudies[id] === 'object' ? rawStudies[id] : {};
        m.studies[id] = {};
        UNIT_STUDY_KEYS.forEach(key => { m.studies[id][key] = Math.max(0, Math.min(2, Math.floor(Number(source[key]) || 0))); });
    });
    units.forEach(id => {
        m.unitMastery[id] = Math.max(0, Math.min(100, Math.floor(Number(r.unitMastery && r.unitMastery[id]) || 0)));
    });
    m.respecOperations = (Array.isArray(r.respecOperations) ? r.respecOperations : []).filter(x => typeof x === 'string' && x.length < 100).slice(-100);
    m.recruited = uniqueIds(rawRecruited.filter(id => heroes.indexOf(id) !== -1));
    m.recentRuns = (Array.isArray(r.recentRuns) ? r.recentRuns : []).filter(x => typeof x === 'string' && x.length < 80).slice(-30);
    m.materials = Math.max(0, Math.floor(Number(r.materials) || 0));
    m.rank = Math.max(0, Math.min(100000, Math.floor(Number(r.rank) || 0)));
    m.highestThreat = Math.max(0, Math.floor(Number(r.highestThreat) || 0));
    const srcSlots = r.slotUpgrades && typeof r.slotUpgrades === 'object' ? r.slotUpgrades : {};
    ['weapon', 'armor', 'trinket'].forEach(slot => { m.slotUpgrades[slot] = Math.max(0, Math.floor(Number(srcSlots[slot]) || 0)); });
    levels.forEach(id => {
        if (Number.isFinite(Number(rawThreatBest[id]))) m.threatBest[id] = Math.max(0, Math.floor(Number(rawThreatBest[id])));
    });
    if (r.debrief && typeof r.debrief.runId === 'string' && r.debrief.runId.length < 80) {
        m.debrief = { runId: r.debrief.runId, studyDone: Boolean(r.debrief.studyDone) };
    }
    // 持久装备：先装备槽（英雄白名单/raw 键），再背包；同 id 只保留一份（装备槽优先）。
    const usedItemIds = new Set();
    const rawEquipment = r.equipment && typeof r.equipment === 'object' ? r.equipment : {};
    const equipment = {};
    (heroWhitelist || heroes).forEach(heroId => {
        const source = rawEquipment[heroId] && typeof rawEquipment[heroId] === 'object' ? rawEquipment[heroId] : {};
        const slots = emptyEquipment();
        EQUIPMENT_SLOTS.forEach(slot => {
            const item = normalizeItem(source[slot]);
            if (!item || gearDefinition(item.definition).slot !== slot || usedItemIds.has(item.id)) return;
            usedItemIds.add(item.id);
            slots[slot] = item;
        });
        equipment[heroId] = slots;
    });
    m.equipment = equipment;
    const inventory = [];
    const addInventory = item => {
        if (!item || usedItemIds.has(item.id) || inventory.length >= INVENTORY_LIMIT) return false;
        usedItemIds.add(item.id);
        inventory.push(item);
        return true;
    };
    (Array.isArray(r.inventory) ? r.inventory : []).forEach(item => addInventory(normalizeItem(item)));
    // 旧「图纸」与旧 debrief 里未处理的本局装备转为实体装备，升级不丢已有资产；旧 blueprints 字段不再写回。
    (Array.isArray(r.blueprints) ? r.blueprints : []).forEach(bp => {
        const def = bp && gearDefinition(bp.definition);
        if (def) addInventory(normalizeItem({ id: 'legacy-bp:' + def.id, definition: def.id, grade: 0 }));
    });
    if (r.debrief && Array.isArray(r.debrief.items)) {
        r.debrief.items.forEach(item => {
            const parsed = normalizeItem(item);
            if (parsed) addInventory(normalizeItem({ id: 'legacy-debrief:' + parsed.id, definition: parsed.definition, grade: parsed.grade }));
        });
    }
    m.inventory = inventory;
    const ownedItems = inventory.concat(Object.values(equipment).reduce((all, slots) => all.concat(Object.values(slots).filter(Boolean)), []));
    const maxSerial = ownedItems.reduce((max, item) => { const hit = /^item:(\d+)$/.exec(item.id); return hit ? Math.max(max, Number(hit[1])) : max; }, 0);
    m.nextItemId = Math.max(1, Math.max(0, Math.floor(Number(r.nextItemId) || 0)), maxSerial + 1);
    m.collection = {
        version: 1,
        title: typeof rawCollection.title === 'string' && /^[a-z-]{1,40}$/.test(rawCollection.title) ? rawCollection.title : '',
        owned: (Array.isArray(rawCollection.owned) ? rawCollection.owned : []).filter((x, i, a) => typeof x === 'string' && /^[a-z-]{1,40}$/.test(x) && a.indexOf(x) === i).slice(0, 40),
        totals: {}, levels: {}, history: [],
    };
    ['wins', 'defeats', 'kills', 'trained', 'lost', 'heroDowns', 'gold', 'wood', 'stone', 'food', 'commands', 'commanders'].forEach(key => { m.collection.totals[key] = count(rawCollection.totals && rawCollection.totals[key]); });
    levels.forEach(id => {
        const rec = rawLevels[id];
        if (!rec || typeof rec !== 'object') return;
        m.collection.levels[id] = { wins: count(rec.wins), defeats: count(rec.defeats), bestSeconds: count(rec.bestSeconds), bestKeep: Math.min(100, count(rec.bestKeep)), sideDone: Boolean(rec.sideDone) };
    });
    m.collection.history = rawHistory
        .filter(x => x && typeof x.runId === 'string' && x.runId.length < 80 && levels.has(normalizeLevelId(x.levelId)) && ['victory', 'defeat'].includes(x.outcome))
        .slice(-20)
        .map(x => ({
            runId: x.runId, levelId: normalizeLevelId(x.levelId), outcome: x.outcome,
            hero: heroes.indexOf(x.hero) !== -1 ? x.hero : (heroes[0] || ''),
            seconds: count(x.seconds), keepRate: Math.min(100, count(x.keepRate)), kills: count(x.kills), trained: count(x.trained),
            lost: count(x.lost), deaths: count(x.deaths), medals: count(x.medals), threat: count(x.threat), sideDone: Boolean(x.sideDone),
        }));
    const gacha = r.gacha && typeof r.gacha === 'object' ? r.gacha : {};
    m.gacha = {
        pity: Math.max(0, Math.min(999, Math.floor(Number(gacha.pity) || 0))),
        total: count(gacha.total),
        history: (Array.isArray(gacha.history) ? gacha.history : []).filter(x => x && typeof x.name === 'string').slice(-30)
            .map(x => ({ t: count(x.t), name: x.name.slice(0, 40), kind: ['hero', 'materials', 'medals', 'duplicate', 'unitMastery', 'heroMastery'].indexOf(x.kind) !== -1 ? x.kind : 'materials', amount: count(x.amount) })),
        ops: (Array.isArray(gacha.ops) ? gacha.ops : []).filter(x => typeof x === 'string' && x.length < 100).slice(-50),
    };
    return m;
}
