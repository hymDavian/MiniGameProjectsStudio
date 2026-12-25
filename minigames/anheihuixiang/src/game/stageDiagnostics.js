/** A5 仅观察已结算的数据。不开启时导出 null，热路径用可选调用跳过参数构造。 */
import { BOSSES, MONSTERS } from './data/monsters.js';

const CAPACITY = 512;
const key = (value) => typeof value === 'string' && /^[a-z0-9_:-]{1,64}$/i.test(value) ? value : 'unknown';

function createDiagnostics() {
    const records = new Array(CAPACITY);
    let seq = 0;
    const monsterKeys = new Map([...MONSTERS, ...BOSSES].map((m) => [m.name, m.key]));
    function write(type, fields) {
        records[seq % CAPACITY] = { seq: seq + 1, type, ...fields };
        seq++;
    }
    // 对外只开放快照和清空，不接受外部对象写入，也不暴露游戏对象引用。
    window.__stageADiagnostics = Object.freeze({
        capacity: CAPACITY,
        snapshot() {
            const rows = [];
            for (let i = Math.max(0, seq - CAPACITY); i < seq; i++) rows.push(records[i % CAPACITY]);
            return JSON.parse(JSON.stringify(rows));
        },
        clear() {
            records.fill(undefined);
            seq = 0;
        },
    });

    function damage(source, action, targetId, element, before, after, raw, damage, outcome, details) {
        const hpAfter = Math.max(0, after); // 过量伤害不计作实际损血。
        write('damage', {
            source, action: key(action), targetId: key(targetId), element, crit: false,
            hpBefore: before, hpAfter, hpDelta: hpAfter - before, raw, damage, outcome, ...details,
        });
    }
    return {
        monster(m, action, before, parts, total, formula, outcome) {
            const source = key(action).startsWith('trap:') ? 'trap'
                : ['wolf', 'bear', 'holy_ward', 'warden_lava'].includes(action) ? 'summon' : 'player';
            const breakdown = parts.slice(0, 16).map(({ element, base, scaled, mitigated, resolved }) => ({
                element: key(element), base, scaled, mitigated, resolved,
            }));
            damage(source, action, m.id || m.key, breakdown.map((part) => part.element).join('+'),
                before, m.hp, parts.reduce((n, part) => n + part.base, 0), total, outcome, {
                    targetKey: key(m.key), ...formula, parts: breakdown,
                });
        },
        incoming(name, opts, element, before, after, raw, resolved, outcome, formula, targetId = 'player') {
            // 仅从游戏字典反查模板，不保存展示名、自由文本或平台标识。
            const sourceKey = monsterKeys.get(typeof name === 'string' ? name.replace(/^(精英|强化) · /, '') : '');
            damage(opts?.isTrap ? 'trap' : 'monster', opts?.action || (opts?.isTrap ? 'trap' : 'basic'),
                targetId, key(element), before, after, raw, resolved, outcome, { sourceKey: sourceKey || null, ...formula });
        },
        direct(source, action, element, before, after, raw) {
            damage(source, action, 'player', key(element), before, after, raw, raw, 'direct');
        },
        count(tier, depth, chance, count, qtyBonus, runeChance, gemChance, potionChance) {
            write('drop', { event: 'count', tier, depth, chance, count, qtyBonus, runeChance, gemChance, potionChance });
        },
        weights(tier, depth, mf, table, rolled) {
            const { normal, superior, magic, rare, set, unique } = table;
            write('drop', { event: 'weights', tier, depth, mf, rolled, weights: { normal, superior, magic, rare, set, unique } });
        },
        item(tier, depth, item, reason, rareGuaranteed = false) {
            if (!item) return;
            const itemKey = item.runeKey ? `rune:${item.runeKey}` : item.gemKey ? `gem:${item.gemKey}:${item.tier}`
                : item.uniqueKey || item.setPieceKey || item.baseKey || item.materialKey;
            write('drop', {
                event: 'item', tier, depth, reason, rareGuaranteed,
                itemKey: key(itemKey), rarity: key(item.rarity), baseKey: item.baseKey ? key(item.baseKey) : null,
            });
        },
        shard(tier, depth, result, chance, pity, dryBefore, dryAfter) {
            write('drop', {
                event: 'worldstone', tier, depth, itemKey: 'shard:worldstone', ignored: result.ignored,
                drop: result.drop, chance: result.ignored ? 0 : chance, pity, dryBefore, dryAfter,
                pityTriggered: !result.ignored && dryBefore >= pity - 1,
            });
        },
        gold(reason, after, delta) {
            if (delta) write('currency', { currency: 'gold', reason, delta, after });
        },
        ember(balance, reason) {
            const reasons = ['apply', 'connect', 'connect_failed', 'refresh', 'refresh_failed', 'ad', 'purchase',
                'exchange', 'service', 'recover', 'respec', 'blessing'];
            write('currency', { currency: 'ember', event: 'display', reason: reasons.includes(reason) ? reason : 'apply', balance });
        },
        ad(purpose, status, amount = 0) {
            if (!['delivered', 'cancelled', 'timeout', 'error', 'busy', 'limit', 'unavailable'].includes(status)) status = 'error';
            const delivered = status === 'delivered';
            write('currency', {
                event: 'ad', purpose, status, delivered, currency: purpose === 'ember' ? 'ember' : null,
                amount: delivered ? amount : 0,
            });
        },
    };
}

function init() {
    if (import.meta.env?.DEV !== true || typeof window === 'undefined') return null;
    try {
        return new URLSearchParams(window.location.search).get('stageADiag') === '1' ? createDiagnostics() : null;
    } catch {
        return null;
    }
}

export const diagnostics = init();
