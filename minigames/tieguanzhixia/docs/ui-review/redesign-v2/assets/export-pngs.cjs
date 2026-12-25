/* 导出 V2 设计稿高清 PNG（仅设计评审用，不参与游戏构建）
   运行：PLAYWRIGHT_PATH=... node assets/export-pngs.cjs */
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const pngDir = path.join(root, 'png');
fs.mkdirSync(pngDir, { recursive: true });

const tasks = [
  { file: '00-cover.html', query: '', out: '00-cover-sheet.png', mode: 'sheet', dpr: 2 },
  { file: '01-battle-hud.html', query: '', out: '01-battle-hud.png', mode: 'frame', dpr: 3 },
  { file: '01-battle-hud.html', query: '?annot=1', out: '01-battle-hud-annotated.png', mode: 'frame', dpr: 3 },
  { file: '02-main-menu.html', query: '', out: '02-main-menu.png', mode: 'frame', dpr: 3 },
  { file: '03-hall-prepare.html', query: '', out: '03-hall.png', mode: 'frame', dpr: 3 },
  { file: '04-random-setup.html', query: '', out: '04-random-setup.png', mode: 'frame', dpr: 3 },
  { file: '05-drawers.html', query: '', out: '05-drawers.png', mode: 'frame', dpr: 3 },
  { file: '06-overlays.html', query: '', out: '06-overlays.png', mode: 'sheet', dpr: 2 },
  { file: '07-result.html', query: '?state=victory', out: '07-result-victory.png', mode: 'frame', dpr: 3 },
  { file: '07-result.html', query: '?state=defeat', out: '07-result-defeat.png', mode: 'frame', dpr: 3 },
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const t of tasks) {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: t.dpr });
      const page = await ctx.newPage();
      const url = pathToFileURL(path.join(root, 'pages', t.file)).href + t.query;
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(120);
      const target = t.mode === 'frame' ? page.locator('.stage').first() : page.locator('.sheet').first();
      await target.screenshot({ path: path.join(pngDir, t.out) });
      console.log('exported', t.out);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})();
