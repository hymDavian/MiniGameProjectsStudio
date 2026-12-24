/**
 * Phase 6 验证脚本：经验条等宽 + 暂停设置/持久化 + 战争迷雾过渡（task-22；runtime task-21 接口）。
 *
 * 运行：node tests/self-test-fog-xp-pause-6.mjs
 * 覆盖：
 *   A. XP 等宽：`--cc-left-w` 184px、≤720px 166px；heading/level-xp/vitals 同宽（静态；真实像素见 headless）；
 *   B. 暂停设置：DOM/绑定/syncPauseSettings/重开同步、fog 行仅在有 fog 显示、大厅 fog checkbox、ironCrown 每帧写
 *      renderer.fogTransitionEnabled、CampaignAudio 默认/持久化/旧存档缺省/读写闭环；
 *   C. 迷雾：常量/初始/静止/无 fog；延迟 0~220ms/0ms 仍旧/ease-out/500ms/720ms；2→1→2 续接；开→关收束；
 *      关→开静态；换图/换 fog/网格/cell 直落；无 hero；旧 version 夹具；主 canvas resize；计数；两处内部实现细节。
 *   D. 真实 headless（lead）：XP 1536×769/844×390 三块 184；暂停 420×297 无滚动；设置持久化。
 *
 * 当前 33 项（A 2 + B 8 + fog A–F 20 + G 速度 3，含 B4 半径封顶、C4 多批连续性、fogSpeed 0.5×/2×/clamp）。只读产品源码；不修改产品文件；不运行 build。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

// ---- 浏览器最小环境（早于业务模块 import） ----
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: 'fog-xp-pause-6-test' },
};
const memory = new Map();
globalThis.localStorage = {
    getItem: key => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => { memory.set(key, String(value)); },
    removeItem: key => { memory.delete(key); },
    clear: () => { memory.clear(); },
};
globalThis.CustomEvent = class CustomEvent { constructor(type, options) { this.type = type; this.detail = options && options.detail; } };
globalThis.dispatchEvent = () => true;
globalThis.Image = class FakeImage {
    constructor() {
        this.width = 0; this.height = 0; this.naturalWidth = 0; this.naturalHeight = 0;
        this.complete = false; this.onload = null; this.onerror = null; this.src = ''; this.crossOrigin = '';
    }
    addEventListener() {}
    removeEventListener() {}
};
function makeCtx() {
    const calls = { putImageData: 0, drawImage: 0, clearRect: 0, save: 0, restore: 0, draws: [], lastImage: null };
    const base = {
        calls,
        filter: 'none',
        imageSmoothingEnabled: false,
        save() { calls.save += 1; },
        restore() { calls.restore += 1; },
        clearRect() { calls.clearRect += 1; },
        drawImage(...args) { calls.drawImage += 1; calls.draws.push(args); },
        putImageData(image, x, y) { calls.putImageData += 1; calls.lastImage = image; calls.lastPut = { x, y }; },
        createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) }; },
        createLinearGradient() { return { addColorStop() {} }; },
        setTransform() {},
        resetTransform() {},
        measureText() { return { width: 10 }; },
    };
    return new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            return (...args) => undefined;
        },
        set(target, prop, value) { target[prop] = value; return true; },
    });
}
function makeCanvas() {
    const ctx = makeCtx();
    const canvas = { width: 300, height: 150, style: {}, getContext: () => ctx, _ctx: ctx };
    return canvas;
}
globalThis.document = {
    hidden: false,
    createElement(tag) {
        if (String(tag).toLowerCase() === 'canvas') return makeCanvas();
        return { tagName: String(tag).toUpperCase(), style: {}, getContext: () => makeCtx() };
    },
    documentElement: { classList: { add() {}, remove() {}, toggle() {} } },
    addEventListener() {},
    removeEventListener() {},
};

const fog = await import('../src/adapters/drillRenderer.js');
const { DrillRenderer, FOG_TRANSITION_MS, FOG_SPREAD_MS, FOG_DELAY_PER_CELL_MS, FOG_STATE_COLORS } = fog;
const { CampaignAudio } = await import('../src/audio/CampaignAudio.js');

// ---- 运行器 ----
const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function close(actual, expected, epsilon, message) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > epsilon) throw new Error(`${message}：期望 ≈${expected}，实际 ${actual}`);
}
function eqColor(actual, expected, message) {
    for (let i = 0; i < 4; i += 1) {
        if (actual[i] !== expected[i]) throw new Error(`${message}：期望 [${expected.join(',')}]，实际 [${actual.join(',')}]`);
    }
}
async function test(name, fn) {
    try { await fn(); state.pass += 1; console.log('  ✓ ' + name); }
    catch (error) {
        state.fail += 1;
        const message = error && error.message ? error.message : String(error);
        state.failed.push({ name, message });
        console.log('  ✗ ' + name + ' — ' + message.replace(/\n/g, '\n      '));
        if (process.env.FOG_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
    }
}
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

// ---- 夹具 ----
const CAMERA = { resize() {} };
function newRenderer() {
    const r = new DrillRenderer(CAMERA);
    let now = 0;
    r.fogNow = () => now;
    r._setNow = value => { now = value; };
    return r;
}
function newWorld({ cols = 8, rows = 6, cell = 40, fill = 2, hero = { x: 20, y: 20 }, version = 1, map = {} } = {}) {
    const fogObj = { cols, rows, cell, state: new Uint8Array(cols * rows).fill(fill), version };
    return { mode: 'random', map, hero, fog: fogObj };
}
function idx(cols, x, y) { return y * cols + x; }
function colorAt(renderer, index) {
    const d = renderer.fogImage.data;
    return [d[index * 4], d[index * 4 + 1], d[index * 4 + 2], d[index * 4 + 3]];
}
function setCell(world, index, value, bumpVersion = true) {
    world.fog.state[index] = value;
    if (bumpVersion && world.fog.version !== undefined) world.fog.version += 1;
}
function draw(renderer, world, ctx, time) {
    renderer._setNow(time);
    renderer.drawFog(ctx, world);
}
const OLD0 = FOG_STATE_COLORS[0], OLD1 = FOG_STATE_COLORS[1], OLD2 = FOG_STATE_COLORS[2];

// =========================================================================
// A. XP 等宽（静态；真实像素/headless 由 lead 实测）
// =========================================================================
async function runXpTests() {
    section('A. XP 并入英雄卡：--cc-left-w 184px / ≤900px 166px；heading/vitals 同宽');
    await test('A1 CSS：184px 默认；≤900px 166px；.ic-heading/.cc-vitals/.cc-hero-status 统一变量；等级条卡内占满 100%；消耗品保持 44px 单竖列', () => {
        const css = readFileSync(join(ROOT, 'src/ui/game/campaign.css'), 'utf8');
        assert(/html\.ic-campaign-mode \{ --cc-left-w: 184px; \}/.test(css), '默认 --cc-left-w:184px');
        assert(/\.ic-heading \.cc-level-hud \{ width:\s*100%; max-width:\s*100%; padding:\s*2px 0 0; \}/.test(css), '.cc-level-hud 在英雄卡内占满 100% 宽');
        assert(/\.cc-vitals \{ width: var\(--cc-left-w, 184px\); \}/.test(css), '.cc-vitals 用 --cc-left-w');
        assert(/\.cc-hero-status \{ max-width: var\(--cc-left-w, 184px\); \}/.test(css), '.cc-hero-status 用 --cc-left-w');
        assert(/\.cc-consumables \{[^}]*display:\s*flex;[^}]*background: none;/.test(css), '.cc-consumables 无底板，纵向承载消耗品行与宝物抽屉');
        assert(/html\.ic-campaign-mode \.ic-heading \{ width: var\(--cc-left-w, 184px\); box-sizing: border-box; \}/.test(css), '#drill-heading（.ic-heading）同宽');
        assert(/@media \(max-width: 900px\) \{\s*html\.ic-campaign-mode \{ --cc-left-w: 166px; \}/.test(css), '≤900px（手机横屏 844 也命中）时 --cc-left-w:166px');
        // 旧 HUD 逻辑不回归：等级/短经验仍由 CampaignUi / hero-rules/equipment 测；这里只锁宽度变量。
        assert(!/\.cc-vitals \{ width: 184px; \}/.test(css.slice(1138)), '新规则应通过变量而非硬编码 184 覆盖');
    });
    await test('A2 headless 实测证据（lead）：桌面 184px；≤900px（含 844×390）三块 166px；不改旧 3A/hero/equipment/2B', () => {
        // Node 无布局引擎，像素宽由 lead headless 实测提供。
        const campaignUi = readFileSync(join(ROOT, 'src/ui/game/CampaignUi.js'), 'utf8');
        assert(/levelXp:\s*q\('campaign-level-xp'\)/.test(campaignUi), 'level-xp 绑定保留（hero/equipment 旧断言基础）');
        assert(/renderHeroDebuff\(world\)/.test(campaignUi), 'HERO_STATUS/短经验旧逻辑保留');
        // 3A/hero/equipment/2B 另由全量脚本验证；本项只锁定证据记录与接线。
    });
}

// =========================================================================
// B. 暂停设置 / 持久化 / renderer flag / 大厅开关
// =========================================================================
async function runPauseSettingsTests() {
    section('B. 暂停设置：声音/配乐/音效/迷雾；持久化；fog 行按 modes；ironCrown 每帧写入；大厅 fog checkbox');
    await test('B1 暂停 DOM：仅 h2“游戏已暂停”（无 eyebrow/p/旧文案）；设置 head“设置”；sound/fog/music/sfx/fog-speed DOM；fog/speed 行仅 world.fog 显示；sync 回填/禁用', () => {
        const drill = readFileSync(join(ROOT, 'src/ui/game/DrillUi.js'), 'utf8');
        const p0 = drill.indexOf('<section class="ic-pause ic-panel" id="drill-pause-menu"');
        const p1 = drill.indexOf('</section>', p0);
        const pauseHtml = drill.slice(p0, p1);
        assert(/<h2>游戏已暂停<\/h2>/.test(pauseHtml), '暂停 h2 固定“游戏已暂停”');
        assert(!/ic-eyebrow/.test(pauseHtml), '暂停不再有 eyebrow');
        assert(!/<p[\s>]/.test(pauseHtml) && !/王城演练|英雄移动与技能冷却|演练已暂停|随机对战已暂停/.test(pauseHtml), '暂停不再有说明 p/旧文案');
        assert(/<b>设置<\/b>/.test(pauseHtml) && !/声音与画面/.test(pauseHtml), '设置 head 改“设置”');
        assert(/id="drill-pause-settings"[^>]*aria-label="游戏设置"/.test(pauseHtml), '设置组 aria-label=游戏设置');
        for (const id of ['drill-pause-sound', 'drill-pause-music', 'drill-pause-sfx', 'drill-pause-fog', 'drill-pause-fog-row', 'drill-pause-fog-speed-row', 'drill-pause-fog-speed', 'drill-pause-fog-speed-value']) {
            assert(new RegExp(`id="${id}"`).test(drill), '缺 ' + id);
        }
        assert(/id="drill-pause-fog-speed"[^>]*min="50"[^>]*max="200"[^>]*step="10"/.test(drill), '速度 range 50–200 step10');
        assert(/id="drill-pause-fog-speed-value">1\.0×</.test(drill), '速度默认标签 1.0×');
        assert(/id="drill-pause-sound"[^>]*aria-label="声音开关"/.test(drill), '声音开关 aria');
        assert(/syncPauseSettings\(\) \{[\s\S]{0,1500}sound\.checked = !audio\.muted/.test(drill), '声音开 = !muted');
        assert(/fog\.checked = audio\.fogTransition !== false/.test(drill), 'fog checked 读 settings（缺省 true）');
        const syncBlock = drill.slice(drill.indexOf('syncPauseSettings() {'), drill.indexOf('wireSkillIcons() {'));
        assert(/const hasFog = Boolean\(world && world\.fog\)/.test(syncBlock), 'sync 计算 hasFog');
        assert(/fogRow\.hidden = !hasFog/.test(syncBlock) && /fogSpeedRow\.hidden = !hasFog/.test(syncBlock), 'fog 行与速度行仅 world.fog 显示（无 fog 隐藏）');
        assert(/fogSpeed\.disabled = !hasFog \|\| audio\.fogTransition === false/.test(syncBlock), '关雾/无 fog 时速度 disabled');
        assert(/fogSpeed\.value = String\(Math\.round\(\(Number\(audio\.fogSpeed\) \|\| 1\) \* 100\)\)/.test(syncBlock), '速度回填 50–200');
        assert(/fogSpeedLabel\.textContent = \(Number\(audio\.fogSpeed\) \|\| 1\)\.toFixed\(1\) \+ '×'/.test(syncBlock), '速度标签 x.x×');
        assert(/state === 'paused'\) this\.syncPauseSettings\(\)/.test(drill), '每次进入暂停同步（重开暂停保持）');
        assert(/find\('drill-pause-menu'\)\.querySelector\('h2'\)/.test(drill) && /pauseTitle\.textContent = '游戏已暂停'/.test(drill), 'render 动态标题也固定“游戏已暂停”');
        assert(/\[\[ 'drill-pause-music'|drill-pause-music|drill-pause-sfx/.test(syncBlock), '音量标签同步');
    });
    await test('B2 暂停绑定：muted/fog/音量/速度 configure + renderer；速度 50–200 夹取→fogSpeed/1.0×；fog 开关禁用速度', () => {
        const drill = readFileSync(join(ROOT, 'src/ui/game/DrillUi.js'), 'utf8');
        assert(/bindPause\('drill-pause-sound', 'change'[\s\S]{0,220}audio\.configure\('muted', !event\.currentTarget\.checked\)/.test(drill), '声音开关→configure muted');
        assert(/bindPause\('drill-pause-fog', 'change'[\s\S]{0,260}audio\.configure\('fogTransition', event\.currentTarget\.checked\)/.test(drill), 'fog 开关→configure fogTransition');
        assert(/bindPause\('drill-pause-fog', 'change'[\s\S]{0,420}this\.app\.renderer\.fogTransitionEnabled = event\.currentTarget\.checked/.test(drill), 'fog 开关即时写 renderer flag');
        assert(/bindPause\('drill-pause-fog', 'change'[\s\S]{0,520}if \(speed\) speed\.disabled = !event\.currentTarget\.checked/.test(drill), '关雾即时禁用速度');
        assert(/bindPause\('drill-pause-fog-speed', 'input'[\s\S]{0,260}const percent = Math\.max\(50, Math\.min\(200, Number\(event\.currentTarget\.value\) \|\| 100\)\)/.test(drill), '速度夹取 50..200');
        assert(/bindPause\('drill-pause-fog-speed', 'input'[\s\S]{0,520}label\.textContent = \(percent \/ 100\)\.toFixed\(1\) \+ '×'/.test(drill), '速度标签 x.x×');
        assert(/bindPause\('drill-pause-fog-speed', 'input'[\s\S]{0,700}audio\.configure\('fogSpeed', percent \/ 100\)/.test(drill), '速度→configure fogSpeed');
        assert(/bindPause\('drill-pause-fog-speed', 'input'[\s\S]{0,800}this\.app\.renderer\.fogSpeed = percent \/ 100/.test(drill), '速度即时写 renderer.fogSpeed');
        assert(/const percent = Math\.max\(0, Math\.min\(100, Number\(event\.currentTarget\.value\) \|\| 0\)\)/.test(drill), '音量夹取 0..100');
        assert(/audio\.configure\(key, percent \/ 100\)/.test(drill), '音量→configure 0..1');
        assert(/bindPauseVolume\('drill-pause-music', 'music', 'drill-pause-music-value'\)/.test(drill) && /bindPauseVolume\('drill-pause-sfx', 'sfx', 'drill-pause-sfx-value'\)/.test(drill), 'music/sfx 绑定');
    });
    await test('B3 ironCrown 每帧：fogTransitionEnabled + fogSpeed 先于 renderWorld；关闭/速度按 settings', () => {
        const iron = readFileSync(join(ROOT, 'src/ironCrown.js'), 'utf8');
        const at = iron.indexOf('renderer.fogTransitionEnabled');
        assert(at > 0, 'ironCrown 写 renderer.fogTransitionEnabled');
        const block = iron.slice(Math.max(0, at - 260), at + 360);
        assert(/app\.audio\.settings\.fogTransition !== false/.test(block), '读取 audio.settings.fogTransition（缺省 true）');
        assert(/renderer\.fogSpeed = app\.audio\.settings\.fogSpeed \|\| 1/.test(block), '每帧写 renderer.fogSpeed（缺省 1）');
        assert(/renderWorld\.call\(renderer, world, deltaMs\)/.test(block), '同一 render override 内渲染');
        assert(iron.indexOf('renderer.fogTransitionEnabled') < iron.indexOf('renderWorld.call(renderer, world, deltaMs)'), '先写 flag 再 render');
        assert(iron.indexOf('renderer.fogSpeed') < iron.indexOf('renderWorld.call(renderer, world, deltaMs)'), '先写速度再 render');
    });
    await test('B4 CampaignExpansionUi 大厅：fogTransition checkbox + fogSpeed range；回填/关雾禁用；通用 change→configure', () => {
        const exp = readFileSync(join(ROOT, 'src/ui/game/CampaignExpansionUi.js'), 'utf8');
        assert(/data-ce-audio="fogTransition"[^>]*>\s*迷雾过渡效果/.test(exp), '大厅 fog checkbox');
        assert(/<input type="range" min="50" max="200" step="10" data-ce-audio="fogSpeed">/.test(exp), '大厅 fogSpeed range 50–200 step10');
        assert(/const fog = this\.hallSystem\.querySelector\('\[data-ce-audio="fogTransition"\]'\)/.test(exp), '大厅 fog 读取');
        assert(/if \(fog\) fog\.checked = audio\.fogTransition !== false/.test(exp), '大厅 fog checked 回填');
        assert(/const fogSpeed = this\.hallSystem\.querySelector\('\[data-ce-audio="fogSpeed"\]'\)/.test(exp), '大厅 fogSpeed 读取');
        assert(/fogSpeed\.disabled = audio\.fogTransition === false/.test(exp), '大厅关雾禁用速度');
        assert(/fogSpeed\.value = String\(Math\.round\(\(Number\(audio\.fogSpeed\) \|\| 1\) \* 100\)\)/.test(exp), '大厅速度回填');
        assert(/if \(e\.target\.dataset\.ceAudio\) \{ this\.app\.audio\.configure\(e\.target\.dataset\.ceAudio, e\.target\.type === 'checkbox' \? e\.target\.checked : Number\(e\.target\.value\) \/ 100\); return; \}/.test(exp), '大厅 change→configure');
    });
    await test('B6 大厅同步：mount/renderHall 调 syncHallAudio；250ms 重渲染；聚焦不覆盖；fog/速度/声音/音量回填', () => {
        const exp = readFileSync(join(ROOT, 'src/ui/game/CampaignExpansionUi.js'), 'utf8');
        assert(/this\.syncHallAudio\(\);/.test(exp.slice(exp.indexOf('this.pagers.history'), exp.indexOf('syncHallAudio() {'))), 'mount 末尾调用 syncHallAudio');
        const renderHall = exp.slice(exp.indexOf('    renderHall(p, m) {'));
        assert(/this\.syncHallAudio\(\);/.test(renderHall), 'renderHall 每次调用 syncHallAudio');
        assert(/updateFrame\(ms\) \{[\s\S]{0,160}if \(this\.timer < 250\) return;/.test(exp), 'updateFrame 250ms 节流');
        assert(/this\.root\.querySelector\('#campaign-hall'\)\.hidden\) this\.renderHall\(p, m\)/.test(exp), '大厅可见时每次 250ms 重渲染');
        const sync = exp.slice(exp.indexOf('syncHallAudio() {'), exp.indexOf('write(el, html, key) {'));
        assert(/document\.activeElement !== input/.test(sync) && /document\.activeElement !== fogSpeed/.test(sync), '拖动中滑块不被覆盖');
        assert(/fog\.checked = audio\.fogTransition !== false/.test(sync) && /muted\.checked = Boolean\(audio\.muted\)/.test(sync), 'fog/muted 回填');
        assert(/fogSpeed\.disabled = audio\.fogTransition === false/.test(sync), '大厅关雾禁用速度');
        assert(/Number\(audio\.fogSpeed\) \|\| 1/.test(sync), 'fogSpeed 回填');
        assert(/audio\[key\] \|\| 0/.test(sync), 'music/sfx 回填');
    });
    await test('B5 CampaignAudio 行为：默认 fogTransition=true/fogSpeed=1；旧存档缺省 true/1；configure 写五字段；新实例读回；toggle', () => {
        const storeKey = 'pm:fog-xp-pause-6-test:audioSettings';
        localStorage.clear();
        const root = { addEventListener() {}, removeEventListener() {}, appendChild() {} };
        const a = new CampaignAudio(root);
        deepEqLocal(a.settings, { muted: false, music: 0.25, sfx: 0.5, fogTransition: true, fogSpeed: 1 }, '默认设置');
        eq(a.settings.fogTransition, true, 'fog 默认 true');
        eq(a.settings.fogSpeed, 1, 'fogSpeed 默认 1');
        a.configure('fogTransition', false);
        a.configure('muted', true);
        a.configure('music', 0.4);
        a.configure('sfx', 0.7);
        a.configure('fogSpeed', 0.5);
        deepEqLocal(a.settings, { muted: true, music: 0.4, sfx: 0.7, fogTransition: false, fogSpeed: 0.5 }, 'configure 后设置');
        const saved = JSON.parse(localStorage.getItem(storeKey));
        deepEqLocal(saved, { muted: true, music: 0.4, sfx: 0.7, fogTransition: false, fogSpeed: 0.5 }, 'audioSettings 持久化五字段');
        const b = new CampaignAudio(root);
        deepEqLocal(b.settings, saved, '新实例读回');
        b.configure('fogTransition', true);
        eq(JSON.parse(localStorage.getItem(storeKey)).fogTransition, true, 'toggle 回 true 持久化');
        // 旧存档（无 fogTransition/fogSpeed）缺省 true/1
        localStorage.setItem(storeKey, JSON.stringify({ muted: true, music: 0.1, sfx: 0.2 }));
        const c = new CampaignAudio(root);
        eq(c.settings.fogTransition, true, '旧 audioSettings 缺 fogTransition → true');
        eq(c.settings.fogSpeed, 1, '旧 audioSettings 缺 fogSpeed → 1');
        eq(c.settings.muted, true, '旧 muted 保留');
        close(c.settings.music, 0.1, 1e-9, '旧 music 保留');
        c.configure('fogTransition', false);
        deepEqLocal(JSON.parse(localStorage.getItem(storeKey)), { muted: true, music: 0.1, sfx: 0.2, fogTransition: false, fogSpeed: 1 }, '旧存档补写五字段');
        // 非法/缺失 storage 安全
        localStorage.removeItem(storeKey);
        const d = new CampaignAudio(root);
        eq(d.settings.fogTransition, true, '无存档默认 true');
        eq(d.settings.fogSpeed, 1, '无存档默认 fogSpeed=1');
    });
    await test('B7 fogSpeed clamp/持久化：默认 1；0.1→0.5、3→2；NaN→1；configure 持久化；重读保持 0.5；旧存档 0.1→0.5', () => {
        const storeKey = 'pm:fog-xp-pause-6-test:audioSettings';
        localStorage.clear();
        const root = { addEventListener() {}, removeEventListener() {}, appendChild() {} };
        const a = new CampaignAudio(root);
        a.configure('fogSpeed', 0.1);
        eq(a.settings.fogSpeed, 0.5, 'fogSpeed 下限 0.5');
        a.configure('fogSpeed', 3);
        eq(a.settings.fogSpeed, 2, 'fogSpeed 上限 2');
        a.configure('fogSpeed', 'bad');
        eq(a.settings.fogSpeed, 1, '非法 fogSpeed → 1');
        a.configure('fogSpeed', 0.5);
        eq(JSON.parse(localStorage.getItem(storeKey)).fogSpeed, 0.5, 'fogSpeed 0.5 持久化');
        eq(new CampaignAudio(root).settings.fogSpeed, 0.5, '重读 0.5');
        localStorage.setItem(storeKey, JSON.stringify({ fogSpeed: 0.1 }));
        eq(new CampaignAudio(root).settings.fogSpeed, 0.5, '旧存档越界 0.1 → clamp 0.5');
        localStorage.setItem(storeKey, JSON.stringify({ fogSpeed: 9 }));
        eq(new CampaignAudio(root).settings.fogSpeed, 2, '旧存档越界 9 → clamp 2');
    });
    await test('B8 暂停面板层级：.ic-pause z-index 70 ≥ .cc-layer z7（844×390 不被 HUD/反馈压住）；420px 宽/滚动兜底；标题/速度/按钮同层可见', () => {
        const drillCss = readFileSync(join(ROOT, 'src/ui/game/drill.css'), 'utf8');
        const campCss = readFileSync(join(ROOT, 'src/ui/game/campaign.css'), 'utf8');
        assert(/\.ic-pause \{ z-index: 70; \}/.test(drillCss), '暂停面板 z-index:70');
        const layer = campCss.slice(campCss.indexOf('.cc-layer {'), campCss.indexOf('.cc-layer {') + 300);
        assert(/z-index:\s*7/.test(layer), 'HUD .cc-layer z-index:7');
        assert(/\.ic-pause \{[\s\S]{0,180}width:420px;[\s\S]{0,180}max-height:100%/.test(drillCss), '暂停面板 420px、max-height:100%（390 高内可滚动兜底）');
        assert(/\.ic-pause \{[\s\S]{0,220}overflow:auto/.test(drillCss), '暂停面板 overflow:auto 兜底');
        // headless（lead）：1536×769 面板 420×350、844×390 面板 420×283，均完整可见/无滚动；12 截图 844×390 已证明压在 HUD 之上。
    });
}
function deepEqLocal(actual, expected, message) {
    const a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error(`${message}：期望 ${b}，实际 ${a}`);
}

// =========================================================================
// A. 常量/初始/静止/无 fog
// =========================================================================
async function runInitialTests() {
    section('A. 常量/初始目标/静止不重建/无 fog 兼容');
    await test('A1 导出常量：1100/500/13；FOG_STATE_COLORS 冻结且 0/1/2 三态 RGBA', () => {
        eq(FOG_TRANSITION_MS, 1100, 'FOG_TRANSITION_MS');
        eq(FOG_SPREAD_MS, 500, 'FOG_SPREAD_MS');
        eq(FOG_DELAY_PER_CELL_MS, 13, 'FOG_DELAY_PER_CELL_MS');
        assert(Object.isFrozen(FOG_STATE_COLORS), 'FOG_STATE_COLORS 应冻结');
        eq(FOG_STATE_COLORS.length, 3, '三态颜色');
        for (const color of FOG_STATE_COLORS) assert(Object.isFrozen(color), '每个三态颜色也应冻结');
        eqColor(FOG_STATE_COLORS[0], [6, 12, 18, 236], 'state0 深黑蓝');
        eqColor(FOG_STATE_COLORS[1], [8, 16, 22, 108], 'state1 半透');
        eqColor(FOG_STATE_COLORS[2], [20, 33, 41, 0], 'state2 透明');
    });
    await test('A2 首次 draw：直接目标三态、无 transitions、snapshot/version/image 保留；静止再画不写像素不重建 blur', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 4, rows: 3, cell: 40, fill: 2 });
        // 混合三态：0 未探索、1 已探索、2 可见
        w.fog.state[0] = 0; w.fog.state[1] = 1; w.fog.state[2] = 2;
        const ctx = makeCtx();
        r.drawFog(ctx, w);
        eq(r.fogTransitions.size, 0, '首次无过渡');
        eqColor(colorAt(r, 0), OLD0, 'state0 目标色');
        eqColor(colorAt(r, 1), OLD1, 'state1 目标色');
        eqColor(colorAt(r, 2), OLD2, 'state2 目标色');
        eq(r.fogImage.width, 4, 'fogImage 宽');
        eq(r.fogImage.height, 3, 'fogImage 高');
        eq(r.fogStateSnapshot.length, 12, 'snapshot 长度');
        eq(r.fogStateSnapshot[0], 0, 'snapshot state');
        eq(r.fogDrawnVersion, 1, 'fogDrawnVersion');
        eq(r.fogImageWrites, 1, '首次 putImageData 1');
        eq(r.fogBlurRebuilds, 1, '首次 blur 重建 1');
        const writes = r.fogImageWrites, rebuilds = r.fogBlurRebuilds, puts = ctx.calls.putImageData;
        for (let i = 0; i < 3; i += 1) r.drawFog(ctx, w);
        eq(r.fogImageWrites, writes, '静止不增加 putImageData 计数');
        eq(r.fogBlurRebuilds, rebuilds, '静止不重建 blur');
        eq(ctx.calls.putImageData, puts, '静止不调用 putImageData');
        eq(r.fogTransitions.size, 0, '静止无过渡');
        eqColor(colorAt(r, 0), OLD0, '静止像素保持');
    });
    await test('A3 无 fog 直接 return；无 state/非法网格安全；不创建/不计数', () => {
        const r = newRenderer();
        const ctx = makeCtx();
        r.drawFog(ctx, { mode: 'random', hero: { x: 0, y: 0 }, fog: null });
        r.drawFog(ctx, {});
        r.drawFog(ctx, { fog: {} });
        r.drawFog(ctx, { fog: { cols: 0, rows: 0, cell: 0, state: new Uint8Array(0) } });
        r.drawFog(ctx, { fog: { cols: 2, rows: 2, cell: 10, state: null } });
        eq(r.fogImageWrites, 0, '无有效 fog 不写像素');
        eq(r.fogBlurRebuilds, 0, '无有效 fog 不重建 blur');
        eq(r.fogTransitions.size, 0, '无过渡');
        eq(ctx.calls.putImageData, 0, '未 putImageData');
    });
}

// =========================================================================
// B. 延迟/缓动/到达
// =========================================================================
async function runTransitionTests() {
    section('B. 延迟/0ms 仍旧/缓动中间值/近格先到/远格后到/单批最晚 ~1600ms（delay 500+duration 1100）');
    await test('B1 新变化格 start=now+delay（hero 0、cx3 39、远格 111.83）；只变化格 active；0ms 像素仍旧；duration=1100', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 }); // hero cell (0,0)
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const baselineWrites = r.fogImageWrites, baselineBlur = r.fogBlurRebuilds;
        const cells = [idx(8, 0, 0), idx(8, 3, 0), idx(8, 7, 5)];
        for (const c of cells) setCell(w, c, 1);
        const now = 1000;
        draw(r, w, ctx, now);
        eq(r.fogTransitions.size, 3, '3 个变化格进入 active');
        const t0 = r.fogTransitions.get(cells[0]);
        const t3 = r.fogTransitions.get(cells[1]);
        const tFar = r.fogTransitions.get(cells[2]);
        eq(t0.start, now, 'hero 格 delay 0');
        eq(t3.start, now + 39, 'cx3 格 delay 3*13=39');
        close(tFar.start, now + Math.hypot(7, 5) * 13, 1e-9, '远格 delay hypot(7,5)*13≈111.83（未封顶）');
        eq(t0.duration, 1100, 'duration 1100');
        eqColor(t0.to, OLD1, 'to=state1');
        eqColor(colorAt(r, cells[0]), OLD2, '0ms 仍为旧视觉值（state2）');
        eqColor(colorAt(r, cells[2]), OLD2, '0ms 远格仍为旧视觉值');
        eq(r.fogStateSnapshot[cells[0]], 1, 'snapshot 已记目标 state1');
        eq(r.fogImageWrites, baselineWrites, '0ms 像素未变 → 不写 putImageData');
        eq(r.fogBlurRebuilds, baselineBlur, '0ms 像素未变 → 不重建 blur');
    });
    await test('B2 550ms smoothstep 精确中间值 [14,25,32,54]；近格 1100ms 到目标；远格 111.83ms 延迟后 1100ms 仍在途；全部完成 ~1212ms', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const near = idx(8, 0, 0), far = idx(8, 7, 5);
        const farDelay = Math.hypot(7, 5) * 13;
        setCell(w, near, 1); setCell(w, far, 1);
        const start = 1000;
        draw(r, w, ctx, start);
        // 550ms：raw=.5，smoothstep=.5；2→1：R 14、G 24.5→25、B 31.5→32、A 54
        draw(r, w, ctx, start + 550);
        eqColor(colorAt(r, near), [14, 25, 32, 54], '550ms smoothstep 精确值');
        assert(r.fogTransitions.has(near), '550ms 近格仍在途');
        assert(r.fogTransitions.has(far), '550ms 远格仍在途');
        // 550ms 远格（start 1111.83）：raw=438.17/1100≈.3983，仍在途且非旧/目标
        const farAlpha = colorAt(r, far)[3];
        assert(farAlpha !== OLD1[3] && farAlpha !== OLD2[3], '550ms 远格为中间 alpha：' + farAlpha);
        // 1100ms：近格到目标；远格仍差 111.83ms
        draw(r, w, ctx, start + 1100);
        eqColor(colorAt(r, near), OLD1, '1100ms 近格到 state1 目标');
        assert(!r.fogTransitions.has(near), '近格 1100ms 后移出 active');
        assert(r.fogTransitions.has(far), '1100ms 远格仍在途（延迟 111.83）');
        // 1211.83ms：远格到目标；1212ms 全部清空
        draw(r, w, ctx, start + farDelay + 1100);
        eqColor(colorAt(r, far), OLD1, '1211.83ms 远格到 state1 目标');
        eq(r.fogTransitions.size, 0, '全部过渡结束');
        eq(r.fogStateSnapshot[near], 1, 'snapshot 保持目标 state1');
        eq(r.fogStateSnapshot[far], 1, 'snapshot 保持目标 state1');
        // 过渡结束后静止再画不重建
        const writes = r.fogImageWrites, rebuilds = r.fogBlurRebuilds;
        draw(r, w, ctx, start + farDelay + 1300);
        eq(r.fogImageWrites, writes, '结束后静止不写');
        eq(r.fogBlurRebuilds, rebuilds, '结束后静止不重建 blur');
        eq(r.fogTransitions.size, 0, '结束后无 active');
    });
    await test('B3 延迟未开始时（仅远格）不写/不重建；start 时刻 raw=0 仍不写；+50ms 才写；无 hero 延迟 0', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const far = idx(8, 7, 5);
        const farStart = 1000 + Math.hypot(7, 5) * 13;
        setCell(w, far, 1);
        const writes = r.fogImageWrites, rebuilds = r.fogBlurRebuilds;
        draw(r, w, ctx, 1000); // 仅远格：start=1111.83，尚未开始
        eq(r.fogTransitions.size, 1, '远格 active');
        eq(r.fogImageWrites, writes, 'delay 未开始不写');
        eq(r.fogBlurRebuilds, rebuilds, 'delay 未开始不重建');
        eqColor(colorAt(r, far), OLD2, 'delay 未开始仍旧值');
        draw(r, w, ctx, farStart); // 到 start，raw=0
        eq(r.fogImageWrites, writes, 'start 时刻 raw=0 仍不写');
        draw(r, w, ctx, farStart + 50); // +50ms
        assert(r.fogImageWrites > writes, '开始 50ms 后写像素');
        assert(r.fogBlurRebuilds > rebuilds, '开始 50ms 后重建 blur');
        assert(r.fogTransitions.has(far), '仍未完成');
        // 无 hero：far delay=0
        const r2 = newRenderer();
        const w2 = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2, hero: null });
        const ctx2 = makeCtx();
        draw(r2, w2, ctx2, 0);
        setCell(w2, far, 1);
        draw(r2, w2, ctx2, 1000);
        eq(r2.fogTransitions.get(far).start, 1000, '无 hero 时 delay=0');
    });
    await test('B4 英雄半径约 40 格：29 格→377ms、39 格→封顶 500ms、40 格→500ms；最外格约 1600ms 完成', () => {
        const r = newRenderer();
        const cols = 48, rows = 48;
        const w = newWorld({ cols, rows, cell: 40, fill: 2, hero: { x: 20, y: 20 } }); // hero cell (0,0)
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const c29 = idx(cols, 29, 0), c39 = idx(cols, 39, 0), c40 = idx(cols, 40, 0);
        for (const c of [c29, c39, c40]) setCell(w, c, 1);
        draw(r, w, ctx, 1000);
        eq(r.fogTransitions.get(c29).start, 1000 + 377, '29 格→377ms');
        eq(r.fogTransitions.get(c39).start, 1000 + 500, '39 格→507→封顶 500ms');
        eq(r.fogTransitions.get(c40).start, 1000 + 500, '40 格→520→封顶 500ms');
        // 29 格 start 1377，完成 2477；39/40 格 start 1500，完成 2600
        draw(r, w, ctx, 2477);
        eqColor(colorAt(r, c29), OLD1, '29 格 2477ms 完成');
        assert(r.fogTransitions.has(c39), '39 格 2477 仍在途');
        draw(r, w, ctx, 2600);
        eqColor(colorAt(r, c39), OLD1, '39 格 2600ms 完成');
        eqColor(colorAt(r, c40), OLD1, '40 格 2600ms 完成');
        eq(r.fogTransitions.size, 0, '最晚约 1600ms（1000+500+1100）全部完成');
    });
}

// =========================================================================
// C. 连续续接 / 开关
// =========================================================================
async function runContinuityAndSwitchTests() {
    section('C. 连续 2→1→2 续接/active 不再延迟/多批 200ms 连续性/开→关收束/关→开不重启');
    await test('C1 远格 2→1 在途 300ms 时改回 2：from=当前视觉值、start=现在（active 不加延迟）、不闪回 state1；1100ms 到 2 目标', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const far = idx(8, 7, 5);
        const farStart = 1000 + Math.hypot(7, 5) * 13;
        setCell(w, far, 1);
        draw(r, w, ctx, 1000); // far start=1111.83
        draw(r, w, ctx, farStart + 300); // 已进入过渡 300ms
        const mid = colorAt(r, far);
        assert(mid[3] > OLD2[3] && mid[3] < OLD1[3], '300ms 时应在 2→1 中间：' + mid.join(','));
        setCell(w, far, 2);
        const now = farStart + 300;
        draw(r, w, ctx, now);
        const tr = r.fogTransitions.get(far);
        assert(tr, '改回 2 后应重新 active');
        eq(tr.start, now, '已在 active 的格子再次变向 delay=0');
        eqColor(tr.from, mid, 'from=变向瞬间当前视觉值（连续续接）');
        eqColor(tr.to, OLD2, 'to=state2');
        eq(r.fogStateSnapshot[far], 2, 'snapshot 更新为 2');
        // 200ms 后应向 2 前进一步（alpha 从 21 降到 19），而不是跳到/闪回 state1
        draw(r, w, ctx, now + 200);
        const after = colorAt(r, far);
        const state1Color = OLD1;
        assert(after[3] < mid[3], '应从当前 alpha 向 0 回落（不闪回 state1）：mid=' + mid.join(',') + ' after=' + after.join(','));
        assert(!(after[0] === state1Color[0] && after[1] === state1Color[1] && after[2] === state1Color[2] && after[3] === state1Color[3]), '200ms 后不应出现 state1 目标色');
        // 续接后 1100ms 完成
        draw(r, w, ctx, now + 1100);
        eqColor(colorAt(r, far), OLD2, '续接后 1100ms 到 state2 目标');
        eq(r.fogTransitions.size, 0, '完成后无 active');
    });
    await test('C2 开→关：所有 active 立即写目标并清空；关状态新变化直接目标；关→开静态不重启动画/不写像素', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const near = idx(8, 0, 0), far = idx(8, 7, 5);
        setCell(w, near, 1); setCell(w, far, 1);
        draw(r, w, ctx, 1000);
        assert(r.fogTransitions.size === 2, '前置：active 2');
        r.fogTransitionEnabled = false;
        draw(r, w, ctx, 1100);
        eq(r.fogTransitions.size, 0, '关→收束后无 active');
        eqColor(colorAt(r, near), OLD1, '关：近格立即目标');
        eqColor(colorAt(r, far), OLD1, '关：远格立即目标（不等延迟）');
        // 关状态新变化直接目标
        setCell(w, far, 0);
        draw(r, w, ctx, 1150);
        eq(r.fogTransitions.size, 0, '关状态新变化仍无 active');
        eqColor(colorAt(r, far), OLD0, '关状态新变化直接 state0');
        // 关→开：静止，不重启动画、不写像素
        r.fogTransitionEnabled = true;
        const writes = r.fogImageWrites, rebuilds = r.fogBlurRebuilds;
        draw(r, w, ctx, 1200);
        eq(r.fogTransitions.size, 0, '关→开不重启动画');
        eq(r.fogImageWrites, writes, '关→开静态不写像素');
        eq(r.fogBlurRebuilds, rebuilds, '关→开静态不重建 blur');
        eqColor(colorAt(r, far), OLD0, '像素保持目标');
    });
    await test('C3 从一开始关闭：初始/新变化都直接目标；无过渡、无延迟；静止不重建', () => {
        const r = newRenderer();
        r.fogTransitionEnabled = false;
        const w = newWorld({ cols: 4, rows: 3, cell: 40, fill: 2 });
        const ctx = makeCtx();
        r.drawFog(ctx, w);
        eq(r.fogTransitions.size, 0, '关闭初始无过渡');
        eq(r.fogImageWrites, 1, '初始仍写目标');
        eq(r.fogBlurRebuilds, 1, '初始仍重建 blur');
        setCell(w, 0, 1);
        r.drawFog(ctx, w);
        eq(r.fogTransitions.size, 0, '关闭新变化无过渡');
        eqColor(colorAt(r, 0), OLD1, '关闭新变化直接目标');
        const writes = r.fogImageWrites, rebuilds = r.fogBlurRebuilds;
        r.drawFog(ctx, w);
        eq(r.fogImageWrites, writes, '关闭静止不写');
        eq(r.fogBlurRebuilds, rebuilds, '关闭静止不重建');
    });
    await test('C4 多批 200ms 节拍连续性（FOG_INTERVAL=0.20）：50ms 采样 alpha 不回跳、每 50ms 变化≤20、移动期 active 无空档；2900ms 前收敛', () => {
        // 真实刷新节拍当前为 FOG_INTERVAL=0.20（campaign/random 均如此；更密刷新让雾更连续；不改回 0.35）
        for (const file of ['src/systems/campaign.js', 'src/systems/randomBattle.js']) {
            assert(/const FOG_INTERVAL = 0\.20;/.test(readFileSync(join(ROOT, file), 'utf8')), file + ' FOG_INTERVAL 保持 0.20');
        }
        const r = newRenderer();
        const cols = 40, rows = 24;
        const w = newWorld({ cols, rows, cell: 40, fill: 0, hero: { x: 20, y: 20 } }); // hero cell (0,0)
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        // 三批新探明（0→2）：每批 6 列 × 24 行；200ms 节拍；最远格 delay≈372ms，末批约 1400+372+1100=2872ms 完成
        const batches = [
            { t: 1000, x0: 0, x1: 5 },
            { t: 1200, x0: 6, x1: 11 },
            { t: 1400, x0: 12, x1: 17 },
        ];
        const changed = new Set();
        const prev = new Map();
        let maxDelta = 0, activeGap = false, samples = 0, monotonicViolations = 0;
        for (let t = 1000; t <= 2800; t += 50) {
            for (const batch of batches) {
                if (batch.t !== t) continue;
                for (let y = 0; y < rows; y += 1) {
                    for (let x = batch.x0; x <= batch.x1; x += 1) {
                        const index = idx(cols, x, y);
                        changed.add(index);
                        setCell(w, index, 2);
                    }
                }
            }
            draw(r, w, ctx, t);
            if (r.fogTransitions.size === 0) activeGap = true;
            for (const index of changed) {
                const alpha = colorAt(r, index)[3];
                if (prev.has(index)) {
                    const before = prev.get(index);
                    if (alpha > before) monotonicViolations += 1;
                    maxDelta = Math.max(maxDelta, before - alpha);
                }
                prev.set(index, alpha);
            }
            samples += 1;
        }
        eq(monotonicViolations, 0, '目标格 alpha 不回跳');
        assert(maxDelta > 0, '应观察到过渡变化（maxDelta>0）');
        assert(maxDelta <= 20, '50ms 采样相邻 alpha 变化应≤20，实际 ' + maxDelta);
        assert(!activeGap, '移动期（1000–2800ms）active 不应出现空档');
        eq(samples, 37, '1000..2800 每 50ms 共 37 次采样');
        assert(changed.size === 6 * rows * 3, '三批共 432 个目标格');
        // 末批最远格 2872ms 完成；2900ms 后全部收敛、静止
        draw(r, w, ctx, 2900);
        eq(r.fogTransitions.size, 0, '2900ms 全部过渡完成');
        const writes = r.fogImageWrites, rebuilds = r.fogBlurRebuilds;
        draw(r, w, ctx, 3000);
        eq(r.fogImageWrites, writes, '全部完成后静止不写');
        eq(r.fogBlurRebuilds, rebuilds, '全部完成后静止不重建 blur');
        console.log('      [C4] samples=' + samples + ', cells=' + changed.size + ', maxAlphaDelta/50ms=' + maxDelta + ', activeGap=' + activeGap);
    });
}

// =========================================================================
// D. 强制直落/兼容/version/主 canvas resize
// =========================================================================
async function runForceAndCompatTests() {
    section('D. 换图/换 fog/网格/cell 直落；无 hero；旧 version 夹具；version 门控；主 canvas resize');
    await test('D1 换 map 引用：active 中途 forceDirect，立即目标并清空；同 fog/state/version', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const far = idx(8, 7, 5);
        setCell(w, far, 1);
        draw(r, w, ctx, 1000);
        assert(r.fogTransitions.size === 1, '前置 active');
        w.map = {}; // 换图
        draw(r, w, ctx, 1010);
        eq(r.fogTransitions.size, 0, '换图清空 active');
        eqColor(colorAt(r, far), OLD1, '换图直接目标');
    });
    await test('D2 换 fog 对象：直接目标清 active；同 map/尺寸', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const far = idx(8, 7, 5);
        setCell(w, far, 1);
        draw(r, w, ctx, 1000);
        assert(r.fogTransitions.size === 1, '前置 active');
        const oldState = w.fog.state;
        const newState = new Uint8Array(oldState); // 同目标 state1
        w.fog = { ...w.fog, state: newState };
        draw(r, w, ctx, 1005);
        eq(r.fogTransitions.size, 0, '换 fog 对象清 active');
        eqColor(colorAt(r, far), OLD1, '新 fog 直接目标');
        eq(r.fogDrawnState, newState, 'fogDrawnState 更新');
    });
    await test('D3 网格尺寸变化：重建 fogImage 尺寸并直接目标，无过渡；cell 变化也直接目标', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        setCell(w, idx(8, 7, 5), 1);
        draw(r, w, ctx, 1000);
        assert(r.fogTransitions.size === 1, '前置 active');
        // 改为 5x4，新状态全 1
        w.fog = { cols: 5, rows: 4, cell: 40, state: new Uint8Array(20).fill(1), version: 9 };
        draw(r, w, ctx, 1005);
        eq(r.fogTransitions.size, 0, '网格尺寸变化清 active');
        eq(r.fogImage.width, 5, 'fogImage 新宽');
        eq(r.fogImage.height, 4, '新 fogImage 高');
        eqColor(colorAt(r, 0), OLD1, '尺寸变化直接目标');
        // 仅 cell 变化（同 cols/rows）
        setCell(w, 0, 2);
        draw(r, w, ctx, 1010);
        assert(r.fogTransitions.size === 1, 'cell 变化前 active');
        w.fog = { ...w.fog, cell: 55 };
        draw(r, w, ctx, 1015);
        eq(r.fogTransitions.size, 0, 'cell 变化清 active');
        eqColor(colorAt(r, 0), OLD2, 'cell 变化直接目标');
        eq(r.fogImage.width, 5, 'cell 变化不清 fogImage 尺寸');
    });
    await test('D4 旧夹具：version 缺失每帧比对；原地改 state 不 bump version 不扫描（真实模拟必须 bump）；state 数组换引用会扫描', () => {
        // version undefined：改 state 即触发
        const r = newRenderer();
        const w = newWorld({ cols: 4, rows: 3, cell: 40, fill: 2 });
        delete w.fog.version;
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        setCell(w, 0, 1, false);
        draw(r, w, ctx, 1000);
        assert(r.fogTransitions.size === 1, 'version 缺失：state 变化即扫描建过渡');
        // version 存在且不变：原地改 state 不扫描；bump 后扫描
        const r2 = newRenderer();
        const w2 = newWorld({ cols: 4, rows: 3, cell: 40, fill: 2, version: 1 });
        const ctx2 = makeCtx();
        draw(r2, w2, ctx2, 0);
        w2.fog.state[0] = 1; // 不 bump
        draw(r2, w2, ctx2, 1000);
        eq(r2.fogTransitions.size, 0, 'version 不变：不扫描（不建过渡）');
        eqColor(colorAt(r2, 0), OLD2, 'version 不变：视觉仍旧值');
        w2.fog.version += 1;
        draw(r2, w2, ctx2, 1010);
        assert(r2.fogTransitions.size === 1, 'version 变化后扫描建过渡');
        // 换 state 数组引用（version 不变）→ 扫描
        const r3 = newRenderer();
        const w3 = newWorld({ cols: 4, rows: 3, cell: 40, fill: 2, version: 1 });
        const ctx3 = makeCtx();
        draw(r3, w3, ctx3, 0);
        const newState = new Uint8Array(w3.fog.state);
        newState[0] = 1;
        w3.fog.state = newState;
        draw(r3, w3, ctx3, 1000);
        assert(r3.fogTransitions.size === 1, 'state 引用变化触发扫描');
    });
    await test('D5 主 canvas resize 不影响世界 blur 缓存（drawFog 的离屏缓存不因主画布尺寸重建）', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 4, rows: 3, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const rebuilds = r.fogBlurRebuilds, writes = r.fogImageWrites;
        r.canvas = makeCanvas();
        r.ctx = makeCtx();
        r.resize(1280, 720, { insets: { top: 0 } });
        draw(r, w, ctx, 100);
        eq(r.fogBlurRebuilds, rebuilds, '主 canvas resize 不重建世界 fog blur');
        eq(r.fogImageWrites, writes, '主 canvas resize 不重写 fog 像素');
        assert(r.fogBlurCanvas && r.fogBlurCanvas.width === 160, '离屏 blur 画布仍按世界尺寸 4*40');
    });
}

// =========================================================================
// E. 计数/静止
// =========================================================================
async function runCounterTests() {
    section('E. 计数：真实变化才 put/rebuild；静止与延迟未动帧不重建');
    await test('E1 首帧 1/1；静止 5 帧不增；一次可见→半透过渡期间每次实际像素变化递增；结束静止不增', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        eq(r.fogImageWrites, 1, '首帧 writes=1');
        eq(r.fogBlurRebuilds, 1, '首帧 rebuilds=1');
        for (let i = 0; i < 5; i += 1) draw(r, w, ctx, 100 + i);
        eq(r.fogImageWrites, 1, '静止 5 帧 writes 不变');
        eq(r.fogBlurRebuilds, 1, '静止 5 帧 rebuilds 不变');
        setCell(w, 0, 1);
        draw(r, w, ctx, 1000);
        const w0 = r.fogImageWrites, b0 = r.fogBlurRebuilds;
        draw(r, w, ctx, 1250);
        assert(r.fogImageWrites > w0, '中间帧实际变化 → writes 增加');
        assert(r.fogBlurRebuilds > b0, '中间帧实际变化 → rebuilds 增加');
        draw(r, w, ctx, 2100); // 新 duration=1100 到目标
        const w1 = r.fogImageWrites, b1 = r.fogBlurRebuilds;
        draw(r, w, ctx, 2200);
        eq(r.fogImageWrites, w1, '结束静止 writes 不变');
        eq(r.fogBlurRebuilds, b1, '结束静止 rebuilds 不变');
        eq(r.fogTransitions.size, 0, '结束无 active');
    });
    await test('E2 仅远格延迟未开始：不重建；开始后真实变化才重建；模糊画布内容来自当前 fogCanvas', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const far = idx(8, 7, 5);
        const farStart = 1000 + Math.hypot(7, 5) * 13;
        setCell(w, far, 0);
        const beforeBlur = r.fogBlurRebuilds, beforeWrites = r.fogImageWrites;
        draw(r, w, ctx, 1000);
        draw(r, w, ctx, farStart);
        eq(r.fogBlurRebuilds, beforeBlur, '延迟未开始/刚开始 raw0 → 不重建');
        eq(r.fogImageWrites, beforeWrites, '延迟未开始/刚开始 → 不写');
        draw(r, w, ctx, farStart + 50);
        assert(r.fogBlurRebuilds > beforeBlur, '+50ms 后真实变化 → 重建');
        assert(r.fogImageWrites > beforeWrites, '+50ms 后真实变化 → 写像素');
        // blur 是 3px 的离屏绘制：drawImage 参数包含 worldW/worldH
        const octx = r.fogBlurCanvas._ctx;
        assert(octx.calls.drawImage >= 1, '离屏 blur 至少 drawImage 一次');
        const drawArgs = octx.calls.draws[octx.calls.draws.length - 1];
        eq(drawArgs[0], r.fogCanvas, 'blur 源为当前 fogCanvas');
        eq(drawArgs[3], 8 * 40, 'blur 目标宽=cols*cell');
        eq(drawArgs[4], 6 * 40, 'blur 目标高=rows*cell');
    });
}

// =========================================================================
// F. 边界/状态
// =========================================================================
async function runEdgeTests() {
    section('F. 状态与边界：三态互转、0→2、2→0、目标 snapshot/视觉分离、setCell 多格');
    await test('F1 三态互转（0→2、2→0、0→1）：中间值 RGB 与 alpha 都变；到目标后清空', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 4, rows: 2, cell: 40, fill: 0 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        // 0→2 near（duration 1100）
        setCell(w, 0, 2);
        draw(r, w, ctx, 1000);
        eqColor(colorAt(r, 0), OLD0, '0→2 0ms 旧值');
        draw(r, w, ctx, 1250);
        const mid = colorAt(r, 0);
        assert(mid[0] !== OLD0[0] && mid[0] !== OLD2[0], '0→2 中间 R 变化');
        assert(mid[3] !== OLD0[3] && mid[3] !== OLD2[3], '0→2 中间 alpha 变化');
        draw(r, w, ctx, 2100);
        eqColor(colorAt(r, 0), OLD2, '0→2 到目标');
        // 2→0
        setCell(w, 0, 0);
        draw(r, w, ctx, 2200);
        draw(r, w, ctx, 2450);
        const mid2 = colorAt(r, 0);
        assert(mid2[0] !== OLD2[0] && mid2[3] !== OLD2[3], '2→0 中间 RGB/alpha 变化');
        draw(r, w, ctx, 3300);
        eqColor(colorAt(r, 0), OLD0, '2→0 到目标');
        // 0→1：R 只差 2；取 400ms（raw=.3636，smoothstep≈.309）观察 R=7（非 6/8）
        setCell(w, 0, 1);
        draw(r, w, ctx, 3400);
        draw(r, w, ctx, 3800);
        const mid3 = colorAt(r, 0);
        assert(mid3[0] === 7, '0→1 400ms R 应为 7：' + mid3.join(','));
        draw(r, w, ctx, 4500);
        eqColor(colorAt(r, 0), OLD1, '0→1 到目标');
        eq(r.fogTransitions.size, 0, '全部完成');
    });
    await test('F2 多格不同起点/不同目标：只变化格 active；未变格不重置；快照逐格目标', () => {
        const r = newRenderer();
        const w = newWorld({ cols: 4, rows: 2, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        setCell(w, 0, 1); setCell(w, 1, 0);
        draw(r, w, ctx, 1000);
        eq(r.fogTransitions.size, 2, '两格 active');
        eqColor(r.fogTransitions.get(0).to, OLD1, '格0 to state1');
        eqColor(r.fogTransitions.get(1).to, OLD0, '格1 to state0');
        eqColor(colorAt(r, 2), OLD2, '未变格仍 state2 目标');
        eq(r.fogStateSnapshot[0], 1, 'snapshot 格0=1');
        eq(r.fogStateSnapshot[1], 0, 'snapshot 格1=0');
        eq(r.fogStateSnapshot[2], 2, 'snapshot 未变格=2');
        // duration 1100：格0 2100 完成；格1 距 hero 1 格 delay=13 → 2113 完成
        draw(r, w, ctx, 1500);
        assert(r.fogTransitions.has(0) && r.fogTransitions.has(1), '1500ms 两格仍在途（duration 1100）');
        draw(r, w, ctx, 2100);
        eqColor(colorAt(r, 0), OLD1, '格0 2100ms 到目标');
        assert(r.fogTransitions.has(1), '格1 受 13ms 延迟，2100 仍在途');
        draw(r, w, ctx, 2200);
        eqColor(colorAt(r, 1), OLD0, '格1 到目标');
        eq(r.fogTransitions.size, 0, '全部完成');
    });
}

// G. 迷雾速度（fogSpeed：0.5×–2× 缩放时长/延迟）
async function runFogSpeedTests() {
    section('G. fogSpeed：0.5×=2200ms/1000ms、2×=550ms/250ms；delay=base/speed；clamp 0.5–2/非法=1；开关/直落不受影响');
    await test('G1 0.5×：duration=2200、远格 start=1000+111.83/0.5=1223.66；快照/完成时刻随速度缩放', () => {
        const r = newRenderer();
        r.fogSpeed = 0.5;
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const near = idx(8, 0, 0), far = idx(8, 7, 5);
        const farDelay = Math.hypot(7, 5) * 13 / 0.5;
        setCell(w, near, 1); setCell(w, far, 1);
        draw(r, w, ctx, 1000);
        eq(r.fogTransitions.get(near).duration, 2200, '0.5× duration=2200');
        close(r.fogTransitions.get(far).start, 1000 + farDelay, 1e-9, '0.5× 远格 delay 翻倍（≈223.66ms）');
        eq(r.fogTransitions.get(far).duration, 2200, '0.5× 远格 duration=2200');
        draw(r, w, ctx, 1600);
        assert(r.fogTransitions.has(near), '0.5× 1600ms 近格仍在途');
        draw(r, w, ctx, 3200);
        eqColor(colorAt(r, near), OLD1, '0.5× 近格 3200ms 到目标');
        assert(r.fogTransitions.has(far), '0.5× 远格 3200ms 仍在途');
        draw(r, w, ctx, 1000 + farDelay + 2200);
        eqColor(colorAt(r, far), OLD1, '0.5× 远格 3423.66ms 到目标');
        eq(r.fogTransitions.size, 0, '0.5× 全部完成');
    });
    await test('G2 2×：duration=550、远格 start=1000+55.915；1550ms 近格完成、1606ms 远格完成', () => {
        const r = newRenderer();
        r.fogSpeed = 2;
        const w = newWorld({ cols: 8, rows: 6, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        const near = idx(8, 0, 0), far = idx(8, 7, 5);
        const farDelay = Math.hypot(7, 5) * 13 / 2;
        setCell(w, near, 1); setCell(w, far, 1);
        draw(r, w, ctx, 1000);
        eq(r.fogTransitions.get(near).duration, 550, '2× duration=550');
        close(r.fogTransitions.get(far).start, 1000 + farDelay, 1e-9, '2× 远格 delay 减半（≈55.92ms）');
        eq(r.fogTransitions.get(far).duration, 550, '2× 远格 duration=550');
        draw(r, w, ctx, 1550);
        eqColor(colorAt(r, near), OLD1, '2× 近格 1550ms 到目标');
        assert(r.fogTransitions.has(far), '2× 远格 1550 仍在途');
        draw(r, w, ctx, 1000 + farDelay + 550);
        eqColor(colorAt(r, far), OLD1, '2× 远格 1605.915ms 到目标');
        eq(r.fogTransitions.size, 0, '2× 全部完成');
    });
    await test('G3 速度 clamp/非法：0.1→0.5×（2200）、3→2×（550）、bad→1×（1100）；关开关/换图直落不因速度变慢', () => {
        const cases = [
            [0.1, 2200, '0.1→0.5×'],
            [3, 550, '3→2×'],
            ['bad', 1100, '非法→1×'],
        ];
        for (const [speed, expected, label] of cases) {
            const r = newRenderer();
            r.fogSpeed = speed;
            const w = newWorld({ cols: 4, rows: 2, cell: 40, fill: 2 });
            const ctx = makeCtx();
            draw(r, w, ctx, 0);
            setCell(w, 0, 1);
            draw(r, w, ctx, 1000);
            eq(r.fogTransitions.get(0).duration, expected, label + ' duration');
        }
        const r = newRenderer();
        r.fogSpeed = 0.5;
        const w = newWorld({ cols: 4, rows: 2, cell: 40, fill: 2 });
        const ctx = makeCtx();
        draw(r, w, ctx, 0);
        setCell(w, 0, 1);
        draw(r, w, ctx, 1000);
        assert(r.fogTransitions.size === 1, '前置 active');
        r.fogTransitionEnabled = false;
        draw(r, w, ctx, 1100);
        eq(r.fogTransitions.size, 0, '关开关立即收束（不受 0.5× 影响）');
        eqColor(colorAt(r, 0), OLD1, '关开关立即目标');
        r.fogTransitionEnabled = true;
        setCell(w, 1, 1);
        draw(r, w, ctx, 2000);
        assert(r.fogTransitions.size === 1, '换图前 active');
        w.map = {};
        draw(r, w, ctx, 2010);
        eq(r.fogTransitions.size, 0, '换图直接清 active（不受 0.5× 影响）');
        eqColor(colorAt(r, 1), OLD1, '换图直接目标');
    });
}

await runXpTests();
await runPauseSettingsTests();
await runInitialTests();
await runTransitionTests();
await runContinuityAndSwitchTests();
await runForceAndCompatTests();
await runFogSpeedTests();
await runCounterTests();
await runEdgeTests();
printSummary();
process.exit(state.fail ? 1 : 0);
