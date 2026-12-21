// 倍速档位与帧时间缩放的纯逻辑回归（Node / 浏览器均可运行）。
import { SPEED_STEPS, normalizeSpeed, nextSpeed, scaledFrameMs, maxStepsForSpeed } from '../src/app/speed.js';
import { hud } from '../src/ui/emberBattle.js';

export function runSpeedTests() {
  const results = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const equal = (actual, expected, message) =>
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}：${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
  function test(name, execute) {
    try { execute(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
  }

  test('档位固定为 1 / 2 / 3，点击循环', () => {
    equal(SPEED_STEPS, [1, 2, 3], '档位表');
    equal(nextSpeed(1), 2, '1 倍后是 2 倍');
    equal(nextSpeed(2), 3, '2 倍后是 3 倍');
    equal(nextSpeed(3), 1, '3 倍后回到 1 倍');
  });

  test('非法速度回落到 1 倍且不污染缩放', () => {
    for (const bad of [undefined, null, 0, -1, 4, '3', NaN]) {
      equal(normalizeSpeed(bad), 1, `非法值 ${String(bad)}`);
      equal(nextSpeed(bad), 2, `非法值 ${String(bad)} 点击后`);
      equal(scaledFrameMs(16, bad), 16, `非法值 ${String(bad)} 不缩放`);
    }
  });

  test('帧时间先夹住极端帧再乘倍率', () => {
    equal(scaledFrameMs(16, 1), 16, '1 倍');
    equal(scaledFrameMs(16, 2), 32, '2 倍');
    equal(scaledFrameMs(16, 3), 48, '3 倍');
    equal(scaledFrameMs(500, 3), 300, '卡顿时先夹到 100ms 再乘 3');
    equal(scaledFrameMs(-20, 3), 0, '负帧不倒退');
    equal(scaledFrameMs(NaN, 3), 0, 'NaN 不进入 accumulator');
  });

  test('步数预算随倍率增长', () => {
    equal(maxStepsForSpeed(1), 6, '1 倍预算');
    equal(maxStepsForSpeed(2), 12, '2 倍预算');
    equal(maxStepsForSpeed(3), 18, '3 倍预算');
    equal(maxStepsForSpeed('x'), 6, '非法值预算');
  });

  test('HUD 倍速按钮显示当前档位并绑定 speed 命令', () => {
    const ui = { assetUrl: () => '' };
    const view = {
      run: { phase: 'defense', core: { hp: 10, maxHp: 10 }, towers: [], cargo: { materials: {} }, depth: 1, waveIndex: 1 },
      speed: 2, battleStatus: {}
    };
    const findButton = node => {
      if (node && node.attrs && node.attrs['data-ui-id'] === 'battle-speed') return node;
      for (const child of (node && node.children) || []) {
        if (child && typeof child === 'object') {
          const found = findButton(child);
          if (found) return found;
        }
      }
      return null;
    };
    const btn = findButton(hud(ui, view));
    assert(btn, 'HUD 应包含倍速按钮');
    equal(btn.attrs.command, { type: 'speed', payload: {} }, '按钮绑定 speed 命令');
    assert(String(btn.attrs['aria-label']).includes('2'), '无障碍标签显示当前倍速');
    assert(String(btn.attrs.class || '').includes('is-fast'), '非 1 倍有加速高亮');
    equal(btn.children.find(child => typeof child === 'string'), '2×', '按钮显示当前倍速');
  });

  return { passed: results.filter(item => item.ok).length, total: results.length, results };
}
