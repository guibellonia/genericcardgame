module.exports = async (page, shot, wait) => {
  await page.mouse.move(480, 280);
  await page.click('.start-btn');
  await wait(4000);
  await page.evaluate(() => game.tutorial.finish());
  await page.mouse.move(480, 300);
  await wait(1500);
  await shot('a-desk');
  await page.mouse.move(480, 60); await wait(2000);
  await shot('a-up');
  await page.mouse.move(480, 280);
  await page.keyboard.press('KeyQ'); await wait(3500);
  await shot('b-shelf');
};
