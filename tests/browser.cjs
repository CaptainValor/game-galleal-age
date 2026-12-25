// Finds Playwright (in this project or installed globally) and holds the settings that all tests share.
const { execSync } = require('child_process'), fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
module.exports = { chromium: pw.chromium, PORT: process.env.PORT || 8000, OUT, args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] };
