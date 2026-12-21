import { registerPreviewSelfTestAdapter, } from "../runtime/selfTestAdapter.js";
const NON_FATAL_CONTRACT_ERRORS = new Set([
    'invalid_self_test_capability_name',
    'duplicate_self_test_capability_name',
]);
/**
 * Project-owned preview test contract.
 *
 * Keep the platform bridge in runtime/selfTestAdapter.js unchanged. As each
 * gameplay slice is implemented, extend this file with adapters over public
 * game state, real input ports and stable UI targets. Do not duplicate the
 * game state machine or add test-only success paths here.
 */
export function createProjectSelfTestContract() {
    return {
        observations: {
            'app.ready': () => ({
                ready: typeof window.__SPELL_GAME__ === 'object' && !!document.querySelector('[data-test="cast"]'),
                title: document.title,
            }),
            'game.snapshot': () => (window.__SPELL_GAME__ ? window.__SPELL_GAME__.snapshot() : null),
            // 镜像 DOM 的结构化读取，与 assert_state 的 target 通道互为补充
            'game.stateMirror': () => {
                const host = document.querySelector('[data-test="dbg-state"]');
                if (!host) return null;
                const result = {};
                for (const cell of host.children) {
                    result[cell.getAttribute('data-field')] = cell.textContent;
                }
                return result;
            },
            'game.battle': () => {
                if (!window.__SPELL_GAME__)
                    return null;
                const s = window.__SPELL_GAME__.snapshot();
                return {
                    mode: s.mode,
                    phase: s.phase,
                    hp: s.hp,
                    mana: s.mana,
                    focus: s.focus,
                    pressure: s.pressure,
                    enemies: s.enemies,
                    wave: s.wave,
                    casts: s.casts,
                    swaps: s.swaps,
                    zones: s.zones,
                    pending: s.pending,
                    spellName: s.spellName,
                    px: s.px,
                    py: s.py,
                    pitHits: s.pitHits,
                    brokenCount: s.brokenCount,
                };
            },
        },
        targets: {
            'app.root': '#app',
            'console.cast': '[data-test="cast"]',
            'console.program': '[data-test="program"]',
            'console.preview': '[data-test="preview"]',
            'console.meta': '[data-test="meta"]',
            'camp.root': '[data-test="camp"]',
            'camp.forge': '[data-test="camp-forge"]',
            'camp.start': '[data-test="start"]',
            'camp.rift': '[data-test="rift-enter"]',
            'loadout.addFire': '[data-test="add-fire"]',
            'loadout.addIce': '[data-test="add-ice"]',
            'loadout.addBolt': '[data-test="add-bolt"]',
            'loadout.addBody': '[data-test="add-body"]',
            'loadout.resolve': '[data-test="resolve"]',
            'loadout.clear': '[data-test="clear"]',
            'loadout.slotTarget0': '[data-test="slot-0"]',
            'loadout.apply': '[data-test="apply"]',
            'loadout.slot0': '[data-test="use-0"]',
            'loadout.slot1': '[data-test="use-1"]',
            'loadout.drawerTitle': '[data-test="drawer-title"]',
            'battle.hud': '[data-test="hud"]',
            'battle.cast': '[data-test="cast"]',
            'battle.swap': '[data-test="swap"]',
            'battle.toast': '[data-test="toast"]',
            'battle.bossBar': '[data-test="boss-bar"]',
            'battle.log': '[data-test="log"]',
            // 内部状态镜像：供 assert_state 以 target 读取文本断言（替代失效的 observation 断言）
            'dbg.state': '[data-test="dbg-state"]',
            'dbg.mode': '[data-test="dbg-mode"]',
            'dbg.phase': '[data-test="dbg-phase"]',
            'dbg.hp': '[data-test="dbg-hp"]',
            'dbg.mana': '[data-test="dbg-mana"]',
            'dbg.enemies': '[data-test="dbg-enemies"]',
            'dbg.casts': '[data-test="dbg-casts"]',
            'dbg.spellName': '[data-test="dbg-spellName"]',
            'dbg.pitHits': '[data-test="dbg-pitHits"]',
            'dbg.brokenCount': '[data-test="dbg-brokenCount"]',
            'dbg.px': '[data-test="dbg-px"]',
            'dbg.py': '[data-test="dbg-py"]',
        },
    };
}
export function registerProjectSelfTestContract() {
    try {
        return registerPreviewSelfTestAdapter(createProjectSelfTestContract());
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!NON_FATAL_CONTRACT_ERRORS.has(message))
            throw error;
        console.warn(`[PM-SelfTest] project contract ignored: ${message}`);
        return false;
    }
}
