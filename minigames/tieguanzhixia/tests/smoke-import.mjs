// 冒烟导入：在 Node 里桩掉浏览器全局，导入战役/随机战场模块，捕获未定义引用。
globalThis.window = globalThis;
globalThis.__PM_PROJECT_CONFIGS__ = {};
globalThis.document = { createElement: () => ({}), querySelector: () => null, addEventListener: () => {} };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
await import('../src/systems/campaign.js');
await import('../src/systems/randomBattle.js');
console.log('smoke import ok');
