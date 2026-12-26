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
import { heroEffectiveConfig } from './systems/campaign.js';
import { testFixtureSnapshot } from './systems/testFixture.js';
import { CampaignUi } from './ui/game/CampaignUi.js';
import { getSharedProgress } from './systems/progress.js';
import { switchFaction, reloadProgress } from './systems/progressService.js';
import { activeFactionId, defaultFactionId, isFactionSelectable, syncProgressInPlace } from './ui/game/factionData.js';
import { CampaignExpansionUi } from './ui/game/CampaignExpansionUi.js';
import { CampaignAudio } from './audio/CampaignAudio.js';
import { CampaignCommerce } from './ui/game/CampaignCommerce.js';
import { RandomBattleSystem } from './systems/randomBattleSystem.js';
import { RandomBattleUi } from './ui/game/RandomBattleUi.js';
import { MetaContainersUi } from './ui/game/MetaContainersUi.js';
import { initCloudSave, flushCloudSave } from './services/cloudSave.js';
import { CloudSavePanel } from './ui/game/CloudSavePanel.js';

// 触摸分区与镜头/回城按钮布局：尺寸与左右手持从 layout.json 的 touch 配置读取，缺省用左下 1/3 × 1/2。
function applyTouchLayout(root) {
    const configs = (typeof window !== 'undefined' && window.__PM_PROJECT_CONFIGS__) || {};
    const raw = configs['src/config/layout.json'] || {};
    const touch = raw.touch && typeof raw.touch === 'object' ? raw.touch : {};
    const zone = touch.moveZone || {};
    const widthRatio = Number(zone.widthRatio) > 0 ? Math.min(0.5, Number(zone.widthRatio)) : 0.34;
    const heightRatio = Number(zone.heightRatio) > 0 ? Math.min(0.7, Number(zone.heightRatio)) : 0.5;
    const side = zone.hand === 'right' ? 'right' : 'left';
    if (root && root.style) {
        root.style.setProperty('--ic-move-w', (widthRatio * 100).toFixed(1) + 'vw');
        root.style.setProperty('--ic-move-h', (heightRatio * 100).toFixed(1) + 'vh');
        root.style.setProperty('--ic-move-side', side);
    }
}

export async function startIronCrown() {
    const root = document.getElementById('app');
    if (!root) throw new Error('未找到游戏容器');
    const config = readBattleConfig();
    let progress = getSharedProgress();
    // 当前阵营以存档选中的阵营为准；脏 id / 已锁定阵营回退到注册表默认可玩族，避免启动后各界面读错档。
    let initialFaction = activeFactionId(progress);
    if (!isFactionSelectable(initialFaction)) initialFaction = defaultFactionId();
    if (!isFactionSelectable(initialFaction) || progress.factionId !== initialFaction) {
        switchFaction(initialFaction);
        reloadProgress();
        progress = getSharedProgress();
        const normalized = activeFactionId(progress);
        if (normalized !== progress.factionId) progress.factionId = normalized;
    }
    const loadMap = (() => { let cache = null; return async () => { if (!cache) cache = await loadSceneMap(root); return cache; }; })();
    root.innerHTML = '<div class="ic-world" id="iron-crown-world"></div>';
    document.documentElement.removeAttribute('data-pm-preview-placeholder-visible');
    const camera = new MapCamera();
    const renderer = new DrillRenderer(camera);
    // 演练也跟随当前阵营与当前出战英雄；不能永远用默认人族英雄和基础技能。
    // 每次开始演练时重取，覆盖切族、换英雄、云恢复与备份导入后的状态。
    const drillConfigFor = () => heroEffectiveConfig(config, progress.hero, {}, activeFactionId(progress));
    const initialDrillConfig = drillConfigFor();
    const app = new GameApp({ host: root.querySelector('.ic-world'), renderer, initialWorld: createDrillWorld(initialDrillConfig) });
    app.progress = progress;
    app.factionId = activeFactionId(progress);
    app.audio = new CampaignAudio(root);
    camera.connect(app);
    app.events.on('map:reset', () => { renderer.firstFrame = false; renderer.lastMapSignature = ''; });
    const ui = new DrillUi(app, initialDrillConfig, camera).mount(root);
    const campaignUi = new CampaignUi(app, camera).mount(root);
    const expansionUi = new CampaignExpansionUi(app, config).mount(root);
    app.commerce = new CampaignCommerce(app).mount(root);
    const randomUi = new RandomBattleUi(app).mount(root);
    const metaUi = new MetaContainersUi(app).mount(root);
    // TapTap 云存档卡片：无桥渠道自动隐藏；本地存档始终兜底。手动恢复成功后同步刷新军需/广告/领取记录。
    const cloudPanel = new CloudSavePanel({ onChanged: () => { try { app.commerce?.refreshAfterCloudRestore(); } catch (_) { /* 军需刷新失败不影响已恢复的进度 */ } } }).mount(root);
    renderer.onFrame = () => ui.renderCamera();
    // 菜单动作检视复用唯一主循环；无地图时也执行，不借用仅playing更新的玩法系统。
    const renderWorld = renderer.render;
    renderer.render = (world, deltaMs) => {
        // 暂停设置里的“迷雾过渡效果 / 速度”：关掉立即切换；速度 0.5×–2× 缩放每格过渡时长与错峰延迟。
        renderer.fogTransitionEnabled = app.audio.settings.fogTransition !== false;
        renderer.fogSpeed = app.audio.settings.fogSpeed || 1;
        renderWorld.call(renderer, world, deltaMs);
        ui.updateFrame(deltaMs);
        campaignUi.updateFrame(deltaMs);
        expansionUi.updateFrame(deltaMs);
        app.audio.update(world, app.state.state);
        app.commerce.update(world);
    };
    ui.disposers.push(() => { renderer.render = renderWorld; });

    // 切换阵营：由主菜单内嵌阵营选择条触发，重取该阵营进度视图后写回应用上下文。
    // 关键约束：CampaignSystem / RandomBattleSystem 在构造时缓存了 progress 对象引用，
    // 所以这里不替换 app.progress 对象，而是把新视图原地同步进旧对象。
    // 返回最终生效的阵营 id；无效/锁定阵营不做任何改动。
    const refreshProgress = preferredFaction => {
        let current = getSharedProgress();
        let actual = preferredFaction || activeFactionId(current);
        if (!isFactionSelectable(actual)) actual = defaultFactionId();
        if (activeFactionId(current) !== actual) {
            switchFaction(actual);
            reloadProgress();
            current = getSharedProgress();
            actual = activeFactionId(current);
        }
        syncProgressInPlace(app.progress, current);
        app.progress.factionId = actual;
        app.factionId = actual;
        progress = app.progress;
        return actual;
    };
    app.events.on('faction:select', ({ factionId } = {}) => {
        // 选择条只属于主菜单：对局进行中（含加载/暂停）不接受切族，避免半局换档。
        if (!app.state.is('menu') || !isFactionSelectable(factionId)) return;
        const before = app.factionId;
        const actual = refreshProgress(factionId);
        app.events.emit('faction:changed', { factionId: actual, changed: actual !== before });
    });
    // 备份导入后可能切换了 selectedFaction（progress.importProgressBackup 负责落盘/切族），
    // 这里统一刷新 app.progress 与系统引用，并让各界面按新阵营重建缓存。
    app.events.on('progress:imported', ({ factionId } = {}) => {
        try {
            reloadProgress();
            const before = app.factionId;
            const actual = refreshProgress(factionId);
            app.events.emit('faction:changed', { factionId: actual, changed: actual !== before });
            // 备份可能同时恢复了 TapTap 本机军需/广告记录：重读本地军需与钱包目录。
            try {
                if (app.commerce && typeof app.commerce.refreshAfterCloudRestore === 'function') app.commerce.refreshAfterCloudRestore();
            } catch (commerceError) {
                console.warn('[commerce] 导入备份后刷新军需失败', commerceError);
            }
        } catch (error) {
            console.warn('[faction] 导入备份后刷新进度失败', error);
        }
    });
    // 云存档恢复/回写后，progressService 已清缓存；这里把最新视图同步进被系统缓存的对象，
    // 并在云端改写了 selectedFaction 时切换应用上下文（否则界面仍停在旧阵营）。
    const onCloudRestored = () => {
        try {
            reloadProgress();
            const before = app.factionId;
            const actual = refreshProgress();
            app.events.emit('faction:changed', { factionId: actual, changed: actual !== before });
            // 云端同时可能恢复了 adGemClaims/campaignAdQuota/tapCommerce：重读本会话军需与广告状态。
            try {
                if (app.commerce && typeof app.commerce.refreshAfterCloudRestore === 'function') app.commerce.refreshAfterCloudRestore();
            } catch (commerceError) {
                console.warn('[commerce] 云存档恢复后刷新军需失败', commerceError);
            }
        } catch (error) {
            console.warn('[faction] 云存档恢复后刷新进度失败', error);
        }
    };
    window.addEventListener('pm:cloud-restored', onCloudRestored);

    // Esc 只用于取消技能预览（不施放、不扣冷却）；技能按钮按住可拖动瞄准，抬起释放。
    const controls = new GameControls(root, { actions: { shield: ['KeyJ'], skill2: ['KeyK'], skill3: ['KeyU'], recall: ['KeyL'], cancel: ['Escape'] } });
    // 触摸分区：左下整块区域都是动态摇杆触点，其余画面单指拖动镜头。
    const moveZone = root.querySelector('#drill-stick');
    if (moveZone) controls.bindMoveZone(moveZone, root.querySelector('#drill-thumb'));
    SKILL_IDS.forEach(id => {
        const button = root.querySelector('#drill-' + id);
        if (button) controls.bindButton(id, button, { aim: true });
    });
    applyTouchLayout(root);
    app.addSystem(new DrillSystem(config, controls, loadMap, drillConfigFor));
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
            hero: { x: world.hero.x, y: world.hero.y, moving: world.hero.moving, health: world.hero.health, down: world.hero.down, respawnRemaining: world.hero.respawnRemaining, recallRemaining: world.hero.recallRemaining, stanceRemaining: world.hero.stanceRemaining || 0, skill2Kind: world.hero.skill2 ? world.hero.skill2.kind : '', skill2Name: world.hero.skill2 ? world.hero.skill2.name : '', skill3Kind: world.hero.skill3 ? world.hero.skill3.kind : '', skill3Name: world.hero.skill3 ? world.hero.skill3.name : '' },
            combat: Object.assign({}, world.combat),
            enemyCount: world.enemies.length,
            aliveEnemies: world.enemies.filter(enemy => enemy.alive).length,
            enemyHealthTotal: world.enemies.reduce((sum, enemy) => sum + enemy.health, 0),
            input: { x: world.input.x, y: world.input.y },
            distance: world.distance,
            casts: world.casts.slice(),
            complete: world.complete,
            cooldowns: world.cooldowns.slice(), recallCooldown: Number(world.recallCooldown) || 0, skill2Hits: (world.combat && world.combat.skill2Hits) || 0, skill2Healed: (world.combat && world.combat.skill2Healed) || 0, skill3Hits: (world.combat && world.combat.skill3Hits) || 0, skill3Healed: (world.combat && world.combat.skill3Healed) || 0,
            config: { heroSpeed: config.heroSpeed, heroHealth: config.heroHealth, heroAttack: config.heroAttack, cooldowns: config.skillCooldowns.slice(), recallCooldown: config.recallCooldown, respawnSeconds: config.heroRespawnSeconds },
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
            // 功能验证场景只读快照：无夹具时为 null，供预览校验读取预置是否生效，不回写玩法状态。
            fixture: testFixtureSnapshot(world),
        };
    });
    // 退出清理：逐个容错，某个界面没挂载或已销毁都不应拦住后面的清理，避免留下半死页面。
    const release = () => {
        try { if (expansionUi && typeof expansionUi.teardown === 'function') expansionUi.teardown(); } catch (_) { /* 单个组件清理失败不阻断其余 */ }
        [app.audio, app.commerce, ui, campaignUi, randomUi, metaUi, cloudPanel, camera, app].forEach(target => {
            try { if (target && typeof target.destroy === 'function') target.destroy(); } catch (_) { /* 单个组件清理失败不阻断其余 */ }
        });
        try { unbindStatus(); } catch (_) { /* 状态绑定已释放 */ }
        try { window.removeEventListener('pm:cloud-restored', onCloudRestored); } catch (_) { /* 监听已释放 */ }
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
        // 画布轻点（非拖拽）→ 目标信息卡：把屏幕点换算为世界坐标交给战役系统点选可见目标。
        let tapStart = null, tapMoved = 0;
        controls.bindContact(renderer.canvas, point => {
            if (!tapStart) { tapStart = point; tapMoved = 0; }
            else tapMoved = Math.max(tapMoved, Math.hypot(point.x - tapStart.x, point.y - tapStart.y));
        }, reason => {
            if (reason === 'up' && tapStart && tapMoved <= 14 && app.state.is('playing')) {
                const rect = renderer.canvas.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    const sx = (tapStart.x - rect.left) * renderer.width / rect.width;
                    const sy = (tapStart.y - rect.top) * renderer.height / rect.height;
                    const world = camera.screenToWorld(sx, sy);
                    app.events.emit('target:inspect', { x: world.x, y: world.y });
                }
            }
            tapStart = null; tapMoved = 0;
        });
        app.state.setState('menu');
        // 首屏停在原主菜单：阵营选择条内嵌在主菜单里，模式按钮仍走原有战役/随机/演练逻辑。
        // 异步对齐云端存档：无桥 / 未登录立即降级，本地存档继续兜底，不阻塞首屏。
        void initCloudSave();
    } catch (error) {
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('resize', clearInput);
        window.removeEventListener('orientationchange', clearInput);
        release();
        throw error;
    }
    // 窄屏 UI 截屏脚本用：读世界、改坐标、发与 UI 相同的事件（不写跨局存档）。
    if (typeof window !== 'undefined') {
        window.__IC_UI_CAPTURE__ = {
            getWorld: () => app.store.get(),
            mutate: fn => app.store.mutate(fn),
            emit: (name, payload) => app.events.emit(name, payload),
            getState: () => app.state.state,
        };
    }
    return app;
}
