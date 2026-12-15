/**
 * PlatformBridge —— 宿主平台适配层（云存档 / 生命周期 / 激励视频 / 埋点 / 震动）。
 *
 * 现状：client.js 里到处 `window.OpenDesignGameSDK?.xxx`，本地跑时全是 undefined，
 * 于是存档只落 localStorage、切后台不暂停、没有任何埋点、广告无从接。
 *
 * 这一层做三件事：
 *   1. 检测宿主（design 容器 / 抖音 tt / 微信 wx / 纯浏览器）；
 *   2. 宿主缺失时提供一个**行为等价的本地 SDK**（localStorage 当云存档、visibilitychange 当生命周期），
 *      这样同一份业务代码在本地和线上走同一条路径，不用 if 分支；
 *   3. 广告和埋点在没有宿主时给可控的本地实现：激励视频显示 3 秒占位面板并返回 {simulated:true}，
 *      埋点只进内存环缓冲 + 控制台，保证流程能被完整验收。
 *
 * 依赖注入 window/document，node 侧可传假对象做单测。
 */

const ANALYTICS_MAX = 240;

export function detectHost(win) {
  if (!win) return 'node';
  if (win.tt && typeof win.tt.createRewardedVideoAd === 'function') return 'douyin';
  if (win.wx && typeof win.wx.createRewardedVideoAd === 'function') return 'wechat';
  if (win.OpenDesignGameSDK) return 'design';
  return 'web';
}

/** 本地 SDK：接口与宿主一致，行为退化为浏览器原生能力 */
export function createLocalSdk(win, doc) {
  const store = {
    get(k, fallback = null) {
      try {
        const raw = win.localStorage.getItem(k);
        return raw == null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(k, v) {
      try { win.localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
    },
  };

  const pauseHandlers = [];
  const emitPause = (paused) => {
    for (const fn of pauseHandlers) {
      try { fn(paused); } catch {}
    }
  };
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', () => emitPause(doc.hidden === true));
  }

  return {
    __local: true,
    storage: {
      async getJson(key, fallback = null) { return store.get(key, fallback); },
      async setJson(key, value) { return store.set(key, value); },
      async remove(key) { try { win.localStorage.removeItem(key); return true; } catch { return false; } },
    },
    lifecycle: {
      ready() {},
      gameplayStart() {},
      gameplayStop() {},
      onPauseChange(fn) { if (typeof fn === 'function') pauseHandlers.push(fn); },
    },
    platform: {
      onAudioChange(fn) { if (typeof fn === 'function') pauseHandlers.push((p) => fn({ muted: p })); },
    },
    haptics: {
      light() { try { win.navigator?.vibrate?.(8); } catch {} },
      medium() { try { win.navigator?.vibrate?.(18); } catch {} },
      heavy() { try { win.navigator?.vibrate?.(30); } catch {} },
    },
    reportEvent() { return false; },
  };
}

/** 把宿主缺失的洞补上，返回统一 SDK（不覆盖宿主已有实现） */
export function ensureSdk(win, doc) {
  if (!win) return null;
  if (!win.OpenDesignGameSDK) win.OpenDesignGameSDK = createLocalSdk(win, doc);
  const sdk = win.OpenDesignGameSDK;
  // 宿主版本可能缺 storage/lifecycle，用本地实现补齐（部分 SDK 只给了 lifecycle）
  if (!sdk.storage) sdk.storage = createLocalSdk(win, doc).storage;
  if (!sdk.lifecycle) sdk.lifecycle = createLocalSdk(win, doc).lifecycle;
  if (!sdk.haptics) sdk.haptics = createLocalSdk(win, doc).haptics;
  return sdk;
}

export class PlatformBridge {
  constructor(options = {}) {
    this.win = options.win || (typeof window !== 'undefined' ? window : null);
    this.doc = options.doc || (typeof document !== 'undefined' ? document : null);
    this.host = detectHost(this.win);
    this.sdk = ensureSdk(this.win, this.doc);
    this.analyticsBuffer = [];
    this.adHistory = [];
    this.adUnitId = options.adUnitId || '';
    // 按「广告位 × 平台」查 ID 的表，形如 { result_gold: { wechat: 'adunit-xx', douyin: 'yy' }, ... }
    this.adUnits = options.adUnits || null;
    this.mockAds = options.mockAds != null ? options.mockAds : this.host === 'web' || this.host === 'node';
    this.adTimeoutMs = options.adTimeoutMs || 12000;
    this._ads = new Map();
  }

  /** 解析某个广告位在当前宿主的 unit id；没配就退回单一 adUnitId，仍未配则空 */
  adUnitFor(placement = 'default') {
    const host = this.host === 'design' ? 'wechat' : this.host;
    const row = this.adUnits?.[placement] || this.adUnits?.default || null;
    const id = row ? (row[host] || row.default || '') : '';
    return id || this.adUnitId || '';
  }

  // ---------------- 埋点 ----------------

  track(name, params = {}) {
    const row = { name, params, ts: (typeof Date !== 'undefined' ? Date.now() : 0) };
    this.analyticsBuffer.push(row);
    if (this.analyticsBuffer.length > ANALYTICS_MAX) this.analyticsBuffer.shift();
    try {
      const sdk = this.sdk;
      if (sdk?.reportEvent) sdk.reportEvent(name, params);
      else if (this.win?.tt?.reportAnalytics) this.win.tt.reportAnalytics(name, params);
      else if (this.win?.wx?.reportAnalytics) this.win.wx.reportAnalytics(name, params);
    } catch {}
    if (this.win?.__omDebug) this.win.console?.debug?.('[track]', name, params);
    return row;
  }

  analyticsTail(n = 40) {
    return this.analyticsBuffer.slice(-n);
  }

  analyticsCounts() {
    const out = {};
    for (const row of this.analyticsBuffer) out[row.name] = (out[row.name] || 0) + 1;
    return out;
  }

  // ---------------- 激励视频 ----------------

  /**
   * 播放激励视频。返回 { ok, simulated, placement, reason }
   * ok=true 才发奖；客户端永远按这个契约处理，不关心是真广告还是占位。
   */
  async showRewarded(placement = 'default') {
    this.track('ad_request', { placement });
    let result;
    if (this.host === 'douyin' || this.host === 'wechat') {
      result = await this._showHostRewarded(placement);
    } else if (this.mockAds) {
      result = await this._showMockRewarded(placement);
    } else {
      result = { ok: false, simulated: false, placement, reason: 'no-host' };
    }
    this.adHistory.push({ placement, ...result, ts: Date.now?.() || 0 });
    if (this.adHistory.length > 40) this.adHistory.shift();
    this.track(result.ok ? 'ad_reward' : 'ad_fail', { placement, simulated: !!result.simulated, reason: result.reason || '' });
    return result;
  }

  async _showHostRewarded(placement) {
    const api = this.win.tt || this.win.wx;
    const unit = this.adUnitFor(placement);
    if (!api || !unit) return { ok: false, simulated: false, placement, reason: 'no-ad-unit' };
    try {
      if (!this._ads.has(unit)) {
        this._ads.set(unit, api.createRewardedVideoAd({ adUnitId: unit }));
      }
      const ad = this._ads.get(unit);
      return await new Promise((resolve) => {
        let settled = false;
        // 兜底超时：宿主不回调（无网、SDK 卡住）时必须解开，否则按钮永久"处理中"
        const timer = setTimeout(() => done({ ok: false, simulated: false, placement, reason: 'timeout' }), this.adTimeoutMs);
        function done(r) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(r);
        }
        ad.onClose?.((res) => {
          const ok = res == null || res.isEnded === true;
          done({ ok, simulated: false, placement, reason: ok ? '' : 'not-finished' });
        });
        ad.onError?.((err) => done({ ok: false, simulated: false, placement, reason: String(err?.errMsg || err?.errCode || 'ad-error') }));
        ad.load?.().then?.(() => ad.show?.()).catch?.(() => done({ ok: false, simulated: false, placement, reason: 'load-failed' }));
      });
    } catch (err) {
      return { ok: false, simulated: false, placement, reason: String(err?.message || err) };
    }
  }

  /** 本地占位广告：3 秒面板，用于在没有宿主时验证发奖链路 */
  _showMockRewarded(placement) {
    const doc = this.doc;
    if (!doc || !doc.body) {
      return Promise.resolve({ ok: true, simulated: true, placement, reason: 'headless' });
    }
    return new Promise((resolve) => {
      const wrap = doc.createElement('div');
      wrap.className = 'ad-mock';
      wrap.innerHTML = `<div class="ad-mock-box"><div class="ad-mock-tag">模拟激励视频</div>
        <div class="ad-mock-tip">位置：${placement}</div>
        <div class="ad-mock-count">3</div>
        <div class="ad-mock-hint">上线后此处为真实广告</div></div>`;
      doc.body.appendChild(wrap);
      const counter = wrap.querySelector('.ad-mock-count');
      let left = 3;
      const timer = setInterval(() => {
        left -= 1;
        if (counter) counter.textContent = String(Math.max(0, left));
        if (left <= 0) {
          clearInterval(timer);
          wrap.remove();
          resolve({ ok: true, simulated: true, placement, reason: '' });
        }
      }, 1000);
    });
  }

  // ---------------- 分享 / 发帖 ----------------

  /**
   * 统一分享口。虎扑走「一键发帖」，微信/抖音走平台分享卡片，其余退化为复制文案。
   * payload: { title, desc, text, query, imageUrl }
   * 返回 { ok, channel, simulated, reason }
   *
   * 为什么单独抽：战报是三家平台都最强的自然流量入口（尤其虎扑的步行街闭环），
   * 但各家 API 名字、回调形态完全不同，业务侧只该拿到 ok / 文案。
   */
  async share(payload = {}) {
    const p = payload || {};
    this.track('share_request', { host: this.host, hasText: !!p.text });
    let res;
    if (this.host === 'wechat') res = await this._shareWechat(p);
    else if (this.host === 'douyin') res = await this._shareDouyin(p);
    else if (this.host === 'design' || typeof this.sdk?.share?.post === 'function') res = await this._shareHostPost(p);
    else res = await this._shareClipboard(p);
    this.track(res.ok ? 'share_ok' : 'share_fail', {
      channel: res.channel, simulated: !!res.simulated, reason: res.reason || '',
    });
    return res;
  }

  async _shareWechat(p) {
    const wx = this.win?.wx;
    if (!wx?.shareAppMessage) return this._shareClipboard(p, 'wechat');
    try {
      wx.shareAppMessage({ title: p.title || '', imageUrl: p.imageUrl || '', query: p.query || '' });
      return { ok: true, channel: 'wechat', simulated: false };
    } catch (err) {
      return { ok: false, channel: 'wechat', reason: String(err?.errMsg || err?.message || err) };
    }
  }

  async _shareDouyin(p) {
    const tt = this.win?.tt;
    if (!tt?.shareAppMessage) return this._shareClipboard(p, 'douyin');
    try {
      await new Promise((resolve) => {
        let settled = false;
        const done = () => { if (!settled) { settled = true; resolve(); } };
        try {
          tt.shareAppMessage({
            title: p.title || '',
            desc: p.desc || p.text || '',
            imageUrl: p.imageUrl || '',
            query: p.query || '',
            success: done,
            fail: done,
            complete: done,
          });
        } catch { done(); }
        setTimeout(done, 4000);
      });
      return { ok: true, channel: 'douyin', simulated: false };
    } catch (err) {
      return { ok: false, channel: 'douyin', reason: String(err?.errMsg || err?.message || err) };
    }
  }

  /** 宿主自带发帖能力（虎扑 AI 工坊的「一键发帖」按这个形状接） */
  async _shareHostPost(p) {
    const post = this.sdk?.share?.post;
    if (typeof post !== 'function') return this._shareClipboard(p, 'clipboard');
    try {
      const r = await post({ title: p.title || '', text: p.text || '', imageUrl: p.imageUrl || '' });
      return { ok: r !== false, channel: 'host-post', simulated: false, reason: r === false ? 'rejected' : '' };
    } catch (err) {
      return { ok: false, channel: 'host-post', reason: String(err?.message || err) };
    }
  }

  async _shareClipboard(p, channel = 'clipboard') {
    const text = [p.title, p.text].filter(Boolean).join('\n');
    try {
      const clip = this.win?.navigator?.clipboard;
      if (clip?.writeText) {
        await clip.writeText(text);
        return { ok: true, channel, simulated: this.host === 'web' };
      }
    } catch {}
    return { ok: false, channel, reason: 'no-clipboard' };
  }

  // ---------------- 云存档 ----------------

  async load(key, fallback = null) {
    try {
      const v = await this.sdk?.storage?.getJson?.(key, fallback);
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  }

  async save(key, value) {
    try {
      return !!(await this.sdk?.storage?.setJson?.(key, value));
    } catch {
      return false;
    }
  }

  // ---------------- 生命周期 / 震动 ----------------

  onPauseChange(fn) {
    try { this.sdk?.lifecycle?.onPauseChange?.(fn); } catch {}
  }

  ready() { try { this.sdk?.lifecycle?.ready?.(); } catch {} }
  gameplayStart() { try { this.sdk?.lifecycle?.gameplayStart?.(); } catch {} }
  gameplayStop() { try { this.sdk?.lifecycle?.gameplayStop?.(); } catch {} }

  haptic(kind = 'light') {
    try { this.sdk?.haptics?.[kind]?.(); } catch {}
  }
}