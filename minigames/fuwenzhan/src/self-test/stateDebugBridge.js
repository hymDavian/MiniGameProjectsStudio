/**
 * 自测调试通道：把关键运行时数值渲染到隐藏但可查询的 DOM 元素上。
 *
 * 背景：平台自测的 assert_state 通过 DOM target 选择器读取数值，
 * 而 game.snapshot 只存在于 JS 桥接（observation）里，observation 名
 * 当 target 用会被适配器拒绝。这里把标量字段镜像成稳定的 data-test 元素，
 * 让「点了没生效」这类问题可以直接断言中间值，不再靠日志和截图猜。
 *
 * 仅在 window.__PM_SELF_TEST_ENABLED__ 时启动；正式包不会调用本模块。
 */

// 需要镜像的标量字段。值统一转成字符串，布尔转 '1'/'0' 便于断言。
const MIRROR_FIELDS = [
    'mode', 'phase', 'hp', 'mana', 'focus', 'pressure',
    'enemies', 'enemyNear', 'wave', 'casts', 'swaps',
    'px', 'py', 'pitHits', 'brokenCount', 'spellName',
    'casting', 'drag', 'stationNear', 'chapterCleared', 'shotCount',
    'fxZones', 'fxDelay', 'fxChain', 'fxBurst', 'fxPierce',
    'zones', 'pending', 'dragTimer', 'swapCd',
];

function toText(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'boolean') return value ? '1' : '0';
    if (typeof value === 'object') {
        // 对象字段（如 boss / rift）取一个稳定的 JSON 摘要，避免 [object Object]
        try { return JSON.stringify(value); } catch (e) { return ''; }
    }
    return String(value);
}

/**
 * 启动调试桥接。getSnapshot 必须返回与 window.__SPELL_GAME__.snapshot() 相同的对象。
 * 幂等：重复调用不会重复挂载。
 */
export function startStateDebugBridge(getSnapshot) {
    if (typeof document === 'undefined') return;
    if (document.getElementById('dbg-state-bridge')) return;

    const host = document.createElement('div');
    host.id = 'dbg-state-bridge';
    host.setAttribute('data-test', 'dbg-state');
    // 藏在视口外但保持可查询：display:none 会被部分测试工具跳过
    host.style.cssText = 'position:absolute;left:-10000px;top:0;width:1px;height:1px;overflow:hidden;pointer-events:none;';
    document.body.appendChild(host);

    const cells = {};
    for (const field of MIRROR_FIELDS) {
        const cell = document.createElement('span');
        cell.setAttribute('data-test', 'dbg-' + field);
        cell.setAttribute('data-field', field);
        host.appendChild(cell);
        cells[field] = cell;
    }

    function sync() {
        let snap = null;
        try {
            snap = typeof getSnapshot === 'function' ? getSnapshot() : null;
        } catch (e) {
            snap = null;
        }
        if (snap && typeof snap === 'object') {
            for (const field of MIRROR_FIELDS) {
                const cell = cells[field];
                const text = toText(snap[field]);
                if (cell.textContent !== text) cell.textContent = text;
            }
        }
        requestAnimationFrame(sync);
    }
    requestAnimationFrame(sync);
}

/** 供自测直接读取当前镜像值（调试用，非断言主路径）。 */
export function readStateDebugMirror() {
    const host = document.getElementById('dbg-state-bridge');
    if (!host) return null;
    const result = {};
    for (const cell of host.children) {
        result[cell.getAttribute('data-field')] = cell.textContent;
    }
    return result;
}
