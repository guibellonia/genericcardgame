module.exports = async (page, shot, wait) => {
  const phase = (p, t = 90000) => page.waitForFunction((p) => game.packs.phase === p, p, { timeout: t, polling: 200 });
  await page.mouse.move(480, 300);
  await page.click('.start-btn');
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 60000 });
  await page.evaluate(() => { game.tutorial.finish(); game.packs.drop(game.packs.constructor && (window.PACKS_ || null) || { id:'heroi', name:'Pacote Herói', price:380, cards:6, k:0.47, minLast:3, variantBoost:1.5, colors:['#3d8bff','#9a5cff'], desc:'' }); });
  await wait(2200);
  await shot('e-portal');
  await phase('onDesk');
  await shot('f-landed');
  await page.evaluate(() => game.packs.pickUp());
  await phase('tear');
  await wait(500);
  await shot('g-held');
  await page.evaluate(() => game.packs.setTear(0.45));
  await wait(400);
  await shot('h-tearing');
  await page.evaluate(() => game.packs.setTear(1.0));
  await phase('reveal');
  await wait(400);
  await shot('i-stack');
  const n = await page.evaluate(() => game.packs.cards.length);
  for (let k = 0; k < n; k++) {
    await page.evaluate(() => game.packs.advance());
    await page.waitForFunction(() => !game.packs.busy, null, { timeout: 60000, polling: 200 });
    await wait(300);
    await shot('j-reveal' + k);
    await page.evaluate(() => game.packs.advance());
    await page.waitForFunction(() => !game.packs.busy || game.packs.phase === 'summary', null, { timeout: 60000, polling: 200 });
  }
  await phase('summary');
  await wait(2500);
  await shot('k-summary');
  await page.click('.summary-panel .big-btn', { force: true });
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 60000 });
  await wait(500);
  await shot('l-after');
};
