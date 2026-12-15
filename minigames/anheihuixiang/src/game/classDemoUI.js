/**
 * 职业卡 15 秒试玩条：只读取 world.demoState，不持有业务状态。
 * 试玩期间显示倒计时与“开始第1层/返回选择”；正式开局或取消后自动隐藏。
 */
const CSS = `
.de-class-demo {
  position: absolute; top: 8px; left: 50%; transform: translateX(-50%);
  z-index: 82; display: flex; align-items: center; gap: 8px;
  max-width: min(420px, calc(100% - 24px)); padding: 7px 10px;
  border: 1px solid rgba(242, 212, 92, 0.5); border-radius: 4px;
  background: rgba(10, 11, 15, 0.88); box-shadow: 0 4px 18px rgba(0, 0, 0, 0.5);
  color: #e9e2d2; font-size: 12px; line-height: 1.35; pointer-events: none;
}
.de-class-demo[hidden] { display: none; }
.de-class-demo__info { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.de-class-demo__hint { color: #8f897c; font-size: 10px; }
.de-class-demo .de-btn { pointer-events: auto; min-height: 26px; padding: 3px 8px; font-size: 11px; flex: 0 0 auto; }
@media (orientation: landscape) and (max-height: 520px) {
  .de-class-demo { top: 4px; padding: 5px 8px; font-size: 11px; }
  .de-class-demo .de-btn { min-height: 24px; font-size: 10px; }
}
`;

export function mountClassDemoUI({ host, events, state, world, frame }) {
    const doc = host.ownerDocument;
    const style = doc.createElement('style');
    style.setAttribute('data-ui-id', 'classDemo.styles');
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);

    const section = doc.createElement('section');
    section.className = 'de-class-demo';
    section.setAttribute('data-ui-id', 'classDemo.banner');
    section.setAttribute('aria-live', 'polite');
    section.hidden = true;
    section.innerHTML = `
      <span class="de-class-demo__info" data-ui-id="classDemo.info"></span>
      <button type="button" class="de-btn de-btn--small de-btn--primary" data-demo-action="start" data-ui-id="classDemo.start">开始第1层</button>
      <button type="button" class="de-btn de-btn--small" data-demo-action="cancel" data-ui-id="classDemo.cancel">返回选择</button>`;
    host.appendChild(section);

    const info = section.querySelector('[data-ui-id="classDemo.info"]');
    let disposed = false;
    let sig = '';

    const snapshot = () => world.world?.demoState || null;

    function render() {
        if (disposed) return;
        const demo = snapshot();
        if (!demo) {
            if (!section.hidden) section.hidden = true;
            sig = '';
            return;
        }
        const seconds = Math.max(0, Math.ceil(demo.remainingMs / 1000));
        const finished = demo.finished === true;
        const nextSig = `${demo.classId}|${finished ? 'end' : seconds}|${demo.casts || 0}|${state.state}`;
        if (nextSig === sig && !section.hidden) return;
        sig = nextSig;
        section.hidden = false;
        info.innerHTML = finished
            ? `${demo.className}试玩结束 · 已自动释放 ${demo.casts || 0} 次技能`
            : `${demo.className}试玩 ${seconds}s · <span class="de-class-demo__hint">移动或点技能打木桩</span>`;
    }

    function onClick(event) {
        const button = event.target.closest?.('[data-demo-action]');
        if (!button || !section.contains(button)) return;
        event.preventDefault();
        event.stopPropagation();
        if (button.dataset.demoAction === 'start') events.emit('game:classDemoStart');
        else events.emit('game:classDemoCancel');
        render();
    }

    section.addEventListener('click', onClick);
    const unsubscribeFrame = frame?.add ? frame.add(render) : () => { };
    const unsubscribeStore = world.store?.subscribe ? world.store.subscribe(render) : () => { };
    render();

    return function dispose() {
        if (disposed) return;
        disposed = true;
        try { unsubscribeFrame(); } catch { /* ignore */ }
        try { unsubscribeStore(); } catch { /* ignore */ }
        section.removeEventListener('click', onClick);
        section.remove();
        style.remove();
    };
}