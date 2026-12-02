// Scenes for scripts/store-screenshots.mjs: today's place (the newest day in site/data), with a passport
// already holding the earlier days (store-captions.json "init").
export async function scenes({ page, go, shot }) {
  const top = (sel, offset = 70) => page.evaluate(([s, o]) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - o), [sel, offset]);
  await go();
  await page.waitForSelector('.cover');
  await page.click('button:has-text("Guess it")');
  await page.waitForSelector('.clues li');
  await page.fill('.guess-input input', 'Zambia');
  await page.click('.suggest button:has-text("Zambia")');
  await page.click('button:has-text("Another clue")');
  await page.waitForTimeout(500);
  await page.evaluate(() => scrollTo(0, 0));
  await shot('guess');
  await page.fill('.guess-input input', 'Zimbabwe');
  await page.press('.guess-input input', 'Enter');
  await page.waitForSelector('.result');
  await page.click('.guess .btn.primary');
  await page.waitForSelector('.map.locator');
  await page.waitForTimeout(1500); // the flag image
  await page.evaluate(() => scrollTo(0, 0));
  await shot('right-now');
  await top('.map-box', 120);
  await shot('map');
  await page.click('.panel summary:has-text("History")');
  await top('.panel', 16);
  await shot('facts');
  await page.click('[data-tab=passport]');
  await page.waitForSelector('.stamps li');
  await page.waitForTimeout(600);
  await shot('passport');
}
