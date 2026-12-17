// 旧内核也能执行的最早启动层：配置、模块、资源与首帧都通过同一状态页反馈。
const paths = [
    ['src/config/game.json', new URL('./config/game.json', import.meta.url)],
    ['src/runtime/project-meta.json', new URL('./runtime/project-meta.json', import.meta.url)],
];
const CONFIG_TIMEOUT_MS = 20000;
let phase = 'config';
const bootStartedAt = Date.now();
window.__PM_PROJECT_CONFIGS__ = Object.create(null);
window.__PM_SELF_TEST_ENABLED__ = typeof __PM_SELF_TEST_ENABLED__ !== 'undefined'
    ? __PM_SELF_TEST_ENABLED__ : window.__PM_SELF_TEST_ENABLED__ === true;
if (typeof __PM_BUILD_ID__ !== 'undefined') window.__PM_BUILD_ID__ = __PM_BUILD_ID__;

function now() { return Date.now(); }
function text(value) { return String(value == null ? '' : value); }
function diagnostic(kind, error, source, status) {
    return window.__DE_DIAG__ ? window.__DE_DIAG__.record(kind, error, source, 0, 0, status) : null;
}
function safeMessage(value) { return window.__DE_DIAG__ ? window.__DE_DIAG__.clean(value) : '具体错误暂不可读取'; }

function makeLoadingPort() {
    const host = document.getElementById('app');
    if (!host) return null;
    let screen = document.getElementById('de-boot-loading');
    if (!screen) {
        screen = document.createElement('div');
        screen.id = 'de-boot-loading';
        host.appendChild(screen);
    }
    screen.setAttribute('role', 'status');
    screen.setAttribute('aria-label', '暗黑回响加载状态');
    screen.setAttribute('data-boot-stage', 'config');
    screen.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:auto;padding:24px;background:radial-gradient(ellipse at 50% 30%,#201b15,#05060a 72%);color:#e9e2d2;font-family:serif;text-align:center;pointer-events:auto;padding-top:calc(24px + env(safe-area-inset-top,0px));padding-right:calc(24px + env(safe-area-inset-right,0px));padding-bottom:calc(24px + env(safe-area-inset-bottom,0px));padding-left:calc(24px + env(safe-area-inset-left,0px))';
    screen.innerHTML = '';
    const title = document.createElement('div');
    title.textContent = '暗黑回响';
    title.style.cssText = 'font-size:24px;color:#f2d45c;letter-spacing:.16em;margin-bottom:16px';
    const stage = document.createElement('div');
    stage.id = 'de-loading-stage';
    stage.setAttribute('aria-live', 'polite');
    stage.style.cssText = 'font-size:15px;line-height:1.6;color:#e9e2d2;min-height:24px';
    const detail = document.createElement('div');
    detail.id = 'de-loading-detail';
    detail.style.cssText = 'font-size:12px;line-height:1.7;color:#b8b0a0;min-height:22px;margin-top:3px;max-width:100%;word-break:break-word';
    const track = document.createElement('div');
    track.style.cssText = 'width:86%;max-width:420px;height:8px;margin-top:16px;border:1px solid rgba(201,162,39,.55);background:#15131a;overflow:hidden';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', '必要加载任务处理进度');
    track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', '100');
    const fill = document.createElement('div');
    fill.id = 'de-loading-fill';
    fill.style.cssText = 'width:0%;height:100%;background:linear-gradient(90deg,#8a641c,#f2d45c);transition:width .2s ease';
    track.appendChild(fill);
    const elapsed = document.createElement('div');
    elapsed.id = 'de-loading-elapsed';
    elapsed.style.cssText = 'font-size:11px;color:#716b60;margin-top:10px;min-height:18px';
    const stale = document.createElement('div');
    stale.id = 'de-loading-stale';
    stale.style.cssText = 'display:none;font-size:12px;color:#e0a83f;line-height:1.7;margin-top:7px;max-width:420px';
    const actions = document.createElement('div');
    actions.id = 'de-loading-actions';
    actions.style.cssText = 'display:none;margin-top:14px';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重新点燃';
    retry.setAttribute('data-ui-id', 'startup.retry');
    retry.style.cssText = 'min-height:44px;padding:9px 22px;border:1px solid #c9a227;background:#20170c;color:#ffe9a8;font-size:15px;cursor:pointer';
    retry.addEventListener('click', function () { window.location.reload(); });
    actions.appendChild(retry);
    const more = document.createElement('button');
    more.type = 'button';
    more.textContent = '查看加载详情';
    more.style.cssText = 'display:none;margin-left:10px;min-height:44px;padding:9px 14px;border:1px solid #66552d;background:transparent;color:#c8c1b3;font-size:13px;cursor:pointer';
    actions.appendChild(more);
    more.setAttribute('data-ui-id', 'startup.details');
    const details = document.createElement('div');
    details.id = 'de-loading-details';
    details.style.cssText = 'display:none;width:94%;max-width:640px;margin:8px 0 0;text-align:left;flex-shrink:0';
    title.style.flexShrink = '0'; actions.style.flexShrink = '0'; track.style.flexShrink = '0';
    let reportPanel = null;
    function ensureReportPanel() {
        if (reportPanel || !window.__DE_DIAG__) return;
        reportPanel = window.__DE_DIAG__.mountPanel(details, function () {
            const c = counts();
            return window.__DE_DIAG__.report({ stage: state.stage, success: c.done - c.failed, failed: c.failed, total: c.total,
                pending: taskList().filter((task) => task.status === 'running').map((task) => task.label),
                failures: taskList().filter((task) => task.status === 'error').map((task) => task.label + ': ' + task.message) });
        });
    }
    screen.appendChild(title);
    screen.appendChild(stage);
    screen.appendChild(detail);
    screen.appendChild(track);
    screen.appendChild(elapsed);
    screen.appendChild(stale);
    screen.appendChild(actions);
    screen.appendChild(details);

    const state = {
        active: true, ready: false, failed: false, stage: 'config', stageText: '读取启动配置',
        tasks: Object.create(null), order: [], seq: 0, startedAt: bootStartedAt,
        lastProgressAt: now(), lastMessage: '', listeners: [], timer: null,
    };
    const stageNames = {
        config: '读取启动配置', modules: '加载游戏程序', assets: '下载必要图片资源',
        models: '下载模型并解析贴图', engine: '初始化游戏引擎',
        first_frame: '提交首帧并确认可交互', ready: '加载完成',
    };
    function taskList() { return state.order.map(function (id) { return state.tasks[id]; }); }
    function counts() {
        const list = taskList();
        let done = 0; let total = 0; let failed = 0; let active = 0;
        list.forEach(function (task) {
            total += 1;
            if (task.status === 'done') done += 1;
            else if (task.status === 'error') { done += 1; failed += 1; }
            else active += 1;
        });
        return { done: done, total: total, failed: failed, active: active };
    }
    function render() {
        const c = counts();
        const pct = c.total ? Math.max(0, Math.min(100, (c.done - c.failed) / c.total * 100)) : 0;
        const pending = taskList().filter(function (task) { return task.status === 'pending' || task.status === 'running'; });
        const errors = taskList().filter(function (task) { return task.status === 'error'; });
        host.setAttribute('data-loading-state', state.active ? (state.failed ? 'error' : 'loading') : 'ready');
        screen.setAttribute('data-loading-active', state.active ? 'yes' : 'no');
        screen.setAttribute('data-boot-stage', state.stage);
        screen.setAttribute('data-loading-done', text(c.done));
        screen.setAttribute('data-loading-total', text(c.total));
        screen.setAttribute('data-loading-failed', text(c.failed));
        stage.textContent = state.failed ? '加载未完成' : (state.stageText || stageNames[state.stage] || state.stage);
        const current = pending.find(function (task) { return task.total > 0; })
            || pending.find(function (task) { return task.stage === state.stage; }) || pending[0] || null;
        const bytes = current && current.total > 0 ? ' · ' + (current.loaded / 1048576).toFixed(1) + ' / ' + (current.total / 1048576).toFixed(1) + ' MB' : '';
        detail.textContent = state.failed ? state.lastMessage : (c.total ? ('已处理 ' + c.done + ' / ' + c.total + ' 项 · 成功 ' + (c.done - c.failed) + (c.failed ? ' · 失败 ' + c.failed : '') + (current ? ' · ' + current.label + bytes : '')) : '正在准备必要资源…');
        fill.style.width = pct + '%';
        fill.style.background = state.failed ? '#d7786e' : 'linear-gradient(90deg,#8a641c,#f2d45c)';
        track.style.borderColor = state.failed ? '#d7786e' : 'rgba(201,162,39,.55)';
        track.setAttribute('aria-invalid', state.failed ? 'true' : 'false');
        track.setAttribute('aria-valuenow', text(Math.round(pct)));
        track.setAttribute('aria-valuetext', '已处理 ' + c.done + ' 项，共 ' + c.total + ' 项，失败 ' + c.failed + ' 项');
        elapsed.textContent = '已用时 ' + ((now() - state.startedAt) / 1000).toFixed(1) + ' 秒 · 距上次进展 ' + Math.floor((now() - state.lastProgressAt) / 1000) + ' 秒';
        stale.style.display = state.active && !state.failed && now() - state.lastProgressAt > 8000 ? 'block' : 'none';
        if (state.active && !state.failed && now() - state.lastProgressAt > 8000) stale.textContent = '当前阶段超过 8 秒没有新的完成事件，可能仍在等待资源，也可能是设备主线程繁忙。';
        actions.style.display = 'block';
        retry.style.display = state.failed || now() - state.lastProgressAt > 8000 ? 'inline-block' : 'none';
        more.style.display = 'inline-block';
        ensureReportPanel();
        if (reportPanel && details.style.display !== 'none' && !details.contains(document.activeElement)) reportPanel.refresh();
        if (!reportPanel) details.textContent = '诊断组件未加载，请截图当前失败阶段。';
        state.listeners.slice().forEach(function (listener) { try { listener(snapshot()); } catch (e) { /* diagnostic UI must not break boot */ } });
    }
    function snapshot() {
        const c = counts();
        return { active: state.active, ready: state.ready, blocking: state.active, stage: state.stage, done: c.done, total: c.total, failed: c.failed, lastProgressAt: state.lastProgressAt };
    }
    function touch() { state.lastProgressAt = now(); if (!state.failed) state.lastMessage = ''; render(); }
    function addTask(id, label, taskStage, required) {
        const key = state.seq + ':' + (id || ('task-' + state.order.length));
        if (state.tasks[key]) return key;
        state.tasks[key] = { id: key, label: label || key, stage: taskStage || state.stage, required: required === true, status: 'running', loaded: 0, total: 0, message: '' };
        state.order.push(key); touch(); return key;
    }
    function updateTask(token, loaded, total) {
        const task = state.tasks[token]; if (!task) return;
        const nextLoaded = Number(loaded) || 0; const nextTotal = Number(total) || 0;
        if (task.status !== 'running' || (nextLoaded <= task.loaded && nextTotal === task.total)) return;
        task.loaded = nextLoaded; task.total = nextTotal; touch();
    }
    function doneTask(token) { const task = state.tasks[token]; if (!task) return; task.status = 'done'; task.loaded = task.total || 1; touch(); settleIfIdle(); }
    function failTask(token, message) {
        const task = state.tasks[token]; if (!task) return;
        task.status = 'error'; task.message = safeMessage(message || '加载失败'); task.loaded = task.total || 1;
        diagnostic('task_error', new Error(task.message)); touch(); settleIfIdle();
    }
    // 任一任务收口后，若已无残留进行中任务且全局未失败，自动关门；避免迟到任务收口后无人再次判定。
    function settleIfIdle() {
        if (state.failed || counts().active) return;
        state.stage = 'ready'; state.stageText = stageNames.ready; state.ready = true;
        state.active = false; render(); screen.style.display = 'none';
        if (state.timer) clearInterval(state.timer); state.timer = null;
    }
    more.addEventListener('click', function () {
        details.style.display = details.style.display === 'block' ? 'none' : 'block';
        screen.style.justifyContent = details.style.display === 'block' ? 'flex-start' : 'center';
        if (reportPanel) reportPanel.refresh();
    });
    state.timer = setInterval(function () { if (state.active) render(); }, 1000);
    if (window.__DE_DIAG__) window.__DE_DIAG__.stage('config');
    render();
    return {
        begin: function (label) {
            state.active = true; state.failed = false; state.ready = false;
            state.tasks = Object.create(null); state.order = []; state.seq += 1;
            state.startedAt = now(); state.stage = 'assets'; state.stageText = label || '准备必要资源';
            state.lastProgressAt = now(); state.lastMessage = ''; screen.style.display = 'flex';
            details.style.display = 'none'; screen.style.justifyContent = 'center';
            if (!state.timer) state.timer = setInterval(function () { if (state.active) render(); }, 1000);
            render(); return state.seq;
        },
        stage: function (value, label) {
            state.stage = value || state.stage; state.stageText = label || stageNames[state.stage] || state.stageText;
            if (window.__DE_DIAG__) window.__DE_DIAG__.stage(state.stage); touch();
        },
        start: addTask,
        progress: updateTask,
        done: doneTask,
        fail: failTask,
        error: function (message) {
            state.failed = true; state.active = true; state.lastMessage = safeMessage(message || '启动失败');
            details.style.display = 'block'; screen.style.justifyContent = 'flex-start'; render();
        },
        complete: function () {
            if (state.failed || counts().active) return false;
            settleIfIdle(); return true;
        },
        isBlocking: function () { return state.active; },
        snapshot: snapshot,
        subscribe: function (listener) { state.listeners.push(listener); return function () { const i = state.listeners.indexOf(listener); if (i >= 0) state.listeners.splice(i, 1); }; },
        details: function () { details.style.display = 'block'; screen.style.justifyContent = 'flex-start'; more.style.display = 'inline-block'; render(); },
    };
}
window.__DE_LOADING__ = makeLoadingPort();

function startTask(id, label) { return window.__DE_LOADING__.start(id, label, phase, true); }
function finishTask(token) { window.__DE_LOADING__.done(token); }
function failTask(token, error) {
    const info = diagnostic(phase === 'config' ? 'config_error' : 'module_import', error);
    window.__DE_LOADING__.fail(token, info ? info.name + ': ' + info.message : '启动任务失败');
}
function showBootFailure(message) { window.__DE_LOADING__.error(message || (phase === 'config' ? '游戏启动配置加载失败或超时，请检查网络后重试。' : '游戏程序加载失败，请重试。若仍无法进入，请反馈设备与系统版本。')); }

function loadConfig(entry) {
    const path = entry[0]; const url = entry[1];
    const token = startTask('config:' + path, path.indexOf('game.json') >= 0 ? '游戏配置' : '项目运行配置');
    return new Promise(function (resolve, reject) {
        let settled = false;
        const timer = setTimeout(function () { finish(new Error('CONFIG_LOAD_TIMEOUT: ' + path)); }, CONFIG_TIMEOUT_MS);
        function finish(error, value) {
            if (settled) return; settled = true; clearTimeout(timer);
            if (error) { failTask(token, error); reject(error); return; }
            window.__PM_PROJECT_CONFIGS__[path] = value; finishTask(token); resolve();
        }
        Promise.resolve().then(function () { return fetch(url, { cache: 'no-store' }); }).then(function (response) {
            if (!response.ok) {
                const error = new Error('配置请求失败，HTTP ' + response.status);
                diagnostic('config_http', error, path, response.status); throw error;
            }
            return response.json();
        }).then(function (value) { finish(null, value); }, function (error) { finish(error); });
    });
}
const loading = window.__DE_LOADING__;
const moduleToken = startTask('modules', '加载游戏程序');
Promise.all(paths.map(loadConfig)).then(function () {
    phase = 'modules'; loading.stage(phase);
    const token = moduleToken;
    const timer = setTimeout(function () {
        if (loading.snapshot().stage === 'modules' && loading.snapshot().active) {
            const error = new Error('游戏程序导入超过30秒');
            diagnostic('module_timeout', error); showBootFailure('游戏程序加载超过 30 秒尚未完成，请复制诊断报告。');
        }
    }, 30000);
    return import('./main.js').then(function (module) {
        clearTimeout(timer); finishTask(token);
        const ready = module && module.ready ? module.ready : window.__DE_MAIN_READY__;
        return Promise.resolve(ready).then(function () {
            if (!loading.complete()) throw new Error('STARTUP_NOT_READY');
            window.__DARK_ECHO_READY__ = true;
        });
    }, function (error) { clearTimeout(timer); failTask(token, error); throw error; });
}).catch(function (error) {
    diagnostic('startup_failure', error);
    console.error('[游戏] 启动入口失败', error); showBootFailure();
});
