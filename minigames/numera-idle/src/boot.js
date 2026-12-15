/**
 * 启动入口：组装 GameApp / IdleSystem / UiRoot，进入 playing。
 */
import { GameApp } from "./core/gameApp.js";
import { IdleSystem } from "./systems/IdleSystem.js";
import { UiRoot } from "./ui/UiRoot.js";
import { DomRenderer } from "./render/domRenderer.js";
import { freshSave } from "./core/state.js";
import { track } from "./core/platform.js";

const host = document.getElementById("app");
const fallback = document.getElementById("boot-fallback");
if (fallback) fallback.remove();

const ui = new UiRoot();
const renderer = new DomRenderer(ui);
const app = new GameApp({ host, initialWorld: { save: freshSave() }, renderer });
const idle = new IdleSystem();
app.addSystem(idle);

ui.bind(app.store, app.events);

app.start().then(() => {
  app.state.setState("playing");
  // 调试入口：?world=bakery&gems=9999 直接切世界（仅本地测试用）
  const params = new URLSearchParams(location.search);
  const debugWorld = params.get("world");
  if (debugWorld) {
    app.store.mutate((d) => {
      d.save.gems = Number(params.get("gems")) || 9999;
      if (!d.save.unlockedWorlds.includes(debugWorld)) d.save.unlockedWorlds.push(debugWorld);
      d.save.activeWorld = debugWorld;
    });
    app.events.emit("world:equip", { id: debugWorld });
  }
  track("game_boot", { world: app.store.get().save.activeWorld });
  console.info("[万象数核] 已启动");
}).catch((err) => {
  console.error("[万象数核] 启动失败", err);
  const div = document.createElement("div");
  div.style.cssText = "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#f26d6d;padding:24px;text-align:center";
  div.textContent = "启动失败：" + (err?.message || err);
  host.append(div);
});

window.__NUMERA_READY__ = app;
