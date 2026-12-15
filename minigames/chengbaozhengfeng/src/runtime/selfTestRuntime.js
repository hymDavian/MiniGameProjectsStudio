/**
 * 预览自测运行时的早期占位对象。
 * boot.js 在异步读取配置前就注册能力清单，动作和 fixture 内部等待本 Promise，
 * 因此服务端浏览器第一步 adapter_prepare 不会早于数据加载而误报未声明。
 */
let resolveReady = function () {};
const readyPromise = new Promise(function (resolve) {
    resolveReady = resolve;
});
const runtime = {
    app: null,
    screen: null,
    battle: null,
    ready: false,
    error: null,
    whenReady: function () {
        return readyPromise;
    },
};

export function getSelfTestRuntime() {
    return runtime;
}

export function markSelfTestReady(values) {
    if (values) Object.assign(runtime, values);
    runtime.ready = true;
    resolveReady();
}

export function failSelfTestReady(error) {
    runtime.error = error ? String(error) : "boot_failed";
    resolveReady();
}
