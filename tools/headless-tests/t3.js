module.exports = async (page, shot, wait) => {
  await page.waitForFunction(() => window.__dbg);
  const data = await page.evaluate(() => {
    const { CATALOG, thumbCanvas, cardBackCanvas } = window.__dbg;
    const picks = [];
    const want = [0, 0, 0, 1, 2, 3, 3, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 18, 20, 21, 22, 23, 24, 24];
    const seen = new Set();
    want.forEach((r, i) => { const pool = CATALOG.filter((c) => c.rarity === r && !seen.has(c.id)); const c = pool[(i * 7) % pool.length]; seen.add(c.id); picks.push([c, i % 5]); });
    const W = 180, H = 252, cols = 8;
    const out = document.createElement('canvas'); out.width = cols * W; out.height = Math.ceil((picks.length + 1) / cols) * H;
    const x = out.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, out.width, out.height);
    picks.forEach(([c, v], i) => x.drawImage(thumbCanvas(c, i < 8 ? 0 : v, W - 8), (i % cols) * W + 4, Math.floor(i / cols) * H + 4));
    const i = picks.length; x.drawImage(cardBackCanvas(), (i % cols) * W + 4, Math.floor(i / cols) * H + 4, W - 8, H - 8);
    return { url: out.toDataURL('image/png'), names: picks.map(([c, v]) => `${c.rarity}:${c.style}:${c.name}`) };
  });
  require('fs').writeFileSync(process.argv[2] + '/sheet.png', Buffer.from(data.url.split(',')[1], 'base64'));
  console.log(data.names.join('\n'));
};
