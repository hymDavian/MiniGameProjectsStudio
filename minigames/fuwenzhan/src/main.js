// APM 监控必须最先导入：抢在游戏引擎与业务逻辑之前启动错误/崩溃/性能采集。
import { trackStage } from "./runtime/apm.js";
import gameConfig from "./config/game.js";
import { registerAssetsFromManifest } from "./utils/registerManifestAssets.js";
import { assetsReady } from "./utils/renderAsset.js";
import { registerProjectSelfTestContract } from "./self-test/projectSelfTestContract.js";
import { startStateDebugBridge } from "./self-test/stateDebugBridge.js";
import { GameApp } from "./core/gameApp.js";
import { Canvas2dRendererAdapter } from "./adapters/canvas2dRendererAdapter.js";
import { BattleSystem } from "./systems/battleSystem.js";
import { createArenaDrawer } from "./game/arenaDraw.js";
import { createInitialWorld, currentSlot, pressureTotal } from "./game/world.js";
import { loadMaps } from "./game/mapData.js";
import { affixesForFloor } from "./game/affixes.js";
import { preloadSfx } from "./runtime/audio.js";
import { ConsolePanel } from "./ui/game/consolePanel.js";
import { injectGameStyle } from "./ui/game/gameStyles.js";

const nameCfg = gameConfig.gameplay && gameConfig.gameplay.gameName;
const gameName = typeof nameCfg === 'string' ? nameCfg : (nameCfg && nameCfg.value) || '符文栈';
document.title = gameName;
console.log('[游戏] ' + gameName + ' 已加载配置');

trackStage('boot');
preloadSfx();
void registerAssetsFromManifest();
void assetsReady.then(function () {
    console.info('[游戏] 资源清单已注册');
});
if (window.__PM_SELF_TEST_ENABLED__) {
    registerProjectSelfTestContract();
}

function lockLandscape() {
    try {
        const so = window.screen && window.screen.orientation;
        if (so && typeof so.lock === 'function') {
            const pending = so.lock('landscape');
            if (pending && pending.catch) pending.catch(function () {});
        }
    } catch (error) {
        // 旧内核或非全屏环境不支持方向锁定，交给 CSS 的旋转提示处理
    }
}

async function bootstrap() {
    lockLandscape();
    injectGameStyle();
    // 地图是数据驱动的，必须先把地图文件读到再建世界
    await loadMaps();

    const root = document.getElementById('app');
    if (!root) {
        console.error('[游戏] 缺少挂载点 #app');
        return;
    }
    root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'spell-app';
    root.appendChild(shell);

    const stageHost = document.createElement('div');
    stageHost.className = 'spell-stage';
    shell.appendChild(stageHost);

    const uiHost = document.createElement('div');
    uiHost.className = 'spell-ui';
    shell.appendChild(uiHost);

    const renderer = new Canvas2dRendererAdapter(createArenaDrawer());
    const game = new GameApp({
        host: stageHost,
        initialWorld: createInitialWorld(),
        renderer: renderer,
    });
    game.addSystem(new BattleSystem());

    const panel = new ConsolePanel({ store: game.store, events: game.events });

    return game.start().then(function () {
        panel.mount(uiHost);
        game.state.setState('playing');
        window.__SPELL_GAME__ = {
            snapshot: function () {
                const w = game.store.get();
                const slot = currentSlot(w);
                return {
                    mode: w.mode,
                    phase: w.phase,
                    hp: Math.round(w.player.hp),
                    mana: Math.round(w.player.mana),
                    focus: Math.round(w.player.focus),
                    pressure: pressureTotal(w),
                    enemies: w.enemies.length,
                    enemyNear: (function () {
                        var m = null;
                        for (var i = 0; i < w.enemies.length; i += 1) {
                            var e = w.enemies[i];
                            var dx = e.x - w.player.x;
                            var dy = e.y - w.player.y;
                            var d = Math.sqrt(dx * dx + dy * dy);
                            if (m === null || d < m) m = d;
                        }
                        return m === null ? null : Math.round(m * 100) / 100;
                    })(),
                    nav: w.navInfo || null,
                    pitHits: w.pitHits || 0,
                    brokenCount: w.brokenCount || 0,
                    wave: w.wave,
                    slot: w.slot,
                    px: Math.round(w.player.x * 1000) / 1000,
                    py: Math.round(w.player.y * 1000) / 1000,
                    casts: w.castCount,
                    swaps: w.swapCount,
                    spellName: slot && slot.spell ? slot.spell.name : null,
                    casting: w.player.casting,
                    drag: w.drag.active,
                    stationNear: !!w.stationNear,
                    chaptersDone: (w.chaptersDone || []).slice(),
                    chapterCleared: w.chapterCleared || 0,
                    boss: (function () {
                        const b = w.enemies.filter(function (e) { return e.bossKind; })[0];
                        return b ? { name: b.name, hp: Math.round(b.hp), maxHp: b.maxHp, kind: b.bossKind } : null;
                    })(),
                    unlocked: (w.unlocked || []).slice(),
                    rift: {
                        inRift: !!(w.rift && w.rift.inRift),
                        floor: w.rift ? w.rift.floor : 1,
                        best: w.rift ? (w.rift.best || 0) : 0,
                        guardKilled: !!(w.rift && w.rift.guardKilled),
                        portal: !!(w.rift && w.rift.portal),
                    },
                    affixes: (w.rift && w.rift.inRift) ? affixesForFloor(w.rift.floor) : [],
                    fx: w.floatersTotal || 0,
                    zones: (w.zones || []).length,
                    pending: (w.pending || []).length,
                    fxZones: w.fxZones || 0,
                    fxDelay: w.fxDelay || 0,
                    fxChain: w.fxChain || 0,
                    fxBurst: w.fxBurst || 0,
                    fxPierce: w.fxPierce || 0,
                    lastSpell: w.lastSpell,
                    materials: {
                        iron: w.materials.iron || 0,
                        steel: w.materials.steel || 0,
                        frost: w.materials.frost || 0,
                        mithril: w.materials.mithril || 0,
                        starfall: w.materials.starfall || 0,
                    },
                    dragTimer: Math.round(w.drag.timer * 100) / 100,
                    swapCd: Math.round(w.swapCd * 100) / 100,
                    rect: w.arenaRect || null,
                    shots: w.shots.map(function (s) { return { x: s.x, y: s.y, kind: s.kind }; }),
                    shotCount: w.shots.length,
                    bullets: w.bullets.map(function (b) { return { x: b.x, y: b.y }; }),
                    gear: (function () {
                        const pick = function (g) {
                            if (!g) return null;
                            return {
                                material: g.material,
                                durability: Math.round(g.durability * 10) / 10,
                                maxDurability: g.maxDurability,
                                capacity: g.capacity,
                                enchant: g.enchant ? g.enchant.name : null,
                                kind: g.enchant ? g.enchant.kind : null,
                                pressure: g.enchant ? g.enchant.pressure : 0,
                            };
                        };
                        return { staff: pick(w.gear.staff), armor: pick(w.gear.armor) };
                    })(),
                };
            },
        };
        // 自测模式下把关键数值镜像到隐藏 DOM，供 assert_state 通过 target 断言
        if (window.__PM_SELF_TEST_ENABLED__) {
            startStateDebugBridge(function () { return window.__SPELL_GAME__.snapshot(); });
        }
        console.log('[游戏] 实时战斗核心已就绪');
    }).catch(function (error) {
        console.error('[游戏] 启动失败', error);
    });
}

void bootstrap();
