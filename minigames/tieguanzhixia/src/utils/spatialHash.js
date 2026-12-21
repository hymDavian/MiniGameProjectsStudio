/**
 * 均匀格子空间哈希。范围伤害只查邻格，禁止对全表算距离。
 * queryRadius 只返回候选；调用方再用精确距离过滤，并把结果写入传入的 out 数组。
 */
export class SpatialHash {
    constructor(cellSize) {
        Object.defineProperty(this, "cellSize", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "cells", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Map()
        });
        this.cellSize = Math.max(1, cellSize);
    }
    clear() {
        this.cells.clear();
    }
    insert(x, y, item) {
        const key = this.cellKey(x, y);
        let bucket = this.cells.get(key);
        if (!bucket) {
            bucket = [];
            this.cells.set(key, bucket);
        }
        bucket.push(item);
    }
    queryRadius(x, y, radius, out) {
        out.length = 0;
        const r = Math.max(0, radius);
        const minCx = Math.floor((x - r) / this.cellSize);
        const maxCx = Math.floor((x + r) / this.cellSize);
        const minCy = Math.floor((y - r) / this.cellSize);
        const maxCy = Math.floor((y + r) / this.cellSize);
        for (let cx = minCx; cx <= maxCx; cx += 1) {
            for (let cy = minCy; cy <= maxCy; cy += 1) {
                const bucket = this.cells.get(cx + ',' + cy);
                if (!bucket)
                    continue;
                for (let i = 0; i < bucket.length; i += 1)
                    out.push(bucket[i]);
            }
        }
        return out;
    }
    cellKey(x, y) {
        return Math.floor(x / this.cellSize) + ',' + Math.floor(y / this.cellSize);
    }
}
