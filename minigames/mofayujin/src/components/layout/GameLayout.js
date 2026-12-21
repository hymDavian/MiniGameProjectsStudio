/** Shared CSS-pixel layout for game HUDs. Background/world keep the full viewport.
 * No game loop, input handlers, user-agent database or host dependency.
 */
const SIDES = ['top', 'right', 'bottom', 'left'];
const DEFAULT_PROFILES = {
  phonePortrait: { top: 56, right: 16, bottom: 28, left: 16 },
  phoneLandscape: { top: 16, right: 56, bottom: 28, left: 56 },
  tablet: { top: 24, right: 24, bottom: 24, left: 24 },
  desktop: { top: 16, right: 16, bottom: 16, left: 16 },
};
const number = value => typeof value === 'number' && isFinite(value) && value >= 0 ? value : 0;
const pixels = value => { const n = parseFloat(value); return isFinite(n) && n >= 0 ? n : 0; };

/** Pure policy: defaults are configurable design margins, NOT measured camera sizes.
 * Environment/injected insets are in the root's CSS-pixel coordinates.
 */
export function resolveGameLayout(width, height, options = {}) {
  width = number(width); height = number(height);
  const landscape = width > height;
  const short = Math.min(width, height), long = Math.max(width, height);
  let profile = options.profile || 'auto';
  if (profile === 'auto') {
    profile = short <= 600 && (long <= 1100 || options.coarsePointer) ? 'phone'
      : short <= 1024 && (options.coarsePointer || width < 1100) ? 'tablet' : 'desktop';
  }
  const key = profile === 'phone' ? (landscape ? 'phoneLandscape' : 'phonePortrait')
    : profile === 'tablet' ? 'tablet' : 'desktop';
  const policy = Object.assign({}, DEFAULT_PROFILES[key], (options.profiles || {})[key], options.margin);
  const insets = {};
  SIDES.forEach(side => { insets[side] = Math.max(number(policy[side]), number((options.insets || {})[side])); });
  // Keep a usable rectangle in tiny embedded views. Menus must reflow/scroll when constrained.
  let constrained = false;
  [['left', 'right', width], ['top', 'bottom', height]].forEach(([a, b, size]) => {
    const total = insets[a] + insets[b], available = Math.max(0, size - Math.min(96, size));
    if (total > available) {
      const ratio = total ? available / total : 0;
      insets[a] *= ratio; insets[b] *= ratio; constrained = true;
    }
  });
  const safeRect = { x: insets.left, y: insets.top,
    width: Math.max(0, width - insets.left - insets.right),
    height: Math.max(0, height - insets.top - insets.bottom),
    right: width - insets.right, bottom: height - insets.bottom };
  return { width, height, profile, orientation: landscape ? 'landscape' : 'portrait', insets, safeRect, constrained };
}

export class GameLayout {
  constructor(root, options = {}) {
    if (!root || !root.ownerDocument) throw new Error('GameLayout requires a game root');
    this.root = root; this.options = options;
    this.document = root.ownerDocument; this.window = this.document.defaultView;
    this.listeners = new Set(); this.disposed = false; this.timer = null;
    this.previous = {}; this.written = {};
    // Persistent standard-env probe; old browsers retain the ordinary zero values.
    this.probe = this.document.createElement('div');
    this.probe.setAttribute('aria-hidden', 'true');
    this.probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;width:0;height:0;padding:0;border:0;';
    SIDES.forEach(side => { this.probe.style.setProperty('padding-' + side, 'env(safe-area-inset-' + side + ', 0px)'); });
    (this.document.body || this.document.documentElement).appendChild(this.probe);
    this.onChange = () => {
      this.refresh();
      this.window.clearTimeout(this.timer);
      this.timer = this.window.setTimeout(() => { this.timer = null; this.refresh(); }, 80);
    };
    this.window.addEventListener('resize', this.onChange);
    this.window.addEventListener('orientationchange', this.onChange);
    this.document.addEventListener('visibilitychange', this.onChange);
    this.visualViewport = this.window.visualViewport;
    if (this.visualViewport) this.visualViewport.addEventListener('resize', this.onChange);
    // Enhancement only. Chrome 60 uses the window/visibility events above.
    if (this.window.ResizeObserver) {
      this.observer = new this.window.ResizeObserver(this.onChange);
      this.observer.observe(root);
    }
    this.refresh();
  }
  refresh() {
    if (this.disposed) return this.snapshot;
    const root = this.root, win = this.window;
    const full = root === this.document.documentElement || root === this.document.body;
    const rect = full ? { top: 0, left: 0, right: win.innerWidth, bottom: win.innerHeight, width: win.innerWidth, height: win.innerHeight } : root.getBoundingClientRect();
    const width = full ? win.innerWidth : root.clientWidth;
    const height = full ? win.innerHeight : root.clientHeight;
    const scaleX = width > 0 && rect.width > 0 ? rect.width / width : 1;
    const scaleY = height > 0 && rect.height > 0 ? rect.height / height : 1;
    const style = win.getComputedStyle(this.probe);
    const rootStyle = win.getComputedStyle(this.document.documentElement);
    let injected = typeof this.options.insets === 'function' ? this.options.insets() : this.options.insets;
    injected = injected || {};
    const env = {};
    SIDES.forEach(side => {
      env[side] = Math.max(
        pixels(style.getPropertyValue('padding-' + side)),
        pixels(rootStyle.getPropertyValue('--pm-preview-safe-area-' + side)),
        number(injected[side]),
      );
    });
    // An already inset parent consumes physical insets once, never twice.
    const insets = {
      top: Math.max(0, env.top - rect.top) / scaleY,
      left: Math.max(0, env.left - rect.left) / scaleX,
      right: Math.max(0, rect.right - (win.innerWidth - env.right)) / scaleX,
      bottom: Math.max(0, rect.bottom - (win.innerHeight - env.bottom)) / scaleY,
    };
    const coarsePointer = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
    const next = resolveGameLayout(width, height, Object.assign({}, this.options, { insets, coarsePointer }));
    next.dpr = win.devicePixelRatio || 1;
    const changed = JSON.stringify(next) !== JSON.stringify(this.snapshot);
    this.snapshot = next;
    SIDES.forEach(side => this.write('--pm-ui-' + side, next.insets[side] + 'px'));
    this.write('--pm-safe-width', next.safeRect.width + 'px');
    this.write('--pm-safe-height', next.safeRect.height + 'px');
    if (changed) this.listeners.forEach(listener => listener(next));
    return next;
  }
  write(name, value) {
    if (!(name in this.previous)) this.previous[name] = { value: this.root.style.getPropertyValue(name), priority: this.root.style.getPropertyPriority(name) };
    if (this.written[name] !== value) { this.root.style.setProperty(name, value); this.written[name] = value; }
  }
  getSnapshot() { return this.snapshot; }
  /** Translate the same rectangle into a nested renderer's CSS pixels, including CSS scale.
   * Use the returned safeRect for BOTH drawing and hit-testing. Never multiply insets by DPR.
   */
  forElement(element) {
    if (!element || element === this.root) return this.snapshot;
    const parent = this.root.getBoundingClientRect(), child = element.getBoundingClientRect();
    const p = this.snapshot, s = p.safeRect;
    const px = p.width && parent.width ? parent.width / p.width : 1;
    const py = p.height && parent.height ? parent.height / p.height : 1;
    const cx = child.width && element.clientWidth ? child.width / element.clientWidth : 1;
    const cy = child.height && element.clientHeight ? child.height / element.clientHeight : 1;
    const width = element.clientWidth, height = element.clientHeight;
    const x = Math.min(width, Math.max(0, (parent.left + s.x * px - child.left) / cx));
    const y = Math.min(height, Math.max(0, (parent.top + s.y * py - child.top) / cy));
    const right = Math.max(x, Math.min(width, (parent.left + s.right * px - child.left) / cx));
    const bottom = Math.max(y, Math.min(height, (parent.top + s.bottom * py - child.top) / cy));
    return Object.assign({}, p, { width, height,
      insets: { top: y, right: width - right, bottom: height - bottom, left: x },
      safeRect: { x, y, right, bottom, width: right - x, height: bottom - y } });
  }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  configure(options) { this.options = Object.assign({}, this.options, options); return this.refresh(); }
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.window.clearTimeout(this.timer);
    this.window.removeEventListener('resize', this.onChange);
    this.window.removeEventListener('orientationchange', this.onChange);
    this.document.removeEventListener('visibilitychange', this.onChange);
    if (this.visualViewport) this.visualViewport.removeEventListener('resize', this.onChange);
    if (this.observer) this.observer.disconnect();
    this.listeners.clear();
    if (this.probe.parentNode) this.probe.parentNode.removeChild(this.probe);
    Object.keys(this.written).forEach(name => {
      if (this.root.style.getPropertyValue(name) === this.written[name]) {
        const old = this.previous[name];
        if (old.value) this.root.style.setProperty(name, old.value, old.priority);
        else this.root.style.removeProperty(name);
      }
    });
  }
}
