/**
 * 守门者专属掉落。
 *
 * 每个 Boss 类型对应一件主题暗金；首次击败该 Boss 必掉一次，之后每次击败
 * 仍有低概率再次掉落。按 Boss key 记录领取状态，跨角色/跨层一致。
 */
import { BOSS_BY_KEY, pickBoss } from './monsters.js';
import { UNIQUE_BY_KEY } from './items.js';
import { bossKeyForDepth } from './quests.js';

export const BOSS_SPECIAL_DROPS = Object.freeze({
    azrael: 'bone_warden',
    grove: 'heartwood',
    charon: 'bloodroar',
    warden: 'oathkeeper',
    echo_shadow: 'ashbringer',
});

export function bossSpecialDropForKey(bossKey) {
    const uniqueKey = BOSS_SPECIAL_DROPS[bossKey];
    return uniqueKey ? (UNIQUE_BY_KEY[uniqueKey] || null) : null;
}

export function bossSpecialDropForDepth(depth) {
    const d = Math.max(1, Math.round(Number(depth) || 1));
    const key = bossKeyForDepth(d) || pickBoss(d).key;
    const unique = bossSpecialDropForKey(key);
    return unique ? {
        bossKey: key,
        bossName: BOSS_BY_KEY[key]?.name || '',
        uniqueKey: unique.key,
        name: unique.name,
    } : null;
}
