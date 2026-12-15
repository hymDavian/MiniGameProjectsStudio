/**
 * 背景音乐播放器：单实例、循环播放、与音效音量分离。
 * 浏览器要求用户手势后才能播放；播放失败时静默降级，不影响游戏。
 */
export class Bgm {
    constructor(options) {
        const conf = options || {};
        this.baseVolume = typeof conf.volume === "number" ? conf.volume : 0.5;
        this.muted = !!conf.muted;
        this.tracks = conf.tracks || {};
        this.audio = null;
        this.current = "";
        this.paused = false;
    }

    setVolume(value) {
        const num = Number(value);
        this.baseVolume = isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
        if (this.audio) this.audio.volume = this.muted ? 0 : this.baseVolume;
    }

    setMuted(muted) {
        this.muted = !!muted;
        if (!this.audio) return;
        this.audio.volume = this.muted ? 0 : this.baseVolume;
        if (this.muted) this.suspend();
        else this.resume();
    }

    play(key) {
        if (this.current === key) {
            this.resume();
            return;
        }
        this.current = key;
        this.stopCurrent();
        const url = this.tracks[key];
        if (!url) return;
        try {
            const audio = new Audio();
            audio.src = url;
            audio.loop = true;
            audio.preload = "auto";
            audio.volume = this.muted ? 0 : this.baseVolume;
            const promise = audio.play();
            if (promise && typeof promise.catch === "function") {
                promise.catch(function () {
                    // 自动播放被拦截时等待下一次用户手势
                });
            }
            this.audio = audio;
            this.paused = false;
        } catch (error) {
            this.audio = null;
        }
    }

    stopCurrent() {
        if (!this.audio) return;
        try {
            this.audio.pause();
            this.audio.src = "";
        } catch (error) {
            // 忽略停止失败
        }
        this.audio = null;
    }

    stop() {
        this.current = "";
        this.stopCurrent();
    }

    suspend() {
        if (!this.audio) return;
        try {
            this.audio.pause();
            this.paused = true;
        } catch (error) {
            // 忽略暂停失败
        }
    }

    resume() {
        if (!this.audio || this.muted) return;
        try {
            const promise = this.audio.play();
            if (promise && typeof promise.catch === "function") {
                promise.catch(function () {
                    // 仍被拦截则保持静默
                });
            }
            this.paused = false;
        } catch (error) {
            // 忽略恢复失败
        }
    }

    dispose() {
        this.stop();
        this.tracks = {};
    }
}
