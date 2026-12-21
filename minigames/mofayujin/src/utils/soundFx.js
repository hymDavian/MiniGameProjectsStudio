// @ts-check
/**
 * 音效闭环：优先播放公共美术库的采样短音，加载失败/未解锁时回退到 WebAudio 合成音。
 *
 * 设计约束（P1 表现层）：
 * - 采样按语义名登记在 soundBank.js（由 tools/sync-shared-audio.mjs 生成），运行时不 fetch 清单；
 * - 任一环节缺失（无 AudioContext、设置关闭、浏览器挂起、资源 404）都静默降级，不抛错、不影响规则；
 * - 同名音效有最小间隔，避免同帧叠音炸耳；首次用户手势解锁上下文；
 * - 采样首次未就绪时先给合成音，后台解码只为「下一次」预热，绝不补播迟到音效。
 */
import { SOUND_BANK } from './soundBank.js';

/** 合成回退：频率扫掠 + 增益包络，名字与采样语义名一致。 */
const TONES = {
    ui_click: { freq: 900, end: 640, dur: 0.045, type: 'square', vol: 0.10 },
    ui_back: { freq: 520, end: 300, dur: 0.07, type: 'triangle', vol: 0.13 },
    coin: { freq: 780, end: 1180, dur: 0.10, type: 'triangle', vol: 0.18 },
    crit: { freq: 820, end: 300, dur: 0.13, type: 'sawtooth', vol: 0.22 },
    hit: { freq: 620, end: 340, dur: 0.07, type: 'square', vol: 0.16 },
    kill: { freq: 520, end: 760, dur: 0.10, type: 'triangle', vol: 0.22 },
    blast: { freq: 240, end: 90, dur: 0.16, type: 'sawtooth', vol: 0.22 },
    chest: { freq: 420, end: 940, dur: 0.22, type: 'triangle', vol: 0.20 },
    skill: { freq: 340, end: 1200, dur: 0.18, type: 'sawtooth', vol: 0.18 },
    build: { freq: 300, end: 520, dur: 0.12, type: 'triangle', vol: 0.24 },
    wall: { freq: 190, end: 140, dur: 0.11, type: 'square', vol: 0.20 },
    frost: { freq: 1100, end: 520, dur: 0.16, type: 'sine', vol: 0.16 },
    heal: { freq: 520, end: 980, dur: 0.18, type: 'sine', vol: 0.16 },
    victory: { freq: 520, end: 1040, dur: 0.30, type: 'triangle', vol: 0.20 },
    defeat: { freq: 320, end: 110, dur: 0.30, type: 'sawtooth', vol: 0.20 },
    start: { freq: 300, end: 720, dur: 0.20, type: 'triangle', vol: 0.18 },
    event: { freq: 640, end: 880, dur: 0.12, type: 'sine', vol: 0.16 },
    core_hit: { freq: 180, end: 110, dur: 0.14, type: 'sawtooth', vol: 0.26 },
    speed: { freq: 620, end: 980, dur: 0.08, type: 'square', vol: 0.14 },
    wave: { freq: 700, end: 480, dur: 0.16, type: 'sine', vol: 0.16 },
    draw: { freq: 520, end: 880, dur: 0.14, type: 'triangle', vol: 0.18 },
    group_heal: { freq: 480, end: 920, dur: 0.22, type: 'sine', vol: 0.16 },
    shield_up: { freq: 360, end: 620, dur: 0.18, type: 'triangle', vol: 0.18 },
    fire_shot: { freq: 300, end: 140, dur: 0.08, type: 'sawtooth', vol: 0.16 },
    frost_shot: { freq: 900, end: 460, dur: 0.09, type: 'sine', vol: 0.14 },
    charge: { freq: 220, end: 120, dur: 0.16, type: 'sawtooth', vol: 0.20 },
    research_done: { freq: 440, end: 660, dur: 0.26, type: 'triangle', vol: 0.18 },
    shard: { freq: 700, end: 520, dur: 0.09, type: 'square', vol: 0.14 },
    poison: { freq: 380, end: 260, dur: 0.14, type: 'sawtooth', vol: 0.14 },
    unlock: { freq: 520, end: 1040, dur: 0.30, type: 'triangle', vol: 0.20 },
};

/** 旧调用名 → 语义名，保持既有调用点不改也能用。 */
const ALIASES = Object.freeze({ coreHit: 'core_hit', pickup: 'coin', reward: 'coin', tower: 'build' });

/** 语义名归一化；未知名字返回 ''。纯函数，可 Node 直测。 */
export function normalizeSound(name) {
    if (typeof name !== 'string') return '';
    const key = ALIASES[name] || name;
    return Object.prototype.hasOwnProperty.call(TONES, key) ? key : '';
}

/** 同名音效最小间隔（ms）。纯函数。 */
export function soundGap(name, bank = SOUND_BANK) {
    const key = normalizeSound(name);
    return key && bank[key] && Number.isFinite(bank[key].gap) ? bank[key].gap : 100;
}

/** 是否允许此刻播放（节流判定）。纯函数，不修改入参。 */
export function canPlaySound(name, now, lastPlay = {}, bank = SOUND_BANK) {
    const key = normalizeSound(name);
    if (!key) return false;
    return now - (Number(lastPlay[key]) || 0) >= soundGap(key, bank);
}

export class SoundFx {
    /**
     * @param {{bank?:Object, resolveUrl?:(src:string)=>string, fetcher?:Function}} [options]
     */
    constructor({ bank = SOUND_BANK, resolveUrl, fetcher } = {}) {
        /** @type {AudioContext | null} */
        this.ctx = null;
        this.enabled = true;
        this.master = null;
        this.bank = bank;
        this.volume = 0.85;
        this.buffers = new Map();
        this.loading = new Map();
        this.failed = new Set();
        this.lastPlay = Object.create(null);
        this.resolveUrl = resolveUrl || (src => {
            if (typeof document === 'undefined' || !document.baseURI) return src;
            try { return new URL(src, document.baseURI).href; } catch { return src; }
        });
        this.fetcher = fetcher || (typeof fetch === 'function' ? fetch : null);
    }

    /** 设置开关；关闭时直接静音。 */
    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
    }

    /** 音量 0~1，兼容旧设置项。 */
    setVolume(value) {
        const v = Number(value);
        if (Number.isFinite(v)) this.volume = Math.max(0, Math.min(1, v));
        if (this.master && this.ctx) this.master.gain.value = this.volume;
    }

    /** 首次手势调用，解锁并复用上下文。 */
    unlock() {
        if (typeof window === 'undefined') return;
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        if (!this.ctx) {
            try {
                this.ctx = new Ctor();
                this.master = this.ctx.createGain();
                this.master.gain.value = this.volume;
                this.master.connect(this.ctx.destination);
            } catch {
                this.ctx = null; this.master = null;
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    /** 预热常用采样；不需要用户手势，失败静默。 */
    preload(names = ['ui_click', 'hit', 'kill', 'build', 'coin']) {
        this.unlock();
        if (!this.ctx || !this.fetcher) return;
        for (const name of names) {
            const key = normalizeSound(name);
            if (key) this.loadSample(key);
        }
    }

    /**
     * 播放一个语义化音效。
     * @param {string} name
     */
    play(name) {
        if (!this.enabled) return;
        const key = normalizeSound(name);
        if (!key) return;
        const now = Date.now();
        if (!canPlaySound(key, now, this.lastPlay, this.bank)) return;
        this.lastPlay[key] = now;
        this.unlock();
        if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
        const buffer = this.buffers.get(key);
        if (buffer) { this.playBuffer(buffer); return; }
        this.loadSample(key);       // 后台预热，不补播
        this.playTone(key);         // 首次/失败时回退合成音
    }

    /** 解码采样并缓存；同一 key 只加载一次，失败后不再重试。 */
    loadSample(key) {
        const entry = this.bank && this.bank[key];
        if (!entry || !this.fetcher || !this.ctx || this.loading.has(key) || this.failed.has(key)) return;
        const url = this.resolveUrl(entry.src);
        const context = this.ctx;
        const task = Promise.resolve(this.fetcher(url))
            .then(response => {
                if (!response || response.ok === false || !response.arrayBuffer) throw new Error('音频资源不可用');
                return response.arrayBuffer();
            })
            .then(data => context.decodeAudioData(data))
            .then(buffer => { if (buffer) this.buffers.set(key, buffer); })
            .catch(() => { this.failed.add(key); })
            .finally(() => { this.loading.delete(key); });
        this.loading.set(key, task);
    }

    playBuffer(buffer) {
        if (!this.ctx || !this.master) return;
        try {
            const source = this.ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(this.master);
            source.start(0);
        } catch { /* 单音失败不影响主循环 */ }
    }

    /** 合成短音回退。 */
    playTone(key) {
        const tone = TONES[key];
        if (!tone || !this.ctx || !this.master) return;
        try {
            const t0 = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = tone.type;
            osc.frequency.setValueAtTime(tone.freq, t0);
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, tone.end), t0 + tone.dur);
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.exponentialRampToValueAtTime(tone.vol, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.dur);
            osc.connect(gain); gain.connect(this.master);
            osc.start(t0); osc.stop(t0 + tone.dur + 0.02);
        } catch { /* 单音失败不影响主循环 */ }
    }
}
