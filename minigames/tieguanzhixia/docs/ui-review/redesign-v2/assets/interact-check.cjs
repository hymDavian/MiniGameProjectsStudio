const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // 抽屉页签：军务 → 金库 → 指挥
  await page.goto(pathToFileURL(path.join(root, 'pages', '05-drawers.html')).href);
  await page.waitForTimeout(80);
  await page.click('[data-tab="vault"]');
  let vaultVisible = await page.locator('[data-tab-pane="vault"]').first().isVisible();
  let militaryHidden = await page.locator('[data-tab-pane="military"]').first().isHidden();
  console.log('drawer vault visible:', vaultVisible, '| military hidden:', militaryHidden);
  await page.click('[data-tab="order"]');
  let orderVisible = await page.locator('[data-tab-pane="order"]').first().isVisible();
  let vaultHidden = await page.locator('[data-tab-pane="vault"]').first().isHidden();
  console.log('drawer order visible:', orderVisible, '| vault hidden:', vaultHidden);

  // 大厅页签：选关 → 英雄
  await page.goto(pathToFileURL(path.join(root, 'pages', '03-hall-prepare.html')).href);
  await page.waitForTimeout(80);
  await page.click('[data-tab="hero"]');
  let heroVisible = await page.locator('[data-tab-pane="hero"]').first().isVisible();
  console.log('hall hero visible:', heroVisible);

  // 结算胜负切换
  await page.goto(pathToFileURL(path.join(root, 'pages', '07-result.html')).href);
  await page.waitForTimeout(80);
  await page.click('[data-state-btn="defeat"]');
  let defeatTitle = await page.locator('.result-title:visible').innerText();
  console.log('result state title:', defeatTitle);

  console.log('ERRORS:', errors.length ? errors.join('; ') : 'none');
  await browser.close();
})();
