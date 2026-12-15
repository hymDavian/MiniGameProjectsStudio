/**
 * 渠道文案。
 *
 * 业务里的「请在233乐园App内打开」这类提示只对 233 渠道成立；同一份 src 会被
 * 打进 TapTap / 虎扑渠道包，渠道 adapter 启动时会写 `window.__PM_PLATFORM__`，
 * 这里据此换成对应平台的提示。233 包没有这个标记，仍然输出原文案。
 */

const PLATFORM_NAMES = {
    taptap: 'TapTap',
    hupu: '虎扑',
};

const OPEN_HINTS = {
    taptap: '请在 TapTap 客户端内打开后重试',
    hupu: '请在虎扑 App 内打开后重试',
};

/** 主菜单副标题里的渠道前缀；233 包保持原文案。 */
const KICKERS = {
    taptap: 'TapTap 小游戏',
    hupu: '虎扑小游戏',
};

function platformId() {
    try {
        return (typeof window !== 'undefined' && window.__PM_PLATFORM__) || '';
    } catch {
        return '';
    }
}

/** 233 渠道（无渠道标记）。 */
export function isLeyuanChannel() {
    return platformId() === '';
}

/** 当前渠道名；233 渠道返回「233 乐园」。 */
export function platformName() {
    return PLATFORM_NAMES[platformId()] || '233 乐园';
}

/** 当前渠道要求玩家从哪里打开游戏。 */
export function platformOpenHint() {
    return OPEN_HINTS[platformId()] || '请在233乐园App内打开';
}

/** 主菜单品牌前缀。 */
export function platformKicker() {
    return KICKERS[platformId()] || '233 工坊';
}