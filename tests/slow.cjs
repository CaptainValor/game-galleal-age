// Speed control on a slow graphics chip: each frame gets extra time in proportion to its pixels. node slow.cjs [extra ms at full size]
const { chromium, args, PORT } = require('./browser.cjs');
(async () => { const extra = +process.argv[2] || 110, b = await chromium.launch({ args }), p = await b.newPage({ viewport: { width: 1000, height: 640 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(x => { const raf = window.requestAnimationFrame.bind(window); window.__f = []; window.requestAnimationFrame = f => raf(t => { const q = window.__g?.Q, e = performance.now() + (q ? x * (q.pr / (window.__p0 ||= q.pr)) ** 2 : 0); while (performance.now() < e); window.__f.push(performance.now()); f(performance.now()); }); }, extra);
  await p.goto(`http://127.0.0.1:${PORT}/index.html`); await p.waitForFunction('window.__ready', null, { timeout: 60000 }); await p.click('#play');
  const at = () => p.evaluate(() => { const f = window.__f.slice(-12); return { scale: window.__g.Q.pr, fps: +((f.length - 1) * 1000 / (f[f.length - 1] - f[0])).toFixed(1) }; }); await p.waitForTimeout(3000); const a = await at(); let z = a; for (let i = 0; i < 9; i++) { await p.waitForTimeout(4000); z = await at(); }
  console.log(z.scale < a.scale && z.fps > a.fps * 1.3 ? 'ok   ' : 'FAIL ', 'start', JSON.stringify(a), 'after 36 s', JSON.stringify(z)); await b.close(); })();
