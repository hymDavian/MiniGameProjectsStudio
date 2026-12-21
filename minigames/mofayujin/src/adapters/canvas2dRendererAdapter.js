import { getGameLayout } from '../runtime/gameLayout.js';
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
        /** Compatibility alias for layout.insets.top. Background/world stay full size. */
        Object.defineProperty(this, "topInsetPx", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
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
        this.host = host;
        const canvas = document.createElement('canvas');
        canvas.style.display = 'block';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        host.appendChild(canvas);
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
    }
    render(world, deltaMs) {
        if (!this.ctx || !this.canvas)
            return;
        if (this.drawWorld) {
            this.drawWorld(this.ctx, world, {
                width: this.width,
                height: this.height,
                topInsetPx: this.topInsetPx,
                layout: this.layout,
                safeRect: this.layout && this.layout.safeRect,
                insets: this.layout && this.layout.insets,
                deltaMs,
            });
        }
    }
    resize(width, height, layout) {
        if (!this.canvas || !this.ctx)
            return;
        this.width = width;
        this.height = height;
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = Math.round(width * dpr);
        this.canvas.height = Math.round(height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.layout = layout || getGameLayout().forElement(this.host);
        this.topInsetPx = this.layout.insets.top;
    }
    dispose() {
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
        this.canvas = null;
        this.ctx = null;
    }
}
