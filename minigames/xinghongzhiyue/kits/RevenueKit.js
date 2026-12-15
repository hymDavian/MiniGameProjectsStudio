/**
 * RevenueKit —— 收益抽象层（广告 / 订阅 / 内购 / 权益），与具体平台解耦。
 *
 * 为什么单独一层：本作确定要多平台（TapTap / 233 / 虎扑 / 抖音 / 微信），
 * 各家广告 SDK、支付、实名、软著要求都不一样。业务代码只允许认这一层的四个方法：
 *
 *   revenue.rewarded('result_gold')    看一次激励视频 → { ok, simulated, reason }
 *   revenue.shouldShowAds()            当前用户是否还该看到广告（订阅去广告）
 *   revenue.claimDaily('seal')         每日血印 → { ok, amount, already }
 *   revenue.purchase('sub_month')      内购/订阅 → { ok, reason, sku }
 *
 * 平台能力写在 PLATFORMS 里，新平台只加一条记录，不改玩法代码。
 * storage 注入是为了 node 侧能单测；浏览器侧传 localStorage 适配器。
 */

/**
 * 平台能力矩阵。ads/iap 都是"该平台是否支持"，不是"是否已接通"。
 * gate 记录「上架硬门槛」，是 2026-12 查各平台官方文档后的核对结果（详见 design/launch-readiness/08）。
 */
export const PLATFORMS = {
  web: {
    id: 'web', name: '浏览器 / 本地', ads: true, iap: false, sub: true, cloud: true,
    gate: { softwareCopyright: false, isbn: false, filing: false, entity: 'none' },
    note: '开发与自测环境：广告走本地占位、订阅走本地开通（权益真实落库，便于验收）',
  },
  taptap: {
    id: 'taptap', name: 'TapTap', ads: true, iap: false, sub: false, cloud: true,
    gate: { softwareCopyright: true, isbn: '仅内购需要', filing: true, entity: '个人可入驻' },
    note: '小游戏需软著 + ICP 核准；无版号不得含内购（IAA 可行）。广告走 Tap 广告 SDK',
  },
  hupu: {
    id: 'hupu', name: '虎扑', ads: true, iap: false, sub: false, cloud: true,
    gate: { softwareCopyright: '待确认', isbn: '仅内购需要', filing: '待确认', entity: 'AI 工坊个人创作者' },
    note: '网页游戏形态、AI 工坊上传审核；门槛细节未公开文档，需入驻后确认。有一键发帖战报的分发位',
  },
  p233: {
    id: 'p233', name: '233 乐园', ads: true, iap: false, sub: false, cloud: true,
    gate: { softwareCopyright: true, isbn: '仅内购需要', filing: true, entity: '需企业认证' },
    note: '企业认证 + 软著必填（缺软著直接驳回）；内购需版号 + 中宣部备案识别码；需健康忠告页/适龄提示/防沉迷',
  },
  douyin: {
    id: 'douyin', name: '抖音小游戏', ads: true, iap: false, sub: false, cloud: true,
    gate: { softwareCopyright: true, isbn: '仅内购需要', filing: true, entity: '企业或个人（认证）' },
    note: '软著是准入必需，名称须与软著完全一致；另需自审自查报告、小游戏备案（市宣 10~15 个工作日）+ ICP 备案',
  },
  wechat: {
    id: 'wechat', name: '微信小游戏', ads: true, iap: false, sub: false, cloud: true,
    gate: { softwareCopyright: 'IAA 视名称而定 / IAP 必需', isbn: '内购必需', filing: true, entity: '个人可上（无内购）' },
    note: 'IAA 需小游戏备案（前置审批）+ 小程序备案；纯广告可变现，流量主需累计独立访客；内购需版号+软著+虚拟支付',
  },
};

export const ENTITLE_KEY = 'scarlet-oath-entitlements';
export const DAILY_KEY = 'scarlet-oath-daily';

/** 从宿主对象判断平台；参数可注入，便于测试 */
export function detectPlatform(win) {
  if (!win) return 'web';
  try {
    if (win.tt?.createRewardedVideoAd) return 'douyin';
    if (win.wx?.createRewardedVideoAd) return 'wechat';
    const ua = String(win.navigator?.userAgent || '');
    if (/TapTap|taptap/i.test(ua)) return 'taptap';
    if (/hupu/i.test(ua)) return 'hupu';
    if (/233/i.test(ua)) return 'p233';
  } catch {}
  return 'web';
}

export function platformInfo(id) {
  return PLATFORMS[id] || PLATFORMS.web;
}

/** 本地日期键（跨天判定用本地时区，别用 UTC，否则凌晨领不到） */
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class RevenueKit {
  /**
   * @param {object} opts
   * @param {object} opts.bridge PlatformBridge（提供 showRewarded / 埋点）
   * @param {object} opts.storage { get(key, fallback), set(key, value) }
   * @param {object} opts.balance data/balance.json 里的 meta 段
   * @param {string} opts.platform 平台 id；缺省用 detectPlatform
   */
  constructor(opts = {}) {
    this.bridge = opts.bridge || null;
    this.storage = opts.storage || { get: () => null, set: () => false };
    this.platform = opts.platform || 'web';
    this.caps = platformInfo(this.platform);
    this.balance = opts.balance || {};
    this.ent = this._loadEntitlements();
    this.daily = this._loadDaily();
  }

  _loadEntitlements() {
    const raw = this.storage.get(ENTITLE_KEY, null) || {};
    return {
      adFree: !!raw.adFree,
      subUntil: Number(raw.subUntil) || 0,
      subSku: raw.subSku || '',
    };
  }

  _saveEntitlements() {
    this.storage.set(ENTITLE_KEY, { ...this.ent });
  }

  _loadDaily() {
    const raw = this.storage.get(DAILY_KEY, null) || {};
    return { day: raw.day || '', seal: raw.seal | 0, adSeal: raw.adSeal | 0 };
  }

  _saveDaily() {
    this.storage.set(DAILY_KEY, { ...this.daily });
  }

  // ---------------- 权益 ----------------

  get subscribed() {
    return this.ent.subUntil > Date.now();
  }

  /** 当前用户是否还要看广告：订阅或已购去广告则 false */
  shouldShowAds() {
    if (!this.caps.ads) return false;
    if (this.ent.adFree) return false;
    if (this.subscribed && this.balance.subAdFree !== false) return false;
    return true;
  }

  entitlementSummary() {
    return {
      platform: this.platform,
      platformName: this.caps.name,
      ads: this.caps.ads,
      iap: this.caps.iap,
      subscribed: this.subscribed,
      adFree: this.ent.adFree,
      subUntil: this.ent.subUntil,
      showAds: this.shouldShowAds(),
    };
  }

  /** 订阅开通（现在只做权益落库，支付由平台侧回调；无 iap 的平台走模拟） */
  grantSubscription(days = 30, sku = 'sub_month') {
    if (!this.caps.iap && !this.caps.sub) {
      return { ok: false, reason: 'no-iap-on-platform', platform: this.platform };
    }
    this.ent.subUntil = Math.max(Date.now(), this.ent.subUntil) + days * 86400000;
    this.ent.subSku = sku;
    if (this.balance.subAdFree !== false) this.ent.adFree = true;
    this._saveEntitlements();
    this.bridge?.track?.('sub_grant', { sku, days, platform: this.platform });
    return { ok: true, subUntil: this.ent.subUntil, adFree: this.ent.adFree };
  }

  /** 本地模拟开通（开发期用，上线换成平台支付回调） */
  grantLocalSubscription(days = 30) {
    this.ent.subUntil = Math.max(Date.now(), this.ent.subUntil) + days * 86400000;
    this.ent.adFree = true;
    this._saveEntitlements();
    return { ok: true, simulated: true, subUntil: this.ent.subUntil };
  }

  // ---------------- 广告 ----------------

  /** 统一激励视频入口：订阅/去广告用户直接返回 skipped，不发广告 */
  async rewarded(placement = 'default') {
    if (!this.shouldShowAds()) {
      this.bridge?.track?.('ad_skip_entitled', { placement });
      return { ok: false, skipped: true, reason: 'entitled' };
    }
    if (!this.bridge?.showRewarded) return { ok: false, reason: 'no-bridge' };
    return this.bridge.showRewarded(placement);
  }

  // ---------------- 每日 ----------------

  /** 每日血印：订阅直接领，非订阅看一次广告领少量 */
  async claimDaily(kind = 'seal') {
    const today = dayKey();
    if (this.daily.day !== today) {
      this.daily = { day: today, seal: 0, adSeal: 0 };
      this._saveDaily();
    }
    const subAmount = this.balance.subDailyBloodSeal ?? 5;
    const adAmount = this.balance.dailyAdBloodSeal ?? 2;

    if (this.subscribed) {
      if (this.daily.seal) return { ok: false, already: true, amount: 0 };
      this.daily.seal = subAmount;
      this._saveDaily();
      this.bridge?.track?.('daily_seal', { via: 'sub', amount: subAmount });
      return { ok: true, via: 'sub', amount: subAmount };
    }
    if (this.daily.adSeal) return { ok: false, already: true, amount: 0 };
    const r = await this.rewarded('daily_seal');
    if (!r.ok) return { ok: false, reason: r.reason || 'ad-failed' };
    this.daily.adSeal = adAmount;
    this._saveDaily();
    this.bridge?.track?.('daily_seal', { via: 'ad', amount: adAmount });
    return { ok: true, via: 'ad', amount: adAmount };
  }

  /** 今天还能领吗（UI 用） */
  dailyState() {
    const today = dayKey();
    const fresh = this.daily.day === today;
    return {
      day: today,
      claimed: fresh && (this.daily.seal > 0 || this.daily.adSeal > 0),
      via: fresh && this.daily.seal > 0 ? 'sub' : (fresh && this.daily.adSeal > 0 ? 'ad' : ''),
      channel: this.subscribed ? 'sub' : 'ad',
    };
  }

  // ---------------- 内购 ----------------

  /** 抽象购买入口：平台不支持就明确拒绝，业务层按 reason 降级 */
  async purchase(sku) {
    if (!this.caps.iap) {
      return { ok: false, reason: 'no-iap-on-platform', sku, platform: this.platform };
    }
    this.bridge?.track?.('iap_request', { sku, platform: this.platform });
    return { ok: false, reason: 'not-wired', sku, platform: this.platform };
  }
}