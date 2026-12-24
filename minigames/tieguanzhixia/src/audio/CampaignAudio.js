// 配乐与音效：playback 优先播放生成的音频文件（public/audio），文件缺失或解码失败时退回原有程序合成，保持无声可玩。
import { loadJson, saveJson } from '../core/save.js';
import { publicAsset } from '../ui/publicAsset.js';

const clamp = x => Math.max(0, Math.min(1, Number(x) || 0));
const clampSpeed = x => { const n = Number(x); return Number.isFinite(n) ? Math.max(.5, Math.min(2, n)) : 1; };

// 生成后经过降混与降采样的单声道文件；路径固定，替换文件不需要改代码。
const BGM_PATH = 'public/audio/bgm/campaign_loop.wav';
const SFX_PATHS = {
    hit: 'public/audio/sfx/hit.wav',
    hurt: 'public/audio/sfx/hurt.wav',
    order: 'public/audio/sfx/order.wav',
    delivery: 'public/audio/sfx/delivery.wav',
    wave: 'public/audio/sfx/wave.wav',
    level: 'public/audio/sfx/level.wav',
    victory: 'public/audio/sfx/victory.wav',
    defeat: 'public/audio/sfx/defeat.wav',
};

export class CampaignAudio {
    constructor(root) {
        const raw = loadJson('audioSettings', {}), saved = raw && typeof raw === 'object' ? raw : {};
        // fogTransition / fogSpeed 与声音设置共用 audioSettings 键（兼容旧存档）；默认开启、1.0×，暂停/大厅都可调。
        this.settings = { muted: Boolean(saved.muted), music: saved.music == null ? .25 : clamp(saved.music), sfx: saved.sfx == null ? .5 : clamp(saved.sfx), fogTransition: saved.fogTransition !== false, fogSpeed: saved.fogSpeed == null ? 1 : clampSpeed(saved.fogSpeed) };
        this.ctx = null; this.root = root; this.step = 0; this.next = 0; this.last = {}; this.nextEffect = 0;
        this.clips = {};            // 已解码的音频片段：music 与各提示音
        this.musicSource = null;    // 正在循环的配乐源节点
        this.loading = false;
        this.unlock = () => this.resume();
        root.addEventListener('pointerdown', this.unlock);
        root.addEventListener('touchstart', this.unlock);
        this.visibility = () => { if (document.hidden && this.ctx) this.ctx.suspend().catch(() => { }); };
        document.addEventListener('visibilitychange', this.visibility);
    }
    resume() {
        try {
            if (!this.ctx) {
                const Context = window.AudioContext || window.webkitAudioContext;
                if (!Context) return;
                this.ctx = new Context();
                this.music = this.ctx.createGain();
                this.sfx = this.ctx.createGain();
                this.master = this.ctx.createGain();
                this.music.connect(this.master);
                this.sfx.connect(this.master);
                this.master.connect(this.ctx.destination);
                this.loadClips();
            }
            if (!document.hidden && this.ctx.state === 'suspended') this.ctx.resume().catch(() => { });
        } catch (_) { this.unavailable = true; }
    }
    // 首次交互后再拉取音频文件：不阻塞进入游戏，缺失的片段自动走程序合成降级。
    loadClips() {
        if (this.loading || !this.ctx || typeof fetch !== 'function') return;
        this.loading = true;
        const decode = (path, name) => {
            let url = '';
            try { url = publicAsset(path); } catch (_) { return; }
            if (!url) return;
            fetch(url).then(res => (res && res.ok ? res.arrayBuffer() : null)).then(buffer => {
                if (!buffer) return null;
                return new Promise(resolve => {
                    try { this.ctx.decodeAudioData(buffer, audio => resolve(audio), () => resolve(null)); } catch (_) { resolve(null); }
                });
            }).then(audio => { if (audio) this.clips[name] = audio; }).catch(() => { });
        };
        decode(BGM_PATH, 'music');
        Object.keys(SFX_PATHS).forEach(name => decode(SFX_PATHS[name], name));
    }
    configure(key, value) {
        if (key === 'muted') this.settings.muted = Boolean(value);
        else if (key === 'music' || key === 'sfx') this.settings[key] = clamp(value);
        else if (key === 'fogTransition') this.settings.fogTransition = Boolean(value);
        else if (key === 'fogSpeed') this.settings.fogSpeed = clampSpeed(value);
        saveJson('audioSettings', this.settings);
        this.resume();
    }
    note(freq, duration, channel = 'sfx', offset = 0, wave = 'triangle', volume = .18) {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const start = this.ctx.currentTime + offset, o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = wave; o.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(volume, start + .012);
        g.gain.exponentialRampToValueAtTime(.0001, start + duration);
        o.connect(g); g.connect(channel === 'music' ? this.music : this.sfx);
        o.start(start); o.stop(start + duration + .02);
        o.onended = () => { o.disconnect(); g.disconnect(); };
    }
    cue(kind) {
        if (!this.ctx || this.ctx.currentTime < this.nextEffect) return;
        this.nextEffect = this.ctx.currentTime + .07;
        const buffer = this.clips[kind];
        if (buffer) {
            try {
                const source = this.ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(this.sfx);
                source.start(this.ctx.currentTime);
                source.onended = () => { try { source.disconnect(); } catch (_) { } };
                return;
            } catch (_) { /* 播放失败按下面的提示音降级 */ }
        }
        const tones = { hit: [220, .09], hurt: [110, .16], delivery: [660, .13], order: [440, .1], wave: [146, .4], level: [880, .2], victory: [523, .4], defeat: [130, .5], pickup: [784, .13] };
        const t = tones[kind] || tones.order;
        this.note(t[0], t[1]);
        if (kind === 'victory' || kind === 'level') { this.note(t[0] * 1.25, .25, 'sfx', .12); this.note(t[0] * 1.5, .4, 'sfx', .25); }
    }
    // 循环配乐：有音频文件就按音频循环，没有则退回原来的合成旋律。
    advanceMusic(now) {
        const clip = this.clips.music;
        if (clip) {
            if (!this.musicSource) {
                try {
                    const source = this.ctx.createBufferSource();
                    source.buffer = clip; source.loop = true;
                    source.connect(this.music);
                    source.start(now);
                    this.musicSource = source;
                } catch (_) { this.musicSource = null; }
            }
            return;
        }
        if (this.next < now - .5) this.next = now + .04;
        const melody = [60, 64, 67, 72, 67, 64, 62, 65, 69, 74, 69, 65, 57, 60, 64, 69, 64, 60, 55, 59, 62, 67, 62, 59];
        let count = 0;
        while (this.next < now + .2 && count++ < 2) {
            const midi = melody[this.step % melody.length], frequency = 440 * Math.pow(2, (midi - 69) / 12);
            this.note(frequency, .32, 'music', Math.max(0, this.next - now), 'triangle', .1);
            if (this.step % 4 === 0) this.note(frequency / 4, 1.2, 'music', Math.max(0, this.next - now), 'sine', .14);
            this.step++; this.next += .38;
        }
    }
    stopMusic() {
        const source = this.musicSource;
        if (!source) return;
        this.musicSource = null;
        try { source.stop(); } catch (_) { }
        try { source.disconnect(); } catch (_) { }
    }
    update(w, state) {
        if (!this.ctx) return;
        const now = this.ctx.currentTime, playing = state === 'playing' && !w.outcome && !document.hidden;
        this.master.gain.setTargetAtTime(this.settings.muted || document.hidden ? 0 : 1, now, .03);
        this.music.gain.setTargetAtTime(playing ? this.settings.music : 0, now, .1);
        this.sfx.gain.setTargetAtTime(this.settings.sfx, now, .03);
        if (playing && this.ctx.state === 'running') this.advanceMusic(now);
        else if (this.musicSource) this.stopMusic();
        const snapshot = {
            hits: w.combat ? w.combat.normalHits + w.combat.skillHits : 0,
            hurt: w.combat ? w.combat.damageTaken : 0,
            delivery: w.economy ? w.economy.deliveredGold + w.economy.deliveredWood + w.economy.deliveredStone + w.economy.deliveredFood : 0,
            orders: w.stats ? w.stats.orders + w.stats.commandChanges : 0,
            wave: w.waves ? w.waves.index : 0,
            level: w.roster ? w.roster.level : 1,
            outcome: w.outcome || '', run: w.roster ? w.roster.runId : '',
        };
        if (this.last.run === snapshot.run) {
            if (snapshot.outcome && snapshot.outcome !== this.last.outcome) this.cue(snapshot.outcome === 'victory' ? 'victory' : 'defeat');
            else if (snapshot.level > this.last.level) this.cue('level');
            else if (snapshot.wave > this.last.wave) this.cue('wave');
            else if (snapshot.hurt > this.last.hurt) this.cue('hurt');
            else if (snapshot.hits > this.last.hits) this.cue('hit');
            else if (snapshot.orders > this.last.orders) this.cue('order');
            else if (snapshot.delivery > this.last.delivery) this.cue('delivery');
        }
        this.last = snapshot;
    }
    destroy() {
        this.root.removeEventListener('pointerdown', this.unlock);
        this.root.removeEventListener('touchstart', this.unlock);
        document.removeEventListener('visibilitychange', this.visibility);
        this.stopMusic();
        if (this.ctx) this.ctx.close().catch(() => { });
    }
}
