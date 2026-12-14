module.exports = async (page, shot, wait) => {
  const phase = (p, t = 120000) => page.waitForFunction((p) => game.packs.phase === p, p, { timeout: t, polling: 200 });
  await page.mouse.move(480, 300);
  await page.click('.start-btn');
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 60000 });
  await page.evaluate(() => {
    game.tutorial.finish();
    const { CATALOG } = window.__dbg;
    const orig = game.packs.roll;
    game.packs.roll = function (pack) {
      orig.call(this, pack);
      const pickR = (r) => CATALOG.find((c) => c.rarity === r);
      this.results = [
        { card: pickR(0), variant: 0, isNew: true, level: 0, score: 0 },
        { card: pickR(9), variant: 0, isNew: true, level: 3, score: 9 },
        { card: pickR(14), variant: 1, isNew: true, level: 4, score: 15.5 },
        { card: pickR(21), variant: 4, isNew: true, level: 5, score: 27 },
      ];
    };
    game.packs.drop({ id: 'cosmico', name: 'Pacote Cósmico', price: 6000, cards: 4, k: 0.29, minLast: 9, variantBoost: 3.2, colors: ['#00e5ff', '#7a1fff'], desc: '' });
  });
  await phase('onDesk');
  await page.evaluate(() => game.packs.pickUp());
  await phase('tear');
  await page.evaluate(() => game.packs.setTear(1.0));
  await phase('reveal');
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => game.packs.advance());
    if (k >= 2) { await wait(k === 3 ? 4500 : 3000); await shot('u-pre' + k); }
    await page.waitForFunction(() => !game.packs.busy, null, { timeout: 120000, polling: 200 });
    await wait(200);
    await shot('u-reveal' + k);
    await page.evaluate(() => game.packs.advance());
    await page.waitForFunction(() => !game.packs.busy || game.packs.phase === 'summary', null, { timeout: 60000, polling: 200 });
  }
};
