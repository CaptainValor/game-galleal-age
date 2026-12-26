// Finds Playwright (in this project or installed globally) and holds the settings that all tests share.
const { execSync } = require('child_process'), fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
/* PICTURE=light runs any test with the light picture (js/mode.js). */
const pick = process.env.PICTURE, set = async x => { if (pick) await x.addInitScript(v => localStorage.setItem('galleal-picture', v), pick); return x; };
const chromium = { launch: async o => { const b = await pw.chromium.launch(o), page = b.newPage.bind(b), ctx = b.newContext.bind(b); b.newPage = async q => set(await page(q)); b.newContext = async q => set(await ctx(q)); return b; } };
module.exports = { chromium, PORT: process.env.PORT || 8000, OUT, args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] };
