/**
 * 只读快照 + 唯一写入口。系统层通过 mutate 原地改 draft，改完统一通知订阅者。
 */
export class Store {
  constructor(initial) {
    this.state = initial;
    this.listeners = [];
  }
  get() { return this.state; }
  mutate(mutator) {
    mutator(this.state);
    for (const listener of this.listeners.slice()) {
      try { listener(this.state); } catch (err) { console.error("[store] 订阅者异常", err); }
    }
  }
  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }
}
