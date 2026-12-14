module.exports = async (page, shot, wait) => {
  await page.mouse.move(480, 300);
  await page.click('.start-btn');
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 60000 });
  // dá cartas de várias raridades
  await page.evaluate(() => {
    game.tutorial.finish();
    const { CATALOG } = window.__dbg;
    const st = JSON.parse(localStorage.getItem('superpack-save-v1'));
    [0,1,2,3,5,8,10,13,16,18,21,23,2,4,6,7,9,11].forEach((r, i) => {
      const c = CATALOG.filter((x) => x.rarity === r)[i % 3];
      game.__add = game.__add || [];
      game.__add.push([c.id, i % 5]);
    });
  });
  await page.evaluate(async () => {
    const st = await import('/src/core/state.js').catch(() => null);
  });
  // usa a API do álbum via estado global do jogo
  await page.evaluate(() => {
    const s = window.__state;
  });
  await page.evaluate(() => game.__add.forEach(([id, v]) => game.__addCard(id, v)));
  await page.evaluate(() => game.album.open());
  await wait(2500);
  await shot('m-album');
  await page.click('.album-card:not(.empty)', { force: true });
  await wait(1500);
  await shot('n-detail');
  await page.click('.album-detail .big-btn.sm', { force: true });
  await page.waitForFunction(() => game.mode === 'idle', null, { timeout: 60000 });
  await wait(1500);
  await shot('o-displayed');
  await page.evaluate(() => game.setTheme('universal'));
  await wait(4000);
  await shot('p-universal');
  await page.evaluate(() => game.setTheme('cyberpunk'));
  await wait(4000);
  await shot('p-cyber');
  await page.evaluate(() => game.setTheme('cozy'));
  await wait(3000);
  // duelo
  await page.evaluate(() => game.duel.queue('ranked'));
  await page.waitForFunction(() => game.duel.active && game.duel.topBar, null, { timeout: 90000, polling: 300 });
  await wait(1500);
  await shot('q-battle');
  // seleciona carta e mostra barra de ação
  await page.evaluate(() => { const B = game.duel; if (B.isMyTurn()) { const o = [...B.objs.values()].find((o) => o.unit.side === B.mySide); B.onClickUnit(o); } });
  await wait(800);
  await shot('r-select');
  for (let i = 0; i < 80; i++) {
    const done = await page.evaluate(() => {
      const B = game.duel;
      if (!B.active) return true;
      if (B.busy || !B.isMyTurn()) return false;
      const me = [...B.objs.values()].filter((o) => o.unit.side === B.mySide && o.unit.alive && o.unit.frozen <= 0);
      const them = [...B.objs.values()].filter((o) => o.unit.side !== B.mySide && o.unit.alive);
      if (!me.length || !them.length) return false;
      const u = me[0].unit;
      B.perform({ actor: u.uid, kind: u.cd === 0 ? 'special' : 'attack', target: them[0].unit.uid });
      return false;
    });
    if (done) break;
    await wait(1200);
    if (i === 3) await shot('s-fight');
  }
  await wait(2500);
  await shot('t-result');
};
