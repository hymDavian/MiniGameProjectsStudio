// @ts-check
/**
 * 背景循环音乐通道。
 *
 * 与短音 SoundFx 分离：BGM 走单个 HTMLAudioElement 循环播放，按场景切曲；
 * 无 document/Audio 环境（Node 测试、加载失败）静默降级，不抛错、不影响规则。
 * 开关与音量跟随全局设置；同一场景不重启曲目，避免反复重载。
 */
import { publicAsset } from '../ui/publicAsset.js';

/** 场景 → 曲目（相对 public/ 根）。 */
export const BGM_TRACKS = Object.freeze({
  hub: 'audio/bgm/hub.m4a',
  battle: 'audio/bgm/battle.m4a',
  explore: 'audio/bgm/explore.m4a',
  boss: 'audio/bgm/boss.m4a',
  result: 'audio/bgm/result.m4a',
});

const clampVolume = value => Math.max(0, Math.min(1, Number(value) || 0));

export class BgmPlayer {
  /** @param {{volume?:number}} [options] */
  constructor({ volume = 0.45 } = {}) {
    this.enabled = true;
    this.volume = clampVolume(volume);
    this.track = null;
    this.audio = null;
  }

  /** 跟随全局音效开关。 */
  setEnabled(on) {
    this.enabled = !!on;
    if (!this.audio) return;
    if (this.enabled) {
      this.audio.volume = this.volume;
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  }

  /** @param {number} value 0~1 */
  setVolume(value) {
    this.volume = clampVolume(value);
    if (this.audio && this.enabled) this.audio.volume = this.volume;
  }

  /**
   * 按场景切曲；未知场景不动作；同曲不重启。
   * @param {keyof typeof BGM_TRACKS} scene
   */
  play(scene) {
    const path = BGM_TRACKS[scene];
    if (!path) return;
    if (this.track === scene) return;
    this.track = scene;
    this.loadTrack(path);
  }

  /** 停止并卸载当前曲目。 */
  stop() {
    this.track = null;
    this.loadTrack(null);
  }

  /** @param {string|null} path */
  loadTrack(path) {
    if (typeof document === 'undefined') return;
    if (this.audio) {
      try { this.audio.pause(); } catch { /* 忽略卸载异常 */ }
      this.audio = null;
    }
    if (!path) return;
    let audio;
    try {
      audio = new Audio(publicAsset(path));
    } catch {
      return;
    }
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = this.enabled ? this.volume : 0;
    this.audio = audio;
    if (this.enabled) audio.play().catch(() => {});
  }
}
