/* V2 设计稿自检：打开各页面，收集报错，截取舞台预览。仅设计评审用，不参与游戏构建。 */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'verify');
require('fs').mkdirSync(outDir, { recursive: true });

const pages = [
  ['00-cover.html', 'cover'],
  ['01-battle-hud.html', 'hud'],
  ['02-main-menu.html', 'menu'],
  ['03-hall-prepare.html', 'hall'],
  ['04-random-setup.html', 'random'],
  ['05-drawers.html', 'drawers'],
  ['06-overlays.html', 'overlays', 'sheet'],
  ['07-result.html', 'result'],
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  for (const [file, tag, mode] of pages) {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
    page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
    const url = pathToFileURL(path.join(root, 'pages', file)).href;
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(120);
    const hasStage = await page.locator('.stage').count() > 0;
    const target = mode === 'sheet' ? page.locator('.sheet').first() : (hasStage ? page.locator('.stage').first() : page.locator('.sheet').first());
    await target.screenshot({ path: path.join(outDir, tag + '.png') });
    // 检查舞台内横向溢出
    const overflow = await page.evaluate(() => {
      const st = document.querySelector('.stage');
      if (!st) return null;
      return { sw: st.scrollWidth, cw: st.clientWidth };
    });
    console.log(tag, JSON.stringify(overflow));
    await ctx.close();
  }
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
