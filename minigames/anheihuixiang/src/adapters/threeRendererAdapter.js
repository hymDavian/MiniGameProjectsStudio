/**
 * Three.js 渲染适配器。
 * 保留平台约定的 init/render/resize/dispose 形状；WebGL 不可用时降级回 Canvas 2D。
 */
import { Canvas2dRendererAdapter } from './canvas2dRendererAdapter.js';
import { ThreeWorldRenderer } from '../game/renderer3d.js';
import { MAP_W, MAP_H, TILE } from '../game/dungeon.js';

export class ThreeRendererAdapter {
    constructor(drawWorldFallback) {
        this.canvas = null;
        this.overlay = null;
        this.impl = null;
        this.fallback = null;
        this.width = 0;
        this.height = 0;
        this.topInsetPx = 100;
        this.drawWorldFallback = drawWorldFallback;
        this.disposed = false;
        this.frameWaiters = new Set();
        // Canvas 回退也只在实际 drawWorld 完成后登记帧事实。
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        this.hasRenderedCamp = false;
    }

    async init(host) {
        const canvas = document.createElement('canvas');
        canvas.style.display = 'block';
        canvas.style.position = 'absolute';
        canvas.style.inset = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.zIndex = '0';
        host.appendChild(canvas);
        this.canvas = canvas;

        const overlay = document.createElement('canvas');
        overlay.style.display = 'block';
        overlay.style.position = 'absolute';
        overlay.style.inset = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.zIndex = '0';
        overlay.style.pointerEvents = 'none';
        host.appendChild(overlay);
        this.overlay = overlay;

        try {
            this.impl = new ThreeWorldRenderer(canvas, overlay);
        } catch (error) {
            console.error('[game] 3D 渲染初始化失败，降级到 Canvas 2D', error);
            try {
                host.removeChild(canvas);
                host.removeChild(overlay);
            } catch (e) {
                // 节点可能已被移除
            }
            this.canvas = null;
            this.overlay = null;
            this.fallback = new Canvas2dRendererAdapter(this.drawWorldFallback);
            await this.fallback.init(host);
            this.canvas = this.fallback.canvas;
        }
        this.syncTopInset();
    }

    syncTopInset() {
        try {
            const rootStyle = getComputedStyle(document.documentElement);
            const header = parseFloat(rootStyle.getPropertyValue('--pm-header-top')) || 55;
            const safe = parseFloat(rootStyle.getPropertyValue('--pm-safe-top')) || 45;
            this.topInsetPx = header + safe;
        } catch (e) {
            this.topInsetPx = 100;
        }
    }

    /**
     * 等待菜单（run=null）或指定 run 的真实完成帧；已有有效帧时直接兑现。
     * 返回 { run, renderer: 'webgl'|'canvas2d', fallback, modelFallback }。
     * fallback 表示 Canvas 降级或英雄程序化回退；modelFallback 仅表示后者。
     * 每次调用最多等待 30 秒；渲染异常、超时及 dispose 均 reject。
     */
    whenFrameReady(run = null) {
        return new Promise((resolve, reject) => {
            if (this.disposed) {
                reject(new Error('渲染器已销毁，无法等待画面就绪'));
                return;
            }
            const ready = this.frameReadyResult(run);
            if (ready) {
                resolve(ready);
                return;
            }
            const waiter = { run, resolve, reject, timer: null };
            waiter.timer = setTimeout(() => {
                this.frameWaiters.delete(waiter);
                reject(new Error(run === 'camp'
                    ? '等待营地首帧超时（30 秒），画面尚未就绪'
                    : run === null
                        ? '等待菜单首帧超时（30 秒），画面尚未就绪'
                        : '等待本局首帧超时（30 秒），模型或画面尚未就绪'));
            }, 30000);
            this.frameWaiters.add(waiter);
        });
    }

    frameReadyResult(run) {
        if (this.disposed || !this.canvas || this.canvas.width <= 0 || this.canvas.height <= 0
            || this.width <= 0 || this.height <= 0) return null;
        const facts = this.impl || this;
        if (this.fallback) {
            const ctx = this.fallback.ctx;
            if (!ctx || (typeof ctx.isContextLost === 'function' && ctx.isContextLost())) return null;
        } else {
            if (!this.impl || this.impl.contextLost || this.impl.renderer.getContext().isContextLost()) return null;
        }
        if (run === 'camp') {
            if (!this.hasRenderedCamp) return null;
            if (this.impl) {
                if (!this.impl.hasRenderedCamp) return null;
                // 与地牢一致：等真实英雄模型挂载或明确回退后再判定首帧。
                if (this.impl.campHeroParts?.modelSettled !== true) return null;
            }
            return {
                camp: true,
                renderer: this.fallback ? 'canvas2d' : 'webgl',
                fallback: !!this.fallback || this.impl?.campHeroParts?.modelFallback === true,
                modelFallback: this.impl?.campHeroParts?.modelFallback === true,
            };
        }
        if (run === null) {
            if (!facts.hasRenderedMenu) return null;
        } else {
            if (facts.lastRenderedRun !== run || facts.lastReadyRenderedRun !== run) return null;
            if (this.impl && this.impl.currentRun !== run) return null;
        }
        const modelFallback = !!(run && this.impl?.heroParts?.modelFallback);
        return {
            run,
            renderer: this.fallback ? 'canvas2d' : 'webgl',
            fallback: !!this.fallback || modelFallback,
            modelFallback,
        };
    }

    /** 营地首帧：独立场景 + 英雄模型就绪；与菜单帧区分。 */
    whenCampReady() {
        return this.whenFrameReady('camp');
    }

    /** 同一挂起远征返回时，地牢 GPU 场景已缓存则无需再次阻塞加载。 */
    hasRunScene(run) {
        if (!run) return false;
        if (this.fallback) return true;
        if (!this.impl) return false;
        return this.impl.currentRun === run
            && this.impl.heroParts?.modelSettled === true
            && !this.impl.contextLost;
    }

    hasCampScene() {
        if (this.fallback) return this.hasRenderedCamp;
        return this.impl?.campScene != null && this.impl?.campHeroParts?.modelSettled === true;
    }

    resolveFrameWaiters() {
        for (const waiter of this.frameWaiters) {
            const ready = this.frameReadyResult(waiter.run);
            if (!ready) continue;
            clearTimeout(waiter.timer);
            this.frameWaiters.delete(waiter);
            waiter.resolve(ready);
        }
    }

    rejectFrameWaiters(error) {
        for (const waiter of this.frameWaiters) {
            clearTimeout(waiter.timer);
            waiter.reject(error);
        }
        this.frameWaiters.clear();
    }

    render(world, deltaMs) {
        if (this.disposed) return;
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        this.hasRenderedCamp = false;
        const area = world?.area || '';
        try {
            if (this.fallback) {
                const run = world?.run || null;
                this.fallback.render(world, deltaMs);
                const ctx = this.fallback.ctx;
                if (!ctx || typeof this.fallback.drawWorld !== 'function') return;
                if (!this.canvas || this.canvas.width <= 0 || this.canvas.height <= 0
                    || this.width <= 0 || this.height <= 0) return;
                if (typeof ctx.isContextLost === 'function' && ctx.isContextLost()) return;
                if ((world?.area || '') !== area) return;
                if (area === 'camp') {
                    this.lastRenderedRun = null;
                    this.lastReadyRenderedRun = null;
                    this.hasRenderedCamp = true;
                    this.hasRenderedMenu = false;
                } else {
                    this.lastRenderedRun = run;
                    this.lastReadyRenderedRun = run;
                    this.hasRenderedMenu = run === null && area !== 'camp';
                }
            } else {
                if (!this.impl) return;
                const rendered = this.impl.render(world, deltaMs, {
                    width: this.width,
                    height: this.height,
                    topInsetPx: this.topInsetPx,
                    deltaMs,
                });
                if (!rendered) return;
                this.lastRenderedRun = this.impl.lastRenderedRun;
                this.lastReadyRenderedRun = this.impl.lastReadyRenderedRun;
                this.hasRenderedMenu = this.impl.hasRenderedMenu;
                this.hasRenderedCamp = this.impl.hasRenderedCamp === true;
            }
            this.resolveFrameWaiters();
        } catch (error) {
            this.rejectFrameWaiters(error);
            throw error;
        }
    }

    resize(width, height) {
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        this.width = Math.max(1, Math.floor(width || 1));
        this.height = Math.max(1, Math.floor(height || 1));
        this.syncTopInset();
        if (this.fallback) {
            this.fallback.resize(this.width, this.height);
            return;
        }
        if (this.impl) this.impl.resize(this.width, this.height);
    }

    /** 屏幕坐标 → 世界像素坐标；输入层优先使用真实 3D 投影。 */
    screenToWorld(clientX, clientY) {
        if (this.impl && typeof this.impl.screenToWorld === 'function') {
            return this.impl.screenToWorld(clientX, clientY);
        }
        return null;
    }

    runSceneKey(run) {
        if (!run) return '';
        return `${run.startTime}|${run.depth}|${run.seed}`;
    }

  /** 地牢 2D 相机投影；3D 相机未就绪或引用失配时供 HUD 指引回退。 */
    projectPointCamera2d(run, x, y) {
        if (!run || this.width < 1 || this.height < 1) return null;
        const cam = run.camera || run.player;
        if (!cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.y)) return null;
        const cw = Math.max(this.width, 320);
        const ch = Math.max(this.height, 320);
        const cx = MAP_W * TILE > cw
            ? Math.max(cw / 2, Math.min(MAP_W * TILE - cw / 2, cam.x)) : MAP_W * TILE / 2;
        const cy = MAP_H * TILE > ch
            ? Math.max(ch / 2, Math.min(MAP_H * TILE - ch / 2, cam.y)) : MAP_H * TILE / 2;
        return {
            x: this.width / 2 + x - cx,
            y: this.height / 2 + y - cy,
            z: 0,
            visible: true,
            width: this.width,
            height: this.height,
        };
    }

    /**
     * 世界像素坐标 → 当前画面坐标；供样式层目标指引使用。
     * 返回 null 表示当前渲染器没有这一层的有效相机。visible 只表示深度范围，
     * 屏幕边界仍由调用方按实际视口判断。
     */
    projectPoint(run, x, y, height = 0.2) {
        if (!run || this.width < 1 || this.height < 1 || this.disposed) return null;
        const key = this.runSceneKey(run);
        if (this.impl) {
            const implRun = this.impl.currentRun;
            const lastRun = this.lastReadyRenderedRun;
            const sameRun = implRun === run || lastRun === run
                || (key && (this.runSceneKey(implRun) === key || this.runSceneKey(lastRun) === key));
            if (sameRun && this.impl.camReady && !this.impl.contextLost) {
                const point = this.impl.project(x, y, height);
                if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
                    return { ...point, width: this.width, height: this.height };
                }
            }
            return this.projectPointCamera2d(run, x, y);
        }
        if (this.fallback) {
            return this.projectPointCamera2d(run, x, y);
        }
        return null;
    }

    /** 最近渲染帧的只读视口查询；换层/失去上下文时保守停发。 */
    isPointOnScreen(run, x, y) {
        if (!run || this.width < 1 || this.height < 1) return false;
        let sx;
        let sy;
        if (this.impl) {
            if (this.impl.currentRun !== run || !this.impl.camReady || this.impl.contextLost) return false;
            const point = this.impl.project(x, y, 0.2);
            if (!point.visible) return false;
            sx = point.x;
            sy = point.y;
        } else if (this.fallback) {
            // 与 Canvas drawGame 相同的相机边界夹取，不把距离当作入屏。
            const cw = Math.max(this.width, 320);
            const ch = Math.max(this.height, 320);
            const cx = MAP_W * TILE > cw
                ? Math.max(cw / 2, Math.min(MAP_W * TILE - cw / 2, run.camera.x)) : MAP_W * TILE / 2;
            const cy = MAP_H * TILE > ch
                ? Math.max(ch / 2, Math.min(MAP_H * TILE - ch / 2, run.camera.y)) : MAP_H * TILE / 2;
            sx = this.width / 2 + x - cx;
            sy = this.height / 2 + y - cy;
        } else return false;
        return sx >= 12 && sy >= 12 && sx <= this.width - 12 && sy <= this.height - 12;
    }

    dispose() {
        this.disposed = true;
        this.rejectFrameWaiters(new Error('渲染器已销毁，无法等待画面就绪'));
        this.lastRenderedRun = null;
        this.lastReadyRenderedRun = null;
        this.hasRenderedMenu = false;
        if (this.fallback) {
            this.fallback.dispose();
            this.fallback = null;
        }
        if (this.impl) {
            this.impl.dispose();
            this.impl = null;
        }
        if (this.overlay && this.overlay.parentNode) this.overlay.parentNode.removeChild(this.overlay);
        if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
        this.overlay = null;
        this.canvas = null;
    }
}
