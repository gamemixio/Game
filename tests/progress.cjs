// Отчёт: прохождение кампании с нуля с покупками в мастерской (не тест): node tests/progress.cjs
const H = require('./helpers.cjs');
(async () => {
  const srv = await H.serve(), br = await H.launch();
  for (const side of ['sign', 'small', 'big']) {
    const { page, errors } = await H.open(br, srv);
    let attempts = 0, level = 1; const hist = {};
    while (level <= 6 && attempts < 80) {
      attempts++;
      const r = await page.evaluate((o) => {
        const r = __bot.run(o);
        // покупаем самое дешёвое, пока хватает монет
        __game.manual(true);
        document.querySelector(r.screen === 'win' ? '#btn-win-home' : '#btn-lose-home').click();
        document.querySelector('#btn-shop').click();
        for (;;) {
          const b = [...document.querySelectorAll('.shop-item:not(.disabled):not(.maxed)')]
            .sort((a, c) => a.querySelector('.shop-price').textContent - c.querySelector('.shop-price').textContent)[0];
          if (!b) break;
          b.click();
        }
        document.querySelector('#btn-shop-back').click();
        return { ...r, up: __game.save().upgrades };
      }, { policy: 'smart', side, level, seed: attempts * 104729 });
      hist[level] = (hist[level] || 0) + 1;
      if (r.screen === 'win') level++;
    }
    const up = (await page.evaluate(() => __game.save())).upgrades;
    console.log(side, 'дошёл до уровня', level, 'попыток по уровням', JSON.stringify(hist), 'прокачка', JSON.stringify(up), errors);
  }
  await br.close(); await srv.close();
})();
