/**
 * GameApp：统一入口与唯一主循环。
 * - 持有 store / events / state / renderer / systems。
 * - 唯一 rAF：驱动 systems.update 与 renderer.render；系统与 UI 禁止另起循环。
 * - hidden / 预览暂停时冻结更新；恢复时重置帧间隔。
 */
import { EventBus } from "./eventBus.js";
import { StateMachine } from "./stateMachine.js";
import { Store } from "./store.js";

export class GameApp {
  constructor(options) {
    this.host = options.host;
    this.store = new Store(options.initialWorld || {});
    this.events = new EventBus();
    this.state = new StateMachine("loading");
    this.renderer = options.renderer;
    this.systems = [];
    this.frameListeners = [];
    this.rafId = 0;
    this.lastTs = 0;
    this.running = false;
    this.runtimeActive = true;

    this.onResize = () => this.renderer.resize(this.host.clientWidth, this.host.clientHeight);
    this.onVisibility = () => {
      this.lastTs = 0;
      if (typeof document !== "undefined" && document.hidden) this.stopFrame();
      else this.scheduleFrame();
    };
    this.onRuntimeLifecycle = (event) => {
      const p = event.data;
      if (!p || p.type !== "pm-preview-runtime-lifecycle" || p.version !== 1) return;
      this.runtimeActive = p.active !== false;
      this.lastTs = 0;
      if (this.runtimeActive) this.scheduleFrame(); else this.stopFrame();
    };
    this.loop = (ts) => {
      this.rafId = 0;
      if (!this.running || !this.runtimeActive) return;
      if (typeof document !== "undefined" && document.hidden) { this.lastTs = 0; return; }
      const deltaMs = this.lastTs === 0 ? 16 : Math.min(ts - this.lastTs, 100);
      this.lastTs = ts;
      if (this.state.is("playing")) {
        for (const sys of this.systems) {
          try { sys.update(deltaMs); } catch (err) { console.error(`[game] 系统 ${sys.id} 异常`, err); }
        }
      }
      this.renderer.render(this.store.get(), deltaMs);
      for (const l of this.frameListeners) { try { l(deltaMs, ts); } catch (e) { console.error("[game] 帧回调异常", e); } }
      this.scheduleFrame();
    };
  }

  addSystem(system) { this.systems.push(system); return this; }
  addFrameListener(fn) { this.frameListeners.push(fn); return () => { const i = this.frameListeners.indexOf(fn); if (i >= 0) this.frameListeners.splice(i, 1); }; }

  scheduleFrame() {
    if (!this.running || !this.runtimeActive || this.rafId) return;
    if (typeof document !== "undefined" && document.hidden) return;
    this.rafId = window.requestAnimationFrame(this.loop);
  }
  stopFrame() {
    if (!this.rafId) return;
    window.cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  async start() {
    if (this.running) return;
    this.running = true;
    await this.renderer.init(this.host);
    const ctx = { store: this.store, events: this.events, state: this.state };
    for (const sys of this.systems) sys.init(ctx);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("orientationchange", this.onResize);
    window.addEventListener("message", this.onRuntimeLifecycle);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.onResize();
    this.lastTs = 0;
    this.scheduleFrame();
  }

  destroy() {
    if (!this.running) return;
    this.running = false;
    this.stopFrame();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("orientationchange", this.onResize);
    window.removeEventListener("message", this.onRuntimeLifecycle);
    document.removeEventListener("visibilitychange", this.onVisibility);
    for (const sys of this.systems) { try { sys.teardown(); } catch (e) { console.error(`[game] ${sys.id} teardown`, e); } }
    this.systems = [];
    this.events.clear();
    this.renderer.dispose();
  }
}
