// 反馈层回归：pixelfx 帧选择、派生特效、公共音效表与 UI 动效样式（Node / 浏览器均可运行）。
import { PIXEL_FX_SHEETS, PIXEL_FX_KINDS, PIXEL_FX_FPS } from '../src/adapters/pixelFxCatalog.js';
import { pixelFxKey, pixelFxSheet, pixelFxFrame, pixelFxScale, pixelFxRect,
    makeBurst, stepBursts, burstLife, burstDraw, PixelFxImages } from '../src/adapters/pixelFx.js';
import { SOUND_BANK } from '../src/utils/soundBank.js';
import { normalizeSound, soundGap, canPlaySound } from '../src/utils/soundFx.js';
import { emberMotionStyles } from '../src/ui/emberMotionStyles.js';
import { emberStyles } from '../src/ui/emberStyles.js';

// Node 下额外校验静态资源确实存在；浏览器自测页跳过文件检查（不影响纯逻辑断言）。
const nodeEnv = typeof process !== 'undefined' && !!process.versions?.node;
let fs = null, pathMod = null, urlMod = null;
if (nodeEnv) {
    fs = await import('node:fs');
    pathMod = await import('node:path');
    urlMod = await import('node:url');
}
const ROOT = nodeEnv ? pathMod.join(pathMod.dirname(urlMod.fileURLToPath(import.meta.url)), '..') : '';
const fileOk = rel => !nodeEnv || (fs.existsSync(pathMod.join(ROOT, 'public', rel))
    && fs.statSync(pathMod.join(ROOT, 'public', rel)).size > 1000);

export function runFeedbackFxTests() {
    const results = [];
    const assert = (condition, message) => { if (!condition) throw new Error(message); };
    const equal = (actual, expected, message) =>
        assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}：${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
    function test(name, execute) {
        try { execute(); results.push({ name, ok: true }); }
        catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
    }

    test('pixelfx 目录：每个 sheet 有真实资源与合法帧表', () => {
        const keys = Object.keys(PIXEL_FX_SHEETS);
        assert(keys.length >= 10, '至少应有 10 个精选效果');
        equal(PIXEL_FX_FPS, 12, '采样帧率');
        for (const key of keys) {
            const sheet = PIXEL_FX_SHEETS[key];
            assert(sheet.id && sheet.path, `${key} 缺来源或路径`);
            assert(fileOk(sheet.path), `${key} 的序列帧不存在或过小：${sheet.path}`);
            assert(sheet.count > 0 && sheet.columns > 0 && sheet.frameMs > 0, `${key} 帧表非法`);
            assert(Math.ceil(sheet.count / sheet.columns) * sheet.h > 0, `${key} 网格行数为零`);
            assert(Array.isArray(sheet.pivot) && sheet.pivot.length === 2, `${key} 缺 pivot`);
            assert(sheet.durationMs >= sheet.frameMs * sheet.count - 2, `${key} 时长与帧数不符`);
        }
    });

    test('事件 kind → sheet 映射全部落在目录内', () => {
        assert(Object.keys(PIXEL_FX_KINDS).length >= 15, '映射应覆盖主要战斗事件');
        for (const [kind, key] of Object.entries(PIXEL_FX_KINDS)) {
            assert(PIXEL_FX_SHEETS[key], `${kind} 指向不存在的 ${key}`);
            equal(pixelFxKey(kind), key, `${kind} 解析`);
        }
        equal(pixelFxKey('unknown-kind'), '', '未登记 kind 返回空');
        equal(pixelFxKey(null), '', '非字符串 kind 返回空');
        assert(pixelFxSheet('hit_spark'), '直接 key 也能取 sheet');
    });

    test('帧选择按网格推进，一次性特效播完即止', () => {
        const sheet = PIXEL_FX_SHEETS.hit_spark;
        const first = pixelFxFrame(sheet, 0);
        equal(first, { index: 0, sx: 0, sy: 0, w: sheet.w, h: sheet.h }, '首帧');
        const second = pixelFxFrame(sheet, sheet.frameMs);
        equal(second.sx, sheet.w, '第二帧在下一列');
        const last = pixelFxFrame(sheet, sheet.durationMs - 1);
        assert(last && last.index === sheet.count - 1, '末帧仍可播');
        equal(pixelFxFrame(sheet, sheet.durationMs + 1000), null, '播完返回 null');
        equal(pixelFxFrame(null, 0), null, '无 sheet 返回 null');
        const looping = { ...sheet, loop: true };
        assert(pixelFxFrame(looping, sheet.durationMs * 3).index < sheet.count, '循环特效取模');
    });

    test('缩放与目标矩形受 pivot 约束且有限', () => {
        const sheet = PIXEL_FX_SHEETS.crit_hit;
        const scale = pixelFxScale(sheet, 120);
        assert(scale >= 0.35 && scale <= 2.8, '倍率在合理区间');
        assert(pixelFxScale(sheet, 99999) <= 2.8, '巨大半径不会撑满屏幕');
        const frame = pixelFxFrame(sheet, 0);
        const rect = pixelFxRect(sheet, frame, 500, 400, scale);
        assert(rect && [rect.dx, rect.dy, rect.dw, rect.dh].every(Number.isFinite), '矩形数值有限');
        equal(rect.dx, 500 - sheet.pivot[0] * scale, 'pivot 对齐 x');
        equal(rect.dy, 400 - sheet.pivot[1] * scale, 'pivot 对齐 y');
        equal(pixelFxRect(null, frame, 0, 0), null, '无 sheet 返回 null');
    });

    test('派生 burst 生命周期纯函数且有并发上限', () => {
        const b = makeBurst('death', 120, 90, { seq: 7, radius: 96 });
        equal(b.id, 'burst:7', 'id 由 seq 生成');
        equal(burstLife(b), 0, '初始生命期');
        const stepped = stepBursts([b], 300);
        equal(stepped.length, 1, '未到 ttl 仍存活');
        assert(burstLife(stepped[0]) > 0, 'age 已推进');
        equal(b.age, 0, '不改原对象');
        equal(stepBursts([b], 10000).length, 0, '超时移除');
        const many = Array.from({ length: 40 }, (_, i) => makeBurst('hit', i, i, { seq: i }));
        equal(stepBursts(many, 0, 24).length, 24, '并发上限');
        equal(stepBursts([], 16), [], '空数组');
    });

    test('burstDraw 返回帧、矩形与衰减透明度', () => {
        const b = makeBurst('death', 200, 160, { seq: 1 });
        const sheet = pixelFxSheet(pixelFxKey(b.kind));
        const visual = burstDraw(b, sheet, null);
        assert(visual && visual.frame && visual.rect, '应产出绘制参数');
        assert(visual.alpha > 0 && visual.alpha <= 1, '透明度有界');
        const aged = { ...b, age: b.ttl - 1 };
        assert(burstDraw(aged, sheet, null).alpha < 0.01, '临近结束近乎透明');
        equal(burstDraw(null, sheet, null), null, '空 burst 返回 null');
    });

    test('图片缓存懒加载且不重复创建', () => {
        let created = 0;
        const images = new PixelFxImages({
            resolveUrl: p => p,
            createImage: () => { created++; return { complete: true, naturalWidth: 100, src: '' }; },
        });
        const first = images.get('hit_spark'), second = images.get('hit_spark');
        assert(first && second === first, '同 key 复用同一图片');
        equal(created, 1, '只创建一次');
        equal(images.get('不存在的key'), null, '未登记 key 返回 null');
        images.preload(['hit', 'blast', 'death']);
        assert(created >= 3, '预热会取用多个 sheet');
        images.dispose();
        equal(images.cache.size, 0, 'dispose 清空缓存');
    });

    test('公共音效表：每个语义名有资源文件与节流间隔', () => {
        const names = Object.keys(SOUND_BANK);
        assert(names.length >= 18, '至少 18 个语义音效');
        for (const name of names) {
            const entry = SOUND_BANK[name];
            assert(entry.src && entry.gap > 0, `${name} 缺路径或间隔`);
            assert(fileOk(entry.src), `${name} 音频文件缺失或过小：${entry.src}`);
            assert(String(entry.assetId).startsWith('audio.sy.sfx.'), `${name} 来自公共美术库`);
            equal(normalizeSound(name), name, `${name} 归一化`);
            equal(soundGap(name), entry.gap, `${name} 节流间隔`);
        }
    });

    test('音效名归一化与节流判定', () => {
        equal(normalizeSound('coreHit'), 'core_hit', '旧名别名');
        equal(normalizeSound('pickup'), 'coin', '旧名别名');
        equal(normalizeSound('不存在'), '', '未知名');
        equal(normalizeSound(undefined), '', '非字符串');
        equal(canPlaySound('hit', 1000, {}), true, '首次可播');
        equal(canPlaySound('hit', 1000, { hit: 960 }), false, '间隔内被节流');
        equal(canPlaySound('hit', 1000, { hit: 900 }), true, '间隔外可播');
        equal(canPlaySound('不存在', 1000, {}), false, '未知名不可播');
    });

    test('UI 动效样式已接入组合样式，且照顾低动效偏好', () => {
        assert(emberStyles.includes('@keyframes em-tap-ripple'), '点击涟漪关键帧进入样式表');
        assert(emberStyles.includes('@keyframes em-panel-in'), '面板入场关键帧进入样式表');
        assert(emberStyles.includes('.em-screen.is-entering'), '阶段入场选择器存在');
        assert(emberMotionStyles.includes('prefers-reduced-motion'), '低动效偏好收敛');
        assert(emberMotionStyles.includes('.em-scene-speed.is-fast'), '倍速高亮脉冲');
        assert(emberMotionStyles.includes('.em-reward-float'), '收益漂浮弹跳');
    });

    return { passed: results.filter(item => item.ok).length, total: results.length, results };
}
