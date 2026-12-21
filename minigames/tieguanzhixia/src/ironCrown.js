import { GameApp } from './core/gameApp.js';
import { GameControls } from './components/controls/GameControls.js';
import { DrillRenderer } from './adapters/drillRenderer.js';
import { DrillSystem, createDrillWorld, SKILL_IDS } from './systems/drillSystem.js';
import { DrillUi } from './ui/game/DrillUi.js';
import { readBattleConfig } from './config/ironCrown.js';
import { bindIronCrownStatus } from './runtime/ironCrownStatus.js';
import { MapCamera } from './runtime/mapCamera.js';
import { loadSceneMap } from './world/sceneMap.js';
import { CampaignSystem } from './systems/campaignSystem.js';
import { CampaignUi } from './ui/game/CampaignUi.js';
import { getSharedProgress } from './systems/progress.js';
import { CampaignExpansionUi } from './ui/game/CampaignExpansionUi.js';
import { CampaignAudio } from './audio/CampaignAudio.js';
import { CampaignCommerce } from './ui/game/CampaignCommerce.js';
import { RandomBattleSystem } from './systems/randomBattleSystem.js';
import { RandomBattleUi } from './ui/game/RandomBattleUi.js';
import { initCloudSave, flushCloudSave } from './services/cloudSave.js';
import { CloudSavePanel } from './ui/game/CloudSavePanel.js';

export async function startIronCrown() {
    const root = document.getElementById('app');
    if (!root) throw new Error('未找到游戏容器');
    const config = readBattleConfig();
    const progress = getSharedProgress();
    const loadMap = (() => { let cache = null; return async () => { if (!cache) cache = await loadSceneMap(root); return cache; }; })();
    root.innerHTML = '<div class="ic-world" id="iron-crown-world"></div>';
    document.documentElement.removeAttribute('data-pm-preview-placeholder-visible');
    const camera = new MapCamera();
    const renderer = new DrillRenderer(camera);
    const app = new GameApp({ host: root.querySelector('.ic-world'), renderer, initialWorld: createDrillWorld(config) });
    app.progress = progress;
    app.audio = new CampaignAudio(root);
    camera.connect(app);
    app.events.on('map:reset', () => { renderer.firstFrame = false; renderer.lastMapSignature = ''; });
    const ui = new DrillUi(app, config, camera).mount(root);
    const campaignUi = new CampaignUi(app, camera).mount(root);
    const expansionUi = new CampaignExpansionUi(app, config).mount(root);
    app.commerce = new CampaignCommerce(app).mount(root);
    const randomUi = new RandomBattleUi(app).mount(root);
    // TapTap 云存档卡片：无桥渠道自动隐藏；本地存档始终兜底。
    const cloudPanel = new CloudSavePanel().mount(root);
    renderer.onFrame = () => ui.renderCamera();
    // 菜单动作检视复用唯一主循环；无地图时也执行，不借用仅playing更新的玩法系统。
    const renderWorld = renderer.render;
    renderer.render = (world, deltaMs) => {
        renderWorld.call(renderer, world, deltaMs);
        ui.updateFrame(deltaMs);
        campaignUi.updateFrame(deltaMs);
        expansionUi.updateFrame(deltaMs);
        app.audio.update(world, app.state.state);
        app.commerce.update(world);
    };
    ui.disposers.push(() => { renderer.render = renderWorld; });
    const controls = new GameControls(root, { actions: { shield: ['KeyJ'], dash: ['KeyK'], recall: ['KeyL'] } });
    controls.bindJoystick(root.querySelector('#drill-stick'), root.querySelector('#drill-thumb'));
    SKILL_IDS.forEach(id => controls.bindButton(id, root.querySelector('#drill-' + id)));
    app.addSystem(new DrillSystem(config, controls, loadMap));
    app.addSystem(new CampaignSystem(config, controls, loadMap, progress));
    app.addSystem(new RandomBattleSystem(config, controls, progress));
    const clearInput = () => {
        controls.setPaused(true);
        if (app.state.is('playing') && !app.store.get().hero.down) controls.setPaused(false);
    };
    window.addEventListener('resize', clearInput);
    window.addEventListener('orientationchange', clearInput);
    const unbindStatus = bindIronCrownStatus(() => {
        const world = app.store.get();
        return {
            ready: app.running && renderer.firstFrame && !!ui.el && app.state.state !== 'loading' && (!world.map || renderer.lastMapSignature === world.map.source.sceneId + ':' + world.map.source.sceneRevision + ':' + world.map.source.nodeCount),
            phase: app.state.state,
            hero: { x: world.hero.x, y: world.hero.y, moving: world.hero.moving, health: world.hero.health, down: world.hero.down, respawnRemaining: world.hero.respawnRemaining, recallRemaining: world.hero.recallRemaining, dashRemaining: world.hero.dashRemaining },
            combat: Object.assign({}, world.combat),
            enemyCount: world.enemies.length,
            aliveEnemies: world.enemies.filter(enemy => enemy.alive).length,
            enemyHealthTotal: world.enemies.reduce((sum, enemy) => sum + enemy.health, 0),
            input: { x: world.input.x, y: world.input.y },
            distance: world.distance,
            casts: world.casts.slice(),
            complete: world.complete,
            cooldowns: world.cooldowns.slice(),
            config: { heroSpeed: config.heroSpeed, heroHealth: config.heroHealth, heroAttack: config.heroAttack, dashDistance: config.dashDistance, cooldowns: config.skillCooldowns.slice(), recallCooldown: config.recallCooldown, respawnSeconds: config.heroRespawnSeconds },
            camera: camera.snapshot(),
            scene: world.map ? { source: world.map.source, consumer: { sceneId: world.map.document.sceneId, sceneRevision: world.map.document.revision, nodeCount: world.map.document.nodes.length }, handoffComplete: root.style.visibility !== 'hidden' } : null,
            renderer: { width: renderer.width, height: renderer.height, firstFrame: renderer.firstFrame },
            // 随机对战只读快照：只给扁平标量，供预览校验读取，不写入玩法状态。
            random: world.mode === 'random' ? (() => {
                const info = world.randomInfo || {};
                const report = world.report || {};
                const terrain = world.terrain || {};
                const hero = world.hero || {};
                const count = list => Array.isArray(list) ? list.length : 0;
                return {
                    seed: info.seed || 0, enemies: info.enemies || 0, allies: info.allies || 0, outcome: info.outcome || '',
                    enemyBuildingsLeft: info.enemyBuildingsLeft || 0, enemyBuildingsTotal: info.enemyBuildingsTotal || 0,
                    playerUnits: info.playerUnits || 0, allyUnits: info.allyUnits || 0, enemyUnits: info.enemyUnits || 0,
                    keepHp: info.keepHp || 0, keepMaxHp: info.keepMaxHp || 0,
                    kills: report.kills || 0, buildings: report.buildings || 0, seconds: report.seconds || 0,
                    elapsed: Math.round(world.elapsed || 0), structures: count(world.structures),
                    terrainWater: count(terrain.water), terrainFord: count(terrain.ford), terrainCliff: count(terrain.cliff),
                    terrainRamp: count(terrain.ramp), terrainHigh: count(terrain.high), terrainMud: count(terrain.mud), terrainRush: count(terrain.rush),
                    mapWidth: world.map ? world.map.width : 0, mapHeight: world.map ? world.map.height : 0,
                    heroMoved: Math.hypot((hero.x || 0) - (hero.spawnX || 0), (hero.y || 0) - (hero.spawnY || 0)) > 110 ? 1 : 0,
                    aiAdvanced: world.stats && world.stats.aiAdvanced ? 1 : 0,
                    gold: info.supply ? info.supply.gold : 0, wood: info.supply ? info.supply.wood : 0, food: info.supply ? info.supply.food : 0,
                    cap: info.cap || 0, guard: info.guard || 0, mobile: info.mobile || 0,
                    command: info.command ? info.command.type : '', commandLabel: info.command ? info.command.label : '',
                    kingOrders: info.kingOrders || 0, training: count(info.training), builds: count(info.builds), towers: info.towers || 0,
                    recruited: world.stats && world.stats.recruited ? world.stats.recruited : 0,
                    built: world.stats && world.stats.built ? world.stats.built : 0,
                };
            })() : null,
            // 只读战役状态快照：供预览校验读取派工、外矿与经济实数，不写入玩法状态。
            campaign: (() => {
                if (world.mode !== 'campaign' || !world.economy) return null;
                const dispatch = world.dispatch || {};
                const mine = (world.structures || []).find(item => item.kind === 'mine');
                const allies = (world.allies || []).filter(unit => unit.alive);
                return {
                    mode: world.mode,
                    levelId: world.levelId || 0,
                    outcome: world.outcome || '',
                    elapsed: Math.round(world.elapsed || 0),
                    workers: allies.filter(unit => unit.kind === 'worker').length,
                    soldiers: allies.filter(unit => unit.kind !== 'worker').length,
                    gold: Math.floor(world.resources.gold),
                    wood: Math.floor(world.resources.wood),
                    mineTeam: mine ? mine.team : '',
                    mineOwned: Boolean(mine && mine.alive && mine.team === 'player'),
                    dispatchWood: dispatch.wood || 0,
                    dispatchHome: dispatch.home || 0,
                    dispatchOuter: dispatch.outer || 0,
                    dispatchIdle: dispatch.idle || 0,
                    dispatchTarget: dispatch.target || 0,
                    homeSlots: dispatch.homeSlots || 0,
                    outerSlots: dispatch.outerSlots || 0,
                    outerOwned: Boolean(dispatch.outerOwned),
                    outerSafe: Boolean(dispatch.outerSafe),
                    dispatchOuterActive: (dispatch.outer || 0) > 0,
                    deliveredGold: world.economy.deliveredGold || 0,
                    deliveredOuterGold: world.economy.deliveredOuterGold || 0,
                    outerTrips: world.economy.outerTrips || 0,
                    outerDeliveryStarted: (world.economy.deliveredOuterGold || 0) > 0,
                    lostGold: world.economy.lostGold || 0,
                    lostWood: world.economy.lostWood || 0,
                    workerLosses: world.economy.workerLosses || 0,
                    blockedTrips: world.economy.blockedTrips || 0,
                    blockedSources: Object.keys(dispatch.blockedSources || {}).filter(id => dispatch.blockedSources[id] > (world.elapsed || 0)).length,
                    guardCount: allies.filter(unit => unit.kind !== 'worker' && unit.role === 'guard').length,
                    mobileRoleCount: allies.filter(unit => unit.kind !== 'worker' && unit.role === 'mobile').length,
                    conversionToGuard: world.conversion ? world.conversion.toGuard : 0,
                    conversionToMobile: world.conversion ? world.conversion.toMobile : 0,
                    conversionBlocked: Boolean(world.conversion && world.conversion.blocked),
                    conversionReason: world.conversion ? world.conversion.reason : '',
                    mixShield: world.mix ? world.mix.shield : 2,
                    mixArcher: world.mix ? world.mix.archer : 2,
                    trainingKind: (world.training || [])[0] ? world.training[0].kind : '',
                    trainingQueue: (world.training || []).length,
                    eta: world.ai && world.ai.eta ? world.ai.eta : '',
                    tutorialStep: world.tutorial ? world.tutorial.step : 0,
                    tutorialDone: Boolean(!world.tutorial || world.tutorial.done),
                    lastEvent: (world.log || []).length ? world.log[world.log.length - 1].text : '',
                    logCount: (world.log || []).length,
                };
            })(),
        };
    });
    // 退出清理：逐个容错，某个界面没挂载或已销毁都不应拦住后面的清理，避免留下半死页面。
    const release = () => {
        try { if (expansionUi && typeof expansionUi.teardown === 'function') expansionUi.teardown(); } catch (_) { /* 单个组件清理失败不阻断其余 */ }
        [app.audio, app.commerce, ui, campaignUi, randomUi, cloudPanel, camera, app].forEach(target => {
            try { if (target && typeof target.destroy === 'function') target.destroy(); } catch (_) { /* 单个组件清理失败不阻断其余 */ }
        });
        try { unbindStatus(); } catch (_) { /* 状态绑定已释放 */ }
    };
    const onPageHide = event => {
        // bfcache 交给 GameApp 原有可见性处理；真正退出才清理输入和唯一循环。
        if (event.persisted) return;
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('resize', clearInput);
        window.removeEventListener('orientationchange', clearInput);
        // 退出前把未上传的本地改动推一次云端；无桥环境直接返回，不阻断清理。
        try { void flushCloudSave(); } catch (_) { /* 云端flush失败不影响本地退出 */ }
        release();
    };
    window.addEventListener('pagehide', onPageHide);
    try {
        await app.start();
        controls.bindLook(renderer.canvas, (dx, dy) => camera.pan(dx * renderer.width, dy * renderer.height));
        app.state.setState('menu');
        // 异步对齐云端存档：无桥 / 未登录立即降级，本地存档继续兜底，不阻塞首屏。
        void initCloudSave();
    } catch (error) {
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('resize', clearInput);
        window.removeEventListener('orientationchange', clearInput);
        release();
        throw error;
    }
    return app;
}
