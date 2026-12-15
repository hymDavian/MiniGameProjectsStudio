// APM 监控必须最先导入：抢在游戏引擎与业务逻辑之前启动错误/崩溃/性能采集。
import { trackStage } from "./runtime/apm.js";
import gameConfig from "./config/game.js";
import { registerAssetsFromManifest } from "./utils/registerManifestAssets.js";
import { assetsReady } from "./utils/renderAsset.js";
import { preloadArtAssets } from "./render/artAssets.js";
import { markSelfTestReady, failSelfTestReady } from "./runtime/selfTestRuntime.js";
import { GameApp } from "./core/gameApp.js";
import { Canvas2dRendererAdapter } from "./adapters/canvas2dRendererAdapter.js";
import { BattleSystem, createMenuWorld } from "./systems/battleSystem.js";
import { createBattleRenderer } from "./render/drawBattlefield.js";
import { GameScreen } from "./ui/game/gameScreen.js";
import { loadGameData } from "./data/gameData.js";
import { initCloudSave } from "./services/cloudSave.js";

const rawGameName = gameConfig.gameplay && gameConfig.gameplay.gameName;
const gameName = typeof rawGameName === "string"
    ? rawGameName
    : (rawGameName && rawGameName.value) || "城堡争锋";
document.title = gameName;

trackStage("boot");
void registerAssetsFromManifest();
void assetsReady.then(() => {
    preloadArtAssets();
    console.info("[游戏] 资源清单已注册");
});

function showBootError(message) {
    const host = document.getElementById("app");
    if (!host) return;
    host.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.style.cssText =
        "position:absolute;top:0;right:0;bottom:0;left:0;display:flex;flex-direction:column;" +
        "align-items:center;justify-content:center;padding:32px;background:#0b0e15;color:#f3ead8;" +
        "font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;text-align:center;";
    const title = document.createElement("div");
    title.textContent = "城堡之门暂时打不开";
    title.style.cssText = "font-size:20px;font-weight:700;color:#ffe29a;margin-bottom:10px;";
    const desc = document.createElement("div");
    desc.textContent = message || "游戏数据加载失败，请稍后重试。";
    desc.style.cssText = "font-size:13px;line-height:1.7;color:#b9ad97;max-width:320px;";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "重新加载";
    retry.style.cssText =
        "margin-top:20px;min-width:150px;min-height:44px;border-radius:12px;border:1px solid #ffe0a0;" +
        "background:linear-gradient(180deg,#ffe6a6,#d8a84e);color:#3a2708;font-size:15px;font-weight:700;";
    retry.addEventListener("click", function () {
        window.location.reload();
    });
    wrap.appendChild(title);
    wrap.appendChild(desc);
    wrap.appendChild(retry);
    host.appendChild(wrap);
}

async function bootGame() {
    window.__cgReady = false;
    const data = await loadGameData();
    const screen = new GameScreen({ data });
    const renderer = new Canvas2dRendererAdapter(createBattleRenderer());
    const app = new GameApp({
        host: screen.stage,
        initialWorld: createMenuWorld(data),
        renderer: renderer,
    });
    const battle = new BattleSystem({ data: data });
    app.addSystem(battle);
    await app.start();
    screen.bind({ app: app, store: app.store, events: app.events });
    app.state.setState("menu");
    screen.syncLayout();
    screen.updateHud();

    markSelfTestReady({ app: app, screen: screen, battle: battle });

    void initCloudSave();

    window.addEventListener("pagehide", function () {
        try {
            app.destroy();
        } catch (error) {
            // 页面退出阶段忽略清理异常
        }
    });

    window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
            window.__cgReady = true;
            trackStage("game_ready");
        });
    });
}

bootGame().catch(function (error) {
    console.error("[游戏] 启动失败", error);
    failSelfTestReady(error);
    showBootError("游戏数据加载失败，请检查网络后重试。");
});
