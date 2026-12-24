/** 原创采样音乐/技能/语音 + 原有轻量提示音；统一首次交互解锁及静音。 */
import { AudioMixer } from './audioMixer.js';
import { SKILL_AUDIO, FX_AUDIO } from './audioCatalog.js';

export class Sfx extends AudioMixer {
    constructor() {
        super();
        this.noiseBuffer = null;
    }

    playSkill(classId, skillId) {
        const entry = SKILL_AUDIO[skillId];
        if (!entry || entry.classId !== classId || !this.canPlayEffects()) return false;
        if (this.effectSuppressed(`skill:${skillId}`)) return false;
        if (super.playSkill(classId, skillId)) return true;
        // 采样尚未就绪时只即时使用原提示音，不在下载后补放过期技能。
        this._synth(entry.fallback);
        return false;
    }

    /** 本批状态反馈音：采样未就绪时即时走合成 fallback。 */
    playFx(fxId) {
        const entry = FX_AUDIO[fxId];
        if (!entry || !this.canPlayEffects()) return false;
        if (this.effectSuppressed(`fx:${fxId}`)) return false;
        if (super.playFx(fxId)) return true;
        this._synth(entry.fallback);
        return false;
    }

    tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
        if (!this.canPlayEffects()) return;
        try {
            const t = this.ctx.currentTime + delay;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(Math.max(20, freq), t);
            if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            osc.connect(gain);
            gain.connect(this.master);
            osc.start(t);
            osc.stop(t + dur + 0.02);
        } catch { /* ignore */ }
    }

    noise(dur = 0.12, vol = 0.25, filterFreq = 900, delay = 0) {
        if (!this.canPlayEffects()) return;
        try {
            if (!this.noiseBuffer) {
                const len = Math.floor(this.ctx.sampleRate * 0.4);
                this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
                const data = this.noiseBuffer.getChannelData(0);
                for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            }
            const t = this.ctx.currentTime + delay;
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = filterFreq;
            filter.Q.value = 0.8;
            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(vol, t);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(filter);
            filter.connect(gain);
            gain.connect(this.master);
            src.start(t);
            src.stop(t + dur + 0.02);
        } catch { /* ignore */ }
    }

    play(name) {
        if (!this.canPlayEffects()) return;
        const entry = FX_AUDIO[name];
        if (entry) {
            if (this.effectSuppressed(`fx:${name}`)) return;
            if (super.playFx(name)) return;
            this._synth(entry.fallback);
            return;
        }
        if (this.effectSuppressed(`fx:${name}`)) return;
        this._synth(name);
    }

    _synth(name) {
        if (!this.canPlayEffects()) return;
        switch (name) {
            case 'swing':
                this.noise(0.1, 0.16, 1200);
                break;
            case 'swingHit':
                this.noise(0.09, 0.2, 900);
                this.tone(140, 0.08, 'square', 0.12, -40);
                break;
            case 'hit':
                this.noise(0.07, 0.22, 700);
                this.tone(120, 0.07, 'square', 0.13, -50);
                break;
            case 'crit':
                this.noise(0.1, 0.28, 1400);
                this.tone(520, 0.08, 'triangle', 0.18, -180);
                break;
            case 'cast':
                this.tone(420, 0.18, 'sine', 0.16, 300);
                break;
            case 'fire':
                this.noise(0.24, 0.25, 480);
                this.tone(220, 0.22, 'sawtooth', 0.12, -120);
                break;
            case 'frost':
                this.tone(880, 0.3, 'sine', 0.14, 500);
                this.tone(1320, 0.22, 'triangle', 0.09, 300, 0.02);
                break;
            case 'lightning':
                this.noise(0.18, 0.3, 3200);
                this.tone(180, 0.16, 'sawtooth', 0.16, 800);
                break;
            case 'holy':
                this.tone(660, 0.28, 'sine', 0.14, 240);
                this.tone(990, 0.24, 'sine', 0.1, 320, 0.03);
                break;
            case 'charge':
                this.noise(0.2, 0.26, 500);
                this.tone(160, 0.2, 'square', 0.12, 260);
                break;
            case 'blink':
                this.tone(300, 0.18, 'sine', 0.14, 900);
                this.tone(900, 0.14, 'sine', 0.08, -500, 0.05);
                break;
            case 'aura':
                this.tone(330, 0.36, 'sine', 0.11, 120);
                this.tone(495, 0.3, 'sine', 0.08, 160, 0.04);
                break;
            case 'summon':
                this.tone(180, 0.35, 'triangle', 0.13, 240);
                this.tone(270, 0.3, 'sine', 0.08, 180, 0.06);
                break;
            case 'whirl':
                this.noise(0.3, 0.18, 1000);
                break;
            case 'shout':
                this.tone(120, 0.26, 'sawtooth', 0.2, -40);
                this.noise(0.2, 0.16, 500);
                break;
            case 'nature':
                this.tone(240, 0.28, 'triangle', 0.12, 160);
                this.noise(0.16, 0.1, 700);
                break;
            case 'potion':
                this.tone(560, 0.12, 'sine', 0.12, 180);
                this.tone(760, 0.1, 'sine', 0.09, 220, 0.06);
                break;
            case 'pickup':
                this.tone(640, 0.1, 'triangle', 0.13, 160);
                break;
            case 'coin':
                this.tone(880, 0.08, 'square', 0.08, 220);
                this.tone(1180, 0.08, 'square', 0.06, 160, 0.04);
                break;
            case 'equip':
                this.noise(0.1, 0.16, 1400);
                this.tone(300, 0.1, 'triangle', 0.1, 120);
                break;
            case 'socket':
                this.tone(520, 0.12, 'triangle', 0.12, 180);
                this.tone(780, 0.1, 'sine', 0.08, 120, 0.05);
                break;
            case 'runeword':
                this.tone(330, 0.5, 'sine', 0.12, 660);
                this.tone(495, 0.45, 'sine', 0.1, 880, 0.08);
                this.tone(660, 0.4, 'sine', 0.08, 990, 0.16);
                break;
            case 'craft':
                this.noise(0.16, 0.2, 900);
                this.tone(240, 0.2, 'triangle', 0.12, 360);
                break;
            case 'levelup':
                this.tone(523, 0.28, 'triangle', 0.14);
                this.tone(659, 0.3, 'triangle', 0.12, 0, 0.08);
                this.tone(784, 0.4, 'sine', 0.12, 0, 0.16);
                break;
            case 'legend':
                this.tone(392, 0.5, 'sine', 0.12, 196);
                this.tone(587, 0.5, 'sine', 0.1, 196, 0.08);
                break;
            case 'rare':
                this.tone(520, 0.2, 'triangle', 0.12, 120);
                break;
            case 'rune':
                this.tone(700, 0.18, 'sine', 0.12, 180);
                break;
            case 'boss':
                this.tone(80, 0.7, 'sawtooth', 0.22, -20);
                this.noise(0.5, 0.18, 300);
                break;
            case 'death':
                this.tone(160, 0.8, 'sawtooth', 0.18, -110);
                this.noise(0.5, 0.16, 260);
                break;
            case 'hurt':
                this.tone(110, 0.16, 'square', 0.15, -40);
                this.noise(0.1, 0.16, 500);
                break;
            case 'block':
                this.noise(0.08, 0.18, 1800);
                this.tone(280, 0.1, 'square', 0.1, 60);
                break;
            case 'enemyCast':
                this.tone(260, 0.16, 'sawtooth', 0.1, -80);
                break;
            case 'heal':
                this.tone(600, 0.2, 'sine', 0.1, 200);
                break;
            case 'kill':
                this.noise(0.12, 0.14, 600);
                break;
            case 'slam':
                this.noise(0.18, 0.3, 220);
                this.tone(70, 0.18, 'square', 0.2, -20);
                break;
            case 'error':
                this.tone(180, 0.12, 'square', 0.12, -40);
                break;
            default:
                break;
        }
    }
}
