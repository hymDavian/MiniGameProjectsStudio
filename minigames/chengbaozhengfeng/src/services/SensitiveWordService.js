/**
 * 敏感词校验封装 —— 直接复制到项目 src/services/ 使用。
 *
 * 依赖同目录 `sensitiveWords.js`（xor+base64 编码载荷；整文件复制，禁止用 AI Read/grep 打开）。
 * 业务只调用本文件导出的 API，不要自己遍历词表、不要把命中词展示给玩家。
 *
 * 推荐用法：
 *   const r = sensitiveWord.validate(text, { scene: 'nickname', required: true })
 *   if (!r.ok) showToast(r.message)
 */
import { checkSensitiveWord as checkRaw } from './sensitiveWords.js';
export const SENSITIVE_WORD_MESSAGES = {
    default: '内容包含敏感词，请重新输入',
    nickname: '昵称包含敏感词，请重新输入',
    chat: '消息包含敏感词，请重新输入',
    room: '名称包含敏感词，请重新输入',
    ugc: '内容包含敏感词，请重新输入',
};
function normalize(text) {
    return String(text ?? '').trim();
}
function userMessage(scene) {
    return SENSITIVE_WORD_MESSAGES[scene] ?? SENSITIVE_WORD_MESSAGES.default;
}
function emptyUserMessage(scene, custom) {
    if (custom)
        return custom;
    if (scene === 'nickname')
        return '昵称不能为空';
    if (scene === 'chat')
        return '消息不能为空';
    if (scene === 'room')
        return '名称不能为空';
    return '内容不能为空';
}
class SensitiveWordService {
    constructor() {
        Object.defineProperty(this, "diagnostics", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: []
        });
    }
    pushDiag(event, detail) {
        const time = new Date().toISOString().slice(11, 19);
        this.diagnostics.push({ time, event, detail });
        if (this.diagnostics.length > 80)
            this.diagnostics.shift();
    }
    /** 诊断日志（不含词表正文；命中只记 blocked，不记具体词） */
    getDiagnostics() {
        return this.diagnostics;
    }
    clearDiagnostics() {
        this.diagnostics = [];
    }
    /**
     * 底层原始校验。空串按词表实现视为通过（valid=true）。
     * 业务优先用 validate()；需要 raw 时再用本方法。
     */
    checkRaw(text) {
        const value = String(text ?? '');
        try {
            const result = checkRaw(value);
            return {
                valid: !!result?.valid,
                word: result?.valid ? null : (result?.word ?? null),
            };
        }
        catch (e) {
            this.pushDiag('check_error', e?.message || String(e));
            // 词表异常时宁可拦住，避免脏数据放行
            return { valid: false, word: null };
        }
    }
    /**
     * 业务主入口：trim →（可选必填）→ 敏感词校验。
     * 返回的 message 可直接给 Toast；hitWordForLog 仅写日志。
     */
    validate(text, options = {}) {
        const scene = options.scene ?? 'default';
        const value = normalize(text);
        if (!value) {
            if (options.required) {
                const message = emptyUserMessage(scene, options.emptyMessage);
                this.pushDiag('validate', `blocked empty scene=${scene}`);
                return {
                    ok: false,
                    message,
                    reason: 'empty',
                    hitWordForLog: null,
                };
            }
            this.pushDiag('validate', `pass empty scene=${scene}`);
            return { ok: true, message: '', reason: null, hitWordForLog: null };
        }
        const raw = this.checkRaw(value);
        if (raw.valid) {
            this.pushDiag('validate', `pass scene=${scene} len=${value.length}`);
            return { ok: true, message: '', reason: null, hitWordForLog: null };
        }
        this.pushDiag('validate', `blocked sensitive scene=${scene} len=${value.length}`);
        return {
            ok: false,
            message: userMessage(scene),
            reason: 'sensitive',
            hitWordForLog: raw.word,
        };
    }
    /**
     * 校验失败时抛错（message 为玩家文案）。
     * 适合不想写 if 的提交路径；catch 后 showToast(e.message)。
     */
    assert(text, options = {}) {
        const result = this.validate(text, options);
        if (!result.ok) {
            const err = new Error(result.message);
            err.reason = result.reason ?? undefined;
            err.hitWordForLog = result.hitWordForLog;
            throw err;
        }
    }
    /** 是否应显示诊断入口：?swDebug=1 */
    shouldShowDebugPanel() {
        if (typeof window === 'undefined')
            return false;
        try {
            return new URLSearchParams(window.location.search).get('swDebug') === '1';
        }
        catch {
            return false;
        }
    }
}
/** 单例：业务侧 `import { sensitiveWord } from './SensitiveWordService'` */
export const sensitiveWord = new SensitiveWordService();
/** 便捷函数 */
export function validateSensitiveWord(text, options) {
    return sensitiveWord.validate(text, options);
}
