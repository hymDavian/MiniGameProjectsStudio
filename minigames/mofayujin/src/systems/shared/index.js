// @ts-check
/** Pure, versioned value helpers. All simulation time is integer 60 Hz ticks. */
export const RULE_VERSION = 'ember-1';
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
export const byId = (a, b) => String(a.id ?? a.kind).localeCompare(String(b.id ?? b.kind), 'en');
export const distance2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export const ok = () => ({ ok: true });
export const reject = (error, message = error) => ({ ok: false, error, message });
export function changePhase(run, phase) {
    if (run.phase !== phase) { run.phase = phase; run.phaseEpoch += 1; run.dirty += 1; }
}
/** FNV-1a over UTF-16 code units; seed keys are explicitly JSON encoded. */
export function hash32(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        value ^= text.charCodeAt(i);
        value = Math.imul(value, 16777619);
    }
    return value >>> 0;
}
/** xorshift32. State 1 known outputs: 270369, 67634689, 2647435461. */
export function createRng(seed) {
    let value = (seed >>> 0) || 0x9e3779b9;
    return {
        next() {
            value ^= value << 13; value ^= value >>> 17; value ^= value << 5;
            value >>>= 0;
            return value / 4294967296;
        },
        int(max) { return Math.floor(this.next() * Math.max(1, Math.floor(max))); },
        get state() { return value >>> 0; }
    };
}
export function keyedRng(seed, stream, depth = 1, occurrence = 0, attempt = 0) {
    return createRng(hash32(JSON.stringify([RULE_VERSION, String(seed), stream, depth, occurrence, attempt])));
}
/** Stable integer-weight selection; zero/negative/invalid weights cannot win. */
export function weighted(rng, items, weightFn = item => item.weight ?? 1) {
    const pool = [...items].sort(byId);
    const weights = pool.map(item => Math.max(0, Math.round(weightFn(item) * 1000)));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (!total) return undefined;
    let roll = rng.int(total);
    for (let i = 0; i < pool.length; i += 1) {
        roll -= weights[i]; if (roll < 0) return pool[i];
    }
    return pool[pool.length - 1];
}
export function canPay(wallet, cost) {
    return Object.keys(cost).every(key => Number.isFinite(cost[key]) && cost[key] >= 0 && (wallet[key] || 0) >= cost[key]);
}
export function pay(wallet, cost) {
    for (const key of Object.keys(cost).sort()) wallet[key] = (wallet[key] || 0) - cost[key];
}
export function addMaterials(wallet, materials) {
    for (const key of Object.keys(materials).sort()) wallet[key] = (wallet[key] || 0) + materials[key];
}
export function emit(run, type, data = {}) {
    run.eventSeq = (run.eventSeq || 0) + 1;
    const event = { id: `${run.id}:${run.eventSeq}`, type, tick: run.tick, data };
    run.events.push(event);
    if (run.events.length > 96) run.events.shift();
    return event;
}
