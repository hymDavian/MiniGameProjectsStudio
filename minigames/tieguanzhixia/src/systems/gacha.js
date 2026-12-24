// 王城征募（常驻池）：招募券由平台/本机军需扣除，抽取、保底与记录在本地结算。
// 概率、分档与保底规则对外公示，且与实际计算同源：基础 2%，第 50 抽后每抽 +2%，第 60 抽必出。
import { normalizeMeta, unitMasteryMedals, heroMasteryMedals } from '../config/campaignExpansion.js';
import { DEFAULT_FACTION_ID, resolveHero, unitsOf, heroIdsOf, unitIdsOf, gachaHeroOf, gachaHeroesOf, metaWhitelistOf } from '../config/factions/registry.js';

// 卡池英雄/兵种清单按当前阵营动态枚举；阵营未传入时回退默认阵营。
function factionOf(progress) { return (progress && progress.factionId) || DEFAULT_FACTION_ID; }
function poolHeroIds(factionId) { return heroIdsOf(factionId); }
function poolUnitIds(factionId) { return unitIdsOf(factionId, { includeWorker: false }); }
// 重复抽到已拥有的英雄时补偿的战勋，与一次精良档填充相当。
const DUPLICATE_MEDALS = 5;

export const GACHA_POOL = {
    id: 'crown',
    name: '王城征募',
    single: { code: 'crown_draw_1', count: 1, tickets: 1 },
    ten: { code: 'crown_draw_10', count: 10, tickets: 10 },
    pity: { base: 0.02, softStart: 50, softStep: 0.02, hard: 60 },
    // 没抽到英雄时的填充奖励，权重合计 100。全部投入已有的免费成长，不卖战力。
    // 精良档（rare）：一次就能买下好几项成长；普通档也比一次日常产出多。
    fillers: [
        { kind: 'medals', name: '战勋', amount: 8, weight: 8, tier: 'rare' },
        { kind: 'materials', name: '强化材料', amount: 30, weight: 10, tier: 'rare' },
        { kind: 'heroMastery', name: '英雄熟练', amount: 1, weight: 6, tier: 'rare' },
        { kind: 'unitMastery', name: '兵种熟练', amount: 20, weight: 6, tier: 'rare' },
        { kind: 'medals', name: '战勋', amount: 3, weight: 26, tier: 'normal' },
        { kind: 'materials', name: '强化材料', amount: 10, weight: 26, tier: 'normal' },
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
    const meta = normalizeMeta(progress.meta, metaWhitelistOf(factionOf(progress)));
    const pulls = meta.gacha.pity || 0;
    return { pulls, hard: GACHA_POOL.pity.hard, left: Math.max(0, GACHA_POOL.pity.hard - pulls), next: heroChance(pulls + 1) };
}

export function heroName(id, factionId) {
    const fId = factionId || DEFAULT_FACTION_ID;
    // 未指定 id 时列出本族全部卡池英雄（V1.1 起可有多名）；没有则取本族首个英雄，不写死人族 id。
    if (!id) {
        const pool = gachaHeroesOf(fId);
        if (pool.length) return pool.map(hero => hero.name).join('、');
        return resolveHero(fId, '') ? resolveHero(fId, '').name : '未知英雄';
    }
    const hero = resolveHero(fId, id);
    return hero ? hero.name : '未知英雄';
}

/** 本次征募实际能抽到的英雄：优先未拥有者；全已拥有时退回全池（重复转战勋）。 */
function gachaCandidates(meta, factionId) {
    const pool = gachaHeroesOf(factionId);
    if (!pool.length) {
        const fallback = gachaHeroOf(factionId) || resolveHero(factionId, poolHeroIds(factionId)[0]);
        return fallback ? [fallback] : [];
    }
    const recruited = Array.isArray(meta && meta.recruited) ? meta.recruited : [];
    const fresh = pool.filter(hero => recruited.indexOf(hero.id) === -1);
    return fresh.length ? fresh : pool;
}

/** 当前账号带得出手的英雄，随机加熟练只落在这些人身上。 */
function ownedHeroes(meta, factionId) {
    const pool = poolHeroIds(factionId);
    const list = pool.filter(id => !resolveHero(factionId, id).gacha);
    (meta.recruited || []).forEach(id => { if (list.indexOf(id) === -1 && pool.indexOf(id) !== -1) list.push(id); });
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
    const factionId = factionOf(progress);
    const meta = progress.meta = normalizeMeta(progress.meta, metaWhitelistOf(factionId));
    const gacha = meta.gacha;
    gacha.total = (gacha.total || 0) + 1;
    const index = (gacha.pity || 0) + 1;
    if (rnd() < heroChance(index)) {
        gacha.pity = 0;
        // 卡池英雄按本族 gacha:true 标注解析；多候选时优先未拥有者，本族没标时回退首名英雄。
        const candidates = gachaCandidates(meta, factionId);
        const hero = candidates.length ? pick(candidates, rnd) : null;
        if (!hero) return { kind: 'hero', hero: '', name: '未知英雄', amount: 1, rarity: 'epic' };
        return { kind: 'hero', hero: hero.id, name: hero.name, amount: 1, rarity: 'epic' };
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
    if (picked.kind === 'unitMastery') result.unit = pick(poolUnitIds(factionId), rnd);
    if (picked.kind === 'heroMastery') result.hero = pick(ownedHeroes(meta, factionId), rnd);
    return result;
}

/** 结算一次抽取结果：英雄写进已招募名单（重复转战勋），其它奖励进免费成长。 */
export function applyResult(progress, result) {
    const meta = progress.meta = normalizeMeta(progress.meta, metaWhitelistOf(factionOf(progress)));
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
        return { kind: 'materials', title: rare ? '精良奖励' : '填充奖励', name: result.name, amount: result.amount, note: '强化材料用于大厅「槽位强化」升级槽位，现有 ' + meta.materials + ' 份', rarity: rare ? 'rare' : 'normal' };
    }
    if (result.kind === 'unitMastery') {
        const factionId = factionOf(progress);
        const pool = poolUnitIds(factionId);
        const id = pool.indexOf(result.unit) !== -1 ? result.unit : pool[0];
        const cur = Math.max(0, Math.min(100, Number(meta.unitMastery[id]) || 0));
        const next = cur + result.amount;
        meta.unitMastery[id] = Math.min(100, next);
        const points = meta.unitMastery[id];
        const unitName = (unitsOf(factionId)[id] && unitsOf(factionId)[id].name) || '部队';
        const stars = Math.floor(points / 20);
        // 满星之后继续拿到的熟练不再作废，按 5 点 1 战勋折给玩家，后面还能拿去升军功阶。
        const overflow = next > 100 ? unitMasteryMedals(next - 100) : 0;
        if (overflow) progress.medals = (progress.medals || 0) + overflow;
        pushHistory(gacha, 'unitMastery', unitName + ' 熟练', result.amount);
        return { kind: 'unitMastery', title: rare ? '精良奖励' : '填充奖励', name: unitName + '·熟练', amount: result.amount, note: overflow ? ('「' + unitName + '」已满星，折算战勋 +' + overflow + '（满星后每 5 点熟练折 1 战勋）') : ('已加到「' + unitName + '」：' + points + '/100，' + stars + '/5 星（每 20 点升 1 星，该兵种攻防 +3%）'), rarity: rare ? 'rare' : 'normal' };
    }
    // 英雄熟练：加到随机一名已解锁英雄身上，满级就折成战勋。
    const factionId = factionOf(progress);
    const hero = resolveHero(factionId, result.hero) || resolveHero(factionId, poolHeroIds(factionId)[0]);
    const heroId = hero.id;
    const name = hero.name;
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
