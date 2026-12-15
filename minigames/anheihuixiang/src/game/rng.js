/** 可复现随机数（mulberry32）与小工具。 */

export function createRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    const rand = () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const api = {
        next: rand,
        range(min, max) {
            return min + rand() * (max - min);
        },
        int(min, max) {
            return Math.floor(min + rand() * (max - min + 1));
        },
        chance(p) {
            return rand() < p;
        },
        pick(list) {
            return list[Math.floor(rand() * list.length)];
        },
        shuffle(list) {
            const arr = list.slice();
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(rand() * (i + 1));
                const tmp = arr[i];
                arr[i] = arr[j];
                arr[j] = tmp;
            }
            return arr;
        },
        weighted(list, weightOf) {
            let total = 0;
            for (const item of list) total += Math.max(0, weightOf(item));
            if (total <= 0) return list[0];
            let roll = rand() * total;
            for (const item of list) {
                roll -= Math.max(0, weightOf(item));
                if (roll <= 0) return item;
            }
            return list[list.length - 1];
        },
    };
    return api;
}

export function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

export function makeSeed() {
    return ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}
