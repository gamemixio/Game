// Запуск всех тестов: node tests/run.cjs [фильтр]. Код возврата 1, если что-то упало.
const fs = require('fs');
const H = require('./helpers.cjs');

(async () => {
  const server = await H.serve(), browser = await H.launch();
  const filter = process.argv[2] || '';
  let pass = 0; const failed = [];
  for (const file of fs.readdirSync(__dirname).filter((f) => /^t_.*\.cjs$/.test(f)).sort()) {
    for (const [name, fn] of require('./' + file)) {
      const full = `${file.slice(2, -4)}: ${name}`;
      if (!full.includes(filter)) continue;
      const contexts = [];
      const t = Date.now();
      const open = async (o) => { const s = await H.open(browser, server, o); contexts.push(s); return s; };
      try {
        const note = await Promise.race([fn({ browser, server, open }),
          new Promise((_, no) => setTimeout(() => no(new Error('таймаут 240 c')), 240000).unref())]);
        for (const c of contexts) if (c.errors.length) throw new Error('ошибки страницы: ' + c.errors.join(' | '));
        pass++;
        console.log(`ok   ${full} (${((Date.now() - t) / 1000).toFixed(1)}s)${note ? ' — ' + note : ''}`);
      } catch (e) {
        failed.push([full, e.message.split('\n')[0]]);
        console.log(`FAIL ${full} (${((Date.now() - t) / 1000).toFixed(1)}s)\n     ${e.message.split('\n').slice(0, 25).join('\n     ')}`);
      }
      for (const c of contexts) await c.close().catch(() => {});
    }
  }
  console.log(`\nИтого: ${pass} прошло, ${failed.length} упало`);
  for (const [n, m] of failed) console.log(` - ${n}: ${m}`);
  await browser.close(); await server.close();
  process.exit(failed.length ? 1 : 0);
})();
