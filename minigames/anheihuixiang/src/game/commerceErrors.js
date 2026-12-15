/** 商业操作只展示受控中文分类，不回显 SDK 原始响应、账户或凭据。 */
import { platformName, platformOpenHint } from './platformLabels.js';

export function commerceErrorMessage(error) {
    const text = `${error?.code || ''} ${error?.name || ''} ${error?.message || ''}`.toLowerCase();
    if (/sdk_runtime_not_loaded|sdk_missing|script|integrity|组件/.test(text)) {
        return '组件未加载或校验失败，请检查网络后重试';
    }
    if (/game_id_required|pending_publish|pending_publication/.test(text)) {
        return '正式游戏身份尚未激活，请发布后重试';
    }
    if (/unsupported|not.support|不支持/.test(text)) {
        return `当前环境不支持，${platformOpenHint()}`;
    }
    if (/config_missing|not_configured|配置/.test(text)) {
        return '服务配置未就绪，请核对正式服务设置';
    }
    if (/login|unauthori|auth|session|登录|身份|鉴权/.test(text)) {
        return '登录或账户会话失败，请重新连接';
    }
    if (/init_failed|intermodalinit|初始化/.test(text)) {
        return `${platformName()}组件初始化失败，请更新到最新版后重新连接`;
    }
    if (/catalog|product|sku|商品/.test(text)) {
        return '商品未开放、已下架或商品信息读取失败';
    }
    if (/activity|rule|活动|规则/.test(text)) {
        return '奖励活动未就绪，请稍后重试';
    }
    if (/timeout|network|fetch|abort|offline|网络|超时/.test(text)) {
        return '网络连接失败或超时，请检查网络后重试';
    }
    return '服务返回异常，请稍后重新连接';
}

export function commerceFailure(stage, error) {
    return `${stage}失败：${commerceErrorMessage(error)}`;
}
