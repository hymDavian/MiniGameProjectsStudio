/**
 * 844×390 横屏窄屏 UI 截屏（Playwright + 本地 Vite）。
 * 用法（在子游戏目录）：
 *   npm install playwright@1.49.1   # 若未安装；pnpm 失败时可另建临时目录安装
 *   npx playwright install chromium
 *   node scripts/capture-narrow-ui.mjs
 * 未装进子游戏 node_modules 时：设置 PLAYWRIGHT_PATH 为 playwright 包目录（含 package.json 的那一层）。
 * 输出：docs/ui-review/narrow-844x390/*.png + index.md
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { buildIndexMarkdown } from './capture-narrow-ui-index.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'docs/ui-review/narrow-844x390');
const VIEWPORT = { width: 844, height: 390 };
const ORIGIN = 'http://127.0.0.1:5193';
const PORT = 5193;

mkdirSync(OUT, { recursive: true });

const index = [];

async function waitReady(page) {
    await page.waitForSelector('#drill-menu', { timeout: 90000 });
    await page.waitForSelector('#campaign-open', { timeout: 30000 });
}

async function dismissGuide(page) {
    const skip = page.locator('#campaign-coach-skip');
    if (await skip.isVisible().catch(() => false)) await skip.click({ timeout: 2000 }).catch(() => {});
}

async function shot(page, id, title) {
    await page.waitForTimeout(350);
    const file = `${id}.png`;
    await page.screenshot({ path: join(OUT, file), type: 'png' });
    index.push({ id, file, title });
    console.log('  📷', file, '—', title);
}

async function clickIf(page, selector) {
    const el = page.locator(selector).first();
    if (await el.isVisible().catch(() => false)) await el.click({ timeout: 5000 });
}

async function openHallTab(page, tab) {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('pm:self', { detail: { noop: 1 } }))).catch(() => {});
    await clickIf(page, '#campaign-open');
    await page.waitForSelector('#campaign-hall:not([hidden])', { timeout: 15000 });
    await page.click(`[data-hall-tab="${tab}"]`);
    await page.waitForSelector(`[data-hall-page="${tab}"].is-open`, { timeout: 8000 });
}

async function closeHall(page) {
    await clickIf(page, '#campaign-hall-close');
    await page.waitForSelector('#campaign-hall[hidden]', { timeout: 8000 }).catch(() => {});
}

async function openMeta(page, tab) {
    await page.click('#meta-open', { timeout: 10000 });
    await page.waitForSelector('#meta-hall:not([hidden])', { timeout: 10000 });
    if (tab) await page.click(`[data-meta-tab="${tab}"]`);
}

async function closeMeta(page) {
    await clickIf(page, '#meta-hall-close');
}

async function startFixture(page) {
    await clickIf(page, '#test-fixture-open');
    await page.waitForSelector('#map-loading', { state: 'hidden', timeout: 15000 }).catch(() => {});
    await page.waitForSelector('#campaign-hud:not([hidden])', { timeout: 30000 });
    await dismissGuide(page);
    await page.evaluate(() => document.documentElement.classList.add('ic-campaign-mode'));
    await page.waitForTimeout(400);
}

async function openDrawerHub(page, dockTab, target) {
    await page.click(`[data-hud-tab="${dockTab}"]`);
    await page.waitForSelector('#campaign-drawer:not([hidden])', { timeout: 8000 });
    const hubPage = page.locator(`[data-hud-page="${dockTab}"]`);
    if (target.startsWith('card:')) {
        await hubPage.locator(`[data-hub-card="${target.slice(5)}"]`).click({ timeout: 8000 });
    } else {
        await page.click(`[data-hud-more="${target}"]`, { timeout: 8000 });
    }
    await page.waitForTimeout(300);
}

async function closeDrawer(page) {
    await clickIf(page, '[data-hud-close]');
    await page.waitForSelector('#campaign-drawer[hidden]', { timeout: 5000 }).catch(() => {});
}

async function captureApi(page) {
    return page.waitForFunction(() => window.__IC_UI_CAPTURE__, { timeout: 30000 });
}

async function openPointMenu(page) {
    await captureApi(page);
    await page.evaluate(() => {
        window.__IC_UI_CAPTURE__.mutate(world => {
            const hero = world.hero;
            const kinds = ['lumberCamp', 'mine', 'pass'];
            let pick = null;
            for (const kind of kinds) {
                pick = (world.structures || []).find(item => item.alive && item.kind === kind);
                if (pick) break;
            }
            if (pick) {
                pick.team = 'player';
                pick.capture = 1;
                if (hero) {
                    hero.x = pick.x + 12;
                    hero.y = pick.y;
                }
            }
        });
    });
    await page.waitForTimeout(900);
    await page.waitForFunction(() => {
        const hint = document.getElementById('interact-hint');
        return hint && hint.textContent && !/无物|附近无/.test(hint.textContent);
    }, { timeout: 15000 });
    await page.click('#drill-interact', { timeout: 8000 });
    await page.waitForSelector('#cc-point-menu:not([hidden])', { timeout: 12000 });
}

async function openTargetCard(page, kind = 'outpost', team = 'enemy') {
    await captureApi(page);
    await page.evaluate(({ kind, team }) => {
        const world = window.__IC_UI_CAPTURE__.getWorld();
        const target = (world.structures || []).find(
            item => item.alive && item.kind === kind && item.team === team,
        );
        if (target) window.__IC_UI_CAPTURE__.emit('target:inspect', { x: target.x, y: target.y });
    }, { kind, team });
    await page.waitForSelector('#campaign-target-card:not([hidden])', { timeout: 12000 });
}

async function campaignSurrender(page) {
    await openDrawerHub(page, 'military', 'card:army');
    await page.click('#campaign-surrender', { timeout: 8000 });
    await page.waitForSelector('#campaign-result:not([hidden])', { timeout: 30000 });
}

async function waitCampaignVictory(page) {
    await captureApi(page);
    await page.evaluate(() => {
        window.__IC_UI_CAPTURE__.mutate(world => {
            const nest = (world.structures || []).find(
                item => item.alive && item.kind === 'nest' && item.team === 'enemy',
            );
            if (nest) {
                nest.hp = 0;
                nest.alive = false;
            }
        });
    });
    await page.waitForSelector('#campaign-result:not([hidden])', { timeout: 45000 });
}

async function forceRandomVictory(page) {
    await captureApi(page);
    await page.evaluate(() => {
        window.__IC_UI_CAPTURE__.mutate(world => {
            (world.structures || []).forEach(item => {
                if (item.team === 'enemy' && item.alive) {
                    item.hp = 0;
                    item.alive = false;
                }
            });
        });
    });
    await page.waitForSelector('#random-result:not([hidden])', { timeout: 45000 });
}

const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: PORT, strictPort: true, open: false, hmr: false, watch: null },
});
await server.listen();

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    locale: 'zh-CN',
});
const page = await context.newPage();

try {
    await page.goto(ORIGIN + '/index.html', { waitUntil: 'networkidle', timeout: 120000 });
    await waitReady(page);

    await shot(page, '01-main-menu', '主菜单（阵营条 + 模式入口）');

    try {
        await openMeta(page, 'codex');
        await shot(page, '02-meta-codex', '图鉴分页（五族收集）');
        await closeMeta(page);
    } catch (error) {
        console.warn('  ⚠ 图鉴页截屏跳过 —', (error && error.message) || error);
        await closeMeta(page).catch(() => {});
    }

    await openHallTab(page, 'levels');
    await shot(page, '04-hall-levels', '战役大厅 · 选关');
    for (const tab of ['hero', 'relic', 'talent', 'growth', 'archive', 'shop', 'system']) {
        await page.click(`[data-hall-tab="${tab}"]`);
        await page.waitForSelector(`[data-hall-page="${tab}"].is-open`, { timeout: 8000 });
        await shot(page, `05-hall-${tab}`, `战役大厅 · ${tab}`);
    }
    await closeHall(page);

    await clickIf(page, '#random-open');
    await page.waitForSelector('#random-hall:not([hidden])', { timeout: 10000 });
    await shot(page, '06-random-hall', '随机对战大厅（选项 Chips）');
    await clickIf(page, '#random-begin');
    await page.waitForSelector('#campaign-hud:not([hidden])', { timeout: 120000 });
    await shot(page, '06b-random-battle-hud', '随机对战 · 战斗中 HUD（默认）');
    await clickIf(page, '#random-return');
    await page.waitForSelector('#drill-menu', { timeout: 30000 }).catch(() => {});
    await clickIf(page, '#random-hall-close');

    await clickIf(page, '#drill-start');
    await page.waitForSelector('#map-loading', { state: 'hidden', timeout: 60000 }).catch(() => {});
    await page.waitForSelector('#drill-game:not([hidden])', { timeout: 15000 });
    await shot(page, '07-drill-battle', '练习场 · 战斗 HUD');
    await clickIf(page, '#drill-pause');
    await page.waitForSelector('#drill-pause-menu:not([hidden])', { timeout: 5000 });
    await shot(page, '08-drill-pause', '练习场 · 暂停与设置');
    await clickIf(page, '#drill-return');
    await page.waitForSelector('#drill-menu:not([hidden])', { timeout: 15000 });

    await startFixture(page);
    await shot(page, '09-battle-hud-default', '功能验证关 · 默认战斗 HUD');

    await page.click('[data-hud-tab="order"]');
    await page.waitForSelector('#campaign-drawer:not([hidden])');
    await shot(page, '10-drawer-order', '抽屉 · 指挥');
    await closeDrawer(page);

    await openDrawerHub(page, 'military', 'card:army');
    await shot(page, '11-drawer-army', '军务 · 部队（招兵/配比）');
    try {
        await page.click('#campaign-mix-shield-3', { timeout: 4000 });
        await page.waitForTimeout(250);
        await shot(page, '11b-mix-panel', '部队 · 兵种配比弹层');
    } catch (_) { /* 夹具页无 mix 控件时跳过 */ }
    await closeDrawer(page);

    await openDrawerHub(page, 'military', 'card:dev');
    await shot(page, '12-drawer-dev', '军务 · 发展（科技/纲领）');
    await closeDrawer(page);

    await openDrawerHub(page, 'military', 'card:posts');
    await shot(page, '13-drawer-posts', '军务 · 分点');
    await closeDrawer(page);

    await openDrawerHub(page, 'military', 'card:facilities');
    await shot(page, '14-drawer-facilities-hub', '军务 · 设施入口');
    await closeDrawer(page);

    await openDrawerHub(page, 'military', 'hero');
    await shot(page, '15-drawer-hero', '军务 · 英雄/队伍');
    await closeDrawer(page);

    await openDrawerHub(page, 'intel', 'work');
    await shot(page, '16-drawer-work', '情报 · 采运');
    await closeDrawer(page);

    await openDrawerHub(page, 'intel', 'field');
    await shot(page, '17-drawer-field', '情报 · 战况');
    await closeDrawer(page);

    try {
        await openDrawerHub(page, 'intel', 'card:ledger');
        await shot(page, '18-drawer-ledger', '情报 · 台账');
        await closeDrawer(page);
    } catch (error) {
        console.warn('  ⚠ 台账抽屉跳过 —', (error && error.message) || error);
        await closeDrawer(page).catch(() => {});
    }

    await clickIf(page, '#campaign-more');
    await page.waitForTimeout(300);
    await shot(page, '19-supply-rail', '右上角补给轨（计策/补给站）');
    await clickIf(page, '[data-hud-more="stratagem"]');
    await shot(page, '20-stratagem', '计策栏');
    await clickIf(page, '[data-hud-more="market"]');
    await shot(page, '21-supply-market', '补给站 / 商店');
    await clickIf(page, '#campaign-more');
    await closeDrawer(page);

    for (const task of [
        async () => {
            await page.click('#campaign-vault', { timeout: 8000 });
            await page.waitForSelector('#campaign-vault-pop:not([hidden])', { timeout: 5000 });
            await shot(page, '22-vault-gold', '金库与储备 · 同屏');
            await shot(page, '23-vault-reserve', '金库与储备 · 城主储备列');
            await clickIf(page, '#campaign-vault-close');
        },
        async () => {
            await openDrawerHub(page, 'military', 'card:dev');
            await page.click('[data-chip="tech"]');
            await page.waitForTimeout(400);
            await shot(page, '24-tech-tree', '发展 · 科技树');
            await closeDrawer(page);
        },
        async () => {
            await clickIf(page, '#cc-treasure-toggle');
            await page.waitForTimeout(300);
            await shot(page, '25-treasure-drawer', '本局宝物抽屉');
        },
        // 战役/随机 playing|paused 时 CampaignUi.render 会强制关掉大厅（inBattle 不可叠层），故不截 26。
    ]) {
        try { await task(); } catch (error) {
            console.warn('  ⚠ 步骤跳过 —', (error && error.message) || error);
            await closeDrawer(page).catch(() => {});
            await closeHall(page).catch(() => {});
        }
    }

    for (const task of [
        async () => {
            await openPointMenu(page);
            await shot(page, '27-point-menu', '分点底部工事条（己方矿点）');
            await clickIf(page, '#cc-point-close');
        },
        async () => {
            await openTargetCard(page, 'outpost', 'enemy');
            await shot(page, '28-target-card', '目标信息卡（敌军前哨）');
            await clickIf(page, '#cc-target-close');
        },
        async () => {
            await closeDrawer(page).catch(() => {});
            await campaignSurrender(page);
            await shot(page, '29-campaign-result-defeat', '战役结算 · 失败（撤军）');
        },
        async () => {
            await clickIf(page, '#campaign-result-retry');
            await page.waitForSelector('#campaign-hud:not([hidden])', { timeout: 30000 });
            await page.waitForSelector('#campaign-result[hidden]', { timeout: 15000 }).catch(() => {});
            await dismissGuide(page);
            await waitCampaignVictory(page);
            await shot(page, '30-campaign-result-victory', '战役结算 · 胜利（摧毁主寨）');
            await clickIf(page, '#campaign-result-hall');
            await page.waitForSelector('#campaign-hall:not([hidden])', { timeout: 15000 }).catch(() => {});
            await closeHall(page);
        },
        async () => {
            await clickIf(page, '#random-open');
            await page.waitForSelector('#random-hall:not([hidden])', { timeout: 10000 });
            await clickIf(page, '#random-begin');
            await page.waitForSelector('#campaign-hud:not([hidden])', { timeout: 120000 });
            await dismissGuide(page);
            await forceRandomVictory(page);
            await shot(page, '31-random-result', '随机对战结算 · 胜利');
        },
    ]) {
        try { await task(); } catch (error) {
            console.warn('  ⚠ 专项截屏跳过 —', (error && error.message) || error);
            await closeDrawer(page).catch(() => {});
            await clickIf(page, '#cc-point-close');
            await clickIf(page, '#cc-target-close');
            await clickIf(page, '#campaign-result-hall');
            await closeHall(page).catch(() => {});
        }
    }

} finally {
    if (index.length) {
        const md = buildIndexMarkdown(index, new Date().toISOString());
        writeFileSync(join(OUT, 'index.md'), md, 'utf8');
        console.log('\n已写入', OUT, '共', index.length, '张');
    }
    await browser.close();
    await server.close();
}