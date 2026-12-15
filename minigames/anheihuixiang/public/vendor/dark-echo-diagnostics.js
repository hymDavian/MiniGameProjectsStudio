/* Dark Echo startup diagnostics v1. ES5. Page memory only; no network, storage or APM hooks. */
(function () {
    'use strict';
    if (window.__DE_DIAG__) return;
    var started = Date.now(), events = [], phases = [], stage = 'entry';
    function str(v) { try { return String(v == null ? '' : v); } catch (e) { return '[unreadable]'; } }
    function file(v) {
        var s = str(v).slice(0, 4000).replace(/[?#][^\s<>"')\]]*/g, '');
        var m = s.match(/(?:^|\/)((?:src|assets|vendor|images|models)\/[A-Za-z0-9_.\/\-㐀-鿿]+\.(?:m?js|cjs|json|glb|webp|png|jpg|css))(?=[:?#\s)'"\]]|$)/i);
        if (!m || /(?:^|\/)\.\.(?:\/|$)/.test(m[1])) return '[位置未提供或已隐藏]';
        return m[1].replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[标识已隐藏]')
            .replace(/[A-Za-z0-9_+\-=]{40,}/g, '[长标识已隐藏]').slice(0, 160);
    }
    function clean(v) {
        return str(v).slice(0, 4000)
            .replace(/["']?(?:authorization|cookie|set-cookie)["']?\s*[:=][^\r\n]*/gi, '[敏感头已隐藏]')
            .replace(/(?:https?|file|blob|data|chrome-extension|safari-extension):[^\s<>"')\]]+/gi, function (url) { return file(url); })
            .replace(/\/\/[^\s<>"')\]]+/g, function (url) { return file(url); })
            .replace(/(?:[A-Za-z]:[\\/]|(?:^|[\s("'=])\/)[^\s<>"')\]]+/g, ' [本地路径已隐藏]')
            .replace(/\n\s*at\s+[^\r\n]*/g, ' [堆栈帧已隐藏]')
            .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [已隐藏]')
            .replace(/["']?(?:token|authorization|cookie|password|secret|appsecret|api[_-]?key|access[_-]?key|session[_-]?id|uuid|uid|sid|player[_-]?id|user[_-]?id)["']?\s*[=:]\s*(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi, '[敏感字段已隐藏]')
            .replace(/[?&#][^\s<>"')\]]*/g, '[参数已隐藏]')
            .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[邮箱已隐藏]')
            .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[标识已隐藏]')
            .replace(/[A-Za-z0-9_+\/=\-]{40,}/g, '[长标识已隐藏]')
            .replace(/[\r\n\t]+/g, ' ').slice(0, 320);
    }
    function errorInfo(error, source, line, column) {
        var name = error && error.name;
        var allowed = /^(?:Error|TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|SecurityError|NetworkError|AbortError|TimeoutError|InvalidStateError|NotSupportedError)$/;
        var message = error && typeof error.message === 'string' ? error.message : typeof error === 'string' ? error : '浏览器未提供具体异常';
        var stack = error && typeof error.stack === 'string' ? error.stack : '';
        var locations = [], parts = stack.split('\n').slice(0, 8);
        for (var i = 0; i < parts.length && locations.length < 3; i++) {
            var location = file(parts[i]);
            if (location.charAt(0) !== '[' && locations.indexOf(location) < 0) locations.push(location);
        }
        return { name: allowed.test(name || '') ? name : 'Error', message: clean(message),
            file: file(source || (error && error.fileName) || stack),
            line: Math.max(0, Math.min(1000000, Number(line || (error && error.lineNumber)) || 0)),
            column: Math.max(0, Math.min(1000000, Number(column) || 0)), locations: locations };
    }
    function setStage(value) {
        stage = /^[a-z_]{1,32}$/.test(value || '') ? value : 'unknown';
        if (!phases.length || phases[phases.length - 1].stage !== stage) {
            phases.push({ stage: stage, elapsedMs: Date.now() - started });
            if (phases.length > 16) phases.splice(1, 1);
        }
    }
    function record(kind, error, source, line, column, status) {
        var info = errorInfo(error, source, line, column);
        var item = { kind: /^[a-z_]{1,32}$/.test(kind || '') ? kind : 'error', stage: stage,
            elapsedMs: Date.now() - started, error: info,
            httpStatus: Number(status) >= 100 && Number(status) <= 599 ? Number(status) : null };
        var key = item.stage + ':' + item.kind + ':' + info.name + ':' + info.message + ':' + info.file;
        for (var i = 0; i < events.length; i++) if (events[i].key === key) return info;
        if (events.length >= 12) events.splice(1, 1);
        events.push({ key: key, item: item });
        return info;
    }
    function version(v) { var s = str(v); return /^[A-Za-z0-9._-]{1,80}$/.test(s) ? s : '[版本未提供]'; }
    function report(extra) {
        var ua = navigator.userAgent || '', host = document.getElementById('app');
        var ios = ua.match(/(?:iPhone OS|CPU OS) (\d+[_\d]*)/), android = ua.match(/Android (\d+[.\d]*)/);
        var chromium = ua.match(/(?:Chrome|CriOS)\/(\d+)/), webkit = ua.match(/AppleWebKit\/(\d+[.\d]*)/);
        var data = { diagnosticVersion: 'startup-diag-v1', gameVersion: version(host && host.getAttribute('data-game-version')),
            build: version(window.__PM_BUILD_ID__), timeUtc: new Date().toISOString(), stage: stage, elapsedMs: Date.now() - started,
            environment: { os: ios ? 'iOS ' + ios[1].replace(/_/g, '.') : android ? 'Android ' + android[1] : '其他系统',
                browser: chromium ? 'Chrome-family ' + chromium[1] : webkit ? 'WebKit ' + webkit[1] : '未识别',
                width: window.innerWidth || 0, height: window.innerHeight || 0,
                onlineHint: typeof navigator.onLine === 'boolean' ? navigator.onLine : null,
                systemLoader: typeof window.System !== 'undefined' },
            phases: phases.slice(), errors: events.map(function (event) { return event.item; }),
            note: '仅本页内存诊断；缺失的位置与HTTP状态不猜测，onlineHint不证明联网成功。' };
        if (extra) data.loading = { stage: clean(extra.stage), success: Number(extra.success) || 0,
            failed: Number(extra.failed) || 0, total: Number(extra.total) || 0,
            pending: (extra.pending || []).slice(0, 12).map(clean), failures: (extra.failures || []).slice(0, 12).map(clean) };
        return JSON.stringify(data, null, 2);
    }
    function mountPanel(parent, getReport) {
        var box = document.createElement('div');
        box.style.cssText = 'width:100%;max-width:640px;margin:10px auto 0;text-align:left;letter-spacing:normal';
        var copy = document.createElement('button');
        copy.type = 'button'; copy.textContent = '复制诊断报告'; copy.setAttribute('data-ui-id', 'startup.copy');
        copy.style.cssText = 'min-height:44px;padding:9px 16px;border:1px solid #a58b4b;background:#20170c;color:#ffe9a8;font-size:14px;margin-bottom:8px';
        var hint = document.createElement('div');
        hint.setAttribute('role', 'status'); hint.setAttribute('data-ui-id', 'startup.copyStatus');
        hint.style.cssText = 'font-size:12px;line-height:1.6;color:#c8c1b3;margin:4px 0';
        var area = document.createElement('textarea');
        area.readOnly = true; area.setAttribute('aria-label', '已脱敏的启动诊断报告'); area.setAttribute('data-ui-id', 'startup.report');
        area.style.cssText = 'display:block;width:100%;height:150px;max-height:30vh;padding:10px;border:1px solid #494234;background:#0b0b10;color:#d2cabb;font:12px/1.6 monospace;white-space:pre;overflow:auto;user-select:text;-webkit-user-select:text;touch-action:auto';
        function refresh() { area.value = getReport(); }
        function fallback() {
            refresh(); area.focus(); area.select();
            try { area.setSelectionRange(0, area.value.length); } catch (e) { /* Old WebView. */ }
            var ok = false;
            try { ok = document.execCommand('copy') === true; } catch (e) { /* Manual selection remains. */ }
            hint.textContent = ok ? '诊断报告已复制，可以粘贴到对话。' : '自动复制不可用，请长按下方文字全选复制，或截图报告内容。';
        }
        copy.onclick = function () {
            refresh();
            try {
                if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    navigator.clipboard.writeText(area.value).then(function () { hint.textContent = '诊断报告已复制，可以粘贴到对话。'; }, fallback);
                    return;
                }
            } catch (e) { /* Selection fallback. */ }
            fallback();
        };
        refresh(); box.appendChild(copy); box.appendChild(hint); box.appendChild(area); parent.appendChild(box);
        return { refresh: refresh };
    }
    window.__DE_DIAG__ = { stage: setStage, record: record, report: report, clean: clean, file: file, errorInfo: errorInfo, mountPanel: mountPanel };
    setStage('entry');
    window.addEventListener('error', function (event) {
        if (window.__DE_LOADING__ && !window.__DE_LOADING__.snapshot().active) return;
        var target = event.target;
        if (target && target !== window && /^(SCRIPT|LINK|IMG)$/.test(target.tagName || '')) {
            record('resource_error', new Error('资源加载失败；浏览器事件不提供HTTP状态'), target.src || target.href); return;
        }
        if (/^(?:chrome|safari)-extension:/.test(event.filename || '')) return;
        record('script_error', event.error || { name: 'Error', message: event.message || 'Script error（跨域详情不可用）' }, event.filename, event.lineno, event.colno);
    }, true);
    window.addEventListener('unhandledrejection', function (event) {
        if (window.__DE_LOADING__ && !window.__DE_LOADING__.snapshot().active) return;
        record('unhandled_rejection', event.reason);
    });
}());
