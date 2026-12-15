import { pickGridCell } from "../../game/grid.js";
import { DIFFICULTIES, findCard } from "../../systems/battleSystem.js";
import {
    getProfile,
    ensureHeroSelections,
    getSelectedHeroId,
    selectHero,
    talentLevel,
    talentNextCost,
    buyTalent,
    isCardUnlocked,
    unlockCard,
    isSkillUnlocked,
    heroSkillLevel,
    heroSkillNextCost,
    buyHeroSkill,
    campaignStartLevels,
    buffsNeededForLevel,
    markTutorialDone,
    grantCurrency,
    starRecord,
    totalStars,
    starTargetSeconds,
    cardStar,
    cardStarNextCost,
    upgradeCardStar,
    starUpgradeCards,
    deckIds,
    deckSizeLimit,
    setDeck,
    setDeckSlot,
    deckSlot,
    validateDeck,
    deckCards,
    dailyTaskState,
    weeklyTaskState,
    achievementState,
    recordAdWatched,
    royalActive,
    royalRemainingDays,
    adDailyRemaining,
    grantAdWarMerit,
    applyIapPurchase,
    syncRoyalEntitlement,
    AD_DAILY_LIMIT,
    AD_REWARD,
} from "../../systems/progression.js";
import { resolveCampaignLevel, getMechanicDefs, getBuffDefs, rollBuffChoices, objectiveText } from "../../systems/campaign.js";
import { getPopulation, cardPopCost } from "../../systems/population.js";
import { ECONOMY } from "../../config/balance.js";
import { Sfx } from "../../audio/sfx.js";
import { Bgm } from "../../audio/bgm.js";
import { loadJson, saveJson } from "../../core/save.js";
import { emitPreviewSelfTestEvent } from "../../runtime/selfTestAdapter.js";
import { publicAsset } from "../publicAsset.js";
import { getUnitArtUrl, getBuildingArtUrl, getSkillArtUrl } from "../../render/artAssets.js";
import {
    initStorefront as initStorefrontService,
    retryStorefront,
    getStorefrontSnapshot,
    getProduct,
    purchaseProduct,
    recoverOrder,
    refreshPaidAssets,
    listOrders,
    watchRewardAd,
    setPendingOrderId,
} from "../../services/storefront.js";
import { injectGameStyles } from "./gameStyles.js";
import { openLeaderboardPanel } from "../../services/leaderboard.js";
import { cloudSaveStatus } from "../../services/cloudSave.js";

const KIND_LABEL = { income: "经济", producer: "兵营", tower: "防御", support: "辅助" };
const ASSET_KEY_ART = "public/images/bg/generated_20261120_141957_326e53.webp";
const ASSET_COIN = "public/images/_-_2026-08-06T143622.403.png";
const ASSET_CHEST = "public/images/_.png";
const ASSET_GEM = "public/images/_ (1).png";
const ASSET_FORGE = "public/images/forge-golden-flame.png";
const AD_RESULT_RATE = 0.5;
const HERO_SPAWN_DELAY = 1.4;
const DRAG_GHOST_OFFSET_X = 30;
const DRAG_GHOST_OFFSET_Y = 24;
const DRAG_POINTER_OFFSET_X = -20;
const DRAG_POINTER_OFFSET_Y = -24;
const DRAG_GHOST_SCALE = 0.9;

function createNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function setText(node, text) {
    if (node && node.textContent !== String(text)) node.textContent = String(text);
}

function markImageLoaded(img) {
    const done = function () { img.classList.add("is-loaded"); };
    if (img.complete && img.naturalWidth > 0) done();
    else img.addEventListener("load", done, { once: true });
}

function assetIcon(className, path, alt) {
    const img = document.createElement("img");
    img.className = className + " cg-art-img";
    img.alt = alt || "";
    img.decoding = "async";
    img.draggable = false;
    markImageLoaded(img);
    img.src = publicAsset(path);
    return img;
}

function formatPrice(value) {
    return String(Math.max(0, Math.floor(value || 0)));
}

function artImage(className, url, alt) {
    const img = document.createElement("img");
    img.className = className + " cg-art-img";
    img.alt = alt || "";
    img.decoding = "async";
    img.draggable = false;
    markImageLoaded(img);
    img.src = url;
    return img;
}

function skillIconNode(skill, className) {
    const url = getSkillArtUrl(skill.id);
    if (url) {
        const host = createNode("span", className);
        host.appendChild(artImage("cg-art-icon", url, skill.name || skill.id));
        return host;
    }
    return createNode("span", className, skill.icon || "✦");
}

function heroPortraitNode(hero, className) {
    const url = getUnitArtUrl(hero.art);
    if (url) {
        const host = createNode("div", className + " cg-art-portrait");
        host.appendChild(artImage("cg-art-portrait-img", url, hero.name || ""));
        return host;
    }
    return createNode("div", className, hero.emblem || "🦸");
}

function setCardIcon(host, card) {
    const url = getBuildingArtUrl(card.art);
    if (url) {
        if (host.dataset.art === card.art) return;
        host.textContent = "";
        host.appendChild(artImage("cg-card-icon-img", url, card.name || ""));
        host.dataset.art = card.art;
        return;
    }
    delete host.dataset.art;
    setText(host, card.icon || "🏠");
}

function clearCardIcon(host) {
    delete host.dataset.art;
    setText(host, "⏳");
}

function hexToRgba(hex, alpha) {
    if (!hex || hex.charAt(0) !== "#") return "rgba(227,183,95," + alpha + ")";
    let body = hex.slice(1);
    if (body.length === 3) body = body[0] + body[0] + body[1] + body[1] + body[2] + body[2];
    if (body.length !== 6) return "rgba(227,183,95," + alpha + ")";
    const num = parseInt(body, 16);
    return "rgba(" + ((num >> 16) & 255) + "," + ((num >> 8) & 255) + "," + (num & 255) + "," + alpha + ")";
}

function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return (minutes < 10 ? "0" : "") + minutes + ":" + (secs < 10 ? "0" : "") + secs;
}

export class GameScreen {
    constructor(options) {
        this.data = options.data;
        this.app = null;
        this.store = null;
        this.events = null;
        this.state = null;
        this.profile = getProfile();
        ensureHeroSelections(this.profile, this.data);
        const firstRaceId = this.data.races[0].id;
        this.selection = {
            mode: "normal",
            raceId: firstRaceId,
            mapId: this.data.maps[0].id,
            difficultyId: "veteran",
            enemyRaceId: this.data.races[0].rival || this.data.races[1].id,
            heroId: getSelectedHeroId(this.profile, this.data, firstRaceId),
        };
        this.menuTab = "normal";
        this.raceRows = { normal: {}, campaign: {} };
        this.heroRows = { normal: {}, campaign: {} };
        this.heroRowContainers = {};
        this.campaignStartLevel = 1;
        this.campaignRun = null;
        this.buffPick = null;
        this.skillSignature = "";
        this.sfx = new Sfx();
        this.muted = false;
        this.reducedEffects = loadJson("reducedEffects", false) === true;
        this.audioSettings = loadJson("audioSettings", null) || { music: 0.5, sfx: 0.8 };
        this.bgm = new Bgm({
            tracks: {
                menu: publicAsset("public/audio/bgm/ai_music_43a84d14422b.wav"),
                battle: publicAsset("public/audio/bgm/ai_music_8365dd1211e3.wav"),
                victory: publicAsset("public/audio/bgm/ai_music_0778ed7bc76c.wav"),
            },
            volume: this.audioSettings.music,
        });
        this.musicStarted = false;
        this.alertCooldown = {};
        this.alertTimer = 0;
        this.mechKey = "";
        this.handSlotEls = [];
        this.handSignature = "";
        this.drag = null;
        this.ghostEl = null;
        this.pan = null;
        this.uiTickAt = 0;
        this.toastTimer = 0;
        this.hintTimer = 0;
        this.lastHintAt = 0;
        this.helpPaused = false;
        this.disposers = [];
        this.domListeners = [];
        this.resizeTimer = 0;
        this.shopBusy = false;
        this.shopInitStarted = false;
        this.shopPendingId = "";
        this.shopNotice = "";
        this.confirmProduct = null;
        this.resultSerial = 0;
        this.resultAdClaimed = false;
        this.resultAdClaimSerial = -1;
        this.resultAdReward = 0;

        injectGameStyles();
        this.buildShell();
        this.buildMenu();
        this.buildPause();
        this.buildResult();
        this.buildHelp();
        this.buildTutorial();
        this.buildBuffPicker();
        this.buildDeckPicker();
        this.buildShopConfirm();
        this.bindDomInput();
    }

    /* ---------------- DOM 骨架 ---------------- */

    buildShell() {
        const host = document.getElementById("app");
        this.root = createNode("div", "cg-root");
        this.root.setAttribute("data-ui-id", "cg.root");

        const topbar = createNode("div", "cg-topbar");
        const topRow = createNode("div", "cg-top-row");
        const raceChip = createNode("div", "cg-race-chip");
        this.elEmblem = createNode("div", "cg-emblem", "🛡");
        const raceText = createNode("div", "cg-race-text");
        this.elRaceName = createNode("div", "cg-race-name", "人类");
        this.elRaceSub = createNode("div", "cg-race-sub", "联盟王国");
        raceText.appendChild(this.elRaceName);
        raceText.appendChild(this.elRaceSub);
        raceChip.appendChild(this.elEmblem);
        raceChip.appendChild(raceText);

        const goldChip = createNode("div", "cg-gold");
        const coin = createNode("span", "cg-gold-coin");
        coin.appendChild(assetIcon("cg-gold-coin-img", ASSET_COIN, "金币"));
        this.elGoldValue = createNode("span", "cg-gold-value", "0");
        this.elIncome = createNode("span", "cg-gold-income", "+0/秒");
        goldChip.appendChild(coin);
        goldChip.appendChild(this.elGoldValue);
        goldChip.appendChild(this.elIncome);

        const popChip = createNode("div", "cg-pop");
        popChip.setAttribute("data-ui-id", "cg.hud.pop");
        popChip.setAttribute("aria-label", "人口");
        popChip.title = "人口：造兵建筑占用 / 主城与经济建筑提供";
        popChip.appendChild(createNode("span", "cg-pop-icon", "👥"));
        this.elPopValue = createNode("span", "cg-pop-value", "0/0");
        popChip.appendChild(this.elPopValue);
        this.popChip = popChip;

        const actions = createNode("div", "cg-top-actions");
        this.muteBtn = createNode("button", "cg-icon-btn", "🔊");
        this.muteBtn.type = "button";
        this.muteBtn.setAttribute("data-ui-id", "cg.hud.mute");
        this.muteBtn.setAttribute("aria-label", "音效开关");
        this.pauseBtn = createNode("button", "cg-icon-btn", "❚❚");
        this.pauseBtn.type = "button";
        this.pauseBtn.setAttribute("data-ui-id", "cg.hud.pause");
        this.pauseBtn.setAttribute("aria-label", "暂停");
        actions.appendChild(this.muteBtn);
        actions.appendChild(this.pauseBtn);

        topRow.appendChild(raceChip);
        topRow.appendChild(goldChip);
        topRow.appendChild(popChip);
        topRow.appendChild(actions);
        topbar.appendChild(topRow);

        const hpRow = createNode("div", "cg-hp-row");
        const playerCastle = createNode("div", "cg-castle");
        const playerLabel = createNode("div", "cg-castle-label");
        this.elPlayerCastleName = createNode("span", "", "我方城堡");
        this.elPlayerHpText = createNode("span", "", "1800");
        playerLabel.appendChild(this.elPlayerCastleName);
        playerLabel.appendChild(this.elPlayerHpText);
        this.elPlayerHpFill = createNode("div", "cg-castle-fill");
        const playerBar = createNode("div", "cg-castle-bar");
        playerBar.appendChild(this.elPlayerHpFill);
        playerCastle.appendChild(playerLabel);
        playerCastle.appendChild(playerBar);

        this.elTimer = createNode("div", "cg-timer", "00:00");

        const enemyCastle = createNode("div", "cg-castle is-enemy");
        const enemyLabel = createNode("div", "cg-castle-label");
        this.elEnemyCastleName = createNode("span", "", "敌方城堡");
        this.elEnemyHpText = createNode("span", "", "1800");
        enemyLabel.appendChild(this.elEnemyCastleName);
        enemyLabel.appendChild(this.elEnemyHpText);
        this.elEnemyHpFill = createNode("div", "cg-castle-fill is-enemy");
        const enemyBar = createNode("div", "cg-castle-bar");
        enemyBar.appendChild(this.elEnemyHpFill);
        enemyCastle.appendChild(enemyLabel);
        enemyCastle.appendChild(enemyBar);

        hpRow.appendChild(playerCastle);
        hpRow.appendChild(this.elTimer);
        hpRow.appendChild(enemyCastle);
        topbar.appendChild(hpRow);

        this.mechBar = createNode("div", "cg-mechbar is-hidden");
        this.mechBar.setAttribute("data-ui-id", "cg.hud.mech");
        this.mechBar.setAttribute("aria-label", "本关敌方机制");
        topbar.appendChild(this.mechBar);

        const heroDock = createNode("div", "cg-hero-dock is-hidden");
        heroDock.setAttribute("data-ui-id", "cg.hero.dock");
        this.heroAvatarBtn = createNode("button", "cg-hero-avatar");
        this.heroAvatarBtn.type = "button";
        this.heroAvatarBtn.setAttribute("data-ui-id", "cg.hero.avatar");
        this.heroAvatarBtn.setAttribute("aria-label", "接管英雄");
        this.heroAvatarIcon = createNode("span", "cg-hero-avatar-icon", "🦸");
        this.heroAvatarLv = createNode("span", "cg-hero-lv", "Lv.1");
        this.heroRespawnFill = createNode("div", "cg-hero-respawn-fill");
        const heroRespawnBar = createNode("div", "cg-hero-respawn-bar");
        heroRespawnBar.appendChild(this.heroRespawnFill);
        this.heroAvatarBtn.appendChild(this.heroAvatarIcon);
        this.heroAvatarBtn.appendChild(this.heroAvatarLv);
        this.heroAvatarBtn.appendChild(heroRespawnBar);
        const heroInfo = createNode("div", "cg-hero-info");
        this.elHeroName = createNode("div", "cg-hero-name", "英雄");
        this.elHeroState = createNode("div", "cg-hero-state", "传送中");
        heroInfo.appendChild(this.elHeroName);
        heroInfo.appendChild(this.elHeroState);
        this.heroSkillsEl = createNode("div", "cg-hero-skills");
        heroDock.appendChild(this.heroAvatarBtn);
        heroDock.appendChild(heroInfo);
        heroDock.appendChild(this.heroSkillsEl);
        this.heroDock = heroDock;
        topbar.appendChild(heroDock);
        this.root.appendChild(topbar);

        this.stage = createNode("div", "cg-stage");
        this.stage.setAttribute("data-ui-id", "cg.stage");
        this.hintEl = createNode("div", "cg-hint", "拖动卡牌到左侧棋盘建造 · 左右拖动查看战况");
        this.toastEl = createNode("div", "cg-toast", "");
        this.alertEl = createNode("div", "cg-alertbar", "");
        this.stage.appendChild(this.alertEl);
        this.stage.appendChild(this.hintEl);
        this.stage.appendChild(this.toastEl);
        this.root.appendChild(this.stage);

        const cardbar = createNode("div", "cg-cardbar");
        const camRow = createNode("div", "cg-camrow");
        const camButtons = [
            { label: "◀ 基地", to: "base", id: "cg.camera.base" },
            { label: "⚔ 前线", to: "front", id: "cg.camera.front" },
            { label: "敌营 ▶", to: "enemy", id: "cg.camera.enemy" },
        ];
        for (let i = 0; i < camButtons.length; i += 1) {
            const info = camButtons[i];
            const btn = createNode("button", "cg-cam-btn", info.label);
            btn.type = "button";
            btn.setAttribute("data-ui-id", info.id);
            btn.setAttribute("data-cam", info.to);
            camRow.appendChild(btn);
        }
        this.helpBtn = createNode("button", "cg-cam-btn is-help", "?");
        this.helpBtn.type = "button";
        this.helpBtn.setAttribute("data-ui-id", "cg.help.open");
        this.helpBtn.setAttribute("aria-label", "玩法说明");
        camRow.appendChild(this.helpBtn);
        cardbar.appendChild(camRow);
        this.handEl = createNode("div", "cg-hand");
        cardbar.appendChild(this.handEl);
        this.root.appendChild(cardbar);

        host.innerHTML = "";
        host.appendChild(this.root);
    }

    /* ---------------- 菜单 ---------------- */

    buildMenu() {
        const overlay = createNode("div", "cg-overlay");
        overlay.setAttribute("data-ui-id", "cg.menu");
        const inner = createNode("div", "cg-menu-inner");

        inner.appendChild(createNode("div", "cg-menu-kicker", "竖屏单路 · 城堡战争"));
        inner.appendChild(createNode("h1", "cg-menu-title", "城堡争锋"));
        inner.appendChild(createNode("p", "cg-menu-sub", "拖卡建城 · 自动出兵 · 摧毁敌方城堡"));
        inner.appendChild(createNode("div", "cg-rule", "◆"));

        const raceSection = createNode("div", "cg-section");
        const raceTitle = createNode("div", "cg-section-title");
        raceTitle.textContent = "选择种族";
        raceSection.appendChild(raceTitle);
        const raceRow = createNode("div", "cg-races");
        this.menuRaceEls = {};
        for (let i = 0; i < this.data.races.length; i += 1) {
            const race = this.data.races[i];
            const btn = createNode("button", "cg-race");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.race." + race.id);
            const emblem = createNode("div", "cg-race-emblem", race.emblem);
            emblem.style.borderColor = race.palette.primary;
            const name = createNode("div", "cg-race-name", race.name);
            const faction = createNode("div", "cg-race-faction", race.faction);
            const blurb = createNode("div", "cg-race-blurb", race.blurb);
            const units = [];
            for (let c = 0; c < race.cards.length; c += 1) {
                if (race.cards[c].kind === "producer") units.push(race.cards[c].name);
            }
            const unitLine = createNode("div", "cg-race-units", units.join(" · "));
            btn.appendChild(emblem);
            btn.appendChild(name);
            btn.appendChild(faction);
            btn.appendChild(blurb);
            btn.appendChild(unitLine);
            btn.style.setProperty("--cg-race", race.palette.primary);
            this.menuRaceEls[race.id] = btn;
            raceRow.appendChild(btn);
        }
        raceSection.appendChild(raceRow);
        inner.appendChild(raceSection);

        const twoCol = createNode("div", "cg-two-col");
        const mapSection = createNode("div", "cg-section");
        const mapTitle = createNode("div", "cg-section-title");
        mapTitle.textContent = "选择地图";
        mapSection.appendChild(mapTitle);
        const mapRow = createNode("div", "cg-maps");
        this.menuMapEls = {};
        for (let i = 0; i < this.data.maps.length; i += 1) {
            const map = this.data.maps[i];
            const btn = createNode("button", "cg-map");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.map." + map.id);
            btn.style.setProperty("--cg-map-a", map.theme ? map.theme.groundTop : "#2c3a26");
            btn.style.setProperty("--cg-map-b", map.theme ? map.theme.groundBottom : "#11151d");
            btn.appendChild(createNode("div", "cg-map-name", map.name));
            btn.appendChild(createNode("div", "cg-map-sub", map.subtitle || ""));
            const laneCount = Array.isArray(map.lanes) ? map.lanes.length : (map.lanes || 1);
            const tag = createNode("span", "cg-map-tag", (map.tag || "单路") + " · " + laneCount + " 路");
            btn.appendChild(tag);
            this.menuMapEls[map.id] = btn;
            mapRow.appendChild(btn);
        }
        mapSection.appendChild(mapRow);
        twoCol.appendChild(mapSection);

        const diffSection = createNode("div", "cg-section");
        const diffTitle = createNode("div", "cg-section-title");
        diffTitle.textContent = "敌方难度";
        diffSection.appendChild(diffTitle);
        const diffRow = createNode("div", "cg-diffs");
        this.menuDiffEls = {};
        for (let i = 0; i < DIFFICULTIES.length; i += 1) {
            const diff = DIFFICULTIES[i];
            const btn = createNode("button", "cg-diff");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.diff." + diff.id);
            btn.appendChild(createNode("b", "", diff.name));
            btn.appendChild(document.createTextNode(diff.label));
            this.menuDiffEls[diff.id] = btn;
            diffRow.appendChild(btn);
        }
        diffSection.appendChild(diffRow);
        this.diffDescEl = createNode("div", "cg-diff-desc", "");
        diffSection.appendChild(this.diffDescEl);
        twoCol.appendChild(diffSection);
        inner.appendChild(twoCol);

        const rival = createNode("div", "cg-rival");
        rival.appendChild(document.createTextNode("本局对手："));
        this.rivalNameEl = createNode("b", "", "");
        rival.appendChild(this.rivalNameEl);
        inner.appendChild(rival);

        const deckEntry = createNode("button", "cg-btn cg-btn-ghost", "编成卡组 · 本族 7 选 5");
        deckEntry.type = "button";
        deckEntry.setAttribute("data-ui-id", "cg.menu.deck");
        deckEntry.addEventListener("click", () => this.openDeckPicker(this.selection.raceId));
        inner.appendChild(deckEntry);

        const rankEntry = createNode("button", "cg-btn cg-btn-ghost", "排行榜 · 无尽关卡与主线最佳用时");
        rankEntry.type = "button";
        rankEntry.setAttribute("data-ui-id", "cg.menu.rank");
        rankEntry.addEventListener("click", () => {
            this.sfx.unlock();
            this.sfx.play("build");
            openLeaderboardPanel("endless-best").then((result) => {
                if (!result || !result.ok) this.showToast("排行榜暂时打不开，稍后再试", "warn");
            });
        });
        inner.appendChild(rankEntry);

        this.startBtn = createNode("button", "cg-start", "开始战斗");
        this.startBtn.type = "button";
        this.startBtn.setAttribute("data-ui-id", "cg.menu.start");
        inner.appendChild(this.startBtn);

        inner.appendChild(
            createNode(
                "p",
                "cg-menu-tip",
                "拖动底部卡牌到左侧蓝色棋盘建造；建筑会自动出兵。左右拖动战场查看战况，摧毁右侧敌方城堡即可获胜。"
            )
        );

        overlay.appendChild(inner);
        this.root.appendChild(overlay);
        this.menuOverlay = overlay;

        for (const id in this.menuRaceEls) {
            this.menuRaceEls[id].addEventListener("click", this.makeRaceHandler(id));
        }
        for (const id in this.menuMapEls) {
            this.menuMapEls[id].addEventListener("click", this.makeMapHandler(id));
        }
        for (const id in this.menuDiffEls) {
            this.menuDiffEls[id].addEventListener("click", this.makeDiffHandler(id));
        }
        this.startBtn.addEventListener("click", () => {
            if (!this.state || !this.state.is("menu")) return;
            this.sfx.unlock();
            this.events.emit("ui:startMatch", {
                raceId: this.selection.raceId,
                mapId: this.selection.mapId,
                difficultyId: this.selection.difficultyId,
            });
        });
        this.syncMenuSelection();
    }

    makeRaceHandler(id) {
        return () => {
            this.selection.raceId = id;
            this.syncMenuSelection();
            this.sfx.unlock();
            this.sfx.play("build");
        };
    }

    makeMapHandler(id) {
        return () => {
            this.selection.mapId = id;
            this.syncMenuSelection();
            this.sfx.unlock();
            this.sfx.play("build");
        };
    }

    makeDiffHandler(id) {
        return () => {
            this.selection.difficultyId = id;
            this.syncMenuSelection();
            this.sfx.unlock();
            this.sfx.play("build");
        };
    }

    syncMenuSelection() {
        for (const id in this.menuRaceEls) {
            if (id === this.selection.raceId) this.menuRaceEls[id].classList.add("is-selected");
            else this.menuRaceEls[id].classList.remove("is-selected");
        }
        for (const id in this.menuMapEls) {
            if (id === this.selection.mapId) this.menuMapEls[id].classList.add("is-selected");
            else this.menuMapEls[id].classList.remove("is-selected");
        }
        for (const id in this.menuDiffEls) {
            if (id === this.selection.difficultyId) this.menuDiffEls[id].classList.add("is-selected");
            else this.menuDiffEls[id].classList.remove("is-selected");
        }
        const race = this.data.racesById[this.selection.raceId];
        const rival = race ? this.data.racesById[race.rival] : null;
        if (rival && this.rivalNameEl) {
            this.rivalNameEl.textContent = rival.name + " · " + rival.faction;
        }
        let diff = DIFFICULTIES[1];
        for (let i = 0; i < DIFFICULTIES.length; i += 1) {
            if (DIFFICULTIES[i].id === this.selection.difficultyId) diff = DIFFICULTIES[i];
        }
        if (this.diffDescEl) this.diffDescEl.textContent = diff.desc;
    }

    /* ---------------- 覆盖层 ---------------- */

    buildPause() {
        const overlay = createNode("div", "cg-overlay");
        overlay.setAttribute("data-ui-id", "cg.pause");
        const panel = createNode("div", "cg-panel");
        panel.appendChild(createNode("h2", "cg-panel-title", "战斗暂停"));
        panel.appendChild(createNode("p", "cg-panel-sub", "战场已冻结，喘口气再继续。"));
        this.pauseInfo = createNode("div", "cg-pause-info", "");
        panel.appendChild(this.pauseInfo);
        const resume = createNode("button", "cg-btn cg-btn-primary", "继续战斗");
        resume.type = "button";
        resume.setAttribute("data-ui-id", "cg.pause.resume");
        const restart = createNode("button", "cg-btn", "重新开始");
        restart.type = "button";
        restart.setAttribute("data-ui-id", "cg.pause.restart");
        const surrender = createNode("button", "cg-btn cg-btn-ghost is-danger", "认输");
        surrender.type = "button";
        surrender.setAttribute("data-ui-id", "cg.pause.surrender");
        const quit = createNode("button", "cg-btn cg-btn-ghost", "返回选择");
        quit.type = "button";
        quit.setAttribute("data-ui-id", "cg.pause.quit");
        const audioRow = createNode("div", "cg-audio-row");
        audioRow.appendChild(createNode("span", "cg-audio-label", "音乐"));
        const musicInput = document.createElement("input");
        musicInput.type = "range";
        musicInput.min = "0";
        musicInput.max = "100";
        musicInput.step = "5";
        musicInput.value = String(Math.round(this.audioSettings.music * 100));
        musicInput.setAttribute("data-ui-id", "cg.pause.musicvolume");
        musicInput.addEventListener("input", () => {
            this.audioSettings.music = Number(musicInput.value) / 100;
            this.bgm.setVolume(this.audioSettings.music);
            saveJson("audioSettings", this.audioSettings);
        });
        audioRow.appendChild(musicInput);
        const sfxRow = createNode("div", "cg-audio-row");
        sfxRow.appendChild(createNode("span", "cg-audio-label", "音效"));
        const sfxInput = document.createElement("input");
        sfxInput.type = "range";
        sfxInput.min = "0";
        sfxInput.max = "100";
        sfxInput.step = "5";
        sfxInput.value = String(Math.round(this.audioSettings.sfx * 100));
        sfxInput.setAttribute("data-ui-id", "cg.pause.sfxvolume");
        sfxInput.addEventListener("input", () => {
            this.audioSettings.sfx = Number(sfxInput.value) / 100;
            this.sfx.setVolume(this.audioSettings.sfx);
            saveJson("audioSettings", this.audioSettings);
        });
        sfxRow.appendChild(sfxInput);
        const fxToggle = createNode(
            "button",
            "cg-btn cg-btn-ghost cg-toggle",
            "减少特效：" + (this.reducedEffects ? "开" : "关")
        );
        fxToggle.type = "button";
        fxToggle.setAttribute("data-ui-id", "cg.pause.reducedfx");
        fxToggle.addEventListener("click", () => {
            this.reducedEffects = !this.reducedEffects;
            saveJson("reducedEffects", this.reducedEffects);
            setText(fxToggle, "减少特效：" + (this.reducedEffects ? "开" : "关"));
            this.showToast(this.reducedEffects ? "已关闭画面抖动与震动" : "已恢复画面反馈", "info");
        });
        panel.appendChild(resume);
        panel.appendChild(restart);
        panel.appendChild(surrender);
        panel.appendChild(audioRow);
        panel.appendChild(sfxRow);
        panel.appendChild(fxToggle);
        panel.appendChild(quit);
        overlay.appendChild(panel);
        this.root.appendChild(overlay);
        this.pauseOverlay = overlay;
        resume.addEventListener("click", () => this.events && this.events.emit("ui:resume"));
        restart.addEventListener("click", () => this.events && this.events.emit("ui:restart"));
        surrender.addEventListener("click", () => this.events && this.events.emit("ui:surrender"));
        quit.addEventListener("click", () => this.events && this.events.emit("ui:quit"));
    }

    buildResult() {
        const overlay = createNode("div", "cg-overlay");
        overlay.setAttribute("data-ui-id", "cg.result");
        const panel = createNode("div", "cg-panel cg-result");
        this.resultEmblem = createNode("div", "cg-result-emblem", "🏆");
        this.resultTitle = createNode("h2", "cg-panel-title", "胜利");
        this.resultSub = createNode("p", "cg-panel-sub", "敌方城堡已被摧毁");
        this.resultMeta = createNode("div", "cg-result-meta", "");
        this.resultReward = createNode("div", "cg-result-reward", "");
        this.resultStats = {};
        const stats = createNode("div", "cg-stats");
        const statDefs = [
            { key: "time", label: "用时" },
            { key: "kills", label: "击杀" },
            { key: "razed", label: "摧毁建筑" },
            { key: "built", label: "建造建筑" },
        ];
        for (let i = 0; i < statDefs.length; i += 1) {
            const def = statDefs[i];
            const cell = createNode("div", "cg-stat");
            const box = createNode("div", "cg-stat-inner");
            box.appendChild(createNode("div", "cg-stat-label", def.label));
            const value = createNode("div", "cg-stat-value", "0");
            box.appendChild(value);
            cell.appendChild(box);
            stats.appendChild(cell);
            this.resultStats[def.key] = value;
        }
        this.resultAdBtn = createNode("button", "cg-btn cg-btn-ad", "观看广告 · 额外战功");
        this.resultAdBtn.type = "button";
        this.resultAdBtn.setAttribute("data-ui-id", "cg.result.ad");
        this.resultNext = createNode("button", "cg-btn cg-btn-primary", "进入下一关");
        this.resultNext.type = "button";
        this.resultNext.setAttribute("data-ui-id", "cg.result.next");
        const again = createNode("button", "cg-btn cg-btn-primary", "再来一局");
        again.type = "button";
        again.setAttribute("data-ui-id", "cg.result.again");
        const menu = createNode("button", "cg-btn cg-btn-ghost", "返回选择");
        menu.type = "button";
        menu.setAttribute("data-ui-id", "cg.result.menu");
        this.resultAgain = again;
        this.resultMenu = menu;
        panel.appendChild(this.resultEmblem);
        panel.appendChild(this.resultTitle);
        panel.appendChild(this.resultSub);
        this.resultStarsEl = createNode("div", "cg-result-stars", "");
        this.resultStarHint = createNode("div", "cg-star-hint", "");
        panel.appendChild(this.resultStarsEl);
        panel.appendChild(this.resultStarHint);
        panel.appendChild(this.resultMeta);
        panel.appendChild(stats);
        panel.appendChild(this.resultReward);
        panel.appendChild(this.resultAdBtn);
        panel.appendChild(this.resultNext);
        panel.appendChild(again);
        panel.appendChild(menu);
        overlay.appendChild(panel);
        this.resultToastEl = createNode("div", "cg-toast cg-result-toast", "");
        overlay.appendChild(this.resultToastEl);
        this.root.appendChild(overlay);
        this.resultOverlay = overlay;
        this.resultNext.addEventListener("click", () => this.nextCampaignLevel());
        this.resultAdBtn.addEventListener("click", () => this.watchAd("result"));
        again.addEventListener("click", () => this.events && this.events.emit("ui:restart"));
        menu.addEventListener("click", () => this.events && this.events.emit("ui:quit"));
    }

    buildHelp() {
        const overlay = createNode("div", "cg-overlay");
        overlay.setAttribute("data-ui-id", "cg.help");
        const panel = createNode("div", "cg-panel cg-help-panel");
        panel.appendChild(createNode("h2", "cg-panel-title", "玩法说明"));
        panel.appendChild(createNode("p", "cg-panel-sub", "单局 PvE：先看顶部目标条，按目标取胜或拆掉敌方城堡。"));
        const list = createNode("div", "cg-help-list");
        const items = [
            ["🃏", "把底部卡牌拖到左侧蓝色棋盘格上建造；卡片浮在手指右下角，以左上指针点确认落点。"],
            ["⬆️", "把同名卡拖到已有建筑上可升级，数值提高并改变颜色，最高 Lv.3。"],
            ["⚒", "建筑完成后自动出兵。部队沿横向主路推进，会拆毁附近敌方建筑。"],
            ["💰", "金币自动增长；农场、地洞、墓地会提供额外收入。局外天赋还能提高收入。"],
            ["🦸", "城堡会产出英雄。点击我方血条下方头像接管英雄，拖动屏幕移动，点击右侧技能卡自动释放。"],
            ["🎯", "部分关卡目标不是拆城堡：坚守指定时间、限时拆够建筑，或把英雄送到敌方城门前；顶部会显示目标和剩余时间。"],
            ["🛣️", "双兵线地图上下两路并进；兵营靠近哪条路就从哪路出兵，建在两路中间会轮流走两路。"],
            ["🌊", "淤泥盆地的水洼会拖慢经过的单位，岩脊格子不能建造，布阵时要绕开。"],
            ["📯", "敌方援军与陨火都会先出现预警圈；中立补给车谁先拆掉谁拿金币，超时会自己离开。"],
            ["🎴", "战前可以「编成卡组」，从本族 7 张里选 5 张；卡牌还能在成长页升星，建筑更厚、建造更快。"],
            ["🏅", "一般对战与推进模式都会获得战功；推进每 5 关有 4 选 1 增益，失败后清空。"],
            ["⭐", "主线按城堡剩余生命与用时评 1~3 星，星级、日常任务与成就会额外发放战功。"],
            ["👆", "城市视角下左右拖动查看战况，也可以用「基地 / 前线 / 敌营」快速跳转。"],
        ];
        for (let i = 0; i < items.length; i += 1) {
            const row = createNode("div", "cg-help-item");
            row.appendChild(createNode("div", "cg-help-icon", items[i][0]));
            row.appendChild(createNode("div", "cg-help-text", items[i][1]));
            list.appendChild(row);
        }
        const close = createNode("button", "cg-btn cg-btn-primary", "知道了");
        close.type = "button";
        close.setAttribute("data-ui-id", "cg.help.close");
        panel.appendChild(list);
        panel.appendChild(close);
        overlay.appendChild(panel);
        this.root.appendChild(overlay);
        this.helpOverlay = overlay;
        close.addEventListener("click", () => this.closeHelp());
    }

    showOverlay(overlay, visible) {
        if (!overlay) return;
        if (visible) overlay.classList.add("is-visible");
        else overlay.classList.remove("is-visible");
    }

    openHelp() {
        if (!this.helpOverlay) return;
        this.helpOverlay.classList.add("is-visible");
        if (this.state && this.state.is("playing")) {
            this.helpPaused = true;
            this.events.emit("ui:pause");
        }
    }

    closeHelp() {
        if (!this.helpOverlay) return;
        this.helpOverlay.classList.remove("is-visible");
        if (this.helpPaused) {
            this.helpPaused = false;
            if (this.events) this.events.emit("ui:resume");
        }
    }

    /* ---------------- 绑定与输入 ---------------- */

    bind(appRuntime) {
        this.app = appRuntime.app;
        this.store = appRuntime.store;
        this.events = appRuntime.events;
        this.state = appRuntime.app.state;
        this.disposers.push(
            this.store.subscribe(() => this.onStoreChange())
        );
        this.disposers.push(
            this.state.subscribe((next) => this.onStateChange(next))
        );
        this.disposers.push(
            this.events.on("battle:toast", (payload) => this.showToast(payload.text, payload.tone))
        );
        this.disposers.push(
            this.events.on("battle:alert", (payload) => this.showBattleAlert(payload))
        );
        this.disposers.push(
            this.events.on("battle:started", (payload) => this.onBattleStarted(payload))
        );
        this.disposers.push(
            this.events.on("battle:ended", (payload) => this.onBattleEnded(payload))
        );
        this.disposers.push(
            this.events.on("sfx:play", (payload) => {
                if (payload && payload.name) this.sfx.play(payload.name);
            })
        );
        this.onStateChange(this.state.state);
        this.updateHud();
        this.syncLayout();
        this.updateMenuWallet();
        this.initStorefront();
        window.setTimeout(() => this.syncLayout(), 80);
        if (!this.profile.tutorialDone) {
            window.setTimeout(() => {
                if (!this.tutorialActive && this.state && (this.state.is("menu") || this.state.is("playing"))) {
                    this.startTutorial();
                }
            }, 420);
        }
    }

    onStoreChange() {
        const now = window.performance && window.performance.now ? window.performance.now() : Date.now();
        if (now - this.uiTickAt < 85) return;
        this.uiTickAt = now;
        this.updateHud();
        this.updateTutorialProgress();
    }

    onStateChange(next) {
        if (!this.state) return;
        if (next === "menu" || next === "loading") this.root.classList.add("is-menu");
        else this.root.classList.remove("is-menu");
        if (next !== "menu" && this.shopConfirmOverlay) {
            this.shopConfirmOverlay.classList.remove("is-visible");
            this.confirmProduct = null;
        }
        this.showOverlay(this.menuOverlay, next === "menu");
        this.showOverlay(this.pauseOverlay, next === "paused");
        this.showOverlay(this.resultOverlay, next === "result");
        if (next === "paused") {
            setText(this.pauseBtn, "▶");
            this.updatePauseInfo();
            this.bgm.suspend();
        } else {
            setText(this.pauseBtn, "❚❚");
            if (this.musicStarted && next === "playing") this.bgm.resume();
        }
        if (next === "result") {
            if (this.tutorialActive) this.finishTutorial(false, true);
            const result = this.store.get().result;
            this.fillResult(result);
            if (result && result.victory) this.bgm.play("victory");
            else this.bgm.stop();
            this.hideHint();
        }
        if (next === "menu") {
            this.bgm.play("menu");
            if (this.helpOverlay) this.helpOverlay.classList.remove("is-visible");
            this.helpPaused = false;
            this.hideHint();
            this.syncMenuSelection();
            this.renderCampaignPanel();
            this.renderGrowthPanel();
            this.renderShopPanel();
            this.updateMenuWallet();
        }
        if (next === "playing") {
            this.bgm.play("battle");
            if (this.helpOverlay) this.helpOverlay.classList.remove("is-visible");
            if (this.tutorialActive && this.tutorialStep === 0) this.setTutorialStep(1);
            this.updateHud();
            this.syncLayout();
            if (this.tutorialActive) window.setTimeout(() => this.positionTutorial(), 60);
        }
    }

    onBattleStarted(payload) {
        if (payload) {
            this.selection = {
                mode: payload.mode || this.selection.mode,
                raceId: payload.raceId || this.selection.raceId,
                mapId: payload.mapId || this.selection.mapId,
                difficultyId: payload.difficultyId || this.selection.difficultyId,
                enemyRaceId: payload.enemyRaceId || this.selection.enemyRaceId,
                heroId: payload.heroId || this.selection.heroId,
            };
            if (payload.mode === "campaign" && payload.level) {
                this.campaignStartLevel = payload.level;
                if (!this.campaignRun || this.campaignRun.level !== payload.level) {
                    this.campaignRun = {
                        level: payload.level,
                        startLevel: payload.level,
                        buffs: (payload.buffs || []).slice(),
                        raceId: payload.raceId,
                        heroId: payload.heroId,
                    };
                }
            }
            this.syncMenuSelection();
        }
        this.sfx.unlock();
        if (this.tutorialActive && this.tutorialStep === 0) this.setTutorialStep(1);
        if (!this.profile.tutorialDone && !this.tutorialActive) this.startTutorial();
        this.updateHud();
        this.syncLayout();
        if (payload && payload.mode === "campaign") {
            this.showHint(
                "推进第 " + payload.level + " 关 · " + (payload.campaignTitle || "") + " · 点击英雄头像接管英雄",
                9000
            );
        } else if (!this.profile.tutorialDone) {
            this.showHint("拖动卡牌建造 · 以左上指针点确认落点 · 同名卡拖到建筑上可升级", 10000);
        } else {
            this.showHint("拖动卡牌建造 · 左上指针点确认落点 · 点击英雄头像接管英雄", 8000);
        }
        emitPreviewSelfTestEvent("battle.started", {
            mode: this.selection.mode,
            race: this.selection.raceId,
            map: this.selection.mapId,
            difficulty: this.selection.difficultyId,
            level: payload ? payload.level || 0 : 0,
            hero: payload ? payload.heroId || "" : "",
        });
    }

    onBattleEnded(result) {
        this.resultSerial += 1;
        this.resultAdClaimed = false;
        this.fillResult(result);
        if (result && result.mode === "campaign" && !result.victory) {
            this.campaignRun = null;
            this.campaignStartLevel = this.profile.campaign.unlocked;
        }
        if (result && result.mode === "campaign" && result.victory) {
            this.campaignStartLevel = this.profile.campaign.unlocked;
        }
        this.renderCampaignPanel();
        this.renderGrowthPanel();
        emitPreviewSelfTestEvent("battle.ended", {
            victory: !!(result && result.victory),
            mode: result ? result.mode : "normal",
            level: result ? result.campaignLevel || 0 : 0,
        });
    }

    renderResultStars(stars, result) {
        if (!this.resultStarsEl) return;
        const rated = !!result && result.mode === "campaign";
        this.resultStarsEl.style.display = rated ? "" : "none";
        if (!rated) {
            if (this.resultStarHint) {
                setText(
                    this.resultStarHint,
                    result && result.victory ? "一般对战胜利 · 去主线可以挑战星级评价" : "一般对战不评星"
                );
            }
            return;
        }
        this.resultStarsEl.innerHTML = "";
        for (let i = 0; i < 3; i += 1) {
            this.resultStarsEl.appendChild(
                createNode("span", "cg-result-star" + (i < stars ? " is-on" : ""), "★")
            );
        }
        if (!this.resultStarHint) return;
        if (!result || !result.victory) {
            setText(this.resultStarHint, "这一局没能拿下，调整卡组再试一次");
            return;
        }
        const hpPct = Math.round((result.hpRatio || 0) * 100);
        const target = result.starTargetSec || 0;
        const time = formatTime(result.elapsed || 0);
        if (stars >= 3) {
            setText(this.resultStarHint, "三星达成 · 用时 " + time + " / 目标 " + formatTime(target));
        } else if (stars === 2) {
            setText(
                this.resultStarHint,
                "城堡剩余 " + hpPct + "% · 三星需要 ≥75% 且用时 ≤" + formatTime(target)
            );
        } else {
            setText(this.resultStarHint, "城堡剩余 " + hpPct + "% · 保住 ≥50% 可升到二星");
        }
    }

    fillResult(result) {
        if (!result) return;
        setText(this.resultEmblem, result.victory ? "🏆" : "💀");
        setText(this.resultTitle, result.victory ? "胜利" : "失败");
        let outcomeText = result.victory ? "敌方城堡已被摧毁" : "我方城堡失守";
        if (result.campaignObjective === "survive") {
            outcomeText = result.victory ? "守城成功，撑过了全部攻势" : "城堡在猛攻中失守";
        } else if (result.campaignObjective === "raze") {
            outcomeText = result.victory ? "拆迁目标达成" : "限时内没能拆够建筑";
        } else if (result.campaignObjective === "escort") {
            outcomeText = result.victory ? "英雄已抵达敌方城门前" : "护送失败：英雄倒下或超时";
        }
        setText(
            this.resultSub,
            (result.mapName ? result.mapName + " · " : "") +
                result.raceName +
                " vs " +
                result.enemyName +
                " · " +
                outcomeText
        );
        const isCampaign = result.mode === "campaign";
        if (isCampaign) {
            const mech = result.campaignMechanics && result.campaignMechanics.length
                ? " · " + result.campaignMechanics.join("/")
                : "";
            setText(
                this.resultMeta,
                (result.campaignEndless ? "无尽" : "推进") +
                    " 第 " + result.campaignLevel + " 关 · " + (result.campaignTitle || "") +
                    mech +
                    " · 目标 " + (result.campaignObjectiveText || "拆毁敌方城堡") +
                    " · 增益 " + (result.campaignBuffCount || 0) + " 张" +
                    (result.victory ? "" : " · 本轮增益已清空")
            );
        } else {
            setText(this.resultMeta, "一般对战 · " + (result.enemyName || "") + " · " + (result.mapName || ""));
        }
        let rewardText = "战功 +" + (result.rewardCurrency || 0);
        if (result.currencyTotal != null) rewardText += " · 累计 " + result.currencyTotal;
        if (result.firstClear) rewardText += " · 首通奖励";
        if (result.starMerit) rewardText += " · 星级 +" + result.starMerit;
        if (result.mode === "campaign" && result.totalStars) rewardText += " · 累计 " + result.totalStars + " 星";
        if (result.starMilestone) rewardText += " · 星数里程碑 +" + result.starMilestone.reward;
        if (result.newRecord && result.bestTime) rewardText += " · 新纪录 " + formatTime(result.bestTime);
        if (royalActive(this.profile)) rewardText += " · 月俸加成已生效";
        setText(this.resultReward, rewardText);
        this.renderResultStars(result.stars || 0, result);
        const extra = [];
        if (result.achievements && result.achievements.length) {
            const names = [];
            for (let i = 0; i < result.achievements.length; i += 1) names.push(result.achievements[i].name);
            extra.push("成就 " + names.join("、"));
        }
        if (result.dailyDone && result.dailyDone.length) extra.push("日常完成 " + result.dailyDone.join("、"));
        if (result.weeklyDone) extra.push("周常完成 " + result.weeklyDone);
        if (extra.length && this.resultStarHint) {
            setText(this.resultStarHint, this.resultStarHint.textContent + " · " + extra.join(" · "));
        }

        this.resultAdReward = Math.max(20, Math.round((result.rewardCurrency || 0) * AD_RESULT_RATE));
        const claimed = this.resultAdClaimed && this.resultAdClaimSerial === this.resultSerial;
        this.resultAdBtn.disabled = claimed;
        setText(
            this.resultAdBtn,
            claimed ? "广告奖励已领取" : "观看广告 · 额外战功 +" + this.resultAdReward
        );
        const showNext = isCampaign && !!result.victory;
        this.resultNext.style.display = showNext ? "" : "none";
        this.resultAgain.style.display = isCampaign ? "none" : "";
        setText(this.resultMenu, isCampaign ? "返回推进" : "返回选择");
        setText(this.resultStats.time, formatTime(result.elapsed));
        setText(this.resultStats.kills, result.kills || 0);
        setText(this.resultStats.razed, result.razed || 0);
        setText(this.resultStats.built, result.built || 0);
    }

    startAudio() {
        this.sfx.unlock();
        if (this.musicStarted) return;
        this.musicStarted = true;
        this.sfx.setVolume(this.audioSettings.sfx);
        this.bgm.setVolume(this.audioSettings.music);
        const key = this.state && this.state.is("playing") ? "battle" : "menu";
        this.bgm.play(key);
    }

    bindDomInput() {
        this.listenDom(this.root, "pointerdown", () => this.startAudio(), { passive: true });
        this.listenDom(document, "visibilitychange", () => {
            if (document.hidden) this.bgm.suspend();
            else if (this.musicStarted && !this.muted) this.bgm.resume();
        });
        this.muteBtn.addEventListener("click", () => {
            this.muted = !this.muted;
            this.sfx.setMuted(this.muted);
            this.bgm.setMuted(this.muted);
            setText(this.muteBtn, this.muted ? "🔇" : "🔊");
        });
        this.pauseBtn.addEventListener("click", () => {
            if (!this.state) return;
            if (this.state.is("playing")) this.events.emit("ui:pause");
            else if (this.state.is("paused")) this.events.emit("ui:resume");
        });
        this.heroAvatarBtn.addEventListener("click", () => {
            if (this.events) this.events.emit("ui:toggleHeroMode");
        });
        const camRow = this.root.querySelector(".cg-camrow");
        this.listenDom(camRow, "click", (event) => {
            const button = event.target && event.target.closest ? event.target.closest(".cg-cam-btn") : null;
            if (!button || !this.events) return;
            if (button === this.helpBtn) {
                this.openHelp();
                return;
            }
            const to = button.getAttribute("data-cam");
            if (to) this.events.emit("camera:jump", { to: to });
        });
        this.helpBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            this.openHelp();
        });

        this.listenDom(this.handEl, "pointerdown", (event) => this.onHandPointerDown(event), { passive: false });
        this.listenDom(this.stage, "pointerdown", (event) => this.onStagePointerDown(event), { passive: false });
        this.listenDom(this.stage, "wheel", (event) => {
            if (!this.state || !this.state.is("playing")) return;
            event.preventDefault();
            const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
            this.events.emit("camera:pan", { dxPx: delta * 0.65 });
        }, { passive: false });

        this.windowMoveHandler = (event) => this.onWindowPointerMove(event);
        this.windowUpHandler = (event) => this.onWindowPointerUp(event);
        this.windowCancelHandler = () => this.cancelGestures();
        window.addEventListener("pointermove", this.windowMoveHandler, { passive: false });
        window.addEventListener("pointerup", this.windowUpHandler);
        window.addEventListener("pointercancel", this.windowCancelHandler);
        window.addEventListener("blur", this.windowCancelHandler);
        document.addEventListener("visibilitychange", this.windowCancelHandler);

        this.resizeHandler = () => {
            if (this.resizeTimer) window.clearTimeout(this.resizeTimer);
            this.resizeTimer = window.setTimeout(() => this.syncLayout(), 90);
        };
        window.addEventListener("resize", this.resizeHandler);
        window.addEventListener("orientationchange", this.resizeHandler);
        if (window.visualViewport && window.visualViewport.addEventListener) {
            window.visualViewport.addEventListener("resize", this.resizeHandler);
        }
        this.applyPlatformInset();
    }

    listenDom(target, event, handler, options) {
        if (!target) return;
        target.addEventListener(event, handler, options);
        this.domListeners.push({ target: target, event: event, handler: handler, options: options });
    }

    applyPlatformInset() {
        try {
            const style = getComputedStyle(document.documentElement);
            const header = parseFloat(style.getPropertyValue("--pm-header-top")) || 0;
            const safeTop = parseFloat(style.getPropertyValue("--pm-safe-top")) || 0;
            const envTop = parseFloat(style.getPropertyValue("--cg-env-top")) || 0;
            const existing = parseFloat(this.root.style.getPropertyValue("--cg-inset-top")) || 0;
            const inset = Math.max(0, existing, header + safeTop, envTop, this.iosTopFallback());
            this.root.style.setProperty("--cg-inset-top", inset + "px");
        } catch (error) {
            this.root.style.setProperty("--cg-inset-top", "0px");
        }
    }

    /**
     * 乐园 iOS WebView 未透传 env()/宿主安全区时的兜底。
     * 仅对全面屏 iPhone 竖屏生效，SE/8 等矮屏与 iPad 不强加顶部留白。
     */
    iosTopFallback() {
        const ua = navigator.userAgent || "";
        const platform = navigator.platform || "";
        const isIos = /iPhone|iPad|iPod/.test(ua) || platform === "iPhone" || platform === "iPad";
        if (!isIos) return 0;
        if (window.innerWidth > window.innerHeight) return 0;
        const screenWidth = window.screen ? window.screen.width : 0;
        const screenHeight = window.screen ? window.screen.height : 0;
        const width = Math.min(window.innerWidth || 0, screenWidth || 0);
        const height = Math.max(window.innerHeight || 0, screenHeight || 0);
        if (width <= 0 || width > 500 || height < 800) return 0;
        return 62;
    }

    syncLayout() {
        if (!this.store || !this.events || !this.stage) return;
        this.applyPlatformInset();
        const rect = this.stage.getBoundingClientRect();
        if (rect.width > 1 && rect.height > 1) {
            // 顶栏、手牌区高度变化不会触发 window resize，画布缓冲区需同步，否则画面会被非等比拉伸。
            if (this.app && this.app.renderer && typeof this.app.renderer.resize === "function") {
                this.app.renderer.resize(rect.width, rect.height);
            }
            this.events.emit("view:resize", { width: rect.width, height: rect.height });
        }
        if (this.tutorialActive) window.setTimeout(() => this.positionTutorial(), 30);
    }

    /* ---------------- 拖卡与拖屏 ---------------- */

    onHandPointerDown(event) {
        if (!this.state || !this.state.is("playing")) return;
        if (event.isPrimary === false) return;
        const cardEl = event.target && event.target.closest ? event.target.closest(".cg-card") : null;
        if (!cardEl || !this.handEl.contains(cardEl)) return;
        const index = parseInt(cardEl.getAttribute("data-slot"), 10);
        if (isNaN(index)) return;
        const world = this.store.get();
        const slot = world.hand[index];
        if (!slot || !slot.cardId) return;
        event.preventDefault();
        this.beginCardDrag(index, event);
    }

    beginCardDrag(index, event) {
        const world = this.store.get();
        const slot = world.hand[index];
        const cardEl = this.handSlotEls[index] ? this.handSlotEls[index].root : null;
        if (!slot || !slot.cardId || !cardEl) return;
        const rect = cardEl.getBoundingClientRect();
        const ghost = cardEl.cloneNode(true);
        ghost.removeAttribute("data-ui-id");
        ghost.removeAttribute("data-slot");
        ghost.classList.add("cg-drag-ghost");
        ghost.style.width = rect.width + "px";
        ghost.style.height = rect.height + "px";
        this.root.appendChild(ghost);
        this.ghostEl = ghost;
        this.ghostW = rect.width;
        this.ghostH = rect.height;
        if (this.pointerDot && this.pointerDot.parentNode) {
            this.pointerDot.parentNode.removeChild(this.pointerDot);
        }
        this.pointerDot = createNode("div", "cg-pointer-dot");
        this.root.appendChild(this.pointerDot);
        this.drag = {
            index: index,
            uid: slot.uid,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            moved: false,
            lastKey: "",
        };
        this.positionGhost(event.clientX, event.clientY);
        this.updateDrag(event.clientX, event.clientY);
    }

    dragAnchor(clientX, clientY) {
        return {
            x: clientX + DRAG_POINTER_OFFSET_X,
            y: clientY + DRAG_POINTER_OFFSET_Y,
        };
    }

    positionGhost(x, y) {
        if (!this.ghostEl) return;
        const width = (this.ghostW || 90) * DRAG_GHOST_SCALE;
        const height = (this.ghostH || 108) * DRAG_GHOST_SCALE;
        let left = x + DRAG_GHOST_OFFSET_X;
        let top = y + DRAG_GHOST_OFFSET_Y;
        const maxLeft = Math.max(6, window.innerWidth - width - 6);
        const maxTop = Math.max(6, window.innerHeight - height - 6);
        left = Math.max(6, Math.min(left, maxLeft));
        top = Math.max(6, Math.min(top, maxTop));
        this.ghostEl.style.left = left + "px";
        this.ghostEl.style.top = top + "px";
    }

    positionPointerDot(x, y) {
        if (!this.pointerDot) return;
        this.pointerDot.style.left = x + "px";
        this.pointerDot.style.top = y + "px";
    }

    updateDrag(clientX, clientY) {
        if (!this.drag) return;
        const anchor = this.dragAnchor(clientX, clientY);
        this.positionGhost(clientX, clientY);
        this.positionPointerDot(anchor.x, anchor.y);
        const dx = clientX - this.drag.startX;
        const dy = clientY - this.drag.startY;
        if (!this.drag.moved && Math.sqrt(dx * dx + dy * dy) > 7) this.drag.moved = true;
        const cell = this.pickCellAt(anchor.x, anchor.y);
        const key = cell ? cell.gx + "," + cell.gy : "";
        if (key === this.drag.lastKey) return;
        this.drag.lastKey = key;
        if (cell) {
            this.events.emit("ui:hoverCell", {
                uid: this.drag.uid,
                gx: cell.gx,
                gy: cell.gy,
            });
        } else {
            this.events.emit("ui:clearHover");
        }
    }

    onStagePointerDown(event) {
        if (!this.state || !this.state.is("playing")) return;
        if (event.isPrimary === false) return;
        if (event.pointerType === "mouse" && event.button && event.button !== 0) return;
        if (this.drag) return;
        event.preventDefault();
        const world = this.store.get();
        const heroMode = !!(world && world.heroMode && world.heroState && world.heroState.alive);
        this.pan = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            lastX: event.clientX,
            moved: false,
            mode: heroMode ? "hero" : "camera",
        };
    }

    onWindowPointerMove(event) {
        if (this.drag && event.pointerId === this.drag.pointerId) {
            event.preventDefault();
            this.updateDrag(event.clientX, event.clientY);
            return;
        }
        if (this.pan && event.pointerId === this.pan.pointerId) {
            const total = Math.abs(event.clientX - this.pan.startX) + Math.abs(event.clientY - this.pan.startY);
            if (!this.pan.moved && total > 7) this.pan.moved = true;
            if (!this.pan.moved) return;
            event.preventDefault();
            if (this.pan.mode === "hero") {
                const rect = this.stage.getBoundingClientRect();
                const rangeX = Math.max(48, rect.width * 0.18);
                const rangeY = Math.max(48, rect.height * 0.22);
                let dx = (event.clientX - this.pan.startX) / rangeX;
                let dy = (event.clientY - this.pan.startY) / rangeY;
                const length = Math.sqrt(dx * dx + dy * dy);
                if (length > 1) {
                    dx /= length;
                    dy /= length;
                }
                this.events.emit("hero:input", { x: dx, y: dy });
                return;
            }
            const dx = event.clientX - this.pan.lastX;
            this.pan.lastX = event.clientX;
            if (dx) this.events.emit("camera:pan", { dxPx: dx });
        }
    }

    onWindowPointerUp(event) {
        if (this.drag && event.pointerId === this.drag.pointerId) {
            this.finishDrag(event.clientX, event.clientY, false);
            return;
        }
        if (this.pan && event.pointerId === this.pan.pointerId) {
            if (this.pan.mode === "hero") this.finishHeroPan(event.clientX, event.clientY);
            else this.finishPan(event.clientX, event.clientY);
        }
    }

    finishHeroPan(clientX, clientY) {
        const pan = this.pan;
        this.pan = null;
        if (this.events) this.events.emit("hero:input", { x: 0, y: 0 });
        if (!pan || pan.moved || !this.store) return;
        const world = this.store.get();
        if (!world || !world.selectedUid) return;
        const cell = this.pickCellAt(clientX, clientY);
        const point = this.pickWorldAt(clientX, clientY);
        if (cell || point) {
            this.events.emit("ui:placeCard", {
                uid: world.selectedUid,
                gx: cell ? cell.gx : null,
                gy: cell ? cell.gy : null,
                wx: point ? point.wx : null,
                wy: point ? point.wy : null,
            });
            this.events.emit("ui:clearHover");
        }
    }

    finishDrag(clientX, clientY, cancelled) {
        const drag = this.drag;
        this.drag = null;
        if (this.ghostEl && this.ghostEl.parentNode) this.ghostEl.parentNode.removeChild(this.ghostEl);
        this.ghostEl = null;
        if (this.pointerDot && this.pointerDot.parentNode) {
            this.pointerDot.parentNode.removeChild(this.pointerDot);
        }
        this.pointerDot = null;
        if (!drag) return;
        if (cancelled) {
            this.events.emit("ui:clearHover");
            return;
        }
        const anchor = this.dragAnchor(clientX, clientY);
        const cell = this.pickCellAt(anchor.x, anchor.y);
        const point = this.pickWorldAt(anchor.x, anchor.y);
        if ((cell || point) && drag.moved) {
            this.events.emit("ui:placeCard", {
                uid: drag.uid,
                gx: cell ? cell.gx : null,
                gy: cell ? cell.gy : null,
                wx: point ? point.wx : null,
                wy: point ? point.wy : null,
            });
            this.events.emit("ui:clearHover");
        } else if (!drag.moved) {
            this.events.emit("ui:selectCard", { uid: drag.uid });
        } else {
            this.events.emit("ui:clearHover");
        }
    }

    finishPan(clientX, clientY) {
        const pan = this.pan;
        this.pan = null;
        if (!pan || pan.moved) return;
        const world = this.store.get();
        if (!world) return;
        if (world.selectedUid) {
            const cell = this.pickCellAt(clientX, clientY);
            const point = this.pickWorldAt(clientX, clientY);
            if (cell || point) {
                this.events.emit("ui:placeCard", {
                    uid: world.selectedUid,
                    gx: cell ? cell.gx : null,
                    gy: cell ? cell.gy : null,
                    wx: point ? point.wx : null,
                    wy: point ? point.wy : null,
                });
                this.events.emit("ui:clearHover");
            } else {
                this.showToast("只能建造在左侧己方棋盘内", "warn");
            }
        } else {
            const now = Date.now();
            if (now - this.lastHintAt > 4200) {
                this.lastHintAt = now;
                this.showToast("从下方拖一张卡牌到左侧棋盘建造", "info");
            }
        }
    }

    cancelGestures() {
        if (this.drag) this.finishDrag(0, 0, true);
        if (this.pan) {
            const wasHero = this.pan.mode === "hero";
            this.pan = null;
            if (wasHero && this.events) this.events.emit("hero:input", { x: 0, y: 0 });
        }
    }

    /** 屏幕坐标转世界坐标：法术可以落在战场任意位置，不要求落到格子上。 */
    pickWorldAt(clientX, clientY) {
        if (!this.store) return null;
        const world = this.store.get();
        if (!world || !world.map || !world.view) return null;
        const rect = this.stage.getBoundingClientRect();
        if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
            return null;
        }
        const scale = world.view.scale || 1;
        const originY = (rect.height - world.map.world.height * scale) / 2;
        return {
            wx: world.view.cameraX + (clientX - rect.left) / scale,
            wy: (clientY - rect.top - originY) / scale,
        };
    }

    pickCellAt(clientX, clientY) {
        if (!this.store) return null;
        const world = this.store.get();
        if (!world || !world.map || !world.view) return null;
        const rect = this.stage.getBoundingClientRect();
        if (
            clientX < rect.left ||
            clientX > rect.right ||
            clientY < rect.top ||
            clientY > rect.bottom
        ) {
            return null;
        }
        const scale = world.view.scale || 1;
        const originY = (rect.height - world.map.world.height * scale) / 2;
        const worldX = world.view.cameraX + (clientX - rect.left) / scale;
        const worldY = (clientY - rect.top - originY) / scale;
        return pickGridCell(world.map, "player", worldX, worldY);
    }

    /* ---------------- HUD ---------------- */

    showHint(text, milliseconds) {
        if (!this.hintEl) return;
        if (this.hintTimer) window.clearTimeout(this.hintTimer);
        this.hintEl.textContent = text;
        this.hintEl.classList.add("is-visible");
        this.hintTimer = window.setTimeout(() => {
            this.hintEl.classList.remove("is-visible");
            this.hintTimer = 0;
        }, milliseconds || 7000);
    }

    hideHint() {
        if (!this.hintEl) return;
        if (this.hintTimer) window.clearTimeout(this.hintTimer);
        this.hintTimer = 0;
        this.hintEl.classList.remove("is-visible");
    }

    showToast(text, tone) {
        if (!text) return;
        let target = this.toastEl;
        let className = "cg-toast";
        if (this.state && this.state.is("menu") && this.menuToastEl) {
            target = this.menuToastEl;
            className += " cg-menu-toast";
        } else if (this.state && this.state.is("result") && this.resultToastEl) {
            target = this.resultToastEl;
            className += " cg-result-toast";
        }
        if (!target) return;
        if (this.toastTimer) window.clearTimeout(this.toastTimer);
        if (this.toastEl) this.toastEl.classList.remove("is-visible");
        if (this.menuToastEl) this.menuToastEl.classList.remove("is-visible");
        if (this.resultToastEl) this.resultToastEl.classList.remove("is-visible");
        target.textContent = text;
        target.className = className + " is-visible" + (tone === "warn" ? " is-warn" : "");
        this.toastTimer = window.setTimeout(() => {
            target.classList.remove("is-visible");
            this.toastTimer = 0;
        }, 2400);
    }

    updateHud() {
        if (!this.store) return;
        const world = this.store.get();
        if (!world || !world.race) return;
        const palette = world.race.palette;
        this.root.style.setProperty("--cg-race", palette.primary);
        this.root.style.setProperty("--cg-race-soft", hexToRgba(palette.primary, 0.22));
        this.elEmblem.style.borderColor = palette.primary;
        this.elEmblem.style.boxShadow = "0 0 10px " + hexToRgba(palette.primary, 0.36);
        setText(this.elEmblem, world.race.emblem || "🛡");
        setText(this.elRaceName, world.race.name + " · " + world.race.faction);
        setText(this.elRaceSub, this.describeMode(world));
        setText(this.elGoldValue, String(Math.floor(world.gold || 0)));
        const income = this.computePlayerIncome(world);
        setText(this.elIncome, "+" + (Math.round(income * 10) / 10) + "/秒");
        const population = getPopulation(world, "player");
        if (this.elPopValue) setText(this.elPopValue, population.used + "/" + population.cap);
        if (this.popChip) this.popChip.classList.toggle("is-full", population.used >= population.cap);
        setText(this.elTimer, formatTime(world.stats ? world.stats.elapsed : 0));
        if (world.playerBase) {
            const ratio = Math.max(0, Math.min(1, world.playerBase.hp / world.playerBase.maxHp));
            this.elPlayerHpFill.style.width = (ratio * 100).toFixed(1) + "%";
            setText(this.elPlayerHpText, Math.ceil(world.playerBase.hp) + " / " + Math.ceil(world.playerBase.maxHp));
            setText(this.elPlayerCastleName, "我方城堡");
        }
        if (world.enemyBase) {
            const ratio = Math.max(0, Math.min(1, world.enemyBase.hp / world.enemyBase.maxHp));
            this.elEnemyHpFill.style.width = (ratio * 100).toFixed(1) + "%";
            setText(this.elEnemyHpText, Math.ceil(world.enemyBase.hp) + " / " + Math.ceil(world.enemyBase.maxHp));
            setText(
                this.elEnemyCastleName,
                (world.enemyRace ? world.enemyRace.name + " · " : "") + "敌方城堡"
            );
        }
        this.updateHeroDock(world);
        this.updateMechBar(world);
        this.renderHand(world);
    }

    updateMechBar(world) {
        if (!this.mechBar) return;
        const defs = (world && world.campaign && world.campaign.mechanicDefs) || [];
        const objective = world && world.campaign ? world.campaign.objective : null;
        if (!world.active || (!defs.length && !objective)) {
            if (this.mechKey !== "") {
                this.mechBar.innerHTML = "";
                this.mechKey = "";
                this.objectiveChip = null;
            }
            this.mechBar.classList.add("is-hidden");
            return;
        }
        this.mechBar.classList.remove("is-hidden");
        const key = defs.map(function (item) { return item.id; }).join("|") + (objective ? "#" + objective.type : "");
        if (this.mechKey !== key) {
            this.mechKey = key;
            this.mechBar.innerHTML = "";
            this.objectiveChip = null;
            if (objective) {
                this.objectiveChip = createNode("span", "cg-mechbar-chip is-objective", "");
                this.mechBar.appendChild(this.objectiveChip);
            }
            if (defs.length) this.mechBar.appendChild(createNode("span", "cg-mechbar-label", "敌方机制"));
            for (let i = 0; i < defs.length; i += 1) {
                const chip = createNode("span", "cg-mechbar-chip", (defs[i].icon || "") + " " + defs[i].name);
                chip.title = defs[i].desc || "";
                this.mechBar.appendChild(chip);
            }
        }
        if (this.objectiveChip) setText(this.objectiveChip, this.describeObjective(world));
    }

    /** 成长快照：供自测观察使用，避免测试契约直接依赖存档模块。 */
    getProgressSnapshot() {
        const profile = this.profile;
        const meta = this.data.meta;
        const tasks = dailyTaskState(profile, meta);
        const achievements = achievementState(profile, meta);
        let stars = 0;
        const map = profile.campaign && profile.campaign.stars ? profile.campaign.stars : {};
        for (const key in map) {
            if (Object.prototype.hasOwnProperty.call(map, key)) stars += map[key] || 0;
        }
        return {
            ready: true,
            stars: stars,
            campaignBest: (profile.campaign && profile.campaign.best) || 0,
            dailyDone: tasks.filter(function (item) { return item.done; }).length,
            dailyTotal: tasks.length,
            achievements: achievements.filter(function (item) { return item.done; }).length,
            achievementTotal: achievements.length,
            battles: (profile.stats && profile.stats.battles) || 0,
            wins: (profile.stats && profile.stats.wins) || 0,
        };
    }

    describeObjective(world) {
        const objective = world && world.campaign ? world.campaign.objective : null;
        if (!objective) return "";
        const elapsed = world.stats ? world.stats.elapsed || 0 : 0;
        if (objective.type === "survive") {
            const left = Math.max(0, objective.durationSec - elapsed);
            return "🎯 坚守 " + formatTime(Math.ceil(left)) + " / " + formatTime(objective.durationSec);
        }
        if (objective.type === "raze") {
            const razed = Math.min(world.stats ? world.stats.razed || 0 : 0, objective.count);
            const left = objective.timeLimitSec ? Math.max(0, objective.timeLimitSec - elapsed) : 0;
            return "🎯 拆建筑 " + razed + "/" + objective.count + " · 剩 " + formatTime(Math.ceil(left));
        }
        if (objective.type === "escort") {
            const left = objective.timeLimitSec ? Math.max(0, objective.timeLimitSec - elapsed) : 0;
            return "🎯 护送英雄到敌营 · 剩 " + formatTime(Math.ceil(left));
        }
        return "";
    }

    showBattleAlert(alert) {
        if (!alert || !this.alertEl) return;
        if (!this.state || !this.state.is("playing")) return;
        const now = Date.now();
        const key = (alert.kind || "") + "|" + (alert.title || "");
        if (now - (this.alertCooldown[key] || 0) < 1800) return;
        this.alertCooldown[key] = now;
        setText(this.alertEl, (alert.title ? alert.title + " · " : "") + (alert.text || ""));
        this.alertEl.classList.add("is-visible");
        if (this.alertTimer) window.clearTimeout(this.alertTimer);
        this.alertTimer = window.setTimeout(() => {
            this.alertEl.classList.remove("is-visible");
        }, 2600);
        if (this.reducedEffects) return;
        try {
            if (navigator.vibrate) navigator.vibrate(alert.kind === "castle" ? 18 : 12);
        } catch (error) {
            // 不支持震动的设备直接跳过
        }
        if (alert.kind === "castle" && this.stage) {
            this.stage.classList.remove("is-shake");
            void this.stage.offsetWidth;
            this.stage.classList.add("is-shake");
            window.setTimeout(() => this.stage.classList.remove("is-shake"), 280);
        }
    }

    describeMode(world) {
        if (world.mode === "campaign" && world.campaign) {
            return (
                "推进 · " +
                (world.campaign.endless ? "无尽第 " + world.campaign.level + " 关" : "第 " + world.campaign.level + " 关") +
                " · " +
                (world.map ? world.map.name : "") +
                " · 增益 " +
                (world.campaign.buffs ? world.campaign.buffs.length : 0)
            );
        }
        if (world.mode === "battle") {
            return "一般对战 · " + (world.map ? world.map.name : "");
        }
        return "单机 PvE · " + (world.map ? world.map.name : "");
    }

    updatePauseInfo() {
        if (!this.pauseInfo || !this.store) return;
        const world = this.store.get();
        if (!world) return;
        const lines = [];
        if (world.campaign) {
            const buffs = world.campaign.buffDefs || [];
            const names = [];
            for (let i = 0; i < buffs.length; i += 1) names.push(buffs[i].name);
            lines.push(
                (world.campaign.endless ? "无尽" : "推进") +
                    " 第 " + world.campaign.level + " 关 · 增益 " + names.length + " 张" +
                    (names.length ? "：" + names.join("、") : "")
            );
            const mechs = world.campaign.mechanicDefs || [];
            if (mechs.length) {
                const mechNames = [];
                for (let i = 0; i < mechs.length; i += 1) mechNames.push(mechs[i].icon + " " + mechs[i].name);
                lines.push("敌方机制：" + mechNames.join(" · "));
            }
        } else {
            lines.push("一般对战 · 对手 " + (world.enemyRace ? world.enemyRace.name : ""));
        }
        if (world.heroState) {
            lines.push(
                "英雄 " + world.heroState.name + " Lv." + world.heroState.level +
                    (world.heroState.alive ? " · 在场" : " · 复活中")
            );
        }
        setText(this.pauseInfo, lines.join("\n"));
    }

    updateHeroDock(world) {
        if (!this.heroDock) return;
        const status = world.heroState;
        if (!status || !world.active) {
            this.heroDock.classList.add("is-hidden");
            return;
        }
        this.heroDock.classList.remove("is-hidden");
        const avatarUrl = getUnitArtUrl(status.art);
        if (avatarUrl) {
            if (this.heroAvatarIcon.dataset.art !== status.art) {
                this.heroAvatarIcon.textContent = "";
                this.heroAvatarIcon.appendChild(artImage("cg-hero-avatar-img", avatarUrl, status.name || ""));
                this.heroAvatarIcon.dataset.art = status.art;
            }
        } else {
            delete this.heroAvatarIcon.dataset.art;
            setText(this.heroAvatarIcon, status.emblem || "🦸");
        }
        setText(this.heroAvatarLv, "Lv." + status.level);
        setText(this.elHeroName, status.name || "英雄");
        if (world.heroMode) this.heroDock.classList.add("is-active");
        else this.heroDock.classList.remove("is-active");
        const cooldown = this.heroSkillEls || [];
        let stateText = "点击头像接管英雄";
        let respawnRatio = 0;
        if (!status.alive) {
            if (status.spawnTimer > 0) {
                stateText = "城堡召唤中 " + Math.max(0, status.spawnTimer).toFixed(1) + "s";
                respawnRatio = 1 - Math.min(1, status.spawnTimer / HERO_SPAWN_DELAY);
            } else {
                stateText = "复活中 " + Math.ceil(Math.max(0, status.respawnTimer)) + "s";
                respawnRatio = 1 - Math.max(0, Math.min(1, status.respawnTimer / status.respawnTotal));
            }
        } else if (world.heroMode) {
            stateText = "操控中 · 拖动屏幕移动";
        } else {
            stateText = "点击头像接管英雄";
        }
        if (status.skills && status.skills.length) {
            stateText += " · 技能 " + status.skills.length + "/3";
        }
        setText(this.elHeroState, stateText);
        this.heroRespawnFill.style.width = Math.max(0, Math.min(1, respawnRatio)) * 100 + "%";
        let signature = status.heroId;
        for (let i = 0; i < status.skills.length; i += 1) signature += "|" + status.skills[i].id;
        if (signature !== this.skillSignature) {
            this.skillSignature = signature;
            this.heroSkillsEl.innerHTML = "";
            this.heroSkillEls = [];
            for (let i = 0; i < status.skills.length; i += 1) {
                const skill = status.skills[i];
                const btn = createNode("button", "cg-skill");
                btn.type = "button";
                btn.setAttribute("data-ui-id", "cg.hero.skill" + i);
                const icon = skillIconNode(skill, "cg-skill-icon");
                const name = createNode("span", "cg-skill-name", skill.name);
                const cd = createNode("span", "cg-skill-cd", "");
                btn.appendChild(icon);
                btn.appendChild(name);
                btn.appendChild(cd);
                btn.title = skill.name + "：" + (skill.desc || "");
                btn.addEventListener("click", () => {
                    if (this.events) this.events.emit("ui:useSkill", { index: i, id: skill.id });
                });
                this.heroSkillsEl.appendChild(btn);
                this.heroSkillEls.push({ root: btn, cd: cd, skill: skill });
            }
        }
        if (world.heroMode && status.alive) this.heroSkillsEl.classList.remove("is-hidden");
        else this.heroSkillsEl.classList.add("is-hidden");
        const els = this.heroSkillEls || [];
        for (let i = 0; i < els.length; i += 1) {
            const ref = els[i];
            const current = status.skills[i];
            if (!current) continue;
            ref.skill = current;
            if (current.remaining > 0.05) {
                ref.root.classList.add("is-cooling");
                setText(ref.cd, Math.ceil(current.remaining) + "s");
            } else {
                ref.root.classList.remove("is-cooling");
                setText(ref.cd, "就绪");
            }
            if (!status.alive) ref.root.classList.add("is-disabled");
            else ref.root.classList.remove("is-disabled");
        }
    }

    computePlayerIncome(world) {
        const mods = world.playerMods || { incomeMul: 1 };
        const incomeMul = mods.incomeMul || 1;
        let income = (world.baseIncomePerSec || ECONOMY.baseIncomePerSec) * incomeMul;
        const buildings = world.buildings || [];
        for (let i = 0; i < buildings.length; i += 1) {
            const building = buildings[i];
            if (building.team !== "player" || !building.complete || building.dead) continue;
            if (building.card && building.card.kind === "income") {
                income += (building.card.incomePerSec || 0) * (building.pow || 1) * incomeMul;
            }
        }
        return income;
    }

    renderHand(world) {
        if (!this.handEl || !world.hand) return;
        const hand = world.hand;
        let signature = "";
        for (let i = 0; i < hand.length; i += 1) signature += (hand[i].uid || "empty") + "|";
        if (signature !== this.handSignature) {
            this.handSignature = signature;
            this.handEl.innerHTML = "";
            this.handSlotEls = [];
            for (let i = 0; i < hand.length; i += 1) {
                const root = createNode("div", "cg-card");
                root.setAttribute("data-slot", String(i));
                root.setAttribute("data-ui-id", "cg.hand.slot" + i);
                const cost = createNode("span", "cg-card-cost", "0");
                const kind = createNode("span", "cg-card-kind", "");
                const icon = createNode("div", "cg-card-icon", "");
                const name = createNode("div", "cg-card-name", "");
                const desc = createNode("div", "cg-card-desc", "");
                root.appendChild(cost);
                root.appendChild(kind);
                root.appendChild(icon);
                root.appendChild(name);
                root.appendChild(desc);
                this.handEl.appendChild(root);
                this.handSlotEls.push({ root: root, cost: cost, kind: kind, icon: icon, name: name, desc: desc });
            }
        }
        const playing = this.state && this.state.is("playing");
        const gold = Math.floor(world.gold || 0);
        const population = getPopulation(world, "player");
        for (let i = 0; i < hand.length; i += 1) {
            const slot = hand[i];
            const refs = this.handSlotEls[i];
            if (!refs) continue;
            const card = slot.cardId && world.race ? findCard(world.race, slot.cardId) : null;
            if (!card) {
                refs.root.classList.add("is-empty");
                refs.root.classList.remove("is-selected");
                refs.root.classList.remove("is-disabled");
                refs.cost.style.display = "none";
                refs.kind.style.display = "none";
                clearCardIcon(refs.icon);
                setText(refs.name, "补充中");
                const left = Math.max(0, slot.refill || 0);
                setText(refs.desc, left > 0.05 ? left.toFixed(1) + " 秒" : "即将补充");
                continue;
            }
            refs.root.classList.remove("is-empty");
            refs.cost.style.display = "";
            refs.kind.style.display = "";
            setText(refs.cost, card.cost);
            const popCost = cardPopCost(card);
            let kindLabel = KIND_LABEL[card.kind] || "建筑";
            if (card.kind === "producer") kindLabel += " " + popCost + "人";
            else if (card.kind === "income") kindLabel += " +" + Math.max(0, card.popPerLevel || 0);
            setText(refs.kind, kindLabel);
            setCardIcon(refs.icon, card);
            setText(refs.name, card.name);
            setText(refs.desc, card.desc || "");
            const popNote =
                popCost > 0
                    ? " · 占用人口 " + popCost
                    : card.kind === "income"
                        ? " · 每级提供人口 " + Math.max(0, card.popPerLevel || 0)
                        : "";
            refs.root.title = card.name + "：" + (card.desc || "") + popNote;
            if (slot.uid && world.selectedUid === slot.uid) refs.root.classList.add("is-selected");
            else refs.root.classList.remove("is-selected");
            const popBlocked = popCost > 0 && population.used + popCost > population.cap;
            if (!playing || gold < card.cost || popBlocked) refs.root.classList.add("is-disabled");
            else refs.root.classList.remove("is-disabled");
        }
    }

    /* ---------------- 自测辅助 ---------------- */

    getSnapshot() {
        const world = this.store ? this.store.get() : null;
        if (!world) {
            return { ready: false, screen: this.state ? this.state.state : "loading" };
        }
        const buildings = [];
        for (let i = 0; i < world.buildings.length && i < 30; i += 1) {
            const b = world.buildings[i];
            buildings.push({
                id: b.id,
                team: b.team,
                cardId: b.cardId,
                gx: b.gx,
                gy: b.gy,
                complete: b.complete,
                hp: Math.round(b.hp),
                progress: b.complete ? 1 : Math.round((b.buildElapsed / b.buildTime) * 100) / 100,
            });
        }
        const units = [];
        for (let i = 0; i < world.units.length && i < 24; i += 1) {
            const u = world.units[i];
            units.push({
                team: u.team,
                typeId: u.typeId,
                x: Math.round(u.x),
                y: Math.round(u.y),
                hp: Math.round(u.hp),
            });
        }
        return {
            ready: !!window.__cgReady,
            screen: this.state ? this.state.state : "loading",
            mode: world.mode,
            race: world.race ? world.race.id : null,
            enemyRace: world.enemyRace ? world.enemyRace.id : null,
            map: world.map ? world.map.id : null,
            difficulty: world.diff ? world.diff.id : null,
            campaign: world.campaign
                ? {
                      level: world.campaign.level,
                      title: world.campaign.title,
                      endless: !!world.campaign.endless,
                      mechanics: (world.campaign.mechanics || []).slice(),
                      buffs: (world.campaign.buffs || []).slice(),
                  }
                : null,
            hero: world.heroState
                ? {
                      id: world.heroState.heroId,
                      name: world.heroState.name,
                      alive: world.heroState.alive,
                      level: world.heroState.level,
                      respawn: world.heroState.alive ? 0 : Math.round(world.heroState.respawnTimer * 10) / 10,
                      mode: !!world.heroMode,
                      skills: world.heroState.skills.map(function (skill) {
                          return {
                              id: skill.id,
                              level: skill.level,
                              remaining: Math.round(skill.remaining * 10) / 10,
                          };
                      }),
                  }
                : null,
            profile: {
                currency: this.profile.currency,
                tutorialDone: this.profile.tutorialDone,
                campaignUnlocked: this.profile.campaign.unlocked,
                campaignBest: this.profile.campaign.best,
            },
            gold: Math.floor(world.gold || 0),
            incomePerSec: Math.round(this.computePlayerIncome(world) * 10) / 10,
            time: Math.round((world.stats ? world.stats.elapsed : 0) * 10) / 10,
            hand: (world.hand || []).map(function (slot) {
                return { uid: slot.uid, cardId: slot.cardId, refill: Math.round((slot.refill || 0) * 10) / 10 };
            }),
            buildings: buildings,
            units: units,
            unitsAlive: world.units.length,
            playerBaseHp: world.playerBase ? Math.round(world.playerBase.hp) : 0,
            playerBaseMaxHp: world.playerBase ? Math.round(world.playerBase.maxHp) : 0,
            enemyBaseHp: world.enemyBase ? Math.round(world.enemyBase.hp) : 0,
            enemyBaseMaxHp: world.enemyBase ? Math.round(world.enemyBase.maxHp) : 0,
            result: world.result || null,
            cameraX: Math.round((world.view ? world.view.cameraX : 0) * 10) / 10,
            viewW: Math.round((world.view ? world.view.viewW : 0) * 10) / 10,
            selectedUid: world.selectedUid || null,
            placing: world.placing
                ? { gx: world.placing.gx, gy: world.placing.gy, valid: world.placing.valid, cardId: world.placing.cardId }
                : null,
        };
    }

    /** 预览 Adapter 只接收浅层标量，避免把实体树塞进观察结果。 */
    getFlatSnapshot() {
        const world = this.store ? this.store.get() : null;
        if (!world) {
            return { ready: false, screen: this.state ? this.state.state : "loading" };
        }
        const hand = world.hand || [];
        const buildings = world.buildings || [];
        const units = world.units || [];
        let completeCount = 0;
        let playerBuildings = 0;
        let enemyBuildings = 0;
        let playerUnits = 0;
        let enemyUnits = 0;
        let producerPlayer = 0;
        let producerEnemy = 0;
        let incomePlayer = 0;
        let incomeEnemy = 0;
        for (let i = 0; i < buildings.length; i += 1) {
            if (buildings[i].complete) completeCount += 1;
            const card = buildings[i].card;
            if (buildings[i].team === "player") {
                playerBuildings += 1;
                if (card && card.kind === "producer") producerPlayer += 1;
                if (card && card.kind === "income") incomePlayer += 1;
            } else {
                enemyBuildings += 1;
                if (card && card.kind === "producer") producerEnemy += 1;
                if (card && card.kind === "income") incomeEnemy += 1;
            }
        }
        const playerPop = getPopulation(world, "player");
        const enemyPop = getPopulation(world, "enemy");
        for (let i = 0; i < units.length; i += 1) {
            if (units[i].team === "player") playerUnits += 1;
            else enemyUnits += 1;
        }
        const result = world.result;
        const view = world.view || {};
        const placing = world.placing;
        let handReady = 0;
        for (let i = 0; i < hand.length; i += 1) {
            if (hand[i].cardId) handReady += 1;
        }
        return {
            ready: !!window.__cgReady,
            screen: this.state ? this.state.state : "loading",
            mode: world.mode || "",
            race: world.race ? world.race.id : "",
            enemyRace: world.enemyRace ? world.enemyRace.id : "",
            map: world.map ? world.map.id : "",
            difficulty: world.diff ? world.diff.id : "",
            gold: Math.floor(world.gold || 0),
            incomePerSec: Math.round(this.computePlayerIncome(world) * 10) / 10,
            time: Math.round((world.stats ? world.stats.elapsed : 0) * 10) / 10,
            handCount: hand.length,
            handReady: handReady,
            hand0: hand[0] && hand[0].cardId ? hand[0].cardId : "",
            hand1: hand[1] && hand[1].cardId ? hand[1].cardId : "",
            hand2: hand[2] && hand[2].cardId ? hand[2].cardId : "",
            hand3: hand[3] && hand[3].cardId ? hand[3].cardId : "",
            buildingsCount: buildings.length,
            buildingsComplete: completeCount,
            buildingsPlayer: playerBuildings,
            buildingsEnemy: enemyBuildings,
            unitsCount: units.length,
            unitsPlayer: playerUnits,
            unitsEnemy: enemyUnits,
            playerPopUsed: playerPop.used,
            playerPopCap: playerPop.cap,
            enemyPopUsed: enemyPop.used,
            enemyPopCap: enemyPop.cap,
            producerBuildingsPlayer: producerPlayer,
            producerBuildingsEnemy: producerEnemy,
            incomeBuildingsPlayer: incomePlayer,
            incomeBuildingsEnemy: incomeEnemy,
            playerBaseHp: world.playerBase ? Math.round(world.playerBase.hp) : 0,
            playerBaseMaxHp: world.playerBase ? Math.round(world.playerBase.maxHp) : 0,
            enemyBaseHp: world.enemyBase ? Math.round(world.enemyBase.hp) : 0,
            enemyBaseMaxHp: world.enemyBase ? Math.round(world.enemyBase.maxHp) : 0,
            resultVictory: result ? (result.victory ? 1 : 0) : -1,
            resultKills: result ? result.kills : 0,
            resultElapsed: result ? Math.round(result.elapsed * 10) / 10 : 0,
            cameraX: Math.round((view.cameraX || 0) * 10) / 10,
            viewW: Math.round((view.viewW || 0) * 10) / 10,
            stageW: Math.round(view.stageW || 0),
            stageH: Math.round(view.stageH || 0),
            selectedUid: world.selectedUid || "",
            placingGx: placing ? placing.gx : -1,
            placingGy: placing ? placing.gy : -1,
            placingValid: placing ? (placing.valid ? 1 : 0) : -1,
            placingCard: placing && placing.cardId ? placing.cardId : "",
        };
    }

    startBattle(selection) {
        if (!this.state || !this.state.is("menu")) return false;
        if (selection) {
            if (selection.raceId && this.data.racesById[selection.raceId]) this.selection.raceId = selection.raceId;
            if (selection.mapId && this.data.mapsById[selection.mapId]) this.selection.mapId = selection.mapId;
            if (selection.difficultyId) this.selection.difficultyId = selection.difficultyId;
            if (selection.enemyRaceId && this.data.racesById[selection.enemyRaceId]) {
                this.selection.enemyRaceId = selection.enemyRaceId;
            }
            if (selection.heroId && this.data.heroesById[selection.heroId]) {
                this.selection.heroId = selection.heroId;
            }
        }
        this.syncMenuSelection();
        this.sfx.unlock();
        if (selection && selection.mode === "campaign") {
            const level = Math.max(1, Math.floor(selection.level || 1));
            this.selection.mode = "campaign";
            this.campaignRun = {
                level: level,
                startLevel: level,
                buffs: (selection.buffs || []).slice(),
                raceId: this.selection.raceId,
                heroId: this.selection.heroId,
            };
            this.events.emit("ui:startMatch", {
                mode: "campaign",
                level: level,
                raceId: this.selection.raceId,
                heroId: this.selection.heroId,
                buffs: this.campaignRun.buffs.slice(),
            });
            return true;
        }
        this.selection.mode = "normal";
        this.campaignRun = null;
        this.events.emit("ui:startMatch", {
            mode: "normal",
            raceId: this.selection.raceId,
            mapId: this.selection.mapId,
            difficultyId: this.selection.difficultyId,
            enemyRaceId: this.selection.enemyRaceId,
            heroId: this.selection.heroId,
        });
        return true;
    }

    placeFirstCard(gx, gy) {
        if (!this.state || !this.state.is("playing")) return null;
        const world = this.store.get();
        for (let i = 0; i < world.hand.length; i += 1) {
            if (world.hand[i].cardId) {
                const cardId = world.hand[i].cardId;
                const uid = world.hand[i].uid;
                this.events.emit("ui:placeCard", { uid: uid, gx: gx, gy: gy });
                return cardId;
            }
        }
        return null;
    }

    /** 供自测：从当前手牌中找指定类型，走真实放置入口。 */
    placeFirstKind(kind, gx, gy) {
        if (!this.state || !this.state.is("playing")) return null;
        if (typeof kind !== "string" || typeof gx !== "number" || typeof gy !== "number") return null;
        const world = this.store.get();
        for (let i = 0; i < world.hand.length; i += 1) {
            const slot = world.hand[i];
            if (!slot.cardId) continue;
            const card = findCard(world.race, slot.cardId);
            if (!card || card.kind !== kind) continue;
            const cardId = card.id;
            this.events.emit("ui:placeCard", { uid: slot.uid, gx: gx, gy: gy });
            return cardId;
        }
        return null;
    }

    selectFirstCard() {
        if (!this.state || !this.state.is("playing")) return null;
        const world = this.store.get();
        for (let i = 0; i < world.hand.length; i += 1) {
            if (world.hand[i].cardId) {
                this.events.emit("ui:selectCard", { uid: world.hand[i].uid });
                return world.hand[i].uid;
            }
        }
        return null;
    }

    /** 供自测/调试：寻找可升级建筑与同名手牌，走真实放置入口。 */
    upgradeFirstBuilding() {
        if (!this.state || !this.state.is("playing")) return null;
        const world = this.store.get();
        for (let b = 0; b < world.buildings.length; b += 1) {
            const building = world.buildings[b];
            if (building.team !== "player" || building.dead || (building.level || 1) >= 3) continue;
            const card = findCard(world.race, building.cardId);
            if (!card) continue;
            const cost = Math.max(1, Math.round(card.cost * (0.8 + 0.5 * (building.level || 1))));
            if (world.gold + 1e-6 < cost) continue;
            for (let i = 0; i < world.hand.length; i += 1) {
                const slot = world.hand[i];
                if (slot.cardId !== building.cardId) continue;
                this.events.emit("ui:placeCard", {
                    uid: slot.uid,
                    gx: building.gx,
                    gy: building.gy,
                });
                return { cardId: card.id, gx: building.gx, gy: building.gy, level: building.level || 1, cost: cost };
            }
        }
        return null;
    }

    panCamera(dxPx) {
        if (this.events) this.events.emit("camera:pan", { dxPx: dxPx });
    }

    jumpCamera(to) {
        if (this.events) this.events.emit("camera:jump", { to: to });
    }

    restartBattle() {
        if (this.events) this.events.emit("ui:restart");
    }

    quitBattle() {
        if (this.events) this.events.emit("ui:quit");
    }

    pauseBattle() {
        if (this.events) this.events.emit("ui:pause");
    }

    surrenderBattle() {
        if (this.events) this.events.emit("ui:surrender");
    }

    /* ---------------- 新版菜单：一般 / 主线 / 成长 ---------------- */

    buildMenu() {
        const overlay = createNode("div", "cg-overlay cg-menu-overlay");
        overlay.setAttribute("data-ui-id", "cg.menu");

        const screen = createNode("div", "cg-menu-screen");
        this.menuScreenEl = screen;
        const art = createNode("div", "cg-menu-art");
        art.style.backgroundImage = 'url("' + publicAsset(ASSET_KEY_ART) + '")';
        screen.appendChild(art);
        screen.appendChild(createNode("div", "cg-menu-shade"));

        const top = createNode("div", "cg-menu-top");
        const brand = createNode("div", "cg-menu-brand");
        brand.appendChild(createNode("div", "cg-menu-kicker", "竖屏单路 · 城堡战争"));
        brand.appendChild(createNode("h1", "cg-menu-title", "城堡争锋"));
        brand.appendChild(createNode("p", "cg-menu-sub", "拖卡建城 · 英雄出征 · 推进无尽"));
        top.appendChild(brand);

        const wallet = createNode("button", "cg-menu-wallet");
        wallet.type = "button";
        wallet.setAttribute("data-ui-id", "cg.menu.wallet");
        wallet.setAttribute("aria-label", "打开补给商店");
        wallet.appendChild(assetIcon("cg-wallet-icon", ASSET_COIN, "战功"));
        const walletText = createNode("div", "cg-wallet-text");
        this.walletValueEl = createNode("div", "cg-wallet-value", String(this.profile.currency));
        this.walletHintEl = createNode("div", "cg-wallet-hint", "战功");
        walletText.appendChild(this.walletValueEl);
        walletText.appendChild(this.walletHintEl);
        wallet.appendChild(walletText);
        wallet.addEventListener("click", () => {
            this.sfx.unlock();
            this.sfx.play("build");
            this.setMenuTab("shop");
        });
        top.appendChild(wallet);
        screen.appendChild(top);

        const tabs = createNode("div", "cg-menu-tabs");
        this.tabEls = {};
        this.tabPanels = {};
        const tabDefs = [
            { id: "normal", label: "对战" },
            { id: "campaign", label: "主线" },
            { id: "growth", label: "成长" },
            { id: "shop", label: "补给" },
        ];
        for (let i = 0; i < tabDefs.length; i += 1) {
            const def = tabDefs[i];
            const btn = createNode("button", "cg-menu-tab", def.label);
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.tab." + def.id);
            btn.addEventListener("click", () => this.setMenuTab(def.id));
            tabs.appendChild(btn);
            this.tabEls[def.id] = btn;
        }
        screen.appendChild(tabs);

        this.menuBody = createNode("div", "cg-menu-body");
        this.normalPanel = this.buildNormalPanel();
        this.campaignPanel = this.buildCampaignPanel();
        this.growthPanel = this.buildGrowthPanel();
        this.shopPanel = this.buildShopPanel();
        this.menuBody.appendChild(this.normalPanel);
        this.menuBody.appendChild(this.campaignPanel);
        this.menuBody.appendChild(this.growthPanel);
        this.menuBody.appendChild(this.shopPanel);
        screen.appendChild(this.menuBody);
        this.menuToastEl = createNode("div", "cg-toast cg-menu-toast", "");
        screen.appendChild(this.menuToastEl);

        overlay.appendChild(screen);
        this.root.appendChild(overlay);
        this.menuOverlay = overlay;

        this.setMenuTab("normal");
        this.rebuildHeroRows();
        this.syncMenuSelection();
        this.renderCampaignPanel();
        this.renderGrowthPanel();
        this.renderShopPanel();
        this.updateMenuWallet();
    }

    buildNormalPanel() {
        const panel = createNode("div", "cg-tabpanel");
        this.tabPanels.normal = panel;

        this.raceShowcaseEl = createNode("div", "cg-race-showcase");
        panel.appendChild(this.raceShowcaseEl);
        panel.appendChild(this.createRaceRow("normal"));
        panel.appendChild(this.createHeroRow("normal"));

        const deckSection = createNode("div", "cg-section");
        deckSection.appendChild(createNode("div", "cg-section-title", "出战卡组"));
        const deckBtn = createNode("button", "cg-btn cg-btn-ghost", "编成卡组");
        deckBtn.type = "button";
        deckBtn.setAttribute("data-ui-id", "cg.menu.deck");
        deckBtn.addEventListener("click", () => this.openDeckPicker(this.selection.raceId));
        this.normalDeckBtnEl = deckBtn;
        deckSection.appendChild(deckBtn);
        panel.appendChild(deckSection);

        const fold = createNode("div", "cg-fold");
        const foldHead = createNode("button", "cg-fold-head");
        foldHead.type = "button";
        foldHead.setAttribute("data-ui-id", "cg.menu.settings");
        foldHead.appendChild(createNode("span", "cg-fold-title", "对战设置"));
        this.foldSummaryEl = createNode("span", "cg-fold-summary", "");
        foldHead.appendChild(this.foldSummaryEl);
        foldHead.appendChild(createNode("span", "cg-fold-arrow", "▸"));
        const foldBody = createNode("div", "cg-fold-body");

        const mapBlock = createNode("div", "cg-setting-block");
        mapBlock.appendChild(createNode("div", "cg-setting-label", "地图"));
        const mapRow = createNode("div", "cg-maps");
        this.menuMapEls = {};
        for (let i = 0; i < this.data.maps.length; i += 1) {
            const map = this.data.maps[i];
            const btn = createNode("button", "cg-map");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.map." + map.id);
            btn.style.setProperty("--cg-map-a", map.theme ? map.theme.groundTop : "#2c3a26");
            btn.style.setProperty("--cg-map-b", map.theme ? map.theme.groundBottom : "#11151d");
            btn.appendChild(createNode("div", "cg-map-name", map.name));
            const laneCount = Array.isArray(map.lanes) ? map.lanes.length : (map.lanes || 1);
            btn.appendChild(createNode("span", "cg-map-tag", (map.tag || "单路") + " · " + laneCount + " 路"));
            btn.addEventListener("click", () => {
                this.selection.mapId = map.id;
                this.syncMenuSelection();
                this.sfx.unlock();
                this.sfx.play("build");
            });
            this.menuMapEls[map.id] = btn;
            mapRow.appendChild(btn);
        }
        mapBlock.appendChild(mapRow);
        foldBody.appendChild(mapBlock);

        const enemyBlock = createNode("div", "cg-setting-block");
        enemyBlock.appendChild(createNode("div", "cg-setting-label", "对手"));
        const enemyRow = createNode("div", "cg-enemys");
        this.menuEnemyEls = {};
        for (let i = 0; i < this.data.races.length; i += 1) {
            const race = this.data.races[i];
            const btn = createNode("button", "cg-enemy");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.enemy." + race.id);
            btn.appendChild(createNode("span", "cg-enemy-emblem", race.emblem));
            btn.appendChild(createNode("span", "cg-enemy-name", race.name));
            btn.style.setProperty("--cg-enemy", race.palette.primary);
            btn.addEventListener("click", () => {
                this.selection.enemyRaceId = race.id;
                this.syncMenuSelection();
                this.sfx.unlock();
                this.sfx.play("build");
            });
            this.menuEnemyEls[race.id] = btn;
            enemyRow.appendChild(btn);
        }
        enemyBlock.appendChild(enemyRow);
        foldBody.appendChild(enemyBlock);

        const diffBlock = createNode("div", "cg-setting-block");
        diffBlock.appendChild(createNode("div", "cg-setting-label", "难度"));
        const diffRow = createNode("div", "cg-diffs");
        this.menuDiffEls = {};
        for (let i = 0; i < DIFFICULTIES.length; i += 1) {
            const diff = DIFFICULTIES[i];
            const btn = createNode("button", "cg-diff");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.diff." + diff.id);
            btn.appendChild(createNode("b", "", diff.name));
            btn.appendChild(createNode("span", "cg-diff-label", diff.label));
            btn.addEventListener("click", () => {
                this.selection.difficultyId = diff.id;
                this.syncMenuSelection();
                this.sfx.unlock();
                this.sfx.play("build");
            });
            this.menuDiffEls[diff.id] = btn;
            diffRow.appendChild(btn);
        }
        diffBlock.appendChild(diffRow);
        this.diffDescEl = createNode("div", "cg-diff-desc", "");
        diffBlock.appendChild(this.diffDescEl);
        foldBody.appendChild(diffBlock);

        fold.appendChild(foldHead);
        fold.appendChild(foldBody);
        foldHead.addEventListener("click", () => {
            fold.classList.toggle("is-open");
            this.sfx.unlock();
            this.sfx.play("build");
        });
        panel.appendChild(fold);

        const cta = createNode("div", "cg-menu-cta");
        const rival = createNode("div", "cg-rival");
        rival.appendChild(document.createTextNode("本局对手 "));
        this.rivalNameEl = createNode("b", "", "");
        rival.appendChild(this.rivalNameEl);
        cta.appendChild(rival);

        this.startBtn = createNode("button", "cg-start", "开始战斗");
        this.startBtn.type = "button";
        this.startBtn.setAttribute("data-ui-id", "cg.menu.start");
        this.startBtn.addEventListener("click", () => this.startNormalBattle());
        cta.appendChild(this.startBtn);

        const tutorialBtn = createNode("button", "cg-menu-subbtn", "新手引导");
        tutorialBtn.type = "button";
        tutorialBtn.setAttribute("data-ui-id", "cg.menu.tutorial");
        tutorialBtn.addEventListener("click", () => this.startTutorial());
        cta.appendChild(tutorialBtn);
        panel.appendChild(cta);
        return panel;
    }

    buildCampaignPanel() {
        const panel = createNode("div", "cg-tabpanel");
        this.tabPanels.campaign = panel;

        const progressSection = createNode("div", "cg-section");
        progressSection.appendChild(createNode("div", "cg-section-title", "推进进度"));
        this.campaignProgressEl = createNode("div", "cg-campaign-progress", "");
        progressSection.appendChild(this.campaignProgressEl);
        panel.appendChild(progressSection);

        panel.appendChild(this.createRaceRow("campaign"));
        panel.appendChild(this.createHeroRow("campaign"));

        const startSection = createNode("div", "cg-section");
        startSection.appendChild(createNode("div", "cg-section-title", "从第几关开始"));
        this.campaignLevelRow = createNode("div", "cg-start-levels");
        startSection.appendChild(this.campaignLevelRow);
        panel.appendChild(startSection);

        this.campaignPreview = createNode("div", "cg-level-preview");
        panel.appendChild(this.campaignPreview);

        const cta = createNode("div", "cg-menu-cta");
        this.campaignStartBtn = createNode("button", "cg-start", "开始推进");
        this.campaignStartBtn.type = "button";
        this.campaignStartBtn.setAttribute("data-ui-id", "cg.menu.campaign.start");
        this.campaignStartBtn.addEventListener("click", () => this.startCampaignAt(this.campaignStartLevel));
        cta.appendChild(this.campaignStartBtn);
        cta.appendChild(
            createNode(
                "p",
                "cg-menu-tip",
                "每 5 关进入新阶段，可自选 1 张增益；失败会清空本轮增益。"
            )
        );
        panel.appendChild(cta);
        return panel;
    }

    buildGrowthPanel() {
        const panel = createNode("div", "cg-tabpanel");
        this.tabPanels.growth = panel;

        const hero = createNode("div", "cg-growth-hero");
        const crest = createNode("div", "cg-growth-crest");
        crest.appendChild(assetIcon("cg-growth-crest-icon", ASSET_COIN, "战功"));
        const crestText = createNode("div", "cg-growth-crest-text");
        crestText.appendChild(createNode("div", "cg-growth-crest-label", this.data.meta.currency.name || "战功"));
        this.growthCurrencyEl = createNode("div", "cg-growth-crest-value", "0");
        crestText.appendChild(this.growthCurrencyEl);
        crest.appendChild(crestText);
        hero.appendChild(crest);

        const ring = createNode("div", "cg-growth-ring");
        this.growthRingEl = createNode("div", "cg-growth-ring-face");
        this.growthStarValueEl = createNode("div", "cg-growth-ring-number", "0");
        this.growthRingEl.appendChild(this.growthStarValueEl);
        this.growthRingEl.appendChild(createNode("div", "cg-growth-ring-unit", "星辉"));
        ring.appendChild(this.growthRingEl);
        const ringText = createNode("div", "cg-growth-ring-text");
        ringText.appendChild(createNode("div", "cg-growth-ring-title", "星际进程"));
        this.growthStarSubEl = createNode("div", "cg-growth-ring-sub", "");
        ringText.appendChild(this.growthStarSubEl);
        ring.appendChild(ringText);
        hero.appendChild(ring);
        panel.appendChild(hero);

        this.royalStatusEl = createNode("div", "cg-growth-meta", "");
        panel.appendChild(this.royalStatusEl);
        this.cloudStatusEl = createNode("div", "cg-growth-meta", "");
        panel.appendChild(this.cloudStatusEl);
        this.battleStatsEl = createNode("div", "cg-growth-meta", "");
        panel.appendChild(this.battleStatsEl);

        const rail = createNode("div", "cg-growth-rail");
        const sections = [
            { id: "talent", icon: "✦", label: "天赋" },
            { id: "cards", icon: "⚔", label: "兵种" },
            { id: "heroes", icon: "★", label: "英雄" },
            { id: "quests", icon: "◎", label: "任务" },
            { id: "stars", icon: "✧", label: "升星" },
        ];
        this.growthChips = {};
        for (let i = 0; i < sections.length; i += 1) {
            const sec = sections[i];
            const chip = createNode("button", "cg-growth-chip");
            chip.type = "button";
            chip.setAttribute("data-ui-id", "cg.growth.tab." + sec.id);
            chip.appendChild(createNode("span", "cg-growth-chip-icon", sec.icon));
            chip.appendChild(createNode("span", "cg-growth-chip-label", sec.label));
            const count = createNode("span", "cg-growth-chip-count", "");
            chip.appendChild(count);
            chip.addEventListener("click", () => this.setGrowthSection(sec.id));
            this.growthChips[sec.id] = { btn: chip, count: count };
            rail.appendChild(chip);
        }
        panel.appendChild(rail);

        const stage = createNode("div", "cg-growth-stage");
        this.growthPages = {};
        for (let i = 0; i < sections.length; i += 1) {
            const page = createNode("section", "cg-growth-page");
            page.setAttribute("data-section", sections[i].id);
            stage.appendChild(page);
            this.growthPages[sections[i].id] = page;
        }
        panel.appendChild(stage);

        this.talentListEl = createNode("div", "cg-growth-list");
        this.growthPages.talent.appendChild(this.talentListEl);

        const deckHead = createNode("div", "cg-growth-section");
        deckHead.appendChild(createNode("span", "cg-growth-section-title", "出战卡组"));
        deckHead.appendChild(createNode("span", "cg-growth-section-note", "战功解锁后可编入手牌池"));
        const deckEntry = createNode("button", "cg-growth-more", "编成");
        deckEntry.type = "button";
        deckEntry.setAttribute("data-ui-id", "cg.growth.deck");
        deckEntry.addEventListener("click", () => this.openDeckPicker(this.selection.raceId));
        deckHead.appendChild(deckEntry);
        this.growthPages.cards.appendChild(deckHead);

        this.cardShopEl = createNode("div", "cg-growth-grid");
        this.growthPages.cards.appendChild(this.cardShopEl);

        this.heroShopEl = createNode("div", "cg-growth-list");
        this.growthPages.heroes.appendChild(this.heroShopEl);

        const quests = this.growthPages.quests;
        const dailyHead = createNode("div", "cg-growth-section");
        dailyHead.appendChild(createNode("span", "cg-growth-section-title", "今日 · 本周"));
        dailyHead.appendChild(createNode("span", "cg-growth-section-note", "每天 5 点刷新"));
        quests.appendChild(dailyHead);
        this.dailyListEl = createNode("div", "cg-growth-list");
        quests.appendChild(this.dailyListEl);

        const achHead = createNode("div", "cg-growth-section");
        achHead.appendChild(createNode("span", "cg-growth-section-title", "成就"));
        this.achFoldCountEl = createNode("span", "cg-growth-section-note", "");
        achHead.appendChild(this.achFoldCountEl);
        this.growthAchToggleEl = createNode("button", "cg-growth-more", "展开全部");
        this.growthAchToggleEl.type = "button";
        this.growthAchToggleEl.addEventListener("click", () => {
            this.growthAchAll = !this.growthAchAll;
            this.sfx.unlock();
            this.sfx.play("build");
            this.renderTaskPanel();
        });
        achHead.appendChild(this.growthAchToggleEl);
        quests.appendChild(achHead);
        this.achListEl = createNode("div", "cg-growth-grid cg-growth-grid--ach");
        quests.appendChild(this.achListEl);

        this.starListEl = createNode("div", "cg-growth-grid");
        this.growthPages.stars.appendChild(this.starListEl);

        this.talentFoldCountEl = this.growthChips.talent.count;
        this.cardFoldCountEl = this.growthChips.cards.count;
        this.heroFoldCountEl = this.growthChips.heroes.count;
        this.dailyFoldCountEl = this.growthChips.quests.count;
        this.starFoldCountEl = this.growthChips.stars.count;

        panel.appendChild(createNode("div", "cg-growth-foot", "点上方标签切换成长方向 · 战功来自对战与任务"));
        this.applyGrowthSection();
        return panel;
    }

    setGrowthSection(id) {
        this.growthSection = id;
        this.sfx.unlock();
        this.sfx.play("build");
        this.applyGrowthSection();
        if (this.menuBody) this.menuBody.scrollTop = 0;
    }

    applyGrowthSection() {
        const current = this.growthSection || "talent";
        if (this.growthChips) {
            for (const id in this.growthChips) {
                const chip = this.growthChips[id];
                if (!chip || !chip.btn) continue;
                if (id === current) chip.btn.classList.add("is-active");
                else chip.btn.classList.remove("is-active");
            }
        }
        if (this.growthPages) {
            for (const id in this.growthPages) {
                const page = this.growthPages[id];
                if (!page) continue;
                if (id === current) page.classList.add("is-active");
                else page.classList.remove("is-active");
            }
        }
    }


    createFold(title, open, uiId) {
        const fold = createNode("div", "cg-fold" + (open ? " is-open" : ""));
        const head = createNode("button", "cg-fold-head");
        head.type = "button";
        if (uiId) head.setAttribute("data-ui-id", uiId);
        head.appendChild(createNode("span", "cg-fold-title", title));
        const count = createNode("span", "cg-fold-summary", "");
        head.appendChild(count);
        head.appendChild(createNode("span", "cg-fold-arrow", "▸"));
        const body = createNode("div", "cg-fold-body");
        fold.appendChild(head);
        fold.appendChild(body);
        head.addEventListener("click", () => {
            fold.classList.toggle("is-open");
            this.sfx.unlock();
            this.sfx.play("build");
        });
        return { fold: fold, body: body, count: count };
    }

    /* ---------------- 补给站：广告与内购 ---------------- */

    buildShopPanel() {
        const panel = createNode("div", "cg-tabpanel");
        this.tabPanels.shop = panel;

        const banner = createNode("div", "cg-shop-banner");
        banner.style.backgroundImage =
            'linear-gradient(90deg, rgba(8, 11, 17, 0.92) 0%, rgba(8, 11, 17, 0.42) 58%, rgba(8, 11, 17, 0.88) 100%), url("' +
            publicAsset(ASSET_FORGE) +
            '")';
        const bannerText = createNode("div", "cg-shop-banner-text");
        bannerText.appendChild(createNode("div", "cg-shop-banner-kicker", "王城补给"));
        bannerText.appendChild(createNode("div", "cg-shop-banner-title", "补给站"));
        bannerText.appendChild(createNode("div", "cg-shop-banner-sub", "看广告领军饷，或购买王冠礼包快速壮大。"));
        banner.appendChild(bannerText);
        banner.appendChild(assetIcon("cg-shop-banner-art", ASSET_CHEST, "补给箱"));
        panel.appendChild(banner);

        const adCard = createNode("div", "cg-ad-card");
        adCard.appendChild(assetIcon("cg-ad-icon", ASSET_CHEST, "广告奖励"));
        const adInfo = createNode("div", "cg-ad-info");
        adInfo.appendChild(createNode("div", "cg-ad-title", "军饷补给"));
        this.shopAdDescEl = createNode("div", "cg-ad-desc", "");
        adInfo.appendChild(this.shopAdDescEl);
        this.shopAdBtn = createNode("button", "cg-btn cg-btn-ad", "观看广告 +" + AD_REWARD);
        this.shopAdBtn.type = "button";
        this.shopAdBtn.setAttribute("data-ui-id", "cg.shop.ad");
        this.shopAdBtn.addEventListener("click", () => this.watchAd("shop"));
        adInfo.appendChild(this.shopAdBtn);
        adCard.appendChild(adInfo);
        panel.appendChild(adCard);

        const sectionHead = createNode("div", "cg-shop-section-head");
        sectionHead.appendChild(createNode("span", "cg-shop-section-title", "王冠礼包"));
        this.shopStatusEl = createNode("span", "cg-shop-status", "正在连接补给站…");
        sectionHead.appendChild(this.shopStatusEl);
        panel.appendChild(sectionHead);

        this.shopNoticeEl = createNode("div", "cg-shop-notice", "");
        panel.appendChild(this.shopNoticeEl);

        const pending = createNode("div", "cg-order-card is-hidden");
        this.pendingCardEl = pending;
        pending.appendChild(createNode("div", "cg-order-title", "有一笔订单待确认"));
        this.pendingTextEl = createNode("div", "cg-order-desc", "");
        pending.appendChild(this.pendingTextEl);
        this.pendingQueryBtn = createNode("button", "cg-btn cg-btn-ghost", "查询到账");
        this.pendingQueryBtn.type = "button";
        this.pendingQueryBtn.setAttribute("data-ui-id", "cg.shop.recover");
        this.pendingQueryBtn.addEventListener("click", () => this.recoverPendingOrder());
        pending.appendChild(this.pendingQueryBtn);
        panel.appendChild(pending);

        this.packListEl = createNode("div", "cg-pack-list");
        panel.appendChild(this.packListEl);

        panel.appendChild(
            createNode(
                "p",
                "cg-shop-note",
                "购买由 233 乐园支付完成，到账后战功自动记入存档；支付结果未确认时请勿重复购买，可在上方查询原订单。"
            )
        );
        return panel;
    }

    renderShopPanel() {
        if (!this.packListEl) return;
        const snapshot = getStorefrontSnapshot();
        const remaining = adDailyRemaining(this.profile, AD_DAILY_LIMIT);
        if (this.shopAdDescEl) {
            setText(
                this.shopAdDescEl,
                "完整观看激励视频立得 " + AD_REWARD + " 战功，今日还可领取 " + remaining + "/" + AD_DAILY_LIMIT + " 次。"
            );
        }
        if (this.shopAdBtn) {
            this.shopAdBtn.disabled = this.shopBusy || remaining <= 0;
            setText(this.shopAdBtn, remaining <= 0 ? "今日已领完" : "观看广告 +" + AD_REWARD);
        }

        let statusText = "正在连接补给站…";
        if (snapshot.state === "ready") statusText = snapshot.fallback ? "已连接 · 商品同步中" : "已连接";
        else if (snapshot.state === "failed") statusText = "暂未连接";
        else if (snapshot.state === "loading") statusText = "连接中…";
        if (this.shopStatusEl) setText(this.shopStatusEl, statusText);

        if (this.shopNoticeEl) {
            let notice = "";
            if (snapshot.state === "failed" && snapshot.error) {
                notice = snapshot.error + " 可稍后重试连接。";
            } else if (this.shopNotice) {
                notice = this.shopNotice;
            }
            setText(this.shopNoticeEl, notice);
            this.shopNoticeEl.style.display = notice ? "block" : "none";
        }

        const hasPending = !!this.shopPendingId;
        if (this.pendingCardEl) this.pendingCardEl.classList.toggle("is-hidden", !hasPending);
        if (hasPending && this.pendingTextEl) {
            setText(this.pendingTextEl, "订单 " + this.shopPendingId.slice(-8) + " 的到账状态尚未确认，请查询后再决定是否重新购买。");
        }
        if (this.pendingQueryBtn) this.pendingQueryBtn.disabled = this.shopBusy;

        this.packListEl.innerHTML = "";
        const products = snapshot.products || [];
        for (let i = 0; i < products.length; i += 1) {
            const product = products[i];
            const card = createNode("div", "cg-pack-card");
            const art = product.code === "royal_month" ? ASSET_GEM : ASSET_CHEST;
            card.appendChild(assetIcon("cg-pack-art", art, product.name));
            const info = createNode("div", "cg-pack-info");
            const nameRow = createNode("div", "cg-pack-name-row");
            nameRow.appendChild(createNode("span", "cg-pack-name", product.name));
            if (product.tag) nameRow.appendChild(createNode("span", "cg-pack-tag", product.tag));
            info.appendChild(nameRow);
            if (product.rewardText) info.appendChild(createNode("div", "cg-pack-reward", product.rewardText));
            if (product.desc) info.appendChild(createNode("div", "cg-pack-desc", product.desc));
            card.appendChild(info);

            const buy = createNode("button", "cg-buy-btn");
            buy.type = "button";
            buy.setAttribute("data-ui-id", "cg.shop.buy." + product.code);
            const priceLabel = createNode("span", "cg-buy-label", "购买");
            const priceValue = createNode("span", "cg-buy-price", formatPrice(product.price));
            buy.appendChild(priceLabel);
            buy.appendChild(priceValue);
            buy.disabled = snapshot.state !== "ready" || snapshot.fallback || this.shopBusy;
            buy.addEventListener("click", () => this.openShopConfirm(product));
            card.appendChild(buy);
            this.packListEl.appendChild(card);
        }

        if (snapshot.state === "failed") {
            const retry = createNode("button", "cg-btn cg-btn-ghost", "重新连接补给站");
            retry.type = "button";
            retry.setAttribute("data-ui-id", "cg.shop.retry");
            retry.addEventListener("click", () => this.initStorefront(true));
            this.packListEl.appendChild(retry);
        }
        this.updateMenuWallet();
    }

    buildShopConfirm() {
        const overlay = createNode("div", "cg-overlay cg-shop-confirm");
        overlay.setAttribute("data-ui-id", "cg.shop.confirm");
        const panel = createNode("div", "cg-panel cg-confirm-panel");
        panel.appendChild(createNode("div", "cg-confirm-kicker", "233 乐园支付"));
        panel.appendChild(createNode("h2", "cg-panel-title", "确认购买"));
        this.confirmNameEl = createNode("div", "cg-confirm-name", "");
        panel.appendChild(this.confirmNameEl);
        this.confirmRewardEl = createNode("div", "cg-confirm-reward", "");
        panel.appendChild(this.confirmRewardEl);
        const rows = createNode("div", "cg-confirm-rows");
        const qtyRow = createNode("div", "cg-confirm-row");
        qtyRow.appendChild(createNode("span", "", "数量"));
        qtyRow.appendChild(createNode("b", "", "1"));
        const priceRow = createNode("div", "cg-confirm-row");
        priceRow.appendChild(createNode("span", "", "价格"));
        this.confirmPriceEl = createNode("b", "cg-confirm-price", "0");
        priceRow.appendChild(this.confirmPriceEl);
        rows.appendChild(qtyRow);
        rows.appendChild(priceRow);
        panel.appendChild(rows);
        panel.appendChild(createNode("p", "cg-confirm-note", "使用 233 乐园支付，扣款成功且到账后发放奖励。"));
        const cancel = createNode("button", "cg-btn cg-btn-ghost", "取消");
        cancel.type = "button";
        cancel.setAttribute("data-ui-id", "cg.shop.confirm.cancel");
        cancel.addEventListener("click", () => this.closeShopConfirm());
        const ok = createNode("button", "cg-btn cg-btn-primary", "确认支付");
        ok.type = "button";
        ok.setAttribute("data-ui-id", "cg.shop.confirm.ok");
        ok.addEventListener("click", () => this.buyProduct());
        panel.appendChild(cancel);
        panel.appendChild(ok);
        overlay.appendChild(panel);
        this.root.appendChild(overlay);
        this.shopConfirmOverlay = overlay;
    }

    openShopConfirm(product) {
        if (!product || this.shopBusy) return;
        const snapshot = getStorefrontSnapshot();
        if (snapshot.state !== "ready" || snapshot.fallback) {
            this.showToast("内购暂未就绪，请稍后重试", "warn");
            return;
        }
        this.confirmProduct = product;
        setText(this.confirmNameEl, product.name);
        setText(this.confirmRewardEl, product.rewardText || "");
        setText(this.confirmPriceEl, formatPrice(product.price));
        this.shopConfirmOverlay.classList.add("is-visible");
        this.sfx.unlock();
        this.sfx.play("build");
    }

    closeShopConfirm() {
        if (this.shopConfirmOverlay) this.shopConfirmOverlay.classList.remove("is-visible");
        this.confirmProduct = null;
    }

    async initStorefront(force) {
        if (this.shopInitStarted && !force) return;
        this.shopInitStarted = true;
        this.renderShopPanel();
        try {
            const result = await (force ? retryStorefront() : initStorefrontService());
            if (result && result.assets) {
                if (syncRoyalEntitlement(this.profile, result.assets)) this.renderGrowthPanel();
            }
            const orders = (result && result.orders) || [];
            let candidate = "";
            for (let i = 0; i < orders.length; i += 1) {
                const order = orders[i];
                if (!order || !order.cpOrderId) continue;
                if (order.status === "pending" || order.status === "review" || (order.paymentStarted && order.status !== "delivered")) {
                    candidate = order.cpOrderId;
                    break;
                }
            }
            if (candidate) {
                this.shopPendingId = candidate;
                setPendingOrderId(candidate);
            }
        } catch (error) {
            this.shopNotice = "补给站连接失败，请稍后重试。";
        }
        this.renderShopPanel();
        this.renderGrowthPanel();
        this.updateMenuWallet();
    }

    async refreshShopStatus() {
        if (!this.shopInitStarted || this.shopBusy) return;
        try {
            const orders = await listOrders();
            let candidate = "";
            for (let i = 0; i < orders.length; i += 1) {
                const order = orders[i];
                if (!order || !order.cpOrderId) continue;
                if (order.status === "pending" || order.status === "review" || (order.paymentStarted && order.status !== "delivered")) {
                    candidate = order.cpOrderId;
                    break;
                }
            }
            this.shopPendingId = candidate;
            setPendingOrderId(candidate);
            const assets = await refreshPaidAssets();
            if (assets) syncRoyalEntitlement(this.profile, assets);
            this.renderShopPanel();
        } catch (error) {
            /* 查询失败不阻断商店浏览 */
        }
    }

    async buyProduct() {
        const product = this.confirmProduct;
        if (!product || this.shopBusy) return;
        this.closeShopConfirm();
        this.shopBusy = true;
        this.renderShopPanel();
        this.showToast("正在打开 233 乐园支付…", "info");
        try {
            const result = await purchaseProduct(product.code);
            this.handlePurchaseResult(result, product);
        } catch (error) {
            const message = error && error.message ? error.message : "支付未完成，请在补给站查询原订单。";
            this.showToast(message, "warn");
        } finally {
            this.shopBusy = false;
            this.renderShopPanel();
        }
    }

    handlePurchaseResult(result, product) {
        if (!result || !result.order) {
            this.showToast("支付结果待确认，请勿重复购买", "warn");
            return;
        }
        const order = result.order;
        if (result.delivered) {
            const catalogItem = getProduct(order.productCode) || product;
            const applied = applyIapPurchase(this.profile, result, catalogItem);
            this.shopPendingId = "";
            setPendingOrderId("");
            if (applied.applied) {
                const parts = [];
                if (applied.warMerit > 0) parts.push("战功 +" + applied.warMerit);
                if (royalActive(this.profile)) parts.push("王者月俸已生效");
                this.showToast("购买成功 · " + (parts.join(" · ") || "奖励已到账"), "info");
                this.sfx.unlock();
                this.sfx.play("complete");
            } else {
                this.showToast("订单已到账，奖励此前已发放", "info");
            }
            this.renderGrowthPanel();
            this.renderRaceShowcase();
            this.updateHud();
            return;
        }
        if (result.cancelled && !order.paymentStarted) {
            this.shopPendingId = "";
            setPendingOrderId("");
            this.showToast("已取消支付", "info");
            return;
        }
        this.shopPendingId = order.cpOrderId;
        setPendingOrderId(order.cpOrderId);
        this.showToast("支付结果待确认，可在补给站查询到账，请勿重复购买", "warn");
    }

    async recoverPendingOrder() {
        if (!this.shopPendingId || this.shopBusy) return;
        this.shopBusy = true;
        this.renderShopPanel();
        this.showToast("正在查询订单到账…", "info");
        try {
            const result = await recoverOrder(this.shopPendingId);
            const order = result && result.order ? result.order : null;
            this.handlePurchaseResult(result, order ? getProduct(order.productCode) : null);
        } catch (error) {
            this.showToast("查询失败，请稍后重试，不要重复购买", "warn");
        } finally {
            this.shopBusy = false;
            this.renderShopPanel();
        }
    }

    async watchAd(source) {
        if (this.shopBusy) return;
        if (source === "shop" && adDailyRemaining(this.profile, AD_DAILY_LIMIT) <= 0) {
            this.showToast("今日广告奖励次数已用完，明天再来", "warn");
            return;
        }
        if (source === "result" && this.resultAdClaimed && this.resultAdClaimSerial === this.resultSerial) return;
        this.shopBusy = true;
        this.renderShopPanel();
        if (this.resultAdBtn) this.resultAdBtn.disabled = true;
        try {
            const result = await watchRewardAd();
            if (!result || !result.success) {
                const reason = result ? result.reason : "failed";
                if (reason === "closed" || reason === "skipped") {
                    this.showToast("广告未看完，本次不发放奖励", "info");
                } else if (reason === "timeout") {
                    this.showToast("广告确认超时，请稍后重试", "warn");
                } else if (reason === "unsupported" || reason === "sdk_missing") {
                    this.showToast("当前环境暂不支持广告，请在 233 乐园 App 内体验", "warn");
                } else {
                    this.showToast("广告暂时不可用，请稍后再试", "warn");
                }
                return;
            }
            if (source === "result") {
                const gain = Math.max(1, this.resultAdReward);
                grantCurrency(this.profile, gain);
                this.resultAdClaimed = true;
                this.resultAdClaimSerial = this.resultSerial;
                setText(this.resultAdBtn, "广告奖励已领取");
                this.resultAdBtn.disabled = true;
                this.showToast("广告奖励：战功 +" + gain, "info");
                this.sfx.unlock();
                this.sfx.play("complete");
            } else {
                const gain = grantAdWarMerit(this.profile, AD_REWARD, AD_DAILY_LIMIT);
                if (gain.ok) {
                    this.showToast(
                        "广告奖励：战功 +" + gain.amount + "（今日剩余 " + gain.remaining + " 次）",
                        "info"
                    );
                    this.sfx.unlock();
                    this.sfx.play("complete");
                } else {
                    this.showToast(gain.reason, "warn");
                }
            }
            const adAchievements = recordAdWatched(this.profile, this.data.meta);
            if (adAchievements && adAchievements.length) {
                const names = [];
                for (let i = 0; i < adAchievements.length; i += 1) names.push(adAchievements[i].name);
                this.showToast("成就达成：" + names.join("、"), "info");
            }
            this.renderGrowthPanel();
            this.renderRaceShowcase();
            this.updateMenuWallet();
            this.updateHud();
        } finally {
            this.shopBusy = false;
            this.renderShopPanel();
            if (
                this.resultAdBtn &&
                !(this.resultAdClaimed && this.resultAdClaimSerial === this.resultSerial)
            ) {
                this.resultAdBtn.disabled = false;
            }
        }
    }

    updateMenuWallet() {
        if (this.walletValueEl) setText(this.walletValueEl, String(this.profile.currency));
        if (this.walletHintEl) {
            setText(
                this.walletHintEl,
                royalActive(this.profile) ? "战功 · 月俸 +25%" : this.data.meta.currency.name || "战功"
            );
        }
    }

    getShopSnapshot() {
        const snapshot = getStorefrontSnapshot();
        return {
            state: snapshot.state,
            error: snapshot.error,
            products: snapshot.products.map(function (product) {
                return {
                    code: product.code,
                    name: product.name,
                    price: product.price,
                    rewardText: product.rewardText,
                };
            }),
            pendingOrderId: this.shopPendingId || "",
            currency: this.profile.currency,
            adRemaining: adDailyRemaining(this.profile, AD_DAILY_LIMIT),
            royalActive: royalActive(this.profile),
            royalDays: royalRemainingDays(this.profile),
            busy: this.shopBusy,
        };
    }

    createRaceRow(panelKey) {
        const section = createNode("div", "cg-section cg-race-section");
        section.appendChild(createNode("div", "cg-section-title", "种族"));
        const row = createNode("div", "cg-race-chips");
        this.raceRows[panelKey] = {};
        for (let i = 0; i < this.data.races.length; i += 1) {
            const race = this.data.races[i];
            const btn = createNode("button", "cg-race-chip");
            btn.type = "button";
            btn.setAttribute(
                "data-ui-id",
                panelKey === "normal" ? "cg.menu.race." + race.id : "cg.menu.campaign.race." + race.id
            );
            btn.appendChild(createNode("span", "cg-race-chip-emblem", race.emblem));
            btn.appendChild(createNode("span", "cg-race-chip-name", race.name));
            btn.style.setProperty("--cg-race", race.palette.primary);
            btn.addEventListener("click", () => this.selectRace(race.id));
            this.raceRows[panelKey][race.id] = btn;
            row.appendChild(btn);
        }
        section.appendChild(row);
        return section;
    }

    renderRaceShowcase() {
        if (!this.raceShowcaseEl) return;
        const race = this.data.racesById[this.selection.raceId];
        if (!race) return;
        this.raceShowcaseEl.style.setProperty("--cg-race", race.palette.primary);
        this.raceShowcaseEl.style.setProperty("--cg-race-soft", hexToRgba(race.palette.primary, 0.4));
        this.raceShowcaseEl.innerHTML = "";
        const head = createNode("div", "cg-race-showcase-head");
        const badge = createNode("div", "cg-race-showcase-badge", race.emblem);
        badge.style.borderColor = race.palette.primary;
        const text = createNode("div", "cg-race-showcase-text");
        text.appendChild(createNode("div", "cg-race-showcase-name", race.name));
        text.appendChild(createNode("div", "cg-race-showcase-faction", race.faction));
        head.appendChild(badge);
        head.appendChild(text);
        this.raceShowcaseEl.appendChild(head);
        this.raceShowcaseEl.appendChild(createNode("div", "cg-race-showcase-blurb", race.blurb || ""));
        const unitRow = createNode("div", "cg-race-showcase-units");
        const units = [];
        for (let c = 0; c < race.cards.length; c += 1) {
            if (race.cards[c].kind === "producer") units.push(race.cards[c].name);
        }
        for (let i = 0; i < units.length; i += 1) {
            unitRow.appendChild(createNode("span", "cg-unit-chip", units[i]));
        }
        if (royalActive(this.profile)) {
            unitRow.appendChild(createNode("span", "cg-unit-chip is-royal", "王俸 +25%"));
        }
        this.raceShowcaseEl.appendChild(unitRow);
    }

    createHeroRow(panelKey) {
        const section = createNode("div", "cg-section");
        section.appendChild(createNode("div", "cg-section-title", "出场英雄"));
        const row = createNode("div", "cg-heroes");
        this.heroRowContainers[panelKey] = row;
        section.appendChild(row);
        return section;
    }

    setMenuTab(tab) {
        this.menuTab = tab;
        for (const id in this.tabEls) {
            if (id === tab) this.tabEls[id].classList.add("is-active");
            else this.tabEls[id].classList.remove("is-active");
        }
        for (const id in this.tabPanels) {
            if (id === tab) this.tabPanels[id].classList.remove("is-hidden");
            else this.tabPanels[id].classList.add("is-hidden");
        }
        if (this.menuBody) this.menuBody.scrollTop = 0;
        if (this.menuScreenEl) {
            if (tab === "growth") this.menuScreenEl.classList.add("is-growth");
            else this.menuScreenEl.classList.remove("is-growth");
        }
        if (tab === "normal") {
            this.renderRaceShowcase();
            this.updateDeckEntry();
        }
        if (tab === "campaign") this.renderCampaignPanel();
        if (tab === "growth") this.renderGrowthPanel();
        if (tab === "shop") {
            this.renderShopPanel();
            this.refreshShopStatus();
        }
    }

    selectRace(raceId) {
        if (!this.data.racesById[raceId]) return;
        this.selection.raceId = raceId;
        this.selection.heroId = getSelectedHeroId(this.profile, this.data, raceId);
        this.updateDeckEntry();
        this.rebuildHeroRows();
        this.syncMenuSelection();
        this.renderCampaignPanel();
        this.sfx.unlock();
        this.sfx.play("build");
    }

    rebuildHeroRows() {
        for (const key in this.heroRowContainers) this.rebuildHeroRow(key);
    }

    rebuildHeroRow(key) {
        const container = this.heroRowContainers[key];
        if (!container) return;
        container.innerHTML = "";
        this.heroRows[key] = {};
        const heroes = this.data.heroesByRace[this.selection.raceId] || [];
        for (let i = 0; i < heroes.length; i += 1) {
            const hero = heroes[i];
            const btn = createNode("button", "cg-hero-pick");
            btn.type = "button";
            btn.setAttribute(
                "data-ui-id",
                (key === "normal" ? "cg.menu.hero." : "cg.menu.campaign.hero.") + hero.id
            );
            btn.style.setProperty("--cg-hero", hero.color);
            const emblem = heroPortraitNode(hero, "cg-hero-pick-emblem");
            const name = createNode("div", "cg-hero-pick-name", hero.name);
            const role = createNode("div", "cg-hero-pick-role", hero.role || "");
            let ownedCount = 0;
            for (let s = 0; s < hero.skills.length; s += 1) {
                if (isSkillUnlocked(this.profile, hero, hero.skills[s])) ownedCount += 1;
            }
            const skills = createNode("div", "cg-hero-pick-skills", "技能 " + ownedCount + "/3");
            btn.appendChild(emblem);
            btn.appendChild(name);
            btn.appendChild(role);
            btn.appendChild(skills);
            if (this.selection.heroId === hero.id) btn.classList.add("is-selected");
            btn.addEventListener("click", () => {
                this.selection.heroId = hero.id;
                selectHero(this.profile, this.selection.raceId, hero.id);
                this.rebuildHeroRows();
                this.syncMenuSelection();
                this.renderCampaignPanel();
                this.sfx.unlock();
                this.sfx.play("build");
            });
            this.heroRows[key][hero.id] = btn;
            container.appendChild(btn);
        }
    }

    syncMenuSelection() {
        for (const group in this.raceRows) {
            const row = this.raceRows[group];
            for (const id in row) {
                if (id === this.selection.raceId) row[id].classList.add("is-selected");
                else row[id].classList.remove("is-selected");
            }
        }
        for (const group in this.heroRows) {
            const row = this.heroRows[group];
            for (const id in row) {
                if (id === this.selection.heroId) row[id].classList.add("is-selected");
                else row[id].classList.remove("is-selected");
            }
        }
        for (const id in this.menuMapEls || {}) {
            if (id === this.selection.mapId) this.menuMapEls[id].classList.add("is-selected");
            else this.menuMapEls[id].classList.remove("is-selected");
        }
        for (const id in this.menuDiffEls || {}) {
            if (id === this.selection.difficultyId) this.menuDiffEls[id].classList.add("is-selected");
            else this.menuDiffEls[id].classList.remove("is-selected");
        }
        for (const id in this.menuEnemyEls || {}) {
            if (id === this.selection.enemyRaceId) this.menuEnemyEls[id].classList.add("is-selected");
            else this.menuEnemyEls[id].classList.remove("is-selected");
        }
        const enemyRace = this.data.racesById[this.selection.enemyRaceId];
        if (enemyRace && this.rivalNameEl) {
            this.rivalNameEl.textContent = enemyRace.name + " · " + enemyRace.faction;
        }
        let diff = DIFFICULTIES[1];
        for (let i = 0; i < DIFFICULTIES.length; i += 1) {
            if (DIFFICULTIES[i].id === this.selection.difficultyId) diff = DIFFICULTIES[i];
        }
        if (this.diffDescEl) this.diffDescEl.textContent = diff.desc;
        const map = this.data.mapsById[this.selection.mapId];
        if (this.foldSummaryEl) {
            this.foldSummaryEl.textContent =
                (map ? map.name : "") + " · " + (enemyRace ? enemyRace.name : "") + " · " + diff.name;
        }
        this.renderRaceShowcase();
    }

    renderCampaignPanel() {
        if (!this.campaignProgressEl) return;
        const campaign = this.profile.campaign;
        const best = campaign.best > 0 ? "历史最佳第 " + campaign.best + " 关" : "尚未取得首胜";
        setText(
            this.campaignProgressEl,
            "已解锁至第 " + campaign.unlocked + " 关 · " + best + " · 当前英雄：" +
                (this.data.heroesById[this.selection.heroId] ? this.data.heroesById[this.selection.heroId].name : "无")
        );
        this.renderCampaignStartLevels();
        this.renderCampaignPreview();
    }

    renderCampaignStartLevels() {
        if (!this.campaignLevelRow) return;
        const levels = campaignStartLevels(this.profile);
        let selected = this.campaignStartLevel;
        let found = false;
        for (let i = 0; i < levels.length; i += 1) {
            if (levels[i] === selected) found = true;
        }
        if (!found) {
            selected = levels[levels.length - 1];
            this.campaignStartLevel = selected;
        }
        this.campaignLevelRow.innerHTML = "";
        for (let i = 0; i < levels.length; i += 1) {
            const level = levels[i];
            const btn = createNode("button", "cg-level-btn");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.menu.campaign.level." + level);
            let label = "第 " + level + " 关";
            if (level === this.profile.campaign.unlocked && level !== 1) label = "继续 " + level + " 关";
            if (level % 5 === 0) label = "◆ " + label;
            const starCount = starRecord(this.profile, level).stars;
            if (starCount > 0) label += " ★" + starCount;
            btn.textContent = label;
            if (level === selected) btn.classList.add("is-selected");
            btn.addEventListener("click", () => {
                this.campaignStartLevel = level;
                this.renderCampaignStartLevels();
                this.renderCampaignPreview();
                this.sfx.unlock();
                this.sfx.play("build");
            });
            this.campaignLevelRow.appendChild(btn);
        }
    }

    updateDeckEntry() {
        if (!this.normalDeckBtnEl) return;
        const race = this.data.racesById[this.selection.raceId];
        if (!race) return;
        const ids = deckIds(this.profile, race);
        let locked = 0;
        for (let i = 0; i < race.cards.length; i += 1) {
            const card = race.cards[i];
            if (card.unlockCost && !isCardUnlocked(this.profile, card)) locked += 1;
        }
        let text = "编成卡组 · " + race.name + " " + ids.length + "/" + race.cards.length + " 张";
        if (locked > 0) text += " · " + locked + " 张未解锁";
        setText(this.normalDeckBtnEl, text);
    }

    renderCampaignPreview() {
        if (!this.campaignPreview) return;
        const level = resolveCampaignLevel(this.data.campaign, this.campaignStartLevel);
        const enemy = this.data.racesById[level.enemyRaceId];
        const map = this.data.mapsById[level.mapId];
        const mechanics = getMechanicDefs(this.data.campaign, level.enemy.mechanics);
        const buffs = buffsNeededForLevel(level.level);
        this.campaignPreview.innerHTML = "";
        const head = createNode("div", "cg-level-head");
        head.appendChild(createNode("div", "cg-level-title", "第 " + level.level + " 关 · " + level.title));
        head.appendChild(createNode("span", "cg-level-tag", level.endless ? "无尽" : "阶段 " + level.stage));
        this.campaignPreview.appendChild(head);
        this.campaignPreview.appendChild(createNode("div", "cg-level-sub", level.subtitle || ""));
        this.campaignPreview.appendChild(
            createNode(
                "div",
                "cg-level-meta",
                "对手 " + (enemy ? enemy.name : "未知") + " · 地图 " + (map ? map.name : "未知") +
                    " · 增益 " + buffs + " 张"
            )
        );
        if (level.objective) {
            this.campaignPreview.appendChild(
                createNode("div", "cg-level-objective", "目标 · " + objectiveText(level.objective))
            );
        }
        if (mechanics.length) {
            const mechRow = createNode("div", "cg-level-mechs");
            for (let i = 0; i < mechanics.length; i += 1) {
                const chip = createNode("span", "cg-mech", mechanics[i].icon + " " + mechanics[i].name);
                chip.title = mechanics[i].desc || "";
                mechRow.appendChild(chip);
            }
            this.campaignPreview.appendChild(mechRow);
        }
        const reward = level.reward;
        this.campaignPreview.appendChild(
            createNode(
                "div",
                "cg-level-reward",
                "通关战功 +" + reward.currency + (reward.firstClear ? " · 首通额外 +" + reward.firstClear : "")
            )
        );
        const rec = starRecord(this.profile, level.level);
        this.campaignPreview.appendChild(
            createNode(
                "div",
                "cg-level-meta",
                "星级 " + rec.stars + "/3 · 累计 " + totalStars(this.profile) + " 星 · 三星目标 " +
                    formatTime(starTargetSeconds(this.data.meta, level.level)) +
                    (rec.bestTime ? " · 最快 " + formatTime(rec.bestTime) : "")
            )
        );
        const deckBtn = createNode("button", "cg-btn cg-btn-ghost", "编成卡组");
        deckBtn.type = "button";
        deckBtn.setAttribute("data-ui-id", "cg.deck.open");
        deckBtn.addEventListener("click", () => this.openDeckPicker(this.selection.raceId));
        this.campaignPreview.appendChild(deckBtn);
    }

    renderGrowthPanel() {
        if (!this.growthCurrencyEl) return;
        setText(this.growthCurrencyEl, String(this.profile.currency));
        const meta = this.data.meta;
        if (this.royalStatusEl) {
            setText(
                this.royalStatusEl,
                royalActive(this.profile)
                    ? "王者月俸 · 剩余 " + royalRemainingDays(this.profile) + " 天 · 战斗战功 +25%"
                    : "天赋、兵种与英雄技能都在这里变强"
            );
        }
        const stars = totalStars(this.profile);
        const rules = meta.starRules || {};
        const marks = Array.isArray(rules.milestones) ? rules.milestones : [];
        let nextMark = 0;
        for (let i = 0; i < marks.length; i += 1) {
            const need = Number(marks[i].stars || marks[i].star || marks[i].at || 0);
            if (need > stars) {
                nextMark = need;
                break;
            }
        }
        if (this.growthStarValueEl) setText(this.growthStarValueEl, String(stars));
        if (this.growthStarSubEl) {
            if (nextMark) setText(this.growthStarSubEl, "再 " + (nextMark - stars) + " 星领奖");
            else if (marks.length) setText(this.growthStarSubEl, "里程碑全部达成");
            else setText(this.growthStarSubEl, "主线三星累计");
        }
        if (this.growthRingEl) {
            const ratio = nextMark ? Math.min(1, stars / nextMark) : 1;
            this.growthRingEl.style.background =
                "conic-gradient(#ffe0a0 " + Math.round(ratio * 360) + "deg, rgba(255, 240, 210, 0.14) 0deg)";
        }
        let cardTotal = 0;
        let cardUnlocked = 0;
        for (let r = 0; r < this.data.races.length; r += 1) {
            const cards = this.data.races[r].cards;
            for (let c = 0; c < cards.length; c += 1) {
                if (!cards[c].unlockCost) continue;
                cardTotal += 1;
                if (isCardUnlocked(this.profile, cards[c])) cardUnlocked += 1;
            }
        }
        let skillTotal = 0;
        let skillOwned = 0;
        for (let h = 0; h < this.data.heroes.length; h += 1) {
            const hero = this.data.heroes[h];
            for (let s = 0; s < hero.skills.length; s += 1) {
                skillTotal += 1;
                if (isSkillUnlocked(this.profile, hero, hero.skills[s])) skillOwned += 1;
            }
        }
        if (this.cardFoldCountEl) setText(this.cardFoldCountEl, cardUnlocked + "/" + cardTotal);
        if (this.heroFoldCountEl) setText(this.heroFoldCountEl, skillOwned + "/" + skillTotal);
        this.updateMenuWallet();
        if (this.cloudStatusEl) {
            const status = cloudSaveStatus();
            let text = "云端存档已连接";
            if (status.error) text = "云端存档暂未同步，进度已保存在本机";
            else if (!status.ready) text = "云端存档正在连接";
            else if (status.pending) text = "云端存档同步中…";
            setText(this.cloudStatusEl, text);
        }
        if (this.battleStatsEl) {
            const stats = this.profile.stats || {};
            const battles = stats.battles || 0;
            const avg = battles > 0 ? Math.round((stats.totalSeconds || 0) / battles) : 0;
            const winRate = battles > 0 ? Math.round(((stats.wins || 0) / battles) * 100) : 0;
            setText(
                this.battleStatsEl,
                battles > 0
                    ? "已战 " + battles + " 局 · 胜率 " + winRate + "% · 平均单局 " + formatTime(avg)
                    : "还没有战绩记录"
            );
        }

        this.talentListEl.innerHTML = "";
        let talentMaxed = 0;
        for (let i = 0; i < meta.talents.length; i += 1) {
            const node = meta.talents[i];
            const level = talentLevel(this.profile, node.id);
            const max = node.maxLevel || 1;
            const cost = talentNextCost(this.profile, meta, node.id);
            if (cost === null) talentMaxed += 1;
            const card = createNode("div", "cg-growth-card" + (cost === null ? " is-max" : ""));
            const top = createNode("div", "cg-growth-card-top");
            top.appendChild(createNode("span", "cg-growth-card-icon-cn", node.icon || "◆"));
            const nameWrap = createNode("div", "cg-growth-card-namewrap");
            nameWrap.appendChild(createNode("div", "cg-growth-card-name", node.name));
            nameWrap.appendChild(createNode("div", "cg-growth-card-lv", "Lv." + level + " / " + max));
            top.appendChild(nameWrap);
            card.appendChild(top);
            const bar = createNode("div", "cg-growth-bar");
            const fill = createNode("span", "cg-growth-bar-fill");
            fill.style.width = Math.round((level / Math.max(1, max)) * 100) + "%";
            bar.appendChild(fill);
            card.appendChild(bar);
            if (node.desc) card.appendChild(createNode("div", "cg-growth-card-desc", node.desc));
            const btn = createNode("button", "cg-growth-buy");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.growth.talent." + node.id);
            if (cost === null) {
                btn.textContent = "已满级";
                btn.disabled = true;
            } else {
                btn.textContent = "升级 · 战功 " + cost;
                if (this.profile.currency < cost) btn.disabled = true;
                btn.addEventListener("click", () => {
                    const result = buyTalent(this.profile, meta, node.id);
                    if (result.ok) {
                        this.showToast(node.name + " 提升至 Lv." + result.level, "info");
                        this.sfx.unlock();
                        this.sfx.play("complete");
                    } else {
                        this.showToast(result.reason, "warn");
                    }
                    this.renderGrowthPanel();
                });
            }
            card.appendChild(btn);
            this.talentListEl.appendChild(card);
        }
        if (this.talentFoldCountEl) setText(this.talentFoldCountEl, talentMaxed + "/" + meta.talents.length);

        this.cardShopEl.innerHTML = "";
        for (let r = 0; r < this.data.races.length; r += 1) {
            const race = this.data.races[r];
            for (let c = 0; c < race.cards.length; c += 1) {
                const card = race.cards[c];
                if (!card.unlockCost) continue;
                const unlocked = isCardUnlocked(this.profile, card);
                const cell = createNode("div", "cg-growth-tile" + (unlocked ? " is-owned" : ""));
                const art = createNode("div", "cg-growth-tile-art");
                setCardIcon(art, card);
                cell.appendChild(art);
                cell.appendChild(createNode("div", "cg-growth-tile-name", card.name));
                cell.appendChild(createNode("div", "cg-growth-tile-race", race.name));
                if (card.desc) cell.appendChild(createNode("div", "cg-growth-tile-desc", card.desc));
                const btn = createNode("button", "cg-growth-buy");
                btn.type = "button";
                btn.setAttribute("data-ui-id", "cg.growth.card." + card.id);
                if (unlocked) {
                    btn.textContent = "已拥有";
                    btn.disabled = true;
                } else {
                    btn.textContent = "解锁 " + card.unlockCost;
                    if (this.profile.currency < card.unlockCost) btn.disabled = true;
                    btn.addEventListener("click", () => {
                        const result = unlockCard(this.profile, card);
                        if (result.ok) {
                            this.showToast("已解锁 " + card.name, "info");
                            this.sfx.unlock();
                            this.sfx.play("complete");
                        } else {
                            this.showToast(result.reason, "warn");
                        }
                        this.renderGrowthPanel();
                    });
                }
                cell.appendChild(btn);
                this.cardShopEl.appendChild(cell);
            }
        }

        this.heroShopEl.innerHTML = "";
        for (let r = 0; r < this.data.races.length; r += 1) {
            const race = this.data.races[r];
            const heroes = this.data.heroesByRace[race.id] || [];
            if (!heroes.length) continue;
            const group = createNode("div", "cg-growth-hero-group");
            const head = createNode("div", "cg-growth-section");
            head.appendChild(createNode("span", "cg-growth-section-title", race.name));
            head.appendChild(createNode("span", "cg-growth-section-note", heroes.length + " 位英雄 · 点选切换查看"));
            group.appendChild(head);

            let focusHero = null;
            for (let h = 0; h < heroes.length; h += 1) {
                if (heroes[h].id === this.growthHeroView) focusHero = heroes[h];
            }
            if (!focusHero) {
                const picked = this.profile.selectedHero[race.id];
                for (let h = 0; h < heroes.length; h += 1) {
                    if (heroes[h].id === picked) focusHero = heroes[h];
                }
            }
            if (!focusHero) focusHero = heroes[0];

            const rail = createNode("div", "cg-growth-hero-rail");
            for (let h = 0; h < heroes.length; h += 1) {
                const hero = heroes[h];
                const active = hero.id === focusHero.id;
                const onField = this.profile.selectedHero[race.id] === hero.id;
                const chip = createNode("button", "cg-growth-hero-chip" + (active ? " is-active" : ""));
                chip.type = "button";
                chip.setAttribute("data-ui-id", "cg.growth.herochip." + hero.id);
                chip.appendChild(heroPortraitNode(hero, "cg-growth-hero-chip-art"));
                chip.appendChild(createNode("span", "cg-growth-hero-chip-name", hero.name));
                if (onField) chip.appendChild(createNode("span", "cg-growth-hero-chip-tag", "出战中"));
                chip.addEventListener("click", () => {
                    this.growthHeroView = hero.id;
                    this.sfx.unlock();
                    this.sfx.play("build");
                    this.renderGrowthPanel();
                });
                rail.appendChild(chip);
            }
            group.appendChild(rail);

            const actionRow = createNode("div", "cg-growth-section");
            actionRow.appendChild(createNode("span", "cg-growth-section-note", focusHero.name + " · 技能"));
            const pick = createNode("button", "cg-growth-more");
            pick.type = "button";
            pick.setAttribute("data-ui-id", "cg.growth.pick." + focusHero.id);
            if (this.profile.selectedHero[race.id] === focusHero.id) {
                pick.textContent = "出战中";
                pick.disabled = true;
            } else {
                pick.textContent = "设为出场";
                pick.addEventListener("click", () => {
                    selectHero(this.profile, race.id, focusHero.id);
                    if (this.selection.raceId === race.id) {
                        this.selection.heroId = focusHero.id;
                        this.rebuildHeroRows();
                        this.syncMenuSelection();
                    }
                    this.renderGrowthPanel();
                    this.showToast("已选择 " + focusHero.name + " 出场", "info");
                });
            }
            actionRow.appendChild(pick);
            group.appendChild(actionRow);

            const list = createNode("div", "cg-growth-list");
            for (let s = 0; s < focusHero.skills.length; s += 1) {
                const skill = focusHero.skills[s];
                const unlocked = isSkillUnlocked(this.profile, focusHero, skill);
                const level = heroSkillLevel(this.profile, focusHero, skill);
                const cost = heroSkillNextCost(this.profile, meta, focusHero, skill);
                const card = createNode("div", "cg-growth-card" + (cost === null ? " is-max" : ""));
                const top = createNode("div", "cg-growth-card-top");
                top.appendChild(skillIconNode(skill, "cg-growth-skill-icon"));
                const wrap = createNode("div", "cg-growth-card-namewrap");
                wrap.appendChild(createNode("div", "cg-growth-card-name", skill.name));
                if (skill.desc) wrap.appendChild(createNode("div", "cg-growth-card-desc", skill.desc));
                top.appendChild(wrap);
                card.appendChild(top);
                const btn = createNode("button", "cg-growth-buy");
                btn.type = "button";
                btn.setAttribute("data-ui-id", "cg.growth.skill." + focusHero.id + "." + skill.id);
                if (cost === null) {
                    btn.textContent = "Lv." + level + " 已满";
                    btn.disabled = true;
                } else if (!unlocked) {
                    btn.textContent = "解锁 " + cost;
                    if (this.profile.currency < cost) btn.disabled = true;
                } else {
                    btn.textContent = "Lv." + level + " → " + (level + 1) + " · " + cost;
                    if (this.profile.currency < cost) btn.disabled = true;
                }
                if (!btn.disabled) {
                    btn.addEventListener("click", () => {
                        const result = buyHeroSkill(this.profile, meta, focusHero, skill);
                        if (result.ok) {
                            this.showToast(
                                result.unlocked ? "已解锁 " + skill.name : skill.name + " 升至 Lv." + result.level,
                                "info"
                            );
                            this.sfx.unlock();
                            this.sfx.play("complete");
                        } else {
                            this.showToast(result.reason, "warn");
                        }
                        this.rebuildHeroRows();
                        this.syncMenuSelection();
                        this.renderGrowthPanel();
                    });
                }
                card.appendChild(btn);
                list.appendChild(card);
            }
            group.appendChild(list);
            this.heroShopEl.appendChild(group);
        }

        this.renderTaskPanel();
        this.renderStarPanel();
        this.applyGrowthSection();
    }


    renderStarPanel() {
        if (!this.starListEl) return;
        const list = starUpgradeCards(this.data);
        const meta = this.data.meta;
        let maxed = 0;
        this.starListEl.innerHTML = "";
        for (let i = 0; i < list.length; i += 1) {
            const race = list[i].race;
            const card = list[i].card;
            const star = cardStar(this.profile, card.id);
            const cost = cardStarNextCost(this.profile, meta, card.id);
            const locked = !!card.unlockCost && !isCardUnlocked(this.profile, card);
            const bonusStep = star > 0 ? star - 1 : 0;
            if (!cost) maxed += 1;
            const cell = createNode("div", "cg-growth-tile" + (cost ? "" : " is-owned"));
            const art = createNode("div", "cg-growth-tile-art");
            setCardIcon(art, card);
            cell.appendChild(art);
            cell.appendChild(createNode("div", "cg-growth-tile-name", card.name));
            cell.appendChild(
                createNode("div", "cg-growth-tile-stars", "★".repeat(star) + "☆".repeat(Math.max(0, 3 - star)))
            );
            cell.appendChild(createNode("div", "cg-growth-tile-race", race.name));
            const bonusText =
                card.kind === "spell"
                    ? "威力 +" + Math.round(bonusStep * 12) + "%"
                    : "生命 +" + bonusStep * 8 + "% · 建造 -" + bonusStep * 3 + "%";
            cell.appendChild(createNode("div", "cg-growth-tile-bonus", bonusText));
            const btn = createNode("button", "cg-growth-buy");
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.growth.star." + card.id);
            if (locked) {
                btn.textContent = "未解锁";
                btn.disabled = true;
            } else if (!cost) {
                btn.textContent = "满星";
                btn.disabled = true;
            } else {
                btn.textContent = "升星 " + cost;
                if (this.profile.currency < cost) btn.disabled = true;
                btn.addEventListener("click", () => {
                    const result = upgradeCardStar(this.profile, meta, card.id);
                    if (result.ok) {
                        this.showToast(card.name + " 提升到 " + result.star + " 星", "info");
                        this.sfx.unlock();
                        this.sfx.play("complete");
                    } else {
                        this.showToast(result.reason, "warn");
                    }
                    this.renderGrowthPanel();
                    this.updateMenuWallet();
                });
            }
            cell.appendChild(btn);
            this.starListEl.appendChild(cell);
        }
        if (this.starFoldCountEl) setText(this.starFoldCountEl, maxed + "/" + list.length);
    }


    renderTaskPanel() {
        if (this.dailyListEl) {
            const tasks = dailyTaskState(this.profile, this.data.meta);
            let done = 0;
            this.dailyListEl.innerHTML = "";
            for (let i = 0; i < tasks.length; i += 1) {
                const task = tasks[i];
                if (task.done) done += 1;
                this.dailyListEl.appendChild(
                    this.buildGrowthQuest(
                        task.icon,
                        task.name,
                        task.count + "/" + task.goal,
                        task.done ? "已完成" : "进行中",
                        task.done,
                        "战功 +" + task.reward,
                        task.count,
                        task.goal
                    )
                );
            }
            const weekly = weeklyTaskState(this.profile, this.data.meta);
            this.dailyListEl.appendChild(
                this.buildGrowthQuest(
                    weekly.icon,
                    weekly.name,
                    weekly.count + "/" + weekly.goal,
                    weekly.done ? "已完成" : "本周进行中",
                    weekly.done,
                    "战功 +" + weekly.reward,
                    weekly.count,
                    weekly.goal
                )
            );
            if (this.dailyFoldCountEl) setText(this.dailyFoldCountEl, done + "/" + (tasks.length + 1));
        }
        if (this.achListEl) {
            const list = achievementState(this.profile, this.data.meta).slice();
            let unlocked = 0;
            for (let i = 0; i < list.length; i += 1) {
                if (list[i].done) unlocked += 1;
            }
            list.sort(function (a, b) {
                if (a.done === b.done) return 0;
                return a.done ? 1 : -1;
            });
            const limit = this.growthAchAll ? list.length : 8;
            this.achListEl.innerHTML = "";
            for (let i = 0; i < Math.min(limit, list.length); i += 1) {
                const item = list[i];
                const cell = createNode("div", "cg-growth-ach" + (item.done ? " is-done" : ""));
                cell.appendChild(createNode("span", "cg-growth-ach-icon", item.icon || "◇"));
                cell.appendChild(createNode("span", "cg-growth-ach-name", item.name));
                const bar = createNode("div", "cg-growth-bar");
                const fill = createNode("span", "cg-growth-bar-fill");
                fill.style.width = Math.round(Math.min(1, item.value / Math.max(1, item.goal)) * 100) + "%";
                bar.appendChild(fill);
                cell.appendChild(bar);
                cell.appendChild(
                    createNode("span", "cg-growth-ach-num", item.value + "/" + item.goal + " · 战功 +" + item.reward)
                );
                this.achListEl.appendChild(cell);
            }
            if (this.achFoldCountEl) setText(this.achFoldCountEl, unlocked + "/" + list.length + " 已达成");
            if (this.growthAchToggleEl) {
                setText(this.growthAchToggleEl, this.growthAchAll ? "收起" : "展开全部 " + list.length);
            }
        }
    }

    buildGrowthQuest(icon, name, countText, stateText, done, rewardText, value, goal) {
        const row = createNode("div", "cg-growth-quest" + (done ? " is-done" : ""));
        row.appendChild(createNode("span", "cg-growth-quest-icon", icon || "◇"));
        const body = createNode("div", "cg-growth-quest-body");
        body.appendChild(createNode("div", "cg-growth-quest-name", name));
        body.appendChild(createNode("div", "cg-growth-quest-sub", countText + " · " + rewardText));
        const bar = createNode("div", "cg-growth-bar");
        const fill = createNode("span", "cg-growth-bar-fill");
        fill.style.width = Math.round(Math.min(1, (value || 0) / Math.max(1, goal || 1)) * 100) + "%";
        bar.appendChild(fill);
        body.appendChild(bar);
        row.appendChild(body);
        row.appendChild(createNode("span", "cg-growth-quest-state", stateText));
        return row;
    }


    startBattle(args) {
        if (!this.state || !this.state.is("menu")) return false;
        const payload = args || {};
        if (payload.raceId && this.data.racesById[payload.raceId]) {
            this.selection.raceId = payload.raceId;
            this.selection.heroId = getSelectedHeroId(this.profile, this.data, payload.raceId);
            this.rebuildHeroRows();
        }
        if (payload.mapId && this.data.mapsById[payload.mapId]) this.selection.mapId = payload.mapId;
        if (payload.enemyRaceId && this.data.racesById[payload.enemyRaceId]) {
            this.selection.enemyRaceId = payload.enemyRaceId;
        }
        if (payload.difficultyId) this.selection.difficultyId = payload.difficultyId;
        if (payload.heroId && this.data.heroesById[payload.heroId]) {
            this.selection.heroId = payload.heroId;
            selectHero(this.profile, this.selection.raceId, payload.heroId);
        }
        if (payload.mode === "campaign") {
            this.startCampaignAt(payload.level || this.profile.campaign.unlocked);
            return true;
        }
        this.startNormalBattle();
        return true;
    }

    startNormalBattle() {
        if (!this.state || !this.state.is("menu")) return;
        this.selection.mode = "normal";
        this.campaignRun = null;
        this.syncMenuSelection();
        this.sfx.unlock();
        this.events.emit("ui:startMatch", {
            mode: "normal",
            raceId: this.selection.raceId,
            mapId: this.selection.mapId,
            difficultyId: this.selection.difficultyId,
            enemyRaceId: this.selection.enemyRaceId,
            heroId: this.selection.heroId,
        });
    }

    getCampaignBuffsNeeded() {
        return buffsNeededForLevel(this.campaignStartLevel || 1);
    }

    startCampaignAt(level) {
        if (!this.state || !this.state.is("menu")) return;
        const unlocked = this.profile.campaign.unlocked;
        const lv = Math.max(1, Math.min(unlocked, Math.floor(level || 1)));
        this.selection.mode = "campaign";
        this.campaignStartLevel = lv;
        this.campaignRun = {
            level: lv,
            startLevel: lv,
            buffs: [],
            raceId: this.selection.raceId,
            heroId: this.selection.heroId,
        };
        const needed = buffsNeededForLevel(lv);
        this.sfx.unlock();
        this.pickBuffs(needed, (buffs) => {
            this.campaignRun.buffs = buffs;
            this.startCampaignBattle();
        });
    }

    startCampaignBattle() {
        if (!this.campaignRun) return;
        this.events.emit("ui:startMatch", {
            mode: "campaign",
            level: this.campaignRun.level,
            raceId: this.campaignRun.raceId,
            heroId: this.campaignRun.heroId,
            buffs: this.campaignRun.buffs.slice(),
        });
    }

    nextCampaignLevel() {
        const world = this.store ? this.store.get() : null;
        if (!world || !world.campaign || !world.result || !world.result.victory) return;
        const next = world.campaign.level + 1;
        const prevBuffs = (world.campaign.buffs || []).slice();
        const target = buffsNeededForLevel(next);
        const need = Math.max(0, target - prevBuffs.length);
        this.campaignRun = {
            level: next,
            startLevel: world.campaign.level,
            buffs: prevBuffs,
            raceId: world.config ? world.config.raceId : this.selection.raceId,
            heroId: world.config ? world.config.heroId : this.selection.heroId,
        };
        this.pickBuffs(need, (extra) => {
            this.campaignRun.buffs = prevBuffs.concat(extra);
            this.startCampaignBattle();
        });
    }

    pickBuffs(count, done) {
        const picked = [];
        if (count <= 0) {
            done(picked);
            return;
        }
        const round = () => {
            const choices = rollBuffChoices(this.data.campaign, 4);
            if (!choices.length) {
                this.hideBuffPicker();
                done(picked);
                return;
            }
            this.showBuffPicker(choices, picked.length + 1, count, (buff) => {
                picked.push(buff.id);
                if (picked.length < count) round();
                else {
                    this.hideBuffPicker();
                    done(picked);
                }
            });
        };
        round();
    }

    buildDeckPicker() {
        const overlay = createNode("div", "cg-overlay");
        overlay.setAttribute("data-ui-id", "cg.deck");
        const panel = createNode("div", "cg-panel cg-deck-panel");
        const title = createNode("h2", "cg-panel-title", "编成卡组");
        this.deckSubEl = createNode("p", "cg-panel-sub", "");
        this.deckSlotsEl = createNode("div", "cg-deck-slots");
        this.deckGridEl = createNode("div", "cg-deck-grid");
        this.deckHintEl = createNode("div", "cg-deck-hint", "");
        const closeBtn = createNode("button", "cg-btn cg-btn-ghost", "完成编成");
        closeBtn.type = "button";
        closeBtn.setAttribute("data-ui-id", "cg.deck.close");
        closeBtn.addEventListener("click", () => this.closeDeckPicker());
        panel.appendChild(title);
        panel.appendChild(this.deckSubEl);
        panel.appendChild(this.deckSlotsEl);
        panel.appendChild(this.deckGridEl);
        panel.appendChild(this.deckHintEl);
        panel.appendChild(closeBtn);
        overlay.appendChild(panel);
        this.root.appendChild(overlay);
        this.deckOverlay = overlay;
        this.deckRaceId = "";
        this.deckSlotId = "A";
        this.deckDraft = [];
    }

    openDeckPicker(raceId) {
        const race = this.data.racesById[raceId] || this.data.races[0];
        if (!race || !this.deckOverlay) return;
        this.deckRaceId = race.id;
        this.deckSlotId = deckSlot(this.profile, race.id);
        this.deckDraft = deckIds(this.profile, race, this.deckSlotId);
        this.renderDeckPicker();
        this.deckOverlay.classList.add("is-visible");
        this.sfx.unlock();
        this.sfx.play("build");
    }

    closeDeckPicker() {
        if (this.deckOverlay) this.deckOverlay.classList.remove("is-visible");
        this.syncMenuSelection();
    }

    findCardInRace(race, cardId) {
        if (!race || !race.cards) return null;
        for (let i = 0; i < race.cards.length; i += 1) {
            if (race.cards[i].id === cardId) return race.cards[i];
        }
        return null;
    }

    countDeckKinds(race, ids) {
        const kinds = { income: 0, producer: 0, tower: 0, support: 0 };
        for (let i = 0; i < ids.length; i += 1) {
            const card = this.findCardInRace(race, ids[i]);
            if (card && kinds[card.kind] != null) kinds[card.kind] += 1;
        }
        return kinds;
    }

    toggleDeckCard(card) {
        const race = this.data.racesById[this.deckRaceId];
        if (!race) return;
        const limit = deckSizeLimit(this.profile, race);
        const ids = this.deckDraft.slice();
        const index = ids.indexOf(card.id);
        if (index >= 0) {
            const next = [];
            for (let i = 0; i < ids.length; i += 1) {
                if (ids[i] !== card.id) next.push(ids[i]);
            }
            if (limit >= 5) {
                const kinds = this.countDeckKinds(race, next);
                if (!kinds.income) {
                    this.showToast("至少保留 1 张经济卡，否则后手没有收入", "warn");
                    return;
                }
                if (!kinds.producer) {
                    this.showToast("至少保留 1 张兵营卡，否则无法出兵", "warn");
                    return;
                }
            }
            this.deckDraft = next;
        } else {
            if (ids.length >= limit) {
                this.showToast("最多选 " + limit + " 张，先取消一张", "warn");
                return;
            }
            ids.push(card.id);
            this.deckDraft = ids;
        }
        setDeck(this.profile, race.id, this.deckSlotId, this.deckDraft);
        this.renderDeckPicker();
        this.sfx.unlock();
        this.sfx.play("build");
    }

    renderDeckPicker() {
        if (!this.deckOverlay) return;
        const race = this.data.racesById[this.deckRaceId];
        if (!race) return;
        const limit = deckSizeLimit(this.profile, race);
        setText(
            this.deckSubEl,
            race.name + " · 从 " + race.cards.length + " 张卡里选 " + limit + " 张进入手牌池"
        );
        this.deckSlotsEl.innerHTML = "";
        const slots = ["A", "B"];
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            const btn = createNode("button", "cg-deck-slot" + (slot === this.deckSlotId ? " is-selected" : ""), "配置 " + slot);
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.deck.slot." + slot);
            btn.addEventListener("click", () => {
                setDeckSlot(this.profile, race.id, slot);
                this.deckSlotId = slot;
                this.deckDraft = deckIds(this.profile, race, slot);
                this.renderDeckPicker();
            });
            this.deckSlotsEl.appendChild(btn);
        }
        this.deckGridEl.innerHTML = "";
        for (let i = 0; i < race.cards.length; i += 1) {
            const card = race.cards[i];
            const locked = !!card.unlockCost && !isCardUnlocked(this.profile, card);
            const picked = this.deckDraft.indexOf(card.id) >= 0;
            const btn = createNode(
                "button",
                "cg-deck-card" + (picked ? " is-picked" : "") + (locked ? " is-locked" : "")
            );
            btn.type = "button";
            btn.setAttribute("data-ui-id", "cg.deck.card." + card.id);
            btn.appendChild(createNode("span", "cg-deck-kind", KIND_LABEL[card.kind] || "其他"));
            btn.appendChild(createNode("span", "cg-deck-name", card.name));
            btn.appendChild(createNode("span", "cg-deck-cost", locked ? "未解锁" : card.cost + " 金"));
            if (!locked) {
                btn.addEventListener("click", () => this.toggleDeckCard(card));
            } else {
                btn.addEventListener("click", () => {
                    this.showToast(card.name + " 尚未解锁 · 到成长面板的卡牌商店购买", "warn");
                });
            }
            this.deckGridEl.appendChild(btn);
        }
        const kinds = this.countDeckKinds(race, this.deckDraft);
        let hint = "已选 " + this.deckDraft.length + "/" + limit;
        if (limit >= 5) hint += " · 至少 1 张经济卡 + 1 张兵营卡";
        if (limit >= 5 && !kinds.income) hint += " · 缺少经济卡";
        else if (limit >= 5 && !kinds.producer) hint += " · 缺少兵营卡";
        else if (this.deckDraft.length < limit) hint += " · 还差 " + (limit - this.deckDraft.length) + " 张";
        else hint += " · 已就绪";
        setText(this.deckHintEl, hint);
    }

    buildBuffPicker() {
        const overlay = createNode("div", "cg-overlay");
        overlay.setAttribute("data-ui-id", "cg.buff");
        const panel = createNode("div", "cg-panel cg-buff-panel");
        this.buffTitleEl = createNode("h2", "cg-panel-title", "阶段增益");
        this.buffSubEl = createNode("p", "cg-panel-sub", "4 选 1 · 本轮推进有效");
        this.buffCardsEl = createNode("div", "cg-buff-cards");
        panel.appendChild(this.buffTitleEl);
        panel.appendChild(this.buffSubEl);
        panel.appendChild(this.buffCardsEl);
        overlay.appendChild(panel);
        this.root.appendChild(overlay);
        this.buffOverlay = overlay;
    }

    showBuffPicker(choices, index, total, onPick) {
        if (!this.buffOverlay) return;
        setText(this.buffTitleEl, "阶段增益 · 4 选 1");
        setText(this.buffSubEl, "选择第 " + index + " / " + total + " 个增益 · 仅本轮推进有效");
        this.buffCardsEl.innerHTML = "";
        for (let i = 0; i < choices.length; i += 1) {
            const buff = choices[i];
            const card = createNode("button", "cg-buff-card");
            card.type = "button";
            card.setAttribute("data-ui-id", "cg.buff.choice." + i);
            card.appendChild(createNode("div", "cg-buff-icon", buff.icon || "✦"));
            card.appendChild(createNode("div", "cg-buff-name", buff.name));
            card.appendChild(createNode("div", "cg-buff-desc", buff.desc || ""));
            card.addEventListener("click", () => onPick(buff));
            this.buffCardsEl.appendChild(card);
        }
        this.buffOverlay.classList.add("is-visible");
    }

    hideBuffPicker() {
        if (this.buffOverlay) this.buffOverlay.classList.remove("is-visible");
    }

    buildTutorial() {
        const overlay = createNode("div", "cg-coach");
        overlay.setAttribute("data-ui-id", "cg.tutorial");
        this.tutorialBlockers = {
            top: createNode("div", "cg-coach-block"),
            bottom: createNode("div", "cg-coach-block"),
            left: createNode("div", "cg-coach-block"),
            right: createNode("div", "cg-coach-block"),
        };
        this.tutorialRing = createNode("div", "cg-coach-ring");
        const bubble = createNode("div", "cg-coach-bubble");
        this.tutorialTitleEl = createNode("div", "cg-coach-title", "");
        this.tutorialTextEl = createNode("div", "cg-coach-text", "");
        this.tutorialHintEl = createNode("div", "cg-coach-hint", "");
        this.tutorialSkipBtn = createNode("button", "cg-coach-skip", "跳过引导");
        this.tutorialSkipBtn.type = "button";
        this.tutorialSkipBtn.setAttribute("data-ui-id", "cg.tutorial.skip");
        bubble.appendChild(this.tutorialTitleEl);
        bubble.appendChild(this.tutorialTextEl);
        bubble.appendChild(this.tutorialHintEl);
        bubble.appendChild(this.tutorialSkipBtn);
        overlay.appendChild(this.tutorialBlockers.top);
        overlay.appendChild(this.tutorialBlockers.bottom);
        overlay.appendChild(this.tutorialBlockers.left);
        overlay.appendChild(this.tutorialBlockers.right);
        overlay.appendChild(this.tutorialRing);
        overlay.appendChild(bubble);
        this.root.appendChild(overlay);
        this.tutorialOverlay = overlay;
        this.tutorialBubble = bubble;
        this.tutorialActive = false;
        this.tutorialStep = 0;
        this.tutorialRenderToken = 0;
        this.tutorialBuildingBase = 0;
        this.tutorialHeroStart = null;
        this.tutorialSteps = [
            {
                title: "先开始一局",
                text: "点击高亮的「开始战斗」，我们边打边学。",
                hint: "完成高亮操作后自动继续",
            },
            {
                title: "拖卡建造",
                text: "按住底部的卡牌，拖到左侧蓝色棋盘格后松开。",
                hint: "放置任意一张建筑卡即可",
            },
            {
                title: "接管英雄",
                text: "点击高亮的英雄头像，接管本局英雄。",
                hint: "英雄登场后头像会亮起",
            },
            {
                title: "拖动战场移动英雄",
                text: "按住战场任意位置拖动，英雄会朝拖动方向移动。",
                hint: "移动一小段距离即可完成引导",
            },
        ];
        for (const key in this.tutorialBlockers) {
            this.tutorialBlockers[key].addEventListener("click", (event) => {
                event.stopPropagation();
                if (this.tutorialActive) this.showToast("先完成高亮处的操作", "info");
            });
        }
        this.tutorialSkipBtn.addEventListener("click", () => this.finishTutorial(false, true));
    }

    startTutorial() {
        if (!this.tutorialOverlay) return;
        const inBattle = !!(this.state && this.state.is("playing"));
        this.tutorialActive = true;
        this.tutorialStep = inBattle ? 1 : 0;
        this.tutorialBuildingBase = inBattle ? this.countPlayerBuildings() : 0;
        this.tutorialHeroStart = null;
        this.tutorialOverlay.classList.add("is-visible");
        this.tutorialOverlay.setAttribute("data-step", String(this.tutorialStep));
        this.renderTutorialStep();
        const token = ++this.tutorialRenderToken;
        window.setTimeout(() => {
            if (this.tutorialActive && token === this.tutorialRenderToken) this.positionTutorial();
        }, 160);
        window.setTimeout(() => {
            if (this.tutorialActive && token === this.tutorialRenderToken) this.positionTutorial();
        }, 420);
    }

    setTutorialStep(step) {
        if (!this.tutorialActive) return;
        this.tutorialStep = step;
        this.tutorialOverlay.setAttribute("data-step", String(step));
        if (step === 1) this.tutorialBuildingBase = this.countPlayerBuildings();
        this.renderTutorialStep();
    }

    countPlayerBuildings() {
        const world = this.store ? this.store.get() : null;
        if (!world) return 0;
        let count = 0;
        for (let i = 0; i < world.buildings.length; i += 1) {
            if (!world.buildings[i].dead && world.buildings[i].team === "player") count += 1;
        }
        return count;
    }

    renderTutorialStep() {
        const step = this.tutorialSteps[this.tutorialStep] || this.tutorialSteps[0];
        setText(this.tutorialTitleEl, step.title);
        setText(this.tutorialTextEl, step.text);
        setText(
            this.tutorialHintEl,
            "第 " + (this.tutorialStep + 1) + " / " + this.tutorialSteps.length + " 步 · " + step.hint
        );
        this.positionTutorial();
    }

    tutorialTargetRect() {
        const rectOf = (el) => {
            if (!el) return null;
            const rect = el.getBoundingClientRect();
            return rect.width > 1 && rect.height > 1 ? rect : null;
        };
        if (this.tutorialStep === 0) {
            return rectOf(this.startBtn || this.root.querySelector('[data-ui-id="cg.menu.start"]'));
        }
        if (this.tutorialStep === 1) {
            const stage = rectOf(this.stage);
            const hand = rectOf(this.handEl);
            if (stage && hand) {
                const left = Math.min(stage.left, hand.left);
                const top = Math.min(stage.top, hand.top);
                const right = Math.max(stage.right, hand.right);
                const bottom = Math.max(stage.bottom, hand.bottom);
                return { left: left, top: top, right: right, bottom: bottom, width: right - left, height: bottom - top };
            }
            return stage || hand;
        }
        if (this.tutorialStep === 2) {
            return rectOf(this.heroAvatarBtn || this.root.querySelector('[data-ui-id="cg.hero.avatar"]'));
        }
        return rectOf(this.stage);
    }

    positionTutorial() {
        if (!this.tutorialActive || !this.tutorialOverlay) return;
        const rootRect = this.root.getBoundingClientRect();
        const target = this.tutorialTargetRect();
        if (!target) return;
        const pad = 8;
        const hole = {
            left: Math.max(0, target.left - rootRect.left - pad),
            top: Math.max(0, target.top - rootRect.top - pad),
            right: Math.min(rootRect.width, target.right - rootRect.left + pad),
            bottom: Math.min(rootRect.height, target.bottom - rootRect.top + pad),
        };
        const width = Math.max(20, hole.right - hole.left);
        const height = Math.max(20, hole.bottom - hole.top);
        const ring = this.tutorialRing;
        ring.style.left = hole.left + "px";
        ring.style.top = hole.top + "px";
        ring.style.width = width + "px";
        ring.style.height = height + "px";

        const rootW = rootRect.width;
        const rootH = rootRect.height;
        this.tutorialBlockers.top.style.cssText =
            "left:0;top:0;width:" + rootW + "px;height:" + hole.top + "px;";
        this.tutorialBlockers.bottom.style.cssText =
            "left:0;top:" + hole.bottom + "px;width:" + rootW + "px;height:" + Math.max(0, rootH - hole.bottom) + "px;";
        this.tutorialBlockers.left.style.cssText =
            "left:0;top:" + hole.top + "px;width:" + hole.left + "px;height:" + height + "px;";
        this.tutorialBlockers.right.style.cssText =
            "left:" + hole.right + "px;top:" + hole.top + "px;width:" + Math.max(0, rootW - hole.right) + "px;height:" + height + "px;";

        const bubble = this.tutorialBubble;
        const bubbleW = bubble.offsetWidth || Math.min(320, rootW - 24);
        const bubbleH = bubble.offsetHeight || 120;
        let bubbleTop;
        if (this.tutorialStep === 1 || this.tutorialStep === 3) {
            bubbleTop = Math.max(8, hole.top - bubbleH - 10);
        } else {
            bubbleTop = hole.top > bubbleH + 24 ? hole.top - bubbleH - 12 : hole.bottom + 12;
        }
        bubbleTop = Math.max(8, Math.min(bubbleTop, rootH - bubbleH - 8));
        let bubbleLeft = hole.left + width / 2 - bubbleW / 2;
        bubbleLeft = Math.max(12, Math.min(bubbleLeft, rootW - bubbleW - 12));
        bubble.style.left = bubbleLeft + "px";
        bubble.style.top = bubbleTop + "px";
    }

    updateTutorialProgress() {
        if (!this.tutorialActive) return;
        const world = this.store ? this.store.get() : null;
        if (!world || !world.active) return;
        if (this.tutorialStep === 1) {
            if (this.countPlayerBuildings() > (this.tutorialBuildingBase || 0)) this.setTutorialStep(2);
            return;
        }
        if (this.tutorialStep === 2) {
            if (world.heroMode && world.heroState && world.heroState.alive) {
                const hero = this.findHeroUnit(world);
                this.tutorialHeroStart = hero ? { x: hero.x, y: hero.y } : null;
                this.setTutorialStep(3);
            }
            return;
        }
        if (this.tutorialStep === 3) {
            if (!world.heroMode) {
                this.setTutorialStep(2);
                return;
            }
            const hero = this.findHeroUnit(world);
            if (hero && this.tutorialHeroStart) {
                const dx = hero.x - this.tutorialHeroStart.x;
                const dy = hero.y - this.tutorialHeroStart.y;
                if (Math.abs(dx) + Math.abs(dy) > 24) this.finishTutorial(false);
            }
        }
    }

    findHeroUnit(world) {
        for (let i = 0; i < world.units.length; i += 1) {
            const unit = world.units[i];
            if (unit.isHero && !unit.dead) return unit;
        }
        return null;
    }

    openTutorial() {
        this.startTutorial();
    }

    advanceTutorial() {
        this.finishTutorial(false);
    }

    finishTutorial(startBattle, skipped) {
        const wasActive = this.tutorialActive;
        this.tutorialActive = false;
        if (this.tutorialOverlay) this.tutorialOverlay.classList.remove("is-visible");
        markTutorialDone(this.profile);
        if (wasActive) this.showToast(skipped ? "已跳过引导" : "引导完成，去摧毁敌方城堡吧！", "info");
        if (startBattle && this.state && this.state.is("menu")) {
            this.selection.raceId = "human";
            this.selection.enemyRaceId = "orc";
            this.selection.difficultyId = "veteran";
            this.selection.mapId = this.data.maps[0].id;
            this.selection.heroId = getSelectedHeroId(this.profile, this.data, "human");
            this.rebuildHeroRows();
            this.syncMenuSelection();
            this.startNormalBattle();
        }
    }

    teardown() {
        if (this.bgm) this.bgm.dispose();
        if (this.toastTimer) window.clearTimeout(this.toastTimer);
        if (this.hintTimer) window.clearTimeout(this.hintTimer);
        if (this.resizeTimer) window.clearTimeout(this.resizeTimer);
        for (let i = 0; i < this.disposers.length; i += 1) {
            try {
                this.disposers[i]();
            } catch (error) {
                // 忽略清理异常
            }
        }
        this.disposers = [];
        for (let i = 0; i < this.domListeners.length; i += 1) {
            const item = this.domListeners[i];
            item.target.removeEventListener(item.event, item.handler, item.options);
        }
        this.domListeners = [];
        window.removeEventListener("pointermove", this.windowMoveHandler, { passive: false });
        window.removeEventListener("pointerup", this.windowUpHandler);
        window.removeEventListener("pointercancel", this.windowCancelHandler);
        window.removeEventListener("blur", this.windowCancelHandler);
        document.removeEventListener("visibilitychange", this.windowCancelHandler);
        window.removeEventListener("resize", this.resizeHandler);
        window.removeEventListener("orientationchange", this.resizeHandler);
        if (window.visualViewport && window.visualViewport.removeEventListener) {
            window.visualViewport.removeEventListener("resize", this.resizeHandler);
        }
        if (this.pointerDot && this.pointerDot.parentNode) {
            this.pointerDot.parentNode.removeChild(this.pointerDot);
        }
        this.pointerDot = null;
        if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    }
}
