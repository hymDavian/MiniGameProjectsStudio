// Foreground-session clock, not an authoritative economic/anti-cheat clock.
// HTTP Date is sampled without reading any configuration body. No wall-clock fallback.
export const DAILY_SEED_NAMESPACE = 'greenhouse-daily-v1:';

export function dailySeed(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  // FNV-1a over a versioned, fixed UTF-16 ASCII string. Same UTC day => same uint32 seed.
  const text = DAILY_SEED_NAMESPACE + day;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function dayUTC(now) {
  return Number.isFinite(now) ? new Date(now).toISOString().slice(0, 10) : null;
}

const unavailable = () => ({ now: null, day: null, seed: null, available: false });

export class TrustedClock {
  constructor({
    fetchImpl = globalThis.fetch?.bind(globalThis),
    performanceRef = globalThis.performance,
    documentRef = globalThis.document,
    windowRef = globalThis.window,
    // This public metadata URL is already requested by boot.js. Never read its body.
    url = new URL('../runtime/project-meta.json', import.meta.url).href,
    origin = globalThis.location?.origin,
    timeoutMs = 8000,
    onChange = () => {},
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.performance = performanceRef;
    this.document = documentRef;
    this.window = windowRef;
    this.url = url;
    this.origin = origin;
    this.timeoutMs = timeoutMs;
    this.onChange = onChange;
    this.anchor = null;
    this.lastNow = null;
    this.destroyed = false;
    this.flight = null;
    this.generation = 0;
    this.controller = null;
    this.cancelSample = null;
    this.onVisibility = () => {
      this.invalidate();
      if (this.document?.visibilityState !== 'hidden') void this.sync();
    };
    this.onPageHide = () => this.invalidate();
    this.onPageShow = () => {
      this.invalidate();
      if (this.document?.visibilityState !== 'hidden') void this.sync();
    };
    this.document?.addEventListener('visibilitychange', this.onVisibility);
    this.window?.addEventListener('pagehide', this.onPageHide);
    this.window?.addEventListener('pageshow', this.onPageShow);
  }

  invalidate() {
    this.generation += 1;
    this.anchor = null;
    this.lastNow = null;
    this.controller?.abort();
    this.cancelSample?.();
    this.flight = null;
    if (!this.destroyed) this.onChange(this.snapshot());
  }

  snapshot() {
    if (this.destroyed || !this.anchor || this.document?.visibilityState === 'hidden') return unavailable();
    const tick = this.performance?.now();
    if (!Number.isFinite(tick) || tick < this.anchor.tick) return unavailable();
    const now = this.anchor.server + tick - this.anchor.tick;
    if (this.lastNow !== null && now < this.lastNow) return unavailable();
    this.lastNow = now;
    const day = dayUTC(now);
    return { now, day, seed: dailySeed(day), available: true };
  }

  sync() {
    if (this.destroyed || this.document?.visibilityState === 'hidden') return Promise.resolve(unavailable());
    // Keep one foreground anchor. Coarse Date resampling must never rewind an active session.
    const current = this.snapshot();
    if (current.available) return Promise.resolve(current);
    if (this.flight) return this.flight;
    const generation = this.generation;
    const promise = Promise.resolve().then(() => this.sample(generation));
    this.flight = promise;
    void promise.finally(() => { if (this.flight === promise) this.flight = null; });
    return promise;
  }

  async sample(generation) {
    let timer;
    let controller;
    let cancelSample;
    try {
      const url = new URL(this.url);
      if (!this.origin || url.origin !== this.origin || !/^https?:$/.test(url.protocol)) return unavailable();
      if (!this.fetchImpl || typeof this.performance?.now !== 'function') return unavailable();
      const started = this.performance.now();
      if (!Number.isFinite(started)) return unavailable();
      controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this.controller = controller;
      // Request cache-busting uses only a monotonic counter, never local time or account data.
      url.searchParams.set('_pm_clock', String(generation) + '-' + String(started));
      const cancelled = new Promise((_, reject) => {
        cancelSample = () => reject(new Error('CLOCK_SAMPLE_CANCELLED'));
        this.cancelSample = cancelSample;
        timer = setTimeout(() => { controller?.abort(); cancelSample(); }, this.timeoutMs);
      });
      const response = await Promise.race([this.fetchImpl(url.href, {
        method: 'GET', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
        headers: { 'Cache-Control': 'no-cache' }, ...(controller ? { signal: controller.signal } : {}),
      }), cancelled]);
      const received = this.performance.now();
      // Only headers are inspected. Cancel the unread metadata body when supported.
      if (response.body?.cancel) void response.body.cancel().catch(() => {});
      if (!response.ok || (response.url && new URL(response.url).origin !== this.origin)) return unavailable();
      const dateHeader = response.headers.get('Date');
      const ageHeader = response.headers.get('Age');
      if (ageHeader !== null && (!/^\d+$/.test(ageHeader) || Number(ageHeader) > 0)) return unavailable();
      if (!dateHeader || !/ GMT$/.test(dateHeader)) return unavailable();
      const server = Date.parse(dateHeader);
      if (!Number.isFinite(server) || !Number.isFinite(received) || received < started || received - started > this.timeoutMs) return unavailable();
      if (this.destroyed || generation !== this.generation || this.document?.visibilityState === 'hidden') return unavailable();
      this.anchor = { server: server + (received - started) / 2, tick: received };
      this.lastNow = null;
      const result = this.snapshot();
      this.onChange(result);
      return result;
    } catch {
      return unavailable();
    } finally {
      clearTimeout(timer);
      if (this.controller === controller) this.controller = null;
      if (this.cancelSample === cancelSample) this.cancelSample = null;
      if (!this.destroyed && generation === this.generation && !this.anchor) this.onChange(unavailable());
    }
  }

  async time() {
    const current = this.snapshot();
    return current.available ? current : this.sync();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.invalidate();
    this.document?.removeEventListener('visibilitychange', this.onVisibility);
    this.window?.removeEventListener('pagehide', this.onPageHide);
    this.window?.removeEventListener('pageshow', this.onPageShow);
    this.onChange = () => {};
  }
}
