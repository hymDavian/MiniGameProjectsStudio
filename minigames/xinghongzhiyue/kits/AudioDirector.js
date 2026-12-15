/**
 * AudioDirector —— 音频编排层：资源槽优先，程序化合成兜底。
 *
 * 调用方只认游戏语义（cue('hit') / scene('boss')），不关心素材有没有做：
 *   · data/assets.json 里该槽 state=done/wip  → 播真实文件（BGM 走 <audio> 循环，SFX 走小池子）
 *   · state=todo（还没生产）              → 走 SafeAudioKit 的合成音，功能照常验收
 * 素材补齐后只要在物编「资源」页把 state 改成 done，同一份逻辑立刻换成真音，不用改代码。
 *
 * 也统一收口三件以前散在 client.js 里的事：静音开关、切后台暂停、音频健康度上报。
 */
import { SafeAudioKit } from './SafeAudioKit.js';
import { assetUrl, voiceUrl, hasAsset } from './AssetRegistry.js';

/** 游戏 cue → 资源槽 + 合成兜底音色 */
const CUE_MAP = {
  ui: { slot: 'sfx.ui_click', preset: 'tap', freq: 520, dur: 0.05, gain: 0.10 },
  panel: { slot: 'sfx.ui_open', preset: 'tap', freq: 420, dur: 0.07, gain: 0.10 },
  atk: { slot: 'sfx.atk', preset: 'tap', freq: 300, dur: 0.05, gain: 0.09 },
  hit: { slot: 'sfx.hit', preset: 'hit', freq: 170, dur: 0.06, gain: 0.12 },
  crit: { slot: 'sfx.crit', preset: 'combo', freq: 620, dur: 0.09, gain: 0.14 },
  magic: { slot: 'sfx.skill', preset: 'cta', freq: 620, dur: 0.10, gain: 0.11 },
  skill: { slot: 'sfx.skill', preset: 'cta', freq: 380, dur: 0.09, gain: 0.10 },
  ult: { slot: 'sfx.ult', preset: 'win', freq: 300, dur: 0.22, gain: 0.16 },
  kill: { slot: 'sfx.kill', preset: 'collect', freq: 260, dur: 0.09, gain: 0.12 },
  loot: { slot: 'sfx.loot', preset: 'collect', freq: 700, dur: 0.08, gain: 0.12 },
  chest: { slot: 'sfx.chest', preset: 'win', freq: 560, dur: 0.18, gain: 0.14 },
  level: { slot: 'sfx.level', preset: 'win', freq: 660, dur: 0.26, gain: 0.16 },
  hurt: { slot: 'sfx.hurt', preset: 'fail', freq: 190, dur: 0.12, gain: 0.12 },
  heal: { slot: 'sfx.heal', preset: 'win', freq: 520, dur: 0.12, gain: 0.11 },
  revive: { slot: 'sfx.heal', preset: 'win', freq: 540, dur: 0.12, gain: 0.11 },
  boss: { slot: 'sfx.boss', preset: 'fail', freq: 110, dur: 0.26, gain: 0.16 },
  phase: { slot: 'sfx.boss', preset: 'fail', freq: 95, dur: 0.2, gain: 0.14 },
};

/** 场景 → BGM 槽 + 合成旋律兜底（bpm/音阶） */
const SCENE_MAP = {
  lobby: { slot: 'bgm.lobby', bpm: 96, scale: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63] },
  ch1: { slot: 'bgm.ch1', bpm: 92, scale: [220.0, 261.63, 329.63, 392.0, 329.63, 261.63] },
  ch2: { slot: 'bgm.ch2', bpm: 108, scale: [196.0, 233.08, 293.66, 349.23, 293.66, 233.08] },
  ch3: { slot: 'bgm.ch3', bpm: 116, scale: [174.61, 220.0, 261.63, 329.63, 261.63, 220.0] },
  ch4: { slot: 'bgm.ch4', bpm: 84, scale: [164.81, 196.0, 246.94, 329.63, 246.94, 196.0] },
  boss: { slot: 'bgm.boss', bpm: 132, scale: [146.83, 174.61, 220.0, 293.66, 220.0, 174.61] },
};

const SFX_POOL_SIZE = 4;

export class AudioDirector {
  constructor(options = {}) {
    this.kit = options.kit || new SafeAudioKit(options);
    this.muted = Boolean(options.muted);
    this.sceneName = null;
    this.voiceBoost = Number(options.voiceBoost) || 1;
    this._pools = new Map(); // url -> { els, i }
    this._lastCueAt = Object.create(null);
    this._cueCounts = Object.create(null);
    this._assetHits = 0;
    this._synthHits = 0;
    // 同一 cue 的最小间隔（ms），防止一刀多段伤害把耳朵炸穿
    this.minGap = { hit: 45, atk: 60, ui: 30, loot: 60, kill: 70, skill: 80, magic: 80, default: 25 };
    this.kit.setMuted(this.muted);
  }

  unlock() {
    const ok = this.kit.unlock();
    if (ok && this.sceneName) this.scene(this.sceneName, { force: true });
    return ok;
  }

  /** 从 data/balance.json 的 audio 段套音量（物编「数值」页可调） */
  applyMix(cfg) {
    if (!cfg) return;
    const kit = this.kit;
    const clampTo = (v, max) => Math.max(0, Math.min(max, Number(v)));
    if (Number.isFinite(cfg.masterGain)) kit.masterVolume = clampTo(cfg.masterGain, 0.85);
    if (Number.isFinite(cfg.sfxGain)) kit.sfxVolume = clampTo(cfg.sfxGain, 0.85);
    if (Number.isFinite(cfg.bgmGain)) kit.bgmVolume = clampTo(cfg.bgmGain, 0.6);
    if (Number.isFinite(cfg.sfxMinGapMs)) this.minGap.default = Math.max(0, cfg.sfxMinGapMs);
    try { kit._syncGains?.(); } catch {}
  }

  setMuted(muted) {
    this.muted = this.kit.setMuted(muted);
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setPaused(paused) {
    this.kit.setPaused(paused);
  }

  /** 播一个游戏 cue；返回 'asset' | 'synth' | 'skipped'，方便自测断言 */
  cue(name, overrides = {}) {
    const spec = CUE_MAP[name] || CUE_MAP.ui;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const gap = this.minGap[name] ?? this.minGap.default;
    if (!overrides.force && this._lastCueAt[name] && now - this._lastCueAt[name] < gap) return 'skipped';
    this._lastCueAt[name] = now;
    this._cueCounts[name] = (this._cueCounts[name] || 0) + 1;

    if (this.muted || this.kit.paused) return 'skipped';

    const url = assetUrl(spec.slot);
    if (url && this._playFile(url, overrides.gain ?? spec.gain)) {
      this._assetHits += 1;
      return 'asset';
    }
    this._synthHits += 1;
    this.kit.playTone({
      freq: overrides.freq ?? spec.freq,
      endFreq: overrides.endFreq,
      duration: overrides.dur ?? spec.dur,
      gain: Math.min(0.34, (overrides.gain ?? spec.gain) * this.voiceBoost),
      type: overrides.type,
      bus: 'sfx',
    });
    return 'synth';
  }

  /** 切 BGM 场景：有素材就放文件，没有就合成循环 */
  scene(name, opts = {}) {
    const spec = SCENE_MAP[name] || SCENE_MAP.lobby;
    if (!opts.force && this.sceneName === name) return this.sceneName;
    this.sceneName = name;
    const url = assetUrl(spec.slot);
    if (url) {
      this.kit.stopBgm();
      this.kit.startAudioTrack(url);
      return name;
    }
    // 合成兜底：先停旧循环，再按场景换旋律
    this.kit.stopBgm();
    this.kit.startSynthBgm({ bpm: spec.bpm, notes: spec.scale });
    return name;
  }

  stopScene() {
    this.sceneName = null;
    this.kit.stopBgm();
  }

  /** 语音：有素材才播，没有就静默（不合成假人声，避免"机器人念台词"） */
  voice(who, kind = 'greet') {
    const url = voiceUrl(who, kind);
    if (!url) return null;
    return this._playFile(url, 0.8) ? url : null;
  }

  _playFile(url, gain) {
    if (typeof Audio !== 'function') return false;
    let pool = this._pools.get(url);
    if (!pool) {
      const els = [];
      for (let i = 0; i < SFX_POOL_SIZE; i += 1) {
        const a = new Audio(url);
        a.preload = 'auto';
        els.push(a);
      }
      pool = { els, i: 0 };
      this._pools.set(url, pool);
    }
    const el = pool.els[pool.i % pool.els.length];
    pool.i += 1;
    try {
      el.currentTime = 0;
      el.volume = Math.max(0, Math.min(1, gain == null ? 0.7 : gain * 2.2));
      el.muted = this.muted;
      const p = el.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  health() {
    return {
      ...this.kit.getAudioHealth(),
      scene: this.sceneName,
      assetHits: this._assetHits,
      synthHits: this._synthHits,
      assetReady: hasAsset('bgm.lobby'),
    };
  }

  stats() {
    return { cues: { ...this._cueCounts }, assetHits: this._assetHits, synthHits: this._synthHits, scene: this.sceneName };
  }
}

export { CUE_MAP, SCENE_MAP };