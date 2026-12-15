export class Canvas2dRendererAdapter {
    constructor(drawWorld) {
        Object.defineProperty(this, "canvas", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: null
        });
        Object.defineProperty(this, "ctx", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: null
        });
        Object.defineProperty(this, "width", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "height", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        /** 平台顶栏 + 安全区预留(px);内容层绘制须避开(背景除外)。 */
        Object.defineProperty(this, "topInsetPx", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 100
        });
        Object.defineProperty(this, "drawWorld", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this.drawWorld = drawWorld;
    }
    init(host) {
        const canvas = document.createElement('canvas');
        canvas.style.display = 'block';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        host.appendChild(canvas);
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.syncTopInset();
    }
    /** 读取平台约定的 --pm-header-top + --pm-safe-top;读不到时保守回退 100px。 */
    syncTopInset() {
        try {
            const rootStyle = getComputedStyle(document.documentElement);
            const header = parseFloat(rootStyle.getPropertyValue('--pm-header-top')) || 55;
            const safe = parseFloat(rootStyle.getPropertyValue('--pm-safe-top')) || 45;
            this.topInsetPx = header + safe;
        }
        catch {
            this.topInsetPx = 100;
        }
    }
    render(world, deltaMs) {
        if (!this.ctx || !this.canvas)
            return;
        if (this.drawWorld) {
            this.drawWorld(this.ctx, world, {
                width: this.width,
                height: this.height,
                topInsetPx: this.topInsetPx,
                deltaMs,
            });
        }
    }
    resize(width, height) {
        if (!this.canvas || !this.ctx)
            return;
        this.width = width;
        this.height = height;
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = Math.round(width * dpr);
        this.canvas.height = Math.round(height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.syncTopInset();
    }
    dispose() {
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
        this.canvas = null;
        this.ctx = null;
    }
}
