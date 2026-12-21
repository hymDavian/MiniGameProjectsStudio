// 王城征募（常驻池）：招募券由服务器扣除，抽取、保底与记录在本地结算。
// 概率、分档与保底规则对外公示，且与实际计算同源：基础 2%，第 50 抽后每抽 +2%，第 60 抽必出。
import { HERO_ARCHETYPES, UNIT_TYPES } from '../config/campaign.js';
import { normalizeMeta, unitMasteryMedals, heroMasteryMedals } from '../config/campaignExpansion.js';

const UNIT_KINDS = ['shield', 'archer', 'rider', 'wader', 'medic', 'flyer'];
// 重复抽到已拥有的英雄时补偿的战勋，与一次精良档填充相当。
const DUPLICATE_MEDALS = 5;

export const GACHA_POOL = {
    id: 'crown',
    name: '王城征募',
    hero: 'lancer',
    single: { code: 'crown_draw_1', count: 1, tickets: 1 },
    ten: { code: 'crown_draw_10', count: 10, tickets: 10 },
    pity: { base: 0.02, softStart: 50, softStep: 0.02, hard: 60 },
    // 没抽到英雄时的填充奖励，权重合计 100。全部投入已有的免费成长，不卖战力。
    // 精良档（rare）：一次就能买下好几项成长；普通档也比一次日常产出多。
    fillers: [
        { kind: 'medals', name: '战勋', amount: 8, weight: 8, tier: 'rare' },
        { kind: 'materials', name: '锻造材料', amount: 30, weight: 10, tier: 'rare' },
        { kind: 'heroMastery', name: '英雄熟练', amount: 1, weight: 6, tier: 'rare' },
        { kind: 'unitMastery', name: '兵种熟练', amount: 20, weight: 6, tier: 'rare' },
        { kind: 'medals', name: '战勋', amount: 3, weight: 26, tier: 'normal' },
        { kind: 'materials', name: '锻造材料', amount: 10, weight: 26, tier: 'normal' },
        { kind: 'unitMastery', name: '兵种熟练', amount: 10, weight: 18, tier: 'normal' },
    ],
};

/** 第 index 抽（从 1 开始）抽到英雄的概率。 */
export function heroChance(index) {
    const p = GACHA_POOL.pity;
    if (index >= p.hard) return 1;
    if (index > p.softStart) return Math.min(1, p.base + (index - p.softStart) * p.softStep);
    return p.base;
}

export function pityInfo(progress) {
    const meta = normalizeMeta(progress.meta);
    const pulls = meta.gacha.pity || 0;
    return { pulls, hard: GACHA_POOL.pity.hard, left: Math.max(0, GACHA_POOL.pity.hard - pulls), next: heroChance(pulls + 1) };
}

export function heroName(id) {
    const hero = HERO_ARCHETYPES[id || GACHA_POOL.hero];
    return hero ? hero.name : '未知英雄';
}

/** 当前账号带得出手的英雄，随机加熟练只落在这些人身上。 */
function ownedHeroes(meta) {
    const list = ['guard', 'ranger', 'mage'];
    (meta.recruited || []).forEach(id => { if (list.indexOf(id) === -1 && HERO_ARCHETYPES[id]) list.push(id); });
    return list;
}

function pick(list, rnd) {
    const i = Math.min(list.length - 1, Math.max(0, Math.floor(rnd() * list.length)));
    return list[i];
}

function pushHistory(gacha, kind, name, amount) {
    gacha.history.push({ t: Date.now(), kind, name, amount });
    if (gacha.history.length > 30) gacha.history.shift();
}

/** 掷一次：先判英雄（含保底），没中再按权重给填充奖励。 */
export function rollOne(progress, rand) {
    const rnd = typeof rand === 'function' ? rand : Math.random;
    const meta = progress.meta = normalizeMeta(progress.meta);
    const gacha = meta.gacha;
    gacha.total = (gacha.total || 0) + 1;
    const index = (gacha.pity || 0) + 1;
    if (rnd() < heroChance(index)) {
        gacha.pity = 0;
        return { kind: 'hero', hero: GACHA_POOL.hero, name: heroName(GACHA_POOL.hero), amount: 1, rarity: 'epic' };
    }
    gacha.pity = index;
    const roll = rnd() * 100;
    let acc = 0, picked = GACHA_POOL.fillers[GACHA_POOL.fillers.length - 1];
    for (const item of GACHA_POOL.fillers) {
        acc += item.weight;
        if (roll < acc) { picked = item; break; }
    }
    const result = { kind: picked.kind, name: picked.name, amount: picked.amount, rarity: picked.tier === 'rare' ? 'rare' : 'normal' };
    // 熟练度类奖励当场定好给谁，玩家在卡片上就能看到落到了哪个兵种或英雄。
    if (picked.kind === 'unitMastery') result.unit = pick(UNIT_KINDS, rnd);
    if (picked.kind === 'heroMastery') result.hero = pick(ownedHeroes(meta), rnd);
    return result;
}

/** 结算一次抽取结果：英雄写进已招募名单（重复转战勋），其它奖励进免费成长。 */
export function applyResult(progress, result) {
    const meta = progress.meta = normalizeMeta(progress.meta);
    const gacha = meta.gacha;
    const rare = result.rarity === 'rare';
    if (result.kind === 'hero') {
        const recruited = Array.isArray(meta.recruited) ? meta.recruited : (meta.recruited = []);
        if (recruited.indexOf(result.hero) !== -1) {
            progress.medals = (progress.medals || 0) + DUPLICATE_MEDALS;
            pushHistory(gacha, 'duplicate', result.name, DUPLICATE_MEDALS);
            return { kind: 'duplicate', title: '重复英雄', name: result.name, amount: DUPLICATE_MEDALS, note: '已拥有，转为战勋 +' + DUPLICATE_MEDALS, rarity: 'normal' };
        }
        recruited.push(result.hero);
        pushHistory(gacha, 'hero', result.name, 1);
        return { kind: 'hero', title: '史诗英雄', name: result.name, amount: 1, note: '已加入队伍，可在大厅英雄页签选择出战', rarity: 'epic' };
    }
    if (result.kind === 'medals') {
        progress.medals = (progress.medals || 0) + result.amount;
        pushHistory(gacha, 'medals', result.name, result.amount);
        return { kind: 'medals', title: rare ? '精良奖励' : '填充奖励', name: result.name, amount: result.amount, note: '天赋页 1~2 战勋点亮一个天赋，当前共 ' + progress.medals + ' 战勋', rarity: rare ? 'rare' : 'normal' };
    }
    if (result.kind === 'materials') {
        meta.materials = (meta.materials || 0) + result.amount;
        pushHistory(gacha, 'materials', result.name, result.amount);
        return { kind: 'materials', title: rare ? '精良奖励' : '填充奖励', name: result.name, amount: result.amount, note: '锻造材料用于大厅「装备强化」升级槽位，现有 ' + meta.materials + ' 份', rarity: rare ? 'rare' : 'normal' };
    }
    if (result.kind === 'unitMastery') {
        const id = UNIT_KINDS.indexOf(result.unit) !== -1 ? result.unit : UNIT_KINDS[0];
        const cur = Math.max(0, Math.min(100, Number(meta.unitMastery[id]) || 0));
        const next = cur + result.amount;
        meta.unitMastery[id] = Math.min(100, next);
        const points = meta.unitMastery[id];
        const unitName = (UNIT_TYPES[id] && UNIT_TYPES[id].name) || '部队';
        const stars = Math.floor(points / 20);
        // 满星之后继续拿到的熟练不再作废，按 5 点 1 战勋折给玩家，后面还能拿去升军功阶。
        const overflow = next > 100 ? unitMasteryMedals(next - 100) : 0;
        if (overflow) progress.medals = (progress.medals || 0) + overflow;
        pushHistory(gacha, 'unitMastery', unitName + ' 熟练', result.amount);
        return { kind: 'unitMastery', title: rare ? '精良奖励' : '填充奖励', name: unitName + '·熟练', amount: result.amount, note: overflow ? ('「' + unitName + '」已满星，折算战勋 +' + overflow + '（满星后每 5 点熟练折 1 战勋）') : ('已加到「' + unitName + '」：' + points + '/100，' + stars + '/5 星（每 20 点升 1 星，该兵种攻防 +3%）'), rarity: rare ? 'rare' : 'normal' };
    }
    // 英雄熟练：加到随机一名已解锁英雄身上，满级就折成战勋。
    const heroId = HERO_ARCHETYPES[result.hero] ? result.hero : 'guard';
    const name = heroName(heroId);
    const cur = Math.min(10, Number(meta.heroMastery[heroId]) || 0);
    if (cur >= 10) {
        const fallback = heroMasteryMedals(result.amount);
        progress.medals = (progress.medals || 0) + fallback;
        pushHistory(gacha, 'heroMastery', name + ' 熟练已满', fallback);
        return { kind: 'heroMastery', title: '已满级', name: name + '·熟练已满', amount: fallback, note: '「' + name + '」熟练已满，折算战勋 +' + fallback + '（每级熟练折 3 战勋，可拿去升军功阶）', rarity: 'normal' };
    }
    const next = Math.min(10, cur + result.amount);
    meta.heroMastery[heroId] = next;
    pushHistory(gacha, 'heroMastery', name + ' 熟练', result.amount);
    return { kind: 'heroMastery', title: rare ? '精良奖励' : '填充奖励', name: name + '·熟练', amount: result.amount, note: '已加到「' + name + '」：' + next + '/10，攻击与生命 +' + (Math.round(next * 15) / 10) + '%（每级 +1.5%）', rarity: rare ? 'rare' : 'normal' };
}
