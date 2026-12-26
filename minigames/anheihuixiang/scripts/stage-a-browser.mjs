// 从子游戏目录执行 node scripts/stage-a-browser.mjs；依赖已安装的 playwright 或 PLAYWRIGHT_PATH。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'http://127.0.0.1:5186';
const server = await createServer({
    root, logLevel: 'silent',
    server: { host: '127.0.0.1', port: 5186, strictPort: true, open: false, hmr: false, watch: null },
});
const desktop = { width: 1366, height: 768 };
const mobile = { width: 844, height: 390 };
const action = name => `[data-action="${name}"]`;

// 无头浏览器冷启动首导航可能挂起；放宽初始导航超时并允许一次重试，重试不作用于局内等待。
async function navigate(page, url) {
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
        try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }); return; }
        catch (e) { lastErr = e; if (attempt === 0) await page.waitForTimeout(1000); }
    }
    throw lastErr;
}
const cases = [
    ['sorceress', desktop], ['paladin', mobile], ['berserker', desktop], ['druid', mobile],
    ['fallback', mobile], ['touch', mobile], ['retry', desktop],
];

// 此函数在被测页面内执行；只引用真实入口创建的实例。
async function attach() {
    const g = window.__DARK_ECHO__;
    const { createProjectSelfTestContract } = await import('/src/self-test/projectSelfTestContract.js');
    const { getClass } = await import('/src/game/data/classes.js');
    const { createEquipment } = await import('/src/game/itemFactory.js');
    const { blessingSnapshot } = await import('/src/game/blessings.js');
    const w = g.world.world;
    const casts = [];
    g.app.events.on('game.skill', e => casts.push(e.id));
    const peaks = { frames: 0, monsters: 0, drops: 0, ground: 0 };
    const stop = g.app.addFrameListener(() => {
        const r = w.run;
        if (!r || !window.__DARK_ECHO_READY__) return;
        const onScreen = o => g.world.isPointOnScreen(r, o.x, o.y);
        peaks.frames++;
        peaks.monsters = Math.max(peaks.monsters, r.monsters.filter(m => !m.dead && onScreen(m)).length);
        peaks.drops = Math.max(peaks.drops, r.groundItems.filter(onScreen).length);
        peaks.ground = Math.max(peaks.ground, r.groundItems.length);
    });
    window.A = {
        ...g, w, getClass, createEquipment, blessingSnapshot, casts, peaks, stop,
        obs: createProjectSelfTestContract().observations,
        get r() { return w.run; }, get p() { return w.run.player; },
    };
    document.addEventListener('pointerup', e => {
        if (e.target.closest('[data-action="blessingConfirm"]')) A.t0 = performance.now();
    }, true);
}

// 同时核对控件矩形、中心点命中和项目已有观察项；文字可读性仍须人工判断。
function hud() {
    const observed = ['ui.mobile.bars', 'ui.mobile.potions', 'radar.ready', 'radar.painted',
        'radar.layout.ok', 'radar.boss.mode.valid', 'radar.projection.ok'];
    const info = { width: innerWidth, height: innerHeight, misses: [], observations: {} };
    for (const key of observed) info.observations[key] = A.obs[key]();
    for (const id of ['controls.lifeBar', 'controls.manaBar', 'hud.xpBar', 'controls.movePad', 'controls.aimStick',
        'controls.hpPotion', 'controls.mpPotion', 'controls.townScroll', ...[0, 1, 2, 3].map(i => `controls.skill.${i}`)]) {
        const el = document.querySelector(`[data-ui-id="${id}"]`);
        const b = el.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !b.width || !b.height ||
            b.x < -1 || b.y < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 ||
            (!id.endsWith('Bar') && !el.contains(hit))) info.misses.push([id, hit?.className]);
    }
    return info;
}

async function checkFrozen(page, label) {
    const state = () => page.evaluate(() => [A.r.clockMs, A.r.basicAttackCount, A.casts.length,
        A.p.x, A.p.y, A.w.profile.potions.hp, A.w.profile.potions.mp, A.p.mana, A.p.hp]);
    const before = await state();
    await page.keyboard.down('j');
    await page.keyboard.down('d');
    for (const key of ['1', 'z', 'x']) await page.keyboard.press(key);
    await page.evaluate(async () => {
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    });
    await page.keyboard.up('d');
    await page.keyboard.up('j');
    assert.deepEqual(await state(), before, label);
}

async function touchProbe(page, report, wait) {
    await page.evaluate(() => { A.r.monsters = []; });
    report.hud = [await page.evaluate(hud)];
    await page.setViewportSize({ width: 667, height: 375 });
    await wait(() => innerWidth === 667 && A.app.renderer.width === 667);
    report.hud.push(await page.evaluate(hud));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText('请横屏游玩', { exact: true }).waitFor();
    await page.evaluate(() => {
        A.p.hp = A.p.mana = 1;
        A.hpBefore = A.w.profile.potions.hp;
    });
    await checkFrozen(page, 'portrait');
    await page.setViewportSize(mobile);
    await wait(() => A.world.canCombatAct() && A.w.profile.potions.hp === A.hpBefore - 1);
    report.portraitResumed = true;
    await page.evaluate(() => {
        A.p.hp = A.r.stats.maxLife;
        A.p.mana = A.r.stats.maxMana;
    });
    const cdp = await page.context().newCDPSession(page);
    const center = async (selector, id) => {
        const b = await page.locator(selector).boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
    };
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const move = await center('#de-move-pad', 1);
    const x = await page.evaluate(() => A.p.x);
    await send('touchStart', move);
    await send('touchMove', { ...move, x: move.x + 45 });
    await wait(x => A.p.x > x + 1, x);
    await send('touchEnd');
    report.joystick = true;
    const aim = await center('#de-aim-zone', 2);
    aim.x += 18;
    await send('touchStart', aim);
    await wait(() => A.r.lastBasicAttack?.source === 'manual' && A.r.lastBasicAttack.dx > 0.8);
    const skill = await center('[data-mobile-skill="0"]', 3);
    await send('touchStart', aim, skill);
    await send('touchMove', aim, { ...skill, x: skill.x - 70 });
    await wait(() => A.input.getSkillAim().active && A.p.facing.x < -0.8);
    const seq = await page.evaluate(() => A.r.basicAttackCount);
    await wait(() => A.world.time >= A.p.attackCd + 100);
    assert.deepEqual(await page.evaluate(() => [A.r.basicAttackCount, A.p.facing.x < -0.8]), [seq, true]);
    await send('touchEnd');
    await wait(() => A.casts.includes('fireball'));
    await page.locator('[data-mobile-skill="1"]').tap();
    await wait(() => A.casts.includes('frost_nova'));
    report.aimDragTap = true;
    await page.evaluate(() => {
        A.p.mana = A.r.stats.maxMana / 2;
        A.p.potionCd = 0;
        A.mpBefore = A.w.profile.potions.mp;
    });
    await page.locator('#de-mobile-mp').tap();
    await wait(() => A.w.profile.potions.mp === A.mpBefore - 1);
    report.touchPotion = true;
    report.paused = [];
    for (const panel of ['inventory', 'character', 'settings']) {
        await page.locator(`[data-action="openPanel"][data-panel="${panel}"]`).first().tap();
        await wait(panel => A.w.ui.openPanel === panel && A.app.state.state === 'paused', panel);
        await page.evaluate(() => {
            A.p.hp = 1;
            A.p.potionCd = 0;
            A.p.skillCd.fireball = 0;
            A.p.attackCd = 0;
        });
        await checkFrozen(page, panel);
        report.paused.push(panel);
        await page.evaluate(() => { A.p.hp = A.r.stats.maxLife; });
        await page.keyboard.press('Escape');
        await wait(() => A.world.canCombatAct());
    }
    // 无头浏览器标签不会可靠进入后台；只模拟可见性事件和只读标记。
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        A.p.hp = 1;
        A.p.potionCd = 0;
    });
    await checkFrozen(page, 'hidden');
    await page.evaluate(() => {
        A.p.hp = A.r.stats.maxLife;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    });
    report.simulatedHidden = true;
    // 把本层守门者与尖刺板放进视野；只检测绘制事实，不用注入物替代自然生成检查。
    report.warnings = await page.evaluate(async () => {
        const { TRAP_TEMPLATES } = await import('/src/game/traps.js');
        const v = A.app.renderer.impl;
        const { boss } = A.r;
        Object.assign(boss, { x: A.p.x + 80, y: A.p.y, aggroed: true });
        const ctx = v.overlayCtx;
        const draw = ctx.fillText;
        const seen = { boss: false, circle: false, trap: false, activated: false, lowPower: v.lowPower };
        ctx.fillText = function (text, x, y, ...args) {
            if (text === boss.name && x === v.width / 2 && y >= 0 && y < v.height) seen.boss = true;
            return draw.call(this, text, x, y, ...args);
        };
        const trap = { ...TRAP_TEMPLATES.spike_trap, id: 'stage-a', x: A.p.x - 20, y: A.p.y,
            state: 'idle', alive: true, playerDamage: 8, monsterDamage: 4, hitSet: new Set() };
        A.r.traps.push(trap);
        const triggers = A.r.trapStats?.triggers || 0;
        A.world.triggerBossAbility(A.r, boss, { id: 'slam', radius: 64, telegraph: 800 });
        const start = A.world.time;
        const positions = () => JSON.stringify([v.envMotes.map(m => m.position.toArray()), v.swayNodes.map(n => n.rotation.toArray())]);
        const before = positions();
        for (let i = 0; i < 150 && A.world.time < start + 900; i++) {
            await new Promise(requestAnimationFrame);
            const entry = v.traps.get(trap.id);
            if (trap.state === 'telegraph' && entry?.group.visible && entry.disc.material.opacity > 0.2 &&
                A.world.isPointOnScreen(A.r, trap.x, trap.y)) seen.trap = true;
            if ([...v.telegraphs.values()].some(e => e.group.visible && e.mat.opacity > 0.25)
                && A.world.isPointOnScreen(A.r, A.p.x, A.p.y)) seen.circle = true;
            if (A.r.trapStats?.triggers > triggers && trap.hitSet.size) seen.activated = true;
        }
        ctx.fillText = draw;
        return { ...seen, staticEnvironment: before === positions(), motes: v.envMotes.length, sway: v.swayNodes.length };
    });
    await page.evaluate(() => { A.w.profile.townScrolls = 1; });
    await page.locator('#de-mobile-town').tap();
    await wait(() => A.w.area === 'camp' && A.w.profile.townScrolls === 0);
    report.town = true;
    assert.ok(report.hud.every(h => !h.misses.length), 'HUD clipped or covered');
    assert.ok(report.hud.every(h => Object.values(h.observations).every(v => v === 'yes')), 'preview contract');
    assert.ok(report.traps > 0, 'no natural traps');
    for (const [key, value] of Object.entries(report.warnings)) if (typeof value === 'boolean') assert.ok(value, key);
}

async function play(page, id, report) {
    const wait = (fn, arg, timeout = 6000) => page.waitForFunction(fn, arg, { timeout });
    const click = name => page.locator(action(name)).first().click();
    const ready = async area => {
        await wait(area => {
            const game = window.__DARK_ECHO__;
            const w = game?.world.world;
            if (!window.__DARK_ECHO_READY__ || w?.area !== area) return false;
            return !!game.app.renderer.frameReadyResult(area === 'camp' ? 'camp' : w.run);
        }, area, 35000);
    };
    const boot = async () => {
        await wait(() => window.__DARK_ECHO_READY__ && !!window.__DARK_ECHO__, null, 35000);
        await page.evaluate(attach);
    };
    if (id === 'retry') {
        await page.route('**/src/config/game.json*', route => route.fulfill({ status: 503, body: 'stage-a' }), { times: 1 });
        await navigate(page, origin);
        await page.locator('#de-loading-details').waitFor();
        assert.ok(await page.evaluate(() => !window.__DARK_ECHO__ && window.__DE_LOADING__.snapshot().failed));
        await page.locator('[data-ui-id="startup.retry"]').click();
        await boot();
        report.retried = true;
        return;
    }
    await navigate(page, origin);
    await boot();
    report.renderer = await page.evaluate(() => A.app.renderer.frameReadyResult(null).renderer);
    assert.equal(report.renderer, id === 'fallback' ? 'canvas2d' : 'webgl');
    await page.locator(`${action('selectSlot')}[data-slot="0"]`).click();
    if (id === 'fallback') {
        await page.locator(`${action('start')}[data-class="sorceress"]`).click();
    } else {
        // 职业卡默认直达祝福；任务书要求先过营地，用保留的非直达建档事件。
        await page.evaluate(classId => {
            A.t0 = performance.now();
            A.app.events.emit('game:start', { classId, slot: A.ui.local.selectedSlot });
        }, id === 'touch' ? 'sorceress' : id);
        await ready('camp');
        report.campMs = await page.evaluate(() => Math.round(performance.now() - A.t0));
        await page.evaluate(() => {
            if (A.world.tutorial.active) A.world.tutorial.skip();
            const p = A.w.profile;
            p.level = 10;
            for (const s of A.getClass(p.classId).skills) p.skills[s.id] = 2;
            p.skillPoints = 2;
            A.world.openCampPanel('expedition');
        });
        await click('enterDungeon');
    }
    const cards = page.locator(action('blessingSelect'));
    await cards.first().waitFor();
    assert.equal(await cards.count(), 3);
    await cards.first().click();
    await click('blessingConfirm');
    await ready('dungeon');
    Object.assign(report, await page.evaluate(() => ({
        floorMs: Math.round(performance.now() - A.t0), depth: A.r.depth,
        blessings: A.blessingSnapshot(A.r.blessings).count, seed: A.r.seed,
        lowPower: A.world.lowPower, traps: A.r.traps.length,
    })));
    assert.equal(report.depth, 1);
    assert.ok(report.blessings >= 1);
    if (id === 'fallback') {
        report.colors = await page.evaluate(() => {
            const { canvas, ctx } = A.app.renderer.fallback;
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            return new Set(new Uint32Array(pixels.buffer)).size;
        });
        assert.ok(report.colors > 100);
        return;
    }
    const skills = await page.evaluate(() => {
        if (A.world.tutorial.active) A.world.tutorial.skip();
        return A.getClass(A.w.profile.classId).skills.map(s => s.id);
    });
    await wait(() => A.world.canCombatAct() && A.r.clockMs > 0);
    if (id === 'touch') return touchProbe(page, report, wait);
    const x = await page.evaluate(() => A.p.x);
    await page.keyboard.down('d');
    await wait(x => A.p.x > x + 1, x);
    await page.keyboard.up('d');
    if (id === 'sorceress') {
        for (const [key, axis, sign] of [['a', 'x', -1], ['s', 'y', 1], ['w', 'y', -1],
            ['ArrowDown', 'y', 1], ['ArrowUp', 'y', -1], ['ArrowRight', 'x', 1], ['ArrowLeft', 'x', -1]]) {
            const prev = await page.evaluate(axis => A.p[axis], axis);
            await page.keyboard.down(key);
            await wait(([prev, axis, sign]) => (A.p[axis] - prev) * sign > 1, [prev, axis, sign]);
            await page.keyboard.up(key);
        }
    }
    assert.deepEqual(await page.evaluate(() => A.casts), []);
    await page.keyboard.down('j');
    await wait(() => A.r.lastBasicAttack?.source === 'manual');
    await page.keyboard.up('j');
    report.moveAttack = true;
    await page.evaluate(() => A.world.debugGmArena(3, 10000));
    for (let i = 0; i < 4; i++) {
        await page.evaluate(() => { A.p.mana = A.r.stats.maxMana; });
        await page.keyboard.press(String(i + 1));
        await wait(skill => A.casts.includes(skill), skills[i]);
    }
    report.skills = await page.evaluate(() => A.casts);
    assert.deepEqual(report.skills, skills);
    await page.evaluate(() => {
        // 冲锋或闪现后回到出生空地，移开会优先占用 F 的火盆等任务物件。
        A.r.monsters = [];
        A.p.x = A.r.map.start.x;
        A.p.y = A.r.map.start.y;
    });
    for (const [kind, key] of [['hp', 'z'], ['mp', 'x']]) {
        const before = await page.evaluate(kind => {
            A.p.potionCd = 0;
            A.p[kind === 'hp' ? 'hp' : 'mana'] = A.r.stats[kind === 'hp' ? 'maxLife' : 'maxMana'] * 0.6;
            return A.w.profile.potions[kind];
        }, kind);
        await page.keyboard.press(key);
        await wait(([kind, before]) => A.w.profile.potions[kind] === before - 1
            && A.p[kind === 'hp' ? 'hp' : 'mana'] > A.r.stats[kind === 'hp' ? 'maxLife' : 'maxMana'] * 0.7, [kind, before]);
    }
    report.potions = true;
    const itemId = await page.evaluate(() => {
        A.nearby = A.r.interactables;
        A.r.interactables = [];
        const item = A.createEquipment(A.r.rng, 4, 'magic', 'armor0');
        const ground = A.world.dropGroundItem(A.r, item, A.p.x, A.p.y);
        Object.assign(ground, { x: A.p.x + 8, y: A.p.y });
        return item.id;
    });
    await wait(() => A.peaks.drops > 0 && A.world.interactCandidates()[0]?.type === 'ground');
    report.prompt = await page.evaluate(() => A.w.view.canPickup);
    await page.keyboard.press('f');
    await wait(id => A.w.profile.inventory.some(it => it.id === id), itemId);
    await page.evaluate(() => { A.r.interactables = A.nearby; });
    await page.keyboard.press('i');
    await page.locator(`${action('selectItem')}[data-item-id="${itemId}"]`).click();
    report.compare = await page.locator('.de-compare').first().innerText();
    await click('equip');
    await wait(id => A.w.profile.equipment.armor?.id === id, itemId);
    report.equip = true;
    await page.keyboard.press('Escape');
    await wait(() => A.world.canCombatAct());
    report.peaks = await page.evaluate(() => {
        A.stop();
        return A.peaks;
    });
    // 经实际减伤、格挡和职业濒死判定；灰血等待真实倒计时。
    await wait(() => {
        if (!A.p.dead && !A.p.deathSave.active && A.p.invuln <= 0)
            A.world.damagePlayer(A.r, 100000, 'physical', '阶段 A 测试伤害');
        return A.p.dead && A.w.screen === 'dead' && A.w.ui.death?.blessings.count >= 1;
    }, null, 25000);
    report.deathSnapshot = await page.evaluate(() => {
        const d = A.w.ui.death || {};
        return { durationSec: d.durationSec, cause: d.cause, drops: d.drops, loadout: d.loadout, source: d.source };
    });
    assert.equal(typeof report.deathSnapshot.durationSec, 'number');
    assert.ok(report.deathSnapshot.durationSec >= 0);
    assert.ok(report.deathSnapshot.cause && report.deathSnapshot.cause.source);
    assert.ok(Array.isArray(report.deathSnapshot.drops));
    assert.ok(Array.isArray(report.deathSnapshot.loadout) && report.deathSnapshot.loadout.length >= 1);
    await checkFrozen(page, 'death');
    await click('revive');
    await ready('camp');
    report.deathCamp = true;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await boot();
    await page.locator(`${action('continueSlot')}[data-slot="0"]`).click();
    await ready('camp');
    assert.deepEqual(await page.evaluate(() => [
        A.world.activeSlot, A.w.profile.classId, A.w.profile.equipment.armor?.id, A.w.profile.deaths,
    ]), [0, id, itemId, 1]);
    report.resumed = true;
}

let browser;
try {
    const requested = process.argv.slice(2);
    for (const id of requested) assert.ok(cases.some(([key]) => id === key), `未知用例：${id}`);
    await server.listen();
    browser = await chromium.launch({
        channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true,
        args: ['--disable-background-networking', '--enable-unsafe-swiftshader', '--mute-audio', '--no-proxy-server'],
    });
    console.log('Browser', browser.version());
    // 冷启动预热：先开空白页，避免首个用例的真实导航撞上浏览器初始化抖动。
    const warm = await browser.newContext();
    const warmPage = await warm.newPage();
    await warmPage.goto('about:blank');
    await warm.close();
    for (const [id, viewport] of cases) {
        if (requested.length && !requested.includes(id)) continue;
        const context = await browser.newContext({
            viewport, hasTouch: viewport === mobile, isMobile: viewport === mobile, serviceWorkers: 'block',
        });
        await context.route('**/*', route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort('blockedbyclient'));
        await context.addInitScript(fallback => {
            window.__PM_SELF_TEST_ENABLED__ = true;
            if (fallback) {
                const get = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function (type, ...args) {
                    return /webgl/i.test(type) ? null : get.call(this, type, ...args);
                };
            }
        }, id === 'fallback');
        const page = await context.newPage();
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on('pageerror', e => { if (errors.length < 3) errors.push(e.message); });
        page.on('console', msg => {
            if (msg.type() === 'error' && /异常|ReferenceError|TypeError/.test(msg.text()) && errors.length < 3)
                errors.push(msg.text().split('\n')[0]);
        });
        const report = { id, viewport, errors };
        try {
            await play(page, id, report);
            assert.deepEqual(errors, []);
            assert.notEqual(report.prompt, false);
        } catch (error) {
            process.exitCode = 1;
            console.error(error);
            report.failure = await page.evaluate(() => ({
                text: document.body.innerText.slice(-220), state: window.A?.app.state.state,
                panel: window.A?.w.ui.openPanel, casts: window.A?.casts, ready: window.__DARK_ECHO_READY__,
            })).catch(() => 'page unavailable');
        } finally {
            console.log(JSON.stringify(report));
            await context.close();
        }
    }
} finally {
    await browser?.close();
    await server.close();
}
