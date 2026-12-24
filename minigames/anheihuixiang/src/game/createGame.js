import { ThreeRendererAdapter } from '../adapters/threeRendererAdapter.js';
import { GameApp } from '../core/gameApp.js';
import { createInitialWorld, WorldSystem } from './world.js';
import { drawGame } from './renderer.js';
import { GameUI } from './ui.js';
import { mountTutorialUI } from './tutorialUI.js';
import { mountClassDemoUI } from './classDemoUI.js';
import { mountLabPanel } from './modelLab/labPanel.js';
import { MODEL_OPTIONS, WEAPON_OPTIONS } from './modelLab/labConfig.js';
import { InputController } from './input.js';
import { Sfx } from './sfx.js';
import { preloadArt, skillIconKey } from './artAssets.js';
import { getClass } from './data/classes.js';
import { loadHeroModel } from './heroModels.js';
import { loadWolfModel } from './wolfModels.js';
import { loadBearModel } from './bearModels.js';
import { loadMonsterModelsForRun } from './monsterModels.js';
import {
    beginLoading, setLoadingStage, startLoadingTask, finishLoadingTask, failLoadingTask,
    failLoading, completeLoading, subscribeLoading, isLoadingBlocking,
} from './loading.js';

/** 调试入口开关：自测/预览环境开启，发布包需要显式带 ?gm=1 才挂载。 */
function debugEntryEnabled() {
    if (typeof window === 'undefined') return false;
    if (window.__PM_SELF_TEST_ENABLED__ === true) return true;
    try {
        return new URLSearchParams(window.location.search).get('gm') === '1';
    } catch {
        // 老浏览器没有 URLSearchParams：直接按关闭处理，绝不影响游戏启动。
        return false;
    }
}

/** 组装唯一的游戏入口：GameApp + 世界系统 + 3D 渲染 + DOM 界面 + 输入。 */
export async function createGame({ host }) {
    if (!host) throw new Error('缺少游戏挂载点 #app');
    const renderer = new ThreeRendererAdapter(drawGame);
    const app = new GameApp({
        host,
        initialWorld: createInitialWorld(),
        renderer,
    });
    const world = new WorldSystem();
    // 玩法只查询渲染端口，不依赖具体相机/引擎对象。
    world.isPointOnScreen = (run, x, y) => renderer.isPointOnScreen(run, x, y);
    world.projectScreen = (run, x, y, height) => renderer.projectPoint(run, x, y, height);
    app.addSystem(world);
    await app.start();
    app.state.setState('menu');

    const sfx = new Sfx();
    world.sfx = sfx;
    sfx.setMuted(world.savedProfile?.settings?.sound === false);
    sfx.onChange = () => app.events.emit('audio:changed');

    const input = new InputController({
        root: host,
        events: app.events,
        store: app.store,
        state: app.state,
        renderer,
    });
    world.input = input;
    input.world = world;

    const ui = new GameUI({
        root: host,
        events: app.events,
        store: app.store,
        state: app.state,
        input,
        audio: sfx,
        world,
        // 低频 HUD 刷新与目标标记共用 GameApp 的唯一主循环，避免第二条 rAF。
        frame: { add: (listener) => app.addFrameListener(listener) },
        // 目标指引只读渲染相机投影；UI 不直接依赖 Three.js。
        projectScreen: (run, x, y, height) => renderer.projectPoint(run, x, y, height),
    });
    ui.mount();

    // 模型工坊入口：?lab=1 进入独立精修场景，不创建 run、不参与玩法循环。
    let labPanel = null;
    let labController = null;
    if (new URLSearchParams(window.location.search).get('lab') && renderer.impl?.getOrCreateLab) {
        const lab = renderer.impl.getOrCreateLab();
        labController = lab;
        world.world.area = 'lab';
        app.state.setState('playing');
        window.__LAB__ = lab;
        labPanel = mountLabPanel({
            host,
            controller: lab,
            hooks: {
                onModel: (opt) => lab.loadModel(opt),
                onWeapon: (key) => lab.loadWeapon(key),
            },
        });
        const defaultModel = MODEL_OPTIONS.find((o) => o.kind === 'monster') || MODEL_OPTIONS[0];
        const defaultWeapon = WEAPON_OPTIONS[0]?.key || '';
        if (defaultModel) {
            lab.loadModel(defaultModel).then((res) => {
                if (!res.ok) return res;
                // 怪物有专属武器时以其为准，否则回退默认武器。
                const wkey = lab.weaponKey || defaultWeapon;
                if (wkey) return lab.loadWeapon(wkey);
                return res;
            }).then(() => {
                labPanel?.setModel(defaultModel?.key || '');
                labPanel?.setWeapon(lab.weaponKey || defaultWeapon);
                labPanel?.refresh();
            });
        }
    }
    const disposeTutorialUI = mountTutorialUI({
        host,
        store: app.store,
        events: app.events,
        ui,
        state: app.state,
    });
    const disposeClassDemoUI = mountClassDemoUI({
        host,
        events: app.events,
        state: app.state,
        world,
        frame: { add: (listener) => app.addFrameListener(listener) },
    });
    // 音频只观察既有世界与加载状态，不创建第二套场景/玩法状态。
    // 每次 store 通知都做完整音频检查会浪费主线程，这里只在真实音频状态变化时同步。
    let audioSig = '';
    const syncAudio = () => {
        const current = app.store.get();
        const muted = current.profile?.settings ? current.profile.settings.sound === false : sfx.snapshot?.().muted === true;
        const run = current.run;
        const inMenu = app.state.is('menu');
        const inDungeon = current.area === 'dungeon' && !!run;
        const bossAlive = inDungeon && Array.isArray(run.monsters) && run.monsters.some(m => m.isBoss && !m.dead);
        // 菜单 / 营地 / 地牢 / Boss 战各用一条切换轨；地牢按主题叠一条低音量氛围轨。
        let music;
        if (inMenu) music = 'menu';
        else if (current.area === 'camp') music = 'camp';
        else if (bossAlive) music = 'boss_epic';
        else music = 'dungeon';
        let ambient = '';
        if (inDungeon) {
            const themeKey = run.map?.theme?.key || '';
            ambient = themeKey === 'ember' ? 'amb_autumn_swamp'
                : themeKey === 'abyss' ? 'amb_night_marsh' : 'amb_forest_lake';
        }
        const classId = current.profile?.classId || '';
        const paused = !app.state.is('playing') && !app.state.is('menu');
        const blocked = isLoadingBlocking();
        const sig = `${music}|${ambient}|${classId}|${paused ? 1 : 0}|${blocked ? 1 : 0}|${muted ? 1 : 0}`;
        if (sig === audioSig) return;
        audioSig = sig;
        if (current.profile?.settings) sfx.setMuted(muted);
        sfx.sync({ music, ambient, classId, paused, blocked });
    };
    const stopAudioStore = app.store.subscribe(syncAudio);
    const stopAudioState = app.state.subscribe(syncAudio);
    const stopAudioLoading = subscribeLoading(syncAudio);
    syncAudio();
    // 每次真正创建远征时只准备当前职业；保持渲染，加载期间不推进玩法时钟。
    let activeRun = null;
    let activeCampKey = '';
    let disposed = false;
    const syncInputLock = () => {
        const portrait = window.innerHeight > window.innerWidth + 8;
        input.setPaused(isLoadingBlocking() || portrait || app.state.state !== 'playing');
    };
    const stopLoadingSubscription = subscribeLoading(syncInputLock);
    const stopRunSubscription = app.store.subscribe(() => {
        const state = app.store.get();
        // S04：营地有独立的场景、角色与首帧；不再依赖 run 是否存在。
        if (state.area === 'camp') {
            const profile = state.profile;
            if (!profile) return;
            const campKey = `${profile.classId || ''}:${profile.level || 0}`;
            if (campKey === activeCampKey) return;
            activeCampKey = campKey;
            activeRun = null;
            if (renderer.hasCampScene?.()) {
                syncInputLock();
                return;
            }
            beginLoading('进入灰烬营地');
            window.__DARK_ECHO_READY__ = false;
            syncInputLock();
            const campToken = startLoadingTask('camp-first-frame', '营地与角色首次绘制', 'first_frame', true);
            const classId = profile.classId || 'sorceress';
            sfx.preloadClass(classId);
            const classArt = [
                'hero_figure_' + classId,
                ...getClass(classId).skills.map((skill) => skillIconKey(classId, skill.id)),
            ];
            Promise.all([
                preloadArt(classArt, { foreground: true, priority: 10 }),
                loadHeroModel(classId),
            ]).then(() => {
                if (disposed || app.store.get().area !== 'camp') return;
                setLoadingStage('first_frame');
                return renderer.whenCampReady().then(() => {
                    if (disposed || app.store.get().area !== 'camp') return;
                    finishLoadingTask(campToken);
                    if (completeLoading()) window.__DARK_ECHO_READY__ = true;
                    syncInputLock();
                });
            }).catch((error) => {
                if (disposed || app.store.get().area !== 'camp') return;
                console.error('[game] 营地加载未完成', error);
                failLoadingTask(campToken, '营地首帧绘制失败或超时');
                failLoading('营地尚未成功显示，请查看加载详情或重新进入。');
                syncInputLock();
            });
            return;
        }
        if (state.area !== 'dungeon') {
            activeRun = null;
            activeCampKey = '';
            return;
        }
        const run = state.run;
        if (!run || run === activeRun) return;
        activeCampKey = '';
        activeRun = run;
        // 从营地返回同一挂起远征：地牢场景已缓存，不重建、不重新阻塞加载。
        if (renderer.hasRunScene?.(run)) {
            syncInputLock();
            return;
        }
        beginLoading('准备当前职业与地牢');
        window.__DARK_ECHO_READY__ = false;
        syncInputLock();
        const frameToken = startLoadingTask('run-first-frame', '地牢与角色首次绘制', 'first_frame', true);
        const classId = state.profile?.classId || 'sorceress';
        // 声音是可恢复增强，不把音频下载失败变成地牢加载失败。
        sfx.preloadClass(classId);
        const classArt = [
            'hero_figure_' + classId,
            ...getClass(classId).skills.map((skill) => skillIconKey(classId, skill.id)),
        ];
        const tasks = [
            preloadArt(classArt, { foreground: true, priority: 10 }),
            loadHeroModel(classId),
            // 开局等待本层所有怪物原型就绪，避免远处先显示旧低模再替换。
            loadMonsterModelsForRun(run),
        ];
        if (classId === 'druid') {
            tasks.push(loadWolfModel(), loadBearModel());
        }
        Promise.all(tasks).then(() => {
            if (disposed || app.store.get().run !== run) return;
            setLoadingStage('first_frame');
            return renderer.whenFrameReady(run).then(() => {
                if (disposed || app.store.get().run !== run) return;
                finishLoadingTask(frameToken);
                if (completeLoading()) window.__DARK_ECHO_READY__ = true;
                syncInputLock();
            });
        }).catch((error) => {
            if (disposed || app.store.get().run !== run) return;
            console.error('[game] 地牢加载未完成', error);
            failLoadingTask(frameToken, '首帧绘制失败或超时');
            failLoading('地牢尚未成功显示，请查看加载详情或重新点燃。');
            syncInputLock();
        });
    });
    const destroyApp = app.destroy;
    const onBeforeUnload = () => {
        try { world.flushSave(true); } catch { /* ignore */ }
        try { app.destroy(); } catch { /* ignore */ }
    };
    app.destroy = function (...args) {
        if (disposed) return;
        disposed = true;
        stopRunSubscription();
        stopLoadingSubscription();
        stopAudioStore();
        stopAudioState();
        stopAudioLoading();
        window.removeEventListener('beforeunload', onBeforeUnload);
        sfx.onChange = null;
        sfx.dispose();
        // GameApp 只负责玩法系统与渲染器；UI/输入各自持有 DOM、rAF 与全局监听，
        // 必须显式清理，否则预览销毁重入或热更新时会残留节点和重复事件。
        try { disposeClassDemoUI(); } catch (error) { console.error('[game] 职业试玩界面清理异常', error); }
        try { labPanel?.destroy(); } catch (error) { console.error('[game] 模型工坊面板清理异常', error); }
        try { disposeTutorialUI(); } catch (error) { console.error('[game] 教程界面清理异常', error); }
        try { ui.destroy(); } catch (error) { console.error('[game] UI 清理异常', error); }
        try { input.destroy(); } catch (error) { console.error('[game] 输入清理异常', error); }
        const result = destroyApp.apply(this, args);
        if (window.__DARK_ECHO__ && window.__DARK_ECHO__.app === app) {
            try { delete window.__DARK_ECHO__; } catch { window.__DARK_ECHO__ = null; }
        }
        return result;
    };
    // 调试入口只在自测/预览环境或显式带 ?gm=1 时挂载：
    // 发布包一旦常驻 __GM__（一键 10 级、全技能 3 阶）与 __DARK_ECHO__，
    // 网页渠道用 DevTools 就能刷等级、污染挑战榜、改本地钱包。
    if (debugEntryEnabled()) {
        window.__DARK_ECHO__ = {
            app,
            world,
            ui,
            input,
            sfx,
            snapshot: () => world.snapshot(),
        };
        // GM / 自测调试入口：浏览器控制台直接调用，仅本地与预览调试使用。
        window.__GM__ = {
            start: (cls) => world.debugGm(cls || 'sorceress'),
            branch: (skillId, bid) => world.debugGmBranch(skillId, bid),
            arena: (n, hp) => world.debugGmArena(n == null ? 3 : n, hp),
            cast: (i, dx, dy) => world.debugCast(i, dx || 1, dy || 0),
            attack: (dx, dy) => world.debugAttack(dx || 1, dy || 0),
            inspect: () => world.debugGmInspect(),
            snapshot: () => world.snapshot(),
        };
        console.log('[GM] 调试入口已就绪：__GM__.start("sorceress") / __GM__.arena(3) / __GM__.cast(0) / __GM__.inspect()');
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return { app, world, ui, input, sfx };
}
