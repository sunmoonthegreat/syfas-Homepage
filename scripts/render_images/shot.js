const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/tmp/render';
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); }); }).listen(8765);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const jobs = process.argv.slice(2).map(a => a.split(':'));
  for (const [s, w, h] of jobs) {
    const pg = await b.newPage({ viewport: { width: +w, height: +h } });
    pg.on('console', m => m.type() === 'error' && console.log(s, m.text()));
    pg.on('pageerror', e => console.log(s, e.message));
    await pg.goto(`http://localhost:8765/scene.html?s=${s}&w=${w}&h=${h}`);
    await pg.waitForFunction('window.DONE', null, { timeout: 60000 });
    await pg.screenshot({ path: `/tmp/render/out/${s}-${w}.png` });
    console.log('ok', s);
    await pg.close();
  }
  await b.close(); srv.close();
})();
