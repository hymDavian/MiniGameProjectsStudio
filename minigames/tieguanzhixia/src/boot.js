import { getGameLayout } from './runtime/gameLayout.js';
// Load configuration before APM, SDK wrappers and game initialization.
const configPaths = [
    ['src/config/game.json', new URL('./config/game.json', import.meta.url)],
    ['src/runtime/project-meta.json', new URL('./runtime/project-meta.json', import.meta.url)],
    ['src/config/layout.json', new URL('./config/layout.json', import.meta.url)],
    ['src/config/battle.json', new URL('./config/battle.json', import.meta.url)]
];
const isConfigObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
// TapTap 渠道会把 src/config/*.json 与 project-meta 内联到 window.__PM_PROJECT_CONFIGS__。
// 已有内联数据时不再清空/重取，只补齐缺失项；fetch 失败时若必需配置已齐（内联或已成功读取）则继续启动。
const existingConfigs = typeof window !== 'undefined' && isConfigObject(window.__PM_PROJECT_CONFIGS__)
    ? window.__PM_PROJECT_CONFIGS__
    : null;
window.__PM_PROJECT_CONFIGS__ = existingConfigs || Object.create(null);
window.__PM_SELF_TEST_ENABLED__ = typeof __PM_SELF_TEST_ENABLED__ !== 'undefined' ? __PM_SELF_TEST_ENABLED__ : window.__PM_SELF_TEST_ENABLED__ === true;
if (typeof __PM_BUILD_ID__ !== 'undefined') window.__PM_BUILD_ID__ = __PM_BUILD_ID__;
const missingPaths = configPaths.filter(([path]) => !isConfigObject(window.__PM_PROJECT_CONFIGS__[path]));
const loadMissingConfigs = missingPaths.length
    ? Promise.all(missingPaths.map(async function ([path, url]) {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw Error('CONFIG_LOAD_FAILED: ' + path);
        window.__PM_PROJECT_CONFIGS__[path] = await response.json();
    })).catch(function (error) {
        // fetch/JSON 失败：若内联数据或已成功的读取已经覆盖全部必需项，回退到已有配置继续启动；
        // 否则保留原失败页，不把半套配置当完整配置运行。
        const allConfigsReady = configPaths.every(([path]) => isConfigObject(window.__PM_PROJECT_CONFIGS__[path]));
        if (!allConfigsReady) throw error;
    })
    : Promise.resolve();
loadMissingConfigs.then(function () { getGameLayout(); return import('./main.js'); }).catch(function () {
    const app = document.getElementById('app');
    if (!app) return;
    const message = document.createElement('p');
    message.textContent = '游戏加载失败，请重新加载后重试。';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重新加载';
    retry.addEventListener('click', function () { location.reload(); });
    app.replaceChildren(message, retry);
});
