// Builds the Age and starts the game.
import { T, scene, camera, renderer, loading, U } from './core.js';
import { landings, me, islands, pads, hots, probe, walk, fall, step, floorAt, onTick } from './world.js';
import * as G from './game.js';
import { CREDITS } from './text.js';
import { render, Q, depthFirst } from './post.js';
import { buildPower } from './power.js';
import { buildGreen } from './greenrock.js';
import { buildIron } from './iron.js';
import { life } from './life.js';
import { landscape } from './flow.js';
import { buildSpiral, buildShaft, buildRuin } from './ages.js';

const { S } = G, $ = id => document.getElementById(id);
const PAIR = { powerG: 'greenP', greenP: 'powerG', greenW: 'ironG', ironG: 'greenW', ironU: 'spiralP', spiralP: 'ironU' };
const RECV = { power: ['powerR', 'Island of Power'], green: ['greenR', 'Greenrock Island'], iron: ['ironR', 'Iron Island'] }, NAME = { greenP: 'Greenrock Island', powerG: 'Island of Power', ironG: 'Iron Island', greenW: 'Greenrock Island, the well', ironU: 'Iron Island, below the sea', spiralP: 'Observatory Island' };
function goPad(P) {
  const id = Object.keys(pads).find(k => pads[k] === P), pair = PAIR[id], own = pair && P.power(), line = S.main && S.trans;
  if (!own && !line) { G.sfx('dead'); G.say(id.endsWith('R') ? 'This pad only receives, unless the Transport Line is on.' : 'The pad stays dark. It has no power.'); return; }
  if (!line) { G.transit(id, pair); return; }
  const L = []; if (own) L.push([pair, NAME[pair]]); for (const k in RECV) if (S.been[k === 'iron' ? 'iron' : k] && RECV[k][0] !== id && !L.some(q => q[1] === RECV[k][1])) L.push(RECV[k]);
  if (!L.length) { G.sfx('dead'); G.say('There is nowhere else to go yet.'); return; }
  $('dlist').replaceChildren(...L.map(([to, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { G.closeDlg(); G.transit(id, to); }; return b; })); G.openDest();
}
const tick = () => new Promise(r => setTimeout(r, 0));
async function boot() {
  const builds = [() => buildPower(goPad), () => buildGreen(goPad), () => buildIron(goPad), () => buildSpiral(goPad), buildShaft, buildRuin];
  for (let i = 0; i < builds.length; i++) { $('play').textContent = `Drawing island ${i + 1} of ${builds.length}`; await tick(); builds[i](); }
  landings(); $('play').textContent = 'Letting it rain'; await tick(); landscape(); $('play').textContent = 'Growing the trees'; await tick(); life(); depthFirst(); window.__df = depthFirst;
  const face = { powerG: 1.2, arrive: .95, powerR: 1.6, greenP: -1.57, greenR: -1.9, greenW: -1.57, ironG: -.7, ironR: 1.57, ironU: 1.57, spiralP: 3.14 }; for (const [k, a] of Object.entries(pads)) { a.zone = k === 'ironR' || k === 'ironU' ? 'under' : a.isl.name; a.face = face[k] ?? 0; }
  [islands.iron?.stair, islands.green?.hole, islands.green?.wellHole].forEach((h, i) => { if (h) U.uHole.value[i].set(...h); });
  $('cred').textContent = CREDITS.join('. ').replace(/\.*$/, '.'); $('fcred').textContent = CREDITS.join('. ').replace(/\.*$/, '.');
  $('play').textContent = 'Laying the stones'; for (let i = 0; i < 160 && loading.done < loading.n; i++) await new Promise(r => setTimeout(r, 100));
  const old = G.read(); const hs = window.claude?.hot?.data; const sv = old || (hs && hs.v === 1 ? hs : null);
  G.restore(null); G.enter('power', true); G.pin({ p: [44, 9.5, 62], r: [-.03, .62], f: 52 }); $('place').classList.remove('go');
  const go = s => { G.audioOn(); G.restore(s); G.pin(null); if (s && s.pos) { G.enter(s.zone, true); G.put(s.pos[0], s.pos[2], s.pos[1], s.pos[3], s.pos[4]); if (!floorAt(me.x, me.z, me.y + .2)) arrive(); } else { S.been = {}; arrive(); G.sfx('link'); setTimeout(() => G.say('You have arrived. Someone left a journal on the stone table.', 7), 2600); } document.body.classList.remove('front'); $('title').classList.add('off'); setTimeout(() => { $('title').hidden = true; }, 1000); $('fin').hidden = true; G.bag(); G.start(); $('view').focus({ preventScroll: true }); };
  const arrive = () => { const a = pads.arrive; G.enter('power', true); G.put(a.x, a.z, a.top + a.y + .1, .95, -.02); };
  if (matchMedia('(pointer:coarse)').matches) document.querySelector('.how').textContent = 'Drag to look. Tap the ground or use the round stick to walk. Tap a machine to use it.';
  $('play').textContent = sv ? 'Continue' : 'Open the book'; $('play').disabled = false; $('again').hidden = !sv; $('play').onclick = () => go(sv); $('again').onclick = () => { G.wipe(); go(null); }; $('stay').onclick = () => { $('fin').hidden = true; G.unlock(); }; $('anew').onclick = () => { G.wipe(); go(null); G.unlock(); };
  window.__g = { Q, S, G, me, islands, pads, hots, probe, walk, fall, T, scene, camera, renderer, floorAt, step, go, goPad };
}
let last = performance.now(), T0 = last; const fps = [];
function loop(now) { requestAnimationFrame(loop); const real = (now - last) / 1000, dt = Math.min(.05, real); last = now; G.frame(dt, (now - T0) / 1000); render(real); /* the speed control needs the real time, not the limited one */ }
boot().then(() => { requestAnimationFrame(loop); window.__ready = true; }).catch(e => { console.error(e); $('play').textContent = 'The book will not open in this browser'; });
