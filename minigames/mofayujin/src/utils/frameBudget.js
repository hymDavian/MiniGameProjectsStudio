/**
 * 单帧/存活名额。特效、飘字、命中音在伤害结算后按名额生成，禁止命中多少就创建多少。
 */
export class FrameBudget {
    constructor(maxPerFrame, maxAlive) {
        Object.defineProperty(this, "maxPerFrame", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "maxAlive", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "usedThisFrame", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "alive", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        this.maxPerFrame = Math.max(0, maxPerFrame);
        this.maxAlive = Math.max(0, maxAlive);
    }
    beginFrame() {
        this.usedThisFrame = 0;
    }
    tryAcquire() {
        if (this.usedThisFrame >= this.maxPerFrame || this.alive >= this.maxAlive) {
            return false;
        }
        this.usedThisFrame += 1;
        this.alive += 1;
        return true;
    }
    release() {
        if (this.alive > 0)
            this.alive -= 1;
    }
    get aliveCount() {
        return this.alive;
    }
}
