/**
 * 手机端快捷按钮 → 输入动作绑定。
 *
 * 页面里回程按钮在雷达角落，红/蓝药在左下药水栏，DOM 顺序是 [town, hp, mp]，
 * 不能按数组下标绑定，否则会出现「红药回蓝、蓝药回程、回程喝红药」的错位。
 * 这里统一按 data-mobile-potion 语义匹配；没有该属性的旧调用才退回下标顺序。
 */
export function resolveMobilePotionButtons(potionBtns) {
    const list = Array.from(potionBtns || []);
    const byKind = new Map();
    for (const btn of list) {
        if (!btn) continue;
        const kind = btn.dataset?.mobilePotion || (typeof btn.getAttribute === 'function' ? btn.getAttribute('data-mobile-potion') : '');
        if (kind === 'hp' || kind === 'mp' || kind === 'town') byKind.set(kind, btn);
    }
    if (byKind.size > 0) {
        const out = [];
        if (byKind.get('hp')) out.push(['potion1', byKind.get('hp')]);
        if (byKind.get('mp')) out.push(['potion2', byKind.get('mp')]);
        if (byKind.get('town')) out.push(['townScroll', byKind.get('town')]);
        return out;
    }
    const legacyActions = ['potion1', 'potion2', 'townScroll'];
    return list.slice(0, 3).map((btn, index) => [legacyActions[index], btn]).filter(([, btn]) => btn);
}
