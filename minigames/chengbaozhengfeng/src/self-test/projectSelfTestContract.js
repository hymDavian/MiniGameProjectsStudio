import { registerPreviewSelfTestAdapter } from "../runtime/selfTestAdapter.js";
import { getBuildingArtUrl, getSkillArtUrl, getUnitArtUrl } from "../render/artAssets.js";
import { getPopulation } from "../systems/population.js";

const NON_FATAL_CONTRACT_ERRORS = new Set([
    "invalid_self_test_capability_name",
    "duplicate_self_test_capability_name",
]);

/**
 * Project-owned preview test contract.
 * 在启动前就注册能力清单；页面加载完成后由 main 填充运行时并 resolve。
 * 所有动作都走玩家实际使用的 EventBus / 状态机入口，fixture 只准备合法前态。
 */
export function createProjectSelfTestContract(runtime) {
    const readyPromise =
        runtime && typeof runtime.whenReady === "function" ? runtime.whenReady() : Promise.resolve();
    let meteorSeen = 0;

    function currentApp() {
        return runtime ? runtime.app : null;
    }

    function currentScreen() {
        return runtime ? runtime.screen : null;
    }

    function currentBattle() {
        return runtime ? runtime.battle : null;
    }

    function snapshot() {
        const screen = currentScreen();
        return screen ? screen.getFlatSnapshot() : { ready: false, screen: "loading" };
    }

    async function ensureReady() {
        try {
            await readyPromise;
        } catch (error) {
            // 启动失败时由具体动作返回不可用，不伪造状态
        }
    }

    return {
        observations: {
            "app.ready": () => {
                const app = currentApp();
                return {
                    ready: !!window.__cgReady,
                    title: document.title,
                    screen: app ? app.state.state : "loading",
                };
            },
            "game.snapshot": snapshot,
            "menu.state": () => {
                const app = currentApp();
                const screen = currentScreen();
                return {
                    visible: !!(app && app.state.is("menu")),
                    mode: screen && screen.selection ? screen.selection.mode : "",
                    raceId: screen && screen.selection ? screen.selection.raceId : "",
                    mapId: screen && screen.selection ? screen.selection.mapId : "",
                    difficultyId: screen && screen.selection ? screen.selection.difficultyId : "",
                    enemyRaceId: screen && screen.selection ? screen.selection.enemyRaceId : "",
                    heroId: screen && screen.selection ? screen.selection.heroId : "",
                    tab: screen ? screen.menuTab : "",
                    campaignUnlocked: screen && screen.profile ? screen.profile.campaign.unlocked : 1,
                };
            },
            "hand.state": () => {
                const snap = snapshot();
                return {
                    handReady: snap.handReady || 0,
                    hand0: snap.hand0 || "",
                    hand1: snap.hand1 || "",
                    hand2: snap.hand2 || "",
                    hand3: snap.hand3 || "",
                    selectedUid: snap.selectedUid || "",
                };
            },
            "hero.state": () => {
                const app = currentApp();
                const screen = currentScreen();
                const world = app && app.store ? app.store.get() : null;
                if (!world) {
                    return { mode: "", screen: app ? app.state.state : "loading" };
                }
                const hero = world.heroState;
                let heroUnit = null;
                let playerBuildings = 0;
                let upgraded = 0;
                let firstPlayerBuilding = null;
                for (let i = 0; i < world.buildings.length; i += 1) {
                    const building = world.buildings[i];
                    if (building.team !== "player" || building.dead) continue;
                    playerBuildings += 1;
                    if (!firstPlayerBuilding) firstPlayerBuilding = building;
                    if ((building.level || 1) > 1) upgraded += 1;
                }
                for (let i = 0; i < world.units.length; i += 1) {
                    if (world.units[i].isHero && !world.units[i].dead) heroUnit = world.units[i];
                }
                return {
                    mode: world.mode || "",
                    screen: app.state.state,
                    heroMode: world.heroMode ? 1 : 0,
                    heroAlive: hero ? (hero.alive ? 1 : 0) : -1,
                    heroLevel: hero ? hero.level : 0,
                    heroSkills: hero ? hero.skills.length : 0,
                    heroX: heroUnit ? Math.round(heroUnit.x) : 0,
                    heroY: heroUnit ? Math.round(heroUnit.y) : 0,
                    cameraX: world.view ? Math.round(world.view.cameraX) : 0,
                    buildingsPlayer: playerBuildings,
                    upgradedBuildings: upgraded,
                    firstBuildingGx: firstPlayerBuilding ? firstPlayerBuilding.gx : -1,
                    firstBuildingGy: firstPlayerBuilding ? firstPlayerBuilding.gy : -1,
                    firstBuildingLevel: firstPlayerBuilding ? firstPlayerBuilding.level || 1 : 0,
                    campaignLevel: world.campaign ? world.campaign.level : 0,
                    campaignBuffs: world.campaign && world.campaign.buffs ? world.campaign.buffs.length : 0,
                    campaignUnlocked: screen && screen.profile ? screen.profile.campaign.unlocked : 1,
                    currency: screen && screen.profile ? screen.profile.currency : 0,
                    gold: Math.floor(world.gold || 0),
                };
            },
            "battle.mechanics": () => {
                const app = currentApp();
                const world = app && app.store ? app.store.get() : null;
                const screen = currentScreen();
                const bar = document.querySelector(".cg-mechbar");
                const alertEl = document.querySelector(".cg-alertbar");
                const camp = world && world.campaign;
                return {
                    mode: world ? world.mode : "",
                    campaignLevel: camp ? camp.level : 0,
                    mechVisible: bar && !bar.classList.contains("is-hidden") ? 1 : 0,
                    mechText: bar ? bar.textContent : "",
                    meteorWarn: camp && camp.meteorWarn ? 1 : 0,
                    meteorWarnSeen: meteorSeen,
                    meteorTimer: camp && camp.meteorWarn ? Math.round(camp.meteorWarn.timer * 10) / 10 : -1,
                    meteorCountdown: camp ? Math.round((camp.meteorTimer || 0) * 10) / 10 : -1,
                    alertVisible: alertEl && alertEl.classList.contains("is-visible") ? 1 : 0,
                    alertText: alertEl ? alertEl.textContent : "",
                    reducedEffects: screen && screen.reducedEffects ? 1 : 0,
                    objectiveType: camp && camp.objective ? camp.objective.type : "",
                    objectiveHud: (function () {
                        const chip = document.querySelector(".cg-mechbar-chip.is-objective");
                        return chip ? chip.textContent : "";
                    })(),
                    carts: world && world.carts ? world.carts.length : 0,
                    reinforceWarn: camp && camp.reinforceWarn ? 1 : 0,
                };
            },
            "progress.state": () => {
                const screen = currentScreen();
                if (!screen || typeof screen.getProgressSnapshot !== "function") return { ready: false };
                try {
                    return screen.getProgressSnapshot();
                } catch (error) {
                    return { ready: false };
                }
            },
            "campaign.menu": () => {
                const screen = currentScreen();
                return {
                    tab: screen ? screen.menuTab : "",
                    level: screen ? screen.campaignStartLevel : 0,
                    unlocked: screen && screen.profile ? screen.profile.campaign.unlocked : 1,
                    buffsNeeded: screen ? screen.getCampaignBuffsNeeded() : 0,
                };
            },
            "shop.state": () => {
                const screen = currentScreen();
                if (!screen || !screen.getShopSnapshot) return { ready: false };
                return screen.getShopSnapshot();
            },
            "population.state": () => {
                const app = currentApp();
                const world = app && app.store ? app.store.get() : null;
                if (!world) return { ready: 0 };
                const player = getPopulation(world, "player");
                const enemy = getPopulation(world, "enemy");
                return {
                    ready: 1,
                    playerUsed: player.used,
                    playerCap: player.cap,
                    enemyUsed: enemy.used,
                    enemyCap: enemy.cap,
                };
            },
            "tutorial.state": () => {
                const screen = currentScreen();
                return {
                    active: screen && screen.tutorialActive ? 1 : 0,
                    step: screen ? screen.tutorialStep : 0,
                    done: screen && screen.profile && screen.profile.tutorialDone ? 1 : 0,
                };
            },
            "battle.melee": () => {
                const app = currentApp();
                const world = app && app.store ? app.store.get() : null;
                if (!world) return { ready: 0 };
                let ground = 0;
                let offLane = 0;
                let maxOffset = 0;
                let enemyGround = 0;
                let enemyOffLane = 0;
                let enemyMaxOffset = 0;
                for (let i = 0; i < world.units.length; i += 1) {
                    const unit = world.units[i];
                    if (unit.dead || unit.isHero || unit.air) continue;
                    const offset = Math.abs(unit.y - unit.targetY);
                    if (unit.team === "player") {
                        ground += 1;
                        if (offset > 50) offLane += 1;
                        if (offset > maxOffset) maxOffset = offset;
                    } else if (unit.team === "enemy") {
                        enemyGround += 1;
                        if (offset > 50) enemyOffLane += 1;
                        if (offset > enemyMaxOffset) enemyMaxOffset = offset;
                    }
                }
                let enemyBuildings = 0;
                for (let i = 0; i < world.buildings.length; i += 1) {
                    const building = world.buildings[i];
                    if (!building.dead && building.team === "enemy" && building.complete) enemyBuildings += 1;
                }
                return {
                    ready: 1,
                    ground: ground,
                    offLane: offLane,
                    maxOffset: Math.round(maxOffset),
                    enemyGround: enemyGround,
                    enemyOffLane: enemyOffLane,
                    enemyMaxOffset: Math.round(enemyMaxOffset),
                    enemyBuildings: enemyBuildings,
                };
            },
            "art.state": () => {
                const images = document.querySelectorAll(".cg-card-icon-img");
                let loaded = 0;
                for (let i = 0; i < images.length; i += 1) {
                    if (images[i].complete && images[i].naturalWidth > 0) loaded += 1;
                }
                return {
                    unitMilitia: getUnitArtUrl("militia") ? 1 : 0,
                    buildingFarm: getBuildingArtUrl("farm") ? 1 : 0,
                    skillWhirl: getSkillArtUrl("paladin_whirl") ? 1 : 0,
                    iconNodes: images.length,
                    iconLoaded: loaded,
                };
            },
            "layout.insets": () => {
                const root = document.querySelector(".cg-root");
                const topbar = document.querySelector(".cg-topbar");
                const menuTop = document.querySelector(".cg-menu-top");
                const docStyle = getComputedStyle(document.documentElement);
                const rootStyle = root ? getComputedStyle(root) : null;
                let envTop = -1;
                try {
                    const probe = document.createElement("div");
                    probe.style.cssText =
                        "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
                        "padding-top:env(safe-area-inset-top,0px);";
                    document.body.appendChild(probe);
                    envTop = parseFloat(getComputedStyle(probe).paddingTop) || 0;
                    document.body.removeChild(probe);
                } catch (error) {
                    envTop = -1;
                }
                const ua = navigator.userAgent || "";
                const paramSource = location.hash.indexOf("?") >= 0
                    ? location.hash.slice(location.hash.indexOf("?") + 1)
                    : location.search.slice(1);
                const params = new URLSearchParams(paramSource);
                const numParam = (key) => {
                    const value = parseFloat(params.get(key));
                    return isFinite(value) ? Math.round(value * 10) / 10 : -1;
                };
                const hostKeys = [];
                try {
                    const keys = Object.keys(window);
                    for (let i = 0; i < keys.length && hostKeys.length < 12; i += 1) {
                        if (/safe|inset|statusbar|titlebar|viewport/i.test(keys[i])) hostKeys.push(keys[i]);
                    }
                } catch (error) {
                    hostKeys.push("unreadable");
                }
                return {
                    envTop: Math.round(envTop * 10) / 10,
                    pmSafeTop: docStyle.getPropertyValue("--pm-safe-top").trim() || "",
                    pmHeaderTop: docStyle.getPropertyValue("--pm-header-top").trim() || "",
                    pmSafeAreaTop: docStyle.getPropertyValue("--pm-safe-area-top").trim() || "",
                    pmStatusBarHeight: docStyle.getPropertyValue("--pm-status-bar-height").trim() || "",
                    pmTitleBarHeight: docStyle.getPropertyValue("--pm-title-bar-height").trim() || "",
                    cgInsetTop: root ? (root.style.getPropertyValue("--cg-inset-top") || "").trim() : "",
                    rootPaddingTop: rootStyle ? rootStyle.paddingTop : "",
                    topbarTop: topbar ? Math.round(topbar.getBoundingClientRect().top) : -1,
                    menuTop: menuTop ? Math.round(menuTop.getBoundingClientRect().top) : -1,
                    visualViewportTop: window.visualViewport
                        ? Math.round((window.visualViewport.offsetTop || 0) * 10) / 10
                        : -1,
                    innerHeight: window.innerHeight,
                    screenHeight: window.screen ? window.screen.height : -1,
                    uaKind: ua.indexOf("iPhone") >= 0 ? "iphone" : ua.indexOf("Android") >= 0 ? "android" : "other",
                    topContext: window.top === window ? "top" : "iframe",
                    sysTabbarHeight: numParam("sys_tabbar_height"),
                    sysStatusBarHeight: numParam("sys_status_bar_height"),
                    sysSafeAreaTop: numParam("sys_safe_area_top"),
                    sysWebTitleHeight: numParam("sys_web_title_height"),
                    sysTitleHeight: numParam("sys_title_height"),
                    hostKeys: hostKeys.join(","),
                };
            },
        },
        actions: {
            "battle.await_meteor": async () => {
                await ensureReady();
                const started = Date.now();
                while (Date.now() - started < 25000) {
                    const app = currentApp();
                    const world = app && app.store ? app.store.get() : null;
                    const warn = world && world.campaign && world.campaign.meteorWarn;
                    if (warn && warn.timer > 0) {
                        meteorSeen = 1;
                        return { seen: true, timer: Math.round(warn.timer * 10) / 10 };
                    }
                    await new Promise(function (resolve) { window.setTimeout(resolve, 120); });
                }
                return { seen: false };
            },
            "menu.start": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                return { started: !!(screen && screen.startBattle(args || {})) };
            },
            "tutorial.start": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.startTutorial();
                return { ok: !!screen };
            },
            "menu.tab": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                const tab = (args && args.tab) || "normal";
                if (screen) screen.setMenuTab(tab);
                return { ok: !!screen, tab: screen ? screen.menuTab : "" };
            },
            "hero.toggle": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen && screen.events) screen.events.emit("ui:toggleHeroMode");
                return { ok: !!screen };
            },
            "hero.skill": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                const index = args && args.index != null ? args.index : 0;
                if (screen && screen.events) screen.events.emit("ui:useSkill", { index: index });
                return { ok: !!screen, index: index };
            },
            "battle.place": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                const payload = args || {};
                if (!screen || payload.gx == null || payload.gy == null) {
                    return { cardId: null, reason: "missing_grid_cell" };
                }
                return { cardId: screen.placeFirstCard(payload.gx, payload.gy) };
            },
            "battle.place_kind": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                const payload = args || {};
                if (!screen || !screen.state || !screen.state.is("playing")) {
                    return { cardId: null, reason: "not_playing" };
                }
                if (payload.gx == null || payload.gy == null) {
                    return { cardId: null, reason: "missing_grid_cell" };
                }
                const kind = typeof payload.kind === "string" ? payload.kind : "producer";
                const deadline = Date.now() + 6000;
                while (Date.now() < deadline) {
                    const cardId = screen.placeFirstKind(kind, payload.gx, payload.gy);
                    if (cardId) return { cardId: cardId };
                    await new Promise((resolve) => setTimeout(resolve, 120));
                }
                return { cardId: null, reason: "no_card_of_kind" };
            },
            "battle.select": async () => {
                await ensureReady();
                const screen = currentScreen();
                return { uid: screen ? screen.selectFirstCard() : null };
            },
            "battle.upgrade": async () => {
                await ensureReady();
                const screen = currentScreen();
                return { target: screen ? screen.upgradeFirstBuilding() : null };
            },
            "camera.pan": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.panCamera((args && args.dxPx) || 0);
                return { ok: !!screen };
            },
            "camera.jump": async (args) => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.jumpCamera((args && args.to) || "front");
                return { ok: !!screen };
            },
            "help.open": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.openHelp();
                return { ok: !!screen };
            },
            "help.close": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.closeHelp();
                return { ok: !!screen };
            },
            "battle.restart": async () => {
                await ensureReady();
                const app = currentApp();
                const screen = currentScreen();
                if (!app || !screen) return { ok: false };
                if (!app.state.is("result") && !app.state.is("paused") && !app.state.is("playing")) {
                    return { ok: false };
                }
                screen.restartBattle();
                return { ok: true };
            },
            "battle.pause": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.pauseBattle();
                return { ok: !!screen };
            },
            "battle.surrender": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.surrenderBattle();
                return { ok: !!screen };
            },
            "battle.quit": async () => {
                await ensureReady();
                const screen = currentScreen();
                if (screen) screen.quitBattle();
                return { ok: !!screen };
            },
        },
        fixtures: {
            "battle.final_push": async () => {
                await ensureReady();
                const battle = currentBattle();
                return { prepared: !!(battle && battle.prepareFinalPush()) };
            },
            "campaign.final_push": async () => {
                await ensureReady();
                const screen = currentScreen();
                const battle = currentBattle();
                if (!screen || !battle) return { prepared: false };
                if (screen.tutorialOverlay && screen.tutorialOverlay.classList.contains("is-visible")) {
                    screen.finishTutorial(false);
                }
                const race = screen.data.races[0];
                const started = screen.startBattle({
                    mode: "campaign",
                    level: 1,
                    raceId: race.id,
                    heroId: screen.selection.heroId,
                });
                if (!started) return { prepared: false };
                return { prepared: !!(battle.prepareFinalPush()) };
            },
        },
        targets: {
            "app.root": "#app",
            "stage": '[data-ui-id="cg.stage"]',
            "menu.start": '[data-ui-id="cg.menu.start"]',
            "menu.race.human": '[data-ui-id="cg.menu.race.human"]',
            "menu.map.emerald": '[data-ui-id="cg.menu.map.emerald_pass"]',
            "menu.tab.campaign": '[data-ui-id="cg.menu.tab.campaign"]',
            "menu.tab.growth": '[data-ui-id="cg.menu.tab.growth"]',
            "menu.tab.shop": '[data-ui-id="cg.menu.tab.shop"]',
            "menu.wallet": '[data-ui-id="cg.menu.wallet"]',
            "menu.campaign.start": '[data-ui-id="cg.menu.campaign.start"]',
            "shop.ad": '[data-ui-id="cg.shop.ad"]',
            "shop.buy.war_merit_small": '[data-ui-id="cg.shop.buy.war_merit_small"]',
            "hand.slot0": '[data-ui-id="cg.hand.slot0"]',
            "hero.avatar": '[data-ui-id="cg.hero.avatar"]',
            "hero.skill0": '[data-ui-id="cg.hero.skill0"]',
            "camera.front": '[data-ui-id="cg.camera.front"]',
            "pause.resume": '[data-ui-id="cg.pause.resume"]',
            "pause.surrender": '[data-ui-id="cg.pause.surrender"]',
            "result.again": '[data-ui-id="cg.result.again"]',
            "result.next": '[data-ui-id="cg.result.next"]',
        },
        events: ["battle.started", "battle.ended", "battle.heroMode", "battle.skill"],
    };
}

export function registerProjectSelfTestContract(runtime) {
    try {
        return registerPreviewSelfTestAdapter(createProjectSelfTestContract(runtime));
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!NON_FATAL_CONTRACT_ERRORS.has(message)) throw error;
        console.warn(`[PM-SelfTest] project contract ignored: ${message}`);
        return false;
    }
}
