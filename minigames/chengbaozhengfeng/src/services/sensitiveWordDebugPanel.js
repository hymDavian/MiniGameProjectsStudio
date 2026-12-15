/**
 * 敏感词诊断入口 —— 应用内轻量按钮（非独立页面）。
 *
 * 默认不展示；仅在 URL ?swDebug=1 或 bootstrapSensitiveWordDebug({ force: true }) 时显示。
 * 可输入待测文案，只显示「通过 / 未通过」，**永不打印命中词**。
 */
import { sensitiveWord } from "./SensitiveWordService.js";
function shouldEnable(force) {
    return force === true || sensitiveWord.shouldShowDebugPanel();
}
/** 游戏启动时可选调用：默认不显示诊断入口。 */
export function bootstrapSensitiveWordDebug(options = {}) {
    mountSensitiveWordDebugPanel(options);
}
export function mountSensitiveWordDebugPanel(options = {}) {
    if (typeof document === 'undefined')
        return;
    if (!shouldEnable(options.force))
        return;
    if (document.getElementById('sw-diagnostics-trigger') ||
        document.getElementById('sw-diagnostics-panel')) {
        return;
    }
    const trigger = document.createElement('button');
    trigger.id = 'sw-diagnostics-trigger';
    trigger.type = 'button';
    trigger.textContent = 'SW';
    trigger.style.cssText = [
        'position:fixed',
        'right:14px',
        'bottom:14px',
        'z-index:99998',
        'height:34px',
        'padding:0 12px',
        'border:0',
        'border-radius:999px',
        'background:#0f172a',
        'color:#fff',
        'font:700 12px/34px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
        'box-shadow:0 10px 26px rgba(15,23,42,.28)',
        'cursor:pointer',
        'letter-spacing:.03em',
    ].join(';');
    const openPanel = () => {
        const existing = document.getElementById('sw-diagnostics-panel');
        if (existing) {
            existing.remove();
            return;
        }
        const panel = document.createElement('div');
        panel.id = 'sw-diagnostics-panel';
        panel.style.cssText = [
            'position:fixed',
            'right:14px',
            'bottom:58px',
            'z-index:99999',
            'width:360px',
            'max-width:calc(100vw - 28px)',
            'box-sizing:border-box',
            'padding:14px',
            'background:#fff',
            'color:#111827',
            'border-radius:16px',
            'font:12px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
            'box-shadow:0 24px 65px rgba(15,23,42,.26)',
            'border:1px solid #e5e7eb',
        ].join(';');
        panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:10px">
        <div>
          <div style="font-size:15px;font-weight:750;color:#0f172a">敏感词诊断</div>
          <div style="font-size:12px;color:#64748b">只测通过/拦截，不显示命中词</div>
        </div>
        <button type="button" data-close style="border:0;background:#f1f5f9;color:#475569;border-radius:999px;width:28px;height:28px;cursor:pointer">×</button>
      </div>
      <label style="display:block;margin-bottom:6px;color:#475569">场景
        <select data-scene style="width:100%;margin-top:4px;padding:8px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc">
          <option value="default">default</option>
          <option value="nickname">nickname</option>
          <option value="chat">chat</option>
          <option value="room">room</option>
          <option value="ugc">ugc</option>
        </select>
      </label>
      <label style="display:flex;align-items:center;gap:6px;margin-bottom:8px;color:#475569">
        <input data-required type="checkbox" /> required（空内容也拦截）
      </label>
      <textarea data-input rows="3" placeholder="输入待测文案" style="width:100%;box-sizing:border-box;padding:8px;border:1px solid #e2e8f0;border-radius:10px;resize:vertical;margin-bottom:8px"></textarea>
      <button type="button" data-run style="width:100%;height:36px;border:0;border-radius:10px;background:#0f172a;color:#fff;font-weight:700;cursor:pointer;margin-bottom:8px">检测</button>
      <div data-result style="padding:9px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:9px;color:#334155;min-height:40px">等待检测…</div>
      <div data-log style="max-height:160px;overflow:auto;white-space:pre-wrap;background:#0f172a;color:#dbeafe;padding:10px;border-radius:12px;font-size:11px"></div>
    `;
        document.body.appendChild(panel);
        const inputEl = panel.querySelector('[data-input]');
        const sceneEl = panel.querySelector('[data-scene]');
        const requiredEl = panel.querySelector('[data-required]');
        const resultEl = panel.querySelector('[data-result]');
        const logEl = panel.querySelector('[data-log]');
        const refreshLog = () => {
            const diags = sensitiveWord.getDiagnostics();
            logEl.textContent = diags.length
                ? diags.map((d) => `[${d.time}] ${d.event}: ${d.detail}`).join('\n')
                : '(暂无日志)';
        };
        const run = () => {
            const scene = sceneEl.value;
            const result = sensitiveWord.validate(inputEl.value, {
                scene,
                required: requiredEl.checked,
            });
            if (result.ok) {
                resultEl.style.color = '#166534';
                resultEl.textContent = '通过：未拦截';
            }
            else {
                resultEl.style.color = '#b91c1c';
                // 可显示统一玩家文案；禁止附加 hitWordForLog
                resultEl.textContent = `未通过 [${result.reason}] ${result.message}`;
            }
            refreshLog();
        };
        panel.querySelector('[data-close]')?.addEventListener('click', () => panel.remove());
        panel.querySelector('[data-run]')?.addEventListener('click', run);
        refreshLog();
    };
    window.__showSensitiveWordDiagnostics = openPanel;
    trigger.addEventListener('click', openPanel);
    document.body.appendChild(trigger);
}
