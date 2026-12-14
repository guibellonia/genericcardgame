// harness: node run.cjs <outdir> <script.js>  — script é executado com (page, shot, wait)
const { chromium } = require('playwright');
(async () => {
  const [dir, scriptPath] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const vw = Number(process.env.VW || 960), vh = Number(process.env.VH || 560);
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('8787')) errs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('superpack-save-v1') || 'null');
    if (!s) localStorage.setItem('superpack-save-v1', JSON.stringify({ settings: { quality: 'low', volume: 0, music: 0, muted: true } }));
  });
  await page.goto('http://localhost:4173/', { waitUntil: 'load' });
  await page.waitForSelector('.start-btn:not(.hidden)', { timeout: 120000 });
  await page.evaluate(() => window.gsap.ticker.lagSmoothing(0));
  const shot = (n) => page.screenshot({ path: `${dir}/${n}.png` });
  const wait = (ms) => page.waitForTimeout(ms);
  const fn = require(require('path').resolve(scriptPath)); process.argv[2] = dir;
  try { await fn(page, shot, wait); } catch (e) { errs.push('SCRIPT: ' + e.message); }
  console.log(errs.join('\n') || 'NO ERRORS');
  await browser.close();
})();
