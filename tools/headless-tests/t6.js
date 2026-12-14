module.exports = async (page, shot, wait) => {
  await page.mouse.move(400, 250);
  await page.click('.start-btn');
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 60000 });
  await page.evaluate(() => {
    game.tutorial.finish();
    const { CATALOG } = window.__dbg;
    [3, 5, 8, 13, 19].forEach((r, i) => game.__addCard(CATALOG.find((c) => c.rarity === r).id, 0));
    game.duel.queue('ranked');
  });
  await page.waitForFunction(() => game.duel.active && game.duel.topBar, null, { timeout: 120000, polling: 500 });
  const t0 = Date.now();
  let shotCut = false;
  while (Date.now() - t0 < 25 * 60 * 1000) {
    const st = await page.evaluate(() => {
      const B = game.duel;
      if (document.querySelector('.result-panel')) return 'result';
      if (!B.active) return 'ended';
      if (B.busy || !B.isMyTurn()) return 'wait';
      const me = [...B.objs.values()].filter((o) => o.unit.side === B.mySide && o.unit.alive && o.unit.frozen <= 0);
      const them = [...B.objs.values()].filter((o) => o.unit.side !== B.mySide && o.unit.alive);
      if (!me.length || !them.length) return 'wait';
      const u = me[me.length - 1].unit;
      B.perform({ actor: u.uid, kind: u.cd === 0 ? 'special' : 'attack', target: them[0].unit.uid });
      return 'acted:' + u.rarity;
    });
    if (st === 'result') break;
    if (st.startsWith('acted:1') && !shotCut) { await wait(2600); await shot('v-cutscene'); shotCut = true; }
    await wait(800);
  }
  await wait(800);
  await shot('w-result');
  await page.click('.result-panel .big-btn', { force: true });
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 120000, polling: 500 });
  await wait(800);
  await shot('x-back');
  console.log('MMR', await page.evaluate(() => JSON.parse(localStorage.getItem('superpack-save-v1')).mmr));
};
