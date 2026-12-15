/**
 * DOM 渲染适配器：把 GameApp 状态交给 UiRoot 刷新。
 * 不另起 rAF；resize 仅记录尺寸，UI 使用相对布局自适应。
 */
export class DomRenderer {
  constructor(ui) {
    this.ui = ui;
    this.host = null;
  }
  async init(host) {
    this.host = host;
    this.ui.init(host);
  }
  render(state, deltaMs) {
    this.ui.render(state, deltaMs);
  }
  resize() { /* 相对布局，无需操作 */ }
  dispose() { this.ui.dispose(); }
}
