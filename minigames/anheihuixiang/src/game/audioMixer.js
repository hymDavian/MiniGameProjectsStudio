import { publicAsset } from '../ui/publicAsset.js';
import { MUSIC, SKILL_AUDIO, SHOP_VOICE, FX_AUDIO } from './audioCatalog.js';

const MUSIC_KEYS = Object.freeze(Object.keys(MUSIC));
const FADE_SECONDS = 0.4;
const MAX_EFFECTS = 24;
const FETCH_TIMEOUT = 12000;
const DECODE_TIMEOUT = 10000;
// 一次性音效节流：同一 key 的最短间隔，以及滚动窗口内的起播上限。
const DEFAULT_COOLDOWN_MS = 70;
const IMPACT_COOLDOWN_MS = 50;
const UI_COOLDOWN_MS = 90;
const EFFECT_RATE_WINDOW_MS = 120;
const EFFECT_RATE_MAX = 8;
// 高频打击/受伤类音名前缀，命中即走更短冷却。
const IMPACT_KEY_RE = /^(hit|crit|heavy|slam|swingHit|fire|cold|lightning|poison|hurt|hurt_heavy|block|dodge|kill|enemyCast|charge|whirl|shout|nature|heal|grayblood)/;
// 拾取/金币/装备/UI 类反馈音，冷却稍长避免连点堆叠。
const UI_KEY_RE = /^(pickup|rare|legend|coin|equip|potion|craft|door_chest|ui_click|ui_tab|rune|error)/;

// Chrome 60 没有 AbortController：只在可用时把原生 signal 交给 fetch。
// 旧内核仍由同一个有界 deadline 取消消费，不影响游戏启动。
function makeController() {
    if (typeof window.AbortController === 'function') {
        const controller = new window.AbortController();
        return { native: true, signal: controller.signal, abort: () => controller.abort() };
    }
    const listeners = new Set();
    const signal = {
        aborted: false,
        addEventListener: (type, callback) => { if (type === 'abort') listeners.add(callback); },
        removeEventListener: (type, callback) => { if (type === 'abort') listeners.delete(callback); },
    };
    return { native: false, signal, abort: () => {
        if (signal.aborted) return;
        signal.aborted = true;
        for (const listener of [...listeners]) listener();
        listeners.clear();
    } };
}

function audioError(code) {
    const error = new Error(code);
    error.audioCode = code;
    return error;
}

function reason(error) {
    if (error?.audioCode) return error.audioCode;
    if (error?.name === 'NotAllowedError') return 'not_allowed';
    if (error?.name === 'AbortError') return 'aborted';
    if (error?.name === 'NotSupportedError') return 'not_supported';
    return String(error?.message || error?.name || 'audio_error').replace(/\s+/g, ' ').slice(0, 110);
}

// Each deadline owns its timer and abort listener, including when a browser's
// fetch/decode/play promise never settles. Late WebKit callbacks are harmless.
function deadline(promise, milliseconds, signal, code, onTimeout) {
    return new Promise((resolve, reject) => {
        let finished = false;
        let timer;
        const finish = (fn, value) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            fn(value);
        };
        const abort = () => finish(reject, audioError('aborted'));
        timer = setTimeout(() => {
            finish(reject, audioError(code));
            onTimeout?.();
        }, milliseconds);
        signal?.addEventListener('abort', abort, { once: true });
        Promise.resolve(promise).then(value => finish(resolve, value), error => finish(reject, error));
        if (signal?.aborted) abort();
    });
}

function decode(context, bytes) {
    return new Promise((resolve, reject) => {
        try {
            // Supplying callbacks is required by older Safari; modern engines
            // may also return a promise. Promise settlement is naturally once-only.
            const pending = context.decodeAudioData(bytes, resolve, reject);
            if (pending?.then) pending.then(resolve, reject);
        } catch (error) {
            reject(error);
        }
    });
}

async function fetchDecoded(context, path, lifetimeSignal) {
    if (!path) throw audioError('missing_path');
    if (lifetimeSignal.aborted) throw audioError('aborted');
    const controller = makeController();
    const abort = () => controller.abort();
    lifetimeSignal.addEventListener('abort', abort, { once: true });
    try {
        const bytes = await deadline((async () => {
            const response = await fetch(publicAsset(path), controller.native ? { signal: controller.signal } : {});
            if (!response.ok) throw audioError(`http_${response.status}`);
            return response.arrayBuffer();
        })(), FETCH_TIMEOUT, lifetimeSignal, 'fetch_timeout', abort);
        if (lifetimeSignal.aborted) throw audioError('aborted');
        return await deadline(decode(context, bytes), DECODE_TIMEOUT, lifetimeSignal, 'decode_timeout');
    } finally {
        lifetimeSignal.removeEventListener('abort', abort);
        controller.abort();
    }
}

function catalogSkill(classId, skillId) {
    if (!Object.prototype.hasOwnProperty.call(SKILL_AUDIO, skillId)) return null;
    const entry = SKILL_AUDIO[skillId];
    return entry?.classId === classId ? entry : null;
}

function volume(entry, fallback) {
    return Number.isFinite(entry?.gain) ? Math.max(0, Math.min(1, entry.gain)) : fallback;
}

/**
 * Streaming BGM + decoded one-shots. Sfx can extend this class and continue to
 * connect its existing oscillators/noise to master (the legacy 0.12 gain).
 * New asset voices bypass that legacy attenuation and share the output limiter.
 */
export class AudioMixer {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.muted = false;
        this.onChange = null;

        this._output = null;
        this._compressor = null;
        this._analyser = null;
        this._samples = null;
        this._tracks = new Map();
        this._effects = new Set();
        this._voice = null;
        this._buffers = new Map();
        this._loads = new Map();
        this._retryAfter = new Map();
        this._queue = [];
        this._loading = 0;
        this._lifetime = makeController();
        this._disposed = false;
        this._unlocked = false;
        this._hidden = typeof document !== 'undefined' && !!document.hidden;
        this._requestedMusic = '';
        this._requestedAmbient = '';
        this._classId = '';
        this._preloadClassId = '';
        this._paused = false;
        this._blocked = false;
        this._shopKey = '';
        this._shopVoicePlayedForCamp = false;
        this._visit = 0;
        this._voiceCount = 0;
        this._voiceRequests = 0;
        this._voicePending = false;
        this._skillRequests = 0;
        this._skillPlays = 0;
        this._lastSkill = '';
        this._lastSkillClass = '';
        this._failed = new Set();
        this._lastError = '';
        this._ensurePromise = null;
        this._fadeTimer = null;
        this._listeners = [];
        this._lastPlayAt = new Map();
        this._recentPlayAt = [];

        this._gesture = event => {
            if (!event.isTrusted || this.muted || this._disposed) return;
            const path = event.composedPath?.() || [event.target];
            if (path.some(node => node?.closest?.('[data-action="toggleSound"]'))) return;
            // Do not await: context creation, resume and element.play must all
            // begin within the trusted user-activation stack (not a microtask).
            void this.ensure();
        };
        if (typeof window !== 'undefined') {
            for (const type of ['pointerdown', 'mousedown', 'touchend', 'keydown']) {
                this._listen(window, type, this._gesture, { passive: true, capture: true });
            }
        }
        if (typeof document !== 'undefined') {
            this._listen(document, 'visibilitychange', () => {
                const hidden = !!document.hidden;
                if (hidden === this._hidden) return;
                this._hidden = hidden;
                if (hidden) {
                    this._cancelVoice();
                    this._stopEffects();
                    this._resetLegacyMaster();
                    this._pauseMusic();
                }
                this._gateOutput();
                if (!hidden && this.ctx && !this.muted) void this.ensure();
                this._notify();
            });
        }
    }

    _listen(target, type, listener, options) {
        target.addEventListener(type, listener, options);
        this._listeners.push(() => target.removeEventListener(type, listener, options));
    }

    _notify() {
        if (this._disposed || typeof this.onChange !== 'function') return;
        try { this.onChange(this.snapshot()); } catch { /* UI callbacks cannot break audio/gameplay. */ }
    }

    _error(key, error) {
        if (this._disposed) return;
        // Only known asset/operation keys enter this set; never retain a growing log.
        if (this._failed.size < 32) this._failed.add(key);
        this._lastError = `${key}:${reason(error)}`.slice(0, 180);
        this._notify();
    }

    _initContext() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw audioError('audio_context_unsupported');
        const context = new AudioContext();
        this.ctx = context;
        this._unlocked = context.state === 'running';
        this._output = context.createGain();
        this._compressor = context.createDynamicsCompressor();
        this._compressor.threshold.value = -12;
        this._compressor.knee.value = 18;
        this._compressor.ratio.value = 8;
        this._compressor.attack.value = 0.003;
        this._compressor.release.value = 0.2;
        this._analyser = context.createAnalyser();
        this._analyser.fftSize = 1024;
        this._analyser.smoothingTimeConstant = 0;
        this._samples = typeof this._analyser.getFloatTimeDomainData === 'function'
            ? new Float32Array(this._analyser.fftSize) : new Uint8Array(this._analyser.fftSize);
        this._output.connect(this._compressor);
        this._compressor.connect(this._analyser);
        this._analyser.connect(context.destination);
        this._resetLegacyMaster();
        this._gateOutput();
        this._listen(context, 'statechange', () => {
            if (context.state === 'running') {
                this._unlocked = true;
                this._reconcileMusic();
            } else {
                this._cancelVoice();
                this._stopEffects();
                this._resetLegacyMaster();
                this._pauseMusic();
            }
            this._notify();
        });
        for (const key of MUSIC_KEYS) {
            const audio = new Audio();
            audio.preload = 'none';
            audio.loop = true;
            audio.playsInline = true;
            if (MUSIC[key]?.path) audio.src = publicAsset(MUSIC[key].path);
            const source = context.createMediaElementSource(audio);
            const gain = context.createGain();
            gain.gain.value = 0;
            source.connect(gain);
            gain.connect(this._output);
            const track = { key, audio, source, gain, wanted: false, started: false,
                pending: false, retryBlocked: false, attempt: 0, controller: null };
            this._tracks.set(key, track);
            this._listen(audio, 'playing', () => {
                if (!track.wanted || !this._musicAllowed(!!this._ensurePromise)) this._pauseTrack(track);
                else track.started = true;
                this._notify();
            });
            this._listen(audio, 'pause', () => { track.started = false; this._notify(); });
            this._listen(audio, 'error', () => {
                track.retryBlocked = true;
                this._pauseTrack(track);
                this._ramp(gain.gain, 0, 0);
                this._error(`music_${key}`, audioError(`media_${audio.error?.code || 'error'}`));
            });
        }
    }

    /** Resolves to true only when the real context is running; never rejects. */
    ensure() {
        if (this._disposed || this.muted || this._hidden) return Promise.resolve(false);
        if (this._ensurePromise) return this._ensurePromise;
        try {
            if (!this.ctx) this._initContext();
            const context = this.ctx;
            if (context.state === 'closed') throw audioError('context_closed');
            let resume;
            if (context.state !== 'running') {
                // Call synchronously while still inside the user's gesture.
                resume = Promise.resolve(context.resume()).catch(error => {
                    this._error('resume', error);
                    throw error;
                });
            }
            for (const track of this._tracks.values()) track.retryBlocked = false;
            this._reconcileMusic(true);
            const pending = deadline(resume, 8000, this._lifetime.signal, 'resume_timeout')
                .then(() => {
                    if (this._disposed) return false;
                    this._unlocked = context.state === 'running';
                    if (!this._unlocked) this._error('resume', audioError(`context_${context.state}`));
                    this._reconcileMusic();
                    const classId = this._classId || this._preloadClassId;
                    if (classId) void this.preloadClass(classId);
                    this._notify();
                    return this._unlocked;
                }, error => {
                    // Native rejection was recorded above, including a late
                    // rejection after timeout; only deadline failures need logging.
                    if (error?.audioCode) this._error('resume', error);
                    this._pauseMusic();
                    return false;
                }).finally(() => {
                    if (this._ensurePromise === pending) this._ensurePromise = null;
                });
            this._ensurePromise = pending;
            return pending;
        } catch (error) {
            this._error('ensure', error);
            this._pauseMusic();
            return Promise.resolve(false);
        }
    }

    _ramp(parameter, value, seconds) {
        if (!parameter || !this.ctx || this.ctx.state === 'closed') return;
        const now = this.ctx.currentTime;
        parameter.cancelScheduledValues(now);
        parameter.setValueAtTime(parameter.value, now);
        if (seconds > 0) parameter.linearRampToValueAtTime(value, now + seconds);
        else parameter.setValueAtTime(value, now);
    }

    _gateOutput() {
        const silent = this.muted || this._hidden || this._disposed;
        this._ramp(this._output?.gain, silent ? 0 : 1, 0);
        this._ramp(this.master?.gain, silent || this._blocked ? 0 : 0.12, 0);
    }

    _resetLegacyMaster() {
        if (!this.ctx || !this._output || this.ctx.state === 'closed') return;
        // Disconnect the old synth bus so already-scheduled legacy tones cannot
        // leak back in on unmute/foreground/loading completion. Sfx's next call
        // reads the new master. Old oscillators retain their existing stop times.
        if (this.master) {
            this._ramp(this.master.gain, 0, 0);
            this.master.disconnect();
        }
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted || this._hidden || this._blocked ? 0 : 0.12;
        this.master.connect(this._output);
    }

    setMuted(muted) {
        if (this._disposed || this.muted === !!muted) return;
        this.muted = !!muted;
        if (this.muted) {
            this._gateOutput();
            this._cancelVoice();
            this._stopEffects();
            this._resetLegacyMaster();
            this._pauseMusic();
        } else {
            this._gateOutput();
            this._reconcileMusic();
        }
        this._notify();
    }

    /** Idempotent render-state synchronization; it never calls playSkill/setShop. */
    sync({ music, ambient = '', classId, paused = false, blocked = false } = {}) {
        if (this._disposed) return;
        const isValidMusic = key => MUSIC_KEYS.includes(key) && MUSIC[key]?.enabled !== false;
        const nextMusic = isValidMusic(music) && !MUSIC[music]?.ambient ? music : '';
        const nextAmbient = isValidMusic(ambient) && MUSIC[ambient]?.ambient ? ambient : '';
        const nextClass = typeof classId === 'string' ? classId : '';
        const changed = nextMusic !== this._requestedMusic || nextAmbient !== this._requestedAmbient
            || !!paused !== this._paused || !!blocked !== this._blocked;
        const classChanged = nextClass !== this._classId;
        const enteringBlocked = !!blocked && !this._blocked;
        const enteringPaused = !!paused && !this._paused;
        this._requestedMusic = nextMusic;
        this._requestedAmbient = nextAmbient;
        this._classId = nextClass;
        this._paused = !!paused;
        this._blocked = !!blocked;
        if (enteringBlocked) this._cancelVoice();
        // Pausing (including opening a shop) cuts combat tails, not shop speech.
        if (enteringBlocked || enteringPaused) this.stopActiveEffects();
        if (changed) {
            this._gateOutput();
            this._reconcileMusic();
        }
        if (classChanged && nextClass) void this.preloadClass(nextClass);
        if (changed || classChanged) this._notify();
    }

    _musicAllowed(activation = false) {
        return !this._disposed && !this.muted && !this._hidden && !!this.ctx
            && (this.ctx.state === 'running' || (activation && ['suspended', 'interrupted'].includes(this.ctx.state)));
    }

    _canPlay() {
        return this._unlocked && this._musicAllowed() && !this._blocked;
    }

    /** Shared gate for the subclass's legacy tone/noise/play methods. */
    canPlayEffects() {
        return this._canPlay();
    }

    _cooldownFor(key) {
        if (IMPACT_KEY_RE.test(key)) return IMPACT_COOLDOWN_MS;
        if (UI_KEY_RE.test(key)) return UI_COOLDOWN_MS;
        return DEFAULT_COOLDOWN_MS;
    }

    /**
     * 一次性音效节流：同 key 冷却 + 滚动窗口起播上限。
     * 返回 true 表示本次应被抑制，调用方直接跳过（不要再补合成 fallback）。
     */
    effectSuppressed(key) {
        if (this._disposed) return true;
        const now = Date.now();
        const last = this._lastPlayAt.get(key) ?? -Infinity;
        if (now - last < this._cooldownFor(key)) return true;
        const recent = this._recentPlayAt;
        while (recent.length && now - recent[0] > EFFECT_RATE_WINDOW_MS) recent.shift();
        if (recent.length >= EFFECT_RATE_MAX) return true;
        this._lastPlayAt.set(key, now);
        recent.push(now);
        return false;
    }

    /** Cut combat tails without interrupting a shop voice or its pending load. */
    stopActiveEffects() {
        if (this._disposed) return;
        this._stopEffects();
        this._resetLegacyMaster();
    }

    _clearFade() {
        clearTimeout(this._fadeTimer);
        this._fadeTimer = null;
    }

    _pauseTrack(track) {
        track.attempt++;
        track.controller?.abort();
        track.controller = null;
        track.pending = false;
        track.started = false;
        track.audio.pause();
    }

    _pauseMusic() {
        this._clearFade();
        for (const track of this._tracks.values()) {
            track.wanted = false;
            this._pauseTrack(track);
            this._ramp(track.gain.gain, 0, 0);
        }
    }

    _startMusic(track) {
        if (track.pending || !track.audio.paused || track.retryBlocked) return;
        if (!MUSIC[track.key]?.path) {
            track.retryBlocked = true;
            this._error(`music_${track.key}`, audioError('missing_path'));
            return;
        }
        const attempt = ++track.attempt;
        const controller = makeController();
        track.controller = controller;
        track.pending = true;
        let playback;
        try { playback = track.audio.play(); }
        catch (error) {
            track.pending = false;
            track.retryBlocked = true;
            track.controller = null;
            this._error(`music_${track.key}`, error);
            return;
        }
        // Retain rejection evidence even if a subsequent state change cancels
        // this attempt. AbortError from our own pause is an expected cancellation.
        const observed = Promise.resolve(playback).catch(error => {
            if (error?.name !== 'AbortError' || attempt === track.attempt) this._error(`music_${track.key}`, error);
            throw error;
        });
        void deadline(observed, FETCH_TIMEOUT, controller.signal, 'play_timeout').then(() => {
            if (attempt !== track.attempt) return;
            track.pending = false;
            track.controller = null;
            if (!track.wanted || !this._musicAllowed(!!this._ensurePromise)) this._pauseTrack(track);
            else track.started = !track.audio.paused;
            this._notify();
        }, error => {
            if (attempt !== track.attempt) return;
            track.retryBlocked = true;
            this._pauseTrack(track);
            this._ramp(track.gain.gain, 0, 0);
            if (error?.audioCode === 'play_timeout') this._error(`music_${track.key}`, error);
        });
    }

    _applyMusicGains(seconds = 0.12) {
        const factor = (this._paused ? 0.3 : 1) * (this._blocked ? 0.2 : 1) * (this._voice ? 0.3 : 1);
        for (const track of this._tracks.values()) {
            const target = track.wanted ? volume(MUSIC[track.key], 0.12) * factor : 0;
            this._ramp(track.gain.gain, target, seconds);
        }
    }

    _reconcileMusic(activation = false) {
        if (!this._musicAllowed(activation) || (!this._requestedMusic && !this._requestedAmbient)) {
            this._pauseMusic();
            return;
        }
        this._clearFade();
        let outgoing = false;
        for (const track of this._tracks.values()) {
            const wanted = track.key === this._requestedMusic || track.key === this._requestedAmbient;
            track.wanted = wanted;
            if (wanted) this._startMusic(track);
            else if (!track.audio.paused || track.pending) outgoing = true;
        }
        this._applyMusicGains(FADE_SECONDS);
        if (outgoing) {
            this._fadeTimer = setTimeout(() => {
                this._fadeTimer = null;
                for (const track of this._tracks.values()) {
                    if (!track.wanted) this._pauseTrack(track);
                }
                this._notify();
            }, FADE_SECONDS * 1000 + 30);
        }
    }

    _loadAsset(entry, key) {
        if (this._disposed || !this.ctx || this.ctx.state === 'closed') return Promise.resolve(null);
        const path = entry?.path;
        if (!path) {
            this._error(key, audioError('missing_path'));
            return Promise.resolve(null);
        }
        if ((this._retryAfter.get(path) || 0) > Date.now()) return Promise.resolve(null);
        if (this._loads.has(path)) return this._loads.get(path);
        const promise = new Promise(resolve => this._queue.push({ path, key, resolve }));
        this._loads.set(path, promise);
        this._drainLoads();
        return promise;
    }

    _drainLoads() {
        while (!this._disposed && this._loading < 2 && this._queue.length) {
            const task = this._queue.shift();
            this._loading++;
            void fetchDecoded(this.ctx, task.path, this._lifetime.signal).then(buffer => {
                if (this._disposed) return null;
                this._buffers.set(task.path, buffer);
                this._retryAfter.delete(task.path);
                this._failed.delete(task.key);
                if (!this._failed.size) this._lastError = '';
                return buffer;
            }, error => {
                if (this._disposed) return null;
                // 不永久缓存失败，也不在每帧/每次连按时轰炸网络。
                // 下一次真实施法或重新进入商店可在退避后重新加载，但不补放旧请求。
                this._loads.delete(task.path);
                this._retryAfter.set(task.path, Date.now() + 4000);
                this._error(task.key, error);
                return null;
            }).then(buffer => {
                task.resolve(buffer);
                this._loading--;
                this._drainLoads();
                this._notify();
            });
        }
    }

    /** Two global concurrent fetch/decode jobs, shared by all classes and voice. */
    preloadClass(classId) {
        if (this._disposed) return Promise.resolve(false);
        const entries = Object.entries(SKILL_AUDIO).filter(([, entry]) => entry.classId === classId);
        if (!entries.length) return Promise.resolve(false);
        this._preloadClassId = classId;
        // Before user activation, remember intent but do not construct a context
        // or queue decode against a missing one. ensure() fulfills this intent.
        if (!this.ctx) return Promise.resolve(false);
        return Promise.all([
            ...entries.map(([key, entry]) => this._loadAsset(entry, key)),
            this._loadAsset(SHOP_VOICE, 'shop_voice'),
        ]).then(buffers => !this._disposed && buffers.every(Boolean));
    }

    _finishShot(shot) {
        if (!this._effects.delete(shot) && this._voice !== shot) return;
        shot.source.onended = null;
        shot.source.disconnect();
        shot.gain.disconnect();
        if (this._voice === shot) {
            this._voice = null;
            this._applyMusicGains();
        }
        this._notify();
    }

    _stopShot(shot) {
        shot.source.onended = null;
        try { shot.source.stop(); } catch { /* Already ended, still disconnect its graph. */ }
        this._finishShot(shot);
    }

    _stopEffects() {
        for (const shot of [...this._effects]) this._stopShot(shot);
    }

    _cancelVoice() {
        this._visit++;
        this._voicePending = false;
        if (this._voice) this._stopShot(this._voice);
    }

    _playBuffer(buffer, gainValue, voice = false) {
        if (!this._canPlay()) return false;
        let source;
        let gain;
        let shot;
        try {
            source = this.ctx.createBufferSource();
            gain = this.ctx.createGain();
            source.buffer = buffer;
            gain.gain.value = gainValue;
            source.connect(gain);
            gain.connect(this._output);
            shot = { source, gain };
            if (voice) this._voice = shot;
            else {
                if (this._effects.size >= MAX_EFFECTS) this._stopShot(this._effects.values().next().value);
                this._effects.add(shot);
            }
            source.onended = () => this._finishShot(shot);
            source.start();
            if (voice) this._applyMusicGains();
            return true;
        } catch (error) {
            if (shot) this._stopShot(shot);
            else { source?.disconnect(); gain?.disconnect(); }
            this._error(voice ? 'shop_voice_play' : 'skill_play', error);
            return false;
        }
    }

    /** false means Sfx may immediately use its existing synthetic fallback. */
    playSkill(classId, skillId) {
        if (this._disposed) return false;
        const entry = catalogSkill(classId, skillId);
        if (!entry) return false;
        this._skillRequests++;
        this._lastSkill = skillId;
        this._lastSkillClass = classId;
        const buffer = this._buffers.get(entry.path);
        if (!buffer) {
            // Loading is deliberately not chained to playback: stale skill
            // requests must never sound later, after loading/unmute/foreground.
            void this._loadAsset(entry, skillId);
            this._notify();
            return false;
        }
        const played = this._playBuffer(buffer, volume(entry, 0.42));
        if (played) this._skillPlays++;
        this._notify();
        return played;
    }

    /** 播放本批状态反馈音；采样未就绪时返回 false，由调用方走合成 fallback。 */
    playFx(fxId) {
        if (this._disposed) return false;
        const entry = FX_AUDIO[fxId];
        if (!entry) return false;
        const buffer = this._buffers.get(entry.path);
        if (!buffer) {
            void this._loadAsset(entry, fxId);
            this._notify();
            return false;
        }
        const played = this._playBuffer(buffer, volume(entry, 0.4));
        this._notify();
        return played;
    }

    /** 每次进入灰烬营地后重置；商人 / 余烬商店共用同一条招呼语音，每趟营地只播一次。 */
    resetShopVoiceForCamp() {
        this._shopVoicePlayedForCamp = false;
    }

    setShop(key) {
        if (this._disposed) return;
        const next = key === 'merchant' || key === 'ember' ? key : '';
        const prev = this._shopKey;
        if (next === prev) return;
        const wasShop = prev === 'merchant' || prev === 'ember';
        const isShop = next === 'merchant' || next === 'ember';
        this._shopKey = next;
        if (!isShop) {
            if (wasShop) this._cancelVoice();
            this._notify();
            return;
        }
        // 商人 ↔ 余烬商店：只同步页签，不重播、不打断正在播放的招呼。
        if (wasShop) {
            this._notify();
            return;
        }
        if (this._shopVoicePlayedForCamp) {
            this._notify();
            return;
        }
        this._shopVoicePlayedForCamp = true;
        this._voiceRequests++;
        const visit = this._visit;
        this._voicePending = this._canPlay();
        this._notify();
        if (!this._voicePending) return;
        void this._loadAsset(SHOP_VOICE, 'shop_voice').then(buffer => {
            const stillShop = this._shopKey === 'merchant' || this._shopKey === 'ember';
            if (visit !== this._visit || !stillShop) return;
            this._voicePending = false;
            if (buffer && this._canPlay() && this._playBuffer(buffer, volume(SHOP_VOICE, 0.72), true)) {
                this._voiceCount++;
            }
            this._notify();
        });
    }

    _rms() {
        if (!this._analyser || !this._samples || this.ctx?.state !== 'running') return 0;
        let sum = 0;
        if (this._samples instanceof Float32Array) {
            this._analyser.getFloatTimeDomainData(this._samples);
            for (const value of this._samples) sum += value * value;
        } else {
            this._analyser.getByteTimeDomainData(this._samples);
            for (const byte of this._samples) sum += ((byte - 128) / 128) ** 2;
        }
        const rms = Math.sqrt(sum / this._samples.length);
        return Number.isFinite(rms) ? rms : 0;
    }

    snapshot() {
        const live = [...this._tracks.values()].filter(track => track.started && !track.audio.paused);
        const current = live.find(track => track.key === this._requestedMusic)
            || live.find(track => track.key === this._requestedAmbient) || live[0];
        const musicRunning = this._musicAllowed() && !!current;
        const time = key => {
            const value = this._tracks.get(key)?.audio.currentTime;
            return Number.isFinite(value) ? value : 0;
        };
        let loadedEffects = 0;
        for (const entry of Object.values(SKILL_AUDIO)) {
            if (this._buffers.has(entry.path)) loadedEffects++;
        }
        return {
            supported: typeof window.AudioContext === 'function' || typeof window.webkitAudioContext === 'function',
            unlocked: this._unlocked && this.ctx?.state === 'running',
            contextState: this.ctx?.state || 'uninitialized',
            muted: this.muted,
            requestedMusic: this._requestedMusic,
            playingMusic: musicRunning ? current.key : '',
            menuTime: time('menu'),
            dungeonTime: time('dungeon'),
            musicRunning,
            musicTrackCount: live.length,
            musicGain: current?.gain.gain.value || 0,
            musicBaseGain: current ? volume(MUSIC[current.key], 0.12) * (this._paused ? 0.3 : 1) * (this._blocked ? 0.2 : 1) : 0,
            voiceActive: !!this._voice,
            voiceCount: this._voiceCount,
            voiceRequests: this._voiceRequests,
            voicePending: this._voicePending,
            shopKey: this._shopKey,
            skillRequests: this._skillRequests,
            skillPlays: this._skillPlays,
            lastSkill: this._lastSkill,
            lastSkillClass: this._lastSkillClass,
            activeEffects: this._effects.size,
            loadedEffects,
            loadedEffectsCount: loadedEffects,
            failedCount: this._failed.size,
            lastError: this._lastError,
            outputRms: this._rms(),
        };
    }

    /**
     * Preview-only read-only asset audit. It does NOT unlock, resume, play,
     * populate runtime buffers/counters/errors, or prove that audio is audible.
     * Music is decoded only in these short-lived worker scopes, never cached.
     */
    async preflightAssets() {
        const assets = [
            ...MUSIC_KEYS.map(key => ({ key, entry: MUSIC[key], kind: 'music' })),
            ...Object.entries(SKILL_AUDIO).map(([key, entry]) => ({ key, entry, kind: 'skill' })),
            { key: 'shop_voice', entry: SHOP_VOICE, kind: 'voice' },
        ];
        const result = { expected: assets.length, decoded: 0, nonSilent: 0, failed: 0,
            menuDuration: 0, dungeonDuration: 0, voiceDuration: 0, skillDecoded: 0, failedKeys: '' };
        const failedKeys = [];
        let context;
        try {
            if (this._disposed) throw audioError('disposed');
            const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
            const Realtime = window.AudioContext || window.webkitAudioContext;
            if (!Offline && !Realtime) throw audioError('audio_context_unsupported');
            context = Offline ? new Offline(1, 1, 44100) : new Realtime();
            let index = 0;
            const worker = async () => {
                while (index < assets.length) {
                    const { key, entry, kind } = assets[index++];
                    try {
                        const buffer = await fetchDecoded(context, entry?.path, this._lifetime.signal);
                        result.decoded++;
                        if (kind === 'skill') result.skillDecoded++;
                        if (key === 'menu') result.menuDuration = buffer.duration;
                        if (key === 'dungeon') result.dungeonDuration = buffer.duration;
                        if (kind === 'voice') result.voiceDuration = buffer.duration;
                        let nonzero = false;
                        for (let channel = 0; channel < buffer.numberOfChannels && !nonzero; channel++) {
                            const samples = buffer.getChannelData(channel);
                            for (let sample = 0; sample < samples.length; sample++) {
                                if (Math.abs(samples[sample]) > 0.00001) { nonzero = true; break; }
                            }
                        }
                        if (nonzero) result.nonSilent++;
                        else {
                            result.failed++;
                            failedKeys.push(`${key}:silent`);
                        }
                    } catch (error) {
                        result.failed++;
                        failedKeys.push(`${key}:${reason(error)}`);
                    }
                }
            };
            await Promise.all([worker(), worker()]);
        } catch (error) {
            result.failed = assets.length;
            failedKeys.push(`preflight:${reason(error)}`);
        } finally {
            if (typeof context?.close === 'function') {
                try { await deadline(context.close(), 2000, this._lifetime.signal, 'close_timeout'); }
                catch (error) {
                    if (!this._lifetime.signal.aborted) failedKeys.push(`preflight_close:${reason(error)}`);
                }
            }
        }
        result.failedKeys = failedKeys.join(',').slice(0, 800);
        return result;
    }

    /** Idempotent teardown. No intervals/animation frames or orphan fade timers. */
    dispose() {
        if (this._disposed) return;
        this._disposed = true;
        this._lifetime.abort();
        for (const remove of this._listeners.splice(0)) remove();
        this._clearFade();
        this._cancelVoice();
        this._stopEffects();
        this._pauseMusic();
        this._gateOutput();
        for (const track of this._tracks.values()) {
            track.source.disconnect();
            track.gain.disconnect();
            track.audio.removeAttribute('src');
            track.audio.load();
        }
        this._tracks.clear();
        for (const task of this._queue.splice(0)) task.resolve(null);
        this._buffers.clear();
        this._loads.clear();
        this._retryAfter.clear();
        this.master?.disconnect();
        this._output?.disconnect();
        this._compressor?.disconnect();
        this._analyser?.disconnect();
        if (this.ctx && this.ctx.state !== 'closed') {
            try {
                const closing = this.ctx.close();
                if (closing?.catch) closing.catch(error => {
                    this._lastError = `close:${reason(error)}`.slice(0, 180);
                });
            } catch (error) { this._lastError = `close:${reason(error)}`.slice(0, 180); }
        }
        this.onChange = null;
    }
}
