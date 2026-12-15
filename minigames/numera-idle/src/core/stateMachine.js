const ALLOWED = {
  loading: ["menu", "playing"],
  menu: ["playing", "loading"],
  playing: ["paused", "menu"],
  paused: ["playing", "menu"],
};

export class StateMachine {
  constructor(initial = "loading") {
    this.current = initial;
    this.listeners = [];
  }
  get state() { return this.current; }
  is(s) { return this.current === s; }
  setState(next) {
    const prev = this.current;
    if (next === prev) return true;
    if (!ALLOWED[prev] || ALLOWED[prev].indexOf(next) === -1) {
      console.warn(`[state] 非法迁移 ${prev} -> ${next}`);
      return false;
    }
    this.current = next;
    for (const l of this.listeners.slice()) { try { l(next, prev); } catch (e) { console.error("[state] 监听器异常", e); } }
    return true;
  }
  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }
}
