/** 轻量程序化音效：不依赖外部音频资源，首次用户手势后解锁。 */
export class Sfx {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.muted = false;
        this.volume = 1;
        this.lastAt = {};
    }

    unlock() {
        if (!this.ctx) {
            const AudioCtor = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtor) return;
            try {
                this.ctx = new AudioCtor();
                this.master = this.ctx.createGain();
                this.master.gain.value = 0.16 * this.volume;
                this.master.connect(this.ctx.destination);
            } catch (error) {
                this.ctx = null;
                return;
            }
        }
        if (this.ctx.state === "suspended") {
            try {
                this.ctx.resume();
            } catch (error) {
                // 用户手势前保持静默
            }
        }
    }

    setMuted(muted) {
        this.muted = !!muted;
    }

    /** 音效音量（0~1）；解锁前后都可以设置。 */
    setVolume(volume) {
        const num = Number(volume);
        this.volume = isFinite(num) ? Math.max(0, Math.min(1, num)) : this.volume;
        if (this.master) this.master.gain.value = 0.16 * this.volume;
    }

    now() {
        return this.ctx ? this.ctx.currentTime : 0;
    }

    play(name) {
        if (this.muted || !this.ctx) return;
        const now = this.now();
        const gate = name === "shot" ? 0.075 : name === "hit" ? 0.09 : 0;
        if (gate && this.lastAt[name] && now - this.lastAt[name] < gate) return;
        this.lastAt[name] = now;
        if (name === "start") {
            this.tone(330, 0.18, "triangle", 0.5, 440, 0);
            this.tone(440, 0.22, "triangle", 0.42, 560, 0.12);
            this.tone(660, 0.28, "sine", 0.3, 880, 0.24);
        } else if (name === "build") {
            this.tone(150, 0.12, "square", 0.3, 110, 0);
            this.tone(240, 0.1, "triangle", 0.2, 180, 0.05);
        } else if (name === "complete") {
            this.tone(620, 0.12, "sine", 0.34, 780, 0);
            this.tone(930, 0.18, "sine", 0.26, 1100, 0.1);
        } else if (name === "error") {
            this.tone(150, 0.2, "sawtooth", 0.22, 95, 0);
        } else if (name === "shot") {
            this.tone(760, 0.045, "square", 0.1, 520, 0);
        } else if (name === "hit") {
            this.tone(130, 0.055, "triangle", 0.12, 80, 0);
        } else if (name === "baseDown") {
            this.tone(90, 0.55, "sawtooth", 0.42, 45, 0);
            this.tone(150, 0.35, "square", 0.25, 70, 0.04);
        } else if (name === "victory") {
            this.tone(523, 0.24, "triangle", 0.4, 523, 0);
            this.tone(659, 0.24, "triangle", 0.38, 659, 0.15);
            this.tone(784, 0.3, "triangle", 0.36, 784, 0.3);
            this.tone(1046, 0.5, "sine", 0.32, 1046, 0.45);
        } else if (name === "defeat") {
            this.tone(330, 0.3, "sawtooth", 0.26, 300, 0);
            this.tone(262, 0.34, "sawtooth", 0.24, 220, 0.2);
            this.tone(196, 0.5, "sine", 0.24, 150, 0.42);
        }
    }

    tone(freq, duration, type, gain, slideTo, delay) {
        if (!this.ctx || !this.master) return;
        const start = this.now() + (delay || 0);
        const end = start + duration;
        const osc = this.ctx.createOscillator();
        const envelope = this.ctx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(Math.max(30, freq), start);
        if (slideTo) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), end);
        }
        envelope.gain.setValueAtTime(0.0001, start);
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain || 0.2), start + 0.012);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(envelope);
        envelope.connect(this.master);
        osc.start(start);
        osc.stop(end + 0.02);
    }
}
