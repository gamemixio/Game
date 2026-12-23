// Запуск всех тестов: node tests/run.cjs [фильтр]. Код возврата 1, если что-то упало.
const fs = require('fs');
const H = require('./helpers.cjs');

// node tests/run.cjs --parallel [N]: группы (файлы t_*.cjs) в N процессах сразу.
async function parallel(jobs) {
  const { execFile } = require('child_process');
  const queue = fs.readdirSync(__dirname).filter((f) => /^t_.*\.cjs$/.test(f)).sort().map((f) => f.slice(2, -4) + ': ');
  let failed = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let name; (name = queue.shift());) {
      await new Promise((done) => execFile(process.execPath, [__filename, name], { maxBuffer: 1 << 24 }, (err, out, errOut) => {
        process.stdout.write(`\n== ${name}\n${out}${errOut}`);
        if (err) failed++;
        done();
      }));
    }
  }));
  console.log(failed ? `\nГруппы с ошибками: ${failed}` : '\nВсе группы прошли');
  process.exitCode = failed ? 1 : 0;
}

(async () => {
  if (process.argv[2] === '--parallel') return parallel(Number(process.argv[3]) || 3);
  const server = await H.serve();
  let browser = await H.launch();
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
      // после тяжёлого теста браузер долго приходит в себя - берём свежий
      if (Date.now() - t > 45000) { await browser.close(); browser = await H.launch(); }
    }
  }
  console.log(`\nИтого: ${pass} прошло, ${failed.length} упало`);
  for (const [n, m] of failed) console.log(` - ${n}: ${m}`);
  await browser.close(); await server.close();
  process.exit(failed.length ? 1 : 0);
})();
