export class ObjectPool {
    constructor(factory, reset, maxLive = 256) {
        Object.defineProperty(this, "factory", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "reset", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "free", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: []
        });
        Object.defineProperty(this, "live", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "maxLive", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this.factory = factory;
        this.reset = reset;
        this.maxLive = Math.max(1, maxLive);
    }
    acquire() {
        if (this.live >= this.maxLive)
            return null;
        const pooled = this.free.length > 0 ? this.free.pop() : undefined;
        const item = pooled === undefined ? this.factory() : pooled;
        this.live += 1;
        return item;
    }
    release(item) {
        this.reset(item);
        this.free.push(item);
        if (this.live > 0)
            this.live -= 1;
    }
    get liveCount() {
        return this.live;
    }
}
