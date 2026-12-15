/**
 * 皮肤音效槽位：按槽位懒加载并播放本地音频。
 * M3 首版槽位可留空：未注册或资源缺失时静默，不阻塞玩法；后续挂入拾取/产出/事件音效。
 */
import { resolveAssetUrl } from "./asset-loader.js";

export class AudioBank {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.slots = {};
    this._ctx = null;
    this._bufCache = {};
    this.muted = false;
  }

  /** 登记槽位音频引用（相对当前皮肤包）。 */
  register(slot, src) {
    this.slots[slot] = src;
  }

  /** 播放指定槽位；无音频 / 失败则静默返回。 */
  async play(slot) {
    if (this.muted) return;
    const src = this.slots[slot];
    if (!src) return;
    try {
      const url = await resolveAssetUrl(src, this.baseUrl);
      if (!url) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this._ctx = this._ctx || new Ctx();
      if (this._ctx.state === "suspended") await this._ctx.resume();
      if (!this._bufCache[url]) {
        const raw = await (await fetch(url)).arrayBuffer();
        this._bufCache[url] = await this._ctx.decodeAudioData(raw);
      }
      const node = this._ctx.createBufferSource();
      node.buffer = this._bufCache[url];
      node.connect(this._ctx.destination);
      node.start();
    } catch {
      /* 音频缺失不阻塞 */
    }
  }
}
