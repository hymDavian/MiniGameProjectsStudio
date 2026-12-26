/* 导出设计稿高清 PNG（仅用于设计评审，不参与游戏构建）
   运行：PLAYWRIGHT_PATH=... node assets/export-pngs.cjs */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const pngDir = path.join(root, 'png');

const tasks = [
  { file: '01-battle-hud.html', query: '', out: '01-battle-hud.png', mode: 'frame', dpr: 3 },
  { file: '01-battle-hud.html', query: '?annot=1', out: '01-battle-hud-annotated.png', mode: 'frame', dpr: 3 },
  { file: '02-castellan-command.html', query: '', out: '02-castellan-command.png', mode: 'frame', dpr: 3 },
  { file: '03-city-affairs.html', query: '', out: '03-city-affairs.png', mode: 'frame', dpr: 3 },
  { file: '04-victory-ceremony.html', query: '?state=victory', out: '04-victory.png', mode: 'frame', dpr: 3 },
  { file: '04-victory-ceremony.html', query: '?state=defeat', out: '04-defeat.png', mode: 'frame', dpr: 3 },
  { file: '05-design-system.html', query: '', out: '05-design-system-sheet.png', mode: 'sheet', dpr: 2 },
  { file: '06-motion-storyboard.html', query: '', out: '06-motion-storyboard-sheet.png', mode: 'sheet', dpr: 2 },
  { file: '07-interaction-spec.html', query: '', out: '07-interaction-spec-sheet.png', mode: 'sheet', dpr: 2 },
  { file: '08-main-menu.html', query: '', out: '08-main-menu.png', mode: 'frame', dpr: 3 },
  { file: '08-main-menu.html', query: '?annot=1', out: '08-main-menu-annotated.png', mode: 'frame', dpr: 3 },
  { file: '09-hall-and-setup.html', query: '?state=hall', out: '09-hall-levels.png', mode: 'frame', dpr: 3 },
  { file: '09-hall-and-setup.html', query: '?state=hero', out: '09-hall-hero.png', mode: 'frame', dpr: 3 },
  { file: '09-hall-and-setup.html', query: '?state=random', out: '09-random-setup.png', mode: 'frame', dpr: 3 },
  { file: '10-function-drawers.html', query: '?state=supply', out: '10-supply-stratagem.png', mode: 'frame', dpr: 3 },
  { file: '10-function-drawers.html', query: '?state=vault', out: '10-vault.png', mode: 'frame', dpr: 3 },
  { file: '10-function-drawers.html', query: '?state=tech', out: '10-tech.png', mode: 'frame', dpr: 3 },
  { file: '10-function-drawers.html', query: '?state=system', out: '10-system.png', mode: 'frame', dpr: 3 },
  { file: '11-clean-layout-rules.html', query: '', out: '11-clean-rules-sheet.png', mode: 'sheet', dpr: 2 },
  { file: '00-cover.html', query: '', out: '00-cover-sheet.png', mode: 'sheet', dpr: 2 },
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const t of tasks) {
      const ctx = await browser.newContext({
        viewport: { width: 1420, height: 960 },
        deviceScaleFactor: t.dpr,
      });
      const page = await ctx.newPage();
      const url = pathToFileURL(path.join(root, t.file)).href + t.query;
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(120);
      const target = t.mode === 'frame' ? page.locator('.game-frame:visible').first() : page.locator('.sheet');
      await target.screenshot({ path: path.join(pngDir, t.out) });
      console.log('exported', t.out);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})();
